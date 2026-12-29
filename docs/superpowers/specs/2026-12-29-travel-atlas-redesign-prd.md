# Soul's Travel v0.2 产品改版完整方案（PRD）：个人旅行总结主页（Travel Atlas）

- **状态**：`approved（G1/G2 方向与范围已确认，待新会话进入 Phase 0 基线收口与 Phase 1 研发）`
- **目标定位 / 平台 / 语言**：个人旅行档案与总结主页（Travel Atlas）· 本地工作台（Flask + SQLite）+ 公网静态公开页（Cloudflare Pages / GitHub Pages）· 简体中文（英文小型排版索引）
- **设计基线**：仓库 `/Users/wangyl/Documents/Cursor/soul's travel` · 分支 `feature/profile-and-evaluation-v2` · 最新提交 `ef40d9b`（工作区另有 55 项待收口修改）· 视觉令牌基线 [DESIGN.md](../../../DESIGN.md) 与 [AtlasTheme.css](../../../frontend/src/AtlasTheme.css)
- **研发交付模式**：FULL（涉及核心路由/首页整页重画、公私双模与 Pages 静态导出、统计口径统一）
- **三段预算估算（70% 预警，按 Phase 0 + Phase 1 首期范围）**：
  - 设计细化（含本 PRD 与 Phase 1 交互微调）：已完成（~30m）
  - 开发实现（Phase 0 收口 + Phase 1 核心主页与数据层抽象）：预计 1–2 个常规 5 小时周期（约 120–180m 活跃编码，净新增 Token 估算 ≤180k；达到 70% 时按阶段落盘 `HANDOFF.md` 切会话）
  - 独立 Review + QA 回归（L2 风险，含真实构建、单测、公开/私有双模防泄漏校验）：预计 30–45m（净新增 Token 估算 ≤60k）

---

## 1. 背景、用户与市场验证

### 1.1 问题与现状实测（事实）
1. **已有资产厚度足够**：实测本地数据库 [travel.db](../../../backend/travel.db) 已沉淀 **18 次已完成行程**（2019-04 至 2026-10，横跨近 8 年；2019 年 2 次、2023 年 2 次、2024 年 5 次、2025 年 6 次、2026 年 3 次）、**64 个城市站点、149 天行程、242 笔费用、18 份完整五维评价（均分 85.4，范围 75–93）**。
2. **首页与“个人旅行总结主页”目标严重错位**：
   - [Home.jsx](../../../frontend/src/pages/Home.jsx) 仅 54 行（4 个通用指标 pill + 最近 5 张行程卡），无个人名片、无地图、无生涯叙事、无年度总结，且与 [TripList.jsx](../../../frontend/src/pages/TripList.jsx) 高度重合；
   - 真正具备总结主页气质的生涯叙事、世界足迹、世界地图与旅行之最全部沉在导航第 4 格 [Stats.jsx](../../../frontend/src/pages/Stats.jsx) 里。
3. **无公网展示能力且公私混杂**：
   - 首页直接暴露总花费，[ProfileDrawer.jsx](../../../frontend/src/components/ProfileDrawer.jsx) 存有税后年薪/家庭年预算等敏感信息，[ShareView.jsx](../../../frontend/src/pages/ShareView.jsx) 仅支持单次行程纯文本日程列表；本地 Flask + SQLite 无法直接对外作为个人旅行主页访问。
4. **纯文本/数据资产占比高，照片依赖低**：
   - 数据库中 `cover_image` 填充率 **0/18（0%）**，`TripDay.highlights` 填充率 **6/149（4%）**，`Trip.description` 均长 **15.7 字**。用户已明确选择 **纯数据与排版美学路线（不依赖照片）**。
5. **底层口径分裂与交互断层**：
   - [models.py](../../../backend/models.py) 已调用 `_is_non_sightseeing_leg()` 过滤纯转机与返程家乡（如卡塔尔、文莱、返程北京），但 [stats.py](../../../backend/routes/stats.py) 未接入过滤，导致世界地图与“解锁地球 %”虚高；
   - [WorldFootprintMap.jsx](../../../frontend/src/components/stats/WorldFootprintMap.jsx) 不可点击联动行程且标签偏移硬编码；[HighlightTimeline.jsx](../../../frontend/src/components/stats/HighlightTimeline.jsx) 6 张亮点卡不可点击跳转详情。

### 1.2 市场高星项目对标与差异化护城河
| 参考对象 | 体量/属性 | 核心借鉴机制 | 不照搬项 |
|---|---|---|---|
| `liketrek/TREK` | ~16.7k ⭐ | 旅行档案与可阅读故事化排版 | 多人协作、打包清单、酒店预订 |
| `Freika/dawarich` | ~11.3k ⭐ | 探索度统计、累计里程（绕地球圈数）、地图多视图 | 7×24 手机后台 GPS 持续定位采集 |
| `yihong0618/running_page` | ~4.6k ⭐ | **本地管理 + 静态构建一键发布 Pages 公网主页**、跨年热力矩阵、SVG 海报 | 依赖运动手环自动定时拉取 |
| `open-wanderer/wanderer` | ~4.1k ⭐ | 主题标签/合集与行程级公私可见性控制 | GPX 海拔曲线与 ActivityPub 联邦社交 |
| `seanmorley15/AdventureLog` | ~4.0k ⭐ | **数字护照（World Travel Book）**、公开个人主页、Wishlist 对比 | 偏手工逐点 Pin 录入 |
| `itskovacs/trip` | ~2.0k ⭐ | **地图 ↔ 行程双向联动** | 出行前碎片化 POI 收藏 |
| `johanohly/AirTrail` | ~1.7k ⭐ | **航线大圆弧线地图**、**Year-in-Review 年度总结**、公开只读主页 | 仅限民航维度，无地上深度复盘 |
| `journey-atlas` / `Polarsteps` / `Flighty` | 编辑部地图 / 商业标杆 | 杂志纸面美学 + 护照印章仪式感 + 年报分享卡片 | 商业闭源、强依赖照片流 |

