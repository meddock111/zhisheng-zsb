# 62 手机版图片入库：选图/拍照/粘贴截图 → AI 识别题目/答案/技巧 → 入库

> 后续 [63 号文档](63-choice-option-analysis.md) 新增“选择题逐项辨析”并再次打包：桌面 + 手机均已更新（APK 20058 / SW r42）；本文的版本/体积/hash 已按最终包更新。

## 1. 本轮补上的内容

上一轮 [61 号文档](61-image-import-and-view-switch-performance.md) 的“图片入库”只做了桌面端。本轮把它补到手机版（Android APK + PWA）：

- 底部导航新增 **“图片”** 入口（第 8 个 tab），并在“我的 → 全部功能”增加“📷 图片入库”快捷入口。
- 手机端支持：
  - 点 **“选择图片 / 拍照”** 从相册选图或用手机相机拍照（`input[type=file][accept="image/*"]`）；
  - 在支持粘贴图片的浏览器/手机上，也可在图片入库页直接粘贴截图（`paste` 事件读取剪贴板图片）；
  - 图片在手机本机压缩（最长边≤1800、JPEG 约 0.88）后，用“我的 → 识图插件”的识图模型（未单独配置且主模型支持图片时自动用主模型）；
  - AI 返回后先 **预览**，再点保存。
- 保存规则与桌面版一致：
  - **题目** → 手机题库（`state.userQuestions`，`source: 'image-ai'`）；“保存到题库”按已审核题入库，并自动把该题章节加入手机学习进度；“存为草稿（稍后核对）”进草稿，到题库管理编辑后再确认入库；
  - **答案 / 解析截图**（没有完整题干）→ 手机题库管理页下方 **“图片答案卡”**（`state.imageAnswerCards`），可查看/删除，**不进入练习或组卷**；如果图片同时有题目和答案，答案/解析直接放进题目字段；
  - **技巧 / 口诀 / 公式卡** → 手机技巧库（`state.userTips`），合并进原有 428 条技巧中，带“图片入库”徽标、可搜索/收藏/删除；
  - **unknown**：提示换图，不硬编题。
- 数据只保存在手机本机 `localStorage`（与桌面 SQLite 分别存储）；备份/恢复与 WebDAV 快照会一并包含 `userTips` / `imageAnswerCards` / `userQuestions`；原图不保存。清空手机本地记录会同时清掉图片入库内容（题库与技巧种子不删）。

## 2. 实现位置

- `mobile/app.js`
  - 状态：`defaultState()` 新增 `userTips: []`、`imageAnswerCards: []`；`loadState` 兼容旧数据；`rebuildTips()` 合并 `builtinTips` + `state.userTips`。
  - 图片入库：`imageImport` 状态对象；`handleImageImportFile` / `compressImageForImport` / `handleImageImportPaste` / `analyzeImageImport`；`normalizeImageImportQuestion` / `normalizeImageImportAnswerCard` / `normalizeImageImportTip` / `normalizeImageImportResult`；`saveImageImportQuestion(publish)`、`saveImageImportAnswerCard`、`saveImageImportTip`、`deleteImageTip`、`deleteImageAnswerCard`、`imageImportView`。
  - 提示词带 `【STUDY_IMAGE_IMPORT】` 标记，区分 `question / answer / tip / unknown`；题目支持单选、多选、判断、填空；解答/证明等主观题按填空题（最终答案+完整步骤）入库；高数不设判断题；章节清单取自手机当前题库/技巧章节。
  - 路由：`viewContent()` 增加 `image`；底部导航加“图片”；“我的”增加入口；“识图插件”说明改为“画板答案审核 + 图片入库”。
  - 技巧库：`tipChapterList` 合并静态章节与用户技巧新增章节，`tipsView` 的章节下拉/分组同步支持；用户技巧卡显示“图片入库”徽标和删除按钮。
  - 题库管理：新增“图片答案卡”区域（标题/内容/补充说明/删除）；图片入库题目卡片标记“图片入库 · AI识别”；保存已审核图片题时自动补进 `state.progress` 对应章节。
  - 备份/恢复：`restoreStudyBackup` 补齐 `userTips`、`imageAnswerCards` 数组并 `rebuildTips()`；`reset` 同步重建。
- `mobile/styles.css`：图片入库页、题目/答案/技巧预览、答案卡和图片入库徽标样式。
- `mobile/sw.js`：缓存名 `zhisheng-mobile-v2.0.0-r42`（从 r40 升级）。
- `android-app/android/app/build.gradle`：`versionCode 20058`（从 20056 升级；versionName 仍 2.0.0）。
- `scripts/e2e-mobile.mjs`：Mock AI 增加图片识别分支；新增 1 步手机图片入库 E2E（见下）；原 24 步继续全部通过 → **25 步**。

