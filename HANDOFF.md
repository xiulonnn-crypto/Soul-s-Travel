# HANDOFF — Soul's Travel 当前态交接

> 更新时间：2026-12-29 · 当前阶段：**Phase 0 已完成并暂停，待用户审阅新设计稿后启动 Phase 1**。

---

## 1. 当前基线与仓库状态

- **仓库路径**：`/Users/wangyl/Documents/Cursor/soul's travel`
- **基线提交**：`83fa7b2`（已提交至 `feature/profile-and-evaluation-v2`，含原 55 项改动 + `HANDOFF.md` + PRD）
- **当前工作分支**：`feat/travel-atlas-v2`（基于 `83fa7b2`，当前含 Phase 0 未提交修改，待确认后提交）
- **冗余文件**：已删除 `backend/soul_travel.db`（0 字节空库）与 `frontend/package-lock 2.json`（旧锁副本）
- **依赖状态**：后端已通过 `pip3 install --user --prefer-binary "cryptography<44"` 补齐 8 个缺失包；前端已执行 `npm ci --include=optional` 恢复 `.bin`
- **本地备份**：修复 `backend/travel.db` 前的原始副本存于 `/Users/wangyl/.gemini/antigravity/brain/b188f4b5-50ac-4110-a043-2c3d5e419071/scratch/travel.db.bak`

### 真实数据核定基线（`backend/travel.db`，Phase 0 修复后）
- **已完成行程**：18 次（`2019-04-27` ~ `2026-09-25`；另有 1 条已软删测试行程）
- **有效游览国家**：**20 国**（地球覆盖率 `10.3%`，已排除文莱/德国/卡塔尔纯中转与北京/香港/广州返程）
- **有效游览城市**：**55 城** · **4 大洲**
- **总天数（`end_date - start_date` 口径）**：129 天（注：与 PRD 早期手算含首尾的 149 天口径不同，Phase 1 前可与设计稿一并核定）
- **总花费（已完成行程汇总）**：`¥676,806.73`（次均 `¥37,600.37`）
- **一致性校验**：`overview.total_countries` = `destinations.countries` = `user_profiles.visited_countries_cities` = `20`，完全一致

---

## 2. Phase 0 已完成事项与证据

1. **纯机场/中转识别与公共口径（`backend/services/evaluator.py`）**：
   - 新增 `_TRANSIT_ACTIVITY_RE` / `_is_transit_only_activity()`（拦截纯机场、转机、接送机占位活动）与 `_AIRPORT_TO_AIRPORT_RE`（修复含时刻与连字符的跨国机场段未被 `_is_transit_day` 识别的问题，如 Trip 13 多哈中转）。
   - 导出公共函数 `is_sightseeing_leg(leg)`。
2. **统计口径与同步修复（`backend/routes/stats.py`、`backend/routes/trips.py`）**：
   - `stats.py` 全部端点（`overview`、`destinations`、`highlights`、`expense_stats`）接入 `is_sightseeing_leg` 并排除 `[待确认]` 与非 `completed` 行程。
   - `_sync_visited_destinations()` 复用 `is_sightseeing_leg` 并过滤 `[待确认]` 国家/城市。
3. **真实库修复与重算（`backend/travel.db`）**：
   - Trip 17（`202602埃及10日游`）`legs.id=110`（索马湾）`country` 从 `[待确认]` 修正为 `埃及`。
   - 刷新 `user_profiles.visited_countries_cities`（移除 `[待确认]` 与 `卡塔尔`，精准为 20 国）。
   - 按 `routes.evaluation._build_past_visited` 重算 Trip 13 与 Trip 17 评价缓存：Trip 13 从 `82 → 92`（移除 `多哈` 城市评价），Trip 17 为 `82`（按当前基线评估器重算结果，原旧缓存为 83）。
4. **旧样式清理与规范同步**：
   - 清理 [Stats.css](frontend/src/pages/Stats.css) 上半段废弃选择器（`.world-grid`、`.continent-cards`、旧蓝 `#b3e5ff` / `rgba(0,153,255,0.22)`），打包 CSS 从 `37.30 kB` 收敛至 `34.59 kB`。
   - 修复 [TripForm.css](frontend/src/components/TripForm.css) 第 41 行旧蓝 focus 阴影为暖赭金。
   - 更新 [CLAUDE.md](CLAUDE.md) 视觉规范为 Travel Atlas 纸面令牌。
5. **验证结果**：
   - 后端全量测试：`551 passed, 118 skipped, 8 warnings in 29.60s`（新增 5 个回归用例，覆盖纯机场中转、度假停留、非 completed 过滤与 `[待确认]` 同步跳过）。
   - 前端构建：`npm run build` PASS（`6.99s`，CSS `34.59 kB`）。
   - 存量 ESLint（未改动的 5 个文件，Phase 0 未碰）：`ChatPanel.jsx`、`ProfileDrawer.jsx`、`TripEvaluation.jsx`、`TripForm.jsx`、`TripEditor.jsx` 共 5 errors / 4 warnings（React 19 `set-state-in-effect` 与 unused `fileInputRef`）。

---

## 3. 阻塞 / 待用户确认（暂停点）

- **当前暂停等待用户审阅新设计稿**（PRD：[docs/superpowers/specs/2026-12-29-travel-atlas-redesign-prd.md](docs/superpowers/specs/2026-12-29-travel-atlas-redesign-prd.md)）。
- Phase 1 启动前建议顺手确认：
  1. 是否先将当前 Phase 0 修改提交至 `feat/travel-atlas-v2`？
  2. 首页“旅行天数”口径：保持 `end_date - start_date`（实测 129 天）还是统一改为含首尾自然日（与热力矩阵 `RULE-005` 一致）？
  3. 5 个存量 ESLint error 是否在 Phase 1 触碰相关组件时顺带修掉？

---

## 4. 下一步（审稿通过后启动 Phase 1）

严格对照 PRD `REQ-003` ~ `REQ-012` 与 `RULE-002` ~ `RULE-006`：
1. 数据库增量迁移与 `/api/stats/*` `?year=YYYY` 筛选 + 跨年旅行节律热力矩阵接口。
2. 前端 `frontend/src/services/dataClient.js` 双数据源抽象 + `展示预览 / 私有模式` 隐私上下文。
3. 首页 `/` Travel Atlas 重构 + 统计页 `/stats` 权限分层重构 + `/trips` 升级与批量整理抽屉。

---

## 5. 验证命令

```bash
cd backend && python3 -m pytest tests/ -v
cd frontend && npm run lint && npm run build
./start.sh
```
