import {esc,icon} from './view.js'
const $=id=>document.getElementById(id)
const time=t=>new Date(t).toLocaleString('tr-TR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
const short=n=>n>99?'99+':String(n)
const title=user=>user==='sorumlu'?'Depo sorumlusu':user
const avatar=user=>`<span class="portrait">${user==='sorumlu'?'DS':'P'+user.slice(-1)}</span>`

export function communication({api,dialog,load,toast,describe,modal,openChat,active}){
  let data,peer,session=0,reading=new Set(),drafts=new Map(),retries=new Map()
  const draft=$('draft'),thread=$('thread')
  const dashboard=$('dashboard'),viewport=window.visualViewport
  let followLast=true
  // iOS'ta ekran klavyesi görsel alanı küçültür, 100dvh değişmeyebilir.
  function fitChat(){
    if(!active())return
    const h=viewport?.height||window.innerHeight
    dashboard.style.setProperty('--chat-height',h+'px')
    dashboard.style.setProperty('--chat-top',Math.max(0,viewport?.offsetTop||0)+'px')
    dashboard.classList.toggle('chat-compact',h<540)
    dashboard.classList.toggle('chat-short',h<290&&window.innerHeight-h>90)
  }
  function leave(){
    dashboard.classList.remove('chat-open','chat-compact','chat-short')
    dashboard.style.removeProperty('--chat-height')
    dashboard.style.removeProperty('--chat-top')
  }
  viewport?.addEventListener('resize',fitChat)
  viewport?.addEventListener('scroll',fitChat)
  window.addEventListener('resize',fitChat)
  if(window.ResizeObserver){
    new ResizeObserver(()=>{
      if(active()&&followLast)thread.scrollTop=thread.scrollHeight
    }).observe(thread)
  }
  const unread=sender=>data.messages.filter(m=>!m.seen&&m.recipient===data.user.username&&(!sender||m.sender===sender))
  const chatVisible=()=>active()&&!document.hidden&&!modal.open
  const optKey=()=> 'rafiz:notifications:'+data.user.username
  const optIn=()=> 'Notification' in window&&Notification.permission==='granted'&&localStorage.getItem(optKey())==='on'
  const updateCount=(el,n)=>{
    el.textContent=short(n);el.hidden=!n
  }
  function reset(){
    leave()
    session++;data=null;peer=null;draft.value='';draft.disabled=$('sendChat').disabled=false
    for(const id of ['notices','thread','msgError','chatTop','peers'])$(id).replaceChildren()
    reading=new Set();drafts=new Map();retries=new Map()
  }
  function notice(label,body,type,onclick){
    const el=document.createElement('button')
    el.className='notice '+type
    el.innerHTML=icon(type==='message'?'chat':'bell')+`<div><b>${esc(label)}</b><p>${esc(body)}</p></div>`
    el.onclick=()=>{el.remove();onclick()}
    const area=$('notices')
    area.prepend(el)
    if(area.children.length>3)area.lastElementChild.remove()
    setTimeout(()=>el.remove(),6500)
  }
  function alertDetails(a){
    const p=data.stock.concat(data.archived||[]).find(p=>p.sku===a.sku&&p.location===a.location)
    const location=data.locations.find(l=>l.id===a.location).name
    return {label:a.qty===0?'Stok tükendi':'Kritik stok',body:`${p.name} · ${location} · ${a.qty} adet`}
  }
  async function notify(a){
    const {label,body}=alertDetails(a)
    notice(label,body,a.qty?'critical':'depleted',showBell)
    if(!optIn())return
    const options={body,tag:'rafiz-'+data.user.username+'-'+a.id,icon:'/mark.svg'}
    try{
      if('serviceWorker' in navigator){
        const reg=await navigator.serviceWorker.getRegistration()
        if(reg?.active){await reg.showNotification(label,options);return}
      }
      new Notification(label,options)
    }catch{ /* Uygulama içi uyarı ve bildirim geçmişi daima kullanılabilir. */ }
  }
  function configureNotifications(){
    const button=$('enableAlerts')
    if(!button)return
    button.hidden=!('Notification' in window)
    if(button.hidden)return
    button.textContent=optIn()?'Tarayıcı bildirimlerini kapat':'Tarayıcı bildirimlerini aç'
    button.onclick=async()=>{
      try{
        const key=optKey()
        if(optIn())localStorage.removeItem(key)
        else{
          const perm=await Notification.requestPermission()
          if(perm!=='granted'){
            $('notifyHelp').textContent='Tarayıcıdan izin verilmedi. Site içindeki bildirimler açık.'
            return
          }
          if('serviceWorker' in navigator)await navigator.serviceWorker.register('/notify.js').catch(()=>{})
          localStorage.setItem(key,'on')
        }
        configureNotifications()
      }catch{if($('notifyHelp'))$('notifyHelp').textContent='Bu tarayıcıda yalnızca site içi bildirimler kullanılabilir.'}
    }
  }
  function alertsList(){
    const list=$('alertList')
    if(!list)return
    list.innerHTML=data.alerts.map(a=>{
      const {label,body}=alertDetails(a)
      return `<article class="alarm ${a.id>data.alertSeen?'new':''}"><div class="row"><b class="${a.qty?'amber':'red'}">${label}</b><small>${time(a.created)}</small></div>
      <p>${esc(body)}</p></article>`
    }).join('')||'<div class="empty"><h3>Yeni stok uyarısı yok</h3><p>Bir ürün kritik seviyeye düştüğünde veya tükendiğinde burada görünür.</p></div>'
    $('markAlerts').hidden=!data.alerts.some(a=>a.id>data.alertSeen)
  }
  function showBell(){
    dialog('Stok bildirimleri',`<div id="notifyControls"><button id="enableAlerts" hidden></button>
      <p id="notifyHelp">Site açıkken yeni uyarılar otomatik gelir.</p></div>
      <button id="markAlerts">${icon('tick')}Tümünü okundu işaretle</button><div id="alertList"></div>`)
    configureNotifications()
    alertsList()
    $('markAlerts').onclick=async e=>{
      e.currentTarget.disabled=true
      try{await api('seen',{through:data.alerts[0].id});await load()}
      catch(err){if(data&&$('notifyHelp'))$('notifyHelp').textContent=describe(err)}
      finally{if($('markAlerts'))$('markAlerts').disabled=false}
    }
  }
  $('bell').onclick=showBell

  async function markRead(){
    if(!data||!peer||!chatVisible()||reading.has(peer))return
    if(thread.scrollHeight-thread.scrollTop-thread.clientHeight>60)return
    const last=unread(peer).at(-1)
    if(!last)return
    const person=peer,group=reading
    group.add(person)
    try{
      await api('seen',{peer:person,through:last.id})
      await load(true)
    }catch{ /* Bir sonraki kontrolde yeniden denenir. */ }
    finally{group.delete(person)}
  }
  thread.onscroll=()=>{
    if(!active())return
    followLast=thread.scrollHeight-thread.scrollTop-thread.clientHeight<60
    markRead()
  }
  modal.addEventListener('close',()=>{if(data)markRead()})
  function drawChat(changed=false){
    const peers=$('peers')
    peers.hidden=data.peers.length===1
    peers.innerHTML=data.peers.map(u=>{
      const n=unread(u).length
      return `<button type="button" data-peer="${u}" aria-pressed="${peer===u}">${avatar(u)}${title(u)}${n?'<span class="counter">'+short(n)+'</span>':''}</button>`
    }).join('')
    peers.querySelectorAll('button').forEach(b=>b.onclick=()=>open(b.dataset.peer))
    $('chatTop').innerHTML=avatar(peer)+`<div><b>${title(peer)}</b><small>${icon('lock')}Özel görüşme</small></div>`
    const rows=data.messages.filter(m=>m.sender===peer||m.recipient===peer)
    if(changed)followLast=true
    const html=rows.map(m=>{
      const mine=m.sender===data.user.username
      return `<div class="bubble ${mine?'mine':'theirs'}"><p>${esc(m.body)}</p><small>${time(m.created)}${mine?(m.seen?' · Okundu':' · Gönderildi'):''}</small></div>`
    }).join('')||`<div class="empty">${icon('chat')}<h3>Henüz mesaj yok</h3><p>${title(peer)} ile ilk konuşmayı başlatın.</p></div>`
    if(thread.innerHTML!==html)thread.innerHTML=html
    if(followLast)thread.scrollTop=thread.scrollHeight
    markRead()
  }
  function open(person){
    dashboard.classList.add('chat-open')
    fitChat()
    if(peer)drafts.set(peer,draft.value)
    peer=person||peer||unread().at(-1)?.sender||data.peers[0]
    draft.value=drafts.get(peer)||''
    $('msgError').textContent=''
    drawChat(true)
  }
  draft.onkeydown=e=>{
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('composer').requestSubmit()}
  }
  $('composer').onsubmit=async e=>{
    e.preventDefault()
    if(draft.disabled)return
    const body=draft.value.trim(),recipient=peer,run=session
    if(!body){$('msgError').textContent='Göndermek için bir mesaj yazın.';return}
    const old=retries.get(recipient)
    const msg=old?.body===body?old:{recipient,body,key:crypto.randomUUID()}
    retries.set(recipient,msg)
    draft.disabled=$('sendChat').disabled=true
    $('msgError').textContent=''
    try{
      await api('message',msg)
      if(session!==run)return
      retries.delete(recipient);drafts.delete(recipient)
      if(recipient===peer)draft.value=''
      await load().catch(()=>{})
      if(session===run&&recipient===peer){
        followLast=true
        thread.scrollTop=thread.scrollHeight
      }
    }catch(err){
      if(session===run)$('msgError').textContent=describe(err)
    }finally{
      if(session===run){
        draft.disabled=$('sendChat').disabled=false
        if(peer===recipient&&chatVisible())draft.focus({preventScroll:true})
      }
    }
  }
  function update(next,prev){
    data=next
    updateCount($('msgCount'),unread().length)
    updateCount($('alarmCount'),data.alerts.filter(a=>a.id>data.alertSeen).length)
    if(prev){
      for(const a of data.alerts.filter(a=>a.id>(prev.alerts[0]?.id||0)&&a.id>data.alertSeen).reverse())notify(a)
      for(const m of unread().filter(m=>m.id>(prev.messages.at(-1)?.id||0))){
        if(!chatVisible()||peer!==m.sender)notice('Yeni mesaj',title(m.sender),'message',()=>openChat(m.sender))
      }
    }
    if(active())drawChat()
    if(modal.open&&$('alertList'))alertsList()
  }
  return {update,reset,open,leave,focus:markRead}
}
