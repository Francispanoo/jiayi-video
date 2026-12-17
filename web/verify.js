'use strict'
// A working URL alone proves neither resolution nor that the browser can decode it.
const tested=new Map(),testing=new Map()
let activeChecks=0
const waiting=[]
function admit(){
 if(activeChecks<2){activeChecks++;return Promise.resolve()}
 return new Promise(resolve=>waiting.push(resolve))
}
function release(){
 if(waiting.length)waiting.shift()()
 else activeChecks--
}
function usableTracks(f){
 return f.sources.filter(s=>['video','hls'].includes(s.kind)&&(!s.h||s.h>=720)&&s.url.startsWith('https://'))
}
function probe(s,duration){
 return new Promise(resolve=>{
  const v=document.createElement('video')
  let hls,done=false
  v.muted=true;v.playsInline=true;v.preload='auto'
  const timer=setTimeout(()=>end(null),13500)
  function end(value){
   if(done)return
   done=true
   clearTimeout(timer)
   v.onerror=v.onloadeddata=v.oncanplay=null
   if(hls)hls.destroy()
   v.pause();v.removeAttribute('src');v.load()
   resolve(value)
  }
  const inspect=()=>{
   const length=s.expected||duration
   if(v.readyState<2)return
   const ok=v.videoHeight>=720&&v.videoWidth>=900&&Number.isFinite(v.duration)&&length>=60&&
    Math.abs(v.duration-length)<=Math.min(35,Math.max(3,length*.012))
   end(ok?{...s,w:v.videoWidth,h:v.videoHeight,expected:length}:null)
  }
  v.onloadeddata=v.oncanplay=inspect
  v.onerror=()=>end(null)
  if(s.kind==='hls'&&!v.canPlayType('application/vnd.apple.mpegurl')){
   if(!window.Hls?.isSupported()){end(null);return}
   hls=new Hls({maxBufferLength:1,maxMaxBufferLength:3,backBufferLength:0,enableWorker:false})
   hls.on(Hls.Events.ERROR,(_,e)=>{if(e.fatal)end(null)})
   hls.loadSource(s.url);hls.attachMedia(v)
  }else{v.src=s.url;v.load()}
 })
}
function rejectTrack(s){
 tested.set(s.url,{value:null,until:Date.now()+180000})
}
function stillAvailable(f){
 if(f.section==="series")return true
 if(f.section)return !unavailable.has(f.sources[0].key)
 const record=tested.get(f.sources[0].url)
 return !record||record.value!==null||record.until<=Date.now()
}
async function checkTrack(s,length,needed){
 const key=s.url
 const existing=tested.get(key)
 if(existing?.until>Date.now())return existing.value
 if(testing.has(key))return testing.get(key)
 await admit()
 if(!needed()){release();return null}
 if(testing.has(key)){release();return testing.get(key)}
 const task=probe(s,length).catch(()=>null)
 testing.set(key,task)
 try{
  const value=await task
  tested.set(key,{value,until:Date.now()+(value?600000:180000)})
  return value
 }finally{testing.delete(key);release()}
}
async function checked(f,needed=()=>true){
 if(f.section==="series")return f.episodes?.length?{...f,confirmed:true}:null
 if(f.section)return checkSelection(f,needed)
 const tracks=usableTracks(f)
 for(const s of tracks){
  if(!needed())return null
  const value=await checkTrack(s,f.duration,needed)
  if(value)return {...f,verified:true,sources:[value,...tracks.filter(x=>x.url!==s.url&&!(tested.get(x.url)?.value===null&&tested.get(x.url)?.until>Date.now()))]}
 }
 return null
}
async function scan(rows,needed,update,limit=rows.length){
 let index=0,count=0
 const found=new Map()
 async function worker(){
   while(needed()&&index<rows.length&&found.size<limit){
    const n=index++
    const f=await checked(rows[n],needed)
    if(!needed())return
    if(f)found.set(n,f)
    count++
    for(const [key,item] of found)if(!stillAvailable(item))found.delete(key)
    update([...found.keys()].sort((a,b)=>a-b).slice(0,limit).map(n=>found.get(n)),count)
   }
 }
 await Promise.all([worker(),worker()])
}
