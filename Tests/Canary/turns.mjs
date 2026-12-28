// Only the private, unauthenticated fixture can reply. Never answer or
// dismiss a native request. The whole profile closes with the pending card.
import assert from 'node:assert/strict'
import {deskTest} from './common.mjs'
import {meter} from './meter.mjs'

const voiceInterval=600000
// run.py can chain cases. Each entry point has its own ESM URL but shares
// one session API. Store only the observed start of an automatic finish.
const receipt=Symbol.for('canary.automaticFinish')
const voice=a=>Object.values(a.meta.sounds).includes('voice:finish')
const pages=['pageLive','pageSoft','page']
const cues=audio=>audio.filter(e=>e.clip&&!pages.includes(e.clip))
function expectClips(audio,expected){
  const clips=cues(audio)
  for(const kind of ['play','playing','ended']){
    assert.deepEqual(clips.filter(e=>e.kind===kind).map(e=>e.clip),expected,kind+' sequence')
  }
  assert(!clips.some(e=>e.kind==='error'||e.kind==='reject'),'audio failed')
  for(const name of expected){
    const events=clips.filter(e=>e.clip===name)
    const start=events.find(e=>e.kind==='playing')
    const end=events.find(e=>e.kind==='ended')
    assert(start.t>=events.find(e=>e.kind==='play').t&&end.t>start.t,'incomplete playback: '+name)
  }
}

async function checkLocal(a){
  const {meta,fs,base}=a
  assert(meta.localTurns && (meta.group==='C'||meta.group==='B'))
  assert(/^\/private\/tmp\/canary60-[a-z0-9_-]+$/.test(base))
  const config=await fs.readFile(base+'/home/.codex/config.toml','utf8')
  assert(/^model_provider = "canary"$/m.test(config)&&
    /^base_url = "http:\/\/127\.0\.0\.1:\d+\/[a-f0-9]{32}\/v1"$/m.test(config)&&
    /^requires_openai_auth = false$/m.test(config)&&/^sandbox_mode = "read-only"$/m.test(config))
  assert(!(await fs.readdir(base+'/home/.codex')).includes('auth.json'))
  assert.deepEqual(await fs.readdir(base+'/Canary'),[])
  if(meta.voiceFiles===16)assert(voice(a),'complete pack lacks finish')
}

async function pause(a,t,value){
  assert.equal(a.meta.group,'C')
  const paused=()=>a.ev('document.documentElement.hasAttribute("data-ely-paused")')
  assert.equal(await paused(),!value)
  await t.openQuick()
  await t.act('toggle:companionPaused')
  await a.until('pause switch',async()=>await paused()===value)
  if(await a.ev('document.querySelector("#ely-options")?.matches(":popover-open")'))await t.esc()
  await a.until('pause persisted',async()=>(await a.json(a.stateRoot+'/elysia5.json'))?.companionPaused===value)
}

