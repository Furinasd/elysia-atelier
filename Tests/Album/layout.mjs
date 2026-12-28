// Offline layout and control regression for the signed album's web assets.
// No real user profile, voice recordings, API keys, server or TCP listener.
import {inspectText} from './contrast.mjs';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve,dirname} from 'node:path';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
const tests=dirname(fileURLToPath(import.meta.url));
const original=resolve(process.env.ELYSIA_ASSETS||resolve(tests,'../../Engine/assets'));
const src=resolve(original,'album');
const work=mkdtempSync(resolve(tmpdir(),'atelier-album-'));
process.on('exit',()=>rmSync(work,{recursive:true,force:true}));
const pictures=resolve(process.argv[2] || resolve(tests,'../../outputs/album-checks'));
for(const dir of ['profile','tmp'])mkdirSync(resolve(work,dir),{recursive:true});
const entry=pathToFileURL(resolve(src,'index.html')).href;
const captions=JSON.parse(readFileSync(resolve(original,'elysia-audio.json'),'utf8')).studioCaptions;
const sample={
  album:{splash:false,splashSound:false,autoLaunch:false,byTime:false,muted:false,fav:[],opened:[],secret:false},
  options:{day:'wine',mode:'day',pic:'back',homePic:'auto',dotPic:'auto',motion:0,voice:true,style:0,effects:true,volume:.68,greet:true,finish:true,
    petals:true,reward:true,stamp:true,greetClip:'auto',finishClip:'auto',companionship:'lively',companionPaused:false},
  dark:false,isElysia:true,busy:false,still:false,hasVoicePack:true,studioCaptions:captions,studioDurations:{},
  easterEggs:true,status:'已保留当前会话。点「应用并打开 Codex」确认重启后生效。',needsInvitation:false
};
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
  '--headless','--remote-debugging-pipe','--disable-background-networking','--disable-sync','--disable-breakpad',
  '--disable-component-update','--host-resolver-rules=MAP * ~NOTFOUND','--disable-default-apps','--no-first-run',
  '--no-default-browser-check','--disable-gpu','--mute-audio','--use-mock-keychain','--user-data-dir='+resolve(work,'profile'),'about:blank'
],{stdio:['ignore','ignore','pipe','pipe','pipe'],env:{...process.env,HOME:work,TMPDIR:resolve(work,'tmp')}});
let pending='',serial=0,stderr='';
const jobs=new Map(),faults=[];
chrome.stderr.on('data',buf=>{stderr=(stderr+buf).slice(-1500)});
chrome.stdio[4].setEncoding('utf8');
chrome.stdio[4].on('data',input=>{
  const parts=(pending+input).split('\0');pending=parts.pop();
  for(const part of parts){
    const event=JSON.parse(part),job=jobs.get(event.id);
    if(event.method==='Runtime.exceptionThrown')faults.push(event.params.exceptionDetails.exception?.description || event.params.exceptionDetails.text);
    if(!job)continue;
    clearTimeout(job.timeout);jobs.delete(event.id);
    if(event.error)job.reject(new Error(event.error.message));else job.resolve(event.result);
  }
});
chrome.on('exit',code=>{
  if(code!==0){
    process.exitCode=1;
    console.error('Chrome exit',code,stderr.slice(-260));
  }
  for(const job of jobs.values()){clearTimeout(job.timeout);job.reject(new Error('Chrome exited'))}
});
const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
  const id=++serial;
  const timeout=setTimeout(()=>reject(new Error('Chrome response timeout '+method+' '+stderr)),10000);
  jobs.set(id,{resolve,reject,timeout});
  chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
});
mkdirSync(pictures,{recursive:true});
const all=[],checks=[];
const issue=r=>r.overflow>1||r.missed.length||r.over.length||r.labels.length||r.scroll>0||Math.min(...r.words)<0||
  r.animations||r.clippedFrame||r.clippedPortrait||r.image[2]!=='contain'||r.image[0]<1||r.image[1]<1;
