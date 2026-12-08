# 竞品与视觉参考

## 官方曲库
- 日本官网：https://maimai.sega.jp/song/maimai/
  - 分类：新曲、POPS＆アニメ、niconico＆ボーカロイド、東方Project、ゲーム&バラエティ、maimai、オンゲキ&CHUNITHM、宴会場。
  - 支持难度和等级筛选，等级档位从 1 至 15，包含带 + 的档位。
  - 适合作为日服分类与等级筛选参考。
- 国际官网：https://maimai.sega.com/song/
  - 页面提示曲目列表可能不是最新；适合作为分类参考，不应作为唯一实时数据源。

## 查分器与社区数据
- 落雪查分器：https://maimai.lxns.net/
  - 有曲目、谱面、别名、成绩和开放 API；信息密度和工具属性值得参考。
- Diving-Fish 查分器：https://www.diving-fish.com/
  - 有曲目/成绩 API 和开发者文档。
- CRITLOG：https://critlog.me/en/maimai/songs
  - 曲库、谱面定数、谱师等信息的密集数据表；页面声明为非官方玩家工具。
- zetaraku 曲库：https://arcade-songs.zetaraku.dev/
  - CRITLOG 标注的社区定数和谱师数据来源之一。

## UI 方向（用户已确认）
- 左侧社区门户式分类导航 + 右侧两列紧凑曲绘卡片。
- 曲绘卡片墙的密度和视觉层级参考曲会卡片墙，不做大尺寸海报卡。
- 选中状态必须使用独立 Checkbox。
- 顶部快捷筛选，底部固定“我的推荐清单”。
- 页面应像成熟音游工具，而不是泛 AI Dashboard。
- 避免不必要的次级标签、装饰性指标和大面积渐变；用真实曲绘与真实曲库字段。

## 其他用户现有项目
`D:\Projects\Maimai自制谱` 是现有独立项目，包含 MajSimai、RhythmHub、RhythmHubMaimai、web-src、web-deploy、charts 等目录。MaiPick 不应直接混入该项目或复用其中产物，除非确认许可证、依赖和适用性。

## 新增重点参考：DXRating
- https://dxrating.net
- https://github.com/gekichumai/dxrating
- 是真实 maimai DX 工具站，提供曲库、谱面定数、地区可用性、物量和谱师信息；其页面有搜索、难度、谱面类型和版本等信息组织方式。
- README 公开架构：React 19 + Vite、Hono、PostgreSQL、Cloudflare Workers；可参考数据层和边缘部署方式，但 MaiPick 不需要照搬其社区评论、排行榜等模块。
- DXRating 曲库页面是密集数据型工具，MaiPick 视觉仍按用户确定的 B+D 卡片墙方案实现，不复制其页面布局。
- 数据包许可声明与 MCP 许可说明不同，使用前按实际接口核对；曲绘和游戏素材仍归 SEGA/权利人。
