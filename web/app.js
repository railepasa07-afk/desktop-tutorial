import {productTools} from './catalog.js'
import {icon,esc,labels,product,badge,low,fold} from './view.js'
import {communication} from './communication.js'
import {startCamera} from './barcode.js'
const $=id=>document.getElementById(id),modal=$('modal')
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
$('scan').setAttribute('aria-label','Barkod oku')
let generation=0,requestNumber=0,refreshing=false,chatMode=false,formSnapshot=null
let data,place=1,historyMode=false,filter='all',byKind='',byUser='',timer,busy=false
const here=id=>data.locations.find(l=>l.id===id)?.name||'Diğer konum'
const stock=()=>data.stock.filter(p=>p.location===place)
const find=sku=>stock().find(p=>p.sku===sku)
const past=sku=>find(sku)||data.archived?.find(p=>p.sku===sku&&p.location===place)
const options=(rows,selected)=>rows.map(([v,label])=>`<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(label)}</option>`).join('')
const pendingKey=()=> 'rafiz:'+data.user.username
function toast(msg){
  clearTimeout(timer);$('toast').hidden=false;$('toast').textContent=msg
  timer=setTimeout(()=>$('toast').hidden=true,5500)
}
function signedOut(message=''){
  modal.close();$('dashboard').hidden=true;$('login').hidden=false;$('loginError').textContent=message
  generation++;requestNumber++;refreshing=false;busy=false
  data=null;chatMode=false;formSnapshot=null
  $('warehouse').hidden=false;$('messenger').hidden=true
  $('list').replaceChildren();$('pending').replaceChildren();modal.replaceChildren()
  $('search').value='';place=1;filter='all';historyMode=false;byKind=byUser=''
  $('toast').hidden=$('offline').hidden=true
  $('chat').classList.remove('active')
  comm.reset()
}
async function api(path,body){
  const session=generation
  const headers=body?{'Content-Type':'application/json'}:{}
  if(data)headers['X-Rafiz-User']=data.user.username
  const r=await fetch('/api/'+path,{method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
    headers,signal:AbortSignal.timeout(12000)})
  const json=await r.json()
  if(session!==generation)throw new Error('Eski oturum')
  if(!r.ok){
    if(r.status===401&&path!=='login')signedOut(json.error)
    throw Object.assign(new Error(json.error),{status:r.status})
  }
  return json
}
const describe=e=>e.status?e.message:'Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.'
const comm=communication({api,dialog,load,toast,describe,modal,openChat,active:()=>chatMode})
async function load(background=false){
  if(background&&(!data||busy||refreshing))return
  const run=++requestNumber,session=generation
  refreshing=true
  try{
    const next=await api('state'+(background?'?since='+encodeURIComponent(data.revision):''))
    if(run!==requestNumber||session!==generation)return
    $('offline').hidden=true
    if(next.unchanged)return
    const prev=data
    data=next
    if(!data.locations.some(l=>l.id===place))place=data.locations[0].id
    if(!prev){
      $('who').innerHTML=icon('user')+esc(data.user.username)
      $('who').title=data.user.role==='sorumlu'?'Depo sorumlusu':'Depo personeli'
      $('location').innerHTML=options(data.locations.map(l=>[l.id,l.name]),place)
      $('login').hidden=true;$('dashboard').hidden=false
    }
    if(!prev||!background||prev.revision.split('.').slice(1,4).join('.')!==data.revision.split('.').slice(1,4).join('.')){
      render()
      if(modal.open&&formSnapshot&&$('action')){
        const p=data.stock.find(it=>it.sku===formSnapshot.sku&&it.location===formSnapshot.location)
        if(!p){
          modal.close();toast('Bu ürün katalogdan kaldırıldı.')
        }else if(p.version!==formSnapshot.version){
          $('error').textContent='Stok değişti. Güncel miktar '+p.qty+' adet. Ürünü yeniden açıp kontrol edin.'
          $('action').querySelector('button.primary').disabled=true
        }else $('amount').dispatchEvent(new Event('input'))
      }
    }
    comm.update(data,prev)
  }catch(err){
    if(run===requestNumber&&data)$('offline').hidden=false
    if(!background)throw err
  }finally{if(run===requestNumber)refreshing=false}
}
setInterval(()=>load(true),2000)
window.addEventListener('online',()=>load(true))
document.addEventListener('visibilitychange',()=>{if(!document.hidden){load(true);comm.focus()}})
$('eye').onclick=()=>{
  const show=$('password').type==='password'
  $('password').type=show?'text':'password'
  $('eye').setAttribute('aria-label',show?'Parolayı gizle':'Parolayı göster')
}
$('loginForm').onsubmit=async e=>{
  e.preventDefault()
  const btn=e.submitter;btn.disabled=true
  try{
    await api('login',{username:$('username').value.trim().toLowerCase(),password:$('password').value})
    $('password').value='';$('password').type='password';$('loginError').textContent=''
    await load()
  }catch(err){$('loginError').textContent=describe(err)}
  finally{btn.disabled=false}
}
$('logout').onclick=async()=>{
  try{
    await api('logout',{});signedOut();$('username').value=''
  }catch(e){toast(describe(e))}
}
function openChat(peer){
  chatMode=true;$('messenger').hidden=false;$('warehouse').hidden=true
  $('inventory').classList.remove('active');$('history').classList.remove('active');$('chat').classList.add('active')
  comm.open(peer)
}
$('chat').onclick=()=>openChat()
function change(history){
  comm.leave()
  chatMode=false;$('messenger').hidden=true;$('warehouse').hidden=false;$('chat').classList.remove('active')
  historyMode=history;filter='all';byKind=byUser='';$('search').value='';render()
  load().catch(e=>toast(describe(e)))
}
$('inventory').onclick=()=>change(false)
$('history').onclick=()=>change(true)
$('location').onchange=e=>{place=Number(e.target.value);change(historyMode)}
$('refresh').onclick=()=>load().then(()=>toast('Stok bilgileri güncellendi.')).catch(e=>toast(describe(e)))
$('search').oninput=drawList
$('search').onkeydown=e=>{
  if(e.key!=='Enter')return
  const q=fold(e.target.value)
  const hit=stock().find(p=>q===p.barcode||q===fold(p.sku))
  if(hit&&!historyMode)openProduct(hit.sku)
}
function render(){
  $('title').textContent=historyMode?'Hareketler':'Stoklar'
  $('inventory').classList.toggle('active',!chatMode&&!historyMode)
  $('history').classList.toggle('active',!chatMode&&historyMode)
  $('metrics').hidden=historyMode;$('scan').hidden=historyMode
  $('addProduct').hidden=historyMode||data.user.role!=='sorumlu'
  const products=stock()
  const metrics=[['box','Ürün çeşidi',products.length],['stack','Toplam adet',products.reduce((n,p)=>n+p.qty,0)],['alert','Kritik stok',products.filter(low).length]]
  $('metrics').innerHTML=metrics.map(([i,t,n])=>`<div class="metric"><span>${icon(i)}</span><small>${t}</small><b>${n}</b></div>`).join('')
  const filters=$('filters')
  if(!historyMode){
    filters.innerHTML=[['all','Tümü'],['critical','Kritik stok'],['zero','Tükenenler']].map(([key,title])=>`<button data-filter="${key}" class="${filter===key?'active':''}">${title}</button>`).join('')
    filters.querySelectorAll('button').forEach(btn=>btn.onclick=()=>{filter=btn.dataset.filter;render()})
  }else{
    const users=[...new Set(data.history.map(h=>h.username))]
    filters.innerHTML=`<select id="kind" aria-label="İşlem türü">${options([['','Tüm işlemler'],...Object.entries(labels)],byKind)}</select>
    <select id="actor" aria-label="Kullanıcı">${options([['','Tüm kullanıcılar'],...users.map(u=>[u,u])],byUser)}</select>`
    $('kind').onchange=e=>{byKind=e.target.value;drawList()}
    $('actor').onchange=e=>{byUser=e.target.value;drawList()}
  }
  showPending();drawList()
}
function drawList(){
  const query=fold($('search').value)
  const matches=p=>p&&fold(p.sku+' '+p.name+' '+p.barcode+' '+p.bin).includes(query)
  const list=$('list')
  list.className=historyMode?'':'grid'
  if(historyMode){
    const rows=data.history.filter(h=>(h.location===place||h.destination===place)&&matches(past(h.sku))
      &&(!byKind||byKind===h.kind)&&(!byUser||byUser===h.username))
    list.innerHTML=rows.map(h=>{
      const d=h.destination===place?h.amount:h.delta
      const prev=h.destination===place?h.target_was:h.was
      const details=(h.destination?here(h.location)+' → '+here(h.destination):here(place))
      const date=new Date(h.created).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'})
      return `<article class="event"><div class="row"><b>${labels[h.kind]} · ${esc(past(h.sku).name)}</b>
        <strong class="qty">${d>0?'+':''}${d} adet</strong></div>
        <p>${details} &nbsp; ${prev} → ${prev+d} adet</p>
        <small>#${h.id} &nbsp; ${esc(h.username)} · ${date}</small>${h.note?'<p>'+esc(h.note)+'</p>':''}</article>`
    }).join('')
    if(rows.length)list.insertAdjacentHTML('afterbegin','<p class="hint">Son 250 hareket içinde '+rows.length+' kayıt</p>')
  }else{
    list.innerHTML=stock().filter(p=>matches(p)&&(filter==='all'||(filter==='critical'?low(p):!p.qty))).map(p=>
      `<article class="card" tabindex="0" role="button" data-sku="${p.sku}">${product(p)}<div class="row"><b class="qty">${p.qty} <small>adet</small></b>${badge(p)}</div></article>`).join('')
    list.querySelectorAll('.card').forEach(card=>{
      card.onclick=()=>openProduct(card.dataset.sku)
      card.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();card.click()}}
    })
  }
  if(!list.children.length){
    list.className='empty'
    list.innerHTML=`<h3>${historyMode?'Hareket bulunamadı':'Ürün bulunamadı'}</h3><p>${query?'Aramayı ve filtreleri kontrol edin.':'Bu seçim için kayıt yok.'}</p>`
  }
}
function dialog(title,html){
  modal.innerHTML=`<div class="actionbar"><h2>${title}</h2><button id="close" aria-label="Kapat">${icon('close')}</button></div>${html}`
  $('close').onclick=()=>modal.close()
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
modal.oncancel=e=>{if(busy)e.preventDefault()}
function showPending(){
  const box=$('pending')
  box.replaceChildren()
  const stored=sessionStorage.getItem(pendingKey())
  if(!stored)return
  const p=JSON.parse(stored)
  box.innerHTML=`${esc(p.sku)} için ${labels[p.kind].toLocaleLowerCase('tr')} işlemi doğrulanamadı. Aynı işlem numarasıyla tekrar deneyin. <button id="retry">Tekrar dene</button>`
  $('retry').onclick=()=>send(p)
}
async function send(payload){
  if(busy)return
  busy=true
  const key=pendingKey()
  sessionStorage.setItem(key,JSON.stringify(payload))
  modal.querySelectorAll('button,input,select').forEach(x=>x.disabled=true)
  let message=''
  try{
    const result=await api('record',payload)
    sessionStorage.removeItem(key)
    modal.close()
    message=(result.repeated?'Önceden kaydedildi. ':labels[payload.kind]+' kaydedildi. ')+
      here(payload.location)+' '+result.after+' adet'+(result.target!==null?', '+here(payload.destination)+' '+result.target+' adet':'')
  }catch(e){
    if(e.status&&e.status<500&&e.status!==401)sessionStorage.removeItem(key)
    message=describe(e);modal.close()
  }finally{busy=false}
  if(!data)return
  showPending()
  try{await load()}catch{message+=' Liste güncellenemedi. Yenile düğmesine basın.'}
  toast(message)
}
function openProduct(sku,kind='out'){
  if(sessionStorage.getItem(pendingKey()))return toast('Önce bekleyen işlemin sonucunu kontrol edin.')
  const roles=data.user.role==='sorumlu'
  const p=kind==='return'?data.stock.find(r=>r.sku===sku&&r.location===3):find(sku)
  if(!p)return toast('Ürün artık katalogda yok.')
  formSnapshot=p
  const required=kind==='count'||kind==='move'||p.location===3
  const allowed=k=>(k!=='count'&&k!=='return'||roles)&&!(place===3&&k==='in')
  const targets=data.locations.filter(l=>l.id!==place)
  dialog('Stok işlemi',`${product(p,true)}
    <div class="balance"><div>${here(p.location)}<br><small>${p.minimum?'Kritik eşik '+p.minimum+' adet':'Eşik kapalı'}</small></div>
    <b>${p.qty} adet</b> ${badge(p)}</div>
    <div class="quick">${Object.entries(labels).filter(([k])=>allowed(k)).map(([k,v])=>`<button data-kind="${k}" class="${k===kind?'active':''}">${v}</button>`).join('')}</div>
    <form id="action">
    ${kind==='move'?`<label for="target">Hedef konum</label><select id="target">${options(targets.map(l=>[l.id,l.name]))}</select>`:''}
    <label for="amount">${kind==='count'?'Sayılan miktar':'Miktar'} (adet)</label>
    <div class="step"><button type="button" id="minus" aria-label="Azalt">−</button>
    <input id="amount" inputmode="numeric" required maxlength="4" value="${kind==='count'?p.qty:1}">
    <button type="button" id="plus" aria-label="Artır">+</button></div>
    <label for="note">${kind==='count'?'Sayım gerekçesi (zorunlu)':required?'Açıklama (zorunlu)':'Açıklama (isteğe bağlı)'}</label>
    <input id="note" maxlength="160" ${required?'required':''} placeholder="${({out:'Örn. Kasa satışı',in:'Örn. Mal kabul',move:'Örn. Raf takviyesi',return:'Örn. Hasarlı ambalaj',count:'Örn. Kırık ambalaj'})[kind]}">
    <div id="result" aria-live="polite"></div><div id="error" role="alert"></div>
    <button class="primary" type="submit">${({out:'Çıkışı onayla',in:'Girişi onayla',move:'Transferi onayla',return:'İadeyi onayla',count:'Sayımı kaydet'})[kind]}</button></form>`)
  productsUI.controls(p,roles)
  modal.querySelectorAll('[data-kind]').forEach(btn=>btn.onclick=()=>openProduct(sku,btn.dataset.kind))
  const amt=$('amount'),min=kind==='count'?0:1
  function check(){
    const n=Number(amt.value),target=Number($('target')?.value)||null
    const dest=data.stock.find(r=>r.sku===sku&&r.location===target)
    const after=kind==='count'?n:p.qty+(['in','return'].includes(kind)?n:-n)
    let error=''
    if(data.stock.find(r=>r.sku===sku&&r.location===p.location).version!==p.version)error='Stok değişti. Ürünü yeniden açıp kontrol edin.'
    else if(!/^\d{1,4}$/.test(amt.value)||n<min)error='Miktar '+min+' ile 9999 arasında tam sayı olmalı.'
    else if(after<0)error='Yetersiz stok. En fazla '+p.qty+' adet çıkarabilirsiniz.'
    else if(after>9999||(dest&&dest.qty+n>9999))error='Konum kapasitesi 9999 adet.'
    $('error').textContent=error
    $('result').textContent=error?'':here(p.location)+' '+p.qty+' → '+after+' adet'+
      (dest?' / '+here(target)+' '+dest.qty+' → '+(dest.qty+n)+' adet':'')+
      (kind==='count'?' (fark '+(n-p.qty)+')':'')
    return !error
  }
  $('minus').onclick=()=>{amt.value=Math.max(min,(Number(amt.value)||0)-1);check()}
  $('plus').onclick=()=>{amt.value=Math.min(9999,(Number(amt.value)||0)+1);check()}
  amt.oninput=check
  if($('target'))$('target').onchange=check
  check()
  $('note').oninvalid=()=>{$('error').textContent='Devam etmek için açıklama yazın.'}
  $('note').oninput=check
  $('action').onsubmit=e=>{
    e.preventDefault()
    if(!check())return
    const note=$('note').value.trim()
    if(kind==='count'&&note.length<3){$('error').textContent='Sayım için en az üç karakterlik bir gerekçe yazın.';return}
    if(required&&!note){$('error').textContent='Devam etmek için açıklama yazın.';$('note').focus();return}
    send({sku,location:p.location,kind,destination:Number($('target')?.value)||null,
      amount:Number(amt.value),version:p.version,note,key:crypto.randomUUID()})
  }
}
async function saveProduct(payload){
  if(busy||data?.user.role!=='sorumlu')return
  busy=true
  const controls=modal.querySelectorAll('button,input')
  controls.forEach(el=>el.disabled=true)
  try{
    const p=await api('product',payload)
    if(payload.action==='add'){
      place=1;$('location').value='1';filter='all';$('search').value=p.sku
    }else{
      $('search').value='';filter='all'
    }
    try{await load()}catch{if(data)toast('Kayıt tamamlandı. Liste güncellenemedi.')}
    if(!data)return
    if(payload.action==='remove')toast('Ürün katalogdan kaldırıldı.')
    return p
  }catch(e){
    if($('error'))$('error').textContent=describe(e)
  }finally{
    busy=false;controls.forEach(el=>el.disabled=false)
  }
}
const productsUI=productTools({dialog,save:saveProduct,data:()=>data,here,modal})
$('addProduct').onclick=()=>productsUI.add()
$('scan').onclick=()=>{
  dialog('Barkod oku',`<video playsinline muted autoplay></video>
    <p id="cameraInfo" role="status">Kamerayı ürünün EAN-13 barkoduna tutun.</p>
    <form id="manual"><div class="field"><input id="code" aria-label="Barkod numarası" inputmode="numeric" placeholder="13 haneli barkod" required><button class="primary">Bul</button></div></form>`)
  const video=modal.querySelector('video'),info=$('cameraInfo')
  function select(code){
    const p=stock().find(r=>r.barcode===code)
    if(!p){info.textContent='Barkod bulunamadı. Numarayı kontrol edin veya ürün adıyla arayın.';return false}
    stop();openProduct(p.sku);return true
  }
  const stop=startCamera(video,select,()=>{video.hidden=true;info.textContent='Kamera açılamadı. İzinleri kontrol edin veya barkodu yazın.'})
  modal.addEventListener('close',stop,{once:true})
  $('manual').onsubmit=e=>{e.preventDefault();select($('code').value.trim())}
}
load().catch(e=>signedOut(e.status===401?'':describe(e)))
