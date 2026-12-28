import {test} from "node:test";
import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {UsageBook} from "../Engine/scripts/usage-book.mjs";
import {accountDay, accountWindows, accountSnapshot, usageDay} from "../Engine/scripts/usage-account.mjs";
import {PetalHub} from "../Engine/scripts/petal-link.mjs";

const id=n=>"00000000-0000-0000-0000-"+String(n).padStart(12,"0");
const v=n=>[n,n-10,10,3];
const midnight=Date.parse("2026-08-02T00:00:00+08:00");
const day=usageDay(midnight);
const secret="NEVER_IN_A_FRAME";
const start=(book,n=1,t=2)=>book.frame("start",id(n),id(t));
const count=(book,total,last=total,n=1,t=2)=>book.frame("count",id(n),id(t),total,last);
function finish(book,n=1,t=2,ok=true) {
  book.frame("end",id(n),id(t),ok);
  book.frame("shown",id(n),id(t));
}
test("a returned zero is authoritative; a missing or conflicting calendar entry is not",()=>{
  assert.equal(day,"2026-08-02");
  assert.equal(usageDay(midnight-1),"2026-08-01");
  const row=tokens=>({startDate:day,tokens});
  for(const buckets of [[],null,[row(-1)],[row(1.5)],[row(1),row(2)],[{startDate:"2026-08-01",tokens:3}]]){
    assert.equal(accountDay(buckets,day),null);
  }
  assert.equal(accountDay([row(7),row(7)],day),7);
  assert.equal(accountDay([row(0)],day),0);
  const b=new UsageBook(()=>midnight);
  assert.equal(b.snapshot().today.source,"none");
  start(b); count(b,v(30));
  for(const [daily,source,n] of [[120,"official",120],[null,"local",30],[0,"official",0],[125,"official",125]]) {
    const s=b.snapshot({daily,day,windows:[],status:"ok"});
    assert.deepEqual([s.today.source,s.today.tokens],[source,n]);
  }
  assert.equal(b.snapshot({daily:200,day:"2026-08-01"}).today.tokens,30);
});
test("quota keeps available windows, and never forwards account or billing details",()=>{
  const primary={windowDurationMins:10080,usedPercent:30,resetsAt:1000};
  const rateLimits={primary,secondary:null,credits:secret,limitName:secret};
  assert.deepEqual(accountWindows({rateLimits}),[{group:0,minutes:10080,remaining:70,reset:1000000}]);
  const result=accountSnapshot({result:{accountId:secret,rateLimits,rateLimitsByLimitId:{codex:rateLimits}}},{result:{dailyUsageBuckets:[{startDate:day,tokens:123}],threadUsage:secret}},midnight);
  const b=new UsageBook(()=>midnight);
  const out=b.snapshot(result);
  assert.ok(!JSON.stringify(out).includes(secret));
  assert.ok(!("account" in out));
  assert.equal(out.windows.length,1);
  assert.equal(out.today.tokens,123);
});
test("two requests, two windows, replayed start and count do not duplicate a turn",()=>{
  const b=new UsageBook();
  start(b); start(b);
  count(b,[100,82,18,22],[100,82,18,22]);
  count(b,[100,82,18,22],[100,82,18,22]);
  count(b,[140,110,30,24],[40,28,12,2]);
  count(b,[140,110,30,24],[40,28,12,2]);
  finish(b);
  start(b,1,3);
  count(b,[157,124,33,26],[17,14,3,2],1,3);
  count(b,[140,110,30,24],[40,28,12,2]);
  assert.equal(b.snapshot().today.tokens,157);
  assert.deepEqual(b.snapshot().turn,{input:110,output:30,cached:24});
  finish(b,1,3);
  assert.deepEqual(b.snapshot().turn,{input:14,output:3,cached:2});
});
test("do not count an old baseline or an auxiliary turn twice",()=>{
  const b=new UsageBook();
  count(b,v(100));
  assert.equal(b.snapshot().today.source,"none");
  count(b,[140,120,20,6],v(40));
  count(b,[140,120,20,6],v(40));
  count(b,[140,120,20,6],v(40),9,2);
  finish(b);
  assert.equal(b.snapshot().today.tokens,40);
  assert.equal(b.snapshot().turn,null);
  assert.ok(b.snapshot().incomplete);
});
test("a new chat includes only newly observed usage; a background turn does not steal the selected one",()=>{
  const b=new UsageBook();
  start(b); count(b,[5000,4800,200,499],[50,47,3,14]);
  finish(b);
  start(b,4,5);
  count(b,v(15),v(15),4,5);
  b.frame("end",id(4),id(5),true);
  assert.equal(b.snapshot().today.tokens,65);
  assert.deepEqual(b.snapshot().turn,{input:47,output:3,cached:14});
  finish(b,4,5,false);
  b.reset();
  assert.equal(b.snapshot().today.source,"none");
  assert.equal(b.snapshot().turn,null);
});
test("ambiguous overnight and resumption increments are not charged to the new day",()=>{
  let now=midnight-8000;
  const b=new UsageBook(()=>now);
  start(b);count(b,v(40));
  now+=8500;
  count(b,[90,70,20,6],v(50));
  assert.equal(b.snapshot().today.tokens,null);
  count(b,[120,90,30,9],v(30));
  b.interrupt();
  count(b,[500,460,40,12],v(380));
  count(b,[535,485,50,15],v(35));
  finish(b);
  assert.deepEqual(b.snapshot().today,{source:"local",tokens:65,from:now,gap:true});
  assert.equal(b.snapshot().turn,null);
});
test("reset and error frames cannot turn a historical total into a daily number",()=>{
  const b=new UsageBook();
  start(b);count(b,v(100));
  count(b,v(20)); count(b,v(100)); count(b,v(100));
  count(b,[110,-2,1,7]);
  finish(b,1,2,false);
  assert.equal(b.snapshot().turn,null);
  assert.equal(b.snapshot().today.tokens,100);
});
function harness(official) {
  const messages=[];
  const hub=new PetalHub({now:()=>midnight,official,
    port:{start(open,query,close){this.query=query;open();},send(v){messages.push(v);},close(){}}});
  const session={send:async()=>{},on(){},evaluate:async()=>{}};
  return {hub,messages,session};
}
test("on-demand queries coalesce, logout discards late replies and the previous counters",async()=>{
  let resolve,calls=0;
  const {hub,session,messages}=harness(()=>new Promise(done=>{resolve=done;calls++;}));
  await hub.bind(session);
  start(hub.book);count(hub.book,v(20));
  const a=hub.queryPet(),b=hub.queryPet();
  assert.equal(calls,1);
  hub.accept(session,["account"]);
  resolve({day,daily:300,updated:midnight,account:"old"});
  await Promise.all([a,b]);
  assert.ok(!messages.some(m=>m.op==="usage"));
  assert.equal(hub.book.snapshot().today.source,"none");
  hub.close();
});
test("waiting beats completion, quiet beats both, manual statistics still work",async()=>{
  const {hub,session,messages}=harness(async()=>{throw Error(secret);});
  await hub.bind(session);
  hub.accept(session,["wait",id(1)]);
  hub.accept(session,["wait",id(1)]);
  hub.accept(session,["shown",id(2),id(3)]);
  hub.accept(session,["release",id(1)]);
  hub.accept(session,["quiet",true]);
  hub.accept(session,["wait",id(1)]);
  hub.accept(session,["release",id(1)]);
  hub.accept(session,["quiet",false]);
  hub.accept(session,["start",id(1),id(9)]);
  hub.accept(session,["count",id(1),id(9),v(44),v(44)]);
  hub.accept(session,["end",id(1),id(9),true]);
  hub.accept(session,["shown",id(1),id(9)]);
  hub.accept(session,["shown",id(1),id(9)]);
  await hub.queryPet();
  assert.deepEqual(messages.map(x=>x.cue).filter(Boolean),["wait","happy"]);
  assert.equal(messages.at(-1).data.today.tokens,44);
  assert.equal(JSON.stringify(messages).includes(secret),false);
  assert.equal(JSON.stringify(messages).includes(id(1)),false);
  hub.close();
});
test("renderer filters foreign origins, local-irrelevant traffic and message content",()=>{
  const code=readFileSync(new URL("../Engine/assets/elysia-usage.js",import.meta.url),"utf8");
  const window={__elysiaPetalPending(){}},origin="app://-";
  let listen;
  const usage=runInNewContext(code+"\ncreateElyUsage",{window,location:{origin}})({listen:(a,b,c)=>listen=c});
  const v={inputTokens:90,outputTokens:10,totalTokens:100,cachedInputTokens:32,message:secret};
  const frame={type:"mcp-notification",hostId:"local",method:"thread/tokenUsage/updated",params:{threadId:id(1),turnId:id(2),tokenUsage:{total:v,last:v},contents:secret}};
  for(const args of [{source:{}},{origin:"https://invalid.example"},{data:{...frame,hostId:"other"}}]) listen({source:window,origin,data:frame,...args});
  listen({source:window,origin,data:frame});
  const rows=usage.take();
  assert.equal(rows.length,1);
  assert.ok(!JSON.stringify(rows).includes(secret));
  assert.equal(rows[0][0],"count");
});
test("a child turn with its own ID cannot duplicate parent work",()=>{
  const b=new UsageBook();
  start(b);count(b,v(100));
  b.frame("start",id(30),id(31),true);
  count(b,v(100),v(100),30,31);
  finish(b,30,31);
  finish(b);
  assert.equal(b.snapshot().today.tokens,100);
  assert.equal(b.snapshot().today.gap,true);
  assert.deepEqual(b.snapshot().turn,{input:90,output:10,cached:3});
});
test("a cold counter on the next explicit turn starts from its request, not its history",()=>{
  const b=new UsageBook();
  start(b);count(b,v(100));finish(b);
  start(b,1,7);count(b,v(25),v(25),1,7);finish(b,1,7);
  assert.equal(b.snapshot().today.tokens,125);
  assert.equal(b.snapshot().today.gap,true);
  assert.deepEqual(b.snapshot().turn,{input:15,output:10,cached:3});
});
test("a known account switch, logout and old frames cannot leak or resurrect totals",async()=>{
  let profile="one",login=false;
  const {hub,messages,session}=harness(async()=>({day,account:profile,windows:[],daily:login?null:44,status:login?"login":"ok",updated:midnight-60000}));
  await hub.bind(session);
  start(hub.book);count(hub.book,v(20));
  assert.equal((await hub.snapshot()).today.tokens,44);
  profile="two";
  assert.equal(await hub.snapshot(),null);
  assert.ok(messages.some(m=>m.op==="clear" && !m.login));
  start(hub.book);count(hub.book,v(20));
  assert.equal(hub.book.snapshot().today.tokens,null);
  start(hub.book,3,4);count(hub.book,v(80),v(80),3,4);
  assert.equal(hub.book.snapshot().today.tokens,80);
  login=true;
  assert.equal(await hub.snapshot(),null);
  assert.ok(messages.some(m=>m.op==="clear" && m.login));
  assert.equal(hub.book.snapshot().today.tokens,null);
  hub.close();
});
test("two main windows select only a verified foreground success in either event order",async()=>{
  const {hub,messages,session}=harness(async()=>{throw Error();});
  const second={...session};
  await hub.bind(session);await hub.bind(second);
  const both=(...args)=>{hub.accept(session,args);hub.accept(second,args);};
  both("shown",id(5),id(6));
  both("start",id(1),id(10));both("count",id(1),id(10),v(25),v(25));
  both("shown",id(1),id(10));
  assert.equal(messages.filter(m=>m.cue).length,0);
  both("end",id(1),id(10),true);
  both("start",id(1),id(11));both("count",id(1),id(11),[75,55,20,6],v(50));
  both("end",id(1),id(11),true);both("shown",id(1),id(11));
  both("start",id(1),id(12));both("shown",id(1),id(12));both("end",id(1),id(12),false);
  both("start",id(1),id(13));both("end",id(1),id(13),false);both("shown",id(1),id(13));
  assert.equal(messages.filter(m=>m.cue==="happy").length,2);
  assert.equal(hub.book.snapshot().today.tokens,75);
  hub.drop(session);assert.equal(hub.book.snapshot().today.tokens,75);
  hub.drop(second);assert.equal(hub.book.snapshot().today.tokens,null);
});
test("sleep during a response skips the unobserved jump and resumes on verified differences",async()=>{
  let now=midnight;
  const hub=new PetalHub({now:()=>now,uptime:()=>200,port:{start(){},send(){},close(){}}});
  const s={send:async()=>{},on(){}};
  await hub.bind(s);
  hub.accept(s,["start",id(1),id(2)]);
  hub.accept(s,["count",id(1),id(2),v(100),v(100)]);
  now+=120000;
  hub.accept(s,["count",id(1),id(2),[220,200,20,6],v(120)]);
  hub.accept(s,["count",id(1),id(2),[260,230,30,9],v(40)]);
  hub.accept(s,["end",id(1),id(2),true]);
  hub.accept(s,["shown",id(1),id(2)]);
  const d=hub.book.snapshot();
  assert.equal(d.today.tokens,140);assert.equal(d.today.gap,true);
  assert.equal(d.turn,null);assert.equal(d.incomplete,true);
  hub.close();
});
test("day buckets must belong to this account; preserve main and separate quota windows",()=>{
  const period={primary:{usedPercent:24,windowDurationMins:10080}};
  const r={result:{accountId:"owner",rateLimits:period,rateLimitsByLimitId:{spark:{primary:{usedPercent:15,windowDurationMins:300}}}}};
  const d={result:{accountId:"different",dailyUsageBuckets:[{startDate:day,tokens:12}]}};
  assert.equal(accountSnapshot(r,d,midnight).daily,null);
  assert.equal(accountSnapshot(null,d,midnight).daily,null);
  assert.deepEqual(accountSnapshot(r,d,midnight).windows.map(w=>[w.group,w.remaining]),[[0,76],[1,85]]);
});
test("stale presentation never relabels an older turn and replayed starts do not interrupt a pending answer",async()=>{
  const {hub,messages,session}=harness(async()=>null);
  await hub.bind(session);
  hub.accept(session,["start",id(2),id(3)]);
  hub.accept(session,["count",id(2),id(3),v(50),v(50)]);
  hub.accept(session,["wait",id(2)]);
  hub.accept(session,["start",id(2),id(3)]);
  assert.equal(hub.waits.size,1);
  hub.accept(session,["end",id(2),id(3),true]);
  hub.accept(session,["shown",id(2),id(3)]);
  assert.equal(hub.book.snapshot().turn.input,40);
  hub.accept(session,["shown",id(4),id(5)]);
  assert.equal(hub.book.snapshot().turn,null);
  assert.ok(hub.book.snapshot().incomplete);
  assert.equal(messages.filter(m=>m.cue==="happy").length,1);
  hub.close();
});

