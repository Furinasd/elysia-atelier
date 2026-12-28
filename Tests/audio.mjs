import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { setImmediate as settle } from "node:timers/promises";
import { runInNewContext } from "node:vm";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaults, loadVoices, voices } from "../Engine/scripts/elysia-settings.mjs";

const asset = name => readFileSync(new URL("../Engine/assets/" + name, import.meta.url), "utf8");
const bank = JSON.parse(asset("elysia-audio.json"));
const source = asset("album/rhythm.js") + "\n" + asset("elysia-companion.js");
const effects = ["hello", "mark", "done", "attention", "paper", "close", "wax", "star", "bloom", "page", "pageLive", "pageSoft"];

// Use the renderer's real selection, gating and playback code. The test owns
// the clock and fires ended explicitly, independently of play() resolving.
function player(options = {}, installed = voices, profile = bank, locks, storage, media = {}) {
  const prefs = { ...defaults, voice:true, reward:false, motion:0, ...options };
  const urls = new Set([...effects, ...installed.map(id => "voice:" + id)]);
  const root = { dataset:{ dreamPower:"active" }, hasAttribute:() => true };
  const main = { checkVisibility:() => true, clientWidth:800, clientHeight:600 };
  const events = {}, played = [], players = [], flowers = [], errors = [], reject = new Set();
  const jobs = new Map(), denied = new Set();
  let job = 0;
  let now = new Date(2026, 11, 13, 12).getTime();
  class Clock extends Date {
    constructor(time = now) { super(time); }
    static now() { return now; }
  }
  class Audio {
    constructor(key) { this.key = key; players.push(this); }
    async play() {
      played.push(this);
      if (denied.has(this.key)) throw Object.assign(new Error("Gesture required"), {name:"NotAllowedError"});
      if (reject.has(this.key)) throw new Error("Playback rejected");
    }
    pause() { this.paused = true; }
    removeAttribute(name) { if (name === "src") this.released = true; }
    load() {}
  }
  const create = runInNewContext(source + "\ncreateElyCompanion", {
    navigator:{userActivation:media.userActivation,locks:locks || {async request(name, options, run) {
      assert.equal(name, "elysia-attention");
      assert.equal(options.ifAvailable,true);
      return run({});
    }}},
    Audio, AudioContext:media.AudioContext, Date:Clock, window:{localStorage:storage}, performance:{ now:() => now },
    clearTimeout:i => jobs.delete(i),
    setTimeout:(f,ms) => { jobs.set(++job, {f, deadline:now + ms}); return job; }, console:{ warn:(...args) => errors.push(args) },
    document:{ hasFocus:() => true, querySelectorAll:() => [main] },
    matchMedia:() => ({ matches:false }), ResizeObserver:class { disconnect() {} }
  }, { filename:"elysia-companion.js" });
  const app = create({
    prefs, bank:profile, bellBlob:media.bellBlob, root, url:key => urls.has(key) ? key : null,
    listen:(_, event, fn) => events[event] = fn, setGreeting() {}, onFlower:(...v) => flowers.push(v)
  });
  async function expect(...keys) {
    await settle();
    for (const key of keys) {
      assert.equal(played.length, 1, "Expected one player for " + key);
      const audio = played.shift();
      assert.equal(audio.key, key);
      assert.ok(!audio.paused);
      audio.onended();
      await settle();
    }
    assert.deepEqual(played.map(a => a.key), []);
  }
  function advance(ms) {
    const end = now + ms;
    while (jobs.size) {
      const [id, {f,deadline}] = [...jobs].sort((a,b)=>a[1].deadline-b[1].deadline)[0];
      if (deadline > end) break;
      jobs.delete(id);
      now = deadline;
      f();
    }
    now = end;
  }
  return {app, prefs, urls, events, played, players, errors, reject, denied, expect, flowers, jobs, power:root.dataset, advance};
}

test("completion cue and voice are independent, including missing and legacy packs", async () => {
  for (const [options, installed, expected] of [
    [{ voice:false }, voices, ["done"]],
    [{ finish:false }, voices, ["done"]],
    [{ effects:false }, voices, ["voice:finish"]],
    [{ voice:false, effects:false }, voices, []],
    [{ volume:0 }, voices, []],
    [{}, [], ["done"]],
    [{}, voices.slice(0, 4), ["done", "voice:finish"]]
  ]) {
    const p = player(options, installed);
    p.app.done();
    await p.expect(...expected);
  }
});

test("preview never consumes the ten-minute cooldown and each completion still chimes", async () => {
  const p = player({ finishClip:"praise" });
  p.app.previewDone();
  p.app.playChime("star", false);
  await p.expect("done", "voice:praise");
  p.app.done();
  await p.expect("done", "voice:praise");
  p.advance(599999);
  p.app.done();
  await p.expect("done");
  p.advance(1);
  p.app.done();
  await p.expect("done", "voice:praise");
});

