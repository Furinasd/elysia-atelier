import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../Engine/assets/elysia-desk.js", import.meta.url), "utf8");

// Feed the production tracker successive snapshots of a mounted Codex task.
// A request container is always present, even on successful turns.
function fixture(company = false, reading = false) {
  let readTimer, readingNotes = 0, now = 100000;
  let count = 0, pending, delayWait, notes=0;
  const events = {}, document = { hasFocus:() => true };
  const create = runInNewContext(source + "\ncreateElyCompletionTracker", {
    window:{}, document, Date:{now:() => now},
    setTimeout(fn, delay) {
      if(reading && delay>0 && delay<=5000 && delay!==550){ readTimer=fn;return "reading"; }
      if(company && delay===20000){ delayWait=fn;return "company"; }
      assert.equal(delay, 550); pending = fn; return "complete";
    },
    clearTimeout(id) { if(id==="reading")readTimer=null; if(id==="company")delayWait=null; if(id==="complete")pending=null; }
  });
  const visible = { clientWidth:100, checkVisibility:() => true };
  const flags = { key:"one", answer:true };
  const turn = {
    get dataset() { return {turnKey:flags.key}; },
    querySelector(css) {
      if (css.includes("data-final-response")) return flags.final;
      if (css.includes("data-response-update-turn")) return flags.answer;
      if (css.includes(".markdown")) return flags.body;
    },
    querySelectorAll() { return flags.error ? [visible] : []; }
  };
  const thread = {
    ...visible, isConnected:true, contains:el => el === visible,
    scrollHeight:7000,scrollTop:3000,clientHeight:700,
    querySelector:() => null,
    querySelectorAll(css) {
      if (css === "[data-turn-key]") return [turn];
      if (css.includes('aria-label="停止"')) return flags.busy ? [visible] : [];
      if (css.includes("contenteditable")) return [{clientWidth:0, textContent:"cached"}, {...visible, textContent:flags.draft || "", querySelector:() => null}];
      return [];
    }
  };
  const main = {
    dataset:{elysiaSurface:"task"},
    querySelectorAll(css) {
      if (css.includes("data-request-input-activity-root")) return [visible];
      return css.includes(flags.blocker) ? [visible] : [{clientWidth:0}];
    }
  };
  const tracker = create((_,name,fn) => events[name] = fn, () => count++,company ? ()=>notes++ : undefined,
                         reading ? ()=>{readingNotes++;return true} : undefined);
  return {
    track(values) { Object.assign(flags, values); tracker.track(thread,main); },
    move(type,opts={}) {
      events[type]({type,target:type==="scroll"?thread:visible,isTrusted:true,deltaY:-100,...opts});
    },
    elapse(ms){ now+=ms; },
    read(ms=5000){ now+=ms;const f=readTimer;readTimer=null;f?.();return readingNotes; },
    bottom(){thread.scrollTop=6300;},
    wait(){ const f=delayWait;delayWait=null;f?.();return notes; },
    interrupt(type){ if(type==="ask")tracker.cancelWait();else events[type](); },
    settle() { const f=pending; pending=null; f?.(); return count; },
    stop() { events.click({target:{closest:() => visible}}); },
    blur() { events.blur(); }, leave() { tracker.track(null,main); }
  };
}

test("a final marker must follow the same active turn, once", () => {
  const t = fixture();
  t.track({final:true}); // historical
  assert.equal(t.settle(),0);
  t.track({key:"two", final:false, body:true});
  assert.equal(t.settle(),0);
  t.track({final:true});
  t.track({final:true});
  assert.equal(t.settle(),1);
  t.track({final:true});
  assert.equal(t.settle(),1);
  t.track({key:"three",final:false,busy:true});
  t.track({final:true,busy:true});
  assert.equal(t.settle(),1);
  t.track({busy:false});
  assert.equal(t.settle(),2);
});

test("pending input, approvals, drafts, errors and navigation suppress completion", () => {
  for (const flags of [{draft:"draft"},{error:true},{blocker:"data-request-input-submit"},
                       {blocker:"data-codex-approval-surface"},{blocker:"alertdialog"}]) {
    const t = fixture();
    t.track({busy:true});
    t.track({busy:false,final:true,...flags});
    assert.equal(t.settle(),0);
  }
  for (const cancel of ["stop","blur","leave"]) {
    const t = fixture();
    t.track({});
    t.track({final:true});
    t[cancel]();
    t.track({final:true});
    assert.equal(t.settle(),0);
  }
  const t = fixture();
  t.track({}); t.track({final:true}); t.track({key:"other"});
  assert.equal(t.settle(),0);
});

