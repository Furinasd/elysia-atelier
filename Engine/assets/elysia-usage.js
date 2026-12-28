// This component runs in the verified top-level Codex page. Reduce client
// notifications here, before waking the workshop over its existing pipe.
function createElyUsage({listen,panel,make}) {
  const id = v => typeof v==="string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
  const values = n => n && [n.totalTokens,n.inputTokens,n.outputTokens,n.cachedInputTokens];
  const valid = v => Array.isArray(v) && v.every(x=>Number.isSafeInteger(x)&&x>=0);
  const related=new Set();
  let queue=[],ticket=0,lastQuiet=null,model=null,timer,expired=false,signedOut=false;
  function emit(...row) {
    if(queue.length>=128) queue=[["gap"]];
    queue.push(row);
    if(queue.length===1 || queue[0][0]==="gap") window.__elysiaPetalPending?.("changed");
  }
  listen(window,"message",({source,origin,data})=>{
    if(source!==window || origin!==location.origin || data?.type!=="mcp-notification" || data.hostId!=="local") return;
    const {method,params}=data;
    // Routing discovery is explicitly documented as the same owner.
    if(method==="account/updated" && params?.reason==="workspaceRoutingReady") return;
    if(method==="account/updated" || method==="account/logout/completed") {
      related.clear();
      const logout=method==="account/logout/completed" || params?.authMode===null;
      emit("account",logout);
      receive(null,0,logout);
      return;
    }
    if(method==="thread/started") {
      const child=params?.thread;
      if(id(child?.id) && id(child.parentThreadId)) {
        related.add(child.id);
        if(related.size>512) related.delete(related.values().next().value);
      }
      return;
    }
    const thread=params?.threadId;
    if(!id(thread)) return;
    if(method==="turn/started" || method==="turn/completed") {
      const turn=params.turn;
      if(!id(turn?.id)) return;
      if(method==="turn/started") emit("start",thread,turn.id,related.has(thread) || (id(turn.rootTurnId) && turn.rootTurnId!==turn.id));
      else emit("end",thread,turn.id,turn.status==="completed" && !turn.error);
    } else if(method==="thread/tokenUsage/updated" && id(params.turnId)) {
      const total=values(params.tokenUsage?.total), last=values(params.tokenUsage?.last);
      if(valid(total)) emit("count",thread,params.turnId,total,valid(last)?last:null);
    }
  });
  const time=(ms,day=false)=>new Intl.DateTimeFormat("zh-CN",{hour12:false,timeZone:"Asia/Shanghai",
    ...(day?{month:"numeric",day:"numeric"}:{}),hour:"2-digit",minute:"2-digit"}).format(ms);
  const tokens=n=>n.toLocaleString("zh-CN");
  const interval=m=>!m?"当前":m===10080?"每周":m%1440===0?(m/1440)+" 天":m%60===0?(m/60)+" 小时":m+" 分钟";
  function paint() {
    const container=panel.querySelector(".ely-usage");
    if(!container) return;
    const parts=[];
    if(!model) {
      parts.push(make("p","ely-caption",signedOut?"请先在 Codex 登录。":expired?"尚未取得数据，请稍后刷新。":"正在核对今日用量…"));
    } else {
      const {today,windows,turn}=model;
      const origin=today.source==="official"?"官方统计":today.source==="local"?
        "本机自 "+time(today.from)+" 已记录"+(today.gap?" · 有缺口":""):"暂无数据";
      const top=make("div","ely-usage-top");
      top.append(make("span","","今日 Token"),make("span","",origin));
      const amount=make("div","ely-usage-number",today.tokens==null?"—":tokens(today.tokens));
      parts.push(top,amount);
      for(const w of windows){
        const title=(w.group===1?"Spark · ":w.group===2?"其他 · ":"")+interval(w.minutes)+"额度";
        const line=make("div","ely-usage-period");
        const pct=w.remaining.toLocaleString("zh-CN",{maximumFractionDigits:1})+"%";
        line.append(make("b","",title+"  剩余 "+pct),make("span","",w.reset?time(w.reset,true)+" 重置":"重置时间未知"));
        const bar=make("div","ely-usage-meter");
        const fill=make("i","");
        fill.style.width=w.remaining+"%";
        bar.append(fill);
        parts.push(line,bar);
      }
      if(!windows.length) parts.push(make("p","ely-caption",model.status==="login"?"请先在 Codex 登录。":"额度暂不可用"));
      const details=make("div","ely-usage-turn");
      const percent=turn?.input?Math.round(100*turn.cached/turn.input)+"%":"—";
      parts.push(make("div","ely-usage-label","最近一轮"));
      if(turn) {
        for(const [key,value] of [["输入",tokens(turn.input)],["输出",tokens(turn.output)],["缓存命中",percent]]){
          const metric=make("div","");
          metric.append(make("span","",key),make("strong","",value));
          details.append(metric);
        }
        parts.push(details);
      } else parts.push(make("p","ely-caption",model.incomplete?"本轮数据不全":"还没有记录到完整的一轮。"));
      parts.push(make("p","ely-caption","更新于 "+time(model.at)+" · 北京时间"));
    }
    container.replaceChildren(...parts);
  }
  function receive(data,number,login=false) {
    if(data && number!==ticket) return;
    clearTimeout(timer);
    model=data;
    signedOut=login;
    expired=!data;
    if(!data) ticket++;
    paint();
  }
  function refresh(force=false) {
    clearTimeout(timer);
    ticket++;
    expired=false;
    signedOut=false;
    model=null;
    paint();
    emit("read",ticket,force);
    timer=setTimeout(()=>{expired=true;paint();},15000);
  }
  return {
    take(){const result=queue;queue=[];return result;},receive,refresh,paint,
    quiet(flag){if(lastQuiet!==flag){lastQuiet=flag;emit("quiet",flag);}},
    attention(thread,active,oneOff=false){
      if(id(thread)) emit(active?"wait":"release",thread,oneOff);
    },
    done(turn) {
      // Background title generation can also complete. Pair with the response
      // actually visible when the front-window completion chime is eligible.
      const d=turn?.querySelector("[data-response-update-thread][data-response-update-turn]")?.dataset;
      if(id(d?.responseUpdateThread)&&id(d?.responseUpdateTurn)) emit("shown",d.responseUpdateThread,d.responseUpdateTurn);
    },
    destroy(){clearTimeout(timer);queue=[];related.clear();model=null;}
  };
}
