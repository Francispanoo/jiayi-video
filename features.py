"""Reject extras and unverified uploads. A platform listing is not a guarantee of access."""
import re
import unicodedata
from urllib.parse import quote, urlencode
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from time import time

EXTRA=re.compile(r'预告|預告|先导|花絮|混剪|剪辑|解说|解說|片段|精华|番外|访谈|特辑|彩蛋|盘点|幕后|看完|影评|速看|讲解|精编|纯享|抢先看|纪录短片|剧透|原声|精選|cut版|高能|加长片段|导看|番宣|回顾|抢先版|试看|精彩看点|\b(?:trailers?|clips?|teasers?|bloopers?|highlights?|extras?|review|reaction|recaps?|commentary|explained|interview|preview|soundtrack|summary|fan.?edit|featurette|shorts?|making.of|behind.the.scenes|scene|deleted|parody|remix|mv)\b',re.I)

def norm(t):
    return re.sub(r'[\W_]+','',unicodedata.normalize('NFKC',t).casefold())

def relevant(q,t):
    if EXTRA.search(t) or EXTRA.search(q):
        return False
    a,b=norm(q),norm(t)
    if not a or not b:
        return False
    if a==b:
        return True
    return len(a)>=2 and (b.startswith(a) or (len(a)>=3 and a in b)) and len(b)<=len(a)+20

def main_titles(q,rows):
    return [row for row in rows if relevant(q,row['title']) and row['sources'] and not row['id'].startswith('bv:')]

def open_license(s):
    return bool(re.match(r'^https?://(?:www\.)?creativecommons\.org/(?:publicdomain/|licenses/(?:by[^/]*|publicdomain)/)',str(s),re.I))

# Restrict remote lookups to a fixed host and a small number of title matches.
@lru_cache(maxsize=96)
def archive_item(key,fetch,period):
    data=fetch('https://archive.org/metadata/'+key)
    meta=data.get('metadata',{})
    if (data.get('is_dark') or meta.get('access-restricted-item') or
        meta.get('identifier')!=key or not open_license(meta.get('licenseurl'))):
        return None
    choices=[]
    for f in data.get('files',[]):
        name=f.get('name','')
        if not name.lower().endswith('.mp4') or '/' in name or f.get('private') or EXTRA.search(name):
            continue
        try:
            length=round(float(f['length']))
            w,h=int(f['width']),int(f['height'])
        except (ValueError,KeyError,TypeError,OverflowError):
            continue
        if 2400<=length<=18000 and h>=720 and w>=900:
            choices.append((w*h,length,w,h,name))
    if not choices:
        return None
    page='https://archive.org/details/'+key
    choices.sort(reverse=True)
    duration=max(c[1] for c in choices)
    lines=[]
    for _,length,w,h,name in choices:
        if abs(length-duration)>30 or any(s['h']==h for s in lines):
            continue
        lines.append(dict(kind='video',w=w,h=h,group=key,label='Internet Archive',
            page=page,url='https://archive.org/download/'+key+'/'+quote(name),expected=length))
    if not lines:
        return None
    return dict(id='ia:'+key,title=str(meta.get('title',''))[:140],en='Internet Archive · 长片候选',
        duration=duration,genre='长片候选',image='https://archive.org/services/img/'+key,sources=lines)

def archive_features(q,fetch):
    query='collection:feature_films AND mediatype:movies AND title:("'+q+'") AND licenseurl:* AND NOT access-restricted-item:true'
    data=fetch('https://archive.org/advancedsearch.php?'+urlencode({
        'q':query,'fl[]':'identifier,title,licenseurl','sort[]':'downloads desc','rows':30,'output':'json'}))
    keys=[]
    for v in data['response']['docs']:
        key=v.get('identifier','')
        if (re.fullmatch(r'[A-Za-z0-9_-][A-Za-z0-9_.-]{0,149}',key)
                and relevant(q,str(v.get('title',''))) and open_license(v.get('licenseurl'))):
            keys.append(key)
    def load(key):
        try:
            return archive_item(key,fetch,int(time()/3600))
        except (OSError,ValueError,KeyError,TypeError):
            return None
    if not keys:
        return []
    with ThreadPoolExecutor(max_workers=3) as pool:
        matches=list(pool.map(load,keys[:3]))
    return sorted((x for x in matches if x),key=lambda x:-x['sources'][0]['h'])
