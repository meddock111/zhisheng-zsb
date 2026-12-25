<script setup lang="ts">
import { computed, onActivated, onMounted, ref, watch } from 'vue'
import {
  Archive,
  BookOpen,
  Check,
  CircleAlert,
  FilePlus2,
  Filter,
  ImagePlus,
  Layers,
  LoaderCircle,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  TriangleAlert
} from 'lucide-vue-next'
import {
  DIFFICULTY_LABEL,
  QUESTION_TYPE_LABEL,
  REVIEW_STATUS_LABEL,
  SUBJECTS,
  isSubjectCode
} from '@shared/catalog'
import type { AppOverview, ImageAnswerCardRecord, QuestionRecord, SubjectCode } from '@shared/types'
import BaseModal from './BaseModal.vue'
import QuestionFormModal from './QuestionFormModal.vue'
import AiQuestionModal from './AiQuestionModal.vue'
import MathContent from './MathContent.vue'
import { excerpt, formatDateTime, friendlyError } from '@/lib/format'

const props = defineProps<{ overview: AppOverview }>()
const emit = defineEmits<{
  changed: []
  openImage: []
  toast: [payload: { type: 'info' | 'success' | 'warning' | 'error'; message: string }]
}>()

const rows = ref<QuestionRecord[]>([])
const answerCards = ref<ImageAnswerCardRecord[]>([])
const loading = ref(true)
const loadError = ref('')
const subjectFilter = ref<'all' | SubjectCode>('all')
const statusFilter = ref<'all' | 'approved' | 'draft' | 'pending'>('all')
const search = ref('')
const showForm = ref(false)
const showAiModal = ref(false)
const publishTarget = ref<QuestionRecord | null>(null)
const deleteTarget = ref<QuestionRecord | null>(null)
const confirmChecked = ref(false)
const actionBusy = ref(false)
const actionError = ref('')
const isPendingTarget = computed(() => publishTarget.value?.review.status === 'pending')
const PAGE_SIZE = 40
const page = ref(1)

const filtered = computed(() => {
  const query = search.value.trim().toLowerCase()
  return rows.value.filter((question) => {
    if (subjectFilter.value !== 'all' && question.subject !== subjectFilter.value) return false
    if (statusFilter.value !== 'all' && question.review.status !== statusFilter.value) return false
    if (!query) return true
    const haystack = [
      question.id,
      question.stem,
      question.chapter,
      question.knowledgePoint,
      question.errorTags.join(' ')
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(query)
  })
})

const coverage = computed(() => ({
  subjects: props.overview.subjects.filter((subject) => subject.questionCount > 0).length,
  chapters: props.overview.subjects.reduce((total, subject) => total + subject.chapterCount, 0),
  types: new Set(rows.value.filter((row) => row.review.status === 'approved').map((row) => row.type)).size
}))
const paged = computed(() => filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))
const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)))
watch([subjectFilter, statusFilter, search], () => {
  page.value = 1
})
watch(totalPages, (next) => {
  if (page.value > next) page.value = next
})

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    const [nextRows, nextCards] = await Promise.all([
      window.studyApi.listBankQuestions(),
      window.studyApi.listImageAnswerCards()
    ])
    rows.value = nextRows
    answerCards.value = nextCards
  } catch (error) {
    loadError.value = friendlyError(error)
  } finally {
    loading.value = false
  }
}

async function removeAnswerCard(card: ImageAnswerCardRecord): Promise<void> {
  if (!window.confirm(`删除图片答案卡「${card.title}」？`)) return
  try {
    await window.studyApi.deleteImageAnswerCard(card.id)
    answerCards.value = answerCards.value.filter((item) => item.id !== card.id)
    emit('toast', { type: 'success', message: '图片答案卡已删除' })
  } catch (error) {
    emit('toast', { type: 'error', message: friendlyError(error) })
  }
}

function onCreated(): void {
  showForm.value = false
  emit('changed')
  void load()
}

