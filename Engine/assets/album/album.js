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
// Keep the sampler highlight in sync with the 44.1 kHz originals (checked during validation).
const effectSeconds={"bloom":1.020,"paper":0.206,"wax":0.142,"star":0.460,"close":0.277,"mark":0.325,
  "page":0.154,"pageLive":0.164,"pageSoft":0.177,"hello":0.296,"done":0.680,"attention":1.600};

const art = id => '../theme-art/elysia-v5-' + id + '.png';
const send = (action, body = {}) => window.webkit.messageHandlers.atelier.postMessage({action, ...body});
const clips = Object.keys(voice);
const shortClips = ['hi','short','mhm','ok','giggle'];
const names = {ok:'轻笑 · 会心一笑',giggle:'轻笑 · 抿嘴轻笑',hi:'嗨 · 轻声招呼',short:'嗨 · 初见'};
const wave = `<span class="wave" aria-hidden="true">${[5,12,20,9,16,7,4].map((h,i)=>`<i style="height:${h}px;animation-delay:-${i*73}ms"></i>`).join('')}</span>`;
const motionNames = ['静谧','轻柔','绽放','沉浸'];
const rhythm = globalThis.ElyRhythm;
const crystal = '<svg class="crystal" width="42" height="42" aria-hidden="true"><use href="#crystalFlower"/></svg>';
const finial = `<svg width="82" height="24" viewBox="-41 -12 82 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width=".75">
  <path d="M-40 0h14q10 0 16-5l6 5m44 0H26Q16 0 10-5L4 0M-23 0q8 1 13 5l6-5m27 0q-8 1-13 5L4 0"/>
  <path d="M-20 0l5-2 3 2-3 2Zm40 0-5-2-3 2 3 2Z" fill="currentColor"/>
  <use href="#pendant" x="-5" y="-12" width="10" height="24" stroke="none"/></svg>`;
