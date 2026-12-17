'use strict'
// These editorial selections were tested in Chrome. Cross-origin players control quality.
let otherSelections=[],domestic=[],ytReady,ytPlayer
const domesticCache=new Map(), unavailable=new Set()
function domesticCheck(s){
 if(unavailable.has(s.key))return Promise.resolve(false)
 const old=domesticCache.get(s.key)
 if(old?.until>Date.now())return old.promise
 const promise=api('domestic?id='+encodeURIComponent(s.key)).then(r=>r.available===true).catch(()=>false)
 domesticCache.set(s.key,{promise,until:Date.now()+300000})
 return promise
}
async function checkSelection(f,needed){
 const candidates=f.category==='movie'?f.sources:f.sources.slice(0,1)
 for(const first of candidates){
  if(!needed())return null
  if(unavailable.has(first.key))continue
  await admit()
  try{
   if(!needed())return null
   if(await domesticCheck(first)&&needed()&&!unavailable.has(first.key)){
    return {...f,confirmed:true,sources:[first,...f.sources.filter(s=>s.key!==first.key&&!unavailable.has(s.key))]}
   }
  }finally{release()}
 }
 return null
}
function resetDomestic(){
 domesticCache.clear()
 unavailable.clear()
}
function seriesText(f){
 const n=f.sources.length
 return f.category==='movie'?duration(f.duration):n===1?'第 1 集':'已测 '+n+' 集'
}
function openCCTV(f){
 window.open(f.sources[0].page,'_blank','noopener,noreferrer')
}
function loadYT(){
 if(window.YT?.Player)return Promise.resolve()
 if(!ytReady)ytReady=new Promise((resolve,reject)=>{
  window.onYouTubeIframeAPIReady=resolve
  const script=html('script')
  script.src='https://www.youtube.com/iframe_api'
  script.onerror=()=>{ytReady=null;reject(Error('无法连接播放器'))}
  document.head.append(script)
 })
 return ytReady
}
function episodePlayer(f,s,index){
 const frame=html('iframe')
 frame.title=f.title+' '+s.label
 frame.allow='autoplay; fullscreen; picture-in-picture; encrypted-media'
 frame.allowFullscreen=true
 frame.referrerPolicy='strict-origin-when-cross-origin'
 frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation')
 frame.src=s.url+'&enablejsapi=1&origin='+encodeURIComponent(location.origin)
 stage.replaceChildren(frame)
 $('now').textContent=f.title+(s.episode?' · 第 '+s.episode+' 集':'')
 statusBar.textContent='YouTube 官方播放器 · 清晰度自动调节，可能有广告'
 const active=()=>current===f&&stage.contains(frame)
 const failed=async()=>{
   if(!active())return
   unavailable.add(s.key)
   lines.options[index].disabled=lines.options[index].hidden=true
   if(f.section==='cinema'){
    for(const [i,track] of f.sources.entries()){
     if(unavailable.has(track.key))continue
     if(await domesticCheck(track)&&active()){load(i);return}
    }
    if(!active())return
   }
   if(index===0||f.section==='cinema')purge(f)
   statusBar.textContent='该集已不可用，已隐藏。可切换其他已测集数。'
   stage.replaceChildren(html('div','notice','当前网络或地区无法播放这条线路。'))
 }
 loadYT().then(()=>{
  if(!active())return
  ytPlayer=new YT.Player(frame,{events:{
   onError:failed,
   onAutoplayBlocked:()=>{if(active())statusBar.textContent='点击画面中的播放按钮开始观看'},
   onStateChange:e=>{
    if(!active()||e.data!==1)return
    const length=e.target.getDuration()
    if(length>0&&Math.abs(length-s.expected)<8){
     statusBar.textContent='正片 · '+duration(s.expected)+' · 清晰度可在播放器齿轮菜单中选择'
     record(f)
    }
   }
  }})
 }).catch(()=>{if(active())statusBar.textContent='请使用画面内的播放按钮，或点击原站'})
}
function domesticMode(next){
 if(next==='serial')return chooseSeriesFilter(next)
 kind=next
 category=next==='drama'||next==='cctv'?'tv':next==='fresh'?'doc':'movie'
 rankCount=12
 renderBoard()
}
async function domesticBoard(root,side,valid){
 const mode=kind
 const control=html('div','line')
 const h=html('h2')
 h.innerHTML=icon('chart')+(mode==='drama'?'国内热剧':mode==='cinema'?'国产电影':'央视热剧')
 const actions=[['drama','热剧'],['cinema','电影'],['serial','追剧']]
 control.append(h,tabs(actions,mode,domesticMode))
 const meta=html('div','rankmeta'),status=html('span','','核对中…')
 const origin=mode==='drama'?'热播选集 · 12 月 17 日':mode==='cinema'?'爱奇艺飙升榜 / 频道选片':'央视热榜 · 原站选集'
 meta.append(html('span','',origin),status)
 const rows=html('div',side?'rows':'rankgrid')
 root.replaceChildren(control)
 if(!side){
  const bar=html('div','line boardtools')
  bar.append(tabs([['heat','经典电影'],['fresh','纪录片']],'',domesticMode),button('重新检测',()=>{resetDomestic();renderBoard()}))
  root.append(bar)
 }
 root.append(meta)
 if(!side)root.append(html('p','note',mode==='cctv'?'点击打开央视官网第 1 集，在右侧选集。首集和大结局已实测，中间各集未逐一验证。':(mode==='drama'?'按来源分组，标注当前匹配的榜位。点击从第 1 集播放，下方菜单选集。':'爱奇艺电影飙升榜在前，另列近期频道选片。')+' 12 月 17 日本机实测高清，打开列表时复核公开状态。YouTube 可能有广告，画质随网络调节。'))
 root.append(rows)
 const pool=domestic.filter(f=>f.section===mode)
 if(!side&&mode!=='cctv'){
  const groups=mode==='cinema'?[['飙升','rising']]:[['爱奇艺','hot'],['百度','baidu'],['豆瓣上新','new']]
  const category=mode==='cinema'?'movie':'tv'
  for(const f of pool)f.liveRank=0
  await Promise.allSettled(groups.map(async ([label,source])=>{
   const list=await api('chart?kind='+source+'&category='+category)
   if(!valid())return
   for(const f of pool.filter(x=>x.board===label||mode==='cinema')){
    const i=list.items.findIndex(item=>item.title===f.title&&(!['hot','rising'].includes(source)||item.note.startsWith('2026')))
    if(i!==-1)f.liveRank=i+1
   }
  }))
  if(!valid())return
  const weight=f=>f.liveRank?(mode==='cinema'?0:groups.findIndex(g=>g[0]===f.board)*100)+f.liveRank:999
  pool.sort((a,b)=>weight(a)-weight(b))
  meta.firstChild.textContent=mode==='drama'?'爱奇艺热播 / 百度热搜 / 豆瓣上新':'爱奇艺电影飙升榜 / 频道选片'
 }
 let count=0
 const present=list=>{
  const items=list.filter(f=>!unavailable.has(f.sources[0].key))
  rows.replaceChildren(...items.map((f,i)=>{
    const metric=mode==='cinema'?(side?duration(f.duration):f.liveRank?'飙升 #'+f.liveRank:'频道选片'):mode==='cctv'?f.total+' 集 ↗':side?f.sources.length+' 集':f.liveRank?f.board+' #'+f.liveRank:'近期选集'
    const row=rowButton(f,i+1,metric,side)
    row.querySelector('.res').textContent=mode==='cctv'?'官网 ↗':'小窗'
    if(!side)row.querySelector('small').textContent=[f.genre,f.en,mode==='cctv'?'首尾集实测 720p':seriesText(f)+' · 实测 '+f.sources[0].h+'p'].join(' · ')
    return row
  }))
  count=items.length
  status.textContent='核对中 · '+count
 }
 await scan(pool,valid,present,side?5:pool.length)
 if(!valid())return
 status.textContent=count+' 部'
 if(!count){
  const blank=html('div','blank')
  blank.append(html('span','','暂无通过检查的节目。'))
  if(mode!=='cctv')blank.append(button('看央视热剧',()=>domesticMode('cctv')))
  rows.append(blank)
 }
 if(side)root.append(button('查看全部榜单  →',()=>show('rank'),'more'))
}
