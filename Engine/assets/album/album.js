"use strict";
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const pages=[
 {name:'晨安',time:'07:00',icon:'Sunrise',art:'morning',en:'Good Morning',song:'morning',extra:'day',x:27,y:37,
  line:'路过花店的时候，第一枝百合刚好开了。',next:'猜猜看，我把它送给谁了？',
  note:'你看，花瓣上还挂着一点点露水呢。出门的时候我走得特别慢，生怕它掉了。结果呀，一见到你，光顾着招手，还是把它晃掉了。',end:'所以，今天的第一朵花，连同这个有点笨拙的早安，都送给你啦。'},
 {name:'来信',time:'09:30',icon:'SunDim',art:'letter',dark:'billet',en:'Dear Ely,',song:'welcome',extra:'found',x:66.8,y:55.5,
  line:'这封信我写了三遍。',next:'前两遍都太客气，最后只留了一句。',note:'第一次写的是「见字如晤」，写完就忍不住笑了。明明想跑到你面前，偏偏要装得这样端庄。第二次呢，信纸都写满了，还没说到最想说的那一句。',end:'第三次，我写下了你的名字。然后在旁边，画了一颗心。'},
 {name:'共读',time:'13:30',icon:'Sun',art:'reading',en:'Side by Side',song:'rely',extra:'here',x:47,y:64,
  line:'书签先借我一下，好不好？',next:'下次见面，就从这一页读起。',note:'刚才那一页，我其实读了三遍。第一次是因为句子很漂亮，第二次是想念给你听。至于第三次嘛……我发现你读到喜欢的地方，嘴角会偷偷翘起来。',end:'好啦，我把丝带夹在这儿。你慢慢读，我再偷偷看一会儿。'},
 {name:'回眸',time:'16:00',icon:'SunMedium',art:'back',dark:'nocturne',en:'Miss Me?',song:'miss',extra:'ears',x:66,y:18,
  line:'刚才，好像听见有人叫我的名字。',next:'再叫一声吧，这次我一定慢一点回头。',note:'走到花廊的尽头，我突然很想回头看看。你果然还在那里呢。我猜，你也在等我回头，对不对？',end:'要不要玩个小小的游戏？下次你想我的时候，就悄悄叫我一声。精灵的耳朵，可是很灵的。'},
 {name:'收笔',time:'18:30',icon:'Sunset',art:'heart',en:'For You',song:'finish',extra:'praise',x:50.6,y:48.8,
  line:'我把今天最漂亮的那一点晚霞，',next:'偷偷藏在手心里了。接好哦。',note:'你刚刚停下来的时候，靠在椅背上，长长地舒了一口气。我就知道，那件让你来回琢磨了好久的事，终于有了着落。',end:'先别急着翻到下一页。让我好好看看，今天这么了不起的你。'},
 {name:'晚安',time:'22:00',icon:'Moon',art:'moon',en:'Good Night',song:'rest',extra:'giggle',x:24,y:39.2,
  line:'今晚的最后一颗星，先寄存在我这里。',next:'等你睡着了，我再把它放回天上。',note:'月亮已经走到窗沿了。我替你把今天没写完的那半句话折了个角，这样，明天早上就不怕找不到它了。',end:'闭上眼睛吧。要是梦里有一条开满花的小路，记得走慢一点。我就在转弯的地方等你。'},
 {name:'午后花房',time:'番外',icon:'Flower2',art:'cat',en:'P.S.',song:'found',extra:'ok',x:68.4,y:84.2,
  line:'今天还有一位小小的寄信人。',next:'它也想在你的名字旁边，按一枚爪印。'}
];
const num=n=>String(n).padStart(2,'0');
const icon=(k,size=18)=>`<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`;
const jewel=`<svg width="15" height="18" viewBox="0 0 20 24" fill="currentColor" aria-hidden="true"><path d="M10 0Q11 11 20 12Q11 13 10 24Q9 13 0 12Q9 11 10 0"/></svg>`;
const tool=(action,glyph,label,display=false)=>`<button type="button" data-act="${action}" aria-label="${label}" title="${label}">${icon(glyph)}${display?label:''}</button>`;
const panel=$('#panel'),sky=$('#splash'),mq=matchMedia('(prefers-reduced-motion: reduce)');
const voice={
  "welcome": "嗨，想我了吗？",
  "finish": "真棒，夸夸你哦。",
  "ok": "轻笑",
  "short": "嗨～",
  "morning": "嗨，早上好。",
  "day": "今天也是美好的一天！",
  "here": "嗯嗯，我在呀。",
  "found": "我就知道你会找我。",
  "hi": "嗨～",
  "mhm": "嗯嗯。",
  "praise": "真棒！",
  "giggle": "轻笑",
  "rely": "可以多依赖我一些哦。",
  "rest": "你该休息啦。",
  "ears": "喜欢我的耳朵吗？",
  "miss": "怎么，想我啦？"
};
const duration={"welcome":1.72,"finish":1.76,"ok":0.62,"short":0.7,"morning":1.37,"day":1.855,"here":1.933,"found":1.358,"hi":0.585,"mhm":0.855,"praise":0.82,"giggle":0.487,"rely":1.478,"rest":1.152,"ears":1.27,"miss":1.567};