test("automatic rotation visits each eligible phrase once before repeating", async () => {
  for (const style of [0, 1]) {
    const p = player({ style, effects:false });
    const greetings = style ? bank.briefGreeting : bank.greeting;
    const endings = style ? bank.briefFinish : bank.finish;
    const heard = [];
    for (let i = 0; i <= greetings.length; i++) {
      p.app.greet();
      const key = p.played[0].key;
      await p.expect(key);
      heard.push(key.slice(6));
      p.app.greet();
      await p.expect();
      p.advance(86400000);
    }
    assert.equal(heard.pop(), heard[0]);
    assert.deepEqual(heard.sort(), [...greetings].sort());
    for (const id of [...endings, endings[0]]) {
      p.app.done();
      await p.expect("voice:" + id);
      p.advance(600000);
    }
  }
});

test("fixed selections work and an import takes priority at the user's volume", async () => {
  const p = player({ greetClip:"ears", finishClip:"rely" });
  p.app.greet();
  await p.expect("hello", "voice:ears");
  p.urls.add("custom1");
  p.app.done();
  assert.equal(p.played[0].key, "done");
  assert.equal(p.played[0].volume, p.prefs.volume);
  p.played.shift().onended();
  assert.equal(p.played[0].volume, p.prefs.volume);
  await p.expect("custom1");
});

test("interaction effects respect their switch and never interrupt a manual audition", async () => {
  const p = player();
  for (const key of effects) {
    p.app.playChime(key, false);
    await p.expect(key);
  }
  p.app.playVoice(1);
  p.app.mark();
  p.app.done();
  await p.expect("voice:finish");
  p.prefs.effects = false;
  p.app.mark();
  p.app.playChime("paper", false);
  await p.expect();
});

test("volume changes preserve every built-in voice's calibration", async () => {
  const p = player();
  assert.deepEqual(Object.keys(bank.gain).sort(), [...voices].sort());
  for (const id of voices) {
    assert.ok(bank.gain[id] > 0 && bank.gain[id] <= 1);
    p.prefs.greetClip = id;
    p.app.playVoice(0);
    assert.equal(p.played[0].volume, p.prefs.volume * bank.gain[id]);
    p.prefs.volume = 1 - p.prefs.volume;
    p.app.update();
    assert.equal(p.played[0].volume, p.prefs.volume * bank.gain[id]);
    await p.expect("voice:" + id);
  }
});

test("idle permits completion, but focus mode and background stay silent", async () => {
  const p = player();
  p.power.dreamPower = "idle";
  p.app.greet();
  p.app.mark();
  p.app.done();
  p.app.update();
  await p.expect("done", "voice:finish");
  p.power.dreamPower = "background";
  p.app.done();
  p.power.dreamPower = "active";
  p.power.elyFocus = "1";
  p.app.done();
  await p.expect();
});

test("cancelled cues cannot start a queued voice or spend its cooldown", async () => {
  for (const event of ["beforeinput", "blur"]) {
    const p = player();
    p.app.done();
    const cue = p.played.shift(), lateEnd = cue.onended;
    p.events[event]();
    assert.ok(cue.paused);
    lateEnd();
    await p.expect();
    p.app.done();
    await p.expect("done", "voice:finish");
  }
});

test("failed voice playback does not consume cooldown or advance rotation", async () => {
  const p = player({ effects:false });
  p.reject.add("voice:finish");
  p.app.done();
  await settle();
  const failed = p.played.shift();
  assert.equal(failed.key, "voice:finish");
  assert.ok(failed.paused);
  assert.equal(p.errors.length, 1);
  p.reject.clear();
  p.app.done();
  await p.expect("voice:finish");
});

