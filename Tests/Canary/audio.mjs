export async function observe(a){
  await a.evaluate(sounds=>{
    const event=window.__canaryAudio=[]
    const ids=new Map(),seen=new WeakMap()
    window.__canaryPlayingCount=0
    const write=(kind,clip,extra)=>{
      if(kind==='playing')window.__canaryPlayingCount++
      event.push({t:Math.round(performance.now()*10)/10,kind,clip,...extra})
    }
    const bells=new WeakSet()
    const create=URL.createObjectURL
    URL.createObjectURL=function(file){
      const src=create.apply(this,arguments)
      if(file?.type?.startsWith('audio/')&&sounds[file.size])ids.set(src,sounds[file.size])
      if(ids.get(src)==='attention')bells.add(file)
      return src
    }
    const revoke=URL.revokeObjectURL
    URL.revokeObjectURL=function(url){ids.delete(url);return revoke.apply(this,arguments)}
    const play=HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play=function(){
      const clip=ids.get(this.src)
      if(!clip)return play.apply(this,arguments)
      if(!seen.has(this)){
        for(const kind of ['playing','ended','pause','error','emptied']){
          this.addEventListener(kind,()=>write(kind,clip,{time:Math.round(this.currentTime*1000),duration:Math.round(this.duration*1000)}),{capture:true})
        }
        seen.set(this,clip)
      }
      write('play',clip,{volume:this.volume})
      const p=play.apply(this,arguments)
      p.catch(e=>write('reject',clip,{error:e.name}))
      return p
    }
    // Follow only the bundled alert from its Blob to the decoded buffer.
    // start() alone isn't evidence of sound. Observe samples after the
    // user's gain, without connecting a second output or changing volume.
    const mark=(kind,extra)=>write(kind,'attention',{lane:'buffer',...extra})
    const rejected=e=>mark('reject',{error:e.name})
    const bytes=Blob.prototype.arrayBuffer
    Blob.prototype.arrayBuffer=function(){
      const p=bytes.apply(this,arguments)
      if(bells.has(this)){
        mark('prepare')
        p.then(data=>bells.add(data),rejected)
      }
      return p
    }
    const decode=BaseAudioContext.prototype.decodeAudioData
    BaseAudioContext.prototype.decodeAudioData=function(data){
      const p=decode.apply(this,arguments)
      if(bells.has(data)){
        p.then(buffer=>bells.add(buffer),rejected)
        const closed=()=>{
          if(this.state!=='closed')return
          this.removeEventListener('statechange',closed)
          mark('closed')
        }
        this.addEventListener('statechange',closed)
      }
      return p
    }
    const gains=new WeakMap()
    const proto=AudioBufferSourceNode.prototype
    const connect=proto.connect,start=proto.start
    proto.connect=function(to){
      if(bells.has(this.buffer)&&to instanceof GainNode)gains.set(this,to)
      return connect.apply(this,arguments)
    }
    proto.start=function(){
      const gain=gains.get(this)
      if(!gain)return start.apply(this,arguments)
      const context=this.context,detector=context.createAnalyser()
      detector.fftSize=8192
      const samples=new Float32Array(detector.fftSize)
      gain.connect(detector)
      const duration=Math.round(this.buffer.duration*1000)
      const stamp=context.currentTime
      mark('play',{volume:gain.gain.value})
      const time=()=>Math.round((context.currentTime-stamp)*1000)
      const poll=setInterval(()=>{
        detector.getFloatTimeDomainData(samples)
        let peak=0
        for(const value of samples)peak=Math.max(peak,Math.abs(value))
        if(peak>0&&context.state==='running'){
          mark('playing',{volume:gain.gain.value,peak,time:time(),duration})
          clearInterval(poll)
        }
      },50)
      const finish=()=>{clearInterval(poll);detector.disconnect()}
      this.addEventListener('ended',()=>{
        finish()
        mark(time()>=duration-30?'ended':'pause',{time:time(),duration})
      },{capture:true,once:true})
      context.addEventListener('statechange',()=>{if(context.state==='closed')finish()})
      try{return start.apply(this,arguments)}
      catch(error){finish();rejected(error);throw error}
    }
    document.addEventListener('beforeinput',e=>{if(e.target.matches('[data-codex-composer=true]'))write('input')},true)
    // No input text, account, conversation or URL crosses this boundary.
  },a.meta.sounds)
}
