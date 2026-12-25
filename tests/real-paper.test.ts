import { afterEach, describe, expect, it } from 'vitest'
import { buildAiPracticePaper, gradeRealPaperObjective, validateRealPaperInput } from '../src/shared/realPaper'
import { AI_PAPER_BLUEPRINTS, blueprintScoreSum } from '../src/shared/aiPaperBlueprints'
import type { QuestionRecord, RealPaperResult } from '../src/shared/types'
import { createTestRepository, expectAppError, seedBank, type TestContext } from './helpers'

let ctx: TestContext | null = null
afterEach(() => {
  ctx?.cleanup()
  ctx = null
})

function authorizedPaper(): Record<string, unknown> {
  return {
    title: '授权测试真题卷（非真实题）',
    subject: 'math',
    year: 2026,
    province: '山东',
    durationMinutes: 60,
    totalScore: 12,
    sourceTitle: '测试授权来源',
    sourceUrl: 'https://example.test/paper',
    license: '测试授权，仅用于本地自动化测试',
    sections: [
      {
        title: '一、选择题',
        instructions: '',
        questions: [
          { id: 'q1', number: '1', typeLabel: '单项选择题', kind: 'single_choice', stem: '题目一：1+1=（　）。', options: ['1', '2', '3', '4'], answer: 'B', score: 3, explanation: '1+1=2' },
          {
            id: 'q2',
            number: '2',
            typeLabel: '多项选择题',
            kind: 'multiple_choice',
            stem: '题目二：选出偶数。',
            options: [{ key: 'A', text: '2' }, { key: 'B', text: '3' }, { key: 'C', text: '4' }, { key: 'D', text: '5' }],
            answer: ['A', 'C'],
            score: 3,
            explanation: '2 和 4 是偶数。'
          }
        ]
      },
      {
        title: '二、解答题',
        instructions: '写出必要步骤。',
        questions: [
          { id: 'q3', number: '3', typeLabel: '计算题', kind: 'subjective', stem: '求函数 y=x^2 的导数。', answer: 'y\'=2x', score: 6, explanation: '评分参考：结果 2x 得 6 分。' }
        ]
      }
    ]
  }
}

describe('真实考试卷（授权导入）数据与判分', () => {
  it('按官方题型分区校验试卷，接受四种客观题与主观题，总分按题分求和', () => {
    const checked = validateRealPaperInput(authorizedPaper())
    expect(checked.errors).toEqual([])
    expect(checked.paper).toBeTruthy()
    expect(checked.paper?.totalScore).toBe(12)
    expect(checked.paper?.sections).toHaveLength(2)
    expect(checked.paper?.sections[1].questions[0].kind).toBe('subjective')
    expect(checked.paper?.origin).toBe('authorized')
    const aiQuestion = seedBank.questions.find((question) => question.subject === 'computer' && question.type === 'single_choice')!
    const aiPaper = buildAiPracticePaper([aiQuestion as unknown as QuestionRecord], '测试章节')
    expect(aiPaper.origin).toBe('ai')
    expect(aiPaper.title).toContain('AI 原创')
    const aiChecked = validateRealPaperInput(aiPaper)
    expect(aiChecked.errors).toEqual([])
    expect(aiChecked.paper?.origin).toBe('ai')
    expect(aiChecked.paper?.totalScore).toBe(5)
    expect(aiChecked.paper?.sections[0].questions[0].kind).toBe('single_choice')
    for (const blueprint of AI_PAPER_BLUEPRINTS) {
      expect(blueprintScoreSum(blueprint)).toBe(blueprint.totalScore)
      expect(blueprint.questionCount).toBe(
        blueprint.sections.reduce((sum, section) => sum + section.groups.reduce((n, group) => n + group.scores.length, 0), 0)
      )
    }
    expect(new Set(AI_PAPER_BLUEPRINTS.map((blueprint) => blueprint.id)).size).toBe(AI_PAPER_BLUEPRINTS.length)
    const grade = gradeRealPaperObjective(checked.paper!, { q1: 'B', q2: ['C', 'A'], q3: '未评分' })
    expect(grade).toMatchObject({
      objectiveCorrect: 2,
      objectiveTotal: 2,
      objectiveScore: 6,
      objectiveMax: 6,
      subjectiveMax: 6,
      maxScore: 12
    })
    const wrong = gradeRealPaperObjective(checked.paper!, { q1: 'A', q2: ['A'], q3: '' })
    expect(wrong.objectiveCorrect).toBe(0)
    expect(wrong.objectivePartial).toBe(1)
    expect(wrong.objectiveScore).toBe(1)
    const withWrongOption = gradeRealPaperObjective(checked.paper!, { q1: 'B', q2: ['A', 'B'], q3: '' })
    expect(withWrongOption.objectiveScore).toBe(3)
    expect(withWrongOption.objectivePartial).toBe(0)
    const allWrong = gradeRealPaperObjective(checked.paper!, { q1: 'A', q2: ['A', 'B', 'D'], q3: '' })
    expect(allWrong.objectiveScore).toBe(0)
    expect(allWrong.objectivePartial).toBe(0)
  })

  it('拒绝无许可、总分不一致、选项答案不在选项中等未授权/非法试卷', () => {
    const noLicense = authorizedPaper()
    noLicense.license = ''
    const badTotal = authorizedPaper()
    badTotal.totalScore = 99
    const badAnswer = authorizedPaper()
    ;(badAnswer.sections as any)[0].questions[0].answer = 'Z'
    for (const bad of [noLicense, badTotal, badAnswer]) {
      const checked = validateRealPaperInput(bad)
      expect(checked.paper).toBeNull()
      expect(checked.errors.length).toBeGreaterThan(0)
    }
  })

  it('导入/列出/成绩存档/删除都写本地数据库，删除试卷同时删除其成绩', () => {
    ctx = createTestRepository()
    const { repo } = ctx
    expect(repo.listRealPapers()).toEqual([])
    const paper = repo.importRealPaper(authorizedPaper())
    expect(paper.id.startsWith('paper-')).toBe(true)
    expect(repo.listRealPapers().map((item) => item.id)).toEqual([paper.id])
    const grade = gradeRealPaperObjective(paper, { q1: 'B', q2: ['A', 'C'], q3: '' })
    const result: RealPaperResult = {
      paperId: paper.id,
      startedAt: '2026-12-23T00:00:00.000Z',
      finishedAt: '2026-12-23T00:10:00.000Z',
      durationMs: 600000,
      ...grade,
      selfScore: 5,
      totalScore: grade.objectiveScore + 5,
      answers: { q1: 'B', q2: ['A', 'C'], q3: '' },
      selfScores: { q3: 5 },
      autoSubmitted: false
    }
    const attempt = repo.saveRealPaperAttempt(paper.id, result)
    expect(attempt.paperId).toBe(paper.id)
    expect(attempt.result.totalScore).toBe(11)
    expect(repo.listRealPaperAttempts(paper.id)).toHaveLength(1)
    expect(repo.listRealPaperAttempts()).toHaveLength(1)
    expectAppError(() => repo.importRealPaper({ ...authorizedPaper(), license: '' }), 'VALIDATION_ERROR')
    expectAppError(() => repo.saveRealPaperAttempt('not-found', result), 'REAL_PAPER_NOT_FOUND')
    expectAppError(
      () => repo.saveRealPaperAttempt(paper.id, { ...result, paperId: 'other' }),
      'VALIDATION_ERROR'
    )
    repo.deleteRealPaper(paper.id)
    expect(repo.listRealPapers()).toEqual([])
    expect(repo.listRealPaperAttempts()).toEqual([])
  })
})
