// A replay or idle timer alone must not put a bookmark in the flower.
import {deskTest} from './common.mjs'
export default async a => {
  const {assert,ev,wait,until,log,page,meta}=a
  const t=deskTest(a)
  const note=()=>ev('document.getElementById("ely-controls")?.dataset.note || ""')
  const where=()=>ev(`(()=>{
    const n=[...document.querySelectorAll('main .thread-scroll-container')].find(el=>el.checkVisibility()&&el.offsetWidth&&el.offsetHeight)
    if(!n)return
    const b=n.getBoundingClientRect(),x=Math.round(b.left+b.width*.28),y=Math.round(b.top+b.height*.38)
    return {x,y,hit:n.contains(document.elementFromPoint(x,y)),height:n.clientHeight,away:n.scrollHeight-n.clientHeight-n.scrollTop}
  })()`)
  const scrollBack=async()=>{
    const point=await where()
    assert(point?.hit)
    const {x,y}=point
    await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y})
    for(let i=0;i<12;i++){
      await page.send('Input.dispatchMouseEvent',{type:'mouseWheel',x,y,deltaX:0,deltaY:-118})
      await wait(70)
    }
    await wait(340)
    const now=await where()
    await log('reread',{before:point,after:now})
    assert(now.away>now.height&&now.away>point.away+500)
  }
  await t.go('long',{settle:1250})
  assert.equal((await t.info()).perf,'active')
  await t.events()
  await wait(5320)
  assert.equal(await note(),'')
  await scrollBack()
  assert.equal(await note(),'')
  await until('quiet reading bookmark',async()=>await note()==='bloom',7200,120)
  assert.deepEqual((await t.events()).filter(e=>e.kind==='playing'),[])
  await t.shot('reading-mark')
  await t.openQuick()
  await t.shot('reading-closed')
  await t.act('note')
  await wait(390)
  await t.shot('reading-open')
  assert.equal(await note(),'')
  await wait(2100)
  const playing=(await t.events()).filter(e=>e.kind==='playing').map(e=>e.clip)
  await log('reading-manual',{playing})
  assert.deepEqual(playing,[meta.voiceFiles===16?'voice:here':'mark'])
  await scrollBack()
  await wait(5300)
  assert.equal(await note(),'','repeated reading unsolicited')
  assert.deepEqual((await t.events()).filter(e=>e.kind==='playing'),[])
  await t.go('short',{settle:550})
  assert.equal((await t.info()).perf,'full')
}
