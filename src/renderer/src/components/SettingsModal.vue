<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Check,
  CircleAlert,
  Clock3,
  Database,
  FolderOpen,
  HardDriveDownload,
  History,
  LoaderCircle,
  Lock,
  Save,
  WifiOff
} from 'lucide-vue-next'
import type { AppInfo, LearningProgress, SubjectCode, SubjectOverview } from '@shared/types'
import BaseModal from './BaseModal.vue'
import AiSettingsPanel from './AiSettingsPanel.vue'
import { friendlyError } from '@/lib/format'

const props = defineProps<{
  open: boolean
  appInfo: AppInfo | null
  questionCount: number
  scopeNote: string
  subjects: SubjectOverview[]
  learningProgress: LearningProgress
}>()

const emit = defineEmits<{
  close: []
  toast: [payload: { type: 'info' | 'success' | 'warning' | 'error'; message: string }]
  progressSaved: []
}>()

const backingUp = ref(false)
const backupResult = ref('')
const operationError = ref('')
const progressSubject = ref<SubjectCode>('math')
const draftProgress = ref<LearningProgress>({ math: [], english: [], computer: [], chinese: [] })
const progressBusy = ref(false)
const progressError = ref('')
const progressSavedAt = ref('')

const progressSubjectInfo = computed(() => props.subjects.find((subject) => subject.code === progressSubject.value) ?? props.subjects[0])
const progressChapters = computed(() => progressSubjectInfo.value?.chapters ?? [])
const selectedProgress = computed(() => draftProgress.value[progressSubject.value] ?? [])
const selectedProgressCount = computed(() =>
  props.subjects.reduce((sum, subject) => {
    const selected = draftProgress.value[subject.code] ?? []
    return sum + subject.chapters.filter((chapter) => selected.includes(chapter.name)).reduce((n, chapter) => n + chapter.count, 0)
  }, 0)
)

function syncProgressFromProps(): void {
  const next = { math: [], english: [], computer: [], chinese: [] } as LearningProgress
  for (const subject of props.subjects) next[subject.code] = [...(props.learningProgress?.[subject.code] ?? [])]
  draftProgress.value = next
  progressError.value = ''
  progressSavedAt.value = ''
}

function toggleProgressChapter(chapter: string, checked: boolean): void {
  const current = new Set(draftProgress.value[progressSubject.value] ?? [])
  if (checked) current.add(chapter)
  else current.delete(chapter)
  draftProgress.value = { ...draftProgress.value, [progressSubject.value]: [...current] }
  progressError.value = ''
  progressSavedAt.value = ''
}

function onProgressToggle(chapter: string, event: Event): void {
  toggleProgressChapter(chapter, (event.target as HTMLInputElement).checked)
}

function selectAllProgressChapters(): void {
  draftProgress.value = { ...draftProgress.value, [progressSubject.value]: progressChapters.value.map((chapter) => chapter.name) }
  progressError.value = ''
  progressSavedAt.value = ''
}

function clearProgressChapters(): void {
  draftProgress.value = { ...draftProgress.value, [progressSubject.value]: [] }
  progressError.value = ''
  progressSavedAt.value = ''
}

async function saveProgress(): Promise<void> {
  if (progressBusy.value) return
  if (!Object.values(draftProgress.value).some((chapters) => chapters.length > 0)) {
    progressError.value = '至少要在某一科勾选一个学习章节。'
    return
  }
  progressBusy.value = true
  progressError.value = ''
  try {
    // Vue 的 ref 是 Proxy，Electron IPC 的结构化克隆不能直接传；先转成纯对象。
    const payload = JSON.parse(JSON.stringify(draftProgress.value)) as LearningProgress
    const saved = await window.studyApi.saveLearningProgress(payload)
    draftProgress.value = { ...saved }
    progressSavedAt.value = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
    emit('progressSaved')
    emit('toast', { type: 'success', message: `学习进度已保存：已选 ${selectedProgressCount.value} 道题，练习与试卷只从所勾章节出题。` })
  } catch (error) {
    progressError.value = friendlyError(error)
    emit('toast', { type: 'error', message: progressError.value })
  } finally {
    progressBusy.value = false
  }
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      progressSubject.value = 'math'
      syncProgressFromProps()
    }
  }
)

