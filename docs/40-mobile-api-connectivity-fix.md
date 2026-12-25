# 40 手机 API 不能用：原生 HTTP 配置修复 + 连通性诊断（2026-12-24）

> 用户反馈：“手机的API不能使用为什么，你在调整调整”。

## 1. 排查结论（此前很可能失效的环节）

1. **APK 的 `CapacitorHttp` 没在 Capacitor 配置里启用**。`capacitor.config.json` 原先没有 `plugins.CapacitorHttp.enabled=true`；Android 原生 `isEnabled()` 读该配置（默认 false），桥接层就不会把 `fetch`/XHR 改成原生请求。之前 `aiChat` 只检查 `window.Capacitor.Plugins.CapacitorHttp` 后就直接调用，如果该插件代理在 WebView 里不可用，会退回浏览器 `fetch`，在 Android WebView 里被 CORS 拦截；APP 原生路径依赖 `window.Capacitor` 注入时机。
2. **没有给请求设超时/没有友好错误**：原生请求失败时直接抛底层异常；网络慢/接口地址/Key 问题混在一起，用户只看到“不能用”。
3. **自建/代理 API 的 http 明文在 Android 9+ 默认被拦**（`usesCleartextTraffic` 未开）。
4. 另：此前只有保存按钮，没有“测试 API 连接”；用户填错 Key/Base URL 也难定位。

本次无法用真实 Key 做在线调用（无用户 Key）；上述为代码/配置层面的根因修复，并用 Mock/E2E 验证完整传输路径与 UI。

## 2. 修复内容

### 2.1 Android 原生 HTTP / 网络配置

- `android-app/capacitor.config.json` 增加：
  ```json
  "plugins": { "CapacitorHttp": { "enabled": true } }
  ```
  `cap sync` 后已确认 `android/app/src/main/assets/capacitor.config.json` 写入；APK 内 `assets/capacitor.config.json` 也包含该配置。现在即使 `Capacitor.Plugins.CapacitorHttp` 不存在，全局 `fetch` 也会被 Capacitor 桥接成原生 HTTP，绕过 WebView CORS。
- `AndroidManifest.xml` 的 `<application>` 增加 `android:usesCleartextTraffic="true"`；APK 合并清单已验证含该属性。HTTPS 仍推荐（DeepSeek 默认 `https://api.deepseek.com/v1`）；该开关只为自建/局域网 http 网关保留兼容。

### 2.2 `mobile/app.js` 的 `aiChat` 传输加固

- Base URL 先校验 `http(s)://`；缺 Key 的提示改为“请先在‘我的’页顶部填写并保存 API Key”。
- **先走原生**（如存在 `Capacitor.Plugins.CapacitorHttp`）：`post({ url, headers, data: JSON 字符串, responseType:'json', connectTimeout:20000, readTimeout:120000 })`；把对象 body 明确序列化为 JSON 字符串，避免不同平台对 object body 的解析差异。
- 原生抛非 HTTP 错误时 **fallback 到 fetch**；`fetch` 走由 CapacitorHttp 补丁（或浏览器 CORS 允许的 DeepSeek 直连），并加 120 秒 AbortController 超时。
- 统一解析：
  - HTTP 非 2xx → 401 Key 无效/过期、402 余额不足、403 权限、404 Base URL/模型、429 限流，并带服务端 detail 前 400 字；
  - 2xx 但无 `choices[0].message.content` → 显示 `data.error`（若有）和“模型名/Base URL 兼容性”提示；
  - 全部网络失败 → 合并原生/fetch 错误并列出排查清单（域名可达、Base URL 常以 /v1 结尾、Key/模型、浏览器 CORS、APK 原生 HTTP、手机网络）。
- 仍保持原有 `fetch` 分支用于 PWA；Mock E2E 请求数逻辑已更新。

### 2.3 “测试 API 连接”按钮（两个入口）