**Soul's Travel 差异化价值主张（唯一组合）**：
> **AI 多模态零摩擦录入（穷游 PDF/截图/链接/对话）** × **本地五维专业行程复盘** × **纯数据与编辑部纸面美学（Travel Atlas）** × **脱敏静态公开主页（Pages 零成本公网发布）**。

### 1.3 已确认的核心产品决策（2026-12-29 用户拍板）
1. **公开形态**：支持 **Pages 静态公开页**（可零成本部署至 Cloudflare Pages / GitHub Pages 对外展示个人旅行总结主页）。
2. **视觉与内容路线（B 方案）**：**纯数据与排版美学，不依赖照片**——深耕纸面画册、衬线字体、地理地图、航线、数字护照邮戳、热力矩阵与精炼文字，不引入照片上传/图床负担。
3. **金额与隐私红线**：**公开页及展示模式中，隐藏每次行程的具体花费金额（含单程账单明细、单程金额对比图与“最贵/最省”单程之最）；统计页允许展示宏观汇总消费数据（总花费、次均花费、年度汇总、类别占比汇总）**；家庭收入/年预算等个人背景字段永不导出到公开页。
4. **分期路线**：严格按 **Phase 0（基线收口 + 口径修复）→ Phase 1（核心主页重塑 + 数据层抽象）→ Phase 2（航线/护照/年报海报/详情升级）→ Phase 3（Pages 静态导出发布自动化 + Wishlist）** 稳步推进。

---

## 2. 目标、范围、需求清单与非目标

### 2.1 分期范围与核心页改造边界

| 路由 / 模块 | 现状角色 | 目标角色 | 改造边界 | 阶段 |
|---|---|---|---|---|
| `/`（Home） | 4 个 KPI + 最近 5 张卡 | **Travel Atlas 个人旅行总结主页**（名片 Hero + 全生涯/年度切换 + 交互地图↔国家抽屉 + 跨年热力矩阵 + 可点击之最 + 精选画廊） | **整页重画**（UI-L2） | Phase 1 |
| `/trips`（TripList） | 行程卡片网格 + 简单筛选 + 个人背景抽屉 | **旅程档案库**（内置「画册卡片 / 编年时间线」双视图 + 多维筛选：年份/大洲/国家/标签/评分） | **局部增量**（UI-L1） | Phase 1 |
| `/timeline`（Timeline） | 按年分组垂直时间轴 | 保留路由兼容（渲染时间线视图或平滑复用档案库时间线组件，丰富目的地/天数/评分印章） | **局部增量**（UI-L1） | Phase 1 |
| `/stats`（Stats） | 首屏地图 + 全部图表杂糅 | **统计洞察页**（公开态展示宏观汇总统计；本地工作台态保留全部单程财务对比、人均日趋势及新增历史评分进化） | **整页重构**（UI-L1/L2） | Phase 1（重构）+ Phase 2（评分进化） |
| `/trips/:id`（TripDetail） | Hero + 行程/开销/评价三 Tab | **单程旅行档案页**（顶部增加一句话回忆/标签/P1路线小地图；公开态隐藏开销明细 Tab 与金额敏感项） | **局部增量**（UI-L1） | Phase 1（隐私适配）+ Phase 2（路线图） |
| `/share/:token`（ShareView） | 极简纯文本日程 | 复用公开态单程档案排版（纸面风 + 路线摘要 + 可选评分章，隐藏具体金额） | **局部增量**（UI-L1） | Phase 2 |
| `/trips/new` & `/edit` | AI 聊天 + 表单分屏 | 保留核心录入体验；在基本信息增加 `tagline`（一句话回忆）、`tags`、`is_featured`、`is_public` | **局部增量**（UI-L1） | Phase 1 |
| **Pages 静态导出工具** | 无 | CLI 一键脱敏导出 `atlas-data.json` + 构建纯静态 `dist` 部署 Cloudflare Pages / GitHub Pages | **新增能力** | Phase 1（前端数据层解耦）→ Phase 3（导出脚本与 CI/部署指南） |

### 2.2 完整需求清单（REQ）

