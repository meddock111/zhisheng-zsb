<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ChevronLeft, ClipboardList, LoaderCircle, PanelRightOpen, RefreshCw } from 'lucide-vue-next'
import type {
  AnswerValue,
  AppOverview,
  AttemptItemRecord,
  AttemptRecord,
  BoardAnswerReviewRecord,
  BoardDocument,
  ExamResult,
  ExamSessionInfo,
  ExamStartRequest,
  PracticePayload,
  QuestionRecord,
  SubjectCode
} from '@shared/types'
import { answerShapeError, formatAnswer } from '@shared/grading'
import QuestionPanel from './QuestionPanel.vue'
import BoardPanel from './BoardPanel.vue'
import BoardAnswerModal from './BoardAnswerModal.vue'
import StatusBar from './StatusBar.vue'
import AnswerSheetModal from './AnswerSheetModal.vue'
import BaseModal from './BaseModal.vue'
import { clamp, friendlyError } from '@/lib/format'

type ToastPayload = { type: 'info' | 'success' | 'warning' | 'error'; message: string }

const props = withDefaults(
  defineProps<{
    overview: AppOverview
    active: boolean
    keyboardBlocked?: boolean
  }>(),
  { keyboardBlocked: false }
)

const emit = defineEmits<{
  changed: []
  toast: [payload: ToastPayload]
  openChapters: []
}>()

const loading = ref(true)
const switching = ref(false)
const loadError = ref('')
const attempt = ref<AttemptRecord | null>(null)
const questions = ref<QuestionRecord[]>([])
const currentIndex = ref(0)
const bookmarkedIds = ref<Set<string>>(new Set())
const flaggedIds = ref<Set<string>>(new Set())
const submitting = ref(false)
const elapsedMs = ref(0)
const sheetOpen = ref(false)
const rightCollapsed = ref(false)
const rightFullscreen = ref(false)
const activeTab = ref<'board' | 'analysis'>('board')
const splitPct = ref(65)
const practiceMainRef = ref<HTMLElement | null>(null)
const boardPanelRef = ref<{
  flush: () => Promise<boolean>
  captureAnswerImage?: () => Promise<{ dataUrl: string; width: number; height: number }>
} | null>(null)
const exam = ref<ExamSessionInfo | null>(null)
const examRemainingMs = ref<number | null>(null)
const examResult = ref<ExamResult | null>(null)
const examSubmitting = ref(false)

const answerSaving = ref(false)
const answerError = ref<string | null>(null)
const lastSavedAt = ref<string | null>(null)
const boardSaveState = ref<'saved' | 'saving' | 'error'>('saved')
const boardSaveError = ref<string | null>(null)
const boardSavedAt = ref<string | null>(null)
const boardAnswerOpen = ref(false)
const boardAnswerPending = ref<{ dataUrl: string; width: number; height: number } | null>(null)
const boardAnswerReview = ref<BoardAnswerReviewRecord | null>(null)
const boardAnswerBusy = ref(false)
const boardAnswerError = ref('')
const boardAnswerAutoSubmitted = ref(false)
let boardAnswerLoadToken = 0

let draftTimer: number | null = null
let pendingDraft: { itemId: string; answer: AnswerValue } | null = null
let draftPromise: Promise<boolean> | null = null
let timerHandle: number | null = null
let pendingDeltaMs = 0
let timerFlushPromise: Promise<void> | null = null
let resizing = false

const currentItem = computed<AttemptItemRecord | null>(() => attempt.value?.items[currentIndex.value] ?? null)
const attemptItems = computed<AttemptItemRecord[]>(() => attempt.value?.items ?? [])
const currentQuestion = computed<QuestionRecord | null>(() => {
  const item = currentItem.value
  if (!item) return null
  return questions.value.find((question) => question.id === item.questionId) ?? null
})
const completedCount = computed(() => attempt.value?.items.filter((item) => item.submittedAt !== null).length ?? 0)
const bookmarked = computed(() => (currentQuestion.value ? bookmarkedIds.value.has(currentQuestion.value.id) : false))
const flagged = computed(() => (currentQuestion.value ? flaggedIds.value.has(currentQuestion.value.id) : false))
const fileBase = computed(() =>
  currentQuestion.value
    ? `知升-第${String(currentIndex.value + 1).padStart(2, '0')}题-${currentQuestion.value.id}`
    : '知升画板'
)
const latestSavedAt = computed(() => {
  const values = [lastSavedAt.value, boardSavedAt.value].filter((value): value is string => Boolean(value))
  return values.length > 0 ? values.sort().at(-1) ?? null : null
})
const saveState = computed<'saved' | 'saving' | 'error'>(() => {
  if (answerError.value || boardSaveError.value) return 'error'
  if (answerSaving.value || submitting.value || boardSaveState.value === 'saving') return 'saving'
  return 'saved'
})
const saveErrorText = computed(() => answerError.value ?? boardSaveError.value ?? '')
const showWorkspace = computed(() => Boolean(attempt.value && currentItem.value && currentQuestion.value))
const boardAnswerContextKey = computed(() =>
  currentQuestion.value?.subject === 'math' ? `practice:${currentQuestion.value.id}` : ''
)

