---
description: "Use when implementing GitHub language breakdown module pages, repo language percentage APIs, Dashhhh homepage/module routing, NAS Docker dashboard integration, single/aggregate mode switch, fixed 5-minute cache refresh, switchable chart combos, and switchable Other-threshold aggregation."
name: "GitHub Repo Language Dashboard Conventions"
---
# GitHub Repo Language Dashboard Conventions

适用范围：为家庭 NAS 本地 Docker 部署的 Dashhhh 项目实现 GitHub 仓库语言构成模块页，并与 homepage 骨架协同演进。

## 目标约束
- 必须同时支持单仓库与多仓库聚合两种模式。
- 页面必须提供模式切换按钮，且与请求参数一致。
- 缓存策略固定为短周期定时缓存，默认 5 分钟。
- 页面展示采用混合型，且图表组合可切换（`donut+bar` / `donut+detail`）。
- 多仓库聚合支持 `Other` 合并阈值开关（默认开启，默认阈值 <1%）。
- 必须兼容 Dashhhh `homepage + module page` 双入口结构。
- 公共样式与页面样式必须分层，避免所有样式重新回到单一文件。
- 前端页面逻辑必须按页面或模块拆分，不得长期堆积在单一入口脚本中。
- 服务端实现应按 `src/server/config|routes|services|utils` 分层组织。

## 后端约定
- 统一返回结构：
  - `repo`: string
  - `languages`: array of `{ name: string, bytes: number, percent: number }`
  - `totalBytes`: number
  - `fetchedAt`: ISO string
- `languages` 默认按 `percent` 降序。
- `percent` 的计算使用总字节数归一化，保留一致的四舍五入策略。
- 对极小占比语言可合并为 `Other`，但必须在文档中声明阈值。

## API 约定
- 单仓库接口：`GET /api/github/languages?repo=owner/name&mode=single`
- 多仓库接口：`GET /api/github/languages?repos=owner/a,owner/b&mode=aggregate`
- 错误返回需可观察：至少包含错误码、消息、时间戳。
- 建议模块页路由：`/modules/github-language`
- 建议 homepage 路由：`/`

## 配置与安全
- GitHub 凭据必须来自环境变量（如 `GITHUB_TOKEN`），禁止硬编码。
- 缓存 TTL 通过环境变量可配置，未配置时使用 300 秒。
- 日志中禁止输出 token 与敏感头。

## 前端约定
- 必须覆盖 Loading、Empty、Error 三种状态。
- 图表颜色映射需稳定，避免同语言跨组件颜色漂移。
- 图表与明细列表使用同一份排序后的数据源。
- 图表组合切换后，图例、排序、占比展示必须保持一致。
- `Other` 阈值开关切换后，图表与明细必须同步更新。
- 移动端采用上下堆叠布局，桌面端可左右分栏。
- homepage 仅负责导航、摘要、模块入口与未来扩展区，不应内嵌整个 dashboard 页面逻辑。
- GitHub 语言页应作为独立模块页维护自己的 HTML、JS 模块入口和页面样式。
- 推荐样式层级：`common.css`、`homepage.css`、`dashboard.css`。
- 推荐前端目录：`public/js/homepage/`、`public/js/dashboard/`。

## 验收检查
- 单仓库/多仓库切换后，数据源和 UI 文案同步更新。
- 语言占比总和接近 100%（允许浮点误差）。
- 缓存命中与刷新可在日志中明确观察。
- 图表组合切换后无数据错位、无颜色映射漂移。
- `Other` 阈值开关切换后，数据与图例同步正确。
- 在无 token 和有 token 情况下都能得到可预期行为（仅速率限制差异）。
- homepage 可访问，且模块入口能正确跳转到 GitHub 语言页。
- 模块页资源引用正确，公共样式与页面样式职责清晰。
- 新增页面时可平行扩展，而非继续膨胀单一 `index.html`、`styles.css`、`app.js`。