| REQ-ID | 阶段 | 优先级 | 范围 | Blocking | 需求摘要 |
|---|---|---|---|---|---|
| `REQ-001` | Phase 0 | P0 | in | true | 仓库基线收口：审核提交现存 55 项改动，清理 `backend/soul_travel.db`、`frontend/package-lock 2.json`、`Stats.css` 废弃样式，更新 `CLAUDE.md` 视觉规范 |
| `REQ-002` | Phase 0 | P0 | in | true | 统一“有效游览国家/城市”统计口径：`stats.py` 全部端点复用 `_is_non_sightseeing_leg()` 排除纯过境与返程终点（如文莱、卡塔尔、返程北京） |
| `REQ-003` | Phase 1 | P0 | in | true | 首页 `/` 重构为 **Travel Atlas 个人旅行总结主页**：个人名片 Hero（称呼/旅行宣言/常驻城/叙事标题）+ 核心成就数字条（按模式脱敏） |
| `REQ-004` | Phase 1 | P0 | in | true | 首页 **全生涯 / 单年份切换器**（`全部` / `2026` / `2025` / `2024` / ...）：切换后首屏叙事、指标、地图点位、洲分布、热力高亮、亮点与旅程列表同步切换为年度总结视角 |
| `REQ-005` | Phase 1 | P0 | in | true | **世界地图 ↔ 国家足迹抽屉双向联动**：点击地图国家圆点或左侧国家芯片弹出国家足迹抽屉（历次到访、城市清单、对应行程卡直达详情）；改造标签布局避免硬编码 13 国之外的未来新国家重叠 |
| `REQ-006` | Phase 1 | P0 | in | true | **跨年旅行节律热力矩阵**（纯排版可视化）：纵轴年份 × 横轴 1–12 月，以纸面赭金色阶展示各月在途天数，hover/点击查看当月行程并可跳转 |
| `REQ-007` | Phase 1 | P0 | in | true | **可点击「旅行之最」Bento**：全卡支持点击跳转 `/trips/:id`；私有模式保留完整 6 项，公开/展示模式隐藏“最贵/最省”，替换为“最多城市 / 最常复访国”等非金额亮点 |
| `REQ-008` | Phase 1 | P0 | in | true | **精选旅程画廊（纯排版增强）**：支持「精选置顶 / 最近出发 / 最高评分」排序切换；TripCard 强化纸面排版（书脊色+目的地+城市数+一句话回忆 `tagline` + 主题标签 + 评分邮戳），展示/公开模式下隐藏卡片金额 |
| `REQ-009` | Phase 1 | P0 | in | true | **展示模式 / 私有模式一键切换 + `dataClient` 数据层抽象**：本地顶栏/侧栏支持即时预览公开展示效果；前端所有只读页面统一通过 `dataClient` 读取数据（无缝支持本地 API 与未来 Pages 静态 JSON 双数据源） |
| `REQ-010` | Phase 1 | P0 | in | true | **统计页 `/stats` 重构与口径分层**：移除与首页重复的大地图首屏，聚焦深度统计；展示/公开模式仅呈现**汇总级消费数据**（总花费、次均、年度汇总、类别占比），隐藏单程金额对比与单程人均日明细；本地模式保留完整财务分析 |
| `REQ-011` | Phase 1 | P0 | in | false | **档案元信息扩展与快捷整理抽屉**：数据模型增量支持 `display_name`/`bio`/`home_city` 与 `tagline`/`tags`/`is_featured`/`is_public`；提供轻量批量整理抽屉（可一键用规则/AI 为 18 次历史行程草拟一句话回忆与标签） |
| `REQ-012` | Phase 1 | P0 | in | false | **旅程档案库 `/trips` 升级**：内置「画册卡片 / 编年时间线」切换器与多维筛选（状态、年份、大洲、国家、标签、评分区间），公开模式自动隐藏“新建行程”与“个人背景”敏感入口 |
| `REQ-013` | Phase 2 | P1 | in | false | **纯本地地理坐标基准 + 航线弧线与累计里程**：为常见及已访城市补充 `lat/lng`，首页地图支持「坐标点位 / 航线弧线 / 国家着色」三视图切换，成就条新增“累计跨越公里数（约绕地球 X 圈）” |
| `REQ-014` | Phase 2 | P1 | in | false | **数字旅行护照（Passport Stamps）**：纯 CSS/SVG 排版生成按首访时间排序的国家邮戳印章墙（国家名、首访年月、累计到访次数、大洲印泥色），点击直达国家抽屉 |
| `REQ-015` | Phase 2 | P1 | in | false | **单程故事页与分享页排版升级 + 历史评分进化**：`TripDetail` 与 `ShareView` 新增单程城市连线迷你图、高亮 `TripDay.highlights`、展示个人历史均值对比；`/stats` 本地态新增“历年五维评分进化折线” |
| `REQ-016` | Phase 2 | P1 | in | false | **年度 / 生涯旅行总结海报导出（PNG / SVG）**：纯前端导出 3:4 纸面风长图海报（含地图剪影、国家数、解锁地球%、热力条与年度关键词，严格遵循单程金额隐藏规则） |
| `REQ-017` | Phase 3 | P1/P2 | in | true（Pages 里程碑） | **Pages 公开页静态导出器与发布流水线**：提供 `export_public_atlas.py` 脚本按白名单导出脱敏 `atlas-data.json` + Vite `VITE_PUBLIC_MODE=true` 纯静态构建 + SPA fallback（`_redirects` / `404.html`），一键部署 Cloudflare Pages / GitHub Pages |
| `REQ-018` | Phase 3 | P2 | in | false | **轻量 Wishlist（想去清单）**：维护想去国家/城市，地图以空心虚线坐标展示“未解锁目标”，与已访问足迹同屏呼应 |

### 2.3 明确非目标（Non-Goals）
- ❌ **不做照片上传、图床管理、EXIF 同步或 Immich 集成**（用户已选定 B 方案：纯数据与排版美学）。
- ❌ **不做 24/7 手机后台 GPS 持续定位追踪**。
- ❌ **不做多人实时协同编辑、AA 分摊、打包清单或机酒预订**。
- ❌ **不做多用户账号体系、公开评论区或社交关注流**（保持个人单主理人极简形态）。
- ❌ **不在公开页运行后端服务器或暴露 SQLite**（Pages 模式为 100% 静态资源）。

---

## 3. 信息架构、交互与 UI 追溯

### 3.1 双运行态信息架构图

