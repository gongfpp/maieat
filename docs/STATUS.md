# 当前状态

更新时间 2026-12-15

## 已实现

- 国服和日服曲库、分类、组合筛选、每张谱面的 Checkbox、固定推荐清单、桌面两列与移动单列。
- 清单文字和自定义短标签、拖动和按钮排序、本地保存、JSON 导出。
- 国服和日服各生成一张 PNG。长清单和长评价会扩大画布，保留完整内容和原字号。图片可下载或通过系统面板分享，亦可生成只读链接。
- 落雪、水鱼和通用 JSON、CSV 成绩导入。用户预览并确认精确或待确认的匹配，成绩与推荐评价分别保存。
- 游客或账号发布可撤销的只读分享链接。账号可同步清单和成绩，两个设备同时修改时可选择版本。

## 曲库覆盖

| 区服 | 曲目 | 谱面 | 默认可见 | 默认隐藏 |
|---|---:|---:|---:|---|
| 国服 | 1,421 | 5,887 | 5,619 | 历史收录 185、下架 79、停用 4 |
| 日服 | 1,632 | 6,687 | 6,630 | SEGA 公告确认下架 57 |

日服现行 6,630 张谱面与官网相符，其中 34 张使用官网补录并保留缺失定数。国服历史来自六个落雪版本。两区服历史范围遵循现有可核实来源。

## 运行与维护

- `npm ci` 安装依赖，`npm run build` 构建，`npm start` 启动完整本地服务。
- Python 3.10+ 运行 `python scripts/sync-catalog.py` 下载两区服来源、校验并报告差异。人工审阅后加 `--write` 更新 `public/catalog/`。
- 数据和曲绘来源见[研究记录](../research/DATA-SOURCES.md)，发布和维护命令见[部署方案](../deploy/DEPLOYMENT.md)。

## 验收

Edge 桌面验证了四字标签限制、两区服配色切换和只读分享的访问与撤销。50 张国服谱面及长评价导出为单张 2240 × 11391 PNG，图片完整解码并包含页脚。393px 移动视口无横向溢出。此前已验证导入匹配和跨设备同步的冲突处理。

## 公网发布

