import { afterEach, describe, expect, it } from 'vitest'
import { createTestRepository, seedBank, type TestContext } from './helpers'

let ctx: TestContext | null = null

afterEach(() => {
  ctx?.cleanup()
  ctx = null
})

describe('桌面 SQLite → 手机 JSON 学习快照', () => {
  it('导出错题、收藏、统计、复习和考试历史；不含 API Key', () => {
    ctx = createTestRepository()
    const { repo } = ctx
    const payload = repo.startChapterAttempt('math', '极限', false)
    const first = payload.attempt.items.find((item) => item.questionId === 'math-01')!
    const firstQuestion = seedBank.questions.find((question) => question.id === 'math-01')!
    repo.submitAnswer(first.id, firstQuestion.answer)
    repo.toggleBookmark('math-01')

    const secondQuestion = seedBank.questions.find((question) =>
      question.subject === 'math' &&
      question.chapter === '极限' &&
      question.type === 'single_choice' &&
      question.id !== 'math-01' &&
      typeof question.answer === 'string'
    )!
    const second = payload.attempt.items.find((item) => item.questionId === secondQuestion.id)!
    const wrong = (secondQuestion.options ?? []).find((option) => option.key !== secondQuestion.answer)!.key
    repo.submitAnswer(second.id, wrong)

    const snapshot = JSON.parse(repo.getMobileSnapshotJson()) as {
      app: string
      version: number
      study: {
        wrong: string[]
        favorites: string[]
        stats: { answered: number; correct: number }
        subjectStats: Record<string, { answered: number; correct: number }>
        daily: Record<string, { answered: number; correct: number }>
        review: Record<string, { level: number; interval: number; dueAt: number }>
        examHistory: unknown[]
      }
    }
    expect(snapshot.app).toBe('zhisheng-mobile')
    expect(snapshot.version).toBe(1)
    expect(snapshot.study.wrong).toContain(secondQuestion.id)
    expect(snapshot.study.favorites).toContain('math-01')
    expect(snapshot.study.stats).toEqual({ answered: 2, correct: 1 })
    expect(snapshot.study.subjectStats.math).toEqual({ answered: 2, correct: 1 })
    const dailyTotal = Object.values(snapshot.study.daily).reduce(
      (sum, day) => ({ answered: sum.answered + day.answered, correct: sum.correct + day.correct }),
      { answered: 0, correct: 0 }
    )
    expect(dailyTotal).toEqual({ answered: 2, correct: 1 })
    expect(snapshot.study.review[secondQuestion.id]).toMatchObject({ level: 0, interval: 1 })
    expect(typeof snapshot.study.review[secondQuestion.id].dueAt).toBe('number')
    expect(snapshot.study.examHistory).toEqual([])
    expect(JSON.stringify(snapshot)).not.toMatch(/apiKey|deepseek|sk-/i)
  })

  it('手机 JSON → 桌面 SQLite 反向合并：收藏、错题、复习计划，重复导入幂等', () => {
    ctx = createTestRepository()
    const source = ctx.repo
    const payload = source.startChapterAttempt('math', '极限', false)
    const first = payload.attempt.items.find((item) => item.questionId === 'math-01')!
    const firstQuestion = seedBank.questions.find((question) => question.id === 'math-01')!
    source.submitAnswer(first.id, firstQuestion.answer)
    source.toggleBookmark('math-01')
    const secondQuestion = seedBank.questions.find((question) =>
      question.subject === 'math' &&
      question.chapter === '极限' &&
      question.type === 'single_choice' &&
      question.id !== 'math-01' &&
      typeof question.answer === 'string'
    )!
    const second = payload.attempt.items.find((item) => item.questionId === secondQuestion.id)!
    const wrong = (secondQuestion.options ?? []).find((option) => option.key !== secondQuestion.answer)!.key
    source.submitAnswer(second.id, wrong)
    const snapshotText = source.getMobileSnapshotJson()

    const target = createTestRepository()
    try {
      const summary = target.repo.importMobileSnapshotJson(snapshotText)
      expect(summary.favoritesAdded).toBe(1)
      expect(summary.favoritesExisting).toBe(0)
      expect(summary.wrongAdded).toBe(1)
      expect(summary.wrongExisting).toBe(0)
      expect(summary.reviewUpserted).toBe(1)
      expect(summary.skippedUnknownQuestions).toBe(0)
      expect(summary.ignoredFields).toContain('stats')
      expect(target.repo.listFavoriteQuestions().map((question) => question.id)).toContain('math-01')
      expect(target.repo.listWrongQuestions().map((record) => record.question.id)).toContain(secondQuestion.id)
      const review = target.repo.getReviewSummary()
      expect(review.totalCount).toBeGreaterThan(0)
      const item = review.items.find((entry) => entry.question.id === secondQuestion.id)
      expect(item).toBeTruthy()
      expect(item?.intervalDays).toBe(1)
      expect(item?.stepIndex).toBe(0)

      const again = target.repo.importMobileSnapshotJson(snapshotText)
      expect(again.favoritesAdded).toBe(0)
      expect(again.favoritesExisting).toBe(1)
      expect(again.wrongAdded).toBe(0)
      expect(again.wrongExisting).toBe(1)
      expect(again.reviewUpserted).toBe(1)

      expect(() => target.repo.importMobileSnapshotJson('{bad')).toThrow()
      expect(() => target.repo.importMobileSnapshotJson(JSON.stringify({ app: 'other', study: {} }))).toThrow()
    } finally {
      target.cleanup()
    }
  })
})
