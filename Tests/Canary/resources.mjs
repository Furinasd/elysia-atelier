// Compare two signed C candidates in separate, fresh profiles. This is a
// retained-memory check. Explicit collection makes it unsuitable for timings.
import {deskTest} from './common.mjs'
export default async a=>{
  const {meta,log,wait,page,assert,request,evaluate}=a
  const t=deskTest(a)
  assert.equal(meta.group,'C')
  assert.equal(meta.localTurns,false)
  const sample=async(label,installed=true)=>{
    const scene=await t.info()
    assert(scene.editorHit&&scene.focus&&!scene.hidden)
    if(installed){
      assert.equal(scene.perf,label==='long'?'active':'full')
      if(label==='long')assert(scene.scroll>=16000&&scene.tables>0)
    }
    const nodes=await evaluate(()=>({
      seal:document.querySelectorAll('#ely-controls').length,
      panels:document.querySelectorAll('#ely-options').length,
      owned:document.querySelectorAll('[data-dream-owned]').length
    }))
    assert.equal(nodes.seal,Number(installed))
    assert.equal(nodes.panels,Number(installed))
    if(!installed)assert.equal(nodes.owned,0)
    await page.send('HeapProfiler.collectGarbage')
    const {usedSize,embedderHeapUsedSize,backingStorageSize}=await page.send('Runtime.getHeapUsage')
    const dom=await page.send('Memory.getDOMCounters')
    assert(Number.isFinite(usedSize)&&usedSize>0)
    await log('retained',{label,nodes,dom,usedSize,embedderHeapUsedSize,backingStorageSize,scene},true)
    await log('heapKiB',{label,js:Math.round(usedSize/1024),nodes:dom.nodes,listeners:dom.jsEventListeners})
  }
  await t.focus()
  await wait(5100)
  const greeting=await t.events()
  await log('greetingClips',greeting.filter(e=>e.kind==='ended').map(e=>e.clip))
  await sample('home')
  for(const [name,label] of [['short','short'],['long','long'],['short','returned']]){
    await t.go(name,{settle:2100})
    await sample(label)
  }
  await request('pause')
  await wait(1800)
  await sample('pause',false)
  await request('apply')
  await wait(2100)
  await sample('reapplied')
}
