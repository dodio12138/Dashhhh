# DASHHHH 首页面板

用于家庭 NAS Docker 部署的 Dashhhh 模块化首页面板，集成了系统状态、个人统计、GitHub 语言分布和 Docker 服务发现。

## 功能
### 首页（Homepage）
- **系统状态** - CPU 使用率、内存占用、运行时间等实时数据
- **Docker 服务发现** - 自动检测并显示运行中的 Docker 容器
- **Bilibili 粉丝统计** - 集成显示 Bilibili 用户粉丝数
- **GitHub 代码统计** - 显示 GitHub 用户总代码量和代码语言数
- **语言分布图表** - 小型环形图展示代码语言分布（前8种）
- **模块导航** - 快速链接到 GitHub Language Dashboard 模块

### 独立 GitHub 语言面板
- 单仓库 / 多仓库聚合模式切换
- 固定缓存 TTL（默认 300 秒 = 5 分钟）
- 图表组合切换：`donut+bar` / `donut+detail` / `donut+bar+detail`
- 每仓库语言构成图（堆叠占比图）
- `Other` 合并阈值开关（默认开启，默认阈值 <1%）
- 支持 JSON 配置导入和保存

## 当前架构
- `server.js`
  - 仅作为启动入口，真正的服务端实现已拆到 `src/server/`
- `src/server/config/`
  - 环境变量、默认配置
- `src/server/services/`
  - 配置存储、GitHub 请求、缓存、语言聚合
  - **Bilibili 服务** - 获取 Bilibili 用户粉丝数
- `src/server/routes/`
  - `config`、`github` 和 **`bilibili`** API 路由
- `src/server/app.js`
  - Express app factory，后续可继续挂更多页面或模块 API
- `public/index.html`
  - Dashhhh homepage 骨架页入口
  - 集成了 Bilibili 粉丝、GitHub 代码统计、语言分布图表
- `public/pages/dashboard/index.html`
  - GitHub Language Dashboard 模块页入口
- `public/js/dashboard/`
  - GitHub language dashboard 的前端页面模块
  - 已拆出常量、DOM 访问层、页面初始化入口
- `public/js/homepage/`
  - homepage 页面模块入口
  - 包含 Bilibili 和 GitHub 数据加载、图表渲染
- `public/styles/common.css`
  - 所有页面共享的公共样式层
- `public/styles/dashboard.css`
  - GitHub language dashboard 专属样式
- `public/styles/homepage.css`
  - Dashhhh homepage 专属样式
  - 包含 Bilibili 卡片、GitHub 卡片、语言分布图表样式

这样做的目的：
- 当前 GitHub 语言看板作为 Dashhhh 的一个独立模块存在
- 之后新增 homepage 时，可以平行新增自己的入口脚本和页面模块，而不是继续往一个 `app.js` 里堆逻辑
- 服务端也可以继续加 `homepage`、`widgets`、`integrations` 等路由与服务，而不必修改单一大文件

建议的后续扩展方式：
- 新增首页页面时，在 `public/js/homepage/` 下建立自己的入口与模块
- 如果后续会出现多个 dashboard 模块，可继续按 `public/js/<module-name>/` 组织
- 如果首页需要独立接口，可在 `src/server/routes/` 与 `src/server/services/` 下平行新增模块
- 模块页建议统一挂在 `/modules/<module-name>` 下

## 本地运行
1. 安装依赖
   - `npm install`
2. 配置环境变量
   - 复制 `.env.example` 为 `.env`
   - 填写可选 `GITHUB_TOKEN`（推荐）
3. 启动
   - `npm start`
  - 或先运行 `npm run check`
4. 打开
  - http://localhost:3000 - Dashhhh 首页（集成 Bilibili、GitHub、语言分布）
  - http://localhost:3000/modules/github-language - GitHub 语言面板

## API
### 健康检查
- `GET /api/health`

### GitHub 语言构成
- 单仓库
  - `GET /api/github/languages?repo=owner/name&mode=single`
- 多仓库聚合
  - `GET /api/github/languages?repos=owner/a,owner/b&mode=aggregate`
- 用户名公开仓库聚合
  - `GET /api/github/languages?username=torvalds&mode=aggregate`

### Bilibili 用户信息
- `GET /api/bilibili/user/:username`
- 参数：`username` - Bilibili 用户名（例如：`兜丢兜大王`）

## Docker
### 直接构建运行
- `docker build -t github-language-dashboard .`
- `docker run -p 3000:3000 --env-file .env github-language-dashboard`

### Compose
- `docker compose up -d --build`

### Docker 重构说明（当前版本）
- 镜像改为多阶段构建（`deps` + `runtime`），保留生产最小运行层。
- 依赖安装使用 `npm ci --omit=dev`，确保安装可复现。
- `Dockerfile` 内置健康检查（`/api/health`），避免和 Compose 双份配置漂移。
- Compose 环境变量改为可复用锚点，减少重复字段，后续扩展更稳定。
- Compose 增加 `security_opt: no-new-privileges:true`、`stop_grace_period` 和日志滚动限制。
- 新增 `APP_RUNTIME_USER` 环境变量（默认 `0:0`），可按部署场景切换运行用户。
- 为支持 homepage 的 Docker 自动发现，保持默认 `APP_RUNTIME_USER=0:0` 以访问 `/var/run/docker.sock`（避免 `EACCES`）。
