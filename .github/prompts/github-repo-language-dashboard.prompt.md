---
description: "生成 NAS Docker Dash 项目的 GitHub 仓库语言构成页面实现方案与代码骨架。用于单仓库/多仓库切换、5 分钟固定缓存、图表组合与 Other 阈值可切换。"
name: "GitHub Repo Language Dashboard"
argument-hint: "输入：仓库列表（owner/repo）、技术栈（前端/后端）、缓存周期（默认 5 分钟）"
agent: "agent"
---
为当前工作区生成“GitHub 仓库语言构成展示页”的可落地实现结果，基于以下默认约束：
- 同时支持单仓库与多仓库聚合，并提供按钮切换。
- 固定定时缓存，默认 5 分钟刷新。
- 前端采用混合型展示，支持图表组合切换：`donut+bar` 或 `donut+detail`。
- 多仓库聚合支持 `Other` 阈值开关（默认开启，默认阈值 <1%）。

请按以下顺序输出，并尽量直接修改工作区代码而不是只给建议：
1. 先识别现有技术栈与目录结构。
2. 设计并实现后端 API：
   - `GET /api/github/languages?repo=owner/name&mode=single`
   - `GET /api/github/languages?repos=owner/a,owner/b&mode=aggregate`
   - 返回字段：`repo`、`languages[{name,bytes,percent}]`、`totalBytes`、`fetchedAt`。
3. 实现缓存逻辑：
   - 固定 TTL（默认 300 秒）。
   - 提供命中/失效日志，便于 NAS 运维排查。
4. 实现前端页面：
   - 顶部信息区（最后更新时间、刷新按钮、模式切换按钮）。
   - 图表组合可切换（`donut+bar` / `donut+detail`），并与明细区联动。
   - 提供 `Other` 阈值开关（默认 <1% 合并，允许关闭）。
   - 完整状态：Loading、Empty、Error。
5. 补充部署配置：
   - 读取 `GITHUB_TOKEN` 与缓存配置环境变量。
   - 保证 Docker 场景可运行。
6. 输出验收结果：
   - 列出修改文件。
   - 列出接口示例响应。
   - 列出仍需我手动确认的事项（如图表库选择）。

如果工作区尚无可用代码框架，请先生成最小可运行骨架，再继续实现上述功能。
