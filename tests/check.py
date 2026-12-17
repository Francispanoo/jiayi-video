from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import charts
import channels
import domestic
import features
import platforms
import server
from unittest.mock import patch

class Tests(unittest.TestCase):
    def test_domestic_sources(self):
        import json
        k='LA7VmWpXyHI'
        data=dict(type='video',author_url='https://www.youtube.com/@iQIYIofficial',
                  html='<iframe src="https://www.youtube.com/embed/'+k+'"></iframe>')
        with patch.object(domestic,'read',return_value=json.dumps(data)):
            self.assertTrue(domestic.available(k,1))
        with patch.object(domestic,'read',return_value=json.dumps({**data,'author_url':'https://example.com'})):
            self.assertFalse(domestic.available(k,2))
        with patch.object(domestic,'read',return_value='<title>蒸蒸日上 第10集</title>var guid'):
            self.assertFalse(domestic.available('cctv1',1))
        with self.assertRaises(KeyError):
            domestic.available('https://example.com',3)

    def test_public_broadcasts(self):
        row=dict(url_video_hd='https://cdn.ard-mcdn.de/example.mp4',
                 url_website='https://www.ardmediathek.de/video/1',
                 title='Ein Film',topic='Spielfilm',duration=5400)
        self.assertEqual(len(channels.mv_items([row],'movie')),1)
        for fields in (dict(title='Film Trailer'),dict(duration=600),
                       dict(url_video_hd='https://cdn.ard-mcdn.de/de/example.mp4'),
                       dict(url_video_hd='https://ard-mcdn.de.example.org/movie.mp4'),
                       dict(url_video_hd='https://cdn.ard-mcdn.de/movie.mp4?token=x')):
            self.assertFalse(channels.mv_items([{**row,**fields}],'movie'))
        self.assertFalse(channels.mv_items([row],'tv'))
        self.assertEqual(len(channels.mv_items([{**row,'title':'Folge 4','duration':1300}],'tv')),1)

    def test_documentary_variants(self):
        page='https://news.cgtn.com/news/2026-12-01/Example/p.html'
        raw='<title>Example - CGTN</title>"contentUrl":"https://video.cgtn.com/master.m3u8"'
        playlist='\n'.join('#EXT-X-STREAM-INF:RESOLUTION='+size+'\n'+link
                           for size,link in [('854x480','sd.m3u8'),('1280x720','hd.m3u8'),
                                             ('1920x1080','full.m3u8'),('3840x2160','https://other.example/test')])
        with patch.object(channels,'read_text',side_effect=[raw,playlist]):
            rows=channels.cg_film(page,3600)['sources']
        self.assertEqual([s['h'] for s in rows],[1080,720])
        self.assertTrue(all(s['expected']==3600 and s['page']==page for s in rows))

    def test_url(self):
        self.assertTrue(server.public_url("https://video.blender.org/w/test"))
        for addr in ("http://example.org", "https://user:pass@example.com",
                     "https://192.168.1.1", "https://localhost", "https://example.local"):
            self.assertFalse(server.public_url(addr))

    def test_chart(self):
        body = ('最近更新12-17 11:22<a href="//www.iqiyi.com/v_123.html" class="rvi__box more">'
                '<div title="电影 &amp; 短片" class="rvi__tit1"></div>'
                '<span class="rvi__index__num">3021</span></a>')
        with patch.object(charts,'read',return_value=body):
            result=charts.iqiyi(False,True)
            self.assertEqual(result['items'][0]['title'],'电影 & 短片')
            self.assertEqual(result['items'][0]['metric'],'3021')
            self.assertEqual(result['updated'],'12-17 11:22')

    def test_bili(self):
        body = ('<div class="media-card"><a title="分集测试" class="text_ellipsis" '
                'href="https://www.bilibili.com/bangumi/play/ss123"></a>'
                '<a href="https://www.bilibili.com/bangumi/play/ep003"><button>3</button>会员</a></div>')
        with patch.object(platforms,'read',return_value=body):
            result=platforms.bili_search('测试')
            self.assertIn('episodeId=003',result[0]['sources'][0]['url'])
            self.assertIn('会员',result[0]['sources'][0]['label'])

    def test_empty(self):
        with patch.object(platforms,'read',return_value='<html></html>'):
            self.assertRaises(ValueError,platforms.youku,'测试')

    def test_extras(self):
        self.assertTrue(features.relevant('西游记','西游记续集'))
        self.assertTrue(features.relevant('The General','The General (1926)'))
        for t in ('预告片','第十集解说','花絮','幕后访谈','电影片段','精彩回顾'):
            self.assertFalse(features.relevant('西游记','西游记'+t))
        for t in ('Trailer','Recap','Review','Clip','Reaction','Deleted Scene','Making of'):
            self.assertFalse(features.relevant('Ponyo','Ponyo '+t))
        self.assertFalse(features.relevant('西游记','三国演义'))

    def test_archive(self):
        def fake(url):
            return {'metadata':{'identifier':'abc','title':'Film','licenseurl':'https://creativecommons.org/publicdomain/mark/1.0/'},
                    'files':[dict(name='Film.mp4',width=1920,height=1080,length=4500),
                             dict(name='Clip.mp4',width=3840,height=2160,length=120),
                             dict(name='Film HD.mp4',width=1280,height=720,length=4500),
                             dict(name='private.mp4',width=3840,height=2160,length=4500,private=True)]}
        self.assertEqual([x['h'] for x in features.archive_item('abc',fake,0)['sources']],[1080,720])
        self.assertIsNone(features.archive_item('abc',lambda u:{'is_dark':True},0))

    def test_week(self):
        rows=[dict(category=cat,weekly_views='100000',season_title='Season 1',show_title='Title',
                   cumulative_weeks_in_top_10='1',weekly_rank='1',week='2026-01-04')
              for cat in ('Films (English)','TV (Non-English)')]
        with patch.object(charts,'world_week',return_value=rows):
            self.assertEqual(len(charts.worldwide(True,'other')['items']),1)
            self.assertEqual(len(charts.worldwide(True,'english')['items']),0)

if __name__=='__main__':
    unittest.main()
