// The workshop's selection belongs to the reading page. Never persist
// an automatic match or change another surface when following navigation.
function elyScenePicture(prefs, scene, night) {
  if (scene === "task") return prefs.pic;
  const home = prefs.homePic && prefs.homePic !== "auto" ? prefs.homePic :
    (night && prefs.pic !== "moon" ? "moon" : prefs.pic === "back" ? "letter" : "back");
  if (scene === "home") return home;
  if (prefs.dotPic && prefs.dotPic !== "auto") return prefs.dotPic;
  return ["cat","reading","heart"].find(id => id !== prefs.pic && id !== home);
}

// Keep the application's editor, project picker, title buttons and sidebar in place.
// Only data owned by this module is shared with the native workshop.
function createElyDesk({prefs, bank, urls, letterFont, ensure, cleanup, key, loadPortrait}) {
  const root = document.documentElement;
  const events = new AbortController();
  const listen = (el, name, fn, opts={}) => el.addEventListener(name,fn,{
    ...(typeof opts === "boolean" ? {capture:opts} : opts), signal:events.signal
  });
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    el.dataset.dreamOwned = "true";
    el.className = cls;
    if (text) el.textContent = text;
    return el;
  };
  const button = (name, label, text) => {
    const b = make("button", "", text);
    b.type = "button";
    b.title = label;
    b.setAttribute("aria-label",label);
    b.dataset.elyAction = name;
    return b;
  };
  const url = name => urls[name];
  const plates = {
    back:{name:"回眸", night:"nocturne", greet:"miss", intro:"Miss Me?",
      line:"刚才，好像听见有人叫我的名字。",
      letter:"走到花廊的尽头，我突然很想回头看看。你果然还在那里呢。我猜，你也在等我回头，对不对？",
      end:"下次想我的时候，就悄悄叫我一声。精灵的耳朵，可是很灵的。"},
    letter:{name:"来信", night:"billet", greet:"welcome", intro:"Dear Ely,",
      line:"这封信我写了三遍。最后只留了一句。",
      letter:"第一次写的是「见字如晤」，写完就忍不住笑了。第二次呢，信纸都写满了，还没说到最想说的那一句。",
      end:"第三次，我写下了你的名字。然后在旁边，画了一颗心。"},
    morning:{name:"晨安", greet:"morning", intro:"Good Morning",
      line:"路过花店的时候，第一枝百合刚好开了。",
      letter:"花瓣上还挂着一点点露水呢。出门的时候我走得特别慢，生怕它掉了。结果呀，一见到你，光顾着招手，还是把它晃掉了。",
      end:"今天的第一朵花，连同这个有点笨拙的早安，都送给你啦。"},
    reading:{name:"共读", greet:"rely", intro:"Side by Side",
      line:"下次见面，就从这一页读起。",
      letter:"刚才那一页，我其实读了三遍。第一次是因为句子很漂亮，第二次是想念给你听。至于第三次嘛……我发现你读到喜欢的地方，嘴角会偷偷翘起来。",
      end:"我把丝带夹在这儿。你慢慢读，我再偷偷看一会儿。"},
    heart:{name:"收笔", greet:"finish", intro:"For You",
      line:"我把今天最漂亮的那一点晚霞，偷偷藏在手心里了。",
      letter:"你刚刚停下来的时候，靠在椅背上，长长地舒了一口气。我就知道，那件让你来回琢磨了好久的事，终于有了着落。",
      end:"先别急着翻到下一页。让我好好看看，今天这么了不起的你。"},
    moon:{name:"晚安", greet:"rest", intro:"Good Night",
      line:"今晚的最后一颗星，先寄存在我这里。",
      letter:"月亮已经走到窗沿了。我替你把今天没写完的那半句话折了个角，这样，明天早上就不怕找不到它了。",
      end:"闭上眼睛吧。要是梦里有一条开满花的小路，记得走慢一点。我就在转弯的地方等你。"},
    cat:{name:"午后花房", greet:"found", intro:"P.S.",
      line:"今天还有一位小小的寄信人。",
      letter:"它非要在你的名字旁边，按一枚爪印。我刚想把信装好，它又伸出爪子，轻轻碰了一下我的脸。",
      end:"所以呀，要是信封上沾了一根白色的毛，你就知道是谁偷偷来过了。"}
  };
  let scene = "task";
  const pictureKey = () => scene === "task" ? "pic" : scene + "Pic";
  const picture = () => elyScenePicture(prefs, scene, root.dataset.elyPaper === "ink");
  const artKey = () => root.dataset.elyPaper === "ink" ? plates[picture()].night || picture() : picture();
  const companion = createElyCompanion({url, prefs, bank, root, listen, plates, artKey, picture,
    setGreeting: text => { greetingText.textContent = text; }
  });
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const control = make("div","ely-tools");
  control.id = "ely-controls";
  const day = button("light","切换日夜");
  const sound = button("sound","声音与问候");
  const focus = button("focus","专注阅读");
  const switcher = button("menu","花笺 · Elysia Atelier");
  const name = make("span","ely-name","花笺");
  const paths = {
    moon:"M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z",
    sun:"M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
    flower:"M12 13v9m0-2Q5 20 4 15q5 0 8 5m0 0q2-5 8-5-1 5-8 5M9 6a3 3 0 1 1 6 0 3 3 0 1 1 0 6 3 3 0 1 1-6 0 3 3 0 1 1 0-6M13 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0",
    voice:"M2 9h4l5-4v14l-5-4H2zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14",
    mute:"M2 9h4l5-4v14l-5-4H2zM16 9l6 6m-6 0 6-6",
    book:"M12 6C9 4 4 4 2 5v14q5-2 10 0 5-2 10 0V5q-5-2-10 1v13",
    play:"M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4",
    expand:"M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6",
    chevron:"M6 9l6 6 6-6"
  };
  function icon(code) {
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox","0 0 24 24");
    svg.setAttribute("aria-hidden","true");
    const path=document.createElementNS(svg.namespaceURI,"path");
    path.setAttribute("d",paths[code]);
    if (code==="flower") {
      for (let i=0;i<6;i++) {
        const petal=path.cloneNode();
        petal.setAttribute("d","M12 10Q7 6 12 1Q17 6 12 10Z");
        petal.setAttribute("transform","rotate("+i*60+" 12 12)");
        svg.append(petal);
      }
      path.setAttribute("d","M12 9l2 3-2 3-2-3Z");
    }
    svg.append(path);
    return svg;
  }
  function draw(b, code) {
    if (b.dataset.elyIcon === code) return;
    b.dataset.elyIcon = code;
    b.replaceChildren(icon(code));
  }
  focus.append(icon("book"));
  switcher.append(icon("flower"),name,icon("chevron"));
  control.append(focus,day,sound,switcher);
  const popup = make("section","ely-menu");
  popup.popover = "auto";
  popup.id = "ely-options";
  popup.setAttribute("aria-label","花笺 · Elysia Atelier");
  popup.setAttribute("role","dialog");
  for (const trigger of [switcher,sound]) {
    trigger.setAttribute("aria-haspopup","dialog");
    trigger.setAttribute("aria-controls",popup.id);
  }
  const cover = button("art","单独看画");
  cover.className="ely-cover";
  const coverTitle=make("span","ely-title");
  const coverPaper=make("span","ely-paper-name");
  cover.append(coverTitle,coverPaper,icon("expand"));
  const panel=make("div","ely-page");
  popup.append(cover,panel);
  const salutation = make("div","ely-greeting");
  const wording = make("div","ely-address","Dear Ely,");
  const headline = make("div","ely-hello");
  const greetingText = make("span","ely-line");
  const play = button("listen0","试听爱莉希雅中文原声");
  play.dataset.elyListen = "0";
  play.append(icon("play"));
  headline.append(greetingText,play);
  const subtitle = button("next","翻看下一句问候","今天，想一起创造点什么呢？");
  const chapter = make("div","ely-chapter");
  salutation.append(chapter,wording,headline,subtitle);
  const seal = button("letter","拆开爱莉的信");
  const stamp = make("img","");stamp.src=urls.seal;stamp.alt="";
  const inbox = make("span","","一封来自爱莉的信");
  seal.append(stamp,inbox);
  const expand = button("art","单独看画"); expand.append(icon("expand"));
  const portrait = make("div","ely-portrait");
  portrait.setAttribute("aria-hidden","true");
  const localAudio = make("input","");
  localAudio.type = "file";localAudio.accept="audio/*";
  let index = 0, tab = 0, line = 0, active = false, pending = null, quiet = false;
  let openStudio=false, placeFrame = 0, lastHome, destroyed = false;
  const labels = ["今天，想一起创造点什么呢？","这一笔，想留下怎样的你？","愿你的好奇心，一直有回声。"];
  const choices = {mode:["auto","day","night"],day:["wine","blush"],pic:Object.keys(plates),motion:[0,1,2,3],style:[0,1]};
  if (letterFont) document.fonts.add(letterFont);
  function palette(compact, dark) {
    active = compact;
    if (!compact) {
      delete root.dataset.elyPaper;
      return;
    }
    const paper = (prefs.mode==="auto" ? dark : prefs.mode==="night") ? "ink" : prefs.day;
    if(root.dataset.elyPaper!==paper)root.dataset.elyPaper=paper;
    const still = prefs.motion===0 || prefs.motion===3 || reduce.matches || root.dataset.reducedMotion==="true";
    const focusState = quiet || prefs.motion===3;
    if(root.dataset.elyStill!==String(+still))root.dataset.elyStill=String(+still);
    if(root.dataset.elyFocus!==String(+focusState))root.dataset.elyFocus=String(+focusState);
    return paper;
  }
  const wake = () => window.__elysiaOptionsChanged?.("changed");
  // One pending request and one disposable plate. The boot assets are owned
  // by the renderer and share its cleanup path, including the base portrait.
  let waiting = "", queued = "", supplied = "", portraitSrc = "", coverSrc = "";
  function requestArt() {
    const id = artKey();
    if (url(id)) { waiting = queued = ""; return; }
    if (waiting === id) return;
    waiting = queued = id;
    wake();
  }
  function supply(id, source) {
    if (destroyed || waiting !== id || artKey() !== id) return;
    const fresh = loadPortrait(source);
    const previous = supplied ? urls[supplied] : null;
    if (supplied) delete urls[supplied];
    supplied = id;
    urls[id] = fresh;
    waiting = queued = "";
    ensure();
    if (popup.matches(":popover-open")) paintCover();
    if (previous) URL.revokeObjectURL(previous);
  }
  function apply(change) {
    if ([pictureKey(),"style","greetClip","finishClip","voice","effects","finish","greet"].some(k=>k in change && prefs[k]!==change[k])) {
      companion.hush();
      companion.resetSelection();
    }
    Object.assign(prefs,change);
  }
  function commit(change) {
    apply(change);
    pending={...prefs};
    wake();
    ensure();
  }
  const group = (k,labels) => '<div class="ely-group">'+labels.map((text,i)=>
    '<button type="button" data-ely-action="'+k+':'+i+'" aria-pressed="'+(prefs[k]===choices[k][i])+'">'+text+'</button>').join("")+'</div>';
  const toggle = (k,text,checked=prefs[k]) => '<button type="button" class="ely-toggle" role="switch" aria-checked="'+checked+'" data-ely-action="toggle:'+k+'">'+text+'<i></i></button>';
  const row = (k,text) => '<button type="button" class="ely-row" data-ely-action="'+k+'">'+text+'</button>';
  const caption = text => '<div class="ely-caption">'+text+'</div>';
  const heads = ["画稿与纸色","动效","声音与问候"];
  function paintCover() {
    const id=artKey();
    if (url(id) && coverSrc!==url(id)) {
      coverSrc=url(id);
      cover.dataset.art=id;
      cover.style.setProperty("--ely-cover-art",'url("'+coverSrc+'")');
    }
    if (!url(id)) {
      coverSrc="";
      cover.style.removeProperty("--ely-cover-art");
      delete cover.dataset.art;
    }
    coverTitle.textContent=plates[picture()].name;
    coverPaper.textContent=({wine:"象牙酒红",blush:"瓷白玫瑰",ink:"月下蔷薇"})[root.dataset.elyPaper];
  }
  function paintPanel() {
    popup.dataset.paper=root.dataset.elyPaper;
    const pos = panel.scrollTop;
    requestArt();
    paintCover();
    const current = panel.contains(document.activeElement) ? document.activeElement.dataset.elyAction : null;
    let html='<div class="ely-head"><b>花笺</b><em>Elysia Atelier</em>'+row("close","关闭")+'</div><div class="ely-tabs">'+
      heads.map((t,i)=>'<button type="button" aria-pressed="'+(tab===i)+'" data-ely-action="tab:'+i+'">'+t+'</button>').join("")+'</div>';
    if (tab===0) {
      html += toggle("enabled","主题美化",true)+group("mode",["跟随客户端","日间","月下蔷薇"])+caption("日间纸色")+group("day",["象牙酒红","瓷白玫瑰"])+caption(({home:"新聊天画稿",dot:"伙伴聊天画稿",task:"对话画稿"})[scene])+'<div class="ely-picks">';
      if (scene!=="task") html+='<button type="button" data-ely-action="autoPic" aria-pressed="'+(prefs[pictureKey()]==="auto")+'">自动搭配</button>';
      for (const picture of ["morning","letter","reading","back","heart","moon","cat"]) {
        const i=choices.pic.indexOf(picture);
        html+='<button type="button" data-ely-action="pic:'+i+'" aria-pressed="'+(prefs[pictureKey()]===picture)+'">'+plates[picture].name+'</button>';
      }
      html+='</div>'+row("art","单独看画") + toggle("focus","专注阅读",quiet||prefs.motion===3);
    } else if(tab===1) {
      html+=caption("动效强度")+group("motion",["静谧","轻柔","绽放","沉浸"])+
        caption(["保留插画，暂停动画。","轻轻落下几片花瓣。","问候与完成时，花瓣散开。","收起人物、落瓣与自动声音。"][prefs.motion])+
        toggle("petals","问候时落瓣")+toggle("reward","完成时送花")+toggle("stamp","收藏时落印")+
        row("demo","预览完成反馈");
      if(reduce.matches||root.dataset.reducedMotion==="true")html+=caption("系统或客户端已启用减少动态效果。");
    } else {
      html+=toggle("voice","自动语音")+group("style",["中文原声","只听语气词"]);
      for(const [i,k] of ["greet","finish"].entries()){
        const custom=!!urls["custom"+i];
        const event=i?"完成":"问候";
        const options=Object.entries(companion.clips).filter(([id])=>companion.available(id))
          .map(([id,text])=>'<option value="'+id+'"'+(prefs[k+"Clip"]===id?" selected":"")+'>'+text+'</option>').join("");
        const clip=custom?'<span>本页已导入</span>':options?
          '<select aria-label="'+event+'原声" data-ely-clip="'+k+'Clip"><option value="auto">自动轮换</option>'+options+'</select>':'<span>未安装</span>';
        html+='<div class="ely-sample">'+toggle(k,event)+clip+row("listen"+i,"试听")+row((custom?"clear":"import")+i,custom?"还原":"导入")+'</div>';
      }
      html+=caption(Object.keys(companion.clips).some(companion.available)?"《崩坏3》爱莉希雅 · 中文配音 宴宁。导入仅在本页生效。":"在桌面工坊的「声音与问候」获取中文原声，或导入本页音频。")+toggle("effects","提示音与纸声")+
        caption("前台回复结束时响铃。自动完成语音每 10 分钟最多一次。")+
        '<div class="ely-audition">'+row("hello","问候")+row("mark","书签")+row("done","完成")+'</div>'+
        '<label>音量 <input aria-label="音量" type="range" min="0" max="100" value="'+Math.round(100*prefs.volume)+'"><output>'+Math.round(100*prefs.volume)+'%</output></label>';
    }
    panel.innerHTML=html+'<div class="ely-foot">'+row("studio","桌面工坊 ↗")+row("close","完成")+'</div>';
    panel.scrollTop=pos;
    if (current?.startsWith("tab:")) panel.scrollTop=0;
    if(current)popup.querySelector('[data-ely-action="'+current+'"]')?.focus({preventScroll:true});
  }
  function reportError(message="设置未保存，请在桌面工坊重新应用。") {
    const note=make("p","ely-caption",message);
    note.role="alert"; panel.prepend(note);
    if (!popup.matches(":popover-open")) popup.showPopover();
  }
  // The visible thread may occupy only part of main (e.g. with a review
  // pane). Observe only its viewport; a streaming answer must not cause a
  // continuous re-layout. Write the measured offsets on our own layer.
  const columnObserver=new ResizeObserver(schedule);
  let observedColumn;
  function watchColumn(node) {
    if (observedColumn===node) return;
    columnObserver.disconnect();
    observedColumn=node;
    if(node)columnObserver.observe(node);
  }
  function fitPortrait(area,bar) {
    if (!area || !portrait.isConnected) return;
    const col=observedColumn?.getBoundingClientRect() || area;
    const right=Math.min(area.right,col.right,innerWidth);
    const width=Math.max(0,right-Math.max(0,area.left,col.left));
    const split=width < area.width-1;
    const offsets={
      "--ely-top":Math.max(0,bar.bottom-area.top,col.top-area.top)+"px",
      "--ely-right":Math.max(0,area.right-right)+"px",
      "--ely-column":split ? width+"px" : "100%"
    };
    for(const [key,value] of Object.entries(offsets)){
      if(portrait.style.getPropertyValue(key)!==value)portrait.style.setProperty(key,value);
    }
    const narrow=split && width<684;
    if(portrait.hasAttribute("data-ely-narrow")!==narrow)portrait.toggleAttribute("data-ely-narrow",narrow);
  }
  function position() {
    placeFrame=0;
    if (!active||destroyed) return;
    // Only use an unoccupied stretch of native title bar. Re-evaluate after
    // route, Shell and window changes without moving any native control.
    const bar=[...document.querySelectorAll("header[data-app-shell-titlebar]")].find(el=>el.offsetWidth);
    if (!bar) {control.hidden=true;return}
    const bounds=bar.getBoundingClientRect();
    const area=(portrait.parentElement||document.querySelector("main[data-elysia-surface]"))?.getBoundingClientRect();
    const left=Math.max(105,area?.left||0);
    const rects=[...bar.querySelectorAll('button,a,[role="button"],input,[role="tab"],[data-elysia-bookmarks]')].filter(el=>el.offsetWidth&&el.checkVisibility()).map(el=>el.getBoundingClientRect()).filter(r=>r.bottom>bounds.top&&r.top<bounds.bottom).sort((a,b)=>b.right-a.right);
    const gap=width=>{
      let end=Math.min(innerWidth,bounds.right)-10;
      for (const b of rects) if(b.left<end+6&&b.right>end-width-6)end=b.left-8;
      return end-width>left+6 ? end : 0;
    };
    // Two 30px controls, two 3px gaps, and the 110px labelled button.
    // Keep four pixels for font rounding and another slot on task pages.
    const width=180+(focus.hidden?0:33);
    const full=gap(width),small=full||gap(36);
    fitPortrait(area,bounds);
    control.classList.toggle("ely-mini",!full);
    control.style.right=Math.max(8,innerWidth-(small||bounds.right)+2)+"px";
    control.style.top=Math.round(small?bounds.top+Math.max(3,(bounds.height-30)/2):bounds.bottom+5)+"px";

  }
  function schedule(){if(!placeFrame)placeFrame=requestAnimationFrame(position)}
  function suspend(){
    const point = switcher.getBoundingClientRect();
    const restore=button("resume","恢复主题美化","❀");
    restore.id="ely-restore";
    restore.style.cssText="position:fixed;z-index:30;right:"+Math.max(8,innerWidth-point.right)+"px;top:"+point.top+"px;width:30px;height:30px;color:inherit;cursor:pointer;font-size:20px;border-radius:50%;-webkit-app-region:no-drag";
    const change=pending;
    cleanup();
    let resume=false, saved=change;
    const destroy=()=>{restore.remove();delete window[key]};
    window[key]={cleanup(){destroy();return true},desk:{destroy,takeChange(){
      if(saved){const v=saved;saved=null;if(resume)wake();return v}
      if(resume){resume=false;return "resume"}
    },reportError(){restore.textContent="重试";restore.disabled=false}}};
    restore.onclick=()=>{restore.disabled=true;resume=true;wake()};
    document.body.append(restore);
    if(saved)wake();
  }
  function present(nextTab=0) {
    if (!active || !control.isConnected || control.hidden || document.hidden) return false;
    tab=nextTab;
    paintPanel();
    position();
    if(!popup.matches(":popover-open"))popup.showPopover();
    sound.setAttribute("aria-expanded",String(tab===2));
    panel.querySelector(".ely-tabs [aria-pressed=true]")?.focus({preventScroll:true});
    return true;
  }
  function action(e) {
    const target=e.target.closest?.("[data-ely-action]");
    if (!target) return;
    e.stopPropagation();
    const [cmd,arg]=target.dataset.elyAction.split(":");
    if(cmd==="menu"||cmd==="sound"){
      if(popup.matches(":popover-open")&&tab===(cmd==="sound"?2:0)){popup.hidePopover();return}
      present(cmd==="sound"?2:0);return;
    }
    if(cmd==="close"){popup.hidePopover();return}
    if(cmd==="studio"){
      popup.hidePopover();
      openStudio=true;wake();return;
    }
    if(cmd==="tab"){
      if(tab===Number(arg))return;
      tab=Number(arg);paintPanel();panel.scrollTop=0;
      sound.setAttribute("aria-expanded",String(tab===2));
      companion.animate(panel.querySelector(".ely-tabs").nextElementSibling,
        [{opacity:.3,transform:"translateY(4px)"},{opacity:1,transform:"none"}],180);
      return;
    }
    if(cmd==="next"){
      subtitle.textContent=labels[++line%labels.length];
      companion.playChime("paper",false);
      companion.animate(subtitle,[{opacity:0,transform:"translateY(5px)"},{opacity:1,transform:"none"}],260);
      return;
    }
    if(cmd==="letter"){inbox.textContent="重读爱莉的信";companion.showLetter();return}
    if(cmd==="art"){popup.hidePopover();requestArt();companion.viewArt();return}
    if(cmd==="listen0"||cmd==="listen1"){companion.playVoice(Number(cmd.at(-1)));return}
    if(["hello","done","mark"].includes(cmd)){companion.playChime(cmd);return}
    if(cmd==="demo"){popup.hidePopover();companion.previewDone();return}
    if(cmd.startsWith("import")){index=Number(cmd.at(-1));localAudio.click();return}
    if(cmd.startsWith("clear")){
      const k="custom"+cmd.at(-1);companion.hush();URL.revokeObjectURL(urls[k]);delete urls[k];companion.resetSelection();ensure();paintPanel();return;
    }
    if(cmd==="light") {
      commit({mode:root.dataset.elyPaper==="ink"?"day":"night"});
      companion.playChime("star",false);
    }
    if(cmd==="focus"||arg==="focus") {
      quiet=!quiet;
      if(prefs.motion===3){quiet=false;commit({motion:1})}else ensure();
    } else if(cmd==="toggle") {
      if (arg==="enabled"){suspend();return}
      commit({[arg]:!prefs[arg]});
    } else if(cmd==="autoPic" && scene!=="task"){
      commit({[pictureKey()]:"auto"});
    } else if(Object.hasOwn(choices,cmd)){
      if(cmd==="motion")quiet=false;
      commit({[cmd==="pic"?pictureKey():cmd]:choices[cmd][Number(arg)],...(cmd==="day"?{mode:"day"}:{})});
    }
    if(cmd==="pic")companion.playChime("paper",false);
    if(cmd==="day"||cmd==="mode")companion.playChime("star",false);
    if(cmd==="toggle"&&arg==="effects")companion.playChime("wax",false);
    if (popup.matches(":popover-open"))paintPanel();
  }
  listen(localAudio,"change",()=>{
    const file=localAudio.files[0];localAudio.value="";
    if(!file)return;
    if(!file.type.startsWith("audio/")||file.size>12*1024*1024){reportError("请选择 12 MB 以内的音频片段。");return}
    const src=URL.createObjectURL(file),probe=new Audio(),k="custom"+index;
    probe.onerror=()=>{URL.revokeObjectURL(src);if(!destroyed)reportError("当前音频格式无法播放。")};
    probe.onloadedmetadata=()=>{
      if(destroyed){URL.revokeObjectURL(src);return}
      companion.hush();
      if(urls[k])URL.revokeObjectURL(urls[k]);
      urls[k]=src;companion.resetSelection();ensure();paintPanel();
    };
    probe.src=src;
  });
  for(const n of [control,popup,seal,expand,salutation])listen(n,"click",action);
  listen(popup,"change",e=>{
    const field=e.target.dataset.elyClip;
    if(!["greetClip","finishClip"].includes(field))return;
    if(e.target.value==="auto" || companion.available(e.target.value))commit({[field]:e.target.value});
  });
  listen(popup,"input",e=>{
    if(e.target.type!=="range")return;
    commit({volume:Number(e.target.value)/100});
    e.target.nextElementSibling.textContent=e.target.value+"%";
  });
  listen(popup,"beforetoggle",e=>{
    const open=e.newState==="open";
    switcher.setAttribute("aria-expanded",String(open));
    sound.setAttribute("aria-expanded",String(open && tab===2));
    if(!open) companion.hush();
    else panel.scrollTop=0;
  });
  listen(window,"resize",schedule);
  listen(reduce,"change",ensure);
  const completion = createElyCompletionTracker(listen, companion.done);
  function refresh({compact,main,home,homeMode,titleHost,thread,dot,auxiliaryPage}) {
    if(!compact||!main) {
      for(const el of [control,popup,portrait,salutation,seal,expand])el.remove();
      watchColumn(null);companion.update();lastHome=null;completion.reset();
      return;
    }
    if(!control.isConnected) document.body.append(control,popup);
    const previousScene=scene;
    scene=main.dataset.elysiaSurface || "task";
    control.hidden=false;
    const night=root.dataset.elyPaper==="ink";
    if (popup.matches(":popover-open") && (scene!==previousScene || popup.dataset.paper!==root.dataset.elyPaper)) paintPanel();
    const reading=root.dataset.elyFocus==="1";
    draw(day,night?"sun":"moon");
    draw(sound,prefs.effects||prefs.voice?"voice":"mute");
    focus.hidden=!thread&&!dot&&!quiet;
    focus.setAttribute("aria-pressed",String(reading));
    if(reading)name.textContent!=="专注中"&&(name.textContent="专注中");
    else if(name.textContent!=="始源花海")name.textContent="始源花海";
    const canShow=!reading&&!auxiliaryPage;
    watchColumn(canShow && !home ? dot || thread : null);
    if(canShow&&(home||thread||dot)){
      const art=artKey();
      requestArt();
      if(url(art) && portraitSrc!==url(art)){
        portraitSrc=url(art);
        portrait.style.setProperty("--ely-art-source",'url("'+portraitSrc+'")');
        portrait.dataset.art=art;
      }else if(!url(art) && portraitSrc){
        portraitSrc="";
        portrait.style.removeProperty("--ely-art-source");
        delete portrait.dataset.art;
      }
      if(portrait.parentElement!==main)main.prepend(portrait);
    }else portrait.remove();
    const codex=canShow&&home&&homeMode==="codex";
    if(codex&&titleHost) {
      const chosen=plates[picture()];
      if (salutation.dataset.pic!==picture()) {
        salutation.dataset.pic=picture();
        chapter.textContent="一日花笺　·　"+chosen.name;
        wording.textContent=chosen.intro;
        line=0;
        labels[0]=chosen.line;
        subtitle.textContent=chosen.line;
        inbox.textContent="一封来自爱莉的信";
      }
      const greeting=companion.voiceLine();
      if(greetingText.textContent!==greeting)greetingText.textContent=greeting;
      if(salutation.nextElementSibling!==titleHost)titleHost.before(salutation);
    }else salutation.remove();
    if(codex){
      if(seal.parentElement!==main)main.append(seal,expand);
      if(!lastHome && !document.hidden && document.hasFocus() && root.dataset.dreamPower==="active") {
        const editor=[...home.querySelectorAll('[contenteditable="true"]')].find(el=>el.clientWidth && el.checkVisibility());
        if(editor && !elyHasDraft(editor))companion.greet();
        if(editor)lastHome=home;
      }
    } else {seal.remove();expand.remove()}
    if(!codex)lastHome=null;
    completion.track(thread,main);
    companion.update();
    schedule();
  }
  return {
    palette, refresh, present, supply, mark:companion.mark,
    takeChange(){
      if (pending) {const x=pending;pending=null;if(openStudio || queued)wake();return x}
      if (openStudio) {openStudio=false;if (queued)wake();return "studio"}
      if (queued) {const id=queued;queued="";return "art:"+id}
    },
    receive(values){apply({...values,...pending});ensure();if(popup.matches(":popover-open"))paintPanel()},
    reportError,
    destroy(){
      destroyed=true;
      events.abort();columnObserver.disconnect();cancelAnimationFrame(placeFrame);completion.reset();
      companion.destroy();
      if (supplied) URL.revokeObjectURL(urls[supplied]);
      if (letterFont) document.fonts.delete(letterFont);
      for(const el of [control,popup,portrait,salutation,seal,expand])el.remove();
      for(const k of ["custom0","custom1"])if(urls[k])URL.revokeObjectURL(urls[k]);
      for(const attr of ["elyPaper","elyStill","elyFocus"])delete root.dataset[attr];
    }
  };
}

