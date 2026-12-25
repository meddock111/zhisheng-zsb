import { strFromU8, unzipSync } from 'fflate'
import { normalizeQuestionInput, validateQuestionInput } from '@shared/validation'
import type { AnswerValue, Difficulty, QuestionCreateInput, QuestionOption, QuestionType, SubjectCode } from '@shared/types'

export interface ImportPreview {
  inputs: QuestionCreateInput[]
  errors: Array<{ index: number; message: string }>
  total: number
  fileName: string
}

export const IMPORT_TEMPLATE_TEXT = `@科目: math
@章节: 导数与微分
@知识点: 导数的几何意义
@题型: single_choice
@难度: 2
@题干: 曲线 $y=x^2$ 在点 $(1,1)$ 处的切线方程是（　）。
@选项A: $y=2x-1$
@选项B: $y=2x+1$
@选项C: $y=x+1$
@选项D: $y=-2x+1$
@答案: A
@解析1: 先求导：$y'=2x$，在 $x=1$ 处切线斜率为 2。
@解析2: 用点斜式 $y-1=2(x-1)$，化简得 $y=2x-1$，故选 A。
@常见错误1: 把点 $(1,1)$ 代入导函数时计算错误。
@常见错误2: 忘记用点斜式，把切线写成 $y=2x$。
@错因标签: 切线, 导数公式
@修改方法: 先求导再代切点横坐标，最后用点斜式并检查点是否在切线上。
---
@科目: english
@章节: 写作基础
@知识点: 邮件开头
@题型: fill_blank
@难度: 1
@题干: 补全句子：I am writing to ______ whether the course is open to first-year students.
@答案: ask
@解析1: 固定搭配 be writing to ask whether... 表示“写信询问是否……”。
@解析2: to 后接动词原形，故填 ask。
@常见错误1: 误填 asked，忽略 to 后应接动词原形。
@常见错误2: 误填 asking，混淆介词 to 与不定式符号 to。
@错因标签: 固定搭配, 非谓语
@修改方法: 背记“I am writing to ask whether...”整句，再检查 to 后的动词形式。
`

type RawRecord = Record<string, string>

const KEY_ALIASES: Record<string, string> = {
  subject: 'subject',
  科目: 'subject',
  chapter: 'chapter',
  章节: 'chapter',
  knowledgepoint: 'knowledgePoint',
  知识点: 'knowledgePoint',
  type: 'type',
  题型: 'type',
  difficulty: 'difficulty',
  难度: 'difficulty',
  stem: 'stem',
  题干: 'stem',
  material: 'material',
  材料: 'material',
  answer: 'answer',
  答案: 'answer',
  答案别名: 'answerAliases',
  answeraliases: 'answerAliases',
  errortags: 'errorTags',
  correctionadvice: 'correctionAdvice',
  sourceurl: 'sourceUrl',
  explanation: '解析',
  解析: '解析',
  常见错误: '常见错误',
  错因标签: 'errorTags',
  修改方法: 'correctionAdvice',
  来源链接: 'sourceUrl',
  版权确认: 'copyrightNote'
}

function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&amp;/g, '&')
}

function normalizeKey(raw: string): string | null {
  const cleaned = raw.replace(/^@/, '').trim().replace(/\s+/g, '')
  const lower = cleaned.toLowerCase()
  if (Object.prototype.hasOwnProperty.call(KEY_ALIASES, lower)) return KEY_ALIASES[lower]
  if (/^(选项|option)[a-z]$/i.test(cleaned)) return cleaned.replace(/^选项/i, 'option').toUpperCase().replace('OPTION', 'option')
  if (/^(解析|explanation)\d+$/i.test(cleaned)) return cleaned.replace(/^explanation/i, '解析')
  if (/^(常见错误|mistake)\d+$/i.test(cleaned)) return cleaned.replace(/^mistake/i, '常见错误')
  if (/^(选项|option)[A-D]$/.test(cleaned)) return `option${cleaned.slice(-1).toUpperCase()}`
  return null
}

