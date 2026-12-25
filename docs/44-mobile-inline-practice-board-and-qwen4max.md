# 44 手机练习页内嵌画板 + 阿里百炼 Qwen4-Max API 适配（2026-12-25）

> 用户反馈：“手机版要在练习题下面加画板而不是在我的里面加. 手机版API还是用不了, 我用的阿里的qwen4-max模型和api, 你再调一下”。

## 1. 手机练习页：题目下方内嵌画板

- 把原来的 `boardView()` 控件抽成可复用 `boardControlsHtml({ inline })`；**手机 `practiceView` 在“上一题/下一题”操作行下面直接内嵌** `<section data-testid="practice-board">`，默认展开（`practiceBoardOpen = true`）。
- 面板头：`✏️ 本题演算画板` + 说明“直接在下面写字/画图演算；与‘我的→手绘画板’共用同一份草稿” + `收起画板/展开画板` 按钮（`data-action="toggle-practice-board"`）。
- 内嵌画板直接复用原手机画板的所有能力：笔/荧光笔/橡皮/形状/文字/LaTeX→PNG/图片/撤销/重做/清空/缩放平移/选择移动删除/PNG/PDF 导出，共用 `state.boardDoc`、`boardHistory`、`boardSettings`、`boardViewport`。`render()` 在 `tab==='practice' && practiceBoardOpen` 时同样调用 `setupBoardCanvas()` 初始化/绑定当前题下 canvas。
- 原有“我的→手绘画板（增强版）”完整独立页保留，作为同草稿的全屏入口；现在无需进入“我的”，练习题目下面可直接写算。
- 手机 E2E：在章节练习第一题（随机单选）确认 `[data-testid="practice-board"]` 可见、内嵌 `#draw-canvas` 宽高>200；鼠标落笔后 `state.boardDoc.items.length===1`，点内嵌画板的撤销后回 0；随后答题、My 页完整画板、真题卷等旧流程全部通过。

## 2. 阿里百炼 Qwen4-Max API 适配

用户模型：`qwen4-max`，阿里云百炼 DashScope OpenAI 兼容接口。根据阿里云官方文档（2026-12）：调用地址是
`https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions`（国际地域 `dashscope-intl.aliyuncs.com`，专属 Workspace 也可用 `https://{WorkspaceId}.{region}.maas.aliyuncs.com/compatible-mode/v1`）；Qwen4-Max **默认 `enable_thinking=true`**；部分 Qwen 混合思考模型在非流式（`stream:false`）下要求 `enable_thinking:false`，否则会报 `parameter.enable_thinking must be set to false for non-streaming calls`，或者思考占满输出预算导致 `message.content` 为空（旧版还会表现为缺少 content / 无合法 JSON 数组）。

### 2.1 Base URL 自动规范化（`aiEndpoint`）

- 以前只是简单拼 `${base}/chat/completions`；如果用户把百炼地址填成 `https://dashscope.aliyuncs.com`、`https://dashscope.aliyuncs.com/api/v1` 或只填 `/compatible-mode`，就会请求错路径。
- 现在检测 hostname 以 `aliyuncs.com` 结尾时：
  - 空路径、`/api/v1` 等旧/误填路径 → 统一成 `/compatible-mode/v1`；
  - `/compatible-mode` → `/compatible-mode/v1`；
  - `/compatible-mode/v1` → 保持；最后补 `/chat/completions`（已完整路径则不再补）。
- 其他 OpenAI 兼容服务（DeepSeek 等）保持原逻辑（已以 `/chat/completions` 结尾则保持，否则 `/chat/completions`）。

### 2.2 自动关闭 Qwen 思考（`enable_thinking:false`）

- 新增 `aiRequestBodyFor(cfg, url, messages, temperature, tokenBudget)`：
  - 若模型名包含 `qwen` / `qwq`，或请求 URL 为 `aliyuncs.com` → 请求体自动加 `"enable_thinking": false`；
  - DeepSeek 等其他模型请求体不添加该字段（E2E 验证）。
