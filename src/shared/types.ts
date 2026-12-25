export type SubjectCode = 'math' | 'english' | 'computer' | 'chinese'

export type QuestionType = 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_blank'

export type Difficulty = 1 | 2 | 3 | 4 | 5

export type ReviewStatus = 'draft' | 'pending' | 'approved' | 'rejected'

export type SourceType = 'original' | 'public_official' | 'open_license' | 'authorized' | 'user_import'

export type QuestionOrigin = 'human' | 'ai' | 'import' | 'variant'

export type CopyrightStatus =
  | 'original'
  | 'public_domain'
  | 'cc_by'
  | 'cc_by_sa'
  | 'cc_by_nc'
  | 'cc_by_nc_sa'
  | 'authorized'
  | 'unknown'

export type AnswerValue = string | string[] | boolean | null

export interface QuestionOption {
  key: string
  text: string
}

export interface ExplanationStep {
  title: string
  content: string
}

export interface QuestionSource {
  type: SourceType
  title: string
  url: string | null
  locator: string | null
  accessedAt: string | null
}

export interface CopyrightInfo {
  status: CopyrightStatus
  license: string
  attribution: string | null
  note: string
}

export interface ReviewInfo {
  status: ReviewStatus
  reviewedBy: string | null
  reviewedAt: string | null
  note: string
}

export interface QuestionRecord {
  id: string
  origin: QuestionOrigin
  subject: SubjectCode
  subjectName: string
  chapter: string
  knowledgePoint: string
  type: QuestionType
  difficulty: Difficulty
  stem: string
  material: string | null
  options: QuestionOption[]
  answer: AnswerValue
  answerAliases: string[]
  explanationSteps: ExplanationStep[]
  commonMistakes: string[]
  errorTags: string[]
  correctionAdvice: string
  source: QuestionSource
  copyright: CopyrightInfo
  review: ReviewInfo
  version: number
  status: 'active' | 'archived'
  createdAt: string
  updatedAt: string
}

export interface QuestionCreateInput {
  subject: SubjectCode
  chapter: string
  knowledgePoint: string
  type: QuestionType
  difficulty: Difficulty
  stem: string
  material: string | null
  options: QuestionOption[]
  answer: AnswerValue
  answerAliases: string[]
  explanationSteps: ExplanationStep[]
  commonMistakes: string[]
  errorTags: string[]
  correctionAdvice: string
  source: QuestionSource
  copyright: CopyrightInfo
  version: number
}

export interface QuestionCreatePayload {
  input: QuestionCreateInput
  publish: boolean
  reviewNote?: string
}

export interface SeedQuestion extends QuestionCreateInput {
  id: string
  review: ReviewInfo
}

export interface SeedBank {
  schemaVersion: string
  bankVersion: string
  generatedAt: string
  scopeNote: string
  /** 已从种子题库剔除的旧题 ID；启动时归档这些本机旧种子题，保留作答历史但不再进入练习/组卷。 */
  removedQuestionIds?: string[]
  questions: SeedQuestion[]
}

export type BoardBackground = 'blank' | 'grid' | 'lines'

export interface BoardPoint {
  x: number
  y: number
  p: number
}

export type StrokeTool = 'pencil' | 'pen' | 'highlighter' | 'eraser'

export interface StrokeItem {
  id: string
  type: 'stroke'
  tool: StrokeTool
  points: BoardPoint[]
  color: string
  size: number
  opacity: number
}

export type ShapeKind = 'line' | 'arrow' | 'rect' | 'circle' | 'triangle' | 'axes'

export interface ShapeItem {
  id: string
  type: 'shape'
  shape: ShapeKind
  x1: number
  y1: number
  x2: number
  y2: number
  color: string
  size: number
}

export interface TextItem {
  id: string
  type: 'text'
  x: number
  y: number
  text: string
  color: string
  fontSize: number
}

export interface ImageItem {
  id: string
  type: 'image'
  x: number
  y: number
  width: number
  height: number
  src: string
  kind: 'upload' | 'screenshot' | 'latex'
  alt: string
}