function addTextRecord(records: RawRecord[], record: RawRecord): void {
  for (const key of Object.keys(record)) {
    const value = record[key].replace(/\r\n?/g, '\n').trim()
    record[key] = value
  }
  records.push(record)
}

export function parseTextQuestionTemplate(text: string): RawRecord[] {
  const records: RawRecord[] = []
  let current: RawRecord | null = null
  let lastKey = ''
  for (const rawLine of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.replace(/\uFEFF/g, '')
    if (/^\s*(?:-{3,}|={3,}|\*{3,})\s*$/.test(line)) {
      if (current) addTextRecord(records, current)
      current = null
      lastKey = ''
      continue
    }
    const match = /^\s*@?([^:@]{1,24})\s*[:：]\s*(.*)$/.exec(line)
    const key = match ? normalizeKey(match[1]) : null
    if (match && key) {
      if (key === 'subject' && current && (current.subject || current.stem)) {
        addTextRecord(records, current)
        current = null
      }
      if (!current) current = {}
      current[key] = match[2].trim()
      lastKey = key
    } else if (current && lastKey) {
      current[lastKey] = `${current[lastKey] ?? ''}\n${line}`.trimEnd()
    } else if (line.trim() && !/^\s*(?:#|\/\/|%|<!--)/.test(line)) {
      // Ignore prose outside records (Markdown headings, LaTeX comments).
    }
  }
  if (current) addTextRecord(records, current)
  return records
}

function extractDocxText(bytes: Uint8Array): string {
  const files = unzipSync(bytes)
  const documentFile = files['word/document.xml']
  if (!documentFile) throw new Error('DOCX 中找不到 word/document.xml')
  const xml = strFromU8(documentFile)
  const paragraphs = xml.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g) ?? []
  return paragraphs
    .map((paragraph) => {
      const texts = paragraph.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g) ?? []
      return texts.map((part) => decodeXml(part.replace(/^<w:t[^>]*>/, '').replace(/<\/w:t>$/, ''))).join('')
    })
    .filter((line) => line.trim().length > 0)
    .join('\n')
}

function columnIndex(cellRef: string): number {
  const letters = /^([A-Z]+)/i.exec(cellRef)?.[1]?.toUpperCase() ?? 'A'
  let index = 0
  for (const letter of letters) index = index * 26 + letter.charCodeAt(0) - 64
  return index - 1
}

function extractXlsxRows(bytes: Uint8Array): string[][] {
  const files = unzipSync(bytes)
  const sharedXml = files['xl/sharedStrings.xml'] ? strFromU8(files['xl/sharedStrings.xml']) : ''
  const sharedStrings = (sharedXml.match(/<si\b[^>]*>[\s\S]*?<\/si>/g) ?? []).map((item) => {
    const parts = item.match(/<t(?:\s[^>]*)?>[\s\S]*?<\/t>/g) ?? []
    return parts.map((part) => decodeXml(part.replace(/^<t[^>]*>/, '').replace(/<\/t>$/, ''))).join('')
  })
  const sheetPath =
    Object.keys(files)
      .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))[0] ?? null
  if (!sheetPath) throw new Error('XLSX 中找不到工作表')
  const xml = strFromU8(files[sheetPath])
  const rows: string[][] = []
  for (const rowMatch of xml.match(/<row\b[^>]*>[\s\S]*?<\/row>/g) ?? []) {
    const cells: string[] = []
    for (const cellMatch of rowMatch.match(/<c\b[^>]*>[\s\S]*?<\/c>|<c\b[^>]*\/>/g) ?? []) {
      const head = /<c\b([^>]*?)(?:\/>|>)/.exec(cellMatch)?.[1] ?? ''
      const ref = /r="([A-Z]+\d+)"/i.exec(head)?.[1] ?? 'A1'
      const type = /t="([^"]+)"/.exec(head)?.[1] ?? ''
      const value = /<v>([\s\S]*?)<\/v>/.exec(cellMatch)?.[1] ?? ''
      let textValue = ''
      if (type === 's') textValue = sharedStrings[Number(value)] ?? ''
      else if (type === 'inlineStr') {
        const inline = cellMatch.match(/<t(?:\s[^>]*)?>[\s\S]*?<\/t>/g) ?? []
        textValue = inline.map((part) => decodeXml(part.replace(/^<t[^>]*>/, '').replace(/<\/t>$/, ''))).join('')
      } else textValue = decodeXml(value)
      cells[columnIndex(ref)] = textValue
    }
    if (cells.some((value) => (value ?? '').trim())) rows.push(cells.map((value) => value ?? ''))
  }
  return rows
}