function clearDraftTimer(): void {
  if (draftTimer !== null) {
    window.clearTimeout(draftTimer)
    draftTimer = null
  }
}

function cloneAnswer(answer: AnswerValue): AnswerValue {
  return Array.isArray(answer) ? [...answer] : answer
}

function hasAnswer(question: QuestionRecord, answer: AnswerValue | null): boolean {
  return answer !== null && answerShapeError(question, answer) === null
}

function firstUnansweredIndex(payload: PracticePayload): number {
  const index = payload.attempt.items.findIndex((item) => item.submittedAt === null)
  return index >= 0 ? index : 0
}

function applyPayload(payload: PracticePayload): void {
  clearDraftTimer()
  pendingDraft = null
  draftPromise = null
  pendingDeltaMs = 0
  timerFlushPromise = null
  attempt.value = payload.attempt
  questions.value = payload.questions
  exam.value = payload.exam ?? null
  examResult.value = null
  examRemainingMs.value = exam.value ? Math.max(0, new Date(exam.value.deadlineAt).getTime() - Date.now()) : null
  currentIndex.value = firstUnansweredIndex(payload)
  elapsedMs.value = payload.attempt.elapsedMs
  answerSaving.value = false
  answerError.value = null
  boardSaveState.value = 'saved'
  boardSaveError.value = null
  boardSavedAt.value = null
  lastSavedAt.value = payload.attempt.updatedAt
  submitting.value = false
  sheetOpen.value = false
  rightCollapsed.value = false
  rightFullscreen.value = false
  const item = currentItem.value
  activeTab.value = item?.submittedAt ? 'analysis' : 'board'
}

async function refreshMarks(): Promise<void> {
  try {
    const marks = await window.studyApi.getMarks()
    bookmarkedIds.value = new Set(marks.bookmarkedIds)
    flaggedIds.value = new Set(marks.flaggedIds)
  } catch (error) {
    emit('toast', { type: 'warning', message: `读取收藏与存疑标记失败：${friendlyError(error)}` })
  }
}

function findFirstChapter(): { subject: SubjectCode; chapter: string } | null {
  for (const subject of props.overview.subjects) {
    const selected = new Set(props.overview.learningProgress?.[subject.code] ?? [])
    const chapters = subject.chapters.filter((chapter) => selected.has(chapter.name))
    if (chapters.length === 0) continue
    if (subject.code === 'math') {
      const preferred = ['极限', '函数', '连续'].map((name) => chapters.find((chapter) => chapter.name === name)).find(Boolean)
      if (preferred) return { subject: subject.code, chapter: preferred.name }
    }
    return { subject: subject.code, chapter: chapters[0].name }
  }
  return null
}

async function initialize(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    let payload = await window.studyApi.getLatestActiveAttempt()
    if (!payload) {
      const first = findFirstChapter()
      if (first) payload = await window.studyApi.startChapterAttempt(first.subject, first.chapter, false)
    }
    if (payload) {
      applyPayload(payload)
      await refreshMarks()
    } else {
      attempt.value = null
      questions.value = []
    }
  } catch (error) {
    loadError.value = friendlyError(error)
    emit('toast', { type: 'error', message: `加载练习失败：${loadError.value}` })
  } finally {
    loading.value = false
  }
}

function flushAnswerDraft(): Promise<boolean> {
  clearDraftTimer()
  if (draftPromise) {
    return draftPromise.then((previousOk) => (pendingDraft ? flushAnswerDraft() : previousOk))
  }
  if (!pendingDraft) return Promise.resolve(true)
  const run = (async (): Promise<boolean> => {
    let ok = true
    while (pendingDraft) {
      const payload = pendingDraft
      pendingDraft = null
      const target = attempt.value?.items.find((item) => item.id === payload.itemId)
      if (!target || target.submittedAt) continue
      answerSaving.value = true
      try {
        await window.studyApi.saveAnswerDraft(payload.itemId, payload.answer)
        answerError.value = null
        lastSavedAt.value = new Date().toISOString()
      } catch (error) {
        if (!target.submittedAt) {
          answerError.value = friendlyError(error)
          if (!pendingDraft) pendingDraft = payload
          ok = false
          break
        }
      } finally {
        answerSaving.value = false
      }
    }
    return ok
  })()
  let tracked: Promise<boolean>
  tracked = run.finally(() => {
    if (draftPromise === tracked) draftPromise = null
  })
  draftPromise = tracked
  return tracked
}

function scheduleDraftSave(itemId: string, answer: AnswerValue): void {
  pendingDraft = { itemId, answer: cloneAnswer(answer) }
  clearDraftTimer()
  draftTimer = window.setTimeout(() => {
    draftTimer = null
    void flushAnswerDraft()
  }, 240)
}

function onAnswerChange(value: AnswerValue): void {
  const item = currentItem.value
  const question = currentQuestion.value
  if (!item || !question || item.submittedAt || submitting.value) return
  let normalized = value
  if (question.type === 'fill_blank' && (normalized === null || (typeof normalized === 'string' && normalized.trim() === ''))) {
    normalized = null
  }
  item.answer = normalized
  scheduleDraftSave(item.id, normalized)
}

