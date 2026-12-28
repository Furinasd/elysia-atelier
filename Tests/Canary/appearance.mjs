// Exercise the native appearance setting in one disposable, offline Canary.
// No shell overrides or changes to Codex outside this isolated profile.
import {deskTest} from './common.mjs'
export default a=>nativeAppearance(a,'dark')
export async function nativeAppearance(a,scheme) {
  const {assert,base,meta,canaries,log,ev,evaluate,until,wait}=a
  assert(/^\/private\/tmp\/canary60-[a-z0-9_-]+$/.test(base))
  assert(['B','C'].includes(meta.group)&&canaries.short.title.startsWith('[Canary]'))
  const guard=await a.surface()
  assert(guard.canaries===3&&guard.rows===3&&guard.focus&&!guard.hidden&&!meta.localTurns)
  assert(['dark','light'].includes(scheme))
  const t=deskTest(a)
  const current=()=>ev('document.documentElement.dataset.theme')
  const point=(kind)=>evaluate(kind=>{
    const patterns={settings:/^(设置|settings)/i,appearance:/^(外观|appearance)$/i,dark:/^(深色|暗色|深色模式|暗色模式|dark)$/i,light:/^(浅色|浅色模式|light)$/i,back:/^(返回应用|back to app)$/i}
    if(kind==='dark'||kind==='light'){
      // Current clients draw the picker on the parent of a one-pixel radio.
      for(const radio of document.querySelectorAll('input[type=radio]')){
        if(!patterns[kind].test(radio.getAttribute('aria-label')||''))continue
        const label=radio.closest('label')
        if(!label?.checkVisibility()||label.closest('[hidden],[inert]'))continue
        const b=label.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2
        if(label.contains(document.elementFromPoint(x,y)))return {x,y}
      }
    }
    const query=kind==='settings'?'[role=menuitem]':'button,[role=tab],[role=radio],[role=option],[role=button],input[name=appearance-theme],label,a'
    for(const el of document.querySelectorAll(query)){
      if(!el.checkVisibility()||!el.offsetWidth||el.closest('[inert],[hidden]'))continue
      if(![el.innerText,el.getAttribute('aria-label'),el.value].some(v=>v&&patterns[kind].test(v.trim())))continue
      const b=el.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2
      if(el.contains(document.elementFromPoint(x,y)))return {x,y}
    }
  },kind)
  async function choose(kind){
    const p=await until('native '+kind,()=>point(kind),2500)
    await t.mouse(p);await wait(650)
  }
  await t.size(1440,920,1)
  await t.go('short',{settle:910})
  if(await current()!==scheme){
    await t.click('[aria-label="打开个人资料菜单"],[aria-label="Open profile menu"]')
    await choose('settings')
    await t.whenSurface('settings')
    await wait(760)
    await t.shot('native-settings')
    await choose('appearance')
    await t.shot('native-appearance')
    await choose(scheme)
    await until('native '+scheme,async()=>await current()===scheme)
    await t.shot('native-'+scheme)
    await choose('back')
    await until('return from native preferences',async()=>(await t.info()).surface!=='settings')
    await t.go('short',{settle:1100})
  }
  const host=await until('native '+scheme+' code block',()=>evaluate(expected=>{
    const block=[...document.querySelectorAll('main [data-code-block]')].at(-1)
    if(document.documentElement.dataset.theme!==expected||block?.dataset.theme!==expected)return
    return {theme:block.dataset.theme,scheme:getComputedStyle(block).colorScheme,background:getComputedStyle(block).backgroundColor}
  },scheme))
  await log('native-'+scheme+'-code',host)
  await t.shot('native-code')
}
