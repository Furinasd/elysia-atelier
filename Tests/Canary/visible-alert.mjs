// A question must produce one alert even in the visible, focused thread.
import {pending} from './turns.mjs'
export default a=>pending(a,'question',{foreground:true})
