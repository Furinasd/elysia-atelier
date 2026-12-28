// Only operates on an empty, isolated, local-model first-run profile.
// Stop before authentication, personal permissions, downloads, or example tasks.
export async function bootstrap(a){
  const {ev,until,log,wait,surface,evaluate,canaries}=a
  // On an empty 26.1215 profile the first-run animation can stay on a
  // blank frame. Request the static introduction for this target only.
  // Restore the host media query before loading the theme or measuring.
  const reduced=()=>ev('matchMedia("(prefers-reduced-motion: reduce)").matches')
  const before=await reduced()
  await a.page.send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]})
  const read=()=>ev(`(()=>{
    const visible=n=>n.offsetWidth>0&&n.offsetHeight>0&&n.checkVisibility()
    const s=document.body.innerText
    const buttons=[...document.querySelectorAll('button')].filter(visible)
    const has=re=>buttons.some(n=>re.test(n.innerText.trim()))
    const composer=[...document.querySelectorAll('[data-codex-composer=true]')].some(visible)
    const dialog=/跳过设置|Skip setup/i.test(s)
    if(composer)return 'editor'
    if(has(/登录|Sign in|Log in|创建账号/i))return 'login'
    if(!/欢迎使用 ChatGPT 桌面版|Welcome to ChatGPT/i.test(s))return
    if(dialog&&has(/^(前往 ChatGPT|Go to ChatGPT)$/))return 'enter'
    if(has(/^(跳过|Skip)$/))return 'skip'
    if(/哪一项最能描述你的工作|What best describes/i.test(s)&&has(/^(继续|Continue)$/)&&document.querySelectorAll('input[type=radio]').length>1)return 'job'
  })()`)
  let last, started=a.elapsed(),lastPoll=started
  for(let i=0;i<4;i++){
    const current=await until('local editor or first-run screen',async()=>{
      const x=await read()
      if(a.elapsed()-lastPoll>13000){
        lastPoll=a.elapsed()
        await log('pending',{...await surface(),...await ev('({hi:/欢迎使用 ChatGPT 桌面版|Welcome to ChatGPT/i.test(document.body.innerText),n:document.body.innerText.length,nodes:document.querySelectorAll("*").length,choices:document.querySelectorAll("input[type=radio]").length})')})
      }
      return x!==last&&x
    },i?24000:50000,100)
    await log('setup',current)
    if(current==='editor')break
    if(current==='login')throw Error('Sign-in required. No account touched.')
    if(current==='job'){
      const job=await ev(`(()=>{
        const box=document.querySelector('button[role=checkbox]')
        if(box?.getAttribute('aria-checked')==='true')box.click()
        const radio=[...document.querySelectorAll('input[type=radio]')].find(n=>/^(工程|Engineering)$/i.test((n.closest("label")||n.parentElement)?.innerText.trim())||n.value==='engineering')
        if(!radio)return false
        radio.click()
        return true
      })()`)
      if(!job)throw Error('No local engineering option')
      await until('skip personalization',()=>ev(`document.querySelector('button[role=checkbox]')?.getAttribute('aria-checked')!=='true'&&[...document.querySelectorAll('button')].some(n=>!n.disabled&&/^(继续|Continue)$/.test(n.innerText.trim()))`))
    }
    const clicked=await evaluate(step=>{
      const pattern={job:/^(继续|Continue)$/,skip:/^(跳过|Skip)$/,enter:/^(前往 ChatGPT|Go to ChatGPT)$/}[step]
      const btn=[...document.querySelectorAll('button')].find(n=>!n.disabled&&n.offsetWidth>0&&n.checkVisibility()&&pattern.test(n.innerText.trim()))
      if(!btn)return false
      btn.click();return true
    },current)
    if(!clicked)throw Error('Cannot finish local setup')
    last=current
    await wait(80)
  }
  await a.page.send("Emulation.setEmulatedMedia",{features:[]})
  const restored=await reduced()
  a.assert.equal(before,restored,'Motion preference changed during setup')
  await log('setupMotion',{intro:'static',before,restored})
  let result=await until('only [Canary] rows and editor',async()=>{
    const s=await surface()
    if(s.main&&s.composer&&s.rows===3&&s.canaries===3)return s
  },22000,80)
  const verified=await evaluate(cs=>{
    const rows=[...document.querySelectorAll('[data-app-action-sidebar-thread-row]')].filter(n=>n.offsetWidth&&n.checkVisibility())
    return rows.length===3&&Object.values(cs).every(t=>rows.some(n=>n.dataset.appActionSidebarThreadId==='local:'+t.id&&n.innerText.includes(t.title)))
  },canaries)
  if(!verified)throw Error('Could not verify isolated local thread list')
  // A duplicate signed app can open behind the daily window. Ask macOS
  // once, after the private rows are verified and before any tests. Loss
  // of focus during a benchmark still invalidates the whole measurement.
  if(!result.focus||result.hidden){
    const m=await (await import('./meter.mjs')).meter(a)
    try {
      await m.query('show')
      await a.page.send('Page.bringToFront')
      result=await until('foreground for verified private client',async()=>{
        const s=await surface()
        if(s.focus&&!s.hidden&&s.main&&s.composer&&s.rows===3&&s.canaries===3)return s
      },3200,100)
    } finally {await m.close()}
  }
  await log('first',{...result,setupMs:a.elapsed()-started})
  return result
}
