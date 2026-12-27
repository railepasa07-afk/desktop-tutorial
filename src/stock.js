import {contacts} from './communication.js'
import {fail} from './auth.js'

// Tek kayıt hem kaynak düşümünü hem hedef artışını temsil eder.
// Sürüm, ürünün bu konuma dokunan son hareketinin sıra numarasıdır.
export const balance=`SELECT i.*,
  i.opening+COALESCE(SUM(CASE WHEN m.location=i.location THEN m.delta ELSE m.amount END),0) AS qty,
  COALESCE(MAX(m.id),0) AS version
  FROM inventory i LEFT JOIN movements m ON m.sku=i.sku AND (m.location=i.location OR m.destination=i.location)
  GROUP BY i.sku,i.location`

// İki saniyelik kontrolde stok ve sohbetleri yalnızca sürüm değiştiğinde aktar.
export async function state(db,user,since){
  const who=user.username
  const q=sql=>db.prepare(sql).bind(who)
  const head=await q(`WITH actor AS (SELECT ? AS name)
    SELECT (SELECT COALESCE(MAX(id),0) FROM movements m WHERE EXISTS
      (SELECT 1 FROM access a WHERE a.username=actor.name AND (a.location=m.location OR a.location=m.destination))) AS stock,
      (SELECT COUNT(*) FROM products) AS total, (SELECT SUM(archived) FROM products) AS removed,
      (SELECT COALESCE(MAX(id),0) FROM messages WHERE sender=actor.name OR recipient=actor.name) AS chat,
      (SELECT COUNT(*) FROM messages WHERE seen=0 AND (sender=actor.name OR recipient=actor.name)) AS unread,
      COALESCE((SELECT through_id FROM alert_reads WHERE username=actor.name),0) AS alertSeen FROM actor`).first()
  const revision=[who,head.stock,head.total,head.removed,head.chat,head.unread,head.alertSeen].join('.')
  if(revision===since)return {unchanged:true}
  const peers=contacts(user)
  const [locations,rows,actions,alerts,...threads]=await db.batch([
    q('SELECT l.* FROM locations l JOIN access a ON a.location=l.id WHERE a.username=? ORDER BY l.id'),
    q(`WITH b AS (${balance}) SELECT b.*,p.name,p.category,p.barcode,p.icon,p.archived FROM b
      JOIN products p ON p.sku=b.sku JOIN access a ON a.location=b.location
      WHERE a.username=? ORDER BY b.location,p.sku`),
    q(`SELECT m.id,m.sku,m.username,CASE WHEN m.location=3 AND m.kind='in' THEN 'return' ELSE m.kind END AS kind,
      m.location,m.destination,m.amount,m.delta,m.was,m.target_was,m.note,m.created
      FROM movements m JOIN access a ON a.location=m.location
      WHERE a.username=? AND (m.destination IS NULL OR EXISTS(
        SELECT 1 FROM access WHERE username=a.username AND location=m.destination)) ORDER BY m.id DESC LIMIT 250`),
    // Hareketin önceki ve sonraki bakiyesi aynı kayıtta. İki sorgu arasında
    // art arda gelen kritik seviye ve tükenme ayrı ayrı görülebilir.
    q(`SELECT m.id,m.sku,m.location,m.was+m.delta AS qty,i.minimum,m.created
      FROM movements m JOIN access a ON a.location=m.location
      JOIN inventory i ON i.location=m.location AND i.sku=m.sku
      WHERE a.username=? AND m.delta<0 AND
        ((m.was>0 AND m.was+m.delta=0) OR
         (m.was>i.minimum AND m.was+m.delta>0 AND m.was+m.delta<=i.minimum))
      ORDER BY m.id DESC LIMIT 100`),
    ...peers.map(peer=>db.prepare(`SELECT id,sender,recipient,body,created,seen FROM messages
      WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?) ORDER BY id DESC LIMIT 150`)
      .bind(who,peer,peer,who))
  ])
  return {user,revision,locations:locations.results,stock:rows.results.filter(p=>!p.archived),
    archived:rows.results.filter(p=>p.archived),history:actions.results,
    peers,messages:threads.flatMap(t=>t.results).sort((a,b)=>a.id-b.id),
    alertSeen:head.alertSeen,alerts:alerts.results}
}

function receipt(row){
  return {id:row.id,after:row.was+row.delta,target:row.destination?row.target_was+row.amount:null}
}

