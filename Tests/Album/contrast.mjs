// Only for the isolated, synthetic album. Temporarily hide glyphs while
// retaining their layout so gradients and translucent layers count. No
// screenshots are persisted here. We sample direct text, not icon outlines,
// text within images or the OS rendering of native menus and disabled items.
async function readRatios(base64) {
  const img=await createImageBitmap(new Blob([Uint8Array.from(atob(base64),v=>v.charCodeAt(0))],{type:'image/png'}))
  const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
  ctx.canvas.width=img.width;ctx.canvas.height=img.height
  ctx.drawImage(img,0,0)
  const screen=ctx.getImageData(0,0,img.width,img.height).data
  const pixel=(x,y)=>screen.slice(4*(Math.round(y)*img.width+Math.round(x)),4*(Math.round(y)*img.width+Math.round(x))+3)
  const lum=c=>Array.from(c).slice(0,3).map(v=>v/255).map(v=>v<0.04045?v/12.92:((v+.055)/1.055)**2.4)
      .reduce((t,v,i)=>t+v*[.2126,.7152,.0722][i],0)
  const ratio=(a,b)=> (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
  const root=document.querySelector('#panel[open]')||document.querySelector('#studio')
  const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  const rows=[]
  while(walk.nextNode()){
    const n=walk.currentNode,el=n.parentElement
    if(!n.textContent.trim()||!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})||el.closest('button:disabled,[aria-hidden=true],script,style,option,svg'))continue
    const style=getComputedStyle(el),range=new Range()
    range.selectNodeContents(n)
    const size=parseFloat(style.fontSize)
    const large=size>=24||size>=18.66&&parseInt(style.fontWeight)>=700
    const threshold=large?3:4.5
    ctx.clearRect(0,0,1,1)
    ctx.fillStyle=style.color
    ctx.fillRect(0,0,1,1)
    const color=ctx.getImageData(0,0,1,1).data
    let alpha=color[3]/255
    for(let e=el;e;e=e.parentElement)alpha*=+getComputedStyle(e).opacity
    if(alpha<.04)continue
    const ratios=[]
    for(const r of range.getClientRects()){
      if(!r.width||!r.height||r.top<0||r.bottom>img.height||r.left<0||r.right>img.width)continue
      for(const point of [.06,.3,.5,.7,.94]){
        const bg=pixel(r.left+r.width*point,r.top+r.height*.5)
        const fg=Array.from(bg).map((v,i)=>color[i]*alpha+(1-alpha)*v)
        ratios.push(ratio(lum(bg),lum(fg)))
      }
    }
    if(!ratios.length)continue
    rows.push({text:n.textContent.trim().slice(0,27),control:el.closest('button')?.dataset?.act||el.className||el.parentElement?.className,
      threshold,size,alpha,ratio:Math.min(...ratios),color:style.color})
  }
  img.close()
  return rows
}

export async function inspectText(js,cdp,scene) {
  await js(`(async()=>{
    await document.fonts.ready;
    const mask=document.createElement('style');
    mask.id='canary-hide-glyphs';
    mask.textContent='*{-webkit-text-fill-color:transparent!important;text-shadow:none!important}';
    document.head.append(mask);
  })()`);
  let data;
  try {
    ({data}=await cdp('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false}));
  } finally {
    await js("document.getElementById('canary-hide-glyphs').remove()");
  }
  const rows=await js('('+readRatios.toString()+')("'+data+'")');
  if(!rows.length)throw Error('No visible text sampled in '+scene);
  const failures=rows.filter(row=>row.ratio<row.threshold);
  if(failures.length)throw Error('Low contrast '+scene+' '+JSON.stringify(failures.slice(0,6)));
  return {scene,count:rows.length,min:Math.min(...rows.map(r=>r.ratio))};
}
