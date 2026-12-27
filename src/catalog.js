// Tüm etiketler örnek veridir. EAN-13 son basamağı ilk 12 haneden türetilir.
export function ean(n) {
  const base = '290' + String(n).padStart(9,'0')
  const sum = [...base].reduce((s,d,i)=>s+Number(d)*(i%2?3:1),0)
  return base + (10-sum%10)%10
}

const items = [
  ['Tam Yağlı Süt 1 L','Süt ürünleri','milk',24,8,5],
  ['Baldo Pirinç 1 kg','Bakliyat','rice',4,9,5],
  ['Sızma Zeytinyağı 1 L','Temel gıda','oil',18,5,4],
  ['Türk Kahvesi 100 g','İçecek','coffee',32,11,6],
  ['Penne Makarna 500 g','Temel gıda','pasta',48,6,6],
  ['Doğal Maden Suyu 200 ml','İçecek','water',60,20,10],
  ['Kırmızı Mercimek 1 kg','Bakliyat','lentil',12,3,4],
  ['Çiçek Balı 450 g','Kahvaltılık','honey',0,4,3],
  ['Demlik Çay 500 g','İçecek','tea',16,8,4],
  ['Köy Yumurtası 10’lu','Kahvaltılık','egg',10,5,4],
  ['Yoğurt 1 kg','Süt ürünleri','yogurt',6,2,6],
  ['Buğday Unu 1 kg','Temel gıda','flour',25,10,5]
]
export const catalog=items.map(([name,category,icon,main,shelf,minimum],i)=>({
  sku:'MK-'+(101+i),barcode:ean(i+1),name,category,icon,main,shelf,minimum
}))
export const locations=['Ana Depo','Satış Rafı','İade Alanı']

export const accounts=['personel1','personel2','personel3','sorumlu']
export async function seed(db) {
  // Eski hareketlerin kullanıcı anahtarı korunur. Yeni hesaplar ilk girişte birlikte kurulur.
  if (await db.prepare("SELECT 1 FROM users WHERE username='personel3'").first()) return
  const batch=[]
  const add=(sql,...args)=>batch.push(db.prepare('INSERT OR IGNORE INTO '+sql).bind(...args))
  for (const name of accounts) add('users VALUES (?,?)',name,name==='sorumlu'?'sorumlu':'personel')
  locations.forEach((name,i)=>{
    add('locations VALUES (?,?)',i+1,name)
    for (const user of i<2?accounts:['sorumlu']) add('access VALUES (?,?)',user,i+1)
  })
  catalog.forEach(({sku,barcode,name,category,icon,main,shelf,minimum},i)=>{
    add('products(sku,barcode,name,category,icon) VALUES (?,?,?,?,?)',sku,barcode,name,category,icon)
    ;[main,shelf,0].forEach((opening,j)=>{
      const bin='ASI'[j]+'-'+String(i+1).padStart(2,'0')
      add('inventory VALUES (?,?,?,?,?)',sku,j+1,bin,opening,j===2?0:minimum)
    })
  })
  await db.batch(batch)
}
