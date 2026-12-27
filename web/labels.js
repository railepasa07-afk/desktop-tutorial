import {tag} from './tag.js'
import {catalog} from './products.js'
import {esc} from './view.js'
const print=document.getElementById('print')
const labels=document.getElementById('labels')
print.onclick=()=>window.print()
async function render(){
  try{
    const response=await fetch('/api/state')
    let items=catalog
    if(response.ok){
      const data=await response.json()
      items=data.stock.filter(p=>p.location===1)
    }else if(response.status===401){
      document.querySelector('h1').textContent='Örnek barkodlar'
    }else throw new Error()
    labels.innerHTML=items.map(p=>'<article><b>'+esc(p.name)+'</b>'+tag(p)+'</article>').join('')||'Henüz ürün yok.'
    print.disabled=!items.length
  }catch{
    labels.textContent='Barkodlar alınamadı. Lütfen sayfayı yenileyin.'
  }
}
print.disabled=true
render()
