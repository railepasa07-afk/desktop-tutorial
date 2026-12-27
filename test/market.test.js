import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import '../scripts/build.js'
import {openDb} from '../scripts/sqlite.js'
import {accounts} from '../src/catalog.js'
import {verifier} from '../src/auth.js'
import {catalog} from '../src/catalog.js'
import {encode,decodeLine} from '../web/barcode.js'
const {default:worker}=await import('../dist/server/index.js')
async function demo(file){
  const env={DB:openDb(file)}
  const passwords={}
  for(const u of accounts){
    passwords[u]=crypto.randomUUID()
    env[u.toUpperCase()+'_HASH']=await verifier(u,passwords[u])
  }
  function client(){
    let cookie=''
    async function api(url,body,status=200){
      const request=new Request('https://demo.test/api/'+url,{
        method:body?'POST':'GET',headers:{cookie,'Content-Type':'application/json',Origin:'https://demo.test'},
        body:body?JSON.stringify(body):undefined
      })
      const res=await worker.fetch(request,env)
      if(Array.isArray(status)){
        assert.ok(status.includes(res.status))
        return res.status
      }
      assert.equal(res.status,status,url+' '+res.status)
      if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
      return res.json()
    }
    return {
      api,login:(username='personel1')=>api('login',{username,password:passwords[username]}),
      state:()=>api('state'),post:(update={},status=200)=>api('record',{
        key:crypto.randomUUID(),sku:'MK-101',kind:'out',location:1,amount:3,version:0,...update
      },status)
    }
  }
  const staff=client(),manager=client()
  await staff.login();await manager.login('sorumlu')
  return {staff,manager,client,env}
}
const qty=async(c,id=1)=>(await c.state()).stock.find(s=>s.sku==='MK-101'&&s.location===id).qty
test('T01 Giriş ve eşik',async()=>{
  const {staff}=await demo()
  assert.equal((await staff.post({kind:'in',amount:6})).after,30)
  assert.equal(await qty(staff),30)
})
test('T02 Yetersiz stok',async()=>{
  const {staff}=await demo()
  await staff.post({amount:25},409)
  assert.equal(await qty(staff),24);assert.equal((await staff.state()).history.length,0)
})
test('T03 Tek transfer ve toplamın korunması',async()=>{
  const {staff}=await demo()
  await staff.post({kind:'move',note:'Raf takviyesi',destination:2,amount:4})
  assert.deepEqual([await qty(staff),await qty(staff,2)],[20,12])
  assert.equal((await staff.state()).history.length,1)
})
test('T04 Yetkisiz sayım ve iade alanı',async()=>{
  const {staff,manager}=await demo()
  await staff.post({kind:'count',note:'sayım'},403)
  await staff.post({kind:'move',note:'Raf takviyesi',destination:3},403)
  assert.equal((await staff.state()).locations.length,2)
  assert.equal((await manager.state()).locations.length,3)
  assert.equal(await qty(staff),24)
})
test('T05 Dosyayı kapatıp yeni bağlantıyla aç',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'rafiz-')),file=join(dir,'a.sqlite')
  try{
    const a=await demo(file);await a.staff.post();a.env.DB.close()
    const b=await demo(file);assert.equal(await qty(b.staff),21);b.env.DB.close()
  }finally{rmSync(dir,{recursive:true,force:true})}
})
test('T06 Aynı anahtarla yeniden deneme ve farklı içerik',async()=>{
  const {staff}=await demo(),key=crypto.randomUUID()
  const first=await staff.post({key})
  const retry=await staff.post({key})
  assert.equal(first.id,retry.id);assert.equal(retry.repeated,true)
  await staff.post({key,amount:1},409);assert.equal(await qty(staff),21)
})
test('T07 İki hesabın son 24 adede eşzamanlı talebi',async()=>{
  const {staff,manager}=await demo()
  const results=await Promise.all([staff,manager].map(c=>c.post({amount:24},[200,409])))
  assert.deepEqual(results.sort(),[200,409])
  assert.equal((await staff.state()).history.length,1);assert.equal(await qty(staff),0)
})
test('T08 Sorumlu sayımı, fark ve kullanıcı izi',async()=>{
  const {manager}=await demo()
  await manager.post({kind:'count',amount:20,note:'Kırık ambalaj'})
  const [m]=(await manager.state()).history
  assert.deepEqual([m.delta,m.username,m.note],[-4,'sorumlu','Kırık ambalaj'])
})
test('T09 Sıfır, kesir, metin ve negatif miktar',async()=>{
  const {staff}=await demo()
  for(const amount of [0,1.5,'3',-2])await staff.post({amount},400)
  assert.equal(await qty(staff),24)
})
test('T10 Aynı konuma transfer',async()=>{
  const {staff}=await demo()
  await staff.post({kind:'move',note:'Raf takviyesi',destination:1},400)
})
test('T11 Kapasite ve gerekçesiz sayım',async()=>{
  const {manager}=await demo()
  await manager.post({kind:'in',amount:9999},409)
  await manager.post({kind:'count',amount:0,note:'  '},400)
  assert.equal((await manager.state()).history.length,0)
})
test('T12 Çıkış, kritik eşik ve eski sürüm',async()=>{
  const {manager,staff}=await demo()
  await staff.post({amount:19})
  const p=(await manager.state()).stock[0]
  assert.equal(p.qty,p.minimum)
  await manager.post({kind:'count',amount:14,note:'Yeniden sayım'},409)
  assert.equal(await qty(manager),5)
})
test('T13 Bilinmeyen kod ve kapalı oturum',async()=>{
  const {staff,client}=await demo()
  await staff.post({sku:'MK-999'},404)
  await staff.api('logout',{});await staff.api('state',undefined,401)
  await client().api('login',{username:'personel',password:crypto.randomUUID()},401)
})
test('T14 On iki EAN-13 örneğini düz, ters ve hatalı okut',()=>{
  for(const p of catalog){
    function line(code){return [...encode(code)].flatMap(v=>Array(4).fill(v==='1'?20:238))}
    const row=line(p.barcode)
    assert.equal(decodeLine(row),p.barcode)
    assert.equal(decodeLine(row.reverse()),p.barcode)
    assert.equal(decodeLine(line(p.barcode.slice(0,12)+(Number(p.barcode[12])+1)%10)),undefined)
  }
})
test('T15 Hedef kapasitesi doluysa iki tarafı da koru',async()=>{
  const {staff}=await demo()
  await staff.post({kind:'in',location:2,amount:9991})
  await staff.post({kind:'move',note:'Raf takviyesi',destination:2},409)
  assert.deepEqual([await qty(staff),await qty(staff,2)],[24,9999])
})
test('T16 Oturum süresi dolduğunda kaydı engelle',async()=>{
  const {staff,env}=await demo()
  env.DB.prepare('UPDATE sessions SET expires=0').run()
  await staff.post({},401)
  assert.equal(env.DB.prepare('SELECT count(*) AS n FROM movements').first().n,0)
})

