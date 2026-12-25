# 42 手机整卷生成：推理模型空 content / 返回体多格式支持 + 自动抬高 token（2026-12-24）

> 用户报错：“整卷生成失败：AI 返回格式异常（响应缺少 choices[0].message.content）。请确认模型名正确，且 Base URL 兼容 OpenAI 的 /chat/completions。”

## 1. 根因

这条错误由手机 `aiChat()` 的格式检查抛出：HTTP 200 且返回了合法 JSON，但 `choices[0].message.content` 不是非空字符串。最常见两类原因：

1. **推理模型把 max_tokens 用在 `reasoning_content` 上**。DeepSeek 的 reasoner / 新版带思考的模型（如 deepseek-v4-*）思考与正文共用 `max_tokens`；整卷生成按块给 3200–8200 token，思考阶段耗尽时就返回 `content: ""`、`finish_reason: "length"`，正文留在响应里但为空的 content —— 用户看到的就是缺少 content。尤其数学最后的“证明题”块（1 题，约 3200 token）最容易出现。
2. **兼容服务平台返回了不同的 content 结构**：例如 `message.content` 是 `[{type:"text",text:"..."}]` 数组、`choices[0].text`（旧 completions 形态）、或 Responses API 的 `output_text` / `output[]`。旧代码只接受 `message.content` 的 string。

旧 `aiChat()` 还没有自动放大 token 预算；并且 `generatePaperBatch()` 把“AI 返回格式异常”当成立即失败，没有利用已有的拆批重试路。

## 2. 修复（mobile/app.js）

### 2.1 `extractAiReply()`：支持多种回复结构 + 保留诊断信息

- 支持：
  - OpenAI Chat Completions `choices[0].message.content`（字符串）；
  - `message.content` 为多段数组（`[{type:'text',text:'...'}]`，递归拼接）；
  - `message.text` / `message.output_text` / `choices[0].text`；
  - Responses 风格 `output_text`、`output[]`（含 content 数组）；
  - 响应外层包 `data`（`{data:{choices:...}}`）时递归；
- 同时返回 `reasoning`（`message.reasoning_content` / `message.reasoning`）、`finishReason`、响应顶层字段 `keys`，用于后续判断/报错；
- 新增 `window.__zhishengMobile.parseAiReplyForTest` 供 E2E 验证这些结构。

### 2.2 推理模型空 content：自动抬高 `max_tokens` 重试

`aiChat()` 现在把单次 HTTP 发送封装为 `sendOnce(tokenBudget)`，外层最多 3 次预算尝试：

- 若 content 为空，但存在 `reasoning_content` 或 `finish_reason==='length'` → 自动把 `max_tokens` 提高后再发：`max(当前*2, 4096)`，上限 12800；
  - 例：测试连接初始 24 → 4096 → 8192；
  - 例：数学证明题块初始约 3200 → 6400 → 12800；
- 拿到非空 content 立即返回；不会对普通成功请求多发请求；
- 仍在空 content 且有 reasoning 时，报错改为：
  `AI 返回格式异常：模型只返回了推理内容（reasoning_content），没有最终正文（finish_reason=…）。已自动提高 max_tokens 重试至 … 仍为空。通常是推理模型的思考耗尽了输出 token：请在“我的”页把模型改为 deepseek-chat（非推理）或换更快模型。`
  这样能直接告诉用户换模型而非让用户困惑；
- 无 reasoning 且确实没有标准 content 时，错误信息列出响应顶层字段（如 `choices,error,...`）以及 `error` 摘要，便于判断服务商返回结构；
- `generatePaperBatch()` 对 `reasoningExhausted` 错误改为不立即终止，进入拆批路径（更少题量让推理更快落到正文）；缩小到单题仍失败才显示最终错误。鉴权/HTTP 硬错误仍立即抛出不烧请求。

### 2.3 保留上一轮 JSON 容错/拆批

- `extractAiArray` 的 fenced/prose/截断/尾逗号/括号配对抢救逻辑不变；`generatePaperBatch()` 同批重试（0.55→0.15）+ 5→3+2 对半拆批不变。
- `parseAiArrayForTest` 与新增 `parseAiReplyForTest` 仅作为本地调试/E2E 接口，不影响正常流程。

## 3. 验证

- 手机 Edge E2E **23 步通过（0 pageerror/console.error）**：
  - `parseAiReplyForTest` 验证：
    - content 数组 `A`+`B` → `AB`；
    - 旧式 `choices[0].text` → `legacy-text`；
    - `output_text` → `responses-text`；
    - 空 content + `reasoning_content:thinking-only` + `finish_reason:length` → content 为空、reasoning 正确、finishReason length。
  - **测试连接模拟推理模型**：mock 在 `max_tokens=24` 时返回 `content:""` + `reasoning_content` + `finish_reason:'length'`；`aiChat` 自动以 4096 重试后返回 "OK"，`#me-ai-test-result` 显示连接成功；Mock 请求数从原先 2/3 变为 **3（精讲+连通两次请求）/4（+批改）**。
  - 原 AI 整套出卷 Mock（首批截断→重试→3+2 拆批→21 题）、演算板、交卷、AI 解析、自评 8/100、画板/PDF/题库等全部保持通过。
- APK 20038 / SW r22：`apksigner verify` 通过；APK 内 `assets/public/app.js` 已含 `extractAiReply`、`reasoning_content`、`parseAiReplyForTest`；`sw.js` 为 r22。
- 桌面 exe 本轮未改（沿用 41 号 `74CC…`）；本次仅处理“AI 返回格式异常（响应缺少 choices[0].message.content）”对应的手机端报错。

## 4. 给用户的建议

- 更新 APK 20038（或刷新 PWA 到 SW r22）后先点“我的 → 测试 API 连接”。
- 如果用的是 **deepseek-reasoner / 带思考模式的模型**：程序现在会自动把 max_tokens 抬高试 3 档；若仍提示“只返回推理内容”，请在“我的”页把模型改成 **`deepseek-chat`**（非推理，更适合一次性生成严格 JSON 整卷），再点生成。
- 若提示“响应缺少 choices[0].message.content”且响应字段列出 `error` 或不同字段：说明该平台不是标准 chat/completions，检查 Base URL 是否应为 `/v1` 或换服务商/模型。测试连接按钮会直接显示该诊断，可将其发给开发者。

## 5. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe`（未改，同 40 号） | 243,068,947 B | `74CC01269D30BE530E696AECBF42FAA6BCC491D686B7A62FB3E56E53B9F4F41D` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20038**，SW r22） | 126,262,702 B | `D953C085E56461B4FD2660233FC0685C7238919DFAB0857A2193D4F6F2068920` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r22） | 122,842,699 B | `21A68F7E5C24EF9B762BEC05386C51B2927F70472A48D11E054800833AF8F92C` |

日志：`artifacts/e2e-mobile-aireply-fix.log`、`artifacts/build-mobile-aireply-fix.log`、`artifacts/gradle-mobile-aireply-fix.log`、`artifacts/apk-verify-mobile-aireply-fix.log`。
