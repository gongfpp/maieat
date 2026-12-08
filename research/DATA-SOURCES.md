# 曲库与查分器数据源调研

调研日期：2026-12-01。所有动态数据源在正式同步前需重新校验。

## 1. 国服曲库：落雪咖啡屋（LXNS）
官方开发文档：
- API 文档：https://maimai.lxns.net/docs/api/maimai
- 开发者入驻：https://maimai.lxns.net/docs/developer-guide
- 查分器帮助：https://maimai.lxns.net/docs

公开曲目接口：
`GET https://maimai.lxns.net/api/v0/maimai/song/list`
可选参数：`version`、`notes`。返回 songs、genres、versions。
Song 字段包括 id、title、artist、genre、bpm、version、release_date、difficulties.standard、difficulties.dx；谱面字段包含 difficulty、level、level_value、note_designer、version、release_date；notes=true 可请求物量。
- 2026-12-01 从家里 PC 实测：接口成功，返回 1360 首曲目、7 个分类、20 个版本。
- 国服快照以该接口和公开别名接口为准。2026-12-01 校验到 5,623 张现行来源谱面，含 49 张单人宴会场、16 张双人宴会场和 4 张标记为停用的谱面。从六份历史版本再增加 264 张谱面，其中 79 张带停用证据，185 张仅在历史档案中收录。保留原版号并按对应主版本显示与筛选。
- API 文档明确说明宴会场曲目 ID 有特殊规则；不能只依赖曲名或普通 ID 处理。

成绩导入：
- LXNS 提供 OAuth/API；开发者指南建议优先 OAuth。
- 公共资源无需令牌；个人成绩 API 需要相应授权。
- 开发者 API 有 IP 速率限制：每秒最多 5 次，突发最多 20 次；遇到 429 退避重试。
- LXNS MCP 文档列出查询曲目、读取个人成绩等工具，但 MCP 面向 AI 客户端，MaiPick 网站应优先使用 OAuth/API，不应把 MCP 当网站接口。
- LXNS MCP 目前标注为测试功能；访问令牌 15 分钟，刷新令牌 30 天。
- 不要使用已废弃的 Developer-Token；Diving-Fish API 文档标明相关旧端点将在 2027-01-01 停止服务。

## 2. 国服候选：Diving-Fish 查分器
文档：https://maimai.diving-fish.com/manual/docs/developer/zh-api-document/
公开曲库接口：`GET https://www.diving-fish.com/api/maimaidxprober/music_data`
- 2026-12-01 从家里 PC 实测成功，返回 1421 条歌曲记录。
- 数据含 id、title、type（SD/DX）、ds、level、cids、charts、basic_info（artist、genre、bpm、from、is_new 等）。
- 官方 API 文档说明该接口返回其数据库“完整的现行版本下”歌曲数据，因此不能单独满足 all+ 历史下架曲目要求。
- 接口对曲绘/历史谱面/区服的支持需进一步验证。
- 成绩访问的新接入方式是水鱼账号 OAuth；Developer-Token 已停止签发并计划 2027-01-01 停止服务。不要新接入旧 Token。
- 旧接口和 OAuth 文档可从上方文档页面导航。

## 3. 日服曲库
官方入口：
- https://maimai.sega.jp/song/maimai/ （日本版）
- 官方国际版：https://maimai.sega.com/song/