test('T17 Transfer ve iade açıklaması, iade yetkisi ve miktarı',async()=>{
  const {staff,manager}=await demo()
  for(const note of ['', '  \t ']){
    await staff.post({kind:'move',destination:2,note},400)
    for(const kind of ['return','in','out'])await manager.post({kind,location:3,note},400)
  }
  const ret={kind:'return',location:3,note:'  Ambalaj hasarlı  '}
  await staff.post(ret,403)
  assert.equal((await manager.state()).history.length,0)
  const first=await manager.post(ret)
  assert.equal(await qty(manager,3),3)
  const event=(await manager.state()).history[0]
  assert.equal(event.note,'Ambalaj hasarlı')
  assert.equal(event.username,'sorumlu')
  await manager.post({...ret,version:first.id,amount:2})
  assert.equal(await qty(manager,3),5)
  assert.equal(await qty(manager,1),24)
})

test('T18 Üç personel ve sorumlu arasında özel, tekil mesajlar',async()=>{
  const {staff,manager,client}=await demo(),second=client(),third=client()
  await second.login('personel2');await third.login('personel3')
  const msg={key:crypto.randomUUID(),recipient:'sorumlu',body:'Raf takviyesi gerekli.'}
  await staff.api('message',{...msg,recipient:'personel2'},403)
  await staff.api('message',{...msg,body:' \n '},400)
  const sent=await staff.api('message',msg)
  assert.equal((await staff.api('message',msg)).id,sent.id)
  await staff.api('message',{...msg,body:'Başka metin'},409)
  await second.api('message',{...msg,key:crypto.randomUUID(),body:'Sayım tamamlandı.'})
  const inbox=(await manager.state()).messages
  assert.equal(inbox.length,2)
  assert.equal(inbox.find(m=>m.id===sent.id).seen,0)
  await manager.api('seen',{peer:'personel1',through:sent.id})
  const read=(await manager.state()).messages
  assert.ok(read.find(m=>m.sender==='personel1').seen>0)
  assert.equal(read.find(m=>m.sender==='personel2').seen,0)
  await manager.api('message',{key:crypto.randomUUID(),recipient:'personel1',body:'Geliyorum.'})
  const mine=(await staff.state()).messages
  assert.equal(mine.length,2)
  assert.equal(mine.find(m=>m.sender==='sorumlu').body,'Geliyorum.')
  assert.equal((await second.state()).messages.length,1)
  assert.equal((await third.state()).messages.length,0)
})

