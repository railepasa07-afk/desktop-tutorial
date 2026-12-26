import {encode} from './barcode.js'
import {catalog} from './products.js'
document.getElementById('print').onclick=()=>window.print()
document.getElementById('labels').innerHTML=catalog.map(p=>{
  const bars=[...encode(p.barcode)].map((v,i)=>v==='1'?'<rect x="'+(i+12)+'" width="1" height="33"/>':'').join('')
  return '<article><b>'+p.name+'</b><svg viewBox="0 0 119 34" shape-rendering="crispEdges">'+bars+'</svg><small>'+p.barcode+'</small></article>'
}).join('')
