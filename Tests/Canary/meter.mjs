// Only the private test runner, signed client, its helpers and the local PetalLink.
// CPU = Mach ticks converted at runtime. Energy = macOS ri_energy_nj, not battery draw.
// No PID, argument, title, user input, profile data or other application is logged.
import {spawn,execFileSync} from 'node:child_process'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const round=n=>Math.round(n*10000)/10000
const sum=(list,fn)=>list.reduce((v,n)=>v+fn(n),0)
const command=(cmd,args)=>execFileSync(cmd,args,{encoding:'utf8',timeout:7000}).trim()
export async function meter(a){
 const bin=a.base+'/Helpers/Sample'
 // GPU may use the same executable name as other helpers. Trust the
 // role exposed by this isolated browser, then check its parent in Sample.m.
 const {processInfo}=await a.browser.send('SystemInfo.getProcessInfo')
 const gpu=processInfo.find(p=>p.type.toLowerCase()==='gpu')
 assert(gpu&&Number.isInteger(gpu.id),'Missing GPU role')
 const proc=spawn(bin,[String(a.browser.child.pid),String(gpu.id)],{stdio:['pipe','pipe','inherit']})
 const lines=createInterface({input:proc.stdout})[Symbol.asyncIterator]()
 const ready=once(proc,'exit')
 let pending=Promise.resolve()
 const query=name=>{
   pending=pending.then(async()=>{
     proc.stdin.write(name+'\n')
     const line=await lines.next()
     if(line.done)throw Error('Measurement helper exited')
     const result=JSON.parse(line.value)
     if(result.blocked)throw Error('Measurement interrupted. Display locked, asleep or unavailable ('+result.blocked+')')
     return result
   })
   return pending
 }
 const close=async()=>{proc.stdin.end();const [code]=await ready;assert.equal(code,0)}
 const sample=async()=>{
   const x=await query('sample')
   for(const role of ['client','runner','renderer','gpu'])assert(x.procs.some(n=>n.role===role),'No readout for '+role)
   return x
 }
 const environment=async()=>{
   const hw=command('/usr/sbin/sysctl',['-n','machdep.cpu.brand_string','hw.memsize']).split('\n')
   const power=command('/usr/bin/pmset',['-g','batt']).split('\n')[0]
   return {chip:hw[0],ramMiB:Number(hw[1])/1048576,system:command('/usr/bin/sw_vers',['-productVersion']),
     supply:power.includes('AC Power')?'ac':power.includes('Battery Power')?'battery':'unknown',...await query('screen')}
 }
 const watch=async(label,work)=>{
   const samples=[await sample()]
   let extra,problem
   const timer=setInterval(()=>{
     if(!extra)extra=sample().then(v=>samples.push(v),e=>{problem=e}).finally(()=>{extra=null})
   },2000)
   let val
   try {val=await work()}
   finally {clearInterval(timer);await extra}
   if(problem)throw problem
   samples.push(await sample())
   await a.log('raw-'+label,samples,true)
   const metrics=reduce(samples)
   await a.log('meter',{label,...metrics})
   return val
 }
 return {query,sample,environment,watch,close}
}
export function reduce(samples){
 const first=samples[0],last=samples.at(-1)
 const stable=first.procs.filter(n=>last.procs.some(m=>m.n===n.n))
 const changed=[...new Set(samples.flatMap(s=>s.procs.filter(p=>!stable.some(k=>k.n===p.n)).map(n=>n.role)))]
 const roles={}
 const total={cpu:0,energy:0,wake:0}
 for(const n of stable){
   const end=last.procs.find(m=>m.n===n.n)
   const rec=roles[n.role]??={count:0,cpu:0,energy:0,mem:0,wake:0}
   rec.count++
   rec.mem+=end.mem
   for(const prop of Object.keys(total)){const diff=end[prop]-n[prop];rec[prop]+=diff;total[prop]+=diff}
 }
 const roundObj=obj=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,round(v)]))
 const mem=s=>sum(s.procs,n=>n.mem)
 return {s:round(last.time-first.time),stable:stable.length,changed,...roundObj(total),
   peakMiB:round(Math.max(...samples.map(mem))),endMiB:round(mem(last)),startMiB:round(mem(first)),
   maxPressure:Math.max(...samples.map(s=>s.pressure)),maxTemp:Math.max(...samples.map(s=>s.temp)),load:round(last.load),
   roles:Object.fromEntries(Object.entries(roles).map(([k,v])=>[k,roundObj(v)]))}
}
