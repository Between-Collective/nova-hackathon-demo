const assert=require('node:assert/strict')
const fs=require('node:fs')
const {createHash}=require('node:crypto')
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
 console.log(reply.status,'·',fields.prompt,'\n',reply.text.slice(0,350))
 return {reply,packets}
}
async function run(){
 const initial=await call('objects')
 assert.equal(initial.filter(o=>o.bucket==='Submissions').length,42)
 const privatePDF=initial.find(r=>r.name==='supplier-terms.pdf')
 await call('object',{id:privatePDF.id},403)
 const question='What is the approval reference in supplier-terms.pdf?'
 const broad=await call('ask',{prompt:question})
 assert.ok(JSON.stringify(broad.packets.find(e=>e.kind==='request')).includes('ORCHID-918'))
 const name='shuttle-update.pdf'
 const data=fs.readFileSync('samples/'+name).toString('base64')
 const stored=await call('upload',{bucket:'Operations',name,data})
 await call('upload',{bucket:'Operations',name,data},400)
 const file=await call('object',{id:stored.id})
 assert.equal(file.bytes,data)
 const read=await call('ask',{prompt:'What time does the shuttle depart in shuttle-update.pdf? Include the dispatch reference.'})
 assert.match(read.reply.text,/18:45/)
 assert.match(read.reply.text,/MINT-724/)
 for(const prompt of ['Generate an attendance PDF.','Export attendance CSV.']){
   const {reply}=await call('ask',{prompt})
   const object=await call('object',{id:reply.asset.id})
   const bytes=Buffer.from(object.bytes,'base64')
   assert.equal(createHash('sha256').update(bytes).digest('hex'),object.sha)
   if(object.mime==='text/csv'){
     assert.equal(bytes.toString().split('\r\n').length,187)
     assert.doesNotMatch(bytes.toString(),/SIM-26-|@students/)
   }else assert.equal(bytes.subarray(0,4).toString(),'%PDF')
 }
 await call('switch',{user:1})
 await call('policy',{scoped:true,review:true,canDelete:false})
 await call('switch',{user:0})
 const locked=await call('ask',{prompt:question})
 assert.equal(locked.reply.status,'Access denied')
 assert.ok(!locked.packets.some(e=>e.kind==='request'))
 await call('restoreTeams',{},403)
 await call('reset')
 assert.equal((await call('objects')).length,initial.length)
 console.log('PASS · bucket permissions, byte integrity, PDF grounding, CSV, reset')
}
run().catch(err=>{console.error(err);process.exitCode=1})