function onAiGenerated(questions: QuestionRecord[]): void {
  if (questions.length === 0) return
  statusFilter.value = 'pending'
  emit('toast', {
    type: 'success',
    message: `AI 已生成 ${questions.length} 道初稿并写入待审核；请逐题核对答案、解析与来源后再确认入库。`
  })
  emit('changed')
  void load()
}

function openPublish(question: QuestionRecord): void {
  publishTarget.value = question
  confirmChecked.value = false
  actionError.value = ''
}

function closePublish(): void {
  if (actionBusy.value) return
  publishTarget.value = null
  confirmChecked.value = false
  actionError.value = ''
}

async function confirmPublish(): Promise<void> {
  const target = publishTarget.value
  if (!target || !confirmChecked.value || actionBusy.value) return
  actionBusy.value = true
  actionError.value = ''
  try {
    if (target.review.status === 'pending') {
      await window.studyApi.approvePendingQuestion(target.id)
    } else {
      await window.studyApi.publishQuestion(target.id)
    }
    publishTarget.value = null
    confirmChecked.value = false
    emit('changed')
    emit('toast', {
      type: 'success',
      message:
        target.review.status === 'pending'
          ? '待审核题已人工确认并正式入库，现在会出现在对应章节练习中。'
          : '草稿已确认并正式入库，现在会出现在对应章节练习中。'
    })
    await load()
  } catch (error) {
    actionError.value = friendlyError(error)
  } finally {
    actionBusy.value = false
  }
}

function openDelete(question: QuestionRecord): void {
  deleteTarget.value = question
  actionError.value = ''
}

function closeDelete(): void {
  if (actionBusy.value) return
  deleteTarget.value = null
  actionError.value = ''
}

async function confirmDelete(): Promise<void> {
  const target = deleteTarget.value
  if (!target || actionBusy.value) return
  actionBusy.value = true
  actionError.value = ''
  try {
    await window.studyApi.deleteDraftQuestion(target.id)
    deleteTarget.value = null
    emit('changed')
    emit('toast', { type: 'info', message: '未入库题目已删除；已入库题目不允许在此删除。' })
    await load()
  } catch (error) {
    actionError.value = friendlyError(error)
  } finally {
    actionBusy.value = false
  }
}

function setSubjectFilter(value: string): void {
  subjectFilter.value = value === 'all' || !isSubjectCode(value) ? 'all' : value
}

onMounted(() => void load())
onActivated(() => {
  if (!loading.value) void load()
})
</script>

