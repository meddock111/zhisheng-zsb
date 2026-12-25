<script setup lang="ts">
import { computed, nextTick, onActivated, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { CircleAlert, Clock3, FileCheck2, FileText, LoaderCircle, Play, ShieldAlert, Sparkles, Trash2, Upload } from 'lucide-vue-next'
import { SUBJECTS } from '@shared/catalog'
import { AI_PAPER_BLUEPRINTS, getAiPaperBlueprint } from '@shared/aiPaperBlueprints'
import { gradeRealPaperObjective, labelForKind, validateRealPaperInput } from '@shared/realPaper'
import type {
  BoardAnswerReviewRecord,
  BoardDocument,
  Difficulty,
  RealPaperAnswer,
  RealPaperAiAnalysisRecord,
  RealPaperAttemptRecord,
  RealPaperInput,
  RealPaperQuestion,
  RealPaperRecord,
  RealPaperResult
} from '@shared/types'
import WhiteboardCanvas from './WhiteboardCanvas.vue'
import BoardAnswerModal from './BoardAnswerModal.vue'
import MathContent from './MathContent.vue'
import rawExamSources from '../../../../data/real-exam-sources.json'
import { friendlyError } from '@/lib/format'
import { GREEK_SYMBOLS, MATH_OPERATOR_SYMBOLS } from '@/lib/mathSymbols'

interface ExamSourceDocument { kind: string; label: string; fileName: string }
interface ExamSourcePaper {
  id: string
  year: number
  subject: string
  variant: string | null
  title: string
  note: string
  documents: ExamSourceDocument[]
}
const examSources = (rawExamSources as unknown as { papers: ExamSourcePaper[] }).papers
const examSourceFileCount = examSources.reduce((total, paper) => total + (paper.documents?.length ?? 0), 0)
const emit = defineEmits<{ toast: [payload: { type: 'info' | 'success' | 'warning' | 'error'; message: string }] }>()

const papers = ref<RealPaperRecord[]>([])
const attempts = ref<RealPaperAttemptRecord[]>([])
const loading = ref(true)
const error = ref('')
const importText = ref('')
const importError = ref('')
const preview = ref<RealPaperInput | null>(null)
const granted = ref(false)
const importing = ref(false)
const showImport = ref(false)
const showAi = ref(false)
const aiTemplateId = ref(AI_PAPER_BLUEPRINTS[0]?.id ?? '')
const aiDifficulty = ref<Difficulty>(3)
const aiBusy = ref(false)
const aiError = ref('')
const aiTemplate = computed(() => getAiPaperBlueprint(aiTemplateId.value))
const showLibrary = ref(false)
const sourceSubject = ref('all')
const sourceYear = ref('all')
const sourceError = ref('')
const openingSourceFile = ref('')
const sourceYears = [...new Set(examSources.map((paper) => paper.year))].sort((a, b) => b - a)
const filteredSources = computed(() => {
  const order: Record<string, number> = { math: 0, english: 1, computer: 2, chinese: 3 }
  return examSources
    .filter((paper) => sourceSubject.value === 'all' || paper.subject === sourceSubject.value)
    .filter((paper) => sourceYear.value === 'all' || paper.year === Number(sourceYear.value))
    .slice()
    .sort((a, b) => b.year - a.year || (order[a.subject] ?? 9) - (order[b.subject] ?? 9) || (a.variant ?? '').localeCompare(b.variant ?? ''))
})

const activePaper = ref<RealPaperRecord | null>(null)
const stage = ref<'list' | 'exam' | 'result'>('list')
const answers = reactive<Record<string, RealPaperAnswer>>({})
const selfScores = reactive<Record<string, number>>({})
const startedAt = ref('')
const remainingSeconds = ref(0)
const autoSubmitted = ref(false)
const result = ref<RealPaperResult | null>(null)
const saving = ref(false)
const saved = ref(false)
const examStartedMs = ref(0)
const scratchOpenId = ref('')
const scratchBoards = reactive<Record<string, BoardDocument>>({})
const scratchRevisions = reactive<Record<string, number>>({})
const scratchSaveStates = reactive<Record<string, 'saved' | 'saving' | 'error'>>({})
const aiAnalyses = reactive<Record<string, RealPaperAiAnalysisRecord>>({})
const aiAnalysisLoading = reactive<Record<string, boolean>>({})
const aiAnalysisErrors = reactive<Record<string, string>>({})
type BoardCanvasHandle = {
  flush: () => Promise<boolean>
  captureAnswerImage?: () => Promise<{ dataUrl: string; width: number; height: number }>
}
const scratchCanvasRefs = new Map<string, BoardCanvasHandle>()
const boardAnswerOpen = ref(false)
const boardAnswerQuestion = ref<RealPaperQuestion | null>(null)
const boardAnswerPending = ref<{ dataUrl: string; width: number; height: number } | null>(null)
const boardAnswerReview = ref<BoardAnswerReviewRecord | null>(null)
const boardAnswerBusy = ref(false)
const boardAnswerError = ref('')
let tickHandle: number | null = null

const IMPORT_EXAMPLE = `{
  "title": "2027 山东专升本高等数学（一）模拟样卷（示例，不是真题）",
  "subject": "math", "year": 2027, "province": "山东",
  "durationMinutes": 120, "totalScore": 10,
  "sourceTitle": "示例文件（请替换为你有权使用的真题）",
  "sourceUrl": null,
  "license": "示例模板；真正导入时必须写明授权依据",
  "sections": [
    {
      "title": "一、选择题", "instructions": "每小题 5 分",
      "questions": [
        { "number": "1", "typeLabel": "选择题", "kind": "single_choice",
          "stem": "这是示例题干。", "options": ["A 选项", "B 选项", "C 选项", "D 选项"],
          "answer": "A", "score": 5, "explanation": "示例解析。" }
      ]
    },
    {
      "title": "二、解答题", "instructions": "写出必要步骤",
      "questions": [
        { "number": "2", "typeLabel": "计算题", "kind": "subjective",
          "stem": "这是主观题示例。", "answer": "参考答案：……", "score": 5, "explanation": "评分参考。" }
      ]
    }
  ]
}`

const subjectName = (code: string): string => SUBJECTS.find((subject) => subject.code === code)?.name ?? code
const previewScores = computed(() => {
  if (!preview.value) return { count: 0, sum: 0 }
  let count = 0
  let sum = 0
  for (const section of preview.value.sections) for (const question of section.questions) { count += 1; sum += question.score }
  return { count, sum }
})
const activeQuestions = computed<RealPaperQuestion[]>(() => activePaper.value?.sections.flatMap((section) => section.questions) ?? [])
const answeredCount = computed(() => activeQuestions.value.filter((question) => isAnswered(question)).length)
const subjectiveMax = computed(() => activeQuestions.value.filter((question) => question.kind === 'subjective').reduce((sum, question) => sum + question.score, 0))

function latestAttempt(paperId: string): RealPaperAttemptRecord | null {
  return attempts.value.find((attempt) => attempt.paperId === paperId) ?? null
}

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const [paperList, attemptList] = await Promise.all([window.studyApi.listRealPapers(), window.studyApi.listRealPaperAttempts()])
    papers.value = paperList
    attempts.value = attemptList
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    loading.value = false
  }
}

function useImportText(text: string, sourceName = ''): void {
  importError.value = ''
  preview.value = null
  granted.value = false
  try {
    const parsed = JSON.parse(text) as unknown
    const checked = validateRealPaperInput(parsed)
    if (!checked.paper) {
      importError.value = checked.errors.join('；')
      return
    }
    preview.value = checked.paper
    importText.value = text
    if (sourceName) importText.value = text
  } catch (caught) {
    importError.value = `JSON 解析失败：${friendlyError(caught)}`
  }
}

async function onImportFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  useImportText(await file.text(), file.name)
  input.value = ''
}

function checkPasted(): void {
  useImportText(importText.value)
}

async function importPaper(): Promise<void> {
  if (!preview.value || importing.value) return
  if (!granted.value) {
    importError.value = '请勾选声明：你拥有这份真题卷的合法使用权，并愿意对来源与授权负责。'
    return
  }
  importing.value = true
  importError.value = ''
  try {
    const plain = JSON.parse(JSON.stringify(preview.value)) as RealPaperInput
    const paper = await window.studyApi.importRealPaper(plain)
    papers.value = [paper, ...papers.value]
    showImport.value = false
    importText.value = ''
    preview.value = null
    granted.value = false
    emit('toast', { type: 'success', message: '真题卷已导入本地。请核对来源、许可与题型；本应用不会把它当成官方发布。' })
  } catch (caught) {
    importError.value = friendlyError(caught)
  } finally {
    importing.value = false
  }
}