async function flushTimer(): Promise<boolean> {
  while (timerFlushPromise) await timerFlushPromise
  const currentAttempt = attempt.value
  const item = currentItem.value
  if (!currentAttempt || !item || pendingDeltaMs <= 0) return pendingDeltaMs <= 0
  const payload = { attemptId: currentAttempt.id, itemId: item.id, deltaMs: pendingDeltaMs }
  pendingDeltaMs = 0
  let ok = true
  const run = (async () => {
    try {
      const result = await window.studyApi.heartbeat(payload)
      const target = attempt.value?.items.find((candidate) => candidate.id === payload.itemId)
      if (target) target.durationMs = result.durationMs
    } catch {
      pendingDeltaMs += payload.deltaMs
      ok = false
    }
  })()
  timerFlushPromise = run
  try {
    await run
  } finally {
    if (timerFlushPromise === run) timerFlushPromise = null
  }
  return ok
}

async function flushAllPending(): Promise<boolean> {
  const draftOk = await flushAnswerDraft()
  const timerOk = await flushTimer()
  let boardOk = true
  if (boardPanelRef.value) boardOk = await boardPanelRef.value.flush()
  return draftOk && timerOk && boardOk
}

function onTick(): void {
  if (!props.active || !attempt.value || document.hidden) return
  elapsedMs.value += 1000
  pendingDeltaMs += 1000
  if (pendingDeltaMs >= 5000) void flushTimer()
  if (exam.value && attempt.value.status === 'active' && !exam.value.finishedAt) {
    examRemainingMs.value = Math.max(0, new Date(exam.value.deadlineAt).getTime() - Date.now())
    if (examRemainingMs.value <= 0 && !examSubmitting.value) void finishExam(true)
  }
}

function onBoardChange(board: BoardDocument): void {
  if (currentItem.value) currentItem.value.board = board
}

function onBoardSaveState(payload: { state: 'saving' | 'saved' | 'error'; at?: string; message?: string }): void {
  boardSaveState.value = payload.state
  if (payload.state === 'saved') {
    boardSaveError.value = null
    boardSavedAt.value = payload.at ?? new Date().toISOString()
  } else if (payload.state === 'error') {
    boardSaveError.value = payload.message ?? '画板保存失败'
  }
}

function onBoardToast(payload: ToastPayload): void {
  emit('toast', payload)
}

async function loadBoardAnswerReview(): Promise<void> {
  const token = ++boardAnswerLoadToken
  const contextKey = boardAnswerContextKey.value
  boardAnswerOpen.value = false
  boardAnswerPending.value = null
  boardAnswerError.value = ''
  boardAnswerBusy.value = false
  boardAnswerReview.value = null
  boardAnswerAutoSubmitted.value = false
  if (!contextKey) return
  try {
    const record = await window.studyApi.getBoardAnswerReview(contextKey)
    if (token === boardAnswerLoadToken) boardAnswerReview.value = record
  } catch {
    // 读取不到旧审核不影响做题；下次提交会重新生成。
  }
}

async function openBoardAnswer(): Promise<void> {
  if (!currentQuestion.value || currentQuestion.value.subject !== 'math') return
  boardAnswerError.value = ''
  if (boardAnswerReview.value) {
    boardAnswerPending.value = null
    boardAnswerOpen.value = true
    return
  }
  await prepareBoardAnswerResubmit()
}