try{
  const {targetId}=await call('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const cdp=(method,params)=>call(method,params,sessionId);
  await cdp('Page.enable');await cdp('Runtime.enable');
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.testState=${JSON.stringify(sample)};
    if(location.search==='?intro'||location.search==='?reduced'){
      window.testState.needsInvitation=true;
      window.testState.options.motion=2;
      window.testState.still=location.search==='?reduced';
      window.testState.album.splash=true;
    }
    window.writes=[];
    window.webkit={messageHandlers:{atelier:{postMessage:message=>{
      window.writes.push(structuredClone(message));
      if(message.action==='ready')queueMicrotask(()=>window.receiveAtelier(structuredClone(window.testState)));
      else if(message.action==='options'||message.action==='album')Object.assign(window.testState[message.action],message.value);
    }}}};
    window.feed=(data={},opts={},prefs={})=>{
      Object.assign(window.testState,data);
      Object.assign(window.testState.options,opts);
      Object.assign(window.testState.album,prefs);
      window.receiveAtelier(structuredClone(window.testState));
    };
  `});
  const resize=(width,height)=>cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  const js=async(expression)=>{
    const {result,exceptionDetails}=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(exceptionDetails)throw Error(exceptionDetails.exception?.description||exceptionDetails.text);
    return result.value;
  };
  const click=selector=>js(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const action=id=>click('[data-act="'+id+'"]');
  const tap=async selector=>{
    const pt=await js(`(()=>{const rect=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:rect.left+rect.width/2,y:rect.top+rect.height/2}})()`);
    await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',...pt});
    for(const type of ['mousePressed','mouseReleased'])await cdp('Input.dispatchMouseEvent',{type,...pt,button:'left',clickCount:1});
  };
  const press=async(key,code,virtualCode)=>{
    for(const type of ['keyDown','keyUp'])await cdp('Input.dispatchKeyEvent',{
      type,key,code,windowsVirtualKeyCode:virtualCode,text:type==='keyDown'&&key==='Enter'?'\r':''
    });
    await sleep(40);
  };
  const measure=async(name,take=false)=>{
    const report=await js(`(async()=>{
      await document.fonts.ready;
      const panel=document.querySelector('#panel');
      const root=panel.open?panel:document.querySelector('#studio');
      await Promise.all(Array.from(root.querySelectorAll('img')).map(i=>i.decode()));
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const controls=[...root.querySelectorAll('button,input,select')];
      const missed=[],over=[],labels=[];
      for(const button of controls){
        const r=button.getBoundingClientRect();
        if(!r.width||!r.height||button.disabled)continue;
        const x=r.x+r.width*.5,y=r.y+r.height*.5;
        const key=button.dataset.act || button.dataset.companion || button.dataset.sfx || button.dataset.audio || button.textContent.trim().slice(0,15);
        if(button.tagName==='BUTTON'){
          // Measure text, not overflowing decorative diamonds on selected controls.
          const walker=document.createTreeWalker(button,NodeFilter.SHOW_TEXT);
          const range=document.createRange();
          while(walker.nextNode()){
            if(!walker.currentNode.textContent.trim())continue;
            range.selectNodeContents(walker.currentNode);
            const box=range.getBoundingClientRect();
            if(box.width&&box.height&&(box.bottom>r.bottom+3||box.top<r.top-3||box.left<r.left-3||box.right>r.right+3))labels.push(key);
          }
        }
        if(x<0||x>innerWidth||y<0||y>innerHeight){over.push(key);continue}
        if(!button.contains(document.elementFromPoint(x,y)))missed.push(key);
      }
      const words=document.querySelector('#words').getBoundingClientRect(),stage=document.querySelector('main').getBoundingClientRect();
      const image=document.querySelector('.plate:last-child .picture img');
      const rect=image.getBoundingClientRect();
      // The crown and double border intentionally extend beyond the picture.
      // A scrollable plate looks correct in a size-only check but crops both.
      const plate=image.closest('.plate'), art=getComputedStyle(plate);
      const crown=plate.querySelector('.crown').getBoundingClientRect();
      const clippedFrame=art.overflow!=='visible'||crown.top<stage.top-1||rect.bottom+7>stage.bottom+1;
      // The artwork behind a modal can fit perfectly while the invitation
      // itself clips the flowers and the ribbon at the corners of the print.
      let clippedPortrait=false;
      if(panel.matches('.companion[open]')){
        const print=panel.querySelector('.miniature img'),style=getComputedStyle(print);
        const p=print.getBoundingClientRect(),mat=print.closest('.portraitNote').getBoundingClientRect();
        const signature=panel.querySelector('.imprint').getBoundingClientRect();
        clippedPortrait=!p.width||!p.height||style.objectFit!=='contain'||style.borderRadius!=='0px'||
          style.clipPath!=='none'||style.maskImage!=='none'||Math.abs(p.width-p.height*print.naturalWidth/print.naturalHeight)>1||
          Math.min(p.left-mat.left,mat.right-p.right,p.top-mat.top,signature.top-p.bottom)<5||
          [p.left+1,p.right-1].some(x=>[p.top+1,p.bottom-1].some(y=>document.elementFromPoint(x,y)!==print));
      }
      return {width:innerWidth,height:innerHeight,surface:panel.open?panel.className:'album',missed,over,labels,clippedFrame,clippedPortrait,
        overflow:Math.max(document.documentElement.scrollWidth-innerWidth,root.scrollWidth-root.clientWidth),
        scroll:root.scrollHeight-root.clientHeight,
        words:[Math.round(words.top-stage.top),Math.round(stage.bottom-words.bottom)],
        image:[Math.round(rect.width),Math.round(rect.height),getComputedStyle(image).objectFit],
        animations:document.getAnimations().filter(a=>a.playState==='running').length};
    })()`);
    all.push({name,...report});
    if(issue(report))console.log(name,JSON.stringify(report));
    if(take)writeFileSync(resolve(pictures,name+'.png'),Buffer.from((await cdp('Page.captureScreenshot',{format:'png'})).data,'base64'));
  };
  await resize(1152,762);
  for(const name of ['intro','reduced']){
    await cdp('Page.navigate',{url:entry+'?'+name});await sleep(340);
    if(name==='intro'){
      assert.equal(await js("window.writes.some(x=>x.action==='opened')"),false);
      await action('skip');
    }
    assert.equal(await js("document.querySelector('#panel').open && !!document.querySelector('.invitation')"),true);
    assert.equal(await js("window.writes.filter(x=>x.action==='opened').length"),1);
    assert.equal(await js("window.writes.filter(x=>x.action==='chooseCompanion').length"),0);
    checks.push(name+' does not skip invitation');
  }
  await cdp('Page.navigate',{url:entry});await sleep(210);
  assert.equal(await js('typeof window.receiveAtelier'),'function');
  assert.equal(await js("window.writes.filter(x=>x.action==='opened').length"),1);
  checks.push(...await js(readFileSync(resolve(tests,'behavior.js'),'utf8')));
  await cdp('Page.reload');await sleep(230);
  await measure('album-day',true);
  await tap('[data-act=companion]');await tap('[data-companion=gentle]');
  assert.equal(await js("document.querySelector('[data-companion=gentle]').getAttribute('aria-pressed')"),'true');
  await tap('[data-act=rehearse]');await tap('#panel [data-act=close]');
  assert.equal(await js("window.writes.filter(x=>x.action==='options'||x.action==='album'||x.action==='chooseCompanion').length"),0);
  checks.push('trusted pointer selection, stop and dismissal leave preferences unchanged');
  await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:0,y:0});
  await js("feed({needsInvitation:true,hasVoicePack:false,studioCaptions:null},{voice:false})");
  await measure('first-day',true);
  await press('Tab','Tab',9);
  assert.equal(await js("document.activeElement.dataset.companion"),'daily');
  await press('ArrowLeft','ArrowLeft',37);
  assert.equal(await js("document.activeElement.dataset.companion"),'gentle');
  assert.equal(await js("document.querySelector('[data-act=chooseCompanion]').disabled"),true);
  await press('Enter','Enter',13);
  assert.equal(await js("document.activeElement.getAttribute('aria-pressed')"),'true');
  await press('Escape','Escape',27);
  assert.equal(await js("document.querySelector('#panel').open"),true);
  assert.equal(await js("window.writes.some(x=>['chooseCompanion','apply','options'].includes(x.action))"),false);
  checks.push('keyboard navigation, wrap, Enter to preview and Escape to stop keep choice pending');
  await tap('[data-companion=lively]');await measure('first-live',true);
  assert.equal(await js("document.querySelector('[data-companion=lively]').getAttribute('aria-pressed')"),'true');
  await action('rehearse');await action('chooseCompanion');
  assert.equal(await js('window.writes.at(-1).action'),'chooseCompanion');
  await js("feed({needsInvitation:false,hasVoicePack:true,studioCaptions:"+JSON.stringify(captions)+"},{voice:true,mode:'night',pic:'letter'})");
  await measure('album-night',true);
  await tap('[data-act=companion]');
  await press('Escape','Escape',27);
  assert.equal(await js("document.activeElement.dataset.act"),'companion');
  assert.equal(await js("document.querySelector('#panel').open"),false);
  checks.push('Escape returns to the original control after preview');
  await action('companion');await measure('companion-night',true);
  await click('[data-companion=gentle]');await click('[data-trial="3"]');await sleep(1700);
  await measure('gentle-night',true);
  await click('#panel [data-act=close]');
  // Exercise the complete preview on the narrow page. Marks mirror the
  // actual cue sequence in the local fixture, including the delayed last one.
  await resize(820,620);
  await js('feed({needsInvitation:true},{motion:0,voice:false})');
  const anchor=()=>js(`['.miniature img','.moods','.sign'].map(s=>document.querySelector(s).getBoundingClientRect().top)`);
  await measure('compact-first',true);
  const baseline=await anchor();
  for(const [id,positions] of [['daily',[0]],['lively',[0,1,2,3]],['gentle',[3]]]){
    await js('window.writes.length=0');
    await tap('[data-companion='+id+']');
    await tap('[data-trial="2"]');
    await measure('compact-wait-'+id);
    assert.deepEqual(await anchor(),baseline,'waiting caption moved the print or controls');
    const start=await js('window.writes.length');
    await tap('[data-trial="3"]');await sleep(1800);
    const result=await js(`({
      marks:[...document.querySelectorAll('.route span')].flatMap((point,i)=>
        point.querySelector('.crystal').checkVisibility({checkVisibilityCSS:true})?[i]:[]),
      sounds:window.writes.slice(${start}).filter(x=>x.action==='play').map(x=>x.id),
      edits:window.writes.filter(x=>['options','album','chooseCompanion','apply'].includes(x.action))
    })`);
    const sound={daily:'page',lively:'pageLive',gentle:'pageSoft'}[id];
    assert.deepEqual(result,{marks:positions,sounds:positions.map(()=>sound),edits:[]});
    assert.deepEqual(await anchor(),baseline,'page cues moved the print or controls');
    await measure('compact-route-'+id,true);
    checks.push(id+' shows the correct four-page rhythm without moving the confirmation or writing settings');
  }
  await js('feed({needsInvitation:false},{voice:true})');
  await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:0,y:0});
  for(const [width,height] of [[820,620],[1152,762],[1440,900],[950,650],[1061,682],[1280,720],[1450,620],[820,840],[1920,1080],[960,570]]){
    const prefix=width+'x'+height+'-';
    await resize(width,height);
    const take=(width===820&&height===620)||width===1152;
    for(const [pic,mode] of [['morning','day'],['letter','day'],['reading','night'],['back','day'],['back','night'],['letter','night'],['heart','day'],['moon','day'],['cat','night'],
      ['morning','night'],['reading','day'],['heart','night'],['moon','night'],['cat','day']]){
      await js(`feed({},{pic:'${pic}',mode:'${mode}'})`);
      await measure(prefix+pic+'-'+mode,take&&['morning','letter','back','cat'].includes(pic));
    }
    for(const id of ['companion','sounds','settings','collection','letter']){
      await action(id);await measure(prefix+id,take);
      await click('#panel [data-act=close]');
    }
    await js("feed({hasVoicePack:false,studioCaptions:null})");
    await action('sounds');await measure(prefix+'no-pack',take);await click('#panel [data-act=close]');
    await js("feed({hasVoicePack:true,studioCaptions:"+JSON.stringify(captions)+"})");
  }
  await js("feed({},{motion:2,mode:'day',pic:'letter'})");
  await sleep(2120);await measure('after-motion',true);
  await action('companion');await click('[data-companion=lively]');
  await sleep(800);await js('window.stopAtelier()');await sleep(150);
  await measure('stopped',true);
  const contrast=[];
  await cdp('Page.navigate',{url:entry+'?text'});
  await sleep(320);
  for(const [width,height] of [[820,620],[1152,762]]){
    await resize(width,height);
    for(const tone of ['wine','blush','night']){
      const mode=tone==='night'?'night':'day',day=tone==='night'?'wine':tone;
      const opts=JSON.stringify({pic:'letter',day,mode,motion:0,voice:false});
      const audit=async name=>{
        await sleep(300);
        contrast.push(await inspectText(js,cdp,width+'-'+tone+'-'+name));
      };
      await js('feed({needsInvitation:true},'+opts+')');
      await audit('first');
      await js('feed({needsInvitation:false},'+opts+')');
      await audit('album');
      for(const id of ['companion','sounds','settings','collection','letter']){
        await action(id);await audit(id);
        if(id==='companion'){
          for(const style of ['daily','gentle']){
            await click('[data-companion='+style+']');await action('rehearse');
            await audit('companion-'+style);
          }
        }
        await click('#panel [data-act=close]');
      }
    }
  }
  console.log('Sampled',contrast.reduce((n,t)=>n+t.count,0),'text runs on',contrast.length,'surfaces.');
  const hashes=Object.fromEntries(['album.js','index.html','style.css','rhythm.js','icons.js','seal.js'].map(file=>[file,
    createHash('sha256').update(readFileSync(resolve(src,file))).digest('hex')]));
  writeFileSync(resolve(pictures,'measurements.json'),JSON.stringify({
    environment:'Headless Chrome, local fixture, simulated native messages, no audio output',hashes,faults,checks,all,contrast
  },null,2));
  assert.deepEqual(faults,[]);
  assert.deepEqual(all.filter(issue),[]);
  console.log('Passed',checks.length,'isolated message, keyboard and state checks.');
  console.log('Measured',all.length,'layouts; headless Chrome only.');
  await call('Target.closeTarget',{targetId});
}finally{
  await call('Browser.close').catch(error=>console.error(error.message));
}
