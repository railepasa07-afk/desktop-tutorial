import {catalog} from "../src/catalog.js"
import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync} from 'node:fs'
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'}
const assets={}
assets["/products.js"]=["text/javascript","export const catalog="+JSON.stringify(catalog.map(({name,barcode})=>({name,barcode})))]
for(const file of readdirSync('web')){
  const ext=file.split('.').pop()
  if(!mime[ext])continue
  assets[file==='index.html'?'/':'/'+file]=[mime[ext],readFileSync('web/'+file,'utf8')]
}
// Bağımlılıksız tek Worker modülü. İstemciye yalnızca web/ içeriği servis edilir.
const code=['catalog','auth','stock','communication','products','worker'].map(name=>readFileSync('src/'+name+'.js','utf8')
  .replace(/^import .*$/gm,'').replace(/^export (?!default)/gm,'')).join('\n')
mkdirSync('dist/server',{recursive:true})
cpSync('.openai','dist/.openai',{recursive:true})
cpSync('drizzle','dist/drizzle',{recursive:true})
writeFileSync('dist/server/index.js','const assets='+JSON.stringify(assets)+';\n'+code)
