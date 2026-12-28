// The editor and photo viewer run in the real, isolated Codex window.
// Inspect the save link without writing to Downloads or opening another app.
import {deskTest} from './common.mjs'
import {join} from 'node:path'

export default async a=>{
  const t=deskTest(a)
  const {meta,base,log,fs,assert,wait,ev,evaluate,until}=a
  assert.equal(meta.group,'C')
  const label={morning:'晨安',heart:'收笔',letter:'来信',back:'回眸',reading:'共读',moon:'晚安',cat:'午后花房'}
  const ending={morning:'送给你啦',heart:'了不起的你',letter:'画了一颗心',back:'精灵的耳朵',reading:'你慢慢读',moon:'转弯的地方',cat:'白色的毛'}
  const image=key=>join(base,'Resources/Engine/assets/theme-art/elysia-v5-'+key+'.png')
  const ready=key=>until('portrait '+key,()=>evaluate(key=>
    document.querySelector('main[data-elysia-surface=home] .ely-portrait')?.dataset.art===key,key))
  const viewer=async(pic,key)=>{
    await until('decoded print',()=>ev('document.querySelector(".ely-print")?.naturalWidth>0'))
    const data=await evaluate(()=>{
      const img=document.querySelector('dialog[open] .ely-print')
      const a=document.querySelector('.ely-save-print')
      const paper=document.querySelector('.ely-letter-art')
      const style=getComputedStyle(img),rect=img.getBoundingClientRect()
      const close=document.querySelector('.ely-art-view .ely-dismiss')
      const b=close.getBoundingClientRect()
      return {name:img.alt,file:a.download,fit:style.objectFit,dim:[img.naturalWidth,img.naturalHeight],
        full:Math.abs(rect.width-innerWidth)<1&&Math.abs(rect.height-innerHeight)<1,
        hit:close.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),
        source:img.src.startsWith('blob:')&&a.href===img.src&&(!paper||paper.src===img.src),
        loaded:document.querySelector('.ely-print-state').hidden}
    })
    const png=await fs.readFile(image(key))
    await log('full-painting',{pic,key,...data})
    assert.equal(data.name,'爱莉希雅 · '+label[pic])
    assert.equal(data.file,'爱莉希雅-'+label[pic]+(key!==pic?'-月下':'')+'.png')
    assert.equal(data.fit,'contain')
    assert.deepEqual(data.dim,[png.readUInt32BE(16),png.readUInt32BE(20)])
    assert(data.full&&data.source&&data.hit&&data.loaded)
  }
  await t.size(1380,830)
  if((await t.info()).surface!=='home')await t.go('home',{settle:640})
  await t.focus()
  await t.insert('写给你')
  await wait(240)
  for(const [pic,mode,key] of [
    ['letter','day','letter'],['letter','night','billet'],['back','day','back'],['back','night','nocturne'],
    ['reading','night','reading'],['moon','day','moon'],['cat','day','cat'],['morning','day','morning'],['heart','night','heart']
  ]){
    await t.sim({homePic:pic,mode})
    await ready(key)
    await t.events()
    await t.act('letter')
    await wait(670)
    const letter=await evaluate((pic,key,suffix)=>{
      const el=document.querySelector('.ely-letter')
      const img=el.querySelector('.ely-letter-art')
      return el.dataset.art===key&&el.contains(document.activeElement)&&
        el.querySelector('.ely-postmark')?.textContent===pic&&
        el.querySelector('.ely-letter-closing').textContent.includes(suffix)&&img.naturalWidth>0&&
        img.alt==='爱莉希雅 · '+pic&&getComputedStyle(img).objectFit==='contain'
    },label[pic],key,ending[pic])
    assert(letter,'wrong text, focus or illustration for '+key)
    if(pic==='letter')await t.shot('unfold-'+mode)
    await t.click('.ely-letter .ely-blossom')
    await viewer(pic,key)
    if(pic==='cat'||key==='billet')await t.shot('print-'+key)
    await t.esc()
    await until('return to note',()=>ev('!document.querySelector(".ely-art-view[open]")&&document.activeElement?.matches(".ely-letter .ely-blossom")'))
    await wait(120)
    assert(await ev('document.activeElement?.matches(".ely-letter .ely-blossom")'), 'lost focus on return to '+key)
    await t.esc()
    await wait(470)
    assert(await ev('document.activeElement?.matches("[data-ely-action=letter]")'), 'lost letter opener for '+key)
    assert(!await ev('!!document.querySelector(".ely-letter")'))
    const sounds=(await t.events()).filter(e=>e.kind==='playing').map(e=>e.clip)
    assert.deepEqual(sounds,['paper','close'])
    await t.focus()
    assert.equal((await t.editState()).n,3)
  }
  await t.clear()
  await t.sim(meta.prefs)
  await ready('letter')
  await t.openQuick()
  await t.act('tab:0')
  await wait(410)
  await t.act('pic:0')
  await ready('back')
  const saved=()=>a.json(a.stateRoot+'/elysia5.json')
  await until('manual choice',async()=>(await saved()).homePic==='back')
  await t.act('autoPic')
  await ready('letter')
  await until('automatic choice',async()=>(await saved()).homePic==='auto')
  assert.equal((await saved()).pic,meta.prefs.pic)
  await t.esc()
  await t.reset()
}