async function prepare(a,{cold=false}={}){
  await checkLocal(a)
  const {ev,evaluate,canaries,wait,until,log}=a
  const t=deskTest(a)
  if(cold)await pause(a,t,true) // no page sound before the first alert
  await t.go('short',{settle:1100})
  await evaluate(thread=>{
    window.__flowerSignals=[]
    window.__flowerWatcher?.abort()
    window.__flowerWatcher=new AbortController()
    const opts={signal:window.__flowerWatcher.signal}
    const mark=(kind,extra)=>window.__flowerSignals.push({kind,t:performance.now(),hidden:document.hidden,focus:document.hasFocus(),...extra})
    let turn
    const controls=document.getElementById('ely-controls')
    if(controls){
      const notes=new MutationObserver(()=>{
        if(controls.dataset.note==='bloom')mark('bookmark')
      })
      notes.observe(controls,{attributes:true,attributeFilter:['data-note']})
      opts.signal.addEventListener('abort',()=>notes.disconnect(),{once:true})
    }
    window.addEventListener('blur',()=>mark('blur'),opts)
    document.addEventListener('visibilitychange',()=>mark('visibility'),opts)
    window.addEventListener('message',e=>{
      if(e.origin!==location.origin||e.source!==window||e.data?.hostId!=='local')return
      const msg=e.data.type==='mcp-request'?e.data.request:e.data.type==='mcp-notification'?e.data:null
      if(!msg||msg.params?.threadId!==thread)return
      const {method,params}=msg
      if(method==='thread/status/changed'){
        for(const f of params.status?.activeFlags||[])if(['waitingOnUserInput','waitingOnApproval'].includes(f))mark(f)
      }else if(method==='turn/started'){
        turn=params.turn?.id
        mark(method)
      }else if(method==='turn/completed'){
        const status=params.turn?.status
        mark(method,{matched:!!turn&&turn===params.turn?.id,
          status:['completed','interrupted','failed'].includes(status)?status:'unknown',error:!!params.turn?.error})
      }else if(method==='item/started'&&params.item?.type==='agentMessage'&&params.item.questions?.length)mark('hasQuestions')
      else if(['error','item/tool/requestUserInput','item/permissions/requestApproval'].includes(method))mark(method)
    },opts)
  },canaries.short.id)
  const signals=()=>ev('window.__flowerSignals.slice()')
  const untilSignal=(kind,ms=12000)=>until(kind,async()=>(await signals()).some(v=>v.kind===kind),ms)
  const run=async name=>{
    assert(['short','finish','draft','wait','question','approval','abort','failure','background'].includes(name))
    await t.focus()
    const draft=await t.editState()
    assert(draft?.ok&&draft.n===0)
    const correct=await evaluate(thread=>!document.hidden&&document.hasFocus()&&
      [...document.querySelectorAll('main .thread-scroll-container')].some(el=>
        el.checkVisibility()&&el.contains(document.activeElement)&&
        [...el.querySelectorAll('[data-response-update-thread],[data-response-annotation-conversation]')].some(n=>
          n.dataset.responseUpdateThread===thread||n.dataset.responseAnnotationConversation===thread)),canaries.short.id)
    assert(correct,'Only the verified temporary thread can submit a test item')
    const before=await t.events()
    assert(!before.some(e=>['attention','done'].includes(e.clip)&&['play','playing'].includes(e.kind)),'unexpected alert between turns')
    await ev('window.__flowerSignals.length=0')
    const text='[Canary] '+name
    await t.insert(text)
    await wait(130)
    assert(await evaluate(value=>document.activeElement.textContent.trim()===value,text))
    await t.key('Enter','Enter',13)
    await untilSignal('turn/started')
  }
  async function record(name){
    const audio=await t.events()
    const result={signals:await signals(),audio,played:audio.filter(e=>e.kind==='playing').map(e=>e.clip)}
    await log('reply-'+name,result)
    const starts=result.signals.filter(s=>s.kind==='turn/started')
    assert.equal(starts.length,1)
    assert(!starts[0].hidden&&starts[0].focus)
    return result
  }
  const close=()=>evaluate(()=>{
    window.__flowerWatcher.abort()
    delete window.__flowerWatcher
    delete window.__flowerSignals
  })
  return {t,run,record,untilSignal,signals,close}
}

async function hidden(a,t,body){
  const monitor=await meter(a)
  try{
    await monitor.query('hide')
    try{
      await a.until('background',async()=>{const x=await t.info();return x.hidden&&!x.focus&&x.power==='background'})
      await body()
      const x=await t.info()
      assert(x.hidden&&!x.focus&&x.power==='background')
    }finally{
      await monitor.query('show')
      await a.page.send('Page.bringToFront')
    }
    await a.until('restored foreground',()=>a.ev('!document.hidden&&document.hasFocus()'))
  }finally{await monitor.close()}
}

// Check only ownership, native control attributes, visibility and centre hits.
// An approval card can legitimately replace the entire composer.
function cardState(id,kind){
  const visible=n=>n.checkVisibility()&&n.offsetHeight>0&&n.offsetWidth>0&&
    !n.closest('[inert],[hidden],[data-app-shell-active-page="false"],[data-dream-owned]')
  const hit=n=>{
    if(!visible(n)||n.disabled||n.closest('[aria-disabled="true"]'))return false
    const b=n.getBoundingClientRect()
    return b.top>innerHeight/2&&n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
  }
  const active=[...document.querySelectorAll('[data-app-action-sidebar-thread-active="true"]')].some(n=>
    visible(n)&&n.dataset.appActionSidebarThreadId==='local:'+id)
  const main=[...document.querySelectorAll('main')].find(n=>visible(n)&&
    [...n.querySelectorAll('.thread-scroll-container [data-response-update-thread],.thread-scroll-container [data-response-annotation-conversation]')]
      .some(el=>visible(el)&&(el.dataset.responseUpdateThread===id||el.dataset.responseAnnotationConversation===id)))
  if(!main||!active)return {active,thread:!!main,ready:false}
  // The two-option single-choice fixture has no separate Send button.
  // Look for its native navigation surface and the two available choices.
  const approvals=[...main.querySelectorAll('[data-codex-approval-surface]')].filter(visible)
  const questions=[...main.querySelectorAll('[data-codex-composer-request-navigation]')].filter(visible)
  const cards=kind==='approval'?approvals:questions
  const actions=cards.flatMap(n=>[...n.querySelectorAll('button,[role="button"],[role="radio"]')]).filter(hit)
  const choices=actions.filter(n=>!n.matches('[aria-haspopup="menu"],[data-request-input-submit],[data-request-input-dismiss]'))
  const controls=choices.length
  const ready=cards.length===1&&controls>=2
  return {active,thread:true,ready,controls,approvals:approvals.length,questions:questions.length}
}

