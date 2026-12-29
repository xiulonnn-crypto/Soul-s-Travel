# HANDOFF — Soul's Travel 当前态交接

> 更新时间：2026-12-29 · 当前阶段：**Phase 1（Travel Atlas 核心主页重构 + 公私双模 + 数据层抽象）已完成并通过独立代码 Review 与 `ego-browser` 实时 QA 验收（均 `PASS`）；待用户确认提交 `feat/travel-atlas-v2` 并启动 Phase 2。**

---

## 1. 当前基线与仓库状态

- **仓库路径**：`/Users/wangyl/Documents/Cursor/soul's travel`
- **当前分支**：`feat/travel-atlas-v2`
- **基线提交**：`3ef5401`（Phase 0 已提交：`fix(phase0): 统一有效游览国家口径并清理遗留蓝金样式`，未 push）
- **当前工作区**：包含 Phase 1 全部未提交改动（32 个已跟踪文件修改 + 11 个新增文件，待用户授权后提交）
- **本地备份**：
  - Phase 0 前备份：`/Users/wangyl/.gemini/antigravity/brain/b188f4b5-50ac-4110-a043-2c3d5e419071/scratch/travel.db.bak`
  - Phase 1 迁移前备份：`/Users/wangyl/.gemini/antigravity/brain/20eaebb1-489b-4c73-ad60-936a3db50fbc/scratch/travel.db.bak`
- **本地数据库状态（`backend/travel.db`）**：已完成幂等增量迁移（新增 `trips.tagline/tags/is_featured/is_public`、`user_profiles.display_name/bio/home_city`），真实记录完整无损（18 次已完成行程、20 国、55 城、4 大洲、129 晚 / 含首尾 147 天、地球覆盖率 `10.3%`、19 份评价缓存、243 笔费用；其中 1 条已软删测试行程仍保留）。

### 本轮口径与设计确认结论
- 视觉与信息密度：按已审定 `travel-atlas-ui-draft.html`（B 方案纯数据与排版美学，无照片依赖）。
- 天数口径：KPI 与卡片主数值显示差值晚数（`129 晚`），副标题标注含首尾自然日（`含首尾 147 天`，与热力矩阵 `RULE-005` 完全一致）。
- 存量 ESLint：已随本轮改动一并清零（`0 errors, 0 warnings`）。

---

## 2. Phase 1 已完成事项与验证证据

### 后端（`REQ-004`、`REQ-006`、`REQ-007`、`REQ-009`、`REQ-011`、`RULE-001`–`RULE-005`）
- `backend/database.py`：新增 `_migrate_add_atlas_columns()` 幂等迁移。
- `backend/models.py`：`Trip` 扩展 `tagline` / `tags` / `is_featured` / `is_public` 及 `valid_countries` / `valid_cities` / `valid_continents` / `days_diff` / `days_inclusive` / `is_sightseeing` / `redact_expense`；`UserProfile` 扩展 `display_name` / `bio` / `home_city` 与 `to_public_dict()`。
- `backend/routes/profile.py`：新增 `GET /api/profile/public`（白名单非敏感字段），`PUT /api/profile` 支持更新名片字段。
- `backend/routes/evaluation.py`：新增 `redact_evaluation_for_public()`（剥离 `profile_context`、`占年度预算` 等敏感标签、`作为已探访…旅行者` 与消费层级词、前/后置多币种金额）；`GET ?public_only=1` 无缓存时纯只读返回 `null` 不写库；`POST ?public_only=1` 返回 `403`；`GET/POST` 均补 `is_deleted` 校验。
- `backend/routes/trips.py`：支持 `?public_only=1`、`?year=` 非法返回 `400`；`PUT /api/trips/<id>` 增加子表快照对比，纯元信息修改保留评价缓存并保留 `leg_id`/`trip_day_id`；新增 `PATCH /api/trips/<id>/meta`、`POST /api/trips/batch-meta`、`POST /api/trips/draft-meta`（本地规则草拟，`_parse_tags` 容错非法 JSON）。
- `backend/routes/stats.py`：全部端点支持 `?year=YYYY`（非法 `400`）与 `?public_only=1`；新增 `GET /api/stats/rhythm`（跨月含首尾逐日拆分）；`highlights` 新增 `most_cities` / `most_visited_country`；`destinations` 新增 `country_details`；公开态单行程年份在 `overview` 与 `expenses` 中均抑制金额总额与 `by_category` 防反推。
- `backend/tests/test_atlas_phase1.py`：新增全面回归覆盖（含 `RULE-002` 防泄漏、`RULE-005` 跨月 `4+4`、元信息保存保缓存、脏 JSON 容错等）。

