function createElyCompanion({ url, prefs, bank, bellBlob, listen, root, plates, artKey, picture = () => prefs.pic,
    setGreeting, awaiting = () => false, onStatus = () => {}, onFlower = () => {} }) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const inWindow = () => !document.hidden && document.hasFocus() && root.dataset.dreamPower !== "background";
  const foreground = () => inWindow() && root.dataset.dreamPower !== "idle";
  const enabled = () => !destroyed && root.hasAttribute("data-ely-paper");
  const focused = () => root.dataset.elyFocus === "1" || prefs.motion === 3;
  const motion = () => enabled() && !focused() && foreground() && prefs.motion > 0 &&
    !reduced.matches && root.dataset.elyStill !== "1" && root.dataset.reducedMotion !== "true" &&
    root.dataset.dreamPerformance !== "active";
  const clips = {
    welcome:"嗨，想我了吗？", finish:"真棒，夸夸你哦。", short:"嗨～", ok:"会心一笑",
    morning:"嗨，早上好。", day:"今天也是美好的一天！", here:"嗯嗯，我在呀。", found:"我就知道你会找我。",
    hi:"嗨。", mhm:"嗯嗯。", praise:"真棒！", giggle:"抿嘴轻笑", rely:"可以多依赖我一些哦。",
    rest:"你该休息啦。", ears:"喜欢我的耳朵吗？", miss:"怎么，想我啦？",
    ...bank.captions
  };
  const brief = ["short","ok","hi","mhm","giggle"];
  const available = id => !!url("voice:" + id) && (!prefs.style || brief.includes(id));
  // A daily starting point also works after a cold launch, without storing
  // conversation IDs or playback history. Manual picks and imports win.
  const positions = new Map();
  const current = [];
  function pick(index) {
    if (url("custom" + index)) return {key:"custom" + index, text:"本页导入的音频"};
    const selected = index ? prefs.finishClip : prefs.greetClip;
    if (available(selected)) return {key:"voice:" + selected, text:clips[selected]};
    if (index === 0 && prefs.companionship === "daily" && !prefs.style && bank.captions) {
      const daily = ElyRhythm.dailyLine(new Date().getHours());
      if (available(daily)) return {key:"voice:" + daily, text:clips[daily]};
    }
    const list = (prefs.style ? [bank.briefGreeting, bank.briefFinish] : [bank.greeting, bank.finish])[index];
    const choices = list.filter(available);
    if (!choices.length) return null;
    const now = new Date();
    const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
    const position = positions.get(list) ?? (index ? 0 : day % choices.length);
    const id = choices[position];
    return {key:"voice:" + id, text:clips[id], list, next:(position + 1) % choices.length};
  }
  function voiceLine() {
    return current[0]?.text ?? pick(0)?.text ?? clips[plates[picture()].greet];
  }
  function resetSelection() { current.length = 0; }
  const visible = el => el.checkVisibility() && el.clientWidth > 0 && el.clientHeight > 0;
  const mainArea = () => [...document.querySelectorAll("main[data-app-shell-main-surface],main.main-surface")].find(visible);

  let destroyed = false;
  let sound, preparedBell, frame, sheet, letterArt, artButton;
  let viewer, print, save, pendingArt, notice, message, replay, petals;
  let folding, removeNotice, clearLeaves, stamp;
  let returnTo, activeMain, nativeBar;
  let lastGreeting = 0, lastFinish = 0, rewardClip;
  let quietReason = "", lastAway, lastStyle = prefs.companionship;
  let lastPaused = prefs.companionPaused;
  let waitingForGesture = false, gestureTried = false;
  const rule = () => ElyRhythm.resolve(prefs.companionship);
  const present = () => enabled() && foreground() && !focused() && !prefs.companionPaused &&
    !viewer?.open && !sheet?.isConnected && !awaiting();
  function reason(text) {
    if (text === quietReason) return;
    quietReason = text;
    onStatus();
  }
  function status() {
    if (prefs.motion === 3) return "沉浸模式，自动声音已收起";
    if (focused()) return "正在专注，自动声音已暂停";
    if (prefs.companionPaused) return "陪伴已暂停，工作提醒沿用原设置";
    if (awaiting()) return "正在等你回答，问候先留一会儿";
    if (!prefs.volume) return "音量为零";
    const voice = !prefs.voice ? "人声已关" : !prefs.greet ? "问候语音已关" : pick(0) ? "人声已开" : "尚无可用原声";
    return voice + " · " + (prefs.effects ? "水晶音已开" : "音效已关") + " · " + Math.round(prefs.volume*100) + "%";
  }
  function motionStatus() {
    if (focused() || prefs.companionPaused) return "";
    if (reduced.matches || root.dataset.reducedMotion === "true") return "系统或客户端已减少动态效果，花徽保留静态回应。";
    if (!prefs.motion) return "静谧已开启。想看落瓣，可以在「动效」里选轻柔或绽放。";
    if (root.dataset.dreamPerformance === "active") return "长文省电中，花瓣暂歇，声音设置不变。";
    if (!prefs.petals) return "问候落瓣已关，切页仍会有回应。";
    return "";
  }
  // Only a successful greeting time is shared between windows. No
  // conversation identifiers, drafts or playback history are stored.
  const receipt = "elysia.6.greeted";
  function greeted(now, reunion) {
    try { lastGreeting = Math.max(lastGreeting, Number(window.localStorage?.getItem(receipt)) || 0); }
    catch { /* A storage-restricted window keeps its own receipt. */ }
    if (!lastGreeting || lastGreeting > now) return false;
    const start = new Date(lastGreeting), today = new Date(now);
    if (start.toDateString() !== today.toDateString()) return false;
    if (prefs.companionship === "daily") {
      return ElyRhythm.period(start.getHours()) === ElyRhythm.period(today.getHours());
    }
    return !(reunion && prefs.companionship === "lively" && now - lastGreeting >= 15 * 60 * 1000);
  }
  function acknowledge() {
    lastGreeting = Date.now();
    try { window.localStorage?.setItem(receipt, String(lastGreeting)); }
    catch { /* In-memory receipt is still valid. */ }
    reason("");
  }
  const animations = new Set();
  const sizeObserver = new ResizeObserver(sizeFrame);

  function make(tag, className, text) {
    const node = document.createElement(tag);
    node.dataset.dreamOwned = "ely-companion";
    node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function button(label, className, action) {
    const control = make("button", className);
    control.type = "button";
    control.setAttribute("aria-label", label);
    control.title = label;
    listen(control, "click", event => {
      event.stopPropagation();
      action();
    });
    return control;
  }

  function icon(path) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const line = document.createElementNS(svg.namespaceURI, "path");
    line.setAttribute("d", path);
    svg.append(line);
    return svg;
  }

  function image(name, alt = "") {
    const img = make("img", name);
    img.alt = alt;
    img.draggable = false;
    return img;
  }

  function paint(img, key) {
    const src = url(key);
    if (!src) img.removeAttribute("src");
    else if (img.getAttribute("src") !== src) img.src = src;
  }

  function animate(node, frames, duration, delay = 0) {
    if (!motion()) return;
    const effect = node.animate(frames, {
      duration, delay, easing: "cubic-bezier(.2,.7,.2,1)", fill: "backwards"
    });
    animations.add(effect);
    effect.oncancel = effect.onfinish = () => animations.delete(effect);
  }

  // A viewport-aligned layer keeps the native header, sidebars and draft intact.
  function sizeFrame() {
    if (!activeMain || !frame?.isConnected) return;
    const rect = activeMain.getBoundingClientRect();
    const headerBottom = nativeBar?.getBoundingClientRect().bottom || 0;
    const top = Math.max(0, rect.top, headerBottom);
    const left = Math.max(0, rect.left);
    const width = Math.max(0, Math.min(innerWidth, rect.right) - left);
    const height = Math.max(0, Math.min(innerHeight, rect.bottom) - top);
    for (const [prop, value] of Object.entries({ left, top, width, height })) {
      if (frame.style[prop] !== value + "px") frame.style[prop] = value + "px";
    }
  }

  function attach(main) {
    if (!frame) frame = make("div", "ely-companion");
    if (!frame.isConnected) document.body.append(frame);
    const header = [...document.querySelectorAll("header[data-app-shell-titlebar]")].find(visible);
    if (activeMain !== main || nativeBar !== header) {
      sizeObserver.disconnect();
      activeMain = main;
      nativeBar = header;
      sizeObserver.observe(main);
      if (header) sizeObserver.observe(header);
    }
    sizeFrame();
  }

  function detachIdle() {
    if (frame?.childElementCount) return;
    frame?.remove();
    sizeObserver.disconnect();
    activeMain = nativeBar = null;
  }

  function releaseAudio(audio) {
    audio.onended = audio.onerror = audio.onpause = null;
    if (audio.dispose) return audio.dispose();
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }
  // Chromium can defer a window's very first media load until it becomes
  // visible. Prepare just the local alert, without starting playback or
  // taking the cross-window lock. Pausing companionship preserves alerts.
  const bellEnabled = () => enabled() && !focused() && prefs.effects && prefs.volume;
  // The lock must still be held while competing windows finish decoding.
  // Admit for less time than the bundled 1,600 ms bell can play.
  const bellStartLimit = 1300;
  let pendingBell;
  function cancelBellRequest() {
    const request = pendingBell;
    pendingBell = null;
    if (!request) return;
    clearTimeout(request.timer);
    request.prepared?.dispose();
    request.cancel?.();
  }
  function prepareBell() {
    if (!bellEnabled()) {
      cancelBellRequest();
      if (preparedBell) releaseAudio(preparedBell);
      preparedBell = null;
    } else if (inWindow() && !preparedBell && !pendingBell?.prepared && !sound?.urgent) {
      const source = url("attention");
      if (source) preparedBell = new Audio(source);
    }
  }
  // A tab hidden before loadstart can leave its first media element pending
  // indefinitely. Decode the same local WAV only for this cold path. Never
  // start two players, and release the context even if decoding is cancelled.
  function coldBell(expires) {
    let context, buffer, node, gain, volume, disposed = false;
    return {
      get volume() { return volume; },
      set volume(value) {
        volume = value;
        if (gain) gain.gain.value = value;
      },
      async prepare() {
        const bytes = await bellBlob.arrayBuffer();
        if (disposed) return;
        context = new AudioContext({latencyHint:"playback"});
        buffer = await context.decodeAudioData(bytes);
        if (disposed) return;
        if (context.state !== "running") await context.resume();
        if (disposed) return;
        // Hidden-tab timers may run late, including after a long sleep.
        if (performance.now() >= expires || context.state !== "running") {
          throw new Error("Alert playback did not start");
        }
      },
      async play() {
        gain = context.createGain();
        gain.gain.value = volume;
        node = context.createBufferSource();
        node.buffer = buffer;
        node.connect(gain).connect(context.destination);
        node.onended = () => this.onended?.();
        node.start();
      },
      dispose() {
        disposed = true;
        if (node) {
          node.onended = null;
          node.disconnect();
        }
        gain?.disconnect();
        context?.close().catch(error => console.warn("Elysia alert context", error));
      }
    };
  }
  function stopAudio() {
    if (!sound) return;
    const { audio, release, fade } = sound;
    clearTimeout(fade);
    clearTimeout(sound.deadline);
    sound = null;
    releaseAudio(audio);
    delete root.dataset.elyPlaying;
    release?.();
  }
  function soften(time) {
    const current = sound;
    if (!current || current.fade) return;
    const start = current.audio.volume;
    const steps = Math.ceil(time / 14);
    let step = 0;
    current.audio.onended = () => { if (sound === current) stopAudio(); };
    function tick() {
      if (sound !== current) return;
      if (++step >= steps) return stopAudio();
      current.audio.volume = start * (1 - step / steps) ** 2;
      current.fade = setTimeout(tick, 14);
    }
    current.fade = setTimeout(tick, 14);
  }

  // Page accents have a separate, bounded lane. They never cancel a
  // sentence. A second very fast turn can overlap just one natural tail.
  const pages = new Set();
  // In lively mode decode one short local chime ahead. Beginning the load
  // on a long page's first paint can push playback past the following click.
  let nextPage;
  function preparePage() {
    if (nextPage || prefs.companionship !== "lively" || !present() || !prefs.volume ||
        !prefs.effects || sound?.manual || sound?.urgent) return;
    const source = url("pageLive");
    if (source) nextPage = new Audio(source);
  }
  function endPage(audio) {
    if (pages.delete(audio)) releaseAudio(audio);
  }
  const turns = ElyRhythm.sequence(key => {
    if (!present() || !prefs.volume || !prefs.effects || sound?.manual || sound?.urgent ||
        sound?.key === "done") return;
    const source = url(key);
    if (!source) return reason("找不到切页音，请重新应用花笺");
    if (pages.size === 2) endPage(pages.values().next().value);
    const audio = key === "pageLive" && nextPage ? nextPage : new Audio(source);
    if (audio === nextPage) nextPage = null;
    pages.add(audio);
    audio.volume = prefs.volume * (sound ? .42 : 1);
    audio.onended = () => endPage(audio);
    function failed() {
      if (!pages.has(audio)) return;
      endPage(audio);
      reason("切页音未能播放，可以在「声音」里重试");
    }
    audio.onerror = failed;
    audio.play().catch(failed);
    preparePage();
  });
  function clearPages() {
    turns.reset();
    if (nextPage) releaseAudio(nextPage);
    nextPage = null;
    for (const audio of pages) endPage(audio);
  }
  function cancelGesture() {
    if (!waitingForGesture) return;
    waitingForGesture = false;
    reason("上次问候没能自动播放，回到首页后再试");
  }
  function arrive() {
    cancelGesture();
    gestureTried = false;
    if (!sound?.manual && !sound?.urgent && (sound?.key === "hello" || sound?.waiting)) stopAudio();
    clearPetals();
    if (!present()) return clearPages();
    onFlower("page", motion());
    if (!prefs.effects || !prefs.volume || sound?.manual || sound?.urgent) return clearPages();
    turns.arrive(prefs.companionship);
  }

  // A cue can lead into one voice. A cancelled player can never start
  // the next clip or consume its cooldown.
  function play(key, {manual = false, index, started, next, waiting = false, expires, prepared} = {}) {
    const urgent = !manual && key === "attention";
    if (!enabled() || !prefs.volume || (urgent ? !prefs.effects : !inWindow())) return;
    if (!manual && (focused() || sound?.manual || sound?.urgent)) return;
    if (manual) cancelBellRequest();
    if (manual || urgent) clearPages();
    else for (const accent of pages) accent.volume = prefs.volume * .42;
    if (manual && sound?.key === key) return stopAudio();
    const source = url(key);
    if (!source) return next?.();
    stopAudio();
    if (urgent) expires ??= performance.now() + bellStartLimit;
    const audio = (urgent && (prepared || preparedBell)) || new Audio(source);
    if (urgent) preparedBell = null;
    const gain = key.startsWith("voice:") ? bank.gain[key.slice(6)] : 1;
    audio.volume = prefs.volume * gain;
    sound = { audio, manual, urgent, key, index, gain, waiting, spoken:false };
    if (index !== undefined) root.dataset.elyPlaying = String(index);
    audio.onended = () => {
      if (sound?.audio !== audio) return;
      stopAudio();
      next?.();
    };
    const failed = error => {
      if (sound?.audio !== audio) return;
      stopAudio();
      console.warn("Elysia audio", key, error);
      if (error?.name === "NotAllowedError" && !manual && !waiting && !gestureTried &&
          (key === "hello" || index === 0) && present()) {
        waitingForGesture = true;
        reason("点一下输入框，就能听见问候");
        return;
      }
      reason(key === "hello" || index === 0 ? "播放失败，问候机会已保留" : "播放失败，可以在「声音」里重试");
      if (manual) showNotice("音频无法播放，请再试一次。", false);
      else if (error?.name !== "NotAllowedError") next?.();
    };
    audio.onerror = () => failed(audio.error);
    // A newly opened, still-hidden window may never have had a chance to
    // prepare. Don't queue a late bell or block reminders in other windows.
    if (urgent) {
      audio.onpause = () => { if (!audio.ended && sound?.audio === audio) stopAudio(); };
      sound.deadline = setTimeout(() => failed(new Error("Alert playback did not start")), expires - performance.now());
    }
    audio.play().then(() => {
      if (sound?.audio !== audio || sound.fade) return;
      clearTimeout(sound.deadline);
      if (urgent) sound.deadline = setTimeout(() => failed(new Error("Alert playback stalled")), 4500);
      sound.spoken = true;
      started?.();
    }, failed);
    return sound;
  }

  // The same host event can reach several Codex windows. Only the first
  // player holds the lock, and a busy lock never queues a late reminder.
  function attention() {
    clearPages();
    if (sound?.waiting || (!sound?.manual && (sound?.key === "hello" || sound?.index === 0))) stopAudio();
    if (!bellEnabled() || sound?.manual || sound?.urgent || pendingBell) return;
    // Leave the lock available to a window that has already received input.
    if (navigator.userActivation?.hasBeenActive === false) return;
    const request = pendingBell = {expires:performance.now() + bellStartLimit};
    function claim() {
      return navigator.locks.request("elysia-attention", {ifAvailable:true}, lock => {
        if (pendingBell !== request) return;
        if (!lock || performance.now() >= request.expires) return cancelBellRequest();
        const player = play("attention", request);
        if (!player) return cancelBellRequest();
        clearTimeout(request.timer);
        pendingBell = null;
        return new Promise(resolve => { player.release = resolve; });
      });
    }
    function failed(error) {
      if (pendingBell !== request) return;
      cancelBellRequest();
      console.warn("Elysia attention", error);
    }
    if (!bellBlob || !navigator.userActivation?.hasBeenActive || typeof AudioContext !== "function" ||
        preparedBell?.readyState >= 2) return claim().catch(failed);
    // Prepare before taking the lock. A warm or faster window can ring
    // even when this window cannot read or decode its copy of the alert.
    if (preparedBell) releaseAudio(preparedBell);
    preparedBell = null;
    request.prepared = coldBell(request.expires);
    request.timer = setTimeout(() => failed(new Error("Alert playback did not start")), bellStartLimit);
    const cancelled = new Promise(resolve => { request.cancel = resolve; });
    return Promise.race([request.prepared.prepare(), cancelled]).then(() => {
      if (pendingBell === request) return claim();
    }).catch(failed);
  }

  function playVoice(index, manual = true, clip = pick(index), started) {
    if (index !== 0 && index !== 1) return;
    if (!manual && (!prefs.voice || !(index ? prefs.finish : prefs.greet))) return;
    if (!clip || !url(clip.key)) {
      if (manual) showNotice("在工坊的「悄悄话」获取中文原声，或导入本页音频。", false);
      return;
    }
    if (manual && sound?.index === index) return stopAudio();
    play(clip.key, {manual, index, started() {
      if (clip.list && clip !== current[index]) positions.set(clip.list, clip.next);
      current[index] = clip;
      if (!index) setGreeting(clip.text);
      started?.();
    }});
  }

  function playChime(name, manual = true) {
    if (!["hello", "mark", "done", "attention", "paper", "close", "wax", "star", "page", "pageLive", "pageSoft", "bloom"].includes(name)) return;
    if (!manual && (!prefs.effects || !foreground() || sound?.index !== undefined ||
        sound?.key === "done" || sound?.key === "hello")) return;
    play(name, {manual});
  }

  function clearPetals() {
    clearTimeout(clearLeaves);
    petals?.remove();
    petals = null;
    detachIdle();
  }

  function scatter(kind, main) {
    clearPetals();
    if (!motion()) return;
    attach(main);
    const bloom = prefs.motion === 2;
    const bookmark = kind === "mark";
    const subtle = kind === "quiet";
    const count = subtle ? 3 : bookmark ? 6 : Math.min(rule().petals, bloom ? 20 : 7);
    const duration = subtle ? 650 : bookmark ? 1000 : rule().typing === "fade" ? 1500 : bloom ? 3450 : 2200;
    const width = frame.clientWidth;
    const height = frame.clientHeight;
    const center = bookmark ? .84 : kind === "done" ? .87 : .26;
    const radius = subtle ? 42 : bookmark ? 65 : kind === "done" ? 128 : Math.min(width * .3, 330);
    petals = make("div", "ely-fall");
    petals.setAttribute("aria-hidden", "true");
    for (let i = 0; i < count; i++) {
      const petal = make("i", "");
      const dx = (Math.random() * 2 - 1) * radius;
      const lift = bookmark ? 12 : 60;
      const fall = (subtle ? 32 : bookmark ? 82 : Math.min(height * .34, 280)) * (.55 + Math.random());
      petal.style.left = Math.round(width * center) + "px";
      petal.style.top = kind === "hello" || subtle ? "24%" : "5%";
      petal.style.width = Math.round((bookmark ? 5 : 8) + Math.random() * 8) + "px";
      petals.append(petal);
      animate(petal, [
        { opacity: 0, transform: "rotate(8deg)" },
        { offset: .3, opacity: bloom ? .68 : .46, transform: `translate(${dx * .62}px, ${-lift * Math.random()}px) rotate(104deg) scaleY(.55)` },
        { offset: .67, opacity: .42, transform: `translate(${dx}px, ${fall * .39}px) rotate(195deg)` },
        { opacity: 0, transform: `translate(${dx - 32}px, ${fall}px) rotate(285deg) scaleY(.42)` }
      ], duration * .77, i / count * duration * .23);
    }
    frame.append(petals);
    clearLeaves = setTimeout(clearPetals, duration + 80);
  }

  function dismiss() {
    clearTimeout(removeNotice);
    notice?.remove();
    detachIdle();
  }

  function showNotice(text, reward) {
    const main = mainArea();
    if (!main || !enabled() || !foreground()) return;
    attach(main);
    if (!notice) {
      notice = make("div", "ely-receipt");
      stamp = image("ely-letter-seal");
      message = make("span", "ely-receipt-line");
      message.setAttribute("role", "status");
      replay = button("试听完成语音", "ely-replay", () => playVoice(1, true, rewardClip));
      replay.dataset.elyListen = "1";
      replay.append(icon("M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4"));
      const close = button("收起提示", "ely-dismiss", dismiss);
      close.append(icon("M6 6l12 12M6 18L18 6"));
      notice.append(stamp, message, replay, close);
    }
    paint(stamp, "seal");
    replay.hidden = !reward;
    stamp.hidden = !reward;
    message.textContent = text;
    frame.append(notice);
    animate(notice, [{ opacity: 0, translate: "0 -7px" }, { opacity: 1, translate: "0 0" }], 280);
    if (reward) animate(stamp, [{ transform: "scale(1.45) rotate(10deg)" }, { transform: "none" }], 320);
    clearTimeout(removeNotice);
    removeNotice = setTimeout(dismiss, reward ? 5500 : text.length > 17 ? 4600 : 3000);
  }

  function signal(index, preview = false, reunion = false) {
    const done = index === 1, greeting = index === 0;
    if (!enabled() || !inWindow() || focused() || sound?.urgent || viewer?.open || sheet?.isConnected) return;
    if (!done && !foreground()) return;
    const main = mainArea();
    if (!main) return;
    const kind = done ? "done" : greeting ? "hello" : "mark";
    if (greeting) {
      if (!present() || sound?.manual || sound?.key === "hello" || sound?.index === 0) return;
      if (greeted(Date.now(), reunion)) {
        reason(prefs.companionship === "daily" ? "这个时段已问候过你" : "今天已经见过啦");
        return;
      }
      onFlower("hello", motion());
    }
    const clip = index !== undefined && prefs.voice && (done ? prefs.finish : prefs.greet) && pick(index);
    const speak = clip && (!done || preview || Date.now() - lastFinish >= 600000);
    if (done && prefs.reward) {
      rewardClip = clip || pick(1);
      showNotice(speak && !url("custom1") ? clip.text : "这一笔，写好啦。", true);
    }
    const started = () => { if (greeting) { waitingForGesture = false; acknowledge(); } };
    const say = () => {
      if (greeting && !present()) return;
      playVoice(index, false, clip, () => {
        started();
        if (done && !preview) lastFinish = Date.now();
      });
    };
    if (!done && !greeting) playChime("mark", false);
    else if (prefs.effects && prefs.volume && url(kind)) {
      play(kind, {started:speak ? undefined : started, next:speak ? say : null});
    } else if (speak && prefs.volume) say();
    else if (greeting && !speak) started();
    if (done ? prefs.reward : greeting ? prefs.petals : prefs.stamp) scatter(kind, main);
  }

  function unlock(event) {
    if (!waitingForGesture || !event.isTrusted || !present() || sound || event.metaKey ||
        event.ctrlKey || event.altKey || event.key === "Escape" || event.key === "Tab") return;
    const editor = event.target?.closest?.('[data-codex-composer="true"],[contenteditable="true"],textarea');
    if (!editor?.closest('main[data-elysia-surface="home"]') || !editor.checkVisibility()) return;
    waitingForGesture = false;
    gestureTried = true;
    reason("");
    signal(0);
  }
  function input() {
    if (!enabled()) return;
    turns.reset();
    if (sound?.manual || sound?.urgent) return;
    if (sound?.key === "hello" || sound?.index === 0) {
      const spoken = sound.index === 0 && sound.spoken;
      if (sound.waiting) return soften(100);
      if (rule().typing === "keep" || (spoken && rule().typing === "reserve")) return;
      if (sound.fade) return;
      if (!spoken && prefs.voice && prefs.greet && pick(0)) reason("还没来得及问候，下次见面再说");
      soften(rule().typing === "fade" ? 140 : 65);
      if (rule().typing === "fade" && prefs.petals && motion()) {
        const main = mainArea();
        if (main) scatter("quiet", main);
      } else clearPetals();
      return;
    }
    // Preserve the existing cancellation of a queued completion line.
    if (sound || petals) hush();
  }

  function retreat() {
    waitingForGesture = false;
    clearPages();
    if (!sound?.manual && (sound?.index === 0 || sound?.key === "hello")) stopAudio();
    clearPetals();
    reason("");
  }

  function readingNote() {
    if (!present() || sound) return false;
    onFlower("note", motion());
    return true;
  }
  function keepCompany() {
    if (!present() || sound) return;
    onFlower("note", motion(), "waiting");
    if (prefs.companionship !== "lively" || !prefs.voice || !prefs.greet) return;
    const id = prefs.style ? "mhm" : "here";
    if (!available(id) || url("custom0") || prefs.greetClip !== "auto") return;
    play("voice:" + id, {index:0, waiting:true, started:() => showNotice(clips[id], false)});
  }
  function revisit(canGreet) {
    if (!foreground() || !lastAway) return;
    const away = Date.now() - lastAway;
    lastAway = undefined;
    if (away < 5 * 60 * 1000 || !present() || sound || !canGreet()) return;
    if (prefs.companionship === "gentle") onFlower("note", motion(), "return");
    else signal(0, false, true);
  }
  function leave() {
    lastAway ??= Date.now();
    clearPages();
    if (sound?.urgent) endMotion();
    else hush(true);
  }
  function readNote(text) {
    if (!present() || sound?.urgent) return;
    showNotice(text, false);
    if (!prefs.volume) return;
    if (prefs.voice && prefs.greet && pick(0)) {
      const id = prefs.style ? "mhm" : "here";
      const clip = url("custom0") || prefs.greetClip !== "auto" || !available(id)
        ? pick(0) : {key:"voice:" + id, text:clips[id]};
      playVoice(0, true, clip);
    } else if (prefs.effects) playChime("mark");
  }

  function createSheet() {
    sheet = make("div", "ely-letter");
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-label", "爱莉写给 Ely 的信");
    letterArt = image("ely-letter-art", "爱莉的来信");
    const paper = make("section", "ely-billet");
    paper.tabIndex = -1;
    const letter = make("p", "ely-letter-copy");
    const closing = make("p", "ely-letter-closing");
    const actions = make("div", "ely-letter-actions");
    const fold = button("收好这封信", "ely-fold", () => foldLetter(true));
    const seal = image("ely-letter-seal");
    paint(seal, "seal");
    fold.append(seal, "收好这封信");
    artButton = button("一起看花", "ely-blossom", () => viewArt());
    artButton.append(icon("M12 11v10m0-3Q5 19 4 15q6-1 8 3m0 0q7 1 8-3-6-1-8 3M9 5a3 3 0 1 1 6 0 3 3 0 1 1 0 6 3 3 0 1 1-6 0 3 3 0 1 1 0-6M12 7a1 1 0 1 0 .01 0"), "一起看花");
    actions.append(fold, artButton);
    paper.append(
      make("div", "ely-postmark"), make("div", "ely-letter-salute", "Dear Ely,"),
      letter, closing, make("div", "ely-letter-signature", "Yours, Elysia"), actions
    );
    sheet.append(letterArt, paper);
  }

  function paintLetter() {
    const key = artKey();
    if (sheet.dataset.art === key && (letterArt.getAttribute("src") || undefined) === url(key)) return;
    const {name, letter, end} = plates[picture()];
    sheet.dataset.art = key;
    sheet.querySelector(".ely-postmark").textContent = name;
    sheet.querySelector(".ely-letter-copy").textContent = letter;
    sheet.querySelector(".ely-letter-closing").textContent = end;
    letterArt.alt = "爱莉希雅 · " + name;
    if (url(key)) letterArt.style.setProperty("--ely-cover-art",'url("'+url(key)+'")');
    else letterArt.style.removeProperty("--ely-cover-art");
    paint(letterArt, key);
  }

  function showLetter(opener = document.activeElement) {
    const main = mainArea();
    if (!enabled() || focused() || main?.dataset.elysiaSurface !== "home") return;
    if (sheet?.isConnected && !folding) return;
    hush();
    dismiss();
    attach(main);
    if (!sheet) createSheet();
    paintLetter();
    returnTo = opener;
    sheet.inert = false;
    frame.append(sheet);
    const paper = sheet.querySelector(".ely-billet");
    paper.scrollTop = sheet.scrollTop = 0;
    paper.focus({ preventScroll: true });
    animate(sheet, [{ opacity: 0 }, { opacity: 1 }], 210);
    animate(paper, [{ opacity: 0, translate: "0 16px" }, { opacity: 1, translate: "0 0" }], 450, 105);
    playChime("paper", false);
  }

  function finishFold() {
    clearTimeout(folding);
    folding = null;
    sheet?.remove();
    detachIdle();
  }

  function foldLetter(restore) {
    if (!sheet?.isConnected) return;
    if (viewer?.open) viewer.close();
    if (restore) playChime("close", false);
    if (restore && returnTo?.isConnected) returnTo.focus({ preventScroll: true });
    sheet.inert = true;
    returnTo = null;
    if (!restore || !motion()) return finishFold();
    animate(sheet, [{ opacity: 1 }, { opacity: 0 }], 190);
    folding = setTimeout(finishFold, 185);
  }

  function paintPrint() {
    const key = artKey();
    const label = plates[picture()].name;
    viewer.dataset.art = key;
    paint(print, key);
    print.alt = "爱莉希雅 · " + label;
    pendingArt.hidden = !!url(key);
    if (!url(key)) {
      save.removeAttribute("href");
      save.removeAttribute("download");
      pendingArt.textContent = "正在展开《" + label + "》…";
      return;
    }
    save.download = "爱莉希雅-" + label + (key !== picture() ? "-月下" : "") + ".png";
    save.href = url(key);
  }

  function viewArt() {
    if (!enabled()) return;
    hush();
    if (!viewer) {
      viewer = make("dialog", "ely-art-view");
      viewer.setAttribute("aria-label", "单独看画");
      print = image("ely-print");
      const actions = make("div", "ely-print-actions");
      save = make("a", "ely-save-print");
      save.append(icon("M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"), "保存原图");
      const close = button("收起画稿", "ely-dismiss", () => viewer.close());
      close.append(icon("M6 6l12 12M6 18L18 6"));
      actions.append(save, close);
      pendingArt = make("span", "ely-print-state");
      pendingArt.setAttribute("role", "status");
      viewer.append(print, pendingArt, actions);
      listen(viewer, "close", () => {
        if (viewer.open) return;
        viewer.remove();
        // Some desktop webviews put focus back in the editor as a dialog
        // closes. Only return to the live letter that opened this print.
        if (!destroyed && enabled() && !folding && sheet?.isConnected && !sheet.inert) {
          artButton.focus({preventScroll:true});
        }
      });
    }
    paintPrint();
    if (!viewer.open) {
      document.body.append(viewer);
      viewer.showModal();
    }
  }

  function endMotion() {
    clearPetals();
    for (const effect of animations) effect.cancel();
    animations.clear();
    if (folding) finishFold();
  }

  function hush(keepPendingBell = false) {
    if (!keepPendingBell) cancelBellRequest();
    cancelGesture();
    clearPages();
    stopAudio();
    endMotion();
  }

  function update() {
    if (destroyed) return;
    prepareBell();
    if (lastStyle !== prefs.companionship || lastPaused !== prefs.companionPaused) {
      lastStyle = prefs.companionship;
      lastPaused = prefs.companionPaused;
      retreat();
    }
    if (!present() || !prefs.effects || !prefs.volume) clearPages();
    else preparePage();
    if (!enabled() || focused()) hush();
    else if (!inWindow() && !sound?.urgent) hush(true);
    else if (!prefs.volume) stopAudio();
    else if (sound && !sound.fade) {
      const { index, manual, audio } = sound;
      const allowed = index === undefined ? prefs.effects : prefs.voice && (index ? prefs.finish : prefs.greet);
      if (!manual && !allowed) stopAudio();
      else if (audio.volume !== prefs.volume * sound.gain) audio.volume = prefs.volume * sound.gain;
    }
    if (!motion() && (petals || animations.size)) endMotion();
    if (viewer?.open) {
      if (!enabled()) viewer.close();
      else if (viewer.dataset.art !== artKey() || (print.getAttribute("src") || undefined) !== url(artKey())) paintPrint();
    }
    if (!frame?.isConnected) return;
    const main = mainArea();
    if (!enabled() || focused() || !main || (!prefs.reward && !replay?.hidden) || !foreground()) dismiss();
    if (sheet?.isConnected) {
      if (!enabled() || focused() || main?.dataset.elysiaSurface !== "home") foldLetter(false);
      else paintLetter();
    }
    if (main && frame.isConnected) attach(main);
  }

  function keyDown(event) {
    if (!enabled() || event.isComposing) return;
    if (viewer?.open) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) viewer.close();
      }
      return;
    }
    if (!sheet?.isConnected || folding) return;
    if (event.key === "Escape" && (sheet.contains(event.target) || event.target === document.body)) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) foldLetter(true);
    }
    if (event.key === "Tab" && sheet.contains(event.target)) {
      const fold = sheet.querySelector(".ely-fold");
      if ((event.shiftKey && event.target !== artButton) || (!event.shiftKey && event.target === artButton)) {
        event.preventDefault();
        (event.shiftKey ? artButton : fold).focus();
      }
    }
  }

  function destroy() {
    destroyed = true;
    prepareBell();
    hush();
    dismiss();
    finishFold();
    if (viewer?.open) viewer.close();
    viewer?.remove();
    sizeObserver.disconnect();
    frame?.remove();
    returnTo = null;
  }

  listen(window, "keydown", event => { unlock(event); keyDown(event); }, { capture: true });
  listen(window, "pointerdown", unlock, { capture:true, passive:true });
  listen(window, "blur", leave);
  listen(window, "resize", sizeFrame);
  listen(document, "visibilitychange", () => document.hidden ? leave() : update());
  listen(document, "beforeinput", input, {capture:true});
  listen(document, "compositionstart", input, {capture:true});
  listen(reduced, "change", update);
  return {
    canAnimate:motion, arrive, revisit, keepCompany, readingNote, readNote, status, motionStatus, quietReason:() => quietReason,
    artFailed() {
      if (!viewer?.open) return false;
      pendingArt.textContent = "画稿未能展开，收起后再试一次。";
      return true;
    },
    closePreview() { if (sound?.manual) stopAudio(); },
    attention, clips, available, voiceLine, resetSelection, animate, showLetter, viewArt, playVoice, playChime,
    greet: () => signal(0), done: () => signal(1), previewDone: () => signal(1, true),
    mark: () => signal(), hush, update, destroy
  };
}
