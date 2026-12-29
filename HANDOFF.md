# HANDOFF — Soul's Travel 当前态交接

> 更新时间：2026-12-30 · 当前阶段：**`[0.2.0-002]` 全站文案可读性优化已提交并上线：源码已推送至 `feature/profile-and-evaluation-v2`、`main` 与 `feat/travel-atlas-v2`（`5c6b97f`）；公开静态站已重新部署至 GitHub Pages（`gh-pages` `bb37a92`）并通过线上 `ego-browser` 只读核验（`PRODUCTION_VERIFIED`）；`CHANGELOG.md` 已发布 `[0.2.0-002]`。**

---

## 1. 当前基线与仓库状态

- **仓库路径**：`/Users/wangyl/Documents/Cursor/soul's travel`（远端：`xiulonnn-crypto/Soul-s-Travel`，`PUBLIC`）
- **当前分支**：`feature/profile-and-evaluation-v2`（GitHub 默认分支）
- **已推送源码基线（均对齐至 `5c6b97f`）**：
  - `3ef5401`（Phase 0：`fix(phase0): 统一有效游览国家口径并清理遗留蓝金样式`）
  - `5707702`（Phase 1：`feat(phase1): Travel Atlas 核心主页重构、公私双模与数据层抽象`）
  - `0734b56`（Phase 2：`feat(phase2): 路线里程、数字护照、脱敏分享页与 3:4 海报导出`）
  - `fd22d0f`（Phase 3：`feat(phase3): 白名单静态导出、Pages 部署配置与轻量 Wishlist`）
  - `39c65ab`（发版收尾：`docs(release): 发布 CHANGELOG [0.2.0] 并同步 HANDOFF 收尾态`）
  - `5c6b97f`（文案优化：`chore(copy): 优化全站用户文案可读性并发布 CHANGELOG [0.2.0-002]`）
  - 分支：`feat/travel-atlas-v2`、`feature/profile-and-evaluation-v2`、`main` 均快进对齐至 `5c6b97f` 并已推送。
- **GitHub Pages 部署态（`PRODUCTION_VERIFIED`）**：
  - 线上地址：`https://xiulonnn-crypto.github.io/Soul-s-Travel/`
  - 部署分支：`gh-pages`（commit `bb37a92`，基于 `22b8362` 增量更新，含 `.nojekyll`、`404.html`、`noindex,nofollow`、`atlas-data.json`）
  - 构建参数：`VITE_BASE=/Soul-s-Travel/ npm run build:public`（构建耗时 `47.3s`，`status: built`，`error: null`）
  - 线上复验（`ego-browser`）：`/`、`/stats`、`/trips`、`/trips/1`（桌面 `1440×900`）与 `/`（移动 `390×844`）新文案全部命中，旧术语黑名单 **0 命中**，`noindex,nofollow` 正常，**无横向溢出**。
- **本地数据文件**：`frontend/public/atlas-data.json` 已加入 `.gitignore`（`97,815 bytes` / gzip `18.7 KB`、权限 `0o644`）；`backend/travel.db` `PRAGMA integrity_check = ok` 且只读未改动（`wishlist_places` 表将在下次启动 Flask 执行 `init_db()` 时幂等创建）。
- **发版与工作区**：`CHANGELOG.md` 已将 `[Unreleased]` 正式晋升为 `[0.2.0]`（覆盖 Phase 0–3 与基线修复），本文件随收尾提交同步推送；`origin` 远端 URL 保持既有 SSH 配置未改动，推送通过 `gh` CLI HTTPS 凭证助手完成。

---

## 2. Phase 3 已完成事项与验证证据

### `REQ-017`：Pages 公开页白名单脱敏导出与部署配置
- `backend/scripts/export_public_atlas.py`：
  - 只读 URI 打开 SQLite（`file:<path>?mode=ro`），兼容无 `wishlist_places` 的旧库；
  - 严格按白名单导出 `schema_version` / `generated_at` / `profile`（含 `home_city` / `home_country` / `home_coord` / `home_coord_estimated`）/ `summary_expenses` / `trips`（含各 `leg` 的 `continent`、`is_sightseeing`、`lat`/`lng`/`coord_estimated` 与脱敏 `public_evaluation`）/ `wishlist`（剔除 `note` 与 `created_at`）；
  - `assert_no_leaks()`：顶层与 7 组嵌套白名单校验、`isinstance` 类型校验、大小写不敏感黑名单（含 `share_token`、`household_income`、`annual_travel_budget`、`budget`、`total_expense` in `trips[]`、`note` 等）、`is_public=false` / `is_deleted=true` / `status!='completed'` 行程 ID 拦截、全 DB `share_token` 子串扫描、`public_evaluation`/`trips`/`wishlist` 文本货币与消费层级扫描、`allow_nan=False`、`os.chmod(tmp_name, 0o644)` 原子写；支持 `--check-only` / `--dry-run` / `--pretty` / `--no-wishlist`；
  - 若 `hidden_single_trip_years == 1`，CLI 输出差值反推风险告警（保持与 `RULE-002` / `test_atlas_phase1.py:195` API 契约一致；当前真实库为 `0`）。
