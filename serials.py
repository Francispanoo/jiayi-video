"""Only index official programme pages. No stream proxy, cookies or URL rewriting."""
import concurrent.futures
import json
import os
from pathlib import Path
import re
import threading
import time
from urllib.parse import urlencode

from channels import read_text, valid_url, code, mv_query

BASE = Path(__file__).resolve().parent
SEED = BASE/'web'/'seasons.json'
CACHE = BASE/'.series-cache.json'
INTERVAL = 1800
DIRECTORY = 'https://api.cntv.cn/list/getVideoAlbumList?'+urlencode(dict(
    channelid='CHAL1460955853485115',area='',sc='',fc='电视剧',year='',letter='',
    p=1,n=24,serviceId='tvcctv',topv=1))
CCTV = r'https://tv\.cctv\.com/20\d\d/\d\d/\d\d/'
SHOW = re.compile(CCTV+r'VIDA[a-zA-Z0-9]+\.shtml')
EP = re.compile(CCTV+r'VIDE[a-zA-Z0-9]+\.shtml')

def albums(data):
    for row in data['data']['list']:
        name=re.fullmatch(r'(?:电视剧)?《([^》]{1,48})》',row.get('title',''))
        url=row.get('url','')
        if not name or not SHOW.fullmatch(url) or row.get('fc')!='电视剧':continue
        count=str(row.get('count',''))
        if not count.isdigit() or not 2<=int(count)<=120:continue
        if not str(row.get('year','')).isdigit() or int(row['year'])<2026:continue
        pic=row.get('video',{}).get('image','')
        if not valid_url(pic,['cctvpic.com']):pic=''
        yield dict(title=name[1],page=url,total=int(count),image=pic,
            genre=row.get('sc','电视剧'),note=row.get('brief','')[:300],alias=row.get('actors',''),
            en='央视网',area='cn',category='tv',section='series',form='电视剧',id='serial:'+code(url))

def episode_links(raw,title):
    found={}
    rx=r'<a\b[^>]*?title="《'+re.escape(title)+r'》\s*第\s*([0-9]{1,3})\s*集(（大结局）)?"[^>]*?href="([^"]+)"'
    for number,final,url in re.findall(rx,raw):
        if EP.fullmatch(url) and int(number)>0:
            found[int(number)]=(url,bool(final))
    return found

def episode_meta(url,title,n):
    raw=read_text(url)
    ident=re.search(r'var guid\s*=\s*"([a-f0-9]{32})"',raw)
    if not ident:return None
    info=json.loads(read_text('https://vdn.apps.cntv.cn/api/getHttpVideoInfo.do?pid='+ident[1]))
    flags=dict(public='1',play='1',is_invalid_copyright='0',is_preview='0',is_protected='0')
    if any(info.get(k)!=v for k,v in flags.items()):return None
    if not re.fullmatch('《'+re.escape(title)+r'》\s*第\s*0*'+str(n)+r'\s*集(?:（大结局）)?',info.get('title','')):return None
    seconds=round(float(info['video']['totalLength']))
    if not 1200<=seconds<=6000:return None
    return dict(n=n,page=url,seconds=seconds)

def package(album,episodes,ended):
    episodes=sorted(episodes,key=lambda x:x['n'])
    if not episodes or episodes[0]['n']!=1:return None
    numbers=[e['n'] for e in episodes]
    total=album['total']
    complete=ended and numbers==list(range(1,total+1))
    first=episodes[0]
    source=first.get('source') or dict(page=first['page'],label='央视网',url=first['page'],kind='official',h=first.get('height',0))
    return {**album,'episodes':episodes,'complete':complete,'latest':numbers[-1],
            'sources':[source],'duration':first['seconds']}

def update_album(a,prior,quota=6):
    links=episode_links(read_text(a['page']),a['title'])
    if not links:
        if prior:raise ValueError('No episode listing')
        return None
    if 1 not in links:return None
    known={x['page']:x for x in prior.get('episodes',[])}
    episodes=[]
    for n,(url,_) in sorted(links.items()):
        if n>a['total']:continue
        ep=known.get(url)
        if ep and ep['n']==n:episodes.append(ep)
        elif quota>0:
            quota-=1
            ep=episode_meta(url,a['title'],n)
            if ep:episodes.append(ep)
    return package(a,episodes,links.get(a['total'],('',False))[1])

