# 43 做练习题：题目旁“小技巧”小按钮（桌面 + 手机，2026-12-25）

> 用户要求：“再做练习题的时候，旁边可以放个小按钮，点开显示这个题的小技巧”。

## 1. 交互

- **桌面端**（`QuestionPanel.vue`，所有通过 PracticeView 进入的章节/错题/收藏/复习练习都适用）：题头操作区（收藏、存疑旁）新增 `💡 小技巧` 小按钮；点击在题头下方展开浅金色小面板，再点按钮/面板右上角 `X`/切题自动收起。不会遮挡题干与作答。
- **手机端**（`mobile/app.js` 的 `practiceView`）：知识点标题右侧新增 `💡 小技巧` 小胶囊按钮；点击在标题下展开面板，再点/面板内“收起”/翻到下一题自动收起。

## 2. 面板内容

每道题的小技巧面板包含两块：

1. **做题提醒**（始终显示）：来自该题原有的 `correctionAdvice`（按题写好的思路/检查顺序），并用 KaTeX 渲染数学公式。
2. **相关技巧卡**（有强匹配时显示）：来自技巧库（原 416 条；后续见 45 号已增至 421 条）的 `study-tips.json` 的一条最相关技巧：
   - 标题（如 `1-cos x 的等价替换`）
   - 技巧正文 `content`（公式/结论）
   - 口诀 `mnemonic`
   - 面板上带 `data-tip-id` 便于追溯。
   - 如果该题没有强匹配，则不硬塞不相干卡片，显示“这道题暂无强匹配的技巧卡，先按做题提醒的思路作答；也可在底部‘技巧’里按章节查找更多方法。”

## 3. 题目→技巧匹配（`scripts/build-question-tip-map.mjs`）

- 输出：`data/question-tip-map.json`（`tips: { questionId: tipId }`，只存有强匹配的题；另生成 `artifacts/question-tip-map-report.json` 全量评分/诊断）。
- 只在**同科目**技巧（当时 416 条；后续 45 号已增至 421 条）中评分：
  - 把 `knowledgePoint`、题干、材料、errorTags、原解析/常见错误/修改方法做统一归一化（处理 `\cos` 等 LaTeX 命令、去空白/标点）；
  - 对技巧 `keywords` 命中加权（按关键词在本科目技巧中的稀有度、关键词长度、匹配位置：知识点 > 题干 > 材料 > tags/解析）；
  - 标题/知识点块匹配、bigram 重叠、同章 +120 分；
  - **“强匹配”门槛**：必须有出现在知识点/题干/材料中的 ≥3 字关键词，或短词也恰好出现在技巧标题中；或完整标题短语/≥3 字知识点块匹配。仅靠解析里的泛词/章节名不算强匹配。
  - 强匹配且分数 ≥150 才挂卡。
- 结果：**3404 / 5030 题**（68%）有强匹配技巧卡；剩余 **1626 题** 仍有每题的“做题提醒”。题库仍是 5030；技巧当时 416 条（后续 45 号新增 5 条至 421 条，并补充技巧卡的例题拆解/易错提醒展示）。
- 生成脚本可重跑：`node scripts/build-question-tip-map.mjs`；`build-mobile-pwa.mjs` 已复制该 JSON 到 `mobile/data/`；SW CORE 已把 `./data/question-tip-map.json` 纳入离线缓存（r23）。

### 样例

- `math-01`（等价无穷小替换）→ `tip-math-001`《1-cos x 的等价替换》，口诀“一减余弦，二分之方；分母先换，系数别忘。”
- `math-06` → `tip-math-135`《切线方程：点斜式…》；`math-08` → `tip-math-157`《分段点连续求参数…》；`english-07` → `tip-english-017`（虚拟语气）；`computer-536` → `tip-computer-008`（样式/分节符/目录）；`chinese-09` → `tip-chinese-030`《师说》。
- `math-95`（导数四则与复合求导）、`computer-01`（高速缓存）、`chinese-02`（成语语境）等没有强匹配，不显示无关卡片，只显示本题“做题提醒”。

## 4. 验证

- 桌面主 E2E：**33 步通过**（原 32 步 + 新增 `本题小技巧按钮` 一步；日志 `artifacts/e2e-question-tips.log`）。在 math-01 上点 `💡 小技巧` → 面板可见、包含“做题提醒”“1-cos x 的等价替换”“一减余弦”、`data-tip-id=tip-math-001`；关闭后 `#question-tip-panel` detached。后续画板/收藏存疑/答题/重启等全部保持通过。
- 手机 Edge E2E：**23 步通过**：`getQuestionTip('math-01').title === '1-cos x 的等价替换'`；在当前随机单选题上点“小技巧” → `#practice-tip-panel` 可见、含“做题提醒”，若 `getQuestionTip(current)` 有标题则面板含该标题且 `.practice-tip-card` 1 个，否则显示“暂无强匹配”且 0 个；面板内“收起”后 detached；后续提交/AI 解析等全部通过。
- 桌面 v2 E2E：**12 步通过**；打包版冒烟 `approved:5030` 通过；APK 20039 / SW r23 签名验证通过；APK 内含 `practice-tip-panel`、`getQuestionTip` 与 125,674 字节的 `question-tip-map.json`。
- Vitest 未改（仍 51 项，上一轮通过）。

## 5. 产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 243,077,191 B | `7B0D783971990883CCFA37D34CBBBD9F218CCFC8C71B52DB9E86389617C1B7A3` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20039**，SW r23） | 126,276,863 B | `F97DC0C89884C7EE151FF205334E4895884666F9B15EFEC015B61FE77E2DF5E4` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r23） | 122,857,162 B | `605A6E76C7729BC09BC6448AF5F4F85FB45357AC5FE906368F7E56F69B4B5B47` |

日志：`artifacts/e2e-question-tips.log`、`artifacts/e2e-mobile-question-tips.log`、`artifacts/e2e-v2-question-tips.log`、`artifacts/question-tip-map-build.log`、`artifacts/desktop-build-question-tips.log`、`artifacts/desktop-package-question-tips.log`、`artifacts/gradle-mobile-question-tips.log`、`artifacts/apk-verify-mobile-question-tips.log`、`artifacts/smoke-packaged-question-tips.log`。