export function xlsxRowsToRecords(rows: string[][]): RawRecord[] {
  if (rows.length < 2) return []
  const headers = rows[0].map((cell) => normalizeKey(cell.trim()) ?? cell.trim())
  const records: RawRecord[] = []
  for (const row of rows.slice(1)) {
    const record: RawRecord = {}
    headers.forEach((header, index) => {
      if (header) record[header] = (row[index] ?? '').trim()
    })
    if (record.stem?.trim() || record.chapter?.trim()) records.push(record)
  }
  return records
}

function parseSubject(value: string): SubjectCode {
  const clean = (value ?? '').trim().toLowerCase()
  if (['math', '数学', '高数（一）', '高数', '高等数学', '高等数学（一）'].includes(clean)) return 'math'
  if (['english', '英语'].includes(clean)) return 'english'
  if (['computer', '计算机', '计算机基础'].includes(clean)) return 'computer'
  if (['chinese', '语文', '大学语文'].includes(clean)) return 'chinese'
  throw new Error('科目必须是 math/english/computer/chinese 或对应中文名')
}

function parseType(value: string): QuestionType {
  const clean = (value ?? '').trim().toLowerCase()
  if (['single_choice', '单选', '单选题', '单项选择题', '单项选择'].includes(clean)) return 'single_choice'
  if (['multiple_choice', '多选', '多选题', '多项选择题', '多项选择'].includes(clean)) return 'multiple_choice'
  if (['true_false', '判断', '判断题', '判断正误'].includes(clean)) return 'true_false'
  if (['fill_blank', '填空', '填空题'].includes(clean)) return 'fill_blank'
  throw new Error('题型必须是 single_choice/multiple_choice/true_false/fill_blank 或对应中文名')
}

function parseAnswer(type: QuestionType, raw: string): AnswerValue {
  const value = (raw ?? '').trim()
  if (type === 'multiple_choice') {
    return [...new Set(value.split(/[\s,，;；、|]+/).map((item) => item.toUpperCase()).filter(Boolean))].sort()
  }
  if (type === 'true_false') {
    if (['true', '正确', '对', 't', '1'].includes(value.toLowerCase())) return true
    if (['false', '错误', '错', 'f', '0'].includes(value.toLowerCase())) return false
    throw new Error('判断题答案必须写 true/false（或正确/错误）')
  }
  if (type === 'fill_blank') return value
  return value.toUpperCase()
}