const art = id => '../theme-art/elysia-v5-' + id + '.png';
const send = (action, body = {}) => window.webkit.messageHandlers.atelier.postMessage({action, ...body});
const clips = Object.keys(voice);
const shortClips = ['hi','short','mhm','ok','giggle'];
const names = {ok:'轻笑 · 会心一笑',giggle:'轻笑 · 抿嘴轻笑',hi:'嗨 · 轻声招呼',short:'嗨 · 初见'};
const wave = `<span class="wave" aria-hidden="true">${[5,12,20,9,16,7,4].map((h,i)=>`<i style="height:${h}px;animation-delay:-${i*73}ms"></i>`).join('')}</span>`;
const motionNames = ['静谧','轻柔','绽放','沉浸'];
let state, options, album, tab='', focusBefore, noticeTimer, playTimer, openTimer, hideTimer;
let opened=false, speaking='', effectActive=false;
const current = () => pages.find(p=>p.art===options.pic);
const index = () => pages.indexOf(current());
const night = () => options.mode==='night' || (options.mode==='auto' && state.dark);
const imageFor = p => night() && p.dark || p.art;
const picture = () => imageFor(current());
const reduced = () => state.still || mq.matches || document.hidden || options.motion===0 || options.motion===3;

// Native state is authoritative. Only post individual edited keys and never
// send a stale copy of untouched options back to a running Codex session.
function patch(scope,value) {
  const target=state[scope];
  const changed=Object.fromEntries(Object.entries(value).filter(([k,v])=>target[k]!==v));
  if (!Object.keys(changed).length) return;
  Object.assign(target,changed);
  send(scope,{value:changed});
  sync();
}
function motion(el,frames,duration,delay=0,easing='cubic-bezier(.2,.72,.24,1)') {
  if (reduced()) return;
  return el.animate(frames,{duration,delay,easing,fill:'backwards'});
}
function tell(text,ms=2200) {
  clearTimeout(noticeTimer);
  const n=$('#notice');
  (panel.open?panel:document.body).append(n);
  n.textContent=text;
  n.className='show';
  noticeTimer=setTimeout(()=>n.className='',ms);
}
function endSpeech() {
  clearTimeout(playTimer);
  speaking='';
  $$('.speaking').forEach(b=>b.classList.remove('speaking'));
  const label=$('[data-act=play] span:last-child');
  if(label) label.textContent='听她说';
}
function quiet() {
  if(speaking||effectActive) send('stop');
  effectActive=false;
  endSpeech();
}
function effect(id) {
  if(album.muted || !options.effects || document.hidden || speaking || options.motion===3) return;
  effectActive=true;
  send('play',{id});
}
function speak(id,button,caption=true) {
  if(document.hidden) return;
  if(album.muted) return tell('工坊已静音，可点音量图标打开');
  if(!state.hasVoicePack) {
    if(tab!=='sounds') whispers();
    return tell('先获取中文原声，就能听到爱莉了');
  }
  const last=speaking;
  quiet();
  if(last===id) return;
  speaking=id;
  button?.classList.add('speaking');
  if(button?.dataset.act==='play') button.lastElementChild.textContent='停止';
  send('play',{id});
  playTimer=setTimeout(endSpeech,Math.ceil(1000*duration[id]));
  if(caption) tell(voice[id]);
}
function removeAfter(element,animation) {
  if(!animation) return element.remove();
  const remove=()=>element.remove();
  animation.finished.then(remove,remove);
}
function petals(root,count=14,burst=false) {
  if(reduced() || !options.petals)return;
  const amount=options.motion===2?count:Math.min(count,6);
  for(let j=0;j<amount;j++){
    const e=document.createElement('i');
    e.className=j%4===1?'gleam':'petal';
    const a=j*2.4,r=54+(j*39)%170,size=7+j%7*2.4;
    e.style.cssText=`width:${size}px;height:${size*.64}px;top:${burst?50:5+(j*31)%81}%;left:${burst?50:32+(j*13)%67}%;`;
    if(j%4===1)e.innerHTML=jewel;
    root.append(e);
    removeAfter(e,motion(e,[
      {opacity:0,transform:`translate(${burst?0:70}px,${burst?0:-58}px) rotate(${31*j}deg) scale(.1)`},
      {offset:.28,opacity:.95},{offset:.72,opacity:.65},
      {opacity:0,transform:`translate(${burst?Math.cos(a)*r:-120-j*7}px,${burst?Math.sin(a)*r:120+j*8}px) rotate(${j*56+100}deg) rotateY(${j%2?130:40}deg)`}
    ],burst?860:1080+j%5*115,j*17,burst?'cubic-bezier(.2,.65,.3,1)':'ease-in-out'));
  }
}