async function generateAiPaper(): Promise<void> {
  if (aiBusy.value) return
  const template = getAiPaperBlueprint(aiTemplateId.value)
  if (!template) {
    aiError.value = '请选择一个真题结构模板'
    return
  }
  aiBusy.value = true
  aiError.value = ''
  try {
    const generated = await window.studyApi.generateAiPaper({ templateId: template.id, difficulty: aiDifficulty.value })
    const checked = validateRealPaperInput(generated)
    if (!checked.paper) throw new Error(checked.errors.join('；'))
    const plain = JSON.parse(JSON.stringify(checked.paper)) as RealPaperInput
    const paper = await window.studyApi.importRealPaper(plain)
    papers.value = [paper, ...papers.value]
    showAi.value = false
    emit('toast', { type: 'success', message: `AI 整套仿真卷已生成（非真题）：${template.name}，共 ${template.questionCount} 题，${template.totalScore} 分；已自动查重并重出重复题。` })
  } catch (caught) {
    aiError.value = friendlyError(caught)
  } finally {
    aiBusy.value = false
  }
}

function sourceVariant(paper: ExamSourcePaper): string {
  if (paper.subject !== 'math') return subjectName(paper.subject)
  return `高数（${paper.variant === '1' ? '一' : paper.variant === '2' ? '二' : '三'}）`
}

async function openExamSource(fileName: string): Promise<void> {
  openingSourceFile.value = fileName
  sourceError.value = ''
  try {
    await window.studyApi.openRealExamSource(fileName)
  } catch (caught) {
    sourceError.value = friendlyError(caught)
  } finally {
    openingSourceFile.value = ''
  }
}

async function removePaper(paper: RealPaperRecord): Promise<void> {
  if (!window.confirm(`确定删除「${paper.title}」及它的本地成绩记录吗？删除后不可恢复。`)) return
  try {
    await window.studyApi.deleteRealPaper(paper.id)
    await reload()
    emit('toast', { type: 'info', message: '真题卷及其成绩记录已删除。' })
  } catch (caught) {
    emit('toast', { type: 'error', message: friendlyError(caught) })
  }
}

function isAnswered(question: RealPaperQuestion): boolean {
  const value = answers[question.id]
  if (question.kind === 'true_false') return typeof value === 'boolean'
  if (question.kind === 'multiple_choice') return Array.isArray(value) && value.length > 0
  return value !== null && value !== undefined && String(value).trim() !== ''
}

function toggleMultiple(questionId: string, key: string): void {
  const current = Array.isArray(answers[questionId]) ? [...(answers[questionId] as string[])] : []
  answers[questionId] = current.includes(key) ? current.filter((item) => item !== key) : [...current, key].sort()
}

function textAnswer(questionId: string): string {
  const value = answers[questionId]
  return typeof value === 'string' ? value : ''
}

function setTextAnswer(questionId: string, event: Event): void {
  answers[questionId] = (event.target as HTMLInputElement | HTMLTextAreaElement).value
}

const symbolQuestionId = ref<string | null>(null)

function toggleRealSymbolPalette(questionId: string): void {
  symbolQuestionId.value = symbolQuestionId.value === questionId ? null : questionId
}

function insertRealSymbol(questionId: string, text: string): void {
  const input = document.getElementById(`real-fill-${questionId}`) as HTMLInputElement | null
  const current = input?.value ?? textAnswer(questionId)
  const start = input?.selectionStart ?? current.length
  const end = input?.selectionEnd ?? current.length
  const next = current.slice(0, start) + text + current.slice(end)
  answers[questionId] = next
  void nextTick(() => {
    const el = document.getElementById(`real-fill-${questionId}`) as HTMLInputElement | null
    if (!el) return
    el.focus()
    const caret = Math.min(next.length, start + text.length)
    el.setSelectionRange(caret, caret)
  })
}

function clearScratchAndAnalysis(): void {
  scratchOpenId.value = ''
  for (const key of Object.keys(scratchBoards)) delete scratchBoards[key]
  for (const key of Object.keys(scratchRevisions)) delete scratchRevisions[key]
  for (const key of Object.keys(scratchSaveStates)) delete scratchSaveStates[key]
  for (const key of Object.keys(aiAnalyses)) delete aiAnalyses[key]
  for (const key of Object.keys(aiAnalysisLoading)) delete aiAnalysisLoading[key]
  for (const key of Object.keys(aiAnalysisErrors)) delete aiAnalysisErrors[key]
  scratchCanvasRefs.clear()
  boardAnswerOpen.value = false
  boardAnswerQuestion.value = null
  boardAnswerPending.value = null
  boardAnswerReview.value = null
  boardAnswerBusy.value = false
  boardAnswerError.value = ''
}

function scratchBoardFor(questionId: string): BoardDocument {
  if (!scratchBoards[questionId]) {
    scratchBoards[questionId] = { schemaVersion: 1, background: 'grid', items: [] }
  }
  return scratchBoards[questionId]
}

function toggleScratch(questionId: string): void {
  scratchOpenId.value = scratchOpenId.value === questionId ? '' : questionId
  if (scratchOpenId.value) scratchBoardFor(questionId)
  else {
    boardAnswerOpen.value = false
    boardAnswerPending.value = null
    boardAnswerError.value = ''
  }
}

async function saveScratch(questionId: string, board: BoardDocument): Promise<{ revision: number; updatedAt: string }> {
  scratchBoards[questionId] = board
  const revision = (scratchRevisions[questionId] ?? 0) + 1
  scratchRevisions[questionId] = revision
  scratchSaveStates[questionId] = 'saved'
  return { revision, updatedAt: new Date().toISOString() }
}

function setScratchCanvasRef(questionId: string, element: unknown): void {
  if (element) scratchCanvasRefs.set(questionId, element as BoardCanvasHandle)
  else scratchCanvasRefs.delete(questionId)
}

function realPaperReferenceAnswerText(question: RealPaperQuestion): string {
  const answer = question.answer
  if (answer === null || answer === undefined) return ''
  if (typeof answer === 'boolean') return answer ? '正确' : '错误'
  if (Array.isArray(answer)) return answer.join('、')
  return String(answer)
}

function resultOptionItems(question: RealPaperQuestion): Array<{ key: string; text: string }> {
  if (question.kind === 'single_choice' || question.kind === 'multiple_choice') return question.options || []
  if (question.kind === 'true_false') {
    return [
      { key: 'true', text: '正确' },
      { key: 'false', text: '错误' }
    ]
  }
  return []
}

function resultCorrectKeys(question: RealPaperQuestion): string[] {
  const answer = question.answer
  if (Array.isArray(answer)) return answer.map(String)
  if (typeof answer === 'boolean') return [answer ? 'true' : 'false']
  if (typeof answer === 'string' && (question.kind === 'single_choice' || question.kind === 'multiple_choice')) return [answer]
  return []
}

function resultSelectedKeys(question: RealPaperQuestion): string[] {
  const answer = result.value?.answers?.[question.id] ?? answers[question.id]
  if (Array.isArray(answer)) return answer.map(String)
  if (typeof answer === 'boolean') return [answer ? 'true' : 'false']
  if (typeof answer === 'string') return [answer]
  return []
}

function resultJudge(question: RealPaperQuestion): { text: string; className: string } {
  if (!activePaper.value) return { text: '错误/未作答', className: 'bad' }
  const answer = result.value?.answers?.[question.id] ?? answers[question.id] ?? null
  const grade = gradeRealPaperObjective(activePaper.value, { [question.id]: answer })
  if (grade.objectiveCorrect > 0) return { text: '正确', className: 'ok' }
  if (grade.objectivePartial > 0) return { text: '少选得1分', className: 'partial' }
  return { text: '错误/未作答', className: 'bad' }
}

function scratchAnswerContext(question: RealPaperQuestion): string {
  return activePaper.value ? `paper:${activePaper.value.id}:${question.id}` : ''
}

async function openScratchAnswer(question: RealPaperQuestion): Promise<void> {
  if (!activePaper.value || activePaper.value.subject !== 'math') return
  boardAnswerQuestion.value = question
  boardAnswerError.value = ''
  boardAnswerBusy.value = false
  try {
    const existing = await window.studyApi.getBoardAnswerReview(scratchAnswerContext(question))
    if (existing) {
      boardAnswerReview.value = existing
      boardAnswerPending.value = null
      boardAnswerOpen.value = true
      return
    }
  } catch {
    // 读取旧审核失败时按首次提交处理。
  }
  boardAnswerReview.value = null
  await prepareScratchAnswerResubmit()
}