test("a studio upgrade switches every voice, caption and gain together", async t => {
  const dir = await mkdtemp(join(tmpdir(), "atelier-voice-"));
  t.after(() => rm(dir, { recursive:true, force:true }));
  const v1 = join(dir, "voices-v1"), v2 = join(dir, "voices-v2");
  await mkdir(v1);
  await writeFile(join(v1, "welcome.mp3"), "v1");
  await writeFile(join(v1, "here.wav"), "v1");
  await mkdir(v2);
  const load = async () => {
    const assets = {}, profile = structuredClone(bank);
    await loadVoices(dir, assets, profile);
    return { assets, profile };
  };
  for (const id of voices.slice(1)) await writeFile(join(v2, id + ".wav"), "v2");
  const old = await load();
  assert.deepEqual(old.profile, bank);
  assert.deepEqual(Object.keys(old.assets), ["voice:welcome", "voice:here"]);
  assert.equal(old.assets["voice:welcome"], "data:audio/mpeg;base64,djE=");
  assert.equal(player({}, voices, old.profile).app.clips.here, "嗯嗯，我在呀。");

  await writeFile(join(v2, "welcome.wav"), "v2");
  const { assets, profile } = await load();
  assert.equal(Object.keys(assets).length, voices.length);
  assert.ok(Object.values(assets).every(v => v === "data:audio/wav;base64,djI="));
  const p = player({ effects:false, greetClip:"here", volume:0.75 }, voices, profile);
  assert.equal(p.app.clips.here, "爱莉希雅就在这里。");
  assert.equal(p.app.clips.praise, "得好好奖励一下你呢。");
  for (const id of voices) assert.equal(profile.gain[id], 1);
  p.app.greet();
  assert.equal(p.played[0].volume, 0.75);
  await p.expect("voice:here");
});

test("the voice loader does not follow a linked pack", async t => {
  const dir = await mkdtemp(join(tmpdir(), "atelier-link-"));
  t.after(() => rm(dir, { recursive:true, force:true }));
  await symlink(dir, join(dir, "voices-v2"), "dir");
  await assert.rejects(loadVoices(dir, {}, structuredClone(bank)), /Invalid voice directory/);
});

test("only the wait cue survives loss of focus and it respects the effects switch", async () => {
  const p = player({ voice:false, volume:.75 }, []);
  p.power.dreamPower = "background";
  p.app.done();
  p.app.playChime("attention");
  const playing = p.app.attention();
  p.events.blur();
  p.events.visibilitychange();
  p.app.attention();
  assert.equal(p.played[0].volume,.75);
  await p.expect("attention");
  await playing;
  for (const settings of [{effects:false},{volume:0},{motion:3}]) {
    const muted = player(settings);
    muted.app.attention();
    await muted.expect();
  }
  p.power.elyFocus = "1";
  p.app.attention();
  await p.expect();
});

test("prepare exactly one local bell before the first hidden request, even if companionship is paused", async () => {
  const p = player({companionPaused:true,voice:false}, []);
  for (let n=0;n<12;n++) p.app.update();
  assert.deepEqual(p.players.map(audio=>audio.key), ["attention"]);
  const bell = p.players[0];
  await p.expect();
  p.prefs.volume=.35;
  p.power.dreamPower="background";
  p.events.blur();
  p.app.update();
  const playing = p.app.attention();
  assert.equal(p.played[0], bell);
  assert.equal(bell.volume,.35);
  await p.expect("attention");
  await playing;
  assert.ok(bell.released);
  assert.equal(p.players.length, 1);
});

test("muting or leaving the theme releases a prepared bell without starting it", async () => {
  for (const options of [{effects:false},{volume:0},{motion:3}]) {
    const p=player(options);
    p.app.update();
    assert.equal(p.players.length,0);
    Object.assign(p.prefs,{effects:true,volume:.75,motion:1});
    p.app.update();
    assert.equal(p.players.length,1);
    Object.assign(p.prefs,options);
    p.app.update();
    assert.ok(p.players[0].released);
    p.app.attention();
    await p.expect();
  }
  const p=player();
  p.app.update();
  p.app.destroy();
  assert.ok(p.players[0].released);
  await p.expect();
});

test("a deferred first play cannot hold the alert lock or start late on return", async () => {
  const p=player();
  p.app.update();
  const bell=p.players[0];
  let resume;
  bell.play=()=>new Promise(resolve=>{resume=resolve});
  p.power.dreamPower="background";
  const pending=p.app.attention();
  p.advance(2500);
  assert.ok(bell.paused && bell.released);
  await pending;
  resume();
  await settle();
  assert.equal(p.errors.length,1);
  const next=p.app.attention();
  await p.expect("attention");
  await next;
});

test("wait cue interrupts queued completion, not manual playback, and releases on cancellation or rejection", async () => {
  const p = player();
  p.app.done();
  const cue = p.played.shift(), late = cue.onended;
  const ringing = p.app.attention();
  assert.ok(cue.paused);
  late();
  p.app.done();
  p.app.mark();
  p.prefs.effects = false;
  p.app.update();
  assert.ok(p.played.shift().paused);
  await ringing;
  await p.expect();
  p.prefs.effects = true;
  p.app.playVoice(1);
  p.app.attention();
  await p.expect("voice:finish");
  p.reject.add("attention");
  await p.app.attention();
  assert.equal(p.errors.length,1);
  assert.ok(p.played.shift().paused);
  p.reject.clear();
  p.app.done();
  await p.expect("done","voice:" + bank.finish[1]);
});