export async function record(db,user,input){
  const {key,sku,location,amount,version,destination=null}=input
  const isReturn=input.kind==='return'
  if(isReturn&&location!==3)fail(400,'İadeleri İade Alanı’na kaydedin.')
  const kind=isReturn?'in':input.kind
  const note=typeof input.note==='string'?input.note.trim():''
  if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(key)||typeof key!=='string'||
    typeof sku!=='string'||!/^MK-\d{3,10}$/.test(sku)||!['in','out','move','count'].includes(kind)||
    !Number.isSafeInteger(location)||!Number.isSafeInteger(version)||version<0)
    fail(400,'Ürün, işlem ve konum bilgilerini kontrol edin.')
  if(kind==='count'&&user.role!=='sorumlu') fail(403,'Sayımı yalnızca depo sorumlusu düzeltebilir.')
  if(!Number.isInteger(amount)||amount<(kind==='count'?0:1)||amount>9999)
    fail(400,'Geçerli bir tam sayı girin. Üst sınır 9999 adet.')
  if(note.length>160 || (kind==='count' && note.length<3)) fail(400,'Sayım gerekçesi 3–160 karakter olmalı. Diğer notlar en çok 160 karakter olabilir.')
  if(kind==='move' ? !Number.isInteger(destination)||destination===location : destination!==null)
    fail(400,'Transfer için farklı bir hedef seçin.')
  const allowed=await db.prepare(`SELECT COUNT(*) AS n FROM access WHERE username=? AND location IN (?,?)`)
    .bind(user.username,location,destination).first()
  if(allowed.n!==(kind==='move'?2:1)) fail(403,'Bu konumda işlem yetkiniz yok.')

  if(!note&&(kind==='move'||location===3))
    fail(400,kind==='move'?'Transfer için açıklama yazın.':'İade için açıklama yazın.')

  // Kontrol ve yazma aynı SQL deyimi içinde yapılır. Önce okuyup sonra ayrı bir
  // istekle güncellemek, son ürünü iki kişiye birden verebilirdi.
  const result=await db.prepare(`WITH b AS (${balance}),
    form AS (SELECT ? AS k,? AS n,? AS dest,? AS who)
    INSERT INTO movements(request_id,username,sku,location,destination,kind,amount,was,delta,target_was,note,created)
    SELECT ?,who,s.sku,s.location,dest,k,n,s.qty,
      CASE k WHEN 'in' THEN n WHEN 'count' THEN n-s.qty ELSE -n END,t.qty,?,?
    FROM form JOIN b s ON s.sku=? AND s.location=?
    LEFT JOIN b t ON t.location=dest AND t.sku=s.sku
    WHERE s.version=? AND EXISTS (SELECT 1 FROM products WHERE sku=s.sku AND archived=0) AND
      (k NOT IN ('move','out') OR s.qty>=n) AND
      (k<>'in' OR s.qty+n<=9999) AND (k<>'move' OR t.qty+n<=9999) AND
      EXISTS (SELECT 1 FROM access WHERE username=who AND location=s.location) AND
      (dest IS NULL OR EXISTS (SELECT 1 FROM access WHERE username=who AND location=dest)) AND
      (k<>'count' OR EXISTS(SELECT 1 FROM users WHERE username=who AND role='sorumlu'))
    ON CONFLICT(request_id) DO NOTHING RETURNING *`)
    .bind(kind,amount,destination,user.username,key,note,Date.now(),sku,location,version).first()
  if(result) return receipt(result)
  const old=await db.prepare('SELECT * FROM movements WHERE request_id=?').bind(key).first()
  if(old){
    if(old.username!==user.username||old.sku!==sku||old.location!==location||old.kind!==kind||
      old.destination!==destination||old.amount!==amount||old.note!==note)
      fail(409,'Bu işlem numarası başka bir kayıt için kullanıldı.')
    return {...receipt(old),repeated:true}
  }
  const current=await db.prepare(`WITH b AS (${balance}) SELECT b.* FROM b JOIN products p ON p.sku=b.sku WHERE b.sku=? AND b.location=? AND p.archived=0`).bind(sku,location).first()
  if(!current) fail(404,'Ürün bu konumda bulunamadı.')
  if(current.version!==version) fail(409,'Stok değişti. Güncel miktarı kontrol edip yeniden onaylayın.')
  if(['out','move'].includes(kind)&&amount>current.qty)fail(409,'Yetersiz stok. Kullanılabilir miktar '+current.qty+' adet.')
  fail(409,'Konum kapasitesi en fazla 9999 adettir.')
}
