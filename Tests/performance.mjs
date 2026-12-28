// Run the shipping threshold and resampling code against a controllable
// scroller and clock. The actual page/energy checks live in Canary/.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../Engine/assets/renderer-inject.js", import.meta.url), "utf8");
const block = source.slice(source.indexOf("  const updatePerformanceMode ="), source.indexOf("  const findShellMain ="));
function fixture() {
  let now = 0, next = 0, scans = 0;
  const pending = new Map(), root = {};
  const context = {
    performance: { now: () => now }, performanceThread: null, performanceConversation: null, performanceMetrics: null,
    performanceCheckedAt: 0, performanceModeActive: false, performanceProvisional: false, backgroundModeActive: false, scheduler: {},
    setTimeout(fn, delay) { pending.set(++next, { fn, at:now + delay }); return next; },
    clearTimeout(token) { pending.delete(token); },
    setClass(node, key, value) { node[key] = value; },
    setAttribute(node, key, value) { node[key] = value; },
    removeAttribute(node, key) { delete node[key]; },
  };
  const measure = runInNewContext(block + "\nupdatePerformanceMode", context);
  const update = (thread, conversation, landed = false) => {
    measure(root, null, thread, conversation, landed);
    assert.equal(root["dream-skin-performance-mode"], context.performanceModeActive);
    return root["data-dream-performance"];
  };
  function page(scrollHeight, nodes = 60, pictures = 0) {
    return {scrollHeight, nodes, pictures, isConnected:true,
      querySelectorAll(selector) {
        if (selector === "*") { scans++; return { length:this.nodes }; }
        assert.equal(selector, "img");
        return Array.from({length:this.pictures}, (_,i) => ({src:i % 2 ? "data:image/test,1" : "blob:test"}));
      }};
  }
  function tick(ms) {
    now += ms;
    for (const [token, {fn, at}] of pending) if (at <= now) { pending.delete(token); fn(); }
  }
  return { page, update, pending, tick, root, context, get scans(){ return scans; } };
}

test("short first mount becomes long and recovers instantly even if a scroller is reused", () => {
  const f = fixture(), page = f.page(830);
  assert.equal(f.update(page), "full");
  for(let i=0; i<10; i++){ f.tick(16); f.update(page); }
  assert.equal(f.pending.size, 1);
  assert.equal(f.scans, 1);
  page.scrollHeight = 16000;
  assert.equal(f.update(page), "active");
  assert.equal(f.pending.size, 0);
  page.scrollHeight = 1340;
  assert.equal(f.update(page), "full");
  assert.equal(f.scans, 3);
  f.tick(2000);
  assert.equal(f.scans, 3);
});

test("an image burst gets one final scan, including when no further mutation follows", () => {
  const f = fixture(), page = f.page(650);
  f.update(page);
  page.pictures = 14;
  f.tick(120);
  assert.equal(f.update(page), "full");
  f.tick(1130);
  assert.equal(f.scans, 1);
  f.tick(1);
  assert.equal(f.scans, 2);
  assert.equal(f.context.performanceMetrics.dataImageCount, 7);
  assert.equal(f.root["data-dream-performance"], "active");
  assert.equal(f.pending.size, 0);
  f.tick(5000);
  assert.equal(f.scans, 2);
});

test("hysteresis stays on the same scroller and does not leak into another page", () => {
  const f = fixture();
  for (const [height, count, pictures] of [[16000,1,0],[10000,1900,0],[10000,1,8],[500,1,14]]) {
    const page = f.page(height, count, pictures);
    assert.equal(f.update(page), "active");
    page.scrollHeight = 12500; page.nodes = 300; page.pictures = 0;
    f.tick(1300);
    assert.equal(f.update(page), "active");
    assert.equal(f.update(f.page(12500)), "full");
  }
  assert.equal(f.update(f.page(9999,1900,8)), "full");
  assert.equal(f.update(f.page(10000,1899,7)), "full");
  assert.equal(f.update(f.page(800,5,13)), "full");
});

test("leaving, losing focus or detaching a page cannot apply a late protection flag", () => {
  for(const state of ["leave", "blur", "detach", "replace"]) {
    const f = fixture(), page = f.page(600);
    f.update(page);
    page.pictures = 16;
    f.update(page);
    if (state === "leave") assert.equal(f.update(null), undefined);
    if (state === "blur") f.context.backgroundModeActive = true;
    if (state === "detach") page.isConnected = false;
    if (state === "replace") assert.equal(f.update(f.page(760)), "full");
    const before = f.scans;
    f.tick(5000);
    assert.equal(f.scans, before);
    assert.equal(f.pending.size, 0);
    assert.equal(f.context.performanceModeActive, false);
  }
});