test("two windows share one cue and a skipped reminder never plays late", async () => {
  let busy = false;
  const locks = {
    async request(name, options, run) {
      assert.equal(name,"elysia-attention");
      assert.ok(options.ifAvailable);
      if (busy) return run(null);
      busy = true;
      try { await run({}); }
      finally { busy = false; }
    }
  };
  const front = player({}, voices, bank, locks);
  const back = player({}, voices, bank, locks);
  back.power.dreamPower = "background";
  const ringing = back.app.attention();
  await front.app.attention();
  await front.expect();
  await back.expect("attention");
  await ringing;
  assert.equal(busy,false);
  await front.expect();
  const second = front.app.attention();
  front.app.destroy();
  await second;
  assert.ok(front.played.shift().paused);
  assert.equal(busy,false);
});

// Separate decoding, device startup and natural end. The renderer must
// cancel at every boundary, including while a background timer is delayed.
function coldWindow(block, locks, active=true) {
  let resume;
  const gate=step=>block===step ? new Promise(resolve=>{resume=resolve}) : undefined;
  const data={}, waveform={};
  const stats={reads:0,opened:0,starts:0,closed:0};
  const bellBlob={async arrayBuffer(){stats.reads++;await gate("bytes");return data;}};
  class AudioContext {
    constructor(){stats.opened++;this.state=block==="resume"?"suspended":"running";}
    async decodeAudioData(input){
      assert.equal(input,data);
      await gate("decode");
      if(block==="reject")throw new Error("Invalid alert");
      return waveform;
    }
    async resume(){await gate("resume");this.state="running";}
    createGain(){
      return stats.gain={gain:{},connect(){},disconnect(){this.detached=true;}};
    }
    createBufferSource(){
      return stats.node={
        connect(gain){assert.equal(gain,stats.gain);return gain;},
        start(){assert.equal(this.buffer,waveform);stats.starts++;},
        disconnect(){this.detached=true;}
      };
    }
    async close(){this.state="closed";stats.closed++;}
  }
  const media={AudioContext,bellBlob,userActivation:{hasBeenActive:active}};
  const p=player({companionPaused:true,volume:.75},[],bank,locks,null,media);
  p.app.update();
  p.players[0].readyState=0;
  p.power.dreamPower="background";
  p.events.blur();
  return {...p,stats,resume:()=>resume()};
}

test("an activated cold window plays one local buffer, honors live gain and closes on end",async()=>{
  const p=coldWindow();
  assert.equal(p.stats.reads,0);
  const held=p.app.attention();
  p.app.attention();
  p.events.blur();
  p.app.update();
  await settle();
  assert.ok(p.players[0].released);
  assert.equal(p.stats.starts,1);
  assert.equal(p.stats.gain.gain.value,.75);
  p.prefs.volume=.32;
  p.app.update();
  assert.equal(p.stats.gain.gain.value,.32);
  p.stats.node.onended();
  await held;
  assert.equal(p.stats.closed,1);
  assert.ok(p.stats.gain.detached&&p.stats.node.detached);
  assert.equal(p.jobs.size,0);
  assert.deepEqual(p.errors,[]);
  await p.expect();
  const next=p.app.attention();
  await settle();
  assert.equal(p.stats.starts,2);
  p.app.destroy();
  await next;
  assert.equal(p.stats.closed,2);
});

test("warm or manual alerts stay on the media element and an unactivated window never takes the lock",async()=>{
  const p=coldWindow();
  p.players[0].readyState=4;
  const held=p.app.attention();
  await p.expect("attention");
  await held;
  p.power.dreamPower="active";
  p.app.playChime("attention");
  p.app.attention();
  await p.expect("attention");
  assert.equal(p.stats.reads,0);
  let locks=0;
  const idle=coldWindow(null,{request(){locks++;}},false);
  idle.app.attention();
  assert.equal(locks,0);
  assert.equal(idle.stats.reads,0);
  await idle.expect();
});

test("mute, focus, immersion, pause and disposal cancel an outstanding alert at every async boundary",async()=>{
  for(const step of ["bytes","decode","resume"])for(const change of ["effects","volume","focus","motion","hush","destroy","timeout"]){
    const p=coldWindow(step);
    const held=p.app.attention();
    await settle();
    if(change==="timeout")p.advance(1900);
    else if(change==="hush"||change==="destroy")p.app[change]();
    else {
      if(change==="focus")p.power.elyFocus="1";
      else p.prefs[change]=change==="motion"?3:0;
      p.app.update();
    }
    await held;
    p.power.dreamPower="active";
    p.resume();
    await settle();
    assert.equal(p.stats.starts,0);
    assert.equal(p.stats.closed,p.stats.opened);
    assert.equal(p.errors.length,Number(change==="timeout"));
    assert.equal(p.jobs.size,0);
    await p.expect();
  }
});

