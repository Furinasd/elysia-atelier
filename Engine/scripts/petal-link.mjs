import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
import {stateRoot} from "./session-control.mjs";
import {readOfficial,usageDay} from "./usage-account.mjs";
import {UsageBook,validId} from "./usage-book.mjs";

const helper = fileURLToPath(new URL("../../../Helpers/PetalLink",import.meta.url));
const binding = "__elysiaPetalPending";
const desk = "window.__CODEX_DREAM_SKIN_STATE__?.desk?.";
const bounded = (set,key) => {
  if(set.has(key)) return false;
  set.add(key);
  if(set.size>256) set.delete(set.values().next().value);
  return true;
};

// The local client can only request a snapshot. Unsolicited messages are
// state changes, never token counts. Closing the owner also closes its helper.
export class PetalPort {
  start(onOpen,onQuery,onClose) {
    if(this.child || this.retry) return;
    this.enabled=true;
    const child = this.child=spawn(helper,[],{cwd:stateRoot, env:{PATH:"/usr/bin:/bin"},stdio:["pipe","pipe","ignore"]});
    const offline = () => {
      if(this.child!==child || !this.online) return;
      this.online=false;
      onClose();
    };
    child.on("error",offline);
    child.stdin.on("error",offline);
    child.stdout.on("error",offline);
    child.stdout.on("data",chunk=>{
      if(child!==this.child) return;
      for(const b of chunk) {
        if(b===43){this.online=true;this.attempt=0;onOpen();}
        else if(b===45) offline();
        else if(b===63 && this.online) onQuery();
      }
    });
    child.once("close",code=>{
      if(this.child!==child) return;
      offline();
      this.child=null;
      if(!this.enabled) return;
      if(!this.attempt) console.warn("花笺桌宠连接中断",Number.isInteger(code)?code:"closed");
      this.attempt=Math.min((this.attempt||0)+1,6);
      this.retry=setTimeout(()=>{
        this.retry=null;
        if(this.enabled) this.start(onOpen,onQuery,onClose);
      },Math.min(60000,1000*2**this.attempt));
      this.retry.unref();
    });
  }
  send(value) {
    if(!this.online || !this.child?.stdin.writable) return;
    this.child.stdin.write(JSON.stringify({v:1,...value})+"\n");
  }
  close() {
    this.enabled=false;
    clearTimeout(this.retry);
    this.retry=null;
    this.online=false;
    this.child?.stdin.end();
    this.child=null;
  }
}