test('T19 Kritik ve tükenen stok, ikinci eşik geçişi ve kişisel okuma',async()=>{
  const {staff,manager}=await demo()
  let version=0
  async function change(kind,amount){
    const result=await staff.post({kind,amount,version})
    version=result.id
    return version
  }
  const low=await change('out',19)
  await change('out',1)
  const empty=await change('out',4)
  await change('in',8)
  const again=await change('out',3)
  const events=async c=>(await c.state()).alerts.filter(a=>a.sku==='MK-101'&&a.location===1)
    .sort((a,b)=>a.id-b.id).map(a=>[a.id,a.qty])
  const expected=[[low,5],[empty,0],[again,5]]
  assert.deepEqual(await events(manager),expected)
  assert.deepEqual(await events(staff),expected)
  await manager.api('seen',{through:again})
  assert.equal((await manager.state()).alertSeen,again)
  assert.ok((await staff.state()).alertSeen<low)
})

test('T20 Değişiklik kontrolü, sürüm ve kullanıcı yalıtımı',async()=>{
  const {staff,manager,client}=await demo()
  const other=client()
  await other.login('personel3')
  const poll=async(c,s)=>c.api('state?since='+s.revision)
  const start=await staff.state()
  assert.equal((await poll(staff,start)).unchanged,true)
  const m=await manager.state()
  await other.api('message',{recipient:'sorumlu',key:crypto.randomUUID(),body:'Selam'})
  assert.equal((await poll(staff,start)).unchanged,true)
  assert.equal((await poll(manager,m)).messages.length,1)
  await manager.post({amount:1})
  assert.equal((await poll(staff,start)).stock[0].qty,23)
  await staff.post({amount:1},409)
})

test('T21 Önceki kullanıcı ve stok hareketi korunurken eski girişler kapanır',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'rafiz-')),file=join(dir,'v1.sqlite')
  try{
    const db=openDb(file)
    db.prepare("INSERT INTO users VALUES('personel','personel')").run()
    db.prepare("INSERT INTO locations VALUES(1,'Ana Depo')").run()
    db.prepare("INSERT INTO products VALUES('MK-101','2900000000018','Tam Yağlı Süt 1 L','Süt ürünleri','milk')").run()
    db.prepare("INSERT INTO inventory VALUES('MK-101',1,'A-01',24,5)").run()
    db.prepare("INSERT INTO movements(request_id,username,sku,location,kind,amount,was,delta,note,created) VALUES('old','personel','MK-101',1,'out',3,24,-3,'',1)").run()
    db.close()
    const {staff,client,env}=await demo(file)
    assert.equal(await qty(staff),21)
    assert.equal((await staff.state()).history[0].username,'personel')
    await client().api('login',{username:'personel',password:'old'},401)
    const sid=crypto.randomUUID()
    const {hash}=await import('../src/auth.js')
    env.DB.prepare("INSERT INTO sessions VALUES(?,'sorumlu',?)").bind(await hash(sid),Date.now()+90000).run()
    const response=await worker.fetch(new Request('https://demo.test/api/state',{headers:{cookie:'rafiz_sid='+sid+'; rafiz_v2='+sid}}),env)
    assert.equal(response.status,401)
    env.DB.close()
  }finally{rmSync(dir,{recursive:true,force:true})}
})
