import json
from pathlib import Path
import unittest
import sys
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).parents[1]))
import serials as s

def episode(n,ending=False):
    label='（大结局）' if ending else ''
    return f'<a title="《测试剧》 第{n}集{label}" target="_blank" href="https://tv.cctv.com/2026/12/16/VIDE{n}.shtml">'

class SeriesTests(unittest.TestCase):
    def setUp(self):
        self.show={'title':'测试剧','page':'https://tv.cctv.com/2026/12/16/VIDAtest.shtml','total':3,'id':'serial:test'}
        self.ep=lambda url,title,n:dict(n=n,page=url,seconds=2700)

    def test_episodes(self):
        src=episode(1)+episode(2)+episode(1)+episode(3,True)
        for bad in (episode(4).replace('集','集 预告'),episode(5).replace('测试剧','其他剧'),
                    episode(6).replace('tv.cctv.com','example.org'),episode(7).replace('VIDE','VIDA')):
            src+=bad
        self.assertEqual(sorted(s.episode_links(src,'测试剧')),[1,2,3])

    def test_incremental(self):
        with patch.object(s,'read_text',side_effect=[episode(1)+episode(2),episode(1)+episode(2)+episode(3,True)]),patch.object(s,'episode_meta',side_effect=self.ep) as check:
            first=s.update_album(self.show,{})
            self.assertFalse(first['complete'])
            second=s.update_album(self.show,first)
            self.assertEqual(check.call_count,3)
            self.assertTrue(second['complete'])
            self.assertEqual(second['latest'],3)

    def test_missing_middle_and_unconfirmed_end(self):
        with patch.object(s,'read_text',side_effect=[episode(1)+episode(3,True),episode(1)+episode(2)+episode(3)]),patch.object(s,'episode_meta',side_effect=self.ep):
            self.assertFalse(s.update_album(self.show,{})['complete'])
            self.assertFalse(s.update_album(self.show,{})['complete'])

    def test_exclude_short_or_restricted(self):
        data=dict(title='《测试剧》 第1集',public='1',play='1',is_invalid_copyright='0',is_preview='0',is_protected='0',video={'totalLength':'2490'})
        for bad in [{'public':'0'},{'is_preview':'1'},{'is_protected':'1'},{'video':{'totalLength':'90'}},{'title':'《测试剧》 第10集'}]:
            with patch.object(s,'read_text',side_effect=['var guid = "'+'a'*32+'"',json.dumps({**data,**bad})]):
                self.assertIsNone(s.episode_meta(self.show['page'],'测试剧',1))

    def test_snapshot(self):
        rows=json.loads(s.SEED.read_text())['rows']
        self.assertGreaterEqual(sum(f['complete'] for f in rows if f['area']=='cn'),11)
        self.assertTrue(any(f['complete'] and f['area']=='world' for f in rows))
        for f in rows:
            if f['complete']:self.assertEqual([x['n'] for x in f['episodes']],list(range(1,f['total']+1)))
            for e in f['episodes']:
                self.assertGreaterEqual(e['height'],720)
                self.assertGreaterEqual(e['seconds'],1200)
                if f['area']=='cn':self.assertTrue(s.EP.fullmatch(e['page']))
                else:self.assertTrue(e['source']['url'].startswith('https://'))
if __name__=='__main__':unittest.main()