```mermaid
flowchart TD
    subgraph Workspace ["本地工作台模式（Flask + SQLite · 完整读写）"]
        WNav["侧栏/底栏：主页 / · 档案 /trips · 统计 /stats · 新建 + 展示预览开关"]
        WHome["/ Travel Atlas 个人旅行总结主页"]
        WArchive["/trips 档案库（卡片/时间线双视图 + 多维筛选 + 批量整理）"]
        WStats["/stats 完整统计与复盘（汇总 + 单程开销对比 + 评分进化）"]
        WDetail["/trips/:id 行程详情（行程 / 开销明细 / 行程评价 + 编辑删除）"]
        WEditor["/trips/new & /edit AI 多模态录入工作台"]
        WProfile["ProfileDrawer（个人财务画像 + 公开名片设置）"]
    end

    Export["export_public_atlas.py（白名单脱敏导出）"]
    StaticJSON["public/atlas-data.json（零单程金额 / 零财务画像）"]

    subgraph Pages ["Pages 公开主页模式（VITE_PUBLIC_MODE=true · 纯静态只读）"]
        PNav["极简顶栏/侧栏：主页 / · 档案 /trips · 统计 /stats（无新建/无编辑/无背景抽屉）"]
        PHome["/ 个人旅行总结公开主页（隐藏单程金额，保留地图/热力/护照/精选）"]
        PArchive["/trips 公开旅程档案库（卡片无金额 + 时间线）"]
        PStats["/stats 公开汇总统计（展示总花费/次均/年度汇总/类别占比；隐藏单程金额图）"]
        PDetail["/trips/:id 公开行程档案（仅行程 + 脱敏评价；无开销明细 Tab）"]
    end

    Workspace --> Export --> StaticJSON --> Pages
```

### 3.2 首页 `/` 纯排版布局骨架（Travel Atlas B 方案）

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  SOUL'S TRAVEL / TRAVEL ATLAS                 [全部 ▾ | 2026 | 2025 | ...] │
│  [印章头像] 旅行者昵称 · 常驻北京                     [👁 展示预览] [+ 新建] │
│  从 2019 年 4 月出发，已走过 18 次远方                                       │
│  「把每一次远行，排成一本可翻阅的纸面地图册」                                  │
├────────────┬────────────┬────────────┬────────────┬────────────┬───────────┤
│ 18 次远方  │ 21 国·10.8%│  56 城     │  149 天    │ 4 大洲     │ 8.5w km*  │
├──────────────────────────────────────┴────────────┴────────────┴───────────┤
│  世界足迹 FOOTPRINT (32%)       │  世界地图 WORLD MAP (68%) [点位|航线*|填色*]│
│  · 国家 / 大洲 / 城市三联卡     │                                           │
│  · 洲际比例条                   │      [交互 ECharts 纸面点阵世界地图]       │
│  · 按洲归组国家芯片（可点击）   │      点击任意国家 → 右侧滑出国家足迹抽屉   │
├─────────────────────────────────┴─────────────────────────┬────────────────┤
│  8 年旅行节律 RHYTHM (2019–2026 × 1–12月 纸面热力矩阵)    │ 数字护照* (P1) │
│  2026  □ □ ■ □ □ □ □ □ □ ■ □ □   (赭金色阶表示在途天数)   │ 🇯🇵 🇬🇧 🇰🇪 🇲🇻  │
│  2025  □ ■ □ □ ■ □ □ ■ □ ■ □ ■   hover 看当月目的地       │ 邮戳印章墙     │
├───────────────────────────────────────────────────────────┴────────────────┤
│  旅行之最 HIGHLIGHTS（全卡可点击跳转详情）                                   │
│  [最早] [最长] [最高分] [最多城市] [最常复访]（本地私有态追加：[最贵][最省]） │
├────────────────────────────────────────────────────────────────────────────┤
│  精选旅程 FEATURED JOURNEYS           [精选置顶 | 最近出发 | 最高评分] [全部→]│
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐           │
│  │█ 肯尼亚之旅 │ │█ 英国深度游 │ │█ 东南亚环线 │ │█ 日本春樱记 │           │
│  │  📍肯尼亚4地│ │  📍英国 3地 │ │  📍泰马新   │ │  📍日本 4地 │           │
│  │  "赤道草原…"│ │  "高地与城" │ │  "热带慢旅" │ │  "樱花季…"  │           │
│  │   [野奢]    │ │   [文化]    │ │   [海岛]    │ │   [美食]    │           │
│  │       (91)  │ │       (89)  │ │       (87)  │ │       (88)  │           │
│  │ 2025.5.1-11 │ │ 2025.10.1-9 │ │ 2024.4.2-9  │ │ 2019.4.27…  │           │
│  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘           │
│  *注：卡片在展示/公开态不显示具体金额；右上/底部保持大留白与纸面邮戳仪式感    │
└────────────────────────────────────────────────────────────────────────────┘
```

### 3.3 页面状态矩阵

| 状态 | 首页 `/` | 国家足迹抽屉 | 统计页 `/stats` | 详情页 `/trips/:id` |
|---|---|---|---|---|
| **正常（Workspace）** | 全模块 + 编辑入口；默认私有态可切换展示预览 | 展示该国历次行程、城市、总次数与去详情链接 | 展示汇总开销 + 单程开销对比 + 人均日趋势 + 时间/同行画像 | 行程 / 开销明细 / 行程评价 3 Tab + 编辑/分享/删除 |
| **正常（Public Pages）** | 隐藏新建/编辑/展示切换；卡片无金额；亮点无最贵/最省 | 同上（行程条目不含金额） | 仅展示**汇总消费统计**（总花费/次均/年度汇总/类别占比）+ 时间/同行/目的地排名 | 仅「行程」「行程评价（脱敏）」2 Tab，无编辑/删除/分享按钮 |
| **空数据（0 行程 / 选中空年份）** | 保留名片与空世界地图，给出纸面空态引导（本地引导新建；公开态提示“该年份暂无公开行程”） | 不触发 | 保留节标题与纸面空态说明 | 404 返回主页按钮 |
| **加载中** | 纸面骨架屏（避免布局抖动） | 轻过渡打开 | 图表容器固定高度骨架 | 居中加载指示 |
| **接口/静态数据失败** | 明确错误纸卡 + 重试按钮，不渲染假数据 | — | 同左 | 提示不存在或加载失败 + 返回按钮 |

### 3.4 UI 追溯矩阵（阶段目标）

| UI-ID | 关联 REQ | 关联 AC | 路由 / 视口 / 状态 | 视觉分级 | 约束与允许偏差 |
|---|---|---|---|---|---|
| `UI-001` | `REQ-003`, `REQ-004` | `AC-003`, `AC-004` | `/` 桌面 ≥1280 & 移动 ≤720 · 全生涯/单年 | UI-L2 | 严格复用 `AtlasTheme.css` 令牌（`#eee8dd`/`#fffdf9`/`#a4773d` + 宋体 + Georgia），禁止回退旧天蓝 `#0099ff` |
| `UI-002` | `REQ-005` | `AC-005` | `/` 桌面 & 移动 · 地图联动抽屉 | UI-L2 | 抽屉采用纸面底色与浅金分隔线；移动端底部弹窗/全宽抽屉，不依赖 hover |
| `UI-003` | `REQ-006` | `AC-006` | `/` 桌面 & 移动 · 跨年热力矩阵 | UI-L2 | 4 档赭金色阶 + 数值/天数文字提示，不只靠颜色传达 |
| `UI-004` | `REQ-007`, `REQ-008` | `AC-007`, `AC-008` | `/` & `/trips` · 亮点卡与纯排版 TripCard | UI-L1 | 书脊 + 宋体标题 + 2行 `tagline` + 最多 3 个标签 + 旋转邮戳；无照片位占位黑框 |
| `UI-005` | `REQ-009`, `REQ-010` | `AC-009`, `AC-010` | `/stats` & `/trips/:id` · 展示态/公开态 | UI-L1 | 单程金额零露出；统计汇总图表复用 `chartPalette.js` 固定语义色 |
| `UI-006` | `REQ-013`, `REQ-014` | `AC-013`, `AC-014` | `/` Phase 2 · 航线弧线 & 数字护照 | UI-L2 | 弧线低饱和半透明，不遮挡国家标签；护照印章可无障碍键盘聚焦 |