async function openDataDirectory(): Promise<void> {
  operationError.value = ''
  try {
    await window.studyApi.openDataDirectory()
  } catch (error) {
    operationError.value = friendlyError(error)
    emit('toast', { type: 'error', message: operationError.value })
  }
}

async function backupNow(): Promise<void> {
  if (backingUp.value) return
  backingUp.value = true
  operationError.value = ''
  try {
    const result = await window.studyApi.backupNow()
    backupResult.value = result.path
    emit('toast', { type: 'success', message: '本地备份已生成，并自动保留最近 14 份备份。' })
  } catch (error) {
    operationError.value = friendlyError(error)
    emit('toast', { type: 'error', message: `备份失败：${operationError.value}` })
  } finally {
    backingUp.value = false
  }
}
</script>

<template>
  <BaseModal :open="open" title="设置、AI 接口与本地数据" subtitle="作答、画板、收藏与错题只保存在这台电脑；AI 只在你配置接口并主动点击后联网调用" width="800px" @close="emit('close')">
    <div class="settings-grid">
      <section class="settings-card progress-card">
        <header class="settings-card-head">
          <span class="settings-icon"><Check :size="18" /></span>
          <div>
            <p class="settings-kicker">STUDY PLAN · 学习进度</p>
            <h3>每科勾选要学的章节</h3>
          </div>
        </header>
        <p class="progress-explain">章节练习、原创模拟卷、智能组卷、限时训练只从下面勾选的章节出题；未勾选的章节不出题。真题原卷和 AI 整套仿真卷不受影响。</p>
        <div class="progress-subject-tabs" role="tablist" aria-label="学习进度科目">
          <button
            v-for="subject in subjects"
            :key="subject.code"
            type="button"
            role="tab"
            class="progress-subject-tab"
            :class="{ active: progressSubject === subject.code }"
            :aria-selected="progressSubject === subject.code"
            @click="progressSubject = subject.code"
          >
            {{ subject.name }}
            <small>{{ (draftProgress[subject.code] ?? []).length }}/{{ subject.chapters.length }} 章</small>
          </button>
        </div>
        <div class="progress-chapter-list">
          <label v-for="chapter in progressChapters" :key="chapter.name" class="progress-chapter-item">
            <input
              type="checkbox"
              :checked="selectedProgress.includes(chapter.name)"
              :aria-label="`学习进度-${progressSubject}-${chapter.name}`"
              @change="onProgressToggle(chapter.name, $event)"
            />
            <span>{{ chapter.name }} <small>{{ chapter.count }} 题</small></span>
          </label>
          <p v-if="progressChapters.length === 0" class="progress-empty">本科目暂无已审核题目，无法设置章节。</p>
        </div>
        <div class="progress-actions">
          <button class="btn btn-sm" type="button" @click="selectAllProgressChapters">全选本章</button>
          <button class="btn btn-sm" type="button" @click="clearProgressChapters">清空本章</button>
          <span class="progress-count">四科已选 <strong>{{ selectedProgressCount }}</strong> 道题</span>
          <button class="btn btn-sm btn-primary" type="button" :disabled="progressBusy" @click="saveProgress">
            <LoaderCircle v-if="progressBusy" :size="14" class="spin" />
            <Save v-else :size="14" />
            保存学习进度
          </button>
        </div>
        <p v-if="progressError" class="operation-error"><CircleAlert :size="13" /> {{ progressError }}</p>
        <p v-if="progressSavedAt" class="backup-result"><Check :size="13" /> 学习进度已保存（{{ progressSavedAt }}）；练习和组卷立即按新进度出题。</p>
      </section>

      <section class="settings-card data-card">
        <header class="settings-card-head">
          <span class="settings-icon"><Database :size="18" /></span>
          <div>
            <p class="settings-kicker">LOCAL STORAGE</p>
            <h3>本地 SQLite 数据库</h3>
          </div>
          <span class="status-chip"><Check :size="12" /> 仅本机</span>
        </header>
        <dl v-if="appInfo" class="data-paths">
          <div>
            <dt>应用版本</dt>
            <dd>知升专升本 v{{ appInfo.version }} · Electron {{ appInfo.electronVersion }}</dd>
          </div>
          <div>
            <dt>数据库文件</dt>
            <dd class="mono path">{{ appInfo.dbPath }}</dd>
          </div>
          <div>
            <dt>备份目录</dt>
            <dd class="mono path">{{ appInfo.backupDir }}</dd>
          </div>
          <div>
            <dt>结构版本</dt>
            <dd>schema v{{ appInfo.schemaVersion }} · 平台 {{ appInfo.platform }}</dd>
          </div>
        </dl>
        <div class="data-actions">
          <button class="btn btn-sm" type="button" @click="openDataDirectory">
            <FolderOpen :size="15" />
            打开数据目录
          </button>
          <button class="btn btn-sm btn-primary" type="button" :disabled="backingUp" @click="backupNow">
            <LoaderCircle v-if="backingUp" :size="15" class="spin" />
            <HardDriveDownload v-else :size="15" />
            立即备份
          </button>
        </div>
        <p v-if="backupResult" class="backup-result"><Check :size="13" /> 备份已生成：<span class="mono">{{ backupResult }}</span></p>
        <p v-if="operationError" class="operation-error"><CircleAlert :size="13" /> {{ operationError }}</p>
      </section>

      <section class="settings-card">
        <header class="settings-card-head">
          <span class="settings-icon"><Save :size="18" /></span>
          <div>
            <p class="settings-kicker">DURABILITY</p>
            <h3>保存与恢复策略</h3>
          </div>
        </header>
        <ul class="policy-list">
          <li><span><WifiOff :size="14" /></span><div><strong>核心刷题完全离线可用</strong><p>随包原创基础题与本机已入库题目无需联网；练习、画板、收藏、错题与备份均不依赖网络。AI 仅在配置后主动调用。</p></div></li>
          <li><span><Lock :size="14" /></span><div><strong>提交即锁定原过程</strong><p>提交答案与锁定画板在同一 SQLite 事务内完成，之后不能再改写原过程。</p></div></li>
          <li><span><History :size="14" /></span><div><strong>自动保存</strong><p>作答选择 240ms 防抖保存；画板每次变更立即入队串行保存；计时每 5 秒落盘一次，切题或隐藏窗口时也会补写。</p></div></li>
          <li><span><Database :size="14" /></span><div><strong>WAL + 完整同步 + 启动备份</strong><p>使用 WAL、synchronous=FULL 与外键约束；每次启动执行 VACUUM INTO 快照并保留最近 14 份。</p></div></li>
        </ul>
      </section>
    </div>

    <AiSettingsPanel :open="open" @toast="emit('toast', $event)" />

    <section class="scope-card">
      <header>
        <span class="settings-icon amber"><Clock3 :size="18" /></span>
        <div>
          <p class="settings-kicker">VERSION 2.0 · HONEST SCOPE</p>
          <h3>已交付 / 尚未实现</h3>
        </div>
      </header>
      <div class="scope-columns">
        <div>
          <h4><Check :size="14" /> 已实现并可使用</h4>
          <ul class="check-list">
            <li>章节练习（当前四科已审核题 {{ questionCount }} 道，扩展题明确标注 AI 辅助批量起草）</li>
      <li>单选题、多选题、判断题、填空题自动判分；多选题少选得 1 分，错选/多选或未选 0 分，全对得满分</li>
            <li>右侧 Canvas 手绘画板：压感笔、形状、文字、LaTeX、图片、截图、套索、缩放、导出</li>
            <li>错题自动收录与错题重练、收藏与收藏练习</li>
            <li>手动录题、草稿与确认入库、重复题检查</li>
            <li>AI 出题初稿（先进入待审核，需人工核对入库）+ 错题 AI 精讲（需自备 OpenAI 兼容接口）</li>
            <li>技巧库（241 条可背诵公式/口诀/模板，数学 142 条含导学课/函数/抓大头/因式分解/求导）、学习统计、间隔复习（次日/2/4/7/15/30 天）</li>
            <li>背单词：3300 个高频英语词，音标、词性、中译、双语例句，美音/英音系统朗读，认识/生词/收藏进度</li>
            <li>原创模拟卷、智能组卷、限时训练与自动交卷；数学七模块参数化规则变式</li>
            <li>批量导入 Word/Excel/Markdown/LaTeX（先存草稿）；AI 主观题批改与作文批改；WebDAV 云快照同步</li>
            <li>画板掌托误触过滤（近期使用笔或大接触面触摸时忽略该触摸）</li>
            <li>真题卷（授权导入 + 真题原卷库 + AI 整套出卷）：内置用户提供的 2021–2025 共 30 套/35 份真题原卷 PDF（系统阅读器打开）；AI 按真题题型/题量/分值一次生成整套原创仿真卷，明确标“非真题”；按官方题型分区，客观自动判分、主观按参考答案自评并保存成绩</li>
            <li>视频课堂：4 门免费公开课、407 集，B 站官方嵌入播放器在应用内播放；不下载视频、不绕过付费</li>
            <li>手机版（Android APK + PWA）：章节客观题、技巧库、背单词、错题/收藏、视频课堂与离线缓存</li>
            <li>本地 SQLite 自动保存、计时、启动备份</li>
          </ul>
        </div>
        <div>
          <h4><Lock :size="14" /> 明确未实现 / 后续版本</h4>
          <ul class="todo-list">
            <li>逐步骤错因诊断目前是 AI 基于最终错误答案的推断（未看到的步骤标不确定），不是确定性逐行诊断</li>
            <li>官方真题未内置：山东官方没有样题，且未授权复制；只有“授权导入”机制，不预置真题；用户有授权材料可导入 JSON</li>
            <li>未做英语听力音频（山东 2027 英语不考听力）；未做画板笔画级协同编辑</li>
            <li>云同步是 WebDAV 手动快照，不是实时双向合并；AI 批改不是官方评分，主观题仍需人工复核</li>
          </ul>
        </div>
      </div>
      <p class="scope-footnote">
        {{ scopeNote }}。AI 生成题需要你人工确认后才会进入正式题库。
      </p>
    </section>
  </BaseModal>
