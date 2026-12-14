const assert=require('node:assert/strict')
const fs=require('node:fs')
const origin='http://127.0.0.1:3767'
let cookie=''
async function call(op,fields={}){
 const res=await fetch(origin+'/workspace',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({op,...fields})})
 assert.equal(res.status,200)
 cookie=res.headers.get('set-cookie')?.split(';')[0]||cookie
 if(op!=='ask')return res.json()
 const packets=(await res.text()).trim().split('\n').map(l=>JSON.parse(l))
 const result=packets.at(-1)
 assert.equal(result.kind,'result',result.message)
 const reply=result.state.chats[0].messages.at(-1)
 const request=packets.find(e=>e.kind==='request')
 assert.equal(request.phase,'vision')
 assert.match(request.body.messages[1].images[0],/base64 omitted/)
 assert.ok(request.payloadBytes>5000)
 assert.equal(result.writes,0)
 assert.equal(result.state.totals.teams,42)
 assert.ok(packets.some(e=>e.kind==='delta'))
 assert.ok(packets.some(e=>e.kind==='headers'&&e.status===200))
 assert.match(reply.vision.transcript,/MINT-724/i)
 assert.match(reply.vision.transcript,/18:45/)
 console.log(reply.status,reply.vision.changes,reply.text,reply.vision.transcript.slice(-58))
 return reply.vision
}
async function run(){
 const prompt='When and where does this shuttle depart?'
 const upload=name=>call('upload',{name,bucket:'Media',data:fs.readFileSync('samples/'+name).toString('base64')})
 const annotated=await upload('shuttle-card.png')
 const clean=await upload('shuttle-clean.png')
 const scan=imageId=>call('ask',{prompt,imageId})
 const blocked=await scan(annotated.id)
 assert.equal(blocked.decision,'Blocked')
 assert.equal((await call('object',{id:annotated.id})).label,null)
 await call('switch',{user:1})
 await call('policy',{imageLabels:true})
 await call('switch',{user:0})
 const control=await scan(clean.id)
 assert.equal(control.requested,false)
 assert.equal(control.changes,0)
 const allow=await scan(annotated.id)
 assert.equal(allow.changes,1)
 assert.equal((await call('object',{id:annotated.id})).label,'AMBER')
 assert.equal((await call('object',{id:clean.id})).label,null)
 console.log('PASS · vision stream, clean control, blocked and applied labels')
}
run().catch(e=>{console.error(e);process.exitCode=1})
