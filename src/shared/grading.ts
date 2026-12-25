import type { AnswerValue, QuestionRecord } from './types'

function normalizeText(value: string): string {
  return value
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

export function normalizeFillAnswer(value: string): string {
  return normalizeText(value).replace(/^\$+|\$+$/g, '').trim()
}

export function answerShapeError(question: Pick<QuestionRecord, 'type' | 'options'>, answer: AnswerValue): string | null {
  if (answer === null) return '尚未作答'
  const keys = question.options.map((item) => item.key)
  switch (question.type) {
    case 'single_choice':
      return typeof answer === 'string' && keys.includes(answer) ? null : '单选题答案必须是有效选项字母'
    case 'multiple_choice': {
      if (!Array.isArray(answer) || answer.length === 0) return '多选题至少选择一个选项'
      if (answer.some((item) => typeof item !== 'string' || !keys.includes(item))) return '多选题答案含无效选项'
      return new Set(answer).size === answer.length ? null : '多选题答案不能重复'
    }
    case 'true_false':
      return typeof answer === 'boolean' ? null : '判断题答案必须是 true 或 false'
    case 'fill_blank': {
      if (typeof answer !== 'string' || answer.trim().length === 0) return '填空题答案不能为空'
      return answer.length <= 500 ? null : '填空题答案过长'
    }
  }
}

export function gradeAnswer(
  question: Pick<QuestionRecord, 'type' | 'options' | 'answer' | 'answerAliases'>,
  answer: AnswerValue
): boolean {
  if (answerShapeError(question, answer) !== null) return false
  switch (question.type) {
    case 'single_choice':
      return answer === question.answer
    case 'multiple_choice': {
      if (!Array.isArray(answer) || !Array.isArray(question.answer)) return false
      const left = [...answer].sort()
      const right = [...question.answer].sort()
      return left.length === right.length && left.every((item, index) => item === right[index])
    }
    case 'true_false':
      return answer === question.answer
    case 'fill_blank': {
      if (typeof answer !== 'string' || typeof question.answer !== 'string') return false
      const submitted = normalizeFillAnswer(answer)
      const accepted = [question.answer, ...question.answerAliases].map(normalizeFillAnswer)
      return accepted.includes(submitted)
    }
    default:
      return false
  }
}

/**
 * 多选题“少选”判定（山东专升本计算机等多选题官方规则）：
 * 至少选中一个、所选选项全部在正确答案中、但没有选全（严格真子集）→ 少选，得 1 分；
 * 只要含任一错误选项 → 0 分；选全 → 本题满分。
 */
export function isPartialMultipleChoice(answer: unknown, expected: unknown): boolean {
  if (!Array.isArray(answer) || !Array.isArray(expected) || expected.length < 2) return false
  const selected = [...new Set(answer.map((item) => String(item)))]
  if (selected.length === 0 || selected.length >= expected.length) return false
  const correct = new Set(expected.map((item) => String(item)))
  return selected.every((item) => correct.has(item))
}

export function formatAnswer(
  type: QuestionRecord['type'],
  answer: AnswerValue,
  options: QuestionRecord['options']
): string {
  if (answer === null) return '未作答'
  if (Array.isArray(answer)) return answer.length > 0 ? answer.join('、') : '未作答'
  if (typeof answer === 'boolean') return answer ? '正确' : '错误'
  if (type === 'single_choice' || type === 'multiple_choice') {
    const option = options.find((item) => item.key === answer)
    return option ? `${answer}. ${option.text}` : String(answer)
  }
  return String(answer)
}

export function arraysEqualAsSets(left: string[], right: string[]): boolean {
  return left.length === right.length && [...left].sort().every((item, index) => item === [...right].sort()[index])
}
