# 嘉驿影视

在 Mac 本机搜索片名、查看影视榜单、打开小窗看电影和选集。程序无注册流程，不插入广告。第三方播放器可能有广告、自动画质和地区限制。视频由来源网站直接传送。

[下载 Mac 版 ZIP](https://github.com/Francispanoo/jiayi-video/releases/latest/download/JiayiVideo-Mac.zip) · [版本记录](https://github.com/Francispanoo/jiayi-video/releases)

## 在 Mac 上使用

1. 下载 ZIP 并解压，在访达打开 **JiayiVideo** 文件夹，双击 **启动嘉驿影视.command**。保留打开的终端窗口。再次双击会打开同一服务。
2. 右上角选 **国内**，点击 **影视榜单 → 全集 → 蒸蒸日上**，点任一集进入央视官网。未自动播放时点画面里的播放键。看连载可选 **连载 → 家在澳门**。
3. 使用 **国际 → 影视榜单 → 全集** 查看德语剧。点集数后先检查清晰度和时长，检查通过会在站内播放。普通电影、纪录片和动画可以在首页按类别查看。儿童专区独立选片。
4. 打开页面后自动检查剧集更新，每 30 分钟检查一次，也可以点 **影视榜单 → 立即同步**。浏览器只记住上次打开的集号，无法读取央视官网的秒级播放进度。
5. 右上角 **? → 退出本机服务**，或在启动终端按 Control + C。只关浏览器标签不会停止服务。

默认地址为 [嘉驿影视](http://127.0.0.1:18963/)。端口被占用时以启动窗口显示的地址为准。请使用启动文件，勿直接打开 web/index.html。需要 Python 3.9 或更高版本。也可以将解压后的文件夹从访达拖到终端的 `cd ` 后面，按回车，再运行 `python3 -B server.py`。Python 标准库即可运行。

## 追剧 0.5

- 本版[追剧调研记录](追剧调研.md)和[逐集实测表](追剧逐集实测.csv)。默认关闭 YouTube 补充片单，首页、剧集同步、国内外分集均可独立工作。想用旧版的额外选集或电影，可从 **右上角问号 → 启用 YouTube 补充片单** 选择开启。此设置只保存在当前浏览器。
- 初始目录来自[本机测试片单](web/seasons.json)，后续从[央视片库](https://tv.cctv.com/yxg/index.shtml#datacid=dsj)、[央视热榜](https://tv.cctv.com/top/index.shtml)和 [MediathekViewWeb](https://mediathekviewweb.de/) 更新。当前剧目、来源状态和时间缓存在项目目录的 .series-cache.json。网站关闭时没有后台定时任务。
- 官网节目使用原站播放器，视频播放条件、广告及画质由原站控制。国际剧集若有直连，在播放前核对首帧。新收录的央视分集检查原站标题、集号、公开状态和时长，标为「新」以区别于本机实测。详情页下架、区域变化或链接失效可能影响播放。

## 亲子共看

- 进入 **儿童专区** 默认按 6–7 岁显示。可切换 8 岁或 9–10 岁。优先推荐无对白动画、自然和太空主题。每部作品附有内容提示和亲子话题。年龄为选片建议，请家长根据孩子对声音、追逐、分离等情节的接受程度判断。
- 儿童区不显示搜索框、普通榜单、站外播放器、原站跳转按钮或历史推荐。只播放固定片单中来自 Blender 和 NASA 的 HTTPS 直连视频，不自动连播。切换进入或离开专区会关闭现有播放器。儿童区播放不写入最近播放。
- 儿童专区只显示检测通过的精选作品，没有密码锁，请陪同使用。

## 片源和榜单

- 普通直连片源会先检查视频首帧是否可解码、实际画面高度是否至少 720 像素、时长是否和片单相符。只展示有通过线路的作品。检测会产生网络流量，浏览器在当前页面缓存通过结果 10 分钟、失败结果 3 分钟。无法据此保证全片持续可用或原始画质。
- 原有国内片库为华语经典电影及 CGTN 纪录片，国际新增德语公共电视节目和档案长片。影视榜单可更新 CGTN、德语电影与剧集目录，服务按 6 小时时间段缓存。节目可能下架、重播，部分单集可独立播放，整季未必齐全。中文参考译名只为搜索和选片，保留原声。
- **档案热度** 按对应 Internet Archive 条目近 7 天访问量排序，播放版本可能来自其他站点。**近期上架** 按来源日期排序，含重播。爱奇艺、百度、豆瓣或 Netflix 电影榜仅在出现匹配片目时提供切换，匹配还要核对年份或时长，片目通过播放检测才列出。
- 联网搜索会查询 Internet Archive，国际区还检索德国公共广播节目。支持手动粘贴哔哩哔哩、YouTube、Vimeo、PeerTube、Internet Archive 分享链接及 HTTPS MP4、WebM、M3U8 链接。手动链接不走片单筛选，可能有广告或登录要求，请只使用可信且有权使用的内容。
- 详见[片源调研](片源调研.md)和[本机逐条实测](片源实测.csv)。

## 本地数据和素材

服务只监听 127.0.0.1，不中转视频。搜索词发送到当前地区对应的站点，短期结果缓存在运行内存中。关闭「联网搜索」后，获取榜单、封面、验证首帧和播放仍需联网。最近播放仅保存在当前浏览器，可在 **最近播放 → 清空记录** 删除。程序不保存粘贴的私密地址。

[原片单](web/films.json)和[新增片单](web/catalog.json) 列出片名、来源和视频规格。Blender 动画的来源为 Blender Foundation / Blender Studio 的 [Blender Open Movies](https://video.blender.org/video-channels/blender_open_movies/videos)。天文影像、封面来自 NASA Goddard / Scientific Visualization Studio 的 [Tour of the Moon](https://svs.gsfc.nasa.gov/4619/) 和 [A Decade of Sun](https://svs.gsfc.nasa.gov/13641/)。部分经典长片条目来自 Internet Archive。公开包使用原创默认封面，在线封面由各站提供。另使用 [Mux HLS 测试流](https://test-streams.mux.dev/) 和 [哔哩哔哩外链播放器](https://player.bilibili.com/)。各作品的授权、音乐及署名以原页面为准。

HLS 采用 hls.js 1.7.5 light，许可证和包信息见 web/vendor。运行 `python3 -B tests/series.py`、`python3 -B tests/check.py`、`node tests/check.cjs`、`node tests/availability.cjs` 和 `node tests/domestic.cjs` 检查筛选、片单和解析器。项目原创代码按 [MIT 许可证](LICENSE) 发布。hls.js 保留其[原始许可声明](web/vendor/LICENSE)。影片、海报、节目介绍及第三方服务依各自来源的授权和播放条件使用。
