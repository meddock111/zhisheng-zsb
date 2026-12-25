# 51 识图修复：阿里千问 API 的 qwen4-max / deepseek-v4.1-flash-1214 自动识图（2026-12-25）

> 用户：“为什么在客户端不能识图,我使用的是阿里的qwenAPI,里面的qwen4-max和deepseek-v4.1-flash-1214都不能识图,你给我调整一下,找找插件”。

## 1. 实际排查结果（用本机已保存配置做的真实 API 验证，不展示/不写出 Key）

- 本机保存的 Base URL：`https://cn-beijing.maas.qianwenaiapi.com/compatible-mode/v1`；主模型：`qwen4-max`；识图插件当时为空。
- 直接向该接口发**真实图片**（240×120 左红右蓝测试图 + 本机已保存的画板 JPEG）验证：
  - `qwen4-max`：HTTP 200，正确识别“左红右蓝”和画板式子（`lim (2x)/(3x)=2/3`，等价无穷小替换，verdict=correct；带/不带 `enable_thinking:false` 都能读出图片；带图的 usage 里 `image_tokens>0`）。
  - `deepseek-v4.1-flash-1214`：HTTP 200，正确识别“左红右蓝”和同一张画板；带/不带 `enable_thinking:false` 都能读出图片。
  - `qwen3-vl-plus`：HTTP 200，识别正确。
  - `qwen-vl-max`：HTTP 404 `Model not exist`（该账号/该端点无此模型；不是识图故障）。
  - `/models` 返回 200，模型清单里含 `qwen4-max`、`deepseek-v4.1-flash-1214`、`qwen3-vl-plus`。
- 结论：**这两个模型本身都支持图片，API 也正常；问题在客户端识别/配置逻辑**。

## 2. 客户端实际修了什么

### 2.1 视觉模型名单直接漏了 `deepseek-v4.1-flash-1214`

- 旧 `looksVisionModel`（桌面 `src/main/ai.ts`）和 `aiModelSupportsVision`（手机 `app.js`）只匹配 `qwen4-max` 等，不匹配 `deepseek-v4.1-flash-1214`。
- 当主模型选 deepseek-v4.1-flash-1214、插件留空时，客户端会**在请求前直接拒绝**“当前主模型不支持识图”，根本没调用 API。
- 现在自动识别：
  - Qwen：`qwen4-max / qwen4-plus / qwen4-flash`、`qwen3.5–3.8`、`qwen3-vl*`、`qwen-vl*`、`qwen*vl`、`qwen*omni`、`qvq`；
  - DeepSeek：`deepseek-v4.1-flash*`、`deepseek-v4*vision*`、`deepseek-vl*`；
  - 其余 `gpt-4o/4.1/4.5/5`、`claude-3/4`、`gemini`、`glm-4v`、`doubao*vision` 等保持。

### 2.2 识图插件“只填模型”不再报错

- 旧逻辑：`visionBaseUrl` 和 `visionModel` 必须成对填写；只填模型会报“只填了一项”。
- 现在：**只填识图模型即可**，Base URL 留空沿用主模型 Base URL；同一地址时 API Key 留空沿用主模型 Key；桌面和手机一致。
- 插件 Base URL 填了但模型没填才提示不完整；都留空仍自动尝试主模型。
- UI 文案/占位符更新；识图模型输入框增加候选：`qwen4-max`、`deepseek-v4.1-flash-1214`、`qwen3-vl-plus`、`qwen3-vl-max`、`qwen-vl-plus`、`gpt-4o-mini`（桌面用 datalist，手机用 datalist；也可手动输入）。

### 2.3 “测试识图连接”改为真实图片测试（以前只发文字）

- 旧测试只发“这是一次识图插件连通性测试（本轮只发文字）请只回复 OK”，只能证明接口能连通，**不能证明模型真的会读图**。
- 现在发送一张 240×120、**左红右蓝**的 PNG（文本标记 `【VISION_TEST_IMAGE】`），要求模型回复颜色；只有回复同时包含“红/red”和“蓝/blue”才判成功，否则报：
  `AI_VISION_TEST_FAILED` /“能连通，但没有识别出红蓝测试图（返回：…），可能不能真正读取图片，请换 qwen4-max / deepseek-v4.1-flash-1214 / qwen3-vl-plus 等”。
