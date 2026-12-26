// EAN-13, sol 6 hanenin parite düzeni ilk haneyi belirler.
const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011']
const R=L.map(s=>[...s].map(x=>x==='0'?1:0).join(''))
const G=R.map(s=>[...s].reverse().join(''))
const parity=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL']
export function encode(s){
  return '101'+[...s.slice(1,7)].map((d,i)=>(parity[s[0]][i]==='L'?L:G)[d]).join('')+
    '01010'+[...s.slice(7)].map(d=>R[d]).join('')+'101'
}
function parse(bits){
  if(!bits.startsWith('101')||!bits.endsWith('101')||bits.slice(45,50)!=='01010')return
  let pattern='',left='',right=''
  for(let i=0;i<6;i++){
    const group=bits.slice(3+i*7,10+i*7), normal=L.indexOf(group),even=G.indexOf(group)
    const digit=R.indexOf(bits.slice(50+i*7,57+i*7))
    if(normal<0&&even<0||digit<0)return
    pattern+=normal>=0?'L':'G';left+=Math.max(normal,even);right+=digit
  }
  const first=parity.indexOf(pattern)
  if(first<0)return
  const code=first+left+right
  if([...code].reduce((s,d,i)=>s+Number(d)*(i%2?3:1),0)%10===0)return code
}
// Yerleşik okuyucusu olmayan cihazlarda yatay çizgilerde 59 şerit ara.
export function decodeLine(values){
  const dark=Math.min(...values),light=Math.max(...values)
  if(light-dark<48)return
  const cutoff=(dark+light)/2
  const runs=[]
  let start=0,black=values[0]<cutoff
  for(let i=1;i<=values.length;i++){
    if(i===values.length||(values[i]<cutoff)!==black){
      runs.push({w:i-start,black});black=!black;start=i
    }
  }
  for(let k=0;k+59<=runs.length;k++){
    if(!runs[k].black)continue
    const group=runs.slice(k,k+59),step=group.reduce((t,r)=>t+r.w,0)/95
    if(step<1.2)continue
    let bits=''
    for(const r of group){
      const width=Math.round(r.w/step)
      if(width<1||width>4)break
      bits+=(r.black?'1':'0').repeat(width)
    }
    if(bits.length!==95)continue
    const result=parse(bits)||parse([...bits].reverse().join(''))
    if(result)return result
  }
}
export function startCamera(video,found,denied){
  let active=true,stream,reader
  function stop(){active=false;stream?.getTracks().forEach(track=>track.stop());video.srcObject=null}
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
  async function next(){
    if(!active)return
    let code
    if(video.readyState>=2){
      if(reader){
        try{code=(await reader.detect(video))[0]?.rawValue}catch{reader=null}
      }
      if(!code&&active){
        const w=canvas.width=Math.min(1440,video.videoWidth)
        canvas.height=1
        for(const f of [.5,.46,.54,.4,.6]){
          ctx.drawImage(video,0,video.videoHeight*f,video.videoWidth,1,0,0,w,1)
          const pixels=ctx.getImageData(0,0,w,1).data,line=[]
          for(let i=0;i<pixels.length;i+=4)line.push(pixels[i+1])
          code=decodeLine(line)
          if(code)break
        }
      }
    }
    if(active&&code&&found(code))return
    if(active)setTimeout(next,180)
  }
  ;(async()=>{
    try{
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false})
      if(!active)return stop()
      video.srcObject=stream
      await video.play()
      try{reader=new BarcodeDetector({formats:['ean_13']})}catch{}
      next()
    }catch{if(active)denied();stop()}
  })()
  return stop
}
