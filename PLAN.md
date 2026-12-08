# 分类浏览与一键复制链接体验升级演进规划（PLAN.md）

> 状态：已完成 · 适用仓库：`repo-shelf`（桌面版 WPF/WebView2 与 Node 参考端共用 `public/` UI）

## 1. 目标、范围与红线

- **核心目标**：将「**点击分类查看收藏项目 → 一键复制该分类全部 GitHub 链接**」打造为零阻力、所见即所得、达到 Linear / Raycast 级桌面工具水准的标杆体验，并通过**多轮「真实浏览器走查 + 独立设计审查 + 针对性精修」闭环**持续迭代，直至交互顺滑度与视觉细节全面收敛。
- **关键 UX 升级点**：
  1. **未选详情时自动宽列表铺满**：`mode-compact` 下隐藏空占位详情区，列表自动铺满右侧空间，舒展展示仓库名、简介/收藏理由、语言、Stars、可点分类标签与行内快捷操作；点开具体仓库后平滑展开详情分栏，支持一键返回/关闭或 `Esc` 回到宽列表。
  2. **独立分类头 + 确定性「一键复制纯链接」主按钮**：
     - 列表顶部呈现清晰分类头（色点 + 完整分类名 + 实时条数徽标；若叠加状态等筛选，显式标出「当前 X / 该分类共 Y」并给一键「查看该分类全部」）；
     - 主按钮 `#btn-copy-links` 视觉醒目、直接显示条数（`复制全部 N 条链接` / `复制已选 N 条链接`），**永远固定复制纯 GitHub 完整链接列表（每行一条、换行分隔）**；点击后按钮就地切换 `✓ 已复制 N 条`（1.8s）+ 清晰 Toast 反馈；
     - 旁侧低调小箭头 `#btn-copy-format` 仅作为「以其他格式复制」（纯链接 / Markdown 列表 / 名称+链接），**不改变主按钮默认行为**。
  3. **多入口直达分类 + 零误导侧边栏复制**：
     - 修复侧边栏 `.cat-copy-btn` 语义陷阱：严格复制**该分类全部项目的纯链接**（不静默混入搜索词/状态筛选），平时不占空白、悬停时在计数位平滑切换为复制按钮，复制后就地闪现 `✓`；
     - 中窄屏 / 侧边栏折叠时常驻顶部横向分类胶囊条（`#category-strip`），支持滚轮横滑与选中自动滚入视野；
     - 列表卡片上的 `.result-cat` 分类标签改为可点击按钮：点即切到对应分类（阻止冒泡不误开详情），悬停高亮反馈；
     - 支持常用分类置顶（Pin，本地持久化）与分类较多（`>= 8`）时侧边栏快速过滤（`#cat-filter`）。
  4. **干净的切换语义与无遮挡唤出**：
     - 点分类自动清空旧搜索词和已勾选集合（保持多选开关状态兼容批量整理），并从详情视图回到干净的宽列表视图；
     - 桌面端热键/托盘唤出触发 `focus-omni` 时仅聚焦搜索框，**不再自动弹出「最近查看」遮挡分类头与复制按钮**；
     - 底部状态栏补齐 `Ctrl+Shift+C` 复制全部链接快捷键提示。
- **不做什么（隔离边界）**：
  - 不改动 SQLite Schema、备份格式与 Discovery 发现逻辑；
  - 不破坏现有桌面端/Node 端 API 契约与现有 E2E 核心交互（`smoke.mjs`、`discover.mjs`、Esc 级联）；
  - 未经用户显式授权，不执行 `git push`。

## 2. 阶段拆解与文件所有权

### Phase 1：核心布局重构、分类直达与一键纯链接复制实现
- **Worker A（Core State & Category Engine）— 独占文件**：`public/categories.js`、`public/app.js`、`public/i18n.js`
  - 实现确定性纯链接主按钮 + 就地 `✓` 反馈、次级菜单一次性格式复制、侧边栏无污染全量复制、分类头与筛选提示、横向分类条 `#category-strip`、分类 Pin 置顶与 `#cat-filter`、可点 `.result-cat` 标签、宽列表卡片详情展示、`setCategory` 干净切换与 `focus-omni` 无遮挡唤出。
- **Worker B（Layout & Visual Craft）— 独占文件**：`public/index.html`、`public/styles.css`、`public/categories.css`
  - 搭建分类头、横向分类条与 `#cat-filter` DOM 骨架；重构 `mode-compact` 宽列表铺满布局与 `mode-expanded` 分栏；精雕主复制按钮与复制态、侧边栏悬停计数/操作切换、横向分类条、可点标签胶囊及深浅双主题对比度与焦点环。

### Phase 2：多轮「真机浏览器截图 + 独立评审 + 体验精修」闭环
- **Worker C（UX & Visual Critic / 只读审查员）**：基于 `better-interface` 准则在 `1080×700`、`820×650`、`680×600` 深浅双主题及多核心状态下跑 Playwright 实拍截图，核查 DOM 指标并输出 P0/P1/P2 评审清单，随后派回 Worker A/B 精修并复检直至 P0/P1 清零。

### Phase 3：E2E 覆盖扩展、全量门禁与桌面版构建收口
- **Worker D（QA & Verification）— 独占文件**：`tests/e2e/categories.mjs`
  - 保留原有全部断言，新增宽列表、卡片标签点击、窄屏分类胶囊条、主按钮纯链接确定性、侧边栏无污染复制、切分类清搜索/勾选、`focus-omni` 无遮挡等自动化断言，并跑通全部门禁。

## 3. 执行编排策略（plan-dispatch）

| 阶段 | 范围与特征 | 选用编排引擎 | 角色/文件所有权切分 | 验收标准 |
| --- | --- | --- | --- | --- |
| Phase 1 | 单仓前端多文件紧耦合（JS 交互 + HTML/CSS 视觉契约） | `teamwork` | Worker A 独占 `app.js`/`categories.js`/`i18n.js`；Worker B 独占 `index.html`/`styles.css`/`categories.css` | 静态与 E2E 基础交互就绪 |
| Phase 2 | 多视口真机截图 + 独立体验审查 + 迭代精修闭环 | `teamwork`（实现-评审分离环） | 只读 Critic 实测截图提缺陷 → Worker A/B 定点精修 → 复检收敛 | 深浅主题 3 视口截图逐张审查，P0/P1 体验问题归零 |
| Phase 3 | 自动化回归测试扩展与全量构建门禁收口 | `teamwork` | Worker D 独占测试脚本扩展并运行全量门禁 | 单测 + 3 套 E2E + Release 构建全绿 |

## 4. 确定性验收门禁

- [x] `node scripts/verify.mjs`（262 passed：.NET 194/194 + Node 68/68）
- [x] `node tests/e2e/categories.mjs`（ALL PASS，含新增 7 项核心场景断言）
- [x] `node tests/e2e/search-and-esc.mjs`（ALL CHECKS PASSED）
- [x] `dotnet build app/RepoShelf/RepoShelf.csproj -c Release`（0 个警告，0 个错误）
- [x] 实测多视口（`1080×700` / `820×650` / `680×600`）深浅主题浏览器截图 3 轮审查通过（Round 3 认证：0 P0 / 0 P1 缺陷）
