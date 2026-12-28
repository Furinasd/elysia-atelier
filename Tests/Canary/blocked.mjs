import {helpers} from './tools.mjs'
import baseline from './baseline.mjs'
import after from './after.mjs'
export default async function(a){
  const {wait,log,ev}=a
  await wait(350)
  await log('cold',await ev('({gesture:navigator.userActivation.hasBeenActive,events:window.__canaryAudio.splice(0)})'))
  await helpers(a).go('short',{settle:340})
  await baseline(a)
  await after(a)
}
