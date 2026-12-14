const {model}=require('./local.cjs')
const {model:vision}=require('./vision.cjs')
const check=(ok,message,required=true)=>{
 console.log((ok?'OK':required?'CHECK':'OPTIONAL')+'  '+message)
 if(!ok&&required)process.exitCode=1
}
async function run(){
 const [major,minor]=process.versions.node.split('.').map(Number)
 check(major>22||major===22&&minor>=3,'Node '+process.version+' · '+process.platform+' '+process.arch+' · use Node 24 or 26')
 check(!process.getuid||process.getuid()!==0,'Run PostgreSQL as a regular user')
 for(const name of Object.keys(require('./package.json').dependencies)){
   try{require.resolve(name);check(true,name)}catch{check(false,name+' needs npm ci')}
 }
 try{
   const r=await fetch('http://127.0.0.1:11434/api/tags',{signal:AbortSignal.timeout(3000)})
   const {models}=await r.json()
   const find=tag=>models.find(m=>m.name===tag||m.name===tag+':latest')
   check(!!find(model),'Local text model · '+model+(find(model)?'':' · run ollama pull '+model))
   check(!!find(vision),'Local vision tag · '+vision,false)
 }catch{check(false,'Start Ollama on port 11434 and try again.')}
 console.log('The demo uses loopback ports 3767 and 55432. Run npm start once.')
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
