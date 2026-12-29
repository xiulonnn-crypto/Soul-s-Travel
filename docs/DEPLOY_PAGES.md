# Soul's Travel 公开主页静态部署指南（Pages）

本指南说明如何把本地 SQLite（`backend/travel.db`）中的公开行程脱敏导出为纯静态站点，并部署至 **Cloudflare Pages** 或 **GitHub Pages**（无需后端服务器、零成本、零单程金额与个人财务画像泄漏）。

> **隐私边界**：`backend/travel.db` 与导出的 `frontend/public/atlas-data.json` 默认均已加入 `.gitignore`，不会误提交至 Git 仓库。

---

## 1. 本地导出与防泄漏检查

在仓库根目录执行：

```bash
# 1) 仅做脱敏与防泄漏干跑校验（不写入文件）
python3 backend/scripts/export_public_atlas.py --check-only

# 2) 正式导出到 frontend/public/atlas-data.json（只读打开 travel.db）
python3 backend/scripts/export_public_atlas.py
```

导出器严格执行白名单构建与防泄漏断言（`RULE-002`）：
- **严禁导出**：`share_token`、`household_income`、`annual_travel_budget`、`family_description`、`expenses`、单程 `total_expense`、`is_public=false` 行程、已软删/未完成行程、Wishlist 私有备注 `note`。
- **宏观汇总保护**：若公开已完成行程 `< 2` 次，则汇总金额与分类均置空；某年份仅含 `1` 次公开行程时，该年份从年度汇总柱中隐藏（若恰好仅隐藏 `1` 个单程年份，导出 CLI 会额外输出告警提示差值反推风险）。
- **文本扫描**：阻断货币符号、金额单位及消费层级词（如 `奢华型`/`舒适型`/`实惠型`）泄漏。
- **坐标契约**：补齐 `profile.home_coord` / `home_country` / `home_coord_estimated` 与各 `leg.lat` / `lng` / `coord_estimated`，保证纯静态模式里程、航线地图、路线小图与海报与本地工作台 100% 一致。

如遇防泄漏断言失败，脚本会输出违规字段路径并直接非零退出，不会覆盖已有输出文件。

---

## 2. 构建纯静态公开包与断后端预览验收

```bash
cd frontend
npm run build:public
npm run preview
```

`build:public` 会依次完成：
1. 检查 `public/atlas-data.json` 是否存在（缺失即 fail-fast）。
2. 使用 `VITE_PUBLIC_MODE=true` 构建纯静态包（自动剔除 `/trips/new`、`/trips/:id/edit` 与写操作按钮，默认注入 `<meta name="robots" content="noindex,nofollow" />`）。
3. 自动复制 `dist/index.html` → `dist/404.html`（适配 GitHub Pages SPA 深链接刷新）。
4. `public/_redirects` 与 `public/_headers` 会原样打包进 `dist/`（适配 Cloudflare Pages SPA fallback 与 `atlas-data.json` 协商缓存）。

验收要点（无需启动 Flask 后端）：
- 访问 `/`、`/trips`、`/stats`、`/trips/1` 并直接刷新页面均返回正常界面，无 404。
- 确认卡片、详情、评价与海报均无单程金额；`/stats` 无单程花费对比与评分进化折线。

如需允许搜索引擎索引，构建时追加：

```bash
VITE_ALLOW_INDEX=true npm run build:public
```

---

## 3. 部署至 Cloudflare Pages（推荐）

由于个人数据不入库，推荐使用 Wrangler Direct Upload 手动上传构建产物 `frontend/dist`：

```bash
# 首次登录 Cloudflare（如需）
npx wrangler login

# 创建或部署到已有 Pages 项目（替换 <project-name>）
npx wrangler pages deploy frontend/dist --project-name=<project-name>
```

- SPA 深链接由 `dist/_redirects`（`/* /index.html 200`）自动接管。
- 安全头与 `atlas-data.json` 缓存策略由 `dist/_headers` 自动生效。
- 如需自定义域名，在 Cloudflare Pages 控制台 **Custom domains** 绑定即可。

---

## 4. 部署至 GitHub Pages

- **根路径域名**（`https://<user>.github.io/`）：直接将 `frontend/dist` 内容推送到 `gh-pages` 分支或站点仓库根目录；`dist/404.html` 自动承接 SPA 深链接刷新。
- **项目子路径**（`https://<user>.github.io/<repo>/`）：构建时指定 `VITE_BASE`（必须以 `/` 开头和结尾，禁止使用相对路径 `./`）：

```bash
cd frontend
VITE_BASE=/<repo>/ npm run build:public
```

`BrowserRouter` 的 `basename` 与 `dataClient` 读取 `atlas-data.json` 的路径均已自动遵循 `import.meta.env.BASE_URL`。

---

## 5. 更新与回滚

- **日常更新**：在本地工作台完成新行程整理（确认 `is_public` 开关）→ 重新执行 `export_public_atlas.py` → `npm run build:public` → 重新发布 `frontend/dist`。
- **下架某次行程**：在本地将该行程设为 `is_public = false` 后重新导出并部署，该行程及其数据将从 `atlas-data.json` 彻底移除（注：已手动生成并外发的单程 `/share/<token>` 链接需在详情页单独撤销分享）。
- **回滚**：在 Cloudflare Pages 控制台 **Deployments** 选择上一健康版本执行 **Rollback to this deployment**，或将 `gh-pages` 回退到上一健康提交。