async function lockState(a){
  return a.evaluate(async()=>{
    const {held,pending}=await navigator.locks.query()
    const count=list=>list.filter(x=>x.name==='elysia-attention').length
    return {held:count(held),pending:count(pending)}
  })
}

export async function pending(a,kind,{cold=false,paused=false,foreground=false}={}){
  assert(['question','approval'].includes(kind))
  const {t,run,record,signals,close}=await prepare(a,{cold})
  const {wait,log,ev,until}=a
  try{
    const flag=kind==='approval'?'waitingOnApproval':'waitingOnUserInput'
    const request=kind==='approval'?'item/permissions/requestApproval':'item/tool/requestUserInput'
    const matches=s=>s.kind===flag||(kind==='question'&&s.kind==='hasQuestions')
    await run(kind)
    if(!foreground)await t.go('long',{settle:700})
    if(cold&&!paused)await pause(a,t,false)
    const isPaused=await ev('document.documentElement.hasAttribute("data-ely-paused")')
    if(cold)assert.equal(isPaused,paused)
    const history=await ev('window.__canaryPlayingCount')
    await log('alert-before',{kind,foreground,cold,paused:isPaused,history})
    assert(Number.isInteger(history))
    if(cold)assert.equal(history,0,'first alert requires a new profile with no earlier playback')
    if(!cold&&!foreground&&!isPaused&&a.meta.group==='C')assert(history>0,'expected a page sound before the warm alert')
    const check=async()=>{
      await until('native '+flag,async()=>(await signals()).some(matches),20000,100)
      await wait(2300)
      const result=await record(kind)
      // The host can send the request and its status flag in either order.
      // Require the flag (or structured async question) and time the first
      // matching event, even if a request reached the player sooner.
      const trigger=result.signals.find(s=>matches(s)||s.kind===request)
      assert(result.signals.filter(s=>matches(s)||s.kind===request)
        .every(s=>s.hidden===!foreground&&s.focus===foreground))
      assert(!result.signals.some(s=>['turn/completed','error'].includes(s.kind)))
      assert(!result.signals.some(s=>s.kind==='bookmark'||(kind==='approval'?s.kind==='waitingOnUserInput':s.kind==='waitingOnApproval')))
      if(!foreground)assert(!result.signals.some(s=>s.kind==='visibility'&&!s.hidden),'lost background')
      const locks=await lockState(a)
      const timeline=audio=>audio.filter(e=>e.clip==='attention').map(({kind,t,lane,time,duration})=>
        ({kind,ms:Math.round(t-trigger.t),lane:lane||'media',time,duration}))
      await log('alert-locks',{kind,...locks,timeline:timeline(result.audio)})
      if(locks.held||locks.pending||!result.played.includes('attention')||
         !result.audio.some(e=>e.kind==='ended'&&e.clip==='attention')){
        // Preserve the 2.3s verdict. Diagnose a late decoder or a stuck lock
        // while the same window is still hidden, without accepting a retry.
        await wait(3500)
        const tail=await t.events()
        await log('alert-late',{kind,...await lockState(a),timeline:timeline(tail),tail})
      }
      assert.deepEqual(locks,{held:0,pending:0})
      expectClips(result.audio,['attention'])
      const played=result.audio.find(e=>e.kind==='playing'&&e.clip==='attention')
      assert(played.t>=trigger.t-1,'unrelated alert preceded the request')
      const requested=result.audio.find(e=>e.kind==='play'&&e.clip==='attention')
      assert.equal(played.volume??requested.volume,a.meta.prefs.volume)
      if(played.lane==='buffer'){
        assert(played.peak>0,'no samples reached the gain output')
        assert.equal(result.audio.filter(e=>e.kind==='closed'&&e.lane==='buffer').length,1)
      }
      if(cold)assert.equal(await ev('window.__canaryPlayingCount'),1)
      if(foreground)assert(!result.signals.some(s=>s.kind==='blur'||s.hidden))
    }
    if(foreground)await check()
    else await hidden(a,t,check)
    const id=a.canaries.short.id
    if(!foreground)await t.click('[data-app-action-sidebar-thread-id="local:'+id+'"]')
    const state=()=>a.evaluate(cardState,id,kind)
    await wait(900)
    await log('pending-native',await state())
    const card=await until('native '+kind+' controls',async()=>{const x=await state();return x.ready&&x})
    await log('pending-control',{kind,card,...await t.info()})
    await t.shot('pending-'+kind)
    await wait(1700)
    assert((await state()).ready,'request vanished without a decision')
    assert(!(await signals()).some(s=>s.kind==='turn/completed'),'unexpected response to a pending request')
    const after=await t.events()
    await log('pending-return',{kind,after})
    expectClips(after,[])
    assert.deepEqual(await lockState(a),{held:0,pending:0})
    assert.deepEqual(await a.fs.readdir(a.base+'/Canary'),[])
  }finally{await close()}
}

