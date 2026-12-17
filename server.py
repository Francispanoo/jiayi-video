"""Jiayi Video local launcher. Only fixed public metadata services are contacted here."""
import argparse
import functools
from features import main_titles, archive_features
from charts import chart
import domestic
import serials
from channels import feed, stats, europe
from platforms import bili_search, youku
import json
import mimetypes
from pathlib import Path
import re
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, urlopen, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError

WEB = Path(__file__).resolve().parent / 'web'
UA = {'User-Agent': 'JiayiVideo/0.3 (local open movie search)'}
PORT = 18963

def fetch(url):
    with urlopen(Request(url, headers=UA), timeout=9) as resp:
        return json.loads(resp.read(1600000))

def public_url(url):
    if not isinstance(url, str) or len(url)>2000:
        return False
    u = urlsplit(url)
    host = u.hostname or ''
    if u.scheme != 'https' or u.username or u.password or u.port not in (443,None) or not re.fullmatch(r'[a-z0-9.-]+\.[a-z]{2,}',host):
        return False
    return not host.endswith(('.local','.localhost','.internal','.home','.lan'))

def peers(q):
    result = fetch('https://sepiasearch.org/api/v1/search/videos?' + urlencode(
        dict(search=q, count=24, nsfw='false', start=0)))
    items = []
    for v in result['data']:
        page, frame = v.get('url'), v.get('embedUrl')
        if (v.get('category') or {}).get('id')!=2 or (v.get('duration') or 0)<2400:
            continue
        if v.get('nsfw') or v.get('isLive') or not public_url(page) or not public_url(frame):
            continue
        host = urlsplit(page).hostname
        if host != urlsplit(frame).hostname or not re.fullmatch('/videos/embed/[A-Za-z0-9_-]+', urlsplit(frame).path):
            continue
        preview = v.get('thumbnailUrl','')
        items.append(dict(id='pt:'+v['uuid'],title=v['name'][:140],en=host,genre='PeerTube',
            duration=v.get('duration'),image=preview if preview.startswith('https://sepiasearch.org/') else '',
            sources=[dict(kind='embed', label=host,url='https://'+host+urlsplit(frame).path+'?p2p=0',page=page)]))
    return items[:24]

def archive(q):
    return archive_features(q,fetch)

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

def bili(code):
    if not re.fullmatch('[a-zA-Z0-9_-]{3,40}',code):
        raise ValueError()
    try:
        with build_opener(NoRedirect()).open(Request('https://b23.tv/'+code, headers=UA),timeout=7):
            pass
    except HTTPError as e:
        dest = e.headers.get('Location','')
        if e.code in (301,302,303,307,308) and public_url(dest) and urlsplit(dest).hostname in (
                'www.bilibili.com','m.bilibili.com','bilibili.com','player.bilibili.com'):
            return dest
    raise ValueError()