- 这是非 OpenAI 标准参数，仅针对阿里百炼/Qwen，避免思考模式在非流式调用下报错、耗尽 max_tokens 或返回空正文；我们现在若要的是直接答案/JSON，关闭思考最稳定。
- 上次加的推理模型空 content 自动提升 max_tokens（24→4096→8192 等）与多格式回复解析仍保留（其他供应商 reasoner 继续受益）。
- “我的”页 AI 接口设置提示补充：
  - 阿里百炼 Qwen4-Max：Base URL `https://dashscope.aliyuncs.com/compatible-mode/v1`，模型 `qwen4-max`；
  - DeepSeek：`https://api.deepseek.com/v1` + `deepseek-chat`。
- 调试 API 增加 `aiEndpointForTest` / `aiRequestBodyForTest`；E2E 新增 DashScope mock 路由。

### 2.3 验证

- 手机 E2E 23 步通过（0 pageerror/console.error）：
  - 在“我的”页填 Base URL `https://dashscope.aliyuncs.com`（故意不写 `/compatible-mode/v1`）、模型 `qwen4-max`、Key `qwen-test-key`，点“测试 API 连接”→ 成功；
  - 捕获请求 URL = `https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions`；body.model=`qwen4-max`、`enable_thinking:false`、`stream:false`；
  - `aiEndpointForTest`: 根地址、`/api/v1`、`/compatible-mode/v1` 三种输入都返回同一正确 endpoint；
  - `aiRequestBodyForTest`: qwen 请求体有 `enable_thinking:false`，deepseek 请求体没有该字段；
  - 测试完成后恢复 mock-ai 配置，后续 AI 批改/AI 整套出卷等继续通过；内嵌画板落笔/撤销也通过。
- APK 20040 / SW r24：`apksigner verify` 通过；APK 内 `assets/public/app.js` 含 `practice-board-section`、`toggle-practice-board`、`enable_thinking`、`compatible-mode/v1`、`aiEndpointForTest`；`sw.js` r24。
- 本轮未改桌面代码，桌面 exe 仍为 [43 号文档](43-question-small-tip-button.md) 的 `7B0D7839…`。真实阿里云 Key 未在本环境实测（无用户 Key）；E2E 用本地 DashScope mock 验证请求路径与请求体。

## 3. 若 Qwen 仍然失败：请按此检查

1. 安装 APK 20040 或刷新 PWA 到 SW r24；
2. “我的”页 → AI 接口设置：Base URL 填 **`https://dashscope.aliyuncs.com/compatible-mode/v1`**（或只填根域名让程序规范化），模型填 **`qwen4-max`**，Key 填百炼控制台创建的 DashScope API Key（`sk-…`）；点“测试 API 连接”；
3. 若使用国际站，Base URL 用 `https://dashscope-intl.aliyuncs.com/compatible-mode/v1`（或根域名同样会被规范化）；若使用专属 Workspace，使用控制台给出的 `https://{WorkspaceId}.{region}.maas.aliyuncs.com/compatible-mode/v1`；
4. 仍失败：把“测试 API 连接”显示的报错原文（状态码、error message）发给开发者。程序会自动列出 401/402/403/404/429 或网络/CORS 的具体原因。

## 4. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe`（未改，同 43 号） | 243,077,191 B | `7B0D783971990883CCFA37D34CBBBD9F218CCFC8C71B52DB9E86389617C1B7A3` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20040**，SW r24） | 126,277,912 B | `E99FA93CE8E8EFB6C9F5BD276C6F209B1B1D1316FBAA2199359F02513C599E49` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r24） | 122,858,243 B | `95BACC75F419B02B1874BA47C7BF16A90CA6E124E5AF5DCF9B72F045F8654B0C` |

日志：`artifacts/e2e-mobile-inline-board-qwen.log`、`artifacts/build-mobile-inline-board-qwen.log`、`artifacts/gradle-mobile-inline-board-qwen.log`、`artifacts/apk-verify-mobile-inline-board-qwen.log`。
