<script setup lang="ts">
import { computed, defineAsyncComponent, markRaw, nextTick, onMounted, ref, type Component } from 'vue'
import { CircleAlert, LoaderCircle, RefreshCw } from 'lucide-vue-next'
import type { AppInfo, AppOverview, ExamStartRequest, SubjectCode } from '@shared/types'
import TopNav from './components/TopNav.vue'
import PracticeView from './components/PracticeView.vue'
import ChapterPickerModal from './components/ChapterPickerModal.vue'
import SettingsModal from './components/SettingsModal.vue'
import ToastStack from './components/ToastStack.vue'
import type { ToastMessage } from './components/ToastStack.vue'
import { friendlyError } from '@/lib/format'

const WrongBookView = defineAsyncComponent(() => import('./components/WrongBookView.vue'))
const FavoritesView = defineAsyncComponent(() => import('./components/FavoritesView.vue'))
const BankView = defineAsyncComponent(() => import('./components/BankView.vue'))
const StatsView = defineAsyncComponent(() => import('./components/StatsView.vue'))
const ReviewView = defineAsyncComponent(() => import('./components/ReviewView.vue'))
const ExamCenterView = defineAsyncComponent(() => import('./components/ExamCenterView.vue'))
const ToolsView = defineAsyncComponent(() => import('./components/ToolsView.vue'))
const TipsView = defineAsyncComponent(() => import('./components/TipsView.vue'))
const RealPaperView = defineAsyncComponent(() => import('./components/RealPaperView.vue'))
const VideoView = defineAsyncComponent(() => import('./components/VideoView.vue'))
const WordsView = defineAsyncComponent(() => import('./components/WordsView.vue'))
const ImageImportView = defineAsyncComponent(() => import('./components/ImageImportView.vue'))

type ViewName = 'practice' | 'exam' | 'real' | 'videos' | 'words' | 'wrong' | 'review' | 'favorite' | 'tips' | 'image' | 'stats' | 'tools' | 'bank'
type ToastInput = { type: ToastMessage['type']; message: string }

const booting = ref(true)
const bootError = ref('')
const overview = ref<AppOverview | null>(null)
const appInfo = ref<AppInfo | null>(null)
const view = ref<ViewName>('practice')
const asyncViewComponents = markRaw<Record<Exclude<ViewName, 'practice'>, Component>>({
  exam: ExamCenterView,
  real: RealPaperView,
  videos: VideoView,
  words: WordsView,
  wrong: WrongBookView,
  review: ReviewView,
  favorite: FavoritesView,
  tips: TipsView,
  image: ImageImportView,
  stats: StatsView,
  tools: ToolsView,
  bank: BankView
})
const currentViewComponent = computed(() => (view.value === 'practice' ? null : asyncViewComponents[view.value]))
const currentViewProps = computed<Record<string, unknown>>(() =>
  view.value === 'bank' || view.value === 'exam' || view.value === 'image' ? { overview: overview.value } : {}
)
const showChapterPicker = ref(false)
const showSettings = ref(false)
const toasts = ref<ToastMessage[]>([])
const practiceRef = ref<{
  startChapter: (subject: SubjectCode, chapter: string, restart: boolean) => Promise<boolean>
  startPool: (mode: 'wrong' | 'favorite', restart: boolean) => Promise<boolean>
  startReviewAttempt: (restart: boolean) => Promise<boolean>
  startExam: (request: ExamStartRequest) => Promise<boolean>
  initialize: () => Promise<void>
} | null>(null)
let toastSequence = 0

function dismissToast(id: number): void {
  toasts.value = toasts.value.filter((toast) => toast.id !== id)
}

function pushToast(payload: ToastInput): void {
  if (toasts.value.some((toast) => toast.message === payload.message && toast.type === payload.type)) return
  const id = ++toastSequence
  toasts.value.push({ id, ...payload })
  if (toasts.value.length > 3) toasts.value.splice(0, toasts.value.length - 3)
  window.setTimeout(() => dismissToast(id), payload.type === 'error' ? 6000 : 3400)
}

async function refreshOverview(): Promise<void> {
  try {
    overview.value = await window.studyApi.getOverview()
  } catch (error) {
    pushToast({ type: 'error', message: `刷新本地学习统计失败：${friendlyError(error)}` })
  }
}

async function onProgressSaved(): Promise<void> {
  await refreshOverview()
  // 学习进度变化后，当前进行中的章节若不在新进度里，会被后端放弃；重新加载练习会回到新进度内。
  try {
    await practiceRef.value?.initialize()
  } catch {
    // PracticeView 自己会把错误 toast 出来；这里不重复弹。
  }
}

async function boot(): Promise<void> {
  booting.value = true
  bootError.value = ''
  try {
    const [nextOverview, nextAppInfo] = await Promise.all([
      window.studyApi.getOverview(),
      window.studyApi.getAppInfo()
    ])
    overview.value = nextOverview
    appInfo.value = nextAppInfo
  } catch (error) {
    bootError.value = friendlyError(error)
  } finally {
    booting.value = false
  }
}

function navigate(nextView: ViewName): void {
  showChapterPicker.value = false
  view.value = nextView
}

function openChapterPicker(): void {
  view.value = 'practice'
  showChapterPicker.value = true
}

async function handleChapterSelect(subject: SubjectCode, chapter: string, restart: boolean): Promise<void> {
  showChapterPicker.value = false
  view.value = 'practice'
  await nextTick()
  if (!practiceRef.value) return
  await practiceRef.value.startChapter(subject, chapter, restart)
  await refreshOverview()
}