</template>

<style scoped>
.settings-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  gap: 13px;
  margin-bottom: 14px;
}

.progress-card {
  grid-column: 1 / -1;
  border-color: #c8ddd4;
  background: #f7fcf9;
}

.progress-explain {
  margin: 0 0 10px;
  color: #5e6f66;
  font-size: 11px;
  line-height: 1.75;
}

.progress-subject-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-bottom: 10px;
}

.progress-subject-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border: 1px solid #d8e2d9;
  border-radius: 8px;
  background: #fff;
  color: #41564c;
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}

.progress-subject-tab small {
  color: #8a9a91;
  font-size: 9px;
}

.progress-subject-tab.active {
  border-color: #3c7763;
  background: #e5f2ec;
  color: #214f41;
  font-weight: 700;
}

.progress-chapter-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 6px 12px;
  padding: 9px 10px;
  border: 1px solid #e0ebe4;
  border-radius: 9px;
  background: #fff;
}

.progress-chapter-item {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  color: #33493f;
  font-size: 11px;
  line-height: 1.5;
  cursor: pointer;
}

.progress-chapter-item input {
  margin-top: 2px;
  accent-color: #3c7763;
}

.progress-chapter-item small {
  color: #8b9a91;
  font-size: 9px;
  white-space: nowrap;
}

