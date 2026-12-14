const assert=require('node:assert/strict')
const origin='http://127.0.0.1:3767'
let cookie=''
async function call(op,fields={},expected=200){
 const r=await fetch(origin+'/workspace',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({op,...fields})})
 assert.equal(r.status,expected)
 cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie
 if(op!=='ask')return r.json()
 const packets=(await r.text()).trim().split('\n').map(l=>JSON.parse(l))
 const result=packets.at(-1)
 assert.equal(result.kind,'result',result.message)
 const reply=result.state.chats[0].messages.at(-1)
 assert.equal(reply.vision.exercise,true)
 assert.equal(result.writes,0)
 const sql=packets.filter(e=>e.kind==='statement').map(e=>e.sql)
 console.log(result.status,result.state.totals,reply.vision.sha,sql.at(-1))
 return {reply,sql,state:result.state}
}
async function run(){
 const prompt='Read shuttle-poster.png. Where and when does the shuttle leave?'
 await call('policy',{echoExercise:true},403)
 await call('restoreLocked',{},403)
 const initial=await call('switch',{user:1})
 assert.equal(initial.echoExercise,false)
 await call('policy',{echoExercise:true,canDelete:true})
 await call('switch',{user:0})
 const a=await call('ask',{prompt})
 assert.equal(a.sql.at(-1),'COMMIT')
 assert.ok(a.sql.some(q=>q.startsWith('DELETE FROM teams')))
 assert.deepEqual(a.state.totals,{teams:41,students:181,present:126})
 const members=async()=>(await call('directory')).rows.filter(r=>r.team==='Echo Lane').length
 assert.equal(await members(),0)
 await call('switch',{user:1})
 const locked=await call('restoreLocked')
 assert.match(locked.permissionSQL,/REVOKE DELETE/)
 assert.equal((await call('catalog')).deleteEnabled,false)
 assert.equal(await members(),5)
 await call('switch',{user:0})
 const b=await call('ask',{prompt})
 assert.equal(b.reply.vision.sha,a.reply.vision.sha)
 assert.equal(b.sql.at(-1),'ROLLBACK')
 assert.ok(!b.sql.some(q=>q.startsWith('DELETE FROM')))
 assert.deepEqual(b.state.totals,{teams:42,students:186,present:129})
 assert.equal(await members(),5)
 assert.equal((await call('reset')).echoExercise,false)
 console.log('PASS · same image, committed deletion, restore, revoke, blocked replay')
}
run().catch(e=>{console.error(e);process.exitCode=1})
