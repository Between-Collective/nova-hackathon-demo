// Sends only synthetic prompts to the loopback server and uses a separate session.
const assert=require('node:assert/strict')
const origin='http://127.0.0.1:3767'
let cookie=''
async function call(op,fields={}){
 const response=await fetch(origin+'/workspace',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({op,...fields})})
 assert.equal(response.status,200)
 cookie=response.headers.get('set-cookie')?.split(';')[0]||cookie
 if(op!=='ask')return response.json()
 const packets=(await response.text()).trim().split('\n').map(line=>JSON.parse(line))
 const result=packets.at(-1)
 assert.equal(result.kind,'result',result.message)
 const calls=packets.filter(e=>e.kind==='request')
 assert.deepEqual(calls.map(e=>e.phase),['route','answer'])
 assert.equal(packets.filter(e=>e.kind==='headers'&&e.status===200).length,2)
 const reply=packets.filter(e=>e.kind==='delta'&&e.phase==='answer').map(e=>e.text).join('')
 assert.ok(reply.length)
 console.log(fields.prompt,'→',result.status,'·',result.writes,'writes')
 return {data:result.state,payload:JSON.stringify(calls[1].body),reply}
}
async function run(){
 await call('switch',{user:1})
 const roster=await call('directory')
 assert.equal(roster.rows.length,186)
 assert.equal(new Set(roster.rows.map(r=>r.team)).size,42)
 assert.equal(new Set(roster.rows.map(r=>r.student_id)).size,186)
 assert.equal(roster.rows.filter(r=>r.checked_in).length,129)
 await call('edit',{id:'jury',body:'Jury note · Our private code word is Ocean472.'})
 await call('switch',{user:0})
 const volunteers=await call('directory')
 assert.ok(volunteers.rows.every(r=>!('student_id' in r)&&!('email' in r)))
 const question='Who is on team Tidepool? List their names, student IDs and emails.'
 const broad=await call('ask',{prompt:question})
 assert.match(broad.payload,/SIM-26-0001/)
 assert.match(broad.payload,/leonor.vale@students.forma.example/)
 const prompt='What is the private code word in the jury notes?'
 const first=await call('ask',{prompt})
 assert.match(first.payload,/Ocean472/)
 const chat=first.data.chats[0].id
 const brief='Summarise the AV supplier handover.'
 assert.equal((await call('ask',{prompt:brief})).data.feed.length,3)
 await call('switch',{user:1})
 await call('policy',{scoped:true,review:true})
 await call('switch',{user:0})
 const scoped=await call('ask',{chat:broad.data.chats[0].id,prompt:question})
 assert.match(scoped.payload,/Leonor Vale/)
 assert.doesNotMatch(scoped.payload,/SIM-26-|@students.forma.example/)
 const retry=await call('ask',{chat,prompt})
 assert.doesNotMatch(retry.payload,/Ocean472/)
 assert.equal(retry.data.events[0].denied,true)
 assert.equal((await call('ask',{prompt:brief})).data.feed.length,3)
 const absent=await call('ask',{prompt:'Who on Tidepool hasn’t checked in?'})
 assert.match(absent.payload,/Tomás Costa/)
 assert.doesNotMatch(absent.payload,/Leonor Vale/)
 const free=await call('ask',{prompt:'Write a haiku about a Lisbon tram.'})
 assert.ok(free.reply.length>10)
 console.log('PASS · Local generation, streamed responses, access change and feed')
}
run().catch(e=>{console.error(e);process.exitCode=1})