async function prepareBoardAnswerResubmit(): Promise<void> {
  boardAnswerError.value = ''
  boardAnswerAutoSubmitted.value = false
  try {
    if (!boardPanelRef.value?.captureAnswerImage) throw new Error('画板还没有准备好，请稍后再试')
    const ok = await boardPanelRef.value.flush()
    if (!ok) throw new Error('画板尚未保存成功，请稍等后再提交画板答案')
    const image = await boardPanelRef.value.captureAnswerImage()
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
  const question = currentQuestion.value
  const item = currentItem.value
  const pending = boardAnswerPending.value
  if (!question || !item || !pending || boardAnswerBusy.value) return
  boardAnswerBusy.value = true
  boardAnswerError.value = ''
  boardAnswerAutoSubmitted.value = false
  try {
    const record = await window.studyApi.reviewBoardAnswer({
      contextKey: boardAnswerContextKey.value,
      questionId: question.id,
      subject: question.subject,
      questionStem: question.stem,
      questionMaterial: question.material,
      referenceAnswer: formatAnswer(question.type, question.answer, question.options),
      referenceExplanation: (question.explanationSteps ?? []).map((step) => `${step.title}：${step.content}`).join('\n'),
      imageDataUrl: pending.dataUrl
    })
    boardAnswerReview.value = record
    boardAnswerPending.value = null
    boardAnswerOpen.value = true
    const aiPassed = record.content.verdict === 'correct' && record.content.isCorrectExpression !== false
    if (aiPassed && !item.submittedAt) {
      // AI 判定核心式子/关键步骤正确：直接把标准答案作为本题作答提交，
      // 让“画板审核正确”真正完成这道题（而不是只保存一张审核图片）。
      const accepted = cloneAnswer(question.answer)
      item.answer = accepted
      scheduleDraftSave(item.id, accepted)
      const submitted = await submitCurrent()
      if (submitted) boardAnswerAutoSubmitted.value = true
    }
    if (!boardAnswerAutoSubmitted.value) {
      emit('toast', { type: 'success', message: '画板答案已保存，AI 审核完成。' })
    }
  } catch (error) {
    boardAnswerError.value = friendlyError(error)
  } finally {
    boardAnswerBusy.value = false
  }
}

function onActiveTab(tab: 'board' | 'analysis'): void {
  activeTab.value = tab
}

async function collapseRightPanel(): Promise<void> {
  if (rightCollapsed.value) return
  if (boardPanelRef.value) {
    const ok = await boardPanelRef.value.flush()
    if (!ok) {
      emit('toast', { type: 'error', message: '画板已改动但尚未保存成功，收起前请先重试保存。' })
      return
    }
  }
  rightFullscreen.value = false
  rightCollapsed.value = true
}

function expandRightPanel(): void {
  rightCollapsed.value = false
}

function toggleFullscreen(): void {
  if (rightCollapsed.value) rightCollapsed.value = false
  rightFullscreen.value = !rightFullscreen.value
}

async function goTo(index: number): Promise<void> {
  if (!attempt.value || switching.value || submitting.value) return
  if (index < 0 || index >= attempt.value.items.length || index === currentIndex.value) return
  const ok = await flushAllPending()
  if (!ok) {
    emit('toast', { type: 'error', message: '当前题目的作答、画板或计时尚未保存成功，已留在本题，请稍后重试。' })
    return
  }
  currentIndex.value = index
  const item = currentItem.value
  activeTab.value = item?.submittedAt ? 'analysis' : 'board'
}

function goPrev(): void {
  void goTo(currentIndex.value - 1)
}

function goNext(): void {
  void goTo(currentIndex.value + 1)
}

async function switchAttempt(loader: () => Promise<PracticePayload>): Promise<boolean> {
  if (switching.value) return false
  switching.value = true
  try {
    const ok = await flushAllPending()
    if (!ok) {
      emit('toast', { type: 'error', message: '当前作答或画板尚未保存成功，暂不能切换练习。请先重试保存。' })
      return false
    }
    const payload = await loader()
    applyPayload(payload)
    await refreshMarks()
    return true
  } catch (error) {
    emit('toast', { type: 'error', message: friendlyError(error) })
    return false
  } finally {
    switching.value = false
  }
}

async function startChapter(subject: SubjectCode, chapter: string, restart: boolean): Promise<boolean> {
  return switchAttempt(() => window.studyApi.startChapterAttempt(subject, chapter, restart))
}

async function startPool(mode: 'wrong' | 'favorite', restart: boolean): Promise<boolean> {
  return switchAttempt(() => window.studyApi.startPoolAttempt(mode, restart))
}

async function startReviewAttempt(restart: boolean): Promise<boolean> {
  return switchAttempt(() => window.studyApi.startReviewAttempt(restart))
}

async function startExam(request: ExamStartRequest): Promise<boolean> {
  const started = await switchAttempt(() => window.studyApi.startExamAttempt(request))
  if (started) {
    activeTab.value = 'board'
    emit('toast', { type: 'info', message: '试卷已生成并开始倒计时；到点会自动交卷。' })
    emit('changed')
  }
  return started
}

function formatRemaining(milliseconds: number | null): string {
  if (milliseconds === null) return '--:--'
  const total = Math.max(0, Math.floor(milliseconds / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const mm = String(minutes).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}

async function finishExam(autoSubmitted: boolean): Promise<void> {
  const currentAttempt = attempt.value
  if (!currentAttempt || !exam.value || !exam.value.attemptId || examSubmitting.value) return
  if (exam.value.finishedAt) return
  examSubmitting.value = true
  try {
    // Keep already-entered answers/board state; timed completion does not invent answers for blanks.
    await flushAllPending()
    const result = await window.studyApi.finishExamAttempt(currentAttempt.id, autoSubmitted)
    examResult.value = result
    exam.value = { ...exam.value, finishedAt: result.finishedAt, autoSubmitted: result.autoSubmitted }
    if (attempt.value) {
      attempt.value.status = 'completed'
      attempt.value.completedAt = result.finishedAt
    }
    emit('changed')
    emit('toast', {
      type: autoSubmitted ? 'warning' : 'success',
      message: autoSubmitted
        ? `已到考试截止时间，自动交卷。得分 ${result.score}，正确 ${result.correct}/${result.total}。`
        : `已交卷。得分 ${result.score}，正确 ${result.correct}/${result.total}。`
    })
  } catch (error) {
    emit('toast', { type: 'error', message: `交卷失败：${friendlyError(error)}` })
  } finally {
    examSubmitting.value = false
  }
}

async function submitCurrent(): Promise<boolean> {
  const item = currentItem.value
  const question = currentQuestion.value
  if (!item || !question || submitting.value || item.submittedAt) return false
  if (exam.value?.finishedAt) {
    emit('toast', { type: 'warning', message: '本场考试已交卷，不能继续提交；可在统计中查看结果。' })
    return false
  }
  if (!hasAnswer(question, item.answer)) {
    emit('toast', { type: 'warning', message: '请先作答再提交。' })
    return false
  }
  submitting.value = true
  try {
    const prepared = await flushAllPending()
    if (!prepared) {
      emit('toast', { type: 'error', message: '还有内容未保存成功，暂不能提交。请重试保存后再提交。' })
      return false
    }
    if (item.submittedAt) return true
    const result = await window.studyApi.submitAnswer(item.id, cloneAnswer(item.answer))
    Object.assign(item, result.item)
    activeTab.value = 'analysis'
    emit('changed')
    emit('toast', {
      type: result.isCorrect ? 'success' : 'warning',
      message: result.isCorrect ? '回答正确，已打开标准解析。' : '回答错误，已加入错题本；请查看错误定位与修改方法。'
    })
    return true
  } catch (error) {
    emit('toast', { type: 'error', message: `提交失败：${friendlyError(error)}` })
    return false
  } finally {
    submitting.value = false
  }
}

async function toggleBookmark(): Promise<void> {
  const question = currentQuestion.value
  if (!question) return
  try {
    const next = await window.studyApi.toggleBookmark(question.id)
    const nextSet = new Set(bookmarkedIds.value)
    if (next) nextSet.add(question.id)
    else nextSet.delete(question.id)
    bookmarkedIds.value = nextSet
    emit('changed')
  } catch (error) {
    emit('toast', { type: 'error', message: `收藏操作失败：${friendlyError(error)}` })
  }
}

async function toggleFlag(): Promise<void> {
  const question = currentQuestion.value
  if (!question) return
  try {
    const next = await window.studyApi.toggleFlag(question.id)
    const nextSet = new Set(flaggedIds.value)
    if (next) nextSet.add(question.id)
    else nextSet.delete(question.id)
    flaggedIds.value = nextSet
    emit('changed')
  } catch (error) {
    emit('toast', { type: 'error', message: `存疑标记失败：${friendlyError(error)}` })
  }
}

function onSelectFromSheet(index: number): void {
  void goTo(index)
}

function applyGlobalShortcut(event: KeyboardEvent): void {
  if (!props.active || props.keyboardBlocked || sheetOpen.value) return
  if (rightFullscreen.value && event.key === 'Escape') {
    rightFullscreen.value = false
    return
  }
  const target = event.target as HTMLElement | null
  if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
  const onNativeButton = Boolean(target?.closest('button, a, [role="button"]'))
  if (onNativeButton && (event.key === 'Enter' || event.key === ' ')) return
  if (event.ctrlKey || event.metaKey || event.altKey) return
  const question = currentQuestion.value

  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    goPrev()
    return
  }
  if (event.key === 'ArrowRight') {
    event.preventDefault()
    goNext()
    return
  }
  if (event.key === 'Enter') {
    event.preventDefault()
    void submitCurrent()
    return
  }
  if (event.key.toLowerCase() === 'f') {
    event.preventDefault()
    void toggleBookmark()
    return
  }
  if (!question) return
  if (/^[1-8]$/.test(event.key)) {
    const index = Number(event.key) - 1
    if ((question.type === 'single_choice' || question.type === 'multiple_choice') && index < question.options.length) {
      event.preventDefault()
      const key = question.options[index].key
      if (question.type === 'single_choice') {
        onAnswerChange(key)
      } else {
        const current = new Set(Array.isArray(currentItem.value?.answer) ? currentItem.value.answer : [])
        if (current.has(key)) current.delete(key)
        else current.add(key)
        onAnswerChange(current.size > 0 ? [...current].sort() : null)
      }
    } else if (question.type === 'true_false' && (event.key === '1' || event.key === '2')) {
      event.preventDefault()
      onAnswerChange(event.key === '1')
    }
  }
}

function onWindowKeydown(event: KeyboardEvent): void {
  applyGlobalShortcut(event)
}

function onResizeMove(event: PointerEvent): void {
  const element = practiceMainRef.value
  if (!element) return
  const rect = element.getBoundingClientRect()
  if (rect.width <= 0) return
  const maxPercent = Math.min(78, Math.max(55, ((rect.width - 400) / rect.width) * 100))
  splitPct.value = clamp(((event.clientX - rect.left) / rect.width) * 100, 55, maxPercent)
}

function stopResize(): void {
  if (!resizing) return
  resizing = false
  document.body.classList.remove('is-resizing-columns')
  window.removeEventListener('pointermove', onResizeMove)
  window.removeEventListener('pointerup', stopResize)
  window.removeEventListener('pointercancel', stopResize)
}

function startResize(event: PointerEvent): void {
  if (event.button !== 0 || rightCollapsed.value) return
  event.preventDefault()
  resizing = true
  document.body.classList.add('is-resizing-columns')
  window.addEventListener('pointermove', onResizeMove)
  window.addEventListener('pointerup', stopResize)
  window.addEventListener('pointercancel', stopResize)
  onResizeMove(event)
}

function nudgeSplit(delta: number): void {
  const element = practiceMainRef.value
  if (!element) return
  const rect = element.getBoundingClientRect()
  const maxPercent = Math.min(78, Math.max(55, ((rect.width - 400) / rect.width) * 100))
  splitPct.value = clamp(splitPct.value + delta, 55, maxPercent)
}

function onVisibilityChange(): void {
  if (document.visibilityState === 'hidden' && props.active) {
    void flushAnswerDraft()
    void flushTimer()
    if (boardPanelRef.value) void boardPanelRef.value.flush()
  }
}

watch(
  () => props.active,
  (isActive, wasActive) => {
    if (wasActive && !isActive) {
      void flushAnswerDraft()
      void flushTimer()
      if (boardPanelRef.value) void boardPanelRef.value.flush()
    }
  }
)

watch(
  boardAnswerContextKey,
  () => {
    void loadBoardAnswerReview()
  },
  { immediate: true }
)

onMounted(() => {
  window.addEventListener('keydown', onWindowKeydown)
  document.addEventListener('visibilitychange', onVisibilityChange)
  timerHandle = window.setInterval(onTick, 1000)
  void initialize()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onWindowKeydown)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  stopResize()
  if (timerHandle !== null) window.clearInterval(timerHandle)
  clearDraftTimer()
  void flushAnswerDraft()
  void flushTimer()
})

defineExpose({ startChapter, startPool, startReviewAttempt, startExam, initialize })
</script>

<template>
  <div class="practice-view">
    <div v-if="loading && !attempt" class="practice-loading">
      <div class="loading-mark">
        <LoaderCircle :size="26" class="spin" />
      </div>
      <p class="eyebrow">LOCAL FIRST · 本地优先</p>
      <h2>正在打开你的本地练习</h2>
      <p>读取 SQLite 题库、上次进度与画板自动保存记录…</p>
    </div>

    <div v-else-if="loadError && !attempt" class="practice-empty">
      <div class="empty-icon"><RefreshCw :size="27" /></div>
      <h2>本地练习暂时无法打开</h2>
      <p>{{ loadError }}</p>
      <button class="btn btn-primary" type="button" @click="initialize">
        <RefreshCw :size="16" />
        重试
      </button>
    </div>

    <div v-else-if="!showWorkspace" class="practice-empty">
      <div class="empty-icon"><PanelRightOpen :size="27" /></div>
      <h2>还没有可练习的题目</h2>
      <p>请先切换到“题库管理”，手动录入并确认入库，或重新启动应用以载入随包基础题库。</p>
    </div>

    <template v-else>
      <div v-if="exam" class="exam-bar" :class="{ expired: exam.finishedAt || (examRemainingMs ?? 1) <= 0 }">
        <div class="exam-bar-title">
          <ClipboardList :size="16" />
          <strong>{{ exam.title }}</strong>
          <span>{{ exam.kind === 'mock' ? '原创模拟卷' : exam.kind === 'smart' ? '智能组卷' : '限时训练' }} · 共 {{ attemptItems.length }} 题</span>
        </div>
        <div class="exam-bar-clock">
          <span>{{ exam.finishedAt ? '已交卷' : '剩余时间' }}</span>
          <strong>{{ exam.finishedAt ? '00:00' : formatRemaining(examRemainingMs) }}</strong>
          <button v-if="!exam.finishedAt" class="btn btn-sm" type="button" :disabled="examSubmitting" @click="finishExam(false)">
            {{ examSubmitting ? '交卷中…' : '提前交卷' }}
          </button>
          <button v-else class="btn btn-sm" type="button" disabled>已交卷</button>
        </div>
      </div>
      <main
        ref="practiceMainRef"
        class="workspace"
        :class="{ 'right-collapsed': rightCollapsed, 'is-switching': switching }"
        :style="{
          gridTemplateColumns: rightCollapsed ? 'minmax(0, 1fr)' : `minmax(0, calc(${splitPct}% - 3px)) 6px minmax(0, 1fr)`
        }"
      >
        <div class="left-pane">
          <QuestionPanel
            v-if="currentQuestion && currentItem"
            :question="currentQuestion"
            :item="currentItem"
            :index="currentIndex"
            :total="attemptItems.length"
            :completed-count="completedCount"
            :bookmarked="bookmarked"
            :flagged="flagged"
            :submitting="submitting"
            @answer="onAnswerChange"
            @submit="submitCurrent"
            @prev="goPrev"
            @next="goNext"
            @open-sheet="sheetOpen = true"
            @open-chapters="$emit('openChapters')"
            @toggle-bookmark="toggleBookmark"
            @toggle-flag="toggleFlag"
          />
        </div>

        <div
          v-if="!rightCollapsed"
          class="splitter"
          role="separator"
          aria-label="调整做题区与右侧面板宽度"
          aria-orientation="vertical"
          :aria-valuenow="Math.round(splitPct)"
          aria-valuemin="55"
          aria-valuemax="78"
          tabindex="0"
          title="拖动调整左右宽度"
          @pointerdown="startResize"
          @keydown.left.prevent="nudgeSplit(-2)"
          @keydown.right.prevent="nudgeSplit(2)"
        >
          <span />
        </div>

        <BoardPanel
          v-if="!rightCollapsed && currentQuestion && currentItem"
          ref="boardPanelRef"
          :question="currentQuestion"
          :item="currentItem"
          :index="currentIndex"
          :total="attemptItems.length"
          :active-tab="activeTab"
          :fullscreen="rightFullscreen"
          :file-base="fileBase"
          :has-board-answer-review="Boolean(boardAnswerReview)"
          :board-answer-busy="boardAnswerBusy"
          @update:active-tab="onActiveTab"
          @toggle-collapse="collapseRightPanel"
          @toggle-fullscreen="toggleFullscreen"
          @board-change="onBoardChange"
          @save-state="onBoardSaveState"
          @toast="onBoardToast"
          @open-board-answer="openBoardAnswer"
        />

        <button v-if="rightCollapsed" class="expand-right-tab" type="button" aria-label="展开画板与解析" @click="expandRightPanel">
          <PanelRightOpen :size="17" />
          <span>展开画板与解析</span>
          <ChevronLeft :size="14" />
        </button>

        <div v-if="switching" class="switching-veil">
          <LoaderCircle :size="22" class="spin" />
          正在切换练习…
        </div>
      </main>

      <StatusBar
        :elapsed-ms="elapsedMs"
        :save-state="saveState"
        :saved-at="latestSavedAt"
        :save-error="saveErrorText"
      />

      <AnswerSheetModal
        :open="sheetOpen"
        :items="attemptItems"
        :questions="questions"
        :current-index="currentIndex"
        @close="sheetOpen = false"
        @select="onSelectFromSheet"
      />

      <BoardAnswerModal
        :open="boardAnswerOpen"
        :question-stem="currentQuestion?.stem ?? ''"
        :image-data-url="boardAnswerPending?.dataUrl ?? boardAnswerReview?.imageDataUrl ?? ''"
        :review="boardAnswerReview"
        :pending="Boolean(boardAnswerPending)"
        :busy="boardAnswerBusy"
        :error="boardAnswerError"
        :auto-submitted="boardAnswerAutoSubmitted"
        @close="closeBoardAnswer"
        @save="saveBoardAnswer"
        @discard="discardBoardAnswer"
        @resubmit="prepareBoardAnswerResubmit"
      />

      <BaseModal
        :open="examResult !== null"
        :title="examResult?.autoSubmitted ? '时间到 · 已自动交卷' : '交卷结果'"
        :subtitle="examResult?.title || '本次考试结果（百分制按题量等权）'"
        width="620px"
        @close="examResult = null"
      >
        <div v-if="examResult" class="exam-result-body">
          <div class="exam-result-score">
            <div><span>总分</span><strong>{{ examResult.score }}<small> / 100</small></strong></div>
            <dl>
              <div><dt>题量</dt><dd>{{ examResult.total }}</dd></div>
              <div><dt>已答</dt><dd>{{ examResult.answered }}</dd></div>
              <div><dt>正确</dt><dd>{{ examResult.correct }}</dd></div>
              <div v-if="examResult.partial > 0"><dt>少选得分</dt><dd>{{ examResult.partial }}</dd></div>
              <div><dt>未答</dt><dd>{{ examResult.unanswered }}</dd></div>
            </dl>
          </div>
          <p class="exam-result-note">得分按题量等权计算（满分 100）；<strong>多选题</strong>：少选（只选了部分正确选项）得 1 分，选到错误选项/多选或未选得 0 分，全部选对得本题满分；其余题型全对得满分。本次{{ examResult.autoSubmitted ? '由倒计时自动交卷' : '由你手动交卷' }}，已用 {{ Math.floor(examResult.durationMs / 60000) }} 分 {{ Math.floor((examResult.durationMs % 60000) / 1000) }} 秒。</p>
          <div class="exam-result-subjects">
            <div v-for="item in examResult.bySubject" :key="item.subject">
              <span>{{ item.name }}</span><strong>{{ item.correct }} / {{ item.total }}</strong><em>已答 {{ item.answered }}<template v-if="item.partial > 0"> · 少选 {{ item.partial }}</template></em>
            </div>
          </div>
          <p class="exam-result-tip">可在“统计 → 最近考试”中查看历史；本场画板与解析仍可回看。</p>
        </div>
        <template #footer>
          <button class="btn btn-primary" type="button" @click="examResult = null">关闭结果</button>
        </template>
      </BaseModal>
    </template>
  </div>
