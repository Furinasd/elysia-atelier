import path from 'node:path'
import fs from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {setTimeout as wait} from 'node:timers/promises'
import {createInterface} from 'node:readline'
import {fileURLToPath, pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {performance} from 'node:perf_hooks'
import {bootstrap} from './bootstrap.mjs'
import {observe} from './audio.mjs'

const root=path.dirname(fileURLToPath(import.meta.url))
const [base,report,...cases]=process.argv.slice(2)
assert(/^\/private\/tmp\/canary60-[a-z0-9_-]+$/.test(base))
const scripts=base+'/Resources/Engine/scripts/'
const {BrowserPipe}=await import(scripts+'cdp-pipe.mjs')
const {request,json,save,stateRoot,stateFile,themeDir}=await import(scripts+'session-control.mjs')
const meta=await json(base+'/metadata.json')
const canaries=await json(base+'/canaries.json')
const env=process.env
assert.equal(stateRoot,base+'/home/Library/Application Support/ElysiaAtelier')
assert.equal(env.CODEX_HOME,base+'/home/.codex')
assert.equal(env.CODEX_ELECTRON_USER_DATA_PATH,base+'/profile')
assert.equal(process.cwd(),base+'/Canary')
assert.equal(Object.keys(canaries).length,3)
const client='/Applications/ChatGPT.app/Contents/MacOS/ChatGPT'
const start=performance.now()
const elapsed=()=>Math.round(performance.now()-start)
const log=async(name,body,quiet=false)=>{
  const record=JSON.stringify({ms:elapsed(),name,body})
  if(!quiet)console.log(record.slice(0,1500))
  await fs.appendFile(report+'/results.jsonl',record+'\n',{mode:0o600})
}
await log('run',{...meta,sounds:undefined})
let browser,page,owner,ownerError,lines,closing,calls=0,verified=false,stopRequested=false
const ev=expr=>page.evaluate(expr)
const evaluate=(f,...args)=>ev('('+String(f)+')(...'+JSON.stringify(args)+')')
const until=async(label,f,timeout=6000,poll=60)=>{
  const end=performance.now()+timeout
  do {
    if(stopRequested)throw Error('Test interrupted')
    if(ownerError)throw ownerError
    if(browser?.closed)throw Error('Canary closed')
    const v=await f();if(v)return v
    await wait(poll)
  }while(performance.now()<end)
  throw Error('Timeout: '+label)
}
function owned(){
  const pid=browser.child.pid
  if(!pid || browser.child.exitCode!==null || browser.child.signalCode!==null)return false
  let cmd
  try{cmd=execFileSync('/bin/ps',['-ww','-p',String(pid),'-o','command='],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()}
  catch{return false}
  return cmd.startsWith(client+' ')&&['--remote-debugging-pipe','--user-data-dir='+base+'/profile','--mute-audio'].every(k=>cmd.split(' ').includes(k))
}
function close(){return closing??=shutdown()}
async function shutdown(){
  lines?.close()
  if(!browser)return
  if(!browser.closed && owned()){
    if(page&&!page.closed)await page.send('Emulation.clearDeviceMetricsOverride').catch(()=>{})
    try {await browser.send('Browser.close')} catch {if(!browser.closed)await log('close-request','No reply, checking private child identity')}
  }
  if(browser.child.exitCode===null && browser.child.signalCode===null){
    await Promise.race([once(browser.child,'exit'),wait(8000,undefined,{ref:false})])
    if(owned()){
      browser.child.kill('SIGTERM')
      await Promise.race([once(browser.child,'exit'),wait(5000,undefined,{ref:false})])
    }
  }
  if(owner)await Promise.race([owner,wait(6000,undefined,{ref:false})])
  await log('closed',{exit:browser.child.exitCode,signal:browser.child.signalCode,profileVerified:verified,pipeClosed:!!browser.closed})
  if(owned())throw Error('Verified private child did not exit')
}
// A 60 s background or idle sample must end with the private window.
// Shutdown has its own timeouts and must still be allowed to complete.
const sessionStop=new AbortController()
const stop=()=>{
  if(stopRequested)return
  stopRequested=true
  sessionStop.abort()
  process.exitCode=130
  void close().catch(()=>{process.exitCode=1})
}
process.on('SIGINT',stop)
process.on('SIGTERM',stop)
const api={root,base,report,scripts,themeDir,stateRoot,meta,canaries,ev,evaluate,elapsed,log,
  wait:ms=>wait(ms,undefined,{signal:sessionStop.signal}),signal:sessionStop.signal,
  until,fs,request,json,save,assert,get calls(){return calls},get page(){return page},get browser(){return browser}}
async function run(name){
  if(!/^[-a-z0-9]+$/.test(name)&&!(path.isAbsolute(name)&&name.endsWith('.mjs')))throw Error('Expected case name or absolute .mjs path')
  const file=path.isAbsolute(name)?name:root+'/'+name+'.mjs'
  const m=await import(pathToFileURL(file).href+'?v='+Date.now())
  await m.default(api)
  await log('done',path.basename(name))
}
function failure(e){
  const msg=String(e.message||e).split('\n')[0].replaceAll(base,'<isolate>').replace(/[a-f0-9-]{24,}/g,'<id>').slice(0,150)
  return {message:msg,trace:String(e.stack||'').split('\n').filter(s=>s.includes(root)).slice(0,3).map(s=>s.split(root+'/').pop().slice(0,100))}
}
async function surface(){
  return ev(`(()=>{
    const visible=n=>n.checkVisibility()&&n.offsetWidth>0&&n.offsetHeight>0
    const exists=s=>[...document.querySelectorAll(s)].some(visible)
    const matches=re=>[...document.querySelectorAll("button,[role=button],a")].some(n=>visible(n)&&re.test(n.textContent))
    const rows=[...document.querySelectorAll('[data-app-action-sidebar-thread-row]')].filter(visible)
    return {main:exists('main[data-app-shell-main-surface],main.main-surface'),composer:exists('[data-codex-composer=true][contenteditable=true]'),
      focus:document.hasFocus(),hidden:document.hidden,rows:rows.length,canaries:rows.filter(n=>n.textContent.includes('[Canary]')).length,
      login:matches(/登录|Log in|Sign in|通过 ChatGPT 继续|Continue with ChatGPT/i),skip:matches(/跳过|稍后|Skip|Not now/i),
      next:matches(/继续|下一步|开始使用|Continue|Next|Get started/i),project:matches(/打开文件夹|选择文件夹|Open Folder|Choose Folder/i),
      shell:exists('header[data-app-shell-titlebar]'),buttons:[...document.querySelectorAll("button")].filter(visible).length}
  })()`)
}
api.surface=surface
try{
  const open=()=>{
    browser=new BrowserPipe(client,{HOME:env.HOME,CFFIXED_USER_HOME:env.HOME,CODEX_HOME:env.CODEX_HOME,PATH:env.PATH,LANG:env.LANG,
      CODEX_ELECTRON_USER_DATA_PATH:env.CODEX_ELECTRON_USER_DATA_PATH,TMPDIR:env.TMPDIR})
    const discover=browser.targets.bind(browser)
    browser.targets=()=>{calls++;return discover()}
    return browser
  }
  open()
  await browser.send('Browser.getVersion')
  assert(owned(),'Cannot confirm private window identity')
  verified=true
  await log('private',{muted:true,isolated:true,official:true})
  page=await until('local document',async()=>{
    for(const t of await browser.targets()){
      if(!t.url.startsWith('app://-/index.html')||t.url.includes('overlay'))continue
      const p=await browser.attach(t)
      if(await p.evaluate('document.readyState!=="loading"'))return p
      p.close()
    }
  },24000,120)
  const first=await bootstrap(api)
  await log('firstEditor',{elapsedMs:elapsed(),interactive:first.composer&&first.focus&&!first.hidden})
  if(!first.focus||first.hidden)throw Error('Isolated editor is not in foreground')
  await observe(api)
  if(meta.group!=='A'){
    const {runWorkshop}=await import(scripts+'injector.mjs')
    owner=runWorkshop(()=>browser).catch(e=>{ownerError=e})
    const s=await until('workshop active',async()=>{const x=await json(stateFile);return x?.session==='active'&&x},36000,120)
    assert.equal(s.codexPid,browser.child.pid)
    assert.equal(s.skinVersion,meta.version)
    await log('applied',{version:s.skinVersion})
  }
  if(cases.length){
    for(const name of cases)await run(name)
  }else{
    console.log('READY')
    lines=createInterface({input:process.stdin,terminal:false})
    const deadline=setTimeout(()=>lines.close(),25*60*1000)
    deadline.unref()
    for await(const line of lines){
      if(line.trim()==='quit')break
      try {await run(line.trim())} catch(e) {await log('failed',failure(e));process.exitCode=1}
    }
  }
  if(ownerError)throw ownerError
}catch(e){if(page&&!page.closed)await log('last',await surface().catch(()=>null));await log('failed',failure(e));process.exitCode=1}
finally{await close()}
