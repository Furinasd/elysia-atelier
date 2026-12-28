// Cold start, trusted composition, draft recovery, a three-frame turn,
// genuine syntax highlighting and long → short recovery. Run separately
// with no pack, a complete v1 pack and a complete v2 pack.
import {deskTest} from './common.mjs'

async function syntax(a, label) {
  const summary=await a.evaluate(()=>{
    // Offscreen code can still have a layout box and a single placeholder
    // span. Check every code sample whose centre the reader can actually hit.
    const codes=[...document.querySelectorAll('main [data-code-block] code')].filter(n=>{
      const b=n.getBoundingClientRect()
      return n.checkVisibility()&&b.width&&b.height&&n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
    })
    return codes.map(code=>{
      const parent=code.closest('[data-code-block]'), computed=getComputedStyle(code)
      const tokens=new Set([...code.querySelectorAll('span')].filter(n=>n.childElementCount===0&&n.textContent.trim()).map(n=>getComputedStyle(n).color))
      return {tokens:tokens.size, ownBackground:computed.backgroundColor, foreground:computed.color,
        surface:getComputedStyle(parent).backgroundColor, inherited:getComputedStyle(code.parentElement).color}
    })
  })
  await a.log(label,summary)
  a.assert(summary.length,'no visible code sample')
  for(const sample of summary){
    a.assert(sample.tokens>2,'syntax colouring missing')
    a.assert.equal(sample.ownBackground,'rgba(0, 0, 0, 0)','theme covered native source')
    a.assert.equal(sample.foreground,sample.inherited,'code inherited paper colour')
  }
}

export default async a=>{
  const t=deskTest(a),{assert,log,wait,meta,ev,until}=a
  assert.equal(meta.group,'C')
  assert.equal(await t.style(),'lively')
  await wait(430)
  const initial=await t.events()
  await log('cold-audio',initial)
  await t.focus()
  await t.typeChinese()
  await wait(3300)
  const events=initial.concat(await t.events())
  const voices=kind=>events.filter(v=>v.kind===kind&&v.clip?.startsWith('voice:'))
  const draft=await t.editState()
  await log('arrival',{draft,events})
  assert(draft?.ok&&draft.n===2&&draft.at===2)
  assert.equal(events.filter(v=>v.kind==='playing'&&v.clip==='hello').length,1)
  assert.equal(voices('playing').length,Number(meta.voiceFiles>0))
  assert.equal(voices('ended').length,voices('playing').length)
  assert(!events.some(v=>v.kind==='error'))
  await t.shot('first-home')
  await t.openQuick()
  await t.shot('first-quick')
  if(!meta.voiceFiles)assert(await ev('document.querySelector("#ely-options").innerText.includes("尚无可用原声")'))
  await t.esc()
  await wait(300)
  assert.deepEqual(await t.editState(),draft,'Esc changed editor, caret or draft')
  await t.clear()
  await wait(770)
  await t.shot('day-before')
  await t.events()
  await t.go('short')
  await until('visible page accent',()=>ev('document.querySelector("#ely-controls")?.dataset.respond==="page"'),800,15)
  const effect=()=>ev('({petals:document.querySelectorAll(".ely-margin i").length,control:document.querySelector("#ely-controls")?.dataset.respond})')
  const at=await effect()
  await wait(135)
  const jewel=await a.evaluate(()=>{
    const margin=document.querySelector('.ely-margin')
    const row=document.querySelector('.app-shell-left-panel [data-app-action-sidebar-thread-active="true"]')
    const r=row?.getBoundingClientRect()
    if(!margin||!r?.width)return null
    const c=getComputedStyle(margin,'::after')
    const x=parseFloat(c.left),y=parseFloat(c.top)
    return {x,y,center:r.top+r.height/2,events:c.pointerEvents,name:c.animationName,
      opacity:parseFloat(c.opacity),hitsRow:row.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))}
  })
  await t.shot('day-response')
  await wait(1050)
  await t.shot('short-day')
  const settled=await effect()
  const after=await t.events()
  const scene=await t.info()
  await log('transition',{at,jewel,settled,scene,after})
  if(scene.still!=='1'){
    assert.equal(jewel?.name,'ely-leaf-gem','expected a sidebar edge flash')
    assert.equal(jewel.events,'none')
    assert(jewel.hitsRow&&jewel.opacity>0&&Math.abs(jewel.center-jewel.y)<1)
    assert(Math.abs(jewel.x-scene.main[0]-4)<=1,'flash left its gutter')
  }
  assert(scene.editorHit&&scene.perf==='full')
  assert.equal(at.petals,scene.still==='1'?0:5)
  assert(!settled.control&&!settled.petals)
  assert.deepEqual(after.filter(e=>e.kind==='playing').map(e=>e.clip),['pageLive'])
  await syntax(a,'short-day-code')
  await t.go('long',{settle:530})
  const long=await t.info()
  await log('long-protection',long)
  assert(long.perf==='active'&&long.scroll>=16000&&long.editorHit&&long.tables>0)
  assert.equal((await effect()).petals,0)
  await t.shot('long-day')
  await syntax(a,'long-day-code')
  const played=(await t.events()).filter(v=>v.kind==='playing')
  assert.deepEqual(played.map(e=>e.clip),['pageLive'],'protection silenced a page')
  await t.go('short',{settle:390})
  const restored=await t.info()
  assert(restored.perf==='full'&&restored.editorHit)
  await log('short-recovered',restored)
  await t.go('plugins',{settle:1100})
  await t.shot('plugins')
  await t.go('home',{settle:1200})
  await t.shot('return-home')
  const repeat=await t.events()
  await log('return-events',repeat)
  assert(!repeat.some(e=>e.kind==='playing'&&(e.clip==='hello'||e.clip.startsWith('voice:'))))
  await t.sim({mode:'night',homePic:'letter'})
  await t.shot('letter-night')
  await t.go('short',{settle:1050})
  await t.shot('back-task-night')
  await syntax(a,'short-night-code')
  await t.sim(meta.prefs)
}