test("an alert cannot outlive a lost pause, stalled device, failed decode or expired lock callback",async()=>{
  const paused=coldWindow();
  paused.players[0].readyState=4;
  const held=paused.app.attention();
  await settle();
  paused.players[0].onpause();
  await held;
  assert.ok(paused.players[0].released);
  for(const block of ["reject","stall","decode"]){
    const p=coldWindow(block);
    const ringing=p.app.attention();
    await settle();
    if(block==="decode"){
      p.jobs.clear(); // Simulate late timers in a sleeping renderer.
      p.advance(2500);
      p.resume();
    } else p.advance(5000);
    await ringing;
    assert.equal(p.stats.starts,Number(block==="stall"));
    assert.equal(p.errors.length,1);
    assert.equal(p.stats.closed,1);
    assert.equal(p.jobs.size,0);
  }
  let grant;
  const late=coldWindow(null,{request:async (key,options,run)=>{grant=run;}});
  late.players[0].readyState=4;
  await late.app.attention();
  late.advance(2400);
  await grant({});
  assert.equal(late.stats.reads,0);
  assert.equal(late.played.length,0);
  const cold=coldWindow(null,{request:async (key,options,run)=>{grant=run;}});
  await cold.app.attention();
  cold.advance(2400);
  await grant({});
  assert.equal(cold.stats.starts,0);
  assert.equal(cold.stats.closed,1);
});

test("a cold decoder that cannot start never blocks a second window or plays after it",async()=>{
  for(const phase of ["bytes","decode","resume","reject"]){
    let busy=false,claims=0;
    const lock={async request(name,options,run) {
      assert.equal(name,"elysia-attention");
      assert.ok(options.ifAvailable);
      claims++;
      if(busy)return run(null);
      busy=true;
      try{return await run({});}
      finally{busy=false;}
    }};
    const slow=coldWindow(phase,lock),other=coldWindow(null,lock);
    const pending=slow.app.attention();
    await settle();
    assert.equal(claims,0);
    const held=other.app.attention();
    await settle();
    assert.equal(other.stats.starts,1);
    if(phase!=="reject")slow.resume();
    await pending;
    assert.equal(slow.stats.starts,0);
    assert.equal(slow.stats.opened,slow.stats.closed);
    assert.equal(slow.jobs.size,0);
    other.stats.node.onended();
    await held;
    assert.equal(busy,false);
    assert.equal(other.stats.closed,1);
  }
});

test("a 1700ms decode cannot replay an alert after a faster window's 1600ms bell ends",async()=>{
  let claims=0;
  const lock={async request(name,options,run){claims++;return run({});}};
  const slow=coldWindow("decode",lock),fast=coldWindow(null,lock);
  const pending=slow.app.attention();
  const held=fast.app.attention();
  await settle();
  assert.equal(claims,1);
  fast.advance(1600);
  fast.stats.node.onended();
  await held;
  slow.jobs.clear(); // The page was throttled beyond the end of playback.
  slow.advance(1700);
  slow.resume();
  await pending;
  assert.equal(claims,1);
  assert.equal(fast.stats.starts,1);
  assert.equal(slow.stats.starts,0);
  assert.equal(slow.stats.closed,1);
  assert.equal(fast.stats.closed,1);
});

test("a pending lock survives a blur, but never a manual preview, mute or explicit stop",async()=>{
  for(const change of ["blur","manual","mute","hush","destroy"]){
    let grant;
    const p=coldWindow(null,{request:async (key,options,run)=>{grant=run;}});
    await p.app.attention();
    if(change==="blur"){p.events.blur();p.app.update();}
    else if(change==="manual"){
      p.power.dreamPower="active";
      p.app.playChime("page");
      await p.expect("page");
    } else if(change==="mute"){
      p.prefs.effects=false;p.app.update();
      p.prefs.effects=true;p.app.update();
    } else p.app[change]();
    const held=grant({});
    await settle();
    assert.equal(p.stats.starts,Number(change==="blur"));
    p.app.destroy();
    await held;
    assert.equal(p.jobs.size,0);
  }
});

