const paths={
  plus:'M12 4v16M4 12h16',
  bell:'M5 10a7 7 0 0 1 14 0c0 4 2 5 2 7H3c0-2 2-3 2-7M10 20q2 3 4 0M12 2v1',
  chat:'M21 12a9 9 0 0 1-9 9q-2 0-4-1l-5 1 1-5a9 9 0 1 1 17-4M8 10h8m-8 4h5',
  tick:'m5 12 4 4L19 6',
  mute:'M3 3l18 18M9 4a7 7 0 0 1 10 6v2M5 9v1c0 4-2 5-2 7h13M10 20q2 3 4 0',
  user:'M20 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  eye:'M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  scan:'M3 8V4h4M17 4h4v4M3 16v4h4M17 20h4v-4M7 9v6M11 9v6m3-6v6m3-6v6',
  box:'m3 7 9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10 M8 4.5l9 5',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l4 2',
  logout:'M10 4H4v16h6M10 12h11m-4-4 4 4-4 4',
  pin:'M12 22S4 14 4 10a8 8 0 0 1 16 0c0 4-8 12-8 12M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
  refresh:'M20 10a8 8 0 1 0-1 7M20 4v6h-6',
  stack:'m2 7 10-5 10 5-10 5z M2 12l10 5 10-5M2 17l10 5 10-5',
  alert:'M12 3 2 21h20z M12 10v4m0 3v.3',
  close:'M6 6l12 12M18 6 6 18'
}
export const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`
export const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const labels={out:'Çıkış',in:'Giriş',move:'Transfer',return:'İade',count:'Sayım'}
const colors={box:'#2b856f',milk:'#5395cf',rice:'#54997f',oil:'#90aa35',coffee:'#9e5536',pasta:'#e77d50',water:'#48998d',lentil:'#d75734',honey:'#e49e28',tea:'#aa463e',egg:'#c99763',yogurt:'#4286b4',flour:'#8d78bc'}
function art(key){
  const c=colors[key]
  const shapes={
    box:'<path d="M5 13 24 4l19 9v21L24 44 5 34z"/><path d="M5 13l19 9 19-9M24 22v22M15 9l19 9v8" fill="none" stroke="white" stroke-width="2"/>',
    milk:'<path d="M13 14l7-8h12l4 8v29H13z" fill="#fff"/><path d="M13 14l7-8h12l4 8zm0 16q6-6 12-1t11-1v15H13zM20 3h12v4H20z"/><path d="M29 14l3-7 4 7v29h-7" opacity=".35"/><circle cx="22" cy="21" r="4"/>',
    oil:'<path d="M20 4h9v10q6 2 6 9v21H14V23q0-7 6-9z"/><path d="M19 3h11v5H19" fill="#344f38"/><path d="M14 22h21v16H14z" fill="#ffdf76"/><ellipse cx="25" cy="30" rx="4" ry="6"/>',
    egg:'<path fill="#fff" d="M8 30q4-30 12-11 6-18 13 0 9-10 9 11z"/><path d="M4 25h40l-4 13H8z"/><path d="M4 27h40" stroke="#fff" stroke-width="3"/>',
    honey:'<rect x="10" y="13" width="28" height="29" rx="6"/><path d="M12 7h24v7H12z" fill="#6e4931"/><path d="M11 20h26v14H11z" fill="#ffdf8f"/><circle cx="24" cy="27" r="5"/>',
    yogurt:'<path d="M8 13h32l-5 29H13z" fill="white"/><path d="M6 9h36v7H6zm6 20q13 5 25-5l-2 18H13z"/>'
  }
  shapes.water=shapes.oil
  const shape=shapes[key]||'<path d="M10 6h28l-1 6q5 15 0 27l1 4H10l1-4q-5-12 0-27z"/><path d="M10 11h28M10 38h28" stroke="#fff" opacity=".7" stroke-width="2"/><ellipse cx="24" cy="24" rx="11" ry="9" fill="#fff2ca"/><path d="M22 29q-5-8 6-10-1 8-6 10"/>'
  return `<span class="art"><svg viewBox="0 0 48 48" aria-hidden="true" fill="${c}">${shape}</svg></span>`
}
export const product=(p,full=false)=>`<div class="product">${art(p.icon)}<div><h3>${esc(p.name)}</h3><small>${p.sku} &nbsp; / &nbsp; ${p.bin}${full?'<br>'+p.barcode:''}</small></div></div>`
export const low=p=>p.minimum>0&&p.qty<=p.minimum
export const badge=p=>p.qty===0?'<span class="status none">Tükendi</span>':low(p)?'<span class="status low">Kritik</span>':'<span class="status">Yeterli</span>'
export const fold=v=>v.trim().toLocaleLowerCase('tr').replaceAll('ı','i').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
