#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const bank = JSON.parse(readFileSync(resolve(ROOT, 'data/question-bank.json'), 'utf8'))
const questionSchema = JSON.parse(readFileSync(resolve(ROOT, 'schemas/question.schema.json'), 'utf8'))
const bankSchema = JSON.parse(readFileSync(resolve(ROOT, 'schemas/question-bank.schema.json'), 'utf8'))

const ajv = new Ajv2020({ allErrors: true, strict: false })
ajv.addSchema(questionSchema)
const validate = ajv.compile(bankSchema)
const schemaValid = validate(bank)
const errors = []
if (!schemaValid) {
  for (const error of validate.errors ?? []) {
    errors.push(`schema ${error.instancePath || '/'}: ${error.message}`)
  }
}

const seenIds = new Set()
const seenContent = new Map()
const extra = []
const sorted = [...bank.questions].sort((a, b) => a.subject.localeCompare(b.subject) || a.chapter.localeCompare(b.chapter) || a.id.localeCompare(b.id))
for (const q of sorted) {
  if (seenIds.has(q.id)) extra.push(`题号重复: ${q.id}`)
  seenIds.add(q.id)
  const keys = (q.options ?? []).map((option) => option.key)
  if (new Set(keys).size !== keys.length) extra.push(`选项字母重复: ${q.id}`)
  if (keys.some((key, index) => key !== String.fromCharCode(65 + index))) extra.push(`选项字母不是从 A 连续编号: ${q.id}`)
  if (q.type === 'single_choice' && !keys.includes(q.answer)) extra.push(`单选答案不在选项中: ${q.id}`)
  if (q.type === 'multiple_choice' && (!Array.isArray(q.answer) || q.answer.some((key) => !keys.includes(key)))) {
    extra.push(`多选答案不在选项中: ${q.id}`)
  }
  if (q.source?.type !== 'original' || q.copyright?.status !== 'original') {
    extra.push(`种子题必须为原创且版权状态为 original: ${q.id}`)
  }
  if (q.review?.status !== 'approved') extra.push(`种子题未经 approved 审核: ${q.id}`)
  if (!q.source?.url) extra.push(`种子题缺少来源核验 URL: ${q.id}`)
  if (String(q.stem).includes('母题') || /^变式(判断|填空)·/.test(String(q.stem))) extra.push(`不应包含母题变式套壳题: ${q.id}`)
  if (q.subject === 'math' && q.type === 'true_false') extra.push(`数学（高等数学）不应有判断题: ${q.id}`)
  const canonical = JSON.stringify([
    q.subject, q.chapter, q.knowledgePoint, q.type, q.stem.replace(/\s+/g, ' ').trim(),
    q.material ?? '', q.options.map((option) => [option.key, option.text.trim()]),
    q.answer, q.explanationSteps, q.commonMistakes, q.errorTags, q.correctionAdvice
  ])
  if (seenContent.has(canonical)) extra.push(`内容重复: ${q.id} 与 ${seenContent.get(canonical)}`)
  seenContent.set(canonical, q.id)
}

const subjects = [
  { code: 'math', name: '高等数学（一）' },
  { code: 'english', name: '英语' },
  { code: 'computer', name: '计算机' },
  { code: 'chinese', name: '大学语文' }
]
const typeLabels = { single_choice: '单选题', multiple_choice: '多选题', true_false: '判断题', fill_blank: '填空题' }
const coverage = subjects.map((subject) => {
  const questions = bank.questions.filter((q) => q.subject === subject.code)
  const chapters = [...new Set(questions.map((q) => q.chapter))]
  const types = Object.fromEntries(Object.keys(typeLabels).map((type) => [typeLabels[type], questions.filter((q) => q.type === type).length]))
  return { ...subject, count: questions.length, chapterCount: chapters.length, chapters, types }
})

const report = {
  generatedAt: new Date().toISOString(),
  schemaValid,
  errors: [...errors, ...extra],
  total: bank.questions.length,
  subjectCounts: Object.fromEntries(coverage.map((item) => [item.code, item.count])),
  typeCounts: Object.fromEntries(Object.keys(typeLabels).map((type) => [typeLabels[type], bank.questions.filter((q) => q.type === type).length])),
  coverage,
  duplicateCheck: {
    idsUnique: seenIds.size === bank.questions.length,
    contentNoDuplicates: seenContent.size === bank.questions.length,
    method: '题号集合 + 规范化题面字段元组比对（入库层另用 SHA-256 唯一索引）'
  },
  readiness: { allApproved: bank.questions.every((q) => q.review.status === 'approved'), originalOnly: bank.questions.every((q) => q.source.type === 'original' && q.copyright.status === 'original'), allHaveSourceUrl: bank.questions.every((q) => Boolean(q.source.url)) }
}
mkdirSync(resolve(ROOT, 'artifacts'), { recursive: true })
writeFileSync(resolve(ROOT, 'artifacts/qbank-validation-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8')
console.log(JSON.stringify({ schemaValid, errors: report.errors, total: report.total, subjectCounts: report.subjectCounts, typeCounts: report.typeCounts }, null, 2))
if (report.errors.length > 0 || !schemaValid) process.exit(1)
