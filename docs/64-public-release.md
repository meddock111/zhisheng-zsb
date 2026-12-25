# 64 公开版安装包（去版权材料 · GitHub Releases 可匿名下载）

## 发布页

**https://github.com/meddock111/zhisheng-zsb/releases/tag/v2.0.0-public**

公开源码仓库：https://github.com/meddock111/zhisheng-zsb  
完整私有仓库：https://github.com/meddock111/zhisheng-zsb-full-private （Releases v2.0.0 为完整版安装包）

## 附件（3 个）

| 附件 | 说明 | 大小 | SHA-256 |
|---|---|---|---|
| `ZhiSheng-ZSB-Setup-2.0.0-Public.exe` | Windows 桌面净化版 | 125,136,997 B | `6D47321A536F85E75028FCAB0AB153FEFCF94B24BCC9E42C4DB2A60802DB430E` |
| `ZhiSheng-ZSB-2.0.0-Android-Public.apk` | Android 净化版，versionCode **20059** / versionName **2.0.0-public**，自签名 v1/v2 | 8,364,601 B | `D396DFC7A475A8AFA3EBF7CB95CE8475596B5C5A8DE88D5B994AD46FE2A92ABA` |
| `ZhiSheng-Mobile-PWA-2.0.0-Public.zip` | 手机 PWA 净化版，SW **r43** | 4,928,278 B | `53CA218D04059F15E9C84DF86DAC9EA2A23D8573F6E4FEB44BEC35053633853C` |

> 完整版（含 22 套真题抄录、20 套/23 份原卷 PDF、3786 词）仅放在私有仓库 Releases v2.0.0；公开版去除了这些版权/授权未核实的材料。

## 公开版保留 / 移除

保留：8449 题四科题库（bankVersion 3.1.0）、428 条技巧、章节练习/模拟考/错题/收藏/复习/统计、批量导入、图片入库、选择题逐项辨析（内置 math-01/02/09 + AI 自动生成缓存）、AI 出题/整卷/批改/精讲、画板、背单词 **3312 词**（ECDICT MIT 3300 + 基础补充 12）。

移除：22 套真题/一模全文抄录（`transcribed-real-papers.json` 为空壳、`real-exam-sources.json` 为空）、`data/real-exam-pdfs` 内容（仅 README 占位）、`research/shandong` 官方/第三方资料、用户词表 PDF 新增的 474 词、展示真题内容的 3 张截图、依赖真题数据的 `tests/transcribed-papers.test.ts`。

## 验证

- 公开源码（净化版）：`pnpm run typecheck` 通过；`pnpm run build` 通过；Vitest **14 文件 74 项通过**。
- 公开桌面 exe：打包冒烟 **PASS**，approved=8449；使用隔离数据目录启动后 DB 中 `real_papers=0`，`builtin_real_papers_version=public-snapshot-no-transcribed-papers`；`resources/real-exam-pdfs` 仅 README 占位（无 PDF）。
- 公开 APK：aapt2 确认 `versionCode=20059`、`versionName=2.0.0-public`；apksigner v1/v2 通过；APK 内 `assets/public/data/english-vocabulary.json` 3312 词（仅 ecdict-core/basic-supplement）、`transcribed-real-papers.json` 0 篇、`real-exam-pdfs` 仅 README、SW r43、无 PDF。
- 公开 PWA zip：87 个文件、4.70 MiB；3312 词、0 篇抄录、无 PDF、SW r43；用 Edge 实际加载：题库 8449、技巧 428、PDF 来源 0、单词 3312、aiPapers 0，0 pageerror/console.error。
- 公开 Release：`draft=false`、3 个附件均为 `uploaded`；**匿名（未登录、不带 token）HEAD 三个附件均 HTTP 200**，大小与上表一致。

## 构建来源

公开版从 `C:\AAAzsb-public`（净化后的公开源码快照，独立 git 历史）构建：
- 桌面 `pnpm run build` + electron-builder --win nsis --x64；版本 2.0.0，未签名。
- Android `capacitor sync android` + `gradlew assembleRelease`；使用与完整版相同的本地 release 签名（签名密钥与 keystore.properties 未提交公开仓库；公开仓库 git 历史无这些文件）。
- PWA `node scripts/build-mobile-pwa.mjs`；PDF.js 使用仓库内 `mobile/vendor`（脚本在缺少 `artifacts/pdfjs-dist` 时回退）。
- 公开构建日志：`artifacts/public-*`（本地保留，不随公开仓库提交）。
