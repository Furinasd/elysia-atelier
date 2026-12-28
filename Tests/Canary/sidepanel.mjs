// Run with --case sidepanel in a fresh, muted Tests/Canary/run.py B or C.
// Only use the disposable [Canary] fixtures. Never type into the URL field.
// Compare actual screenshot backgrounds with the painted text/placeholder CSS.
import {inflateSync} from 'node:zlib'
import {deskTest} from './common.mjs'
import assert from 'node:assert/strict'

// Chromium captureScreenshot returns non-interlaced, opaque 8-bit RGB(A).
// Reading it here avoids sending the screenshot into the client a second time.
export function pixels(png) {
  assert.equal(png.toString('ascii',1,4),'PNG')
  const width=png.readUInt32BE(16),height=png.readUInt32BE(20),bpp=({2:3,6:4})[png[25]]
  assert(png[24]===8&&bpp&&png[28]===0&&width*height<12e6,'Unexpected screenshot format')
  const chunks=[],stride=width*bpp
  for(let p=8;p+12<=png.length;){
    const n=png.readUInt32BE(p)
    if(png.toString('ascii',p+4,p+8)==='IDAT')chunks.push(png.subarray(p+8,p+8+n))
    p+=12+n
  }
  const data=inflateSync(Buffer.concat(chunks),{maxOutputLength:height*(stride+1)})
  assert.equal(data.length,height*(stride+1))
  const paeth=(a,b,c)=>{
    const x=Math.abs(b-c),y=Math.abs(a-c),z=Math.abs(a+b-2*c)
    return x<=y&&x<=z?a:y<=z?b:c
  }
  for(let y=0;y<height;y++){
    const row=y*(stride+1),f=data[row]
    assert(f<=4)
    if(!f)continue
    for(let i=row+1;i<=row+stride;i++){
      const l=i>row+bpp?data[i-bpp]:0,u=y?data[i-stride-1]:0,ul=y&&i>row+bpp?data[i-stride-1-bpp]:0
      data[i]+=f===1?l:f===2?u:f===3?(l+u)>>1:paeth(l,u,ul)
    }
  }
  return {width,height,at(x,y){
    const p=y*(stride+1)+1+x*bpp
    assert(bpp===3||data[p+3]===255,'Transparent screenshot pixel')
    return [data[p],data[p+1],data[p+2]]
  }}
}
const luminance=rgb=>rgb.reduce((sum,byte,k)=>{
  const v=byte/255
  return sum+[.2126,.7152,.0722][k]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
},0)
export function sample(image,{rect,rgba,opacity=1,minimum=4.5}) {
  const [x,y,w,h]=rect,channels=[[],[],[]],palette=new Map()
  // A dense CJK line box can be >50% antialiased pixels. Prefer its most
  // frequent flat fill, or the channel medians for the wine gradient.
  for(let j=Math.max(0,Math.floor(y));j<Math.min(image.height,Math.ceil(y+h));j++)
    for(let i=Math.max(0,Math.floor(x));i<Math.min(image.width,Math.ceil(x+w));i++){
      const rgb=image.at(i,j)
      for(let c=0;c<3;c++)channels[c].push(rgb[c])
      const key=rgb.join(',')
      if(!palette.has(key))palette.set(key,{rgb,n:0})
      palette.get(key).n++
    }
  assert(channels[0].length,'Empty screenshot sample')
  const mode=[...palette.values()].reduce((best,v)=>v.n>best.n?v:best)
  const bg=mode.n>=channels[0].length/5?mode.rgb:channels.map(v=>v.sort((a,b)=>a-b)[v.length>>1])
  const a=opacity*rgba[3]/255
  const fg=bg.map((v,i)=>v+(rgba[i]-v)*a)
  const base=luminance(bg)
  const ratio=rgb=>(Math.max(luminance(rgb),base)+.05)/(Math.min(luminance(rgb),base)+.05)
  const nominal=ratio(fg)
  const peak=[...palette.values()].reduce((max,v)=>Math.max(max,ratio(v.rgb)),1)
  return {bg,fg:fg.map(Math.round),ratio:+nominal.toFixed(3),peak:+peak.toFixed(3),minimum,pass:nominal>=minimum}
}