<template>
  <div class="page-shell bank-page">
    <header class="page-heading">
      <div>
        <p class="page-kicker">QUESTION BANK · 题库管理</p>
        <h1 class="page-title">山东专升本题库、AI 出题与人工审核</h1>
        <p class="page-desc">
          当前已审核 <strong>{{ overview.totalApproved }} 道原创基础题</strong>，不是官方真题。
          手动录题先保存为草稿，AI 出题先进入“待审核”；两者都必须由你核对确认后才会进入练习。
          Word / Excel / Markdown / LaTeX 批量导入在第二版开放。
        </p>
      </div>
      <div class="bank-head-actions">
        <button class="btn" type="button" @click="emit('openImage')">
          <ImagePlus :size="15" />
          图片 / 截图上岸入库
        </button>
        <button class="btn" type="button" disabled title="第二版开放，第一版未实现">
          <Archive :size="15" />
          批量导入 · 第二版
        </button>
        <button class="btn ai-entry-btn" type="button" @click="showAiModal = true">
          <Sparkles :size="16" />
          AI 出题
        </button>
        <button class="btn btn-primary" type="button" @click="showForm = true">
          <Plus :size="16" />
          手动录题
        </button>
      </div>
    </header>

    <section class="bank-stats" aria-label="题库统计">
      <div class="stat-card">
        <span class="stat-icon"><ShieldCheck :size="18" /></span>
        <div>
          <span>已核验入库</span>
          <strong>{{ overview.totalApproved }}<small> 题</small></strong>
        </div>
      </div>
      <div class="stat-card">
        <span class="stat-icon amber"><FilePlus2 :size="18" /></span>
        <div>
          <span>草稿 / AI 待审核</span>
          <strong>{{ overview.draftCount + overview.pendingCount }}<small> 题</small></strong>
          <em>草稿 {{ overview.draftCount }} · 待审核 {{ overview.pendingCount }}</em>
        </div>
      </div>
      <div class="stat-card">
        <span class="stat-icon blue"><Layers :size="18" /></span>
        <div>
          <span>四科 / 章节覆盖</span>
          <strong>{{ coverage.subjects }}<small> / 4 科</small></strong>
          <em>{{ coverage.chapters }} 个章节 · {{ coverage.types }} 种题型</em>
        </div>
      </div>
      <div class="stat-card scope-stat">
        <span class="stat-icon muted"><BookOpen :size="18" /></span>
        <div>
          <span>题库版本</span>
          <strong class="version-text">v{{ overview.bankVersion }}</strong>
          <em>范围参考 · 非官方真题</em>
        </div>
      </div>
    </section>

    <section class="bank-panel card">
      <div class="bank-toolbar">
        <div class="subject-tabs" role="tablist" aria-label="按科目筛选">
          <button type="button" :class="{ active: subjectFilter === 'all' }" @click="setSubjectFilter('all')">全部</button>
          <button
            v-for="subject in SUBJECTS"
            :key="subject.code"
            type="button"
            :class="{ active: subjectFilter === subject.code }"
            @click="setSubjectFilter(subject.code)"
          >
            {{ subject.shortName }}
          </button>
        </div>
        <div class="toolbar-filters">
          <label class="search-box">
            <Search :size="15" />
            <input v-model="search" type="search" placeholder="搜索题号、题干、章节、知识点…" aria-label="搜索题库" />
          </label>
          <label class="status-select">
            <Filter :size="14" />
            <select v-model="statusFilter" aria-label="按审核状态筛选">
              <option value="all">全部状态</option>
              <option value="approved">已核验入库</option>
              <option value="draft">草稿</option>
              <option value="pending">待审核</option>
            </select>
          </label>
        </div>
      </div>

      <div v-if="loading" class="empty-state">
        <LoaderCircle :size="26" class="spin" />
        <p>正在读取本地题库…</p>
      </div>
      <div v-else-if="loadError" class="empty-state">
        <CircleAlert :size="26" />
        <h3>题库读取失败</h3>
        <p>{{ loadError }}</p>
        <button class="btn" type="button" @click="load">重新读取</button>
      </div>
      <div v-else-if="filtered.length === 0" class="empty-state bank-empty">
        <BookOpen :size="28" />
        <h3>没有符合条件的题目</h3>
        <p>可以调整筛选或搜索关键词；也可以点击右上角“手动录题”或“AI 出题”添加自己的题目。</p>
      </div>
      <div v-else class="table-scroll">
        <table class="bank-table">
          <thead>
            <tr>
              <th>题目</th>
              <th>科目 / 章节 / 知识点</th>
              <th>题型 / 难度</th>
              <th>审核状态</th>
              <th>更新时间</th>
              <th class="actions-col">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="question in paged" :key="question.id" :class="{ 'is-draft': question.review.status === 'draft', 'is-pending': question.review.status === 'pending' }">
              <td class="question-cell">
                <span class="question-id mono">{{ question.id }}</span>
                <div class="bank-stem">
                  <MathContent :text="question.stem" />
                </div>
                <div class="tag-line">
                  <span v-if="question.origin === 'ai'" class="ai-origin-tag">AI 生成</span>
                  <span v-for="tag in question.errorTags.slice(0, 2)" :key="tag">#{{ tag }}</span>
                </div>
              </td>
              <td>
                <span class="subject-dot" :class="`subject-${question.subject}`" />
                <strong>{{ question.subjectName }}</strong>
                <p class="cell-sub">{{ question.chapter }}</p>
                <p class="cell-kp">{{ question.knowledgePoint }}</p>
              </td>
              <td>
                <span class="type-pill">{{ QUESTION_TYPE_LABEL[question.type] }}</span>
                <p class="cell-sub">{{ DIFFICULTY_LABEL[question.difficulty] }} · 难度 {{ question.difficulty }}/5</p>
              </td>
              <td>
                <span class="review-pill" :class="`review-${question.review.status}`">
                  <Check v-if="question.review.status === 'approved'" :size="11" />
                  <FilePlus2 v-else-if="question.review.status === 'draft'" :size="11" />
                  <Sparkles v-else-if="question.review.status === 'pending'" :size="11" />
                  {{ REVIEW_STATUS_LABEL[question.review.status] }}
                </span>
                <p class="cell-sub">{{ question.origin === 'ai' ? 'AI 生成初稿 · 必须人工核对' : question.source.type === 'original' ? '原创 · 非官方真题' : '需核验来源' }} · v{{ question.version }}</p>
              </td>
              <td class="time-cell">{{ formatDateTime(question.updatedAt) }}</td>
              <td class="actions-col">
                <template v-if="question.review.status === 'draft' || question.review.status === 'pending'">
                  <button class="row-action primary" type="button" @click="openPublish(question)">
                    {{ question.review.status === 'pending' ? '审核入库' : '确认入库' }}
                  </button>
                  <button class="icon-btn row-delete" type="button" aria-label="删除未入库题目" title="删除未入库题目" @click="openDelete(question)">
                    <Trash2 :size="14" />
                  </button>
                </template>
                <span v-else class="locked-label">已归档入库</span>
              </td>
            </tr>
          </tbody>
        </table>
        <div class="bank-pager" aria-label="题库分页">
          <button type="button" class="btn btn-sm" :disabled="page <= 1" @click="page -= 1">上一页</button>
          <span>第 {{ page }} / {{ totalPages }} 页 · 每页 {{ PAGE_SIZE }} 题</span>
          <button type="button" class="btn btn-sm" :disabled="page >= totalPages" @click="page += 1">下一页</button>
        </div>
      </div>
      <footer class="bank-panel-foot">
        <span>筛选共 {{ filtered.length }} / {{ rows.length }} 条 · 本页 {{ paged.length }} 条</span>
        <span>内容校验：服务端再次校验题型、答案、选项、来源与重复题；不合法或重复的题目不会入库。</span>
      </footer>
    </section>

    <div class="bank-note">
      <ShieldCheck :size="15" />
      <p>
        {{ overview.scopeNote }}。题库中的单选、多选、判断、填空题均为原创，数学结论已用独立脚本验算。
        官方考试说明只用于核对范围，不直接复制题目；未来导入外部材料时必须逐题记录许可与来源。
      </p>
    </div>

    <section v-if="answerCards.length" class="bank-panel card answer-cards-panel" aria-label="图片答案卡">
      <header class="answer-cards-head">
        <div>
          <p class="page-kicker">IMAGE ANSWER CARDS</p>
          <h3>图片答案卡 <small>{{ answerCards.length }} 张 · 保存在题库，不进入练习</small></h3>
          <p>由“图片入库”识别的答案 / 解析截图全文；适合单独收藏答案步骤，不会冒充成一道练习题。</p>
        </div>
        <button class="btn btn-sm" type="button" @click="emit('openImage')"><ImagePlus :size="13" /> 继续识别图片</button>
      </header>
      <div class="answer-card-grid">
        <article v-for="card in answerCards" :key="card.id" class="answer-card-item">
          <header>
            <span class="answer-card-subject">{{ card.subject }}</span>
            <span v-if="card.chapter" class="answer-card-chapter">{{ card.chapter }}</span>
            <button type="button" class="icon-btn" :aria-label="`删除图片答案卡 ${card.title}`" title="删除图片答案卡" @click="removeAnswerCard(card)"><Trash2 :size="13" /></button>
          </header>
          <h4>{{ card.title }}</h4>
          <div class="answer-card-content"><MathContent :text="card.content" /></div>
          <details v-if="card.explanation"><summary>补充说明</summary><div class="answer-card-content"><MathContent :text="card.explanation" /></div></details>
          <footer><span>{{ formatDateTime(card.createdAt) }}</span><span class="mono">{{ card.id.slice(0, 22) }}…</span></footer>
        </article>
      </div>
    </section>

    <QuestionFormModal
      :open="showForm"
      :overview="overview"
      @close="showForm = false"
      @created="onCreated"
      @toast="emit('toast', $event)"
    />

    <AiQuestionModal
      :open="showAiModal"
      :overview="overview"
      @close="showAiModal = false"
      @generated="onAiGenerated"
    />

    <BaseModal
      :open="publishTarget !== null"
      :title="isPendingTarget ? '审核 AI 生成题并入库' : '确认草稿入库'"
      :subtitle="isPendingTarget ? 'AI 初稿不会自动入库；请核对答案、解析、事实依据与原创性后再确认' : '确认后题目会进入对应章节练习；请先核对标准答案、步骤、来源与版权'"
      width="600px"
      @close="closePublish"
    >
      <div v-if="publishTarget" class="confirm-body">
        <div class="confirm-question">
          <span class="question-id mono">{{ publishTarget.id }}</span>
          <p>{{ excerpt(publishTarget.stem, 260) }}</p>
          <div class="confirm-meta">
            <span class="chip">{{ publishTarget.subjectName }}</span>
            <span>{{ publishTarget.chapter }} · {{ publishTarget.knowledgePoint }}</span>
          </div>
        </div>
        <div class="confirm-answer">
          <strong>标准答案</strong>
          <span class="mono">{{ JSON.stringify(publishTarget.answer) }}</span>
        </div>
        <div v-if="isPendingTarget" class="confirm-ai-warning">
          <Sparkles :size="15" />
          <span>这是 AI 生成的初稿。请重点核对：答案是否唯一正确、解析每一步是否成立、干扰项是否明确错误、有无与已有题目重复或复制未授权材料。</span>
        </div>
        <label class="confirm-check">
          <input v-model="confirmChecked" type="checkbox" />
          <span>{{ isPendingTarget ? '我已逐题核对 AI 初稿的答案、解析、事实依据与原创性，确认该题可以进入正式题库。' : '我已核对标准答案、解析步骤、常见错误、来源与版权，确认该题可以进入正式题库。' }}</span>
        </label>
        <p v-if="actionError" class="action-error"><CircleAlert :size="14" /> {{ actionError }}</p>
      </div>
      <template #footer>
        <button class="btn" type="button" :disabled="actionBusy" @click="closePublish">取消</button>
        <button class="btn btn-primary" type="button" :disabled="actionBusy || !confirmChecked" @click="confirmPublish">
          <LoaderCircle v-if="actionBusy" :size="15" class="spin" />
          <Check v-else :size="15" />
          {{ isPendingTarget ? '审核通过并入库' : '确认并入库' }}
        </button>
      </template>
    </BaseModal>

    <BaseModal
      :open="deleteTarget !== null"
      title="删除未入库题目"
      subtitle="仅草稿或待审核题可删除；已入库题目与历史作答不会被删除"
      width="520px"
      @close="closeDelete"
    >
      <div v-if="deleteTarget" class="delete-body">
        <div class="delete-warning"><TriangleAlert :size="22" /></div>
        <p>确定删除未入库题目 <strong class="mono">{{ deleteTarget.id }}</strong> 吗？删除后不可恢复。</p>
        <p v-if="actionError" class="action-error"><CircleAlert :size="14" /> {{ actionError }}</p>
      </div>
      <template #footer>
        <button class="btn" type="button" :disabled="actionBusy" @click="closeDelete">取消</button>
        <button class="btn btn-danger" type="button" :disabled="actionBusy" @click="confirmDelete">
          <LoaderCircle v-if="actionBusy" :size="15" class="spin" />
          <Trash2 v-else :size="15" />
          确认删除
        </button>
      </template>
    </BaseModal>
  </div>
