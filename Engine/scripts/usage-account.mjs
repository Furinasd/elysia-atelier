// Only the workshop calls the signed, bundled Codex app-server. No credentials,
// account profile, workspace list, conversation, or user-supplied RPC method.
import { execFile, spawn } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { promisify } from "node:util";
import path from "node:path";
import { homedir } from "node:os";

const run = promisify(execFile);
const fence = randomBytes(32);
const isCount = v => Number.isSafeInteger(v) && v >= 0;
const cliRule = 'anchor apple generic and certificate leaf[subject.OU] = "2DC432GLL2" and identifier "codex"';
const dayFormat = new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Shanghai"});
export const usageDay = ms => dayFormat.format(ms);

export function accountDay(buckets, date) {
  if (!Array.isArray(buckets)) return null;
  let count = null;
  for (const item of buckets) {
    if (item?.startDate !== date) continue;
    if (!isCount(item.tokens) || (count !== null && count !== item.tokens)) return null;
    count = item.tokens;
  }
  return count;
}

export function accountWindows(value) {
  const sources = Object.entries(value?.rateLimitsByLimitId ?? {});
  if(value?.rateLimits) {
    const id=value.rateLimits.limitId ?? "codex";
    if(!sources.some(([k])=>k===id)) sources.push([id,value.rateLimits]);
  }
  // Labels crossing the socket are drawn from a local vocabulary. Never forward a
  // service-supplied display name, plan, identifier or account-specific banner.
  const windows = [];
  sources.sort(([a],[b]) => Number(b==="codex") - Number(a==="codex"));
  for (const [key, bucket] of sources) {
    const group = key === "codex" ? 0 : /spark/i.test(key) ? 1 : 2;
    for (const slot of ["primary","secondary"]) {
      const w = bucket?.[slot];
      if (!Number.isFinite(w?.usedPercent) || w.usedPercent < 0) continue;
      const minutes = isCount(w.windowDurationMins) && w.windowDurationMins > 0 ? w.windowDurationMins : null;
      const reset = isCount(w.resetsAt) && w.resetsAt > 0 && w.resetsAt < 8640000000000 ? w.resetsAt * 1000 : null;
      windows.push({group,minutes,remaining:Math.max(0,100-w.usedPercent),reset});
      if (windows.length >= 12) return windows;
    }
  }
  return windows;
}

export function accountSnapshot(quota, usage, now = Date.now()) {
  const id = quota?.result?.accountId;
  // A fresh random key per owner. Even this digest never leaves the workshop.
  const account = typeof id === "string" && id ? createHmac("sha256",fence).update(id).digest("hex") : null;
  const windows = accountWindows(quota?.result);
  const day = usageDay(now);
  // The two replies belong to a single short-lived authenticated CLI.
  // Discard an unbound or conflicting per-day result on a partial read.
  const owner=usage?.result?.accountId;
  const daily = account && (owner==null || owner===id) ? accountDay(usage?.result?.dailyUsageBuckets, day) : null;
  const login = [quota,usage].some(v => v?.error && /unauthoriz|log.?in|not authenticated|sign.?in|requires? .*auth|401\b/i.test(String(v.error.message)));
  return {account, windows:login ? [] : windows, day, daily:login ? null : daily, updated:now,
    status:login ? "login" : !windows.length && daily == null ? "unavailable" : "ok"};
}

export async function readOfficial(signal) {
  const cli = path.resolve(path.dirname(process.execPath),"../../codex-cli/CodexCLI.app/Contents/MacOS/codex");
  await run("/usr/bin/codesign",["--verify","--strict","-R="+cliRule,cli],{timeout:4000,signal});
  if (signal?.aborted) throw new Error("cancelled");
  const child = spawn(cli, ["app-server","--stdio"], {
    env:{HOME:homedir(),PATH:"/usr/bin:/bin:/usr/sbin:/sbin",LANG:"en_US.UTF-8"},
    cwd:"/", stdio:["pipe","pipe","ignore"]
  });
  return await new Promise((resolve,reject)=>{
    const replies = new Map();
    let buffer="", done=false;
    const stop = () => finish(true);
    const timer = setTimeout(()=>finish(false), 10000);
    function finish(abort) {
      if(done) return;
      done=true;
      clearTimeout(timer);
      signal?.removeEventListener("abort",stop);
      child.stdin.end();
      const kill = setTimeout(()=>{ if(child.exitCode===null && !child.signalCode) child.kill(); },400);
      kill.unref();
      child.once("close",()=>clearTimeout(kill));
      if(abort || !replies.has(2) && !replies.has(3)) reject(new Error("official read unavailable"));
      else resolve(accountSnapshot(replies.get(2),replies.get(3)));
      replies.clear();
      buffer="";
    }
    const send = obj => child.stdin.write(JSON.stringify(obj)+"\n");
    child.once("error",stop);
    child.once("close",()=>finish(false));
    child.stdin.once("error",stop);
    child.stdout.once("error",stop);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data",chunk=>{
      if(done) return;
      buffer+=chunk;
      if(buffer.length>2*1024*1024) return stop();
      let end;
      while(!done && (end=buffer.indexOf("\n"))!==-1) {
        let msg;
        try { msg=JSON.parse(buffer.slice(0,end)); } catch { return stop(); }
        buffer=buffer.slice(end+1);
        if(msg.method || ![1,2,3].includes(msg.id) || replies.has(msg.id)) continue;
        if(msg.id===1) {
          if(!msg.result) return stop();
          replies.set(1,true);
          send({method:"initialized",params:{}});
          send({id:2,method:"account/rateLimits/read",params:{excludeResetCreditDetails:true}});
          send({id:3,method:"account/usage/read"});
        } else if(replies.has(1)) {
          replies.set(msg.id,msg);
          if(replies.size===3) finish(false);
        }
      }
    });
    signal?.addEventListener("abort",stop,{once:true});
    send({id:1,method:"initialize",params:{clientInfo:{name:"elysia-atelier",title:"花笺",version:"6.0.0"}}});
  });
}