test("daily reserves an unspoken greeting, lively keeps it, gentle fades it", async () => {
  for (const companionship of ["daily", "lively", "gentle"]) {
    for (const speaking of [false, true]) {
      const p = player({companionship,greetClip:"here"});
      p.app.greet();
      await settle();
      if (speaking) {
        p.played.shift().onended();
        await settle();
      }
      const current = p.played[0];
      const oldEnd = current.onended;
      assert.equal(current.key,speaking ? "voice:here" : "hello");
      p.events.compositionstart();
      p.events.beforeinput();
      p.advance(42);
      const keep = companionship === "lively" || (speaking && companionship === "daily");
      if (keep) {
        assert.equal(current.volume, p.prefs.volume*(speaking ? bank.gain.here : 1));
        await p.expect(...(speaking ? ["voice:here"] : ["hello","voice:here"]));
      } else {
        assert.ok(current.volume > 0 && current.volume < p.prefs.volume);
        p.advance(110);
        assert.ok(p.played.shift().paused);
        oldEnd();
        await p.expect();
      }
      p.app.greet();
      await p.expect(...(!speaking && !keep ? ["hello","voice:here"] : []));
    }
  }
});
test("voice rejection leaves a greeting available, quiet and absent packs do not retry every time", async () => {
  const p=player({greetClip:"welcome"});
  p.reject.add("voice:welcome");
  p.app.greet();
  await settle();
  p.played.shift().onended();
  await settle();
  assert.ok(p.played.shift().paused);
  assert.match(p.app.quietReason(),/播放失败/);
  assert.equal(p.jobs.size,0);
  p.reject.clear();
  p.app.greet();
  await p.expect("hello","voice:welcome");
  for (const v of [[],voices]) {
    const q=player({voice:v.length===0},v);
    q.app.greet();
    await q.expect("hello");
    q.app.greet();
    await q.expect();
  }
});
test("page motion count follows style and intensity independently from the chime rhythm", () => {
  const {pagePetals} = runInNewContext(asset("album/rhythm.js") + "\nElyRhythm");
  for (const [style, light, full] of [["daily",2,3], ["lively",3,5], ["gentle",1,1]]) {
    assert.deepEqual([0,1,2,3].map(motion => pagePetals(style, motion)), [0,light,full,0]);
  }
});
test("four arrivals at 499, 500 and 501 ms follow the same rhythm in both surfaces", async () => {
  for (const gap of [499,500,501]) {
    for (const [companionship, key] of [["daily","page"],["lively","pageLive"],["gentle","pageSoft"]]) {
      const p=player({companionship});
      for (let i=0;i<4;i++) {
        p.app.arrive();
        if (companionship==="gentle") assert.equal(p.played.length,0);
        p.advance(gap);
        const yes = gap > 500 || companionship === "lively" || (companionship==="daily" && !i);
        await p.expect(...(yes?[key]:[]));
      }
      p.advance(501);
      await p.expect(...(gap<=500 && companionship==="gentle"?[key]:[]));
      assert.equal(p.flowers.length,4);
      assert.ok(p.flowers.every(([event,animated])=>event==="page" && !animated));
    }
  }
});
test("stale tails are discarded on input, manual audition, mute, pause, blur or teardown", async () => {
  for (const target of ["beforeinput","blur","manual","mute","pause","focus","style","destroy"]) {
    const p=player({companionship:"gentle"});
    p.app.arrive();
    p.advance(200);
    if (p.events[target]) p.events[target]();
    else if (target==="manual") { p.app.playVoice(1); await p.expect("voice:finish"); }
    else if (target==="destroy") p.app.destroy();
    else {
      if(target==="mute")p.prefs.effects=false;
      if(target==="pause")p.prefs.companionPaused=true;
      if(target==="focus")p.power.elyFocus="1";
      if(target==="style")p.prefs.companionship="daily";
      p.app.update();
    }
    p.advance(800);
    assert.equal(p.jobs.size,0);
    await p.expect();
  }
});
test("lively keeps one unplayed chime ready, then frees it on blur, style change, mute and removal", async () => {
  const p=player({companionship:"lively"});
  const chimes=()=>p.players.filter(a=>a.key==="pageLive"&&!a.released);
  for(let i=0;i<12;i++)p.app.update();
  const [spare]=chimes();
  assert.equal(chimes().length,1);
  await p.expect();
  p.app.arrive();
  assert.equal(p.played[0],spare);
  assert.equal(chimes().length,2);
  await p.expect("pageLive");
  assert.equal(chimes().length,1);
  p.events.blur();
  assert.equal(chimes().length,0);
  for(const [option,value] of [["effects",false],["volume",0],["companionPaused",true],["companionship","gentle"]]){
    p.app.update();
    assert.equal(chimes().length,1);
    const old=p.prefs[option];
    p.prefs[option]=value;
    p.app.update();
    assert.equal(chimes().length,0);
    p.prefs[option]=old;
  }
  p.app.update();
  assert.equal(chimes().length,1);
  p.app.destroy();
  assert.equal(chimes().length,0);
  await p.expect();
});

