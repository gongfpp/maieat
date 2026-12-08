# 给后续 Agent 的接手说明

## 开始前必读
1. `AGENTS.md`
2. `docs/PRODUCT-SPEC.md`
3. `docs/DECISIONS.md`
4. `docs/STATUS.md`
5. `research/DATA-SOURCES.md`
6. `docs/TECHNICAL-PLAN.md`
7. `deploy/DEPLOYMENT.md`

## 继续开发

从 [README](../README.md) 启动完整服务。曲库、游客选谱、推荐清单、全部导出、成绩导入、账号和分享都已接入。曲库覆盖、验收及维护入口见 [开发状态](STATUS.md)，生产配置见 [部署方案](../deploy/DEPLOYMENT.md)。

## 注意
- 用户授权自主推进，不需要为常规选择反复审批。
- 账号授权、生产密钥、DNS 权限等若真实缺失，先完成其他任务，再明确唯一阻塞项。
- 不得读取或提交凭据；不要把用户真实查分数据放入 fixtures。
- 用户要求中途不要逐题追问；先研究并用合理默认值完成。

## 额外项目上下文
- 家用 PC 还有独立项目 `D:\Projects\Maimai自制谱`，负责 MajSimai/MajdataX/MajdataPlay 自制谱工作流和 WebGL 预览，不是 MaiPick。
- 该项目历史部署使用腾讯云 Ubuntu + Caddy，记录过 `gongfpp.icu/maimai/` 和 `maimai.gongfpp.icu`。MaiPick 必须使用独立目录、服务和域名，不能覆盖旧项目。
- 先读 [现有 maimai 项目上下文](EXISTING-MAIMAI-PROJECT.md)；再实时检查服务器，不要把历史部署笔记当作当前状态。
