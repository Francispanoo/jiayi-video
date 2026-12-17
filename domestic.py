"""Recheck public pages for the Mac-tested domestic selections. Never proxy media."""
import functools
import json
import re
from pathlib import Path
from urllib.parse import quote
from charts import read

CATALOG = Path(__file__).parent/'web'/'domestic.json'

@functools.lru_cache(maxsize=1)
def catalog():
    data=json.loads(CATALOG.read_text())
    return {s['key']:(f['title'],s) for f in data for s in f['sources']}

@functools.lru_cache(maxsize=300)
def available(key,period):
    title,s=catalog()[key]
    if s['kind']=='official':
        if not re.fullmatch(r'https://tv\.cctv\.com/2026/\d\d/\d\d/VIDE\w+\.shtml',s['page']):
            return False
        page=read(s['page'])
        head=re.search(r'<title>(.*?)</title>',page,re.S)
        return bool(head and title in head[1] and re.search(r'第\s*1\s*集',head[1]) and 'var guid' in page)
    if s['kind']!='youtube' or not re.fullmatch('[a-zA-Z0-9_-]{11}',key):
        return False
    url='https://www.youtube.com/watch?v='+key
    data=json.loads(read('https://www.youtube.com/oembed?url='+quote(url,safe='')+'&format=json'))
    return data.get('type')=='video' and data.get('author_url')=='https://www.youtube.com/@'+s['channel'] and key in data.get('html','')
