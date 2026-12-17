"""Public chart adapters. Keep the original order and separate metrics."""
import functools
import html
import json
import re
import time
from urllib.request import Request, urlopen
from urllib.parse import urlencode

def read(url):
    req=Request(url,headers={'User-Agent':'JiayiVideo/0.2 (local open movie search)'})
    with urlopen(req,timeout=9) as resp:
        return resp.read(2200000).decode('utf-8')

def find(pattern, text):
    hit = re.search(pattern,text)
    return html.unescape(hit[1]).strip() if hit else ''

def iqiyi(tv,free,rising=False):
    url='https://www.iqiyi.com/ranks1/'+('2' if tv else '1')+('/-1' if rising else '/-18' if free else '/0')
    page=read(url)
    items=[]
    for chunk in re.findall(r'<a [^>]*class="rvi__box [^>]*>.*?</a>',page,re.S):
        title=find(r'title="([^"]+)" class="rvi__tit1"',chunk)
        link=find(r'href="(?:https:)?(//www\.iqiyi\.com/[a-zA-Z0-9_-]+\.html)"',chunk)
        if not title or not link:
            continue
        img=find(r'<picture id="(?:https:)?(//pic\d+\.iqiyipic\.com/[^"]+)"',chunk)
        items.append(dict(title=title,image='https:'+img if img else '', page='https:'+link,
                          note=find(r'title="([^"]+)" class="rvi__type1"',chunk),
                          metric=find(r'class="rvi__index__num"[^>]*>([^<]+)',chunk),
                          rank=find(r'class="rvi__No__txt"[^>]*>(\d+)',chunk)))
    return dict(items=items,url=url,origin='爱奇艺'+('飙升榜' if rising else '免费榜' if free else '热播榜'),
                metric='实时热度',updated=find(r'最近更新([\d: -]+)',page))

def baidu(tv):
    url='https://top.baidu.com/board?tab='+('teleplay' if tv else 'movie')
    data=json.JSONDecoder().raw_decode(read(url).split('<!--s-data:',1)[1])[0]
    items=[]
    for row in data['data']['cards'][0]['content']:
        page=row['url']
        if not page.startswith('https://baike.baidu.com/'):
            continue
        items.append(dict(title=row['word'],image=row.get('img',''),metric=row['hotScore'],
                          note='  ·  '.join(row['show']),page=page))
    return dict(items=items,url=url,origin='百度热搜',metric='热搜指数')

def newest(tv):
    url='https://movie.douban.com/j/search_subjects?'+urlencode(dict(type='tv' if tv else 'movie',
        tag='热门',sort='time',page_limit=20,page_start=0))
    items=[]
    for row in json.loads(read(url))['subjects']:
        if not re.fullmatch(r'https://movie\.douban\.com/subject/\d+/',row['url']):
            continue
        items.append(dict(title=row['title'],image='',metric=row['rate'] or '暂无',
                          note=row.get('episodes_info') or '热门新片',page=row['url']))
    return dict(items=items,url='https://movie.douban.com/'+('tv/' if tv else 'explore'),
                origin='豆瓣热门 · 按时间',metric='豆瓣评分')

@functools.lru_cache(maxsize=32)
def chart(kind,category,period):
    tv=category=='tv'
    result=worldwide(tv,kind) if kind in ('english','other') else baidu(tv) if kind=='baidu' else newest(tv) if kind=='new' else iqiyi(tv,kind=='free',kind=='rising')
    if not result['items']:
        raise ValueError('unavailable')
    result['fetched']=int(time.time())
    return result

@functools.lru_cache(maxsize=2)
def world_week(period):
    import csv
    import io
    raw=read('https://www.netflix.com/tudum/top10/data/all-weeks-global.tsv')
    rows=csv.DictReader(io.StringIO(raw.lstrip('\ufeff')), delimiter='\t')
    latest=[]
    for row in rows:
        if latest and row['week']!=latest[0]['week']:
            break
        latest.append(row)
    return latest

def worldwide(tv,language):
    from urllib.parse import quote
    label='English' if language=='english' else 'Non-English'
    category=('TV' if tv else 'Films')+' ('+label+')'
    week=world_week(int(time.time()/3600))
    items=[]
    for row in week:
        if row['category']!=category:
            continue
        title=row['show_title']
        season=row['season_title'] if tv else '电影'
        views=round(int(row['weekly_views'])/10000)
        items.append(dict(title=title,runtime=round(float(row.get('runtime') or 0)*3600) if str(row.get('runtime') or '').replace('.','',1).isdigit() else 0,note=season+' · 累计上榜 '+row['cumulative_weeks_in_top_10']+' 周',
            page='https://www.netflix.com/search?q='+quote(title),image='',rank=row['weekly_rank'],metric=f'{views:,} 万'))
    return dict(items=items,origin='Netflix 全球周榜 · '+('英语' if language=='english' else '非英语'),
        url='https://www.netflix.com/tudum/top10',metric='周观看次数',updated=week[0]['week'])