export class PetalHub {
  constructor({port=new PetalPort(),official=readOfficial,now=Date.now,uptime=()=>performance.now()}={}) {
    this.port=port;
    this.official=official;
    this.now=now;
    this.uptime=uptime;
    this.clockDelta=now()-uptime();
    this.book=new UsageBook(now);
    this.clients=new Map();
    this.bound=new WeakSet();
    this.waits=new Map();
    this.sent=new Set();
    this.epoch=0;
    this.connection=0;
  }
  get quiet() { return [...this.clients.values()].some(c=>c.quiet); }
  signal(cue=null) {
    const quiet=this.quiet, waiting=this.waits.size>0;
    this.port.send({op:"state",quiet,waiting,cue:quiet?null:cue});
  }
  clearWait(thread) {
    const timer=this.waits.get(thread);
    if(!timer) return;
    clearTimeout(timer);
    this.waits.delete(thread);
    this.signal();
  }
  detectInterruption() {
    // Darwin's monotonic clock pauses in sleep. No background heartbeat.
    const delta=this.now()-this.uptime();
    if(Math.abs(delta-this.clockDelta)>5000) {
      this.book.interrupt();
      this.cached=null;
    }
    this.clockDelta=delta;
  }
  invalidate(login=false) {
    this.epoch++;
    this.request?.controller.abort();
    this.request=null;
    this.cached=null;
    this.account=null;
    this.book.reset(true);
    this.sent.clear();
    for(const timer of this.waits.values()) clearTimeout(timer);
    this.waits.clear();
    this.port.send({op:"clear",login});
    this.signal();
    for(const [session,c] of this.clients) {
      c.ticket=0;
      if(!session.closed) session.evaluate(desk+"receiveUsage?.(null,0,"+Boolean(login)+")").catch(()=>{});
    }
  }
  close() {
    this.clients.clear();
    this.invalidate();
    this.port.close();
    this.connection++;
  }
  drop(session) {
    if(!this.clients.delete(session)) return;
    if(!this.clients.size) this.close();
    else this.signal();
  }
  // A renderer binding can only ring a doorbell. Read a bounded, typed batch
  // in the verified top-level document. Never accept a script, path or method.
  async bind(session) {
    if(!this.bound.has(session)) {
      await session.send("Runtime.addBinding",{name:binding});
      this.bound.add(session);
      session.on("Runtime.bindingCalled",e=>{
        if(e.name!==binding) return;
        if(e.payload==="paused") this.drop(session);
        if(e.payload==="changed") this.drain(session);
      });
    }
    if(!this.clients.has(session)) {
      this.clients.set(session,{quiet:false,ticket:0});
      this.port.start(()=>{
        this.connection++;
        this.signal();
      },()=>this.queryPet(),()=>{this.connection++;});
    }
  }
  async drain(session) {
    const state=this.clients.get(session);
    if(!state || session.closed) return;
    state.pending=true;
    if(state.reading) return;
    state.reading=true;
    try {
      while(state.pending && this.clients.get(session)===state && !session.closed) {
        state.pending=false;
        const batch=await session.evaluate(desk+"takeUsage?.()");
        if(!batch) { this.drop(session); return; }
        if(this.clients.get(session)!==state || !Array.isArray(batch) || batch.length>128) return;
        for(const event of batch) this.accept(session,event);
      }
    } catch {
      if(!session.closed) console.warn("未能接收花笺状态");
    } finally { state.reading=false; }
  }
  accept(session,frame) {
    const c=this.clients.get(session);
    if(!c || !Array.isArray(frame) || frame.length>5) return;
    this.detectInterruption();
    const [op,id,turn,a,b]=frame;
    if(op==="quiet" && typeof id==="boolean") {
      if(c.quiet!==id) {c.quiet=id; this.signal();}
    } else if(op==="read" && Number.isSafeInteger(id) && id>0) {
      c.ticket=id;
      const epoch=this.epoch;
      this.snapshot(turn===true).then(data=>{
        if(!data || epoch!==this.epoch || c.ticket!==id || this.clients.get(session)!==c || session.closed) return;
        return session.evaluate(desk+"receiveUsage?.("+JSON.stringify(data)+","+id+")");
      }).catch(()=>{if(!session.closed) console.warn("未能更新用量面板");});
    } else if(op==="account") {
      this.invalidate(id===true);
    } else if(op==="gap") {
      this.book.interrupt();
      this.cached=null;
    } else if(op==="detach") {
      this.drop(session);
    } else if(validId(id)) {
      if(op==="wait") {
        const previous=this.waits.get(id);
        clearTimeout(previous);
        const timer=setTimeout(()=>this.clearWait(id),turn===true?90000:30*60000);
        timer.unref();
        this.waits.set(id,timer);
        if(!previous) this.signal("wait");
      } else if(op==="release") this.clearWait(id);
      else if(validId(turn)) {
        if(op==="shown" && bounded(this.sent,turn)) {
          const t=this.book.threads.get(id);
          if(!t || t.id!==turn) {
            if(!this.book.seen.has(turn)) this.book.frame("shown",id,turn);
            return;
          }
          if(t.related || (!t.ok && t.end)) return;
          this.book.frame("shown",id,turn);
          if(this.waits.size || this.quiet) return;
          if(t.ok) this.signal("happy");
          else t.presentation={at:this.now(),connection:this.connection};
        } else if(["start","count","end"].includes(op)) {
          const before=this.book.threads.get(id);
          if(before?.id===turn && (op==="start" || (op==="end" && before.end))) return;
          this.book.frame(op,id,turn,a,b);
          const t=this.book.threads.get(id);
          if(!t || t.id!==turn) return;
          if(op==="start" || op==="end") this.clearWait(id);
          if(op==="end" && t.presentation) {
            const {at,connection}=t.presentation;
            delete t.presentation;
            if(t.ok && t===this.book.selected && !this.waits.size && !this.quiet &&
               this.connection===connection && this.now()-at<3000) this.signal("happy");
          }
        }
      }
    }
  }
  async snapshot(force=false) {
    this.detectInterruption();
    const now=this.now();
    if(this.cached && usageDay(now)===this.cached.day &&
        now>=this.cached.updated && now-this.cached.updated<(force?2500:15000)) {
      return this.book.snapshot(this.cached);
    }
    if(this.request) return this.request.promise;
    const epoch=this.epoch;
    const job=this.request={controller:new AbortController()};
    job.promise=(async()=>{
      let result;
      try { result=await this.official(job.controller.signal); }
      catch { result={day:usageDay(this.now()),windows:[],daily:null,status:"unavailable",updated:this.now()}; }
      if(this.epoch!==epoch) return null;
      if(result.status==="login" || (this.account && result.account && result.account!==this.account)) {
        this.invalidate(result.status==="login");
        this.account=result.status==="login"?null:result.account;
        return null;
      }
      this.account=result.account??this.account;
      this.cached=result;
      return this.book.snapshot(result);
    })().finally(()=>{if(this.request===job) this.request=null;});
    return job.promise;
  }
  async queryPet() {
    const connection=this.connection;
    const epoch=this.epoch;
    const data=await this.snapshot();
    if(data && epoch===this.epoch && connection===this.connection) this.port.send({op:"usage",data});
  }
}
