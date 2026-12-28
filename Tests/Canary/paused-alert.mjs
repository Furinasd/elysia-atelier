// Pausing optional companionship must not silence an important question.
import {pending} from './turns.mjs'
export default a=>pending(a,'question',{cold:true,paused:true})
