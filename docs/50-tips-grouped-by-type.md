# 50 技巧库：同类型（考点）技巧装进同一个框，框内分隔（2026-12-25）

> 用户：“技巧里面一个类型的技巧写在一个框里面,用东西分隔开”。

## 1. 改了什么

### 1.1 桌面（`TipsView.vue`）

- 原来：每条技巧一个独立卡片盒，双列卡片网格。
- 现在：按 `学科 → 题库章节 → 考点/类型（tip.category）` 归类：
  - 章节标题保持不变（`h2.tip-chapter-heading`，仍 30 章）；
  - 同一章节里同一 `category` 的技巧装进一个 **`.tip-type-box`**；
  - 框头 `.tip-type-heading` 显示类型名（如“极限与连续”/“函数”）、条数和学科色点；
  - 框内所有技巧用 `.tip-type-items .tip-card` 纵向排列；**相邻技巧之间是 `1px dashed` 虚线 + 居中 `◆` 分隔符**（`.tip-card + .tip-card::before`）；
  - 原来每条卡片的外边框/圆角/阴影移除，只保留外层类型框；高亮（抽一张背）改成框内描边；
  - 每条技巧仍保留学科小标签、收藏星标、标题、内容、背法/用法、例、易错、关键词、难度。
- 页面介绍与提示更新：明确“同一类型的技巧放在同一个框里，框内用带 ◆ 的虚线分隔”。
- 筛选/搜索/只看收藏/抽一张背/收藏逻辑未改；`.tip-card` 仍为每条技巧，计数仍 428。

### 1.2 手机（`mobile/app.js` + `mobile/styles.css`）

- `tipsView()` 在章节内按 `category` 分组，生成 `.tip-type-box`（带 `data-tip-type` 属性），框头 `.tip-type-heading` + 类型名 + 条数；框内每条 `.tip-card`。
- 同样用 `1px dashed` 虚线 + 居中 `◆` 作为相邻技巧分隔；保持原有学科标签/收藏/内容/例/易错。
- 手机技巧页头部与提示文案说明“同类型（考点）技巧放在同一个框内、虚线 ◆ 分隔”。
- 横屏两列时 `.tips-chapter-heading` 跨两列，类型框在两列中排列；竖屏单列。
- `.tip-card` 上原有的 `data-tip-card`、`data-tip-chapter` 保留；总数/筛选/搜索逻辑不变。

## 2. 为什么按 `category`

`study-tips.json` 的 `category` 就是“考点/类型”：数学如“极限与连续 / 函数 / 一元函数微分学”，英语如“非谓语动词 / 定语从句 / 虚拟语气”，计算机如“Excel 函数 / SQL 查询”，语文如“病句辨析 / 文言句式”。同章节同 `category` 放一个框，既不会把不同考点混在一起，也避免 428 个独立卡片盒。

## 3. 验证

- 桌面 v2 E2E（12 步）：高数·函数、极限与连续筛选后：
  - `.tip-type-box` 共 **2 个**；
  - “极限与连续”框内 `.tip-card` **82** 条，“函数”框 **50** 条（合计 132）；
  - 第二张卡片 `getComputedStyle(...).borderTopStyle === 'dashed'`；
  - 截图 `artifacts/screenshots/14b-tips-grouped.png`。
- 手机 E2E（23 步）：同样验证 2 个框 / 82 + 50 条 / 虚线分隔；截图 `artifacts/screenshots/30-mobile-tips-grouped.png`。
- 桌面主 E2E 仍 **34 步通过**；Vitest 仍 **12 文件 57 项**；打包版冒烟通过。
- APK **20046** / SW **r30** 签名与内容确认（`tip-type-box`、`tip-type-heading`、`content: '◆'`、r30）。

## 4. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 243,098,573 B | `38644D9228C1C146E771282C065E582D78601EA87F0D0C33BB5381369399B1E2` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20046**，SW r30） | 126,304,855 B | `D2033EA830E2731A6CE30BF038E5406CB137FD22EEEB798E087E32A7580052EC` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r30） | 122,885,480 B | `E227D67FF42CED1500EAC3C2428CD464BD1539BB07143A3BC68A39D0A696A9C5` |

日志：`artifacts/e2e-desktop-tips-grouped.log`、`artifacts/e2e-v2-tips-grouped.log`、`artifacts/e2e-mobile-tips-grouped.log`、`artifacts/apk-verify-tips-grouped.log`、`artifacts/smoke-packaged-tips-grouped.log`。