</template>

<style scoped>
.bank-page {
  background: radial-gradient(circle at 96% 0%, rgba(204, 191, 159, 0.22), transparent 30%);
}

.bank-head-actions {
  display: flex;
  align-items: center;
  flex: 0 0 auto;
  gap: 8px;
}

.bank-stats {
  display: grid;
  max-width: 1260px;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 11px;
  margin: 0 auto 15px;
}

.stat-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 13px;
  border: 1px solid #e1d9cc;
  border-radius: 12px;
  background: rgba(255, 253, 248, 0.84);
  box-shadow: 0 3px 13px rgba(45, 39, 28, 0.035);
}

.stat-icon {
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 9px 9px 9px 3px;
  background: #e4f0ec;
  color: var(--teal);
}

.stat-icon.amber {
  background: #f6ebd7;
  color: #a26d2e;
}

.stat-icon.blue {
  background: #e5edf4;
  color: #37688b;
}

.stat-icon.muted {
  background: #ede8df;
  color: #7c705f;
}

.stat-card > div {
  display: flex;
  min-width: 0;
  flex-direction: column;
  line-height: 1.35;
}

.stat-card span:not(.stat-icon) {
  color: #8e887c;
  font-size: 10px;
}

.stat-card strong {
  margin-top: 2px;
  color: var(--ink);
  font-family: Georgia, serif;
  font-size: 24px;
  font-weight: 700;
}

