# HANDOFF — Soul's Travel 当前态交接

> 更新时间：2026-12-29 · 用途：新会话 10 秒热启动，直接承接「个人旅行总结主页（Travel Atlas）」改版开发。

---

## 1. 当前基线与仓库状态

- **仓库路径**：`/Users/wangyl/Documents/Cursor/soul's travel`
- **当前分支**：`feature/profile-and-evaluation-v2`（最新提交 `ef40d9b`）
- **未提交状态（重要，勿覆盖！）**：工作区当前存在 **55 个已修改/未跟踪文件**（包含 Travel Atlas 视觉主题 `frontend/src/AtlasTheme.css`、`frontend/src/utils/chartPalette.js`、新版 `DESIGN.md`、多轮解析与评价器修复），以及 2 个待清理冗余文件：
  - `backend/soul_travel.db`（空表文件；实际运行数据库为 `backend/travel.db`）
  - `frontend/package-lock 2.json`（误生成的重复锁文件）
- **本地真实数据规模**（`backend/travel.db`）：18 次已完成行程（2019-04 ~ 2026-10）、64 站点、149 天、242 笔费用、18 份评价（均分 85.4）。

---

## 2. 本轮已完成工作与产物

- 完成项目现状深度盘点 + GitHub 高星开源旅行项目对标（`TREK`、`Dawarich`、`running_page`、`Wanderer`、`AdventureLog`、`TRIP`、`AirTrail` 等）。
- 已输出并经用户确认（G1/G2 批准）的**完整产品改版 PRD**：
  - [docs/superpowers/specs/2026-12-29-travel-atlas-redesign-prd.md](docs/superpowers/specs/2026-12-29-travel-atlas-redesign-prd.md)

### 用户已锁定的 4 项核心决策（勿重复询问）
1. **公开形态**：支持 **Pages 静态公开页**（Cloudflare Pages / GitHub Pages，本地编辑 + 白名单脱敏导出 `atlas-data.json` + `VITE_PUBLIC_MODE=true` 纯静态构建）。
2. **内容与视觉路线**：**纯数据与排版美学（B 方案）**，**不做照片上传/图床**，极致打磨 `Travel Atlas` 纸面画册、地图、热力矩阵、邮戳评分与排版。
3. **金额与隐私红线**：展示模式与 Pages 公开页 **隐藏每次行程的具体花费金额**（TripCard 金额、详情页开销 Tab、单程对比图、最贵/最省卡片、个人收入/预算全部隐藏且不导出）；**统计页保留展示汇总消费数据**（总花费、次均花费、年度汇总[≥2程年]、类别占比汇总）。
4. **分期节奏**：按 **Phase 0 → Phase 1 → Phase 2 → Phase 3** 执行。

---

## 3. 风险与前置阻塞

1. **Git 卫生前置门禁**：开写 Phase 0/1 代码前，必须先与用户确认如何处理当前分支的 55 项未提交改动（推荐：先验证现有测试后提交基线，再切新分支 `feat/travel-atlas-v2` 开始改版）。
2. **已知代码级 Bug（Phase 0 必修）**：`backend/routes/stats.py` 未调用 `evaluator._is_non_sightseeing_leg()` 过滤纯转机与返程段（如卡塔尔、文莱、返程北京），导致统计页国家数与 `models.py`、`ProfileDrawer` 口径不一致。

---

## 4. 新会话下一步执行清单

### Step 1：Phase 0 — 基线收口与口径修复（L1，预计 0.5 周期）
1. 询问用户授权：清理冗余文件（`backend/soul_travel.db`、`frontend/package-lock 2.json`）并处理当前 55 项未提交变更。
2. 抽离 `is_sightseeing_leg` 公共函数，修复 `backend/routes/stats.py`（`overview` / `destinations` / `highlights` / `expenses`）的过境国口径 Bug，补齐确定性 pytest 单测（见 PRD `RULE-001` / `AC-002`）。
3. 清理 `frontend/src/pages/Stats.css` 上半段废弃旧蓝金样式，同步更新 `CLAUDE.md` 中过时的旧圆周旅迹视觉描述。

### Step 2：Phase 1 — 个人旅行总结主页核心改版（L2，预计 2–3 周期）
严格对照 PRD `REQ-003` ~ `REQ-012` 与 `RULE-002` ~ `RULE-006`：
1. **后端增量迁移与 API**：`database.py` / `models.py` 增加 `display_name`/`bio`/`home_city` 与 `tagline`/`tags`/`is_featured`/`is_public`；`/api/stats/*` 支持 `?year=YYYY` 筛选并新增跨年旅行节律热力数据接口。
2. **前端数据层抽象（为 Phase 3 Pages 铺路）**：落地 `frontend/src/services/dataClient.js`，统一只读访问并支持本地 API / 静态 JSON 双源，以及 `展示预览 / 私有模式` 全局隐私上下文。
3. **首页 `/` 整页重画（Travel Atlas 主页）**：名片 Hero + 全生涯/年度切换器 + 世界地图↔国家足迹抽屉双向联动（含标签通用防碰撞）+ 跨年旅行节律热力矩阵 + 可点击旅行之最 Bento（展示态替换最贵/最省）+ 纯排版精选旅程画廊（展示态隐藏金额）。
4. **统计页 `/stats` 与档案库 `/trips` 协同升级**：`/stats` 移除与首页重复的地图首屏并落实汇总/单程权限分层；`/trips` 支持画册卡片/时间线双视图与多维筛选；提供历史 18 程 `tagline/tags/is_featured/is_public` 快捷批量整理抽屉。

### Step 3：Phase 2 & Phase 3（后续迭代）
- Phase 2：城市经纬度 + 航线弧线/累计里程 + 数字护照印章墙 + 详情/分享页路线小图 + 历史评分进化 + 年度海报导出。
- Phase 3：`export_public_atlas.py` 白名单脱敏导出脚本（含防泄漏断言）+ `VITE_PUBLIC_MODE=true` 静态构建与 Cloudflare Pages / GitHub Pages 部署 + 轻量 Wishlist。

---

## 5. 验证命令

```bash
# 后端全量测试
cd backend && python3 -m pytest tests/ -v

# 前端构建与规范检查
cd frontend && npm run lint && npm run build

# 启动本地前后端联调（前端 :5000，后端 :5002）
./start.sh
```
