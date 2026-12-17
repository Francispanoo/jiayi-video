"""Public broadcaster catalogues. No cookies, stream rewriting or media proxy."""
import concurrent.futures
import datetime
import functools
import hashlib
import html
import json
import re
import time
from urllib.parse import quote, urlencode, urljoin, urlsplit
from urllib.request import Request, urlopen

from features import EXTRA

def read_text(url, data=None):
    headers={'User-Agent':'JiayiVideo/0.3 (personal video catalog)'}
    if data is not None:
        headers['Content-Type']='application/json'
    with urlopen(Request(url,headers=headers,data=data),timeout=8) as r:
        return r.read(3000000).decode('utf8','replace')

def source(name,page,url,duration,kind='video',**kw):
    return dict(label=name,page=page,url=url,kind=kind,expected=duration,**kw)

def valid_url(url, domains):
    try:
        p=urlsplit(url)
        return p.scheme=='https' and not p.username and not p.password and not p.port and any(
            p.hostname==d or (p.hostname or '').endswith('.'+d) for d in domains)
    except (TypeError,ValueError):
        return False

def code(value):
    return hashlib.sha256(value.encode()).hexdigest()[:16]

def mv_items(records,category):
    films=[]
    for item in records:
        url=item.get('url_video_hd') or ''
        page=item.get('url_website') or ''
        title=item.get('title','').strip()
        topic=item.get('topic','').strip()
        seconds=item.get('duration') or 0
        stamp=item.get('timestamp',0)
        if (not valid_url(url,['ard-mcdn.de','cdn-storage.br.de','ctv-videos.daserste.de','nrodlzdf-a.akamaihd.net'])
            or not valid_url(page,['ardmediathek.de','daserste.de','br.de','zdf.de','3sat.de','ndr.de','mdr.de','wdr.de','swr.de','rbb-online.de','hr-fernsehen.de'])
            or not urlsplit(url).path.endswith('.mp4') or urlsplit(url).query
            or re.search('/(geo|de|deu|dach|at|ch|de-at-ch)/',url,re.I)
            or not title or stamp>time.time()+3600 or seconds>14400
            or EXTRA.search(title) or re.search('Audiodeskription|Hörfassung|Gebärden|Kurzfilm|Vorschau|Trailer|Zusammenfassung|Making.of|Rückblick|Hinter den Kulissen',title,re.I)):
            continue
        episode=bool(re.search(r'\bFolge\s*\d|\bS\d+/E\d+|\(\d+/\d+\)',title,re.I))
        if category=='tv':
            if not episode or seconds<1200:
                continue
            if topic.lower() not in title.lower(): title=topic+' · '+title
        elif seconds<3900 or not re.search(r'film|kino|krimi|märchen',topic,re.I):
            continue
        title=re.sub(r' - (?:Spiel|Fernseh|Animations)film, .*','',title)
        broadcaster=item.get('channel') or 'Mediathek'
        date=datetime.datetime.fromtimestamp(stamp,datetime.timezone.utc).date().isoformat()
        films.append(dict(id='eu:'+code(url),title=title,en=broadcaster+' · 德语',alias=topic,
                          note=topic,form='电视单集' if category=='tv' else '电视电影',genre='德语',area='world',
                          category=category,date=date,duration=seconds,image='',sources=[source(broadcaster,page,url,seconds)]))
    return films

@functools.lru_cache(maxsize=32)
def mv_query(term,category,period):
    request=dict(queries=[dict(fields=['topic','title'],query=term)],sortBy='timestamp',sortOrder='desc',
                 future=False,offset=0,size=100,duration_min=1200 if category=='tv' else 3900)
    data=json.loads(read_text('https://mediathekviewweb.de/api/query',json.dumps(request).encode()))
    return mv_items(data['result']['results'],category)

def merge(rows):
    seen=set()
    result=[]
    for f in sorted(rows,key=lambda r:r.get('date',''),reverse=True):
        key=re.sub(r'\W+','',f['title'].lower())
        if key not in seen and f['id'] not in seen:
            seen.update((key,f['id']))
            result.append(f)
    return result

def europe(category,q=None):
    terms=[q] if q else (['Folge','S01','S02','Tatort'] if category=='tv' else ['Spielfilm','Film','Fernsehfilm','Krimi'])
    rows=[]
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        jobs=[pool.submit(mv_query,t,category,int(time.time()/21600)) for t in terms]
        for future in concurrent.futures.as_completed(jobs):
            try:rows.extend(future.result())
            except (ValueError,KeyError,OSError,TypeError):pass
    return merge(rows)[:60]

