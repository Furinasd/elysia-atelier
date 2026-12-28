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

// React can reuse a thread scroller for a new conversation. Prefer the
// active composer's opaque identity. Missing identity during a transition
// never counts as a second page. Do not read or persist message text.
function elyRouteKey({home, homeMode, thread, dot, auxiliaryPage}) {
  if (auxiliaryPage) return {page:auxiliaryPage};
  if (dot) return {page:"dot", id:dot.closest("[data-conversation-id]")?.dataset.conversationId};
  if (home) return {page:"home", id:homeMode};
  if (!thread) return null;
  // A cached page can leave a zero-height composer portal in the main
  // surface. Resolve only inside the scroller we have already verified.
  const id = thread.querySelector("[data-above-composer-conversation-id]")?.dataset.aboveComposerConversationId ||
    thread.querySelector("[data-response-update-thread]")?.dataset.responseUpdateThread ||
    thread.querySelector("[data-response-annotation-conversation]")?.dataset.responseAnnotationConversation ||
    document.querySelector('[data-app-action-sidebar-thread-active="true"]')?.dataset.appActionSidebarThreadId;
  return {page:"task", id:id?.replace(/^local:/, "")};
}

function createElyNavigation(arrive) {
  let previous;
  return (route, canRespond) => {
    if (!route) return;
    const changed = previous && (previous.page !== route.page ||
      (previous.id && route.id && previous.id !== route.id));
    if (!previous || route.id || previous.page !== route.page) previous = route;
    if (changed && canRespond) arrive();
  };
}

// The sound belongs to a confirmed route. Its decorative layer belongs to
// the new response. Wait briefly for the two to agree, never read a message
// body and don't carry a late animation into the next conversation.
function createElyTurnPaint(review) {
  let frame, timer;
  const cancel = () => {
    if (frame) cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = timer = null;
  };
  const queue = (thread, id, paint) => {
    cancel();
    if (!id) return;
    const started = performance.now();
    const attempt = () => {
      frame = null;
      if (document.hidden || !document.hasFocus() || !thread.isConnected ||
          performance.now() - started > 340) return;
      const marker = thread.querySelector("[data-response-update-thread],[data-response-annotation-conversation]");
      const response = marker?.dataset.responseUpdateThread || marker?.dataset.responseAnnotationConversation;
      const current = thread.querySelector("[data-above-composer-conversation-id]")?.dataset.aboveComposerConversationId;
      if (current && current.replace(/^local:/, "") !== id) return;
      if (response?.replace(/^local:/, "") !== id || !marker.getClientRects().length ||
          !thread.clientHeight || thread.closest('[inert],[aria-hidden="true"]')) {
        timer = setTimeout(() => { frame = requestAnimationFrame(attempt); }, 24);
        return;
      }
      if (review(thread, id)) paint();
    };
    frame = requestAnimationFrame(attempt);
  };
  return {queue, cancel};
}

