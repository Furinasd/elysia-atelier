export default async function(a){
  const {wait,surface,log}=a
  await wait(2600)
  const info=await surface()
  await log('smoke',info)
  if(!info.composer)throw Error(info.login?'Sign-in required':'No editor yet')
}
