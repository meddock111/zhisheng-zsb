import {
  COPYRIGHT_STATUS_LABEL,
  SUBJECTS,
  SUBJECT_MAP,
  isDifficulty,
  isQuestionType,
  isSubjectCode
} from './catalog'
import { answerShapeError } from './grading'
import type {
  CopyrightStatus,
  QuestionCreateInput,
  QuestionOption,
  QuestionSource,
  QuestionType,
  SourceType
} from './types'

const SOURCE_TYPES: SourceType[] = ['original', 'public_official', 'open_license', 'authorized', 'user_import']
const COPYRIGHT_STATUSES = Object.keys(COPYRIGHT_STATUS_LABEL) as CopyrightStatus[]

function isNonEmptyText(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max
}

export function normalizeQuestionInput(input: QuestionCreateInput): QuestionCreateInput {
  return {
    ...input,
    chapter: input.chapter.trim(),
    knowledgePoint: input.knowledgePoint.trim(),
    stem: input.stem.trim(),
    material: input.material?.trim() ? input.material.trim() : null,
    options: input.options.map((option) => ({
      key: option.key.trim().toUpperCase(),
      text: option.text.trim()
    })),
    answer: Array.isArray(input.answer)
      ? [...new Set(input.answer.map((item) => item.trim().toUpperCase()))].sort()
      : typeof input.answer === 'string'
        ? input.answer.trim()
        : input.answer,
    answerAliases: input.answerAliases.map((item) => item.trim()).filter(Boolean),
    explanationSteps: input.explanationSteps.map((step) => ({
      title: step.title.trim(),
      content: step.content.trim()
    })),
    commonMistakes: input.commonMistakes.map((item) => item.trim()).filter(Boolean),
    errorTags: input.errorTags.map((item) => item.trim()).filter(Boolean),
    correctionAdvice: input.correctionAdvice.trim(),
    source: {
      ...input.source,
      title: input.source.title.trim(),
      url: input.source.url?.trim() || null,
      locator: input.source.locator?.trim() || null,
      accessedAt: input.source.accessedAt?.trim() || null
    },
    copyright: {
      ...input.copyright,
      license: input.copyright.license.trim(),
      attribution: input.copyright.attribution?.trim() || null,
      note: input.copyright.note.trim()
    }
  }
}

