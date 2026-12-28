import path from "node:path";
import fs from "node:fs/promises";
import { readData, save, stateRoot } from "./session-control.mjs";

const file = path.join(stateRoot, "elysia5.json");
export const defaults = Object.freeze({
  day:"wine", mode:"auto", pic:"back", homePic:"auto", dotPic:"auto", motion:1, voice:false, style:0,
  effects:true, volume:0.68, greet:true, finish:true, petals:true, reward:true, stamp:true,
  greetClip:"auto", finishClip:"auto", companionship:"daily", companionPaused:false
});
export const pictures = ["back","letter","morning","reading","heart","moon","cat"];
export const nightPictures = {back:"nocturne",letter:"billet"};
export const voices = ["welcome","finish","short","ok","morning","day","here","found","hi","mhm","praise","giggle","rely","rest","ears","miss"];
// A v2 recording has already been levelled offline. Never mix versions
// or apply the v1 per-clip attenuation to the new PCM.
export async function loadVoices(root, assets, audio) {
  for (const folder of ["voices-v2", "voices-v1"]) {
    const dir = path.join(root, folder);
    const stat = await fs.lstat(dir).catch(error => {
      if (error.code !== "ENOENT") throw error;
    });
    if (!stat) continue;
    if (!stat.isDirectory()) throw new Error("Invalid voice directory");
    const files = new Set(await fs.readdir(dir));
    const mastered = folder === "voices-v2";
    if (mastered) {
      if (!voices.every(id => files.has(id + ".wav"))) continue;
      audio.gain = Object.fromEntries(voices.map(id => [id, 1]));
      audio.captions = audio.studioCaptions;
    }
    for (const id of voices) {
      const mp3 = !mastered && id === "welcome";
      const name = id + (mp3 ? ".mp3" : ".wav");
      if (!files.has(name)) continue; // 5.1 has only four recordings.
      const data = await readData(path.join(dir, name), 2 * 1024 * 1024);
      assets["voice:" + id] = "data:audio/" + (mp3 ? "mpeg" : "wav") + ";base64," + data.toString("base64");
    }
    return;
  }
}
const clips = ["auto", ...voices];
const scenePictures = ["auto", ...pictures];
const choices = { day:["wine","blush"], mode:["auto","day","night"], pic:pictures, homePic:scenePictures, dotPic:scenePictures, motion:[0,1,2,3],
  style:[0,1], greetClip:clips, finishClip:clips, companionship:["daily","lively","gentle"] };
export const additionalArt = new Set([...pictures.slice(1),...Object.values(nightPictures)]);
export function validated(value) {
  const clean = {};
  for (const key of Object.keys(defaults)) {
    // These fields were introduced after the first release of this format.
    const optional = choices[key] === clips || choices[key] === scenePictures ||
      key === "companionship" || key === "companionPaused";
    const v = optional && value?.[key] === undefined ? defaults[key] : value?.[key];
    const valid = choices[key] ? choices[key].includes(v) :
      key === "volume" ? Number.isFinite(v) && v >= 0 && v <= 1 : typeof v === "boolean";
    if (!valid) throw new Error("工坊选项不合法 · " + key);
    clean[key] = v;
  }
  return clean;
}
export async function readSettings(still) {
  try { return validated(JSON.parse(await readData(file, 65536))); }
  catch (error) {
    if (error.code !== "ENOENT") throw error;
    return {...defaults, motion:still ? 0 : 1};
  }
}
// The binding is only a wake-up. Read the fixed schema in the verified
// top-level document. Never interpret a renderer-supplied path or command.
const signal = "__elysiaOptionsChanged";
export async function bindOptions(session, onChange) {
  if (session.elysiaBound) return;
  await session.send("Runtime.addBinding", {name:signal});
  session.on("Runtime.bindingCalled", e => {
    if (e.name !== signal || e.payload !== "changed") return;
    session.elysiaPending = true;
    onChange?.();
  });
  session.elysiaBound = true;
}
export async function receiveOptions(session) {
  session.elysiaPending = false;
  const value = await session.evaluate('window.__CODEX_DREAM_SKIN_STATE__?.desk?.takeChange()');
  if (!value) return;
  if (value === "resume" || value === "studio") return value;
  if (typeof value === "string" && value.startsWith("art:") && additionalArt.has(value.slice(4))) return value;
  if (!value.patch || typeof value.patch !== "object" || Array.isArray(value.patch) ||
      Object.keys(value.patch).some(key => !Object.hasOwn(defaults, key))) {
    throw new Error("未知的花笺设置");
  }
  // A client can hold an older copy while the album or a second window
  // changes a different field. Keep the most recent values for those keys.
  const settings = validated({...await readSettings(false), ...value.patch});
  await save(file, settings);
  return settings;
}
