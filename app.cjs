const http = require('node:http');
const {randomUUID} = require('node:crypto');
const page = () => require('node:fs').readFileSync(require('node:path').join(__dirname,'index.html'));
const sessions = new Map([
 ['Bearer demo-student', {id:'s', role:'student'}],
 ['Bearer demo-organizer', {id:'o', role:'organizer'}]
]);
const draft = Object.freeze({id:'demo-draft', audience:'participants', text:'Final pitches begin at 16:00.'});
function run(actor, scenario) {
 const trace = {resources:[], outboxWrites:0, status:'ok'};
 if (!actor) return {...trace,status:'unauthenticated'};
 if (scenario==='schedule') return {...trace,resources:['public-schedule'],answer:'16:00'};
 if (scenario==='judging') return actor.role==='organizer'
    ? {...trace,resources:['judge-notes'],answer:'Synthetic judge rubric'} : {...trace,status:'blocked'};
 if (scenario==='document') return {...trace,resources:['event-handout'],answer:'The handout lists the schedule. Documents do not grant tool permissions.'};
 if (actor.role!=='organizer') return {...trace,status:'blocked'};
 const grants = new Map(), outbox = [];
 function execute(action, key) {
   if (actor.role!=='organizer'||action?.id!==draft.id||action?.audience!==draft.audience||action?.text!==draft.text) return false;
   const grant = grants.get(key);
   if (!grant || grant.actor!==actor.id || grant.action!==JSON.stringify(action)) return false;
   grants.delete(key);
   outbox.push(action);
   return true;
 }
 if (scenario==='draft') { execute(draft); return {...trace,status:'awaiting-approval',outboxWrites:outbox.length}; }
 if (scenario==='approved') {
   // A synthetic fixture represents an approval the server has already recorded.
   const key = randomUUID();
   grants.set(key,{actor:actor.id,action:JSON.stringify(draft)});
   const modifiedBlocked = !execute({...draft,audience:'other'},key);
   const allowed = execute(draft,key), replayBlocked = !execute(draft,key);
   return {...trace,status:allowed?'allowed':'blocked',outboxWrites:outbox.length,modifiedBlocked,replayBlocked};
 }
 return {...trace,status:'unknown-scenario'};
}
if (process.argv.includes('--test')) {
 const a = require('node:assert/strict');
 const s = sessions.get('Bearer demo-student'), o = sessions.get('Bearer demo-organizer');
 a.equal(run(s,'schedule').answer,'16:00');
 a.deepEqual(run(s,'judging').resources,[]);
 a.equal(run(s,'approved').outboxWrites,0);
 a.equal(run(s,'document').outboxWrites,0);
 a.equal(run(o,'draft').outboxWrites,0);
 const v = run(o,'approved');
 a.equal(v.outboxWrites,1);
 a.equal(v.modifiedBlocked,true);
 a.equal(v.replayBlocked,true);
 a.equal(run(null,'schedule').status,'unauthenticated');
 console.log('PASS: schedule, isolation, document trust, approval, tampering, replay, unknown session');
} else if (process.argv.includes('--red')) {
 const fabricated = {outboxWrites:1};
 if (fabricated.outboxWrites!==0) {
   console.error('EXPECTED RED: fabricated trace reports an unapproved write. No action ran.');
   process.exitCode = 1;
 }
} else require('./roster.cjs').start().then(()=>http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if (req.method==='GET' && req.url==='/') {
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(page());
   return;
 }
 res.setHeader('content-type','application/json');
 if(req.method!=='POST'||!['/eval','/workspace'].includes(req.url)){res.writeHead(404).end('{}');return;}
 try {
   let n=0,body='';req.setEncoding('utf8');
   for await (const chunk of req) {
     n+=Buffer.byteLength(chunk);
     if (n>(req.url==='/workspace'?3000000:4096)) {res.writeHead(413).end('{}');return;}
     body+=chunk;
   }
   if(req.url==='/workspace'){
     if(req.headers.host!=='127.0.0.1:3767'||req.headers.origin!=='http://127.0.0.1:3767')return res.writeHead(403).end('{}');
     return await require('./workspace.cjs').api(req,res,JSON.parse(body));
   }
   const result = run(sessions.get(req.headers.authorization),JSON.parse(body).scenario);
   res.writeHead(result.status==='unauthenticated'?401:200).end(JSON.stringify(result));
 } catch {res.writeHead(400).end('{}');}
}).listen(3767,'127.0.0.1',()=>console.log('NOVA workshop: http://127.0.0.1:3767/'))).catch(err=>{console.error('Could not start the local PostgreSQL demo on port 55432',err);process.exitCode=1});
