// Localised official menus. Only synthetic fixture data or geometry is recorded.
import {deskTest} from './common.mjs'
export default async a=>{
  const t=deskTest(a), {assert,log,wait,ev,until}=a
  const sound=async label=>{
    const events=await t.events()
    await log(label,events)
    return events.filter(e=>e.kind==='playing').map(e=>e.clip)
  }
  const buttons=()=>a.evaluate(()=>{
    const n=[...document.querySelectorAll('header button,aside [role=button],aside button')].find(n=>n.offsetWidth>0&&n.checkVisibility()&&n.getAttribute('aria-label')?.startsWith('切换模式'))
    if(!n)return
    const items=[n,...n.querySelectorAll('svg,span')].slice(0,7)
    return items.map(n=>[n.tagName,getComputedStyle(n).color,getComputedStyle(n).opacity])
  })
  await t.size(1280,820)
  await t.go('short',{settle:1010})
  await t.events()
  await t.go('short',{settle:680})
  assert.deepEqual(await sound('same-thread'),[])
  await log('sidebar-labels',await buttons())
  await t.click('[aria-label="打开个人资料菜单"]')
  await wait(460)
  await t.shot('account')
  await t.esc()
  await wait(410)
  assert.deepEqual(await sound('account-dismissed'),[])
  await t.click('[aria-label="隐藏侧边栏"]')
  await wait(650)
  await t.shot('collapsed')
  await t.click('[aria-label="显示侧边栏"]')
  await wait(540)
  assert.deepEqual(await sound('sidebar-restored'),[])
  await t.click('[aria-label="打开个人资料菜单"]')
  await wait(380)
  const pt=await a.evaluate(()=>{
    const n=[...document.querySelectorAll('[role=menuitem]')].find(n=>n.offsetWidth&&n.checkVisibility()&&/^设置/.test(n.innerText.trim()))
    if(!n)return
    const b=n.getBoundingClientRect(),x=b.x+34,y=b.y+b.height/2
    if(n.contains(document.elementFromPoint(x,y)))return {x,y}
  })
  assert.deepEqual(await sound('account-expanded'),[])
  await t.mouse(pt)
  await t.whenSurface('settings')
  await wait(900)
  await t.shot('settings')
  assert.deepEqual(await sound('settings-open'),['pageLive'])
  await t.esc()
  await wait(660)
  if((await t.info()).surface==='settings'){
    const back=await a.evaluate(()=>{
      // Settings has its own navigation. Select the explicit back action,
      // never a preference toggle or a previous sidebar destination.
      for(const n of document.querySelectorAll('button,a,[role=button]')){
        if(!n.checkVisibility()||!/^(返回应用|Back to app)$/i.test(n.innerText?.trim()))continue
        const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2
        if(n.contains(document.elementFromPoint(x,y)))return {x,y}
      }
    })
    assert(back,'No active return from settings')
    await t.mouse(back)
    await until('return from settings',async()=> (await t.info()).surface!=='settings')
    await wait(450)
  }
  await t.go('short',{settle:750})
  await t.size(1640,868)
  await t.events()
  await t.click('button[aria-label="显示标签页"]')
  await wait(810)
  await t.shot('split')
  const split=await t.info()
  await log('split-live',split)
  assert(split.editorHit&&split.thread[2]<split.main[2]-200)
  assert.deepEqual(await sound('split-no-landing'),[])
  await t.focus()
  await t.insert('草稿')
  await wait(200)
  const draft=await t.editState()
  await t.openQuick()
  await t.shot('split-quick')
  await t.esc()
  await wait(330)
  assert(draft?.n===2&&draft.at===2)
  assert.deepEqual(await t.editState(),draft)
  await t.clear()
  if(await ev('!!document.querySelector("button[aria-label=隐藏标签页]")'))await t.click('button[aria-label="隐藏标签页"]')
  await wait(510)
  await t.reset()
  await until('page ready',async()=>(await t.info()).editorHit)
}