// The large crystal rose is centred at (353,189) in the 420 x 300 print.
// A computed background image alone misses an opaque child scroll surface.
export function rosePixels(image,[x,y,w,h]){
  const scale=Math.min(w*.8,image.height*.36)/420
  const cx=Math.round(x+w-67*scale),cy=Math.round(y+h-111*scale)
  const radius=Math.round(39*scale)
  assert(radius>5&&cx-radius>=0&&cy-radius>=0&&cx+radius<image.width&&cy+radius<image.height)
  let painted=0
  for(let j=cy-radius;j<=cy+radius;j++)for(let i=cx-radius;i<=cx+radius;i++){
    const [r,g,b]=image.at(i,j)
    if(r>128&&r-g>54&&r-b>16)painted++
  }
  return {painted,area:(2*radius+1)**2}
}

function moonPixels(image,[x,y,w,h]){
  const scale=Math.min(w*.92,image.height*.52,460)/520
  const cx=Math.round(x+w-71*scale),cy=Math.round(y+69*scale),r=Math.round(23*scale)
  assert(cx+r<image.width&&cy+r<image.height&&cx-r>=0&&cy-r>=0)
  let total=0
  for(let j=cy-r;j<=cy+r;j++)for(let i=cx-r;i<=cx+r;i++){
    const [red,green,blue]=image.at(i,j)
    if(red>169&&red-blue>30&&green>97)total++
  }
  return total
}

