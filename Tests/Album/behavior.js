// Runs only in the isolated offline layout harness, after the normal page
// has finished loading. The fixture records outgoing messages, never sound.
(() => {
  const base=structuredClone(window.testState), originalTimers=[window.setTimeout,window.clearTimeout];
  const rows=[], pending=new Map();
  let now=100000,serial=0;
  function expect(ok,reason) {
    if(!ok)throw Error(reason+' '+JSON.stringify(writes.slice(-8)));
  }
  const q=selector=>document.querySelector(selector);
  const click=selector=>{
    const target=q(selector);
    expect(target&&!target.disabled,'unavailable control '+selector);
    target.click();
  };
  const act=id=>click('#panel [data-act="'+id+'"]');
  const open=id=>click('#studio [data-act="'+id+'"]');
  const choose=id=>click('[data-companion="'+id+'"]');
  const step=id=>click('[data-trial="'+id+'"]');
  const events=key=>window.writes.filter(event=>event.action===key);
  const sounds=()=>events('play').map(e=>e.id);
  const clear=()=>{window.writes.length=0};
  const reset=(changes={},values={},prefs={})=>{
    const state=structuredClone(base);
    Object.assign(state,{needsInvitation:false,hasVoicePack:true,still:false,busy:false},changes);
    Object.assign(state.options,{motion:0,companionship:'daily',companionPaused:false,voice:true,greet:true,greetClip:'ears',effects:true,volume:.68,style:0},values);
    Object.assign(state.album,{muted:false,splash:false},prefs);
    window.testState=state;
    window.receiveAtelier(structuredClone(state));
    clear();
  };
  const advance=delta=>{
    const until=now+delta;
    for(;;){
      const next=[...pending.values()].sort((a,b)=>a.t-b.t||a.id-b.id)[0];
      if(!next||next.t>until)break;
      now=next.t;pending.delete(next.id);next.callback();
    }
    now=until;
  };
  const noEdits=()=>{
    expect(!events('options').length&&!events('album').length&&!events('chooseCompanion').length,'preview edited state');
  };
  const mark=name=>{expect(!pending.size,'timer leaked in '+name);rows.push(name);clear()};
  try{
    window.stopAtelier();
    window.setTimeout=(callback,ms=0)=>{const id=++serial;pending.set(id,{t:now+ms,id,callback});return id};
    window.clearTimeout=id=>pending.delete(id);
    Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
    reset({needsInvitation:true,hasVoicePack:false,studioCaptions:null},{voice:false});
    expect(q('#panel').open&&q('[data-act=chooseCompanion]').disabled,'first contact must wait');
    q('#panel').dispatchEvent(new Event('cancel',{cancelable:true}));
    expect(q('#panel').open,'escape dismissed invitation');
    choose('lively');advance(200);act('rehearse');advance(10000);
    expect(sounds().join()==='hello','stop left a queued sound');
    noEdits();mark('first use, no pack, stop');
    act('voices');
    feed({busy:true,status:'[Canary] 开始下载'});
    feed({busy:false,status:'[Canary] 离线，获取原声失败'});
    expect(q('.audibility small').textContent.includes('离线'),'offline result hidden');
    expect(!q('[data-act=chooseCompanion]').disabled,'offline choice blocked');
    noEdits();mark('offline install failure leaves text and choice available');
    act('voices');expect(events('voices').length===1,'download message missing');
    feed({busy:true,status:'正在准备'});expect(q('[data-act=skipChoice]').disabled,'busy invitation should wait');
    feed({busy:false,hasVoicePack:true,studioCaptions:base.studioCaptions});
    expect(q('[data-companion=lively]').getAttribute('aria-pressed')==='true','download reset local preview');
    choose('lively');advance(10000);
    expect(sounds().join()==='hello,pageLive,pageLive,pageLive,pageLive','download changed auto voice');
    noEdits();mark('voice download does not opt in');
    expect(!q('[data-act=sampleLine]').hidden,'direct listening not offered');
    act('sampleLine');
    expect(sounds().join()==='ears'&&q('[data-act=sampleLine]').getAttribute('aria-pressed')==='true','manual sample not played');
    act('sampleLine');advance(3000);
    expect(events('stop').length===1&&q('[data-act=sampleLine]').getAttribute('aria-pressed')==='false','manual stop');
    act('sampleLine');advance(3000);
    expect(sounds().join()==='ears,ears'&&q('[data-act=sampleLine]').getAttribute('aria-pressed')==='false','manual replay');
    noEdits();mark('first visit can hear one chosen recording without enabling automatic voice');
    act('skipChoice');q('[data-act=skipChoice]').click();
    expect(events('chooseCompanion').length===1&&events('chooseCompanion')[0].id==='skip','skip not gated');
    feed({needsInvitation:true,status:'[Canary] 写入失败'});
    expect(q('#panel').open&&q('.audibility').textContent.includes('写入失败'),'missing failed-save feedback');
    choose('daily');act('chooseCompanion');
    expect(events('chooseCompanion').at(-1).id==='daily','retry unavailable');
    feed({needsInvitation:false});
    expect(!q('#panel').open,'successful confirmation did not close');
    mark('skip, deduplication, failed-save retry, confirmation');
    for(const id of ['daily','lively','gentle']){
      for(const early of [true,false]){
        reset();open('companion');choose(id);
        if(early){clear();step(1)}
        advance(10000);
        const list=sounds(),pages=list.filter(key=>key.startsWith('page'));
        const pageKey={daily:'page',lively:'pageLive',gentle:'pageSoft'}[id];
        expect(list[0]==='hello','intro');
        expect(list.includes('ears')===(!early||id==='lively'),'typing interrupted incorrectly');
        expect(!list.includes('here'),'manual greeting overwritten by a waiting line');
        expect(pages.length===(id==='lively'?4:1)&&pages.every(key=>key===pageKey),'page rhythm');
        expect(events('stop').some(e=>e.fade)===(id==='gentle'||early&&id==='daily'),'smooth stop');
        expect(!document.getAnimations().length,'motion on a still page');
        noEdits();act('close');noEdits();
        mark(id+(early?' · cue':' · voice'));
      }
    }
    reset({},{effects:false});open('companion');choose('daily');clear();step(1);
    expect(sounds().join()==='ears','disabled cue delayed voice');
    advance(220);expect(!events('stop').some(e=>e.fade),'daily interrupted started voice');
    act('close');mark('without cue, daily starts immediately and finishes');
    reset();open('companion');choose('lively');clear();step(3);
    advance(0);expect(sounds().length===1,'missing first page');
    advance(340);expect(sounds().length===2,'missing second page');
    advance(680);expect(sounds().length===4,'missing later pages');
    choose('gentle');clear();step(3);advance(1520);
    expect(sounds().length===0,'settling ended early');
    advance(1);expect(sounds().join()==='pageSoft','settling did not ring');
    act('close');noEdits();mark('four arrivals, 500/501 ms boundary');
    for(const cancel of ['stop','close','blur','power','muted','pause','newStyle']){
      reset();open('companion');choose('gentle');step(3);advance(1260);clear();
      if(cancel==='stop')act('rehearse');
      if(cancel==='close')act('close');
      if(cancel==='blur')window.dispatchEvent(new Event('blur'));
      if(cancel==='power')window.stopAtelier();
      if(cancel==='muted')feed({},{},{muted:true});
      if(cancel==='pause')feed({},{companionPaused:true});
      if(cancel==='newStyle'){choose('daily');act('rehearse');clear()}
      advance(8000);
      expect(sounds().length===0,'late chime after '+cancel);
      if(q('#panel').open)act('close');
      noEdits();mark('tail cancelled by '+cancel);
    }
    for(const [name,options,album,data,expected] of [
      ['muted',{},{muted:true},{},''],
      ['zero',{volume:0},{},{},''],
      ['paused',{companionPaused:true},{},{},''],
      ['focus',{motion:3},{},{},''],
      ['effects disabled',{effects:false},{},{},'ears'],
      ['greeting disabled',{greet:false},{},{},'hello,pageLive,pageLive,pageLive,pageLive'],
      ['no pack',{},{},{hasVoicePack:false,studioCaptions:null},'hello,pageLive,pageLive,pageLive,pageLive'],
      ['brief',{style:1,greetClip:'auto'},{},{},'hello,hi,mhm,pageLive,pageLive,pageLive,pageLive'],
      ['automatic waiting',{greetClip:'auto'},{},{},'hello,miss,here,pageLive,pageLive,pageLive,pageLive'],
      ['system reduced motion',{motion:2},{},{still:true},'hello,ears,pageLive,pageLive,pageLive,pageLive']
    ]){
      reset(data,options,album);open('companion');choose('lively');advance(10000);
      expect(sounds().join()===expected,'preferences '+name);
      expect(!document.getAnimations().length,'animations in reduced mode');
      noEdits();act('close');mark('respects '+name);
    }
    reset();open('companion');choose('lively');
    feed({},{volume:0,voice:false,mode:'night',style:1,pic:'heart'});
    expect(q('[data-companion=lively]').getAttribute('aria-pressed')==='true','external settings reset selection');
    noEdits();act('chooseCompanion');
    expect(JSON.stringify(events('options'))==='[{"action":"options","value":{"companionship":"lively"}}]','stale fields overwritten');
    expect(!events('apply').length,'unexpected automatic apply');
    mark('external mute preserved, only a draft delta');
    reset();open('companion');click('[data-pause-companion]');noEdits();act('close');noEdits();
    open('companion');click('[data-pause-companion]');act('chooseCompanion');
    expect(JSON.stringify(events('options')[0].value)==='{"companionPaused":true}','pause altered another setting');
    mark('pause stays local until confirmed');
    reset();open('collection');click('[data-choice="3n"]');open('fav');open('full');act('save');
    expect(events('save')[0].id==='nocturne'&&window.testState.album.fav.includes('nocturne'),'night variant lost');
    act('close');open('variant');open('full');act('save');
    expect(events('save').at(-1).id==='back','day variant lost');
    act('close');open('sounds');
    expect(document.querySelectorAll('[data-sfx]').length===12&&document.querySelectorAll('[data-audio]').length===16,'sound catalog');
    for(const button of document.querySelectorAll('[data-sfx]'))button.click();
    const effects=new Set(sounds());
    expect(['bloom','paper','star','wax','close','hello','mark','done','attention','page','pageLive','pageSoft'].every(id=>effects.has(id)),'sound preview mapping');
    act('close');advance(4000);mark('gallery, favorites, save names, 12 effects, 16 voices');
    reset();open('sounds');clear();
    const bell=q('[data-sfx="attention"]');
    bell.click();advance(450);
    expect(bell.getAttribute('aria-pressed')==='true','bell state not announced');
    bell.click();advance(1700);
    expect(bell.getAttribute('aria-pressed')==='false'&&events('stop').length===1&&sounds().join()==='attention','same bell must stop');
    bell.click();advance(1620);bell.click();advance(1620);
    expect(sounds().length===3&&events('stop').length===1,'expired bell did not restart');
    act('close');advance(3000);mark('same effect stops, finished effect plays again');
    reset({},{greetClip:'auto'});open('sounds');
    const label=id=>q('[data-clip="'+id+'"] option[value=auto]').textContent;
    expect(label('greetClip')==='随时段问候'&&label('finishClip')==='自动轮换','daily labels');
    feed({},{style:1});expect(label('greetClip')==='自动轮换','brief labels');
    feed({},{style:0,companionship:'gentle'});expect(label('greetClip')==='自动轮换','gentle labels');
    feed({},{companionship:'daily'});expect(label('greetClip')==='随时段问候','live switch');
    feed({studioCaptions:null},{});expect(label('greetClip')==='自动轮换','legacy labels');
    act('close');mark('daily time slots and fixed, brief, legacy selection labels');
    // Count each visible landing, independently of the timing of its chime.
    // The setting for greeting petals must not switch off page accents.
    for(const [id,motion,petals,expected,rings] of [
      ['daily',2,false,3,'page'],['lively',2,true,5,'pageLive,pageLive,pageLive,pageLive'],
      ['gentle',2,false,1,'pageSoft'],['daily',1,true,2,'page'],['lively',1,false,3,'pageLive,pageLive,pageLive,pageLive']
    ]){
      reset({},{companionship:id,motion,petals});
      open('companion');step(3);
      let previous;
      for(let i=0;i<4;i++){
        advance(i===0?0:340);
        const fragments=q('.fragments');
        expect(fragments.childElementCount===expected &&
          fragments.firstElementChild!==previous,id+' visual '+i+' expected '+expected+', got '+fragments.childElementCount);
        previous=fragments.firstElementChild;
      }
      advance(501);
      expect(sounds().join()===rings,'page rhythm changed with greeting petals');
      expect(q('.fragments').firstElementChild===previous,'settling chime repeated an animation');
      act('rehearse');
      expect(!q('.fragments').childElementCount,'petals remain after stop');
      noEdits();act('close');
      mark(id+' motion '+motion+' shows four landings with independent audio');
    }
    for (const [name,opts,state,notice] of [
      ['still',{motion:0},{},'静谧'],['system',{motion:2},{still:true},'减少动态效果'],
      ['paused',{motion:2,companionPaused:true},{},'已暂停'],['immersive',{motion:3},{},'沉浸']
    ]){
      reset(state,opts);open('companion');step(3);advance(400);
      expect(q('.audibility small').textContent.includes(notice),'missing motion reason '+name);
      expect(q('.fragments').childElementCount===0,'unexpected motion '+name);
      noEdits();act('close');mark(name+' explains stillness');
    }
    return rows;
  }finally{
    [window.setTimeout,window.clearTimeout]=originalTimers;
    delete performance.now;
  }
})()
