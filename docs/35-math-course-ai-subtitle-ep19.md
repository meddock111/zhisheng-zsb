# 35 高数一全程班：登录后拿到 p19 AI 字幕，补「数轴法」1 条（2026-12-24）

## 1. 这次登录后确认了什么

- 用户给的已登录 Bilibili 标签（`https://www.bilibili.com/`）已在其浏览器会话中；本轮利用它打开软件内置课程 `math-sh-1`（BV1Me516mExt）的 **p19「第一章 第二节 极限的计算」**。未导出/保存 Cookie，未把会话写进项目文件。
- 之前匿名 `player/v2` 返回 `need_login_subtitle:true, subtitles:[]`，页面上也看到“暂无字幕”；**登录后的** `x/player/wbi/v2` 则返回 `need_login_subtitle:false`、`login_mid` 非 0，并且有一条 **`ai-zh` 的 AI 字幕**（`type:1, ai_type:0`）。
- 从该响应取到签名后的 `subtitle_url`，下载字幕 JSON：**212,476 字节，1448 条字幕，时间 0.98–3591.08 秒**（约 59.9 分钟）。文件在 `artifacts/bili-ep19-subtitle.json`（内部审计用；不在交付包中）。
- AI 总结接口 `view/conclusion/get` 对 p19 返回 `-403`，所以本轮使用的是 **AI 字幕**，不是 AI 总结。

## 2. 从字幕里提取的新技巧

p19 在约 1305–1497 秒处讲了「数轴法」：把等价无穷小的差记在两根数轴上。此前技巧库没有这一条，本轮新增：

- **`tip-math-288` 等价无穷小数轴法：两根数轴记二阶与三阶差**（函数、极限与连续 / 极限与连续）
  - 三阶数轴（x>0 时从小到大）：`arctan x < sin x < x < arcsin x < tan x`，相邻两格之差都 ∼ `x³/6`；
  - 二阶数轴：`ln(1+x) < x < eˣ−1`，相邻两格之差都 ∼ `x²/2`；
  - 例如 `tan x − arcsin x ∼ x³/6`、`x − ln(1+x) ∼ x²/2`、`eˣ−1−ln(1+x) ∼ x²`。
  - 原字幕里“右边减左边为正、左边减右边为负、数几格就乘几格”的口述，整理成 mnemonic 和 caution（x<0 左右顺序反过来；相减不能只用主项等价替换）。
- 同一集的其他内容（七种未定式、幂指函数 `u^v=e^{v ln u}`、等价替换、抓大头、有理化、重要极限）经与现有 288 条数学卡片对照，已有对应卡片，不重复造卡。

## 3. 为什么还没有 79 集全做完

- 登录后的播放器接口是按 **cid** 一次返回一条字幕 URL；79 集需要逐个带登录态的 `player/wbi/v2` 请求。当前 DSH browser 工具能操作这个标签，但不暴露 Cookie/批量脚本接口，不能在本地脚本里把登录态复用给 79 次请求（浏览器里逐集取又超过本轮可用交互量）。
- 因此本轮**只实际拿到了 p19 的字幕并新增 1 条**；其余 78 集仍是 [29 号文档](29-math-course-79-episode-audit.md) 的**目录级审计**，不能宣称逐集看完了。没有为了凑数编造“视频里说过”的话。
- 下一步如果能把已登录标签的 `player/wbi/v2` 结果批量取出，或允许导出该标签的登录态，可把剩余 78 集字幕逐集对照并补卡。

## 4. 校验与数量

- 新增后：**416 条 = 数学 288 + 英语 36 + 计算机 40 + 语文 52**；仍 **30 章**。
- 函数、极限与连续 **126** 条；公式段总数 **2591**；validator **valid:true / 0 errors**。
- `tip-math-288` 的 8 个差值用 SymPy 重算：0 failed（`artifacts/numberline-tip-sympy-verification.json`）。
- 更新断言后：手机 Edge E2E **23 步通过**（416 条 / 126 条该章节）、桌面 v2 E2E **12 步通过**、打包冒烟通过（2130 题）；APK versionCode **20031**，SW **r15**，签名验证通过。
- 本轮重新打包：桌面 exe 与手机 APK/PWA（因为技巧库变了）。

## 5. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 242,569,080 B | `CF3E3F87CD902CE60FE3C3A60472CAF7DC90B38D8EE69966030266425413E965` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20031**，SW r15） | 125,335,827 B | `0965B1E6B9856FC7E1F13505C489BF5719FC022C028211FBF0EFAC39ABE261D0` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r15） | 121,906,993 B | `CB99398085039E8277CB32F64D2073A05EAF3B2CA223AFC3B7D38EC651BDB153` |

日志：`artifacts/build-mobile-numberline.log`、`artifacts/e2e-mobile-numberline.log`、`artifacts/e2e-v2-numberline.log`、`artifacts/desktop-package-numberline.log`、`artifacts/gradle-mobile-numberline.log`、`artifacts/apk-verify-mobile-numberline.log`、`artifacts/smoke-packaged-numberline.log`。
