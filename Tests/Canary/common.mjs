import {helpers} from './tools.mjs'
export function deskTest(a){
  const {ev,evaluate,wait,until,log,page,fs,report,assert}=a
  const t=helpers(a)
  const events=()=>ev("window.__canaryAudio.splice(0)")
  const shot=async name=>{
    assert(/^[a-z0-9-]+$/.test(name))
    const info=await t.info()
    assert(!info.hidden&&info.focus,'must be visible, [Canary] session only')
    const {data}=await page.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false})
    await fs.writeFile(report+'/'+name+'.png',Buffer.from(data,'base64'),{mode:0o600})
    await log(name,info)
  }
  const editState=()=>ev(`(()=>{
    const editor=document.activeElement;
    if(!editor?.matches('[data-codex-composer=true]'))return null;
    const e=editor.cloneNode(true);
    e.querySelectorAll('[contenteditable=false],[aria-hidden=true]').forEach(n=>n.remove());
    return {n:e.textContent.trim().length,at:document.getSelection()?.anchorOffset,ok:editor.isContentEditable}
  })()`)
  const insert=async(text='花庭见')=>page.send('Input.insertText',{text})
  const typeChinese=async()=>{
    await page.send('Input.imeSetComposition',{text:'huating',selectionStart:7,selectionEnd:7})
    await wait(56)
    const composing=await editState()
    await insert('花庭')
    await wait(74)
    const committed=await editState()
    await log('composition',{composing,committed})
    assert.deepEqual(composing,{n:7,at:7,ok:true},'composition lost focus or caret')
    assert.deepEqual(committed,{n:2,at:2,ok:true},'commit lost focus or caret')
  }
  const clear=async()=>{
    const s=await editState()
    if(!s)throw Error('Not editing')
    if(!s.n)return
    await t.undo()
    await wait(110)
    if((await editState())?.n){
      await t.key('a','KeyA',65,4)
      await t.key('Backspace','Backspace',8)
      await wait(100)
    }
    assert.equal((await editState()).n,0)
  }
  const style=()=>ev('document.documentElement.dataset.elyStyle')
  const openQuick=async()=>{
    await t.act('menu')
    await until('quick menu',()=>ev('!!document.querySelector("#ely-options.ely-quick:popover-open")'))
    await wait(260)
  }
  const change=async k=>{
    await openQuick()
    const i=['daily','lively','gentle'].indexOf(k)
    await t.act('companionship:'+i)
    await until('style',async()=>await style()===k)
    await t.esc()
    await wait(360)
    await until('style on disk',async()=>(await a.json(a.stateRoot+'/elysia5.json')).companionship===k)
  }
  const sim=async (values)=>{await evaluate(values=>window.__CODEX_DREAM_SKIN_STATE__.desk.receive(values),values);await wait(650)}
  const whenSurface=async type=>until('surface '+type,()=>evaluate(type=>{
    const main=[...document.querySelectorAll('main')].find(el=>el.offsetWidth&&el.checkVisibility())
    return main && (main.dataset.elysiaSurface===type || main.dataset.elysiaPage===type)
  },type),4000,26)
  const check=async name=>log(name,{scene:await t.info(),quick:await ev(`(()=>{
    const btn=document.querySelector('#ely-controls [data-ely-action=menu]'),b=btn?.getBoundingClientRect(), p=document.querySelector('#ely-options');
    return {style:document.documentElement.dataset.elyStyle,active:navigator.userActivation.hasBeenActive,hasBtn:!!b,hit:b&&btn.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),opened:p?.matches(':popover-open'),panels:document.querySelectorAll('#ely-options').length,bloom:document.querySelectorAll('.ely-fall i').length}
  })()`),events:await events()})
  return {...t,shot,events,style,openQuick,editState,insert,clear,typeChinese,change,check,whenSurface,sim}
}
