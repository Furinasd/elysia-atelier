// Exercise message-surface exclusions inside the isolated client. Explicitly
// label the in-page fixture separately from a native route (when offered).
import {deskTest} from './common.mjs'
export default async a=>{
  const {wait,ev,evaluate,assert,log,until}=a,t=deskTest(a)
  assert.equal(a.meta.group,'C')
  assert.equal(await t.style(),'lively')
  await t.go('short',{settle:930})
  await t.events()
  const landing=async (name,surface,expected)=>{
    await wait(640)
    const s=await t.info()
    const cues=(await t.events()).filter(e=>e.kind==='playing').map(e=>e.clip)
    await log('fixture-'+name,{surface:s.surface,art:s.art,cues})
    assert.equal(s.surface,surface)
    assert.deepEqual(cues,expected)
  }
  const mount=kind=>evaluate(kind=>{
    document.getElementById('canary-messaging')?.remove()
    const main=document.querySelector('main[data-elysia-surface]')
    const host=document.createElement('section')
    host.id='canary-messaging'
    host.dataset.conversationId='canary-example'
    host.style.cssText='position:absolute;left:18px;top:80px;width:300px;pointer-events:none;z-index:1'
    host.className='messaging-root messaging-embedded'
    if(kind==='cache')host.setAttribute('aria-hidden','true')
    if(kind==='inert')host.inert=true
    if(kind==='floating')host.dataset.floating=''
    if(kind==='hidden')host.hidden=true
    const pane=document.createElement('div')
    pane.className='thread-pane'
    const list=document.createElement('div')
    list.setAttribute('data-role','messages-scroll')
    list.style.cssText='width:290px;height:167px'
    for(const own of [false,true]){
      const row=document.createElement('article')
      row.className=own?'message-row self':'message-row'
      if(!own&&kind!=='call')row.dataset.dotMessage='true'
      const bubble=document.createElement('div')
      bubble.className='message-bubble'
      const text=document.createElement('p')
      text.dataset.markdownTextStyle=own?'user-message':'assistant-message'
      text.textContent=own?'[Canary] 谢谢你。':'[Canary] 给你留了一朵花。'
      if(!own&&kind==='history')row.hidden=true
      bubble.append(text);row.append(bubble);list.append(row)
    }
    pane.append(list);host.append(pane);main.append(host)
  },kind)
  try{
    for(const kind of ['cache','inert','hidden','floating','call','history']){
      await mount(kind)
      await landing(kind,'task',[])
    }
    await mount('embedded')
    await landing('embedded','dot',['pageLive'])
    for(const [day,mode] of [['blush','day'],['wine','day'],['wine','night']]){
      await t.sim({day,mode})
      const styles=await ev(`[...document.querySelectorAll('#canary-messaging .message-bubble')].map(el=>{
        const c=getComputedStyle(el),child=getComputedStyle(el.firstElementChild)
        return {color:c.color,child:child.color,layer:c.backgroundColor,nested:child.backgroundColor,radius:c.borderRadius}
      })`)
      await log('fixture-bubbles',{day,mode,styles})
      assert.equal(styles.length,2)
      assert.notEqual(styles[0].radius,styles[1].radius)
      for(const row of styles){
        assert.notEqual(row.layer,'rgba(0, 0, 0, 0)')
        assert.equal(row.nested,'rgba(0, 0, 0, 0)')
        assert.equal(row.color,row.child)
      }
      assert.equal((await t.info()).art,'cat')
    }
    await t.sim(a.meta.prefs)
    await landing('repaint','dot',[])
  } finally {
    await ev('document.getElementById("canary-messaging")?.remove()')
  }
  await landing('unmounted','task',['pageLive'])
  const point=await ev(`(()=>{
    const entry=[...document.querySelectorAll('aside button[data-sidebar-destination]')].find(el=>
      el.checkVisibility()&&el.offsetWidth&&/^小蕾[咪米]$/.test(el.innerText.trim()))
    if(!entry)return
    const r=entry.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
    if(entry.contains(document.elementFromPoint(x,y)))return {x,y}
  })()`)
  if(!point){
    await log('uncovered',{reason:'native partner chat is unavailable in this signed-out profile'})
    return
  }
  await t.mouse(point)
  await until('native embedded chat',async()=>(await t.info()).surface==='dot')
  await wait(780);await t.shot('native-dot')
  assert.equal((await t.info()).art,'cat')
  assert.deepEqual((await t.events()).filter(e=>e.kind==='playing').map(e=>e.clip),['pageLive'])
  await t.go('short',{settle:770})
}
