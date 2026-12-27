import {sendMessage,markSeen} from './communication.js'
import {login,current,logout,fail} from './auth.js'
import {manageProduct} from './products.js'
import {state,record} from './stock.js'

export default {
  async fetch(req,env){
    const url=new URL(req.url), path=url.pathname
    const headers=new Headers({
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(self)',
      'Content-Security-Policy':"default-src 'self'; frame-ancestors 'self'; base-uri 'none'; object-src 'none'; img-src 'self' data:; media-src 'self' blob:"
    })
    const reply=(body,status=200)=>Response.json(body,{status,headers})
    try{
      if(req.method==='GET' && Object.hasOwn(assets,path)){
        const [mime,body]=assets[path]
        headers.set('Content-Type',mime+'; charset=utf-8')
        return new Response(body,{headers})
      }
      const db=env.DB
      if(req.method==='GET'&&path==='/api/state')return reply(await state(db,await current(req,db),url.searchParams.get('since')))
      if(req.method!=='POST'||!['/api/login','/api/logout','/api/record','/api/message','/api/seen','/api/product'].includes(path))fail(404,'Adres bulunamadı.')
      const origin=req.headers.get('Origin')
      if(origin&&origin!==url.origin)fail(403,'Geçersiz istek kaynağı.')
      if(!req.headers.get('Content-Type')?.startsWith('application/json'))fail(415,'JSON bekleniyor.')
      if(Number(req.headers.get('content-length'))>8192)fail(413,'İstek çok büyük.')
      const data=await req.json().catch(()=>null)
      if(!data||typeof data!=='object')fail(400,'Eksik istek.')
      if(path==='/api/product')return reply(await manageProduct(db,await current(req,db),data))
      if(path==='/api/message')return reply(await sendMessage(db,await current(req,db),data))
      if(path==='/api/seen')return reply(await markSeen(db,await current(req,db),data))
      if(path==='/api/record')return reply(await record(db,await current(req,db),data))
      headers.set('Set-Cookie',path==='/api/login'?await login(req,env,data):await logout(req,db))
      return reply({ok:true})
    }catch(e){
      if(e.status>=400&&e.status<500)return reply({error:e.message},e.status)
      console.error('Rafiz',path,e.message)
      return reply({error:'Kayıt durumu doğrulanamadı. Aynı isteği tekrar deneyin.'},500)
    }
  }
}
