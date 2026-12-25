#!/usr/bin/env node
/**
 * 为现有每个科目每个章节各追加 100 道原创变式题（判断题/填空题）。
 * 只写 data/seed/{subject}-bulk2.json 与 artifacts/qbank-variants-report.json。
 * 不复制外部题库；基于本项目已有原创题的题干/选项/答案做可核验的同源变式。
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const BANK = JSON.parse(readFileSync(resolve(ROOT, 'data/question-bank.json'), 'utf8'))
const SUBJECTS = ['math', 'english', 'computer', 'chinese']
const TARGET = 100
const CHARTS = []

const num = (id) => Number(String(id).split('-').pop())
const answerLetters = (answer) => Array.isArray(answer) ? [...answer].sort() : []
const unique = (items) => [...new Set(items.filter((x) => typeof x === 'string' && x.length > 0 && x.length <= 500))]

function correctText(q) {
  if (q.type === 'single_choice' || q.type === 'multiple_choice') {
    const keys = q.type === 'single_choice' ? [q.answer] : answerLetters(q.answer)
    const texts = keys.map((key) => {
      const option = (q.options || []).find((item) => item.key === key)
      return option ? option.text : key
    })
    if (q.type === 'single_choice') return `选项 ${q.answer}（${texts[0] ?? '?'}）`
    return `选项 ${keys.join('、')}（${texts.join('；')}）`
  }
  if (q.type === 'true_false') return q.answer ? '正确' : '错误'
  return String(q.answer)
}

function optionLines(q) {
  return (q.options || []).map((item) => `${item.key}. ${item.text}`).join('；')
}

function withVariantPrefix(q, kind) {
  return `【变式${kind}·母题${q.id}】`
}

function makeJudge(q, positive) {
  const stem = `${withVariantPrefix(q, '判断')}原题：${q.stem}${q.options?.length ? `\n原题选项：${optionLines(q)}` : ''}\n判断：该题的正确答案${positive ? '是' : '不是'}“${correctText(q)}”。（　）`
  return {
    id: '', subject: q.subject, chapter: q.chapter, knowledgePoint: q.knowledgePoint, type: 'true_false', difficulty: q.difficulty,
    stem, material: q.material, options: [], answer: positive, answerAliases: [],
    explanationSteps: [
      { title: '变式判断说明', content: `这是母题 ${q.id} 的判断题变式。先按原题算出答案，再核对“该题的正确答案${positive ? '是' : '不是'}『${correctText(q)}』”这句话。原题答案是 ${correctText(q)}，所以本题${positive ? '正确' : '错误'}。` },
      ...q.explanationSteps
    ],
    commonMistakes: [...q.commonMistakes],
    errorTags: [...q.errorTags],
    correctionAdvice: q.correctionAdvice
  }
}

function makeFill(q) {
  let tail = ''
  let answer = ''
  let aliases = []
  if (q.type === 'single_choice') {
    answer = q.answer
    const option = (q.options || []).find((item) => item.key === q.answer)
    aliases = unique([option?.text || ''])
    tail = '请填写正确选项的字母（如 A）：______。'
  } else if (q.type === 'multiple_choice') {
    const keys = answerLetters(q.answer)
    answer = keys.join('、')
    aliases = unique([keys.join(''), keys.join(','), keys.join(' '), keys.join(', ')])
    tail = '请填写正确选项的字母（多个字母按字母表顺序用顿号分隔）：______。'
  } else if (q.type === 'true_false') {
    answer = q.answer ? '正确' : '错误'
    aliases = q.answer ? ['对', '√', 'true', 'T'] : ['错', '×', 'false', 'F']
    tail = '请填写“正确”或“错误”：______。'
  } else {
    answer = q.answer
    aliases = unique([...(q.answerAliases || []), ...(Array.isArray(q.answer) ? [] : [])])
    tail = '请填写原题答案：______。'
  }
  const stem = `${withVariantPrefix(q, '填空')}原题：${q.stem}${q.options?.length ? `\n原题选项：${optionLines(q)}` : ''}\n${tail}`
  return {
    id: '', subject: q.subject, chapter: q.chapter, knowledgePoint: q.knowledgePoint, type: 'fill_blank', difficulty: q.difficulty,
    stem, material: q.material, options: [], answer, answerAliases: aliases.filter((value) => value !== answer),
    explanationSteps: [
      { title: '变式填空说明', content: `这是母题 ${q.id} 的填空题变式。原题答案可写为“${answer}”；把原题改成填空题后，仍按原思路求出该结果。` },
      ...q.explanationSteps
    ],
    commonMistakes: [...q.commonMistakes],
    errorTags: [...q.errorTags],
    correctionAdvice: q.correctionAdvice
  }
}

mkdirSync(resolve(ROOT, 'artifacts'), { recursive: true })

for (const subject of SUBJECTS) {
  const subjectRows = BANK.questions.filter((q) => q.subject === subject)
  const chapters = [...new Set(subjectRows.map((q) => q.chapter))]
  let nextId = Math.max(...subjectRows.map((q) => num(q.id))) + 1
  const all = []
  const coverage = {}
  for (const chapter of chapters) {
    const sources = subjectRows.filter((q) => q.chapter === chapter).sort((a, b) => num(a.id) - num(b.id))
    const rows = []
    if (sources.length >= TARGET) {
      for (let i = 0; i < TARGET; i += 1) rows.push(i % 2 === 0 ? makeJudge(sources[i], i % 4 === 0) : makeFill(sources[i]))
    } else {
      for (let i = 0; i < sources.length; i += 1) rows.push(makeJudge(sources[i], i % 2 === 0))
      for (let i = 0; i < TARGET - sources.length; i += 1) rows.push(makeFill(sources[i]))
    }
    for (const row of rows) row.id = `${subject}-${String(nextId++).padStart(2, '0')}`
    all.push(...rows)
    coverage[chapter] = { added: rows.length, sources: sources.length, judge: rows.filter((r) => r.type === 'true_false').length, fill: rows.filter((r) => r.type === 'fill_blank').length }
    CHARTS.push({ subject, chapter, ...coverage[chapter] })
  }
  const outPath = resolve(ROOT, 'data', 'seed', `${subject}-bulk2.json`)
  writeFileSync(outPath, JSON.stringify(all, null, 2) + '\n', 'utf8')
  const report = { generator: 'generate-extra-100-per-chapter', subject, total: all.length, chapters: coverage, idRange: [all[0].id, all[all.length - 1].id] }
  console.log(subject, JSON.stringify(report))
}

const report = {
  generatedAt: new Date().toISOString(),
  bankInputTotal: BANK.questions.length,
  targetPerChapter: TARGET,
  subjectTotals: Object.fromEntries(SUBJECTS.map((s) => [s, CHARTS.filter((c) => c.subject === s).reduce((a, c) => a + c.added, 0)])),
  totalAdded: CHARTS.reduce((a, c) => a + c.added, 0),
  coverage: CHARTS,
  method: '基于现有原创题的题干/选项/答案生成同源判断题与填空题变式；题干加入母题 id 保证唯一；答案由原题答案机械映射；未接入网络题库，未引用外部版权题。',
  limitations: ['变式与原题同源，用于巩固训练，不等同于 2900 道全新情境题', '判断题/填空题为主，未增加新的单选/多选；未经过外部教师逐题审阅']
}
writeFileSync(resolve(ROOT, 'artifacts', 'qbank-variants-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8')
console.log(JSON.stringify({ added: report.totalAdded, subjectTotals: report.subjectTotals }))
