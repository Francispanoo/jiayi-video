'use strict'
const $=id=>document.getElementById(id)
const icons={
 search:'M20 20l-4.4-4.4 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
 close:'M6 6l12 12M18 6L6 18',full:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5',
 small:'M4 5h16v14H4z M11 10h9v9h-9z',pip:'M3 16V5h18v9 M10 12h11v8H10z M6 8l3 3',
 help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3v.1',
 left:'M14 6l-6 6 6 6',right:'M10 6l6 6-6 6',play:'M7 4l13 8-13 8z',
 chart:'M4 20V10m8 10V4m8 16v-7',refresh:'M20 10a8 8 0 1 0-.5 6M20 4v6h-6'
}
const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(name==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[name]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon))
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const html=(tag,cls='',text='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;return el}
function button(title,on,cls='sub'){const b=html('button',cls,title);b.onclick=on;return b}
function link(title,url,cls='sub'){
 const a=html('a',cls,title)
 if(/^https:\/\//.test(url))a.href=url
 a.target='_blank';a.rel='noopener noreferrer'
 return a
}
function image(url){
 const img=html('img')
 img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer'
 img.onerror=()=>img.remove()
 if(/^(art\/|https:\/\/)/.test(url))img.src=url
 return img
}
const duration=n=>n?(n>=3600?Math.floor(n/3600)+':'+String(Math.floor((n%3600)/60)).padStart(2,'0'):Math.floor(n/60))+':'+String(n%60).padStart(2,'0'):''
const quality=s=>s.h?(s.w/s.h>1.82?s.w+'×'+s.h:s.h+'p')+(s.fps>=50?' · '+s.fps+'fps':''):''
let films=[],view='home',category='tv',kind='serial',heroIndex=0,genre='全部',generation=0,rankTicket=0
const boards=new Map()
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function save(key,x){try{localStorage.setItem(key,JSON.stringify(x))}catch{}}
$('online').checked=read('online',true)
$('online').onchange=()=>save('online',$('online').checked)
async function api(path){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),22000)
 try{
  const r=await fetch('/'+path,{headers:{'X-FilmNest':'1'},signal:ctl.signal})
  if(!r.ok)throw Error('暂时无法连接该来源')
  return await r.json()
 }finally{clearTimeout(timer)}
}
function show(page){
 if(view==='kids'||page==='kids'){stop();if($('episodes').open)closeEpisodes()}
 generation++;rankTicket++;view=page
 $('search').hidden=page==='kids'
 document.body.classList.toggle('children',page==='kids')
 if(page==='kids'){age=6;kids()}
 for(const id of ['home','rank','recent','results','kids'])$(id).hidden=id!==page
 document.querySelectorAll('[data-to]').forEach(b=>b.classList.toggle('active',b.dataset.to===page))
 $('message').textContent=''
 if(page!=='results'){$('query').value='';$('clear').hidden=true}
 if(page==='home'){hero();discoverLibrary()}
 if(page==='home'||page==='rank')renderBoard()
 if(page==='recent')recent()
 window.scrollTo(0,0)
}
$('logo').onclick=()=>show('home')
$('nav').onclick=e=>{if(e.target.dataset.to)show(e.target.dataset.to)}
$('help').onclick=()=>$('about').showModal()
$('dismiss').onclick=()=>$('about').close()
$('quit').onclick=async()=>{
 try{
  const r=await fetch('/quit',{method:'POST',headers:{'X-FilmNest':'1'}})
  if(r.ok){stop();$('about').close();document.body.replaceChildren(html('p','empty','嘉驿影视已退出。再次双击「启动嘉驿影视.command」即可打开。'))}
 }catch{$('quit').textContent='服务已断开，请重新启动'}
}
function tabs(pairs,selected,on){
 const box=html('div','tabs')
 for(const [val,title] of pairs)box.append(button(title,()=>on(val),val===selected?'active':''))
 return box
}
async function hero(){
 const ticket=++heroTicket,hero=$('hero')
 const valid=()=>ticket===heroTicket&&view==='home'
 hero.innerHTML='<span class="note">正在验证推荐影片…</span>'
 let f
 const picks=region==='cn'?domestic.filter(x=>x.section==='series').slice(0,4):[]
 if(!picks.length)picks.push(...[1,16,0,19].map(i=>base[i]).filter(Boolean))
 if(!picks.length)return
 heroIndex%=picks.length
 for(let n=0;n<picks.length&&valid();n++){
  f=await checked(picks[heroIndex],valid)
  if(f)break
  heroIndex=(heroIndex+1)%picks.length
 }
 if(!valid())return
 if(!f){hero.style.backgroundImage='none';hero.textContent='当前网络没有可播推荐';return}
 hero.classList.toggle('domesticHero',!!f.section)
 hero.dataset.id=f.id
 hero.style.backgroundImage='linear-gradient(90deg,#0c171e 1%,rgba(11,22,30,.96) 24%,rgba(9,18,24,.66) 44%,transparent 77%),linear-gradient(0deg,rgba(6,12,19,.65),transparent 40%),url('+f.image+')'
 hero.innerHTML='<div class="eyebrow"><i></i> 今日放映</div><h1>'+escapeHtml(f.title)+'</h1><div class="meta">'+escapeHtml(f.en)+'　/　'+escapeHtml(f.genre)+'　/　'+duration(f.duration)+'</div><p>'+escapeHtml(f.note)+'</p><div class="actions"><button class="mint">'+icon('play')+'立即播放</button><span>'+escapeHtml(quality(f.sources[0]))+'</span></div><div class="arrows"></div>'
 if(f.section==='series'){
  hero.querySelector('.eyebrow').textContent=f.rank?'央视热榜 · 第 '+f.rank+' 名':'央视新剧 · '+f.date
  hero.querySelector('.meta').textContent=seasonMeta(f)
  hero.querySelector('p').textContent=(f.note||'').slice(0,56)+(f.note?.length>56?'…':'')
  hero.querySelector('.actions span').textContent='在央视官网播放 ↗'
  hero.querySelector('button').innerHTML=icon('play')+'选择集数'
 }else if(f.section){
  const hd=new Image()
  hd.referrerPolicy='no-referrer'
  hd.onload=()=>{if(valid()&&hd.naturalWidth>720&&hero.dataset.id===f.id)hero.style.backgroundImage=hero.style.backgroundImage.replace(f.image,hd.src)}
  hd.src=f.image.replace('hqdefault','maxresdefault')
  hero.querySelector('.eyebrow').textContent=f.board+'热播 · 第 '+f.rank+' 名 · 12 月 17 日'
  hero.querySelector('.meta').textContent=f.genre+'　/　'+seriesText(f)+'　/　'+f.en
  hero.querySelector('.actions span').textContent='YouTube · 实测 '+f.sources[0].h+'p'
 }
 hero.querySelector('button').onclick=()=>play(f)
 for(const sign of [-1,1]){
   const b=button('',()=>{heroIndex=(heroIndex+sign+picks.length)%picks.length;hero()},'circle')
   b.title=sign===1?'下一部':'上一部';b.innerHTML=icon(sign===1?'right':'left')
   hero.querySelector('.arrows').append(b)
 }
}
function cards(items,box=html('div','grid')){
 box.replaceChildren()
 for(const f of items){
  const b=f.sources[0].kind==='external'?link('',f.sources[0].page,'card'):button('',()=>play(f),'card'),p=html('div','poster')
  p.append(placeholder(f));if(f.image)p.append(image(f.image));p.append(html('span','badge',(f.section==='series'?seasonLabel(f):f.section?'小窗 · '+seriesText(f):quality(f.sources[0]))||(f.sources[0].kind==='external'?'原站 ↗':f.genre)))
  if(f.duration&&!f.section)p.append(html('span','time',duration(f.duration)))
  const overlay=html('span','overlay');overlay.innerHTML=icon('play')
  p.append(overlay)
  b.append(p,html('strong','',f.title),html('small','',f.section==='series'?(f.area==='cn'?'央视网 ↗':'站内播放')+' · '+f.genre:f.en+(f.alias?'  ·  '+f.form:'')))
  b.title=(f.note||f.title)+' · '+f.en
  box.append(b)
 }
 return box
}
async function recent(){
 const token=generation
 const list=read('recent',[]).map(x=>typeof x==='string'?films.find(f=>f.id===x):x).filter(f=>f&&f.sources?.length&&f.duration)
 const top=html('div','line');top.append(html('h2','','最近播放'))
 const grid=html('div','grid'),note=html('p','note','正在核对片源…')
 if(read('recent',[]).length)top.append(button('清空记录',()=>{save('recent',[]);show('recent')}))
 $('recent').replaceChildren(top,note,grid)
 await scan(list,()=>token===generation,items=>checkedCards(items,grid))
 note.textContent=grid.children.length?'仅显示当前可播放的记录。':'暂无可播放的记录。'
}
function record(f){
 if(!f.id||view==='kids'||(!f.verified&&!f.confirmed))return
 const list=read('recent',[]).filter(x=>(x.id||x)!==f.id)
 save('recent',[films.some(x=>x.id===f.id)?f.id:f,...list].slice(0,32))
 if(view==='recent')recent()
}
const kidsPicks=[
 ['fb70',6,'羊驼想吃栅栏外的草。你还有什么好主意？','无对白 · 有摔倒和夸张碰撞'],
 ['23f3',6,'小企鹅和羊驼看上了同一份食物。怎么分才公平？','无对白 · 雪地追逐和滑倒'],
 ['f111',6,'一起找找月亮表面的圆坑，猜猜它们是怎么来的。','英语旁白 · 家长可陪着看图讲故事'],
 ['bd00',6,'飞船失控时，两个伙伴怎样一起想办法？','少对白 · 有快速飞行和撞击声'],
 ['f112',6,'太阳也会转动。可以分几次看，找找不断变化的亮斑。','配乐 · 明亮画面和快速延时摄影'],
 ['3d95',8,'牧羊女孩为什么要走进雾里？观察寒冬怎样变成春天。','无对白 · 巨大的精灵和风暴可能让人紧张'],
 ['1ba0',8,'当冰雪家园消失时，小生灵怎样找到新的伙伴？','少对白 · 有家园被吞没的场面'],
 ['6422',8,'两个人看到同一件作品，为什么想法会相反？','夸张的争吵 · 适合讨论不同观点']
]
const family=[
 ['魔女宅急便','Kiki’s Delivery Service'],
 ['小羊肖恩大电影','Shaun the Sheep Movie'],
 ['龙猫','My Neighbor Totoro'],
 ['崖上的波妞','Ponyo'],
 ['帕丁顿熊','Paddington'],
 ['美食总动员','Ratatouille']
]
let age=6
let childTicket=0
async function kids(){
 const ticket=++childTicket
 const valid=()=>ticket===childTicket&&view==='kids'
 const root=$('kids')
 const head=html('div','line')
 head.append(html('h2','','儿童专区'),tabs([[6,'6–7 岁'],[8,'8 岁'],[9,'9–10 岁']],age,n=>{stop();age=n;kids()}))
 const picks=kidsPicks.filter(r=>r[1]<=age).sort((a,b)=>b[1]-a[1])
 const book=html('div','grid childGrid')
 root.replaceChildren(head)
 const item=([id,min,question,caution],verified)=>{
   const tile=html('div','pick')
   const b=cards([verified]).firstChild;tile.dataset.id=id
   b.querySelector('small').remove()
   b.querySelector('strong').append(html('span','age',min+' 岁+'))
   tile.append(b,html('p','question',question),html('p','caution',caution))
   book.append(tile)
 }
 book.append(html('p','note','正在检查影片…'))
 const gate=html('div','kidIntro')
 gate.append(html('strong','',age===6?'陪孩子看一部小故事':'一起探索，和孩子聊聊看到了什么'),
  html('p','',age===6?'可以从无对白动画开始，看完一起聊聊角色遇到的难题。':'包含低年龄段的片单。建议家长先看每部作品下方的内容提示。'))
 root.append(gate,html('h3','','点开就看 · 精选完整作品'),book)
 const selected=picks.map(([id])=>base.find(f=>f.id===id)).filter(Boolean).map(f=>({...f,sources:f.sources.filter(s=>s.kind==='video'&&/^https:\/\/(video\.blender\.org|assets\.science\.nasa\.gov)\//.test(s.url))}))
 await scan(selected,valid,rows=>{
  book.replaceChildren()
  for(const f of rows)item(picks.find(r=>r[0]===f.id),f)
 })
 if(valid()&&!book.children.length)book.textContent='当前网络暂时没有通过检测的影片。'
}

let region=read('region','cn')==='world'?'world':'cn'
let activeQuery=''

function regions(){
 $('region').replaceChildren(tabs([['cn','国内'],['world','国际']],region,v=>{
   if(region===v)return
   region=v;save('region',v);kind='serial';category='tv';genre='全部';rankCount=12
   rankTicket++;regions()
   if(view==='results')search(activeQuery)
   else if(view==='rank'||view==='home'){renderBoard();if(view==='home'){hero();discoverLibrary()}}
 }))
}
regions()
function familyTerm(text){
 const key=clean(text)
 const match=family.find(a=>clean(a[0])===key||clean(a[1])===key)
 return match?match[region==='cn'?0:1]:text
}
function directOnly(f){return {...f,sources:f.sources.filter(s=>s.kind==='video'||s.kind==='hls')}}

async function search(query,ranked){
 const q=query.trim()
 if(!q){show('home');return}
 const id=++generation
 $('message').textContent=''
 try{
  let f=parseLink(q)
  if(f?.short){
    $('message').textContent='正在读取哔哩哔哩短链…'
    try{f=parseLink(await api('search?source=b23&q='+f.short))}catch{f={title:'哔哩哔哩短链',sources:[{kind:'web',url:'https://b23.tv/'+f.short,page:'https://b23.tv/'+f.short,label:'b23.tv'}]}}
  }
  if(id!==generation)return
  if(f){
    $('message').textContent=''
    const hit=films.find(x=>x.sources.some(s=>s.url===f.sources[0].url||s.page===f.sources[0].page))
    if(hit?.section){play(hit,Math.max(0,hit.sources.findIndex(s=>s.page===f.sources[0].page)))}else if(hit){
      const safe=directOnly(hit)
      const ix=safe.sources.findIndex(s=>s.url===f.sources[0].url)
      play(safe,Math.max(0,ix))
    }else play(f)
    return
  }
 }catch(ex){$('message').textContent=ex.message;return}
 if(q.length>120||!clean(q)){$('message').textContent='请输入 1 至 120 个字的片名或完整视频链接';return}
 findPlayable(q)
}
$('search').onsubmit=e=>{e.preventDefault();search($('query').value)}
$('query').oninput=()=>{$('clear').hidden=!$('query').value}
$('clear').onclick=()=>{show('home');$('query').focus()}

const player=$('player'),stage=$('stage'),lines=$('lines'),statusBar=$('status')
let current,stream,video,loading,lastSource,position=0
function unload(){
 if(ytPlayer){ytPlayer.destroy();ytPlayer=null}
 clearTimeout(loading)
 const old=video
 video=null
 if(stream){stream.destroy();stream=null}
 if(old){old.pause();old.removeAttribute('src');old.load()}
 stage.replaceChildren()
}
function stop(){
 if(document.fullscreenElement)document.exitFullscreen()?.catch(()=>{})
 unload();current=null;player.hidden=true
}
function play(f,ix=0){
 if(f.section==='series'){chooseEpisode(f);return}
 const same=current===f
 if(!same){position=0;lastSource=null}
 current=f
 player.classList.toggle("theater",f.sources[ix]?.kind==="youtube")
 $('now').textContent=f.title
 lines.replaceChildren()
 lines.disabled=true
 for(const [i,s] of f.sources.entries()){
   const label=t=>t.kind==='youtube'?t.label+' · '+duration(t.expected):t.label+(t.h?'  ·  '+quality(t):'')
   const opt=html('option','',label(s))
   lines.append(opt)
   if(f.confirmed&&s.kind==='youtube'&&i!==ix){
     opt.disabled=opt.hidden=true
     admit().then(async()=>{
       try{
        if(current!==f||!await domesticCheck(s)||current!==f)return
        opt.disabled=opt.hidden=lines.disabled=false
       }finally{release()}
     })
   }else if(f.verified&&i!==ix){
     opt.hidden=opt.disabled=true
     checkTrack(s,f.duration,()=>current===f).then(track=>{
       if(current!==f||!track)return
       opt.textContent=label(track)
       opt.hidden=opt.disabled=lines.disabled=false
     })
   }else if(i!==ix)lines.disabled=false
 }
 player.hidden=false
 load(ix)
 clamp()
}
function load(index){
 const s=current.sources[index],sameCut=s.group&&s.group===lastSource?.group
 position=sameCut?(video?.currentTime||position):0
 lastSource=s
 unload()
 lines.selectedIndex=index
 $('origin').hidden=view==='kids'
 $('origin').href=s.page
 $('pip').hidden=true
 if(s.kind==='youtube'){episodePlayer(current,s,index);return}
 if(s.kind==='web'){
   const box=html('div','notice')
   box.append(html('b','',s.label),html('p','','未识别到专用播放器。若网页禁止嵌入，请在原站打开。'),button('尝试网页小窗',()=>embed(s),'sub'),link('在原站打开 ↗',s.page,'mint'))
   stage.append(box)
   statusBar.textContent='普通网页 · 站点可能要求登录或限制嵌入'
   return
 }
 if(s.kind==='embed'){embed(s);return}
 const v=video=html('video')
 v.controls=true;v.playsInline=true;v.preload='auto'
 if(current.image)v.poster=current.image
 stage.append(v)
 $('pip').hidden=!(document.pictureInPictureEnabled||v.webkitSupportsPresentationMode)
 statusBar.textContent='正在连接 '+s.label+'…'
 loading=setTimeout(()=>{if(video===v){if(current?.verified){v.pause();fail()}else statusBar.textContent='加载较慢，可切换来源或打开原站。'}},22000)
 let failed=false
 const fail=()=>{
  if(video!==v||failed)return
  failed=true
  clearTimeout(loading)
  if(current?.verified){
   rejectTrack(s)
   const f=current
   statusBar.textContent='线路失效，正在检查其他高清版本…'
   checked(f,()=>video===v).then(other=>{
    if(video!==v)return
    if(other){play(other);return}
    purge(f)
    statusBar.textContent='高清线路已失效，已从列表移除。'
   })
   return
  }
  statusBar.textContent='此来源无法播放，请尝试其他来源或打开原站。'
  const next=current.sources.findIndex((x,i)=>i>index&&['video','hls'].includes(x.kind))
  if(next>=0&&!stage.querySelector('button'))stage.append(button('试试下一条线路',()=>load(next),'retry'))
 }
 function measured(){
   if(video===v&&!failed&&v.videoWidth)statusBar.textContent='实际 '+v.videoWidth+' × '+v.videoHeight+'　·　'+s.label+(s.kind==='hls'?'　随网络调整':'')
 }
 v.onloadedmetadata=()=>{
   if(v!==video)return
   if(current?.verified&&v.videoHeight&&v.videoHeight<720){v.pause();fail();return}
   if(s.expected&&Math.abs(v.duration-s.expected)>35){
     if(current?.verified){v.pause();fail();return}
     v.pause()
     statusBar.textContent='视频时长与片源记录不符，已暂停。请改选其他版本。'
     clearTimeout(loading)
     return
   }
   if(position>0&&v.duration>position+2)v.currentTime=position
   measured()
 }
 v.onresize=measured
 v.onplaying=()=>{
   if(video!==v||failed||!current)return
   if(current.verified&&v.videoHeight<720){v.pause();fail();return}
   clearTimeout(loading);measured();record(current)
 }
 v.onerror=fail
 if(s.kind==='hls'&&!v.canPlayType('application/vnd.apple.mpegurl')){
   if(!window.Hls?.isSupported()){fail();return}
   stream=new Hls({maxBufferLength:20,backBufferLength:30})
   stream.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal)fail()})
   stream.loadSource(s.url);stream.attachMedia(v)
 }else v.src=s.url
 v.play().catch(e=>{if(v===video&&e.name==='NotAllowedError')statusBar.textContent='点击视频中的播放按钮开始观看'})
}
function embed(s){
 const frame=html('iframe')
 frame.allow='autoplay; fullscreen; picture-in-picture; encrypted-media'
 frame.allowFullscreen=true;frame.title=current.title
 frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation')
 frame.referrerPolicy='strict-origin-when-cross-origin'
 frame.src=s.url
 stage.replaceChildren(frame)
 statusBar.textContent='站外播放器 · 若空白或受限，请切换来源或前往原站'
 record(current)
}
lines.onchange=()=>load(lines.selectedIndex)
$('close').onclick=stop
$('mini').onclick=()=>{player.classList.toggle('compact');clamp()}
$('full').onclick=async()=>{
 try{
  if(document.fullscreenElement)await document.exitFullscreen()
  else if(stage.requestFullscreen)await stage.requestFullscreen()
  else if(stage.webkitRequestFullscreen)stage.webkitRequestFullscreen()
  else if(video?.webkitEnterFullscreen)video.webkitEnterFullscreen()
  else throw Error()
 }catch{statusBar.textContent='请使用播放器自带的全屏按钮'}
}
$('pip').onclick=async()=>{
 try{
   if(document.pictureInPictureElement)await document.exitPictureInPicture()
   else if(video.requestPictureInPicture)await video.requestPictureInPicture()
   else video.webkitSetPresentationMode('picture-in-picture')
 }catch{statusBar.textContent='请在视频开始播放后再试画中画'}
}
function place(x,y){
 player.style.left=Math.max(0,Math.min(x,innerWidth-player.offsetWidth))+'px'
 player.style.top=Math.max(0,Math.min(y,innerHeight-player.offsetHeight))+'px'
 player.style.right=player.style.bottom='auto'
}
function clamp(){
 if(!player.hidden&&player.style.left)place(player.offsetLeft,player.offsetTop)
}
const drag=$('drag')
drag.onpointerdown=e=>{
 if(e.target.closest('button')||e.button!==0)return
 const dx=e.clientX-player.offsetLeft,dy=e.clientY-player.offsetTop
 drag.setPointerCapture(e.pointerId)
 drag.onpointermove=p=>place(p.clientX-dx,p.clientY-dy)
 drag.onlostpointercapture=()=>drag.onpointermove=null
}
window.addEventListener('resize',clamp)
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!document.fullscreenElement&&!$('about').open&&!player.hidden)stop()
 if(view!=='kids'&&e.key==='/'&&e.target!==$('query')){e.preventDefault();$('query').focus()}
})
async function start(){
 const [initial,added,names,cn,seed]=await Promise.all([api('films.json'),api('catalog.json').catch(()=>[]),api('names.json').catch(()=>({})),api('domestic.json').catch(()=>[]),api('seasons.json')])
 otherSelections=cn.filter(x=>x.section!=='cctv')
 seasons=seed.rows
 catalogueInfo=seed
 extrasEnabled=read('optInYT',false)===true
 $('optYT').checked=extrasEnabled
 $('optYT').onchange=()=>{
  extrasEnabled=$('optYT').checked
  save('optInYT',extrasEnabled)
  if(!extrasEnabled&&current?.sources[0].kind==='youtube')stop()
  mergeSelections()
  kind='serial';category='tv'
  $('about').close()
  if(view!=='kids')show('rank')
 }

 localNames=names
 base=initial.map(f=>{
  const classic=f.form==='经典长片',doc=f.form==='天文纪录'
  const date=classic?f.note.slice(0,4):doc?(f.id==='f111'?'2018':'2020'):''
  return {...f,date,releaseYear:date,area:f.id==='f125'?'cn':'world',category:classic?'movie':doc?'doc':'short'}
 })
 extra=added.map(localize).map(f=>f.form==='经典长片'?{...f,releaseYear:f.date}:f)
 mergeSelections()
 syncSeries()
 if(view==='home'){hero();discoverLibrary()}
 if(view==='home'||view==='rank')renderBoard()
 if(view==='kids')kids()
}
start().catch(()=>{$('message').textContent='无法读取本机片库，请重新启动嘉驿影视。'})
