export default async function(a){
 const pt=await a.ev(`(()=>{
  const t=[...document.querySelectorAll('main [data-codex-composer=true]')].find(n=>n.isContentEditable&&n.offsetWidth&&n.offsetHeight&&n.checkVisibility())
  if(!t)return
  const b=t.getBoundingClientRect()
  const p={x:b.x+32,y:b.y+b.height/2}
  if(t.contains(document.elementFromPoint(p.x,p.y)))return p
 })()`)
 if(!pt)throw Error('No hit')
 for(const type of ['mouseMoved','mousePressed','mouseReleased'])await a.page.send('Input.dispatchMouseEvent',{type,...pt,button:'left',clickCount:1})
 const state=()=>a.ev(`(()=>{
  const t=document.activeElement
  if(!t?.matches('[data-codex-composer=true]'))return null
  const e=t.cloneNode(true)
  e.querySelectorAll('[contenteditable=false],[aria-hidden=true]').forEach(n=>n.remove())
  return {n:e.textContent.trim().length,at:document.getSelection()?.anchorOffset,ok:t.isContentEditable}
 })()`)
 const before=await state()
 if(!before||before.n)throw Error('Guard failed')
 await a.page.send('Input.insertText',{text:'水晶花园'})
 await a.wait(170)
 const typed=await state()
 for(const type of ['keyDown','keyUp'])await a.page.send('Input.dispatchKeyEvent',{type,modifiers:4,key:'z',code:'KeyZ',windowsVirtualKeyCode:90})
 await a.wait(130)
 const undo=await state()
 await a.log('edit',{before,typed,undo})
 a.assert(undo?.n===0&&typed?.n===4)
}