@functools.lru_cache(maxsize=64)
def lookup(provider, q, period):
    if provider == 'b23':
        return bili(q)
    q=' '.join(re.findall(r'[\w]+',q,flags=re.UNICODE))
    if not q:
        return []
    if provider=='europe':
        return main_titles(q,europe('movie',q) + europe('tv',q))[:20]
    rows={'peer':peers,'archive':archive,'bili':bili_search,'youku':youku}[provider](q)
    return main_titles(q,rows)

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def send(self, data, mime='application/json', status=200):
        if not isinstance(data,bytes):
            data=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','strict-origin-when-cross-origin')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self' https://www.youtube.com/iframe_api https://www.youtube.com/s/player/; style-src 'self' 'unsafe-inline'; img-src 'self' https:; media-src https: blob:; frame-src https:; connect-src 'self' https:; worker-src blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError,ConnectionResetError):
            pass

    def valid(self):
        host='127.0.0.1:'+str(self.server.server_port)
        return self.headers.get('Host')==host and self.headers.get('Origin','http://'+host)=='http://'+host and self.headers.get('Sec-Fetch-Site') not in ('cross-site','same-site')

    def do_POST(self):
        if self.path!='/quit' or not self.valid() or self.headers.get('X-FilmNest')!='1':
            return self.send({},status=403)
        self.send({'stopped':True})
        threading.Thread(target=self.server.shutdown,daemon=True).start()

    def do_GET(self):
        if not self.valid():
            return self.send({},status=403)
        url=urlsplit(self.path)
        if url.path=='/health':
            return self.send({'filmnest':1})
        if url.path=='/series':
            if self.headers.get('X-FilmNest')!='1':
                return self.send({},status=403)
            return self.send(serials.current(parse_qs(url.query).get('refresh')==['1']))
        if url.path=='/domestic':
            key=parse_qs(url.query).get('id',[''])[0]
            if self.headers.get('X-FilmNest')!='1' or key not in domestic.catalog():
                return self.send({},status=400)
            try:
                return self.send({'available':domestic.available(key,int(time.time()/300))})
            except (ValueError,KeyError,OSError,TypeError):
                return self.send({'available':False},status=502)
        if url.path=='/feed':
            kind=parse_qs(url.query).get('kind',[''])[0]
            if kind not in ('movie','tv','doc','stats') or self.headers.get('X-FilmNest')!='1':
                return self.send({},status=400)
            try:
                rows=stats(WEB) if kind=='stats' else feed(kind,int(time.time()/21600))
            except Exception:
                return self.send({},status=502)
            return self.send(rows)
        if url.path=='/chart':
            params=parse_qs(url.query)
            kind=params.get('kind',[''])[0]
            cat=params.get('category',[''])[0]
            if kind not in ('hot','rising','free','new','baidu','english','other') or cat not in ('movie','tv') or self.headers.get('X-FilmNest')!='1':
                return self.send({},status=400)
            try:
                data=chart(kind,cat,int(time.time()/300))
            except Exception:
                return self.send({},status=502)
            return self.send(data)
        if url.path=='/search':
            params=parse_qs(url.query)
            q=params.get('q',[''])[0].strip()
            source=params.get('source',[''])[0]
            if not (0<len(q)<=120 and source in ('peer','archive','b23','bili','youku','europe') and self.headers.get('X-FilmNest')=='1'):
                return self.send({},status=400)
            try:
                result=lookup(source,q,int(time.time()/600))
            except Exception:
                return self.send({'error':'暂时无法访问该来源'},status=502)
            return self.send(result)
        name=url.path[1:] or 'index.html'
        if not re.fullmatch(r'([\w.-]+|art/[a-f0-9]{4}\.jpg|vendor/hls.light.min.js)',name):
            return self.send({},status=404)
        file=(WEB/name).resolve()
        if re.fullmatch(r'art/[a-f0-9]{4}\.jpg', name) and not file.exists():
            file = WEB / 'cover.svg'
        if WEB not in file.parents or not file.is_file():
            return self.send({},status=404)
        mime=mimetypes.guess_type(file.name)[0] or 'application/octet-stream'
        self.send(file.read_bytes(),mime)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--no-open',action='store_true')
    parser.add_argument('--port',type=int,default=PORT)
    args=parser.parse_args()
    for port in range(args.port,args.port+10):
        home='http://127.0.0.1:%d/'%port
        try:
            server=ThreadingHTTPServer(('127.0.0.1',port),Handler)
            break
        except OSError:
            try:
                if json.load(build_opener(NoRedirect()).open(home+'health',timeout=0.5))=={'filmnest':1}:
                    if not args.no_open:
                        subprocess.run(['open',home])
                    print('嘉驿影视已启动',home)
                    return
            except Exception:
                pass
    else:
        sys.exit('端口被占用，请关闭旧窗口再试。')
    print('嘉驿影视正在本机运行  '+home+'\n播放时请保留此窗口。按 Control + C 可退出。',flush=True)
    if not args.no_open:
        subprocess.Popen(['open',home])
    with server:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__=='__main__':
    main()
