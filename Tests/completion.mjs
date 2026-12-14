import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../Engine/assets/elysia-desk.js", import.meta.url), "utf8");

// Feed the production tracker successive snapshots of a mounted Codex task.
// A request container is always present, even on successful turns.
function fixture() {
  let count = 0, pending;
  const events = {}, document = { hasFocus:() => true };
  const create = runInNewContext(source + "\ncreateElyCompletionTracker", {
    window:{}, document,
    setTimeout(fn, delay) { assert.equal(delay, 550); pending = fn; },
    clearTimeout() { pending = null; }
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
  const tracker = create((_,name,fn) => events[name] = fn, () => count++);
  return {
    track(values) { Object.assign(flags, values); tracker.track(thread,main); },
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