function renderPlate(animate) {
  const p=current(),k=picture(),i=index();
  const plate=document.createElement('div');
  plate.className='plate '+k;
  plate.dataset.picture=k;
  const hint=['和爱莉击掌','轻按蜡印','轻触书签','轻触耳尖','点亮爱心','点亮星星','轻触桌上的信'][i];
  plate.innerHTML=`<div class="picture"><img draggable="false" alt="爱莉希雅 · ${p.name}" src="${art(k)}">
  <button class="spot" data-act="spot" aria-label="${hint}" style="left:${p.x}%;top:${p.y}%">${jewel}</button></div>`;
  const old=$('.plate:last-of-type');
  if(old)old.inert=true;
  $('#paint').replaceChildren(...(old?[old]:[]),plate);
  $('main').classList.toggle('horizontal',p.art==='cat');
  $('#copy').innerHTML=`<div class="moment">${icon(p.icon,18)}<time>${p.time}</time><span></span>${p.name}${k===p.dark?' · 月下':''}</div>
  <h1><i>${p.en}</i><sup>${jewel}${jewel}</sup></h1><h2>${voice[p.song]}</h2><p>${p.line}<br>${p.next}</p>`;
  $('#actions').innerHTML=`<button class="primary" data-act="play">${wave}<span>听她说</span></button><button class="outline" data-act="letter"></button>`;
  $('#counter').innerHTML=`<b>${num(i+1)}</b><span>/</span>07`;
  if(!animate||reduced()){old?.remove();return}
  if(old)removeAfter(old,motion(old,[{opacity:1},{opacity:0}],380));
  motion(plate,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],590);
  $$('#copy>*').forEach((el,j)=>motion(el,[{opacity:0,transform:`translateY(${8+j*2}px)`},{opacity:1,transform:'none'}],460,50*j));
  motion($('#copy h1 i'),[{clipPath:'inset(-20% 110% -40% -10%)'},{clipPath:'inset(-20% -20% -40% -10%)'}],650,40);
  $('#dust').replaceChildren();
  petals($('#dust'));
}
function turn(next,mode) {
  const p=pages[(next+pages.length)%pages.length];
  quiet();
  patch('options',mode?{pic:p.art,mode}:{pic:p.art});
  effect('paper');
}
function syncMarks() {
  $$('.thumb').forEach((b,i)=>{
    const artID=imageFor(pages[i]);
    b.setAttribute('aria-pressed',i===index());
    if(b.dataset.art!==artID) {
      b.dataset.art=artID;
      b.querySelector('img').src=art(artID);
    }
  });
  const read=Boolean(index()===6?album.secret:album.opened.includes(index()));
  const letterButton=$('[data-act=letter]');
  if(letterButton.dataset.read!==String(read)) {
    letterButton.dataset.read=read;
    letterButton.innerHTML=icon(read?'MailOpen':'Mail')+(read?'重读花笺':'拆开花笺');
  }
  const fav=album.fav.includes(picture());
  const favButton=$('[data-act=fav]');
  favButton.setAttribute('aria-pressed',fav);
  favButton.title=fav?'取消收藏':'收藏画稿';
  favButton.setAttribute('aria-label',favButton.title);
  $('[data-act=hint]').hidden=!state.easterEggs;
  $$('.spot').forEach(b=>b.hidden=!state.easterEggs);
  const variant=$('[data-act=variant]');
  variant.hidden=!current().dark;
  if(!variant.hidden){
    variant.innerHTML=night()?icon('Sun',16)+'切到日间':icon('Moon',16)+'切到月下';
  }
}
function sync() {
  const root=document.documentElement;
  root.dataset.tone=night()?'night':options.day;
  root.classList.toggle('calm',reduced());
  const active=$('.plate:last-of-type');
  if(active?.dataset.picture!==picture()) {
    quiet();
    renderPlate(Boolean(active));
  }
  syncMarks();
  syncControls();
}
function ready() {
  $('#logo').innerHTML=flowerSeal('logo');
  $('#orbit').innerHTML=`<div></div><div></div><i>${jewel}</i><i>${jewel}</i><i>${jewel}</i>`;
  $('#thumbnails').innerHTML=pages.map((p,i)=>`<button class="thumb" data-page="${i}" aria-label="${p.name}画稿"><span class="frame"><img alt="" draggable="false"><b>${jewel}</b></span><span class="indexname">${i===6?'花房':p.name}</span></button>`).join('');
  $('[data-act=prev]').innerHTML=icon('ChevronLeft');
  $('[data-act=next]').innerHTML=icon('ChevronRight');
  $('#tools').innerHTML=tool('mode','Moon','深浅模式')+tool('mute','Volume2','工坊静音')+'<em></em>'+tool('advanced','Settings2','工坊设置',true);
  $('.artTools').innerHTML=tool('variant','Moon','切换纸色',true)+tool('hint','Sparkles','寻找画中彩蛋')+tool('fav','Heart','收藏画稿')+tool('full','Maximize2','看原画');
  $('#studio').hidden=false;
  sync();
  if(album.splash&&!reduced())openBook();
  else didOpen();
}
function didOpen() {
  if(opened)return;
  opened=true;
  send('opened');
}
function leaveBook(immediate=false) {
  clearTimeout(openTimer);
  if(sky.hidden)return;
  sky.classList.add('away');
  $('#studio').inert=false;
  const finish=()=>{sky.hidden=true;sky.replaceChildren()};
  clearTimeout(hideTimer);
  if(immediate||reduced())finish();
  else {
    hideTimer=setTimeout(finish,360);
    motion($('#words'),[{opacity:0,transform:'translateY(13px)'},{opacity:1,transform:'none'}],560);
  }
  didOpen();
}
function openBook() {
  if(panel.open)dismiss();
  if(reduced()) {
    tell('动效已暂停，开屏将自动跳过');
    return didOpen();
  }
  quiet();
  clearTimeout(openTimer);clearTimeout(hideTimer);
  sky.hidden=false;
  sky.className='';
  sky.innerHTML=`<div class="coverArt"><img alt="午后花房 · 爱莉与小猫" src="${art('cat')}"></div>
    <div class="titlemark">${flowerSeal('title')}<i>Elysia Atelier</i><strong>一 日 花 笺</strong></div>
    <button data-act="skip">跳过 ${icon('MoveRight',17)}</button>`;
  $('#studio').inert=true;
  bloomSeal($('.titlemark svg'));
  petals(sky,17,true);
  if(album.splashSound)effect('bloom');
  openTimer=setTimeout(()=>leaveBook(),1770);
}

