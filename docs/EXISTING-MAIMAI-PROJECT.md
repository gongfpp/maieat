# 用户现有 maimai 相关项目上下文

来源：家用 PC 的 `D:\Projects\Maimai自制谱\研究笔记.md` 与 `web-deploy\README.md`，记录时间主要为 2026-11-16 至 2026-11-21。接手时需要重新检查实时状态。

## 项目边界
`D:\Projects\Maimai自制谱` 是另一个独立项目，重点是 MajSimai / MajdataX / MajdataPlay 自制谱编辑、试玩和 WebGL 在线预览。MaiPick 是曲库选谱和推荐清单工具，不是自制谱编辑器或播放器。不要把两个项目的代码、依赖或部署目录混在一起。

## 现有在线预览部署
- 旧项目文档记录的线上入口：`https://gongfpp.icu/maimai/`。
- 另有 `maimai.gongfpp.icu` 独立站点配置记录；文档记录时等待 DNS A 记录，当前 DNS 状态必须重新检查。
- 腾讯云服务器曾运行 Ubuntu 24.04 + Caddy，旧项目通过 Caddy 提供静态站点。
- 旧项目的服务器根目录记录为 `/var/www/maimai.gongfpp.icu`。
- 旧项目部署脚本会覆盖自己的站点目录并 reload Caddy；MaiPick 不得复用或覆盖此目录。
- 旧项目的 Caddy 配置已经包含 `gongfpp.icu` 下的 `/maimai/*` 路由及 `maimai.gongfpp.icu` 站点块（历史记录，需核实当前配置）。

## MaiPick 部署影响
1. 先盘点腾讯云主机当前 Caddy 配置、已启用站点、端口、目录和证书，再决定部署。
2. 不使用 `/maimai/` 路径，不使用 `maimai.gongfpp.icu` 作为 MaiPick 域名。
3. MaiPick 使用独立站点目录、独立 API 服务和独立 systemd 服务名；不得覆盖旧项目。
4. 可评估独立子域名，如 `pick.gongfpp.icu` 或 `maipick.gongfpp.icu`，但必须以实际 DNS 和证书状态为准。
5. Cloudflare 与 EdgeOne 的静态前端可以双部署；后端仍由独立 API 提供，不能让两个平台分别写入不同数据库。

## 可复用的经验（仅作为参考）
- 旧项目用 Caddy 部署静态资源，路径隔离清晰。
- 旧项目已有本地预览和部署脚本，但部署脚本会操作 Caddy，不能直接拿来部署 MaiPick。
- 旧项目曾用 Unity WebGL 播放器，手机端有兼容限制；MaiPick 不需要 Unity，应使用普通 Web 技术。
- 旧项目的域名与服务器事实是历史记录，不等同于当前运行状态。