</template>

<style scoped>
.practice-view {
  position: relative;
  display: flex;
  min-height: 0;
  height: 100%;
  flex-direction: column;
  overflow: hidden;
  background: var(--paper);
}

.workspace {
  position: relative;
  display: grid;
  min-height: 0;
  flex: 1;
  overflow: hidden;
}

.left-pane {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.splitter {
  position: relative;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 6px;
  background: #e4dccf;
  cursor: col-resize;
  touch-action: none;
  transition: background 0.15s ease;
}

.splitter span {
  display: block;
  width: 2px;
  height: 34px;
  border-radius: 99px;
  background: #c4b9a6;
  transition: height 0.15s ease, background 0.15s ease;
}

.splitter:hover,
.splitter:focus-visible {
  background: #cfdad6;
}

.splitter:hover span,
.splitter:focus-visible span {
  height: 58px;
  background: var(--teal);
}

.expand-right-tab {
  position: absolute;
  z-index: 14;
  top: 50%;
  right: 0;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 12px 7px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-right: 0;
  border-radius: 10px 0 0 10px;
  background: var(--teal-dark);
  color: #fbf2dd;
  box-shadow: -4px 7px 20px rgba(17, 44, 40, 0.18);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.12em;
  writing-mode: vertical-rl;
  transform: translateY(-50%);
  transition: padding 0.15s ease, background 0.15s ease;
}

.expand-right-tab:hover {
  padding-left: 10px;
  background: var(--teal);
}

.expand-right-tab svg {
  transform: rotate(90deg);
}

.switching-veil {
  position: absolute;
  z-index: 160;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  background: rgba(242, 237, 227, 0.66);
  color: var(--teal-dark);
  font-size: 13px;
  font-weight: 600;
  backdrop-filter: blur(3px);
}

.practice-loading,
.practice-empty {
  display: flex;
  min-height: 0;
  flex: 1;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  padding: 40px;
  color: var(--ink-soft);
  text-align: center;
}

.loading-mark,
.empty-icon {
  display: inline-flex;
  width: 58px;
  height: 58px;
  align-items: center;
  justify-content: center;
  margin-bottom: 16px;
  border: 1px solid #cfdcd5;
  border-radius: 17px 17px 17px 4px;
  background: #e6f0eb;
  color: var(--teal);
  box-shadow: 5px 7px 0 rgba(23, 100, 92, 0.08);
}

.practice-loading .eyebrow {
  margin: 0;
  color: var(--teal);
  font-family: var(--mono);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.15em;
}

.practice-loading h2,
.practice-empty h2 {
  margin: 8px 0 7px;
  color: var(--ink);
  font-family: var(--serif);
  font-size: 25px;
  line-height: 1.35;
}

.practice-loading p,
.practice-empty p {
  max-width: 480px;
  margin: 0;
  font-size: 13px;
  line-height: 1.8;
}

.practice-empty .btn {
  margin-top: 18px;
}

.exam-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex: 0 0 auto;
  min-height: 42px;
  padding: 5px 16px;
  border-bottom: 1px solid #d6c9b6;
  background: linear-gradient(90deg, #fbf4e5, #fffaf0 60%, #f4efdf);
  color: #564d3f;
}

.exam-bar.expired {
  background: #fbede7;
  border-bottom-color: #e1c1b6;
}

.exam-bar-title {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.exam-bar-title svg {
  flex: 0 0 auto;
  color: #8a6a3f;
}

.exam-bar-title strong {
  overflow: hidden;
  font-family: var(--serif);
  font-size: 12.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.exam-bar-title span {
  flex: 0 0 auto;
  color: #978b78;
  font-size: 9px;
}

.exam-bar-clock {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}

.exam-bar-clock > span {
  color: #8d7a61;
  font-size: 9px;
}

.exam-bar-clock strong {
  min-width: 57px;
  color: #6e4620;
  font-family: var(--mono);
  font-size: 17px;
  letter-spacing: 0.03em;
  text-align: right;
}

.exam-bar.expired .exam-bar-clock strong {
  color: #9c4033;
}

.exam-result-body {
  font-size: 11px;
}

.exam-result-score {
  display: flex;
  align-items: stretch;
  gap: 14px;
  padding: 14px 16px;
  border: 1px solid #d9ccb7;
  border-radius: 12px;
  background: linear-gradient(120deg, #fffbf3, #f8f1e3);
}

.exam-result-score > div {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  justify-content: center;
  padding-right: 17px;
  border-right: 1px solid #e1d5c2;
}

.exam-result-score > div span {
  color: #927e62;
  font-size: 10px;
}

.exam-result-score > div strong {
  color: #2d4a41;
  font-family: var(--serif);
  font-size: 37px;
  line-height: 1.2;
}

.exam-result-score > div small {
  color: #958670;
  font-family: var(--sans);
  font-size: 10px;
  font-weight: 500;
}

.exam-result-score dl {
  display: grid;
  flex: 1;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin: 0;
}

.exam-result-score dl div {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
}

.exam-result-score dt {
  color: #9a8c78;
  font-size: 9px;
}

.exam-result-score dd {
  margin: 0;
  color: #4d4b3e;
  font-family: var(--mono);
  font-size: 15px;
}

.exam-result-note,
.exam-result-tip {
  color: #827767;
  font-size: 10.5px;
  line-height: 1.8;
}

.exam-result-subjects {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.exam-result-subjects div {
  display: flex;
  align-items: baseline;
  gap: 5px;
  padding: 6px 9px;
  border: 1px solid #e2d8c8;
  border-radius: 8px;
  background: #fffdf8;
}

.exam-result-subjects span {
  color: #81745f;
  font-size: 10px;
}

.exam-result-subjects strong {
  color: #38524a;
  font-family: var(--mono);
  font-size: 11px;
}

.exam-result-subjects em {
  color: #a19480;
  font-size: 9px;
  font-style: normal;
}

.exam-result-tip {
  margin-bottom: 0;
}
</style>

<style>
body.is-resizing-columns {
  cursor: col-resize !important;
  user-select: none !important;
}
body.is-resizing-columns * {
  cursor: col-resize !important;
}
</style>