## 3. 验证

- `node --check mobile/app.js` 通过。
- 手机 PWA E2E（真实 Edge 390×844、hasTouch）：**25 步通过，0 pageerror / 0 console.error**（`artifacts/e2e-mobile-image-import.log`）：
  - 底部“图片”→ 选 `qq-screenshot.png` → 预览 → 填“高数极限题，识别为题目” → AI 识别为 question → 保存到题库 → 断言 `source=image-ai`、`status=approved`、题库题数 8449→8450、章节“极限”已加入学习进度；
  - 清空再选图 → “只看答案和解析” → AI 识别为 answer → 保存到题库图片答案卡（`imageAnswerCards.length=1`）；
  - 清空再选图 → “公式技巧口诀” → AI 识别为 tip → 保存到技巧库（`userTips[0].source=user_image`、技巧数 428→429）；
  - 切到“技巧”搜索“手机 E2E 图片技巧” → 卡片可见且带“图片入库”；
  - 切到“我的 → 题库管理” → 下方“图片答案卡”可见，图片题目显示在自定义题中；
  - 之后 Service Worker 接管、断网刷新练习/技巧仍可打开（新数据持久化在 localStorage）。
  - 原 24 步旧功能（技巧 428 条、背单词、模拟考、AI 整套出卷、真题卷、画板、协作白板、备份恢复等）全部继续通过。
- PWA 构建：`scripts/build-mobile-pwa.mjs` 生成 `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（**107,201,993 B**，102.23 MiB，109 个文件；zip 内 `sw.js` 为 r42、`app.js` 含 `STUDY_IMAGE_IMPORT`）。
- Android 构建：Capacitor sync → Gradle `assembleRelease` 成功；APK **110,630,447 B**；`aapt2 dump badging` 确认 `versionCode='20058'`、`versionName='2.0.0'`；`apksigner verify` 显示 v1/v2 均通过；APK 内 `assets/public/app.js` 含 `STUDY_IMAGE_IMPORT`、`assets/public/sw.js` 含 r42。
- 桌面端未再改，上一轮桌面安装包与验证结果不变（34 步主 E2E、13 步 v2 E2E、74 项 Vitest 通过）。
- 说明：手机端图片入库没有新增单独的 Vitest 单测文件（手机端是同一份 `app.js` 浏览器代码，主要由真实 Edge E2E 覆盖）；桌面端 74 项 Vitest 仍为最新。

## 4. 本轮产物

| 产物 | 版本 | 大小 | SHA-256 |
|---|---|---|---|
| `release/ZhiSheng-ZSB-2.0.0-Android.apk` | APK **20058 / 2.0.0**（含图片入库） | 110,630,447 B | `B6F83CF2E27456E7A9899BB2065E9FD758449D1D08777AE5EFB6193B38070C9E` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip` | SW **r42**（含图片入库） | 107,201,993 B | `55F1CF683863FF2AD55EB1451521D675AB2C5DB84B4495C80FD6AF6D404D4721` |
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 桌面端图片入库版（后含技巧库描述显示修复） | 227,262,265 B | `34579318241CB21A847B46C327476061BC34DD1BC064E184EFB736640B90CAB7` |

## 5. 使用提示

1. 手机先到 **“我的 → 识图插件”** 确认识图模型（若主模型支持图片如 `qwen4-max` / `deepseek-v4.1-flash-1214`，可留空自动用主模型；文本模型请单独填识图插件）。
2. 打开底部 **“图片”** → “选择图片 / 拍照” → 从相册选择截图/照片（或相机拍照）→ 可选填补充说明 → “AI 识别并分类”。
3. 看预览：题目选“保存到题库”或“存为草稿”；答案/解析选“保存到题库 · 图片答案卡”；技巧选“保存到技巧库”。
4. 图片题保存为已审核后，可在“练习”的对应章节看到；如果该章节原未勾选，保存时会自动加入学习进度。技巧可在“技巧”里搜到；答案卡在“我的 → 题库管理”底部。
5. 手机端与电脑端目前是本机各自存储；如要跨设备，可用手机“学习工具”的备份/WebDAV 快照或桌面端相应手动快照，图片入库数据会随备份保存（不含 API Key）。

## 6. 相关日志

- `artifacts/e2e-mobile-image-import.log`（25 步通过）
- `artifacts/mobile-pwa-e2e-report.json`（passed、25 steps）
- `artifacts/build-mobile-pwa-image-import.log`
- `artifacts/capacitor-sync-image-import.log`
- `artifacts/android-build-image-import.log`
- 截图：`artifacts/screenshots/33-mobile-image-question.png`、`34-mobile-image-answer-cards.png`