export type BoardItem = StrokeItem | ShapeItem | TextItem | ImageItem

export interface BoardDocument {
  schemaVersion: 1
  background: BoardBackground
  items: BoardItem[]
}

export type AttemptMode = 'chapter' | 'wrong' | 'favorite'

export type AttemptStatus = 'active' | 'completed' | 'abandoned'

export interface AttemptItemRecord {
  id: string
  attemptId: string
  questionId: string
  position: number
  answer: AnswerValue | null
  isCorrect: boolean | null
  submittedAt: string | null
  durationMs: number
  createdAt: string
  updatedAt: string
  board: BoardDocument
  boardRevision: number
  boardLockedAt: string | null
}

export interface AttemptRecord {
  id: string
  mode: AttemptMode
  title: string
  subject: SubjectCode | null
  chapter: string | null
  status: AttemptStatus
  elapsedMs: number
  createdAt: string
  updatedAt: string
  completedAt: string | null
  items: AttemptItemRecord[]
}

export interface PracticePayload {
  attempt: AttemptRecord
  questions: QuestionRecord[]
  exam?: ExamSessionInfo | null
}

export interface SubmitResult {
  item: AttemptItemRecord
  isCorrect: boolean
  wrongCount: number | null
}

export interface WrongQuestionRecord {
  question: QuestionRecord
  wrongCount: number
  firstWrongAt: string
  lastWrongAt: string
  lastWrongAnswer: AnswerValue | null
}

export interface ChapterOverview {
  name: string
  count: number
}

export interface SubjectOverview {
  code: SubjectCode
  name: string
  shortName: string
  questionCount: number
  chapterCount: number
  chapters: ChapterOverview[]
}

export interface AppOverview {
  subjects: SubjectOverview[]
  learningProgress: LearningProgress
  totalApproved: number
  totalAll: number
  wrongCount: number
  favoriteCount: number
  draftCount: number
  pendingCount: number
  reviewDueCount: number
  flaggedCount: number
  bankVersion: string
  scopeNote: string
}

/** 每个科目的学习进度：只勾选要学的章节；练习/模拟卷/智能组卷/限时训练从这些章节抽题。 */
export type LearningProgress = Record<SubjectCode, string[]>

export interface AppInfo {
  name: string
  version: string
  dataDir: string
  dbPath: string
  backupDir: string
  schemaVersion: number
  electronVersion: string
  platform: string
}

export interface HeartbeatPayload {
  attemptId: string
  itemId: string
  deltaMs: number
}

export interface ScreenshotResult {
  dataUrl: string
  width: number
  height: number
}

export interface BackupResult {
  path: string
}

export interface SaveExportResult {
  canceled: boolean
  path?: string
}

export interface QuestionMarks {
  bookmarkedIds: string[]
  flaggedIds: string[]
}

export interface AiConfigInput {
  providerName?: string
  baseUrl: string
  model: string
  apiKey?: string
  clearApiKey?: boolean
  /** 识图插件（视觉模型）：用于画板答案审核；留空时自动尝试主模型识图。 */
  visionBaseUrl?: string
  visionModel?: string
  visionApiKey?: string
  clearVisionApiKey?: boolean
}

export interface AiConfigView {
  providerName: string
  baseUrl: string
  model: string
  hasApiKey: boolean
  keyHint: string
  updatedAt: string | null
  visionBaseUrl: string
  visionModel: string
  hasVisionApiKey: boolean
  visionKeyHint: string
}

export interface BoardAnswerReviewRequest {
  contextKey: string
  questionId: string
  subject: SubjectCode
  questionStem: string
  questionMaterial?: string | null
  referenceAnswer?: string | null
  referenceExplanation?: string | null
  imageDataUrl: string
}

export interface BoardAnswerReviewContent {
  /** correct=式子/关键步骤成立；partial=部分成立；incorrect=核心式子有误；unclear=看不清或没有数学式子 */
  verdict: 'correct' | 'partial' | 'incorrect' | 'unclear'
  recognizedExpression: string
  isCorrectExpression: boolean | null
  summary: string
  issues: string[]
  suggestions: string[]
  confidence: number
}

