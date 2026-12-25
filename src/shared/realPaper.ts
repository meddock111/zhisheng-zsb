import { QUESTION_TYPE_LABEL, SUBJECT_MAP, isSubjectCode } from './catalog'
import type {
  RealPaperAnswer,
  RealPaperInput,
  RealPaperOption,
  RealPaperQuestion,
  RealPaperQuestionKind,
  RealPaperSection,
  QuestionRecord
} from './types'
import { isPartialMultipleChoice } from './grading'

const KINDS: RealPaperQuestionKind[] = ['single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'subjective']

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function inferKind(typeLabel: string, rawKind: unknown): RealPaperQuestionKind {
  if (typeof rawKind === 'string' && KINDS.includes(rawKind as RealPaperQuestionKind)) return rawKind as RealPaperQuestionKind
  if (/单项选择|单选/.test(typeLabel)) return 'single_choice'
  if (/多项选择|多选/.test(typeLabel)) return 'multiple_choice'
  if (/判断/.test(typeLabel)) return 'true_false'
  if (/填空/.test(typeLabel)) return 'fill_blank'
  return 'subjective'
}

function normalizeAnswer(kind: RealPaperQuestionKind, value: unknown): RealPaperAnswer {
  if (kind === 'single_choice') return str(value).toUpperCase()
  if (kind === 'multiple_choice') {
    if (Array.isArray(value)) return [...new Set(value.map((item) => str(item).toUpperCase()).filter(Boolean))].sort()
    return [...new Set(str(value).split(/[\s,，、;；|]+/).map((item) => item.toUpperCase()).filter(Boolean))].sort()
  }
  if (kind === 'true_false') {
    if (typeof value === 'boolean') return value
    const normalized = str(value).toLowerCase()
    if (['true', '正确', '对', 't', '1'].includes(normalized)) return true
    if (['false', '错误', '错', 'f', '0'].includes(normalized)) return false
    return null
  }
  return str(value)
}

export function labelForKind(kind: RealPaperQuestionKind): string {
  return (
    {
      single_choice: '单项选择题',
      multiple_choice: '多项选择题',
      true_false: '判断题',
      fill_blank: '填空题',
      subjective: '主观题'
    } as Record<RealPaperQuestionKind, string>
  )[kind]
}

export function validateRealPaperInput(raw: unknown): { paper: RealPaperInput | null; errors: string[] } {
  const errors: string[] = []
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { paper: null, errors: ['试卷必须是 JSON 对象'] }
  const input = raw as Record<string, unknown>
  const title = str(input.title)
  if (!title) errors.push('缺少试卷标题 title')
  const subject = str(input.subject).toLowerCase()
  if (!isSubjectCode(subject)) errors.push('subject 必须是 math/english/computer/chinese')
  const year = Number(input.year)
  if (!Number.isInteger(year) || year < 1900 || year > 2100) errors.push('year 必须是 1900–2100 的整数年份')
  const province = str(input.province) || '未填写'
  const durationMinutes = Number(input.durationMinutes)
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 600) errors.push('durationMinutes 必须是 1–600 的整数')
  const sourceTitle = str(input.sourceTitle)
  if (!sourceTitle) errors.push('必须填写来源 sourceTitle（哪套真题、哪个版本）')
  const sourceUrl = str(input.sourceUrl)
  if (sourceUrl) {
    try {
      const parsed = new URL(sourceUrl)
      if (!['http:', 'https:'].includes(parsed.protocol)) errors.push('sourceUrl 必须是 http/https 地址')
    } catch {
      errors.push('sourceUrl 格式不正确')
    }
  }
  const license = str(input.license)
  if (!license) errors.push('必须填写授权/许可说明 license；没有授权的真题不能导入')
  const rawSections = Array.isArray(input.sections) ? input.sections : []
  if (rawSections.length === 0) errors.push('sections 至少包含一个大题')
  const sections: RealPaperSection[] = []
  const allIds = new Set<string>()
  let totalScore = 0
  let questionCounter = 0
  rawSections.forEach((rawSection, sectionIndex) => {
    if (!rawSection || typeof rawSection !== 'object' || Array.isArray(rawSection)) {
      errors.push(`第 ${sectionIndex + 1} 大题格式不正确`)
      return
    }
    const section = rawSection as Record<string, unknown>
    const sectionTitle = str(section.title) || `第 ${sectionIndex + 1} 大题`
    const instructions = str(section.instructions)
    const rawQuestions = Array.isArray(section.questions) ? section.questions : []
    if (rawQuestions.length === 0) errors.push(`「${sectionTitle}」没有题目`)
    const questions: RealPaperQuestion[] = []
    rawQuestions.forEach((rawQuestion, questionIndex) => {
      questionCounter += 1
      const prefix = `第 ${sectionIndex + 1} 大题 · 第 ${questionIndex + 1} 题`
      if (!rawQuestion || typeof rawQuestion !== 'object' || Array.isArray(rawQuestion)) {
        errors.push(`${prefix}格式不正确`)
        return
      }
      const question = rawQuestion as Record<string, unknown>
      const typeLabelRaw = str(question.typeLabel) || str(question.type)
      const kind = inferKind(typeLabelRaw, question.kind)
      const typeLabel = typeLabelRaw || labelForKind(kind)
      const stem = str(question.stem)
      if (!stem) errors.push(`${prefix}缺少题干`)
      const material = str(question.material) || null
      const score = Number(question.score)
      if (!Number.isFinite(score) || score <= 0) errors.push(`${prefix}分值必须是正数`)
      let id = str(question.id) || `p${sectionIndex + 1}-q${questionIndex + 1}`
      if (allIds.has(id)) {
        errors.push(`${prefix}题目 id 重复：${id}`)
        id = `${id}-${questionCounter}`
      }
      allIds.add(id)
      const rawOptions = Array.isArray(question.options) ? question.options : []
      const options: RealPaperOption[] = []
      if (kind === 'single_choice' || kind === 'multiple_choice') {
        rawOptions.forEach((rawOption, optionIndex) => {
          if (typeof rawOption === 'string') {
            options.push({ key: String.fromCharCode(65 + optionIndex), text: rawOption.trim() })
          } else if (rawOption && typeof rawOption === 'object') {
            const option = rawOption as Record<string, unknown>
            options.push({
              key: (str(option.key) || String.fromCharCode(65 + optionIndex)).toUpperCase().slice(0, 1),
              text: str(option.text ?? option.content)
            })
          }
        })
        if (options.length < 2) errors.push(`${prefix}选择题至少需要 2 个选项`)
        if (options.some((option) => !option.text)) errors.push(`${prefix}存在空选项`)
        const keys = new Set(options.map((option) => option.key))
        if (keys.size !== options.length) errors.push(`${prefix}选项 key 重复`)
      }
      const answer = normalizeAnswer(kind, question.answer ?? question.referenceAnswer)
      if (kind === 'single_choice' || kind === 'multiple_choice') {
        const selected = Array.isArray(answer) ? answer : [answer]
        if (selected.length === 0 || selected.some((item) => typeof item !== 'string' || !options.some((option) => option.key === item))) {
          errors.push(`${prefix}答案不在选项 key 中`)
        }
      } else if (kind === 'true_false') {
        if (typeof answer !== 'boolean') errors.push(`${prefix}判断题答案必须是 true/false`)
      } else if (typeof answer !== 'string' || !answer) {
        errors.push(`${prefix}${kind === 'subjective' ? '主观题必须提供参考答案或评分参考' : '填空题答案不能为空'}`)
      }
      questions.push({
        id,
        number: str(question.number) || String(questionCounter),
        typeLabel,
        kind,
        stem,
        material,
        options,
        answer,
        score: Number.isFinite(score) ? score : 0,
        explanation: str(question.explanation)
      })
      if (Number.isFinite(score)) totalScore += score
    })
    sections.push({ title: sectionTitle, instructions, questions })
  })
  const declaredTotal = Number(input.totalScore)
  if (Number.isFinite(declaredTotal) && declaredTotal > 0 && Math.abs(declaredTotal - totalScore) > 0.001) {
    errors.push(`totalScore 与各题分值之和 ${totalScore} 不一致`)
  }
  if (errors.length > 0) return { paper: null, errors }
  return {
    paper: {
      title,
      subject: subject as RealPaperInput['subject'],
      year,
      province,
      examDate: str(input.examDate) || null,
      durationMinutes,
      totalScore,
      sourceTitle,
      sourceUrl: sourceUrl || null,
      license,
      origin: input.origin === 'ai' ? 'ai' : 'authorized',
      sections
    },
    errors: []
  }
}

