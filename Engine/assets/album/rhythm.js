// Loaded by the local album and inside the renderer's private closure.
// A route is a new page only once it is visible. 500 ms itself is a burst.
var ElyRhythm = (() => {
  const styles = {
    daily:  {name:"朝夕相伴", page:"page",     rhythm:"first", typing:"reserve", petals:10, pagePetals:3},
    lively: {name:"活泼亲密", page:"pageLive", rhythm:"every", typing:"keep",    petals:18, pagePetals:5},
    gentle: {name:"温柔守候", page:"pageSoft", rhythm:"last",  typing:"fade",    petals:4,  pagePetals:1}
  };
  const resolve = key => Object.hasOwn(styles, key) ? styles[key] : styles.daily;
  // Every visible landing can respond, even between two chimes.
  function pagePetals(style, motion) {
    const count = resolve(style).pagePetals;
    return motion === 2 ? count : motion === 1 ? Math.ceil(count / 2) : 0;
  }
  const interval = 500;
  const period = hour => hour < 12 ? 0 : hour < 18 ? 1 : 2;
  const dailyLine = hour => hour < 6 || hour >= 20 ? "rest" :
    hour < 12 ? "morning" : hour < 18 ? "day" : "here";
  function note(style, hour = new Date().getHours()) {
    if (style === "lively") return "猜猜我藏在哪儿？就在你刚读到的这一行呀。";
    if (style === "gentle") return "这一页，借我夹一朵花吧。等你读完，它就开了。";
    return hour < 6 || hour >= 20 ? "借一点月光，替你留住读到的这一行。" :
      hour < 12 ? "今早花瓣上的第一颗露珠，留给你啦。" :
      hour < 18 ? "午后的阳光正好，分你一小片。" : "今天最后一抹晚霞，我替你夹在这里了。";
  }
  function sequence(chime) {
    let last, tail;
    const reset = () => {
      clearTimeout(tail);
      last = undefined;
    };
    const arrive = (style, now = performance.now()) => {
      const rule = resolve(style);
      const first = last === undefined || now - last > interval;
      last = now;
      clearTimeout(tail);
      if (rule.rhythm === "last") tail = setTimeout(() => chime(rule.page), interval + 1);
      else if (first || rule.rhythm === "every") chime(rule.page);
    };
    return {arrive, reset};
  }
  return {resolve, sequence, interval, period, dailyLine, note, pagePetals, styles:Object.keys(styles)};
})();
