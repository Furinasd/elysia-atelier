import {deskTest} from './common.mjs'
export default async a=>{
 const {ev,log,wait,until,assert}=a,t=deskTest(a)
 assert(a.meta.voiceFiles===16 && a.meta.group==='C','Requires a complete voice pack and candidate C')
 if((await t.info()).surface!=='home')await t.go("home",{settle:360})
 const waitPhase=p=>until('phase '+p,()=>ev('window.__canaryAudio.some(e=>e.kind==="playing" && e.clip.startsWith("'+p+'"))'),2600,10)
 const run=async(style,phase)=>{
   await t.go("short",{settle:640})
   await ev('(localStorage.removeItem("elysia.6.greeted"),window.__canaryAudio.length=0)')
   await a.request("apply")
   await wait(370)
   await t.go("home")
   await waitPhase(phase)
   await t.focus()
   await t.insert("你好")
   await wait(2500)
   const e=await t.events(),draft=await t.editState()
   const hello=e.find(v=>v.clip==='hello'&&v.kind==='playing')
   const voice=e.find(v=>v.clip?.startsWith('voice:')&&v.kind==='playing')
   const input=e.find(v=>v.kind==='input')
   const voiceEnd=e.find(v=>v.clip?.startsWith("voice:")&&v.kind==="ended")
   const receipt=await ev('!!localStorage.getItem("elysia.6.greeted")')
   const result={style,phase,hello:!!hello,voice:!!voice,input:!!input,elapsed:hello&&input?input.t-hello.t:null,spokenAt:voice&&hello?voice.t-hello.t:null,finished:!!voiceEnd,receipt,draft}
   await log("typed",result)
   await log("typedEvents",e,true)
   assert(draft?.n===2 && draft.at===2 && draft.ok)
   assert(hello && input && input.t>hello.t)
   if(phase==="hello")assert(input.t-hello.t<296,"input did not arrive in the lead-in")
   else assert(voice && input.t>voice.t,"input did not arrive during speech")
   const spoken=phase==="voice:"||style==="lively"
   assert.equal(!!voice,spoken)
   assert.equal(!!voiceEnd,spoken&&style!=="gentle")
   assert.equal(receipt,spoken)
   await t.clear()
 }
 for (const style of ['daily','gentle','lively']){
   await t.change(style)
   for(const p of ['hello','voice:'])await run(style,p)
 }
}
