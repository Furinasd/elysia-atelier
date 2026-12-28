import {helpers} from './tools.mjs'
import edit from './edit.mjs'
export default async function(a){
 const {info,go}=helpers(a)
 const {ev,wait,log,request,until}=a
 await log('before',await info())
 if((await info()).thread)await go('home',{settle:420})
 await ev('window.__canaryAudio.length=0')
 await log('gesture',await ev('navigator.userActivation.hasBeenActive'))
 await request('pause')
 await wait(350)
 await request('apply')
 await until('prelude',()=>ev('window.__canaryAudio.some(n=>n.kind==="playing")'),3200,20)
 await edit(a)
 await wait(1550)
 await log('preludeInput',await ev('window.__canaryAudio.splice(0)'))
 for(const name of ['short','long','short','plugins']){
   await log('arrival',await go(name,{settle:name==='long'?2100:250}))
   await log('scene',await info())
 }
 await log('changeAudio',await ev('window.__canaryAudio.splice(0)'))
}
