// Test the real scroller and composer. Page motion and sound opt-outs
// are independent. No real desktop accessibility setting is modified.
import {deskTest} from './common.mjs'
import {checkPaint,paintWindows,watchTurnPaint} from './turn-paint.mjs'
export default async a=>{
  const t=deskTest(a),{assert,log,wait,page,meta}=a
  assert.equal(meta.group,'C')
  const reduced=value=>page.send('Emulation.setEmulatedMedia',{features:value?[{name:'prefers-reduced-motion',value:'reduce'}]:[]})
  const read=async(name,style,landed,count=0,respond=true)=>{
    const {editorHit,focus,hidden,perf,still,nodes,scroll,images}=await t.info()
    const e=await t.events()
    const cues=e.filter(x=>x.kind==='playing').map(x=>x.clip)
    const {rows,end}=await watch.take()
    const [turn]=paintWindows([landed],rows)
    await log(name,{editorHit,focus,hidden,perf,cues,still,nodes,scroll,images,turn,end})
    assert(editorHit&&focus&&!hidden)
    assert.deepEqual(cues,style?[style]:[])
    assert.equal(perf,landed.name==='short'?'full':'active')
    assert.equal(end.perf,perf)
    assert.equal(end.response,landed.name,'Response changed after landing')
    assert(end.ready&&nodes>0)
    if(landed.name==='long')assert(scroll>=16000,'Long fixture not mounted')
    if(landed.name==='images')assert(images>=14,'Image fixture not mounted')
    const expected=still==='1'?0:count
    checkPaint(assert,turn,expected,respond)
    if(!expected)assert(!end.mounted&&!end.petals,'Unexpected page decoration after landing')
  }
  const petals=async()=>{
    const {total,shown}=await a.evaluate(()=>{
      const nodes=[...document.querySelectorAll('.ely-margin i')]
      return {total:nodes.length,shown:nodes.filter(n=>n.offsetWidth&&n.offsetHeight).length}
    })
    assert.equal(shown,total,'Mounted page petals have no layout box')
    return total
  }
  await t.go('short',{settle:900})
  const watch=await watchTurnPaint(a)
  try{
    for(const [style,cue,count] of [['daily','page',3],['lively','pageLive',5],['gentle','pageSoft',1]]){
      await t.change(style)
      await wait(800)
      await t.events()
      for(const target of ['long','short']){
        const landed=await t.go(target,{settle:165})
        const appearance=await t.info(),visible=await petals()
        await log('petals-'+style+'-'+target,{visible,still:appearance.still,perf:appearance.perf})
        assert.equal(appearance.perf,target==='short'?'full':'active')
        assert.equal(visible,target==='short'&&appearance.still!=='1'?count:0)
        await wait(695)
        await read('slow-'+style+'-'+target,cue,landed,target==='short'?count:0)
      }
    }
    await t.change('lively')
    await wait(810)
    await reduced(true)
    await wait(440)
    await t.events()
    const images=await t.go('images',{settle:170})
    assert.equal((await t.info()).still,'1')
    assert.equal(await petals(),0)
    await wait(1720)
    await read('system-reduced','pageLive',images)
    assert.equal((await t.info()).perf,'active')
    const short=await t.go('short',{settle:150})
    assert.equal(await petals(),0)
    await read('system-reduced-short','pageLive',short)
    assert.equal((await t.info()).perf,'full')
    await reduced(false)
    await wait(460)
    // Simulate a patch from a second window through the public renderer hook.
    for(const [name,patch,sound,count] of [
      ['silent-effects',{effects:false},null,5],
      ['zero-volume',{volume:0},null,5],
      ['greeting-petals-off',{petals:false},'pageLive',5],
      ['light',{motion:1},'pageLive',3],
      ['still',{motion:0},'pageLive',0],
      ['immersion',{motion:3},null,0],
      ['paused',{companionPaused:true},null,0],
      ['resume',{},'pageLive',5]]){
      await t.sim({...meta.prefs,...patch})
      assert(!(await t.events()).some(x=>x.kind==='playing'),'delayed audio after preferences changed')
      const respond=!patch.companionPaused&&patch.motion!==3
      const long=await t.go('long',{settle:650})
      await read(name+'-long',sound,long,0,respond)
      const short=await t.go('short',{settle:155})
      assert.equal(await petals(),(await t.info()).still==='1'?0:count)
      await read(name+'-short',sound,short,count,respond)
      await wait(640)
      const tail=await watch.take()
      if(tail.rows.some(r=>r.kind==='respond'||r.kind==='mount')){
        await log(name+'-late',tail)
        assert.fail('Repeated page response after the 155 ms sample')
      }
    }
    await t.change('gentle')
    await t.events()
    const long=await t.go('long')
    await t.focus()
    await t.insert('花签')
    await wait(910)
    await read('gentle-typing-cancels-tail',null,long)
    assert.equal((await t.editState()).n,2)
    await t.clear()
    await t.change('lively')
  }catch(error){
    await log('paint-unread',await watch.take())
    throw error
  }finally{
    try{await watch.stop()}finally{
      await reduced(false)
      await t.sim(meta.prefs)
    }
  }
}
