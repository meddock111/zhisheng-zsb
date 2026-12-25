import { afterEach, describe, expect, it } from 'vitest'
import { copyFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import type { QuestionCreateInput } from '../src/shared/types'
import { blankQuestionInput, validateQuestionInput } from '../src/shared/validation'
import { StudyRepository } from '../src/main/repository'
import { createTestRepository, expectAppError, seedBank, type TestContext } from './helpers'

let ctx: TestContext | null = null
const TOTAL = seedBank.questions.length

afterEach(() => {
  ctx?.cleanup()
  ctx = null
})

function answerAll(
  repo: StudyRepository,
  items: Array<{ id: string; questionId: string }>,
  answers: Record<string, string | string[] | boolean>
): void {
  for (const item of items) {
    if (item.questionId in answers) repo.submitAnswer(item.id, answers[item.questionId])
  }
}

describe('SQLite 核心迁移与种子入库', () => {
  it('创建所有核心表、外键、WAL，并幂等写入全部种子题', () => {
    ctx = createTestRepository(false)
    const { repo } = ctx
    const tables = repo.db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all()
      .map((row) => String((row as { name: string }).name))
    for (const table of [
      'subjects',
      'chapters',
      'knowledge_points',
      'questions',
      'question_options',
      'attempts',
      'attempt_items',
      'board_documents',
      'wrong_questions',
      'bookmarks',
      'question_flags',
      'app_settings',
      'schema_migrations',
      'ai_generations',
      'ai_explanations',
      'review_schedules',
      'exam_sessions',
      'ai_grades',
      'real_papers',
      'real_paper_attempts'
    ]) {
      expect(tables).toContain(table)
    }
    expect(repo.schemaVersion).toBe(5)
    expect(repo.getOverview().totalApproved).toBe(0)
    const first = repo.ensureSeed(seedBank)
    expect(first).toEqual({ inserted: TOTAL, updated: 0, skipped: 0, retired: 0 })
    const second = repo.ensureSeed(seedBank)
    expect(second).toEqual({ inserted: 0, updated: 0, skipped: TOTAL, retired: 0 })
    expect(repo.getOverview().totalApproved).toBe(TOTAL)
    expect(repo.getOverview().draftCount).toBe(0)
    const journal = repo.db.prepare('PRAGMA journal_mode').get() as { journal_mode: string }
    expect(String(journal.journal_mode).toLowerCase()).toBe('wal')
    const fk = repo.db.prepare('PRAGMA foreign_keys').get() as Record<string, number>
    expect(Object.values(fk)[0]).toBe(1)
  })

  it('种子升级会更新已存在种子题的修订内容与范围来源，再次执行保持幂等', () => {
    ctx = createTestRepository()
    const modified = JSON.parse(JSON.stringify(seedBank)) as typeof seedBank
    const target = modified.questions.find((question) => question.id === 'math-06')
    expect(target).toBeTruthy()
    target!.stem = `${target!.stem}（种子升级校验）`
    const result = ctx.repo.ensureSeed(modified)
    expect(result).toEqual({ inserted: 0, updated: 1, skipped: TOTAL - 1, retired: 0 })
    const upgraded = ctx.repo.getQuestion('math-06')
    expect(upgraded?.stem).toContain('种子升级校验')
    expect(upgraded?.source.url).toContain('sdzk.cn')
    expect(ctx.repo.ensureSeed(modified)).toEqual({ inserted: 0, updated: 0, skipped: TOTAL, retired: 0 })
    expect(ctx.repo.getOverview().totalApproved).toBe(TOTAL)
  })

  it('移除旧版母题变式时归档旧种子题：不再进入题库列表/练习，概览回到当前题库口径', () => {
    ctx = createTestRepository()
    const sample = seedBank.questions.find((question) => question.id === 'math-06')!
    const oldBank = JSON.parse(JSON.stringify(seedBank)) as typeof seedBank
    oldBank.questions.push({ ...sample, id: 'math-legacy-0001', stem: `${sample.stem}（旧版母题变式）` })
    const before = ctx.repo.ensureSeed(oldBank)
    expect(before.inserted).toBe(1)
    expect(ctx.repo.listBankQuestions().some((question) => question.id === 'math-legacy-0001')).toBe(true)
    expect(ctx.repo.toggleBookmark('math-legacy-0001')).toBe(true)
    expect(ctx.repo.toggleFlag('math-legacy-0001')).toBe(true)
    const attemptBefore = ctx.repo.startChapterAttempt('math', sample.chapter, false)
    expect(attemptBefore.attempt.items.some((item) => item.questionId === 'math-legacy-0001')).toBe(true)
    const cleaned = JSON.parse(JSON.stringify(seedBank)) as typeof seedBank
    cleaned.removedQuestionIds = [...(cleaned.removedQuestionIds ?? []), 'math-legacy-0001']
    const result = ctx.repo.ensureSeed(cleaned)
    expect(result.retired).toBe(1)
    expect(ctx.repo.listBankQuestions().some((question) => question.id === 'math-legacy-0001')).toBe(false)
    expect(ctx.repo.getOverview().totalApproved).toBe(TOTAL)
    expect(ctx.repo.getOverview().totalAll).toBe(TOTAL)
    expect(ctx.repo.getOverview().favoriteCount).toBe(0)
    expect(ctx.repo.getOverview().flaggedCount).toBe(0)
    expect(ctx.repo.getLatestActiveAttempt()).toBeNull()
    expect(ctx.repo.isBookmarked('math-legacy-0001')).toBe(false)
    expect(ctx.repo.isFlagged('math-legacy-0001')).toBe(false)
    const payload = ctx.repo.startChapterAttempt('math', sample.chapter, false)
    expect(payload.attempt.items.some((item) => item.questionId === 'math-legacy-0001')).toBe(false)
  })

  it('核心表包含文档要求的完整业务字段', () => {
    ctx = createTestRepository()
    const columns = (table: string): string[] =>
      (ctx!.repo.db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((row) => row.name)
    expect(columns('questions')).toEqual(
      expect.arrayContaining([
        'id',
        'subject_id',
        'chapter_id',
        'knowledge_point_id',
        'type',
        'difficulty',
        'stem',
        'material',
        'answer_json',
        'explanation_steps_json',
        'common_mistakes_json',
        'error_tags_json',
        'source_type',
        'source_url',
        'copyright_status',
        'copyright_license',
        'review_status',
        'version',
        'content_hash',
        'origin',
        'created_at',
        'updated_at'
      ])
    )
    expect(columns('attempt_items')).toEqual(
      expect.arrayContaining(['id', 'attempt_id', 'question_id', 'position', 'answer_json', 'is_correct', 'submitted_at', 'duration_ms'])
    )
    expect(columns('board_documents')).toEqual(
      expect.arrayContaining(['attempt_item_id', 'schema_version', 'scene_json', 'revision', 'locked_at', 'updated_at'])
    )
    expect(columns('wrong_questions')).toEqual(
      expect.arrayContaining(['question_id', 'wrong_count', 'first_wrong_at', 'last_wrong_at', 'last_wrong_attempt_item_id', 'resolved_at'])
    )
  })
})

describe('章节练习、判分、画板与错题闭环', () => {
  it('开始/继续章节时不会重复创建，restart 会归档旧尝试', () => {
    ctx = createTestRepository()
    const { repo } = ctx
    const first = repo.startChapterAttempt('math', '极限', false)
    const chapterCount = seedBank.questions.filter((question) => question.subject === 'math' && question.chapter === '极限').length
    expect(first.attempt.items).toHaveLength(chapterCount)
    expect(new Set(first.attempt.items.map((item) => item.questionId)).size).toBe(chapterCount)
    expect(first.questions.every((question) => question.options.length === (question.type === 'single_choice' || question.type === 'multiple_choice' ? 4 : 0))).toBe(true)
    const resumed = repo.startChapterAttempt('math', '极限', false)
    expect(resumed.attempt.id).toBe(first.attempt.id)
    const restarted = repo.startChapterAttempt('math', '极限', true)
    expect(restarted.attempt.id).not.toBe(first.attempt.id)
    expect(restarted.attempt.items.map((item) => item.questionId)).not.toEqual(first.attempt.items.map((item) => item.questionId))
    expect(restarted.attempt.items[0].questionId).not.toBe(first.attempt.items[0].questionId)
    const old = repo.db.prepare('SELECT status FROM attempts WHERE id = ?').get(first.attempt.id) as { status: string }
    expect(old.status).toBe('abandoned')
    expect(repo.getLatestActiveAttempt()?.attempt.id).toBe(restarted.attempt.id)
    expectAppError(() => repo.startChapterAttempt('math', '不存在的章节', false), 'CHAPTER_NOT_FOUND')
  })

  it('答案草稿会保存但提交前不判分；提交后同事务锁定画板且不可重复提交', () => {
    ctx = createTestRepository()
    const { repo } = ctx
    const payload = repo.startChapterAttempt('math', '极限', false)
    const chapterCount = seedBank.questions.filter((question) => question.subject === 'math' && question.chapter === '极限').length
    const item = payload.attempt.items.find((candidate) => candidate.questionId === 'math-01')!
    const draft = repo.saveAnswerDraft(item.id, 'B')
    expect(draft.isCorrect).toBeNull()
    expect(draft.submittedAt).toBeNull()
    expect(repo.getOverview().wrongCount).toBe(0)
    expectAppError(() => repo.submitAnswer(item.id, null), 'EMPTY_ANSWER')
    const result = repo.submitAnswer(item.id, 'A')
    expect(result.isCorrect).toBe(true)
    expect(result.wrongCount).toBeNull()
    expect(result.item.submittedAt).not.toBeNull()
    expect(result.item.boardLockedAt).toBe(result.item.submittedAt)
    expect(result.item.answer).toBe('A')
    expectAppError(() => repo.submitAnswer(item.id, 'A'), 'ALREADY_SUBMITTED')
    expectAppError(() => repo.saveAnswerDraft(item.id, 'A'), 'ALREADY_SUBMITTED')
    expectAppError(() => repo.saveBoard(item.id, result.item.board), 'BOARD_LOCKED')
    expect(repo.getOverview().wrongCount).toBe(0)
    // The other two items stay unanswered and the attempt remains active for resume.
    expect(repo.getLatestActiveAttempt()?.attempt.items.filter((candidate) => candidate.submittedAt === null)).toHaveLength(chapterCount - 1)
  })

  it('画板按版本串行保存，重新打开数据库后作答、画板、锁定状态与计时仍存在', () => {
    ctx = createTestRepository()
    let repo = ctx.repo
    const payload = repo.startChapterAttempt('math', '极限', false)
    const item = payload.attempt.items.find((candidate) => candidate.questionId === 'math-01')!
    const nextBoard = structuredClone(item.board)
    nextBoard.items.push({
      id: 'stroke-1',
      type: 'stroke',
      tool: 'pen',
      points: [
        { x: 20, y: 20, p: 1 },
        { x: 80, y: 90, p: 0.5 }
      ],
      color: '#1f2b2a',
      size: 4,
      opacity: 1
    })
    const saved = repo.saveBoard(item.id, nextBoard)
    expect(saved.revision).toBe(1)
    repo.heartbeat({ attemptId: payload.attempt.id, itemId: item.id, deltaMs: 7000 })
    repo.saveAnswerDraft(item.id, 'A')
    repo.close()
    ctx.reopen()
    repo = ctx.repo
    const reopened = repo.getLatestActiveAttempt()!
    const reloaded = reopened.attempt.items.find((candidate) => candidate.id === item.id)!
    expect(reloaded.answer).toBe('A')
    expect(reloaded.board.items).toHaveLength(1)
    expect(reloaded.boardRevision).toBe(1)
    expect(reloaded.durationMs).toBe(7000)
    expect(reopened.attempt.elapsedMs).toBe(7000)
    const submitted = repo.submitAnswer(item.id, 'A')
    repo.close()
    ctx.reopen()
    const final = ctx.repo.getLatestActiveAttempt()!.attempt.items.find((candidate) => candidate.id === item.id)!
    expect(final.submittedAt).not.toBeNull()
    expect(final.boardLockedAt).toBe(final.submittedAt)
    expect(submitted.isCorrect).toBe(true)
  })

  it('多选、判断、填空题均能通过本地判分，并按题型校验答案形状', () => {
    ctx = createTestRepository()
    const { repo } = ctx
    const payload = repo.startChapterAttempt('math', '极限', false)
    const multi = payload.attempt.items.find((item) => item.questionId === 'math-09')!
    expectAppError(() => repo.saveAnswerDraft(multi.id, []), 'INVALID_ANSWER')
    expectAppError(() => repo.saveAnswerDraft(multi.id, ['A', 'Z']), 'INVALID_ANSWER')
    expect(repo.saveAnswerDraft(multi.id, ['D', 'B', 'A']).answer).toEqual(['A', 'B', 'D'])
    expect(repo.submitAnswer(multi.id, ['A', 'B', 'D']).isCorrect).toBe(true)
    expect(repo.submitAnswer(payload.attempt.items.find((item) => item.questionId === 'math-12')!.id, 'C').isCorrect).toBe(true)

    const derivative = repo.startChapterAttempt('math', '导数与微分', false)
    const fill = derivative.attempt.items.find((item) => item.questionId === 'math-11')!
    expect(repo.submitAnswer(fill.id, ' 12 ').isCorrect).toBe(true)
    // 数学按高数题型不设判断题；判断题的本地判分覆盖放到计算机科目。
    const computer = repo.startChapterAttempt('computer', '操作系统（Windows 10/国产操作系统）', false)
    const judge = computer.attempt.items.find((item) => item.questionId === 'computer-08')!
    expect(repo.submitAnswer(judge.id, true).isCorrect).toBe(true)
  })

  it('答错自动进入错题本；再次做错次数递增；移出后可重新激活', () => {
    ctx = createTestRepository()
    const { repo } = ctx
    const first = repo.startChapterAttempt('math', '极限', false)
    const target = first.attempt.items.find((item) => item.questionId === 'math-12')!
    const wrongOne = repo.submitAnswer(target.id, 'A')
    expect(wrongOne.isCorrect).toBe(false)
    expect(wrongOne.wrongCount).toBe(1)
    expect(repo.getOverview().wrongCount).toBe(1)
    const wrongList = repo.listWrongQuestions()
    expect(wrongList).toHaveLength(1)
    expect(wrongList[0].question.id).toBe('math-12')
    expect(wrongList[0].wrongCount).toBe(1)
    expect(wrongList[0].lastWrongAnswer).toBe('A')

    const retry = repo.startPoolAttempt('wrong', false)
    expect(retry.attempt.mode).toBe('wrong')
    expect(retry.attempt.items).toHaveLength(1)
    expect(retry.attempt.items[0].questionId).toBe('math-12')
    const wrongAgain = repo.submitAnswer(retry.attempt.items[0].id, 'B')
    expect(wrongAgain.wrongCount).toBe(2)
    expect(repo.listWrongQuestions()[0].wrongCount).toBe(2)

    repo.removeWrongQuestion('math-12')
    expect(repo.getOverview().wrongCount).toBe(0)
    expect(repo.listWrongQuestions()).toEqual([])
    // Asking for a fresh wrong-only paper while the pool is empty must fail cleanly.
    expectAppError(() => repo.startPoolAttempt('wrong', true), 'NO_QUESTIONS')
    // A later wrong answer re-activates the same record and increments its count.
    const next = repo.startChapterAttempt('math', '极限', true)
    const again = repo.submitAnswer(next.attempt.items.find((item) => item.questionId === 'math-12')!.id, 'B')
    expect(again.wrongCount).toBe(3)
    expect(repo.getOverview().wrongCount).toBe(1)
  })

  it('收藏、存疑、收藏组卷与错题组卷互不混淆', () => {
    ctx = createTestRepository()
    const { repo } = ctx
    expect(repo.toggleBookmark('math-02')).toBe(true)
    expect(repo.toggleBookmark('english-04')).toBe(true)
    expect(repo.isBookmarked('math-02')).toBe(true)
    expect(repo.listFavoriteQuestions().map((question) => question.id).sort()).toEqual(['english-04', 'math-02'])
    expect(repo.toggleFlag('math-02')).toBe(true)
    expect(repo.isFlagged('math-02')).toBe(true)
    expect(repo.toggleBookmark('math-02')).toBe(false)
    expect(repo.getOverview()).toMatchObject({ favoriteCount: 1, flaggedCount: 1, wrongCount: 0 })
    const favoriteAttempt = repo.startPoolAttempt('favorite', true)
    expect(favoriteAttempt.attempt.mode).toBe('favorite')
    expect(favoriteAttempt.attempt.items).toHaveLength(1)
    expect(favoriteAttempt.attempt.items[0].questionId).toBe('english-04')
    expect(repo.startPoolAttempt('favorite', false).attempt.id).toBe(favoriteAttempt.attempt.id)
  })
})

describe('手动录题、审核、重复校验与备份', () => {
  function validQuestion(): QuestionCreateInput {
    return {
      ...blankQuestionInput(),
      subject: 'computer',
      chapter: 'E2E 新章节',
      knowledgePoint: '手动录题测试点',
      type: 'true_false',
      difficulty: 2,
      stem: '计算机断电后，RAM 中未保存的数据通常会丢失。',
      options: [],
      answer: true,
      explanationSteps: [{ title: '概念', content: 'RAM 是易失性存储器，断电后内容丢失。' }],
      commonMistakes: ['把 RAM 与 ROM 混淆。'],
      errorTags: ['存储器', '易失性'],
      correctionAdvice: '把 RAM/ROM 的断电特性做成对照表。',
      source: { type: 'original', title: '用户手动录入 · 原创', url: null, locator: null, accessedAt: '2026-12-23' },
      copyright: { status: 'original', license: '原创，仅用于本项目题库', attribution: null, note: '测试原创题' }
    }
  }

  it('草稿不进入练习；发布后进入对应章节；重复内容被拒绝', () => {
    ctx = createTestRepository()
    const { repo } = ctx
    const input = validQuestion()
    expect(validateQuestionInput(input)).toEqual([])
    const draft = repo.createQuestion({ input, publish: false, reviewNote: '待人工确认' })
    expect(draft.id).toMatch(/^user-/)
    expect(draft.review.status).toBe('draft')
    expect(draft.review.reviewedBy).toBeNull()
    expect(draft.options).toEqual([])
    expect(repo.getOverview()).toMatchObject({ totalApproved: TOTAL, totalAll: TOTAL + 1, draftCount: 1, pendingCount: 0 })
    expectAppError(() => repo.startChapterAttempt('computer', 'E2E 新章节', false), 'NO_QUESTIONS')
    expectAppError(() => repo.createQuestion({ input, publish: true }), 'DUPLICATE_QUESTION')
    const published = repo.publishQuestion(draft.id)
    expect(published.review.status).toBe('approved')
    expect(published.review.reviewedBy).toBe('local-user-confirmation')
    expect(repo.getOverview()).toMatchObject({ totalApproved: TOTAL + 1, draftCount: 0 })
    const attempt = repo.startChapterAttempt('computer', 'E2E 新章节', false)
    expect(attempt.attempt.items).toHaveLength(1)
    expect(attempt.questions[0].id).toBe(draft.id)
    expect(repo.submitAnswer(attempt.attempt.items[0].id, true).isCorrect).toBe(true)

    const draft2 = repo.createQuestion({
      input: { ...input, stem: '另一道待删除的草稿题。' },
      publish: false
    })
    expectAppError(() => repo.deleteDraftQuestion(draft.id), 'FORBIDDEN')
    repo.deleteDraftQuestion(draft2.id)
    expect(repo.getQuestion(draft2.id)).toBeNull()
  })

  it('服务端拒绝非法题型、非原创无 URL、空解析与未知版权', () => {
    ctx = createTestRepository()
    const { repo } = ctx
    const base = validQuestion()
    const cases: QuestionCreateInput[] = [
      { ...base, stem: '' },
      { ...base, type: 'single_choice', options: [{ key: 'A', text: '对' }, { key: 'B', text: '错' }], answer: 'A', errorTags: [] },
      { ...base, source: { ...base.source, type: 'open_license', url: null } },
      { ...base, copyright: { ...base.copyright, status: 'unknown' } },
      { ...base, errorTags: [] }
    ]
    for (const input of cases) {
      expectAppError(() => repo.createQuestion({ input, publish: true }), 'VALIDATION_ERROR')
    }
    expect(repo.getOverview().totalAll).toBe(TOTAL)
  })

  it('VACUUM INTO 备份可用，保留策略只保留最新的 N 份', () => {
    ctx = createTestRepository()
    const { repo } = ctx
    const first = repo.backupNow()
    expect(existsSync(first)).toBe(true)
    const second = repo.backupNow()
    expect(second).not.toBe(first)
    expect(existsSync(second)).toBe(true)
    const backupPath = join(ctx.dir, 'restore-check.db')
    // Validate the snapshot is independently readable, not just a zero-byte file.
    copyFileSync(first, backupPath)
    const restored = new StudyRepository(backupPath)
    expect(restored.schemaVersion).toBe(5)
    expect(restored.getOverview().totalApproved).toBe(TOTAL)
    restored.close()
    const removed = repo.pruneBackups(1)
    expect(removed).toHaveLength(1)
    expect(existsSync(first)).toBe(false)
    expect(existsSync(second)).toBe(true)
  })
})

describe('间隔复习、考试、批量导入与统计', () => {
  it('答错自动排入次日复习；到期后可复习，答对推进间隔，移出错题本停止复习', () => {
    ctx = createTestRepository()
    const { repo } = ctx
    const attempt = repo.startChapterAttempt('math', '极限', false)
    const first = attempt.attempt.items.find((item) => item.questionId === 'math-01')!
    repo.submitAnswer(first.id, 'B')
    let summary = repo.getReviewSummary()
    expect(summary.totalCount).toBe(1)
    expect(summary.dueCount).toBe(0)
    expect(summary.items[0].question.id).toBe('math-01')
    expect(summary.items[0].intervalDays).toBe(1)
    expect(summary.nextDueAt).toBeTruthy()
    expect(repo.getOverview().reviewDueCount).toBe(0)
    repo.db.prepare('UPDATE review_schedules SET due_at = ? WHERE question_id = ?').run('2020-01-01T00:00:00.000Z', 'math-01')
    expect(repo.getOverview().reviewDueCount).toBe(1)
    const review = repo.startReviewAttempt(false)
    expect(review.attempt.title).toContain('间隔复习')
    expect(review.attempt.items.map((item) => item.questionId)).toContain('math-01')
    const reviewItem = review.attempt.items.find((item) => item.questionId === 'math-01')
    expect(reviewItem).toBeTruthy()
    const correct = repo.submitAnswer(reviewItem!.id, 'A')
    expect(correct.isCorrect).toBe(true)
    summary = repo.getReviewSummary()
    expect(summary.dueCount).toBe(0)
    expect(summary.items[0].intervalDays).toBe(2)
    expect(summary.items[0].stepIndex).toBe(1)
    expect(new Date(summary.items[0].dueAt).getTime()).toBeGreaterThan(Date.now())
    repo.removeWrongQuestion('math-01')
    expect(repo.getReviewSummary().totalCount).toBe(0)
  })

  it('原创模拟卷按科目抽题、带截止时间；交卷后统计正确率与近期考试，且不能再作答', () => {
    ctx = createTestRepository()
    const { repo } = ctx
    const payload = repo.startExamAttempt({ kind: 'mock', subject: 'math', questionCount: 5, durationMinutes: 10 })
    expect(payload.exam).toBeTruthy()
    expect(payload.exam?.kind).toBe('mock')
    expect(payload.exam?.durationMinutes).toBe(10)
    expect(payload.attempt.title).toContain('原创模拟卷')
    expect(payload.attempt.items).toHaveLength(5)
    expect(payload.questions.every((question) => question.subject === 'math')).toBe(true)
    expect(new Date(payload.exam!.deadlineAt).getTime()).toBeGreaterThan(new Date(payload.exam!.startedAt).getTime())
    const answered = payload.attempt.items[0]
    const answeredQuestion = payload.questions.find((question) => question.id === answered.questionId)!
    expect(repo.submitAnswer(answered.id, answeredQuestion.answer).isCorrect).toBe(true)
    const unanswered = payload.attempt.items.find((item) => item.id !== answered.id)
    const result = repo.finishExamAttempt(payload.attempt.id, true)
    expect(result.total).toBe(5)
    expect(result.answered).toBe(1)
    expect(result.correct).toBe(1)
    expect(result.unanswered).toBe(4)
    expect(result.score).toBe(20)
    expect(result.accuracy).toBe(100)
    expect(result.autoSubmitted).toBe(true)
    expect(result.bySubject[0].subject).toBe('math')
    expectAppError(() => repo.saveAnswerDraft(unanswered!.id, null), 'ATTEMPT_NOT_ACTIVE')
    expectAppError(() => repo.finishExamAttempt('not-exam', false), 'EXAM_NOT_FOUND')
    const stats = repo.getStudyStats()
    expect(stats.examsCompleted).toBe(1)
    expect(stats.recentExams).toHaveLength(1)
    expect(stats.recentExams[0]).toMatchObject({ title: payload.attempt.title, total: 5, correct: 1, score: 20, autoSubmitted: true })
    expect(stats.totalAnswered).toBe(1)
    expect(stats.totalCorrect).toBe(1)
    expect(stats.subjects.find((subject) => subject.code === 'math')?.answered).toBe(1)
    expect(stats.daily).toHaveLength(14)
  })

  it('数学入门（难度1）题库足够生成 25 题模拟卷（修复“只有22道”报错）', () => {
    ctx = createTestRepository()
    expect(ctx.repo.getOverview().subjects.find((subject) => subject.code === 'math')?.questionCount).toBe(2424)
    const payload = ctx.repo.startExamAttempt({
      kind: 'mock',
      subject: 'math',
      difficulty: 1,
      questionCount: 25,
      durationMinutes: 30
    })
    expect(payload.attempt.items).toHaveLength(25)
    expect(new Set(payload.attempt.items.map((item) => item.questionId)).size).toBe(25)
    expect(payload.questions.every((question) => question.subject === 'math' && question.difficulty === 1)).toBe(true)
    expect(payload.questions.some((question) => question.type === 'true_false')).toBe(false)
  })

  it('考试多选题按官方规则计分：少选得1分、错选0分、全对满分', () => {
    ctx = createTestRepository()
    const { repo } = ctx
    const payload = repo.startExamAttempt({
      kind: 'mock',
      subject: 'computer',
      difficulty: 3,
      questionCount: 34,
      durationMinutes: 30
    })
    const multiItems = payload.attempt.items.filter(
      (item) => payload.questions.find((question) => question.id === item.questionId)?.type === 'multiple_choice'
    )
    expect(multiItems.length).toBe(14)
    const questionFor = (item: (typeof multiItems)[number]) => payload.questions.find((question) => question.id === item.questionId)!
    const fullItem = multiItems[0]
    const partialItem = multiItems[1]
    const wrongItem = multiItems[2]
    const fullAnswer = questionFor(fullItem).answer as string[]
    const partialAnswer = questionFor(partialItem).answer as string[]
    const wrongQuestion = questionFor(wrongItem)
    const wrongKey = wrongQuestion.options.map((option) => option.key).find((key) => !(wrongQuestion.answer as string[]).includes(key))!
    expect(repo.submitAnswer(fullItem.id, fullAnswer).isCorrect).toBe(true)
    expect(repo.submitAnswer(partialItem.id, [partialAnswer[0]]).isCorrect).toBe(false)
    expect(repo.submitAnswer(wrongItem.id, [wrongKey]).isCorrect).toBe(false)
    const result = repo.finishExamAttempt(payload.attempt.id, false)
    expect(result.correct).toBe(1)
    expect(result.partial).toBe(1)
    expect(result.score).toBe(3.9)
    expect(result.bySubject[0].correct).toBe(1)
    expect(result.bySubject[0].partial).toBe(1)
  })

  it('学习进度：按科目勾选章节；章节练习/模拟卷只从进度出题，重开后仍保留', () => {
    ctx = createTestRepository()
    const { repo } = ctx
    const initial = repo.getOverview().learningProgress
    expect(initial.math).toEqual(['函数', '极限', '连续', '导数与微分', '积分学', '常微分方程', '空间解析几何与向量代数', '多元函数微积分', '无穷级数'])
    expect(seedBank.questions.filter((question) => question.subject === 'math' && question.chapter === '函数')).toHaveLength(225)

    const oldAttempt = repo.startChapterAttempt('math', '极限', false)
    expect(oldAttempt.attempt.items.some((item) => item.questionId === 'math-01')).toBe(true)
    const saved = repo.saveLearningProgress({ math: ['函数'], english: [], computer: [], chinese: [] })
    expect(saved.math).toEqual(['函数'])
    expect(repo.getOverview().learningProgress.math).toEqual(['函数'])
    expect(repo.getLatestActiveAttempt()).toBeNull()
    expectAppError(() => repo.startChapterAttempt('math', '极限', false), 'CHAPTER_NOT_IN_PROGRESS')

    const narrowPractice = repo.startChapterAttempt('math', '函数', false)
    expect(narrowPractice.attempt.items).toHaveLength(225)
    expect(narrowPractice.questions.every((question) => question.subject === 'math' && question.chapter === '函数')).toBe(true)
    const paper = repo.startExamAttempt({ kind: 'mock', subject: 'math', questionCount: 25, durationMinutes: 30 })
    expect(paper.attempt.items).toHaveLength(25)
    expect(paper.questions.every((question) => question.subject === 'math' && question.chapter === '函数')).toBe(true)
    expectAppError(
      () => repo.startExamAttempt({ kind: 'mock', subject: 'math', difficulty: 5, questionCount: 200, durationMinutes: 30 }),
      'EXAM_NOT_ENOUGH_QUESTIONS'
    )
    repo.finishExamAttempt(paper.attempt.id, false)

    const savedAgain = repo.saveLearningProgress({ math: ['极限'], english: ['词汇与语法'], computer: [], chinese: [] })
    expect(savedAgain.math).toEqual(['极限'])
    repo.close()
    ctx.reopen()
    const reopened = ctx.repo
    expect(reopened.getOverview().learningProgress.math).toEqual(['极限'])
    expect(reopened.getOverview().learningProgress.english).toEqual(['词汇与语法'])
    const mixed = reopened.startExamAttempt({ kind: 'mock', questionCount: 10, durationMinutes: 30 })
    expect(mixed.attempt.items).toHaveLength(10)
    expect(
      mixed.questions.every(
        (question) =>
          (question.subject === 'math' && question.chapter === '极限') ||
          (question.subject === 'english' && question.chapter === '词汇与语法')
      )
    ).toBe(true)
    expectAppError(
      () => reopened.saveLearningProgress({ math: ['不存在'], english: [], computer: [], chinese: [] }),
      'VALIDATION_ERROR'
    )
  })

  it('批量导入逐题写入草稿，重复题跳过，不进入练习', () => {
    ctx = createTestRepository()
    const { repo } = ctx
    const input: QuestionCreateInput = {
      ...blankQuestionInput(),
      subject: 'chinese',
      chapter: '批量导入测试章节',
      knowledgePoint: '批量导入知识点',
      type: 'true_false',
      difficulty: 1,
      stem: '批量导入测试题干一：请判断这句话是否正确。',
      options: [],
      answer: true,
      explanationSteps: [
        { title: '第一步', content: '说明判断依据。' },
        { title: '第二步', content: '得出正确结论。' }
      ],
      commonMistakes: ['忽略了题干限定条件。'],
      errorTags: ['批量导入', '测试'],
      correctionAdvice: '逐条核对题干与结论。',
      source: { type: 'user_import', title: '用户批量导入（测试）', url: null, locator: null, accessedAt: null },
      copyright: { status: 'authorized', license: '用户声明有合法使用权', attribution: null, note: '测试导入草稿' }
    }
    const result = repo.importQuestionsBatch([
      input,
      { ...input, stem: '批量导入测试题干二：请判断另一句话是否正确。' },
      input
    ])
    expect(result.errors).toEqual([])
    expect(result.created).toBe(2)
    expect(result.skipped).toBe(1)
    expect(result.createdIds).toHaveLength(2)
    expect(repo.getOverview()).toMatchObject({ totalApproved: TOTAL, draftCount: 2, totalAll: TOTAL + 2 })
    expectAppError(() => repo.startChapterAttempt('chinese', '批量导入测试章节', false), 'NO_QUESTIONS')
  })
})