test("a new conversation in a reused scroller gets its own budget, missing markers are transient",()=>{
  const f=fixture(), page=f.page(22500);
  assert.equal(f.update(page,"one"),"active");
  page.scrollHeight=12500;
  f.tick(80);
  assert.equal(f.update(page),"active");
  assert.equal(f.update(page,"one"),"active");
  assert.equal(f.scans,1);
  assert.equal(f.update(page,"two"),"full");
  assert.equal(f.pending.size,0);
  f.tick(1500);
  assert.equal(f.scans,2);
  page.pictures=14;
  assert.equal(f.update(page,"three"),"active");
  page.pictures=0;
  assert.equal(f.update(page,"two"),"full");
  assert.deepEqual(Object.keys(f.context.performanceMetrics).sort(),["dataImageCount","imageCount","nodeCount","scrollHeight"]);
  f.update(null);
  assert.equal(f.context.performanceConversation,null);
});

test("the composer can switch a frame before the new content in the same scroll area", () => {
  const f = fixture(), page = f.page(22000, 3500);
  f.update(page, "old");
  f.tick(40);
  assert.equal(f.update(page, "new"), "active"); // old code is still visible
  page.scrollHeight = 12500; page.nodes = 450;
  f.tick(85);
  assert.equal(f.update(page, "new"), "full");
  f.tick(1600);
  assert.equal(f.root["data-dream-performance"], "full");
  assert.equal(f.pending.size, 0);
  // Two equally tall pages can also be legitimate. Once settled, folds
  // on the second must keep its own hysteresis.
  page.scrollHeight = 20000;
  assert.equal(f.update(page, "a"), "active");
  assert.equal(f.update(page, "b"), "active");
  f.tick(1300);
  page.scrollHeight = 12700;
  f.tick(1400);
  assert.equal(f.update(page, "b"), "active");
});

test("a delayed image replacement can leave an unchanged height without inheriting the previous budget", () => {
  const f = fixture(), page = f.page(12400, 200, 16);
  f.update(page, "a");
  assert.equal(f.update(page, "b"), "active");
  page.pictures = 1;
  f.tick(100);
  f.update(page, "b");
  f.tick(1300);
  assert.equal(f.root["data-dream-performance"], "full");
  assert.equal(f.pending.size, 0);
});

test("the incoming response can replace a skeleton without changing height", () => {
  const f=fixture(), shell=f.page(10400, 65);
  assert.equal(f.update(shell, "first"), "full");
  shell.nodes=2000;
  f.tick(32);
  assert.equal(f.update(shell, "first", true), "active");
  assert.equal(f.scans,2);
  shell.nodes=35;
  assert.equal(f.update(shell, "second", true), "full");
  shell.pictures=16;
  f.tick(36);
  assert.equal(f.update(shell, "second", true), "active");
  assert.equal(f.pending.size,0);
});

test("a standalone change to a visible conversation marker schedules a route check", () => {
  const begin=source.indexOf("  const routeAttributes =");
  const end=source.indexOf("  let observerConnected",begin);
  const events=[];
  const receive = runInNewContext(source.slice(begin,end)+"\n({observer, observerOptions})", {
    MutationObserver: class {constructor(fn) { this.changed = fn; }},
    desk:{}, performanceThread:null, scheduleEnsure: route=>events.push(route),
    isThemeOwnedTarget: target=>target.owned
  });
  const change=(attributeName,target={})=>{
    if(receive.observerOptions.attributeFilter.includes(attributeName)){
      receive.observer.changed([{attributeName,target,addedNodes:[]}]);
    }
  };
  for(const attr of ["data-above-composer-conversation-id","data-response-update-thread",
      "data-response-annotation-conversation","data-conversation-id"]) {
    change(attr, {owned:true});
    assert.deepEqual(events, []);
    change(attr);
    assert.deepEqual(events.splice(0),[true],attr);
  }
  change("data-final-response");
  change("class");
  assert.deepEqual(events,[false,false]);
});

