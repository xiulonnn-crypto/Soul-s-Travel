# HANDOFF — Soul's Travel 当前态交接

> 更新时间：2026-12-29 · 当前阶段：**Phase 1 已本地提交（`5707702`）；Phase 2（`REQ-013`–`REQ-016` + Phase 1 P3 收口）已完成并通过独立代码 Review 与 `ego-browser` 实时 QA 双重验收（均为 `PASS`）；待用户确认本地提交 `feat/travel-atlas-v2` 并启动 Phase 3。**

---

## 1. 当前基线与仓库状态

- **仓库路径**：`/Users/wangyl/Documents/Cursor/soul's travel`
- **当前分支**：`feat/travel-atlas-v2`
- **基线提交**：
  - `3ef5401`（Phase 0：`fix(phase0): 统一有效游览国家口径并清理遗留蓝金样式`，未 push）
  - `5707702`（Phase 1：`feat(phase1): Travel Atlas 核心主页重构、公私双模与数据层抽象`，未 push）
- **当前工作区**：包含 Phase 2 全部未提交改动（18 个已跟踪文件修改 + 11 个新增文件，待用户授权后本地 commit）
- **本地数据库状态（`backend/travel.db`）**：完整无损（18 次已完成未删行程、20 国、55 城、4 大洲、129 晚 / 含首尾 147 天、175,541 km / 约绕地球 4.4 圈、61 座历史城市 100% 精确坐标命中 0 估算、19 份评价缓存、历史均分 `85.9`、243 笔费用、1 个既有分享凭证 `a0e793796d4b`）。

---

## 2. Phase 2 已完成事项与验证证据

### 后端（`REQ-013`、`REQ-014`、`REQ-015`、`RULE-002`、`RULE-007` + P3 #1）
- `backend/data/city_coords.json`：本地离线城市与国家中心坐标库，100% 精确覆盖真实库 61 座城市与常用枢纽。
- `backend/services/geo.py`：Haversine 大圆距离计算、城市→国家中心回退（标 `estimated`）、`resolve_home_coord()` 返回真实 `home_country`（兼容海外常驻地）、`compute_trip_route()` 计算 `home → valid sightseeing legs → home` 路线链（相邻去重、排除非游览段）。
- `backend/routes/stats.py`：
  - `overview()` 补 `total_km`、`earth_laps`（`round(total_km / 40075, 1)`）、`has_estimated_km`。
  - `destinations()` 的 `country_details` 补 `first_visit_date`、`first_visit_ym`。
  - 新增 `GET /api/stats/routes`（`?year=YYYY&public_only=1`）：返回无向合并航段、城市点位、原点坐标与里程汇总。
  - 新增 `GET /api/stats/scores`（`?year=YYYY&public_only=1`）：私有态返回 `by_trip` / `by_year` 五维评分进化；公开态仅返回 `historical_avg` / `rated_count` 并置空明细数组。
- `backend/routes/trips.py`：`GET /api/trips/<id>` 附带 `route` 与 `historical_avg_score`。
- `backend/routes/share.py`：修复历史隐私泄漏与软删漏洞（三路由均校验 `is_deleted`）；`GET /api/share/<token>` 强制 `include_expenses=False, redact_expense=True`，返回 `route`、脱敏 `public_evaluation`、`historical_avg_score`、`display_name`；明确注释 `share_token` 独立于 Pages `is_public` 目录开关。
- `backend/routes/evaluation.py`：补全 `舒适型|实惠型` 消费层级拦截，保留“节奏很舒适”等非层级评价。
- `backend/tests/test_atlas_phase2.py`：覆盖北京↔东京大圆距离黄金用例、国家中心回退、航线与 `overview` 口径一致、`earth_laps` 独立公式、`first_visit_ym`、`scores` 公私隔离、`share.py` 防泄漏与软删 404、`实惠型/舒适型` 拦截与保留断言。

