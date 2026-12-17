"""Read links displayed in public platform search results, without cookies."""
import re
import html
from urllib.parse import quote
from charts import read, find

def cover(chunk):
    path=find(r'<img src="(?:https:)?(//i\d+\.hdslb\.com/bfs/[^"@]+)',chunk)
    return 'https:'+path if path else ''

def bili_search(q):
    page=read('https://search.bilibili.com/all?keyword='+quote(q))
    items=[]
    for chunk in page.split('class="media-card"')[1:5]:
        chunk=chunk.split('class="bili-video-card__wrap"')[0]
        ss=find(r'bangumi/play/ss(\d+)',chunk)
        title=find(r'<a title="([^"]+)" class="text_ellipsis"',chunk)
        if not ss or not title:
            continue
        category=find('media-card-content-head-title-tag"[^>]*>([^<]+)',chunk)
        tag=find('media-card-image-tag"[^>]*>([^<]+)',chunk)
        year=find(r'>(\d{4})-\d{2}-\d{2}',chunk)
        lines=[]
        for ep,desc in re.findall(r'href="https://www.bilibili.com/bangumi/play/ep(\d+)"[^>]*>(.*?)</a>',chunk,re.S)[:100]:
            num=find(r'<button[^>]*>([^<]+)',desc)
            if not num.isdigit() and num not in ('正片','全片','完整版'):
                continue
            label='第 '+num+' 集' if num.isdigit() else num or '剧集'
            if '会员' in desc:
                label+=' · 会员'
            lines.append(dict(label='哔哩哔哩 · '+label,kind='embed',page='https://www.bilibili.com/bangumi/play/ep'+ep,
                url='https://player.bilibili.com/player.html?episodeId='+ep+'&danmaku=0&autoplay=1'))
        if not lines and 'media-footer-btn' in chunk:
            continue
        if not lines:
            link='https://www.bilibili.com/bangumi/play/ss'+ss
            lines=[dict(label='哔哩哔哩 · 原站',kind='external',page=link,url=link)]
        items.append(dict(title=title,en=' · '.join(filter(bool,['哔哩哔哩',category,year,tag])),
            id='ss:'+ss,genre='可选集' if len(lines)>1 else '哔哩哔哩',image=cover(chunk),sources=lines,series=True))
    if not items and ('412' in page[:500] or '安全验证' in page[:2000]):
        raise ValueError()
    return items

def youku(q):
    page=read('https://so.youku.com/search_video/q_'+quote(q))
    if len(page)<5000 or '<title>' not in page:
        raise ValueError('Platform unavailable')
    items=[]
    for chunk in page.split('program-card-left"')[1:6]:
        sid=find(r'href="//v.youku.com/video\?s=([a-zA-Z0-9_-]+)"',chunk)
        photo=find(r'data-url="(https://m\.ykimg\.com/[^"]+)"',chunk)
        name=find(r'temp-title_[\w-]+"[^>]*>(.*?)</a>',chunk[:12000])
        title=html.unescape(re.sub('<[^>]+>','',name)).strip()
        if not sid or not title:
            continue
        link='https://v.youku.com/video?s='+sid
        info=find(r'<span>([^<]+ · \d{4}[^<]*)</span>',chunk)
        items.append(dict(id='yk:'+sid,title=title,en='优酷 · '+(info or '原站观看'),image=photo,genre='优酷 ↗',
            sources=[dict(label='优酷',kind='external',page=link,url=link)],series=True))
    return items
