import {deskTest} from './common.mjs'
export default async a=>{
 const t=deskTest(a)
 const {request,log,wait,ev,assert}=a
 await t.focus()
 await t.insert('花笺')
 const prev=await t.editState()
 let first
 await t.events()
 const state=()=>ev(`(()=>{
  const active=window.__CODEX_DREAM_SKIN_STATE__
  return {desk:!!active?.desk,nodes:document.querySelectorAll("[data-dream-owned]").length,control:document.querySelectorAll("#ely-controls").length,panels:document.querySelectorAll("#ely-options").length,portrait:document.querySelectorAll(".ely-portrait").length,style:document.documentElement.dataset.elyStyle,extra:active?.extras?Object.keys(active.extras).length:0}
 })()`)
 for(let n=0;n<3;n++){
  await request('pause');await wait(260)
  const pause=await state()
  await request('apply');await wait(670)
  const resume=await state()
  const draft=await t.editState()
  await log('toggle',{n,pause,resume,draft})
  assert(!pause.desk&&pause.control===0&&pause.panels===0&&pause.portrait===0)
  assert(resume.desk&&resume.control===1&&resume.panels===1&&resume.portrait===1)
  assert.deepEqual(draft,prev)
  assert.equal(pause.nodes,0)
  if(!first)first=resume
  else assert.deepEqual(resume,first)
 }
 await t.clear()
 const events=await t.events()
 await log('silence',events)
 assert(!events.some(e=>e.kind==="playing"))
}