### 前端（`REQ-013`–`REQ-016` + Phase 1 P3 #2–#5 + QA 修复）
- 数据层：`api.js`、`atlasAggregates.js`（新增 `haversineKm` / `aggregateRoutes` / `aggregateScores`、`first_visit_date/ym`、单程有序 `route.points`）、`atlasAggregates.test.mjs`、`dataClient.js`。
- 首页 `/`（`Home.jsx`/`.css`）：6 项 KPI（含累计跨越公里数与约绕地球圈数）；地图三视图切换（`坐标点位` / `航线弧线` / `国家着色`）及专属页脚文案；`导出海报` 按钮；空 `availableYears` 自动重置 `'all'`；移动端 Hero `.atlas-nowrap` 防止“出发”拆词换行。
- `WorldFootprintMap.jsx`：修复 `bestOverlap = 0` break；新增航线弧线（遵循 `prefers-reduced-motion`）与国家着色模式；航线模式保留国内非出发城点位；tooltip 标注 `（估算）`；容器补 `role="img"` / `aria-label`；窄屏钳制选中引线。
- `PassportStamps.jsx`/`.css`：按首访时间升序排列的纯排版邮戳印章墙，桌面端均衡 `10×2`、移动端 3 列，支持键盘聚焦与 `aria-pressed`，点击直达国家足迹抽屉。
- `MiniRouteMap.jsx`/`.css`：纯 SVG 单程路线连线图（12 候选方位碰撞避让 + 文本宽估算边缘钳制 + 超距引线），胶囊列表优先取 `route.points`（回退改为相邻去重），头部文案 `含往返常驻城约 X km`。
- `TripDetail.jsx`/`.css` & `ShareView.jsx`：集成 `MiniRouteMap`、`day.highlights` 金色高光提示条、评分印章历史均分差值；`ShareView.jsx` 全新 Travel Atlas 纸面排版（含 5 列桌面/2 列移动脱敏五维评价卡、过滤 `暂无标题` 占位住宿，零金额）。
- `ScoreEvolutionChart.jsx` & `Stats.jsx`：私有工作台新增可切换 `按年均值` / `按次行程` 的五维评分进化折线（动态 Y 轴下限、右侧 `均分` 标签留白防压线）；公开预览态跳过 `/api/stats/scores` 请求并隐藏图表。
- `posterSvg.js` & `AtlasPosterModal.jsx`/`.css` & `App.jsx`：纯前端 3:4（`900×1200` SVG / `1080×1440` PNG）纸面海报生成与下载（零金额、XML 控制字符过滤、emoji 代理对安全截断、`>6` 活跃年注记）；`App.jsx` 包裹 `<App as AntApp>` 消除 AntD 静态 `message` `console.error`。
- `BatchMetaDrawer.jsx`（冷启动直链补种一次不覆盖编辑）与 `RhythmHeatmap.css`（移除冗余 `sticky`，保留靠左文本防窄屏截断）。

### 验证结果（均基于当前最终工作区实跑）
- **后端回归**：`test_atlas_phase2.py` / `test_atlas_phase1.py` / `test_share.py` / `test_stats.py` / `test_trips.py` / `test_models.py` → **`39 passed, 20 warnings`**（警告均为 SQLAlchemy `Query.get()` 既有提示）。
- **真实库坐标覆盖**：61 座城市 → **`missing=[], estimated=[]`**。
- **前端单测 / Lint / 双模构建**：3 份 Node 单测全过；`npm run lint` → **`0 errors, 0 warnings`**；`npm run build` → **PASS (`7.56s`)**；`VITE_PUBLIC_MODE=true` 构建 → **PASS (`6.59s`)**（临时目录已删）。
- **独立代码 Review（`standard-product-review`）**：首轮 `PASS`（附 3 项 P2 / 8 项 P3），修复后二轮增量复核 **`PASS`**（全部闭环，无新缺陷）。
- **真实浏览器 QA（`ego-browser`）**：首轮抓出 2 项 P2 视觉问题（`兰卡威`/`槟城` 标签重叠、移动端“出发”拆词）与 1 条 AntD `console.error`，全部修复后二轮复验 **`PASS`**（桌面 `1440×900` 与移动 `390×844` 全过；**`0` `console.error`、`0` `pageerror`、`0` HTTP ≥400**；`/share/a0e793796d4b` 与海报 SVG 隐私黑名单 **0 命中**）。

---

## 3. 阻塞与 Phase 3 衔接备忘

- **无阻断项**。当前仅待用户授权将 Phase 2 提交至 `feat/travel-atlas-v2`（本地 commit，暂不 push）。
- **Phase 3 必带契约（`REQ-017` `export_public_atlas.py`）**：
  1. 导出白名单必须补齐 `profile.home_coord`、`profile.home_coord_estimated` 及各 `leg.lat`/`leg.lng`/`leg.coord_estimated`，保证静态 Pages 模式 `aggregateRoutes` / `MiniRouteMap` / 海报与本地口径完全一致。
  2. 公开导出白名单严禁写入 `share_token`、`expenses`、`total_expense`、`household_income`、`annual_travel_budget` 与 `is_public=false` 行程。
  3. 极微 P3 备注：`WorldFootprintMap.jsx` 若未来使用海外常驻地，可调整 `routeCityDots` 过滤条件避免与 `z:7` 菱形原点叠放；`countryMap.js` 仅 `马尔代夫` 在低精度 `world.json` 缺陆地多边形（点位与海报正常）。

---

## 4. 下一步（Phase 3）

对照 PRD [docs/superpowers/specs/2026-12-29-travel-atlas-redesign-prd.md](docs/superpowers/specs/2026-12-29-travel-atlas-redesign-prd.md)：
- **`REQ-017`**：编写 `backend/scripts/export_public_atlas.py`（白名单脱敏导出 + 防泄漏断言 + 上述坐标契约）、配置 SPA fallback（`public/_redirects` 与构建复制 `404.html`）、断后端 `VITE_PUBLIC_MODE=true` 静态预览验收、输出 Cloudflare Pages / GitHub Pages 部署说明。
- **`REQ-018`（可选 P2）**：轻量 Wishlist（想去清单）及地图空心虚线目标点。

---

## 5. 验证命令

```bash
cd backend && python3 -m pytest tests/test_atlas_phase2.py tests/test_atlas_phase1.py tests/test_share.py tests/test_stats.py tests/test_trips.py tests/test_models.py -v
cd frontend && npm run lint && npm run build
cd frontend && node src/services/atlasAggregates.test.mjs && node src/utils/formatTripDateRange.test.mjs && node src/utils/applyAction.test.mjs
./start.sh
```
