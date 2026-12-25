import type {
  BoardBackground,
  CopyrightStatus,
  Difficulty,
  QuestionType,
  ReviewStatus,
  SourceType,
  SubjectCode
} from './types'

export interface SubjectDefinition {
  code: SubjectCode
  name: string
  shortName: string
}

export const SUBJECTS: readonly SubjectDefinition[] = [
  { code: 'math', name: '高等数学（一）', shortName: '高数' },
  { code: 'english', name: '英语', shortName: '英语' },
  { code: 'computer', name: '计算机', shortName: '计算机' },
  { code: 'chinese', name: '大学语文', shortName: '语文' }
]

export const SUBJECT_MAP: Record<SubjectCode, SubjectDefinition> = {
  math: SUBJECTS[0],
  english: SUBJECTS[1],
  computer: SUBJECTS[2],
  chinese: SUBJECTS[3]
}

export const QUESTION_TYPES: readonly QuestionType[] = [
  'single_choice',
  'multiple_choice',
  'true_false',
  'fill_blank'
]

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  single_choice: '单选题',
  multiple_choice: '多选题',
  true_false: '判断题',
  fill_blank: '填空题'
}

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  1: '入门',
  2: '基础',
  3: '进阶',
  4: '较难',
  5: '挑战'
}

export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
  draft: '草稿',
  pending: '待审核',
  approved: '已核验入库',
  rejected: '已退回'
}

export const SOURCE_TYPE_LABEL: Record<SourceType, string> = {
  original: '原创',
  public_official: '官方公开材料',
  open_license: '开放许可',
  authorized: '已获授权',
  user_import: '用户导入'
}

export const COPYRIGHT_STATUS_LABEL: Record<CopyrightStatus, string> = {
  original: '原创',
  public_domain: '公有领域',
  cc_by: 'CC BY',
  cc_by_sa: 'CC BY-SA',
  cc_by_nc: 'CC BY-NC（需复核商用）',
  cc_by_nc_sa: 'CC BY-NC-SA（需复核商用）',
  authorized: '已获授权',
  unknown: '权属不明'
}

export const BOARD_BACKGROUND_LABEL: Record<BoardBackground, string> = {
  blank: '空白',
  grid: '网格',
  lines: '横线'
}

export const STROKE_TOOL_LABEL = {
  pencil: '铅笔',
  pen: '钢笔',
  highlighter: '荧光笔',
  eraser: '橡皮'
} as const

export const DATA_SCOPE_NOTE =
  '范围参考山东省 2027 年专升本公共基础课考试要求（访问日期 2026-12-23）· 原创题 · 非官方真题 · 不等同于完整考纲覆盖'

export const MAX_BOARD_BYTES = 24 * 1024 * 1024
export const MAX_BOARD_ITEMS = 4000
export const MAX_STROKE_POINTS = 12000

export function isSubjectCode(value: unknown): value is SubjectCode {
  return typeof value === 'string' && SUBJECTS.some((s) => s.code === value)
}

export function isQuestionType(value: unknown): value is QuestionType {
  return typeof value === 'string' && QUESTION_TYPES.includes(value as QuestionType)
}

export function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5
}