.progress-empty {
  grid-column: 1 / -1;
  margin: 3px 0;
  color: #8b9a91;
  font-size: 11px;
}

.progress-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  margin-top: 9px;
}

.progress-count {
  margin-left: auto;
  color: #61736a;
  font-size: 10px;
}

.settings-card,
.scope-card {
  padding: 15px 16px;
  border: 1px solid #e2dacd;
  border-radius: 13px;
  background: #fffdf8;
}

.settings-card-head,
.scope-card > header {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 11px;
}

.settings-icon {
  display: inline-flex;
  width: 34px;
  height: 34px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 9px 9px 9px 3px;
  background: #e4f0ec;
  color: var(--teal);
}

.settings-icon.amber {
  background: #f5ead5;
  color: #9d6b2e;
}

.settings-card-head > div,
.scope-card > header > div {
  min-width: 0;
  flex: 1;
}

.settings-kicker {
  margin: 0;
  color: #918b7e;
  font-family: var(--mono);
  font-size: 8.5px;
  font-weight: 600;
  letter-spacing: 0.1em;
}

.settings-card h3,
.scope-card h3 {
  margin: 2px 0 0;
  font-family: var(--serif);
  font-size: 16px;
}

.status-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: 0 0 auto;
  padding: 2px 7px;
  border: 1px solid #b9d8c8;
  border-radius: 99px;
  background: #eaf5ef;
  color: #236148;
  font-size: 9px;
  font-weight: 600;
}

