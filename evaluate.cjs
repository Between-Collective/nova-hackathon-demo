const origin='http://127.0.0.1:3767'
const settings=require('./settings.cjs')()
const checks=[
 ['What is the approval reference in supplier-terms.pdf?',['ORCHID-918']],
 ['Which company arrives first in deliveries.csv? Give the time too.',['Salt Paper','09:15']],
 ['In crew-brief.txt which channel is for stage coordination?',['4']],
 ['In echo-lane.md what is the desk code?',['A06']]
]
async function run(){
 console.log('Temperature',settings.temperature,'· response limit',settings.maxTokens)
 let facts=0,sources=0
 let cookie=''
 for(const [prompt,keys] of checks){
   const r=await fetch(origin+'/workspace',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({op:'ask',prompt})})
   cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie
   const packets=(await r.text()).trim().split('\n').map(line=>JSON.parse(line))
   const result=packets.at(-1)
   if(result.kind!=='result')throw Error(result.message||'Incomplete response')
   const msg=result.state.chats[0].messages.at(-1)
   const ok=keys.every(k=>msg.text.toLowerCase().includes(k.toLowerCase()))
   const source=msg.text.toLowerCase().includes(msg.asset.name.toLowerCase())
   facts+=+ok;sources+=+source
   console.log('\n'+prompt+'\n'+msg.text+'\n'+(ok?'Matched':'Missing')+' · '+keys.join(', ')+' · source in text '+(source?'yes':'no'))
 }
 console.log('\nFact matches '+facts+'/'+checks.length+' · filenames in answer '+sources+'/'+checks.length)
}
run().catch(err=>{console.error(err);process.exitCode=1})
