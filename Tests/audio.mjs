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
const source = asset("elysia-companion.js");
const effects = ["hello", "mark", "done", "paper", "close", "wax", "star"];

// Use the renderer's real selection, gating and playback code. The test owns
// the clock and fires ended explicitly, independently of play() resolving.
function player(options = {}, installed = voices, profile = bank) {
  const prefs = { ...defaults, voice:true, reward:false, motion:0, ...options };
  const urls = new Set([...effects, ...installed.map(id => "voice:" + id)]);
  const root = { dataset:{ dreamPower:"active" }, hasAttribute:() => true };
  const main = { checkVisibility:() => true, clientWidth:800, clientHeight:600 };
  const events = {}, played = [], errors = [], reject = new Set();
  let now = new Date(2026, 11, 13, 12).getTime();
  class Clock extends Date {
    constructor() { super(now); }
    static now() { return now; }
  }
  class Audio {
    constructor(key) { this.key = key; }
    async play() {
      played.push(this);
      if (reject.has(this.key)) throw new Error("Playback rejected");
    }
    pause() { this.paused = true; }
    removeAttribute() {}
    load() {}
  }
  const create = runInNewContext(source + "\ncreateElyCompanion", {
    Audio, Date:Clock, window:{}, clearTimeout, console:{ warn:(...args) => errors.push(args) },
    document:{ hasFocus:() => true, querySelectorAll:() => [main] },
    matchMedia:() => ({ matches:false }), ResizeObserver:class { disconnect() {} }
  }, { filename:"elysia-companion.js" });
  const app = create({
    prefs, bank:profile, root, url:key => urls.has(key) ? key : null,
    listen:(_, event, fn) => events[event] = fn, setGreeting() {}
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
  return { app, prefs, urls, events, played, errors, reject, expect, power:root.dataset, advance:ms => now += ms };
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
