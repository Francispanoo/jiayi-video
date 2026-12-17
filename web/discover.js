'use strict'
const areas={cn:'国内',world:'国际'}
const categoryNames={movie:'电影',tv:'剧集',doc:'纪录片'}
let base=[],extra=[],libraryTicket=0,heroTicket=0,rankCount=12
const refreshed=new Map()
let counts={},localNames={}
function localize(f){
 const translated=localNames[f.title]
 if(!translated||!f.id.startsWith('eu:'))return f
 return {...f,title:translated,original:f.title,en:f.title,alias:f.alias+' '+f.title,note:'德语原声 · '+f.title}
}
function localRows(){
 return [...(region==='cn'?domestic:seriesFor('world')),...base,...extra.filter(f=>f.area===region)]
}
function refFor(f){
 return f.archive||f.sources.find(s=>s.page?.startsWith('https://archive.org/details/'))?.page.split('/').pop()
}
function byDate(a,b){return String(b.date||'').localeCompare(String(a.date||''))}
function activeCatalogue(){
 return [...base,...extra].filter(f=>f.area===region&&f.category===category)
}
function getFeed(name,force=false){
 if(force)refreshed.delete(name)
 const prev=refreshed.get(name)
 if(prev&&prev.until>Date.now())return prev.promise
 const promise=api('feed?kind='+name).then(rows=>{
  if(name==='stats'){counts=rows;return}
  if(!Array.isArray(rows)||!rows.length)throw Error('片目源没有返回结果')
  rows=rows.map(localize)
  const ids=new Set(rows.map(x=>x.id))
  const titles=new Set(rows.map(x=>x.title))
  extra=[...rows,...extra.filter(x=>!ids.has(x.id)&&!titles.has(x.title))]
  mergeSelections()
 })
 refreshed.set(name,{until:Date.now()+1800000,promise})
 return promise
}
function placeholder(f){
 const e=html('div','fallback');e.setAttribute('aria-hidden','true')
 const key=[...f.title].reduce((n,c)=>n+c.charCodeAt(0),0)
 e.style.setProperty('--tone',String(145+key%172))
 e.append(html('span','',f.sources[0].label),html('b','',f.title))
 return e
}
function detailText(f){
 return [f.sources[0].label,f.date||f.form,f.duration?duration(f.duration):'',f.original].filter(Boolean).join(' · ')
}
function rowButton(f,pos,metric,side){
 const row=html('div','rankrow'),b=button('',()=>play(f),'entry')
 row.dataset.id=f.id
 b.append(html('em','',String(pos).padStart(2,'0')))
 if(!side){
  const pic=html('span','thumb')
  pic.append(placeholder(f))
  if(f.image)pic.append(image(f.image))
  b.append(pic)
 }
 const info=html('span','rtitle')
 info.append(html('strong','',f.title))
 if(!side)info.append(html('small','',detailText(f)))
 b.append(info,html('span','metric',metric),html('span','res',f.sources[0].h+'p'))
 b.title='播放《'+f.title+'》 · '+detailText(f)
 row.append(b)
 return row
}
function selectCategory(next){
 category=next;kind=next==='movie'&&region==='cn'?'heat':'fresh';rankCount=12;renderBoard()
}
function purge(f){
 document.querySelectorAll('[data-id]').forEach(el=>{if(el.dataset.id===f.id){if(el.id==='hero'){el.style.backgroundImage='none';el.textContent='已移除失效片源'}else el.remove()}})
}
async function renderBoard(){
 const side=view==='home',root=side?$('side'):$('rank'),ticket=++rankTicket
 const valid=()=>ticket===rankTicket&&['home','rank'].includes(view)
 const intl=region==='world'
 if(['serial','ongoing','complete'].includes(kind))return serialBoard(root,side)
 if(!intl&&['drama','cinema','cctv'].includes(kind))return domesticBoard(root,side,valid)
 const cats=intl?['movie','tv','doc']:['movie','doc']
 if(!cats.includes(category))category='movie'
 if(category!=='movie'&&kind==='heat')kind='fresh'
 const active=kind
 const top=html('div','line'),h=html('h2')
 h.innerHTML=icon('chart')+(active==='heat'?'可播热榜':'高清可播')
 top.append(h,tabs(cats.map(v=>[v,categoryNames[v]]),category,selectCategory))
 top.lastElementChild.prepend(button('追剧',()=>chooseSeriesFilter('serial'),''))
 root.replaceChildren(top)
 const filters=html('div','line boardtools')
 if(!side){
  const opts=[['fresh',category==='movie'&&!intl?'按出品年份':'近期上架']]
  if(category==='movie')opts.push(['heat','档案热度'])
  const change=v=>{kind=v;rankCount=12;renderBoard()}
  const choices=tabs(opts,active,change)
  filters.append(choices)
  if(category==='movie'){
   const sources=intl?[['english','Netflix 英语'],['other','Netflix 非英语']]:[['hot','爱奇艺热播'],['free','爱奇艺免费'],['new','豆瓣上新'],['baidu','百度热搜']]
   for(const [code,title] of sources){
    const key=code+category
    const old=boards.get(key)
    const load=old&&Date.now()-old.fetched*1000<300000?Promise.resolve(old):api('chart?kind='+code+'&category=movie')
    load.then(chart=>{
     boards.set(key,chart)
     if(!valid())return
     const pool=[...base,...extra].filter(f=>f.category==='movie')
     if(chart.items.some(r=>pool.some(f=>sameWork(f,r)))){
      choices.append(button(title,()=>change(code),code===active?'active':''))
     }
    }).catch(()=>{})
   }
  }
  filters.append(button('重新检测',()=>{tested.clear();refreshed.clear();boards.clear();renderBoard()}))
  root.append(filters)
 }
 const meta=html('div','rankmeta'),rows=html('div',side?'rows':'rankgrid'),status=html('span','','检测中…'),origin=html('span','',areas[region]+' · '+categoryNames[category])
 meta.append(origin,status)
 root.append(meta,rows)
 const more=button(side?'查看全部榜单  →':'继续检测更多',()=>{if(side)show('rank');else{rankCount+=12;renderBoard()}},'more')
 root.append(more);more.hidden=!side
 const limit=side?5:rankCount
 let entries=[],values=new Map(),notice='',fallback=false,matched=false
 const feedKey=category==='doc'&&!intl?'doc':intl&&category!=='doc'?category:null
 try{
  if(active==='heat'){
   await getFeed('stats')
   if(!valid())return
   entries=activeCatalogue().filter(f=>Number.isFinite(counts[refFor(f)])).sort((a,b)=>counts[refFor(b)]-counts[refFor(a)])
   for(const f of entries)values.set(f.id,counts[refFor(f)].toLocaleString())
   origin.textContent='Internet Archive · 近 7 天访问量'
  }else if(active==='fresh'){
   if(feedKey&&!side){
    try{await getFeed(feedKey)}catch{notice='使用本地片单 · '}
    if(!valid())return
   }
   entries=activeCatalogue().sort(byDate)
   origin.textContent=(intl?(category==='doc'?'NASA':'国际 · 德语为主'):(category==='doc'?'CGTN · 英语':'华语经典'))+' · 按日期'
  }else{
   const key=active+category
   let chart=boards.get(key)
   if(!chart||Date.now()-chart.fetched*1000>=300000){
    chart=await api('chart?kind='+active+'&category='+category)
    boards.set(key,chart)
   }
   if(!valid())return
   origin.textContent=chart.origin+' · '+chart.metric
   const pool=[...base,...extra].filter(f=>f.category===category)
   for(const r of chart.items){
    const f=pool.find(f=>sameWork(f,r))
    if(f&&!values.has(f.id)){entries.push(f);values.set(f.id,r.metric)}
   }
   matched=true
  }
 }catch{
  if(!valid())return
  if(active==='heat'){entries=activeCatalogue().sort(byDate);fallback=true;origin.textContent='热度暂不可用 · 按年份'}
  else{status.textContent='暂时无法连接榜单';return}
 }
 if(!valid())return
 if(!side){
  const note=active==='heat'&&!fallback?'按对应档案条目的周访问量排序，部分播放版本来自其他片库。':matched?'只显示片名和版本匹配且通过播放检测的作品。':'按源站日期排列，不代表首映日期或热度。'
  root.insertBefore(html('p','note',note+' 点击片名直接播放。'),rows)
 }
 let passed=[]
 function render(list){
   passed=list
   rows.replaceChildren(...list.map((f,i)=>rowButton(f,i+1,values.get(f.id)||(side?f.date?.slice(5):''),side)))
   status.textContent=notice+'检测中 · '+list.length+' 部可播'
 }
 await scan(entries,valid,render,limit)
 if(!valid())return
 status.textContent=notice+'已验 '+passed.length+' 部'
 if(!passed.length){
  const empty=html('div','blank')
  empty.append(html('p','',matched?'当前榜单没有匹配且可播的高清版本。':'暂无通过检测的高清正片。'))
  if(active!=='fresh'||category==='movie'&&region==='cn')empty.append(button('看近期可播',()=>{kind='fresh';if(region==='cn')category='doc';renderBoard()}))
  rows.append(empty)
 }
 more.hidden=!side&&(passed.length<limit||entries.length<=limit)
}
function sameWork(f,r){
 if(![f.original||f.title,...(f.original?[]:[f.en])].some(v=>clean(v)===clean(r.title)))return false
 if(f.category==='tv')return false // episode and season identities must not be conflated
 const year=(r.note||'').match(/\b(19|20)\d{2}\b/)?.[0]
 if(year)return f.releaseYear===year
 return r.runtime>0&&clean(r.title).length>=6&&Math.abs(f.duration-r.runtime)<60
}
function checkedCards(list,box){
 cards(list,box)
 Array.from(box.children).forEach((e,i)=>{e.dataset.id=list[i].id})
}
async function discoverLibrary(){
 const ticket=++libraryTicket
 const valid=()=>ticket===libraryTicket&&view==='home'
 const genres=['全部','电影','剧集','纪录片','动画短片']
 if(!genres.includes(genre))genre='全部'
 const index={电影:'movie',剧集:'tv',纪录片:'doc',动画短片:'short'}
 $('genres').replaceChildren(tabs(genres.map(x=>[x,x]),genre,x=>{genre=x;discoverLibrary()}))
 const box=$('library')
 const main=localRows().filter(f=>f.category==='movie'&&f.area===region).sort(byDate)
 const second=localRows().filter(f=>f.area===region&&f.category===(region==='cn'?'doc':'tv')).sort(byDate)
 const mix=[...(region==='cn'?domestic.filter(x=>x.section==='series').slice(0,8):seriesFor('world').slice(0,2)),...main.slice(0,4),...second.slice(0,2),...base.filter(f=>f.category==='short').slice(0,4),...main.slice(2),...second.slice(2),...localRows()]
 const selected=genre==='全部'?[...new Map(mix.map(f=>[f.id,f])).values()]:localRows().filter(f=>f.category===index[genre]).sort(byDate)
 box.replaceChildren(html('p','note','正在验证画面与时长…'))
 let size=8
 async function batch(){
  const btn=$('moreLibrary');btn.hidden=true
  let n=0
  await scan(selected,valid,list=>{n=list.length;checkedCards(list,box)},size)
  if(!valid())return
  if(!n)box.replaceChildren(html('p','note','暂时没有通过检测的影片。'))
  btn.hidden=n<size||size>=selected.length
  btn.onclick=()=>{size+=8;batch()}
 }
 await batch()
}
async function findPlayable(q){
 activeQuery=q
 show('results')
 const token=generation
 const valid=()=>token===generation&&view==='results'
 $('query').value=q;$('clear').hidden=false
 const box=$('results'),top=html('div','line')
 top.append(html('h2','','“'+q+'” 的高清正片'),button('返回发现',()=>show('home')))
 const info=html('p','note','正在检查实际画面、时长和清晰度…'),grid=html('div','grid')
 box.replaceChildren(top,info,grid)
 const term=familyTerm(q),online=$('online').checked
 const results=new Map()
 function append(list){
  for(const f of list)results.set(f.sources[0].page,f)
  for(const [key,item] of results)if(!stillAvailable(item))results.delete(key)
  checkedCards([...results.values()].sort((a,b)=>score(q,b)-score(q,a)||b.sources[0].h-a.sources[0].h),grid)
  info.textContent='已验证 '+results.size+' 部 · 仍在筛选…'
 }
 const local=matches(q,localRows()).slice(0,25)
 const jobs=[scan(local,valid,append)]
 if(online){
  const services=region==='world'?['archive','europe']:['archive']
  for(const svc of services)jobs.push(api('search?source='+svc+'&q='+encodeURIComponent(term)).then(rows=>{
    if(valid())return scan(rows.filter(r=>!local.some(l=>l.sources[0].page===r.sources[0].page)).map(localize),valid,append)
  }))
 }
 const completed=await Promise.allSettled(jobs)
 if(!valid())return
 info.textContent=(results.size?'找到可选片目 '+results.size+' 部。':'当前片库没有匹配的可播正片。')+(completed.some(r=>r.status==='rejected')?' 部分片源暂时无法连接。':'')
}