async function prepareScratchAnswerResubmit(): Promise<void> {
  const question = boardAnswerQuestion.value
  if (!question) return
  boardAnswerError.value = ''
  try {
    const handle = scratchCanvasRefs.get(question.id)
    if (!handle?.captureAnswerImage) throw new Error('画板还没有准备好，请稍后再试')
    const ok = await handle.flush()
    if (!ok) throw new Error('画板尚未保存成功，请稍等后再提交画板答案')
    const image = await handle.captureAnswerImage()
    boardAnswerPending.value = image
    boardAnswerOpen.value = true
  } catch (error) {
    emit('toast', { type: 'error', message: friendlyError(error) })
  }
}

function discardBoardAnswer(): void {
  if (boardAnswerBusy.value) return
  boardAnswerOpen.value = false
  boardAnswerPending.value = null
  boardAnswerError.value = ''
}

function closeBoardAnswer(): void {
  boardAnswerOpen.value = false
  if (!boardAnswerBusy.value) {
    boardAnswerPending.value = null
    boardAnswerError.value = ''
  }
}

async function saveBoardAnswer(): Promise<void> {
  const question = boardAnswerQuestion.value
  const paper = activePaper.value
  const pending = boardAnswerPending.value
  if (!question || !paper || !pending || boardAnswerBusy.value) return
  boardAnswerBusy.value = true
  boardAnswerError.value = ''
  try {
    const record = await window.studyApi.reviewBoardAnswer({
      contextKey: scratchAnswerContext(question),
      questionId: question.id,
      subject: paper.subject,
      questionStem: question.stem,
      questionMaterial: question.material ?? null,
      referenceAnswer: realPaperReferenceAnswerText(question),
      referenceExplanation: question.explanation || '',
      imageDataUrl: pending.dataUrl
    })
    boardAnswerReview.value = record
    boardAnswerPending.value = null
    boardAnswerOpen.value = true
    emit('toast', { type: 'success', message: '画板答案已保存，AI 审核完成。' })
  } catch (error) {
    boardAnswerError.value = friendlyError(error)
  } finally {
    boardAnswerBusy.value = false
  }
}

async function explainQuestionWithAi(question: RealPaperQuestion): Promise<void> {
  if (!activePaper.value || aiAnalysisLoading[question.id]) return
  aiAnalysisLoading[question.id] = true
  aiAnalysisErrors[question.id] = ''
  try {
    aiAnalyses[question.id] = await window.studyApi.explainRealPaperQuestion({
      paperId: activePaper.value.id,
      questionId: question.id,
      studentAnswer: answers[question.id] ?? null
    })
  } catch (caught) {
    aiAnalysisErrors[question.id] = friendlyError(caught)
  } finally {
    aiAnalysisLoading[question.id] = false
  }
}

function stopTimer(): void {
  if (tickHandle !== null) window.clearInterval(tickHandle)
  tickHandle = null
}

function tick(): void {
  if (stage.value !== 'exam') return
  const elapsed = Date.now() - examStartedMs.value
  remainingSeconds.value = Math.max(0, Math.ceil((activePaper.value?.durationMinutes ?? 0) * 60 - elapsed / 1000))
  if (remainingSeconds.value <= 0) finish(true)
}