---

## 4. 权威业务规则

| RULE-ID | 关联 REQ | 输入 / 前置 | 规则 / 公式 / 状态转移 | 输出与边界 / 失败 | 独立手算样例（Golden Case） |
|---|---|---|---|---|---|
| `RULE-001` | `REQ-002` | 已完成且未删除行程的所有 `Leg`（含 `days`） | 抽离公共函数 `is_sightseeing_leg(leg)`（复用 `evaluator._is_non_sightseeing_leg` 的反义）。**统计国家、城市、大洲、世界地图、解锁地球 %、国家访问次数时，仅纳入 `is_sightseeing_leg(leg) == True` 且 `country/city != "[待确认]"` 的 leg**。`world_coverage = round(valid_countries / 195 * 100, 1)`。 | 若某行程所有 leg 均被过滤，该行程仍计入 `total_trips` 与 `total_days`，但不贡献虚构国家；地图继续按规范隐藏“中国”圆点但保留在左侧足迹列表与总数中。 | 样例：英国之旅含 `伦敦(5天有景点)`、`爱丁堡(3天有景点)`、`文莱(1天转机无景点)`、`北京(1天返程无景点)` → 有效游览国家=`['英国']`，有效城市=`['伦敦','爱丁堡']`；文莱与返程北京**不计入** `overview.total_countries`、`destinations.countries` 与世界地图。 |
| `RULE-002` | `REQ-009`, `REQ-010`, `REQ-017` | 运行模式 `mode ∈ {workspace_private, workspace_preview, public_pages}` | **金额与隐私铁律**：<br>1. **单程金额隐藏**：当 `mode != workspace_private` 时，隐藏并禁止导出：`trip.total_expense`、`trip.expenses[]`、`stats.expenses.by_trip`、`stats.expenses.per_day_trend`、`highlights.most_expensive`、`highlights.cheapest_per_day`、`evaluation.profile_context`（消费层级/预算上下文）以及评价文本中具体货币金额句（导出器仅保留评分数字、非财务维度文案与中性/正向标签）。<br>2. **统计页汇总允许展示**：公开态 `/stats` 保留：`overview.total_expense`、`overview.avg_expense_per_trip`、`expenses.by_year`（仅当该年公开行程数 `>= 2` 时直接展示；若某年仅 1 次行程则标记为“合并归档/仅计入总计”或默认仅在年度 ≥2 次时展示单年柱，防止反推单程金额！）、`expenses.by_category`（类别汇总与占比）。`expenses.by_country` 仅在私有模式展示（因大量国家仅去过 1 次，展示即等同泄露单程金额）。<br>3. **个人财务画像零导出**：`household_income`、`annual_travel_budget`、`family_description`、`is_public=false` 的行程**绝对禁止写入 `atlas-data.json`**。 | `export_public_atlas.py` 导出完成后执行内置**防泄漏断言检查**：扫描输出 JSON，若检测到 `expenses` 列表、`total_expense` 出现在 trip 对象、`household_income`、`annual_travel_budget`、`by_trip`、`per_day_trend` 等黑名单键，脚本非零退出并拒绝生成文件。 | 样例：2025 年有 6 次公开行程，2023 年有 2 次公开行程 → `by_year` 正常展示 2023 与 2025 汇总；若新增 2022 年仅 1 次行程 → 计入总花费与次均，单年柱可选标注为“单次行程已隐藏明细”或归并；所有 18 张 TripCard 在公开态均无 `¥` 金额显示。 |
| `RULE-003` | `REQ-004` | `year` 参数（`null` 表示全生涯，或 `YYYY` 整数） | 后端 `/api/stats/*` 均支持可选查询参数 `?year=YYYY`（Pages 静态模式由前端纯函数基于 `atlas-data.json` 同口径聚合，保证双端计算一致）。筛选条件：`trip.start_date.year == YYYY` 且 `status == 'completed'`。 | 选中某年时：`StatsHero` 文案动态切换为「`YYYY` 年，走过了 `N` 次远方 · 抵达 `M` 国 · 在途 `D` 天」；跨年行程按 `start_date` 所属年份归属。 | 样例：选中 `2025`（实测 6 次行程）→ `total_trips = 6`，地图仅点亮 2025 年有效游览国家，精选列表与旅行之最仅在 2025 年 6 次行程内计算。 |
| `RULE-004` | `REQ-005` | 地图国家列表 + 当前缩放倍率 `zoom` | 1. 保留现有地理坐标系，点击国家点或左侧国家芯片触发 `selectedCountry`，打开右侧国家足迹抽屉（按日期倒序展示该国全部有效行程、每次去过的城市、综合评分、一键跳转 `/trips/:id`）。<br>2. 替换写死的 `LABEL_OFFSETS`：基于视口像素坐标做**通用贪心碰撞避让算法**（优先放 8 个方位角，若与已放置标签框重叠则沿径向拉引线至最近无碰撞空位），适配未来任意大洲新增国家。 | 移动端（≤720px）抽屉改为底部 Sheet；点击空白或按 `Esc` 关闭抽屉并恢复焦点。 | 样例：未来新增“美国、加拿大、墨西哥”三国紧邻，无需手改前端常量表，算法自动为三国分配无重叠方位或短引线。 |
| `RULE-005` | `REQ-006` | 已完成行程列表 `[{start_date, end_date, title, destination_label}]` | 遍历每次行程覆盖的每一个自然日 `d ∈ [start_date, end_date]`（含首尾），累加到对应 `(d.year, d.month)` 单元格的 `days` 计数并挂接该行程引用（同一行程跨月则按实际落入各月的天数分别计入）。色阶映射：`0 天` = 纸底空框，`1–4 天` = 浅金，`5–9 天` = 暖金，`10+ 天` = 赭金。 | 若某年全年 0 天（如 2020–2022），可折叠显示为优雅的“休整期 2020–2022”细条，或保留空行以真实体现时间留白（默认折叠超过 1 年的连续空年，点击可展开）。 | 样例：行程 `2019-04-27 ~ 2019-05-04`（共 8 天）：`2019-04` 计入 **4 天**（27,28,29,30），`2019-05` 计入 **4 天**（1,2,3,4），两格 hover 均关联该行程标题。 |
| `RULE-006` | `REQ-009`, `REQ-017` | 环境变量 `VITE_PUBLIC_MODE`（`'true'` / 未设置） | 前端新增 `frontend/src/services/dataClient.js` 统一封装只读查询（`getProfilePublic`, `listTrips`, `getTrip`, `getOverview`, `getDestinations`, `getExpenses`, `getHighlights`, `getTimeline`, `getRhythmMatrix`）。<br>- 本地模式：走 Axios `/api/*`。<br>- Pages 公开模式：首次 `fetch('/atlas-data.json')` 并在内存缓存，所有按年/按国家/按标签筛选在浏览器本地毫秒级完成，零网络往返。<br>- 构建时 `VITE_PUBLIC_MODE=true` 直接隐藏编辑路由（`/trips/new`, `/trips/:id/edit`）与写操作按钮。 | `atlas-data.json` 加载失败时展示友好降级页与重试按钮；SPA 路由配置 `public/_redirects`（`/* /index.html 200` 适配 Cloudflare Pages）与构建后复制 `index.html → 404.html`（适配 GitHub Pages），刷新任意 `/trips/12` 不 404。 | 样例：用户访问 `https://xxx.pages.dev/trips/12` 直接刷新 → Cloudflare Pages 命中 `_redirects` 返回 SPA → `dataClient` 从 `atlas-data.json` 查找 `id=12` 的公开行程并渲染只读详情页（无开销 Tab、无编辑按钮）。 |
| `RULE-007` | `REQ-013`, `REQ-014`（Phase 2） | `home_city` 坐标 + 行程有效 `legs` 坐标序列 | 累计里程按每次行程的路线链 `home_city → leg_1 → leg_2 → ... → leg_n → home_city` 计算相邻两点球面大圆距离（Haversine，地球半径 `6371 km`）求和；绕地球圈数 = `round(total_km / 40075, 1)`。护照印章按每个国家**首次有效到访日期**升序排列，展示国家名、首访 `YYYY.MM`、累计到访次数与大洲色印框。 | 某城市缺失坐标时回退到所属国家中心坐标并标注“估算里程”，不报错崩溃。 | 样例：常驻北京 `(39.90, 116.40)` 往返东京 `(35.68, 139.69)`，单程约 `2,095 km`，往返计 `4,190 km`。 |

