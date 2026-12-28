// Run first in a new --local-turns C profile. Temporarily pause page sounds
// via the real menu. Restore normal companionship before hiding the window.
import {pending} from './turns.mjs'
export default a=>pending(a,'question',{cold:true})
