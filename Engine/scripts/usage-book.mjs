import {usageDay} from "./usage-account.mjs";

const count = x => Number.isSafeInteger(x) && x >= 0;
const valid = v => Array.isArray(v) && v.length === 4 && v.every(count) &&
  v[0] >= v[1] && v[0] >= v[2] && v[3] <= v[1];
const minus = (a,b) => a.map((v,i)=>v-b[i]);
const add = (a,b) => a.map((v,i)=>v+b[i]);
const zero = () => [0,0,0,0];
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const validId = v => typeof v==="string" && uuid.test(v);

// Thread and turn IDs never leave the workshop. A complete turn and a calendar
// day have different boundaries. Neither is the last call or lifetime total.
export class UsageBook {
  constructor(now = Date.now) {
    this.now = now;
    this.reset();
  }
  reset(retire=false) {
    this.threads = new Map();
    if(!retire || !this.seen) this.seen = new Map();
    this.selected = null;
    this.roll(this.now(),true);
  }
  roll(time,force=false) {
    const day = usageDay(time);
    if (!force && this.day === day) return;
    this.day = day;
    this.from = time;
    this.recorded = null;
    this.gap = false;
    this.selected = null;
    this.incomplete = false;
  }
  // A suspension can span midnight or omit one or more updates. Preserve
  // confirmed counts, never add a jump observed after reconnection.
  interrupt() {
    this.roll(this.now());
    this.gap = true;
    for (const t of this.threads.values()) {
      if (!t.end) { t.resync = true; t.full = false; }
      delete t.presentation;
    }
  }
  frame(op,thread,turn,total,last) {
    if(!validId(thread)||!validId(turn)) return;
    const at = this.now();
    this.roll(at);
    if(op==="shown") {
      const t=this.threads.get(thread);
      this.selected = t?.id===turn ? t : null;
      this.incomplete = !this.selected;
      return;
    }
    let t = this.threads.get(thread);
    if (t?.id !== turn) {
      if (this.seen.has(turn) || !["start","count"].includes(op)) return;
      // Out-of-order old frames cannot replace the running turn. A new
      // explicit start can follow an interruption with no finish notification.
      if (t && !t.end && op!=="start") return;
      const started = op==="start";
      if(t && !t.end) this.gap=true;
      t={id:turn,at,prior:t?.prior,full:started,live:started,end:false,ok:false,
        sum:zero(),hasCount:false,resync:false,related:started && total===true};
      this.threads.delete(thread);
      this.threads.set(thread,t);
      this.seen.set(turn,true);
      if(this.threads.size>512) this.threads.delete(this.threads.keys().next().value);
      if(this.seen.size>4096) this.seen.delete(this.seen.keys().next().value);
    }
    if(op==="end") {
      if (!t.end) { t.ok = total===true; t.end=true; }
      return;
    }
    if(op!=="count" || t.end || !valid(total)) return;
    // A separate subagent can carry counters also reflected by its parent.
    // There is no reliable overlap field. Prefer a marked lower bound here.
    if(t.related) { this.gap=true; t.full=false; return; }
    if(t.prior && t.prior.every((v,i)=>v===total[i])) return;
    let diff=t.prior && minus(total,t.prior);
    if(diff && !valid(diff) && t.live && !t.hasCount) {
      // A new, explicitly started turn may have a fresh counter after a
      // compaction. Forget the old baseline, not the last verified request.
      this.gap=true;
      diff=null;
    }
    if(diff && !valid(diff)) {
      // Ignore replays without rewinding the high-water mark. A counter
      // reset must not turn the next historical total into today's spend.
      this.gap=true;
      t.full=false;
      t.resync=true;
      return;
    }
    const completeLast=valid(last) && valid(minus(total,last)) && last[0]>0;
    let delta=diff;
    if(!t.hasCount) {
      // First observation following a *live* start: the request just made
      // is attributable to this turn. Earlier thread history is not.
      delta=t.live && completeLast ? last : null;
      if (delta && diff && !diff.every((v,i)=>v===last[i])) {
        this.gap=true;
        t.full=false;
        if(last[0]>diff[0]) delta=null;
      }
    }
    if (t.resync) {
      delta=null;
      t.resync=false;
    }
    const past=usageDay(t.at)!==this.day;
    t.at=at;
    t.prior=total;
    t.hasCount=true;
    if (!delta || !delta[0]) {
      t.full=false;
      this.gap=true;
      return;
    }
    t.sum=add(t.sum,delta);
    if(!valid(t.sum)) t.full=false;
    if(past || !count((this.recorded??0)+delta[0])) { this.gap=true; return; }
    this.recorded=(this.recorded??0)+delta[0];
  }
  snapshot(official) {
    const at=this.now();
    this.roll(at);
    const current = official?.day===this.day ? official : null;
    const service=count(current?.daily);
    const t=this.selected;
    const turn=t?.ok && t.full && t.sum[0]>0 ? {input:t.sum[1],output:t.sum[2],cached:t.sum[3]} : null;
    const local=!service && this.recorded!==null;
    return {
      at,day:this.day,status:current?.status??"unavailable",windows:current?.windows??[],
      today:{source:service?"official":local?"local":"none",tokens:service?current.daily:this.recorded,
        from:local?this.from:null,gap:local&&this.gap},
      turn, incomplete:this.incomplete || (!!t && !turn)
    };
  }
}