test("an inert composer suggestion is not a draft, but text beside it still is", () => {
  const document = {
    createTreeWalker(editor) {
      const nodes = editor.nodes.values();
      return { nextNode() { this.currentNode = nodes.next().value; return this.currentNode; } };
    }
  };
  const check = runInNewContext(source + "\nelyHasDraft", {document, NodeFilter:{SHOW_TEXT:4}});
  const hint = {textContent:"suggestion", parentElement:{closest:s => s.includes("data-cumberbatch")}};
  const editor = {textContent:"suggestion", querySelector:() => hint, nodes:[hint]};
  assert.equal(check(editor),false);
  editor.nodes.push({textContent:"draft", parentElement:{closest:() => null}});
  assert.equal(check(editor),true);
  assert.equal(check({value:"draft"}),true);
});

const picture = runInNewContext(source + "\nelyScenePicture");
test("automatic scene selection keeps each reading plate and separates home and Dot", () => {
  for (const pic of ["letter","back","cat","moon","morning","heart","reading"]) {
    const prefs = Object.freeze({pic, homePic:"auto", dotPic:"auto"});
    for (const night of [true,false]) {
      assert.equal(picture(prefs,"task",night),pic);
      const different = ["home","task","dot"].map(scene => picture(prefs,scene,night));
      assert.equal(new Set(different).size,3);
    }
  }
  assert.equal(picture({pic:"letter"},"home",false),"back");
  assert.equal(picture({pic:"letter"},"home",true),"moon");
  assert.equal(picture({pic:"letter"},"dot",true),"cat");
});
test("manual scene choices survive navigation and switching paper", () => {
  const prefs = Object.freeze({pic:"letter",homePic:"heart",dotPic:"morning"});
  for (const night of [false,true]) {
    assert.equal(picture(prefs,"dot",night),"morning");
    assert.equal(picture(prefs,"home",night),"heart");
    assert.equal(picture(prefs,"task",night),"letter");
  }
});

function reminders() {
  const window = {}, origin = "app://-";
  const watch = runInNewContext(source + "\nwatchElyAttention", {window, location:{origin}});
  let receive, count = 0;
  watch((target, type, fn) => {
    assert.equal(target,window);
    assert.equal(type,"message");
    receive = fn;
  }, () => count++);
  function send(method, params, extra = {}) {
    receive({source:window, origin, data:{type:"mcp-notification", hostId:"local",
      method, params:{threadId:"task", ...params}}, ...extra});
    return count;
  }
  return {send, status:(activeFlags, threadId="task") =>
    send("thread/status/changed",{threadId,status:{type:"active",activeFlags}}),
    request:(method,id) => send(null,{}, {data:{type:"mcp-request",hostId:"local",
      request:{method,id,params:{threadId:"task"}}}})};
}

test("a live question rings once per item, with no scanning text or replay on navigation", () => {
  const {send} = reminders();
  const item = {type:"agentMessage", delivery:"async", id:"a", questions:[{},{}]};
  assert.equal(send("item/started",{item},{origin:"https://example.org"}),0);
  assert.equal(send("item/started",{item},{source:{}}),0);
  assert.equal(send("item/started",{item:{...item,questions:[],text:"?"}}),0);
  assert.equal(send("item/completed",{item}),0);
  assert.equal(send("item/started",{item}),1);
  assert.equal(send("item/started",{item}),1);
  assert.equal(send("item/started",{item:{...item,id:"b"}}),2);
});

test("approval and waiting flags coalesce in either order and rearm on resume", () => {
  const {send,status,request} = reminders();
  const approval = "item/commandExecution/requestApproval";
  assert.equal(send("item/autoApprovalReview/started",{}),0);
  assert.equal(request("item/tool/call",1),0);
  assert.equal(status(["waitingOnApproval"]),1);
  assert.equal(request(approval,2),1);
  assert.equal(status(["waitingOnApproval"]),1);
  assert.equal(status(["waitingOnUserInput"],"other"),2);
  assert.equal(status([]),2);
  assert.equal(request(approval,2),2);
  assert.equal(request("item/fileChange/requestApproval",3),3);
  assert.equal(status(["waitingOnApproval"]),3);
  assert.equal(send("turn/completed",{}),3);
  assert.equal(request("item/tool/requestUserInput",4),4);
  assert.equal(status(["waitingOnUserInput"]),4);
  assert.equal(status(["waitingOnUserInput"],"other"),4);
});