- [正式站点](https://maipick.gongfpp.icu/)通过 HTTPS 验收。DNSPod 上的 CNAME 指向 Cloudflare Pages 项目。推荐图、分享页与站点地图使用正式域名。
- EdgeOne 当前部署在生产环境。使用官方限时预览入口已通过手机布局、跨站登录、读取同一清单以及发布分享验收。EdgeOne 生成的分享链接可在 Cloudflare 无登录访问，并可从任一站点撤销。
- MaiPick 生产数据已迁到 Gmail 账号的 Cloudflare D1，原腾讯云数据库已备份，旧 Node 服务已停用。迁域名期间腾讯云 Caddy 为 QQ 旧 Pages 入口做兼容转发。
- [原 Pages 地址](https://maipick-tools.pages.dev/)为已发出的分享链接和旧址浏览器中的游客数据保留访问。

## 腾讯云流量优化

- 两站的边缘网关直接返回游客登录状态。腾讯云公网回源仅处理 `/api/*`，云同步成功响应仅含修订号和更新时间。

## 曲绘静态分发

- 列表、清单、只读分享和 PNG 共用按区服与曲目 ID 查找的本站 WebP，缺图显示占位。已保存的清单和分享无需迁移。
- 本次发布素材覆盖国服 1,421 首和日服 1,632 首，全部 WebP 可完整解码。构建按内容复用相同图片，生成 2,889 个独立静态图片，合计约 76 MB。
- `python scripts/sync-jackets.py` 可跳过已有文件并生成分区服报告。WebP 构建输入、覆盖报告和校验值随发布归档保存。
- 前端构建 `43db5ba` 已发布到 Cloudflare Pages 和 EdgeOne。Edge 实测两区服曲绘、清单、只读链接发布及撤销、PNG 曲绘像素。正式域名的测试流程无第三方请求。EdgeOne 限时入口会附加平台自己的 `unified.js`。
- 正式站已验证游客边缘响应、登录态回源、云端保存成功与冲突。腾讯云直连静态路径返回 404，API 和两个旧自制谱入口均返回 200。

## 落雪成绩、账号与 D1

- 实际落雪 CSV 在隔离的本地 Edge 中通过预览、确认和刷新验收。2,168 条精确，0 条待确认，0 条未匹配。按谱面合并后保存 1,382 个最高达成率，原有清单和评价保留。
- 在 393 像素视口通过了会话检查、注册表单校验、密码显隐、注册、退出、错误密码、重新登录和刷新恢复。
- 初期已用本地 D1 验证现有表结构和关键数据操作。免费运行约束与切换条件见决策记录。
- 前端 `1113c32` 已发布到 Cloudflare Pages 和 EdgeOne，两个入口通过落雪格式样例和注册界面的线上回归。真实 CSV 只在本地测试。

## Cloudflare D1 上线

- Pages 网关、内部 Durable Object 与 D1 已通过本地 HTTP 集成验证，涵盖注册、登录、原会话失效、并发保存、4.6 MB 清单和分享的分块写入、读取及撤销。
- Gmail 账号下已发布 `maipick-gongfpp`、私有 Worker `maipick-api` 和 D1 `maipick`。线上预览验证注册、登录、限流、并发同步以及约 4.6 MB 的清单和分享。
- 生产迁移前保存一致的 SQLite 快照，并把原库的一条账号和一条会话逐字段比对到 D1。迁移时原库没有云端清单或分享记录。Gmail 新站、正式域名与旧 Pages 入口之间的注册、登录、清单同步、分享和撤销已通过生产合成数据回归，测试数据已清理。
- `maipick.gongfpp.icu` 继续使用旧 Pages 项目，为历史链接提供访问。
- 免费容量估算及发布顺序见[部署和维护](../deploy/DEPLOYMENT.md)。

## maieat 改版

- 首页、分享页、账号界面、浏览器标题和导出图使用 maieat 品牌，标语为「maimai今天吃什么」。构建恢复了 3,053 个区服曲绘输入。
- 品牌改版已发到现有 Cloudflare Pages 和 EdgeOne。生产回归通过注册、登录、D1 同步、曲绘加载和跨入口分享及撤销，测试账号已清理。
- 正式域名已切到 `maieat.gongfpp.icu`。DNSPod CNAME、Cloudflare Pages 绑定和证书均已生效。HTTP 跳转 HTTPS，公网首页返回 200。
- Cloudflare Pages 和 EdgeOne 的 canonical、站点地图、分享页入口和推荐图均使用新域名。已验证正式站注册、登录、D1 同步、新域名分享发布和撤销，以及旧入口跨域读取。同版本渲染并解码的国服、日服 PNG 都显示新域名。

## 英文跨区查曲试点

- 前端 `35bbd36` 已发到 Cloudflare Pages 和 EdgeOne。正式站 11 个英文 HTML 页面、CSS、搜索脚本、主站首页、游客会话和包含 12 个 URL 的站点地图均通过 HTTP 检查。浏览器验证了日文歌名、艺术家搜索、无匹配提示，以及 EdgeOne 从主站到查曲入口和单曲页的导航。
- 核对十首、四个地区共 40 项。美国的 INTERNET YAMERO 和 Ghost Rule，以及千本桜在国际服和美服的来源有冲突，页面列出来源并标记未确认。
- Search Console 已验证正式域名并接收 `/sitemap.xml` 的提交。Google 实时测试确认英文入口可编入索引；首次站点地图读取报告仍显示无法抓取。公网 XML 返回 200 且包含 12 个有效地址。手动索引请求返回错误，效果报告正在处理，暂无实际查询可用。[站点地图报告](https://search.google.com/u/1/search-console/sitemaps?resource_id=https%3A%2F%2Fmaieat.gongfpp.icu%2F) · [效果报告](https://search.google.com/u/1/search-console/performance/search-analytics?resource_id=https%3A%2F%2Fmaieat.gongfpp.icu%2F)
- 12 月 2 日 23:24，Google 实时网址检查也成功抓取了 `/sitemap.xml`。随后重新提交并收到回执，站点地图报告当时仍显示上次处理失败和 0 个已发现页面。效果报告仍在处理，首次实际查询待 Google 返回。
- 哥飞工具箱核实 15 个现有功能相关的美国英语词。2026 年 10 月口径仅 `maimai dx rating calculator` 返回月均 / 10 月各 10；其余未返回。`maimai easy 13+`、`maimai easy 13` 的 KD 为 19.8、23.0，首位均为 Reddit。`maimai tier list maker` 的 KD 为 43.0，前三席均为 TierMaker。

## 首页 SEO

- `65d959e` 已部署至 Cloudflare Pages 和 EdgeOne。首页的原始 HTML 含描述性标题、单个 H1 和可读简介。正式域名及 Gmail Pages 入口的不存在页面和缺失资产实测返回 HTTP 404。
- 发布前在旧域名生成的游客分享在四个入口仍可打开，测试完成后已撤销。原游客存储键和清单读写通过回归。11 个英文查曲页面和单页规范地址逐一核对，发布前后页面内容一致。
- Gmail Pages 首页的 canonical 指向正式域名。QQ 旧 Pages 的首页仍用旧 canonical，当前 Cloudflare 授权无该项目编辑权。Windows 浏览器连接未能确认哥飞工具箱网址，未取得此次页面体检评分。

## 2026-12-03 首页短文案和复测

- `a6587e5` 已部署到 Cloudflare Pages 和 EdgeOne。正式站和镜像已核对首页显示文案与 HTML 摘要。
- 哥飞 On Page SEO 对正式首页实测 35/100（F）。封顶前为 76，工具按原始 HTML 计 35 词并触发 35 分封顶。技术与抓取 17/17，主关键词「吃分清单」聚焦度 100%。静态内链、分享卡片和结构化数据仍有补充空间。

## 2026-12-03 静态指南与分享卡片上线

- `f18a42d` 已发布到 Cloudflare Pages 和 EdgeOne。首页保留短句，原始 HTML 提供跨区查曲、13+ 选谱和落雪导入三个入口。两篇指南已加入站点地图，共 14 个网址。
- 13+ 指南按国服快照列出 4 张现行谱面。构建产物通过直达谱面和落雪导入的交互验证，合成 CSV 测试保留最高分及原游客清单。
- 已核对公开 JPEG、Open Graph 和 X 卡片元数据、旧分享兼容，以及 11 个英文页面发布前后完全一致。
- 哥飞复测首页的内链为 3 条，内链项 7/7，分享与结构化数据项 7/10。封顶前从 76 升到 83，原始 HTML 52 词使总分仍为 35。

## 2026-12-03 全服查曲与三语站点

- 新增 `public/catalog/global.json`，合并国服、日服、国际服和美服，共 1,819 首。数据来自 DXRating（2026-11-27）、SaltMeta 和现有国服/日服快照；保留曲目别名、四区谱面、定数、版本与下架记录。
- 新增三语静态查曲页：`/song-check/`、`/en/song-check/`、`/ja/song-check/`。支持中英日曲名、曲师和社区别名混搜，按区服和游玩状态筛选，分页展示曲绘、别名、四区状态、下架日期和谱面表。下架日期未知时显示「未记录」。
- 主站新增 `/en/`、`/ja/` 入口，界面、账号、成绩导入、分享、推荐图和只读分享页均使用对应语言；语言切换写入 `hreflang` 和 `og:locale`。分享链接在非中文界面追加 `?lang=en` 或 `?lang=ja`。
- 指南扩展为三语 6 页：`/guides/13-plus/`、`/guides/lxns-import/` 及 `/en/`、`/ja/` 对应页。
- 每个入口补齐 canonical、三语 `hreflang`、Open Graph、JSON-LD 与关键词；站点地图从 14 个网址增至 22 个（3 个首页、3 个查曲页、10 个旧英文单曲页、6 个指南页）。
- `npm run build` 通过（约 3.2 秒）。浏览器已核对中英日查曲入口与搜索、英日主站、英文账号/导入/推荐图面板、英日指南和英文只读分享页；移动端沿用现有响应式样式，本次未单独在 393px 视口复测。
- 已发布到 Cloudflare Pages 生产环境（`maieat.gongfpp.icu`，2026-12-03）。正式域名复测：`/`、`/en/`、`/ja/`、`/song-check/`、`/en/song-check/`、`/ja/guides/13-plus/` 均返回 200；`/en/` 标题为「Build your maimai DX score-farming list」，`/ja/` 标题为「maimai DX 譜面推薦とスコア稼ぎリスト作成」，查曲页显示 1,818 首，站点地图 22 个 URL 且无重复。EdgeOne 镜像尚未发布。

已知数据边界：1,819 首中有 136 首只有历史记录、没有当前区服谱面；国服下架记录多来自落雪历史快照，具体下架日期为空的记录显示「未记录」；日服 15 条有明确公告日期。alias 来自 DXRating 社区数据，已在界面去重并过滤区服缩写。

## 2026-12-03 中文首页搜索摘要

- `87af2fa` 已发布至 Cloudflare Pages 正式站。已核对首页原始 HTML 和 React 渲染均显示「制作你的吃分清单，并分享给朋友 ~」，独立的中文搜索摘要位于 `meta description`。两篇中文指南均可访问。
- 修正 sitemap 和 robots 的换行。线上站点地图通过 XML 解析，包含 22 个地址。

## 2026-12-03 首页搜索摘要复测

- 查曲详情页版本一度覆盖了已上线的首页短句和摘要。以该生产版本合入首页改动后重新发布，恢复短句与独立摘要并保留查曲详情。正式站站点地图仍有 42 个网址。
- 哥飞以相同关键词复测首页，摘要由 34 增至 65 折算字符，摘要项仍为 3/5。首页封顶前 86，最终 35，原始 HTML 正文 49 词。13+ 指南和落雪成绩导入指南首次有记录的总分均为 75，封顶前分别为 94 和 92。

## 2026-12-03 全服查曲复验

- `7284df1` 已发布到正式 Cloudflare Pages 和 EdgeOne。公开站点地图的 42 个地址均验证语言、canonical、三语互链与 HTTP 200。robots.txt 和 XML 已恢复真实换行，游客会话接口通过检查。
- 10 首试点歌已有中英日共 30 个单曲页，保留原英文地址。查曲结果显示已确认的下架日期、来源链接和区服资料冲突。正式站验证中文入口、拔大蒜，EdgeOne 验证日文原名命中以及切换日文后保留查询。本轮单独验收未覆盖实体手机。
- 已将修正后的站点地图重新提交给 Search Console。效果页仍显示数据处理中，暂无实际查询。
- 全球快照有 1,819 条记录，1,818 条有可显示曲名。当前快照含 DXRating 的社区别名与读音、SaltMeta aliases、落雪国服别名和编辑补录；原十首另有人工核对别名。快照中 1,432 条记录有别名，5,229 条曲目—别名关系；采用大小写、空白和标点归一化比较，148 个别名形式关联多首或多条变体记录。

## 2026-12-03 推荐清单与成绩同步

- 导入侧栏直接打开落雪成绩导入指南，并显示当前区服已导入的谱面数和同步状态。清单支持鼠标及触屏拖动整张卡片，推荐理由标明选填。自定义标签先加入本地标签池，点亮后才附到谱面。
- D1 只读核查发现目标账号的当前清单存在，成绩为零。已检查的旧迁移副本未找到该账号。现有 CSV 只在本地验证，匹配并合并为 1,382 张不同谱面。
- 浏览器通过桌面拖动、手机触屏拖动、减少动态效果、标签选中/取消和日文导入指南检查。
- `066c736` 已发布到 Cloudflare Pages 正式站和 EdgeOne。正式站通过测试账号的 CSV 导入、第二个浏览器读取成绩、两设备清单冲突后合并成绩和测试账号清理。原始 HTML 核对首页短句和摘要，站点地图仍有 42 个网址。通过 EdgeOne 控制台的限时预览核对新导入侧栏。

## 2026-12-03 整卡勾选、主题歌单和首页静态内容

- 曲库支持点标题、曲绘或卡片空白区来切换单张谱面，保留独立复选框。主题歌单入口打开精确过滤的曲库，用户可以沿用原清单继续勾选。
- 13+ 指南补写选谱流程和社区分析，仍保留四张原选谱。两份主题歌单各四张国服 13+ 紫谱，每张解释练习重点并链接 B 站参考。
- 首页首屏继续保留用户指定短句，在结果区下方补三个可见说明卡片。新歌单与三语版本进入站点地图，共 48 个网址。
- 构建 `9fc6745` 已发布到 Cloudflare Pages 正式站和 EdgeOne。正式站通过桌面整卡、独立复选框、键盘与模拟手机触屏验收。两份歌单的整份与单谱面入口、三语页面、全服查曲、站点地图和真实 404 均通过，EdgeOne 预览验证了歌单入口。
- 哥飞用关键词「吃分清单」复测正式首页，总分 75/100，封顶前 90。工具读取 304 词，摘要 5/5，主题聚焦 100%，技术与抓取 17/17。75 分由少于 600 词的规则封顶。

## 2026-12-04 双域名 Pages 部署

- 构建 `bf27629` 已部署到 Cloudflare Pages 和 EdgeOne Pages。以同一份产物打包，已核对两个平台的主 JS 内容与站点地图一致。
- 通过 Cloudflare Pages 源站与 EdgeOne 限时预览做跨平台回归，成功注册、登录、保存和读取同一份推荐清单与成绩、跨平台访问分享和撤销。测试账号已清理。
- 创建了 Cloudflare Pages 的 `maieat.gongfpp.com` 绑定，等待域名账户添加 CNAME。EdgeOne 已创建 `maieat.gongfpp.icu` 绑定，免费证书使用 DNS 委派验证。现有 ICU 网站解析保留在 Cloudflare，待 DNSPod 身份验证及 EdgeOne 证书签发后切换。
- EdgeOne 随后通过当前 Cloudflare 站点上的临时文件完成域名验证，免费证书已部署。以 ICU 域名直连 EdgeOne 节点，证书校验通过，首页返回 200 并显示已发布歌单。EdgeOne 的一键 DNS 切换仍要求腾讯云身份验证，尚未改动线上 ICU 解析。当前 Wrangler 会话仍无法列出 COM 的 DNS 区域。
- 两个正式域名已可公网访问。DNSPod 将 `maieat.gongfpp.icu` 指向 EdgeOne Pages，已启用 HTTP 301。Cloudflare 免费区域将 `maieat.gongfpp.com` 指向现有 Pages 项目，Pages 已确认 DNS，公网验证 HTTP 301 与有效 HTTPS。使用正式域名核对同一份前端、主题歌单和站点地图。合成账号验证跨域注册、登录、清单与成绩读写、分享访问与撤销，测试账号已清理。

## 2026-12-04 推荐歌单扩充

- 13+ 吃分、星星B、喝完魔爪和「有特点的雷谱」各有 20 首。新歌单包括转生苹果、像笨蛋一样、南十字白谱和室内系 trackmaker。每张卡有本站曲绘、谱面信息、推荐理由和参考入口。
- 四份歌单的中、英、日页面静态生成。打开整份歌单按编辑顺序筛选；打开单首以曲目 ID、谱面类型和难度定位。三语歌单和首页入口加入正式包，站点地图共 51 个网址。
- 构建 `86a79a0` 已在 Cloudflare Pages 与 EdgeOne Pages 发布。两个正式域名均逐页核对 12 个歌单语言版本、73 个静态曲绘、相同的主页 JS 和 51 个站点地图地址。浏览器检查包含手机单列布局、南十字白谱单首定位、整份歌单的 20 首顺序以及勾选操作。

## 2026-12-04 推荐清单与导入操作调整

- 清单顶部管理自定义标签，下方逐谱面选择。选中标签用边框与勾号高亮，推荐图的标签改为纯文字，水印使用 maieat.gongfpp.com。
- 推荐图用系统分享、剪贴板或下载交付 PNG，只读清单链接仍在分享清单面板。成绩导入把确认移到预览右侧，编辑成绩或更换来源后需要重新预览。
- 四份三语歌单采用曲绘封面区、顶部切换和独立的难度、定数及操作排布，原选谱与访问地址继续有效。本地浏览器在 393px 宽度验证单列歌单和并排导入按钮，用 36 条合成成绩核对预览、确认和重复记录合并。
- 构建 `e49534d` 已发布到 Cloudflare Pages 和 EdgeOne Pages。两个正式域名经核对均提供同一份前端、12 个新版歌单页面和 73 张静态曲绘。首页短句、51 个站点地图地址、英文查曲、游客会话查询和真实 404 均通过。


## 2026-12-07 规范域名与 PVUV 上线

- 构建 `feat/maieat-com-pvuv` 已部署到 Cloudflare Pages（`b4c1c99f.maipick-gongfpp.pages.dev`）和 EdgeOne Pages（部署 `dpvjq5fwtk6e`）。两个正式域名均返回 200，canonical、站点地图和 robots 使用 `.com`，页面内 PVUV 站点 ID 为 `QUBi3FTS`。
- PVUV 实测收到 1 位访客、1 次浏览，来源为 Direct，在线状态正常；Cloudflare Web Analytics 仍由 `.com` 的 Cloudflare 边缘自动注入。`.icu` 页面也带同一 PVUV 脚本，规范地址仍指向 `.com`。
- 已核对 Worker 的 `SHARE_ORIGIN` 为 `https://maieat.gongfpp.com`，D1 仍为 `maipick`（`af002693-abf7-444b-b7cc-a1b5da081715`）。EdgeOne 的同源 API 继续转发到 Cloudflare Pages。
- GSC 的 `.icu` 属性仍显示 sitemap 无法抓取、0 个已发现网址；`.com` 属性未添加。下次在 GSC 添加 `.com` 的网域或网址前缀资源后，提交 `https://maieat.gongfpp.com/sitemap.xml` 并请求首页编入索引。
- `www.maieat.gongfpp.com` 已通过 Workers 自定义域 `maieat-www-redirect` 提供 301 跳转到 apex；证书 SAN 覆盖 `www`，`curl -L` 最终 200。Bing Webmaster 仍需 Microsoft/Google 登录后验证并提交 sitemap。

## 2026-12-07 SEO 补全与 GSC

- GSC 已添加 `https://maieat.gongfpp.com/` URL-prefix 资源，HTML 文件验证通过；`sitemap.xml` 提交成功，已发现 51 个网页，上次读取时间 2026-12-07。
- commit `b277cea` 补齐 `/song-check/` 三语索引 x-default、15 篇指南 Article/BreadcrumbList/ItemList 与 HowTo/FAQPage JSON-LD、静态曲绘与品牌图 alt、单曲页描述压缩到 155 字符内，并为 sitemap 增加 lastmod。`npm run build` 的严格类型检查通过。
- 生产构建 `d0cc4354.maipick-gongfpp.pages.dev` 已部署到 `maieat.gongfpp.com`：51 条 sitemap URL 均带 `2026-12-07` lastmod，指南三语页面 JSON-LD 可解析，首页/指南/song-check 空 alt 为 0。
- 已启用 IndexNow，key `ce3d171bfbad541850521dc4e344a499`，通过 `api.indexnow.org` 提交 51 条 URL，返回 202。
- `www.maieat.gongfpp.com` 已通过 Workers 自定义域 `maieat-www-redirect` 提供 301 跳转到 apex；证书 SAN 覆盖 `www`，`curl -L` 最终 200。Bing Webmaster 仍需 Microsoft/Google 登录后验证并提交 sitemap。

## 2026-12-08 GitHub 公开版本打包

- 公开版本使用当前完整源码与曲库，随 Git 保存 1,421 张国服曲绘和 1,632 张日服曲绘。首次发布保留站点当前版本的代码和文档。本地成绩 CSV、私人参考图及登录配置排除在公开包外。

## 2026-12-09 首屏工具定位优化、成品示例、账号/导入说明与反馈入口

- 品牌标语更新为「maimai 吃分图制作，告诉朋友今天吃什么」（同步更新三语静态页面、`index.html`、`vite.config.ts` 与社交卡片元数据）；中/英/日首页主标题与副标题调整为“勾选谱面 → 写理由与标签 → 导出 PNG 推荐长图 / 只读分享”的工具导向表述。
- 首屏新增三步工作流引导条与「看成品示例」弹窗（复用 `createPoster` 实时渲染样例 PNG），并将 4 个参考歌单外链前缀明确为「选谱灵感参考：」。
- 曲库结果栏增加勾选提示，卡片选中时显示「已加入」标记；底部固定栏空态增加引导文案，并提供「编辑清单」与「生成推荐图」直达按钮。
- 「账号与同步」「导入成绩」面板顶部新增用途与隐私范围说明卡片（`.panel-callout`），页首按钮补充 `title` 提示。
- 新增右下角轻量浮动「反馈」按钮及意见反馈弹窗（支持复制格式化反馈文本或带预填信息跳转 GitHub Issue）。
- 本地 `npm run build`（`tsc --noEmit && vite build`）通过，生成 51 个 sitemap URL 及中/英/日首页；浏览器实测 1440×900 桌面端与 393×852 移动端均无横向溢出与元素遮挡，并修复了移动端窄屏下曲库分类下拉框被挤压的问题。
- 已合并至 `main`（commit `e4e06f2`）并推送至 GitHub（保持公开仓库）；构建发布到 Cloudflare Pages `maipick-gongfpp`（`https://bb5980cd.maipick-gongfpp.pages.dev`）。线上核对 `https://maieat.gongfpp.com` `/`、`/en/`、`/ja/` 均返回 200 且显示最新标语与标题，`/api/account` 返回 200 `{"account":null}`，`/catalog/cn.json` 返回 200，`sitemap.xml` 包含 51 条 URL，不存在路径返回 404。

## 2026-12-10 曲库排序、个人成绩排序、自定义推荐图标题、1PC 外链与 SEO 优化

- 曲库结果栏新增排序下拉控件（支持等级/定数高低、版本从新到旧、曲名 A→Z 及歌单顺序）；导入落雪/水鱼/通用成绩后，自动解锁「个人成绩（达成率）从高到低」与「从低到高」（有成绩谱面排在未录入谱面之前）。
- 推荐图海报顶部标题支持在导出面板自定义（含「恢复默认」按钮与本地持久化）；未自定义时，未登录默认为「推荐你吃这些歌！」，登录后自动默认为「{账号名} 推荐你吃这些歌！」。
- 在左侧边栏「姊妹项目」与底部资源卡片加入指向 `https://1pc.gongfpp.com/`（1PC · 舞萌 DX 模拟出勤抽卡与 B50 图鉴）的外链。
- 面向哥飞 On-Page SEO 体检规则（600 词封顶阈值与结构化数据），为三语首页补充「常见问题与使用说明」静态 HTML 内容及 `FAQPage` + `WebApplication` JSON-LD 复合结构；`dist/index.html`、`dist/en/index.html`、`dist/ja/index.html` 原始文本分别达到 1,071 / 736 / 1,330 词级字符量。
- 停止继续维护与使用 `.icu` 入口，清理 `deploy/cloudflare/pages.js` 中冗余 `.icu` 允许来源，并更新 `deploy/DEPLOYMENT.md` 说明以 `maieat.gongfpp.com` 为唯一生产域名。
- 已合并至 `main`（commit `cc0c0a0`）并推送至 GitHub；已发布至 Cloudflare Pages `maipick-gongfpp`（`https://c2f70db1.maipick-gongfpp.pages.dev`）。线上核对 `https://maieat.gongfpp.com` `/`、`/en/`、`/ja/` 均返回 200 并包含 `1pc.gongfpp.com` 外链、FAQ 内容与 `['WebApplication', 'FAQPage']` JSON-LD，`/api/account` 返回 200 `{"account":null}`，`sitemap.xml` 包含 51 条 URL，不存在路径返回 404。

## 2026-12-10 推荐图视觉升级、Rating 排序、清单置顶置底与 QQ 反馈群

- 新增 `src/rating.ts` 计算单曲达成率评级、个人 Rating（整数缩放向下取整）及定数对应的「鸟+（100.5%）/ 鸟（100.0%）」目标 Rating。
- 升级 `src/poster.ts` 推荐图卡片视觉：按难度等级展示官方色系（左色条、边框、难度徽标与定数角标），用清凉/暖黄底色分区区分「定数目标 Rating 与个人成绩条」及「推荐理由与标签区」，默认携带个人达成率与 Rating（可在推荐图面板勾选隐藏），并在导出面板新增独立「复制图片」按钮。
- 推荐清单编辑面板将单步「上移 / 下移」改为「置顶 / 置底」；曲库排序新增「个人 Rating 分从高到低」，未导入成绩且未登录时将 Rating 与达成率排序选项保留并置灰标注「（需要登录）」。
- 意见反馈弹窗与左侧栏新增 QQ 反馈群 `669444112` 及一键复制群号按钮。
- 核对 Cloudflare D1 生产库 `maipick`（`af002693-abf7-444b-b7cc-a1b5da081715`）当前容量约 `102 kB`（免费版上限 500 MB）。
- 本地 `npm run build` 与浏览器实测通过（含未登录置灰状态、导入 3 条成绩按 Rating 与达成率排序差异、置顶/置底、推荐图视觉与复制、QQ 群复制及 393×852 移动端无溢出）。
- 已合并至 `main`（commit `d21efff`）并推送至 GitHub；已发布至 Cloudflare Pages `maipick-gongfpp`（`https://07c7a081.maipick-gongfpp.pages.dev`）。线上核对 `https://maieat.gongfpp.com` `/`、`/en/`、`/ja/` 均返回 200 且加载最新包 `/assets/index-itUYoUFq.js`（含 QQ 群号 `669444112`），`/api/account` 返回 200 `{"account":null}`，`sitemap.xml` 包含 51 条 URL，不存在路径返回 404。

## 2026-12-10 游客零 `/api/account` 探测优化

- 在 `deploy/cloudflare/api.mjs`、`deploy/cloudflare/pages.js` 与 `server/main.mjs` 中新增非 HttpOnly 的轻量登录标记 Cookie `mp_signed_in=1`（注册/登录写入，退出/注销清除，过期时自动清除）。
- 在 `src/useCloudCollection.ts` 中加入本地会话标志（`maipick.session.v1`）与 `shouldProbeSession()`：游客无 `mp_signed_in=1`（且无遗留书签）时，页面加载直接跳过 `GET /api/account` 探测，将纯游客首页动态请求降至 `0`。
- 本地 Node SQLite 服务实测：`curl` 校验注册写入双 Cookie、退出清除双 Cookie、失效 `mp_signed_in=1` 自动清理；浏览器实测纯游客加载和退出登录后刷新均发出 `0` 次 `/api/account` 请求，登录后刷新可正常恢复会话。
- 已合入 `main`（`dcae418`）并部署至 Cloudflare Worker `maipick-api`（Version ID: `5f4e5192-dd74-4118-9d3c-7b77cd0ccd6b`）与 Pages `maipick-gongfpp`（`https://69f6706a.maipick-gongfpp.pages.dev`）；线上 `https://maieat.gongfpp.com/` 实测首页 `HTTP 200`、静态资源含 `mp_signed_in`、`GET /api/account` 返回 `{"account":null}` 且携带失效 `mp_signed_in=1` 时自动下发 `Max-Age=0` 清除。

## 2026-12-11 推荐图方案 B 曲绘沉浸暗色风、SSS+/SSS 与可选按等级分组

- 在 `src/collection.ts` 的 `toggleChart` 中移除 `!manualOrder` 自动排序，新建与追加清单默认严格保持用户勾选顺序。
- 重构 `src/poster.ts` 为「方案 B · 曲绘沉浸暗色海报风」：新增顶部定数/个人最高 Rt 与均分统计条、每张卡片 128×128 离屏预模糊曲绘底纹、暗色难度霓虹色条与半透明评语玻璃框，并采用瀑布流自适应行高消灭空白留白；全语言推荐图目标分由「鸟+ / 鸟」改为 `SSS+ / SSS`。
- 在 `src/PosterPanel.tsx`、`src/styles.css` 与 `src/locales.ts` 中新增可选「按等级分组」复选框（默认关闭，开启后按等级降序展示色带分组头并在组内自动撑满列宽），并同步更新 FAQ 中的 `SSS+/SSS` 文案。
- `npm run build` 通过；本地 `http://127.0.0.1:8792/` 浏览器实测确认成品示例弹窗正常、5 首混合等级（Lv.11 → Lv.14 → Lv.13+）严格按勾选顺序进入「编辑清单」、默认关闭「按等级分组」与开启「按等级分组」分别导出 `964×595` 与 `964×859` PNG，人工检视两张导出的原图均排版饱满且无跨分带伪影。
- 已合入 `main`（`200ac85`）并推送至 GitHub；已部署至 Cloudflare Pages `maipick-gongfpp`（`https://eab9268f.maipick-gongfpp.pages.dev`）。线上 `https://maieat.gongfpp.com/` 实测 `/`、`/en/`、`/ja/` 均返回 `HTTP 200`，线上静态包 `/assets/index-K9QdB6ZY.js` 已含 `按等级分组`、`groupByLevel`、`SSS+ ` 且已无 `鸟+`，`/api/account` 返回 `HTTP 200` `{"account":null}`。

## 2026-12-12 清单归属与多标签页同步

- 修复标签页换号后写入其他账号、游客多页互相覆盖、退出后新建游客清单在注册时丢失。同步校验覆盖本地 SQLite 和 Cloudflare 入口。
- 本地构建后运行 `npm test`。Windows 默认使用 Edge，其他平台先运行 `npx playwright install --with-deps chromium --only-shell`。测试启动隔离的 SQLite 和浏览器，不连接线上服务。
- 本地 Edge 已通过双页并发勾选、编辑后刷新、退出换号、相同版本号跨账号拒写、旧客户端拒写、版本冲突和游客合并。

## 2026-12-12 成绩展示、导入与同步

- 本地 Edge 验证导入重复记录、最高成绩比较、三类计数、曲库与 PNG 绘制的 99.9999% / 100.4999% / 100.5000% 展示。只读分享保留评价、不含成绩，撤销后返回 404。
- 本地 SQLite 通过国服与日服全部 12,574 个谱面键的模拟成绩同步，50,001 条请求返回 413 且原有版本不变。
- 升级验证通过。旧版游客评价迁移后仍保留，账号仅剩书签而缺少本地清单时恢复云端版本。本地生产构建和 5 项回归测试全部通过。

## 2026-12-12 曲库界面和编辑体验

- 本地正式构建通过，7 项回归测试通过，含游客与账号同步、导入及分享、手机勾选与撤销、翻页定位、预览刷新、缩放和偏好恢复。保留 Vite 主包较大的提示。
- Edge 中文版 390 × 844 首张谱面从 y=945 提前至 y=463，完整可见数从 0 到 3。1440 × 900 从 y=593 提前至 y=482，完整可见数从 4 到 6。手机勾选后下一张卡片位置不变。
- 检查中英日布局，覆盖 320 至 1440 px。模拟触控验证拖放导入、清单拖动和双指缩放，尚未在 iOS 和 Android 真机验收。基线为 c087049，改版保留在本地任务分支，尚未推送。

## 2026-12-13 体验验收与 P0/P1/P2 全面修复

- 基线 `7030a45` 已发布至 `maieat.gongfpp.com` 并通过 GitHub Actions 7/7 自动化回归测试。
- 针对实测验收暴露的问题完成第二轮全量修复：
  - **P0 数据安全**：`parseCollectionBackup` 对齐 `server/validation.mjs` 实施严格字段与 `key` 校验，拒绝非法 JSON 备份写入并清晰展示新增/重复/冲突/无效统计；将曲库与编辑抽屉的移除与撤销统一到 `App.tsx` 的 `removedStack`，消除跨面板恢复缺口。
  - **P1 交互与移动端**：在 `src/collection.ts`、`App.tsx` 与 `CollectionDrawer.tsx` 数据层强制执行 `MAX_TAGS = 4`（撤销删除标签触及上限时保持 4 标签并提示）；修复 `PosterViewer` 的「阅读」模式对齐至首张完整卡片左上角；语言切换完整保留 `type=utage`/`utage2p` 与当前 `page`；压缩 320×568、667×375 横屏及英文 390×844 首屏高度并防止中文「吃分」断词。
  - **P2 视觉与测试**：修复推荐图英文按词换行及英文单数 `1 chart`；弱化抽屉底部 JSON 备份按钮层级并将移动端拖拽手柄加宽至 `36px`；在 `tests/collection.test.mjs` 新增 4 项自动化回归测试（共 11 项），随 GitHub Actions 自动执行。

## 2026-12-14 二轮验收整改与发布疏通

- 针对提交 `8d8ad71` 在 GitHub Actions 运行 `49326054004` 中暴露的 2 项测试失败及二轮实测清单，完成全部 10 项整改：
  - **P0 发布阻塞**：对齐 `src/collection.ts` 无效 JSON 备份报错文案至 `src/locales.ts` 既有的三语翻译键（含「已拒绝导入」），消除 EN/JA 界面中文泄漏并修复第 8 项测试；将第 10 项测试标签调整为合法 4 字标签「测试标签」，疏通 GitHub Actions 与 Cloudflare Pages 自动部署。
  - **P1 顺序、阅读缩放与移动端适配**：在 `src/App.tsx` 引入原始顺序快照 `orderSnapshotRef`，修复连续移除两张谱面后同序重新勾选导致的顺序互换；重写 `PosterViewer.tsx` 单列阅读模式缩放，消除 1 首与 5 首推荐图右侧裁切；修复 `320px`/`360px` `.playlist-strip` 导致的 `2px` 横向溢出、`844×390` 横屏筛选未折叠、英文 `667×375` 样式优先级覆盖及英文 `320×568` 首屏垂直预算，使中英日各视口首屏均完整可见至少 1 张谱面卡片。
  - **P2 交互与回归**：为 JSON 备份导入新增合并前预览卡片（展示新增、重复、冲突、无效与成绩统计并提供「确认合并 / 取消」）；在 `tests/collection.test.mjs` 新增第 12 项回归测试覆盖连续移除同序重选与备份合并预览流程。

## 2026-12-15 备份与移动端复验

- 修复备份预览在移除、重选及跨标签页编辑后失准，合并完成提示补充成绩数量，导入后清除对应的旧撤销项。
- 修复长清单导入后预览留在屏幕外、长文件名撑开清单、390px 首页「吃分」断行及 568×320 横屏首卡遮挡。
- 新增长文件名、跨标签页预览与取消、三语小横屏回归。正式站版本以 GitHub Actions 发布结果和域名实际返回的构建资源为准。
- 本地构建与 14 项测试通过，16 组尺寸 × 三语首页未发现横向溢出。针对旧任务安装构建阶段超过 12 分钟未结束的问题，拆分发布前的检查步骤并限制运行时间。
- 运行 49336248783 与 49339165005 均在第 11 项把界面更新误当作已落盘，选中 3 首却读到 2 首。改为等待写锁后分别校验 3、1、3 首及原顺序，本地 14 项通过。
- 运行 49339647737 在远端通过 14 项测试，但上传命令返回成功后正式站仍曾提供旧脚本。增加发布后版本检查，已用本地响应模拟验证通过、单语旧版、样式不一致与脚本 404 四种情况。