test("page feedback shares space with speech, respects work alerts and never steals a manual preview", async () => {
  const p = player({companionship:"lively",effects:false,greetClip:"here"});
  p.app.greet(); await settle();
  const voice=p.played.shift();
  p.prefs.effects=true;
  p.power.dreamPerformance="active";
  p.app.arrive();
  assert.ok(p.played[0].volume < p.prefs.volume);
  assert.ok(!voice.paused);
  await p.expect("pageLive");
  voice.onended();
  p.app.playVoice(1);
  p.app.arrive();
  await p.expect("voice:finish");
  p.app.arrive(); const accent=p.played.shift();
  const ringing=p.app.attention();
  assert.ok(accent.paused);
  p.events.beforeinput();
  p.app.arrive();
  await p.expect("attention");
  await ringing;
  p.prefs.companionPaused=true;p.app.update();
  p.app.arrive();p.app.greet();p.app.keepCompany();
  await p.expect();
  const second=p.app.attention();
  await p.expect("attention");await second;
  p.app.done();await p.expect("done","voice:giggle");
});
test("concurrent page tails stay bounded, tear down on blur and are not scheduled in background", async () => {
  const p=player({companionship:"lively"});
  for(let i=0;i<12;i++){p.app.arrive();p.advance(30);}
  assert.equal(p.played.length,12);
  assert.equal(p.played.filter(a=>!a.paused).length,2);
  p.events.blur();
  assert.ok(p.played.every(a=>a.paused));
  p.played.length=0;
  for (const power of ["idle","background"]) {
    p.power.dreamPower=power;
    p.app.arrive();p.app.keepCompany();
    await p.expect();
  }
});
test("daily slots and a sustained absence are shared without storing route or content",async()=>{
  const data=new Map();
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const daily=player({greetClip:"here"},voices,bank,null,storage);
  daily.app.greet();await daily.expect("hello","voice:here");
  assert.equal(data.size,1);
  assert.match([...data.values()][0],/^\d{13}$/);
  const other=player({greetClip:"here"},voices,bank,null,storage);
  other.app.greet();await other.expect();
  other.advance(6*3600000);
  other.app.greet();await other.expect("hello","voice:here");
  other.advance(6*3600000);
  other.app.greet();await other.expect("hello","voice:here");
  const p=player({companionship:"lively",greetClip:"here"});
  p.app.greet();await p.expect("hello","voice:here");
  p.events.blur();p.advance(16000);p.app.revisit(()=>true);await p.expect();
  p.advance(20*60000);p.app.revisit(()=>true);await p.expect();
  p.events.blur();p.advance(6*60000);p.app.revisit(()=>false);await p.expect();
  p.events.blur();p.advance(6*60000);p.app.revisit(()=>true);await p.expect("hello","voice:here");
});
test("an unsaid line is withdrawn on route change or style change, without disabling the next greeting",async()=>{
  for (const change of ["route","style","pause"]) {
    const p=player({companionship:"lively",greetClip:"here"});
    p.app.greet();await settle();
    const cue=p.played.shift(),end=cue.onended;
    if(change==="route"){p.app.arrive();await p.expect("pageLive");}
    if(change==="style"){p.prefs.companionship="daily";p.app.update();}
    if(change==="pause"){p.prefs.companionPaused=true;p.app.update();}
    assert.ok(cue.paused);
    end();await p.expect();
    p.prefs.companionPaused=false;p.app.update();
    p.app.greet();await p.expect("hello","voice:here");
  }
});

test("a trusted first tap can unlock a blocked greeting only in a visible home editor", async()=>{
  const main = {dataset:{elysiaSurface:"home"}};
  let shown = false;
  const editor = {closest:()=>main, checkVisibility:()=>shown};
  const tap = {target:{closest:()=>editor}, isTrusted:true};
  for (const retryBlocked of [true,false]) {
    const p=player({companionship:"lively",greetClip:"miss"});
    p.denied.add("hello");
    p.app.greet();
    await settle();
    assert.ok(p.played.shift().paused);
    assert.match(p.app.quietReason(),/输入框/);
    shown=false;
    p.events.pointerdown(tap);
    shown=true;
    p.events.pointerdown({...tap,isTrusted:false});
    p.events.keydown({...tap,key:"Escape"});
    p.events.keydown({...tap,key:"v",metaKey:true});
    p.events.pointerdown({target:{closest:()=>null},isTrusted:true});
    await p.expect();
    if(!retryBlocked)p.denied.clear();
    p.events.pointerdown(tap);
    p.events.compositionstart();
    if(retryBlocked) {
      await settle();
      assert.ok(p.played.shift().paused);
      assert.match(p.app.quietReason(),/失败/);
      p.events.pointerdown(tap);
      await p.expect();
      p.denied.clear();
      p.app.arrive();
      await p.expect("pageLive");
      p.app.greet();
    }
    await p.expect("hello","voice:miss");
    p.app.greet();
    await p.expect();
  }
});

