# 14 手机版 Android APP（APK）

> 日期：2026-12-24（Asia/Shanghai）。为不会运行 `node mobile/serve.mjs` / 不懂“根目录”的用户，把手机版 PWA 用 Capacitor 7.4.5 包装成可直接安装的 Android APK。无需 Node、无需电脑起服务、无需输入局域网地址。

## 1. 最终安装文件

- **APK**：[ZhiSheng-ZSB-2.0.0-Android.apk](../release/ZhiSheng-ZSB-2.0.0-Android.apk)（6,041,670 字节，约 5.76 MiB；2026-12-24 词汇更新版：背单词 3786 词，核心 2903 / 小学基础 883，含《高职高专英语3000词》新增 474 词）
- APK SHA-256：`B2FB00970B6C3FCEFBC44CB8E657886155FBC617097891D14EBE82F52A6571BE`
- 包名：`com.zhisheng.zsb`
- 应用名：**知升专升本**
- versionName `2.0.0`，versionCode `20004`（比上一版 20003 高，可直接覆盖安装更新；同一把签名密钥）
- minSdk **23**（Android 6.0+），targetSdk/compileSdk **35**（Android 15）
- 权限：`android.permission.INTERNET`（视频课堂/外部 B 站链接需要）及 AndroidX 自动生成的一个内部权限；不申请存储、定位、通讯录、相机、通知等。
- 签名：自签名 **release** APK，`apksigner verify --verbose` 通过 v1/v2；证书 SHA-256 `5469bc4cd4ccca39eca87edf20ddbeb06aae9b0532cbc856c943b53bd4556149`。未上架应用商店。

## 2. 怎么安装（用户不用再碰根目录）

1. 把这个 `.apk` 文件发到 Android 手机（USB、微信/QQ 文件传输都行），或直接从电脑文件卡传到手机。
2. 在手机文件管理器里点开 APK。
3. 如果系统提示“禁止安装未知应用”，按提示允许当前“文件管理/浏览器”安装未知应用。
4. 点“安装” → 打开“知升专升本”。图标是墨绿/金色“升”字，启动图是“知升专升本 · 山东专升本 2027 · 手机版”。
5. 如提示“未经 Google Play 验证 / 应用未经确认”，这是自签名应用的正常提示；确认来源是这个文件后继续。若安全软件拦截，选择仅本次允许；本应用不读取短信/通讯录等。
6. **不需要安装 Node、不需要启动服务器、不需要输入 `http://192.168...`、不需要放进任何“根目录”。** 题目、技巧、视频目录都打包在 APK 内（视频本身联网播放）。

**注意：**

- 这是 Android APK，不是 iPhone iOS 包；iOS 需要 Mac + Xcode + Apple 签名，本机无法构建。若手机是 iPhone，需要用上一次的手机版 PWA zip + 浏览器加到主屏幕，或者找有 Mac 的环境再构建 IPA。
- 当前没有连接 Android 真机或模拟器，**未在手机上实际安装/启动**。已做的是：release 构建成功、`aapt2 dump badging` 核对包名/版本/权限/标签、`apksigner` 核对签名、APK 内确认包含 `assets/public/index.html`、`app.js`、`data/question-bank.json`、`data/bilibili-courses.json`、`data/english-vocabulary.json`（确认 3786 词、核心 2903 / 基础 883）；网页内容本身在真实 Edge 390×844 手机视口通过 7 步 E2E。若手机上出现安装或 WebView 兼容问题，请把提示和机型发我，我再修。
- 首次运行题库 2130 题（数学/英语/语文各 505，计算机 615；计算机十模块均 ≥50 题）、技巧库 241 条、**背单词 3786 词（核心 2903 / 小学基础 883；基础区含 the/is/are）**已随 APK 离线打包；练习、技巧、错题/收藏、统计和视频课堂目录不依赖电脑。**视频播放需要给手机联网**（连 B 站官方 iframe）；单词朗读用 Android WebView 的系统 TTS（无语音包/不支持时会提示）。WebView 内的视频/外链可能由手机浏览器或 B 站页面处理。
- 卸载 App 会清掉 App 内的 localStorage 学习记录；目前手机版没有备份/导出/云同步/账号登录。桌面版数据与手机 App 互不相通。
- 未来若要安装新版本覆盖，必须用同一把签名密钥生成；请保留 `android-app/android/zhisheng-release.keystore` 和 `android-app/android/keystore.properties`。自签名的密码在 `keystore.properties` 中，仅用于此个人学习应用。
- 手机 App 与手机 PWA 功能相同：四科 2130 题按章节练习（单选/多选/判断/填空自动判分、解析）、技巧库 **241 条**（数学 142，含导学课/函数/抓大头/因式分解/求导）、**背单词 3786 词（核心 2903 / 小学基础 883）**（音标、词性、中译、英文释义、最多 2 条双语例句；美音/英音系统朗读；认识/生词/收藏；分层切换）、错题本、收藏、统计、手机视频课堂（4 门课 407 集，点击后 B 站官方 iframe 播放）。没有画板、AI 批改/出题、模拟考试、授权真题导入、云同步、协作、间隔复习。