- 成功提示：“识图插件连接成功，已用真实图片验证：… 读出‘红色，蓝色’”。桌面按钮改名“测试识图连接（发红蓝图实测）”，手机同样提示；测试不读取用户画板。
- 真实图片测试同时验证了桌面和手机请求体里的 `messages[*].content` 是 `[{type:'text'}, {type:'image_url', image_url:{url:'data:image/png;base64,...'}}]`。

### 2.4 关闭思考模式的判断补齐千问 API 域名与 DeepSeek V4.1

- 旧逻辑只在模型含 qwen 或 URL 含 `aliyuncs.com` 时加 `enable_thinking:false`。
- 现在额外覆盖：URL 含 `qianwenaiapi.com` / `qianwenai.com`，模型含 `deepseek-v4.1-flash` / `deepseek-v4*vision`。
- 真实接口验证：`deepseek-v4.1-flash-1214` 在该端点带 `enable_thinking:false` 返回正常 `content`（不是只返回 reasoning），画板审核 JSON 可直接解析。

### 2.5 推荐配置（你不用再单独“找插件”）

- **主模型就是 `qwen4-max`**：直接留空识图插件即可，程序自动用主模型识图（本机当前就是这份配置；保存过的画板审核已有 `qwen4-max` 成功记录）。
- **主模型是 `deepseek-v4.1-flash-1214`**：现在也自动用主模型识图，不需要插件。
- 若主模型是**纯文本模型**（如 `deepseek-chat`）：到“设置 → AI 接口 → 识图插件”或手机“我的 → 识图插件”只填 `qwen4-max` / `deepseek-v4.1-flash-1214` / `qwen3-vl-plus`，Base URL、Key 都可留空沿用主模型（同一个千问 API Key 的前提下）。
- 该账号实测 `qwen-vl-max` 不存在；`qwen3-vl-plus` 可用；`qwen3-vl-max` 未实测。

## 3. 验证

- Vitest：**12 文件 60 项通过**（`tests/board-review.test.ts` 新增 3 项：deepseek-v4.1-flash 主模型自动识图；插件只填模型沿用主 Base/Key + 真实红蓝图连通；只返回 OK 的假测试被拒绝；原 Qwen 用例更新为真实图片断言）。
- 真实 API 探测（本机已保存 key，不外传）：`qwen4-max` / `deepseek-v4.1-flash-1214` / `qwen3-vl-plus` 均正确读图；`qwen-vl-max` 404。实际画板 JPEG 也分别通过两模型识别。
- 桌面主 E2E **34 步通过**（Mock 识图测试分支返回“红色，蓝色”；识图设置/画板审核流程全部通过）；v2 E2E **12 步通过**；手机 E2E **23 步通过**（手机识图测试新增 `【VISION_TEST_IMAGE】` 假分支，真实图片 data URL 走原 aiChat）。
- 打包版冒烟通过（5030 题）；APK **20047** / SW **r31** 签名与内容确认（APK 内含 deepseek-v4.1-flash 识别、qianwenaiapi 域名、`VISION_TEST_IMAGE`、真实图片验证提示）。

## 4. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 243,099,377 B | `F66C0ECDDC5A379AC6C0955BD640914DE9E8C4C7076CE811A55C3C6D2AAF8B57` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20047**，SW r31） | 126,305,815 B | `4123C6C4445F2D966C5AFCB4D542E51C58631ACAD7D41C0ADC53D657F2D25651` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r31） | 122,886,424 B | `B9BC9779E094A4CBFAB765FB9E863A230E9CE3A8BDBE30CA298DB74746B22F99` |

日志：`artifacts/e2e-desktop-vision-fix.log`、`artifacts/e2e-v2-vision-fix.log`、`artifacts/e2e-mobile-vision-fix.log`、`artifacts/vitest-vision-fix-full.log`、`artifacts/apk-verify-vision-fix.log`、`artifacts/smoke-packaged-vision-fix.log`。