- **“我的”页 AI 接口设置**：新增 `测试 API 连接` 按钮（`data-action="me-ai-test"`），会先保存当前 Base URL/模型/Key，再发送一条最小请求“这是一次接口连通性测试。请只回复：OK”（max_tokens 24，temperature 0）；结果显示在 `#me-ai-test-result`：成功显示 `连接成功（模型）：…`，失败原样显示上述具体错误（不再静默）。
- **AI 批改页**的“AI 接口设置”也增加同名按钮（`data-action="ai-test-config"`）与 `#ai-test-result`反馈。
- 旧测试/业务请求仍走同一个 `aiChat`，所以一处修好后 AI 批改、错题精讲、整套出卷、真题卷 AI 解析一起受益。

## 3. 验证

- 手机 Edge E2E：**23 步通过，0 pageerror/console.error**。新增断言：在“我的”页保存 `mock-ai.local/v1` + `mock-model` + `test-key` 后点 `测试 API 连接`，`#me-ai-test-result` 显示“连接成功”，Mock 请求数 `mockAiRequested` 依次为 2（精讲+连通测试）、3（批改）；随后 AI 批改 82 分流程继续通过；AI 整套出卷/真题卷演算板/AI 解析/画板等原流程全部通过。
- APK 验证：`versionCode=20036`，`apksigner verify` 通过，APK 内 `sw.js` 为 r20、`assets/capacitor.config.json` 含 `CapacitorHttp.enabled:true`、`assets/public/app.js` 含新 `aiHttpErrorMessage` 与“测试 API 连接”；合并 AndroidManifest 含 `usesCleartextTraffic=true`。
- 桌面端未改：沿用 [39 号文档](39-real-paper-scratchpad-and-ai-analysis.md) 的 exe（hash 见下）；Vitest 仍为先前 **10 文件 51 项**（本轮只改 mobile/app.js 与 Android 打包配置，未改桌面/共享代码/题库）。
- 手机 PWA：重新打包 r20；Edge E2E 通过；打包冒烟沿用上轮 5030 题通过的桌面 exe。

## 4. 用户如何自查

1. 更新安装最新 APK（20036）或刷新 PWA 到 SW r20；
2. “我的”页最上方 **AI 接口设置（API Key）**：Base URL 常用 `https://api.deepseek.com/v1`，模型 `deepseek-chat`，粘贴自己的 Key（保存后只显示“已保存”，不回显）；
3. 点 **测试 API 连接**：
   - 显示“连接成功”：网络/Key/模型可用；
   - 401：Key 错或过期；402：余额不足；404：Base URL 或模型名不对；429：限流；网络失败：看提示逐项（常见是 Key 填错、域名被网络拦、或自建接口未开 CORS/未用 HTTPS）。
4. 若需在浏览器 PWA 直连非 DeepSeek 服务，请确认对方允许 CORS；Android APK 走原生 HTTP 不受 CORS 限制。
5. 换成最新 APK 后仍失败，把 `测试 API 连接` 显示的文字发给开发者；其中会含状态码/服务端错误摘要，便于定位（不会显示 API Key）。

## 5. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe`（未改，同 39 号） | 243,068,947 B | `74CC01269D30BE530E696AECBF42FAA6BCC491D686B7A62FB3E56E53B9F4F41D` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20036**，SW r20） | 126,259,690 B | `3E69C09EE8EE81B8F11C1949494368F1AA0319010C694657D42BA52541E9011F` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r20） | 122,839,691 B | `CD894D224A0D1F3E572D5418423EC3B9A98409335225BEEFFBB152B179E257A6` |

日志：`artifacts/e2e-mobile-ai-fix.log`、`artifacts/build-mobile-ai-fix.log`、`artifacts/cap-sync-mobile-ai-fix.log`、`artifacts/gradle-mobile-ai-fix.log`、`artifacts/apk-verify-mobile-ai-fix.log`。
