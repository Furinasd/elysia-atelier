import {performance} from 'node:perf_hooks'
import {helpers} from './tools.mjs'
import {meter} from './meter.mjs'
import edit from './edit.mjs'

function round(n){return Math.round(n*1000)/1000}
function percentile(xs,p){
  const sorted=xs.slice().sort((x,y)=>x-y)
  return sorted[Math.max(0,Math.ceil(p*xs.length)-1)]
}
function distribution(xs){return {n:xs.length,p50:round(percentile(xs,.5)),p95:round(percentile(xs,.95)),max:round(Math.max(...xs))}}
async function keys(a,name,count){
 const {ev,assert,page,wait,log}=a
 const {focus,key}=helpers(a)
 await focus()
 const start=await ev(`(()=>{
   const n=document.activeElement
   if(document.hidden||!document.hasFocus()||!n?.matches('[contenteditable=true][data-codex-composer=true]'))return false
   const size=()=>{const t=n.cloneNode(true);t.querySelectorAll('[contenteditable=false],[aria-hidden=true]').forEach(x=>x.remove());return t.textContent.trim().length}
   if(size())return false
   let t,len,resolve,sequence=0
   function track(){
     sequence++
     t=performance.now()
     len=size()
     window.__canaryUpdated=new Promise(r=>{resolve=r})
     const test=()=>{
       if(size()>len){resolve({ms:performance.now()-t,sequence});return}
       if(performance.now()-t>1000){resolve(null);return}
       requestAnimationFrame(test)
     }
     requestAnimationFrame(test)
   }
   function stop(){n.removeEventListener('beforeinput',track,true);return size()}
   window.__canaryStop=stop
   window.__canarySize=size
   n.addEventListener('beforeinput',track,true)
   return true
 })()`)
 assert(start,'Target must be empty')
 const samples=[]
 try{
   for(let i=0;i<count;i++){
     const msg='水晶花庭'[i%4]
     await page.send('Input.insertText',{text:msg})
     const result=await ev('window.__canaryUpdated')
     if(!Number.isFinite(result?.ms)||result.sequence!==i+1)throw Error('No distinct visible update')
     samples.push(result.ms)
     if(i%10===9)await wait(36)
   }
 } finally {
   const n=await ev('window.__canaryStop()')
   await log('typed',{name,count,n,focused:await ev('!!document.activeElement?.matches("[data-codex-composer=true]")')})
   assert.equal(n,count,'Input lost')
 }
 await log('inputMs',{name,...distribution(samples),samples:samples.map(round)})
 // Only clear our isolated draft and only while the composer owns the selection.
 const clear=async()=>{
   if(!await ev('!!document.activeElement?.matches("[data-codex-composer=true]")'))throw Error('Composer lost focus')
   if(await ev('window.__canarySize()')){
     await key('a','KeyA',65,4)
     const safe=await ev('document.activeElement.contains(getSelection().anchorNode)&&document.activeElement.contains(getSelection().focusNode)&&!getSelection().isCollapsed')
     if(!safe)throw Error('Unexpected editor selection')
     await key('Backspace','Backspace',8)
     await wait(75)
     assert.equal(await ev('window.__canarySize()'),0)
   }
 }
 await clear()
 await page.send('Input.imeSetComposition',{text:'huating',selectionStart:7,selectionEnd:7})
 const provisional=await ev('window.__canarySize()')
 await page.send('Input.insertText',{text:'花庭'})
 await wait(90)
 const committed=await ev('window.__canarySize()')
 await clear()
 const paste=await ev(`(()=>{
    const text='花庭 · 水晶与信笺'
    const data=new DataTransfer()
    data.setData('text/plain',text)
    const e=new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data})
    document.activeElement.dispatchEvent(e)
    return {handled:e.defaultPrevented,length:window.__canarySize(),expected:text.length}
 })()`)
 await log('editor',{name,imePreedit:provisional,imeCommit:committed,paste})
 assert.equal(provisional,7)
 assert(paste.handled&&paste.length===paste.expected,'Synthetic paste did not update the editor')
 await clear()
 assert.equal(committed,2)
 await ev('(()=>{delete window.__canarySize;delete window.__canaryStop;delete window.__canaryUpdated})()')
 // Keep the paste cleanup and the next four-character edit in separate
 // native undo groups. The measured keystroke samples end before cleanup.
 await wait(680)
 await edit(a)
}
// Warm syntax highlighting and lazy layout once outside timed measurements.
// The code block count and reached scroll extents are validated on actual UI.
export async function warm(a,name){
 const {ev,assert,log}=a
 const result=await ev(`(async()=>{
   const t=[...document.querySelectorAll('main .thread-scroll-container')].find(n=>n.checkVisibility()&&n.offsetWidth&&n.offsetHeight)
   if(!t)return
   const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
   const read=()=>({height:t.scrollHeight,nodes:t.querySelectorAll('*').length,blocks:t.querySelectorAll('code').length,painted:[...t.querySelectorAll('code')].filter(c=>c.querySelectorAll('span').length>2).length,tokens:t.querySelectorAll('code span').length})
   const before=read(),step=Math.max(200,Math.floor(t.clientHeight*.78))
   const range=t.scrollHeight-t.clientHeight
   let reached=0
   for(let pos=range;pos>0;pos-=step){
     t.scrollTop=pos
     await pause(84)
     reached=Math.max(reached,range-t.scrollTop)
   }
   t.scrollTop=0
   await pause(230)
   const top=read()
   reached=Math.max(reached,range-t.scrollTop)
   t.scrollTop=t.scrollHeight
   await pause(620)
   for(let i=0;i<20;i++){
     const v=read()
     if(v.painted===v.blocks)break
     await pause(120)
   }
   return {before,top,after:read(),range,reached}
 })()`)
 await log('preheat',{name,...result})
 assert(result.reached>=result.range*.95,'Code viewport could not be warmed')
 assert(result.after.blocks===(name==='long'?54:3),'Unexpected code sample')
 assert.equal(result.after.painted,result.after.blocks,'Syntax highlighting incomplete')
}
async function scroll(a,name,duration,m){
 const {ev,wait,page,log,assert}=a
 const target=await ev(`(()=>{
   const n=[...document.querySelectorAll('main .thread-scroll-container')].find(n=>n.checkVisibility()&&n.offsetWidth&&n.offsetHeight)
   if(!n)return
   const b=n.getBoundingClientRect()
   const x=Math.round(b.left+b.width*.28), y=Math.round(b.top+b.height*.38)
   if(!n.contains(document.elementFromPoint(x,y)))return
   const frames=[],moves=[]
   let id,previous=0
   const tick=t=>{if(previous)frames.push(t-previous);previous=t;id=requestAnimationFrame(tick)}
   const move=()=>{moves.push(Math.round(n.scrollTop))}
   window.__canaryBegin=()=>{
     n.addEventListener('scroll',move,{passive:true})
     move()
     id=requestAnimationFrame(tick)
   }
   window.__canaryEnd=()=>{
     n.removeEventListener('scroll',move)
     cancelAnimationFrame(id)
     delete window.__canaryBegin
     delete window.__canaryEnd
     return {frames,moves:moves.length,from:moves[0],to:moves.at(-1),min:Math.min(...moves),max:Math.max(...moves),focused:document.hasFocus()&&!document.hidden}
   }
   n.scrollTop=n.scrollHeight
   return {x,y,range:n.scrollHeight-n.clientHeight}
 })()`)
 assert(target&&target.range>500,'No scrollable main surface')
 await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:target.x,y:target.y})
 await wait(300)
 const step=50,events=Math.floor(duration/step),flip=name==='long'?144:6
 const cadence=[]
 const {r,elapsed}=await m.watch('scroll-'+name,async()=>{
   await ev('window.__canaryBegin()')
   const start=performance.now()
   for(let i=0;i<events;i++){
     const ahead=start+i*step-performance.now()
     if(ahead>0)await wait(ahead)
     cadence.push(performance.now()-start-i*step)
     await page.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:target.x,y:target.y,deltaX:0,deltaY:Math.floor(i/flip)%2?120:-120})
   }
   const remaining=start+duration-performance.now()
   if(remaining>0)await wait(remaining)
   return {r:await ev('window.__canaryEnd()'),elapsed:performance.now()-start}
 })
 const {frames,...stats}=r
 const ref=percentile(frames,.5)
 const longPct=round(100*frames.filter(n=>n>ref*1.5).length/frames.length)
 const summary={name,events,scrollMs:round(elapsed),range:target.range,...stats,interval:distribution(frames),
   inputScheduleMs:distribution(cadence),longPct}
 await log('scroll',summary)
 await log('frameSamples',{name,frames:frames.map(round),cadence:cadence.map(round)},true)
 assert(r.focused&&frames.length>duration/100,'Inactive scrolling')
 assert(r.moves>events*.35&&r.max-r.min>450,'No meaningful movement')
}
async function decoration(a,label){
 const state=await a.ev(`(()=>{
  const root=document.documentElement
  const candidates=[...document.querySelectorAll('[data-dream-owned],.ely-portrait,#ely-controls')].filter(n=>n.checkVisibility()&&n.offsetWidth>0&&n.offsetHeight>0)
  const classes=[...new Set(candidates.flatMap(n=>[...n.classList]).filter(x=>/^ely-[A-Za-z0-9_-]+$/.test(x)))]
  const own=n=>n?.closest?.('[data-dream-owned],.ely-portrait,#ely-controls')
  const effects=document.getAnimations().filter(x=>own(x.effect?.target)&&x.playState==='running')
  const jewel=document.querySelector('.ely-portrait .ely-dewdrop')
  const petals=[...document.querySelectorAll('.ely-margin i')]
  return {power:root.dataset.dreamPower,perf:root.dataset.dreamPerformance,classes:classes.slice(0,36),playing:effects.length,
   reduced:matchMedia('(prefers-reduced-motion: reduce)').matches||root.dataset.elyStill==='1',
   jewel:!!(jewel?.offsetWidth&&jewel?.offsetHeight),petals:petals.filter(n=>n.offsetWidth&&n.offsetHeight).length,
   loops:effects.filter(n=>n.effect.getTiming().iterations===Infinity).length,names:[...new Set(effects.map(n=>n.animationName||n.transitionProperty||'waapi'))]}
 })()`)
 await a.log('visual',{label,...state})
 return state
}
async function navigation(a,rounds){
 const {go,info}=helpers(a)
 const {ev,log,wait,assert}=a
 await go('home',{settle:750})
 // Capture the creation of the response, not its compositor presentation.
 // Observe a single button and never inspect an editor or a message body.
 await ev(`(()=>{
   window.__canaryAudio.length=0
   window.__responses=[]
   const control=document.getElementById('ely-controls')
   if(!control)return
   window.__responseWatch=new MutationObserver(records=>{
     for(const change of records)if(change.oldValue===null&&control.dataset.respond==='page'){
       window.__responses.push({t:Math.round(performance.now()*10)/10,perf:document.documentElement.dataset.dreamPerformance,
         petals:document.querySelectorAll('.ely-margin i').length})
     }
   })
   window.__responseWatch.observe(control,{attributes:true,attributeOldValue:true,attributeFilter:['data-respond']})
 })()`)
 const samples=[]
 for(let i=0;i<rounds;i++){
   const pacing=i<Math.ceil(rounds/2)?'fast':'slow'
   const records=[]
   for(const name of ['short','long','short','plugins']){
     const time=await go(name)
     if(name==='long'&&(i===0||i===rounds-1)){
       await wait(92)
       await decoration(a,'long-'+pacing)
     }
     await wait(pacing==='fast'?90:660)
     records.push(time)
   }
   const changes=await ev('window.__canaryAudio.splice(0).filter(e=>e.kind==="playing"||e.kind==="reject")')
   const responses=await ev('window.__responses.splice(0)')
   const onsets=records.map(({name,click},idx)=>{
     const between=e=>e.t>=click && e.t<(records[idx+1]?.click??Infinity)
     const response=responses.filter(between),played=changes.filter(e=>between(e)&&e.kind==='playing'&&e.clip?.startsWith('page'))
     return {name,createdMs:response.map(e=>round(e.t-click)),audioMs:played.map(e=>round(e.t-click))}
   })
   await log('switch',{iteration:i,pacing,records,changes,responses,onsets})
   // The plugins home control restores the previous conversation. Then click New Chat.
   // Both unmeasured reset clicks are kept out of the four measured landings.
   await go('home',{settle:710})
   await ev('(window.__canaryAudio.length=0,window.__responses.length=0)')
   samples.push(...records.map(t=>t.ms))
 }
 await ev('window.__responseWatch?.disconnect()')
 await log('switchMs',distribution(samples))
 const end=await info()
 assert(end.editorHit&&end.focus&&!end.hidden)
}
async function foreground(a){
 const visible=await a.ev('!document.hidden&&document.hasFocus()&&window.__canaryLostFocus===false')
 a.assert(visible,'Discard this round. The foreground window lost focus or visibility.')
}
async function rest(a,m,duration,short){
 const {log,wait,ev,until,assert}=a
 const {go,info,esc,act}=helpers(a)
 await go('short',{settle:1500})
 await a.page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:712,y:534})
 const start=a.elapsed()
 if(!short){
   await wait(46900)
   await log('idleEnter',{ms:a.elapsed()-start,...await info()})
   if(a.meta.group!=='A')assert.equal((await info()).power,'idle')
   const before=a.calls
   await m.watch('idle',()=>wait(duration))
   await log('idleExit',{targetCalls:a.calls-before,...await info()})
   await decoration(a,'idle')
 }
 await foreground(a)
 try{
   await m.query('hide')
   await until('background',async()=>{const s=await info();return !s.focus&&(a.meta.group==='A'||s.power==='background')},7500,110)
   await wait(1100)
   const before=a.calls
   await m.watch('background',()=>wait(duration))
   const state=await info()
   await log('backgroundExit',{targetCalls:a.calls-before,...state})
   assert(!state.focus&&state.hidden,'Window became visible in the background sample')
   await decoration(a,'background')
 }finally{
   if(!a.signal.aborted){
     await m.query('show')
     if(!a.signal.aborted)await a.page.send('Page.bringToFront')
   }
 }
 await until('foreground',async()=>{const s=await info();return s.focus&&!s.hidden},4500,130)
 await a.page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:730,y:537})
 await wait(500)
 await edit(a)
 const returned=await info()
 await log('awake',returned)
 if(a.meta.group!=='A'){
   assert.equal(returned.power,'active')
   await act('menu')
   await wait(420)
   const opened=await ev('!!document.querySelector("#ely-options:popover-open")')
   await log('panel',opened)
   assert(opened)
   await esc()
 }
}
export async function performanceTest(a,short=false){
 const {go,info}=helpers(a)
 const {log,assert,wait,ev}=a
 const m=await meter(a)
 try{
   await ev(`(()=>{
     window.__canaryLostFocus=document.hidden||!document.hasFocus()
     const blur=()=>{window.__canaryLostFocus=true}
     window.addEventListener('blur',blur)
     document.addEventListener('visibilitychange',()=>{if(document.hidden)blur()})
   })()`)
   await log('environment',await m.environment())
   await log('screen',await info())
   await log('scope',await m.sample())
   // Startup sound is tested separately. This warm pass uses the same gesture
   // sequence on every variant, without altering any sound or gesture policy.
   await edit(a)
   await wait(4800)
   await log('warm-start',await ev('window.__canaryAudio.splice(0)'))
   const intervals=await ev(`new Promise(resolve=>{
     const frames=[]
     let last
     function tick(time){
       if(last!==undefined)frames.push(time-last)
       last=time
       if(frames.length>=90)resolve(frames)
       else requestAnimationFrame(tick)
     }
     requestAnimationFrame(tick)
   })`)
   await log('frameReference',distribution(intervals))
   await foreground(a)
   for(const name of ['short','long','images','short','plugins','home']){
      const t=await go(name,{settle:short?550:1680})
      const state=await info()
      await log('coldNav',{...t,...state})
      if(name==='images'){
        const decoded=await a.until('sixteen local PNGs',()=>ev(`(()=>{
          const t=[...document.querySelectorAll('main .thread-scroll-container')].find(n=>n.checkVisibility()&&n.offsetWidth&&n.offsetHeight)
          const pictures=[...(t?.querySelectorAll('img')||[])].filter(n=>n.complete&&n.naturalWidth>0&&n.naturalHeight>0)
          return pictures.length>=16&&pictures.length
        })()`),5000,120)
        await log('images',{decoded})
        assert(state.images>=14)
      }
      if(name==='long')assert(state.scroll>=16000&&state.editorHit)
      if(name==='short')assert(state.scroll>state.thread[3]&&state.editorHit)
   }
   await wait(1600)
   for(const name of ['short','long']){
     await go(name,{settle:1970})
     const state=await info()
     await log('steady',{name,...state})
     assert(state.focus&&state.editorHit&&!state.hidden)
     if(a.meta.group!=='A')assert.equal(state.perf,a.meta.group!=='D'&&name==='long'?'active':'full')
     await warm(a,name)
     await decoration(a,'warmed-'+name)
     await foreground(a)
     await m.watch('input-'+name,()=>keys(a,name,short?12:108))
     await wait(750)
     await scroll(a,name,short?3100:60000,m)
     await foreground(a)
     await log('afterScroll',{name,...await info()})
   }
   await m.watch('switch',()=>navigation(a,short?2:10))
   await rest(a,m,short?2500:60000,short)
   await log('environmentEnd',await m.environment())
   await log('benchmarkComplete',{short,protocol:3})
 }finally{await m.close()}
}
export default async function(a){await performanceTest(a)}
