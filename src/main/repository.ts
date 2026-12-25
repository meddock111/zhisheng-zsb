import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import {
  DATA_SCOPE_NOTE,
  SUBJECTS,
  SUBJECT_MAP
} from '../shared/catalog'
import { emptyBoard, validateBoardDocument } from '../shared/board'
import { gradeAnswer, answerShapeError, isPartialMultipleChoice } from '../shared/grading'
import {
  normalizeQuestionInput,
  validateQuestionInput
} from '../shared/validation'
import type {
  AiGradeContent,
  AiGradeRecord,
  AiExplanationContent,
  AiExplanationRecord,
  AiGenerationRecord,
  AnswerValue,
  AppOverview,
  BatchImportResult,
  AttemptItemRecord,
  AttemptMode,
  AttemptRecord,
  BoardDocument,
  DailyStudyStat,
  ExamHistoryItem,
  ExamKind,
  ExamResult,
  ExamSessionInfo,
  ExamStartRequest,
  ExamSubjectResult,
  HeartbeatPayload,
  ImageAnswerCardInput,
  ImageAnswerCardRecord,
  LearningProgress,
  MobileSnapshotImportSummary,
  PracticePayload,
  QuestionCreateInput,
  QuestionCreatePayload,
  QuestionRecord,
  RealPaperAnswer,
  RealPaperAttemptRecord,
  RealPaperInput,
  RealPaperRecord,
  RealPaperResult,
  ReviewScheduleItem,
  ReviewSummary,
  SeedBank,
  SeedQuestion,
  SubmitResult,
  SubjectCode,
  SubjectStudyStat,
  StudyStats,
  UserTipInput,
  UserTipRecord,
  WrongQuestionRecord
} from '../shared/types'
import { backupDatabaseFile, openDatabase } from './db'
import { validateRealPaperInput } from '../shared/realPaper'

type SqlValue = string | number | bigint | null | Uint8Array

export class AppError extends Error {
  code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'AppError'
    this.code = code
  }
}

interface QuestionRow {
  id: string
  origin: QuestionRecord['origin']
  subject_code: SubjectCode
  subject_name: string
  chapter_name: string
  knowledge_point_name: string
  type: QuestionRecord['type']
  difficulty: number
  stem: string
  material: string | null
  answer_json: string
  answer_aliases_json: string
  explanation_steps_json: string
  common_mistakes_json: string
  error_tags_json: string
  correction_advice: string
  source_type: QuestionRecord['source']['type']
  source_title: string
  source_url: string | null
  source_locator: string | null
  source_accessed_at: string | null
  copyright_status: QuestionRecord['copyright']['status']
  copyright_license: string
  copyright_attribution: string | null
  copyright_note: string
  review_status: QuestionRecord['review']['status']
  review_note: string
  reviewed_by: string | null
  reviewed_at: string | null
  version: number
  status: QuestionRecord['status']
  created_at: string
  updated_at: string
  subject_id: number
  chapter_id: number
  knowledge_point_id: number
}

interface AttemptRow {
  id: string
  mode: AttemptMode
  fingerprint: string
  title: string
  subject_code: SubjectCode | null
  chapter_name: string | null
  status: AttemptRecord['status']
  elapsed_ms: number
  created_at: string
  updated_at: string
  completed_at: string | null
}

interface AttemptItemRow {
  id: string
  attempt_id: string
  question_id: string
  position: number
  answer_json: string | null
  is_correct: number | null
  submitted_at: string | null
  duration_ms: number
  created_at: string
  updated_at: string
  scene_json: string
  revision: number
  locked_at: string | null
}

interface WrongRow {
  question_id: string
  wrong_count: number
  first_wrong_at: string
  last_wrong_at: string
  last_wrong_answer_json: string | null
}

const QUESTION_SELECT = `
  SELECT q.*, s.code AS subject_code, s.name AS subject_name,
         c.name AS chapter_name, k.name AS knowledge_point_name
  FROM questions q
  JOIN subjects s ON s.id = q.subject_id
  JOIN chapters c ON c.id = q.chapter_id
  JOIN knowledge_points k ON k.id = q.knowledge_point_id
`

function parseJson<T>(value: string | null, fallback: T, label: string): T {
  if (value === null) return fallback
  try {
    return JSON.parse(value) as T
  } catch {
    throw new AppError('DATA_CORRUPT', `${label} 数据损坏，请从备份恢复`)
  }
}

function numeric(value: unknown): number {
  return typeof value === 'bigint' ? Number(value) : Number(value)
}

function canonicalAttemptAnswer(answer: AnswerValue | null): AnswerValue | null {
  return Array.isArray(answer) ? [...answer].sort() : answer
}

export class StudyRepository {
  readonly db: DatabaseSync
  readonly dbPath: string
  readonly dataDir: string
  readonly backupDir: string
  readonly schemaVersion: number

  constructor(dbPath: string) {
    this.dbPath = dbPath
    this.dataDir = join(dbPath, '..')
    this.backupDir = join(this.dataDir, 'backups')
    mkdirSync(this.backupDir, { recursive: true })
    const opened = openDatabase(dbPath)
    this.db = opened.db
    this.schemaVersion = opened.schemaVersion
    this.ensureBaseCatalog()
  }

  close(): void {
    try {
      this.db.exec('PRAGMA wal_checkpoint(TRUNCATE);')
    } finally {
      this.db.close()
    }
  }

  private now(): string {
    return new Date().toISOString()
  }

  private all<T>(sql: string, ...params: SqlValue[]): T[] {
    return this.db.prepare(sql).all(...params) as unknown as T[]
  }

  private get<T>(sql: string, ...params: SqlValue[]): T | undefined {
    return this.db.prepare(sql).get(...params) as unknown as T | undefined
  }

  private run(sql: string, ...params: SqlValue[]): { changes: number; lastInsertRowid: number } {
    const result = this.db.prepare(sql).run(...params)
    return {
      changes: numeric(result.changes),
      lastInsertRowid: numeric(result.lastInsertRowid)
    }
  }