test("a muted voice cannot spend a greeting, and the page accent ducks under its lead-in",async()=>{
  const p=player({companionship:"lively",volume:0,greetClip:"here"});
  p.app.greet();
  await p.expect();
  p.prefs.volume=0.72;
  p.app.arrive();
  const page=p.played.shift();
  p.app.greet();
  assert.equal(page.volume,p.prefs.volume*0.42);
  page.onended();
  await p.expect("hello","voice:here");
});

test("a mastered daily greeting follows local time while manual, short and custom clips win",async()=>{
  const profile={...bank, captions:bank.studioCaptions};
  const p=player({companionship:"daily",effects:false},voices,profile);
  for (const [hours,id] of [[0,"day"],[6,"here"],[6,"rest"],[31,"morning"]]) {
    p.advance(hours*3600000);
    p.app.greet(); await p.expect("voice:"+id);
    p.app.greet(); await p.expect();
  }
  const manual=player({greetClip:"ears"},voices,profile);
  manual.app.greet(); await manual.expect("hello","voice:ears");
  const short=player({style:1,effects:false},voices,profile);
  short.app.greet();
  assert.ok(bank.briefGreeting.includes(short.played[0].key.slice(6)));
  const custom=player({},voices,profile);
  custom.urls.add("custom0");custom.app.greet();
  await custom.expect("hello","custom0");
});

test("a waiting line never takes over an import, explicit clip or other companion style",async()=>{
  for (const preferences of [{companionship:"gentle"},{companionship:"daily"},{greetClip:"rely"},
      {voice:false},{greet:false},{volume:0},{}]) {
    const p=player({companionship:"lively",...preferences});
    if(!Object.keys(preferences).length)p.urls.add("custom0");
    p.app.keepCompany();
    await p.expect();
    assert.deepEqual(p.flowers,[["note",false,"waiting"]]);
  }
});

test("the flower menu distinguishes motion settings, system reduction and a heavy thread",async()=>{
  const p=player({motion:2})
  assert.equal(p.app.motionStatus(),"")
  p.power.dreamPerformance="active"
  assert.match(p.app.motionStatus(),/长文.*声音设置不变/)
  p.power.reducedMotion="true"
  assert.match(p.app.motionStatus(),/减少动态效果/)
  p.app.arrive()
  await p.expect("page")
  p.power.reducedMotion="false"
  p.prefs.motion=0
  assert.match(p.app.motionStatus(),/静谧/)
  p.prefs.motion=1
  p.power.dreamPerformance="full"
  p.prefs.petals=false
  assert.match(p.app.motionStatus(),/问候落瓣已关/)
  p.prefs.companionPaused=true
  assert.equal(p.app.motionStatus(),"")
  assert.match(p.app.status(),/已暂停/)
})

test("a blocked welcome never tells a user to tap an unrelated conversation",async()=>{
  for(const after of ["navigation","blur"]){
    const p=player({companionship:"lively"})
    p.denied.add("hello")
    p.app.greet()
    await settle()
    assert.ok(p.played.shift().paused)
    assert.match(p.app.quietReason(),/输入框/)
    if(after==="navigation"){p.app.arrive();await p.expect("pageLive")}
    else p.events.blur()
    assert.doesNotMatch(p.app.quietReason(),/输入框/)
    assert.match(p.app.quietReason(),/回到首页/)
    p.denied.clear()
    p.app.greet()
    await settle()
    assert.equal(p.played[0].key,"hello")
    p.app.hush()
  }
})

test("reading leaves a silent flower even in long mode and respects busy, pause, focus and idle", async()=>{
  for(const companionship of ["daily","lively","gentle"]){
    const p=player({companionship,motion:2});
    p.power.dreamPerformance="active";
    assert.equal(p.app.readingNote(),true);
    assert.deepEqual(p.flowers,[["note",false]]);
    await p.expect();
    p.app.playChime("done");
    assert.equal(p.app.readingNote(),false);
    await p.expect("done");
    p.prefs.companionPaused=true;
    assert.equal(p.app.readingNote(),false);
    p.prefs.companionPaused=false;
    p.power.elyFocus="1";
    assert.equal(p.app.readingNote(),false);
    delete p.power.elyFocus;
    p.power.dreamPower="idle";
    assert.equal(p.app.readingNote(),false);
    assert.equal(p.flowers.length,1);
    await p.expect();
  }
});