---

## 5. 数据模型、非功能与平台约束

### 5.1 数据库增量迁移（向后兼容 SQLite）
所有新增列均通过 [database.py](../../../backend/database.py) 启动时幂等 `ALTER TABLE` 迁移，不破坏现有 18 条真实数据：
- **`user_profiles` 新增列**：
  - `display_name TEXT DEFAULT 'Soul'`（公开主页称呼）
  - `bio TEXT DEFAULT '记录每一次远行，把世界翻成自己的书'`（主页旅行宣言）
  - `home_city TEXT DEFAULT '北京'`（常驻出发城，供 P1 航线/里程使用）
- **`trips` 新增列**：
  - `tagline TEXT DEFAULT ''`（一句话回忆/副标题，建议 ≤40 字）
  - `tags TEXT DEFAULT '[]'`（JSON 数组字符串，如 `["野奢","自然"]`）
  - `is_featured BOOLEAN NOT NULL DEFAULT 0`（是否首页精选置顶）
  - `is_public BOOLEAN NOT NULL DEFAULT 1`（是否导出至公开 Pages 主页）
- **保留但 B 方案不启用**：`trips.cover_image` 字段保留在 Schema 中不做破坏性删列，但 UI 与公开导出均不依赖它。
- **Phase 2 静态数据文件**：`backend/data/city_coords.json`（中国及全球主要旅行城市经纬度字典，零外部付费 API）。
- **Phase 3 轻表**：`wishlist_places (id, country, city, continent, note, target_year, created_at)`。