export interface BoardAnswerReviewRecord {
  contextKey: string
  questionId: string
  content: BoardAnswerReviewContent
  /** 保存的画板答案图片（小尺寸 JPEG data URL） */
  imageDataUrl: string
  provider: string
  model: string
  createdAt: string
}

export interface AiQuestionRequest {
  subject: SubjectCode
  chapter: string
  knowledgePoint: string
  type: QuestionType
  difficulty: Difficulty
  count: number
}

export interface AiRejectedDraft {
  index: number
  reason: string
}

export interface AiQuestionResult {
  generationId: string
  questions: QuestionRecord[]
  rejected: AiRejectedDraft[]
}

export interface AiPaperRequest {
  templateId: string
  difficulty: Difficulty
}

export interface AiExplanationContent {
  why: string
  how: string
  mistake: string
  fix: string
  steps: string[]
  diagnosisSteps?: AiStepDiagnosis[]
}

export interface AiStepDiagnosis {
  step: string
  status: 'correct' | 'wrong' | 'unclear'
  note: string
}

export interface AiExplanationRecord {
  id: string
  attemptItemId: string
  questionId: string
  content: AiExplanationContent
  provider: string
  model: string
  createdAt: string
  updatedAt: string
}

export interface AiGenerationRecord {
  id: string
  provider: string
  model: string
  subject: string | null
  chapter: string | null
  requestJson: string
  responseJson: string | null
  status: 'pending_review' | 'failed'
  questionIds: string[]
  rejected: AiRejectedDraft[]
  error: string | null
  createdAt: string
  completedAt: string | null
}

export interface ReviewScheduleItem {
  question: QuestionRecord
  dueAt: string
  intervalDays: number
  stepIndex: number
  ease: number
  lastReviewedAt: string | null
  lastResult: 'correct' | 'wrong' | null
}

export interface ReviewSummary {
  dueCount: number
  totalCount: number
  nextDueAt: string | null
  items: ReviewScheduleItem[]
}

export interface SubjectStudyStat {
  code: SubjectCode
  name: string
  answered: number
  correct: number
  accuracy: number
}

export interface DailyStudyStat {
  date: string
  answered: number
  correct: number
}

export interface ExamHistoryItem {
  attemptId: string
  title: string
  kind: ExamKind
  finishedAt: string | null
  total: number
  answered: number
  correct: number
  score: number
  autoSubmitted: boolean
}

export interface StudyStats {
  totalAnswered: number
  totalCorrect: number
  accuracy: number
  examsCompleted: number
  reviewDueCount: number
  subjects: SubjectStudyStat[]
  daily: DailyStudyStat[]
  recentExams: ExamHistoryItem[]
  generatedAt: string
}

export type ExamKind = 'mock' | 'smart' | 'timed'

export interface ExamStartRequest {
  kind: ExamKind
  subject?: SubjectCode | null
  questionCount: number
  durationMinutes: number
  difficulty?: Difficulty | null
  title?: string
}

export interface ExamSessionInfo {
  id: string
  attemptId: string
  kind: ExamKind
  title: string
  subject: SubjectCode | null
  durationMinutes: number
  startedAt: string
  deadlineAt: string
  finishedAt: string | null
  autoSubmitted: boolean
}

export interface ExamSubjectResult {
  subject: SubjectCode
  name: string
  total: number
  answered: number
  correct: number
  partial: number
}

export interface ExamResult {
  attemptId: string
  examId: string
  kind: ExamKind
  title: string
  total: number
  answered: number
  correct: number
  partial: number
  score: number
  accuracy: number
  durationMs: number
  finishedAt: string
  autoSubmitted: boolean
  unanswered: number
  bySubject: ExamSubjectResult[]
}

export interface BatchImportResult {
  created: number
  skipped: number
  errors: Array<{ index: number; message: string }>
  createdIds: string[]
}

