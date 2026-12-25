# 41 AI 整套出卷：JSON 数组解析容错 + 自动重试/拆批（2026-12-24）

> 用户报错：“整卷生成失败：AI 没有返回合法 JSON 数组，请重试或更换模型”。该文案来自手机端 `mobile/app.js` 的 `extractAiArray()`。

## 1. 根因判断

旧 `extractAiArray()` 过于脆弱：

1. 只对“整段响应恰好被 ```json … ``` 包裹”的情况脱围栏；模型在 JSON 前后加一句说明（如“以下是题目：…”）时，`^```…```$` 匹配失败；
2. 兜底用 `indexOf('[')` 到 `lastIndexOf(']')` 截取：若 JSON 后面还有带方括号的说明/引用（如“[注]”），或数组被 `max_tokens` 截断，就直接 `JSON.parse` 失败；
3. 不支持尾逗号等常见轻微格式瑕疵；
4. 一次解析失败就整卷失败，不重试也不减小批次。真实模型在 5 题一批、尤其含材料/主观题时，更容易返回说明文字、尾逗号或超长截断（实际模型不是 Mock，格式不保证严格）。

## 2. 修复（仅手机端本轮；报错文案属于手机）

### 2.1 更健壮的 `extractAiArray()`

- 去 BOM/零宽字符后先直接 JSON 解析；
- 对整个响应中**任意位置**的 ```json / ```javascript / ```js 代码块提取并解析；
- 平衡括号扫描：从任意 `[` 或 `{` 起，按字符串/转义状态找真正配对的闭合，只接受“题目对象数组”（元素是带 `stem`/`knowledgePoint` 的对象）或 `{questions|items|data|result:[...]}`，避免把说明中的 `[1]`、选项字符串数组误认成题目；
- 解析失败后尝试修复**尾逗号**（`,]` / `,}`）及零宽字符再解析；
- **截断抢救**：若数组末尾被截断但前面的题目对象完整，扫描并返回完整对象；不足题数时交给上层重试/拆批；
- 错误消息现在带“响应开头 120 字”，并提示系统会重试/拆批；不再只给笼统“重试或更换模型”。
- 该函数同时用于 AI 单题出题和整套出卷，单题出题也受益。

### 2.2 `generatePaperBatch()`：同一批重试 + 自动拆小批

- 原来 `generateAiPaper()` 每个模板块只调用一次 AI，直接 `extractAiArray`。
- 现在每个块交给 `generatePaperBatch(template, sectionTitle, group, scores)`：
  1. 第 1 次：原温度 0.55；解析失败或返回题数不足 → **同批重试**一次（温度 0.15，更稳定）；
  2. 仍失败且该批题数 >1 → **对半拆批递归**（保持原顺序：左半/右半），例如 5 题拆 3+2，继续失败拆到 1 题；进度文案显示“这一批返回异常，自动拆成更小批次重试…”；
  3. 若鉴权/HTTP 状态码/网络/“请先保存 API Key”等硬错误，直接抛出，不浪费额外请求；JSON 解析/题数不足类错误才重试；
  4. 最终仍失败时错误说明“已自动重试并把题量降到 1 题仍无法解析：<具体原因>”。
- 每批仍校验题数、题型、选项、答案（原有 `normalizeAiPaperQuestion` 未变）；整卷总题数/21题等保持。

## 3. 验证

- 手机 E2E（真实 Edge 390×844，**23 步通过，0 pageerror/console.error**）：
  - 通过 `window.__zhishengMobile.parseAiArrayForTest` 直接验证 5 种响应：
    1. 带说明文字的 fenced JSON → 提取 2 题；
    2. 带说明文字 `{"questions":[...]}` → 提取 2 题；
    3. 截断（缺末尾 `]`，对象完整）→ 抢救 2 题；
    4. 尾逗号 `[... ,]` → 修复解析 2 题；
    5. 损坏到无完整题目的响应 → 明确失败（ok=false）。
  - Mock 第一块（math 2025 的 5 道单选）**连续 2 次返回“说明文字+截断的2题”**：程序抢救 2/5 不足 → 同批重试（仍不足）→ 自动拆成 3+2 两批均成功；随后 21 题整卷、演算板、交卷、逐题 AI 解析、自评 8/100 全部照常通过；`mockPaperRequests` 由 8 变为 **11**（原1次→首试+重试+拆2批=4；其余7块正常），`mockPaperSingleFailures===2`。
  - 之前 23 步的随机顺序、我的页 API Key/测试连接、AI 批改、错题精讲、画板、PDF、题库等全部保持通过。
- APK 20037 / SW r21：`apksigner verify` 通过；APK 内 `assets/public/app.js` 已含 `parseAiArrayForTest`、`generatePaperBatch`、`自动拆成更小批次重试` 字符串；`sw.js` 为 r21。
- 桌面 exe 本轮未改（桌面报错文案与手机不同、用户报的是手机文案；桌面 `src/main/ai.ts` 的整套出卷解析/重试仍是原逻辑，未在真 AI 上验证）。题库仍 5030、技巧 416；Vitest 仍 51 项（本轮只改 mobile/app.js 与手机 E2E）。

## 4. 用户端怎么表现

- 更新 APK 20037 或 PWA r20 以后的包；
- 重新点“AI 整套出卷” → “生成一整套仿真卷”；
- 如果 AI 第一次返回带说明/围栏/尾逗号/部分截断的 JSON，会自动修复；如果首块格式仍不行，会自动同批重试一次，再不行自动拆成更小批次继续，不需要用户改模型或反复点击；
- 只有所有重试/拆批都不行（或 API Key/额度/网络硬错误）才会显示最终失败原因（含响应开头，便于判断模型是否不兼容 JSON）。

## 5. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe`（未改，同 40 号） | 243,068,947 B | `74CC01269D30BE530E696AECBF42FAA6BCC491D686B7A62FB3E56E53B9F4F41D` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20037**，SW r21） | 126,261,254 B | `7432E919B0168BBA24FEEA3B14ADC4471607A0DFEC9D515D4C4A674CC04CF88B` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r21） | 122,841,245 B | `3824F48FA29B928AF25517E57C56C9CE6CA647D9975BAD89DA17E04AEC55B1FB` |

日志：`artifacts/e2e-mobile-aipaper-json-fix.log`、`artifacts/build-mobile-aipaper-json-fix.log`、`artifacts/gradle-mobile-aipaper-json-fix.log`、`artifacts/apk-verify-mobile-aipaper-json-fix.log`。