const desk = readFileSync(new URL("../Engine/assets/elysia-desk.js", import.meta.url), "utf8");
function deferredTurn() {
  let now=0, ticket=0, response, source="a";
  const tasks=new Map(), scanned=[], painted=[];
  const document={hidden:false,hasFocus:()=>true};
  const defer=(fn,ms=16)=>{tasks.set(++ticket,{at:now+ms,fn});return ticket;};
  const cancel=id=>tasks.delete(id);
  const create=runInNewContext(desk+"\ncreateElyTurnPaint",{
    document, performance:{now:()=>now},setTimeout:defer,clearTimeout:cancel,
    requestAnimationFrame:defer,cancelAnimationFrame:cancel
  });
  const turn=create((thread,id)=>{scanned.push(id);return thread.height<16000;});
  const thread={height:900,clientHeight:800,isConnected:true,closest:()=>null,
    querySelector(sel){
      if(sel.includes("composer"))return {dataset:{aboveComposerConversationId:source}};
      if(response)return {dataset:{responseUpdateThread:response},getClientRects:()=>[{}]};
    }};
  const tick=ms=>{
    now+=ms;
    for(const [k,{at,fn}] of tasks)if(at<=now){tasks.delete(k);fn();}
  };
  return {thread,document,tasks,scanned,painted,tick,
    enter(id){source=id;turn.queue(thread,id,()=>painted.push(id));},
    resolve(id,height){response=id;thread.height=height;},cancel:turn.cancel};
}
test("a late long response never paints petals over the placeholder or the old short thread",()=>{
  const t=deferredTurn();
  t.resolve("old",1000);t.enter("long");t.tick(16);
  t.tick(28);t.tick(16);
  assert.deepEqual(t.scanned,[]);
  t.resolve("local:long",27000);t.tick(25);t.tick(16);
  assert.deepEqual(t.scanned,["long"]);
  assert.deepEqual(t.painted,[]);
  t.enter("short");t.resolve("short",2100);t.tick(16);
  assert.deepEqual(t.painted,["short"]);
  assert.equal(t.tasks.size,0);
});
test("rapid navigation, idle, hidden and abandoned requests cannot replay a page effect",()=>{
  for (const reason of ["hide","blur","timeout","leave","replace","cancel"]){
    const t=deferredTurn();
    t.enter("a");t.tick(18);t.tick(26);
    t.resolve("a",2400);
    if(reason==="hide")t.document.hidden=true;
    if(reason==="blur")t.document.hasFocus=()=>false;
    if(reason==="timeout")t.tick(690);
    if(reason==="leave")t.thread.isConnected=false;
    if(reason==="replace"){t.enter("b");t.resolve("b",22000);}
    if(reason==="cancel")t.cancel();
    t.tick(36);
    assert.equal(t.tasks.size,0,reason);
    assert.deepEqual(t.painted,[],reason);
  }
});

test("streaming text checks height without rescanning controls, mixed changes upgrade the pending check", () => {
  const begin = source.indexOf("  const scheduler = { timeout:");
  const end = source.indexOf("  let observerConnected", begin);
  const tasks = new Map(), runs = [];
  let key = 0;
  const { observer, scheduleEnsure } = runInNewContext(source.slice(begin,end) + "\n({observer,scheduleEnsure})", {
    MutationObserver: class {constructor(fn) { this.changed = fn; }},
    CURSOR_ID:"cursor", CHROME_ID:"chrome", VIDEO_ID:"video", STYLE_ID:"style",
    Node:{TEXT_NODE:3,ELEMENT_NODE:1}, document:{documentElement:{}}, desk:{}, pack:{},
    performanceThread:{isConnected:true},
    backgroundModeActive:false, idleModeActive:false,
    setTimeout(fn,delay){tasks.set(++key,{fn,delay});return key;},
    clearTimeout(id){tasks.delete(id);},
    updatePerformanceMode(){runs.push("height");}, ensure(){runs.push("full");}
  });
  const text = {type:"childList",target:{nodeType:1,closest:s=>s.includes("markdown")||s===".thread-scroll-container"},
    addedNodes:[{nodeType:3}],removedNodes:[{nodeType:3}]};
  const control = {...text,removedNodes:[{nodeType:1}]};
  function flush(delay) {
    assert.equal(tasks.size,1);
    const [job] = tasks.values();
    assert.equal(job.delay,delay);
    tasks.clear();
    job.fn();
  }
  const link = {type:"childList",target:{nodeName:"HEAD"},addedNodes:[{nodeName:"LINK"}],removedNodes:[]};
  observer.changed([link]); assert.equal(tasks.size,0);
  observer.changed([link,text]); flush(180);
  observer.changed([{...link,removedNodes:[{nodeName:"STYLE"}]}]); flush(180);
  observer.changed([text]); observer.changed([text]); flush(180);
  observer.changed([text]); observer.changed([control]); flush(180);
  observer.changed([control,text]); observer.changed([text]); flush(180);
  observer.changed([text]); scheduleEnsure(true); flush(16);
  assert.deepEqual(runs,["height","full","height","full","full","full"]);
});