- `backend/routes/evaluation.py`：`_CURRENCY_RE` 补充双向 `RMB` 币种匹配。
- `backend/routes/stats.py`：`GET /api/stats/routes` 补返回 `home_country`（兼容海外常驻地）。
- `.gitignore`：新增忽略 `frontend/public/atlas-data.json`。
- `frontend/public/_redirects`（`/* /index.html 200`）与 `frontend/public/_headers`（`X-Content-Type-Options`、`Referrer-Policy`、`/atlas-data.json` `no-cache, must-revalidate`）。
- `frontend/vite.config.js` + `frontend/package.json` + `frontend/index.html`：
  - `loadEnv` 驱动 `VITE_BASE`（禁止相对 `./` 开头）、`VITE_PUBLIC_MODE`、`VITE_ALLOW_INDEX`；
  - `atlasMetaPlugin` 在公开构建默认注入 `<meta name="robots" content="noindex,nofollow" />` 并在 `closeBundle` 按 resolved `outDir` 自动复制 `index.html → 404.html`；
  - 新增 `npm run build:public`（缺失 `public/atlas-data.json` 时 fail-fast）。
- `frontend/src/App.jsx` + `dataClient.js` + `atlasAggregates.js`：
  - `BrowserRouter basename` 与 `fetch(`${import.meta.env.BASE_URL}atlas-data.json`)` 支持根路径及 GitHub Pages 子路径 `/<repo>/`；
  - 公开构建下 `/trips/new` 与 `/trips/:id/edit` 显式 `<Navigate to="/" replace />`（修复首轮 QA P1 落入 `/trips/:id` 的问题）；
  - `aggregateRoutes` 正确透传 `profile.home_country` 与 `profile.home_coord_estimated`。
- `docs/DEPLOY_PAGES.md`：Cloudflare Pages（Wrangler Direct Upload）与 GitHub Pages 部署、子路径、索引开关、下架与回滚指南。

### `REQ-018`：轻量 Wishlist（想去清单）
- `backend/models.py` + `backend/database.py` + `backend/routes/wishlist.py` + `backend/app.py`：新增 `WishlistPlace` 模型与 `/api/wishlist` CRUD（自动补大洲与坐标；`public_only=1` 写操作返回 `403`、读操作剔除 `note`/`created_at`；拒绝 `bool`/`float`/非数字字符串及越界年份与超长字段）。
- `frontend/src/components/stats/WorldFootprintMap.jsx`：修复 `routeCityDots` 过滤硬编码 `'中国'`（改用 `routes?.home_country`）；支持空心虚线圆点展示未解锁目标与 `escapeHtml` 转义 tooltip；点击可打开抽屉。
- `frontend/src/components/stats/WishlistDrawer.jsx` / `.css` + `Home.jsx` / `.css`：使用 `AntApp.useApp()` 消除静态 `message` 警告；公开态空清单隐藏触发按钮/图例/点位；`Home.jsx` 维护全生涯 `allVisitedCountries` 避免单年筛选态下抽屉误标「待解锁」。

### 视觉与测试收口
- `frontend/src/components/StatsChart.jsx` + `CompanionPie.jsx` + `Stats.css`：关闭环形图慢动画（`isAnimationActive={false}`）并补充 `.pie-legend-list` 色块图例与百分比列表（修复首轮 QA P2）。
- `backend/tests/test_atlas_phase3.py`：覆盖白名单导出、海外原点、`<2` 公开行程隐藏汇总、兼容无 `wishlist_places` 旧库、`assert_no_leaks` 8 类注入攻击（含 `share_token`、`total_expense`、`household_income`、单年柱、禁导 ID、货币、`cost.text`、`wishlist.note`、未知嵌套键、非 dict 元素、`RMB`）、Wishlist API 校验与 `public_only` 隔离。
- `frontend/src/services/atlasAggregates.test.mjs`：补充海外 `home_country` 与 `home_coord_estimated` 断言。