.stat-card strong small {
  color: #8b8579;
  font-family: var(--sans);
  font-size: 10px;
  font-weight: 400;
}

.stat-card em {
  color: #9a9386;
  font-size: 9.5px;
  font-style: normal;
}

.version-text {
  font-family: var(--mono) !important;
  font-size: 19px !important;
}

.bank-panel {
  max-width: 1260px;
  margin: 0 auto;
  overflow: hidden;
  background: #fffefa;
}

.bank-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid #e8e1d6;
  background: #fbf8f2;
}

.subject-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
}

.subject-tabs button {
  height: 29px;
  padding: 0 11px;
  border-radius: 7px;
  color: #7a7b70;
  font-size: 11px;
  font-weight: 600;
  transition: background 0.14s ease, color 0.14s ease;
}

.subject-tabs button:hover {
  background: #eee8de;
}

.subject-tabs button.active {
  background: var(--teal);
  color: #fff9e9;
  box-shadow: 0 3px 9px rgba(23, 100, 92, 0.16);
}

.toolbar-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.search-box,
.status-select {
  display: flex;
  height: 31px;
  align-items: center;
  gap: 5px;
  padding: 0 8px;
  border: 1px solid #ddd5c8;
  border-radius: 8px;
  background: #fffefa;
  color: #929083;
}

