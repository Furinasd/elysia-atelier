import {helpers} from './tools.mjs'
import edit from './edit.mjs'
export default async function(a){
 const {go}=helpers(a),{ev,wait,request,until,log}=a
 await go('home',{settle:2050})
 await log('reentry',await ev('window.__canaryAudio.splice(0)'))
 for(const mode of ['noInput','voiceInput']){
   await request('pause');await wait(320);await request('apply')
   await until('voice playing',()=>ev('window.__canaryAudio.some(n=>n.kind==="playing"&&n.clip.startsWith("voice:"))'),5400,20)
   if(mode==='voiceInput')await edit(a)
   await wait(mode==='noInput'?4300:1300)
   await log(mode,await ev('window.__canaryAudio.splice(0)'))
 }
}