// The native suggestion widget contributes real text even inside an empty
// paragraph. Ignore only its non-editable hint, never an adjacent draft.
function elyHasDraft(editor) {
  if (!editor) return false;
  if (typeof editor.value === "string") return !!editor.value.trim();
  if (!editor.textContent.trim()) return false;
  const hint = '[data-cumberbatch][aria-hidden="true"][contenteditable="false"]';
  if (!editor.querySelector(hint)) return true;
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.textContent.trim() && !node.parentElement.closest(hint)) return true;
  }
  return false;
}

// Cached threads and their editors stay mounted. Observe transitions on the
// current turn only, never the presence of text in an already finished turn.
function createElyCompletionTracker(listen, done) {
  const stop = '[data-testid="stop-button"],button[aria-label="停止"],button[aria-label="Stop" i],button[aria-label="停止流式传输"],button[aria-label="Stop generating" i],button[aria-label="停止生成"],button[aria-label="停止回答"]';
  const visible = node => node.clientWidth > 0 && node.checkVisibility();
  const anyVisible = (node, selector) => [...node.querySelectorAll(selector)].some(visible);
  const lastTurn = thread => [...thread.querySelectorAll("[data-turn-key]")].at(-1);
  const final = '[data-final-response="true"],[data-local-conversation-final-assistant] [data-final-response]:not([data-final-response="false"])';
  let active, timer;
  function reset() {
    clearTimeout(timer);
    active = null;
  }
  listen(window, "blur", reset);
  listen(document, "visibilitychange", reset);
  listen(document, "click", event => {
    const target = event.target.closest?.(stop);
    if (target && active?.thread.contains(target)) {
      active.stopped = true;
      clearTimeout(timer);
    }
  }, true);
  function track(thread, main) {
    if (!thread || main.dataset.elysiaSurface !== "task" || document.hidden || !document.hasFocus()) return reset();
    const turn = lastTurn(thread);
    if (!turn) return reset();
    const key = turn.dataset.turnKey;
    if (active?.thread !== thread || active.key !== key) {
      reset();
      active = {thread, key};
    }
    if (active.stopped || active.finished) return;
    const footer = thread.querySelector("[data-thread-scroll-footer]") || thread;
    const state = turn.querySelector("[data-talvt-turn-state]")?.dataset.talvtTurnState;
    if (state === "cancelled") { active.stopped = true; return; }
    const busy = state === "in_progress" || anyVisible(footer, stop);
    const complete = !!turn.querySelector(final) || state === "complete";
    const response = turn.querySelector("[data-response-update-turn],[data-live-response-surface]");
    if (complete && !active.observed) { active.finished = true; return; }
    if (busy || (!complete && response)) {
      active.observed = true;
      active.legacy = busy && !response && !state && anyVisible(footer, '[data-testid="stop-button"]');
      return;
    }
    // Older hosts provide only a stop button and a finished markdown body.
    if (!complete && !(active.legacy && turn.querySelector("[data-markdown-text-style],.markdown"))) return;
    active.finished = true;
    timer = setTimeout(() => {
      if (!thread.isConnected || !visible(thread) || document.hidden || !document.hasFocus() ||
          main.dataset.elysiaSurface !== "task") return;
      const latest = lastTurn(thread);
      if (!latest || latest.dataset.turnKey !== key) return;
      if (complete && !latest.querySelector(final + ',[data-talvt-turn-state="complete"]')) return;
      // data-request-input-activity-root wraps every normal conversation.
      // Only actual request controls, approvals or errors block the cue.
      if (anyVisible(main, '[role="alertdialog"],[data-codex-approval-surface],[data-request-input-submit],[data-request-input-dismiss]') ||
          anyVisible(thread, stop) || anyVisible(latest, '[role="alert"]')) return;
      const editor = [...thread.querySelectorAll('[contenteditable="true"][role="textbox"],[data-codex-composer="true"],textarea')].find(visible);
      if (elyHasDraft(editor)) return;
      done();
    }, 550);
  }
  return {track, reset};
}
