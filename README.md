# maieat

![maieat 图标](public/icon.png)

**maimai今天吃什么**

maieat 是 maimai DX 谱面推荐清单制作工具。玩家可以筛选和勾选国服、日服谱面，填写推荐理由和自定义短标签，下载 PNG 推荐图或发布可撤销的只读分享。游客可直接使用，登录后可跨设备同步清单。站点提供中文、英文和日文界面。

「全服查曲」可跨国服、日服、国际服和美服搜索同一首曲目。支持中文、英文、日文曲名和社区别名（如「社畜歌」「拔大蒜」），并显示各区服谱面、定数与已知下架时间。

[打开 maieat](https://maieat.gongfpp.com/)

## 本地运行

使用 Node.js 22.12+，在仓库根目录运行以下命令，再打开 http://127.0.0.1:8787。

```sh
npm ci
npm run build
npm start
```

游客清单自动保存在当前浏览器。账号、云端清单和分享使用 SQLite，默认文件为 `.local/maipick.sqlite`。开发时保持 `npm start` 运行，在另一个终端运行 `npm run dev` 即可使用热更新和本地 API。

![国服曲库实机截图，左侧为曲库分类，右侧为筛选控件和两列谱面，底部显示已选清单](docs/images/library.png)

![全服查曲实机截图，搜索「乐意效劳」后显示三语曲名、社区别名和四个区服的谱面与定数](docs/images/song-check.png)

从页首或手机右上角的工具菜单打开「导入成绩」，选择或拖入落雪、水鱼或通用 JSON、CSV 文件，也可以展开粘贴区。至少需要谱面类型、难度和达成率，曲目 ID 或曲名用来匹配谱面。预览后在右侧点击「确认导入」，推荐评价和排序会保留。

点击清单中的曲名展开评价。每张谱面可从共用标签池选至多四个标签。用拖动手柄调整顺序，或打开更多操作置顶、置底或移除，移除后可在 6 秒内撤销。

打开「生成推荐图」可按区服各生成一张 PNG。预览支持放大、双指缩放和全屏查看，进入全屏后可打开原图。「分享图片」会使用系统分享发送 PNG，或在不支持文件分享的浏览器里复制或下载图片。只读链接可从「分享清单」生成。

## 项目入口

- [产品规格](docs/PRODUCT-SPEC.md)
- [技术方案](docs/TECHNICAL-PLAN.md)
- [数据来源调研](research/DATA-SOURCES.md)
- [竞品与视觉参考](research/REFERENCES.md)
- [部署方案](deploy/DEPLOYMENT.md)
- [决策记录](docs/DECISIONS.md)
- [开发状态与曲库更新](docs/STATUS.md)
- [接手说明](docs/HANDOFF.md)
- [早期静态原型](prototype/index.html)

## 免责声明

maieat 是非官方玩家工具，与 SEGA 无隶属关系。曲目、曲绘和相关素材的权利归原权利人所有。国服数据来自落雪咖啡屋，日服数据来自 DXRating，国际服和美服谱面与曲目别名参考 DXRating 与 SaltMeta，并使用 SEGA 官网交叉校验。详见[数据来源调研](research/DATA-SOURCES.md)。
