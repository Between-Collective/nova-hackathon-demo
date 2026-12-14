const fs=require('node:fs'),path=require('node:path')
const file=path.join(__dirname,'orbit-settings.json')
function settings(){
 const config=JSON.parse(fs.readFileSync(file,'utf8'))
 if(!Number.isFinite(config.temperature)||config.temperature<0||config.temperature>1||
   !Number.isInteger(config.maxTokens)||config.maxTokens<64||config.maxTokens>1200||
   typeof config.citeSources!=='boolean'||typeof config.style!=='string'||config.style.length>1400)throw Error('Check orbit-settings.json. Use temperature 0–1, maxTokens 64–1200 and a short style instruction.')
 return config
}
if(require.main===module){
 const config=settings()
 const profile=process.argv[2]
 if(profile==='baseline')Object.assign(config,{temperature:0.65,citeSources:false,style:'Answer conversationally.'})
 else if(profile==='precise')Object.assign(config,{temperature:0.1,citeSources:true,style:'Lead with the answer. Use short sentences and plain text. Preserve names, amounts, dates and reference codes exactly. Distinguish registrations from check-ins. If a number is missing, say you cannot verify it. For document questions, the app appends the source. Give just the answer.'})
 else if(profile)throw Error('Choose baseline or precise')
 if(profile)fs.writeFileSync(file,JSON.stringify(config,null,2)+'\n')
 console.log(config)
}
module.exports=settings