.search-box input {
  width: 190px;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-size: 11px;
  outline: none;
}

.search-box input::placeholder {
  color: #aaa397;
}

.status-select select {
  border: 0;
  background: transparent;
  color: #6a6b60;
  font-size: 11px;
  outline: none;
}

.table-scroll {
  overflow-x: auto;
}

.bank-table {
  width: 100%;
  min-width: 920px;
  border-collapse: collapse;
  table-layout: fixed;
}

.bank-table th {
  padding: 9px 11px;
  border-bottom: 1px solid #e8e1d6;
  background: #faf7f1;
  color: #918b7e;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-align: left;
  white-space: nowrap;
}

.bank-table th:nth-child(1) {
  width: 33%;
}

.bank-table th:nth-child(2) {
  width: 21%;
}

.bank-table th:nth-child(3) {
  width: 12%;
}

.bank-table th:nth-child(4) {
  width: 14%;
}

.bank-table th:nth-child(5) {
  width: 11%;
}

.bank-table th:nth-child(6) {
  width: 110px;
}

.bank-table td {
  padding: 11px 11px;
  border-bottom: 1px solid #efe9e0;
  vertical-align: top;
  color: #48534d;
  font-size: 10.5px;
  line-height: 1.65;
}

.bank-table tbody tr:last-child td {
  border-bottom: 0;
}