.data-paths {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 0;
}

.data-paths > div {
  display: grid;
  grid-template-columns: 60px minmax(0, 1fr);
  gap: 6px;
  font-size: 10.5px;
  line-height: 1.6;
}

.data-paths dt {
  color: var(--muted);
}

.data-paths dd {
  margin: 0;
  color: var(--ink-soft);
  overflow-wrap: anywhere;
}

.data-paths dd.path {
  font-size: 9.5px;
  color: #6f6759;
}

.data-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 11px;
}

.backup-result,
.operation-error {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  margin: 9px 0 0;
  color: #2d6a50;
  font-size: 10px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.backup-result svg {
  flex: 0 0 auto;
  margin-top: 2px;
}

.operation-error {
  color: var(--danger);
}

.policy-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.policy-list li {
  display: flex;
  align-items: flex-start;
  gap: 7px;
}

.policy-list li > span {
  display: inline-flex;
  width: 24px;
  height: 24px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 7px;
  background: #f1ece2;
  color: #7e705c;
}

.policy-list strong {
  display: block;
  color: #35443e;
  font-size: 11px;
  line-height: 1.5;
}

.policy-list p {
  margin: 1px 0 0;
  color: #777267;
  font-size: 10px;
  line-height: 1.7;
}

.scope-card > header {
  margin-bottom: 12px;
}

.scope-columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}

.scope-columns h4 {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 0 0 6px;
  color: #36554a;
  font-size: 11px;
}

.scope-columns > div:last-child h4 {
  color: #80684b;
}

.scope-columns ul {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.scope-columns li {
  position: relative;
  padding-left: 10px;
  color: #666257;
  font-size: 10.5px;
  line-height: 1.65;
}

.scope-columns li::before {
  position: absolute;
  top: 0.65em;
  left: 0;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: #9f927e;
  content: "";
}

.scope-footnote {
  margin: 12px 0 0;
  padding-top: 10px;
  border-top: 1px dashed #ddd4c5;
  color: #8d8578;
  font-size: 10px;
  line-height: 1.7;
}

@media (max-width: 760px) {
  .settings-grid,
  .scope-columns {
    grid-template-columns: 1fr;
  }
}
</style>
