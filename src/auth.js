export async function hash(value){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
export function fail(status,message){throw Object.assign(new Error(message),{status})}

function cookie(req,id,age){
  const secure=new URL(req.url).protocol==='https:'?'; Secure':''
  return 'rafiz_sid='+id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age+secure
}
async function digest(req){
  return hash(req.headers.get('Cookie')?.match(/(?:^|; *)rafiz_sid=([a-f0-9-]{36})(?:;|$)/)?.[1]||'')
}
export async function login(req,env,data){
  const db=env.DB, now=Date.now()
  const client=await hash(req.headers.get('CF-Connecting-IP')||'localhost')
  const {username,password}=data
  if(typeof password!=='string'||typeof username!=='string'||password.length>100) fail(400,'Giriş bilgilerini kontrol edin.')
  const block=await db.prepare('SELECT failed FROM attempts WHERE client=? AND until_ms>?').bind(client,now).first()
  if(block?.failed>=10) fail(429,'Çok fazla deneme. Birkaç dakika sonra tekrar deneyin.')
  const expected=username==='sorumlu'?env.SORUMLU_HASH:username==='personel'?env.PERSONEL_HASH:null
  const value=await hash(username+':'+password)
  if(!expected||value!==expected){
    await db.prepare(`INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(client) DO UPDATE SET
      failed=CASE WHEN until_ms<=? THEN 1 ELSE failed+1 END, until_ms=excluded.until_ms`)
      .bind(client,now+180000,now).run()
    fail(401,'Kullanıcı adı veya parola hatalı.')
  }
  await seed(db)
  const id=crypto.randomUUID()
  await db.batch([
    db.prepare('DELETE FROM attempts WHERE client=? OR until_ms<=?').bind(client,now),
    db.prepare('DELETE FROM sessions WHERE expires<=? OR digest=?').bind(now,await digest(req)),
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').bind(await hash(id),username,now+14400000)
  ])
  return cookie(req,id,14400)
}
export async function logout(req,db){
  await db.prepare('DELETE FROM sessions WHERE digest=?').bind(await digest(req)).run()
  return cookie(req,'',0)
}
export async function current(req,db){
  const user=await db.prepare(`SELECT u.* FROM users u JOIN sessions s ON u.username=s.username
    WHERE s.digest=? AND s.expires>?`).bind(await digest(req),Date.now()).first()
  if(!user) fail(401,'Oturum açmanız gerekiyor. Lütfen tekrar giriş yapın.')
  return user
}
import {seed} from './catalog.js'