test("the companion pause is independent of DragonGirl's focus and wait signals",()=>{
  const code=readFileSync(new URL("../Engine/assets/elysia-usage.js",import.meta.url),"utf8");
  const window={__elysiaPetalPending(){}};
  const usage=runInNewContext(code+"\ncreateElyUsage",{window,location:{origin:"app://-"}})({listen(){}});
  const desk=readFileSync(new URL("../Engine/assets/elysia-desk.js",import.meta.url),"utf8");
  const palette=desk.slice(desk.indexOf("  function palette("),desk.indexOf("  const wake ="));
  const root={dataset:{},toggleAttribute(k,v){this.paused=v;}};
  const prefs={mode:"day",day:"wine",motion:2,companionPaused:false};
  const context={active:false,root,quiet:false,prefs,reduce:{matches:false},usage};
  const update=runInNewContext(palette+"\npalette",context);
  update(true,false);
  usage.take();
  prefs.companionPaused=true;update(true,false);
  assert.equal(root.paused,true);
  usage.attention(id(1),true);
  usage.attention(id(1),false);
  assert.deepEqual(Array.from(usage.take(),x=>x[0]),["wait","release"]);
  context.quiet=true;update(true,false);
  prefs.companionPaused=false;update(true,false);
  context.quiet=false;prefs.motion=3;update(true,false);
  prefs.motion=1;update(true,false);
  assert.deepEqual(Array.from(usage.take(),x=>Array.from(x)),[["quiet",true],["quiet",false]]);
});