### 验证结果（均基于当前最终工作区实跑）
- **后端 pytest（7 文件）**：**`44 passed, 20 warnings`**（警告均为 SQLAlchemy 既有 `Query.get()` 提示）。
- **真实库导出**：`--check-only` 与正式导出均 **`PASS`**（`18 trips, 0 wishlist`, `97,815 bytes / 95.5 KB`, gzip `18.7 KB`, `MODE: 0o644`, `0` 缺失/估算坐标）。
- **静态聚合口径核对（与真实库 100% 一致）**：`18` 次、`20` 国、`55` 城、`4` 大洲、`129` 晚（含首尾 `147` 天）、`175,541 km`（`4.4` 圈，零估算）、均分 `85.9`、`scores_by_trip = 0`。
- **前端单测 / Lint / 三模构建**：3 份 Node 单测全过；`npm run lint` → **`0 errors, 0 warnings`**；私有构建、子路径构建（`VITE_BASE=/souls-travel/ --outDir dist-subpath` 含 `404.html`）与根路径 `build:public` 全部 **`PASS`**。
- **独立只读代码 Review（`standard-product-review`）**：首轮 `PASS`（附 3 P2 / 8 P3）→ 修复后二轮增量复核 **`PASS`**（全部闭环，无新引入回归）。
- **断后端纯静态 QA（`ego-browser` @ `http://127.0.0.1:4173`）**：首轮检出 `/trips/new` 重定向（P1）与环形图图例（P2）→ 修复后二轮增量复验 **`PASS`**（桌面 `1440×900` 与移动 `390×844` 全过；**`0` `console.error`、`0` `pageerror`、`0` `/api/*` 请求、`0` HTTP ≥ 400**；海报 SVG 与详情评价隐私黑名单 **0 命中**）。
- **线上生产验收（`ego-browser` @ `https://xiulonnn-crypto.github.io/Soul-s-Travel/`）**：**`PASS`**（`PRODUCTION_VERIFIED`）。`/`、`/atlas-data.json`、JS/CSS 资源均为 `HTTP 200` 且含 `noindex,nofollow`；`/trips`、`/timeline`、`/stats`、`/trips/1`、`/trips/new`、`/trips/1/edit` 通过 GitHub Pages `404.html` 机制正确渲染（后两者重定向回 `/Soul-s-Travel`）；桌面 `1440×900` 与移动 `390×844` 均无横向溢出；两张环图均渲染 `.pie-legend-list`；首页 3:4 海报 SVG（`900×1200`）与评价/JSON 隐私扫描零泄漏；**`0` `console.error`、`0` `pageerror`、`0` `/api/*`、0 非 Document HTTP ≥ 400**。

---

## 3. 阻塞与遗留备忘

- **无阻断项**。当前为 **`PRODUCTION_VERIFIED`**（GitHub Pages 已上线）。
- **待用户按需决策的边界项**：
  1. **单程年份差值反推策略（`RULE-002`）**：当前真实库 `hidden_single_trip_years = 0`（无风险）；未来若某新年份仅有 `1` 次公开行程，`export_public_atlas.py` 会告警提示 `total_expense - sum(by_year)` 可反推该年总额。
  2. **公开行程详情粒度确认**：`/trips/1` 当前保留航班号/时刻（如 `FD531 00:10-02:10`）与酒店名称（不含价格/订单号），如希望进一步收紧可在导出器中裁剪。
- **极微 P3 备注（非阻断）**：
  - 移动端 `390×844` `/stats`「同行方式分布」右侧 SVG 外标签 `家庭/多人 11%` 略有裁切（下方 `.pie-legend-list` 完整可读）；
  - `/trips/1` 缅甸评价末尾既有数据推荐文案 `推荐下一站: 牛津`（非部署缺陷）；
  - `Home.jsx` 在单年筛选态切换私有/预览模式时 `allVisitedCountries` 沿用切换前集合直到切回「全部」；
  - `export_public_atlas.py` 若收到非 dict 的 `dimensions` 可补类型违例；`wishlist.py` 的 `isdigit()` 可收紧为 `isascii() and isdigit()`；
  - `TripDetail` 头部 emoji 与文案间距及海报弹窗在 `<850px` 高度视口的留白可按需微调。

---

## 4. 下一步

1. 后续本地使用 `./start.sh` 启动后端时，`init_db()` 将自动幂等创建 `wishlist_places` 表，即可在首页「想去清单」中维护未来目标目的地。
2. 日常更新线上主页：本地整理行程（确认 `is_public`）→ `python3 backend/scripts/export_public_atlas.py` → `cd frontend && VITE_BASE=/Soul-s-Travel/ npm run build:public` → 将 `frontend/dist`（含 `.nojekyll`）更新至 `gh-pages` 分支（详见 [docs/DEPLOY_PAGES.md](docs/DEPLOY_PAGES.md)）。
3. 后续如有新增改动写入 `CHANGELOG.md` 的 `[Unreleased]`，推送时 `.githooks/pre-push` 将基于 `[0.2.0-002]` 自动递增至 `[0.2.0-003]`。

---

## 5. 验证命令

```bash
cd backend && python3 -m pytest tests/test_atlas_phase3.py tests/test_atlas_phase2.py tests/test_atlas_phase1.py tests/test_share.py tests/test_stats.py tests/test_trips.py tests/test_models.py -v
python3 backend/scripts/export_public_atlas.py --check-only
cd frontend && npm run lint && npm run build:public && npm run preview
cd frontend && node src/services/atlasAggregates.test.mjs && node src/utils/formatTripDateRange.test.mjs && node src/utils/applyAction.test.mjs
```