## 3. 打包方式（可复现）

- 目录：`android-app/`（Capacitor 7.4.5：`@capacitor/core`、`@capacitor/android`、`@capacitor/cli`）。
- `android-app/capacitor.config.json`：`appId=com.zhisheng.zsb`、`appName=知升专升本`、`webDir=../mobile`、`androidScheme=https`。
- `android-app/android/app/build.gradle`：`versionCode 20004`、`versionName "2.0.0"`；release 使用 `android-app/android/keystore.properties` 指向的 `zhisheng-release.keystore` 自签名；`minifyEnabled false`。
- 读音：新增 `android/app/src/main/java/com/zhisheng/zsb/WordSpeechPlugin.java`（Capacitor 插件名 `WordSpeech`，用 Android `TextToSpeech` 朗读 en-US/en-GB，缺语音包时回退 en-US）；`MainActivity` 在 `onCreate` 注册插件；`AndroidManifest.xml` 增加 `android.intent.action.TTS_SERVICE` 的 `<queries>`（Android 11+ 查找 TTS 引擎需要）；手机 JS 在 `window.Capacitor.Plugins.WordSpeech` 存在时优先调用它，浏览器/PWA 才用 Web Speech API。不需要网络，也没有预录音频文件。
- 品牌资源：`scripts/brand-android-assets.py` 从 `build/icon.png` 生成各 mipmap 图标、adaptive foreground 与各分辨率启动图。
- 依赖：Android SDK 命令行工具安装在 `.android-build/sdk`（platform-tools、platforms;android-35、build-tools;35.0.0）；构建用 JDK 22（`C:\Program Files\Java\jdk-22`）；Gradle 8.11.1 由工程 wrapper 自动下载。
- 打包命令（本机已执行）：

```powershell
# 1) 同步最新 mobile/ 网页资源到 Android 工程的 assets/public
cd android-app
pnpm install --ignore-workspace
pnpm exec cap sync android
# 2) 可选：重新生成图标/启动图（需要 Pillow）
python ..\scripts\brand-android-assets.py
# 3) 构建 release APK（需要 JDK 22）
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-22'
cd android
.\gradlew.bat assembleRelease --console=plain --no-daemon
# 产物：android\app\build\outputs\apk\release\app-release.apk
```

- 日志：`artifacts/android-build-release.log`、`artifacts/android-cap-sync.log`、`artifacts/android-apk-badging.txt`、`artifacts/android-apk-signature-verify.log`、`artifacts/android-keytool.log`。
- 本环境最初用 JDK 17 构建失败（Capacitor 7.4.5 源码要求 Java 21，报“无效源发行版: 21”），改用 JDK 22 成功；不要把 `JAVA_HOME` 指回 JDK 17。
- Capacitor 原生壳中禁用了 Service Worker 注册（网页 PWA 仍保留 SW）；App 直接使用 APK 内的本地网页资源，避免 WebView 里 Service Worker 缓存导致更新困难。
- 安装包是 release 自签名，非 Google Play 上架；没有签名证书 CA/时间戳信任链（自签名只有应用身份校验，不代表第三方认证）。

## 4. 验证摘要

- `assembleDebug` 与 `assembleRelease` 均成功；APK 6.04 MB；`aapt2 dump badging` 显示 `package com.zhisheng.zsb`、`versionCode 20004`、`versionName 2.0.0`、`minSdk 23`、`targetSdk 35`、label 知升专升本、权限 INTERNET。
- `apksigner verify --verbose --print-certs` 通过 v1/v2 签名校验，1 个 signer。
- APK zip 内容存在 `assets/public/index.html`、`app.js`、`data/bilibili-courses.json`、`data/question-bank.json`、`data/english-vocabulary.json`（已解包确认 3786 / 核心 2903 / 基础 883）。
- 未连接 Android 真机/模拟器（`adb devices` 为空），**未实机安装/启动验证**；手机 web 内容在 Edge 390×844、hasTouch 下 7 步 E2E 通过（含视频课堂、背单词、断网 reload）。因此不能声称 Android WebView 的实际显示/视频播放/系统朗读已经真机验收。
- Android `WordSpeechPlugin` 编译进 release APK 并成功签名；原生 TTS 的实际发声、语音包与不同厂商机型尚未真机验收。桌面 Windows SAPI 已通过构建版 Electron IPC smoke（`speakWord('the','us')` 返回 true；本机有 en-US Zira，无 en-GB，英音会回退）。