function detachNote(){
  const note=$('#notice');
  clearTimeout(noticeTimer);
  note.className='';
  document.body.append(note);
}
function dismiss(){
  quiet();detachNote();panel.close();panel.replaceChildren();tab='';
  if(focusBefore?.isConnected)focusBefore.focus({preventScroll:true});
}
function show(kind,contents,label){
  quiet();detachNote();tab=kind;
  if(!panel.open)focusBefore=document.activeElement;
  panel.className=kind;
  panel.setAttribute('aria-label',label);
  panel.innerHTML=`<div class="sheetBody">${tool('close','X','关闭')}${contents}</div>`;
  if(!panel.open)panel.showModal();
  panel.querySelector('[data-act=close]').focus({preventScroll:true});
  panel.scrollTop=0;
  syncControls();
  motion($('.sheetBody'),[{opacity:0,transform:'translateY(15px)'},{opacity:1,transform:'none'}],380);
}
const formTitle=(name,en)=>`<div class="formTitle"><i>${en}</i><h2>${name}</h2></div>`;
function letter(){
  const p=current(),i=index();
  if(i===6)return after();
  if(!album.opened.includes(i))patch('album',{opened:[...album.opened,i]});
  show('letter',`<div class="envelope" aria-hidden="true"><div class="flap"></div><div class="cover"></div><div class="stamp">${flowerSeal('wax')}</div></div>
   <article class="stationery"><div class="edges"></div><div class="lettertop">${icon(p.icon,20)}${p.time} <span></span> 第${['一','二','三','四','五','六'][i]}封 · ${p.name}</div><h3>亲爱的 Ely，</h3>
   <p>${p.note}</p><p>${p.end}</p>
   <div class="signed"><button data-act="secret" title="点一下落款的花" aria-label="听信末的悄悄话"><i>Elysia</i>${flowerSeal('end')}</button></div>
   <div class="letterbase"><button data-act="after">${icon('Sparkles',15)}${album.secret?'第七封 · 午后花房':'第七封信'}</button><button data-act="nextletter">${i===5?'回到晨安':'下一封'}${icon('MoveRight',17)}</button></div></article>`,p.name+'来信');
  effect('paper');
}
function after(){
  patch('album',{secret:true});
  show('after',`<div class="garden"><img alt="爱莉在午后花房里亲昵地贴近白猫" src="${art('cat')}"></div>
    <div class="post"><div><i>P.S.</i><span>第七封 · 午后花房</span></div>
    <p>其实，今天还有一位小小的寄信人。<br>它非要在你的名字旁边，按一枚爪印。</p>
    <div>${tool('kitten','AudioLines','听听爱莉',true)}${tool('catfull','Maximize2','看原画',true)}
    <button data-page="6">${icon('Flower2')}选作主画</button></div></div>`,'第七封 · 午后花房');
  petals($('.garden'),20);effect('star');
}
function gallery(favorites=false){
  const variants=pages.flatMap((p,n)=>[[p.art,n,false],...(p.dark?[[p.dark,n,true]]:[])]);
  const list=favorites?variants.filter(([a])=>album.fav.includes(a)):variants;
  // The landscape page occupies two portrait columns.
  const columns=Math.max(1,Math.min(5,list.length+Number(list.some(([id])=>id==='cat'))));
  const cards=list.map(([id,n,isNight])=>`<button class="entry ${id==='cat'?'cat':''}" data-choice="${n}${isNight?'n':''}" aria-pressed="${picture()===id}"><span><img alt="" src="${art(id)}"></span><b>${pages[n].name}${isNight?' · 月下':''}${album.fav.includes(id)?icon('Heart',14):''}</b></button>`);
  show('collection',`${formTitle('花笺收藏','My Collection')}<div class="filters"><button data-act="collection" aria-pressed="${!favorites}">全部画稿</button><button data-act="favorites" aria-pressed="${favorites}">${icon('Heart',15)}喜欢的画稿 · ${album.fav.length}</button></div>
    <div class="grid" style="--columns:${columns}">${cards.join('')}</div>
    ${!list.length?'<p>点画稿旁的爱心，就能把喜欢的画稿放在这里。</p>':''}
    <div class="footnote"><span>读过 ${album.opened.length+Number(album.secret)} / 7 封信</span><button data-act="after">${icon('Mail',16)}第七封信</button></div>`,'花笺收藏');
  $$('.entry').forEach((el,i)=>motion(el,[{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],350,i*24));
}
function full(id=picture()){
  show('full',`<div class="viewer" data-art="${id}"><img alt="${id==='cat'?'午后花房':current().name}" src="${art(id)}" data-act="zoom"></div><div class="viewbar">
    ${id!=='cat'||index()===6?tool('prevfull','ChevronLeft','上一张')+'<span>'+current().name+(current().dark===id?' · 月下':'')+'</span>'+tool('nextfull','ChevronRight','下一张'):'午后花房'}
    <em></em>${tool('zoom','ZoomIn','放大或还原')}${tool('save','Download','保存原画')}</div>`,'原画');
}
const toggle=(scope,key,title,desc='')=>`<label class="switch"><span>${title}${desc?'<small>'+desc+'</small>':''}</span><input type="checkbox" data-scope="${scope}" data-pref="${key}"></label>`;
const choice=(key,arr)=>`<div class="selector">${arr.map(([val,title])=>`<button data-setting="${key}" data-val="${val}">${title}</button>`).join('')}</div>`;
const volume=()=>`<div class="volume">${tool('mute','Volume2','工坊静音')}<input aria-label="音量" type="range" min="0" max="100"><output></output></div>`;
function whispers(){
  const groups=[['轻声问候',['morning','welcome','day','miss','found','here']],['陪伴与收笔',['rely','finish','praise','rest','ears']],['语气词',shortClips]];
  const chooseClip=(key,title)=>`<label class="clip">${title}<select data-clip="${key}"></select></label>`;
  show('sounds',`${formTitle('悄悄话','Whispers')}
    <div class="soundhead"><span>爱莉希雅 · 宴宁中文原声</span>${volume()}</div>
    <div class="pack"><button data-act="voices">${icon('Download',15)}获取中文原声</button><small>从米哈游下载并校验，保存在本机。</small></div>
    <div class="soundPrefs">
      <section>
        ${toggle('options','voice','Codex 自动语音')}
        ${choice('style',[[0,'完整语音'],[1,'只听语气词']])}
        ${toggle('options','greet','开启问候')}
        ${chooseClip('greetClip','问候选段')}
        ${toggle('options','finish','任务完成')}
        ${chooseClip('finishClip','收笔选段')}
        ${toggle('options','effects','提示音与纸声')}
        <div class="soundlist effects">
          ${[['bloom','开场'],['paper','翻页'],['star','星光'],['wax','花印'],['close','收信'],['hello','问候'],['mark','书签'],['done','完成']].map(([id,name])=>`<button data-sfx="${id}">${icon('Play',14)}${name}</button>`).join('')}
        </div>
      </section>
      <section>
        ${groups.map(([label,ids])=>`<h4>${label}</h4><div class="soundlist">${ids.map(id=>`<button data-audio="${id}">${wave}${names[id]||voice[id]}</button>`).join('')}</div>`).join('')}
      </section>
    </div>
    <div class="footnote"><span class="packStatus">工坊静音只影响试听。应用后保存 Codex 设置。</span>
      <button data-act="close">${icon('Check',16)}完成</button></div>`,'悄悄话');
}
function settings(){
  const scene = (key,label) => `<label class="clip">${label}<select data-scene="${key}">
    <option value="auto">自动搭配</option>${pages.map(p=>`<option value="${p.art}">${p.name}</option>`).join('')}
  </select></label>`;
  show('settings',`${formTitle('启动设置','Preferences')}
    <div class="prefs">
      <section>
        ${toggle('album','autoLaunch','启动时打开 Codex','使用上次应用的主题与设置。')}
        ${toggle('album','byTime','随时间选画','启动时为对话选画，阅读中不轮换。')}
        ${toggle('album','splash','花房开屏')}
        ${toggle('album','splashSound','开屏铃声')}
        <button data-act="open" class="replay">${icon('RotateCcw',15)}重播开屏</button>
        <h4>场景画稿</h4>
        ${scene('homePic','新聊天')}
        ${scene('dotPic','伙伴聊天')}
      </section>
      <section>
        <h4>工坊与 Codex 外观</h4>
        ${choice('mode',[['auto','跟随系统'],['day','日间'],['night','月下']])}
        <h4>日间纸色</h4>
        ${choice('day',[['blush','瓷白玫瑰'],['wine','象牙酒红']])}
        <h4>动效强度</h4>
        ${choice('motion',motionNames.map((title,i)=>[i,title]))}
        <small id="motionNote"></small>
        <button data-act="advanced" class="replay">${icon('Settings2',16)}工坊设置</button>
      </section>
    </div>
    <div class="footnote"><small>启动偏好即时保存。对话沿用画集选图，场景画稿在应用后生效。</small><button data-act="close">${icon('Check',16)}完成</button></div>`,'启动设置');
}
function syncControls(){
  $('#status').textContent=state.status;
  $('#status').title=state.status;
  const apply=$('[data-act=apply]');
  apply.textContent=state.isElysia?'应用并打开 Codex':'切换到爱莉主题';
  for(const el of $$('[data-act=apply],[data-act=pause],[data-act=advanced],[data-act=voices]'))el.disabled=state.busy;
  const mode=$('[data-act=mode]');
  mode.innerHTML=icon(options.mode==='auto'?'Monitor':night()?'Moon':'Sun');
  const modeDesc={auto:'跟随系统',day:'日间',night:'月下'};
  mode.title=modeDesc[options.mode]+'，切换到'+modeDesc[nextMode()];
  mode.setAttribute('aria-label',mode.title);
  for(const b of $$('[data-act=mute]')){
    b.title=album.muted?'取消工坊静音':'工坊静音';
    b.setAttribute('aria-label',b.title);
    b.setAttribute('aria-pressed',album.muted);
    b.innerHTML=icon(album.muted?'VolumeX':'Volume2');
  }
  for(const b of $$('[data-pref]'))b.checked=state[b.dataset.scope][b.dataset.pref];
  for(const b of $$('[data-setting]'))b.setAttribute('aria-pressed',String(options[b.dataset.setting])===b.dataset.val);
  if(tab==='letter'){
    const secret=$('[data-act=secret]');
    secret.disabled=!state.easterEggs;
    secret.title=state.easterEggs?'点一下落款的花':'爱莉希雅';
  }
  if(tab==='settings'){
    for(const select of $$('[data-scene]'))select.value=options[select.dataset.scene]??'auto';
    $('#motionNote').textContent=state.still||mq.matches?'系统已开启减少动态效果。':[
      '保留画稿，收起动画。','翻页时轻轻飘落几片花瓣。','开场与翻页时绽放更多花瓣。','Codex 隐藏人物，暂停动效与自动语音。'
    ][options.motion];
  }
  if(tab!=='sounds')return;
  $('.pack').hidden=!!state.studioCaptions;
  if(state.hasVoicePack && !state.studioCaptions) $('.pack button').lastChild.textContent='更新为高清原声';
  if(!state.studioCaptions||state.busy)$('.packStatus').textContent=state.status;
  else $('.packStatus').textContent='工坊静音只影响试听。应用后保存 Codex 设置。';
  const slider=$('input[type=range]');
  if(!slider.matches(':active')){
    slider.value=Math.round(options.volume*100);
    $('output').textContent=slider.value+'%';
  }
  for(const select of $$('[data-clip]')){
    const list=options.style===1?shortClips:clips;
    if(select.dataset.style!==String(options.style)){
      select.dataset.style=options.style;
      select.replaceChildren(new Option('自动轮换','auto'),...list.map(id=>new Option(names[id]||voice[id],id)));
    }
    const selected=options[select.dataset.clip];
    select.value=list.includes(selected)?selected:'auto';
  }
}
function nextMode(){
  const sequence=state.dark?['auto','day','night']:['auto','night','day'];
  return sequence[(sequence.indexOf(options.mode)+1)%sequence.length];
}

function handle(action,b) {
  switch(action) {
    case 'home':if(index()!==0)turn(0);else openBook();break;
    case 'open':openBook();break;
    case 'skip':leaveBook();break;
    case 'advanced':case 'apply':case 'pause':
      if(panel.open)dismiss();
      quiet();
      send(action==='apply'&&!state.isElysia?'elysia':action);
      break;
    case 'voices':send('voices');break;
    case 'play':speak(current().song,b,false);break;
    case 'mute':
      quiet();patch('album',{muted:!album.muted});
      tell(album.muted?'工坊已静音':'工坊声音已打开');break;
    case 'mode':patch('options',{mode:nextMode()});break;
    case 'variant':turn(index(),night()?'day':'night');break;
    case 'prev':turn(index()-1);break;
    case 'next':turn(index()+1);break;
    case 'prevfull':case 'nextfull':
      turn(index()+(action==='prevfull'?-1:1));full();break;
    case 'fav':{
      const id=picture(),on=!album.fav.includes(id);
      patch('album',{fav:on?[...album.fav,id]:album.fav.filter(a=>a!==id)});
      effect(on?'star':'wax');tell(on?'已放进花笺收藏':'已取消收藏');
      if(on&&options.stamp)petals(b,10,true);
      break;
    }
    case 'full':full();break;
    case 'catfull':full('cat');break;
    case 'save':send('save',{id:$('.viewer').dataset.art});break;
    case 'zoom':{
      const v=$('.viewer'),z=v.classList.toggle('zoomed');
      $('button[data-act=zoom]').innerHTML=icon(z?'ZoomOut':'ZoomIn');
      if(z){v.scrollLeft=(v.scrollWidth-v.clientWidth)/2;v.scrollTop=(v.scrollHeight-v.clientHeight)*.23}
      break;
    }
    case 'hint':{
      const dot=$$('.spot').at(-1);
      if(!dot||!state.easterEggs)break;
      dot.focus({preventScroll:true});
      dot.classList.add('lit');
      setTimeout(()=>dot.classList.remove('lit'),3800);
      tell(dot.getAttribute('aria-label'),3000);petals(dot,8,true);break;
    }
    case 'spot':
      if(!state.easterEggs)break;
      if(index()===1||index()===6){letter();break}
      petals(b,18,true);speak(current().extra,b);break;
    case 'letter':letter();break;
    case 'nextletter':turn((index()+1)%6);letter();break;
    case 'after':after();break;
    case 'kitten':speak('ok',b);petals($('.garden'),18);break;
    case 'secret':
      if(!state.easterEggs)break;
      if(!reduced())bloomSeal(b.querySelector('svg'));
      petals(b,10,true);
      speak(['here','found','here','ears','giggle','mhm'][index()],b);break;
    case 'favorites':gallery(true);break;
    case 'collection':gallery();break;
    case 'settings':settings();break;
    case 'sounds':whispers();break;
    case 'close':dismiss();effect('close');break;
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button,[data-act]');
  if(!b){if(e.target===panel)dismiss();return}
  const {page,act,audio,choice,setting,val,sfx}=b.dataset;
  if(page!=null){
    if(panel.open){dismiss();turn(+page)}
    else if(+page!==index())turn(+page);
    else full();
  }
  else if(audio)speak(audio,b,false);
  else if(sfx){
    quiet();
    if(album.muted||!options.effects||options.motion===3)tell('请打开提示音，并退出静音和沉浸模式');
    else effect(sfx);
  }
  else if(choice){
    dismiss();
    const idx=parseInt(choice,10);
    const wantNight=choice.endsWith('n');
    turn(idx,pages[idx].dark&&wantNight!==night()?(wantNight?'night':'day'):undefined);
  }
  else if(setting){
    patch('options',{[setting]:['style','motion'].includes(setting)?Number(val):val});
    effect('wax');
  }
  else if(act)handle(act,b);
});
panel.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
panel.addEventListener('change',e=>{
  const b=e.target,{scope,pref,clip,scene}=b.dataset;
  if(pref){
    patch(scope,{[pref]:b.checked});
    if(pref==='effects'){
      quiet();effect('star');
    }
  }else if(clip||scene)patch('options',{[clip||scene]:b.value});
  else if(b.type==='range')patch('options',{volume:Number(b.value)/100});
});
panel.addEventListener('input',e=>{
  if(e.target.type==='range')$('output').textContent=e.target.value+'%';
});
window.addEventListener('keydown',e=>{
  if(!state)return;
  if(!sky.hidden){if(e.key==='Escape')leaveBook();return}
  if(e.metaKey||e.ctrlKey||e.altKey||e.target.matches('input,select,textarea')||e.repeat)return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
    const dir=e.key==='ArrowLeft'?-1:1;
    if(!panel.open){e.preventDefault();turn(index()+dir)}
    else if(tab==='full'&&!$('.zoomed'))handle(dir<0?'prevfull':'nextfull');
  }
});
let origin;
$('#stage').addEventListener('touchstart',e=>{origin=e.touches[0]},{passive:true});
$('#stage').addEventListener('touchend',e=>{
  if(!origin)return;
  const d=e.changedTouches[0],dx=d.clientX-origin.clientX;
  if(Math.abs(dx)>65&&Math.abs(dx)>1.8*Math.abs(d.clientY-origin.clientY))turn(index()+(dx<0?1:-1));
  origin=null;
},{passive:true});

window.stopAtelier=()=>{
  if(!state)return;
  quiet();
  leaveBook(true);
  for(const a of document.getAnimations()) {
    if(a.playState==='running'||a.pending)a.finish();
  }
  $('#dust').replaceChildren();
};
window.receiveAtelier=next=>{
  const first=!state;
  const upgraded=next.studioCaptions && !state?.studioCaptions;
  state=next;options=state.options;album=state.album;
  if(upgraded){
    Object.assign(voice,state.studioCaptions);
    Object.assign(duration,state.studioDurations);
    if(!first) {
      $('#copy h2').textContent=voice[current().song];
      if(tab==='sounds') whispers();
    }
  }
  if(first)return ready();
  if(reduced()&&!sky.hidden)leaveBook(true);
  sync();
};
window.addEventListener('blur',quiet);
document.addEventListener('visibilitychange',()=>{
  if(!state)return;
  if(document.hidden)window.stopAtelier();
  sync();
});
mq.addEventListener('change',()=>{
  if(!state)return;
  if(mq.matches)window.stopAtelier();
  sync();
});
send('ready');