function normalizeFill(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
}

function sameAnswer(kind: RealPaperQuestionKind, expected: unknown, actual: RealPaperAnswer): boolean {
  if (actual === null || actual === undefined) return false
  if (kind === 'single_choice') return str(actual).toUpperCase() === str(expected).toUpperCase()
  if (kind === 'multiple_choice') {
    const a = Array.isArray(actual) ? actual.map((item) => str(item).toUpperCase()).sort() : []
    const b = Array.isArray(expected) ? expected.map((item) => str(item).toUpperCase()).sort() : []
    return a.length > 0 && a.join(',') === b.join(',')
  }
  if (kind === 'true_false') return typeof actual === 'boolean' && actual === expected
  if (kind === 'fill_blank') return normalizeFill(str(actual)) === normalizeFill(str(expected))
  return false
}

export function gradeRealPaperObjective(paper: RealPaperInput, answers: Record<string, RealPaperAnswer>): {
  objectiveCorrect: number
  objectivePartial: number
  objectiveTotal: number
  objectiveMax: number
  objectiveScore: number
  subjectiveMax: number
  maxScore: number
} {
  let objectiveCorrect = 0
  let objectivePartial = 0
  let objectiveTotal = 0
  let objectiveMax = 0
  let objectiveScore = 0
  let subjectiveMax = 0
  let maxScore = 0
  for (const section of paper.sections) {
    for (const question of section.questions) {
      maxScore += question.score
      if (question.kind === 'subjective') {
        subjectiveMax += question.score
        continue
      }
      objectiveTotal += 1
      objectiveMax += question.score
      if (sameAnswer(question.kind, question.answer, answers[question.id] ?? null)) {
        objectiveCorrect += 1
        objectiveScore += question.score
      } else if (question.kind === 'multiple_choice' && isPartialMultipleChoice(answers[question.id] ?? null, question.answer)) {
        objectivePartial += 1
        objectiveScore += Math.min(1, question.score)
      }
    }
  }
  return { objectiveCorrect, objectivePartial, objectiveTotal, objectiveMax, objectiveScore, subjectiveMax, maxScore }
}