function startPaper(paper: RealPaperRecord): void {
  activePaper.value = paper
  clearScratchAndAnalysis()
  for (const key of Object.keys(answers)) delete answers[key]
  for (const key of Object.keys(selfScores)) delete selfScores[key]
  result.value = null
  saved.value = false
  autoSubmitted.value = false
  startedAt.value = new Date().toISOString()
  examStartedMs.value = Date.now()
  remainingSeconds.value = paper.durationMinutes * 60
  stage.value = 'exam'
  stopTimer()
  tickHandle = window.setInterval(tick, 1000)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function finish(auto = false): void {
  if (!activePaper.value || stage.value !== 'exam') return
  stopTimer()
  scratchOpenId.value = ''
  autoSubmitted.value = auto
  const grade = gradeRealPaperObjective(activePaper.value, answers)
  const selfScore = Object.values(selfScores).reduce((sum, value) => sum + (Number.isFinite(value) ? value : 0), 0)
  result.value = {
    paperId: activePaper.value.id,
    startedAt: startedAt.value,
    finishedAt: new Date().toISOString(),
    durationMs: Math.max(0, Date.now() - examStartedMs.value),
    ...grade,
    selfScore,
    totalScore: grade.objectiveScore + selfScore,
    answers: JSON.parse(JSON.stringify(answers)) as Record<string, RealPaperAnswer>,
    selfScores: JSON.parse(JSON.stringify(selfScores)) as Record<string, number>,
    autoSubmitted: auto
  }
  stage.value = 'result'
  saved.value = false
  if (auto) emit('toast', { type: 'warning', message: '考试时间到，真题卷已自动交卷；主观题参考答案与自评可继续查看。' })
}

function refreshResult(): void {
  if (!result.value || !activePaper.value) return
  let selfScore = 0
  for (const question of activeQuestions.value) {
    if (question.kind !== 'subjective') continue
    const raw = Number(selfScores[question.id])
    const value = Number.isFinite(raw) ? Math.min(question.score, Math.max(0, raw)) : 0
    selfScores[question.id] = value
    selfScore += value
  }
  result.value.selfScore = selfScore
  result.value.totalScore = result.value.objectiveScore + selfScore
}

async function saveAttempt(): Promise<void> {
  if (!result.value || !activePaper.value || saving.value) return
  refreshResult()
  saving.value = true
  try {
    const plain = JSON.parse(JSON.stringify(result.value)) as RealPaperResult
    const savedAttempt = await window.studyApi.saveRealPaperAttempt(activePaper.value.id, plain)
    attempts.value = [savedAttempt, ...attempts.value]
    saved.value = true
    emit('toast', { type: 'success', message: `成绩已保存：${result.value.totalScore} / ${result.value.maxScore}（主观题为你自评的参考分）。` })
  } catch (caught) {
    emit('toast', { type: 'error', message: friendlyError(caught) })
  } finally {
    saving.value = false
  }
}

function backToList(): void {
  stopTimer()
  clearScratchAndAnalysis()
  stage.value = 'list'
  activePaper.value = null
  result.value = null
}

function formatRemaining(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}

function formatTime(milliseconds: number): string {
  const total = Math.max(0, Math.floor(milliseconds / 1000))
  return `${Math.floor(total / 60)} 分 ${total % 60} 秒`
}

onMounted(() => void reload())
onActivated(() => {
  if (!loading.value) void reload()
})
onBeforeUnmount(stopTimer)
</script>

<template>
  <div class="page-shell real-paper-page">
    <header class="page-heading">
      <div>
        <p class="page-kicker">REAL PAPERS &amp; AI PRACTICE · 真题卷</p>
        <h1 class="page-title">真题卷档案（真题原卷 + AI 整套仿真）</h1>
        <p class="page-desc">你提供的《山东专升本·历年真题合集》原卷已收入本页；<strong>2021–2025 的 20 套历年真题 + 2026年12月一模大学语文/高等数学（一）已全部按 PDF 全文抄录为可作答试卷（交卷后显示答案/解析，不用再开 PDF）</strong>；也可以点“AI 整套出卷”，<strong>点一次生成一整套</strong>按真题题型结构组织的 AI 原创仿真卷（非真题）。客观题自动判分，主观题显示参考答案并自评。</p>
      </div>
      <div class="heading-actions">
        <button class="btn btn-sm" type="button" @click="showLibrary = !showLibrary"><FileText :size="14" /> 真题原卷库（{{ examSources.length }} 套）</button>
        <button class="btn btn-ai" type="button" @click="showAi = !showAi"><Sparkles :size="15" /> AI 整套出卷</button>
        <button class="btn btn-primary" type="button" @click="showImport = !showImport"><Upload :size="15" /> {{ showImport ? '收起导入' : '导入授权真题卷' }}</button>
      </div>
    </header>

    <div class="real-paper-notice">
      <ShieldAlert :size="17" />
      <div><strong>原卷是你提供的资料；AI 出卷不是真题</strong><p>本页已内置你提供的《课程讲义_山东专升本·历年真题合集.zip》中保留的原卷（2021–2025；<strong>数学只保留高等数学（一）5 套，数二/数三已移除</strong>；英语/计算机/语文各5套；部分为回忆版、扫描版，原卷里的答案完整度因资料而异），仅供本机个人学习，请不要再次分发。山东省教育招生考试院 2027 要求没有样题且未授权复制，本应用不另行下载题库。右上角“AI 整套出卷”按所选真题的题型/题量/分值结构生成 <strong>AI 原创仿真卷</strong>（橙色标记“AI 原创 · 非真题”），题目不是真实考题，也不代表官方评分。</p></div>
    </div>

    <section v-if="showLibrary" class="real-source-library">
      <header>
        <div><p class="section-kicker">USER-PROVIDED TRUE EXAM PDFS</p><h3>真题原卷库 · {{ examSources.length }} 套 / {{ examSourceFileCount }} 份 PDF</h3></div>
        <FileText :size="20" />
      </header>
      <p class="source-library-note">来自你提供的《课程讲义_山东专升本·历年真题合集.zip》，已原样收入本机；点击对应按钮用<strong>系统 PDF 阅读器</strong>打开原卷/答案。扫描版或回忆版的清晰度、完整度以原 PDF 为准；本应用不重新分发。<strong>2021–2025 共 20 套：数学只保留高等数学（一）5 套，数二/数三已移除；</strong>英语/计算机/语文各 5 套。20 套均已全文抄录为上方“可作答试卷”，PDF 仅作原卷档案保留；2026年12月一模语文/高数一同样已全文抄录。</p>
      <div class="source-filters">
        <label>学科
          <select v-model="sourceSubject" aria-label="原卷库学科筛选">
            <option value="all">全部学科</option><option value="math">高等数学（一）</option><option value="english">英语</option><option value="computer">计算机</option><option value="chinese">大学语文</option>
          </select>
        </label>
        <label>年份
          <select v-model="sourceYear" aria-label="原卷库年份筛选">
            <option value="all">全部年份</option><option v-for="year in sourceYears" :key="year" :value="String(year)">{{ year }} 年</option>
          </select>
        </label>
        <span>显示 {{ filteredSources.length }} / {{ examSources.length }} 套</span>
      </div>
      <p v-if="sourceError" class="real-error"><CircleAlert :size="14" /> {{ sourceError }}</p>
      <div class="source-list">
        <article v-for="paper in filteredSources" :key="paper.id" class="source-row">
          <div class="source-year">{{ paper.year }}</div>
          <div class="source-main"><h4>{{ paper.title }}</h4><p>{{ sourceVariant(paper) }} · {{ paper.note }}</p></div>
          <div class="source-docs">
            <button v-for="doc in paper.documents" :key="doc.fileName" class="btn btn-sm" type="button" :disabled="openingSourceFile === doc.fileName" @click="openExamSource(doc.fileName)"><FileText :size="12" /> {{ openingSourceFile === doc.fileName ? '正在打开…' : `${doc.label} ↗` }}</button>
          </div>
        </article>
      </div>
    </section>

    <section v-if="showAi" class="real-ai-card">
      <header>
        <div><p class="section-kicker">WHOLE-PAPER AI GENERATOR</p><h3>AI 整套出卷 · 点一次生成一套</h3></div>
        <Sparkles :size="20" />
      </header>
      <p class="real-ai-desc">按真题的<strong>题型、题量、分值、大题顺序</strong>，一次生成整份 AI 原创仿真卷。整卷生成并校验通过后才会出现在列表中；不会一题一题弹出。题目均标注“AI 原创 · 非真题”。</p>
      <div class="real-ai-controls">
        <label>真题结构模板
          <select v-model="aiTemplateId" aria-label="AI 整套出卷模板" :disabled="aiBusy">
            <option v-for="item in AI_PAPER_BLUEPRINTS" :key="item.id" :value="item.id">{{ item.name }} · {{ item.questionCount }} 题 / {{ item.totalScore }} 分</option>
          </select>
        </label>
        <label>难度
          <select v-model.number="aiDifficulty" aria-label="AI 整套出卷难度" :disabled="aiBusy">
            <option :value="1">1 · 基础</option><option :value="2">2 · 较易</option><option :value="3">3 · 中等</option><option :value="4">4 · 较难</option><option :value="5">5 · 挑战</option>
          </select>
        </label>
        <button class="btn btn-primary" type="button" :disabled="aiBusy || !aiTemplate" @click="generateAiPaper"><LoaderCircle v-if="aiBusy" :size="15" class="spin" /><Sparkles v-else :size="15" /> {{ aiBusy ? '正在生成整卷…' : '生成一整套仿真卷' }}</button>
      </div>
      <p v-if="aiTemplate" class="real-ai-structure">{{ aiTemplate.durationMinutes }} 分钟 · {{ aiTemplate.totalScore }} 分 · {{ aiTemplate.questionCount }} 题：<span v-for="section in aiTemplate.sections" :key="section.title">{{ section.title }}（{{ section.groups.reduce((sum, group) => sum + group.scores.length, 0) }} 题） </span></p>
      <p v-if="aiBusy" class="real-ai-progress"><LoaderCircle :size="14" class="spin" /> 正在按「{{ aiTemplate?.name }}」生成整套卷子，内部会分大题多次调用 AI；整卷完成后一次性显示，请不要关闭页面。</p>
      <p v-if="aiError" class="real-error"><CircleAlert :size="14" /> {{ aiError }}</p>
      <p class="real-ai-hint">需要先在右上角设置中配置 OpenAI 兼容接口。AI 原题不会进入题库管理已审核题；它只作为“AI 原创 · 非真题”仿真卷供练习。题目事实、答案和评分参考仍需你核对。</p>
    </section>

    <section v-if="showImport" class="real-import-card">
      <header><div><p class="section-kicker">IMPORT AUTHORIZED PAPER</p><h3>导入真题卷文件（JSON）</h3></div><FileText :size="20" /></header>
      <div class="import-row">
        <input class="file-input" type="file" accept=".json,application/json" aria-label="选择真题卷 JSON 文件" @change="onImportFile" />
        <span>或粘贴 JSON 到下面，再点“校验内容”</span>
      </div>
      <textarea v-model="importText" class="import-json" spellcheck="false" aria-label="真题卷 JSON 内容" placeholder="粘贴 JSON：title、subject、year、durationMinutes、totalScore、sourceTitle、license、sections…" />
      <div class="import-actions">
        <button class="btn btn-sm" type="button" @click="checkPasted">校验内容</button>
        <button class="btn btn-sm" type="button" @click="useImportText(IMPORT_EXAMPLE)">填入格式示例（非真题）</button>
        <span>JSON 中每道题要有 kind、typeLabel、题干、答案/参考、分值；主观题 kind 填 subjective。</span>
      </div>
      <p v-if="importError" class="real-error"><CircleAlert :size="14" /> {{ importError }}</p>
      <div v-if="preview" class="import-preview">
        <strong>{{ preview.title }}</strong>
        <p>{{ subjectName(preview.subject) }} · {{ preview.year }} 年 · {{ preview.durationMinutes }} 分钟 · {{ previewScores.count }} 题 · {{ previewScores.sum }} 分 · 来源：{{ preview.sourceTitle }}</p>
        <p>许可：{{ preview.license }} {{ preview.sourceUrl ? `· ${preview.sourceUrl}` : '' }}</p>
        <div class="preview-sections"><span v-for="section in preview.sections" :key="section.title">{{ section.title }}（{{ section.questions.length }} 题）</span></div>
        <label class="grant-check"><input v-model="granted" type="checkbox" /> 我确认拥有该真题卷的合法使用权，并已核对来源、年份、答案、评分参考和分值；愿意对导入内容负责。</label>
        <button class="btn btn-primary" type="button" :disabled="importing || !granted" @click="importPaper"><LoaderCircle v-if="importing" :size="15" class="spin" /><FileCheck2 v-else :size="15" /> 导入本地真题卷</button>
      </div>
      <details class="import-format"><summary>查看 JSON 字段示例</summary><pre>{{ IMPORT_EXAMPLE }}</pre></details>
    </section>

    <template v-if="stage === 'list'">
      <div v-if="loading" class="real-empty"><LoaderCircle :size="22" class="spin" /> 正在读取本地真实考试卷…</div>
      <div v-else-if="error" class="real-empty error"><CircleAlert :size="22" /> {{ error }} <button class="btn btn-sm" type="button" @click="reload">重试</button></div>
      <div v-else-if="papers.length === 0" class="real-empty">
        <FileText :size="34" />
        <h2>还没有真题卷或 AI 仿真卷</h2>
        <p>本页不会把 AI 题或仿真题冒充真题。若你购买了含授权/许可的真题，或有可合法使用的学校内部卷、公开授权卷，请点右上角“导入授权真题卷”；也可以点“AI 出题”生成明确标注的 AI 原创仿真卷。</p>
        <div class="heading-actions"><button class="btn btn-ai" type="button" @click="showAi = true"><Sparkles :size="15" /> AI 整套出卷</button><button class="btn btn-primary" type="button" @click="showImport = true"><Upload :size="15" /> 导入我的授权真题卷</button></div>
      </div>
      <div v-else class="real-list">
        <article v-for="paper in papers" :key="paper.id" class="real-card">
          <header>
            <div><span class="subject-badge">{{ subjectName(paper.subject) }}</span><span v-if="paper.origin === 'ai'" class="ai-origin-badge">AI 原创 · 非真题</span><span class="year-badge">{{ paper.year }} · {{ paper.province || '未填写省份' }}</span></div>
            <button class="icon-btn" type="button" aria-label="删除真题卷" title="删除真题卷" @click="removePaper(paper)"><Trash2 :size="15" /></button>
          </header>
          <h2>{{ paper.title }}</h2>
          <p class="paper-meta">{{ paper.sections.length }} 个大题 · {{ paper.sections.reduce((sum, section) => sum + section.questions.length, 0) }} 题 · {{ paper.totalScore }} 分 · {{ paper.durationMinutes }} 分钟</p>
          <p class="paper-source">来源：{{ paper.sourceTitle }}<template v-if="paper.sourceUrl"> · {{ paper.sourceUrl }}</template></p>
          <p class="paper-license">许可：{{ paper.license }}</p>
          <div v-if="latestAttempt(paper.id)" class="last-score">最近成绩：{{ latestAttempt(paper.id)?.result.totalScore }} / {{ latestAttempt(paper.id)?.result.maxScore }}（客观 {{ latestAttempt(paper.id)?.result.objectiveScore }} + 自评 {{ latestAttempt(paper.id)?.result.selfScore }}）</div>
          <button class="btn btn-primary" type="button" @click="startPaper(paper)"><Play :size="15" /> 开始考试</button>
        </article>
      </div>
    </template>

    <section v-else-if="stage === 'exam' && activePaper" class="real-exam">
      <header class="real-exam-head">
        <div><p class="section-kicker">{{ activePaper.origin === 'ai' ? 'AI ORIGINAL PRACTICE PAPER · 非真题' : 'AUTHORIZED REAL PAPER' }} · {{ subjectName(activePaper.subject) }}</p><h2>{{ activePaper.title }}</h2><p>{{ activePaper.year }} 年 · {{ activePaper.durationMinutes }} 分钟 · {{ activePaper.totalScore }} 分 · 来源：{{ activePaper.sourceTitle }}</p></div>
        <div class="real-clock"><span>剩余时间</span><strong>{{ formatRemaining(remainingSeconds) }}</strong><button class="btn btn-primary btn-sm" type="button" @click="finish(false)">交卷</button></div>
      </header>
      <p class="real-exam-tip">已答 {{ answeredCount }} / {{ activeQuestions.length }} 题。每题可点“✍️ 演算板”打开草稿画板写字/打草稿（仅本场有效）；客观题交卷后自动判分；主观题交卷后给参考答案和评分参考，由你自评。倒计时到 0 自动交卷；本页不保存未交卷作答及草稿。</p>
      <div v-for="section in activePaper.sections" :key="section.title" class="real-section">
        <header><h3>{{ section.title }}</h3><p v-if="section.instructions">{{ section.instructions }}</p></header>
        <article v-for="question in section.questions" :key="question.id" class="real-question">
          <div class="question-head"><span class="q-number">{{ question.number }}</span><span class="type-tag">{{ question.typeLabel }}</span><button type="button" class="btn btn-sm scratch-toggle" :aria-expanded="scratchOpenId === question.id" @click="toggleScratch(question.id)">{{ scratchOpenId === question.id ? '收起演算板' : '✍️ 演算板' }}</button><span class="score-tag">{{ question.score }} 分</span></div>
          <div class="question-stem"><MathContent :text="question.stem" /></div>
          <div v-if="question.material" class="question-material"><MathContent :text="question.material" /></div>
          <div v-if="question.kind === 'single_choice'" class="real-options">
            <label v-for="option in question.options" :key="option.key"><input v-model="answers[question.id]" type="radio" :name="question.id" :value="option.key" /><b>{{ option.key }}.</b><MathContent :text="option.text" /></label>
          </div>
          <div v-else-if="question.kind === 'multiple_choice'" class="real-options">
            <label v-for="option in question.options" :key="option.key"><input type="checkbox" :checked="Array.isArray(answers[question.id]) && (answers[question.id] as string[]).includes(option.key)" @change="toggleMultiple(question.id, option.key)" /><b>{{ option.key }}.</b><MathContent :text="option.text" /></label>
          </div>
          <div v-else-if="question.kind === 'true_false'" class="real-options inline">
            <label><input v-model="answers[question.id]" type="radio" :name="question.id" :value="true" /> 正确</label>
            <label><input v-model="answers[question.id]" type="radio" :name="question.id" :value="false" /> 错误</label>
          </div>
          <template v-else-if="question.kind === 'fill_blank'">
            <div class="real-fill-row">
              <input :id="`real-fill-${question.id}`" :value="textAnswer(question.id)" class="real-fill" type="text" :aria-label="`第${question.number}题填空答案`" placeholder="填写答案" autocomplete="off" @input="setTextAnswer(question.id, $event)" />
              <button
                v-if="activePaper.subject === 'math'"
                type="button"
                class="real-symbol-toggle"
                :class="{ active: symbolQuestionId === question.id }"
                :aria-expanded="symbolQuestionId === question.id"
                :aria-controls="`real-symbol-palette-${question.id}`"
                :aria-label="`第${question.number}题数学符号键盘`"
                title="键盘打不出的希腊字母、ln、√、∞ 等符号，点这里插入到答案光标处"
                @mousedown.prevent
                @click="toggleRealSymbolPalette(question.id)"
              >Σ 数学符号</button>
            </div>
            <div v-if="activePaper.subject === 'math' && symbolQuestionId === question.id" :id="`real-symbol-palette-${question.id}`" class="real-symbol-palette" role="group" :aria-label="`第${question.number}题数学符号键盘`">
              <div class="real-symbol-head"><strong>数学符号键盘</strong><span>点一下插入到答案光标处；δ=delta（derta），α=alpha，β=beta，θ=theta，π=pi，√=根号，∞=无穷大</span></div>
              <div class="real-symbol-label">希腊字母</div>
              <div class="real-symbol-grid greek-grid">
                <button v-for="symbol in GREEK_SYMBOLS" :key="`real-greek-${symbol.label}`" type="button" class="real-symbol-key greek-key" :data-symbol="symbol.label" :title="`插入 ${symbol.label}（${symbol.name}）`" :aria-label="`插入 ${symbol.label} ${symbol.name}`" @mousedown.prevent @click="insertRealSymbol(question.id, symbol.label)"><b>{{ symbol.label }}</b><small>{{ symbol.short }}</small></button>
              </div>
              <div class="real-symbol-label">函数 · 运算 · 集合</div>
              <div class="real-symbol-grid operator-grid">
                <button v-for="symbol in MATH_OPERATOR_SYMBOLS" :key="`real-op-${symbol.label}`" type="button" class="real-symbol-key" :data-symbol="symbol.label" :title="`插入 ${symbol.label}（${symbol.name}）`" :aria-label="`插入 ${symbol.label} ${symbol.name}`" @mousedown.prevent @click="insertRealSymbol(question.id, symbol.label)">{{ symbol.label }}</button>
              </div>
            </div>
          </template>
          <textarea v-else :value="textAnswer(question.id)" class="real-subjective" rows="5" :aria-label="`第${question.number}题作答`" placeholder="写出你的解答或作文（本模块不自动评分，交卷后用参考答案自评）" @input="setTextAnswer(question.id, $event)" />
          <div v-if="scratchOpenId === question.id" class="real-scratch-panel" data-testid="real-scratch-panel">
            <div class="real-scratch-head"><strong>演算草稿 · 第 {{ question.number }} 题</strong><span>{{ scratchSaveStates[question.id] === 'saving' ? '保存中…' : scratchSaveStates[question.id] === 'error' ? '保存失败' : '本机草稿 · 仅本场有效' }}</span><button v-if="activePaper.subject === 'math'" type="button" class="btn btn-sm board-answer-trigger" @click="openScratchAnswer(question)">📤 画板答案</button></div>
            <div class="real-scratch-canvas">
              <WhiteboardCanvas
                :key="`${activePaper.id}-${question.id}`"
                :ref="(element) => setScratchCanvasRef(question.id, element)"
                :item-id="`real-scratch-${activePaper.id}-${question.id}`"
                :initial-board="scratchBoardFor(question.id)"
                :locked="false"
                :file-base="`知升-真题卷-第${question.number}题-演算`"
                :palm-rejection="true"
                :save-handler="(board) => saveScratch(question.id, board)"
                @board-change="scratchBoards[question.id] = $event"
                @save-state="scratchSaveStates[question.id] = $event.state"
                @toast="emit('toast', $event)"
              />
            </div>
          </div>
        </article>
      </div>
      <div class="real-foot-actions"><button class="btn btn-primary" type="button" @click="finish(false)">交卷并看参考答案</button><button class="btn" type="button" @click="backToList">放弃本次考试</button></div>
    </section>

    <section v-else-if="stage === 'result' && result && activePaper" class="real-result">
      <header class="real-result-head">
        <div><p class="section-kicker">RESULT · {{ autoSubmitted ? '到点自动交卷' : '已交卷' }}</p><h2>{{ activePaper.title }}</h2><p>用时 {{ formatTime(result.durationMs) }}</p></div>
        <div class="score-box"><span>当前总分</span><strong>{{ result.totalScore }}<small> / {{ result.maxScore }}</small></strong><em>客观 {{ result.objectiveScore }} + 自评 {{ result.selfScore }}</em></div>
      </header>
      <p class="score-explain">客观题：{{ result.objectiveCorrect }} / {{ result.objectiveTotal }} 全对，<template v-if="result.objectivePartial">另有 {{ result.objectivePartial }} 题少选得 1 分，</template>得 {{ result.objectiveScore }} / {{ result.objectiveMax }} 分。多选题：少选得 1 分，选错/多选或未选 0 分，全对得满分。主观题满分 {{ result.subjectiveMax }}；请按参考答案与评分参考自评后填写分数。{{ result.autoSubmitted ? '本场到点自动交卷，未作答按未得分处理。' : '' }}</p>
      <p class="result-ai-intro">每题下方可点“生成 AI 解析”：原解析告诉你答案，AI 再讲<strong>为什么这样做</strong>、<strong>能用什么公式/结论快速解答</strong>（需要先在设置中配置 AI 接口；AI 内容仅供参考，不是官方评分）。</p>
      <div v-for="section in activePaper.sections" :key="section.title" class="real-section result-section">
        <header><h3>{{ section.title }}</h3></header>
        <article v-for="question in section.questions" :key="question.id" class="real-question result-question">
          <div class="question-head"><span class="q-number">{{ question.number }}</span><span class="type-tag">{{ question.typeLabel }}</span><span class="score-tag">{{ question.score }} 分</span></div>
          <div class="question-stem"><MathContent :text="question.stem" /></div>
          <div v-if="resultOptionItems(question).length" class="result-options" data-testid="real-result-options">
            <div
              v-for="option in resultOptionItems(question)"
              :key="option.key"
              class="result-option"
              :class="{
                'is-correct': resultCorrectKeys(question).includes(option.key),
                'is-selected': resultSelectedKeys(question).includes(option.key)
              }"
            >
              <span class="result-option-key">{{ option.key === 'true' ? '✓' : option.key === 'false' ? '✕' : option.key }}</span>
              <span class="result-option-text"><MathContent :text="option.text" /></span>
              <span class="result-option-tags">
                <em v-if="resultCorrectKeys(question).includes(option.key)" class="tag-correct">正确答案</em>
                <em v-if="resultSelectedKeys(question).includes(option.key)" class="tag-selected">你的选择</em>
              </span>
            </div>
          </div>
          <div v-if="question.kind !== 'subjective'" class="result-answer-line">
            <span>你的答案：<b>{{ Array.isArray(answers[question.id]) ? (answers[question.id] as string[]).join('、') : question.kind === 'true_false' ? (answers[question.id] === true ? '正确' : answers[question.id] === false ? '错误' : '未答') : (answers[question.id] ?? '未答') }}</b></span>
            <span>参考答案：<b>{{ Array.isArray(question.answer) ? question.answer.join('、') : question.kind === 'true_false' ? (question.answer === true ? '正确' : '错误') : question.answer }}</b></span>
            <span class="judge" :class="resultJudge(question).className">{{ resultJudge(question).text }}</span>
          </div>
          <div v-if="question.explanation" class="result-explain"><strong>解析 / 评分参考</strong><MathContent :text="question.explanation" /></div>
          <details class="result-reference"><summary>查看参考答案</summary><div><MathContent :text="String(question.answer ?? '（未提供）')" /></div></details>
          <div class="result-ai" data-testid="real-paper-ai-analysis">
            <div class="result-ai-head">
              <strong><Sparkles :size="14" /> AI 解析 · 为什么这样做 / 用什么公式快解</strong>
              <button type="button" class="btn btn-sm btn-ai" :disabled="aiAnalysisLoading[question.id]" @click="explainQuestionWithAi(question)">
                <LoaderCircle v-if="aiAnalysisLoading[question.id]" :size="14" class="spin" />
                {{ aiAnalysisLoading[question.id] ? 'AI 解析生成中…' : aiAnalyses[question.id] ? '重新生成 AI 解析' : '生成 AI 解析（为什么 / 快速公式）' }}
              </button>
            </div>
            <p class="result-ai-hint">只发送本题题干、参考答案、原解析和你的作答；不发送整张卷。AI 讲解是参考，不是官方评分。</p>
            <p v-if="aiAnalysisErrors[question.id]" class="feedback bad">{{ aiAnalysisErrors[question.id] }}</p>
            <div v-if="aiAnalyses[question.id]" class="ai-analysis-body">
              <h4>为什么这么做</h4>
              <MathContent :text="aiAnalyses[question.id].content.why" />
              <h4>可用的快速公式 / 结论</h4>
              <ul><li v-for="(formula, formulaIndex) in aiAnalyses[question.id].content.formulas" :key="formulaIndex"><MathContent :text="formula" /></li></ul>
              <h4>快速解答步骤</h4>
              <ol><li v-for="(step, stepIndex) in aiAnalyses[question.id].content.steps" :key="stepIndex"><MathContent :text="step" /></li></ol>
              <p class="hint">{{ aiAnalyses[question.id].provider }} · {{ aiAnalyses[question.id].model }} 生成；AI 参考，不是官方答案，请对照原解析核对。</p>
            </div>
          </div>
          <div v-if="question.kind === 'subjective'" class="self-score-row"><label>我的自评：<input v-model.number="selfScores[question.id]" type="number" min="0" :max="question.score" step="0.5" :aria-label="`第${question.number}题自评分`" @input="refreshResult" /> / {{ question.score }} 分</label><span>对照参考答案与评分参考，给自己一个不过高也不过低的分数。</span></div>
        </article>
      </div>
      <div class="real-foot-actions"><button class="btn btn-primary" type="button" :disabled="saving || saved" @click="saveAttempt"><LoaderCircle v-if="saving" :size="15" class="spin" /><FileCheck2 v-else :size="15" /> {{ saved ? '已保存成绩' : '保存成绩到档案' }}</button><button class="btn" type="button" @click="backToList">返回真题卷档案</button></div>
      <p v-if="saved" class="saved-tip">成绩已保存到本地档案。每次保存都会新增一条历史记录；本模块不做排名、不上传云端。</p>
    </section>

    <BoardAnswerModal
      :open="boardAnswerOpen"
      :question-stem="boardAnswerQuestion?.stem ?? ''"
      :image-data-url="boardAnswerPending?.dataUrl ?? boardAnswerReview?.imageDataUrl ?? ''"
      :review="boardAnswerReview"
      :pending="Boolean(boardAnswerPending)"
      :busy="boardAnswerBusy"
      :error="boardAnswerError"
      @close="closeBoardAnswer"
      @save="saveBoardAnswer"
      @discard="discardBoardAnswer"
      @resubmit="prepareScratchAnswerResubmit"
    />

  </div>
