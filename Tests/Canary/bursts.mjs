import {deskTest} from './common.mjs'
import {checkPaint,paintWindows,watchTurnPaint} from './turn-paint.mjs'

export default async a=>{
  const {log,wait,ev,assert}=a,t=deskTest(a)
  const keep=()=>ev('window.__canaryAudio.filter(x=>x.kind==="playing")')
  if((await t.info()).surface!=="home")await t.go('home',{settle:700})
  await wait(2300)
  const watch=await watchTurnPaint(a)
  try{
    for(const style of ["daily","lively","gentle"]){
      await t.change(style)
      await wait(750)
      await t.events()
      await watch.clear()
      const stats=[],landings=[]
      for(const name of ['short','long','short','plugins']){
        const landed=await t.go(name,{settle:55})
        const info=await t.info()
        landings.push(landed)
        stats.push({name,at:landed.at,ms:landed.ms,mode:info.perf,surface:info.surface,
          nodes:info.nodes,scroll:info.scroll,still:info.still,editorHit:info.editorHit})
      }
      await wait(1030)
      const sounds=(await keep()).map(x=>[x.clip,x.t])
      const {rows,end}=await watch.take()
      const flowers=rows.filter(r=>r.kind==='respond').map(r=>[Math.round(r.t),r.value,r.petals])
      const turns=paintWindows(landings,rows)
      await log("rhythm-"+style,{stats,sounds,flowers})
      await log("paint-"+style,{turns,end})
      assert.equal(flowers.length,4)
      assert(flowers.every((f,i)=>f[1]==='page'&&(!i||f[0]-flowers[i-1][0]<=500)),"four confirmed arrivals must form one burst")
      assert.deepEqual(sounds.map(s=>s[0]),{daily:["page"],lively:Array(4).fill("pageLive"),gentle:["pageSoft"]}[style])
      if(style==='gentle')assert(sounds[0][1]>=flowers[3][0]+500)
      assert.equal(stats[0].mode,"full")
      assert.equal(stats[1].mode,"active")
      assert.equal(stats[2].mode,"full")
      assert(stats[1].scroll>=16000,'Long fixture did not land')
      for(const i of [0,1,2]){
        const entry=stats[i]
        assert(entry.surface==='task'&&entry.editorHit&&entry.nodes>0)
        const count=entry.name==='long'||entry.still==='1'?0:{daily:3,lively:5,gentle:1}[style]
        checkPaint(assert,turns[i],count)
      }
      assert.equal(turns[3].events.filter(e=>e.kind==='respond').length,1,'Missing plugins landing')
      assert(!end.mounted&&!end.respond,'Page decoration survived the burst')
      await t.go("home",{settle:890})
    }
  }finally{
    await watch.stop()
  }
  await t.change("lively")
}
