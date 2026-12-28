// Cases receive the isolated API only. Navigate by a verified synthetic thread id,
// then wait for its own visible, interactive main surface, never a sidebar index.
export function helpers(a){
  const {page,ev,evaluate,wait,canaries,until,log,assert,request}=a
  async function mouse(pt){
    if(!pt||pt.blocked)throw Error('Missing or obstructed target')
    for(const type of ['mouseMoved','mousePressed','mouseReleased'])
      await page.send('Input.dispatchMouseEvent',{type,x:pt.x,y:pt.y,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1})
  }
  async function click(selector){
    const pt=await evaluate(css=>{
      for(const n of document.querySelectorAll(css)){
        if(!n.checkVisibility()||!n.offsetWidth||!n.offsetHeight)continue
        if(n.closest('#ely-options'))n.scrollIntoView({block:'nearest',behavior:'instant'})
        const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2
        if(n.contains(document.elementFromPoint(x,y)))return {x,y}
      }
    },selector)
    if(!pt)throw Error('No usable target: '+selector.slice(0,70))
    await mouse(pt)
  }
  const act=k=>click('[data-ely-action="'+k+'"]')
  async function key(name,code,num,modifiers=0){
    for(const type of ['keyDown','keyUp'])await page.send('Input.dispatchKeyEvent',{type,key:name,code,windowsVirtualKeyCode:num,modifiers})
  }
  const esc=()=>key('Escape','Escape',27)
  const undo=()=>key('z','KeyZ',90,4)
  async function size(width,height=820,dpr=1){
    await page.send('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:dpr})
    await wait(400)
  }
  const reset=async()=>{await page.send('Emulation.clearDeviceMetricsOverride');await wait(400)}
  async function go(name,{settle=0,measure=true}={}){
    assert(['short','long','images','home','plugins'].includes(name))
    if(name==='home'){
      const back=await ev(`(()=>{
        const visible=n=>n.offsetWidth&&n.offsetHeight&&n.checkVisibility()
        if(![...document.querySelectorAll('main h1')].some(h=>visible(h)&&/插件|扩展|Plugins|Extensions/i.test(h.innerText)))return
        const btn=[...document.querySelectorAll('aside button,aside [role=button]')].find(n=>visible(n)&&/^(首页|Home)$/i.test(n.innerText.trim()))
        if(!btn)return
        const b=btn.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2
        if(btn.contains(document.elementFromPoint(x,y)))return {x,y}
      })()`)
      if(back){
        await mouse(back)
        await until('return to Codex',()=>ev(`[...document.querySelectorAll('aside button,aside [role=button]')].some(n=>n.offsetWidth&&n.checkVisibility()&&/^(新聊天|新建聊天|新对话|新建对话|New chat)$/i.test(n.innerText.trim()))`),3500,40)
        await wait(130)
      }
    }
    const pt=await evaluate((name,cs,measure)=>{
      const visible=n=>n.offsetWidth&&n.offsetHeight&&n.checkVisibility()&&!n.closest('[hidden],[inert]')
      const targets=cs[name]?[...document.querySelectorAll('[data-app-action-sidebar-thread-row]')].filter(n=>n.dataset.appActionSidebarThreadId==='local:'+cs[name].id&&n.innerText.includes(cs[name].title))
        :[...document.querySelectorAll('aside button,aside [role=button],aside a')].filter(n=>!n.closest('[data-app-action-sidebar-thread-row]')&&(name==='plugins'?/^(插件|扩展|Plugins|Extensions)$/i:/^(新聊天|新建聊天|新对话|新建对话|New chat|首页|Home)$/i).test(n.innerText.trim()))
      targets.sort((a,b)=>Number(/^(首页|Home)$/i.test(a.innerText.trim()))-Number(/^(首页|Home)$/i.test(b.innerText.trim())))
      for(const n of targets){
        if(!visible(n))continue
        const b=n.getBoundingClientRect(),x=b.x+Math.min(60,b.width/2),y=b.y+b.height/2
        if(!n.contains(document.elementFromPoint(x,y)))continue
        if(measure){
          window.__canaryLanding=undefined
          n.addEventListener('click',()=>{window.__canaryLanding=performance.now()},{capture:true,once:true})
        }
        return {x,y}
      }
    },name,canaries,measure)
    if(!pt)throw Error('No hit for '+name)
    await mouse(pt)
    const state=await evaluate((name,cs,measure)=>new Promise(resolve=>{
      const visible=n=>n.offsetWidth>0&&n.offsetHeight>0&&n.checkVisibility()&&!n.closest('[hidden],[inert]')
      const hit=n=>{if(!n)return false;const b=n.getBoundingClientRect();return n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}
      const find=(n,s)=>n&&[...n.querySelectorAll(s)].find(visible)
      const started=performance.now()
      const check=()=>{
        const main=find(document,'main[data-app-shell-main-surface],main.main-surface')
        const thread=find(main,'.thread-scroll-container')
        const editor=find(main,'[contenteditable=true][data-codex-composer=true]')
        const plugin=find(main,'h1')
        const pluginInput=find(main,'input')
        const correct=cs[name]?thread&&[...thread.querySelectorAll('[data-response-update-thread],[data-response-annotation-conversation]')].some(n=>visible(n)&&(n.dataset.responseUpdateThread===cs[name].id||n.dataset.responseAnnotationConversation===cs[name].id))&&hit(editor)
          :name==='plugins'?plugin&&/插件|扩展|Plugins|Extensions/i.test(plugin.innerText)&&hit(pluginInput)
          :!thread&&hit(editor)
        const now=performance.now()
        if(correct&&(!measure||Number.isFinite(window.__canaryLanding))){
          const from=measure?window.__canaryLanding:started
          resolve({name,ms:Math.round((now-from)*10)/10,at:Math.round(now*10)/10,click:Math.round(from*10)/10})
        }else if(now-started>=4500)resolve({failed:name,thread:!!thread,edit:hit(editor),click:Number.isFinite(window.__canaryLanding),plugin:!!plugin})
        else requestAnimationFrame(check)
      }
      requestAnimationFrame(check)
    }),name,canaries,measure)
    if(state?.failed){await log('not-ready',state);throw Error('Landing unavailable: '+name)}
    if(settle)await wait(settle)
    return state
  }
  const focus=async()=>{
    const pt=await ev(`(()=>{
      const n=[...document.querySelectorAll('main [contenteditable=true][data-codex-composer=true]')].find(n=>n.checkVisibility()&&n.offsetWidth&&n.offsetHeight)
      if(!n)return
      const b=n.getBoundingClientRect(),x=b.x+Math.min(b.width/2,50),y=b.y+b.height/2
      if(n.contains(document.elementFromPoint(x,y)))return {x,y}
    })()`)
    await mouse(pt)
    await until('editor focused',()=>ev('!!document.activeElement?.matches("[data-codex-composer=true]")'),1800,30)
  }
  const info=()=>ev(`(()=>{
    const visible=n=>n.offsetWidth&&n.offsetHeight&&n.checkVisibility()&&!n.closest('[hidden],[inert]')
    const find=css=>[...document.querySelectorAll(css)].find(visible)
    const root=document.documentElement,d=root.dataset
    const main=find('main[data-app-shell-main-surface],main.main-surface')
    const editor=find('main [contenteditable=true][data-codex-composer=true]')
    const thread=find('main .thread-scroll-container')
    const rect=n=>{if(!n)return null;const b=n.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(Math.round)}
    const hit=n=>{if(!n)return false;const b=n.getBoundingClientRect();return n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}
    return {width:innerWidth,height:innerHeight,dpr:devicePixelRatio,hidden:document.hidden,focus:document.hasFocus(),surface:main?.dataset.elysiaSurface||main?.dataset.elysiaPage,
      power:d.dreamPower,perf:d.dreamPerformance,paper:d.elyPaper,still:d.elyStill,focused:d.elyFocus,
      main:rect(main),control:rect(find('#ely-controls')),editor:rect(editor),editorHit:hit(editor),
      thread:rect(thread),scroll:thread?.scrollHeight,nodes:thread?.querySelectorAll('*').length,images:thread?.querySelectorAll('img').length,
      code:thread?.querySelectorAll('code').length,tables:thread?.querySelectorAll('table').length,
      art:find('.ely-portrait')?.dataset.art,overflow:root.scrollWidth-innerWidth}
  })()`)
  return {mouse,click,key,undo,esc,size,reset,go,focus,info,act,home:opts=>go('home',opts),task:(name,opts)=>go(name,opts),
    open:async()=>{await request('atelier');await wait(400)}}
}