</template>

<style scoped>
.real-paper-page { overflow-y: auto; }
.heading-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }
.btn-ai { border-color: #d6b779; background: #fff4dc; color: #76551f; }
.btn-ai:hover { background: #ffedca; }
.real-ai-card { margin-bottom: 14px; padding: 15px 18px; border: 1px solid #d8bd8d; border-radius: 13px; background: #fffaf0; }
.real-ai-card > header { display: flex; align-items: center; justify-content: space-between; color: #8a682f; }
.real-ai-card h3 { margin: 2px 0 4px; color: #5b4421; font-family: var(--serif); font-size: 18px; }
.real-ai-desc { margin: 2px 0 9px; color: #7c6d56; font-size: 10.5px; line-height: 1.8; }
.real-ai-controls { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 9px; }
.real-ai-controls label { display: flex; flex-direction: column; gap: 4px; min-width: 190px; color: #8a7350; font-size: 9.5px; font-weight: 600; }
.real-ai-controls label:last-of-type { min-width: 100px; flex: 0 0 auto; }
.real-ai-controls select { height: 34px; padding: 0 8px; border: 1px solid #d6c3a4; border-radius: 8px; background: #fffdf8; color: #4f5c4e; font-size: 11px; }
.real-ai-controls .btn { min-height: 34px; font-size: 11px; }
.real-ai-structure { margin: 9px 0 0; color: #7c6b53; font-size: 10px; line-height: 1.75; }
.real-ai-structure span + span::before { content: '· '; color: #ad9a80; }
.real-ai-progress { display: flex; align-items: center; gap: 5px; margin: 7px 0 0; color: #7f6334; font-size: 10px; }
.real-ai-hint { margin: 7px 0 0; color: #a2937c; font-size: 9.5px; line-height: 1.75; }
.real-source-library { margin-bottom: 14px; padding: 15px 18px; border: 1px solid #cdd9cb; border-radius: 13px; background: #f7fbf6; }
.real-source-library > header { display: flex; align-items: center; justify-content: space-between; color: #4d735f; }
.real-source-library h3 { margin: 2px 0 2px; color: #355949; font-family: var(--serif); font-size: 18px; }
.source-library-note { margin: 3px 0 8px; color: #778773; font-size: 10px; line-height: 1.8; }
.source-filters { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 8px; margin-bottom: 7px; }
.source-filters label { display: flex; flex-direction: column; gap: 3px; color: #718370; font-size: 9px; font-weight: 600; }
.source-filters select { height: 31px; min-width: 125px; padding: 0 7px; border: 1px solid #c7d8c8; border-radius: 7px; background: #fffefa; color: #4e6355; font-size: 10px; }
.source-filters > span { margin-left: auto; color: #8a9c8b; font-size: 9px; }
.source-list { display: flex; max-height: 420px; flex-direction: column; overflow-y: auto; border: 1px solid #dce7db; border-radius: 9px; background: #fffefa; }
.source-row { display: grid; grid-template-columns: 42px minmax(0, 1fr) auto; align-items: center; gap: 9px; padding: 8px 10px; border-bottom: 1px solid #eaf1e9; }
.source-row:last-child { border-bottom: 0; }
.source-year { color: #6b8c74; font-family: var(--mono); font-size: 12px; font-weight: 700; }
.source-main h4 { margin: 0; color: #4b6153; font-family: var(--serif); font-size: 12px; line-height: 1.5; }
.source-main p { margin: 1px 0 0; color: #99a593; font-size: 9px; line-height: 1.6; }
.source-docs { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; }
.source-docs .btn { min-height: 27px; padding: 3px 7px; font-size: 9px; white-space: nowrap; }
.ai-origin-badge { margin-left: 6px; padding: 2px 6px; border: 1px solid #d6ae6b; border-radius: 5px; background: #fff1d5; color: #825b20; font-size: 8.5px; font-weight: 700; }
.real-paper-notice { display: flex; align-items: flex-start; gap: 9px; margin-bottom: 13px; padding: 11px 13px; border: 1px solid #ddc9ae; border-radius: 11px; background: #fbf4e7; color: #75644f; }
.real-paper-notice svg { flex: 0 0 auto; margin-top: 2px; color: #9d7a4e; }
.real-paper-notice strong { font-family: var(--serif); font-size: 13px; }
.real-paper-notice p { margin: 3px 0 0; font-size: 10.5px; line-height: 1.8; }
.real-import-card { margin-bottom: 14px; padding: 16px 18px; border: 1px solid var(--line); border-radius: 13px; background: #fffdf8; }
.real-import-card > header { display: flex; justify-content: space-between; color: #7d6543; }
.real-import-card h3 { margin: 2px 0 8px; font-family: var(--serif); font-size: 18px; }
.section-kicker { margin: 0; color: #a18a65; font-family: var(--mono); font-size: 8px; font-weight: 700; letter-spacing: .12em; }
.import-row { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 7px; color: #8c7c67; font-size: 10px; }
.file-input { padding: 5px 7px; border: 1px dashed #b9a88c; border-radius: 8px; background: #fbf5e9; font-size: 10px; }
.import-json { width: 100%; height: 150px; padding: 9px; border: 1px solid #d9cebc; border-radius: 8px; background: #faf6ed; color: #455149; font-family: var(--mono); font-size: 10px; line-height: 1.65; }
.import-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin-top: 8px; color: #958772; font-size: 9.5px; }
.real-error { display: flex; align-items: flex-start; gap: 5px; margin: 8px 0 0; padding: 8px 10px; border: 1px solid #e4bcb2; border-radius: 8px; background: #fbede7; color: #89372b; font-size: 10px; line-height: 1.7; overflow-wrap: anywhere; }
.import-preview { margin-top: 10px; padding: 11px 12px; border: 1px solid #cdddc9; border-radius: 9px; background: #f5faf5; color: #456251; font-size: 10.5px; line-height: 1.75; }
.import-preview > strong { font-family: var(--serif); font-size: 15px; }
.import-preview p { margin: 2px 0; }
.preview-sections { display: flex; flex-wrap: wrap; gap: 5px; margin: 6px 0; }
.preview-sections span { padding: 2px 6px; border: 1px solid #cbdccd; border-radius: 5px; background: #fffefa; font-size: 9px; }
.grant-check { display: flex; align-items: flex-start; gap: 5px; margin: 7px 0; font-size: 10px; line-height: 1.65; }
.import-format { margin-top: 9px; color: #887963; font-size: 10px; }
.import-format pre { max-height: 250px; overflow: auto; padding: 9px; border-radius: 7px; background: #f7f1e5; font-family: var(--mono); font-size: 9px; line-height: 1.6; white-space: pre; }
.real-empty { display: flex; min-height: 270px; align-items: center; flex-direction: column; justify-content: center; gap: 7px; padding: 30px; border: 1px dashed #d9cdbc; border-radius: 13px; color: #a0937e; text-align: center; }
.real-empty h2 { margin: 5px 0 0; font-family: var(--serif); color: #6f624f; font-size: 20px; }
.real-empty p { max-width: 600px; margin: 0 0 8px; color: #8d806d; font-size: 10.5px; line-height: 1.85; }
.real-empty.error { color: var(--danger); }
.real-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.real-card { padding: 15px 16px; border: 1px solid var(--line); border-radius: 12px; background: #fffdf9; }
.real-card > header { display: flex; align-items: center; justify-content: space-between; }
.subject-badge { padding: 2px 7px; border-radius: 5px; background: #e6efe9; color: #326256; font-size: 9px; font-weight: 700; }
.year-badge { margin-left: 6px; color: #9a8a71; font-family: var(--mono); font-size: 9px; }
.real-card h2 { margin: 8px 0 4px; font-family: var(--serif); font-size: 17px; }
.paper-meta { margin: 0; color: #806f59; font-size: 10px; }
.paper-source, .paper-license { margin: 4px 0 0; color: #988a76; font-size: 9.5px; line-height: 1.7; overflow-wrap: anywhere; }
.last-score { margin: 7px 0; color: #55634f; font-size: 10px; }
.real-exam, .real-result { display: flex; flex-direction: column; gap: 12px; }
.real-exam-head, .real-result-head { display: flex; align-items: center; justify-content: space-between; gap: 15px; padding: 14px 16px; border: 1px solid #d6c8b1; border-radius: 12px; background: linear-gradient(105deg, #fffdf6, #f8f1e4); }
.real-exam-head h2, .real-result-head h2 { margin: 2px 0 2px; font-family: var(--serif); font-size: 21px; }
.real-exam-head p:last-child, .real-result-head p:last-child { margin: 0; color: #938570; font-size: 9.5px; }
.real-clock { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
.real-clock span { color: #8f7d62; font-size: 9px; }
.real-clock strong { min-width: 68px; color: #6c4721; font-family: var(--mono); font-size: 22px; }
.real-exam-tip { margin: 0; padding: 8px 11px; border-radius: 8px; background: #f6f1e6; color: #7e725f; font-size: 10px; line-height: 1.75; }
.real-section { padding: 14px 16px; border: 1px solid var(--line); border-radius: 12px; background: #fffdf9; }
.real-section > header { margin-bottom: 4px; }
.real-section h3 { margin: 0; font-family: var(--serif); font-size: 17px; }
.real-section > header p { margin: 2px 0 0; color: #94836b; font-size: 10px; }
.real-question { padding: 12px 0; border-top: 1px solid #ede5d8; }
.real-question:first-of-type { border-top: 0; }
.question-head { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.q-number { display: inline-flex; min-width: 23px; height: 23px; align-items: center; justify-content: center; border-radius: 6px; background: #e8efe9; color: #325f52; font-family: var(--mono); font-size: 10px; font-weight: 700; }
.type-tag { padding: 2px 6px; border: 1px solid #ded1bc; border-radius: 5px; color: #7e6a4c; font-size: 9px; }
.score-tag { margin-left: auto; color: #a18c70; font-family: var(--mono); font-size: 9px; }
.question-stem { margin: 7px 0 5px; color: #2e4239; font-family: var(--serif); font-size: 14px; line-height: 1.9; }
.question-stem :deep(.math-content) { font-size: 14px; line-height: 1.9; }
.question-material { margin: 5px 0 7px; padding: 8px 10px; border-left: 3px solid #c6b79f; border-radius: 0 6px 6px 0; background: #faf6ed; color: #566158; font-size: 11px; line-height: 1.8; }
.real-options { display: flex; flex-direction: column; gap: 5px; margin-top: 5px; }
.real-options label { display: flex; align-items: flex-start; gap: 6px; padding: 6px 8px; border: 1px solid #e4dbcd; border-radius: 7px; background: #fffefa; color: #46534c; font-size: 12px; line-height: 1.7; cursor: pointer; }
.real-options label:hover { border-color: #b8a482; background: #fbf7ef; }
.real-options input { margin-top: 4px; }
.real-options b { color: #8a6c45; }
.real-options.inline { flex-direction: row; }
.real-options.inline label { flex: 1; }
.real-fill { width: min(500px, 100%); height: 34px; margin-top: 5px; padding: 0 9px; border: 1px solid #d8cdbb; border-radius: 8px; background: #fffefa; color: #394940; font-size: 12px; }
.real-fill-row { display: flex; align-items: center; gap: 6px; width: min(500px, 100%); margin-top: 5px; }
.real-fill-row .real-fill { flex: 1; min-width: 0; margin-top: 0; }
.real-symbol-toggle { flex: 0 0 auto; height: 34px; padding: 0 9px; border: 1px solid #c9bda9; border-radius: 8px; background: #fbf6ec; color: #5b5142; font-size: 12px; cursor: pointer; white-space: nowrap; }
.real-symbol-toggle.active { border-color: #2f7460; background: #e9f4ef; color: #265c4c; }
.real-symbol-palette { width: min(620px, 100%); margin-top: 6px; padding: 9px 10px; border: 1px solid #cfc3ae; border-radius: 10px; background: #fffdf8; }
.real-symbol-head { display: flex; flex-wrap: wrap; gap: 3px 10px; align-items: baseline; margin-bottom: 6px; }
.real-symbol-head strong { font-size: 12px; color: #4a4033; }
.real-symbol-head span { font-size: 10px; color: #8a7a66; }
.real-symbol-label { margin: 6px 0 3px; font-size: 11px; color: #8a7a66; }
.real-symbol-grid { display: flex; flex-wrap: wrap; gap: 4px; }
.real-symbol-key { min-width: 32px; height: 31px; padding: 0 5px; border: 1px solid #d9ceb9; border-radius: 7px; background: #fff; color: #3d493e; font-size: 12px; cursor: pointer; }
.real-symbol-key:hover { border-color: #2f7460; background: #f2faf6; }
.real-symbol-key.greek-key { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; min-width: 38px; height: 42px; line-height: 1.05; }
.real-symbol-key.greek-key b { font-size: 16px; font-weight: 600; }
.real-symbol-key.greek-key small { font-size: 8px; color: #8b7a64; }
@media (max-width: 720px) { .real-fill-row { width: 100%; } .real-symbol-toggle { padding: 0 7px; font-size: 11px; } }
.real-subjective { width: 100%; margin-top: 5px; padding: 9px; resize: vertical; border: 1px solid #d8cdbb; border-radius: 8px; background: #fffefa; color: #394940; font-size: 12px; line-height: 1.75; }
.real-foot-actions { display: flex; flex-wrap: wrap; gap: 8px; padding-bottom: 18px; }
.score-box { display: flex; align-items: flex-end; flex-direction: column; flex: 0 0 auto; }
.score-box span { color: #8d7b64; font-size: 9px; }
.score-box strong { color: #2d5145; font-family: var(--serif); font-size: 35px; line-height: 1.1; }
.score-box small { color: #958873; font-family: var(--sans); font-size: 11px; font-weight: 400; }
.score-box em { color: #a08c71; font-size: 9px; font-style: normal; }
.score-explain { margin: 0; color: #7f735f; font-size: 10.5px; line-height: 1.8; }
.result-answer-line { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; margin-top: 6px; color: #756953; font-size: 10.5px; }
.result-answer-line b { color: #3e554a; }
.result-options { display: flex; flex-direction: column; gap: 5px; margin: 8px 0 2px; }
.result-option { display: flex; align-items: flex-start; gap: 7px; padding: 6px 8px; border: 1px solid #e4dacb; border-radius: 8px; background: #fffdf8; color: #4c5b52; font-size: 11px; line-height: 1.7; }
.result-option.is-correct { border-color: #a9cdb7; background: #f0f8f2; }
.result-option.is-selected { box-shadow: inset 3px 0 0 #7e9dc0; }
.result-option-key { flex: 0 0 auto; display: inline-flex; width: 21px; height: 21px; align-items: center; justify-content: center; border-radius: 6px; background: #f0eadf; color: #7c633e; font-family: var(--mono); font-size: 10px; font-weight: 700; }
.result-option.is-correct .result-option-key { background: #dcefe1; color: #2d6a4c; }
.result-option-text { min-width: 0; flex: 1; overflow-x: auto; }
.result-option-tags { display: inline-flex; flex: 0 0 auto; flex-wrap: wrap; justify-content: flex-end; gap: 4px; }
.result-option-tags em { padding: 1px 5px; border-radius: 4px; font-size: 9px; font-style: normal; font-weight: 700; white-space: nowrap; }
.result-option-tags .tag-correct { background: #dcefe1; color: #2d6a4c; }
.result-option-tags .tag-selected { background: #e4edf8; color: #3f6187; }
.judge { padding: 2px 6px; border-radius: 5px; font-size: 9px; font-weight: 700; }
.judge.ok { background: #e1f0e5; color: #2f6a4b; }.judge.bad { background: #f8e8e2; color: #8d4333; }.judge.partial { background: #fff1cc; color: #8a6415; }
.result-explain, .result-reference { margin-top: 7px; padding: 8px 10px; border-radius: 8px; background: #f7f3e9; color: #5e645a; font-size: 10.5px; line-height: 1.8; }
.result-explain strong { display: block; margin-bottom: 2px; color: #6c5a40; font-size: 10px; }
.result-reference summary { cursor: pointer; color: #6d5a3f; }
.result-reference div { margin-top: 5px; }
.self-score-row { display: flex; align-items: center; flex-wrap: wrap; gap: 7px 12px; margin-top: 7px; color: #746750; font-size: 10px; }
.self-score-row input { width: 70px; height: 28px; margin-left: 3px; padding: 0 5px; border: 1px solid #d5c6ae; border-radius: 6px; background: #fffefa; }
.self-score-row span { color: #9b8c76; }
.saved-tip { color: #5d7662; font-size: 10px; }
.scratch-toggle { padding: 2px 7px; border-color: #cbb997; background: #fff8e7; color: #70552f; font-size: 9px; }
.real-scratch-panel { margin-top: 9px; padding: 8px; border: 1px solid #d8c9b3; border-radius: 10px; background: #fbf6ea; }
.real-scratch-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; color: #7b6645; }
.real-scratch-head strong { font-size: 10.5px; }
.real-scratch-head span { color: #9c8a69; font-size: 9px; }
.real-scratch-head .board-answer-trigger { margin-left: auto; padding: 3px 8px; font-size: 9px; }
.real-scratch-canvas { height: 380px; border: 1px solid #d5c7b1; border-radius: 8px; overflow: hidden; background: #f6f1e8; }
.result-ai-intro { margin: 5px 0 10px; color: #7a6545; font-size: 10.5px; line-height: 1.8; }
.result-ai { margin-top: 8px; padding: 9px 10px; border: 1px solid #d8bb83; border-radius: 9px; background: #fffaf0; }
.result-ai-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 7px; }
.result-ai-head strong { display: inline-flex; align-items: center; gap: 5px; color: #6d5228; font-size: 10.5px; }
.result-ai-hint { margin: 4px 0; color: #948161; font-size: 9px; line-height: 1.7; }
.ai-analysis-body { margin-top: 6px; color: #4d584e; font-size: 10.5px; line-height: 1.8; }
.ai-analysis-body h4 { margin: 8px 0 2px; color: #775b2c; font-size: 10.5px; }
.ai-analysis-body ul, .ai-analysis-body ol { margin: 2px 0; padding-left: 20px; }
.ai-analysis-body li { margin: 2px 0; }
@media (max-width: 1050px) { .real-list { grid-template-columns: 1fr; } .real-exam-head, .real-result-head { flex-wrap: wrap; } }
</style>