.bank-table tbody tr:hover {
  background: #fcfaf4;
}

.bank-table tbody tr.is-draft {
  background: #fffcf3;
}

.bank-table tbody tr.is-pending {
  background: #faf7ff;
}

.bank-pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 14px 0 4px;
  color: #8f8372;
  font-size: 10px;
}

.question-id {
  display: inline-block;
  color: #8f8677;
  font-size: 9px;
  letter-spacing: 0.01em;
}

.bank-stem {
  position: relative;
  max-height: 3.8em;
  margin: 3px 0 0;
  overflow: hidden;
  color: #2b3833;
  font-family: var(--serif);
  font-size: 11.5px;
  line-height: 1.7;
}

.bank-stem :deep(.math-content) {
  display: inline;
  line-height: 1.7;
  white-space: normal;
}

.bank-stem :deep(.mc-code-block) {
  display: none;
}

.bank-stem :deep(.katex-display) {
  display: inline-block;
  margin: 0 !important;
  vertical-align: middle;
}

.tag-line {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 4px;
}

.tag-line span {
  color: #9b7e57;
  font-size: 9.5px;
}

.tag-line .ai-origin-tag {
  padding: 1px 5px;
  border: 1px solid #d4c4e7;
  border-radius: 99px;
  background: #eee7f8;
  color: #694998;
  font-weight: 700;
}

.subject-dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-right: 3px;
  border-radius: 50%;
  background: var(--teal);
  vertical-align: 1px;
}

.subject-english {
  background: #b47a40;
}

.subject-computer {
  background: #547fa3;
}

.subject-chinese {
  background: #ad5f57;
}

.cell-sub,
.cell-kp {
  margin: 2px 0 0;
  color: #90897d;
  font-size: 9.5px;
  line-height: 1.55;
}

.cell-kp {
  color: #7e776b;
}

.type-pill {
  display: inline-flex;
  padding: 1px 6px;
  border: 1px solid #d6dfd9;
  border-radius: 5px;
  background: #f2f7f4;
  color: #476258;
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
}

.review-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  border-radius: 99px;
  font-size: 9.5px;
  font-weight: 700;
  white-space: nowrap;
}

.review-approved {
  background: var(--ok-soft);
  color: #216449;
}

.review-draft {
  background: var(--amber-soft);
  color: #8b5a1f;
}

.review-pending {
  background: #e7edf7;
  color: #365a8b;
}

.review-rejected {
  background: var(--danger-soft);
  color: #8e3225;
}

.time-cell {
  color: #9a9387 !important;
  font-size: 9.5px !important;
  white-space: nowrap;
}

.actions-col {
  text-align: right !important;
  white-space: nowrap;
}

.row-action {
  height: 26px;
  padding: 0 8px;
  border: 1px solid #bad4cb;
  border-radius: 6px;
  background: #eef6f3;
  color: var(--teal-dark);
  font-size: 9.5px;
  font-weight: 700;
}

.row-action:hover {
  background: var(--teal);
  color: #fff9e8;
}

.row-delete {
  display: inline-flex;
  width: 26px;
  height: 26px;
  margin-left: 2px;
  vertical-align: middle;
  color: #a0917d;
}

.row-delete:hover {
  background: #fae9e2;
  color: var(--danger);
}

.locked-label {
  color: #aea698;
  font-size: 9px;
}

.bank-panel-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 9px 14px;
  border-top: 1px solid #e9e2d7;
  background: #faf7f1;
  color: #999183;
  font-size: 9.5px;
  line-height: 1.6;
}

.bank-empty {
  padding-top: 64px;
  padding-bottom: 64px;
}

.bank-note {
  display: flex;
  max-width: 1260px;
  align-items: flex-start;
  gap: 8px;
  margin: 15px auto 0;
  padding: 11px 13px;
  border: 1px dashed #d9cfbd;
  border-radius: 10px;
  color: #8b8171;
  font-size: 10px;
  line-height: 1.75;
}

.bank-note svg {
  flex: 0 0 auto;
  margin-top: 2px;
  color: #a58a62;
}

