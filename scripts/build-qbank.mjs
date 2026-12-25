#!/usr/bin/env node
/**
 * 将 data/seed/*.json 的原创题目元数据补齐为正式题库 JSON。
 * 不联网、不抓取题目；只为本项目自编题附加统一的来源、版权与审核记录。
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SUBJECT_FILES = ['math', 'english', 'computer', 'chinese']

const REVIEW_NOTES = {
  math: '项目编写管线自检；基础题经独立 SymPy/Python 验算；非官方真题。',
  english: '项目编写管线自检；英语语法依据逐项核对；非官方真题。',
  computer: '项目编写管线自检；计算机概念与操作依据人工核对；非官方真题。',
  chinese: '项目编写管线自检；语文常识与文本依据人工核对；非官方真题。'
}

const BULK_REVIEW_NOTES = {
  math: 'AI 辅助参数化起草的扩展原创题；已通过 SymPy/数值验算与结构校验，未经外部教师逐题审定；非官方真题。',
  english: 'AI 辅助起草的扩展原创题；已通过结构、答案形态与内容抽检，未经外部教师逐题审定；非官方真题。',
  computer: 'AI 辅助起草的扩展原创题；已通过结构、答案形态与计算题执行校验，未经外部教师逐题审定；非官方真题。',
  chinese: 'AI 辅助起草的扩展原创题；已通过结构、答案形态与引文篇目校验，未经外部教师逐题审定；非官方真题。'
}

const questions = []
const removedQuestionIds = []
for (const subject of SUBJECT_FILES) {
  const rows = JSON.parse(readFileSync(resolve(ROOT, 'data', 'seed', `${subject}.json`), 'utf8'))
  const bulkFiles = readdirSync(resolve(ROOT, 'data', 'seed'))
    .filter((name) => new RegExp(`^${subject}-bulk.*\\.json$`).test(name))
    .sort()
  const allRows = [...rows]
  for (const bulkFile of bulkFiles) {
    allRows.push(...JSON.parse(readFileSync(resolve(ROOT, 'data', 'seed', bulkFile), 'utf8')))
  }
  for (const row of allRows) {
    const {
      copyrightAttribution = null,
      copyrightNote = '未复制任何未授权真题、教辅、付费题库或图片。',
      reviewNote,
      ...core
    } = row
    if (core.subject !== subject) throw new Error(`科目标记不一致: ${core.id}`)
    // 用户明确否决“变式判断/变式填空·母题……”这类套壳题；数学按山东高数题型不设判断题。
    // 这些题不进入题库/练习/模拟卷；旧本机题库由 ensureSeed 根据 removedQuestionIds 归档。
    const stemText = String(core.stem || '')
    const isVariantWrapper = /^变式(判断|填空)·母题/.test(stemText) || stemText.includes('母题')
    const mathTrueFalse = subject === 'math' && core.type === 'true_false'
    if (isVariantWrapper || mathTrueFalse) {
      removedQuestionIds.push(core.id)
      continue
    }
    const bulk = !rows.includes(row)
    questions.push({
      ...core,
      version: core.version ?? 1,
      source: {
        type: 'original',
        title: bulk
          ? '项目原创扩展题（AI 辅助批量起草；范围参考山东省 2027 年专升本公共基础课考试要求）'
          : '项目原创基础题（范围参考山东省 2027 年专升本公共基础课考试要求）',
        url: 'https://www.sdzk.cn/NewsInfo.aspx?NewsID=7445',
        locator: '仅用于核对山东省 2027 年考试要求范围；题干、选项与解析均为原创',
        accessedAt: '2026-12-23'
      },
      copyright: {
        status: 'original',
        license: bulk ? '项目原创扩展题，AI 辅助批量起草并经自动校验；未经外部专家审定；仅授权本项目使用' : '原创题目与解析；仅授权本项目使用',
        attribution: copyrightAttribution,
        note: copyrightNote
      },
      review: {
        status: 'approved',
        reviewedBy: bulk ? 'ai-assisted-bulk-qa' : 'authoring-qa-pipeline',
        reviewedAt: '2026-12-23',
        note: reviewNote ?? (bulk ? BULK_REVIEW_NOTES[subject] : REVIEW_NOTES[subject])
      }
    })
  }
}

const bank = {
  schemaVersion: '1.0.0',
  bankVersion: '3.1.0',
  generatedAt: '2026-12-25',
  scopeNote:
    `原创独立题库（${questions.length} 题，含 AI 辅助批量起草并经自动校验的扩展题）· 已剔除 ${removedQuestionIds.length} 道“母题变式”套壳题与数学判断题，仅保留能独立作答的题 · 范围参考山东省 2027 年公共基础课考试要求（2026-12-23 访问）· 非官方真题，不代表对山东考纲的完整覆盖`,
  licenseNote:
    '题目与解析为项目原创或 AI 辅助起草的原创扩展题；古文引文属公有领域并在题内署名。未复制任何未授权真题、教辅、付费题库或图片。',
  removedQuestionIds: [...new Set(removedQuestionIds)].sort(),
  questions
}

const ids = new Set()
for (const question of questions) {
  if (ids.has(question.id)) throw new Error(`题目编号重复: ${question.id}`)
  ids.add(question.id)
}

writeFileSync(resolve(ROOT, 'data', 'question-bank.json'), JSON.stringify(bank, null, 2) + '\n', 'utf8')
const counts = Object.fromEntries(
  SUBJECT_FILES.map((subject) => [subject, questions.filter((q) => q.subject === subject).length])
)
console.log(`已生成 data/question-bank.json：${questions.length} 题`, JSON.stringify(counts))
