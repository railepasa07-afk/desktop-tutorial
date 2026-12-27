import {accounts} from './catalog.js'
import {fail} from './auth.js'

export function contacts(user){
  return user.role==='sorumlu'?accounts.filter(a=>a!=='sorumlu'):['sorumlu']
}
export async function sendMessage(db,user,{key,recipient,body}){
  if(!contacts(user).includes(recipient))fail(403,'Bu kullanıcıya mesaj gönderemezsiniz.')
  if(typeof key!=='string'||!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(key))
    fail(400,'Mesaj numarasını kontrol edin.')
  if(typeof body!=='string'||!body.trim()||body.trim().length>1000||body.includes('\0'))
    fail(400,'Mesaj 1–1000 karakter olmalı.')
  const text=body.trim()
  const sent=await db.prepare(`INSERT INTO messages(sender,recipient,body,request_id,created)
    VALUES(?,?,?,?,?) ON CONFLICT(request_id) DO NOTHING RETURNING id`)
    .bind(user.username,recipient,text,key,Date.now()).first()
  if(sent)return sent
  const old=await db.prepare('SELECT id,sender,recipient,body FROM messages WHERE request_id=?').bind(key).first()
  if(old?.sender===user.username&&old.recipient===recipient&&old.body===text)return {id:old.id}
  fail(409,'Bu numara başka bir mesajda kullanıldı.')
}

export async function markSeen(db,user,{peer,through}){
  if(!Number.isSafeInteger(through)||through<1)fail(400,'Geçersiz kayıt.')
  if(peer!==undefined){
    if(!contacts(user).includes(peer))fail(403,'Bu konuşmaya erişiminiz yok.')
    await db.prepare('UPDATE messages SET seen=1 WHERE recipient=? AND sender=? AND seen=0 AND id<=?')
      .bind(user.username,peer,through).run()
  }else{
    await db.prepare(`INSERT INTO alert_reads(username,through_id)
      SELECT a.username,m.id FROM movements m JOIN access a ON a.location=m.location
      WHERE a.username=? AND m.id=?
      ON CONFLICT(username) DO UPDATE SET through_id=MAX(through_id,excluded.through_id)`)
      .bind(user.username,through).run()
  }
  return {ok:true}
}