export interface AiGradeRequest {
  kind: 'solution' | 'essay'
  subject?: SubjectCode | null
  prompt: string
  answer: string
  rubric?: string
}

export interface AiGradeIssue {
  location: string
  problem: string
  fix: string
}

export interface AiGradeContent {
  score: number
  level: string
  summary: string
  strengths: string[]
  issues: AiGradeIssue[]
  nextSteps: string[]
  revisedExcerpt: string
}

export interface AiGradeRecord {
  id: string
  kind: 'solution' | 'essay'
  subject: SubjectCode | null
  prompt: string
  answer: string
  rubric: string | null
  content: AiGradeContent
  provider: string
  model: string
  createdAt: string
}

export interface CloudConfigInput {
  endpoint: string
  username: string
  password?: string
  clearPassword?: boolean
}

export interface CloudConfigView {
  endpoint: string
  username: string
  hasPassword: boolean
  passwordHint: string
  updatedAt: string | null
}

export interface CloudTransferResult {
  ok: boolean
  message: string
  remotePath: string
  bytes: number
}

export interface CloudDownloadResult {
  ok: boolean
  message: string
  localPath: string
}

export interface MobileSnapshotImportSummary {
  favoritesAdded: number
  favoritesExisting: number
  wrongAdded: number
  wrongExisting: number
  reviewUpserted: number
  skippedUnknownQuestions: number
  skippedInvalid: number
  ignoredFields: string[]
}

export interface CollabHostInfo {
  url: string
  code: string
  revision: number
}

export interface CollabRoomState {
  board: BoardDocument
  revision: number
  title: string
  role: 'host' | 'guest'
  url: string
}

export type RealPaperQuestionKind = 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_blank' | 'subjective'

export interface RealPaperOption {
  key: string
  text: string
}

export interface RealPaperQuestion {
  id: string
  number: string
  typeLabel: string
  kind: RealPaperQuestionKind
  stem: string
  material: string | null
  options: RealPaperOption[]
  answer: string | string[] | boolean | null
  score: number
  explanation: string
}

export interface RealPaperSection {
  title: string
  instructions: string
  questions: RealPaperQuestion[]
}

export interface RealPaperInput {
  title: string
  subject: SubjectCode
  year: number
  province: string
  examDate: string | null
  durationMinutes: number
  totalScore: number
  sourceTitle: string
  sourceUrl: string | null
  license: string
  /** 'ai' = this app's AI-generated practice paper (never a real exam paper). */
  origin?: 'authorized' | 'ai'
  sections: RealPaperSection[]
}

export interface RealPaperRecord extends RealPaperInput {
  id: string
  importedAt: string
}

export type RealPaperAnswer = string | string[] | boolean | null

export interface RealPaperResult {
  paperId: string
  startedAt: string
  finishedAt: string
  durationMs: number
  objectiveCorrect: number
  objectivePartial?: number
  objectiveTotal: number
  objectiveMax: number
  objectiveScore: number
  subjectiveMax: number
  selfScore: number
  totalScore: number
  maxScore: number
  answers: Record<string, RealPaperAnswer>
  selfScores: Record<string, number>
  autoSubmitted: boolean
}

export interface RealPaperAttemptRecord {
  id: string
  paperId: string
  result: RealPaperResult
  createdAt: string
}

export interface RealPaperAiAnalysisRequest {
  paperId: string
  questionId: string
  studentAnswer: RealPaperAnswer
}

export interface RealPaperAiAnalysisContent {
  /** 为什么用这个思路 / 为什么这么做 */
  why: string
  /** 能快速解题的公式、结论或二级结论（含适用条件） */
  formulas: string[]
  /** 快速解答步骤 */
  steps: string[]
}

export interface RealPaperAiAnalysisRecord {
  content: RealPaperAiAnalysisContent
  provider: string
  model: string
}

export type StudyImageKind = 'question' | 'answer' | 'tip' | 'unknown'

