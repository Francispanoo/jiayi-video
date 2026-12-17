'use strict'
function clean(x){ return String(x||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'') }
function distance(a,b){
  let row=Array.from({length:b.length+1},(_,i)=>i)
  for(let i=1;i<=a.length;i++){
    const next=[i]
    for(let j=1;j<=b.length;j++)
      next.push(Math.min(row[j]+1,next[j-1]+1,row[j-1]+(a[i-1]===b[j-1]?0:1)))
    row=next
  }
  return row[b.length]
}
function score(q,film){
  const key=clean(q)
  if(!key||key.length>120)return 0
  return Math.max(...[film.title,film.en,...(film.alias||'').split(' ')].map(clean).map(t=>{
    if(!t)return 0
    if(t===key)return 100
    if(t.includes(key))return 80
    if(key.length>=2){
      let k=0
      for(const c of t)if(c===key[k])k++
      if(k===key.length)return 65
    }
    if(key.length>=3&&Math.abs(key.length-t.length)<=2&&distance(t,key)<=(key.length>=7?2:1))return 45
    return 0
  }))
}
function matches(q,items){
  return items.map(f=>[f,score(q,f)]).filter(a=>a[1]).sort((a,b)=>b[1]-a[1]||
    (b[0].sources?.[0]?.h||0)-(a[0].sources?.[0]?.h||0)).map(a=>a[0])
}
function parseLink(raw){
  let text=raw.trim()
  if(/^<iframe\b/i.test(text))text=(text.match(/\ssrc\s*=\s*["']([^"']+)["']/i)?.[1]||'').replaceAll('&amp;','&')
  if(/^BV[0-9a-z]{10}$/i.test(text))text='https://www.bilibili.com/video/'+text
  if(/^\/\//.test(text))text='https:'+text
  if(/^(?:[\w-]+\.)+[a-z]{2,}\//i.test(text))text='https://'+text
  const part=text.match(/https?:\/\/[^\s<>"，。】）]+/i)?.[0]
  if(!part){
    if(/^(?:javascript|file|data|blob|vbscript|ftp):|^[a-z][\w+.-]*:\/\/|^<iframe/i.test(raw))throw Error('请输入公开的 HTTPS 网页或视频链接')
    return null
  }
  const u=new URL(part)
  const host=u.hostname, path=u.pathname, param=k=>u.searchParams.get(k)
  if(u.username||u.password||u.port||!/^([a-z\d-]+\.)+[a-z]{2,}$/.test(host)||/\.(localhost|local|internal|lan|home)$/.test(host))
    throw Error('仅支持公开网站链接，不支持内网、账号密码或自定义端口')
  if(u.protocol==='http:')u.protocol='https:'
  const domain=d=>host===d||host.endsWith('.'+d)
  let src='',label=host,kind='embed',title=host
  if(host==='b23.tv'&&/^\/[\w-]+\/?$/.test(path))return {short:path.split('/')[1]}
  if(domain('bilibili.com')){
    const bv=path.match(/\/(BV[\da-z]{10})/i)?.[1]||param('bvid')
    const av=path.match(/\/av(\d+)/)?.[1]||param('aid')
    const ep=path.match(/\/ep(\d+)/)?.[1]||param('episodeId')
    const id=/^\d+$/.test(ep)?'episodeId='+ep:/^BV[\da-z]{10}$/i.test(bv)?'bvid='+bv:/^\d+$/.test(av)?'aid='+av:''
    if(id){
      src='https://player.bilibili.com/player.html?'+id+'&danmaku=0&autoplay=1'+(/^\d+$/.test(param('p'))?'&p='+param('p'):'')
      label='哔哩哔哩';title=label+' · '+id.split('=')[1]
    }
  }else if(domain('youtube.com')||host==='youtu.be'||domain('youtube-nocookie.com')){
    const id=host==='youtu.be'?path.slice(1):param('v')||path.match(/^\/(?:embed|shorts|live)\/([\w-]+)/)?.[1]
    if(/^[\w-]{11}$/.test(id)){
      src='https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1'
      label='YouTube'; title=label+' · '+id
    }
  }else if(domain('vimeo.com')&&/^\/(?:video\/)?\d+\/?$/.test(path)){
    src='https://player.vimeo.com/video/'+path.match(/\d+/)[0]
    label='Vimeo'
  }else if(host==='archive.org'&&/^\/(?:details|embed)\/[\w.-]+/.test(path)){
    src='https://archive.org/embed/'+path.split('/')[2]
    label='Internet Archive'
  }else if(/^\/(?:w|videos\/(?:watch|embed))\/[\w-]{20,40}\/?$/.test(path)){
    src=u.origin+'/videos/embed/'+path.split('/').filter(Boolean).pop()+'?p2p=0'
  }else if(/\.(mp4|m4v|mov|webm|ogv|m3u8)$/i.test(path)){
    kind=/\.m3u8$/i.test(path)?'hls':'video'
    src=u.href
    try{title=decodeURIComponent(path.split('/').pop())}catch{}
  }
  if(!src){src=u.href;kind='web'}
  return {title, en:label, genre:'链接',sources:[{label,url:src,page:u.href,kind}]}
}
if(typeof module!=='undefined')module.exports={matches,parseLink,score}
