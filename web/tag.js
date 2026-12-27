import {encode} from './barcode.js'
import {esc} from './view.js'

// İki kenarda 12 modül boşluk bırak. İndirilen dosya da aynı kodu taşır.
export function tag(p){
  const bars=[...encode(p.barcode)].map((v,i)=>v==='1'?'<rect x="'+(i+12)+'" y="3" width="1" height="35"/>':'').join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="EAN-13 ${p.barcode}" width="476" height="192" viewBox="0 0 119 48">
    <title>${esc(p.name)} · ${p.barcode}</title><rect width="119" height="48" fill="white"/>
    <g fill="black" shape-rendering="crispEdges">${bars}</g>
    <text x="59.5" y="45" text-anchor="middle" fill="black" font-family="monospace" font-size="5.5" letter-spacing="1.2">${p.barcode}</text>
  </svg>`
}
