#!/usr/bin/env node
/**
 * 只读校验 data/study-tips.json。
 * 不写任何报告文件，只向标准输出打印 JSON 摘要；失败时退出码为 1。
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkMathTips } from './math-tip-checks.mjs'
import Ajv2020 from 'ajv/dist/2020.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DATA_PATH = resolve(ROOT, 'data', 'study-tips.json')
const SCHEMA_PATH = resolve(ROOT, 'data', 'study-tips.schema.json')
const CHAPTERS_PATH = resolve(ROOT, 'data', 'study-tip-chapters.json')
const QUESTIONS_PATH = resolve(ROOT, 'data', 'question-bank.json')
const tips = JSON.parse(readFileSync(DATA_PATH, 'utf8'))
const schema = JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'))
const tipChapters = JSON.parse(readFileSync(CHAPTERS_PATH, 'utf8'))
const questionBank = JSON.parse(readFileSync(QUESTIONS_PATH, 'utf8'))
const errors = []

const SUBJECTS = ['math', 'english', 'computer', 'chinese']
const MIN_COUNTS = { math: 288, english: 36, computer: 40, chinese: 52 }
const EXTRA_CHAPTERS = { math: ['学习与应试'] }
const KEYS = [
  'id',
  'subject',
  'chapter',
  'category',
  'title',
  'content',
  'mnemonic',
  'example',
  'caution',
  'keywords',
  'difficulty',
  'source',
  'verified',
]
const MUST_BE_NONBLANK = [
  'id',
  'subject',
  'chapter',
  'category',
  'title',
  'content',
  'example',
  'caution',
  'source',
]
const COVERAGE = {
  math: [
    '学习与应试',
    '函数',
    '极限与连续',
    '一元函数微分学',
    '一元函数积分学',
    '向量代数与空间解析几何',
    '多元函数微积分学',
    '无穷级数',
    '常微分方程',
  ],
  english: ['时态', '非谓语动词', '定语从句', '名词性从句', '虚拟语气', '倒装句', '主谓一致', '翻译技巧', '写作模板'],
  computer: ['进制转换', '数据编码', 'Windows 操作', 'Word 排版', 'Excel 函数', 'SQL 查询', '数据库基础', '计算机网络', '信息安全', '新技术'],
  chinese: ['病句辨析', '修辞速辨', '文言虚词', '文言句式', '文言语法', '文言翻译', '应用文格式', '应用文文种', '名句默写', '作家作品'],
}

if (!Array.isArray(tips)) {
  errors.push('顶层必须是数组')
}
if (errors.length === 0 && tips.length < 110) {
  errors.push(`总条数不足：${tips.length} < 110`)
}

const ajv = new Ajv2020({ allErrors: true, strict: false })
const validate = ajv.compile(schema)
const schemaValid = validate(tips)
if (!schemaValid) {
  for (const error of validate.errors ?? []) {
    errors.push(`JSON Schema ${error.instancePath || '/'}: ${error.message}`)
  }
}

const bySubject = Object.fromEntries(SUBJECTS.map((subject) => [subject, []]))
const seenIds = new Set()
const seenTitles = new Set()
let uniqueIds = true
let titlesUnique = true
let keysExact = true
let stringsNonblank = true
let mnemonicStrings = true
let keywordsValid = true
let difficultyValid = true
let sourceOriginal = true
let verifiedTrue = true

if (Array.isArray(tips)) {
  for (const [index, tip] of tips.entries()) {
    const where = `第 ${index + 1} 条${tip && typeof tip.id === 'string' ? `（${tip.id}）` : ''}`
    if (!tip || typeof tip !== 'object' || Array.isArray(tip)) {
      errors.push(`${where} 不是对象`)
      continue
    }
    const actualKeys = Object.keys(tip)
    if (actualKeys.length !== KEYS.length || !KEYS.every((key) => actualKeys.includes(key))) {
      keysExact = false
      errors.push(`${where} 的字段必须恰好是约定的 12 项`)
    }
    for (const key of MUST_BE_NONBLANK) {
      if (typeof tip[key] !== 'string' || tip[key].trim().length === 0) {
        stringsNonblank = false
        errors.push(`${where} 的 ${key} 必须是非空字符串`)
      }
    }
    if (typeof tip.mnemonic !== 'string') {
      mnemonicStrings = false
      errors.push(`${where} 的 mnemonic 必须是字符串（允许空字符串）`)
    }
    if (!Array.isArray(tip.keywords) || tip.keywords.length === 0) {
      keywordsValid = false
      errors.push(`${where} 的 keywords 必须是非空数组`)
    } else {
      const normalized = tip.keywords.map((keyword) => (typeof keyword === 'string' ? keyword.trim() : keyword))
      if (normalized.some((keyword) => typeof keyword !== 'string' || keyword.length === 0)) {
        keywordsValid = false
        errors.push(`${where} 的 keywords 每项必须是非空字符串`)
      }
      if (new Set(normalized).size !== normalized.length) {
        keywordsValid = false
        errors.push(`${where} 的 keywords 不能重复`)
      }
    }
    if (!Number.isInteger(tip.difficulty) || tip.difficulty < 1 || tip.difficulty > 5) {
      difficultyValid = false
      errors.push(`${where} 的 difficulty 必须是 1–5 的整数`)
    }
    if (tip.source !== 'original') {
      sourceOriginal = false
      errors.push(`${where} 的 source 必须为 original`)
    }
    if (tip.verified !== true) {
      verifiedTrue = false
      errors.push(`${where} 的 verified 必须为 true`)
    }
    if (typeof tip.id === 'string') {
      if (seenIds.has(tip.id)) {
        uniqueIds = false
        errors.push(`ID 重复：${tip.id}`)
      }
      seenIds.add(tip.id)
      const expectedPrefix = `tip-${tip.subject}-`
      if (!SUBJECTS.includes(tip.subject) || !tip.id.startsWith(expectedPrefix)) {
        errors.push(`${where} 的 ID 前缀与 subject 不匹配`)
      }
      if (SUBJECTS.includes(tip.subject)) bySubject[tip.subject].push(tip)
    }
    if (typeof tip.title === 'string') {
      const normalizedTitle = tip.title.replace(/\s+/g, '').trim()
      if (seenTitles.has(normalizedTitle)) {
        titlesUnique = false
        errors.push(`标题重复：${tip.title}`)
      }
      seenTitles.add(normalizedTitle)
    }
  }
}

const subjectCounts = Object.fromEntries(SUBJECTS.map((subject) => [subject, bySubject[subject].length]))
for (const subject of SUBJECTS) {
  if (subjectCounts[subject] < MIN_COUNTS[subject]) {
    errors.push(`${subject} 数量不足：${subjectCounts[subject]} < ${MIN_COUNTS[subject]}`)
  }
}

const subjectsMatchIds = SUBJECTS.every((subject) =>
  bySubject[subject].every((tip, index) => tip.id === `tip-${subject}-${String(index + 1).padStart(3, '0')}`),
)
if (!subjectsMatchIds) errors.push('各科 ID 未从 001 起连续编号，或未按学科分组排列')

const categoriesBySubject = Object.fromEntries(
  SUBJECTS.map((subject) => [subject, new Set(bySubject[subject].map((tip) => tip.category))]),
)
const coverage = Object.fromEntries(
  SUBJECTS.map((subject) => [
    subject,
    Object.fromEntries(COVERAGE[subject].map((category) => [category, categoriesBySubject[subject].has(category)])),
  ]),
)

// 章节目录必须与题库章节一致（数学可有考试通用章“学习与应试”）。
const questionChapters = Object.fromEntries(SUBJECTS.map((subject) => [
  subject,
  [...new Set(questionBank.questions.filter((question) => question.subject === subject).map((question) => question.chapter))],
]))
let chapterCatalogValid = true
for (const subject of SUBJECTS) {
  const catalog = Array.isArray(tipChapters[subject]) ? tipChapters[subject] : []
  const expected = [...questionChapters[subject], ...(EXTRA_CHAPTERS[subject] ?? [])]
  if (JSON.stringify(catalog) !== JSON.stringify(expected)) {
    chapterCatalogValid = false
    errors.push(`${subject} 技巧章节目录必须与题库章节一致（顺序相同，数学另含“学习与应试”）`)
  }
}
const chaptersBySubject = Object.fromEntries(SUBJECTS.map((subject) => [
  subject,
  new Set((Array.isArray(tipChapters[subject]) ? tipChapters[subject] : [])),
]))
const chapterCoverage = Object.fromEntries(SUBJECTS.map((subject) => [
  subject,
  Object.fromEntries((tipChapters[subject] ?? []).map((chapter) => [chapter, false])),
]))
for (const tip of Array.isArray(tips) ? tips : []) {
  if (!tip || typeof tip !== 'object' || !SUBJECTS.includes(tip.subject)) continue
  if (!chaptersBySubject[tip.subject].has(tip.chapter)) {
    errors.push(`${tip.id} 的 chapter 不在 ${tip.subject} 章节目录内：${tip.chapter}`)
  } else {
    chapterCoverage[tip.subject][tip.chapter] = true
  }
}
for (const subject of SUBJECTS) {
  for (const [chapter, covered] of Object.entries(chapterCoverage[subject])) {
    if (!covered) errors.push(`${subject} 章节没有技巧卡：${chapter}`)
  }
}
const chapterCounts = Object.fromEntries(SUBJECTS.map((subject) => [
  subject,
  Object.fromEntries((tipChapters[subject] ?? []).map((chapter) => [
    chapter,
    (Array.isArray(tips) ? tips : []).filter((tip) => tip && tip.subject === subject && tip.chapter === chapter).length,
  ])),
]))
for (const subject of SUBJECTS) {
  for (const [category, passed] of Object.entries(coverage[subject])) {
    if (!passed) errors.push(`覆盖检查未找到 ${subject} 分类：${category}`)
  }
}

const sampleTip = Array.isArray(tips) ? tips.find((tip) => tip.title === '1-cos x 的等价替换') : undefined
const compact = (value) => (typeof value === 'string' ? value.replace(/\s+/g, '') : '')
const sampleLimitCheck = Boolean(
  sampleTip &&
    sampleTip.subject === 'math' &&
    compact(sampleTip.content).includes(compact(String.raw`1-\cos x\sim\dfrac{x^2}{2}`)) &&
    compact(sampleTip.example).includes(compact(String.raw`\sin 3x\sim 3x`)) &&
    compact(sampleTip.example).includes(compact(String.raw`\dfrac16`)) &&
    sampleTip.caution.includes('系数'),
)
if (!sampleLimitCheck) errors.push('示例极限题（1-cos x ~ x²/2，分母 sin 3x ~ 3x，结果 1/6）的核验信息不完整')

const math = checkMathTips(bySubject.math, COVERAGE.math)
errors.push(...math.errors)
const report = {
  mathChapters: math.counts,
  mathFormulaCount: math.formulas,
  valid: errors.length === 0,
  total: Array.isArray(tips) ? tips.length : null,
  subjectCounts,
  minimums: MIN_COUNTS,
  uniqueIds,
  titlesUnique,
  keysExact,
  stringsNonblank,
  mnemonicStrings,
  keywordsValid,
  difficultyValid,
  sourceOriginal,
  verifiedTrue,
  subjectsMatchIds,
  schemaValid,
  sampleLimitCheck,
  coveragePassed: Object.fromEntries(
    SUBJECTS.map((subject) => [subject, Object.values(coverage[subject]).every(Boolean)]),
  ),
  chapterCatalogValid,
  chapterCoveragePassed: Object.fromEntries(
    SUBJECTS.map((subject) => [subject, Object.values(chapterCoverage[subject]).every(Boolean)]),
  ),
  chapterCounts,
  errors,
}
console.log(JSON.stringify(report, null, 2))
if (errors.length > 0) process.exit(1)