async function startPoolFromView(mode: 'wrong' | 'favorite'): Promise<void> {
  view.value = 'practice'
  await nextTick()
  if (!practiceRef.value) return
  await practiceRef.value.startPool(mode, true)
  await refreshOverview()
}

async function startExamFromView(request: ExamStartRequest): Promise<void> {
  view.value = 'practice'
  await nextTick()
  if (!practiceRef.value) return
  await practiceRef.value.startExam(request)
  await refreshOverview()
}

async function startReview(restart: boolean): Promise<void> {
  view.value = 'practice'
  await nextTick()
  if (!practiceRef.value) return
  await practiceRef.value.startReviewAttempt(restart)
  await refreshOverview()
}

function onChanged(): void {
  void refreshOverview()
}

onMounted(() => {
  void boot()
})
</script>

<template>
  <div v-if="booting" class="boot-screen">
    <div class="boot-mark">升</div>
    <p class="boot-kicker">ZHISHENG · LOCAL FIRST</p>
    <h1>正在启动本地学习引擎</h1>
    <p class="boot-copy"><LoaderCircle :size="15" class="spin" /> 打开 SQLite 题库、检查上次练习与画板存档…</p>
  </div>

  <div v-else-if="bootError" class="boot-screen boot-error">
    <div class="boot-mark error"><CircleAlert :size="27" /></div>
    <p class="boot-kicker">STARTUP FAILED</p>
    <h1>本地数据库没有成功载入</h1>
    <p class="boot-copy">{{ bootError }}</p>
    <button class="btn btn-primary" type="button" @click="boot">
      <RefreshCw :size="16" />
      重新尝试
    </button>
  </div>

  <div v-else-if="overview && appInfo" class="app-shell">
    <TopNav
      :view="view"
      :overview="overview"
      @navigate="navigate"
      @open-chapters="openChapterPicker"
      @open-settings="showSettings = true"
    />
    <div class="app-views">
      <PracticeView
        v-show="view === 'practice'"
        ref="practiceRef"
        :overview="overview"
        :active="view === 'practice'"
        :keyboard-blocked="showChapterPicker || showSettings"
        @changed="onChanged"
        @toast="pushToast"
        @open-chapters="openChapterPicker"
      />
      <!-- 非练习页按需加载 + KeepAlive 缓存：第一次打开后才加载对应代码块，切换回来不再重新挂载重算。 -->
      <KeepAlive :max="12">
        <component
          :is="currentViewComponent"
          v-if="currentViewComponent"
          :key="view"
          v-bind="currentViewProps"
          @changed="onChanged"
          @toast="pushToast"
          @start-pool="startPoolFromView"
          @start-exam="startExamFromView"
          @start-review="startReview"
          @open-tools="navigate('tools')"
          @open-settings="showSettings = true"
          @open-image="navigate('image')"
        />
      </KeepAlive>
    </div>

    <ChapterPickerModal
      :open="showChapterPicker"
      :overview="overview"
      :learning-progress="overview.learningProgress"
      @close="showChapterPicker = false"
      @select="handleChapterSelect"
    />
    <SettingsModal
      :open="showSettings"
      :app-info="appInfo"
      :question-count="overview.totalApproved"
      :scope-note="overview.scopeNote"
      :subjects="overview.subjects"
      :learning-progress="overview.learningProgress"
      @close="showSettings = false"
      @toast="pushToast"
      @progress-saved="onProgressSaved"
    />
    <ToastStack :toasts="toasts" @dismiss="dismissToast" />
  </div>
</template>

<style scoped>
.app-shell {
  display: flex;
  width: 100%;
  height: 100vh;
  flex-direction: column;
  overflow: hidden;
  background: var(--paper);
}

.app-views {
  position: relative;
  min-height: 0;
  flex: 1;
  overflow: hidden;
}

.boot-screen {
  display: flex;
  width: 100%;
  height: 100vh;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  padding: 40px;
  background:
    radial-gradient(circle at 50% 18%, rgba(236, 207, 153, 0.26), transparent 34%),
    linear-gradient(150deg, #15463f 0%, #0e3533 55%, #0a2a28 100%);
  color: #f8f0df;
  text-align: center;
}

.boot-mark {
  display: inline-flex;
  width: 68px;
  height: 68px;
  align-items: center;
  justify-content: center;
  margin-bottom: 20px;
  border: 1px solid rgba(255, 242, 212, 0.34);
  border-radius: 19px 19px 19px 5px;
  background: #f5e2b7;
  color: #14443f;
  font-family: var(--serif);
  font-size: 37px;
  font-weight: 800;
  line-height: 1;
  box-shadow: 9px 10px 0 rgba(255, 255, 255, 0.06), 0 15px 45px rgba(0, 0, 0, 0.2);
}

.boot-mark.error {
  background: #f6ddd4;
  color: #8e382c;
}

.boot-kicker {
  margin: 0;
  color: #d9b67a;
  font-family: var(--mono);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.2em;
}

.boot-screen h1 {
  margin: 9px 0 6px;
  font-family: var(--serif);
  font-size: clamp(25px, 3vw, 36px);
  font-weight: 700;
  letter-spacing: 0.04em;
}

.boot-copy {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: rgba(248, 240, 223, 0.65);
  font-size: 12px;
  line-height: 1.8;
}

.boot-screen .btn {
  margin-top: 19px;
}
</style>
