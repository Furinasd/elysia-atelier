// Verify both deployments using only the signed companion application's
// built-in second preset, copied into this run's disposable theme directory.
import {deskTest} from './common.mjs'

export default async a=>{
  const {request,ev,assert,page,wait,log,until,save,json,themeDir,base}=a
  assert.equal(a.meta.group,'C')
  assert.equal(themeDir,base+'/home/Library/Application Support/ElysiaAtelier/theme')
  const file=themeDir+'/theme.json'
  const prev=await json(file)
  const theme=await json(base+'/Resources/Engine/assets/firefly-maid-garden-theme.json')
  assert.equal(prev.id,'elysia-origin')
  assert.equal(theme.id,'firefly-maid-garden')
  const t=deskTest(a)
  const media=reduce=>page.send('Emulation.setEmulatedMedia',{features:reduce?[{name:'prefers-reduced-motion',value:'reduce'}]:[]})
  const state=()=>ev(`(()=>{
    const list=document.querySelectorAll('#codex-dream-skin-video'),v=list[0]
    const root=document.documentElement,css=v&&getComputedStyle(v)
    const cover=getComputedStyle(root).getPropertyValue('--dream-skin-art')
    const main=[...document.querySelectorAll('main')].find(n=>n.checkVisibility()&&n.offsetWidth&&n.offsetHeight)
    return {theme:root.dataset.dreamTheme,videos:list.length,cover:cover.includes('blob:'),
      reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,
      visible:!!(v?.offsetWidth&&+css.opacity>0&&css.visibility!=='hidden'),
      home:v?.classList.contains('dream-skin-video-home'),paused:v?.paused,muted:v?.muted,
      error:v?.error?.code,time:v?.currentTime,ready:v?.readyState,
      source:!!main&&[null,'::before','::after'].some(p=>getComputedStyle(main,p).backgroundImage.includes('blob:')),
      controls:document.querySelectorAll('#ely-controls').length}
  })()`)
  const snapshot=async label=>{
    const x=await state()
    await log(label,x)
    assert.equal(x.error,undefined)
    assert.equal(x.videos,1)
    assert.equal(x.controls,0)
    assert(x.cover&&x.muted)
    await t.shot(label)
    return x
  }
  // The previous scenario can leave a task on screen. Confirm the home
  // editor first so a correctly paused task video never counts as a failure.
  if((await t.info()).surface!=='home')await t.go('home',{settle:700})
  assert.equal((await t.info()).surface,'home')
  try {
    await save(file,theme)
    await request('apply')
    await until('theme ready',async()=> (await state()).videos===1)
    const reduced=(await state()).reduced
    if(!reduced) {
      await until('home playback',async()=> (await state()).time>.35,5000,100)
      const x=await snapshot('firefly-home')
      assert(x.home&&x.visible&&!x.paused&&x.ready>=2)
      await wait(360)
      assert.notEqual(x.time,(await state()).time)
    } else await log('uncovered',{reason:'system reduces motion'})
    await t.go('short',{settle:970})
    const task=await snapshot('firefly-task')
    assert(!task.home&&task.paused&&!task.visible)
    assert((await t.info()).editorHit)
    await wait(460)
    assert.equal((await state()).time,task.time)
    await media(true)
    await t.go('home',{settle:800})
    const still=await snapshot('firefly-still')
    assert(still.reduced&&still.paused&&!still.home&&!still.visible)
  } finally {
    await media(false)
    await save(file,prev)
    await request('apply')
  }
  await wait(680)
  const back=await state()
  await log('back-to-elysia',back)
  assert.equal(back.theme,'elysia-origin')
  assert.equal(back.videos,0)
  assert.equal(back.controls,1)
  assert((await t.info()).editorHit)
}
