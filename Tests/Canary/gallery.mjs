import {deskTest} from './common.mjs'
export default async a=>{
 const t=deskTest(a),{log,wait,ev,meta,assert}=a
 const sheet=async (name)=>{
   const m=await t.info()
   const data=await ev(`(()=>{
     const crest=document.querySelector('#ely-controls [data-ely-action=menu]')
     const rect=crest?.getBoundingClientRect()
     const hit=!!rect&&crest.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2))
     return {crest:hit, address:[...document.querySelectorAll('.ely-address')].some(n=>n.offsetWidth>0&&n.checkVisibility()),
       p:document.querySelector('.ely-portrait')?.dataset.art}
   })()`)
   await log('geometry-'+name,{...m,...data})
   assert(m.editorHit&&m.editor[1]>0&&m.editor[1]+m.editor[3]<m.height&&m.overflow<2)
   assert(data.crest,'control is obscured on '+name)
   await t.shot(name)
   return m
 }
 if((await t.info()).surface!=='home')await t.go('home',{settle:750})
 await t.size(1420,860)
 await t.sim({homePic:'back',pic:'letter',mode:'night'})
 await t.shot('back-night')
 await t.openQuick()
 await t.shot('quick-night')
 await t.act('tab:2')
 await wait(350)
 await t.shot('sound-night')
 await t.esc()
 await wait(270)
 await t.go('short',{settle:950})
 await t.shot('short-night')
 await t.go('images',{settle:1900})
 await t.shot('images-night')
 await t.go('home',{settle:750})
 await t.sim({homePic:'cat',mode:'day'})
 await t.shot('garden-wide')
 await t.size(1000,712)
 await t.sim({homePic:'letter'})
 await sheet('home-compact')
 // Pick viewport widths from the measured sidebar, which can change between builds.
 const inset=1000-(await t.info()).main[2]
 for(const [target,height] of [[724,700],[716,700],[716,560],[724,560]]){
   await t.size(inset+target,height)
   const m=await sheet('home-'+target+'-'+height)
   assert(Math.abs(m.main[2]-target)<=2,'breakpoint not reached')
 }
 await t.size(580,715)
 await sheet('home-mini')
 await t.openQuick()
 await t.shot('quick-mini')
 await t.esc()
 await wait(300)
 await t.reset()
 await t.size(1370,826)
 for (const [homePic,mode] of [['back','day'],['letter','night'],['reading','night'],['moon','day'],['cat','night']]){
   await t.sim({homePic,mode})
   await sheet('art-'+homePic+'-'+mode)
 }
 await t.sim(meta.prefs)
 await t.go('short',{settle:1200})
 const baseline=(await t.info()).editor
 for (const [pic,mode] of [['letter','day'],['letter','night'],['back','night'],['cat','day'],['reading','night'],['moon','day']]){
   await t.sim({pic,mode})
   const m=await sheet('read-'+pic+'-'+mode)
   assert(m.editor.every((v,i)=>Math.abs(v-baseline[i])<=1),'portrait changed the input position')
 }
 await t.sim(meta.prefs)
 await t.reset()
 await t.check('gallery-end')
}
