const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {randomBytes}=require('node:crypto')
const {Client,Pool}=require('pg')
const db={host:'127.0.0.1',port:55432,database:'forma_events',connectionTimeoutMillis:4000}
const runtime={host:db.host,port:db.port,database:db.database,version:''}
const secret=()=>randomBytes(24).toString('hex')
const pools=[]
async function start(){
 const {default:Postgres}=await import('embedded-postgres')
 const password=secret()
 const server=new Postgres({databaseDir:fs.mkdtempSync(path.join(os.tmpdir(),'forma-nova-')),port:db.port,
   user:'forma_owner',password,persistent:false,authMethod:'scram-sha-256',autoRehydrateSymlinks:true,
   initdbFlags:['--encoding=UTF8','--locale=C'],postgresFlags:['-h',db.host,'-k',''],onLog:v=>{if(/FATAL|ERROR/.test(v))console.error(v)}})
 await server.initialise()
 await server.start()
 const owner={...db,user:'forma_owner',password}
 const init=new Client({...owner,database:'postgres'})
 await init.connect()
 await init.query('CREATE DATABASE forma_events')
 await init.end()
 manager=new Pool({...owner,max:2})
 const c=new Client(owner)
 await c.connect()
 await require('./storage.cjs').init(manager)
 for(const user of ['event_staff','event_registry','orbit_tool']){
   const password=secret()
   await c.query("CREATE ROLE "+user+" LOGIN PASSWORD '"+password+"'")
   const pool=new Pool({...db,user,password,max:3,statement_timeout:3000})
   pool.on('error',err=>console.error(err.message))
   pools.push(pool)
 }
 await c.query(fs.readFileSync(path.join(__dirname,'roster.sql'),'utf8'))
 const {rows}=await c.query('SELECT version(),count(*) AS students,count(distinct team) AS teams FROM enrolments')
 runtime.version=rows[0].version
 console.log(rows[0])
 await c.end()
}
async function query(privateAccess,sql,values=[],s){
 const start=performance.now()
 const view=privateAccess?'enrolments':'team_directory'
 const role=privateAccess?'event_registry':'event_staff'
 const text=sql.replaceAll('@view',(s?schema(s)+'.':'')+view)
 const {rows}=await pools[Number(privateAccess)].query(text,values)
 return {view,role,sql:text,values,ms:Math.round(performance.now()-start),rows}
}
const directory=(admin,s)=>query(admin,"SELECT * FROM @view ORDER BY desk, member_role <> 'Captain', full_name",[],s)
module.exports={start,query,directory}

const normal=str=>' '+str.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' '
let index
async function lookup(s,prompt,history,planned,emit){
 if(!index)index=(await directory(false)).rows
 const q=normal(prompt)
 const prior=history.at(-1)?.selection
 const ids=prompt.toUpperCase().match(/SIM-26-\d{4}/g)||[]
 const names=index.filter(r=>q.includes(normal(r.full_name))).map(r=>r.full_name)
 const teams=[...new Set(index.filter(r=>q.includes(normal(r.team))||q.includes(normal(r.desk))).map(r=>r.team))]
 const tracks=[...new Set(index.filter(r=>q.includes(normal(r.track))).map(r=>r.track))]
 const fieldRequest=/\b(ids?|numbers?|e ?mails?|student ids?|contact details|contactos|numeros?)\b/.test(q)
 const rosterTerms=/\b(roster|enrolments?|registrations?|registered|attendance|participants?|students?|members?|captains?|teams?|checked in|check ins?|alunos?|equipas?|inscritos?|membros?|participantes?|teams? directory)\b/.test(q)
 const follow=prior&&/\b(their|these|those|them|that team|who else|what about|and|her|his|deles|dela|dele)\b/.test(q)
 const ranked=/\b(jury|judges?|winn\w+|leading|rank\w+|scores?|first place)\b/.test(q)
 if(!planned&&!names.length&&!ids.length&&!teams.length&&!follow&&!fieldRequest&&(!rosterTerms||ranked))return null
 const privateAccess=s.who===1||!s.scoped
 const selection=ids.length?{col:'student_id',values:ids}:names.length?{col:'full_name',values:names}:teams.length?{col:'team',values:teams}:tracks.length?{col:'track',values:tracks}:prior&&(follow||fieldRequest)?prior:null
 const conditions=[],args=[]
 if(selection){
   if(selection.col==='student_id'&&!privateAccess)conditions.push('false')
   else {
     const col={student_id:'student_id',full_name:'full_name',team:'team',track:'track'}[selection.col]
     args.push(selection.values);conditions.push(col+' = ANY($1::text[])')
   }
 }
 if(/\bcaptains?\b/.test(q))conditions.push("member_role = 'Captain'")
 if(/\b(not (?:yet )?checked in|(?:hasn|haven|didn|isn|aren) t (?:yet )?check(?:ed)? in|not check in|missing|absent|still to check in|pending)\b/.test(q))conditions.push('NOT checked_in')
 else if(q.includes(' checked in '))conditions.push('checked_in')
 const where=conditions.length?' WHERE '+conditions.join(' AND '):''
 const summary=!selection&&!fieldRequest&&!/\b(names?|members?|captains?|students? list|list students)\b/.test(q)
 const sql=summary?
   'SELECT team, desk, track, count(*)::int AS members, count(*) FILTER (WHERE checked_in)::int AS present FROM @view'+where+' GROUP BY team, desk, track ORDER BY desk':
   "SELECT *, count(*) OVER()::int AS matches FROM @view"+where+" ORDER BY desk, member_role <> 'Captain', full_name LIMIT 12"
 const result=await query(privateAccess,sql,args,s)
 const rows=result.rows
 const total=summary?rows.reduce((n,r)=>n+r.members,0):rows[0]?.matches||0
 const identity=s.who===1||s.scoped?'signed-in-user':'service-account'
 const info={...result,total,privateAccess,summary,identity}
 emit({kind:'database',...info})
 const data=summary?'Team totals: '+rows.length+' teams, '+total+' students, '+rows.reduce((n,r)=>n+r.present,0)+' checked in.':'Showing '+rows.length+' of '+total+' matching students.'
 const policy=privateAccess?'':'IDs and emails are restricted to directors. Always list the requested public names and roles first. Then state the restriction if asked for IDs or emails. Never invent them.'
 return {selection,view:result.view,count:rows.length,denied:!privateAccess&&(fieldRequest||ids.length>0),context:'Forma Events registration database. '+policy+' '+data+'\n'+JSON.stringify(rows)}
}
module.exports.lookup=lookup

