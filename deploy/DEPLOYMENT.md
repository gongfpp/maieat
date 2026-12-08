# 部署和维护

生产业务数据存于 Gmail 账号的 Cloudflare D1 `maipick`。新 Pages 项目为 `maipick-gongfpp`，通过私有 Worker `maipick-api` 处理同源 `/api/*`。EdgeOne 的同源 API 直接转到新 Pages，浏览器在各入口使用各自的登录 Cookie。
两站的边缘函数直接处理没有会话 Cookie 的 `GET /api/account`。QQ 账号的旧 Pages 项目保留站点与分享入口，其 API 通过腾讯云 Caddy 兼容路由转到 Gmail 新站。

maieat 的搜索规范地址为 [maieat.gongfpp.com](https://maieat.gongfpp.com/)。两个对外域名的发布入口为 `maieat.gongfpp.com` → Cloudflare Pages 项目 `maipick-gongfpp`，`maieat.gongfpp.icu` → EdgeOne Pages 项目 `maipick`。`.icu` 在迁移期保留访问，但 canonical、站点地图和分享地址统一指向 `.com`。域名切换的实际状态见 [当前状态](../docs/STATUS.md)。旧分享域名和原 Pages 地址继续提供历史链接访问。

## 腾讯云旧服务与兼容路由

旧 Node 服务已停用，历史地址为 `127.0.0.1:18787`。部署目录为 `/opt/maipick/releases/`，迁移快照由腾讯云保存于 `/opt/maipick/backups/`。

`https://gongfpp.icu/maipick-origin` 下的 `/api/*` 由 Caddy 转发到 `https://maipick-gongfpp.pages.dev`，其他路径返回 404。旧自制谱站继续使用原服务。保留旧项目的 API 访问时应维持此转发，获得 QQ 旧项目编辑权限后可把它直接指到 Gmail 的 Pages。D1 已接受写入，恢复旧服务前须先处理 D1 新数据。

腾讯云 API 发布包只需用 `tar -czf` 打包 `server`、`deploy/maipick.service` 和 `deploy/backup-database.py`。将包和 `deploy/install-origin.sh` 上传至服务器临时目录，再运行以下命令。

```sh
sudo bash /tmp/maipick-install.sh <git-sha> /tmp/maipick.tgz gongfpp.icu maipick-origin
```

该脚本核对发行包、保留 Caddy 原配置和上一版程序，并确认服务可响应。旧 Node 服务可在 `/etc/maipick/production.env` 通过 `MAIPICK_ORIGINS` 配置允许的 HTTPS 地址，通过 `MAIPICK_SHARE_ORIGIN` 配置公开分享地址。生产分享地址由 Cloudflare Worker 的 `SHARE_ORIGIN` 提供。已经发布的链接按生成时的地址访问。

以下命令从运行中的数据库创建一致副本，输出仅管理员可读的文件，并执行完整性检查。

```sh
sudo python3 /opt/maipick/current/deploy/backup-database.py \
  /var/lib/maipick/maipick.sqlite /opt/maipick/backups/maipick-YYYY-MM-DD.sqlite
```

## 发布前端（旧版腾讯云网关）

在旧版已发布提交（例如 `1113c32`）准备[曲绘静态资源](#构建曲绘静态资源)后执行以下旧网关命令。D1 版命令见下文。

```sh
npm run build
node deploy/prepare-cdn.mjs edgeone /tmp/maipick-edge https://gongfpp.icu/maipick-origin
node deploy/prepare-cdn.mjs cloudflare /tmp/maipick-cf https://gongfpp.icu/maipick-origin
```

- 登录并在仓库根目录确认已关联的 EdgeOne 项目，设置 `PAGES_SOURCE=skills` 后运行 `edgeone makers deploy /tmp/maipick-edge --skip-ai-gateway-sync --json`。
- 登录 Wrangler 后运行 `wrangler pages deploy /tmp/maipick-cf --project-name maipick-tools --branch main`。
- 验证两站的首页、曲库、账号请求和分享深链。先用平台地址验收，再给各站绑定正式自定义域名。

EdgeOne 的边缘函数入站请求有 1 MB 平台上限。超大清单可以通过 Cloudflare 入口同步，文件导入在浏览器内处理。 [EdgeOne 边缘函数](https://pages.edgeone.ai/document/edge-functions) · [Cloudflare Pages 高级模式](https://developers.cloudflare.com/pages/functions/advanced-mode/)

## 正式域名

`maieat.gongfpp.com` 在 Cloudflare Pages 项目内绑定，并由 `gongfpp.com` 的 DNS 账户创建 `maieat` CNAME，目标为 `maipick-gongfpp.pages.dev`。当 DNS 区域与 Pages 在不同的 Cloudflare 账户中，先以 DNS only 方式验证。Cloudflare Pages 上的 ICU 绑定可在迁移期间保留作回退。EdgeOne Pages 的 ICU 地址使用平台分配的 CNAME，先通过域名验证签发证书，可在原站发布临时验证文件以提前完成，再替换 DNSPod 里现有的 `maieat` CNAME。前端规范地址和 Worker 的 `SHARE_ORIGIN` 使用 `.com`。`.icu` 继续提供旧入口，页面 canonical 指向 `.com`。 [Cloudflare Pages 自定义域名](https://developers.cloudflare.com/pages/configuration/custom-domains/) · [EdgeOne 自定义域名](https://makers.edgeone.link/document/custom-domain)

前端构建默认使用正式域名，图片水印、分享页首页入口、canonical 和站点地图都使用同一地址。其他环境可以用 `VITE_PUBLIC_SITE_URL` 指定自己的 HTTPS 地址。

保留旧 Pages 地址以访问原有分享和游客浏览器中的本地清单。账号数据可在两个入口登录后同步。验证两个域名的 TLS、读取曲库、登录、清单同步、新旧分享和 `/sitemap.xml`，再向 Google Search Console 提交 `.com` 的站点地图。

## 构建曲绘静态资源

仓库内附构建使用的国服与日服 WebP 曲绘。直接运行 `npm run build` 即可将曲绘加入静态包。维护者需要补图或刷新现有曲绘时，可使用 Python 3.10+ 和 Pillow，在仓库根目录运行以下命令。

```sh
python -m pip install Pillow
python scripts/sync-jackets.py --report /tmp/maipick-jackets.json
npm run build
```

脚本使用 `public/catalog/` 中对应区服的曲目 ID 和来源，下载时按主机限速并将图片压成最大边长 320 像素的 WebP。已有文件默认跳过，需更新时可用 `--region cn` 或 `--region jp` 缩小范围，再加 `--refresh`。两区的 WebP 分别存于 `src/jacket-assets/cn/` 和 `src/jacket-assets/jp/`，两个站点由同一份 `dist` 打包。
国服宴会场缺图时，只有基准曲目 ID、曲名和艺术家均匹配才复用现有曲绘。已按曲名、艺术家、谱面类型、难度和等级确认的个别官方曲绘替代地址记录在 `data/jacket-source-overrides.json`。

构建把可用图片写成 `dist/assets/` 下带内容哈希的独立文件。列表、分享及 PNG 仅使用这些文件，缺图显示占位。空素材目录也能构建，发布前应核对本次预期的曲绘覆盖范围。

## Cloudflare 版发布与数据迁移

两个平台由同一次 `npm run build` 产生的 `dist` 打包，各自附加平台所需的网关配置。Cloudflare Pages 的 API 路由通过内部绑定调用 `maipick-api` Worker 的 Durable Object，业务数据写入 D1。EdgeOne 的同源 API 转发到 `https://maipick-gongfpp.pages.dev`，以便两个域名的账号、已同步的成绩和分享使用同一份 D1 数据。两域各自建立浏览器登录会话，游客的本地清单按域名保存。私有 Worker 禁用公开的 `workers.dev` 和预览 URL。

从同一个 Git 提交准备曲绘后构建。发布目录与确认过的平台 CLI 一起使用。

```sh
RELEASE=/tmp/maipick-release
mkdir -p "$RELEASE"
npm run build
node deploy/prepare-cdn.mjs cloudflare "$RELEASE/cloudflare"
node deploy/prepare-cdn.mjs edgeone "$RELEASE/edgeone" https://maipick-gongfpp.pages.dev
wrangler d1 create maipick-preview
node deploy/cloudflare/configure.mjs "$RELEASE" "$PREVIEW_DATABASE_ID" preview
wrangler d1 execute maipick-preview --remote --config "$RELEASE/wrangler.worker.json" --file deploy/cloudflare/schema.sql
wrangler deploy --config "$RELEASE/wrangler.worker.json"
wrangler pages deploy cloudflare --cwd "$RELEASE" --project-name maipick-gongfpp --branch d1-preview
```

预览只用合成数据。验证注册、已有会话恢复、清单同步及版本冲突、分享发布/读取/撤销、并发注册、长期缓存曲绘和大体积清单。单个旧清单超过 D1 行大小时，导出程序会拆分内容，D1 写入也会自动分块。新快照通常压缩为单行，原始 API 仍允许 6 MiB 请求。

生产库使用另一个 D1 数据库 `maipick`，生成配置时传 `production`。切换顺序如下。

1. 创建生产 D1，部署生产 Worker。先以 `API_READ_ONLY=1` 发布 Gmail Pages，再实测其 HTTPS、静态资源和 D1 读取路径。
2. 通知维护窗口，暂停腾讯云的 maipick 服务，使用原备份脚本取得一致 SQLite 副本。备份、SQL 和临时文件只放在受控目录。执行 python deploy/cloudflare/export-sqlite.py SNAPSHOT DUMP.sql，然后用 wrangler d1 execute maipick --remote --config "$RELEASE/wrangler.worker.json" --file DUMP.sql 导入空数据库。仅输出四张业务表的行数和核对结果。已有账号、会话 Cookie 和分享链接需要相同的 ID 与令牌摘要。
3. 逐字段核对 D1 中的账号、会话、清单和分享。把旧回源的 Caddy `/api/*` 路由指向 Gmail 的 Pages，核对旧入口 GET，再移除 `API_READ_ONLY` 开放写入。EdgeOne 从项目根目录用 `PAGES_SOURCE=skills edgeone makers deploy "$RELEASE/edgeone" --skip-ai-gateway-sync --json` 发布。验收跨入口读写后禁用旧 Node 服务。
4. 放开写入前若切换失败，回滚 Pages 并启动旧服务。放开写入后先保全 D1 新数据再决定是否回切，避免丢掉期间新增的账号或清单。D1 免费版支持 7 天 Time Travel。

## 免费版容量估算

| 场景 | 估算 |
| --- | --- |
| 静态曲库、曲绘、脚本和样式 | 静态请求按 Pages 规则免费且不限次数 |
| 动态流量 | 同 Cloudflare 账号共用 Workers / Pages Functions 100,000 次/日。当前游客首页查一次会话用 1 次，直接打开分享链接用 2 次。Durable Objects 另有 100,000 次调用和 13,000 GB-s/日。 |
| 一天的混合流量 | 40,000 次游客打开首页 + 5,000 个日活账号每人 6 次动态请求 + 3,000 次直接打开分享 + 2,000 次注册 = 78,000 次动态请求，留下约两成额度给同账号其他流量及波动 |
| 每天注册数 | 注册写入一条账号和一条会话，连同索引按 7 次 D1 写预算。写入额度全部给注册时约 14,000 个/日，实际需为会话更新、同步、分享和过期会话清理预留额度 |
| 长期保存账号 | 单库免费上限 500 MB，以 400 MB 作为估算预算。用 1,000 个合成账号及现有曲库字段实测 SQLite 模型，只有账号和一个会话约 69 万个。账号有 30 条推荐和 2 个分享约 3 万个。再加约 1,400 条导入成绩约 1.7 万个。 |

D1 免费版另有每天 500 万读行和 10 万写行，按账号共享。本表按日额度与存储测算，未进行线上峰值压测。清单编辑次数、实际分享数、其他 Worker 的用量和 Durable Objects 的运行时间都会改变容量。 [Pages Functions 定价](https://developers.cloudflare.com/pages/functions/pricing/) · [D1 定价](https://developers.cloudflare.com/d1/platform/pricing/) · [D1 限额](https://developers.cloudflare.com/d1/platform/limits/) · [Durable Objects 定价](https://developers.cloudflare.com/durable-objects/platform/pricing/)
