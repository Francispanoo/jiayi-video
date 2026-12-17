const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const catalog=require('../web/domestic.json')
const keys=new Set()
for(const f of catalog){
 assert.ok(f.sources.length)
 for(const [i,s] of f.sources.entries()){
  assert(!keys.has(s.key));keys.add(s.key)
  assert(s.h>=720 && s.w>=900 && s.expected>1190)
  if(f.section==='cctv'){
   assert.equal(s.kind,'official')
   assert.equal(new URL(s.page).hostname,'tv.cctv.com')
  }else{
   assert.equal(s.kind,'youtube')
   assert.equal(s.page,'https://www.youtube.com/watch?v='+s.key)
   assert.equal(new URL(s.url).pathname,'/embed/'+s.key)
   assert.equal(new URL(s.url).origin,'https://www.youtube.com')
   if(f.category==='tv')assert.equal(s.episode,i+1)
   else assert(s.expected>3600)
  }
 }
}
const banned=new Set()
const context={api:async path=>({available:!banned.has(path.split('=')[1])})}
vm.createContext(context)
for(const file of ['verify','domestic'])vm.runInContext(fs.readFileSync(__dirname+'/../web/'+file+'.js','utf8'),context)
;(async()=>{
 const drama=catalog.find(f=>f.section==='drama')
 const movie=catalog.find(f=>f.section==='cinema'&&f.sources.length>1)
 assert((await context.checked(drama)).confirmed)
 banned.add(drama.sources[0].key);banned.add(movie.sources[0].key)
 context.resetDomestic()
 assert.equal(await context.checked(drama),null)
 assert.equal((await context.checked(movie)).sources[0].key,movie.sources[1].key)
 movie.sources.forEach(s=>banned.add(s.key))
 context.resetDomestic()
 assert.equal(await context.checked(movie),null)
 assert.equal(await context.checked(catalog[1],()=>false),null)
 console.log('国内片单、集序、失效影片隐藏与备用线路测试通过')
})().catch(e=>{console.error(e);process.exitCode=1})