### 5.2 Pages 公开页 `atlas-data.json` 导出契约（白名单结构）
```json
{
  "schema_version": 1,
  "generated_at": "2026-12-29T21:15:00+08:00",
  "profile": {
    "display_name": "Soul",
    "bio": "记录每一次远行，把世界翻成自己的书",
    "home_city": "北京"
  },
  "summary_expenses": {
    "total_expense": 0,
    "avg_expense_per_trip": 0,
    "by_year": [{ "year": 2025, "total": 0, "trip_count": 6 }],
    "by_category": [{ "category": "交通", "total": 0 }]
  },
  "trips": [
    {
      "id": 1,
      "title": "...",
      "tagline": "...",
      "tags": ["文化", "城市"],
      "is_featured": true,
      "start_date": "2025-10-01",
      "end_date": "2025-10-09",
      "traveler_count": 2,
      "status": "completed",
      "destination_label": "英国",
      "leg_count": 3,
      "evaluation_score": 89,
      "legs": [
        {
          "id": 10,
          "order_index": 0,
          "city": "伦敦",
          "country": "英国",
          "continent": "欧洲",
          "is_sightseeing": true,
          "start_date": "2025-10-01",
          "end_date": "2025-10-05",
          "days": [
            {
              "id": 100,
              "day_number": 1,
              "date": "2025-10-01",
              "highlights": "...",
              "activities": ["..."],
              "transport": ["..."],
              "accommodation": "..."
            }
          ]
        }
      ],
      "public_evaluation": {
        "overall_score": 89,
        "summary": "...",
        "dimensions": {
          "pace": { "label": "行程节奏", "score": 90, "text": "...", "tags": [] },
          "accommodation": { "label": "住宿品质", "score": 88, "tags": [] },
          "transport": { "label": "交通规划", "score": 86, "text": "...", "tags": [] },
          "attractions": { "label": "景点覆盖", "score": 92, "text": "...", "tags": [] },
          "cost": { "label": "花费性价比", "score": 90, "tags": [] }
        },
        "cities": [{ "city": "伦敦", "country": "英国", "days": 5, "score": 91, "tags": [] }]
      }
    }
  ]
}
```
> **关键安全边界**：注意 `public_evaluation.dimensions.cost` 与 `accommodation` 不输出含具体货币单价的原文 `text`（仅保留维度评分与非金额定性标签），`trips[]` 中绝对没有 `total_expense` 和 `expenses[]`，`profile` 中绝对没有 `household_income` / `annual_travel_budget`。

### 5.3 非功能与平台约束
- **性能**：公开 Pages 首屏加载 `atlas-data.json` 体积目标 `< 150 KB`（gzip 后 `< 35 KB`）；ECharts 与 Recharts 建议按路由懒加载（`React.lazy`），首屏 TTI `< 1.5s`。
- **响应式与触控**：桌面（≥1280px）宽画布、平板（≤960px）双列收敛、移动端（≤720px）底部导航与触摸缩放地图；所有核心交互（国家点击、热力格查看、亮点跳转）支持触摸点击与键盘 `Tab/Enter/Esc`，不依赖 hover。
- **无障碍与动效**：遵循 `DESIGN.md` 既有对比度（≥3:1 图形、≥4.5:1 正文）与 `prefers-reduced-motion: reduce`。
- **部署与 SEO（Pages 公开页）**：支持自定义 `<title>` 与 OpenGraph Meta（发微信/朋友圈带标题与副标题预览）；默认可配置 `noindex` 开关（若只想发链接给朋友看而非被搜索引擎索引，一键开启 `<meta name="robots" content="noindex,nofollow">`）。广告/CMP：N/A（纯个人非商业旅行主页）。

---

## 6. 指标与埋点

| 指标 / 检查项 | 定义 / 验证口径 | 隐私禁止项 | 验证方式 |
|---|---|---|---|
| **口径一致性率** | 首页/统计页/档案页/个人背景抽屉 4 处显示的“去过国家数”完全一致 = 100% | 不采集用户行为 | 后端 pytest + 前端页面核对 |
| **公开页零金额泄漏率** | 导出脚本断言 + 构建产物扫描：公开 JSON 中单程金额与个人收入字段数 = 0 | 禁止第三方广告/Cookie 追踪脚本 | `export_public_atlas.py` 自动化断言测试 |
| **Pages 公开页可用性** | 首屏加载无 console error，任意深链接 `/trips/:id`、`/stats` 刷新 200 正常渲染 | 可选 Cloudflare Web Analytics（无 Cookie）或默认零埋点 | `npm run build` + `vite preview` + Pages Preview 实测 |
| **个人内容完善度** | 18 次历史行程中已补齐 `tagline` 与 `tags` 的比例（目标 ≥80%） | — | 本地工作台批量整理抽屉进度提示 |

---

## 7. 验收标准（AC）与交接清单

### 7.1 核心验收标准矩阵

