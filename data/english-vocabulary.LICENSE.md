# 英语背单词数据来源与许可（公开版）

> 公开仓库的 `english-vocabulary.json` 仅保留 **ECDICT core（3,300 词）+ 人工补充基础变形（12 词）= 3,312 词**。
> 用户提供《高职高专英语3000词》PDF 中新增的 474 个词（`source: vocational-3000`）未发现可再分发许可，**已从公开仓库移除**，因此公开版没有这 474 词，也没有原 PDF；完整私有版仍保留 3,786 词供本机个人学习。

# 英语背单词数据来源与许可

本目录的 `english-vocabulary.json` 汇集了两份来源不同的数据；它们都随本项目用于本地个人学习，不能视为山东省 2027 官方词表。

## ECDICT core（词形、音标、词性、中译、英文释义）

- 来源：[FluentRead / FluentRead — ECDICT core data](https://github.com/FluentRead/FluentRead/blob/main/public/ecdict-core.LICENSE.md)；上游为 [skywind3000/ECDICT](https://github.com/skywind3000/ECDICT)。
- 使用：`artifacts/ecdict-core-full.json`（20,000 个词频排序条目）中的前 3,300 个可用词形，并为新增的 PDF 词以及 12 个基础变形补充精确匹配的音标、英文释义。
- 许可：MIT，Copyright (c) 2025 Linwei。

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

ECDICT 中文翻译的上游来源较复杂（见该仓库关于中文释义的 issue）；本项目只将它用于个人学习，不单独出售词库。若需商用或再分发，请自行进一步核验。

## Tatoeba 中英句对（双语例句）

- 来源：[Tatoeba](https://tatoeba.org/)；通过 [leonsilicon/tatoeba-sentence-pairs-in-mandarin-chinese-english](https://github.com/leonsilicon/tatoeba-sentence-pairs-in-mandarin-chinese-english) 的 `sentences.json` 导出（v0.20260520.0，76,607 对）。
- 许可：句子与译文来自 Tatoeba contributors，**CC BY 2.0 FR**（https://creativecommons.org/licenses/by/2.0/fr/）。数据文件中每条例句保留 `enId`/`zhId` 句子编号，供追溯 Tatoeba 原句及贡献者。
- 修改：仅按词形匹配、最多选取 2 条最短例句；覆盖原 3300 个词条及新增词条。没有改写句子内容。部分中文译文为繁体。
- 该数据抓取包的代码许可为 MIT；Tatoeba 句子数据仍按 CC BY 2.0 FR 使用，不能把 MIT 套在句子上。

## 用户提供的《高职高专英语3000词》PDF

- 来源：用户 2026-12-24 提供的高职高专英语词表 PDF（23 页扫描件，本地私有文件）；未发现附带可再分发许可，仅按用户要求用于本机个人学习，不随项目公开再分发。原 PDF 不在公开数据包中，OCR 中间产物在 `artifacts/english-3000-source/`。
- 经 OCR/规则清洗后，把 474 个与旧库不重复的单词并入（473 个核心词 + 1 个基础词 subway）；另有 12 个（`is/are/was/were/has/had/does/did/been/having/doing/done`）为补全基础区人工加入的常用变形（`source: basic-supplement`，不来自 PDF）。
- 源中文释义与词性问题由 OCR 提取，可能有识别误差；17 个新增词没有匹配到 ECDICT 音标，界面显示“音标暂缺”。
- 小学基础词汇分层是人工按小学常见教材主题整理的分类（不是官方词表），可在 `scripts/merge-english-vocabulary.py` 的 `BASIC_WORDS` 中调整后重新生成。

## 生成与边界

- 生成脚本：`scripts/build-english-vocabulary.py`（初始 3300 词库）、`scripts/ocr-english-3000.py`、`scripts/parse-english-3000.py`、`scripts/merge-english-vocabulary.py`（本次合并与分层）；原始输入缓存于 `artifacts/ecdict-core-full.json`（3,913,556 字节）与 `artifacts/tatoeba/sentences.json`（7,272,601 字节）。
- 当前词库共 **3786 词**：**核心 2903 / 小学基础 883**；由“ECDICT core 词频榜前 3300 个可用小写词形”+ 用户 PDF 新增 474 + 基础变形补充 12 构成，**不是山东 2027 官方词表**。
- 3,503 个词有至少一条双语例句，283 个词暂无（界面会显示“暂无例句”，并显示英文释义与中文释义）。
- 发音由系统 TTS 现场合成：桌面走 Windows SAPI（`System.Speech`），Android APK 走原生 `TextToSpeech` 插件，PWA 走浏览器的 Web Speech API `speechSynthesis`（美式 `en-US` / 英式 `en-GB`）。不随包附带音频文件，不需要联网；若设备没有英语语音包/不支持，界面会提示。