/** Convert an AI question-generation batch into an explicitly labelled AI practice paper.
 * The generated questions remain pending in the question bank; this paper is an ad-hoc
 * AI practice set, not an authorized real exam paper and never added to the bank stats.
 */
export function buildAiPracticePaper(questions: QuestionRecord[], chapter: string): RealPaperInput {
  if (questions.length === 0) throw new Error('AI 没有返回可用题目')
  const subject = questions[0].subject
  if (!isSubjectCode(subject)) throw new Error('AI 出题科目不合法')
  const label = chapter.trim() || '综合练习'
  const scorePerQuestion = 5
  const paperQuestions: RealPaperQuestion[] = questions.map((question, index) => {
    const parts = question.explanationSteps.map((step) => `${step.title}：${step.content}`)
    if (question.commonMistakes.length > 0) parts.push(`常见错误：${question.commonMistakes.join('；')}`)
    if (question.correctionAdvice) parts.push(`修改方法：${question.correctionAdvice}`)
    return {
      id: `ai-${question.id}`,
      number: String(index + 1),
      typeLabel: QUESTION_TYPE_LABEL[question.type],
      kind: question.type,
      stem: question.stem,
      material: question.material ?? null,
      options: question.options.map((option) => ({ key: option.key, text: option.text })),
      answer: question.answer,
      score: scorePerQuestion,
      explanation: parts.join('\n\n')
    }
  })
  return {
    title: `AI 原创仿真卷 · ${SUBJECT_MAP[subject].name} · ${label}`,
    subject,
    year: new Date().getFullYear(),
    province: 'AI 仿真（非真题）',
    examDate: null,
    durationMinutes: Math.min(120, Math.max(10, questions.length * 3)),
    totalScore: questions.length * scorePerQuestion,
    sourceTitle: 'AI 出题（本应用 OpenAI 兼容接口生成）',
    sourceUrl: null,
    license: 'AI 原创仿真练习；非真题；未经教师逐题审定',
    origin: 'ai',
    sections: [
      {
        title: '一、AI 原创客观题',
        instructions: 'AI 生成、非官方真题；仅供仿真练习，客观题自动判分。生成题在题库管理中仍为待审核，需另行核对确认。',
        questions: paperQuestions
      }
    ]
  }
}