const sounds = [
  ['bloom','开场'],['paper','翻页'],['star','星光'],['wax','花印'],['close','收信'],['hello','问候'],
  ['mark','书签'],['done','完成'],['attention','待答'],
  ...rhythm.styles.map(id=>[rhythm.resolve(id).page,rhythm.resolve(id).name])
];
let state, options, album, tab='', focusBefore, noticeTimer, playTimer, openTimer, hideTimer;
let opened=false, speaking='', effectActive=false;
let audition;
const current = () => pages.find(p=>p.art===options.pic);
const index = () => pages.indexOf(current());
const night = () => options.mode==='night' || (options.mode==='auto' && state.dark);
const imageFor = p => night() && p.dark || p.art;
const picture = () => imageFor(current());
const reduced = () => state.still || mq.matches || document.hidden || options.motion===0 || options.motion===3;
const setText = (el,value) => {if(el.textContent!==value)el.textContent=value};
const pressed = (button,on) => {
  if(button.getAttribute('aria-pressed')!==String(on))button.setAttribute('aria-pressed',on);
};
function setIcon(button,name) {
  if(button.dataset.icon===name)return;
  button.dataset.icon=name;
  button.innerHTML=icon(name);
}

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
  const sample=$('[data-act=sampleLine].speaking');
  if(sample){
    sample.innerHTML=icon('Play',15)+'单听一句';
    sample.setAttribute('aria-pressed','false');
  }
  $$('.speaking').forEach(b=>{
    if(b.dataset.sfx)b.setAttribute('aria-pressed','false');
    b.classList.remove('speaking');
  });
  const label=$('[data-act=play] span:last-child');
  if(label) label.textContent='听她说';
}
function stopPlayers(fade=false) {
  if(speaking||effectActive)send('stop',fade?{fade:true}:{});
  effectActive=false;
  endSpeech();
}
function quiet() {
  stopPerformance();
  stopPlayers();
}
function effect(id) {
  if(album.muted || !options.effects || !options.volume || document.hidden || speaking || options.motion===3) return;
  effectActive=true;
  send('play',{id});
}
function speak(id,button,caption=true) {
  if(document.hidden) return;
  if(album.muted) return tell('工坊已静音，可点音量图标打开');
  if(!options.volume)return tell('音量为零，可以在「悄悄话」里调整');
  if(!state.hasVoicePack) {
    if(tab!=='sounds') whispers();
    return tell('先获取中文原声，就能听到爱莉了');
  }
  const last=speaking;
  quiet();
  if(last===id) return;
  playClip(id,button);
  if(caption) tell(voice[id]);
}
function playClip(id,button) {
  speaking=id;
  button?.classList.add('speaking');
  if(button?.dataset.sfx)button.setAttribute('aria-pressed','true');
  if(button?.dataset.act==='play') button.lastElementChild.textContent='停止';
  send('play',{id});
  playTimer=setTimeout(endSpeech,Math.ceil(1000*(effectSeconds[id]??duration[id])));
}
function removeAfter(element,animation) {
  if(!animation) return element.remove();
  const remove=()=>element.remove();
  animation.finished.then(remove,remove);
}
function petals(root,count=14,burst=false,enabled=options.petals,spread=1) {
  if(reduced() || !enabled)return;
  const amount=options.motion===2?count:Math.min(count,6);
  for(let j=0;j<amount;j++){
    const e=document.createElement('i');
    e.className=j%4===1?'gleam':'petal';
    const a=j*2.4,r=(54+(j*39)%170)*spread,size=(7+j%7*2.4)*Math.sqrt(spread);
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
  <span class="crown" aria-hidden="true">${finial}</span>
  <button class="spot" data-act="spot" aria-label="${hint}" style="left:${p.x}%;top:${p.y}%">${jewel}</button></div>`;
  const old=$('.plate:last-of-type');
  if(old)old.inert=true;
  $('#paint').replaceChildren(...(old?[old]:[]),plate);
  $('main').classList.toggle('horizontal',p.art==='cat');
  $('#copy').innerHTML=`<div class="moment">
    <span id="counter"><b>${num(i+1)}</b><span>/</span>${num(pages.length)}</span>
    <span class="hairline"></span>${icon(k===p.dark?'Moon':p.icon,17)}<time>${p.time}</time>${k===p.dark?'月下':''}
    </div>
    <h1><strong>${p.name}</strong><i>${p.en}</i></h1>
    <p>${p.line}<br>${p.next}</p>`;
  $('#actions').innerHTML=`<button data-act="play">${wave}<span>听她说</span></button>
    <span class="spoken"></span><button data-act="letter"></button>`;
  $('.spoken').textContent=voice[p.song];
  if(!animate||reduced()){old?.remove();return}
  if(old)removeAfter(old,motion(old,[{opacity:1},{opacity:0}],380));
  motion(plate,[{opacity:0},{opacity:1}],440);
  $$('#copy>*').forEach((el,j)=>motion(el,[{opacity:0,transform:`translateY(${8+j*2}px)`},{opacity:1,transform:'none'}],460,50*j));
  motion($('#copy h1 i'),[{clipPath:'inset(-20% 110% -40% -10%)'},{clipPath:'inset(-20% -20% -40% -10%)'}],650,40);
  $('#dust').replaceChildren();
  if(!options.companionPaused)petals($('#dust'),rhythm.resolve(options.companionship).petals);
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
    pressed(b,i===index());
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
  pressed(favButton,fav);
  favButton.title=fav?'取消收藏':'收藏画稿';
  favButton.setAttribute('aria-label',favButton.title);
  $('[data-act=hint]').hidden=!state.easterEggs;
  $$('.spot').forEach(b=>b.hidden=!state.easterEggs);
  const variant=$('[data-act=variant]');
  variant.hidden=!current().dark;
  if(!variant.hidden && variant.dataset.night!==String(night())){
    variant.dataset.night=night();
    variant.innerHTML=night()?icon('Sun',16)+'切到日间':icon('Moon',16)+'切到月下';
  }
}
function sync() {
  const root=document.documentElement;
  const tone=night()?'night':options.day;
  if(root.dataset.tone!==tone)root.dataset.tone=tone;
  root.classList.toggle('calm',reduced());
  const active=$('.plate:last-of-type');
  if(active?.dataset.picture!==picture()) {
    quiet();
    renderPlate(Boolean(active));
  }
  syncMarks();
  syncControls();
  if(opened && state.needsInvitation && !audition)invitation(true);
}
function ready() {
  $('#logo').innerHTML=crystal;
  $('.companionLink').insertAdjacentHTML('beforeend',icon('ArrowRight',17));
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
  if(state.needsInvitation&&!audition)invitation(true);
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
  sky.innerHTML=`<div class="coverArt"><img alt="午后花房 · 爱莉与小猫" src="${art('cat')}"><span class="crown">${finial}</span></div>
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
  audition=undefined;
  if(focusBefore?.isConnected)focusBefore.focus({preventScroll:true});
}
function show(kind,contents,label,required=false){
  quiet();detachNote();tab=kind;
  if(!panel.open)focusBefore=document.activeElement;
  panel.className=kind;
  panel.setAttribute('aria-label',label);
  panel.innerHTML=`<div class="sheetBody">${required?'':tool('close','X','关闭')}${contents}</div>`;
  if(!panel.open)panel.showModal();
  const heading=panel.querySelector('h2');
  if(heading)heading.tabIndex=-1;
  (heading||panel.querySelector('[data-act=close]')).focus({preventScroll:true});
  panel.scrollTop=0;
  syncControls();
  motion($('.sheetBody'),[{opacity:0,transform:'translateY(15px)'},{opacity:1,transform:'none'}],380);
}
// The invitation and the workshop share a local rehearsal. None of its
// transient choices enter the native draft until the reader signs the letter.
const notes = {
  daily:{touch:'问候随早午晚变化',line:'从早安到晚安，都想见到你。',turn:'连翻四页，只在第一页轻响。',typing:'已经开口，就让我说完这一句吧。',early:'你先写。没说出口的问候，留到下次见面。'},
  lively:{touch:'边写边听完问候',line:'那我可要挨着你坐啦。♪',turn:'连翻四页，每一页都有一声回应。',typing:'你写你的，我把这句悄悄话说完。',early:'一边听我说，一边写下你的第一句话吧。'},
  gentle:{touch:'动笔时轻轻收声',line:'慢慢写，我就在这儿。',turn:'连翻四页，停稳后才轻响一声。',typing:'我轻轻收声，陪你写完这一行。',early:'你一动笔，我就把声音收起来。'}
};
const scenes = ['新对话','开始打字','等待回复','连续切页'];
const destinations = ['对话甲','对话乙','对话甲','扩展页'];
function invitation(first=false) {
  const title=first?'你来啦。想让我怎么陪你呢？♪':'今天，想让我怎样陪着你呢？♪';
  audition={
    first, id:first?null:options.companionship, paused:options.companionPaused,
    timers:new Set(), running:false, pending:false, chosen:false, pauseEdited:false
  };
  const styles=rhythm.styles.map(id=>`<button data-companion="${id}" aria-pressed="false">
    <svg class="charm" aria-hidden="true" viewBox="0 0 72 56"><use href="#charm-${id}"/></svg>
    <strong>${rhythm.resolve(id).name}</strong><small>${notes[id].touch}</small>
  </button>`).join('');
  const track=scenes.map((name,i)=>`<button data-trial="${i}" title="${i===1?'问候铃响起时立即输入':'从这里预览'}">${name}</button>`).join('');
  const route=destinations.map(name=>`<span>${crystal}${name}</span>`).join('');
  show('companion',`<div class="invitation">
    <div class="portraitNote">
     <div class="miniature"><img alt="爱莉希雅 · 来信" draggable="false" src="${art(night()?'billet':'letter')}"></div>
     <div class="imprint" aria-hidden="true"><span>${crystal}</span><i>With love, Elysia</i></div>
    </div>
    <div class="letterpress">
     <div class="dedication">${jewel}${first?'爱莉希雅的邀请':'陪伴风格'}<span></span></div>
     <h2 tabindex="-1">${title}</h2>
     <div class="moods" role="group" aria-label="选择并预览陪伴风格">${styles}</div>
     <div class="rehearsal">
       <div class="track" role="group" aria-label="选择一段场景预览">${track}</div>
       <div class="performance">
        <div class="ribbon" aria-hidden="true">${crystal}</div>
        <div class="fragments" aria-hidden="true"></div>
        <div class="stanza" aria-live="polite" aria-atomic="true">
         <b class="heard"></b><div class="route" hidden>${route}</div><small class="response"></small>
        </div>
        <button data-act="rehearse"></button>
       </div>
     </div>
     <div class="audibility"><small role="status"></small>
       <button data-act="voices">${icon('Download',15)}获取中文原声</button>
       <button data-act="sampleLine" hidden aria-pressed="false">${icon('Play',15)}单听一句</button>
     </div>
     <div class="sign">
       ${first?'<button data-act="skipChoice">跳过，先用朝夕相伴</button>':
          '<label class="switch"><input type="checkbox" data-pause-companion><span>暂停主动陪伴</span></label>'}
       <button data-act="chooseCompanion" class="primary">${first?'就这样陪我吧':'用这个风格'}${icon('MoveRight',18)}</button>
     </div>
     <small class="draftHint">${first?'预览不改设置。以后也能在右上角的花徽里换一种陪伴。':'预览不改设置。回到画集点「应用并打开 Codex」后生效。'}</small>
    </div>
  </div>`,first?'爱莉希雅的邀请':'陪伴风格',first);
  restingNote();
}
function restingNote() {
  const id=audition.id;
  setText($('.heard'),id?notes[id].line:'挑一枚花签，试试我们的一天。');
  setText($('.response'),id?notes[id].turn:'从第一句问候，到连翻四页，随时都能停下。');
  $('.heard').hidden=false;
  $('.route').hidden=true;
  for(const b of $$('[data-trial]'))b.removeAttribute('aria-current');
}
function quietReason() {
  if(audition.paused)return '主动陪伴已暂停';
  if(options.motion===3)return '沉浸模式下只演示文字';
  if(album.muted)return '工坊已静音';
  if(!options.volume)return '音量为零';
  return '';
}
function syncInvitation() {
  const a=audition;
  const illustration=$('.miniature img'),src=art(night()?'billet':'letter');
  if(illustration.getAttribute('src')!==src)illustration.setAttribute('src',src);
  const sheet=$('.invitation');
  if(sheet.dataset.mood!==(a.id||''))sheet.dataset.mood=a.id||'';
  for(const b of $$('[data-companion]')){
    pressed(b,b.dataset.companion===a.id);
    b.disabled=a.pending;
  }
  const skip=$('[data-act=skipChoice]'),confirm=$('[data-act=chooseCompanion]');
  if(skip)skip.disabled=state.busy||a.pending;
  else $('[data-pause-companion]').checked=a.paused;
  confirm.disabled=!a.id || state.busy || a.pending;
  const replay=$('[data-act=rehearse]');
  for(const b of [replay,...$$('[data-trial]')])b.disabled=!a.id||a.pending;
  const label=a.running?'停止':a.played?'重播':'预览';
  if(replay.dataset.label!==label){
    replay.dataset.label=label;
    replay.innerHTML=icon(a.running?'Pause':a.played?'RotateCcw':'Play',16)+label;
  }
  const reason=quietReason();
  const audio=reason?[reason]:[];
  if(!a.paused && options.motion!==3){
    if(state.still || mq.matches)audio.push('已减少动态效果');
    else if(!options.motion)audio.push('静谧模式');
  }
  if(!reason&&!options.effects)audio.push('提示音已关');
  if(!state.hasVoicePack)audio.push('未装原声，显示文字问候');
  else if(!reason && (!options.voice || !options.greet))audio.push('自动问候语音已关');
  if(!audio.length)audio.push(a.id?'点「开始打字」，试试问候铃刚响就动笔的情形。':'点花签就能预览，选好后还可以单独试一段。');
  const status=state.busy||a.failed?state.status:audio.join(' · ');
  setText($('.audibility small'),status);
  $('.audibility [data-act=voices]').hidden=state.hasVoicePack;
  const sample=$('.audibility [data-act=sampleLine]');
  sample.hidden=!state.hasVoicePack || !a.id || !!reason || (options.voice && options.greet);
  sample.disabled=a.pending||state.busy;
}
function stopPerformance(finished=false) {
  const a=audition;
  if(!a?.running)return;
  a.running=false;
  for(const timer of a.timers)clearTimeout(timer);
  a.timers.clear();
  a.pages?.reset();
  $('.fragments').replaceChildren();
  for(const animation of $('.ribbon').getAnimations({subtree:true}))animation.cancel();
  // A finished scene has already waited past the last page's tail.
  // Do not send a stale stop when the next manual sample starts.
  if(finished)effectActive=false;
  else restingNote();
  syncInvitation();
}
function previewScene(step,caption,detail) {
  for(const b of $$('[data-trial]')){
    if(Number(b.dataset.trial)===step)b.setAttribute('aria-current','step');
    else b.removeAttribute('aria-current');
  }
  $('.heard').hidden=step===3;
  $('.route').hidden=step!==3;
  setText($('.heard'),caption);
  setText($('.response'),detail);
}
function salutation(id) {
  const key=options.greetClip;
  if((options.style===1?shortClips:clips).includes(key))return key;
  if(options.style===1)return 'hi';
  if(id==='lively')return 'miss';
  if(id==='gentle')return 'rely';
  return rhythm.dailyLine(new Date().getHours());
}
function rehearse(id,start=0) {
  const a=audition;
  if(!a || !rhythm.styles.includes(id) || a.pending || document.hidden)return;
  quiet();
  a.id=id;
  a.running=a.played=true;
  syncInvitation();
  const rule=rhythm.resolve(id),note=notes[id];
  const later=(ms,action)=>{
    const timer=setTimeout(()=>{
      a.timers.delete(timer);
      if(a===audition && a.running && !document.hidden)action();
    },ms);
    a.timers.add(timer);
  };
  const cue=key=>{if(!quietReason())effect(key)};
  const line=key=>{
    if(!quietReason()&&state.hasVoicePack&&options.voice&&options.greet)playClip(key);
  };
  const sparkle=(amount,landing=false)=>{
    if(a.paused || reduced())return;
    const crest=$('.ribbon svg'),fragments=$('.fragments');
    if(landing){
      fragments.replaceChildren();
      for(const animation of crest.getAnimations())animation.cancel();
    }
    const lively=rule.typing==='keep';
    motion(crest,[{transform:`rotate(${lively?-25:-8}deg) scale(${lively ? .55 : .87})`},{transform:'none'}],lively?550:380);
    petals(fragments,amount,true,landing||options.petals,.34);
  };
  const pagesScene=()=>{
    previewScene(3,'',note.turn);
    const stops=$$('.route span');
    stops.forEach(b=>b.className='');
    let page;
    a.pages=rhythm.sequence(key=>{
      if(a.paused)return;
      page.classList.add('ring');
      cue(key);
    });
    stops.forEach((b,i)=>later(i*340,()=>{
      page?.classList.remove('now');
      page=b;
      page.classList.add('now');
      sparkle(rhythm.pagePetals(id,options.motion),true);
      a.pages.arrive(id);
    }));
    later((stops.length-1)*340+rhythm.interval+850,()=>stopPerformance(true));
  };
  const waitingScene=()=>{
    const talk=id==='lively'&&options.greetClip==='auto';
    const sample=options.style===1?'mhm':'here';
    const detail=talk?'等得久了，偶尔来陪你说句话。':
      id==='gentle'?'把花签留给你，等你来拆。':'我会安静地陪着你，等这一页写完。';
    previewScene(2,talk && state.hasVoicePack && options.voice && options.greet ? voice[sample] : rhythm.note(id),detail);
    if(talk)line(sample);
    sparkle(Math.ceil(rule.petals/2));
    later(talk?Math.max(2050,1000*duration[sample]+120):1650,pagesScene);
  };
  if(start===3)return pagesScene();
  if(start===2)return waitingScene();
  const greeting=salutation(id),immediate=start===1,early=immediate&&options.effects;
  previewScene(0,voice[greeting],id==='daily'?'早、午、晚，各有一句问候。':'打开一页新对话。');
  sparkle(rule.petals);
  cue('hello');
  // The short lead-in is 296 ms. The typing chapter deliberately enters
  // before it ends so the reserved and kept greetings can be compared.
  if(!options.effects)line(greeting);
  else if(!early||rule.typing==='keep')later(315,()=>line(greeting));
  later(immediate?155:810,()=>{
    const hush=rule.typing==='fade'||(rule.typing==='reserve'&&early);
    if(hush)stopPlayers(true);
    previewScene(1,hush?'第一行字落下了。':voice[greeting],early?note.early:note.typing);
    if(rule.typing==='keep')sparkle(Math.ceil(rule.petals/2));
  });
  later(Math.max(2380,1000*duration[greeting]+440),waitingScene);
}
function acceptCompanion(skip=false) {
  const a=audition;
  if(!a||state.busy||a.pending||(!a.id&&!skip))return;
  quiet();
  if(a.first){
    a.pending=true;
    syncInvitation();
    send('chooseCompanion',{id:skip?'skip':a.id});
    return;
  }
  const value={};
  if(a.chosen)value.companionship=a.id;
  if(a.pauseEdited)value.companionPaused=a.paused;
  dismiss();
  patch('options',value);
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
    <div class="soundhead">
      <div class="pack"><button data-act="voices">${icon('Download',15)}获取中文原声</button><small>从米哈游下载并校验，保存在本机。</small></div>
      <span>爱莉希雅 · 宴宁中文原声</span>${volume()}
    </div>
    <div class="soundPrefs">
      <section>
        ${toggle('options','voice','Codex 自动语音')}
        ${choice('style',[[0,'完整语音'],[1,'只听语气词']])}
        ${toggle('options','greet','开启问候')}
        ${chooseClip('greetClip','问候选段')}
        ${toggle('options','finish','任务完成')}
        ${chooseClip('finishClip','收笔选段')}
        ${toggle('options','effects','月露 · 水晶音效')}
        <div class="soundlist effects">
          ${sounds.map(([id,name])=>`<button data-sfx="${id}" aria-pressed="false" aria-label="试听${id.startsWith('page')?'切页音 · ':''}${name}" title="${id.startsWith('page')?'切页音 · ':''}${name}">${icon('Play',14)}${name}</button>`).join('')}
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
  setText($('#status'),state.status);
  $('#status').title=state.status;
  const name=rhythm.resolve(options.companionship).name;
  setText($('.companionLink span'),options.companionPaused?'已暂停 · '+name:name);
  const apply=$('[data-act=apply]');
  setText(apply,state.isElysia?'应用并打开 Codex':'切换到爱莉主题');
  for(const el of $$('[data-act=apply],[data-act=pause],[data-act=advanced],[data-act=voices]'))el.disabled=state.busy;
  const mode=$('[data-act=mode]');
  setIcon(mode,options.mode==='auto'?'Monitor':night()?'Moon':'Sun');
  const modeDesc={auto:'跟随系统',day:'日间',night:'月下'};
  mode.title=modeDesc[options.mode]+'，切换到'+modeDesc[nextMode()];
  mode.setAttribute('aria-label',mode.title);
  for(const b of $$('[data-act=mute]')){
    b.title=album.muted?'取消工坊静音':'工坊静音';
    b.setAttribute('aria-label',b.title);
    pressed(b,album.muted);
    setIcon(b,album.muted?'VolumeX':'Volume2');
  }
  if(audition)syncInvitation();
  for(const b of $$('[data-pref]'))b.checked=state[b.dataset.scope][b.dataset.pref];
  for(const b of $$('[data-setting]'))pressed(b,String(options[b.dataset.setting])===b.dataset.val);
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
    const timed=select.dataset.clip==='greetClip'&&options.companionship==='daily'&&!options.style&&state.studioCaptions;
    setText(select.options[0],timed?'随时段问候':'自动轮换');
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
    case 'companion':invitation();break;
    case 'chooseCompanion':acceptCompanion();break;
    case 'skipChoice':acceptCompanion(true);break;
    case 'rehearse':if(audition.running)quiet();else rehearse(audition.id);break;
    case 'sampleLine':{
      if(b.hidden || !audition?.id || quietReason() || !state.hasVoicePack)break;
      if(b.classList.contains('speaking')){quiet();restingNote();break}
      const id=salutation(audition.id);
      speak(id,b,false);
      if(speaking===id){
        previewScene(0,voice[id],'只听这一句，自动问候仍保持关闭。');
        b.innerHTML=icon('Pause',15)+'停止试听';
        b.setAttribute('aria-pressed','true');
      }
      break;
    }
    case 'voices':
      quiet();
      if(audition)audition.fetching=true;
      send('voices');break;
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
    case 'close':
      if(audition)dismiss();
      else {dismiss();effect('close')}
      break;
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button,[data-act]');
  if(!b){
    if(e.target===panel){if(audition?.first)quiet();else dismiss()}
    return;
  }
  if(b.disabled||panel.open&&!panel.contains(b))return;
  const {page,act,audio,choice,setting,val,sfx,companion,trial}=b.dataset;
  if(companion){audition.chosen=true;return rehearse(companion)}
  if(trial!=null)return rehearse(audition.id,Number(trial));
  if(page!=null){
    if(panel.open){dismiss();turn(+page)}
    else if(+page!==index())turn(+page);
    else full();
  }
  else if(audio)speak(audio,b,false);
  else if(sfx){
    const same=speaking===sfx;
    quiet();
    if(same||document.hidden)return;
    if(!options.volume)tell('音量为零，调高后再试试');
    else if(album.muted||!options.effects||options.motion===3)tell('请打开提示音，并退出静音和沉浸模式');
    else playClip(sfx,b);
  }
  else if(choice){
    dismiss();
    const idx=parseInt(choice,10);
    const wantNight=choice.endsWith('n');
    turn(idx,pages[idx].dark&&wantNight!==night()?(wantNight?'night':'day'):undefined);
  }
  else if(setting){
    quiet();
    patch('options',{[setting]:['style','motion'].includes(setting)?Number(val):val});
    effect('wax');
  }
  else if(act)handle(act,b);
});
panel.addEventListener('cancel',e=>{
  e.preventDefault();
  if(audition?.first)quiet();else dismiss();
});
panel.addEventListener('change',e=>{
  const b=e.target,{scope,pref,clip,scene}=b.dataset;
  if(b.hasAttribute('data-pause-companion')){
    quiet();
    audition.paused=b.checked;
    audition.pauseEdited=true;
    syncInvitation();
  }else if(pref){
    if(pref==='voice'||pref==='greet'||pref==='finish')quiet();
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
  if(!sky.hidden&&!sky.classList.contains('away')){if(e.key==='Escape')leaveBook();return}
  if(e.metaKey||e.ctrlKey||e.altKey||e.target.matches('input,select,textarea')||e.repeat)return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
    const dir=e.key==='ArrowLeft'?-1:1;
    if(!panel.open){e.preventDefault();turn(index()+dir)}
    else if(tab==='full'&&!$('.zoomed'))handle(dir<0?'prevfull':'nextfull');
    else if(tab==='companion'&&e.target.matches('[data-companion]')){
      e.preventDefault();
      const list=$$('[data-companion]');
      list[(list.indexOf(e.target)+dir+list.length)%list.length].focus();
    }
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
  const settingsChanged=!first&&(
    state.hasVoicePack!==next.hasVoicePack || album.muted!==next.album.muted || state.still!==next.still ||
    ['companionship','companionPaused','volume','style','effects','voice','greet','greetClip','motion','petals'].some(key=>options[key]!==next.options[key])
  );
  if(audition?.running && next.status!==state.status && !next.busy)audition.failed=true;
  if(settingsChanged||upgraded&&!first)quiet();
  state=next;options=state.options;album=state.album;
  if(audition?.first && !state.needsInvitation)dismiss();
  if(audition){
    if(audition.fetching&&!state.busy){
      audition.fetching=false;
      audition.failed=!state.hasVoicePack;
    }
    if(audition.pending&&!state.busy){
      audition.pending=false;
      audition.failed=true;
    }
    if(!audition.pauseEdited)audition.paused=options.companionPaused;
    if(!audition.first&&!audition.chosen&&audition.id!==options.companionship){
      audition.id=options.companionship;
      restingNote();
    }
  }
  if(upgraded){
    Object.assign(voice,state.studioCaptions);
    Object.assign(duration,state.studioDurations);
    if(!first) {
      setText($('.spoken'),voice[current().song]);
      if(tab==='sounds') whispers();
    }
  }
  if(first)return ready();
  if(reduced()&&!sky.hidden)leaveBook(true);
  sync();
};
window.addEventListener('blur',quiet);
window.addEventListener('pagehide',quiet);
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