### 前端（`REQ-003`–`REQ-012`、`RULE-002`–`RULE-006`）
- 数据层与隐私上下文：`frontend/src/context/viewMode.js` + `ViewModeContext.jsx`、`frontend/src/services/atlasAggregates.js`（+ Node 单测）、`frontend/src/services/dataClient.js`、`frontend/src/services/api.js`；支持 `VITE_PUBLIC_MODE=true` 静态构建与本地「私有 / 预览中」一键切换。
- 首页 `/`（`Home.jsx`）：个人名片 Hero + 年份切换器 + 5 项 KPI 条 + 世界足迹与地图双向联动（`WorldFootprintMap.jsx`：`ResizeObserver` 动态尺寸、边界钳制避让、选中态金环高亮、`<640px` 隐藏常驻重叠标签）+ `CountryFootprintDrawer.jsx`（移动端底部 Sheet）+ `RhythmHeatmap.jsx`（空年折叠、横向滚动）+ 可点击 `HighlightTimeline.jsx` + 纯排版书脊 `TripCard.jsx` 与排序切换。
- 统计页 `/stats`（`Stats.jsx`）：移除重复大地图，公开态展示宏观汇总与 ≥2 次年份并隐藏单程图表，私有态保留全量财务图表。
- 档案库 `/trips`（`TripList.jsx` + `BatchMetaDrawer.jsx`）与 `/timeline`（`Timeline.jsx` + `TimelineNode.jsx`）：画册卡片/编年时间线双视图、多维筛选、失败重试纸卡、批量文案整理抽屉（`wasOpen` 门控防刷丢编辑）。
- 详情与表单：`TripDetail.jsx`（有效路线链、公开态无开销明细与编辑按钮）、`TripEvaluation.jsx`（`requestKey` 消除切换模式旧文本闪烁）、`ProfileDrawer.jsx`、`TripForm.jsx`、`TripEditor.jsx`；`ChatPanel.jsx` 清理未用 `fileInputRef`；`index.html` 补内联 SVG favicon。

### 验证结果（均基于当前最终工作区实跑）
- **后端回归**：定向 `test_atlas_phase1.py` / `test_stats.py` / `test_trips.py` / `test_models.py` → **`33 passed`**（全量此前已跑 `556 passed, 118 skipped`）。
- **前端单测**：`atlasAggregates.test.mjs`、`formatTripDateRange.test.mjs`、`applyAction.test.mjs` → **全过**。
- **代码质量与构建**：`npm run lint` → **`0 errors, 0 warnings`**；`npm run build` → **PASS (`2.96s`)**；`VITE_PUBLIC_MODE=true npm run build` → **PASS (`5.10s`)**（临时 `dist-public` 已清理）。
- **独立代码 Review（`standard-product-review`）**：二轮复核 **`PASS`**（原 3 项 P1、5 项 P2、6 项 P3 全部闭环）。
- **真实浏览器 QA（`ego-browser`）**：二轮复验 **`PASS`**（桌面 `1440×900` 与移动 `390×844` 全过；`0` console error、`0` HTTP ≥400；`/trips/13` 脱敏评价与页面全文 0 命中 `¥`/`￥`/`元`/`占年度预算`/`品质型`/`高端型`/`消费层级`/`作为已探访`）。

---

## 3. 阻塞与已知非阻塞 P3（留待 Phase 2 顺手收口）

- **无阻断项**。当前仅待用户决定是否将 Phase 1 提交至 `feat/travel-atlas-v2`。
- **备案 P3（非阻塞）**：
  1. `backend/routes/evaluation.py`：`_PRIVATE_TAG_RE`/`_SUMMARY_PROFILE_RE` 可补充 `实惠|舒适` 两档词表（当前库为 `品质型` 已拦截）。
  2. `frontend/src/components/stats/WorldFootprintMap.jsx`：`overlapCount === 0` 分支补 `bestOverlap = 0`，外层改为 `if (bestOverlap === 0) break`。
  3. `frontend/src/components/BatchMetaDrawer.jsx`：冷启动直链 `/trips?open=meta` 若数据尚未到达可允许补种一次。
  4. `frontend/src/pages/Home.jsx`：切换至预览态后若 `availableYears` 为完全空数组时重置 `selectedYear = 'all'`。
  5. 移动端细节：热力图折叠行文字在 `560px` 横滑容器内居左/黏贴避免未滑前截断；Hero 标题防孤字换行；`Japan` 选中引线在窄屏横跨略长。
  6. 既定延期：`backend/routes/share.py`（Phase 2 `REQ-015`）；公开列表中 `share_token` 在 Phase 3 导出白名单剔除。

---

## 4. 下一步（Phase 2 & 3）

对照 PRD [docs/superpowers/specs/2026-12-29-travel-atlas-redesign-prd.md](docs/superpowers/specs/2026-12-29-travel-atlas-redesign-prd.md)：
- **Phase 2（`REQ-013`–`REQ-016`）**：本地 `city_coords.json` + 航线大圆弧线/累计里程、数字护照印章墙、`TripDetail`/`ShareView` 单程路线小地图与 `highlights` 高亮、`/stats` 历年五维评分进化折线、年度/生涯海报导出（PNG/SVG）。
- **Phase 3（`REQ-017`–`REQ-018`）**：`export_public_atlas.py` 白名单脱敏导出脚本 + 防泄漏断言 + Cloudflare Pages / GitHub Pages 部署配置（`_redirects` / `404.html`）+ 轻量 Wishlist。

---

## 5. 验证命令

```bash
cd backend && python3 -m pytest tests/test_atlas_phase1.py tests/test_stats.py tests/test_trips.py tests/test_models.py -v
cd frontend && npm run lint && npm run build
cd frontend && node src/services/atlasAggregates.test.mjs && node src/utils/formatTripDateRange.test.mjs && node src/utils/applyAction.test.mjs
./start.sh
```
