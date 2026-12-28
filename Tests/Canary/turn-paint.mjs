// Functional cases only. The crest can respond before the conversation lands.
// Observe the actual page decoration, including an append/remove in one turn.
// Nothing below observes the scrolling subtree, scans its nodes or polls frames.
function observe(ids){
  window.__canaryTurnPaint?.stop()
  const root=document.documentElement,control=document.getElementById('ely-controls')
  if(!control)throw Error('Missing flower control')
  const rows=[]
  const fixture=id=>{
    const key=id?.replace(/^local:/,'')
    return !key?null:Object.hasOwn(ids,key)?ids[key]:'other'
  }
  function state(layout=true){
    // Reuse the renderer's numeric counters. Inspect only the two routing
    // markers, never the contents or identity of an answer in the report.
    const thread=[...document.querySelectorAll('main[data-elysia-surface="task"] .thread-scroll-container')]
      .find(n=>!n.closest('[inert],[aria-hidden="true"],.messaging-root')&&
        (!layout||n.checkVisibility()&&n.clientHeight&&n.clientWidth))
    const marker=thread?.querySelector('[data-response-update-thread],[data-response-annotation-conversation]')
    const current=thread?.querySelector('[data-above-composer-conversation-id]')
    const metrics=window.__CODEX_DREAM_SKIN_STATE__?.performanceMetrics
    return {response:fixture(marker?.dataset.responseUpdateThread||marker?.dataset.responseAnnotationConversation),
      composer:fixture(current?.dataset.aboveComposerConversationId),
      ready:layout?!!marker?.getClientRects().length:undefined,perf:root.dataset.dreamPerformance,
      nodes:metrics?.nodeCount,scroll:metrics?.scrollHeight,images:metrics?.imageCount,
      still:root.dataset.elyStill,power:root.dataset.dreamPower}
  }
  const layer=n=>n.classList?.contains('ely-margin')
  const observer=new MutationObserver(records=>{
    const t=performance.now()
    for(const [i,r] of records.entries()){
      // Recover transitions inside one microtask from the following old value.
      const atChange=(node,current)=>{
        const next=records.slice(i+1).find(m=>m.target===node)
        return next?next.oldValue:current
      }
      if(r.target===control&&r.oldValue===null){
        const value=atChange(control,control.dataset.respond)
        rows.push({t,kind:'respond',value:value==='page'?'page':'other',...state(false),
          perf:atChange(root,root.dataset.dreamPerformance),
          petals:document.querySelectorAll('body > .ely-margin i').length})
      }else if(r.target===root){
        rows.push({t,kind:'perf',from:r.oldValue,to:atChange(root,root.dataset.dreamPerformance),
          retained:root.dataset.dreamPerformance==='active'&&!!document.querySelector('body > .ely-margin')})
      }else if(r.target===document.body){
        for(const n of r.removedNodes)if(layer(n))rows.push({t,kind:'drop'})
        for(const n of r.addedNodes)if(layer(n)){
          rows.push({t,kind:'mount',connected:n.isConnected,petals:n.querySelectorAll('i').length,...state(),
            perf:atChange(root,root.dataset.dreamPerformance)})
        }
      }
    }
  })
  observer.observe(control,{attributes:true,attributeOldValue:true,attributeFilter:['data-respond']})
  observer.observe(root,{attributes:true,attributeOldValue:true,attributeFilter:['data-dream-performance']})
  observer.observe(document.body,{childList:true})
  window.__canaryTurnPaint={
    clear(){rows.length=0},
    take(){
      if(!control.isConnected)throw Error('Flower control replaced during observation')
      const petals=[...document.querySelectorAll('.ely-margin i')]
      return {rows:rows.splice(0),end:{...state(),petals:petals.length,
        visible:petals.filter(n=>n.offsetWidth&&n.offsetHeight).length,
        mounted:!!document.querySelector('.ely-margin'),respond:control.hasAttribute('data-respond')}}
    },
    stop(){observer.disconnect();delete window.__canaryTurnPaint}
  }
}

export async function watchTurnPaint(a){
  const ids=Object.fromEntries(Object.entries(a.canaries).map(([name,item])=>[item.id,name]))
  await a.evaluate(observe,ids)
  return {
    clear:()=>a.ev('window.__canaryTurnPaint.clear()'),
    take:()=>a.ev('window.__canaryTurnPaint.take()'),
    stop:()=>a.ev('window.__canaryTurnPaint?.stop()')
  }
}

// helpers.go confirms the requested response and a working editor before
// returning. Use its trusted click boundaries even if the previous response
// was still mounted when the new crest appeared.
export function paintWindows(landings,rows){
  return landings.map(({name,click,ms},i)=>{
    const next=landings[i+1]?.click??Infinity
    const events=rows.filter(r=>r.t>=click&&r.t<next).map(({t,...event})=>({
      ms:Math.round((t-click)*10)/10,...event
    }))
    return {name,landedMs:ms,events}
  })
}

export function checkPaint(assert,turn,count,respond=true){
  const {name,events}=turn
  const cues=events.filter(e=>e.kind==='respond')
  const mounts=events.filter(e=>e.kind==='mount')
  assert.deepEqual(cues.map(e=>e.value),respond?['page']:[],name+' page response')
  if(respond)assert.equal(cues[0].petals,0,name+' retained petals at the route marker')
  assert(!events.some(e=>e.kind==='perf'&&e.to==='active'&&e.retained),
    'Previous layer survived entry into performance mode')
  assert.deepEqual(mounts.map(e=>e.petals),count?[count]:[],name+' transient petal mount')
  for(const m of mounts){
    assert(events.indexOf(m)>events.indexOf(cues[0]),'Petals preceded the new route')
    assert(m.connected,'Short-page petals detached before delivery')
    assert.equal(m.power,'active')
    assert.equal(m.still,'0')
    assert.equal(m.perf,'full','Petals mounted during performance mode')
    assert.equal(m.response,name,'Petals mounted over a previous or missing response')
    assert(m.ready&&(!m.composer||m.composer===name),'Unconfirmed or stale response at paint')
    assert(m.nodes>0&&m.scroll>0&&m.scroll<16000&&m.images<14&&
      (m.scroll<10000||m.nodes<1900&&m.images<8),'Missing or protected layout at paint')
  }
}