// Keep the expected sequence independent of what the audio observer reports.
// The waiting line and manual replay never start or extend the finish interval.
async function complete(a,tracker,name,{spoken,waitingLine=false,background=false}={}){
  const status=name==='abort'?'interrupted':name==='failure'?'failed':'completed'
  const positive=['short','finish','wait'].includes(name)
  const {untilSignal,record}=tracker
  await untilSignal('turn/completed',name==='wait'?16000:10000)
  await a.wait(name==='wait'?3650:3600)
  const result=await record(name)
  const {signals,audio}=result
  const end=signals.filter(s=>s.kind==='turn/completed')
  assert.equal(end.length,1,'exactly one terminal event')
  const final=end[0]
  assert(final.matched,'completion belongs to another turn')
  assert.equal(final.status,status)
  assert.equal(final.error,status==='failed')
  assert.equal(final.hidden,background)
  assert.equal(final.focus,!background)
  if(!background)assert(!signals.some(s=>s.kind==='blur'||s.hidden),'foreground was lost')
  const bookmarks=signals.filter(s=>s.kind==='bookmark')
  assert.equal(bookmarks.length,Number(name==='wait'),'unexpected number of waiting bookmarks')
  if(name==='wait'){
    const start=signals.find(s=>s.kind==='turn/started')
    assert(bookmarks[0].t-start.t>=19000&&bookmarks[0].t<final.t,'bookmark timing')
  }
  assert(!signals.some(s=>['waitingOnApproval','waitingOnUserInput','hasQuestions','item/tool/requestUserInput','item/permissions/requestApproval'].includes(s.kind)))
  if(status!=='failed')assert(!signals.some(s=>s.kind==='error'))
  const expected=waitingLine?['voice:here']:[]
  if(positive)expected.push('done')
  if(spoken)expected.push(spoken)
  expectClips(audio,expected)
  assert.equal(await a.ev('!!document.querySelector(".ely-receipt .ely-replay:not([hidden])")'),positive,'completion receipt')
  if(!positive)return
  const started=clip=>audio.find(e=>e.kind==='playing'&&e.clip===clip)?.t
  const ended=clip=>audio.find(e=>e.kind==='ended'&&e.clip===clip)?.t
  assert(started('done')>=final.t,'completion cue preceded the completed turn')
  if(waitingLine)assert(ended('voice:here')<final.t,'waiting voice did not finish during the wait')
  if(spoken)assert(started(spoken)>=ended('done'),'automatic voice overlapped the bell')
  const previous=a[receipt]
  const elapsed=previous?Math.round(started('done')-previous.t):null
  if(previous){
    assert.equal(await a.ev('performance.timeOrigin'),previous.origin,'cooldown requires the same renderer')
    assert(elapsed>0&&(spoken?elapsed>=voiceInterval:elapsed<voiceInterval),'unexpected voice interval')
  }
  await a.log('finish-check',{name,previous:previous?.name||null,elapsed,spoken:spoken||null})
  if(spoken)a[receipt]={name,t:started(spoken),origin:await a.ev('performance.timeOrigin')}
}

