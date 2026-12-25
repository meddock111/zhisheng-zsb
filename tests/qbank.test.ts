import { describe, expect, it } from 'vitest'
import Ajv2020 from 'ajv/dist/2020.js'
import questionSchema from '../schemas/question.schema.json'
import bankSchema from '../schemas/question-bank.schema.json'
import { seedBank } from './helpers'
import { validateQuestionInput } from '../src/shared/validation'

describe('题库 JSON Schema 与四科种子题', () => {
  it('全部题库题目通过 JSON Schema 2020-12', () => {
    const ajv = new Ajv2020({ allErrors: true, strict: false })
    ajv.addSchema(questionSchema)
    const validate = ajv.compile(bankSchema)
    expect(validate(seedBank), JSON.stringify(validate.errors)).toBe(true)
    expect(seedBank.questions.length).toBeGreaterThanOrEqual(2000)
  })

  it('四科题量均达到至少 490 题的清洗后基线', () => {
    const count = (subject: string) => seedBank.questions.filter((q) => q.subject === subject).length
    expect(count('math')).toBeGreaterThanOrEqual(490)
    expect(count('english')).toBeGreaterThanOrEqual(490)
    expect(count('computer')).toBeGreaterThanOrEqual(490)
    expect(count('chinese')).toBeGreaterThanOrEqual(490)
    expect(count('math') + count('english') + count('computer') + count('chinese')).toBe(seedBank.questions.length)
    const types = new Set(seedBank.questions.map((q) => q.type))
    expect([...types].sort()).toEqual(['fill_blank', 'multiple_choice', 'single_choice', 'true_false'])
    expect(new Set(seedBank.questions.map((q) => q.id)).size).toBe(seedBank.questions.length)
    const computerByChapter: Record<string, number> = {}
    for (const question of seedBank.questions.filter((item) => item.subject === 'computer')) {
      computerByChapter[question.chapter] = (computerByChapter[question.chapter] ?? 0) + 1
    }
    expect(Object.keys(computerByChapter).sort()).toEqual(
      [
        '信息与计算机基础',
        '计算思维',
        '操作系统（Windows 10/国产操作系统）',
        '文档处理（Word 2016）',
        '电子表格（Excel 2016）',
        '演示文稿（PowerPoint 2016）',
        '数据库技术',
        '计算机网络与信息检索',
        '信息安全与社会责任',
        '新一代信息技术'
      ].sort()
    )
    expect(Math.min(...Object.values(computerByChapter))).toBeGreaterThanOrEqual(50)
  })

  it('已剔除“母题变式”套壳题；数学按高数题型不设判断题；旧题 ID 可驱动本机归档', () => {
    expect(seedBank.questions.some((q) => String(q.stem).includes('母题'))).toBe(false)
    expect(seedBank.questions.some((q) => q.subject === 'math' && q.type === 'true_false')).toBe(false)
    expect(seedBank.questions.length).toBe(8449)
    expect(seedBank.questions.filter((q) => q.subject === 'math' && q.difficulty === 1).length).toBeGreaterThanOrEqual(25)
    expect(['函数', '极限', '连续'].every((chapter) => seedBank.questions.some((q) => q.subject === 'math' && q.chapter === chapter))).toBe(true)
    expect(seedBank.questions.some((q) => q.subject === 'math' && q.chapter === '函数、极限与连续')).toBe(false)
    expect(seedBank.removedQuestionIds?.length).toBe(2911)
    const activeIds = new Set(seedBank.questions.map((q) => q.id))
    expect(seedBank.removedQuestionIds?.some((id) => activeIds.has(id))).toBe(false)
    const mathSample = seedBank.questions.find((q) => q.subject === 'math' && q.type === 'fill_blank')!
    expect(validateQuestionInput({ ...mathSample, type: 'true_false', options: [], answer: true })).toContain(
      '高等数学不设判断题；请改为单选题、多选题或填空题'
    )
  })

  it('每道题有完整字段并通过服务端同源校验', () => {
    for (const q of seedBank.questions) {
      expect(q.review.status).toBe('approved')
      expect(q.source.type).toBe('original')
      expect(q.copyright.status).toBe('original')
      expect(q.explanationSteps.length).toBeGreaterThan(0)
      expect(q.commonMistakes.length).toBeGreaterThan(0)
      expect(q.errorTags.length).toBeGreaterThan(0)
      expect(validateQuestionInput(q)).toEqual([])
    }
  })

  it('题面规范化后不存在完全重复题目', () => {
    const keys = seedBank.questions.map((q) =>
      [q.subject, q.chapter, q.knowledgePoint, q.type, q.stem.replace(/\s+/g, ' ').trim(), q.answer].join('|')
    )
    expect(new Set(keys).size).toBe(keys.length)
  })
})
