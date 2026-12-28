import {test, after} from "node:test";
import assert from "node:assert/strict";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {mkdir, mkdtemp, readFile, rm, stat, writeFile} from "node:fs/promises";

// session-control resolves its root once at import. Keep the entire test in a
// per-process temporary home, and assert the target path before any writes.
const scratch = await mkdtemp(join(tmpdir(), "atelier-options-"));
const original = process.env.HOME;
process.env.HOME = scratch;
const {defaults, validated, readSettings, receiveOptions} = await import("../Engine/scripts/elysia-settings.mjs");
const {stateRoot} = await import("../Engine/scripts/session-control.mjs");
if (original === undefined) delete process.env.HOME; else process.env.HOME = original;
assert.equal(stateRoot,join(scratch,"Library/Application Support/ElysiaAtelier"));
await mkdir(stateRoot,{recursive:true});
after(async()=>rm(scratch,{recursive:true}));
const file = join(stateRoot,"elysia5.json");
const send = value => receiveOptions({evaluate:async()=>value});
const apply = patch => send({patch});

test("a 5.x file is readable without marking the invitation complete", async()=>{
  assert.equal((await readSettings(true)).motion,0);
  const {companionship,companionPaused,...legacy} = defaults;
  const json = JSON.stringify({...legacy,volume:0.34,voice:true,motion:2,style:1});
  await writeFile(file,json);
  assert.deepEqual(await readSettings(false),{...defaults,volume:0.34,voice:true,motion:2,style:1});
  assert.equal(await readFile(file,"utf8"),json);
});

test("a style, existing preferences and subsequent edits survive alternating windows",async()=>{
  const base = {...defaults,voice:true,style:1,motion:0,volume:0.81,homePic:"reading",finishClip:"ok"};
  await writeFile(file,JSON.stringify(base));
  const one = await apply({companionship:"gentle"});
  assert.deepEqual(one,{...base,companionship:"gentle"});
  const two = await apply({companionPaused:true,voice:false,volume:0.36});
  const workshop = {...two,pic:"heart",dotPic:"cat",greetClip:"short"};
  await writeFile(file,JSON.stringify(workshop));
  for (const companionship of ["daily","lively","gentle"]) {
    assert.deepEqual(await apply({companionship}),{...workshop,companionship});
  }
  assert.deepEqual(await readSettings(false),workshop);
  assert.equal((await stat(file)).mode & 0o777,0o600);
});

test("invalid settings and unsupported patch fields never overwrite a good file",async()=>{
  const good = await readFile(file,"utf8");
  for (const patch of [{companionship:"chatty"},{companionPaused:1},{companionPaused:null},
                        {companionship:null},{volume:1.01},{mode:"blue"}]) {
    assert.throws(()=>validated({...defaults,...patch}));
    await assert.rejects(apply(patch));
  }
  for (const value of [{patch:null},{patch:[]},{patch:{file:"not-allowed"}},{patch:{constructor:1}},
                       {patch:JSON.parse('{"__proto__":{}}')}, {settings:defaults},"art:../unknown"]) {
    await assert.rejects(send(value));
  }
  assert.equal(await readFile(file,"utf8"),good);
});

test("damaged settings stop a write and remain available for recovery",async()=>{
  await writeFile(file,"{");
  await assert.rejects(readSettings(false),SyntaxError);
  await assert.rejects(apply({companionship:"lively"}),SyntaxError);
  assert.equal(await readFile(file,"utf8"),"{");
  for (const request of ["resume","studio","art:moon"]) assert.equal(await send(request),request);
});