test("only visible changes count, including A to B to A with one reused container",()=>{
  const route=runInNewContext(source+"\nelyRouteKey",{
    document:{querySelector:()=>({dataset:{appActionSidebarThreadId:"local:a"}})}
  });
  const make=runInNewContext(source+"\ncreateElyNavigation");
  let count=0, id;
  const visit=make(()=>++count);
  const thread={querySelector(css){if(css.includes("data-response-update-thread")&&id)return {dataset:{responseUpdateThread:id}};}};
  visit(route({home:{},homeMode:"codex"}),true);
  visit(route({home:{},homeMode:"codex"}),true);
  assert.equal(count,0);
  visit(route({thread}),true);
  id="a";visit(route({thread}),true);
  visit(null,true);
  visit({page:"task"},true);
  assert.equal(count,1);
  for(const value of ["b","b","a"]){id=value;visit(route({thread}),true);}
  visit(route({auxiliaryPage:"plugins"}),true);
  assert.equal(count,4);
  visit(route({thread}),false);
  visit(route({thread}),true);
  assert.equal(count,4);
});
test("twenty-second company is bound to one active visible turn, even after leaving it",()=>{
  const t=fixture(true);
  t.track({busy:true});
  assert.equal(t.wait(),1);
  t.track({busy:true});
  t.leave();t.track({busy:true});
  assert.equal(t.wait(),1);
  t.track({key:"second",busy:true});
  assert.equal(t.wait(),2);
  t.track({busy:false,final:true});
  assert.equal(t.settle(),1);
});
test("reading, text composition, approvals, cancellation and completion suppress pending company",()=>{
  for(const type of ["scroll","wheel","beforeinput","compositionstart","ask","blur","leave","stop","draft","error","complete","question","approval"]){
    const t=fixture(true);
    t.track({busy:true});
    if(type==="leave"||type==="stop"||type==="blur")t[type]();
    else if(type==="draft")t.track({draft:"x"});
    else if(type==="error")t.track({error:true});
    else if(type==="complete")t.track({busy:false,final:true});
    else if(type==="question")t.track({blocker:"data-question-for-user"});
    else if(type==="approval")t.track({blocker:"data-codex-approval-surface"});
    else t.interrupt(type);
    assert.equal(t.wait(),0,type);
  }
  const t=fixture(true);
  t.track({busy:false,answer:false,final:false});
  assert.equal(t.wait(),0);
});

test("a deliberate scroll back through a finished reply can leave one silent bookmark",()=>{
  for(const gesture of ["wheel","keydown"]){
    const t=fixture(true,true);
    t.track({final:true});
    t.move(gesture,{key:"PageUp"});t.move("scroll");
    t.elapse(3800);t.move("scroll");
    assert.equal(t.read(1200),0,"still moving");
    assert.equal(t.read(3800),1);
    t.track({key:"next",final:true});
    t.move("wheel");t.move("scroll");
    assert.equal(t.read(),1,"one per window");
    assert.equal(t.settle(),0,"no completion");
    assert.equal(t.wait(),0,"no waiting line");
  }
});
test("idle, autoplay scroll, other surfaces and interrupted reading never leave a bookmark",()=>{
  for(const why of ["idle","auto","untrusted","other","down","zoom","late","bottom","draft","question","error",
                    "busy","leave","blur","stop","ask","beforeinput","compositionstart","pointerdown","keydown","turn"]){
    const t=fixture(true,true);
    t.track(why==="busy"?{busy:true}:{final:true});
    if(why!=="idle"&&why!=="auto"){
      t.move("wheel",{isTrusted:why!=="untrusted",deltaY:why==="down"?100:-100,ctrlKey:why==="zoom"});
    }
    if(why==="late")t.elapse(850);
    if(why!=="idle")t.move("scroll",why==="other"?{target:{}}:{});
    if(["bottom","leave","blur","stop"].includes(why))t[why]();
    if(["beforeinput","compositionstart","ask"].includes(why))t.interrupt(why);
    if(["keydown","pointerdown"].includes(why))t.move(why);
    if(why==="turn")t.track({key:"two",final:true});
    if(why==="question")t.track({blocker:"data-question-for-user"});
    if(why==="draft")t.track({draft:"x"});
    if(why==="error")t.track({error:true});
    assert.equal(t.read(),0,why);
  }
});