  private tx<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE;')
    try {
      const result = fn()
      this.db.exec('COMMIT;')
      return result
    } catch (error) {
      try {
        this.db.exec('ROLLBACK;')
      } catch {
        // Preserve the original error.
      }
      throw error
    }
  }

  private ensureBaseCatalog(): void {
    this.tx(() => {
      SUBJECTS.forEach((subject, index) => {
        this.run(
          `INSERT INTO subjects(code, name, short_name, sort_order)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(code) DO UPDATE SET name = excluded.name, short_name = excluded.short_name, sort_order = excluded.sort_order`,
          subject.code,
          subject.name,
          subject.shortName,
          index + 1
        )
      })
    })
  }

  private subjectId(code: SubjectCode): number {
    const row = this.get<{ id: number }>('SELECT id FROM subjects WHERE code = ?', code)
    if (!row) throw new AppError('SUBJECT_NOT_FOUND', '科目不存在')
    return numeric(row.id)
  }

  private getOrCreateChapter(subjectId: number, name: string): number {
    const existing = this.get<{ id: number }>(
      'SELECT id FROM chapters WHERE subject_id = ? AND name = ?',
      subjectId,
      name
    )
    if (existing) return numeric(existing.id)
    const max = this.get<{ max_order: number | null }>(
      'SELECT MAX(sort_order) AS max_order FROM chapters WHERE subject_id = ?',
      subjectId
    )
    return this.run(
      'INSERT INTO chapters(subject_id, name, sort_order) VALUES (?, ?, ?)',
      subjectId,
      name,
      numeric(max?.max_order ?? 0) + 1
    ).lastInsertRowid
  }

  private getOrCreateKnowledgePoint(chapterId: number, name: string): number {
    const existing = this.get<{ id: number }>(
      'SELECT id FROM knowledge_points WHERE chapter_id = ? AND name = ?',
      chapterId,
      name
    )
    if (existing) return numeric(existing.id)
    const max = this.get<{ max_order: number | null }>(
      'SELECT MAX(sort_order) AS max_order FROM knowledge_points WHERE chapter_id = ?',
      chapterId
    )
    return this.run(
      'INSERT INTO knowledge_points(chapter_id, name, sort_order) VALUES (?, ?, ?)',
      chapterId,
      name,
      numeric(max?.max_order ?? 0) + 1
    ).lastInsertRowid
  }

  private contentHash(input: QuestionCreateInput): string {
    const canonical = JSON.stringify([
      input.subject,
      input.chapter,
      input.knowledgePoint,
      input.type,
      input.stem,
      input.material ?? '',
      input.options.map((option) => [option.key, option.text]),
      input.answer,
      input.answerAliases,
      input.explanationSteps,
      input.commonMistakes,
      input.errorTags,
      input.correctionAdvice
    ])
    return createHash('sha256').update(canonical).digest('hex')
  }

  private questionFromRow(row: QuestionRow): QuestionRecord {
    return {
      id: row.id,
      origin: row.origin,
      subject: row.subject_code,
      subjectName: row.subject_name,
      chapter: row.chapter_name,
      knowledgePoint: row.knowledge_point_name,
      type: row.type,
      difficulty: row.difficulty as QuestionRecord['difficulty'],
      stem: row.stem,
      material: row.material,
      options: [],
      answer: parseJson<AnswerValue>(row.answer_json, null, '标准答案'),
      answerAliases: parseJson<string[]>(row.answer_aliases_json, [], '答案别名'),
      explanationSteps: parseJson(row.explanation_steps_json, [], '标准步骤'),
      commonMistakes: parseJson(row.common_mistakes_json, [], '常见错误'),
      errorTags: parseJson(row.error_tags_json, [], '错因标签'),
      correctionAdvice: row.correction_advice,
      source: {
        type: row.source_type,
        title: row.source_title,
        url: row.source_url,
        locator: row.source_locator,
        accessedAt: row.source_accessed_at
      },
      copyright: {
        status: row.copyright_status,
        license: row.copyright_license,
        attribution: row.copyright_attribution,
        note: row.copyright_note
      },
      review: {
        status: row.review_status,
        reviewedBy: row.reviewed_by,
        reviewedAt: row.reviewed_at,
        note: row.review_note
      },
      version: numeric(row.version),
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }
  }

  private attachOptions(questions: QuestionRecord[]): QuestionRecord[] {
    if (questions.length === 0) return questions
    const byId = new Map(questions.map((question) => [question.id, question]))
    const placeholders = questions.map(() => '?').join(',')
    const optionRows = this.all<{
      question_id: string
      option_key: string
      content: string
      sort_order: number
    }>(
      `SELECT question_id, option_key, content, sort_order
       FROM question_options WHERE question_id IN (${placeholders})
       ORDER BY question_id, sort_order`,
      ...questions.map((question) => question.id)
    )
    for (const row of optionRows) {
      byId.get(row.question_id)?.options.push({ key: row.option_key, text: row.content })
    }
    return questions
  }

  private listQuestions(sql: string, ...params: SqlValue[]): QuestionRecord[] {
    const rows = this.all<QuestionRow>(sql, ...params)
    return this.attachOptions(rows.map((row) => this.questionFromRow(row)))
  }

  getQuestion(questionId: string): QuestionRecord | null {
    const questions = this.listQuestions(`${QUESTION_SELECT} WHERE q.id = ?`, questionId)
    return questions[0] ?? null
  }

  getAttemptItem(itemId: string): AttemptItemRecord | null {
    try {
      return this.mapAttemptItem(this.attemptItemRow(itemId))
    } catch (error) {
      if (error instanceof AppError && error.code === 'ATTEMPT_ITEM_NOT_FOUND') return null
      throw error
    }
  }

  listBankQuestions(): QuestionRecord[] {
    return this.listQuestions(
      `${QUESTION_SELECT}
       WHERE q.status = 'active'
       ORDER BY s.sort_order, c.sort_order, k.sort_order, q.created_at, q.id`
    )
  }

  ensureSeed(bank: SeedBank): { inserted: number; updated: number; skipped: number; retired: number } {
    return this.tx(() => {
      let inserted = 0
      let updated = 0
      let skipped = 0
      for (const seed of bank.questions) {
        const input = normalizeQuestionInput(seed)
        const errors = validateQuestionInput(input)
        if (errors.length > 0) throw new AppError('SEED_INVALID', `种子题 ${seed.id} 不合法：${errors.join('；')}`)
        if (seed.review.status !== 'approved') {
          throw new AppError('SEED_INVALID', `种子题 ${seed.id} 必须经审核后方可发布`)
        }
        const hash = this.contentHash(input)
        const exists = this.get<{
          id: string
          origin: QuestionRecord['origin']
          content_hash: string
          source_url: string | null
          source_title: string
          source_locator: string | null
          review_status: string
        }>(
          `SELECT id, origin, content_hash, source_url, source_title, source_locator, review_status
           FROM questions WHERE id = ?`,
          seed.id
        )
        if (exists) {
          const needsUpgrade =
            exists.content_hash !== hash ||
            exists.source_url !== input.source.url ||
            exists.source_title !== input.source.title ||
            exists.source_locator !== input.source.locator ||
            exists.review_status !== seed.review.status
          if (!needsUpgrade) {
            skipped += 1
            continue
          }
          if (exists.origin !== 'human') {
            throw new AppError('SEED_CONFLICT', `种子题 ${seed.id} 与本地 ${exists.origin} 来源题目冲突，拒绝覆盖`)
          }
          const duplicate = this.get<{ id: string }>(
            'SELECT id FROM questions WHERE content_hash = ? AND id <> ?',
            hash,
            seed.id
          )
          if (duplicate) {
            throw new AppError('SEED_DUPLICATE', `种子题 ${seed.id} 与 ${duplicate.id} 内容重复`)
          }
          try {
            const subjectId = this.subjectId(input.subject)
            const chapterId = this.getOrCreateChapter(subjectId, input.chapter)
            const kpId = this.getOrCreateKnowledgePoint(chapterId, input.knowledgePoint)
            this.run(
              `UPDATE questions SET
                 subject_id = ?, chapter_id = ?, knowledge_point_id = ?, type = ?, difficulty = ?,
                 stem = ?, material = ?, answer_json = ?, answer_aliases_json = ?,
                 explanation_steps_json = ?, common_mistakes_json = ?, error_tags_json = ?,
                 correction_advice = ?, source_type = ?, source_title = ?, source_url = ?,
                 source_locator = ?, source_accessed_at = ?, copyright_status = ?,
                 copyright_license = ?, copyright_attribution = ?, copyright_note = ?,
                 review_status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ?,
                 version = ?, content_hash = ?, updated_at = ?
               WHERE id = ?`,
              subjectId,
              chapterId,
              kpId,
              input.type,
              input.difficulty,
              input.stem,
              input.material,
              JSON.stringify(input.answer),
              JSON.stringify(input.answerAliases),
              JSON.stringify(input.explanationSteps),
              JSON.stringify(input.commonMistakes),
              JSON.stringify(input.errorTags),
              input.correctionAdvice,
              input.source.type,
              input.source.title,
              input.source.url,
              input.source.locator,
              input.source.accessedAt,
              input.copyright.status,
              input.copyright.license,
              input.copyright.attribution,
              input.copyright.note,
              seed.review.status,
              seed.review.note,
              seed.review.reviewedBy,
              seed.review.reviewedAt,
              input.version,
              hash,
              this.now(),
              seed.id
            )
            this.run('DELETE FROM question_options WHERE question_id = ?', seed.id)
            input.options.forEach((option, index) => {
              this.run(
                'INSERT INTO question_options(question_id, option_key, content, sort_order) VALUES (?, ?, ?, ?)',
                seed.id,
                option.key,
                option.text,
                index + 1
              )
            })
            updated += 1
          } catch (error) {
            if (error instanceof AppError) throw error
            throw new AppError('SEED_UPDATE_FAILED', `种子题 ${seed.id} 升级失败：${error instanceof Error ? error.message : String(error)}`)
          }
          continue
        }
        const duplicate = this.get<{ id: string }>('SELECT id FROM questions WHERE content_hash = ?', hash)
        if (duplicate) {
          throw new AppError('SEED_DUPLICATE', `种子题 ${seed.id} 与 ${duplicate.id} 内容重复`)
        }
        const subjectId = this.subjectId(input.subject)
        const chapterId = this.getOrCreateChapter(subjectId, input.chapter)
        const kpId = this.getOrCreateKnowledgePoint(chapterId, input.knowledgePoint)
        const now = this.now()
        this.run(
          `INSERT INTO questions(
             id, subject_id, chapter_id, knowledge_point_id, type, difficulty, stem, material,
             answer_json, answer_aliases_json, explanation_steps_json, common_mistakes_json,
             error_tags_json, correction_advice, source_type, source_title, source_url,
             source_locator, source_accessed_at, copyright_status, copyright_license,
             copyright_attribution, copyright_note, review_status, review_note, reviewed_by,
             reviewed_at, version, status, content_hash, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          seed.id,
          subjectId,
          chapterId,
          kpId,
          input.type,
          input.difficulty,
          input.stem,
          input.material,
          JSON.stringify(input.answer),
          JSON.stringify(input.answerAliases),
          JSON.stringify(input.explanationSteps),
          JSON.stringify(input.commonMistakes),
          JSON.stringify(input.errorTags),
          input.correctionAdvice,
          input.source.type,
          input.source.title,
          input.source.url,
          input.source.locator,
          input.source.accessedAt,
          input.copyright.status,
          input.copyright.license,
          input.copyright.attribution,
          input.copyright.note,
          seed.review.status,
          seed.review.note,
          seed.review.reviewedBy,
          seed.review.reviewedAt,
          input.version,
          'active',
          hash,
          now,
          now
        )
        input.options.forEach((option, index) => {
          this.run(
            'INSERT INTO question_options(question_id, option_key, content, sort_order) VALUES (?, ?, ?, ?)',
            seed.id,
            option.key,
            option.text,
            index + 1
          )
        })
        inserted += 1
      }
      // 清洗旧版题库：用户否决的“母题变式”/数学判断题从种子里剔除后，旧本机 DB 里同 ID 的
      // 种子题不能继续出现在练习/模拟卷里。归档而不是删除，保留历史作答；同时清掉收藏/错题/
      // 复习计划/存疑标记，并放弃包含这些题的进行中练习（下次进入会重新抽题）。
      const activeQuestionIds = new Set(bank.questions.map((question) => question.id))
      const removedIds = [...new Set(bank.removedQuestionIds ?? [])].filter((id) => !activeQuestionIds.has(id))
      const retiredExisting: string[] = []
      let retired = 0
      const removedAt = this.now()
      for (const id of removedIds) {
        const existing = this.get<{ id: string; origin: string; status: string }>(
          'SELECT id, origin, status FROM questions WHERE id = ?',
          id
        )
        if (!existing || existing.origin !== 'human') continue
        if (existing.status !== 'archived') {
          this.run("UPDATE questions SET status = 'archived', updated_at = ? WHERE id = ?", removedAt, id)
          retired += 1
        }
        retiredExisting.push(id)
      }
      for (let offset = 0; offset < retiredExisting.length; offset += 400) {
        const chunk = retiredExisting.slice(offset, offset + 400)
        const marks = chunk.map(() => '?').join(',')
        this.run(`DELETE FROM bookmarks WHERE question_id IN (${marks})`, ...chunk)
        this.run(`DELETE FROM question_flags WHERE question_id IN (${marks})`, ...chunk)
        this.run(`DELETE FROM review_schedules WHERE question_id IN (${marks})`, ...chunk)
        this.run(`DELETE FROM wrong_questions WHERE question_id IN (${marks})`, ...chunk)
        this.run(
          `UPDATE attempts SET status = 'abandoned', updated_at = ?
           WHERE status = 'active' AND id IN (SELECT attempt_id FROM attempt_items WHERE question_id IN (${marks}))`,
          removedAt,
          ...chunk
        )
      }
      this.setSetting('seed_bank_version', bank.bankVersion)
      return { inserted, updated, skipped, retired }
    })
  }

  private setSetting(key: string, value: string): void {
    this.run(
      `INSERT INTO app_settings(key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      key,
      value,
      this.now()
    )
  }

  private getSetting(key: string): string | null {
    const row = this.get<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', key)
    return row?.value ?? null
  }

  getSettingValue(key: string): string | null {
    return this.getSetting(key)
  }

  setSettingValue(key: string, value: string): void {
    this.setSetting(key, value)
  }

  /** 当前各科有 approved 题的章节（按科目/章节排序）。 */
  private activeChapterNames(): LearningProgress {
    const result: LearningProgress = { math: [], english: [], computer: [], chinese: [] }
    const rows = this.all<{ code: SubjectCode; chapter_name: string }>(
      `SELECT s.code AS code, c.name AS chapter_name
       FROM chapters c JOIN subjects s ON s.id = c.subject_id
       WHERE EXISTS (
         SELECT 1 FROM questions q
         WHERE q.chapter_id = c.id AND q.status = 'active' AND q.review_status = 'approved'
       )
       ORDER BY s.sort_order, c.sort_order, c.id`
    )
    for (const row of rows) result[row.code].push(row.chapter_name)
    const mathOrder = ['函数', '极限', '连续', '导数与微分', '积分学', '常微分方程', '空间解析几何与向量代数', '多元函数微积分', '无穷级数']
    result.math.sort((a, b) => {
      const ia = mathOrder.indexOf(a)
      const ib = mathOrder.indexOf(b)
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib)
    })
    return result
  }

  /**
   * 学习进度：每科勾选要学的章节。未保存过时默认本科目全部章节；
   * 旧版“函数、极限与连续”会迁移为拆分后的“函数/极限/连续”。
   */
  getLearningProgress(): LearningProgress {
    const active = this.activeChapterNames()
    let saved: Partial<Record<SubjectCode, unknown>> = {}
    const raw = this.getSetting('learning_progress')
    if (raw) {
      try {
        const parsed = JSON.parse(raw)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) saved = parsed
      } catch {
        saved = {}
      }
    }
    const result: LearningProgress = { math: [], english: [], computer: [], chinese: [] }
    for (const definition of SUBJECTS) {
      const all = active[definition.code]
      const value = saved[definition.code]
      if (!Array.isArray(value)) {
        result[definition.code] = [...all]
        continue
      }
      let picked = [...new Set(value.filter((item): item is string => typeof item === 'string'))]
      if (definition.code === 'math' && picked.includes('函数、极限与连续')) {
        picked = picked.filter((item) => item !== '函数、极限与连续')
        for (const split of ['函数', '极限', '连续']) if (all.includes(split)) picked.push(split)
      }
      result[definition.code] = all.filter((chapter) => picked.includes(chapter))
    }
    return result
  }

  saveLearningProgress(input: LearningProgress): LearningProgress {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError('VALIDATION_ERROR', '学习进度格式不合法')
    const active = this.activeChapterNames()
    const normalized: LearningProgress = { math: [], english: [], computer: [], chinese: [] }
    for (const definition of SUBJECTS) {
      const raw = (input as Partial<Record<SubjectCode, unknown>>)[definition.code]
      if (!Array.isArray(raw) || raw.some((item) => typeof item !== 'string')) {
        throw new AppError('VALIDATION_ERROR', `${definition.name}的学习进度章节格式不合法`)
      }
      const unknown = raw.find((item) => !active[definition.code].includes(item as string))
      if (unknown !== undefined) throw new AppError('VALIDATION_ERROR', `章节不存在或暂无已审核题：${String(unknown)}`)
      normalized[definition.code] = active[definition.code].filter((chapter) => raw.includes(chapter))
    }
    if (!Object.values(normalized).some((chapters) => chapters.length > 0)) {
      throw new AppError('VALIDATION_ERROR', '至少要在某一科勾选一个学习章节')
    }
    this.tx(() => {
      this.setSetting('learning_progress', JSON.stringify(normalized))
      // 正在进行的章节练习如果已被移出学习进度，置为放弃；保留历史作答，下次进入重新开始。
      const activeAttempts = this.all<{ id: string; subject_code: SubjectCode | null; chapter_name: string | null }>(
        `SELECT a.id, s.code AS subject_code, c.name AS chapter_name
         FROM attempts a
         LEFT JOIN subjects s ON s.id = a.subject_id
         LEFT JOIN chapters c ON c.id = a.chapter_id
         WHERE a.status = 'active' AND a.mode = 'chapter'`
      )
      for (const attempt of activeAttempts) {
        if (!attempt.subject_code || !attempt.chapter_name) continue
        if (!normalized[attempt.subject_code].includes(attempt.chapter_name)) {
          this.run("UPDATE attempts SET status = 'abandoned', updated_at = ? WHERE id = ?", this.now(), attempt.id)
        }
      }
    })
    return normalized
  }

  getOverview(): AppOverview {
    const chapterRows = this.all<{
      subject_code: SubjectCode
      chapter_name: string
      count: number
    }>(
      `SELECT s.code AS subject_code, c.name AS chapter_name, COUNT(*) AS count
       FROM questions q
       JOIN subjects s ON s.id = q.subject_id
       JOIN chapters c ON c.id = q.chapter_id
       WHERE q.status = 'active' AND q.review_status = 'approved'
       GROUP BY s.code, c.id
       ORDER BY s.sort_order, c.sort_order`
    )
    const subjects = SUBJECTS.map((definition) => {
      const chapters = chapterRows
        .filter((row) => row.subject_code === definition.code)
        .map((row) => ({ name: row.chapter_name, count: numeric(row.count) }))
      if (definition.code === 'math') {
        const order = ['函数', '极限', '连续', '导数与微分', '积分学', '常微分方程', '空间解析几何与向量代数', '多元函数微积分', '无穷级数']
        chapters.sort((a, b) => {
          const ia = order.indexOf(a.name)
          const ib = order.indexOf(b.name)
          return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib)
        })
      }
      return {
        code: definition.code,
        name: definition.name,
        shortName: definition.shortName,
        questionCount: chapters.reduce((sum, chapter) => sum + chapter.count, 0),
        chapterCount: chapters.length,
        chapters
      }
    })
    const totalAll = this.get<{ count: number }>("SELECT COUNT(*) AS count FROM questions WHERE status <> 'archived'")?.count ?? 0
    return {
      subjects,
      learningProgress: this.getLearningProgress(),
      totalApproved: subjects.reduce((sum, subject) => sum + subject.questionCount, 0),
      totalAll: numeric(totalAll),
      wrongCount: numeric(
        this.get<{ count: number }>('SELECT COUNT(*) AS count FROM wrong_questions WHERE resolved_at IS NULL')
          ?.count ?? 0
      ),
      favoriteCount: numeric(this.get<{ count: number }>('SELECT COUNT(*) AS count FROM bookmarks')?.count ?? 0),
      draftCount: numeric(
        this.get<{ count: number }>(
          "SELECT COUNT(*) AS count FROM questions WHERE review_status = 'draft'"
        )?.count ?? 0
      ),
      pendingCount: numeric(
        this.get<{ count: number }>(
          "SELECT COUNT(*) AS count FROM questions WHERE review_status = 'pending'"
        )?.count ?? 0
      ),
      reviewDueCount: numeric(
        this.get<{ count: number }>(
          `SELECT COUNT(*) AS count FROM review_schedules r
           JOIN questions q ON q.id = r.question_id
           WHERE r.due_at <= ? AND q.status = 'active' AND q.review_status = 'approved'`,
          this.now()
        )?.count ?? 0
      ),
      flaggedCount: numeric(
        this.get<{ count: number }>('SELECT COUNT(*) AS count FROM question_flags')?.count ?? 0
      ),
      bankVersion: this.getSetting('seed_bank_version') ?? '1.1.0',
      scopeNote: DATA_SCOPE_NOTE
    }
  }

  private attemptRow(attemptId: string): AttemptRow {
    const row = this.get<AttemptRow>(
      `SELECT a.id, a.mode, a.fingerprint, a.title, s.code AS subject_code,
              c.name AS chapter_name, a.status, a.elapsed_ms, a.created_at, a.updated_at, a.completed_at
       FROM attempts a
       LEFT JOIN subjects s ON s.id = a.subject_id
       LEFT JOIN chapters c ON c.id = a.chapter_id
       WHERE a.id = ?`,
      attemptId
    )
    if (!row) throw new AppError('ATTEMPT_NOT_FOUND', '练习记录不存在')
    return row
  }

  private attemptItemRow(itemId: string): AttemptItemRow {
    const row = this.get<AttemptItemRow>(
      `SELECT i.id, i.attempt_id, i.question_id, i.position, i.answer_json, i.is_correct,
              i.submitted_at, i.duration_ms, i.created_at, i.updated_at,
              b.scene_json, b.revision, b.locked_at
       FROM attempt_items i
       JOIN board_documents b ON b.attempt_item_id = i.id
       WHERE i.id = ?`,
      itemId
    )
    if (!row) throw new AppError('ATTEMPT_ITEM_NOT_FOUND', '题目记录不存在')
    return row
  }

  private mapAttemptItem(row: AttemptItemRow): AttemptItemRecord {
    const board = parseJson<BoardDocument>(row.scene_json, emptyBoard(), '画板')
    return {
      id: row.id,
      attemptId: row.attempt_id,
      questionId: row.question_id,
      position: numeric(row.position),
      answer: parseJson<AnswerValue>(row.answer_json, null, '作答'),
      isCorrect: row.is_correct === null ? null : Boolean(row.is_correct),
      submittedAt: row.submitted_at,
      durationMs: numeric(row.duration_ms),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      board,
      boardRevision: numeric(row.revision),
      boardLockedAt: row.locked_at
    }
  }

  private buildAttempt(attemptId: string): PracticePayload {
    const attemptRow = this.attemptRow(attemptId)
    const itemRows = this.all<AttemptItemRow>(
      `SELECT i.id, i.attempt_id, i.question_id, i.position, i.answer_json, i.is_correct,
              i.submitted_at, i.duration_ms, i.created_at, i.updated_at,
              b.scene_json, b.revision, b.locked_at
       FROM attempt_items i
       JOIN board_documents b ON b.attempt_item_id = i.id
       WHERE i.attempt_id = ? ORDER BY i.position`,
      attemptId
    )
    const items = itemRows.map((row) => this.mapAttemptItem(row))
    const questionIds = itemRows.map((row) => row.question_id)
    const placeholders = questionIds.map(() => '?').join(',')
    const questionRows =
      questionIds.length > 0
        ? this.all<QuestionRow>(`${QUESTION_SELECT} WHERE q.id IN (${placeholders})`, ...questionIds)
        : []
    const loadedQuestions = this.attachOptions(questionRows.map((row) => this.questionFromRow(row)))
    const questionMap = new Map(loadedQuestions.map((question) => [question.id, question]))
    const questions = itemRows.map((row) => {
      const question = questionMap.get(row.question_id)
      if (!question) throw new AppError('DATA_CORRUPT', '练习引用的题目不存在')
      return question
    })
    const attempt: AttemptRecord = {
      id: attemptRow.id,
      mode: attemptRow.mode,
      title: attemptRow.title,
      subject: attemptRow.subject_code,
      chapter: attemptRow.chapter_name,
      status: attemptRow.status,
      elapsedMs: numeric(attemptRow.elapsed_ms),
      createdAt: attemptRow.created_at,
      updatedAt: attemptRow.updated_at,
      completedAt: attemptRow.completed_at,
      items
    }
    const exam = this.getExamSession(attemptId)
    const payload: PracticePayload = {
      attempt,
      questions: itemRows.map((row) => questionMap.get(row.question_id) as QuestionRecord)
    }
    if (exam) payload.exam = exam
    return payload
  }

  getLatestActiveAttempt(): PracticePayload | null {
    const row = this.get<{ id: string }>(
      "SELECT id FROM attempts WHERE status = 'active' ORDER BY updated_at DESC, created_at DESC LIMIT 1"
    )
    return row ? this.buildAttempt(row.id) : null
  }

  private archiveActive(fingerprint: string): void {
    this.run(
      "UPDATE attempts SET status = 'abandoned', updated_at = ? WHERE fingerprint = ? AND status = 'active'",
      this.now(),
      fingerprint
    )
  }

  private createAttempt(
    mode: AttemptMode,
    fingerprint: string,
    title: string,
    subjectId: number | null,
    chapterId: number | null,
    questionIds: string[]
  ): string {
    const attemptId = randomUUID()
    const now = this.now()
    this.run(
      `INSERT INTO attempts(id, mode, fingerprint, title, subject_id, chapter_id, status, elapsed_ms, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', 0, ?, ?)`,
      attemptId,
      mode,
      fingerprint,
      title,
      subjectId,
      chapterId,
      now,
      now
    )
    const empty = JSON.stringify(emptyBoard('grid'))
    questionIds.forEach((questionId, index) => {
      const itemId = randomUUID()
      this.run(
        `INSERT INTO attempt_items(id, attempt_id, question_id, position, answer_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, NULL, ?, ?)`,
        itemId,
        attemptId,
        questionId,
        index + 1,
        now,
        now
      )
      this.run(
        `INSERT INTO board_documents(attempt_item_id, schema_version, scene_json, revision, created_at, updated_at)
         VALUES (?, 1, ?, 0, ?, ?)`,
        itemId,
        empty,
        now,
        now
      )
    })
    return attemptId
  }

  startChapterAttempt(subject: SubjectCode, chapter: string, restart: boolean): PracticePayload {
    if (!SUBJECT_MAP[subject]) throw new AppError('SUBJECT_NOT_FOUND', '科目不存在')
    const subjectId = this.subjectId(subject)
    const chapterRow = this.get<{ id: number }>(
      'SELECT id FROM chapters WHERE subject_id = ? AND name = ?',
      subjectId,
      chapter
    )
    if (!chapterRow) throw new AppError('CHAPTER_NOT_FOUND', '章节不存在')
    const chapterId = numeric(chapterRow.id)
    const activeForSubject = this.activeChapterNames()[subject]
    if (activeForSubject.includes(chapter) && !this.getLearningProgress()[subject].includes(chapter)) {
      throw new AppError('CHAPTER_NOT_IN_PROGRESS', '该章节不在当前学习进度中，请到“设置 → 学习进度”勾选后再练习')
    }
    const fingerprint = `chapter:${subject}:${chapter}`
    return this.tx(() => {
      if (restart) {
        this.archiveActive(fingerprint)
      } else {
        const active = this.get<{ id: string }>(
          "SELECT id FROM attempts WHERE fingerprint = ? AND status = 'active' ORDER BY updated_at DESC LIMIT 1",
          fingerprint
        )
        if (active) return this.buildAttempt(active.id)
      }
      const pool = this.all<{ id: string }>(
        `SELECT q.id FROM questions q
         WHERE q.subject_id = ? AND q.chapter_id = ? AND q.status = 'active' AND q.review_status = 'approved'
         ORDER BY q.id`,
        subjectId,
        chapterId
      ).map((row) => row.id)
      const ids = this.shuffledAttemptIds(fingerprint, pool)
      if (ids.length === 0) throw new AppError('NO_QUESTIONS', '该章节暂无已审核入库的题目')
      const attemptId = this.createAttempt(
        'chapter',
        fingerprint,
        `${SUBJECT_MAP[subject].name} · ${chapter}`,
        subjectId,
        chapterId,
        ids
      )
      return this.buildAttempt(attemptId)
    })
  }

  startPoolAttempt(mode: 'wrong' | 'favorite', restart: boolean): PracticePayload {
    const fingerprint = `${mode}:all`
    return this.tx(() => {
      if (restart) {
        this.archiveActive(fingerprint)
      } else {
        const active = this.get<{ id: string }>(
          "SELECT id FROM attempts WHERE fingerprint = ? AND status = 'active' ORDER BY updated_at DESC LIMIT 1",
          fingerprint
        )
        if (active) return this.buildAttempt(active.id)
      }
      const pool =
        mode === 'wrong'
          ? this.all<{ id: string }>(
              `SELECT w.question_id AS id FROM wrong_questions w
               JOIN questions q ON q.id = w.question_id
               WHERE w.resolved_at IS NULL AND q.status = 'active' AND q.review_status = 'approved'
               ORDER BY w.last_wrong_at DESC`
            ).map((row) => row.id)
          : this.all<{ id: string }>(
              `SELECT b.question_id AS id FROM bookmarks b
               JOIN questions q ON q.id = b.question_id
               WHERE q.status = 'active' AND q.review_status = 'approved'
               ORDER BY b.created_at DESC`
            ).map((row) => row.id)
      const ids = this.shuffledAttemptIds(fingerprint, pool)
      if (ids.length === 0) {
        throw new AppError('NO_QUESTIONS', mode === 'wrong' ? '错题本为空，暂无可重练题目' : '收藏夹为空，请先收藏题目')
      }
      const attemptId = this.createAttempt(
        mode,
        fingerprint,
        mode === 'wrong' ? '错题重练 · 当前错题本' : '收藏练习 · 我的收藏',
        null,
        null,
        ids
      )
      return this.buildAttempt(attemptId)
    })
  }

  saveAnswerDraft(itemId: string, answer: AnswerValue | null): AttemptItemRecord {
    const row = this.attemptItemRow(itemId)
    if (row.submitted_at) throw new AppError('ALREADY_SUBMITTED', '本题已提交，不能再修改作答')
    if (this.attemptRow(row.attempt_id).status !== 'active') {
      throw new AppError('ATTEMPT_NOT_ACTIVE', '本次练习或考试已结束，不能再修改作答')
    }
    const question = this.getQuestion(row.question_id)
    if (!question) throw new AppError('DATA_CORRUPT', '题目不存在')
    if (answer !== null) {
      const error = answerShapeError(question, answer)
      if (error) throw new AppError('INVALID_ANSWER', error)
    }
    const storedAnswer = canonicalAttemptAnswer(answer)
    const now = this.now()
    this.tx(() => {
      this.run(
        'UPDATE attempt_items SET answer_json = ?, updated_at = ? WHERE id = ?',
        storedAnswer === null ? null : JSON.stringify(storedAnswer),
        now,
        itemId
      )
      this.run('UPDATE attempts SET updated_at = ? WHERE id = ?', now, row.attempt_id)
    })
    return this.mapAttemptItem(this.attemptItemRow(itemId))
  }

  submitAnswer(itemId: string, answer: AnswerValue | null): SubmitResult {
    return this.tx(() => {
      const row = this.attemptItemRow(itemId)
      if (row.submitted_at) throw new AppError('ALREADY_SUBMITTED', '本题已提交，请勿重复提交')
      if (this.attemptRow(row.attempt_id).status !== 'active') {
        throw new AppError('ATTEMPT_NOT_ACTIVE', '本次练习或考试已结束，不能再提交作答')
      }
      const question = this.getQuestion(row.question_id)
      if (!question) throw new AppError('DATA_CORRUPT', '题目不存在')
      if (answer === null) throw new AppError('EMPTY_ANSWER', '请先作答再提交')
      const shapeError = answerShapeError(question, answer)
      if (shapeError) throw new AppError('INVALID_ANSWER', shapeError)
      const storedAnswer = canonicalAttemptAnswer(answer) as AnswerValue
      const isCorrect = gradeAnswer(question, storedAnswer)
      const now = this.now()
      this.run(
        `UPDATE attempt_items
         SET answer_json = ?, is_correct = ?, submitted_at = ?, updated_at = ?
         WHERE id = ?`,
        JSON.stringify(storedAnswer),
        isCorrect ? 1 : 0,
        now,
        now,
        itemId
      )
      const lockResult = this.run(
        'UPDATE board_documents SET locked_at = COALESCE(locked_at, ?), updated_at = ? WHERE attempt_item_id = ?',
        now,
        now,
        itemId
      )
      if (lockResult.changes !== 1) throw new AppError('DATA_CORRUPT', '画板文档缺失，无法提交')
      this.run('UPDATE attempts SET updated_at = ? WHERE id = ?', now, row.attempt_id)
      let wrongCount: number | null = null
      if (!isCorrect) {
        this.run(
          `INSERT INTO wrong_questions(
             question_id, wrong_count, first_wrong_at, last_wrong_at,
             last_wrong_attempt_item_id, last_wrong_answer_json, resolved_at, created_at, updated_at
           ) VALUES (?, 1, ?, ?, ?, ?, NULL, ?, ?)
           ON CONFLICT(question_id) DO UPDATE SET
             wrong_count = wrong_questions.wrong_count + 1,
             last_wrong_at = excluded.last_wrong_at,
             last_wrong_attempt_item_id = excluded.last_wrong_attempt_item_id,
             last_wrong_answer_json = excluded.last_wrong_answer_json,
             resolved_at = NULL,
             updated_at = excluded.updated_at`,
          question.id,
          now,
          now,
          itemId,
          JSON.stringify(storedAnswer),
          now,
          now
        )
        wrongCount = numeric(
          this.get<{ wrong_count: number }>(
            'SELECT wrong_count FROM wrong_questions WHERE question_id = ?',
            question.id
          )?.wrong_count ?? 1
        )
      }
      this.updateReviewSchedule(question.id, isCorrect, now)
      return { item: this.mapAttemptItem(this.attemptItemRow(itemId)), isCorrect, wrongCount }
    })
  }

  private addDaysIso(iso: string, days: number): string {
    return new Date(new Date(iso).getTime() + days * 86400000).toISOString()
  }

  private updateReviewSchedule(questionId: string, isCorrect: boolean, now: string): void {
    if (!isCorrect) {
      const existing = this.get<{ ease: number }>('SELECT ease FROM review_schedules WHERE question_id = ?', questionId)
      const ease = Math.max(1.3, Math.min(3.2, numeric(existing?.ease ?? 2.5) - 0.2))
      this.run(
        `INSERT INTO review_schedules(
           question_id, interval_days, step_index, ease, due_at, last_reviewed_at, last_result, created_at, updated_at
         ) VALUES (?, 1, 0, ?, ?, ?, 'wrong', ?, ?)
         ON CONFLICT(question_id) DO UPDATE SET
           interval_days = 1, step_index = 0, ease = excluded.ease, due_at = excluded.due_at,
           last_reviewed_at = excluded.last_reviewed_at, last_result = 'wrong', updated_at = excluded.updated_at`,
        questionId,
        ease,
        this.addDaysIso(now, 1),
        now,
        now,
        now
      )
      return
    }
    const schedule = this.get<{ interval_days: number; step_index: number; ease: number }>(
      'SELECT interval_days, step_index, ease FROM review_schedules WHERE question_id = ?',
      questionId
    )
    if (!schedule) return
    const steps = [1, 2, 4, 7, 15, 30]
    const nextStep = Math.min(numeric(schedule.step_index) + 1, steps.length - 1)
    const intervalDays = steps[nextStep]
    const ease = Math.min(3.2, numeric(schedule.ease) + 0.1)
    this.run(
      `UPDATE review_schedules SET interval_days = ?, step_index = ?, ease = ?, due_at = ?,
       last_reviewed_at = ?, last_result = 'correct', updated_at = ? WHERE question_id = ?`,
      intervalDays,
      nextStep,
      ease,
      this.addDaysIso(now, intervalDays),
      now,
      now,
      questionId
    )
  }

  getReviewSummary(): ReviewSummary {
    const now = this.now()
    const rows = this.all<{
      question_id: string
      interval_days: number
      step_index: number
      ease: number
      due_at: string
      last_reviewed_at: string | null
      last_result: 'correct' | 'wrong' | null
    }>('SELECT * FROM review_schedules ORDER BY due_at ASC LIMIT 200')
    const items: ReviewScheduleItem[] = []
    for (const row of rows) {
      const question = this.getQuestion(row.question_id)
      if (!question || question.review.status !== 'approved' || question.status !== 'active') continue
      items.push({
        question,
        dueAt: row.due_at,
        intervalDays: numeric(row.interval_days),
        stepIndex: numeric(row.step_index),
        ease: numeric(row.ease),
        lastReviewedAt: row.last_reviewed_at,
        lastResult: row.last_result
      })
    }
    const due = items.filter((item) => item.dueAt <= now)
    return {
      dueCount: due.length,
      totalCount: items.length,
      nextDueAt: items.find((item) => item.dueAt > now)?.dueAt ?? null,
      items
    }
  }

  startReviewAttempt(restart: boolean): PracticePayload {
    const fingerprint = 'review:due'
    return this.tx(() => {
      if (restart) this.archiveActive(fingerprint)
      else {
        const active = this.get<{ id: string }>(
          "SELECT id FROM attempts WHERE fingerprint = ? AND status = 'active' ORDER BY updated_at DESC LIMIT 1",
          fingerprint
        )
        if (active) {
          const payload = this.buildAttempt(active.id)
          if (payload.attempt.items.some((item) => item.submittedAt === null)) return payload
          this.archiveActive(fingerprint)
        }
      }
      const now = this.now()
      const pool = this.all<{ id: string }>(
        `SELECT r.question_id AS id FROM review_schedules r
         JOIN questions q ON q.id = r.question_id
         WHERE r.due_at <= ? AND q.status = 'active' AND q.review_status = 'approved'
         ORDER BY r.due_at ASC LIMIT 80`,
        now
      ).map((row) => row.id)
      const ids = this.shuffledAttemptIds(fingerprint, pool)
      if (ids.length === 0) {
        throw new AppError('NO_REVIEW_DUE', '现在没有到期的间隔复习题；答错题会自动进入次日复习队列')
      }
      const attemptId = this.createAttempt('wrong', fingerprint, '间隔复习 · 今日到期', null, null, ids)
      return this.buildAttempt(attemptId)
    })
  }

  private examSessionRow(attemptId: string): {
    id: string
    attempt_id: string
    kind: ExamKind
    title: string
    subject_code: SubjectCode | null
    difficulty: number | null
    duration_minutes: number
    started_at: string
    deadline_at: string
    finished_at: string | null
    auto_submitted: number
    config_json: string
    created_at: string
  } | undefined {
    return this.get(
      'SELECT * FROM exam_sessions WHERE attempt_id = ?',
      attemptId
    )
  }

  private mapExamSession(row: NonNullable<ReturnType<StudyRepository['examSessionRow']>>): ExamSessionInfo {
    return {
      id: row.id,
      attemptId: row.attempt_id,
      kind: row.kind,
      title: row.title,
      subject: row.subject_code,
      durationMinutes: numeric(row.duration_minutes),
      startedAt: row.started_at,
      deadlineAt: row.deadline_at,
      finishedAt: row.finished_at,
      autoSubmitted: Boolean(row.auto_submitted)
    }
  }

  private getExamSession(attemptId: string): ExamSessionInfo | null {
    const row = this.examSessionRow(attemptId)
    return row ? this.mapExamSession(row) : null
  }

  private shuffle<T>(values: T[]): T[] {
    const copy = [...values]
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1))
      ;[copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]]
    }
    return copy
  }

  /** 每次新建练习都打乱题目顺序；同一指纹避免连续两次第一题相同（仅记录上一轮首题）。 */
  private shuffledAttemptIds(fingerprint: string, ids: string[]): string[] {
    if (process.env.ZSB_DISABLE_SHUFFLE === '1') return [...ids]
    const shuffled = this.shuffle(ids)
    const key = `practice_first:${fingerprint}`
    const previousFirst = this.getSetting(key)
    if (shuffled.length > 1 && previousFirst && shuffled[0] === previousFirst) {
      ;[shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]]
    }
    if (shuffled.length > 0) this.setSetting(key, shuffled[0])
    return shuffled
  }

  startExamAttempt(request: ExamStartRequest): PracticePayload {
    if (!['mock', 'smart', 'timed'].includes(request.kind)) {
      throw new AppError('VALIDATION_ERROR', '考试类型不合法')
    }
    if (!Number.isInteger(request.questionCount) || request.questionCount < 1 || request.questionCount > 200) {
      throw new AppError('VALIDATION_ERROR', '题目数量须为 1–200 的整数')
    }
    if (!Number.isInteger(request.durationMinutes) || request.durationMinutes < 1 || request.durationMinutes > 600) {
      throw new AppError('VALIDATION_ERROR', '限时须为 1–600 分钟')
    }
    if (request.subject && !SUBJECT_MAP[request.subject]) throw new AppError('SUBJECT_NOT_FOUND', '科目不存在')
    if (request.difficulty !== null && request.difficulty !== undefined) {
      if (!Number.isInteger(request.difficulty) || request.difficulty < 1 || request.difficulty > 5) {
        throw new AppError('VALIDATION_ERROR', '难度须为 1–5 的整数')
      }
    }
    const params: SqlValue[] = []
    let sql = `SELECT q.id, s.code AS subject_code, c.name AS chapter_name, q.difficulty,
                      COALESCE(w.wrong_count, 0) AS wrong_count
               FROM questions q
               JOIN subjects s ON s.id = q.subject_id
               JOIN chapters c ON c.id = q.chapter_id
               LEFT JOIN wrong_questions w ON w.question_id = q.id
               WHERE q.status = 'active' AND q.review_status = 'approved'`
    if (request.subject) {
      sql += ' AND s.code = ?'
      params.push(request.subject)
    }
    if (request.difficulty !== null && request.difficulty !== undefined) {
      sql += ' AND q.difficulty = ?'
      params.push(request.difficulty)
    }
    const fetchedRows = this.all<{
      id: string
      subject_code: SubjectCode
      chapter_name: string
      difficulty: number
      wrong_count: number
    }>(sql, ...params)
    const progress = this.getLearningProgress()
    const rows = fetchedRows.filter((row) => progress[row.subject_code]?.includes(row.chapter_name))
    if (rows.length < request.questionCount) {
      throw new AppError(
        'EXAM_NOT_ENOUGH_QUESTIONS',
        `当前学习进度与筛选条件下只有 ${rows.length} 道已审核题，无法组成 ${request.questionCount} 题的试卷`
      )
    }
    const byChapter = new Map<string, typeof rows>()
    for (const row of rows) {
      const key = `${row.subject_code}|${row.chapter_name}`
      const group = byChapter.get(key)
      if (group) group.push(row)
      else byChapter.set(key, [row])
    }
    const groups = [...byChapter.values()].map((group) => {
      const ordered =
        request.kind === 'smart'
          ? [...group].sort((a, b) => numeric(b.wrong_count) - numeric(a.wrong_count) || Math.random() - 0.5)
          : this.shuffle(group)
      return ordered
    })
    const sumWrong = (group: typeof groups[number]): number =>
      group.reduce((sum, row) => sum + numeric(row.wrong_count), 0)
    groups.sort((a, b) =>
      request.kind === 'smart' ? sumWrong(b) - sumWrong(a) : Math.random() - 0.5
    )
    const selectedIds: string[] = []
    for (let cursor = 0; selectedIds.length < request.questionCount; cursor += 1) {
      let added = false
      for (const group of groups) {
        if (cursor < group.length && selectedIds.length < request.questionCount) {
          selectedIds.push(group[cursor].id)
          added = true
        }
      }
      if (!added) break
    }
    const examId = `exam-${randomUUID()}`
    const startedAt = this.now()
    const subjectName = request.subject ? SUBJECT_MAP[request.subject].name : '四科综合'
    const prefix = request.kind === 'mock' ? '原创模拟卷' : request.kind === 'smart' ? '智能组卷' : '限时训练'
    const title = request.title?.trim().slice(0, 120) || `${prefix} · ${subjectName} · ${request.questionCount} 题`
    const durationMinutes = request.durationMinutes
    const deadlineAt = new Date(new Date(startedAt).getTime() + durationMinutes * 60000).toISOString()
    return this.tx(() => {
      const attemptId = this.createAttempt(
        'chapter',
        `exam:${examId}`,
        title,
        request.subject ? this.subjectId(request.subject) : null,
        null,
        selectedIds
      )
      this.run(
        `INSERT INTO exam_sessions(
           id, attempt_id, kind, title, subject_code, difficulty, duration_minutes,
           started_at, deadline_at, finished_at, auto_submitted, config_json, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?)`,
        examId,
        attemptId,
        request.kind,
        title,
        request.subject ?? null,
        request.difficulty ?? null,
        durationMinutes,
        startedAt,
        deadlineAt,
        JSON.stringify({ questionCount: request.questionCount, difficulty: request.difficulty ?? null, subject: request.subject ?? null }),
        startedAt
      )
      return this.buildAttempt(attemptId)
    })
  }

  private examResultFor(attemptId: string): ExamResult {
    const exam = this.examSessionRow(attemptId)
    if (!exam) throw new AppError('EXAM_NOT_FOUND', '考试记录不存在')
    const rows = this.all<{
      subject_code: SubjectCode
      subject_name: string
      submitted_at: string | null
      is_correct: number | null
      type: string
      expected_answer_json: string
      given_answer_json: string | null
    }>(
      `SELECT s.code AS subject_code, s.name AS subject_name, i.submitted_at, i.is_correct,
              q.type, q.answer_json AS expected_answer_json, i.answer_json AS given_answer_json
       FROM attempt_items i
       JOIN questions q ON q.id = i.question_id
       JOIN subjects s ON s.id = q.subject_id
       WHERE i.attempt_id = ? ORDER BY i.position`,
      attemptId
    )
    const total = rows.length
    const answered = rows.filter((row) => row.submitted_at !== null).length
    const correct = rows.filter((row) => row.is_correct === 1).length
    const isPartial = (row: (typeof rows)[number]): boolean =>
      row.is_correct !== 1 &&
      isPartialMultipleChoice(
        parseJson<AnswerValue>(row.given_answer_json, null, '作答'),
        parseJson<AnswerValue>(row.expected_answer_json, null, '标准答案')
      )
    const partial = rows.filter(isPartial).length
    const bySubjectMap = new Map<SubjectCode, { name: string; total: number; answered: number; correct: number; partial: number }>()
    for (const row of rows) {
      const entry = bySubjectMap.get(row.subject_code) ?? { name: row.subject_name, total: 0, answered: 0, correct: 0, partial: 0 }
      entry.total += 1
      if (row.submitted_at !== null) entry.answered += 1
      if (row.is_correct === 1) entry.correct += 1
      if (isPartial(row)) entry.partial += 1
      bySubjectMap.set(row.subject_code, entry)
    }
    const attempt = this.attemptRow(attemptId)
    const round = (value: number): number => Math.round(value * 10) / 10
    const fullPer = total > 0 ? 100 / total : 0
    const partialCredit = Math.min(1, fullPer)
    const earned = correct * fullPer + partial * partialCredit
    const bySubject: ExamSubjectResult[] = [...bySubjectMap.entries()].map(([subject, entry]) => ({
      subject,
      name: entry.name,
      total: entry.total,
      answered: entry.answered,
      correct: entry.correct,
      partial: entry.partial
    }))
    return {
      attemptId,
      examId: exam.id,
      kind: exam.kind,
      title: exam.title,
      total,
      answered,
      correct,
      partial,
      score: total > 0 ? round(earned) : 0,
      accuracy: answered > 0 ? round((correct / answered) * 100) : 0,
      durationMs: numeric(attempt.elapsed_ms),
      finishedAt: exam.finished_at ?? this.now(),
      autoSubmitted: Boolean(exam.auto_submitted),
      unanswered: total - answered,
      bySubject
    }
  }

  finishExamAttempt(attemptId: string, autoSubmitted = false): ExamResult {
    const exam = this.examSessionRow(attemptId)
    if (!exam) throw new AppError('EXAM_NOT_FOUND', '考试记录不存在')
    if (!exam.finished_at) {
      const now = this.now()
      this.tx(() => {
        this.run(
          'UPDATE exam_sessions SET finished_at = ?, auto_submitted = ? WHERE attempt_id = ?',
          now,
          autoSubmitted ? 1 : 0,
          attemptId
        )
        this.run(
          "UPDATE attempts SET status = 'completed', completed_at = ?, updated_at = ? WHERE id = ? AND status = 'active'",
          now,
          now,
          attemptId
        )
        this.run('UPDATE attempts SET updated_at = ? WHERE id = ?', now, attemptId)
      })
    }
    return this.examResultFor(attemptId)
  }

  getStudyStats(): StudyStats {
    const total = this.get<{ answered: number; correct: number }>(
      `SELECT COUNT(*) AS answered, COALESCE(SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END), 0) AS correct
       FROM attempt_items WHERE submitted_at IS NOT NULL`
    ) ?? { answered: 0, correct: 0 }
    const subjectRows = this.all<{ code: SubjectCode; name: string; answered: number; correct: number }>(
      `SELECT s.code, s.name,
              COUNT(i.id) AS answered,
              COALESCE(SUM(CASE WHEN i.is_correct = 1 THEN 1 ELSE 0 END), 0) AS correct
       FROM subjects s
       LEFT JOIN questions q ON q.subject_id = s.id
       LEFT JOIN attempt_items i ON i.question_id = q.id AND i.submitted_at IS NOT NULL
       GROUP BY s.id ORDER BY s.sort_order`
    )
    const subjects: SubjectStudyStat[] = subjectRows.map((row) => ({
      code: row.code,
      name: row.name,
      answered: numeric(row.answered),
      correct: numeric(row.correct),
      accuracy: numeric(row.answered) > 0 ? Math.round((numeric(row.correct) / numeric(row.answered)) * 1000) / 10 : 0
    }))
    const dailyRows = this.all<{ day: string; answered: number; correct: number }>(
      `SELECT substr(submitted_at, 1, 10) AS day, COUNT(*) AS answered,
              COALESCE(SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END), 0) AS correct
       FROM attempt_items WHERE submitted_at IS NOT NULL
       GROUP BY substr(submitted_at, 1, 10)`
    )
    const dailyMap = new Map(dailyRows.map((row) => [row.day, row]))
    const daily: DailyStudyStat[] = []
    for (let offset = 13; offset >= 0; offset -= 1) {
      const day = new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10)
      const row = dailyMap.get(day)
      daily.push({ date: day, answered: numeric(row?.answered ?? 0), correct: numeric(row?.correct ?? 0) })
    }
    const examRows = this.all<{ attempt_id: string; finished_at: string; auto_submitted: number }>(
      'SELECT attempt_id, finished_at, auto_submitted FROM exam_sessions WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 10'
    )
    const recentExams: ExamHistoryItem[] = examRows.map((row) => {
      const result = this.examResultFor(row.attempt_id)
      return {
        attemptId: result.attemptId,
        title: result.title,
        kind: result.kind,
        finishedAt: row.finished_at,
        total: result.total,
        answered: result.answered,
        correct: result.correct,
        score: result.score,
        autoSubmitted: Boolean(row.auto_submitted)
      }
    })
    const reviewDueCount = this.getReviewSummary().dueCount
    return {
      totalAnswered: numeric(total.answered),
      totalCorrect: numeric(total.correct),
      accuracy: numeric(total.answered) > 0 ? Math.round((numeric(total.correct) / numeric(total.answered)) * 1000) / 10 : 0,
      examsCompleted: examRows.length,
      reviewDueCount,
      subjects,
      daily,
      recentExams,
      generatedAt: this.now()
    }
  }

  /**
   * 导出手机版可恢复的 JSON 学习快照（SQLite → 手机 JSON，单程迁移）。
   * 只含手机也有记录的基础学习数据：错题、收藏、统计、复习、近期考试历史。
   * 不含 API Key、单词进度、AI 批改/试卷、自定义题与画板；手机端恢复后会以本快照覆盖上述基础字段。
   */
  getMobileSnapshotJson(): string {
    const stats = this.getStudyStats()
    const wrongRows = this.all<{ question_id: string }>(
      'SELECT question_id FROM wrong_questions WHERE resolved_at IS NULL ORDER BY created_at'
    )
    const bookmarkRows = this.all<{ question_id: string }>(
      'SELECT question_id FROM bookmarks ORDER BY created_at'
    )
    const reviewRows = this.all<{
      question_id: string
      interval_days: number
      step_index: number
      due_at: string
    }>('SELECT question_id, interval_days, step_index, due_at FROM review_schedules')
    const subjectStats: Record<string, { answered: number; correct: number }> = {}
    for (const subject of SUBJECTS) {
      const stat = stats.subjects.find((item) => item.code === subject.code)
      subjectStats[subject.code] = { answered: stat?.answered ?? 0, correct: stat?.correct ?? 0 }
    }
    const review: Record<string, { level: number; interval: number; dueAt: number }> = {}
    for (const row of reviewRows) {
      review[row.question_id] = {
        level: Math.min(4, Math.max(0, numeric(row.step_index))),
        interval: Math.max(1, numeric(row.interval_days)),
        dueAt: Date.parse(row.due_at) || Date.now()
      }
    }
    const daily: Record<string, { answered: number; correct: number }> = {}
    for (const day of stats.daily) daily[day.date] = { answered: day.answered, correct: day.correct }
    const examHistory = stats.recentExams.map((exam) => ({
      id: `desktop-${exam.attemptId}`,
      at: exam.finishedAt ?? this.now(),
      title: exam.title,
      subject: '',
      total: exam.total,
      answered: exam.answered,
      correct: exam.correct,
      score: exam.score,
      elapsedSeconds: 0,
      auto: exam.autoSubmitted,
      kind: 'desktop'
    }))
    const snapshot = {
      app: 'zhisheng-mobile',
      version: 1,
      exportedAt: this.now(),
      source: { platform: 'desktop-sqlite', schemaVersion: this.schemaVersion },
      study: {
        wrong: wrongRows.map((row) => row.question_id),
        favorites: bookmarkRows.map((row) => row.question_id),
        tipFavorites: [],
        stats: { answered: stats.totalAnswered, correct: stats.totalCorrect },
        session: null,
        subjectStats,
        review,
        exam: null,
        examHistory,
        examSetup: { subject: 'all', count: 10, minutes: 30 },
        daily,
        aiGrades: [],
        aiPapers: [],
        userQuestions: [],
        boardDoc: emptyBoard('grid')
      }
    }
    return JSON.stringify(snapshot, null, 2)
  }

  /**
   * 手机 JSON → 桌面 SQLite（反向合并）。只合并收藏、未解决错题、复习计划；
   * 不覆盖现有答题明细，所以无法导入手机统计/每日/考试历史/AI 记录/自定义题/画板。
   */
  importMobileSnapshotJson(json: string): MobileSnapshotImportSummary {
    let parsed: unknown
    try {
      parsed = JSON.parse(json)
    } catch {
      throw new AppError('INVALID_SNAPSHOT', '手机快照不是合法的 JSON 文件')
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new AppError('INVALID_SNAPSHOT', '手机快照必须是 JSON 对象')
    }
    const envelope = parsed as { app?: unknown; study?: unknown }
    if (envelope.app !== 'zhisheng-mobile') {
      throw new AppError('INVALID_SNAPSHOT', '这不是知升手机版导出的学习快照（缺少 app: zhisheng-mobile）')
    }
    if (!envelope.study || typeof envelope.study !== 'object' || Array.isArray(envelope.study)) {
      throw new AppError('INVALID_SNAPSHOT', '手机快照缺少 study 学习数据')
    }
    const study = envelope.study as Record<string, unknown>
    const stringIds = (value: unknown): string[] => {
      if (!Array.isArray(value)) return []
      return [...new Set(value.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 200))]
    }
    const favorites = stringIds(study.favorites)
    const wrong = stringIds(study.wrong)
    const review = study.review && typeof study.review === 'object' && !Array.isArray(study.review)
      ? study.review as Record<string, unknown>
      : {}
    const ignoredFields = ['stats', 'subjectStats', 'daily', 'examHistory', 'aiGrades', 'aiPapers', 'userQuestions', 'tipFavorites', 'boardDoc', 'session', 'exam', 'examSetup']
      .filter((key) => study[key] !== undefined)
    const now = this.now()
    return this.tx(() => {
      const summary: MobileSnapshotImportSummary = {
        favoritesAdded: 0,
        favoritesExisting: 0,
        wrongAdded: 0,
        wrongExisting: 0,
        reviewUpserted: 0,
        skippedUnknownQuestions: 0,
        skippedInvalid: 0,
        ignoredFields
      }
      const known = new Set(this.all<{ id: string }>('SELECT id FROM questions').map((row) => row.id))
      for (const questionId of favorites) {
        if (!known.has(questionId)) {
          summary.skippedUnknownQuestions += 1
          continue
        }
        const result = this.run('INSERT OR IGNORE INTO bookmarks(question_id, created_at) VALUES (?, ?)', questionId, now)
        if (result.changes > 0) summary.favoritesAdded += 1
        else summary.favoritesExisting += 1
      }
      for (const questionId of wrong) {
        if (!known.has(questionId)) {
          summary.skippedUnknownQuestions += 1
          continue
        }
        const existing = Boolean(this.get<{ question_id: string }>('SELECT question_id FROM wrong_questions WHERE question_id = ?', questionId))
        this.run(
          `INSERT INTO wrong_questions(
             question_id, wrong_count, first_wrong_at, last_wrong_at, last_wrong_attempt_item_id,
             last_wrong_answer_json, resolved_at, created_at, updated_at
           ) VALUES (?, 1, ?, ?, NULL, NULL, NULL, ?, ?)
           ON CONFLICT(question_id) DO UPDATE SET
             resolved_at = NULL, last_wrong_at = excluded.last_wrong_at, updated_at = excluded.updated_at`,
          questionId, now, now, now, now
        )
        if (existing) summary.wrongExisting += 1
        else summary.wrongAdded += 1
      }
      for (const [questionId, raw] of Object.entries(review)) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
          summary.skippedInvalid += 1
          continue
        }
        if (!known.has(questionId)) {
          summary.skippedUnknownQuestions += 1
          continue
        }
        const item = raw as Record<string, unknown>
        const interval = Number(item.interval)
        const dueAt = Number(item.dueAt)
        if (!Number.isFinite(interval) || interval <= 0 || !Number.isFinite(dueAt) || dueAt <= 0) {
          summary.skippedInvalid += 1
          continue
        }
        const due = new Date(dueAt)
        if (Number.isNaN(due.getTime())) {
          summary.skippedInvalid += 1
          continue
        }
        const intervalDays = Math.min(3650, Math.max(1, Math.round(interval)))
        // 手机 level 0..4 与桌面 6 档 [1,2,4,7,15,30] 不完全同构，按实际 interval 落档更稳。
        const stepIndex = intervalDays <= 1 ? 0 : intervalDays <= 2 ? 1 : intervalDays <= 4 ? 2 : intervalDays <= 7 ? 3 : intervalDays <= 15 ? 4 : 5
        this.run(
          `INSERT INTO review_schedules(
             question_id, interval_days, step_index, ease, due_at, last_reviewed_at, last_result, created_at, updated_at
           ) VALUES (?, ?, ?, 2.5, ?, NULL, NULL, ?, ?)
           ON CONFLICT(question_id) DO UPDATE SET
             interval_days = excluded.interval_days, step_index = excluded.step_index,
             due_at = excluded.due_at, updated_at = excluded.updated_at`,
          questionId, intervalDays, stepIndex, due.toISOString(), now, now
        )
        summary.reviewUpserted += 1
      }
      return summary
    })
  }

  importQuestionsBatch(inputs: QuestionCreateInput[]): BatchImportResult {
    const result: BatchImportResult = { created: 0, skipped: 0, errors: [], createdIds: [] }
    if (!Array.isArray(inputs)) throw new AppError('VALIDATION_ERROR', '批量导入必须提供题目数组')
    inputs.forEach((input, index) => {
      try {
        const question = this.createQuestion({
          input,
          publish: false,
          reviewNote: '用户批量导入，保存为草稿；请逐题核对来源、答案和解析后确认入库'
        })
        result.created += 1
        if (result.createdIds.length < 50) result.createdIds.push(question.id)
      } catch (error) {
        if (error instanceof AppError && error.code === 'DUPLICATE_QUESTION') {
          result.skipped += 1
        } else {
          result.errors.push({ index: index + 1, message: error instanceof Error ? error.message : String(error) })
        }
      }
    })
    return result
  }

  saveBoard(itemId: string, board: BoardDocument): { revision: number; updatedAt: string } {
    const validationError = validateBoardDocument(board)
    if (validationError) throw new AppError('INVALID_BOARD', validationError)
    return this.tx(() => {
      const row = this.attemptItemRow(itemId)
      if (row.locked_at) {
        throw new AppError('BOARD_LOCKED', '本题已提交，画板原过程已锁定，不能修改')
      }
      if (this.attemptRow(row.attempt_id).status !== 'active') {
        throw new AppError('ATTEMPT_NOT_ACTIVE', '本次练习或考试已结束，不能再修改画板')
      }
      const now = this.now()
      const nextRevision = numeric(row.revision) + 1
      this.run(
        'UPDATE board_documents SET scene_json = ?, revision = ?, updated_at = ? WHERE attempt_item_id = ?',
        JSON.stringify(board),
        nextRevision,
        now,
        itemId
      )
      this.run('UPDATE attempts SET updated_at = ? WHERE id = ?', now, row.attempt_id)
      return { revision: nextRevision, updatedAt: now }
    })
  }

  heartbeat(payload: HeartbeatPayload): { elapsedMs: number; durationMs: number } {
    const delta = payload.deltaMs
    if (!Number.isInteger(delta) || delta < 0 || delta > 120000) {
      throw new AppError('INVALID_DELTA', '计时增量不合法')
    }
    return this.tx(() => {
      const item = this.attemptItemRow(payload.itemId)
      if (item.attempt_id !== payload.attemptId) throw new AppError('ITEM_MISMATCH', '题目与练习不匹配')
      const attempt = this.attemptRow(payload.attemptId)
      if (attempt.status !== 'active') throw new AppError('ATTEMPT_NOT_ACTIVE', '本次练习已不在进行中')
      const now = this.now()
      this.run('UPDATE attempts SET elapsed_ms = elapsed_ms + ?, updated_at = ? WHERE id = ?', delta, now, payload.attemptId)
      this.run('UPDATE attempt_items SET duration_ms = duration_ms + ?, updated_at = ? WHERE id = ?', delta, now, payload.itemId)
      return {
        elapsedMs: numeric(attempt.elapsed_ms) + delta,
        durationMs: numeric(item.duration_ms) + delta
      }
    })
  }

  toggleBookmark(questionId: string): boolean {
    if (!this.getQuestion(questionId)) throw new AppError('QUESTION_NOT_FOUND', '题目不存在')
    const existing = this.get<{ question_id: string }>('SELECT question_id FROM bookmarks WHERE question_id = ?', questionId)
    if (existing) {
      this.run('DELETE FROM bookmarks WHERE question_id = ?', questionId)
      return false
    }
    this.run('INSERT INTO bookmarks(question_id, created_at) VALUES (?, ?)', questionId, this.now())
    return true
  }

  toggleFlag(questionId: string): boolean {
    if (!this.getQuestion(questionId)) throw new AppError('QUESTION_NOT_FOUND', '题目不存在')
    const existing = this.get<{ question_id: string }>('SELECT question_id FROM question_flags WHERE question_id = ?', questionId)
    if (existing) {
      this.run('DELETE FROM question_flags WHERE question_id = ?', questionId)
      return false
    }
    const now = this.now()
    this.run('INSERT INTO question_flags(question_id, note, created_at, updated_at) VALUES (?, ?, ?, ?)', questionId, '', now, now)
    return true
  }

  isBookmarked(questionId: string): boolean {
    return Boolean(this.get<{ question_id: string }>('SELECT question_id FROM bookmarks WHERE question_id = ?', questionId))
  }

  isFlagged(questionId: string): boolean {
    return Boolean(this.get<{ question_id: string }>('SELECT question_id FROM question_flags WHERE question_id = ?', questionId))
  }

  listBookmarkIds(): string[] {
    return this.all<{ question_id: string }>('SELECT question_id FROM bookmarks ORDER BY created_at DESC').map(
      (row) => row.question_id
    )
  }

  listFlaggedIds(): string[] {
    return this.all<{ question_id: string }>('SELECT question_id FROM question_flags').map((row) => row.question_id)
  }

  listWrongQuestions(): WrongQuestionRecord[] {
    const rows = this.all<WrongRow>(
      `SELECT question_id, wrong_count, first_wrong_at, last_wrong_at, last_wrong_answer_json
       FROM wrong_questions WHERE resolved_at IS NULL ORDER BY last_wrong_at DESC`
    )
    const result: WrongQuestionRecord[] = []
    for (const row of rows) {
      const question = this.getQuestion(row.question_id)
      if (!question) continue
      result.push({
        question,
        wrongCount: numeric(row.wrong_count),
        firstWrongAt: row.first_wrong_at,
        lastWrongAt: row.last_wrong_at,
        lastWrongAnswer: parseJson<AnswerValue>(row.last_wrong_answer_json, null, '错题作答')
      })
    }
    return result
  }

  removeWrongQuestion(questionId: string): void {
    const now = this.now()
    this.tx(() => {
      this.run(
        'UPDATE wrong_questions SET resolved_at = ?, updated_at = ? WHERE question_id = ? AND resolved_at IS NULL',
        now,
        now,
        questionId
      )
      this.run('DELETE FROM review_schedules WHERE question_id = ?', questionId)
    })
  }

  listFavoriteQuestions(): QuestionRecord[] {
    return this.listQuestions(
      `${QUESTION_SELECT}
       JOIN bookmarks b ON b.question_id = q.id
       ORDER BY b.created_at DESC`
    )
  }

  createQuestion(payload: QuestionCreatePayload): QuestionRecord {
    const input = normalizeQuestionInput(payload.input)
    const errors = validateQuestionInput(input)
    if (errors.length > 0) throw new AppError('VALIDATION_ERROR', errors.join('；'))
    const hash = this.contentHash(input)
    const existing = this.get<{ id: string }>('SELECT id FROM questions WHERE content_hash = ?', hash)
    if (existing) {
      throw new AppError('DUPLICATE_QUESTION', `检测到重复题目（已有题号 ${existing.id}），未重复入库`)
    }
    const id = `user-${randomUUID()}`
    const now = this.now()
    const publish = Boolean(payload.publish)
    const reviewNote = publish
      ? payload.reviewNote?.trim() || '用户勾选“已核对答案与来源”后手动入库'
      : payload.reviewNote?.trim() || '用户保存的草稿，尚未人工确认'
    this.tx(() => {
      const subjectId = this.subjectId(input.subject)
      const chapterId = this.getOrCreateChapter(subjectId, input.chapter)
      const kpId = this.getOrCreateKnowledgePoint(chapterId, input.knowledgePoint)
      this.run(
        `INSERT INTO questions(
           id, subject_id, chapter_id, knowledge_point_id, type, difficulty, stem, material,
           answer_json, answer_aliases_json, explanation_steps_json, common_mistakes_json,
           error_tags_json, correction_advice, source_type, source_title, source_url,
           source_locator, source_accessed_at, copyright_status, copyright_license,
           copyright_attribution, copyright_note, review_status, review_note, reviewed_by,
           reviewed_at, version, status, content_hash, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        id,
        subjectId,
        chapterId,
        kpId,
        input.type,
        input.difficulty,
        input.stem,
        input.material,
        JSON.stringify(input.answer),
        JSON.stringify(input.answerAliases),
        JSON.stringify(input.explanationSteps),
        JSON.stringify(input.commonMistakes),
        JSON.stringify(input.errorTags),
        input.correctionAdvice,
        input.source.type,
        input.source.title,
        input.source.url,
        input.source.locator,
        input.source.accessedAt,
        input.copyright.status,
        input.copyright.license,
        input.copyright.attribution,
        input.copyright.note,
        publish ? 'approved' : 'draft',
        reviewNote,
        publish ? 'local-user-confirmation' : null,
        publish ? now : null,
        input.version,
        hash,
        now,
        now
      )
      input.options.forEach((option, index) => {
        this.run(
          'INSERT INTO question_options(question_id, option_key, content, sort_order) VALUES (?, ?, ?, ?)',
          id,
          option.key,
          option.text,
          index + 1
        )
      })
    })
    return this.getQuestion(id) as QuestionRecord
  }

  publishQuestion(questionId: string): QuestionRecord {
    const row = this.get<{ review_status: string; status: string }>(
      'SELECT review_status, status FROM questions WHERE id = ?',
      questionId
    )
    if (!row) throw new AppError('QUESTION_NOT_FOUND', '题目不存在')
    if (row.review_status === 'approved') return this.getQuestion(questionId) as QuestionRecord
    if (row.review_status !== 'draft') {
      throw new AppError('INVALID_REVIEW_STATE', '仅草稿可由用户确认后发布；待审核题必须走人工审核流程')
    }
    const now = this.now()
    this.run(
      `UPDATE questions SET review_status = 'approved', reviewed_by = 'local-user-confirmation',
       reviewed_at = ?, review_note = ?, updated_at = ? WHERE id = ?`,
      now,
      '用户确认已核对答案与来源后发布',
      now,
      questionId
    )
    return this.getQuestion(questionId) as QuestionRecord
  }

  deleteDraftQuestion(questionId: string): void {
    const row = this.get<{ review_status: string }>('SELECT review_status FROM questions WHERE id = ?', questionId)
    if (!row) throw new AppError('QUESTION_NOT_FOUND', '题目不存在')
    if (row.review_status === 'approved') throw new AppError('FORBIDDEN', '已入库题目不可删除')
    this.run('DELETE FROM questions WHERE id = ?', questionId)
  }

  approvePendingQuestion(questionId: string, note?: string): QuestionRecord {
    const row = this.get<{ review_status: string; origin: QuestionRecord['origin'] }>(
      'SELECT review_status, origin FROM questions WHERE id = ?',
      questionId
    )
    if (!row) throw new AppError('QUESTION_NOT_FOUND', '题目不存在')
    if (row.review_status === 'approved') return this.getQuestion(questionId) as QuestionRecord
    if (row.review_status !== 'pending') {
      throw new AppError('INVALID_REVIEW_STATE', '仅待审核题可由用户核对后确认入库')
    }
    const now = this.now()
    const fallbackNote =
      row.origin === 'ai'
        ? '用户已人工核对 AI 生成题的答案、解析、来源与版权后确认入库'
        : '用户已人工核对后确认入库'
    this.run(
      `UPDATE questions SET review_status = 'approved', reviewed_by = 'local-user-confirmation',
       reviewed_at = ?, review_note = ?, updated_at = ? WHERE id = ?`,
      now,
      note?.trim() || fallbackNote,
      now,
      questionId
    )
    return this.getQuestion(questionId) as QuestionRecord
  }

  createAiPendingQuestion(input: QuestionCreateInput, generationId: string): QuestionRecord {
    const normalized = normalizeQuestionInput(input)
    const errors = validateQuestionInput(normalized)
    if (errors.length > 0) throw new AppError('VALIDATION_ERROR', errors.join('；'))
    const hash = this.contentHash(normalized)
    const existing = this.get<{ id: string }>('SELECT id FROM questions WHERE content_hash = ?', hash)
    if (existing) {
      throw new AppError('DUPLICATE_QUESTION', `检测到重复题目（已有题号 ${existing.id}），未重复入库`)
    }
    const id = `ai-${randomUUID()}`
    const now = this.now()
    this.tx(() => {
      const subjectId = this.subjectId(normalized.subject)
      const chapterId = this.getOrCreateChapter(subjectId, normalized.chapter)
      const kpId = this.getOrCreateKnowledgePoint(chapterId, normalized.knowledgePoint)
      this.run(
        `INSERT INTO questions(
           id, subject_id, chapter_id, knowledge_point_id, type, difficulty, stem, material,
           answer_json, answer_aliases_json, explanation_steps_json, common_mistakes_json,
           error_tags_json, correction_advice, source_type, source_title, source_url,
           source_locator, source_accessed_at, copyright_status, copyright_license,
           copyright_attribution, copyright_note, review_status, review_note, reviewed_by,
           reviewed_at, version, status, origin, content_hash, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                   'pending', ?, NULL, NULL, ?, 'active', 'ai', ?, ?, ?)`,
        id,
        subjectId,
        chapterId,
        kpId,
        normalized.type,
        normalized.difficulty,
        normalized.stem,
        normalized.material,
        JSON.stringify(normalized.answer),
        JSON.stringify(normalized.answerAliases),
        JSON.stringify(normalized.explanationSteps),
        JSON.stringify(normalized.commonMistakes),
        JSON.stringify(normalized.errorTags),
        normalized.correctionAdvice,
        normalized.source.type,
        normalized.source.title,
        normalized.source.url,
        normalized.source.locator,
        normalized.source.accessedAt,
        normalized.copyright.status,
        normalized.copyright.license,
        normalized.copyright.attribution,
        normalized.copyright.note,
        `AI 生成初稿（${generationId}），尚未人工确认；请核对答案、解析、来源与原创性`,
        normalized.version,
        hash,
        now,
        now
      )
      normalized.options.forEach((option, index) => {
        this.run(
          'INSERT INTO question_options(question_id, option_key, content, sort_order) VALUES (?, ?, ?, ?)',
          id,
          option.key,
          option.text,
          index + 1
        )
      })
    })
    return this.getQuestion(id) as QuestionRecord
  }

  createAiGeneration(record: AiGenerationRecord): void {
    this.run(
      `INSERT INTO ai_generations(
         id, kind, provider, model, subject, chapter, request_json, response_json,
         status, question_ids_json, rejected_json, error, created_at, completed_at
       ) VALUES (?, 'questions', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      record.id,
      record.provider,
      record.model,
      record.subject,
      record.chapter,
      record.requestJson,
      record.responseJson,
      record.status,
      JSON.stringify(record.questionIds),
      JSON.stringify(record.rejected),
      record.error,
      record.createdAt,
      record.completedAt
    )
  }

  getAiExplanation(attemptItemId: string): AiExplanationRecord | null {
    const row = this.get<{
      id: string
      attempt_item_id: string
      question_id: string
      content_json: string
      provider: string
      model: string
      created_at: string
      updated_at: string
    }>('SELECT * FROM ai_explanations WHERE attempt_item_id = ?', attemptItemId)
    if (!row) return null
    return {
      id: row.id,
      attemptItemId: row.attempt_item_id,
      questionId: row.question_id,
      content: parseJson<AiExplanationContent>(row.content_json, { why: '', how: '', mistake: '', fix: '', steps: [] }, 'AI 讲解'),
      provider: row.provider,
      model: row.model,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }
  }

  saveAiExplanation(input: {
    id: string
    attemptItemId: string
    questionId: string
    content: AiExplanationContent
    provider: string
    model: string
  }): AiExplanationRecord {
    const now = this.now()
    this.run(
      `INSERT INTO ai_explanations(id, attempt_item_id, question_id, content_json, provider, model, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(attempt_item_id) DO UPDATE SET
         question_id = excluded.question_id,
         content_json = excluded.content_json,
         provider = excluded.provider,
         model = excluded.model,
         updated_at = excluded.updated_at`,
      input.id,
      input.attemptItemId,
      input.questionId,
      JSON.stringify(input.content),
      input.provider,
      input.model,
      now,
      now
    )
    return this.getAiExplanation(input.attemptItemId) as AiExplanationRecord
  }

  saveAiGrade(input: {
    kind: 'solution' | 'essay'
    subject: SubjectCode | null
    prompt: string
    answer: string
    rubric: string | null
    content: AiGradeContent
    provider: string
    model: string
  }): AiGradeRecord {
    const id = `grade-${randomUUID()}`
    const now = this.now()
    this.run(
      `INSERT INTO ai_grades(id, kind, subject_code, prompt, answer, rubric, content_json, provider, model, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.kind,
      input.subject,
      input.prompt,
      input.answer,
      input.rubric,
      JSON.stringify(input.content),
      input.provider,
      input.model,
      now
    )
    return this.getAiGrade(id) as AiGradeRecord
  }

  private mapAiGrade(row: {
    id: string
    kind: 'solution' | 'essay'
    subject_code: SubjectCode | null
    prompt: string
    answer: string
    rubric: string | null
    content_json: string
    provider: string
    model: string
    created_at: string
  }): AiGradeRecord {
    return {
      id: row.id,
      kind: row.kind,
      subject: row.subject_code,
      prompt: row.prompt,
      answer: row.answer,
      rubric: row.rubric,
      content: parseJson<AiGradeContent>(row.content_json, { score: 0, level: '', summary: '', strengths: [], issues: [], nextSteps: [], revisedExcerpt: '' }, 'AI 批改'),
      provider: row.provider,
      model: row.model,
      createdAt: row.created_at
    }
  }

  getAiGrade(id: string): AiGradeRecord | null {
    const row = this.get<{
      id: string
      kind: 'solution' | 'essay'
      subject_code: SubjectCode | null
      prompt: string
      answer: string
      rubric: string | null
      content_json: string
      provider: string
      model: string
      created_at: string
    }>('SELECT * FROM ai_grades WHERE id = ?', id)
    return row ? this.mapAiGrade(row) : null
  }

  listAiGrades(limit = 20): AiGradeRecord[] {
    const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)))
    return this.all<{
      id: string
      kind: 'solution' | 'essay'
      subject_code: SubjectCode | null
      prompt: string
      answer: string
      rubric: string | null
      content_json: string
      provider: string
      model: string
      created_at: string
    }>(
      'SELECT * FROM ai_grades ORDER BY created_at DESC, rowid DESC LIMIT ?',
      safeLimit
    ).map((row) => this.mapAiGrade(row))
  }

  importRealPaper(raw: unknown): RealPaperRecord {
    const { paper, errors } = validateRealPaperInput(raw)
    if (!paper || errors.length > 0) throw new AppError('VALIDATION_ERROR', errors.join('；'))
    const id = `paper-${randomUUID()}`
    const now = this.now()
    this.run(
      'INSERT INTO real_papers(id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?)',
      id,
      JSON.stringify(paper),
      now,
      now
    )
    return { ...paper, id, importedAt: now }
  }

  /** 将随应用内置的抄录真题卷写入本机（已有同 id 则更新题目/答案，保留历史作答）。 */
  ensureBuiltinRealPapers(bundle: unknown): { inserted: number; updated: number; skipped: number } {
    const data = bundle && typeof bundle === 'object' ? (bundle as { version?: unknown; papers?: unknown }) : {}
    const version = typeof data.version === 'string' ? data.version : '1'
    const papers = Array.isArray(data.papers) ? data.papers : []
    if (this.getSetting('builtin_real_papers_version') === version) {
      return { inserted: 0, updated: 0, skipped: papers.length }
    }
    let inserted = 0
    let updated = 0
    for (const raw of papers) {
      const { paper, errors } = validateRealPaperInput(raw)
      const id = raw && typeof raw === 'object' && typeof (raw as { id?: unknown }).id === 'string'
        ? String((raw as { id: string }).id)
        : ''
      if (!paper || errors.length > 0 || !/^builtin-[a-z0-9-]+$/.test(id)) {
        throw new AppError('BUILTIN_PAPER_INVALID', `内置抄录卷不合法 ${id || '(缺少 id)'}：${errors.join('；')}`)
      }
      const now = this.now()
      const exists = this.get<{ id: string }>('SELECT id FROM real_papers WHERE id = ?', id)
      if (exists) {
        this.run('UPDATE real_papers SET data_json = ?, updated_at = ? WHERE id = ?', JSON.stringify(paper), now, id)
        updated += 1
      } else {
        this.run(
          'INSERT INTO real_papers(id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?)',
          id,
          JSON.stringify(paper),
          now,
          now
        )
        inserted += 1
      }
    }
    this.setSetting('builtin_real_papers_version', version)
    return { inserted, updated, skipped: 0 }
  }

  private mapUserTip(row: {
    id: string
    subject_code: SubjectCode
    chapter: string
    category: string
    title: string
    content: string
    mnemonic: string
    example: string
    caution: string
    keywords_json: string
    difficulty: number
    source: string
    verified: number
    created_at: string
  }): UserTipRecord {
    let keywords: string[] = []
    try {
      const parsed = JSON.parse(row.keywords_json) as unknown
      if (Array.isArray(parsed)) keywords = parsed.filter((item): item is string => typeof item === 'string').slice(0, 24)
    } catch {
      keywords = []
    }
    return {
      id: row.id,
      subject: row.subject_code,
      chapter: row.chapter,
      category: row.category,
      title: row.title,
      content: row.content,
      mnemonic: row.mnemonic,
      example: row.example,
      caution: row.caution,
      keywords,
      difficulty: row.difficulty,
      source: row.source,
      verified: Boolean(row.verified),
      createdAt: row.created_at
    }
  }

  listUserTips(): UserTipRecord[] {
    return this.all<Parameters<StudyRepository['mapUserTip']>[0]>(
      'SELECT id, subject_code, chapter, category, title, content, mnemonic, example, caution, keywords_json, difficulty, source, verified, created_at FROM user_tips ORDER BY created_at DESC, rowid DESC'
    ).map((row) => this.mapUserTip(row))
  }

  saveUserTip(raw: unknown): UserTipRecord {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new AppError('INVALID_ARGUMENT', '技巧内容不合法')
    const input = raw as Partial<UserTipInput>
    const subject = String(input.subject || '')
    if (!SUBJECT_MAP[subject as SubjectCode]) throw new AppError('VALIDATION_ERROR', '技巧科目不合法')
    const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '')
    const title = text(input.title, 160)
    const content = text(input.content, 12000)
    if (!title) throw new AppError('VALIDATION_ERROR', '技巧标题不能为空')
    if (!content) throw new AppError('VALIDATION_ERROR', '技巧内容不能为空')
    const keywords = Array.isArray(input.keywords)
      ? input.keywords.filter((item): item is string => typeof item === 'string').map((item) => item.trim().slice(0, 60)).filter(Boolean).slice(0, 24)
      : []
    const difficultyRaw = Number(input.difficulty)
    const difficulty = Number.isInteger(difficultyRaw) && difficultyRaw >= 1 && difficultyRaw <= 5 ? difficultyRaw : 2
    const id = `user-tip-${randomUUID()}`
    const now = this.now()
    this.run(
      `INSERT INTO user_tips(id, subject_code, chapter, category, title, content, mnemonic, example, caution, keywords_json, difficulty, source, verified, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'user_image', 1, ?)`,
      id,
      subject,
      text(input.chapter, 80) || '图片入库',
      text(input.category, 80) || '图片技巧',
      title,
      content,
      text(input.mnemonic, 4000),
      text(input.example, 12000),
      text(input.caution, 4000),
      JSON.stringify(keywords),
      difficulty,
      now
    )
    const row = this.get<Parameters<StudyRepository['mapUserTip']>[0]>(
      'SELECT id, subject_code, chapter, category, title, content, mnemonic, example, caution, keywords_json, difficulty, source, verified, created_at FROM user_tips WHERE id = ?',
      id
    )
    if (!row) throw new AppError('SAVE_FAILED', '技巧保存失败')
    return this.mapUserTip(row)
  }

  deleteUserTip(tipId: string): void {
    this.run('DELETE FROM user_tips WHERE id = ?', tipId)
  }

  private mapImageAnswerCard(row: {
    id: string
    subject_code: SubjectCode
    chapter: string
    title: string
    content: string
    explanation: string
    source_title: string
    created_at: string
    updated_at: string
  }): ImageAnswerCardRecord {
    return {
      id: row.id,
      subject: row.subject_code,
      chapter: row.chapter,
      title: row.title,
      content: row.content,
      explanation: row.explanation,
      sourceTitle: row.source_title,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }
  }

  listImageAnswerCards(): ImageAnswerCardRecord[] {
    return this.all<Parameters<StudyRepository['mapImageAnswerCard']>[0]>(
      'SELECT id, subject_code, chapter, title, content, explanation, source_title, created_at, updated_at FROM image_answer_cards ORDER BY created_at DESC, rowid DESC'
    ).map((row) => this.mapImageAnswerCard(row))
  }

  saveImageAnswerCard(raw: unknown): ImageAnswerCardRecord {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new AppError('INVALID_ARGUMENT', '答案卡内容不合法')
    const input = raw as Partial<ImageAnswerCardInput>
    const subject = String(input.subject || '')
    if (!SUBJECT_MAP[subject as SubjectCode]) throw new AppError('VALIDATION_ERROR', '答案卡科目不合法')
    const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '')
    const title = text(input.title, 200)
    const content = text(input.content, 20000)
    if (!title) throw new AppError('VALIDATION_ERROR', '答案卡标题不能为空')
    if (!content) throw new AppError('VALIDATION_ERROR', '答案卡内容不能为空')
    const id = `answer-card-${randomUUID()}`
    const now = this.now()
    this.run(
      `INSERT INTO image_answer_cards(id, subject_code, chapter, title, content, explanation, source_title, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      subject,
      text(input.chapter, 80) || '图片入库',
      title,
      content,
      text(input.explanation, 20000),
      text(input.sourceTitle, 300) || '用户上传图片 · AI 识别答案/解析',
      now,
      now
    )
    const row = this.get<Parameters<StudyRepository['mapImageAnswerCard']>[0]>(
      'SELECT id, subject_code, chapter, title, content, explanation, source_title, created_at, updated_at FROM image_answer_cards WHERE id = ?',
      id
    )
    if (!row) throw new AppError('SAVE_FAILED', '答案卡保存失败')
    return this.mapImageAnswerCard(row)
  }

  deleteImageAnswerCard(cardId: string): void {
    this.run('DELETE FROM image_answer_cards WHERE id = ?', cardId)
  }

  private mapRealPaper(row: { id: string; data_json: string; created_at: string }): RealPaperRecord {
    const paper = JSON.parse(row.data_json) as RealPaperInput
    return { ...paper, id: row.id, importedAt: row.created_at }
  }

  listRealPapers(): RealPaperRecord[] {
    return this.all<{ id: string; data_json: string; created_at: string }>(
      'SELECT id, data_json, created_at FROM real_papers ORDER BY created_at DESC, rowid DESC'
    ).map((row) => this.mapRealPaper(row))
  }

  deleteRealPaper(paperId: string): void {
    this.run('DELETE FROM real_papers WHERE id = ?', paperId)
  }

  saveRealPaperAttempt(paperId: string, result: RealPaperResult): RealPaperAttemptRecord {
    const exists = this.get<{ id: string }>('SELECT id FROM real_papers WHERE id = ?', paperId)
    if (!exists) throw new AppError('REAL_PAPER_NOT_FOUND', '真题卷不存在')
    if (!result || typeof result !== 'object' || result.paperId !== paperId) {
      throw new AppError('VALIDATION_ERROR', '真题卷成绩与试卷不匹配')
    }
    for (const key of ['objectiveCorrect', 'objectiveTotal', 'objectiveScore', 'selfScore', 'totalScore', 'maxScore'] as const) {
      if (typeof result[key] !== 'number' || !Number.isFinite(result[key])) {
        throw new AppError('VALIDATION_ERROR', '真题卷成绩字段不合法')
      }
    }
    const id = `paper-attempt-${randomUUID()}`
    const now = this.now()
    this.run(
      'INSERT INTO real_paper_attempts(id, paper_id, result_json, created_at) VALUES (?, ?, ?, ?)',
      id,
      paperId,
      JSON.stringify(result),
      now
    )
    return { id, paperId, result, createdAt: now }
  }

  listRealPaperAttempts(paperId?: string): RealPaperAttemptRecord[] {
    const rows = paperId
      ? this.all<{ id: string; paper_id: string; result_json: string; created_at: string }>(
          'SELECT id, paper_id, result_json, created_at FROM real_paper_attempts WHERE paper_id = ? ORDER BY created_at DESC, rowid DESC',
          paperId
        )
      : this.all<{ id: string; paper_id: string; result_json: string; created_at: string }>(
          'SELECT id, paper_id, result_json, created_at FROM real_paper_attempts ORDER BY created_at DESC, rowid DESC LIMIT 100'
        )
    return rows.map((row) => ({
      id: row.id,
      paperId: row.paper_id,
      result: JSON.parse(row.result_json) as RealPaperResult,
      createdAt: row.created_at
    }))
  }

  backupNow(): string {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    let target = join(this.backupDir, `study-${stamp}.db`)
    let suffix = 1
    while (existsSync(target)) {
      target = join(this.backupDir, `study-${stamp}-${suffix}.db`)
      suffix += 1
    }
    backupDatabaseFile(this.db, target)
    return target
  }

  pruneBackups(keep = 14): string[] {
    const files = readdirSync(this.backupDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /^study-.*\.db$/.test(entry.name))
      .map((entry) => ({ name: entry.name, path: join(this.backupDir, entry.name) }))
      .sort((a, b) => (a.name < b.name ? 1 : -1))
    const removed: string[] = []
    for (const file of files.slice(keep)) {
      unlinkSync(file.path)
      removed.push(file.path)
    }
    return removed
  }
}
