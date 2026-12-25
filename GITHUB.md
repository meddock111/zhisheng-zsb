# 知升专升本 · GitHub 公开仓库说明

本仓库是 **知升专升本（山东专升本 2027）** 的公开源码快照。为了合规公开，已从公开仓库移除未经核实再分发授权的版权材料；完整功能版与安装包保存在私有仓库（仅所有者可见）。

## 本公开仓库包含

- `src/`：Electron + Vue 3 + TypeScript + SQLite 桌面端源码。
- `mobile/`：手机 PWA / Capacitor 源码（`app.js`、`styles.css`、`sw.js`、`index.html`、`serve.mjs`、`vendor/`）。
- `android-app/`：Capacitor Android 工程源码（**不含** keystore、签名密码、构建产物与生成的 Web 资源）。
- `data/`：原创/AI 辅助并由项目整理的 `question-bank.json`（8449 题）、技巧库、词库（公开版 **3312 词**，仅 ECDICT MIT + 人工基础补充，见下）、AI 出卷结构、部分元数据。
- `scripts/`、`tests/`、`docs/`、`schemas/`、`research/`（仅项目自有研究摘要）、`build/`。
- 部分界面截图（已移除展示真题内容的截图）。
- 新增 [GITHUB.md](GITHUB.md)（本说明）。

## 为公开而移除的内容（版权/再分发授权未核实）

- `data/real-exam-pdfs/`：用户提供的 2021–2025 历年真题原卷 PDF（20 套/23 份）——**不包含**；公开仓库仅保留占位 README。
- `data/transcribed-real-papers.json` 及 `data/transcribed-parts/`、`data/transcribed-source/`：22 套/845 题真题/一模全文抄录——**已改为空壳** `{"version":"public-snapshot-no-transcribed-papers","papers":[]}`，不包含原题、答案或解析。
- `data/real-exam-sources.json`：改为空列表（不提供原卷库）。
- `research/shandong/`：官方考试要求 PDF/DOC/TXT 与第三方题库说明——**不包含**。
- 用户提供《高职高专英语3000词》PDF 的 **474 个新增词**（`source: vocational-3000`）——已从 `data/english-vocabulary.json` 移除；原 PDF 不包含。公开版词库 = ECDICT core 3,300 + 人工基础变形 12 = **3,312 词**（核心 2430 / 基础 882）。完整私有版本地保留 3786 词。
- `artifacts/screenshots/` 中展示真题/抄录结果的截图 3 张——已移除。
- 安装包（`release/`）、`node_modules/`、`.venv/`、`out/`、日志、E2E 用户数据、本地数据库、API Key、Android 签名密钥与 `keystore.properties` 等——从未进入 git 或已忽略。

> 因为移除了上述内容，公开仓库中的“22 套真题抄录”“20 套原卷 PDF”“3786 词”“真题卷/PDF 库/AI 解析”等文档描述与完整版一致，但在本仓库运行时会显示为空/不可用；相关测试中依赖这些数据的 `tests/transcribed-papers.test.ts` 已移除，完整私有版仍保留。公开版 Vitest 为 14 文件 74 项。

## 本地运行（公开版）

环境：Node.js（建议 22+）、pnpm（`pnpm@11.28.5`）、Python（部分数据脚本需要）。

```powershell
pnpm install
pnpm run dev        # 桌面开发
pnpm run typecheck
pnpm test           # 公开版：14 文件 74 项
pnpm run build
```

手机 PWA：

```powershell
node scripts/build-mobile-pwa.mjs   # 生成 mobile/data 与 release/ZhiSheng-Mobile-PWA-2.0.0.zip
node mobile/serve.mjs 4173
```

Android（需要 JDK 22 + Android SDK；请使用**你自己的**签名密钥，`keystore.properties` 与 `*.keystore` 不在仓库内）：

```powershell
cd android-app
node node_modules\@capacitor\cli\bin\capacitor sync android
cd android
.\gradlew.bat assembleRelease
```

要恢复完整版功能（22 套抄录卷、原卷 PDF 库、3786 词），请使用私有完整仓库/安装包，或自行提供你有权使用的材料（放入 `data/real-exam-pdfs/`、`data/transcribed-parts/`、`data/transcribed-real-papers.json`，并更新 `data/english-vocabulary.json` 与 `data/real-exam-sources.json`）。

## 公开版安装包（任何人可下载）

- 发布页：https://github.com/meddock111/zhisheng-zsb/releases/tag/v2.0.0-public
- 附件：`ZhiSheng-ZSB-Setup-2.0.0-Public.exe`（125,136,997 B）、`ZhiSheng-ZSB-2.0.0-Android-Public.apk`（8,364,601 B，versionCode 20059 / 2.0.0-public）、`ZhiSheng-Mobile-PWA-2.0.0-Public.zip`（4,928,278 B，SW r43）
- 这是去除了版权材料的净化版：8449 题、428 技巧、3312 词、图片入库/逐项辨析等保留；没有 22 套真题抄录、原卷 PDF、用户词表 474 词。

## 完整版安装包 / 私有仓库

- 私有完整仓库：`https://github.com/meddock111/zhisheng-zsb-full-private`（仅所有者可见；含完整素材、历史与发布页）。
- 完整版安装包（Windows / Android APK / 手机 PWA）发布在该私有仓库的 **Releases** 页面：https://github.com/meddock111/zhisheng-zsb-full-private/releases/tag/v2.0.0 （**不随公开仓库分发**）。
- 公开仓库的源码不包含完整版安装包附件；如果你需要可直接安装的包，请从私有 Releases 获取。

## 安全与版权

- 不要提交 `keystore.properties`、`*.keystore`、`*.jks`、`study.db`、备份文件、`.env` 或任何 API Key。
- 桌面 API Key 只保存在各机 `%APPDATA%\知升专升本\study.db`，用 Windows safeStorage 加密；不随仓库/安装包分发。
- 如果想把公开仓库中的任何第三方资料重新加入，请先确认你有再分发授权；本项目 `package.json` 为 `UNLICENSED`，公开前请自行添加合适 LICENSE（若你希望开源）。
