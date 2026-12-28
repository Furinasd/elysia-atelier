// PageSession's private pipe is shared by the main studio and small probes.
// Exercise the exact two-phase commands in memory, including a navigation
// between them. The real renderer is checked separately with Canary.
import {strict as assert} from "node:assert";
import {test} from "node:test";
import {runInNewContext} from "node:vm";
import {BrowserPipe} from "../Engine/scripts/cdp-pipe.mjs";

async function fixture({start = "app://-/index.html", navigate} = {}) {
  const log = [];
  const context = {location:{href:start}, URL, calls:0};
  let fn;
  const browser = {
    sessions: new Map(),
    async send(method, params, id) {
      if (method === "Target.attachToTarget") return {sessionId:"one"};
      assert.equal(id, "one");
      if (method === "Page.enable") return {};
      log.push({method, ...params});
      if (method === "Runtime.releaseObject") {
        assert.equal(params.objectId, "program");
        fn = undefined;
        return {};
      }
      assert.equal(params.awaitPromise, true);
      assert.equal(params.userGesture, false);
      try {
        let value;
        if (method === "Runtime.evaluate") {
          value = await runInNewContext(params.expression, context);
          if (!params.returnByValue && typeof value === "function") {
            fn = value;
            if (navigate) context.location.href = navigate;
            return {result:{type:"function",objectId:"program"}};
          }
        } else {
          assert.equal(method, "Runtime.callFunctionOn");
          assert.equal(params.objectId, "program");
          assert.equal(params.returnByValue, true);
          const run = runInNewContext("(" + params.functionDeclaration + ")", context);
          value = await run.apply(fn, structuredClone(params.arguments).map(item => item.value));
        }
        return {result:{value}};
      } catch (error) {
        return {exceptionDetails:{exception:{description:error.message}}};
      }
    }
  };
  const page = await BrowserPipe.prototype.attach.call(browser,{id:"local"});
  return {log,context,page};
}

test("small renderer probes still take just one checked command", async () => {
  const {page,log} = await fixture();
  assert.equal(await page.evaluate("Promise.resolve(42);"), 42);
  assert.deepEqual(log.map(x => x.method), ["Runtime.evaluate"]);
  assert.equal(log[0].returnByValue, true);
});

test("media is passed by value and never appears in a retained script", async () => {
  const {page,log,context} = await fixture();
  const art = "data:image/png;base64,QUJD" + "1234".repeat(2048);
  const prefs = {line:"来信 · '\" $& $' ♪",day:"wine",motion:2};
  const result = await page.evaluate("async (art, video, settings) => { calls++; return video ?? [art.length,settings.line] }",
                                     [art,null,prefs]);
  assert.equal(context.calls,1);
  assert.deepEqual(Array.from(result),[art.length,prefs.line]);
  assert.deepEqual(log.map(x => x.method), ["Runtime.evaluate","Runtime.callFunctionOn","Runtime.releaseObject"]);
  assert.deepEqual(log[1].arguments.map(x => x.value),[art,null,prefs]);
  for (const source of [log[0].expression,log[1].functionDeclaration]) {
    assert(!source.includes(art) && !source.includes(prefs.line));
  }
});

test("the initial page and the page at invocation are checked independently", async () => {
  for (const phase of ["start","navigate"]) {
    const {page,log,context} = await fixture({[phase]:"https://example.invalid/"});
    await assert.rejects(page.evaluate("() => ++calls", []), /Unsupported page/);
    assert.equal(context.calls, 0);
    assert.equal(log.at(-1).method,phase === "start" ? "Runtime.evaluate" : "Runtime.releaseObject");
  }
});

test("a rejected renderer install propagates its error and releases its temporary handle", async () => {
  const {page,log} = await fixture();
  await assert.rejects(page.evaluate("async () => {throw Error('asset rejected')}", []), /asset rejected/);
  assert.equal(log.at(-1).method, "Runtime.releaseObject");
});