// Keep the application's editor, project picker, title buttons and sidebar in place.
// Only data owned by this module is shared with the native workshop.
function createElyDesk({prefs, bank, urls, letterFont, bellBlob, reviewTurn, ensure, cleanup, key, loadPortrait}) {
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
      line:"刚才，好像听见有人叫我的名字。", again:"咦，怎么一回头，你又不作声了？",
      reply:{daily:"走吧。下一段花廊，我们并肩走。", lively:"那就换我来叫你吧。Ely，听见了吗？", gentle:"不出声也好，陪我听听风吧。"},
      letter:"走到花廊的尽头，我突然很想回头看看。你果然还在那里呢。我猜，你也在等我回头，对不对？",
      end:"下次想我的时候，就悄悄叫我一声。精灵的耳朵，可是很灵的。"},
    letter:{name:"来信", night:"billet", greet:"welcome", intro:"Dear Ely,",
      line:"这封信我写了三遍。最后只留了一句。", again:"透过信纸，能看见背面的小红心吗？",
      reply:{daily:"拆开吧。这一页，留给今天的你。", lively:"再数一数。给你的那一面，还藏了一颗。", gentle:"等你有空的时候，再拆开就好。"},
      letter:"第一次写的是「见字如晤」，写完就忍不住笑了。第二次呢，信纸都写满了，还没说到最想说的那一句。",
      end:"第三次，我写下了你的名字。然后在旁边，画了一颗心。"},
    morning:{name:"晨安", greet:"morning", intro:"Good Morning",
      line:"路过花店的时候，第一枝百合刚好开了。", again:"我把花放在了离你最近的那扇窗边。",
      reply:{daily:"每次抬起头，都能看见它了。", lively:"闻到香气了吗？猜猜我站在哪边。", gentle:"让它静静地陪你一会儿吧。"},
      letter:"花瓣上还挂着一点点露水呢。出门的时候我走得特别慢，生怕它掉了。结果呀，一见到你，光顾着招手，还是把它晃掉了。",
      end:"今天的第一朵花，连同这个有点笨拙的早安，都送给你啦。"},
    reading:{name:"共读", greet:"rely", intro:"Side by Side",
      line:"下次见面，就从这一页读起。", again:"这儿有两条丝带，猜猜哪条是你的？",
      reply:{daily:"一条记着你读到的地方，一条记着我的。", lively:"粉色的？答错啦。两条系在一起才是。", gentle:"你先读，读到喜欢的地方再叫我。"},
      letter:"刚才那一页，我其实读了三遍。第一次是因为句子很漂亮，第二次是想念给你听。至于第三次嘛……我发现你读到喜欢的地方，嘴角会偷偷翘起来。",
      end:"我把丝带夹在这儿。你慢慢读，我再偷偷看一会儿。"},
    heart:{name:"收笔", greet:"finish", intro:"For You",
      line:"我把今天最漂亮的那一点晚霞，偷偷藏在手心里了。", again:"手伸出来，接好哦。",
      reply:{daily:"摊开手，就能看见今天的颜色了。", lively:"呀，指尖也染上了粉色。和我一样呢。", gentle:"这点暖意，你可以多留一会儿。"},
      letter:"你刚刚停下来的时候，靠在椅背上，长长地舒了一口气。我就知道，那件让你来回琢磨了好久的事，终于有了着落。",
      end:"先别急着翻到下一页。让我好好看看，今天这么了不起的你。"},
    moon:{name:"晚安", greet:"rest", intro:"Good Night",
      line:"今晚的最后一颗星，先寄存在我这里。", again:"我把它缝在了你的枕头一角。",
      reply:{daily:"明早醒来，把第一个梦讲给我听吧。", lively:"现在，闭上眼。有没有看见我在招手？", gentle:"要是困了，就让这句话陪你入梦。"},
      letter:"月亮已经走到窗沿了。我替你把今天没写完的那半句话折了个角，这样，明天早上就不怕找不到它了。",
      end:"闭上眼睛吧。要是梦里有一条开满花的小路，记得走慢一点。我就在转弯的地方等你。"},
    cat:{name:"午后花房", greet:"found", intro:"P.S.",
      line:"今天还有一位小小的寄信人。", again:"它在信封上踩了两朵梅花。",
      reply:{daily:"等墨干了，我们就把信收好。", lively:"一朵送你，一朵……哎呀，它又踩了一朵！", gentle:"小家伙睡着了。我们轻一点。"},
      letter:"它非要在你的名字旁边，按一枚爪印。我刚想把信装好，它又伸出爪子，轻轻碰了一下我的脸。",
      end:"所以呀，要是信封上沾了一根白色的毛，你就知道是谁偷偷来过了。"}
  };
  let scene = "task";
  const pictureKey = () => scene === "task" ? "pic" : scene + "Pic";
  const picture = () => elyScenePicture(prefs, scene, root.dataset.elyPaper === "ink");
  const artKey = () => root.dataset.elyPaper === "ink" ? plates[picture()].night || picture() : picture();
  const companion = createElyCompanion({url, prefs, bank, bellBlob, root, listen, plates, artKey, picture,
    setGreeting: text => { greetingText.textContent = text; },
    awaiting: () => hasQuestion(), onFlower: flower, onStatus:updateStatus
  });
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const control = make("div","ely-tools");
  control.id = "ely-controls";
  const switcher = button("menu","水晶花徽 · 陪伴与花笺设置");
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
  const crest = make("span","ely-crystal");
  crest.setAttribute("aria-hidden","true");
  crest.innerHTML = '<svg viewBox="-26 -26 52 52"><defs>' +
    '<linearGradient id="ely-alloy" x1="0" x2="1" y1=".2" y2=".8"><stop stop-color="#ffe2bb"/><stop offset=".5" stop-color="#c17854"/><stop offset="1" stop-color="#f3ce96"/></linearGradient>' +
    '<linearGradient id="ely-glass" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#fff3ef"/><stop offset=".45" stop-color="#f492b5"/><stop offset="1" stop-color="#92254e"/></linearGradient>' +
    '<path id="ely-facet" d="M0 2Q-12-8 0-24Q11-11 0 2L0-17Z"/></defs>' +
    '<g fill="url(#ely-glass)" stroke="url(#ely-alloy)" stroke-width=".9">' +
    Array.from({length:6}, (_,i)=>'<use href="#ely-facet" transform="rotate('+i*60+')"/>').join("") +
    '</g><path d="M0-12 2-3 10 0 2 3 0 12 -2 3 -10 0 -2-3Z" fill="#fff4d2" stroke="url(#ely-alloy)" stroke-width=".8"/>' +
    '<path d="M0-5 3 0 0 5 -3 0Z" fill="#be345f" stroke="none"/></svg>';
  switcher.append(crest,name,icon("chevron"));
  control.append(switcher);
  const popup = make("section","ely-menu");
  popup.popover = "auto";
  popup.id = "ely-options";
  popup.setAttribute("aria-label","花笺 · Elysia Atelier");
  popup.setAttribute("role","dialog");
  switcher.setAttribute("aria-haspopup","dialog");
  switcher.setAttribute("aria-expanded","false");
  switcher.setAttribute("aria-controls",popup.id);
  const cover = button("art","单独看画");
  cover.className="ely-cover";
  const coverTitle=make("span","ely-title");
  const coverPaper=make("span","ely-paper-name");
  cover.append(coverTitle,coverPaper,icon("expand"));
  const panel=make("div","ely-page");
  const usage=createElyUsage({listen,panel,make});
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
  portrait.append(make("i","ely-dewdrop"));
  const localAudio = make("input","");
  localAudio.type = "file";localAudio.accept="audio/*";
  let index = 0, tab = 0, line = 0, active = false, pending = null, quiet = false;
  let openStudio=false, placeFrame = 0, lastHome, destroyed = false;
  const navigation = createElyNavigation(companion.arrive);
  const turnPaint = createElyTurnPaint(reviewTurn);
  let turnThread, turnId;
  let previousEditor, noteWaiting = "", accentTimer;
  const margin = make("div","ely-margin");
  margin.setAttribute("aria-hidden","true");
  const sprig = make("div","ely-sprig");
  sprig.setAttribute("aria-hidden","true");
  sprig.innerHTML = `<svg viewBox="0 0 1000 580" preserveAspectRatio="none" focusable="false"><defs>
<linearGradient id="ely-bower-ruby" x2="0.9" y2=".85"><stop stop-color="#fff1d7"/><stop offset=".37" stop-color="#f595bb"/><stop offset=".65" stop-color="#b9245b"/><stop offset="1" stop-color="#ffcad1"/></linearGradient>
<symbol id="ely-bower-spark" viewBox="-10 -14 20 28"><path d="M0-14Q1-1 10 0Q1 1 0 14Q-1 1-10 0Q-1-1 0-14" fill="currentColor"/></symbol>
<g id="ely-bower-jewel">
<path d="M0-32 12 0 0 32 -12 0Z" fill="url(#ely-bower-ruby)" stroke="#eab4a4"/>
<path fill="#ffefdc" d="M0-32 2-3 -12 0Z" opacity=".95"/><path fill="#872953" d="M0 32 2-3 12 0Z" opacity=".77"/>
<path d="M0-32 2-3 0 32 M-12 0 2-3 12 0" fill="none" stroke="#fff9f0" stroke-width=".9"/>
</g>
</defs>
<g fill="none" stroke="currentColor" stroke-width=".95" opacity=".54">
<circle cx="756" cy="298" r="263"/><circle cx="756" cy="298" r="271" stroke-width=".55"/>
<circle cx="756" cy="298" r="285" stroke-dasharray=".1 8.1" stroke-linecap="round" stroke-width="1.8"/>
<path d="M-6 46Q324 102 518-12M-6 51Q310 112 524-12M0 64Q185 71 380-30"/>
<path d="M0 511Q448 559 558 241T1001 64M-1 514Q459 561 563 243T1001 61" opacity=".62"/>
<path d="M0 553C204 550 425 792 897 194M426 0V112M395 0V58M946 72V144M889 69V74"/>
</g>
<g fill="currentColor"><circle cx="426" cy="98" r="2"/><circle cx="395" cy="31" r="2"/><circle cx="946" cy="81" r="2"/></g>
<use href="#ely-bower-jewel" transform="translate(426 125) scale(.56)"/><use href="#ely-bower-jewel" transform="translate(395 61) scale(.23)"/><use href="#ely-bower-jewel" transform="translate(946 155) scale(.48)"/>
<use href="#ely-bower-spark" x="881" y="63" width="16" height="22"/><use href="#ely-bower-spark" x="518" y="166" width="15" height="25"/>
<g fill="url(#ely-bower-ruby)">
<path id="ely-bower-chip" d="M0 0Q6-26 31-23C16-17 23-2 0 0Z"/>
<use href="#ely-bower-chip" transform="translate(43 478) rotate(-15) scale(.71)"/>
<use href="#ely-bower-chip" transform="translate(460 215) rotate(55) scale(.48)"/>
<use href="#ely-bower-chip" transform="translate(520 284) rotate(-12) scale(.32)"/>
<use href="#ely-bower-chip" transform="translate(356 507) rotate(35) scale(.37)"/>
<use href="#ely-bower-chip" transform="translate(464 552) rotate(48) scale(.72)"/>
<use href="#ely-bower-chip" transform="translate(495 504) rotate(-30) scale(.33)"/>
<use href="#ely-bower-chip" transform="translate(38 129) rotate(23) scale(.42)"/>
</g>
<use href="#ely-bower-spark" x="479" y="182" width="14" height="24"/>
<use href="#ely-bower-spark" x="463" y="189" width="5" height="10"/>
<use href="#ely-bower-spark" x="35" y="279" width="10" height="20"/>
<use href="#ely-bower-spark" x="403" y="505" width="10" height="18"/>
<use href="#ely-bower-spark" x="536" y="429" width="18" height="32"/>
<use href="#ely-bower-spark" x="544" y="423" width="6" height="12"/>
</svg>`;
  // Only a deliberate tap advances the small exchange. A new plate starts
  // its own story without adding a timer, voice, or any editor observation.
  function showLine(plate, index) {
    line=index;
    const text=[plate.line,plate.again,plate.reply[prefs.companionship] || plate.reply.daily][line];
    subtitle.textContent=text;
    subtitle.setAttribute("aria-label",text+"　翻看下一句");
  }
  const choices = {companionship:ElyRhythm.styles,mode:["auto","day","night"],day:["wine","blush"],pic:Object.keys(plates),motion:[0,1,2,3],style:[0,1]};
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
    usage.quiet(focusState);
    if(root.dataset.elyStill!==String(+still))root.dataset.elyStill=String(+still);
    if(root.dataset.elyFocus!==String(+focusState))root.dataset.elyFocus=String(+focusState);
    root.toggleAttribute("data-ely-paused",prefs.companionPaused);
    return paper;
  }
  const wake = () => window.__elysiaOptionsChanged?.("changed");
  // One pending request and one disposable plate. The boot assets are owned
  // by the renderer and share its cleanup path, including the base portrait.
  let waiting = "", queued = "", supplied = "", portraitSrc = "", coverSrc = "";
  let failedArt;
  function requestArt(retry = false) {
    const id = artKey();
    if (url(id)) { waiting = queued = ""; failedArt = undefined; return; }
    if (waiting === id || (failedArt === id && !retry)) return;
    failedArt = undefined;
    waiting = queued = id;
    wake();
  }
  function supply(id, source) {
    if (destroyed || waiting !== id || artKey() !== id) return;
    if (!source) {
      waiting = queued = "";
      failedArt = id;
      if (!companion.artFailed()) reportError("画稿未能载入，请点「单独看画」重试。");
      return;
    }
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
    if ("companionship" in change && change.companionship !== prefs.companionship) {
      clearNote();
      clearAccent();
      completion.cancelWait();
      companion.resetSelection();
    }
    if ([pictureKey(),"style","greetClip","finishClip","voice","effects","finish","greet"].some(k=>k in change && prefs[k]!==change[k])) {
      companion.hush();
      companion.resetSelection();
    }
    Object.assign(prefs,change);
  }
  function commit(change) {
    apply(change);
    pending={...pending,...change};
    wake();
    ensure();
  }
  const group = (k,labels) => '<div class="ely-group">'+labels.map((text,i)=>
    '<button type="button" data-ely-action="'+k+':'+i+'" aria-pressed="'+(prefs[k]===choices[k][i])+'">'+text+'</button>').join("")+'</div>';
  const toggle = (k,text,checked=prefs[k]) => '<button type="button" class="ely-toggle" role="switch" aria-checked="'+checked+'" data-ely-action="toggle:'+k+'">'+text+'<i></i></button>';
  const row = (k,text) => '<button type="button" class="ely-row" data-ely-action="'+k+'">'+text+'</button>';
  const caption = text => '<div class="ely-caption">'+text+'</div>';
  const heads = ["画稿与纸色","动效","声音与问候","用量"];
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
  function updateStatus() {
    const state = panel.querySelector(".ely-mix");
    if (!state) return;
    // Streaming updates also refresh this panel. Do not re-announce an
    // unchanged live region or reflow the same three lines on every update.
    const setLine = (node, value) => {
      if (node.textContent !== value) node.textContent = value;
      if (node.hidden !== !value) node.hidden = !value;
    };
    setLine(state, companion.status());
    setLine(panel.querySelector(".ely-why"), companion.quietReason());
    setLine(panel.querySelector(".ely-guard"), companion.motionStatus());
  }
  function clearAccent() {
    turnPaint.cancel();
    clearTimeout(accentTimer);
    margin.remove();
    margin.removeAttribute("data-bind");
    delete control.dataset.respond;
  }
  function crestLabel() {
    const text = root.dataset.elyFocus === "1" ? "专注中" : prefs.companionPaused ? "已暂停" :
      noteWaiting ? "一枚花签" : ElyRhythm.resolve(prefs.companionship).name;
    if (name.textContent !== text) {
      name.textContent = text;
      switcher.title = "水晶花徽 · " + (noteWaiting ? "爱莉留了一枚花签，点开看看" : text);
      switcher.setAttribute("aria-label",switcher.title);
    }
  }
  function clearNote() {
    if (!noteWaiting) return;
    noteWaiting = "";
    delete control.dataset.note;
    crestLabel();
    if (tab === -1 && popup.matches(":popover-open")) paintQuick();
  }
  function flower(kind, moving, occasion) {
    if (kind === "note") {
      noteWaiting = occasion === "return" ? "回来啦。你离开的时候，花上又落了一颗露珠。" :
        occasion === "waiting" ? ({
          lively:"刚才一起等的时候，我折了一朵纸玫瑰。喏，别在你这页。",
          daily:"一起等的这会儿，正好够我替你夹一枚花签。",
          gentle:"陪你等的这段时间，我也很喜欢。"
        })[prefs.companionship] : ElyRhythm.note(prefs.companionship);
      control.dataset.note = occasion === "return" ? "dew" : "bloom";
      crestLabel();
      if (tab === -1 && popup.matches(":popover-open")) paintPanel();
    }
    clearAccent();
    control.dataset.respond = kind;
    if (kind === "page" && turnThread) {
      turnPaint.queue(turnThread, turnId, () => {
        if (!destroyed && companion.canAnimate()) {
          decorate(kind);
          schedule();
        }
      });
    } else if (moving) decorate(kind);
    accentTimer = setTimeout(clearAccent, moving || turnThread ? 740 : 400);
  }
  function decorate(kind) {
    const style = prefs.companionship;
    const angle = style === "lively" ? -36 : -14;
    companion.animate(crest,[{transform:"rotate("+angle+"deg) scale(.78)"},{transform:"none"}],360);
    if (kind === "page") {
      const count = ElyRhythm.pagePetals(style, prefs.motion);
      const shards = Array.from({length:count}, (_,i) => {
        const petal = make("i","");
        petal.style.setProperty("--ely-i",String(i));
        return petal;
      });
      margin.replaceChildren(...shards);
      document.body.append(margin);
    }
  }
  function paintQuick() {
    const selected = prefs.companionship;
    const hint = {
      daily:"早、午、晚见面时问候。连着翻页，只轻响第一声。",
      lively:"每一页都有回音。你先写，我会把问候说完。",
      gentle:"等你停下再轻响。你一动笔，我就把声音收起。"
    }[selected];
    const current = panel.contains(document.activeElement) ? document.activeElement.dataset.elyAction : null;
    const pause = prefs.companionPaused ? "恢复陪伴" : "暂停陪伴";
    const focus = quiet || prefs.motion === 3 ? "退出专注" : "专注阅读";
    const light = root.dataset.elyPaper === "ink" ? "切到日间" : "月下蔷薇";
    panel.innerHTML = '<div class="ely-head"><b>陪伴风格</b><em>Elysia Atelier</em>'+row("close","关闭")+'</div>' +
      group("companionship",choices.companionship.map(style=>ElyRhythm.resolve(style).name))+
      '<p class="ely-phrase">'+hint+'</p><div class="ely-mix" role="status"></div>' +
      '<div class="ely-why"></div><div class="ely-guard"></div>' +
      (noteWaiting ? '<div class="ely-note">'+row("note","拆开爱莉留下的花签")+'</div>' : "")+
      '<div class="ely-shortcuts">'+row("toggle:companionPaused",pause)+row("focus",focus)+row("light",light)+'</div>'+
      '<div class="ely-drawer">'+["画稿","动效","声音","用量"].map((s,i)=>row("tab:"+i,s)).join("")+
      row("studio","工坊 ↗")+'</div>';
    panel.querySelector(".ely-group").setAttribute("role","group");
    panel.querySelector(".ely-group").setAttribute("aria-label","选择陪伴风格");
    updateStatus();
    if (current) panel.querySelector('[data-ely-action="'+current+'"]')?.focus({preventScroll:true});
  }
  function paintPanel() {
    popup.classList.toggle("ely-quick",tab === -1);
    popup.dataset.paper=root.dataset.elyPaper;
    if (tab === -1) return paintQuick();
    const pos = panel.scrollTop;
    requestArt();
    paintCover();
    const current = panel.contains(document.activeElement) ? document.activeElement.dataset.elyAction : null;
    let html='<div class="ely-head"><b>花笺</b><em>Elysia Atelier</em>'+row("quick","花徽")+row("close","关闭")+'</div><div class="ely-tabs">'+
      heads.map((t,i)=>'<button type="button" aria-pressed="'+(tab===i)+'" data-ely-action="tab:'+i+'">'+t+'</button>').join("")+'</div>';
    if (tab===0) {
      html += toggle("enabled","主题美化",true)+group("mode",["跟随客户端","日间","月下蔷薇"])+caption(root.dataset.elyPaper==="ink"?"日间纸色 · 选取后切回日间":"日间纸色")+group("day",["象牙酒红","瓷白玫瑰"])+caption(({home:"新聊天画稿",dot:"伙伴聊天画稿",task:"对话画稿"})[scene])+'<div class="ely-picks">';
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
    } else if(tab===3) {
      html+='<section class="ely-usage" aria-label="Codex 用量" aria-live="polite"></section>'+row("usage","刷新用量");
    } else {
      html+=toggle("voice","自动语音")+group("style",["中文原声","只听语气词"]);
      for(const [i,k] of ["greet","finish"].entries()){
        const custom=!!urls["custom"+i];
        const event=i?"完成":"问候";
        const options=Object.entries(companion.clips).filter(([id])=>companion.available(id))
          .map(([id,text])=>'<option value="'+id+'"'+(prefs[k+"Clip"]===id?" selected":"")+'>'+text+'</option>').join("");
        const automatic=!i&&prefs.companionship==="daily"&&!prefs.style&&bank.captions?"随时段问候":"自动轮换";
        const clip=custom?'<span>本页已导入</span>':options?
          '<select aria-label="'+event+'原声" data-ely-clip="'+k+'Clip"><option value="auto">'+automatic+'</option>'+options+'</select>':'<span>未安装</span>';
        html+='<div class="ely-sample">'+toggle(k,event)+clip+row("listen"+i,"试听")+row((custom?"clear":"import")+i,custom?"还原":"导入")+'</div>';
      }
      html+=caption(Object.keys(companion.clips).some(companion.available)?"《崩坏3》爱莉希雅 · 中文配音 宴宁。导入仅在本页生效。":"在工坊的「悄悄话」获取中文原声，或导入本页音频。")+toggle("effects","月露 · 水晶音效")+
        caption("等你审批或回答时，后台也响待答铃。前台回复结束时响完成铃，完成语音每 10 分钟最多一次。")+
        '<div class="ely-audition">'+row("pageChime","切页")+row("hello","问候")+row("mark","书签")+row("done","完成")+row("attention","待答")+'</div>'+
        '<label>音量 <input aria-label="音量" type="range" min="0" max="100" value="'+Math.round(100*prefs.volume)+'"><output>'+Math.round(100*prefs.volume)+'%</output></label>';
    }
    panel.innerHTML=html+'<div class="ely-foot">'+row("studio","桌面工坊 ↗")+row("close","完成")+'</div>';
    if(tab===3)usage.paint();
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
  function fitPortrait(area,bar,col) {
    if (!area || !portrait.isConnected) return;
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
  // The eye is still on the selected row when a thread opens. Mark the
  // paper edge for one beat, only where the sidebar really meets the page.
  function bindingPoint(area, bar) {
    if (!margin.isConnected || scene !== "task" || !area || prefs.motion !== 2 ||
        prefs.companionship !== "lively") return;
    const row = document.querySelector('.app-shell-left-panel [data-app-action-sidebar-thread-row][data-app-action-sidebar-thread-active="true"]');
    const r = row?.getBoundingClientRect();
    if (!r?.width || area.left < r.right - 1 || area.left - r.right > 40) return;
    const y = Math.round(r.top + r.height / 2);
    const half = Math.min(66, y - bar.bottom - 4, innerHeight - y - 4);
    if (half < 20 || !row.contains(document.elementFromPoint(r.left + r.width / 2, y))) return;
    return {x:Math.round(area.left) + 4, y, height:2 * half};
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
    const width=122;
    const full=gap(width),small=full||gap(36);
    // Read once, before changing the frame or the flower control.
    const column = observedColumn?.getBoundingClientRect() || area;
    const binding = bindingPoint(area,bounds);
    fitPortrait(area,bounds,column);
    control.classList.toggle("ely-mini",!full);
    const edge = Math.max(8,innerWidth-(small||bounds.right)+2);
    const top = Math.round(small?bounds.top+Math.max(3,(bounds.height-30)/2):bounds.bottom+5);
    popup.style.setProperty("--ely-pop-right",Math.min(edge,Math.max(8,innerWidth-364))+"px");
    // On the landing plate, let the short palette open just below the
    // portrait's eyes. Keep the normal anchor in conversations and low windows.
    const below = tab===-1 && area && scene==="home" && salutation.isConnected &&
      innerHeight>=620 && area.width>720 && area.right-small<area.width*.4;
    const fromTop = below ? Math.max(top+38, Math.min(Math.round(area.top+area.height*.46), innerHeight-326)) : top+38;
    popup.style.setProperty("--ely-pop-top",fromTop+"px");
    if (margin.isConnected) {
      margin.toggleAttribute("data-bind",!!binding);
      if (binding) {
        margin.style.setProperty("--ely-bind-x",binding.x+"px");
        margin.style.setProperty("--ely-bind-y",binding.y+"px");
        margin.style.setProperty("--ely-bind-height",binding.height+"px");
      }
      margin.style.right = Math.max(8,innerWidth-(column?.right || bounds.right)+13)+"px";
      margin.style.top = Math.round(bounds.bottom+22)+"px";
    }
    control.style.right=edge+"px";
    control.style.top=top+"px";

  }
  function schedule(){if(!placeFrame)placeFrame=requestAnimationFrame(position)}
  function suspend(){
    const point = switcher.getBoundingClientRect();
    const restore=button("resume","恢复主题美化","❀");
    restore.id="ely-restore";
    restore.style.cssText="position:fixed;z-index:30;right:"+Math.max(8,innerWidth-point.right)+"px;top:"+point.top+"px;width:30px;height:30px;color:inherit;cursor:pointer;font-size:20px;border-radius:50%;-webkit-app-region:no-drag";
    const change=pending && {patch:pending};
    window.__elysiaPetalPending?.("paused");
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
  const editorSelector = '[contenteditable="true"][role="textbox"],[data-codex-composer="true"],textarea';
  function rememberEditor() {
    const editor = document.activeElement;
    if (!editor?.matches(editorSelector) || popup.contains(editor)) return;
    const selection = window.getSelection();
    const range = selection?.rangeCount && editor.contains(selection.anchorNode) ?
      selection.getRangeAt(0).cloneRange() : null;
    previousEditor = {editor, range};
  }
  function closePanel(restore = true) {
    const {editor, range} = previousEditor || {};
    previousEditor = null;
    if (popup.matches(":popover-open")) popup.hidePopover();
    if (!restore) return;
    if (!editor?.isConnected || !editor.checkVisibility()) return switcher.focus({preventScroll:true});
    editor.focus({preventScroll:true});
    if (range && editor.contains(range.commonAncestorContainer)) {
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }
  function present(nextTab=0) {
    if (!active || !control.isConnected || control.hidden || document.hidden) return false;
    rememberEditor();
    tab=nextTab;
    paintPanel();
    position();
    if(!popup.matches(":popover-open"))popup.showPopover();
    panel.querySelector(tab === -1 ? ".ely-group [aria-pressed=true]" : ".ely-tabs [aria-pressed=true]")?.focus({preventScroll:true});
    return true;
  }
  function action(e) {
    const target=e.target.closest?.("[data-ely-action]");
    if (!target) return;
    e.stopPropagation();
    const [cmd,arg]=target.dataset.elyAction.split(":");
    if(cmd==="menu"){
      e.preventDefault();
      if(popup.matches(":popover-open")) closePanel();
      else present(-1);
      return;
    }
    if(cmd==="close"){closePanel();return}
    if(cmd==="quick"){present(-1);return}
    if(cmd==="pageChime"){companion.playChime(ElyRhythm.resolve(prefs.companionship).page);return}
    if(cmd==="note"){
      const text = noteWaiting;
      closePanel();
      clearNote();
      if (text) companion.readNote(text);
      return;
    }
    if(cmd==="studio"){
      popup.hidePopover();
      openStudio=true;wake();return;
    }
    if(cmd==="usage"){usage.refresh(true);return}
    if(cmd==="tab"){
      if(tab===Number(arg))return;
      tab=Number(arg);paintPanel();panel.scrollTop=0;
      if(tab===3)usage.refresh();
      position();
      companion.animate(panel.querySelector(".ely-tabs").nextElementSibling,
        [{opacity:.3,transform:"translateY(4px)"},{opacity:1,transform:"none"}],180);
      return;
    }
    if(cmd==="next"){
      showLine(plates[picture()],(line+1)%3);
      companion.playChime("paper",false);
      companion.animate(subtitle,[{opacity:0,transform:"translateY(5px)"},{opacity:1,transform:"none"}],260);
      return;
    }
    if(cmd==="letter"){inbox.textContent="重读爱莉的信";companion.showLetter(seal);return}
    if(cmd==="art"){popup.hidePopover();requestArt(true);companion.viewArt();return}
    if(cmd==="listen0"||cmd==="listen1"){companion.playVoice(Number(cmd.at(-1)));return}
    if(["hello","done","mark","attention"].includes(cmd)){companion.playChime(cmd);return}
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
    if(cmd==="companionship" && !prefs.companionPaused) {
      companion.playChime(ElyRhythm.resolve(prefs.companionship).page,false);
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
  switcher.popoverTargetElement = popup;
  listen(switcher,"pointerdown",rememberEditor);
  listen(popup,"keydown",e=>{
    if (e.key !== "Escape" || e.isComposing) return;
    e.preventDefault();e.stopPropagation();
    closePanel();
  },true);
  listen(popup,"beforetoggle",e=>{
    const open=e.newState==="open";
    switcher.setAttribute("aria-expanded",String(open));
    if (!open) {
      // A native click-away also closes the popover. Drop its old range
      // so reopening from the keyboard never targets a previous editor.
      previousEditor = null;
      companion.closePreview();
    } else panel.scrollTop=0;
  });
  listen(window,"resize",schedule);
  listen(reduce,"change",ensure);
  const hasQuestion = watchElyAttention(listen, () => {
    completion.cancelWait();
    clearNote();
    companion.attention();
    updateStatus();
  }, usage.attention);
  const completion = createElyCompletionTracker(listen, turn=>{
    usage.done(turn);
    companion.done();
  }, companion.keepCompany, () => !noteWaiting && !popup.matches(":popover-open") && companion.readingNote());
  // The host can mount a new composer and receive text in the same frame.
  // Do not wait for the normal streaming-content debounce in that case.
  function earlyGreeting(event) {
    if (destroyed || !active || !event.target?.closest) return;
    const host = event.target.closest('[class~="group/home-composer-layout"]');
    if (host && host !== lastHome && host.checkVisibility()) ensure();
  }
  listen(window,"beforeinput",earlyGreeting,true);
  listen(window,"compositionstart",earlyGreeting,true);
  function refresh({compact,main,home,homeMode,titleHost,thread,dot,auxiliaryPage,route}) {
    if(!compact||!main) {
      clearAccent();
      for(const el of [control,popup,portrait,salutation,seal,expand,sprig])el.remove();
      watchColumn(null);companion.update();lastHome=null;completion.reset();
      return;
    }
    if(!control.isConnected) document.body.append(control,popup);
    const previousScene=scene;
    scene=main.dataset.elysiaSurface || "task";
    control.hidden=false;
    if (popup.matches(":popover-open") && (scene!==previousScene || popup.dataset.paper!==root.dataset.elyPaper)) paintPanel();
    const reading=root.dataset.elyFocus==="1";
    if (root.dataset.elyStyle !== prefs.companionship) root.dataset.elyStyle = prefs.companionship;
    if (reading || prefs.companionPaused) {
      clearAccent();
      clearNote();
    }
    crestLabel();
    if (popup.matches(":popover-open")) updateStatus();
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
      if (salutation.dataset.pic!==picture() || salutation.dataset.style!==prefs.companionship) {
        salutation.dataset.style=prefs.companionship;
        salutation.dataset.pic=picture();
        chapter.textContent="一日花笺　·　"+chosen.name;
        wording.textContent=chosen.intro;
        showLine(chosen,0);
        inbox.textContent="一封来自爱莉的信";
      }
      const greeting=companion.voiceLine();
      if(greetingText.textContent!==greeting)greetingText.textContent=greeting;
      if(salutation.nextElementSibling!==titleHost)titleHost.before(salutation);
    }else salutation.remove();
    const visible = !document.hidden && document.hasFocus() && root.dataset.dreamPower==="active";
    // A tall response can replace a short placeholder during the 740 ms
    // turn. Keep the static crest, never restart hidden petals on recovery.
    if (margin.isConnected && (!visible || root.dataset.elyStill === "1" ||
        root.dataset.dreamPerformance === "active")) margin.remove();
    companion.update();
    turnThread = route?.page === "task" ? thread : null;
    turnId = route?.id;
    if (!visible || !turnThread) turnPaint.cancel();
    navigation(route,visible);
    if (visible && route) companion.revisit(() => !auxiliaryPage && !dot && !elyHasDraft(
      [...(home || thread || main).querySelectorAll(editorSelector)].find(el => el.clientWidth && el.checkVisibility())
    ));
    if(codex){
      if(seal.parentElement!==main)main.append(seal,expand,sprig);
      if(!lastHome && !document.hidden && document.hasFocus() && root.dataset.dreamPower==="active") {
        const editor=[...home.querySelectorAll('[contenteditable="true"]')].find(el=>el.clientWidth && el.checkVisibility());
        if(editor && !elyHasDraft(editor))companion.greet();
        if(editor)lastHome=home;
      }
    } else {seal.remove();expand.remove();sprig.remove()}
    if(!codex)lastHome=null;
    completion.track(!auxiliaryPage ? thread : null,main);
    if (reading || prefs.companionPaused || hasQuestion()) completion.cancelWait();
    schedule();
  }
  return {
    palette, refresh, present, supply, mark:companion.mark,
    takeUsage:usage.take, receiveUsage:usage.receive,
    takeChange(){
      if (pending) {const patch=pending;pending=null;if(openStudio || queued)wake();return {patch}}
      if (openStudio) {openStudio=false;if (queued)wake();return "studio"}
      if (queued) {const id=queued;queued="";return "art:"+id}
    },
    receive(values){
      const merged = {...values,...pending};
      if (!Object.keys(merged).some(key => prefs[key] !== merged[key])) return;
      apply(merged);
      ensure();
      if (popup.matches(":popover-open")) paintPanel();
    },
    reportError,
    destroy(){
      destroyed=true;
      usage.destroy();
      events.abort();columnObserver.disconnect();cancelAnimationFrame(placeFrame);completion.reset();
      companion.destroy();
      if (supplied) URL.revokeObjectURL(urls[supplied]);
      if (letterFont) document.fonts.delete(letterFont);
      clearAccent();
      for(const el of [control,popup,portrait,salutation,seal,expand,sprig])el.remove();
      for(const k of ["custom0","custom1"])if(urls[k])URL.revokeObjectURL(urls[k]);
      for(const attr of ["elyPaper","elyStill","elyFocus","elyStyle","elyPaused"])delete root.dataset[attr];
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
function createElyCompletionTracker(listen, done, company, reading) {
  const stop = '[data-testid="stop-button"],button[aria-label="停止"],button[aria-label="Stop" i],button[aria-label="停止流式传输"],button[aria-label="Stop generating" i],button[aria-label="停止生成"],button[aria-label="停止回答"]';
  const visible = node => node.clientWidth > 0 && node.checkVisibility();
  const anyVisible = (node, selector) => [...node.querySelectorAll(selector)].some(visible);
  const lastTurn = thread => [...thread.querySelectorAll("[data-turn-key]")].at(-1);
  const final = '[data-final-response="true"],[data-local-conversation-final-assistant] [data-final-response]:not([data-final-response="false"])';
  const blocking = '[role="alertdialog"],[data-codex-approval-surface],[data-request-input-submit],[data-request-input-dismiss],[data-question-for-user]';
  const attempted = new Set();
  let active, timer, waitTimer, lastInteraction = 0;
  // One quiet bookmark per window. Only arm on an intentional upward
  // scroll of a finished thread, never on idle, automatic scroll or streaming.
  let readTimer, scrollIntent;
  function cancelReading() {
    clearTimeout(readTimer);
    readTimer = scrollIntent = undefined;
  }
  function offerBookmark() {
    const quiet = Date.now() - lastInteraction;
    if (quiet < 5000) {
      readTimer = setTimeout(offerBookmark, 5000 - quiet);
      return;
    }
    cancelReading();
    if (!active?.finished || active.stopped || document.hidden || !document.hasFocus()) return;
    const {thread, main, key} = active;
    if (!thread.isConnected || !visible(thread) || main.dataset.elysiaSurface !== "task" ||
        thread.scrollHeight - thread.scrollTop < 2 * thread.clientHeight) return;
    const turn = lastTurn(thread);
    if (turn?.dataset.turnKey !== key || anyVisible(thread, stop) || anyVisible(main, blocking) ||
        anyVisible(turn, '[role="alert"]') || elyHasDraft(editorIn(thread))) return;
    if (reading()) reading = null;
  }
  const editorIn = thread => [...thread.querySelectorAll('[contenteditable="true"][role="textbox"],[data-codex-composer="true"],textarea')].find(visible);
  const cancelWait = () => {
    cancelReading();
    clearTimeout(waitTimer);
    waitTimer = undefined;
  };
  function scheduleWait(thread, main, key) {
    if (!company || attempted.has(key)) return;
    attempted.add(key);
    if (attempted.size > 128) attempted.delete(attempted.values().next().value);
    if (elyHasDraft(editorIn(thread)) || anyVisible(main,blocking)) return;
    waitTimer = setTimeout(() => {
      waitTimer = undefined;
      if (active?.thread !== thread || active.key !== key || active.stopped || active.finished ||
          !thread.isConnected || !visible(thread) || document.hidden || !document.hasFocus() ||
          main.dataset.elysiaSurface !== "task" || Date.now()-lastInteraction < 5000) return;
      const latest = lastTurn(thread);
      if (latest?.dataset.turnKey !== key || latest.querySelector(final) ||
          anyVisible(main,blocking) || anyVisible(latest,'[role="alert"]') || elyHasDraft(editorIn(thread))) return;
      const state = latest.querySelector("[data-talvt-turn-state]")?.dataset.talvtTurnState;
      if (state === "in_progress" || (!state && anyVisible(thread,stop))) company();
    },20000);
  }
  if (company || reading) {
    const note = event => {
      lastInteraction = Date.now();
      if (!reading || !active?.finished || !event?.isTrusted) return;
      if (event.type === "pointerdown" || event.type === "keydown") cancelReading();
      const up = (event.type === "wheel" && event.deltaY < 0 && !event.ctrlKey) ||
        (event.type === "keydown" && (event.key === "PageUp" || event.key === "Home"));
      if (up && active.thread.contains(event.target)) scrollIntent = lastInteraction;
      if (event.type === "scroll" && event.target === active.thread && !readTimer &&
          scrollIntent !== undefined && lastInteraction - scrollIntent < 800) {
        readTimer = setTimeout(offerBookmark, 5000);
      }
    };
    for (const type of ["wheel","touchmove","scroll","keydown","pointerdown"]) {
      listen(document,type,note,{capture:true,passive:true});
    }
    listen(document,"beforeinput",cancelWait,true);
    listen(document,"compositionstart",cancelWait,true);
  }
  function reset() {
    cancelWait();
    clearTimeout(timer);
    active = null;
  }
  listen(window, "blur", reset);
  listen(document, "visibilitychange", reset);
  listen(document, "click", event => {
    const target = event.target.closest?.(stop);
    if (target && active?.thread.contains(target)) {
      active.stopped = true;
      cancelWait();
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
      active = {thread, main, key};
    }
    if (active.stopped || active.finished) return;
    const footer = thread.querySelector("[data-thread-scroll-footer]") || thread;
    const state = turn.querySelector("[data-talvt-turn-state]")?.dataset.talvtTurnState;
    if (state === "cancelled" || state === "failed") { active.stopped = true; cancelWait(); return; }
    const busy = state === "in_progress" || anyVisible(footer, stop);
    const complete = !!turn.querySelector(final) || state === "complete";
    const response = turn.querySelector("[data-response-update-turn],[data-live-response-surface]");
    if (complete && !active.observed) { active.finished = true; return; }
    if (busy || (!complete && response)) {
      active.observed = true;
      if (busy && !complete) scheduleWait(thread,main,key);
      active.legacy = busy && !response && !state && anyVisible(footer, '[data-testid="stop-button"]');
      return;
    }
    cancelWait();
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
      if (anyVisible(main, blocking) ||
          anyVisible(thread, stop) || anyVisible(latest, '[role="alert"]')) return;
      if (elyHasDraft(editorIn(thread))) return;
      done(latest);
    }, 550);
  }
  return {track, reset, cancelWait};
}

// Native events continue while page observation sleeps. Read only the
// request kind and identifiers, never command, message or question text.
function watchElyAttention(listen, ring, signal) {
  const pending = new Map();
  const seen = new Set();
  const approvals = new Set(["item/commandExecution/requestApproval", "item/fileChange/requestApproval",
    "item/permissions/requestApproval", "mcpServer/elicitation/request"]);
  const inputs = new Set(["item/tool/requestUserInput", "item/tool/requestOptionPicker", "item/plan/requestImplementation"]);
  function first(key) {
    if (seen.has(key)) return false;
    seen.add(key);
    if (seen.size > 128) seen.delete(seen.values().next().value);
    return true;
  }
  listen(window, "message", ({source, origin, data}) => {
    if (source !== window || origin !== location.origin) return;
    const request = data?.type === "mcp-request" ? data.request : null;
    const event = request || (data?.type === "mcp-notification" && data);
    if (!event) return;
    const {method, params} = event;
    if (!params?.threadId) return;
    if (method === "item/started" && !request) {
      const item = params.item;
      if (item?.type === "agentMessage" && item.id && Array.isArray(item.questions) && item.questions.length &&
          first(JSON.stringify([data.hostId, params.threadId, "question", item.id]))) {
        if (data.hostId === "local") signal?.(params.threadId,true,true);
        ring();
      }
      return;
    }
    if (!request && method !== "thread/status/changed" && method !== "turn/completed") return;
    const thread = JSON.stringify([data.hostId, params.threadId]);
    const previous = pending.get(thread) || 0;
    let next = 0;
    if (request) {
      const kind = approvals.has(method) ? 1 : inputs.has(method) ? 2 : 0;
      if (!kind || request.id == null || !first(JSON.stringify([thread, method, request.id]))) return;
      next = previous | kind;
    } else if (method === "thread/status/changed" && params.status?.type === "active") {
      const flags = params.status.activeFlags;
      if (!Array.isArray(flags)) return;
      if (flags.includes("waitingOnApproval")) next |= 1;
      if (flags.includes("waitingOnUserInput")) next |= 2;
    }
    // The request and its status change describe the same wait, in either order.
    if (next) pending.set(thread, next);
    else pending.delete(thread);
    if (data.hostId === "local" && (next !== previous || !next)) signal?.(params.threadId,!!next);
    if (next & ~previous) ring();
  });
  return () => pending.size > 0;
}