CG_LABELS={'Road-of-Sunshine':'阳光之路','In-Search-of-Colors-Part-1':'寻色之旅 · 上集','In-Search-of-Colors-Part-2':'寻色之旅 · 下集',
           'The-Spirit-of-Shaolin':'少林精神','Sunrise-over-the-Plateau':'高原日出','The-Lines-Across-the-Himalayas':'穿越喜马拉雅',
           'The-Next-Horizon-Episode-1':'亚洲纪实 · 新地平线 1','The-Next-Horizon-Episode-2':'亚洲纪实 · 新地平线 2',
           'The-Sea-We-Call-Home':'以海为家','New-Paths-to-the-Future':'通往未来的新路',
           'Young-Dancers-on-the-Plateau':'高原上的年轻舞者','A-Big-World-Better-Together':'共同的未来',
           'From-Vision-to-Connection':'从愿景到联通','Breaking-Through-Episode-4':'突破 · 第 4 集','Breaking-Through-Episode-5':'突破 · 第 5 集'}

def cg_index(raw):
    seen=set()
    for page,body in re.findall(r'<a href="(https://news\.cgtn\.com/news/[^"]+/p\.html)"[^>]*data-category="Documentary"[^>]*>(.*?)</a>',raw,re.S):
        duration=re.search(r'ng-duration-time aa">([\d:]+)',body)
        if not duration or page in seen: continue
        seconds=sum(int(v)*60**i for i,v in enumerate(reversed(duration[1].split(':'))))
        if not 1200<=seconds<=10800 or EXTRA.search(page.replace('-',' ')):continue
        seen.add(page)
        yield page,seconds

@functools.lru_cache(maxsize=96)
def cg_film(page,seconds):
    raw=read_text(page)
    field=lambda key:html.unescape(re.search('"'+key+r'"\s*:\s*"([^"]+)"',raw)[1])
    url=field('contentUrl')
    if not valid_url(url,['video.cgtn.com']) or not url.endswith('.m3u8'):return
    title=html.unescape(re.search('<title>(.*?)</title>',raw,re.S)[1]).split(' - CGTN')[0].strip()
    if EXTRA.search(title):return
    try:img=field('thumbnailUrl')
    except TypeError:img=''
    if not valid_url(img,['video.cgtn.com','news.cgtn.com']):img=''
    variants=read_text(url).splitlines()
    tracks=[]
    for i,line in enumerate(variants[:-1]):
        match=re.search(r'RESOLUTION=(\d+)x(\d+)',line)
        if not match or int(match[2])<720:continue
        variant=urljoin(url,variants[i+1].strip())
        if not valid_url(variant,['video.cgtn.com']):continue
        tracks.append(source('CGTN',page,variant,seconds,'hls',w=int(match[1]),h=int(match[2]),group=code(page)))
    if not tracks:return
    tracks.sort(key=lambda t:-t['h'])
    cn=next((v for k,v in CG_LABELS.items() if k in page),title)
    return dict(id='cg:'+code(page),title=cn,en='CGTN · 英语',note=title,alias=title,genre='纪录片',form='纪录片',
                area='cn',category='doc',image=img,duration=seconds,sources=tracks,date=page.split('/')[4])

def cgtn():
    entries=list(cg_index(read_text('https://www.cgtn.com/documentary')))[:20]
    def load(pair):
        try:return cg_film(*pair)
        except (OSError,IndexError,TypeError,ValueError):return None
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        return merge([f for f in pool.map(load,entries) if f])

@functools.lru_cache(maxsize=4)
def weekly(keys,period):
    # Verified editorial mapping to one archive record per work.
    if not keys:return {}
    params=urlencode({'q':'identifier:('+' OR '.join('"'+k+'"' for k in keys)+')',
                      'fl[]':'identifier,week','rows':len(keys),'output':'json'})
    docs=json.loads(read_text('https://archive.org/advancedsearch.php?'+params))['response']['docs']
    return {row['identifier']:int(row['week']) for row in docs if row.get('week') is not None}

@functools.lru_cache(maxsize=12)
def feed(name,period):
    if name=='doc':
        return cgtn()
    if name in ('movie','tv'):
        return europe(name)
    raise ValueError()

def stats(directory):
    rows=json.loads((directory/'catalog.json').read_text())+json.loads((directory/'films.json').read_text())
    keys=set()
    for f in rows:
        if f.get('archive'):keys.add(f['archive'])
        for s in f['sources']:
            if s.get('page','').startswith('https://archive.org/details/'):
                keys.add(s['page'].split('/')[-1])
    return weekly(tuple(sorted(keys)),int(time.time()/21600))