export interface StudyImageQuestionDraft {
  subject: SubjectCode
  chapter: string
  knowledgePoint: string
  type: QuestionType
  difficulty: Difficulty
  stem: string
  material: string | null
  options: QuestionOption[]
  answer: AnswerValue
  answerAliases: string[]
  explanationSteps: ExplanationStep[]
  commonMistakes: string[]
  errorTags: string[]
  correctionAdvice: string
}

export interface StudyImageAnswerCardDraft {
  subject: SubjectCode
  chapter: string
  title: string
  content: string
  explanation: string
}

export interface StudyImageTipDraft {
  subject: SubjectCode
  chapter: string
  category: string
  title: string
  content: string
  mnemonic: string
  example: string
  caution: string
  keywords: string[]
  difficulty: Difficulty
}

export interface StudyImageAnalysis {
  kind: StudyImageKind
  confidence: number
  summary: string
  transcript: string
  notes: string[]
  question?: StudyImageQuestionDraft
  answerCard?: StudyImageAnswerCardDraft
  tip?: StudyImageTipDraft
  provider: string
  model: string
  createdAt: string
}

export interface StudyImageAnalyzeRequest {
  imageDataUrl: string
  hint?: string
  questionChapters?: Record<string, string[]>
  tipChapters?: Record<string, string[]>
}

export interface UserTipRecord {
  id: string
  subject: SubjectCode
  chapter: string
  category: string
  title: string
  content: string
  mnemonic: string
  example: string
  caution: string
  keywords: string[]
  difficulty: number
  source: string
  verified: boolean
  createdAt: string
}

export interface UserTipInput {
  subject: SubjectCode
  chapter: string
  category: string
  title: string
  content: string
  mnemonic: string
  example: string
  caution: string
  keywords: string[]
  difficulty: number
}

export interface ImageAnswerCardRecord {
  id: string
  subject: SubjectCode
  chapter: string
  title: string
  content: string
  explanation: string
  sourceTitle: string
  createdAt: string
  updatedAt: string
}

export interface ImageAnswerCardInput {
  subject: SubjectCode
  chapter: string
  title: string
  content: string
  explanation: string
  sourceTitle?: string
}

export interface ChoiceOptionAnalysisItem {
  key: string
  content: string
}

export interface ChoiceOptionAnalysisRecord {
  questionId: string
  fingerprint: string
  items: ChoiceOptionAnalysisItem[]
  summary: string
  provider: string
  model: string
  createdAt: string
}

