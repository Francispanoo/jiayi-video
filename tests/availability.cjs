const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const api={setTimeout,clearTimeout,URL}
let loads=0
api.document={createElement:()=>({
  pause(){},removeAttribute(){this.src=''},
  load(){
    if(!this.src)return
    loads++
    const path=new URL(this.src).pathname
    this.readyState=3; this.videoWidth=1920; this.videoHeight=path.includes('sd')?480:1080
    this.duration=path.includes('preview')?90:5400
    setTimeout(()=>path.includes('offline')?this.onerror():this.onloadeddata(),2)
  }
})}
vm.createContext(api)
vm.runInContext(fs.readFileSync(__dirname+'/../web/verify.js','utf8'),api)
function track(id){return {url:'https://film.example/'+id,kind:'video',expected:5400}}
function movie(id){return {id,duration:5400,sources:[track(id)]}}
;(async()=>{
 for(const id of ['sd','preview','offline'])assert.equal(await api.checked(movie(id)),null)
 assert.equal(await api.checked({sources:[{kind:'embed'}]}),null)
 const fallback=movie('offline');fallback.sources.push(track('hd'))
 const good=await api.checked(fallback)
 assert.equal(good.sources[0].url,track('hd').url)
 assert.equal(good.sources[0].h,1080)
 assert.equal(good.sources.length,1)
 const count=loads
 await api.checked(fallback)
 assert.equal(loads,count)
 api.rejectTrack(good.sources[0])
 assert.equal(await api.checked(fallback),null)
 let visible=[]
 await api.scan(['sd','preview','offline','first','second','third'].map(movie),()=>true,rows=>visible=rows.map(v=>v.id),2)
 assert.deepEqual([...visible],['first','second'])
 console.log('画质、试看时长、失效、备用线路、缓存及列表过滤测试通过')
})().catch(e=>{console.error(e);process.exitCode=1})