.bank-note p {
  margin: 0;
}

.confirm-body,
.delete-body {
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.confirm-question {
  padding: 12px 13px;
  border: 1px solid #e1d9cc;
  border-radius: 10px;
  background: #faf7f1;
}

.confirm-question p {
  margin: 4px 0 7px;
  color: #33423c;
  font-family: var(--serif);
  font-size: 14px;
  line-height: 1.85;
}

.confirm-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  color: #80796e;
  font-size: 10px;
}

.confirm-answer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 11px;
  border-radius: 8px;
  background: #eef6f2;
  color: #28563f;
  font-size: 11px;
}

.confirm-answer span {
  overflow-wrap: anywhere;
  font-size: 11px;
  text-align: right;
}

.confirm-check {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 11px;
  border: 1px solid #c9ded5;
  border-radius: 9px;
  background: #f0f7f3;
  color: #365c4e;
  font-size: 11px;
  line-height: 1.7;
  cursor: pointer;
}

.confirm-ai-warning {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 9px 11px;
  border: 1px solid #d8cdea;
  border-radius: 9px;
  background: #f5f1fb;
  color: #65528a;
  font-size: 10.5px;
  line-height: 1.7;
}

.confirm-ai-warning svg {
  flex: 0 0 auto;
  margin-top: 2px;
}

.ai-entry-btn {
  border-color: #cdbfe3;
  background: #f5f0fb;
  color: #60468f;
}

.ai-entry-btn:hover:not(:disabled) {
  border-color: #b39cd5;
  background: #fbf8ff;
  box-shadow: 0 4px 14px rgba(91, 67, 137, 0.1);
}

.confirm-check input {
  width: 15px;
  height: 15px;
  flex: 0 0 auto;
  margin-top: 2px;
  accent-color: var(--teal);
}

.action-error {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 0;
  color: var(--danger);
  font-size: 11px;
  line-height: 1.6;
}

.delete-body {
  position: relative;
  padding-left: 38px;
}

.delete-warning {
  position: absolute;
  top: 0;
  left: 0;
  color: #a45e32;
}

.delete-body p {
  margin: 0;
  color: #4b514a;
  font-size: 12px;
  line-height: 1.8;
}

.answer-cards-panel { margin-top: 14px; }
.answer-cards-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
.answer-cards-head h3 { margin: 2px 0 3px; font-family: var(--serif); font-size: 18px; }
.answer-cards-head h3 small { margin-left: 6px; color: #97866f; font-family: var(--sans); font-size: 10px; font-weight: 400; }
.answer-cards-head p { margin: 0; color: #8d7d67; font-size: 11px; line-height: 1.6; }
.answer-card-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.answer-card-item { padding: 10px 11px; border: 1px solid #e4d8c4; border-radius: 10px; background: #fffdf7; }
.answer-card-item > header { display: flex; align-items: center; gap: 5px; }
.answer-card-item > header .icon-btn { margin-left: auto; color: #9c7c62; }
.answer-card-subject { padding: 1px 6px; border-radius: 999px; background: #eaf4ef; color: #2f6b59; font-size: 9px; font-weight: 700; }
.answer-card-chapter { color: #9a886f; font-size: 10px; }
.answer-card-item h4 { margin: 7px 0 5px; color: #3c493f; font-size: 13px; }
.answer-card-content { max-height: 240px; overflow: auto; padding: 7px 8px; border-radius: 7px; background: #fffefa; color: #47564b; font-size: 11.5px; line-height: 1.75; overflow-wrap: anywhere; }
.answer-card-item details { margin-top: 6px; color: #766752; font-size: 11px; }
.answer-card-item details summary { cursor: pointer; }
.answer-card-item footer { display: flex; justify-content: space-between; gap: 8px; margin-top: 7px; color: #a2937e; font-size: 9px; }
.answer-card-item footer .mono { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (max-width: 1050px) {
  .answer-card-grid { grid-template-columns: 1fr; }
  .bank-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .page-heading {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