export interface StudyApi {
  getOverview(): Promise<AppOverview>
  saveLearningProgress(progress: LearningProgress): Promise<LearningProgress>
  getAppInfo(): Promise<AppInfo>
  getLatestActiveAttempt(): Promise<PracticePayload | null>
  startChapterAttempt(subject: SubjectCode, chapter: string, restart: boolean): Promise<PracticePayload>
  startPoolAttempt(mode: 'wrong' | 'favorite', restart: boolean): Promise<PracticePayload>
  saveAnswerDraft(itemId: string, answer: AnswerValue | null): Promise<AttemptItemRecord>
  submitAnswer(itemId: string, answer: AnswerValue | null): Promise<SubmitResult>
  saveBoard(itemId: string, board: BoardDocument): Promise<{ revision: number; updatedAt: string }>
  heartbeat(payload: HeartbeatPayload): Promise<{ elapsedMs: number; durationMs: number }>
  toggleBookmark(questionId: string): Promise<boolean>
  toggleFlag(questionId: string): Promise<boolean>
  getMarks(): Promise<QuestionMarks>
  listWrongQuestions(): Promise<WrongQuestionRecord[]>
  removeWrongQuestion(questionId: string): Promise<void>
  listFavoriteQuestions(): Promise<QuestionRecord[]>
  listBankQuestions(): Promise<QuestionRecord[]>
  createQuestion(payload: QuestionCreatePayload): Promise<QuestionRecord>
  publishQuestion(questionId: string): Promise<QuestionRecord>
  deleteDraftQuestion(questionId: string): Promise<void>
  openDataDirectory(): Promise<void>
  backupNow(): Promise<BackupResult>
  captureScreen(): Promise<ScreenshotResult>
  saveExport(suggestedName: string, dataUrl: string): Promise<SaveExportResult>
  getAiConfig(): Promise<AiConfigView>
  saveAiConfig(input: AiConfigInput): Promise<AiConfigView>
  testAiConnection(): Promise<{ message: string }>
  generateAiQuestions(request: AiQuestionRequest): Promise<AiQuestionResult>
  generateAiPaper(request: AiPaperRequest): Promise<RealPaperInput>
  getAiExplanation(attemptItemId: string): Promise<AiExplanationRecord | null>
  explainWrongAnswer(attemptItemId: string): Promise<AiExplanationRecord>
  getChoiceOptionAnalysis(questionId: string): Promise<ChoiceOptionAnalysisRecord | null>
  generateChoiceOptionAnalysis(questionId: string): Promise<ChoiceOptionAnalysisRecord>
  approvePendingQuestion(questionId: string, note?: string): Promise<QuestionRecord>
  getReviewSummary(): Promise<ReviewSummary>
  startReviewAttempt(restart: boolean): Promise<PracticePayload>
  getStudyStats(): Promise<StudyStats>
  startExamAttempt(request: ExamStartRequest): Promise<PracticePayload>
  finishExamAttempt(attemptId: string, autoSubmitted?: boolean): Promise<ExamResult>
  importQuestionsBatch(inputs: QuestionCreateInput[]): Promise<BatchImportResult>
  gradeWork(request: AiGradeRequest): Promise<AiGradeRecord>
  listAiGrades(): Promise<AiGradeRecord[]>
  getCloudConfig(): Promise<CloudConfigView>
  saveCloudConfig(input: CloudConfigInput): Promise<CloudConfigView>
  cloudUploadBackup(): Promise<CloudTransferResult>
  cloudDownloadBackup(): Promise<CloudDownloadResult>
  getMobileSnapshotJson(): Promise<string>
  importMobileSnapshotJson(json: string): Promise<MobileSnapshotImportSummary>
  collabStartHost(initialBoard: BoardDocument, title: string): Promise<CollabHostInfo>
  collabStopHost(): Promise<void>
  collabHostPublish(board: BoardDocument): Promise<{ revision: number; updatedAt: string }>
  collabJoin(url: string, code: string): Promise<CollabRoomState>
  collabPoll(): Promise<CollabRoomState | null>
  collabSend(board: BoardDocument): Promise<{ revision: number }>
  collabLeave(): Promise<void>
  listRealPapers(): Promise<RealPaperRecord[]>
  importRealPaper(input: RealPaperInput): Promise<RealPaperRecord>
  deleteRealPaper(paperId: string): Promise<void>
  saveRealPaperAttempt(paperId: string, result: RealPaperResult): Promise<RealPaperAttemptRecord>
  listRealPaperAttempts(paperId?: string): Promise<RealPaperAttemptRecord[]>
  explainRealPaperQuestion(request: RealPaperAiAnalysisRequest): Promise<RealPaperAiAnalysisRecord>
  getBoardAnswerReview(contextKey: string): Promise<BoardAnswerReviewRecord | null>
  reviewBoardAnswer(request: BoardAnswerReviewRequest): Promise<BoardAnswerReviewRecord>
  testAiVisionConnection(): Promise<{ message: string }>
  analyzeStudyImage(request: StudyImageAnalyzeRequest): Promise<StudyImageAnalysis>
  listUserTips(): Promise<UserTipRecord[]>
  saveUserTip(input: UserTipInput): Promise<UserTipRecord>
  deleteUserTip(tipId: string): Promise<void>
  listImageAnswerCards(): Promise<ImageAnswerCardRecord[]>
  saveImageAnswerCard(input: ImageAnswerCardInput): Promise<ImageAnswerCardRecord>
  deleteImageAnswerCard(cardId: string): Promise<void>
  openExternal(url: string): Promise<boolean>
  speakWord(text: string, accent: 'us' | 'uk'): Promise<boolean>
  openRealExamSource(fileName: string): Promise<boolean>
}

export interface ErrorShape {
  code: string
  message: string
}