日本官方曲库页的脚本直接读取 [maimai_songs.json](https://maimai.sega.jp/data/maimai_songs.json)。2026-12-01 实测返回 1,617 条曲目记录，含 6,630 张现行谱面。数据含曲名、艺术家、曲绘文件名、分类、版本、显示等级和宴会场标志，无定数或游戏曲目 ID。
国际版官网页面说明其歌曲列表可能不是最新；检索到的页面更新时间存在较旧的情况，因此不能将其作为唯一实时数据源。

日本下架证据采用 SEGA 公告。当前从 [公告记录](../data/jp-removals.json) 的五份来源保留 57 张谱面。

## 4. 定数、谱师与物量
- CRITLOG 关于页：https://critlog.me/en/maimai/about
- CRITLOG 说明其国际版曲库来源为 SEGA 国际版官网；定数和谱师来自社区维护的 zetaraku；物量来自 LXNS，缺失时回退 zetaraku；数据每日汇总。
- CRITLOG 数据明确标注为 International 版本，不能无差别覆盖国服/日服定数。
- 2026-12-01 检索结果显示 CRITLOG 曲库页面约 1566 张谱面、定数数据更新至 2026-11-30；该数字为第三方页面实时显示值，不代表所有区服。
- 候选社区来源：https://arcade-songs.zetaraku.dev/

## 5. 数据策略建议
- 分别建立 `cn`、`jp` 两套来源适配器和快照。
- 主数据按区服 + 曲目 ID + 谱面类型 + 难度索引关联。
- 显示等级（如 13+）和定数（如 13.7）分字段存储。
- 保留来源、抓取时间、原始数据版本和下架状态。
- 交叉来源只用于校验和补充，不自动覆盖权威来源。
- 先做差异报告：新增、删除、定数变化、等级变化、曲绘缺失、ID 冲突。
- 人工审核后更新仓库数据文件。

## 6. 当前未解决
- 日服现行数据滞后及国服、日服历史下架曲目的覆盖。
- 国服下架曲目的历史覆盖率。
- 曲绘资产的稳定来源、缓存策略及使用边界。
- 不同数据源曲目 ID 映射与宴会场曲目处理。

## 7. 新发现：跨区服社区数据库候选（Onimaimai/maimaiDX-songs）
仓库：https://github.com/Onimaimai/maimaiDX-songs
- README 定义了统一曲目数据结构，包含日服/国服/国际服分类名称、版本映射、谱面类型、难度、曲绘资源引用、曲目地区解锁标记（jp/cn/intl）、谱面定数历史（levelHistory）等字段。
- 仓库分别提供 songs.json 与 songs_cn.json，另有 alias、flevel、tags、metadata、version 等数据。
- 这比单独使用国服查分器 API 更接近 MaiPick 的多区服需求，可作为重点候选进行实测。
- 但当前 GitHub 文件列表未显示 LICENSE 文件；在确认许可前，只能研究字段结构和数据来源，不应直接复制其数据/图片到 MaiPick。
- 下一步：检查仓库提交活跃度、文件内容和来源（dxrating、Diving-Fish、Yuri-YuzuChaN、MaimaiData），验证地区字段含义和日服曲目覆盖率；与 SEGA 日本官网及 CRITLOG 的日本定数数据交叉比对。

## 8. 新发现：CRITLOG 日文曲库的区服边界
CRITLOG 日文曲库：https://critlog.me/ja/maimai/songs
- 页面明确说明定数为日本版最新值，但曲目列表只包含 International ver. 已收录曲目；日本版独有的新曲和联动曲不会出现。
- 因此可作为“日本版定数校验源”，不能作为完整日服曲库。
- 页面列出包含下架曲目的筛选项，适合研究下架状态呈现方式。

## 9. 重点候选：DXRating 多区服曲库（优先深入验证）
- 网站：https://dxrating.net
- GitHub：https://github.com/gekichumai/dxrating
- README 说明其公开目录 API 为 `GET /api/v1/dxdata`，返回 schema-versioned 完整目录；仓库包含 `packages/dxdata`，用于歌曲和谱面元数据。
- README 描述 DXRating 的数据模型包含 canonical songs/sheets、source mappings、地区信息；网站页面显示 JP / INTL / USA / CN 区域可用性及内部定数。
- GitHub 的 `packages/dxdata/LICENSE` 数据声明明确：歌曲和谱面数据可免费使用，包括商业项目；建议署名 `Data from DXRating (dxrating.net)`。但同一声明明确不授予 SEGA 曲名、曲绘、谱面等游戏内容的权利。
- 注意区分：DXRating MCP 说明页另写明 MCP 输出数据为 CC BY-NC 4.0；与仓库 dxdata 数据包的 data notice 不完全相同。正式集成应以实际使用的数据接口/数据包条款为准，不把 MCP 的许可自动套到 dxdata 包，也不反向推定。
- DXRating GitHub README 公开技术栈：React 19 + Vite 前端、Hono 后端、PostgreSQL、Cloudflare Workers 边缘接口；它本身是很强的同类产品和架构参考。
- 2026-12-01 家用 PC 已完整读取 `https://miruku.dxrating.net/api/v1/dxdata`。源响应约 4.3 MB，包含 1,803 条曲目、7,405 张全区服谱面。取明确标为 `jp` 的 6,596 张现行谱面；国服标记缺少落雪所收录的宴会场，国服另用落雪。
- 更新脚本按曲名、艺术家、类型、难度和显示等级校验日服。官网独有的 34 张谱面已按官网字段加入库存，缺失的定数、曲师和物量保留空值。完整的现行快照与 SEGA 的 6,630 张谱面对齐。
- [曲绘地址规则](https://github.com/gekichumai/dxrating/blob/main/packages/dxdata/index.ts) 使用当前的 DXRating 公开曲目 ID 和 v3 曲绘地址，两区服均由浏览器按需请求上游资源。无响应或资源不存在时会显示占位图。
- DXRating MCP 只读工具覆盖 JP、国际、美服、国服曲目和定数查询，但它是给 AI 客户端使用，不作为网站后端依赖。

## 10. Onimaimai/maimaiDX-songs 多区服数据（仅作为结构参考）
- 仓库：https://github.com/Onimaimai/maimaiDX-songs
- 2026-12-01 家用 PC 直接读取其公开 `songs.json`：1574 条记录；regions.jp=true 1392 条、cn=true 1152 条、intl=true 1287 条。
- 字段含 id、type、name、artist、dimg、nimg、bpm、genre、version、date、regions、charts、overrides；谱面含 level、charter、notes、levelHistory。
- 该数据结构很适合验证跨区服字段和历史定数，但仓库根目录文件列表未发现 LICENSE。当前只做字段和统计研究，不复制其数据进入 MaiPick。
- 数据记录数是源文件条数，不等于曲目总数或谱面总数；同一条记录可跨多个区服，地区可用数量不能直接相加。

## 11. 当前数据来源

国服使用落雪的公开曲库与别名，日服使用 DXRating 及 SEGA 日服官方曲库和下架公告。运行 `python scripts/sync-catalog.py` 可以复核两区服的版本、字段缺失和谱面变更。

Onimaimai 和 CRITLOG 是调研参考。曲库保留上游曲绘地址作为来源，发布阶段生成独立 WebP。页面与推荐图读取本站静态资源。

## 曲绘第三方使用调查

- 落雪公开提供面向第三方的曲目等公共数据接口，并在舞萌 DX API 文档公开曲绘地址。API 指南公布按 IP 每秒 5 次、突发 20 次的限流。服务条款限制商业使用，要求避免干扰服务，并说明其展示的曲绘归原权利方且落雪未取得授权。公开 B 站教程也欢迎开发者使用 API 和反馈，未提曲绘托管或再发布授权。 [舞萌 DX API 文档](https://maimai.lxns.net/docs/api/maimai) · [开发者指南](https://maimai.lxns.net/docs/developer-guide) · [服务条款](https://maimai.lxns.net/docs/terms-of-use) · [前端仓库](https://github.com/Lxns-Network/maimai-prober-frontend) · [B 站教程](https://www.bilibili.com/opus/844082797352058935)
- DXRating 当前 GitHub 的数据声明允许使用其 dxdata 曲目与谱面数据，欢迎注明来源，明确不授予曲绘等游戏内容的权利。 [数据声明](https://github.com/gekichumai/dxrating/blob/main/packages/dxdata/LICENSE)
- SEGA 的公开指引针对游玩直播、视频和相关缩略图。本次未找到面向第三方工具站的曲绘批量镜像许可。 [SEGA 游玩内容指引](https://www.sega.co.jp/en/streaming_guideline/)