export function validateQuestionInput(input: QuestionCreateInput): string[] {
  const errors: string[] = []
  if (!isSubjectCode(input.subject)) errors.push('科目不合法')
  if (!isNonEmptyText(input.chapter, 80)) errors.push('章节不能为空且不超过 80 字')
  if (!isNonEmptyText(input.knowledgePoint, 80)) errors.push('知识点不能为空且不超过 80 字')
  if (!isQuestionType(input.type)) errors.push('题型不合法')
  if (input.subject === 'math' && input.type === 'true_false') errors.push('高等数学不设判断题；请改为单选题、多选题或填空题')
  if (!isDifficulty(input.difficulty)) errors.push('难度必须是 1–5 的整数')
  if (!isNonEmptyText(input.stem, 12000)) errors.push('题干不能为空且不超过 12000 字')
  if (input.material !== null && typeof input.material !== 'string') errors.push('材料字段不合法')
  else if (typeof input.material === 'string' && input.material.length > 12000) errors.push('材料不超过 12000 字')
  if (!Number.isInteger(input.version) || input.version < 1) errors.push('版本号必须为正整数')

  const choice = input.type === 'single_choice' || input.type === 'multiple_choice'
  if (choice) {
    if (!Array.isArray(input.options) || input.options.length < 2 || input.options.length > 8) {
      errors.push('选择题必须有 2–8 个选项')
    } else {
      const keys = input.options.map((option) => option.key)
      if (keys.some((key) => !/^[A-H]$/.test(key))) errors.push('选项字母必须是 A–H')
      if (new Set(keys).size !== keys.length) errors.push('选项字母不能重复')
      if (input.options.some((option) => !isNonEmptyText(option.text, 4000))) errors.push('选项内容不能为空')
    }
  }

  if (!choice && Array.isArray(input.options) && input.options.length > 0) {
    errors.push(`${input.type === 'true_false' ? '判断题' : '填空题'}不应包含选项`)
  }

  if (input.type === 'single_choice') {
    if (typeof input.answer !== 'string' || !input.options.some((option) => option.key === input.answer)) {
      errors.push('单选题标准答案必须是一个有效选项字母')
    }
  } else if (input.type === 'multiple_choice') {
    if (
      !Array.isArray(input.answer) ||
      input.answer.length < 2 ||
      new Set(input.answer).size !== input.answer.length ||
      input.answer.some((item) => !input.options.some((option) => option.key === item))
    ) {
      errors.push('多选题标准答案必须至少包含两个不重复的有效选项字母')
    }
  } else if (input.type === 'true_false') {
    if (typeof input.answer !== 'boolean') errors.push('判断题标准答案必须是布尔值')
  } else if (input.type === 'fill_blank') {
    if (!isNonEmptyText(input.answer, 500)) errors.push('填空题标准答案不能为空且不超过 500 字')
  }

  if (!Array.isArray(input.answerAliases) || input.answerAliases.some((item) => typeof item !== 'string' || item.length > 500)) {
    errors.push('可接受答案别名格式不合法')
  } else if (input.type !== 'fill_blank' && input.answerAliases.length > 0) {
    errors.push('仅填空题可以设置答案别名')
  }

  if (!Array.isArray(input.explanationSteps) || input.explanationSteps.length === 0) {
    errors.push('至少需要 1 个标准步骤')
  } else if (
    input.explanationSteps.some(
      (step) => !isNonEmptyText(step.title, 120) || !isNonEmptyText(step.content, 8000)
    )
  ) {
    errors.push('标准步骤需要标题和内容，且不超过长度限制')
  }

  if (!Array.isArray(input.commonMistakes) || input.commonMistakes.length === 0) errors.push('至少填写 1 条常见错误')
  if (!Array.isArray(input.errorTags) || input.errorTags.length === 0) errors.push('至少填写 1 个错因标签')
  if (input.errorTags?.some((tag) => !isNonEmptyText(tag, 40))) errors.push('错因标签不能为空且每个不超过 40 字')
  if (input.commonMistakes?.some((item) => !isNonEmptyText(item, 1000))) errors.push('常见错误每条不超过 1000 字')
  if (typeof input.correctionAdvice !== 'string' || input.correctionAdvice.length > 4000) errors.push('订正建议不超过 4000 字')

  if (!input.source || !SOURCE_TYPES.includes(input.source.type)) errors.push('来源类型不合法')
  else {
    if (!isNonEmptyText(input.source.title, 300)) errors.push('来源标题不能为空')
    if (input.source.url !== null) {
      try {
        const parsed = new URL(input.source.url)
        if (!['http:', 'https:'].includes(parsed.protocol)) errors.push('来源 URL 只能使用 http 或 https')
      } catch {
        errors.push('来源 URL 格式不合法')
      }
    }
    if (!['original', 'user_import'].includes(input.source.type) && !input.source.url) {
      errors.push('非原创来源必须填写可核验的 URL')
    }
  }

  if (!input.copyright || !COPYRIGHT_STATUSES.includes(input.copyright.status)) errors.push('版权状态不合法')
  else {
    if (!isNonEmptyText(input.copyright.license, 300)) errors.push('版权许可说明不能为空')
    if (input.copyright.note.length > 2000) errors.push('版权备注过长')
    if (input.copyright.status === 'unknown') errors.push('权属不明的题目不能入库')
  }

  if (errors.length === 0) {
    const shapeError = answerShapeError(
      { type: input.type as QuestionType, options: input.options as QuestionOption[] },
      input.answer
    )
    if (shapeError) errors.push(shapeError)
  }

  return errors
}

export function questionSubjectName(input: Pick<QuestionCreateInput, 'subject'>): string {
  return SUBJECT_MAP[input.subject]?.name ?? input.subject
}

export function blankQuestionInput(): QuestionCreateInput {
  const now = new Date().toISOString().slice(0, 10)
  return {
    subject: 'math',
    chapter: '',
    knowledgePoint: '',
    type: 'single_choice',
    difficulty: 2,
    stem: '',
    material: null,
    options: [
      { key: 'A', text: '' },
      { key: 'B', text: '' },
      { key: 'C', text: '' },
      { key: 'D', text: '' }
    ],
    answer: '',
    answerAliases: [],
    explanationSteps: [{ title: '第 1 步', content: '' }],
    commonMistakes: [''],
    errorTags: [],
    correctionAdvice: '',
    source: {
      type: 'original',
      title: '用户手动录入 · 原创',
      url: null,
      locator: null,
      accessedAt: now
    },
    copyright: {
      status: 'original',
      license: '原创，仅用于本项目题库',
      attribution: null,
      note: '用户确认未复制未授权题目或解析'
    },
    version: 1
  }
}

export function createQuestionInputFromForm(form: QuestionCreateInput): QuestionCreateInput {
  return normalizeQuestionInput(form)
}

export const SUBJECT_OPTIONS = SUBJECTS.map((item) => ({ label: item.name, value: item.code }))

export const SOURCE_TYPE_OPTIONS: { label: string; value: SourceType }[] = [
  { label: '原创', value: 'original' },
  { label: '官方公开材料（已确认可复用）', value: 'public_official' },
  { label: '开放许可（附 URL 与许可）', value: 'open_license' },
  { label: '已获书面授权', value: 'authorized' },
  { label: '用户导入（自行确认权属）', value: 'user_import' }
]

export const COPYRIGHT_STATUS_OPTIONS: { label: string; value: CopyrightStatus }[] = [
  { label: '原创', value: 'original' },
  { label: '公有领域', value: 'public_domain' },
  { label: 'CC BY', value: 'cc_by' },
  { label: 'CC BY-SA', value: 'cc_by_sa' },
  { label: '已获授权', value: 'authorized' }
]
