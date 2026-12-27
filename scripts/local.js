import './build.js'
import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {accounts} from '../src/catalog.js'
import {verifier} from '../src/auth.js'
import {openDb} from './sqlite.js'
const {default:worker}=await import('../dist/server/index.js')
const env={DB:openDb(process.env.RAFIZ_DB||'rafiz.sqlite')}
for(const user of accounts){
  const key=user.toUpperCase()+'_PASSWORD'
  const pass=process.env[key]||randomBytes(9).toString('base64url')
  env[user.toUpperCase()+'_HASH']=await verifier(user,pass)
  if(!process.env[key])console.log('Yerel demo • '+user+'  '+pass)
}
const arg=name=>process.argv.includes(name)?process.argv[process.argv.indexOf(name)+1]:undefined
const port=Number(arg('--port')||process.env.PORT||3000)
createServer(async(req,res)=>{
  try{
    const data=[]
    for await(const chunk of req)data.push(chunk)
    const scheme=req.headers['x-forwarded-proto']==='https'?'https':'http'
    const host=req.headers['x-forwarded-host']||req.headers.host
    const r=await worker.fetch(new Request(scheme+'://'+host+req.url,{
      method:req.method,headers:req.headers,body:data.length?Buffer.concat(data):undefined
    }),env)
    res.writeHead(r.status,Object.fromEntries(r.headers))
    res.end(Buffer.from(await r.arrayBuffer()))
  }catch(err){console.error(err.message);res.writeHead(500);res.end()}
}).listen(port,arg('--host')||process.env.HOST||(process.env.PORT?'0.0.0.0':'127.0.0.1'),()=>console.log('http://localhost:'+port))
