'use strict'
let seasons=[],catalogueInfo={},syncTimer,refreshRunning=false
let extrasEnabled=false,episodeDialogTicket=0
const lastEpisode=f=>Number(read('seen:'+f.id,0))
function seasonLabel(f){
 if(f.complete)return '全 '+f.episodes.length+' 集'
 if(f.area==='world'||f.episodes.length!==f.latest)return '收录 '+f.episodes.length+' 集'
 return '更新至 '+f.latest+' 集'
}
function seasonMeta(f){
 return [f.area==='cn'?'央视网 ↗':'站内播放',seasonLabel(f),f.genre].join(' · ')
}
function seriesFor(area){
 return seasons.filter(f=>f.area===area).sort((a,b)=>{
  if(area==='cn')return Number(a.complete)-Number(b.complete)||(a.rank||99)-(b.rank||99)||byDate(a,b)
  return byDate(a,b)
 })
}
function mergeSelections(){
 domestic=[...seriesFor('cn'),...(extrasEnabled?otherSelections:[])]
 films=[...domestic,...seriesFor('world'),...base,...extra]
}
function seriesStatus(){
 const d=catalogueInfo.updated?new Date(catalogueInfo.updated*1000):null
 const ts=d?d.toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):''
 return (catalogueInfo.busy?'正在同步':catalogueInfo.partial?'部分目录使用缓存':'同步于')+' '+ts
}
async function syncSeries(force=false){
 if(refreshRunning)return
 refreshRunning=true
 clearTimeout(syncTimer)
 try{
  const data=await api('series'+(force?'?refresh=1':''))
  const changed=data.updated!==catalogueInfo.updated
  catalogueInfo=data
  if(changed){
    seasons=data.rows
    mergeSelections()
    if(view==='home'){hero();discoverLibrary()}
    if(view==='results'&&activeQuery&&region==='cn')findPlayable(activeQuery)
  }
  if((changed||force)&&['rank','home'].includes(view)&&['serial','complete','ongoing'].includes(kind))renderBoard()
 }catch{catalogueInfo={...catalogueInfo,partial:true,busy:false}}
 finally{
  refreshRunning=false
  document.querySelectorAll('.seriesSync').forEach(el=>el.textContent=seriesStatus())
  syncTimer=setTimeout(()=>syncSeries(),catalogueInfo.busy?3000:catalogueInfo.partial?300000:1800000)
 }
}
function chooseSeriesFilter(mode){
 kind=mode;category='tv';renderBoard()
}
function serialBoard(root,side){
 const head=html('div','line'),title=html('h2')
 title.innerHTML=icon('chart')+(region==='cn'?'国内追剧':'国际追剧')
 const filters=[['serial','全部'],['complete','全集'],['ongoing',region==='cn'?'连载':'选集']]
 head.append(title,tabs(filters,kind,chooseSeriesFilter))
 root.replaceChildren(head)
 const meta=html('div','rankmeta'),rows=html('div',side?'rows':'rankgrid')
 const local=region==='cn'
 if(!side){
  const tools=html('div','line boardtools')
  const opts=local?[['heat','经典电影'],['fresh','纪录片']]:[['fresh','电影'],['episodes','单集'],['docs','纪录片']]
  if(local&&extrasEnabled)opts.push(['drama','补充剧集'],['cinema','补充电影'])
  tools.append(tabs(opts,'',v=>{
   if(local)return domesticMode(v)
   kind='fresh';category=v==='episodes'?'tv':v==='docs'?'doc':'movie';renderBoard()
  }),button('立即同步',()=>syncSeries(true)))
  root.append(tools)
 }
 const list=seriesFor(region).filter(f=>kind==='serial'||(kind==='complete'?f.complete:!f.complete))
 meta.append(html('span','',local?'央视热榜与新剧':'德国公共广播'),html('span','seriesSync',seriesStatus()))
 root.append(meta)
 if(!side)root.append(html('p','note',local?'点片名选集，在央视官网播放。全集要求从第一集到大结局没有缺集。每 30 分钟检查更新。':'点片名选集，站内直接播放。德语原声，清晰度通过检测后才开始。'))
 root.append(rows)
 for(const [i,f] of list.slice(0,side?5:list.length).entries()){
  const row=rowButton(f,i+1,seasonLabel(f),side)
  row.querySelector('.res').textContent=f.complete?'全集':local?'连载':'选集'
  if(f.complete)row.querySelector('.metric').textContent=f.episodes.length+' 集'
  else row.querySelector('.metric').textContent=f.episodes.length===f.latest?'至 '+f.latest+' 集':f.episodes.length+' 集'
  const details=row.querySelector('small')
  if(details)details.textContent=[f.rank?'央视第 '+f.rank+' 名':f.date,f.genre,local?'官网选集 ↗':'站内播放',lastEpisode(f)?'上次第 '+lastEpisode(f)+' 集':''].filter(Boolean).join(' · ')
  row.querySelector('button').title='选择《'+f.title+'》集数'
  rows.append(row)
 }
 if(!list.length)rows.append(html('p','blank','当前目录没有符合条件的剧集。'))
 if(side)root.append(button('查看全部剧集  →',()=>show('rank'),'more'))
}
function closeEpisodes(){
 episodeDialogTicket++
 $('episodes').close()
}
function chooseEpisode(f){
 const dlg=$('episodes'),local=f.area==='cn'
 const head=html('div','line'),close=button('关闭',closeEpisodes)
 head.append(html('h2','',f.title),close)
 const last=lastEpisode(f),selected=f.episodes.find(x=>x.n===last)||f.episodes[0]
 const info=html('p','',seasonMeta(f)+(f.total&&!f.complete?' · 计划 '+f.total+' 集':''))
 const note=html('p','note',local?'选择集数后打开央视官网。标有「新」的集数只核对了公开节目资料，尚未实测画面。':'点击集数后，将先检测清晰度和时长。')
 const grid=html('div','episodeGrid')
 function start(e){
  if(local){
   stop()
   window.open(e.page,'_blank','noopener,noreferrer')
   save('seen:'+f.id,e.n)
   record({...f,confirmed:true})
   closeEpisodes()
   return
  }
  const id=++episodeDialogTicket
  note.textContent='正在核对第 '+e.n+' 集…'
  const item={id:f.id+'-'+e.n,title:f.title+' · 第 '+e.n+' 集',en:f.en,genre:f.genre,form:'剧集',duration:e.seconds,sources:[e.source]}
  checked(item,()=>dlg.open&&id===episodeDialogTicket).then(ok=>{
   if(id!==episodeDialogTicket||!dlg.open)return
   if(!ok){
    note.textContent='这一集暂未通过高清检测。'
    grid.querySelector('[data-episode="'+e.n+'"]').hidden=true
    return
   }
   save('seen:'+f.id,e.n);closeEpisodes();play(ok)
  })
 }
 const open=button((last===selected.n?'上次打开 · ':'播放 ')+'第 '+selected.n+' 集'+(local?' ↗':''),()=>start(selected),'mint')
 for(const e of f.episodes){
  const b=button(String(e.n).padStart(2,'0')+(e.height?'':' 新'),()=>start(e),last===e.n?'episode current':'episode')
  b.dataset.episode=e.n;b.title='第 '+e.n+' 集 · '+duration(e.seconds)+(e.height?' · 实测 '+e.height+'p':' · 待实测')
  grid.append(b)
 }
 dlg.replaceChildren(head,info,open,grid,note)
 dlg.oncancel=()=>{episodeDialogTicket++}
 dlg.showModal()
}
