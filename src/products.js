import {ean} from './catalog.js'
import {balance} from './stock.js'
import {fail} from './auth.js'

function cleanField(value,limit,label){
  const text=typeof value==='string'?value.normalize('NFC').trim().replace(/\s+/g,' '):''
  if(!text||text.length>limit||/[\u0000-\u001f]/.test(text))fail(400,label+' alanına 1–'+limit+' karakter girin.')
  return text
}

export async function manageProduct(db,user,input){
  if(user.role!=='sorumlu')fail(403,'Ürünleri yalnızca depo sorumlusu yönetebilir.')
  if(input.action==='remove'){
    if(typeof input.sku!=='string'||!/^MK-\d{3,10}$/.test(input.sku))fail(400,'Ürün kodunu kontrol edin.')
    // Silme yerine arşivle. Sıfır stok koşulu ve yazma tek SQL deyimidir.
    const row=await db.prepare(`WITH b AS (${balance})
      UPDATE products SET archived=1 WHERE sku=? AND archived=0
      AND NOT EXISTS (SELECT 1 FROM b WHERE b.sku=products.sku AND b.qty<>0)
      RETURNING sku`).bind(input.sku).first()
    if(row)return row
    const prev=await db.prepare('SELECT sku,archived FROM products WHERE sku=?').bind(input.sku).first()
    if(!prev)fail(404,'Ürün bulunamadı.')
    if(prev.archived)return {sku:prev.sku}
    fail(409,'Ürünü kaldırmak için tüm konumlardaki stok sıfır olmalı.')
  }
  const {key,opening,minimum}=input
  if(input.action!=='add'||typeof key!=='string'||!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(key))
    fail(400,'Geçersiz ürün isteği.')
  const name=cleanField(input.name,70,'Ürün adı')
  const category=cleanField(input.category||'Genel',36,'Kategori')
  if(![opening,minimum].every(n=>Number.isInteger(n)&&n>=0&&n<=9999))
    fail(400,'Açılış stoğu ve eşik 0 ile 9999 arasında tam sayı olmalı.')

  // Aynı anda iki başvuru aynı sırayı okursa benzersiz ürün kodu ilkini seçer.
  // Diğeri yeni sırayla dener. Ürün ve üç konum tek işlemde yazılır.
  for(let attempt=0;attempt<5;attempt++){
    const {id}=await db.prepare('SELECT MAX(CAST(substr(sku,4) AS INTEGER))-99 AS id FROM products').first()
    if(!id||id>999999999)fail(409,'Ürün kodu aralığı doldu.')
    const sku='MK-'+(100+id),barcode=ean(id)
    const results=await db.batch([
      db.prepare(`INSERT INTO products(sku,barcode,name,category,icon,create_key)
        SELECT ?,?,?,?,'box',? WHERE NOT EXISTS(
          SELECT 1 FROM products WHERE archived=0 AND name=? COLLATE NOCASE
        ) ON CONFLICT DO NOTHING`).bind(sku,barcode,name,category,key,name),
      db.prepare(`INSERT INTO inventory(sku,location,bin,opening,minimum)
        SELECT p.sku,l.id,substr('ASI',l.id,1)||'-'||?,
          CASE WHEN l.id=1 THEN ? ELSE 0 END, CASE WHEN l.id=3 THEN 0 ELSE ? END
        FROM products p CROSS JOIN locations l WHERE p.create_key=? AND p.sku=?
        ON CONFLICT(sku,location) DO NOTHING`).bind(String(id),opening,minimum,key,sku),
      db.prepare(`SELECT p.sku,p.barcode,p.name,p.category,p.archived,i.opening,i.minimum
        FROM products p JOIN inventory i ON i.sku=p.sku AND i.location=1
        WHERE p.create_key=?`).bind(key),
      db.prepare('SELECT sku FROM products WHERE archived=0 AND name=? COLLATE NOCASE').bind(name)
    ])
    const row=results[2].results[0]
    if(row){
      if(row.archived||row.name!==name||row.category!==category||row.opening!==opening||row.minimum!==minimum)
        fail(409,'Bu istek numarası kullanıldı. Ürün listesini kontrol edin.')
      return row
    }
    if(results[3].results.length)fail(409,'Bu adla bir ürün var. Farklı bir ürünse adını veya gramajını belirtin.')
  }
  fail(409,'Ürün listesi değişti. Yeniden deneyin.')
}
