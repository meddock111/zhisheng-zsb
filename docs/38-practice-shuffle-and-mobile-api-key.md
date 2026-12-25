# 38 练习随机顺序 + 手机“我的”页直接填写 API Key（2026-12-24）

> 用户反馈：“题库打乱顺序,每次做题都是不一样的题,还有手机版没用填写apikey的地方”。

## 1. 练习随机顺序

### 桌面（SQLite 仓储）

- 新增 `StudyRepository.shuffledAttemptIds(fingerprint, ids)`：用现有 Fisher–Yates `shuffle` 每次生成独立顺序；按指纹把上一轮首题存进 `app_settings`（`practice_first:<fingerprint>`），新一轮首题若碰巧相同就交换前两题，避免“连续两次第一题一样”。
- 接入：
  - `startChapterAttempt`：**新建**章节练习按章节全部已审核 active 题乱序；正在进行的 attempt 继续使用时保持原顺序（不会因刷新/续做重新洗牌）；
  - `startPoolAttempt`（错题重练、收藏练习）新建时也乱序；
  - `startReviewAttempt` 到期题也乱序；
  - 模拟考/智能/限时 exam 原本已随机，保持。
- 测试兼容：`tests/repository.test.ts` 原先断言前 5 题固定为 math-01/math-08/…，改为“题数相同 + 题号集合相同”，并新增断言 restart 后顺序不同且首题不同；需要特定题型的测试改为按 `questionId` 显式取 math-01/math-08/math-09。`tests/ai.test.ts` 同理改为按 math-01 取错题；模拟卷测试改为答 payload 的第 1 题（新题库题型混合，随机 5 题不保证有单选）。
- 主桌面 E2E 依赖逐题 `math-01`/`math-08`/`math-09` 的既有断言，所以 `scripts/e2e.mjs` 的 Electron 子进程设置 **仅测试用** `ZSB_DISABLE_SHUFFLE=1` 保持固定顺序；真实启动不设该环境变量。随机性由 Vitest 的 restart-order 断言和手机 E2E 覆盖。

### 手机（localStorage）

- 新增 `shuffleQuestionIds(ids, avoidFirst)`（Fisher–Yates）；章节开始 `data-action="start"` 对本章全部题乱序后写入 `state.session.ids`；用 localStorage `zhisheng.mobile.lastFirst.v1` 按 `subject|chapter` 记住上轮首题，避免连续两次首题相同。
- `review-start` 的到期队列也乱序；模拟考试仍用既有乱序；当前会话退出后用“开始本章练习”重新开始会重新打乱。练习页 header 加提示“题目每次新建时随机排序；退出后重新开始会再次打乱。”
- E2E：数学·函数、极限与连续（174 题）→记录第一次 `session.ids` → 退出 → 再开始 → 两次长度 174、题号集合相同、数组不同且首题不同。之后 E2E 用 `session.index` 跳到一道 `single_choice`（新题库混合题型，随机首题不一定是单选）；答错后同样跳到另一道未答单选题。

## 2. 手机版 API Key 入口（“我的”页直接可填）

- 之前手机实现在 `AI 批改` 页有 “AI 接口设置”（`#ai-base-url/#ai-model/#ai-api-key`），但入口隐蔽（我的 → 全部功能 → AI 批改）；用户没找到。
- 本轮在 **“我的”页最上方**新增 `#me-ai-settings` 卡片：“AI 接口设置（API Key）”：
  - Base URL、模型、API Key（密码框）输入；保存按钮 `data-action="me-ai-save-config"`；显示当前是否已保存/模型；
  - 保存用同一 `zhisheng.mobile.ai.v1` localStorage 配置（`meAiNotice` 文案“API Key 已保存到本机…”）；与 AI 批改/错题精讲/整套出卷共享；明文仅本机、不随备份导出；
  - “打开 AI 批改”按钮直达；全部功能按钮改为“🤖 AI 批改 / API Key”；原 AI 页表单保留。
- E2E 改为在“我的”页直接填写 `#me-ai-base-url/#me-ai-model/#me-ai-api-key` → 点保存 → 断言 `localStorage` 生效且卡片显示“API Key 已保存到本机” → 再打开 AI 批改，原有 Mock 82 分流程继续通过。

## 3. 校验

- Vitest **10 文件 49 项通过**（含随机 restart 顺序断言）。
- 手机 Edge E2E **23 步通过**（0 pageerror/console.error）：随机顺序两次、API Key 我的页保存、旧 AI/画板/题库/导入等全部流程。
- 桌面主 E2E **32 步通过**（`ZSB_DISABLE_SHUFFLE=1` 固定顺序）；v2 E2E **12 步通过**；打包冒烟 `approved:5030` 通过；APK 20034 / SW r18 签名验证通过。
- 题库仍 5030（上次扩充未改），技巧仍 416。

## 4. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 243,065,965 B | `2BDF481003C962E25C83F3D32475E490C331CF7FD34CFFD46267E85786787FE5` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20034**，SW r18） | 126,255,085 B | `2DFF68CAD00DE1BF0BE4413D214177B3981231C073ADC4F6B28FC0B295ED9DD3` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r18） | 122,835,175 B | `C59CFB009B0CC7E603DB5981FFAD0C13645622D7C338F568516AAAF5D7BB722D` |

日志：`artifacts/vitest-shuffle-apikey-all.log`、`artifacts/e2e-mobile-shuffle-apikey.log`、`artifacts/e2e-shuffle-apikey.log`、`artifacts/e2e-v2-shuffle-apikey.log`、`artifacts/desktop-package-shuffle-apikey.log`、`artifacts/gradle-mobile-shuffle-apikey.log`、`artifacts/apk-verify-mobile-shuffle-apikey.log`、`artifacts/smoke-packaged-shuffle-apikey.log`。
