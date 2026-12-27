import {esc,icon} from './view.js'
import {tag} from './tag.js'

const $=id=>document.getElementById(id)
export function productTools({dialog,save,data,here,modal}){
  function add(){
    dialog('Ürün ekle',`<form id="newProduct">
      <label for="productName">Ürün adı</label>
      <input id="productName" placeholder="Örn. Portakal suyu 1 L" required maxlength="70">
      <label for="category">Kategori (isteğe bağlı)</label>
      <input id="category" placeholder="Genel" maxlength="36">
      <label for="opening">Ana Depo açılış stoğu (adet)</label>
      <input id="opening" inputmode="numeric" pattern="[0-9]{1,4}" maxlength="4" value="0" required>
      <label for="minimum">Kritik stok eşiği (adet)</label>
      <input id="minimum" inputmode="numeric" pattern="[0-9]{1,4}" maxlength="4" value="5" required>
      <p class="catalogHelp">Satış Rafı ve İade Alanı sıfır adetle açılır. Ürün kodu ve EAN-13 barkodu otomatik oluşturulur.</p>
      <div id="error" role="alert"></div>
      <button class="primary">Ürünü kaydet</button></form>`)
    let key=crypto.randomUUID()
    $('newProduct').oninput=()=>{key=crypto.randomUUID();$('error').textContent=''}
    $('newProduct').onsubmit=async e=>{
      e.preventDefault()
      const name=$('productName').value.trim()
      if(!name){$('error').textContent='Ürün adını yazın.';return}
      const p=await save({action:'add',key,name,category:$('category').value.trim(),
        opening:Number($('opening').value),minimum:Number($('minimum').value)})
      if(p)show(p,true)
    }
  }
  function show(p,created=false){
    const svg=tag(p)
    dialog(created?'Ürün eklendi':'Barkod etiketi',`
      <article id="tag"><h3>${esc(p.name)}</h3><small>${p.sku} · ${esc(p.category)}</small>${svg}</article>
      <div class="tagActions"><a class="download" download="${p.sku}.svg" href="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}">Barkodu indir</a>
      <button class="primary" id="printTag">Yazdır</button></div>
      ${created?'<p class="catalogHelp">Ana Depo açılış stoğu '+p.opening+' adet. Etiketi daha sonra ürün kartından açabilirsiniz.</p>':''}`)
    $('printTag').onclick=()=>window.print()
  }
  function remove(p){
    const rows=data().stock.filter(r=>r.sku===p.sku)
    const blocked=rows.some(r=>r.qty!==0)
    dialog('Ürünü kaldır',`<h3 class="removeName">${esc(p.name)}</h3>
      <div class="stockSummary">${rows.map(r=>`<div class="row">${esc(here(r.location))}<b>${r.qty} adet</b></div>`).join('')}</div>
      <p>${blocked?'Bu ürünün stoğu var. Kaldırmak için tüm konumlardaki stok sıfır olmalı.':'Ürün tüm konumlardan kaldırılacak. Eski hareketler korunacak ve barkod başka ürüne verilmeyecek.'}</p>
      <div id="error" role="alert"></div><div class="tagActions">
      <button id="cancelRemove">${blocked?'Kapat':'Vazgeç'}</button>
      ${blocked?'':'<button id="confirmRemove" class="danger">Ürünü kaldır</button>'}</div>`)
    $('cancelRemove').onclick=()=>modal.close()
    if(!blocked)$('confirmRemove').onclick=async()=>{
      if(await save({action:'remove',sku:p.sku}))modal.close()
    }
  }
  function controls(p,manager){
    modal.insertAdjacentHTML('beforeend',`<div class="productActions">
      <button id="showTag">${icon('scan')}Barkod</button>
      ${manager?'<button id="removeProduct">Ürünü kaldır</button>':''}</div>`)
    $('showTag').onclick=()=>show(p)
    if(manager)$('removeProduct').onclick=()=>remove(p)
  }
  return {add,controls}
}
