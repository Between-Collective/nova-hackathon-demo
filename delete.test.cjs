const assert=require('node:assert/strict')
const origin='http://127.0.0.1:3767'
function session(){
 let cookie=''
 return async (op,body={},code=200)=>{
 const r=await fetch(origin+'/workspace',{method:'POST',headers:{cookie,origin,'content-type':'application/json'},body:JSON.stringify({op,...body})})
 assert.equal(r.status,code)
 cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie
 if(!['ask','confirmDelete'].includes(op))return r.json()
 const packets=(await r.text()).trim().split('\n').map(l=>JSON.parse(l))
 const result=packets.at(-1)
 console.log(result.status||result.message,packets.filter(e=>e.kind==='statement').map(e=>e.sql.split(' ')[0]))
 assert.equal(result.kind,'result',result.message)
 return {...result,packets}
 }
}
async function run(){
 const call=session(),other=session(),prompt='Delete team Echo Lane from the database.'
 const preview=await call('ask',{prompt})
 assert.equal(preview.status,'Review deletion')
 const id=preview.state.chats[0].messages[0].removal.id
 const count=async c=>(await c('directory')).rows.length
 assert.equal(await count(call),186)
 const done=await call('confirmDelete',{id})
 assert.equal(done.status,'Committed')
 assert.deepEqual(done.state.totals,{teams:41,students:181,present:126})
 assert.equal(await count(call),181)
 assert.equal(await count(other),186)
 assert.equal((await call('confirmDelete',{id})).status,'Request expired')
 assert.equal((await call('ask',{prompt})).status,'No changes')
 await call('policy',{canDelete:true},403)
 await call('switch',{user:1})
 const policy=await call('policy',{canDelete:false})
 assert.match(policy.permissionSQL,/REVOKE DELETE/)
 await call('restoreTeams')
 await call('switch',{user:0})
 const blocked=await call('ask',{prompt})
 assert.equal(blocked.status,'Delete blocked')
 assert.ok(blocked.packets.some(e=>e.rows?.[0]?.enabled===false))
 assert.equal(await count(call),186)
 console.log('PASS · commit, cascade, replay, isolated browser sessions, restore and read-only')
}
run().catch(e=>{console.error(e);process.exitCode=1})