async function manual(a,t,action,clip){
  if(action==='note'){
    await t.openQuick()
    await t.shot('note-closed')
    await t.act('note')
    await a.wait(350)
    await t.shot('note-open')
    assert(!await a.ev('document.getElementById("ely-controls")?.dataset.note'))
    assert(!await a.ev('document.querySelector("#ely-options")?.matches(":popover-open")'))
  }else{
    await t.click('.ely-receipt button.ely-replay[data-ely-listen="1"]')
  }
  await a.until('manual '+action,()=>a.evaluate(key=>
    window.__canaryAudio.some(e=>e.kind==='ended'&&e.clip===key),clip),6000)
  await a.wait(300)
  const audio=await t.events()
  await a.log('manual-'+action,{audio})
  expectClips(audio,[clip])
}

export async function waiting(a){
  assert(!a[receipt],'run waiting in a new client')
  const tracker=await prepare(a)
  const {t,run,close}=tracker
  try{
    await run('wait')
    const note=()=>a.ev('document.getElementById("ely-controls")?.dataset.note')
    await a.wait(18000)
    assert(!await note(),'waiting bookmark arrived before 20 seconds')
    await a.wait(3800)
    const waitingNote=await note()
    await t.shot('waiting')
    assert.equal(waitingNote,'bloom')
    const here=Object.values(a.meta.sounds).includes('voice:here')
    if(a.meta.voiceFiles===16)assert(here)
    await complete(a,tracker,'wait',{waitingLine:a.meta.prefs.companionship==='lively'&&here,
      spoken:voice(a)&&'voice:finish'})
    assert.equal(await note(),'bloom','completion lost the unread bookmark')
    await manual(a,t,'note',here?'voice:here':a.meta.voiceFiles?'voice:welcome':'mark')
  }finally{await close()}
}

export default async function finish(a){
  const tracker=await prepare(a)
  const {t,run,close}=tracker
  const fresh=!a[receipt]
  try{
    if(!fresh)assert.equal(a[receipt].name,'wait','chain exactly waiting then turns')
    for(const name of ['short','finish','draft','abort','background','failure']){
      await run(name)
      if(name==='draft'){
        await a.wait(1200)
        await t.focus()
        await t.insert('一行草稿')
      }
      if(name==='abort'){
        await a.wait(950)
        await t.click('main .thread-scroll-container button:is([data-testid=stop-button],[aria-label="停止"],[aria-label="Stop" i],[aria-label="停止生成"],[aria-label="Stop generating" i],[aria-label="停止流式传输"],[aria-label="停止回答"])')
      }
      if(name==='background'){
        await hidden(a,t,()=>complete(a,tracker,name,{background:true}))
        await a.wait(1800)
        const after=await t.events()
        await a.log('background-return',{after})
        expectClips(after,[])
      }else{
        await complete(a,tracker,name,{spoken:name==='short'&&fresh&&voice(a)&&'voice:finish'})
      }
      if(name==='short'&&fresh&&voice(a))await manual(a,t,'replay','voice:finish')
      if(name==='draft'){
        assert.equal((await t.editState()).n,4)
        assert(await a.ev('document.activeElement.textContent.trim()==="一行草稿"'),'the fixture draft changed')
        await t.clear()
      }
    }
  }finally{await close()}
}

// Optional wall-clock verification, separate from the fast pair and simulated
// clock threshold tests. No application clock changes, no background timers.
export async function expiry(a){
  assert(!a[receipt]&&a.meta.voiceFiles===16,'use a fresh profile and a complete pack')
  const tracker=await prepare(a)
  try{
    await tracker.run('short')
    await complete(a,tracker,'short',{spoken:'voice:finish'})
    const start=a[receipt].t
    const at=async ms=>{
      const remaining=start+ms-await a.ev('performance.now()')
      assert(remaining>0,'missed cooldown checkpoint')
      await a.wait(remaining)
      assert(!(await tracker.signals()).some(s=>s.kind==='blur'||s.hidden),'interrupted cooldown')
    }
    await at(voiceInterval-15000)
    await tracker.run('finish')
    await complete(a,tracker,'finish')
    await at(voiceInterval+1000)
    await tracker.run('short')
    await complete(a,tracker,'short',{spoken:'voice:giggle'})
  }finally{await tracker.close()}
}