// Runs in the same isolated document as the Canary. Return geometry, colors
// and a restricted utility-class vocabulary. No labels, IDs, URLs or HTML.
function inspect(expectedTitle,viewer) {
  const root=document.documentElement
  const visible=n=>{
    if(!n?.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})||n.closest('[inert],[hidden]'))return false
    const b=n.getBoundingClientRect()
    return b.width>0&&b.height>0&&b.right>0&&b.left<innerWidth&&b.bottom>0&&b.top<innerHeight
  }
  const list=(css,base=document)=>[...base.querySelectorAll(css)].filter(visible)
  const first=(css,base)=>list(css,base)[0]
  const rect=n=>{const b=n.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(v=>+v.toFixed(2))}
  const tidy=s=>s.replace(/\s+/g,'').toLowerCase()
  const leaf=(scopes,matches)=>{
    for(const scope of scopes){
      const walker=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT)
      while(walker.nextNode()){
        const text=walker.currentNode,n=text.parentElement
        if(!matches(tidy(text.nodeValue))||!visible(n)||n.closest('svg,script,style'))continue
        const r=document.createRange()
        r.selectNodeContents(text)
        if(r.getBoundingClientRect().width)return {node:n,box:r}
      }
    }
  }
  const header=list('header[data-app-shell-titlebar], [data-app-shell-main-titlebar]')
  const tabs=list('[data-app-shell-tab-controller="right"],[data-app-shell-tab-strip-controller="right"],[role="tab"]')
  const right=list('[data-app-shell-focus-area="right-panel"], [data-app-shell-tab-panel-controller="right"]')
  const title=leaf(header,s=>s===tidy(expectedTitle)||s.includes('花园里的来信'))
  const tab=leaf([...tabs,...header,...right],s=>/^(新标签页?|新分页|newtab)$/.test(s))
  const candidates=list('input[placeholder],textarea[placeholder],input[type="search"]').filter(n=>
    n.closest(viewer)||right.some(p=>p.contains(n))||/搜索文件|searchfiles|输入\s*url|enter\s*(?:a\s*)?url/i.test(n.placeholder))
  const input=candidates.find(n=>n.closest(viewer)&&n.matches(':placeholder-shown'))||
    candidates.find(n=>/搜索文件|searchfiles|输入\s*url|enter\s*(?:a\s*)?url/i.test(n.placeholder))||
    (candidates.length===1&&candidates[0])
  const bar=input?.closest?.(viewer)
  const panel=input?.closest?.('[data-app-shell-tab-panel-controller="right"],[data-app-shell-focus-area="right-panel"]')
  const heading=leaf(panel?[panel]:right,s=>/^(打开|open)$/.test(s))
  const tabButton=tab?.node.closest('button,[role="tab"],[role="button"],[data-app-shell-tab-id],[data-app-shell-tab-controller="right"]')
  const graphic=target=>target&&first('svg',target)
  const tabPlus=graphic(tabButton)
  const searchIcon=graphic(bar)
  const cv=document.createElement('canvas')
  cv.width=cv.height=1
  const context=cv.getContext('2d',{willReadFrequently:true})
  const parse=color=>{
    if(!color||!CSS.supports('color',color))return null
    context.clearRect(0,0,1,1)
    context.fillStyle=color
    context.fillRect(0,0,1,1)
    return [...context.getImageData(0,0,1,1).data]
  }
  const utility=k=>k.length<=175&&/^[a-z0-9_:@!#%()[\].,\/>+~=&*-]+$/i.test(k)&&
    !/(?:url\(|[0-9a-f]{8,}|\d{6,}|(?:^|-)id[:=])/i.test(k)&&
    /^(?:-?(?:flex|inline|grid|block|absolute|relative|fixed|sticky|shrink|grow|group|font|text|bg|border|box|p[xytrbl]?|m[xytrbl]?|gap|justify|items|content|rounded|opacity|shadow|overflow|truncate|whitespace|select|cursor|pointer|size|w|h|min|max|z|top|bottom|left|right|inset|outline|ring|app-shell|viewer|transition|focus|hover|dark|data|aria|container|@container|isolate|hidden|appearance|placeholder|leading)(?:$|[-/:\[])|\[--(?:color|viewer|app-shell)-)/.test(k)
  const chain=n=>{
    const out=[]
    for(;n&&n!==document.body&&out.length<22;n=n.parentElement){
      const s=getComputedStyle(n),tokens={}
      for(const key of ['--color-background-viewer-control','--color-background-composer-surface','--color-surface','--color-text-secondary','--ely-paper','--ely-field','--ely-text']){
        const v=parse(s.getPropertyValue(key).trim())
        if(v)tokens[key]=v
      }
      out.push({tag:n.localName,class:[...n.classList].filter(utility),rect:rect(n),color:parse(s.color),
        background:parse(s.backgroundColor),hasImage:s.backgroundImage!=='none',opacity:+s.opacity,tokens})
      if(n.matches('header[data-app-shell-titlebar],main,aside'))break
    }
    return out
  }
  const readings={},paths={}
  function add(key,n,box=n,pseudo='',icon=false) {
    if(!n||!visible(n))return
    // SVG's own default fill is black even when its paths draw in currentColor.
    // Read the painted shape and also require visible pixels in the capture.
    const shape=icon?list('path,circle,rect,line,polyline,polygon,use',n).find(el=>{
      const paint=getComputedStyle(el)
      return paint.stroke!=='none'||paint.fill!=='none'
    }):null
    const s=getComputedStyle(shape||n,pseudo||null)
    let opacity=pseudo?+s.opacity:1
    for(let p=shape||n;p;p=p.parentElement)opacity*=+getComputedStyle(p).opacity
    if(icon)opacity*=+(s.stroke!=='none'?s.strokeOpacity:s.fillOpacity)
    const rgba=parse(icon?(s.stroke!=='none'?s.stroke:s.fill!=='none'?s.fill:s.color):s.webkitTextFillColor||s.color)
    if(!rgba)return
    readings[key]={rect:rect(box),rgba,opacity,css:parse(s.color),minimum:icon?3:4.5}
    paths[key]=chain(n)
  }
  add('title',title?.node,title?.box)
  add('newTab',tab?.node,tab?.box)
  add('heading',heading?.node,heading?.box)
  // The title bar can be dark while the companion button inherits a paper
  // gradient. Sample the beginning and end separately, including after return.
  add('crest',document.querySelector('#ely-controls [data-ely-action=menu] .ely-name'))
  if(readings.crest){
    const [x,y,w,h]=readings.crest.rect
    readings.crestFirst={...readings.crest,rect:[x,y,w/4,h]}
    readings.crestLast={...readings.crest,rect:[x+w*.75,y,w/4,h]}
  }
  add('tabPlus',tabPlus,tabPlus,'',true)
  add('magnifier',searchIcon,searchIcon,'',true)
  let point
  if(input&&input.matches(':placeholder-shown')){
    add('placeholder',input,input,'::placeholder')
    add('input',input)
    if(readings.input)readings.caret={...readings.input,rgba:parse(getComputedStyle(input).caretColor),minimum:3}
    const b=input.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2
    if(input.contains(document.elementFromPoint(x,y)))point={x,y}
  }
  if(!tab)paths.tabCandidates=tabs.slice(0,6).map(chain)
  if(!readings.placeholder)paths.searchCandidates=[...list(viewer),...candidates].slice(0,6).map(chain)
  // Compare the visible code with a detached-from-layout reference rendered
  // by the host's own syntax rules. No source text or inline values leave here.
  const block=list('main [data-code-block]:has([data-code-block-source] code)').at(-1)
  let syntax
  if(block){
    const colours=n=>{
      const s=getComputedStyle(n)
      const tokens=[...new Set([...n.querySelectorAll('code span')].map(k=>getComputedStyle(k).color))].sort()
      const header=n.querySelector(':scope > [data-markdown-copy]')
      return {tokens,scheme:s.colorScheme,bg:parse(s.backgroundColor),base:parse(s.color),
        header:header?parse(getComputedStyle(header).backgroundColor):null}
    }
    const actions=list(':scope > [data-markdown-copy] :is(button,[role=button]) svg',block)
    actions.forEach((icon,i)=>add('codeAction'+i,icon,icon,'',true))
    const reference=block.cloneNode(true)
    reference.inert=true
    reference.dataset.theme='dark'
    reference.style.cssText='position:absolute;visibility:hidden;pointer-events:none'
    try{
      block.after(reference)
      syntax={actual:colours(block),dark:colours(reference)}
    }finally{reference.remove()}
  }
  return {readings,paths,point,host:{syntax,viewer:!!bar,panel:panel?rect(panel):null,fieldFocused:!!input&&input===document.activeElement,
    viewerInPanel:!!bar?.closest('[data-app-shell-focus-area="right-panel"]'),
    tabInHeader:!!tab?.node.closest('header[data-app-shell-titlebar]'),
    tabInStrip:!!tab?.node.closest('[data-app-shell-tab-strip-controller]'),
    selected:!!tab?.node.closest('[aria-selected="true"],[data-state="active"]'),
    theme:['light','dark'].includes(root.dataset.theme)?root.dataset.theme:'other',
    classDark:!!document.querySelector('html.electron-dark,body.electron-dark,html.dark'),
    systemDark:matchMedia('(prefers-color-scheme: dark)').matches,composerDark:!!first('[data-composer-dark]'),
    paper:root.dataset.elyPaper,palette:root.dataset.elysiaPalette,art:first('main .ely-portrait')?.dataset.art,
    hidden:document.hidden,focus:document.hasFocus(),width:innerWidth,height:innerHeight}}
}

export default async function sidepanel(a) {
  const t=deskTest(a),{base,meta,canaries,page,evaluate,until,wait,log,stateRoot,fs,report}=a
  assert(['B','C'].includes(meta.group)&&/^\/private\/tmp\/canary60-[a-z0-9_-]+$/.test(base))
  assert.equal(stateRoot,base+'/home/Library/Application Support/ElysiaAtelier')
  assert(canaries.short.title.startsWith('[Canary]'))
  const viewer='[class*="--color-background-viewer-control:"][class*="--viewer-control-height:"]'
  const show='button:is([aria-label="显示标签页"],[aria-label="Show tabs"],[aria-label="Show Tabs"])'
  const hide='button:is([aria-label="隐藏标签页"],[aria-label="Hide tabs"],[aria-label="Hide Tabs"])'
  const pop='#ely-options:popover-open'
  const has=selector=>evaluate(css=>[...document.querySelectorAll(css)].some(n=>n.checkVisibility()&&n.offsetWidth&&n.offsetHeight),selector)
  const disk=()=>a.json(stateRoot+'/elysia5.json')
  const modes=['auto','day','night'],papers=['wine','blush'],plates=['back','letter','morning','reading','heart','moon','cat']
  const initial=await disk()
  const check=await a.surface()
  assert(check.canaries===3&&check.rows===3&&check.focus&&!check.hidden,'Expected isolated Canary window')
  assert(initial.mode==='day'&&initial.day==='blush'&&initial.pic==='back','Needs a fresh B/C Canary')
  const issues=[]
  let dayTokens
  const state=()=>evaluate(inspect,canaries.short.title,viewer)
  const settle=async()=>{
    await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:435,y:140,buttons:0})
    await wait(520)
  }
  async function toggle(open){
    const before=open?show:hide,after=open?hide:show
    await until('tab toggle visible',()=>has(before))
    await t.click(before)
    await until(open?'tabs visible':'tabs collapsed',()=>has(after))
    await settle()
    if(!open)assert(!(await state()).readings.placeholder,'Right search still visible after close')
  }
  async function openArt(){
    await t.act('menu')
    await until('flower menu',()=>has(pop))
    await wait(310)
    if(await has(pop+'.ely-quick')){
      await t.act('tab:0')
      await wait(250)
    }
    await until('task artwork options',()=>has(pop+' [data-ely-action="mode:2"]'))
    assert(!await has(pop+' [data-ely-action="autoPic"]'),'Expected task art, not home or Dot')
  }
  async function closeArt(){
    await t.act('close')
    await until('flower menu closed',async()=>!(await has(pop)))
    await settle()
  }
  const captions={'mode:2':'月下蔷薇','mode:1':'日间','day:0':'象牙酒红','day:1':'瓷白玫瑰','pic:1':'来信','pic:0':'回眸'}
  const pick=async action=>{
    assert(Object.hasOwn(captions,action))
    const css=pop+' [data-ely-action="'+action+'"]'
    assert(await evaluate((css,caption)=>document.querySelector(css)?.textContent.trim()===caption,css,captions[action]),'Unexpected flower action')
    await t.click(css)
    await until('pressed '+action,()=>has(css+'[aria-pressed="true"]'))
  }
  async function select(actions,mode,day,pic){
    await openArt()
    for(const action of actions)await pick(action)
    const paper=mode==='night'?'ink':day
    const art=paper==='ink'?({letter:'billet',back:'nocturne'})[pic]:pic
    const pressed=['mode:'+modes.indexOf(mode),'day:'+papers.indexOf(day),'pic:'+plates.indexOf(pic)]
    await until('paper, cover, portrait and choices',()=>evaluate((paper,art,pressed)=>{
      const pop=document.querySelector('#ely-options:popover-open')
      return document.documentElement.dataset.elyPaper===paper&&pop?.dataset.paper===paper&&
        pop.querySelector('.ely-cover')?.dataset.art===art&&
        document.querySelector('main[data-elysia-surface="task"]>.ely-portrait')?.dataset.art===art&&
        pressed.every(k=>pop.querySelector('[data-ely-action="'+k+'"]')?.getAttribute('aria-pressed')==='true')
    },paper,art,pressed))
    await until('paper saved',async()=>{const x=await disk();return x.mode===mode&&x.day===day&&x.pic===pic})
    await closeArt()
    const info=await t.info()
    assert.equal(info.paper,paper)
    assert.equal(info.art,art)
  }
  async function capture(label,focus=false){
    await settle()
    const {host,paths,readings,point}=await state()
    assert(host.focus&&!host.hidden,'Canary must remain visible')
    const name='side-'+label
    const {data}=await page.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false})
    const png=Buffer.from(data,'base64')
    await fs.writeFile(report+'/'+name+'.png',png,{mode:0o600})
    await log(name+'-dom',{host,paths,readings},true)
    const image=pixels(png)
    assert(image.width===host.width&&image.height===host.height,'Expected DPR 1')
    const results={}
    for(const [key,metric] of Object.entries(readings)){
      results[key]=sample(image,metric)
      if(!results[key].pass)issues.push(label+'/'+key)
    }
    for(const key of ['title','newTab','placeholder','input','caret','tabPlus','magnifier'])if(!results[key])issues.push(label+'/missing-'+key)
    for(const key of ['tabPlus','magnifier'])if(results[key]&&results[key].peak<3)issues.push(label+'/invisible-'+key)
    if(focus&&!host.fieldFocused)issues.push(label+'/no-focus')
    const rose=host.panel?rosePixels(image,host.panel):null
    if(meta.group==='C'&&(!rose||rose.painted<rose.area*.05))issues.push(label+'/missing-rose')
    const moon=host.panel?moonPixels(image,host.panel):null
    if(meta.group==='C'){
      if(!results.crestFirst||!results.crestLast)issues.push(label+'/missing-crest')
      const actions=Object.keys(results).filter(k=>k.startsWith('codeAction'))
      if(actions.length<2)issues.push(label+'/missing-code-actions')
      for(const key of actions)if(results[key].peak<3)issues.push(label+'/invisible-'+key)
      const night=host.paper==='ink'
      if(night&&!(moon>30))issues.push(label+'/missing-moon')
      if(!night&&moon>30)issues.push(label+'/day-moon')
      const {actual,dark}=host.syntax||{}
      if(!actual||actual.tokens.length<5)issues.push(label+'/syntax-missing')
      else if(night){
        if(JSON.stringify(dark.tokens)!==JSON.stringify(actual.tokens))issues.push(label+'/syntax-colours')
        if(actual.bg[3]!==255||luminance(actual.bg)>.15||luminance(actual.base)<.54)issues.push(label+'/syntax-lightness')
        if(actual.header?.[3]&&luminance(actual.header)>.15)issues.push(label+'/syntax-header')
      }else{
        dayTokens??=JSON.stringify(actual)
        if(dayTokens!==JSON.stringify(actual))issues.push(label+'/syntax-return')
      }
    }
    await log(name,{host,results,rose,moon})
    return point
  }
  async function focused(label){
    const s=await state()
    assert(s.point,'No actionable search field. Check the anonymous DOM evidence')
    await t.mouse(s.point)
    await capture(label,true)
  }
  let changed=false,opened=false
  try{
    if((await t.info()).surface==='settings'){
      await t.click('button[data-sidebar-destination="builtin:home"]')
      await wait(650)
    }
    await t.go('short',{settle:600})
    await t.size(1640,868,1)
    assert.equal((await t.info()).surface,'task')
    assert(await has(show),'Expected initially closed right panel')
    await toggle(true)
    opened=true
    await capture('01-blush')
    changed=true
    await select(['mode:2'],'night','blush','back')
    await capture('02-night')
    await select(['mode:1'],'day','blush','back')
    await capture('03-day')
    await select(['day:0','pic:1'],'day','wine','letter')
    await capture('04-wine-letter')
    await select(['mode:2'],'night','wine','letter')
    await capture('05-night-billet')
    await select(['mode:1'],'day','wine','letter')
    await capture('06-day-return')
    await focused('07-day-focus')
    await toggle(false)
    await toggle(true)
    await capture('08-reopen')
    await focused('09-reopen-focus')
    await toggle(false)
    opened=false
    await until('composer restored',async()=>(await t.info()).editorHit)
    await log('side-summary',{issues,complete:true})
  }finally{
    try{
      if(await has(pop))await closeArt()
      if(opened&&await has(hide))await toggle(false)
      if(changed)await select(['mode:1','day:1','pic:0'],initial.mode,initial.day,initial.pic)
    }finally{await t.reset()}
  }
  assert.equal(issues.length,0,'Side panel contrast or structure failed: '+issues.join(', '))
}
