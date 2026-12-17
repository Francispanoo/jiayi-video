const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {matches,parseLink}=require('../web/links.js')
const data=require('../web/films.json')
assert.equal(data.length,22)
assert(fs.existsSync(path.join(__dirname,'..','web','cover.svg')))
for(const movie of data){
  assert.match(movie.image, /^art\/[a-f0-9]{4}\.jpg$/)
  assert.equal(movie.sources[0].kind,'video')
  assert(movie.duration>0)
  if(movie.form.endsWith('短片'))assert(movie.sources.some(x=>x.kind==='embed'))
  const weight=s=>(s.w||0)*(s.h||0)
  for(const [i,s] of movie.sources.entries()){
    assert(new URL(s.url).protocol==='https:')
    assert(!i||weight(movie.sources[i-1])>=weight(s))
  }
}
for(const [q,title] of [['大兔','大雄兔'],['大熊兔','大雄兔'],['Big Bak Bunny','大雄兔'],['SinteL','辛特尔'],['chunri','春日'],['充电','充能']]){
  assert.equal(matches(q,data)[0]?.title,title)
}
const check=s=>parseLink(s).sources[0]
assert.match(check('https://www.bilibili.com/video/BV1QU4y1h74T/?p=3').url,/bvid=BV1QU4y1h74T.*p=3/)
assert.match(check('https://www.bilibili.com/bangumi/play/ep327107').url,/episodeId=327107/)
assert.match(check('https://youtu.be/aqz-KE-bpKQ').url,/youtube-nocookie.com\/embed/)
assert.equal(check('https://cdn.example.org/x.m3u8?a=3').kind,'hls')
assert.equal(check('https://cdn.example.org/x.mp4').kind,'video')
assert.equal(check('https://www.example.com/v').kind,'web')
assert.equal(check('https://vimeo.com/123').kind,'embed')
assert.equal(check('<iframe src="//player.bilibili.com/player.html?bvid=BV1QU4y1h74T"></iframe>').kind,'embed')
assert.equal(parseLink('分享 https://b23.tv/abcdef 这部').short,'abcdef')
for(const link of ['http://127.0.0.1/test','http://[::1]/','javascript:alert(1)','https://me:123@example.com/x.mp4'])assert.throws(()=>parseLink(link))
console.log('片库、模糊搜索、外链解析与本机地址拒绝测试通过')