function linesOf(value: string | undefined): string[] {
  return (value ?? '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
}

function numberedFields(record: RawRecord, prefix: string): string[] {
  return Object.entries(record)
    .filter(([key]) => new RegExp(`^${prefix}\\d+$`).test(key))
    .sort(([a], [b]) => Number(a.replace(prefix, '')) - Number(b.replace(prefix, '')))
    .map(([, value]) => value.trim())
    .filter(Boolean)
}

export function buildInput(record: RawRecord, index: number, fileName: string): QuestionCreateInput {
  const subject = parseSubject(record.subject ?? '')
  const type = parseType(record.type ?? '')
  const chapter = (record.chapter ?? '').trim()
  const stem = (record.stem ?? '').trim()
  if (!chapter) throw new Error('缺少章节')
  if (stem.length < 4) throw new Error('题干太短或缺失')
  const difficulty = Number(record.difficulty ?? '2')
  if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) throw new Error('难度必须是 1–5 的整数')
  const options: QuestionOption[] = []
  if (type === 'single_choice' || type === 'multiple_choice') {
    for (const letter of ['A', 'B', 'C', 'D']) {
      const text = (record[`option${letter}`] ?? '').trim()
      if (text) options.push({ key: letter, text })
    }
    if (options.length < 2) throw new Error('选择题至少需要选项A和选项B')
  }
  const answer = parseAnswer(type, record.answer ?? '')
  const stepFields = numberedFields(record, '解析')
  const steps = stepFields.length > 0 ? stepFields : linesOf(record['解析'])
  const mistakes = numberedFields(record, '常见错误').length > 0 ? numberedFields(record, '常见错误') : linesOf(record['常见错误'])
  const errorTags = linesOf(record.errorTags).flatMap((line) => line.split(/[,，、;；|]+/)).map((tag) => tag.trim()).filter(Boolean)
  const aliases = linesOf(record.answerAliases).flatMap((line) => line.split(/[;；|]+/)).map((alias) => alias.trim()).filter(Boolean)
  const sourceUrl = (record.sourceUrl ?? '').trim()
  const explanationSteps = steps.length > 0 ? steps.map((content, stepIndex) => ({ title: `第 ${stepIndex + 1} 步`, content })) : []
  const today = new Date().toISOString().slice(0, 10)
  return normalizeQuestionInput({
    subject,
    chapter,
    knowledgePoint: (record.knowledgePoint ?? '').trim() || '批量导入知识点',
    type,
    difficulty: difficulty as Difficulty,
    stem,
    material: (record.material ?? '').trim() || null,
    options,
    answer,
    answerAliases: type === 'fill_blank' ? aliases : [],
    explanationSteps,
    commonMistakes: mistakes,
    errorTags,
    correctionAdvice: (record.correctionAdvice ?? '').trim(),
    source: {
      type: 'user_import',
      title: '用户批量导入（本地草稿）',
      url: /^https?:\/\//i.test(sourceUrl) ? sourceUrl : null,
      locator: `${fileName} · 第 ${index + 1} 题`,
      accessedAt: today
    },
    copyright: {
      status: 'authorized',
      license: '用户导入并声明拥有在本地学习使用的权利',
      attribution: null,
      note: '用户批量导入的草稿。项目方未独立核验来源与授权；请人工核对后自行决定是否入库。'
    },
    version: 1
  })
}

export function parseImportFile(fileName: string, bytes: Uint8Array): ImportPreview {
  const lower = fileName.toLowerCase()
  let records: RawRecord[] = []
  if (lower.endsWith('.xlsx')) records = xlsxRowsToRecords(extractXlsxRows(bytes))
  else if (lower.endsWith('.docx')) records = parseTextQuestionTemplate(extractDocxText(bytes))
  else if (lower.endsWith('.md') || lower.endsWith('.markdown') || lower.endsWith('.tex') || lower.endsWith('.txt')) {
    records = parseTextQuestionTemplate(new TextDecoder('utf-8').decode(bytes))
  } else {
    throw new Error('仅支持 .xlsx、.docx、.md、.markdown、.tex、.txt；不支持旧版 .doc/.xls')
  }
  const inputs: QuestionCreateInput[] = []
  const errors: Array<{ index: number; message: string }> = []
  records.forEach((record, index) => {
    try {
      const input = buildInput(record, index, fileName)
      const problems = validateQuestionInput(input)
      if (problems.length > 0) errors.push({ index: index + 1, message: problems.join('；') })
      else inputs.push(input)
    } catch (error) {
      errors.push({ index: index + 1, message: error instanceof Error ? error.message : String(error) })
    }
  })
  return { inputs, errors, total: records.length, fileName }
}

export const IMPORT_XLSX_HEADERS = [
  '科目', '章节', '知识点', '题型', '难度', '题干', '选项A', '选项B', '选项C', '选项D', '答案',
  '解析1', '解析2', '常见错误1', '常见错误2', '错因标签', '修改方法', '来源链接', '材料'
]