| AC-ID | 关联 REQ | Given（前置） | When（操作） | Then（预期结果） | 验证方式 | 阻断 |
|---|---|---|---|---|---|---|
| `AC-001` | `REQ-001` | 仓库当前分支有 55 项改动及冗余文件 | 完成 Phase 0 收口清理 | `git status` 干净；`backend/soul_travel.db` 与 `frontend/package-lock 2.json` 已移除；后端 `pytest` 全绿、前端 `npm run build` 与 `npm run lint` 通过 | CLI 实跑 | true |
| `AC-002` | `REQ-002` | 数据库包含含纯转机/返程段的行程（如文莱中转、北京返程） | 调用 `/api/stats/overview` 与 `/api/stats/destinations` | 返回的国家数、国家列表与世界地图点位**不包含**纯转机/返程国家，与 `Trip.to_dict(include_summary=True)` 及 `ProfileDrawer` 100% 一致 | pytest 单测（含黄金样例） | true |
| `AC-003` | `REQ-003` | 已有已完成行程数据 | 打开首页 `/`（桌面与 390px 移动视口） | 展示个人旅行名片 Hero、生涯叙事、核心成就数字条、世界足迹+地图、跨年热力矩阵、旅行之最、精选旅程；整体采用 Travel Atlas 纸面令牌，无旧蓝主色与照片占位破图 | 浏览器实测截图 | true |
| `AC-004` | `REQ-004` | 存在多年份行程（2019–2026） | 在首页顶部将年份切换为 `2025`，再切回 `全部` | 切换为 `2025` 时，Hero 标题、指标数字、世界地图点位、洲比例条、亮点与行程卡片全部同步收敛为 2025 年数据；切回 `全部` 完整恢复 | 前端交互实测 | true |
| `AC-005` | `REQ-005` | 首页世界地图已渲染多个国家 | 点击地图上的「日本」圆点或左侧「日本」芯片 | 弹出国家足迹抽屉，按时间倒序列出所有有效游览日本的行程、城市及评分；点击任一行程跳转至 `/trips/:id`；按 `Esc` 关闭抽屉 | 前端交互实测 | true |
| `AC-006` | `REQ-006` | 存在跨月行程（如 `2019-04-27 ~ 2019-05-04`） | 查看跨年旅行节律热力矩阵 | `2019-04` 与 `2019-05` 分别显示 4 天对应色阶，hover/点击均能看到该行程名称并跳转详情 | 单测 + 前端实测 | true |
| `AC-007` | `REQ-007` | 首页展示旅行之最模块 | ① 本地私有态点击“最长的一次”；② 切换到展示模式 | ① 正确跳转对应 `/trips/:id`；② 展示模式下“最贵的一次 / 最省的人均日”自动隐藏，改为展示非金额亮点 | 前端交互实测 | true |
| `AC-008` | `REQ-008` | 行程含 `tagline`、`tags` 与 `total_expense` | ① 在私有态看首页卡片；② 在展示/公开态看首页卡片 | ① 卡片呈现书脊、标题、目的地、回忆句、标签、邮戳评分与金额；② 展示/公开态金额彻底不渲染，排版无空洞塌陷 | 前端实测 | true |
| `AC-009` | `REQ-009`, `REQ-010` | 处于展示预览或 `VITE_PUBLIC_MODE=true` 模式 | 访问 `/stats` 与 `/trips/:id` | `/stats` **正常展示**总花费、次均花费、年度汇总与类别占比，**不展示**各旅行花费对比、人均日单程趋势与各国花费榜；`/trips/:id` **无**“开销明细”Tab、无编辑/删除按钮 | 浏览器实测 + 断言 | true |
| `AC-010` | `REQ-011` | 本地工作台存在 18 条旧行程 | 启动数据库迁移并打开快捷整理抽屉修改某行程的 `tagline`/`tags`/`is_featured`/`is_public` | 现有 18 条数据零丢失；保存后首页立即体现精选置顶与标签；设为 `is_public=false` 的行程在展示模式与导出 JSON 中消失 | pytest + 前端实测 | true |
| `AC-011` | `REQ-017` | 本地 SQLite 存在含金额与家庭收入的真实数据 | 运行 `python3 backend/scripts/export_public_atlas.py` 并以 `VITE_PUBLIC_MODE=true npm run build` 构建 | ① 导出脚本防泄漏断言通过（JSON 零 `household_income`/`annual_travel_budget`/单程 `expenses`/`total_expense`）；② 停掉 Flask 后端仅用 `npm run preview` 静态托管，`/`、`/trips`、`/stats`、`/trips/:id` 全部正常浏览与刷新不 404 | CLI + 断后端静态验证 | true |
| `AC-012` | `REQ-013`, `REQ-014` | Phase 2 完成后 | 切换地图为“航线弧线”模式并浏览数字护照墙 | 正确绘制从常驻城出发的航线弧线并展示累计公里数/绕地球圈数；护照墙按首访时间展示国家印章且点击可打开国家抽屉 | 前端实测（Phase 2） | false（P1） |

### 7.2 未决项清单
- **阻断项（需在 Phase 0 处理）**：
  1. 当前分支 `feature/profile-and-evaluation-v2` 上 55 个未提交文件需在动工前先由用户确认是打包提交还是拆分整理（建议先做一次干净基线提交或新建改版分支 `feat/travel-atlas-v2`）。
- **非阻断项（Phase 3 部署前定夺即可）**：
  1. Pages 托管目标选 **Cloudflare Pages** 还是 **GitHub Pages**（方案已同时兼容两者，默认生成 `_redirects` 与 `404.html`）。
  2. 公开主页是否开启 `<meta name="robots" content="noindex,nofollow">`（默认推荐开启，仅持链接的朋友可见）。

### 7.3 用户批准记录
- **G1 / G2（2026-12-29 已批准）**：确认 ① 支持 Pages 公开页、② 采用纯数据与排版美学（B 方案，不依赖照片）、③ 公开态隐藏每次具体金额但保留统计页汇总消费数据、④ 同意按 Phase 0 → Phase 1 → Phase 2 → Phase 3 分期推进。
- **G3（待开发前轻确认）**：Phase 1 首页初版在本地跑起后，按真实 18 条数据渲染效果微调排版密度与地图配色，确认后再固化为 Phase 3 Pages 公开模板。