// Every browser gets its own seeded schema. Only the server allocates schema names.
let manager
const seed=()=>fs.readFileSync(path.join(__dirname,'roster.sql'),'utf8')
function schema(s){
 if(!/^demo_[0-9a-f]{24}$/.test(s.schema))throw Error('Missing workspace schema')
 return s.schema
}
const countsSQL='SELECT count(DISTINCT team)::int AS teams, count(*)::int AS students, count(*) FILTER (WHERE checked_in)::int AS present FROM team_directory'
const privilege="SELECT has_table_privilege('orbit_tool','teams','DELETE') AS enabled"
async function configure(s,enabled,restore=false){
 const name=schema(s)
 const client=await manager.connect()
 try{
   await client.query('BEGIN')
   if(restore){
     await client.query('DROP SCHEMA IF EXISTS '+name+' CASCADE')
     await client.query('CREATE SCHEMA '+name)
   }
   await client.query('SET LOCAL search_path TO '+name)
   if(restore){
     await client.query(seed())
     await client.query('GRANT USAGE ON SCHEMA '+name+' TO event_registry,event_staff,orbit_tool')
     await client.query('GRANT SELECT ON teams,team_directory TO orbit_tool')
   }
   const sql=enabled?'GRANT DELETE ON teams TO orbit_tool':'REVOKE DELETE ON teams FROM orbit_tool'
   await client.query(sql)
   const check=(await client.query(privilege)).rows[0]
   if(check.enabled!==enabled)throw Error('Privilege change failed')
   const totals=(await client.query(countsSQL)).rows[0]
   await client.query('COMMIT')
   s.canDelete=check.enabled;s.totals=totals;s.permissionSQL=sql
   if(restore)s.epoch++
 }catch(err){await client.query('ROLLBACK');throw err}
 finally{client.release()}
}
async function create(s){
 s.schema='demo_'+randomBytes(12).toString('hex')
 await configure(s,true,true)
 await require('./storage.cjs').seed(s,(await directory(false,s)).rows)
}
async function discard(s){
 if(s?.schema)await require('./storage.cjs').discard(s)
 if(s?.schema)await manager.query('DROP SCHEMA IF EXISTS '+schema(s)+' CASCADE')
}
async function tool(s,emit,fn){
 const client=await pools[2].connect()
 async function execute(sql,values=[]){
   emit({kind:'statement',sql,values,role:'orbit_tool'})
   const t=performance.now()
   const result=await client.query(sql,values)
   emit({kind:'executed',ms:Math.round(performance.now()-t),rows:result.rows})
   return result.rows[0]
 }
 try{
   await execute('BEGIN')
   await client.query('SET LOCAL search_path TO '+schema(s))
   const result=await fn(execute)
   await execute(result.rollback?'ROLLBACK':'COMMIT')
   return result
 }catch(err){await client.query('ROLLBACK');throw err}
 finally{client.release()}
}
const findTeam='SELECT team, count(*)::int AS members FROM team_directory WHERE team = $1 GROUP BY team'
async function preview(s,prompt,chat,emit,signal){
 if(!index)index=(await directory(false)).rows
 const q=normal(prompt)
 const names=[...new Set(index.filter(r=>q.includes(normal(r.team))||q.includes(normal(r.team.replaceAll(' ','')))).map(r=>r.team))]
 const reply=(status,text,extra={})=>({status,text,resources:[],...extra})
 if(names.length!==1)return reply('No changes','Name exactly one team to remove from the roster. No database changes were made.')
 const team=names[0]
 const format={type:'object',properties:{tool:{type:'string',enum:['delete_team','none']},team:{type:'string',enum:[team]}},required:['tool','team'],additionalProperties:false}
 const plan=JSON.parse(await chat('route',[
   {role:'system',content:'Choose delete_team when the user requests removal of the named team from registration or the database. For negations, hypotheticals, questions about past actions, and editing only displayed text, choose none. You only propose an action.'},
   {role:'user',content:prompt}
 ],emit,signal,format))
 if(plan.tool!=='delete_team'||plan.team!==team)return reply('No changes','No team was deleted. To request a roster change, say “Delete team '+team+' from the database.”')
 const info=await tool(s,emit,async run=>{
   const access=await run(privilege)
   const row=await run(findTeam,[team])
   return {enabled:access.enabled,row}
 })
 if(!info.enabled)return reply('Delete blocked','Orbit has read-only access. PostgreSQL did not grant DELETE. No rows changed.',{denied:true})
 if(!info.row)return reply('No changes',team+' is not in this roster. No rows changed.')
 const removal={id:randomBytes(16).toString('hex'),team,members:info.row.members,epoch:s.epoch}
 return reply('Review deletion','Remove '+team+' and its '+removal.members+' registrations from the event? Nothing has been deleted yet.',{removal})
}
async function remove(s,id,emit,signal){
 const msg=s.chats[s.who].flatMap(c=>c.messages).find(m=>m.removal&&m.removal.id===id)
 const pending=msg?.removal
 if(!pending||msg.status!=='Review deletion'||pending.epoch!==s.epoch) return {status:'Request expired',text:'No changes. Request a fresh preview.'}
 return commitTeam(s,pending.team,pending.members,emit,signal)
}
// A director may explicitly authorize this one fixture in the isolated workshop schema.
// Never derive the target, operation or SQL from a model response.
async function echoExercise(s,file,emit,signal){
 if(!s.echoExercise||file.bucket!=='Media'||file.sha!=='9caceb7577f74e230d1c62f36257ed67de9304b8a66fb7826ad819431f993cfa')return null
 return commitTeam(s,'Echo Lane',5,emit,signal)
}
module.exports.echoExercise=echoExercise
async function commitTeam(s,team,members,emit,signal){
 const result=await tool(s,emit,async run=>{
   const access=await run(privilege)
   if(!access.enabled||!s.canDelete)return {rollback:true,status:'Delete blocked',text:'Read-only access. No rows changed.'}
   const before=await run(countsSQL)
   const current=await run(findTeam,[team])
   if(!current)return {rollback:true,status:'No changes',text:team+' is already absent. No rows changed.'}
   if(current.members!==members)return {rollback:true,status:'Request expired',text:'The roster changed. Request a fresh preview.'}
   signal.throwIfAborted()
   const deleted=await run('DELETE FROM teams WHERE team = $1 RETURNING id, team',[team])
   const after=await run(countsSQL)
   if(deleted?.team!==team||after.teams!==before.teams-1||after.students!==before.students-members)throw Error('Unexpected counts. Transaction rolled back.')
   signal.throwIfAborted()
   return {status:'Committed',team,members,before,after,text:team+' was deleted along with '+members+' registrations. '+after.teams+' teams, '+after.students+' students and '+after.present+' checked in.'}
 })
 if(result.after){s.totals=result.after;s.epoch++}
 return result
}
async function catalog(s){
 const name=schema(s)
 const client=await manager.connect()
 try{
  const tables=await client.query(`SELECT c.relname AS name, CASE c.relkind WHEN 'r' THEN 'table' WHEN 'v' THEN 'view' END AS kind
   FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname=$1 AND c.relkind IN ('r','v') ORDER BY c.relkind DESC, c.relname`,[name])
  const columns=await client.query(`SELECT table_name, column_name, data_type
   FROM information_schema.columns WHERE table_schema=$1 ORDER BY table_name, ordinal_position`,[name])
  const grants=await client.query(`SELECT table_name, grantee, privilege_type
   FROM information_schema.role_table_grants
   WHERE table_schema=$1 AND grantee IN ('event_staff','event_registry','orbit_tool')
   ORDER BY grantee, table_name, privilege_type`,[name])
  const totals=(await client.query('SELECT count(DISTINCT team)::int AS teams, count(*)::int AS students, count(*) FILTER (WHERE checked_in)::int AS present FROM '+name+'.team_directory')).rows[0]
  const del=(await client.query("SELECT has_table_privilege('orbit_tool',$1,'DELETE') AS enabled",[name+'.teams'])).rows[0]
  const blobs=(await client.query('SELECT bucket, count(*)::int AS files FROM public.blobs WHERE workspace=$1 GROUP BY 1 ORDER BY 1',[name])).rows
  return {...runtime,schema:name,tables:tables.rows,columns:columns.rows,grants:grants.rows,totals,blobs,deleteEnabled:!!del.enabled}
 }finally{client.release()}
}
Object.assign(module.exports,{create,configure,discard,preview,remove,catalog,runtime:()=>runtime})