EU_NAMES={'Mord mit Aussicht':'乡村探案','XXL Camper':'房车改造记','Minentaucher':'排雷潜水员'}
def groups(topic,rows):
    seasons={}
    for f in rows:
        match=re.search(r'\(S(\d+)/E(\d+)\)',f['title'])
        if not match or not f['title'].startswith(topic):continue
        season,n=map(int,match.groups())
        if season>2 or n<1:continue
        source=f['sources'][0]
        seasons.setdefault(season,{}).setdefault(n,dict(n=n,page=source['page'],seconds=f['duration'],
          source=source,name=f['title'].split(' · ')[-1].split(' (S')[0],date=f['date']))
    for season,found in seasons.items():
        if len(found)<2 or 1 not in found:continue
        total=13 if topic=='Mord mit Aussicht' else 0
        label=EU_NAMES[topic]+' · 第 '+str(season)+' 季'
        a=dict(title=label,alias=topic,topic=topic,area='world',section='series',category='tv',
          id='ard:'+code(label),genre='德语原声',form='剧集',en=topic,note='德国公共广播 · 德语原声',image='',
          total=total,date=max(x['date'] for x in found.values()))
        yield package(a,list(found.values()),bool(total))

def refresh(old):
    existing={r['id']:r for r in old}
    known={e['page']:e for r in json.loads(SEED.read_text())['rows'] if r['area']=='cn' for e in r['episodes']}
    partial=False
    try:
        index=list(albums(json.loads(read_text(DIRECTORY))))
        if not index:raise ValueError()
    except Exception:
        index=[]
        partial=True
    def one(item):
        return update_album(item,existing.get(item['id'],{}))
    ranks={}
    try:
        raw=read_text('https://tv.cctv.com/top/index.shtml').split('更多央视电视剧',1)[1].split('</ul>',1)[0]
        ranks={link.split('?')[0]:int(rank) for link,rank in re.findall(r'<a class="cover" href="([^"]+)"[^>]*>([0-9]+)</a>',raw)}
    except (IndexError,OSError,ValueError):partial=True
    rows=[]
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        domestic=[(a,pool.submit(one,a)) for a in index[:16]]
        foreign=[(k,pool.submit(mv_query,k,'tv',int(time.time()/INTERVAL))) for k in EU_NAMES]
        for a,job in domestic:
            try:
                row=job.result()
                if row:
                    row['date']=row['episodes'][-1]['page'][20:30].replace('/','-')
                    row['rank']=ranks.get(a['page'])
                    row['episodes']=[known.get(e['page'],e) for e in row['episodes']]
                    row['sources'][0]['h']=row['episodes'][0].get('height',0)
                    rows.append(row)
                else:existing.pop(a['id'],None)
            except Exception:partial=True
        for topic,job in foreign:
            try:
                vals=list(groups(topic,job.result()))
                if not vals:partial=True
                for val in vals:
                    known={e['page']:e for e in existing.get(val['id'],{}).get('episodes',[])}
                    for ep in val['episodes']:
                        prev=known.get(ep['page'])
                        if prev and prev.get('height') and prev.get('source',{}).get('url')==ep['source']['url']:
                            ep.update(height=prev['height'],width=prev['width'])
                rows.extend(vals)
            except Exception:partial=True
    if not rows:raise ValueError()
    updated={r['id'] for r in rows}
    rows.extend({**r,'cached':True} for k,r in existing.items()
                if k not in updated and (partial or r.get('complete')))
    return dict(rows=rows,updated=int(time.time()),partial=partial)

_lock=threading.Lock()
_busy=False
_last=0
_state=None

def _job(rows):
    global _state,_busy
    try:
        result=refresh(rows)
        with _lock:_state=result
        try:
            tmp=CACHE.with_suffix('.tmp')
            tmp.write_text(json.dumps(result,ensure_ascii=False))
            os.replace(tmp,CACHE)
        except OSError:pass
    except Exception:
        with _lock:_state={**_state,'partial':True}
    finally:
        with _lock:_busy=False

def current(force=False):
    global _state,_busy,_last
    with _lock:
        if _state is None:
            try:_state=json.loads(CACHE.read_text())
            except (ValueError,OSError):_state=json.loads(SEED.read_text())
        interval=300 if _state.get('partial') else INTERVAL
        if not _busy and (not _last or time.monotonic()-_last>=(15 if force else interval)):
            _last=time.monotonic()
            _busy=True
            threading.Thread(target=_job,args=(_state['rows'],),daemon=True).start()
        return {**_state,'busy':_busy}
