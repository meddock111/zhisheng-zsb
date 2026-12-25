<script setup lang="ts">
import { computed, onActivated, onMounted, ref } from 'vue'
import { CalendarClock, CircleAlert, Clock3, LoaderCircle, RefreshCw, RotateCcw } from 'lucide-vue-next'
import type { ReviewScheduleItem, ReviewSummary } from '@shared/types'
import { excerpt, formatDateTime, friendlyError } from '@/lib/format'

const emit = defineEmits<{ startReview: [restart: boolean] }>()
const summary = ref<ReviewSummary | null>(null)
const loading = ref(true)
const error = ref('')

async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    summary.value = await window.studyApi.getReviewSummary()
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    loading.value = false
  }
}

const dueItems = computed(() => (summary.value?.items ?? []).filter((item) => item.dueAt <= new Date().toISOString()))
const upcoming = computed(() => (summary.value?.items ?? []).filter((item) => item.dueAt > new Date().toISOString()).slice(0, 12))

function stateLabel(item: ReviewScheduleItem): string {
  if (item.dueAt <= new Date().toISOString()) return '已到期'
  if (item.dueAt.slice(0, 10) === new Date().toISOString().slice(0, 10)) return '今天'
  return formatDateTime(item.dueAt)
}

onMounted(() => void load())
onActivated(() => {
  if (!loading.value) void load()
})
</script>

<template>
  <div class="page-shell review-page">
    <header class="page-heading">
      <div>
        <p class="page-kicker">SPACED REVIEW · 间隔复习</p>
        <h1 class="page-title">在快忘记的时候，再练一次</h1>
        <p class="page-desc">答错题自动进入复习队列：次日、再 2 天、4 天、7 天、15 天、30 天递进；复习时答对会推进下一档，答错会回到最近一档。手动移出错题本会同时停止这道题的复习。</p>
      </div>
      <button class="btn" type="button" :disabled="loading" @click="load"><RefreshCw :size="15" :class="{ spin: loading }" /> 刷新</button>
    </header>

    <div v-if="loading && !summary" class="review-empty"><LoaderCircle :size="24" class="spin" /> 读取复习计划…</div>
    <div v-else-if="error && !summary" class="review-empty error"><CircleAlert :size="23" /> {{ error }}</div>
    <template v-else-if="summary">
      <section class="review-hero">
        <div class="hero-number"><span>今天待复习</span><strong>{{ summary.dueCount }}<small> 题</small></strong></div>
        <div class="hero-copy">
          <p>复习队列共 <strong>{{ summary.totalCount }}</strong> 道题。每次复习的作答会照常计入错题本、统计和画板存档；到期未答不会丢失。</p>
          <p v-if="summary.nextDueAt"><Clock3 :size="13" /> 下一到期时间：{{ formatDateTime(summary.nextDueAt) }}</p>
          <p v-else-if="summary.totalCount === 0">还没有安排复习。先做章节练习，答错的题会自动排入明天。</p>
        </div>
        <div class="hero-actions">
          <button class="btn btn-primary" type="button" :disabled="summary.dueCount === 0" @click="emit('startReview', false)">
            <CalendarClock :size="16" /> 开始今日复习
          </button>
          <button class="btn" type="button" :disabled="summary.dueCount === 0" title="重新开始今日复习会将当前复习卷重置" @click="emit('startReview', true)">
            <RotateCcw :size="14" /> 重开复习卷
          </button>
        </div>
      </section>

      <div class="review-grid">
        <section class="review-card">
          <header><p class="section-kicker">DUE NOW</p><h3>到期题目</h3><span>{{ dueItems.length }} 题</span></header>
          <div v-if="dueItems.length === 0" class="review-empty small">目前没有到期题。继续按自己的节奏练习，下一批会在到期后出现在这里。</div>
          <article v-for="(item, index) in dueItems.slice(0, 30)" :key="item.question.id" class="review-item">
            <span class="item-num">{{ String(index + 1).padStart(2, '0') }}</span>
            <div>
              <p class="item-tags">{{ item.question.subjectName }} · {{ item.question.chapter }} · {{ item.question.knowledgePoint }}</p>
              <p class="item-stem">{{ excerpt(item.question.stem, 150) }}</p>
              <p class="item-meta">第 {{ item.stepIndex + 1 }} 档 · 间隔 {{ item.intervalDays }} 天 · {{ stateLabel(item) }}<template v-if="item.lastResult"> · 上次{{ item.lastResult === 'wrong' ? '答错' : '答对' }}</template></p>
            </div>
          </article>
          <p v-if="dueItems.length > 30" class="review-more">仅显示前 30 道；开始复习会按顺序带入最多 80 道到期题。</p>
        </section>

        <section class="review-card upcoming-card">
          <header><p class="section-kicker">UP NEXT</p><h3>即将到期</h3><span>{{ upcoming.length }} 题</span></header>
          <div v-if="upcoming.length === 0" class="review-empty small">暂无后续计划。</div>
          <ul class="upcoming-list">
            <li v-for="item in upcoming" :key="item.question.id">
              <span>{{ formatDateTime(item.dueAt) }}</span>
              <p>{{ excerpt(item.question.stem, 75) }}</p>
              <small>{{ item.question.subjectName }} · 间隔 {{ item.intervalDays }} 天</small>
            </li>
          </ul>
          <div class="review-note">
            <strong>规则说明</strong>
            <p>只有答错过的题会进入复习；答对会延长下次间隔。此排期是本应用自己的间隔复习规则，不是官方备考要求，也不等同于“记忆曲线保证”。</p>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.review-page { overflow-y: auto; }
.review-empty { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 60px 20px; color: #8c8476; font-size: 12px; }
.review-empty.error { color: var(--danger); }
.review-empty.small { align-items: flex-start; padding: 14px 0; }
.review-hero { display: flex; align-items: center; gap: 20px; margin-bottom: 14px; padding: 20px 22px; border: 1px solid #d7c9b4; border-radius: 15px; background: linear-gradient(110deg, #fffcf4, #f5f0e3); }
.hero-number { flex: 0 0 auto; min-width: 140px; padding-right: 20px; border-right: 1px solid #e0d4c0; }
.hero-number span { color: #8e7f67; font-size: 10px; letter-spacing: .08em; }
.hero-number strong { display: block; margin-top: 3px; font-family: var(--serif); font-size: 39px; line-height: 1.1; color: #234a43; }
.hero-number small { color: #847966; font-family: var(--sans); font-size: 12px; font-weight: 500; }
.hero-copy { flex: 1; min-width: 0; color: #746c5f; font-size: 10.5px; line-height: 1.8; }
.hero-copy p { margin: 0 0 4px; display: flex; align-items: flex-start; gap: 4px; }
.hero-actions { display: flex; flex-direction: column; gap: 6px; flex: 0 0 auto; }
.review-grid { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, .9fr); gap: 14px; }
.review-card { padding: 17px 18px; border: 1px solid var(--line); border-radius: 14px; background: rgba(255, 254, 250, .9); }
.review-card > header { display: flex; align-items: baseline; gap: 7px; margin-bottom: 10px; }
.review-card h3 { margin: 1px 0 0; font-family: var(--serif); font-size: 17px; }
.review-card > header > span { margin-left: auto; color: #9a8b76; font-family: var(--mono); font-size: 9.5px; }
.section-kicker { margin: 0; color: #a18a65; font-family: var(--mono); font-size: 8px; font-weight: 700; letter-spacing: .12em; }
.review-item { display: flex; align-items: flex-start; gap: 9px; padding: 10px 0; border-top: 1px solid #ede6dc; }
.item-num { color: #a99a81; font-family: var(--mono); font-size: 9px; padding-top: 2px; }
.item-tags { margin: 0; color: #9b8c73; font-size: 9px; }
.item-stem { margin: 3px 0 0; color: #384842; font-family: var(--serif); font-size: 13px; line-height: 1.65; }
.item-meta { margin: 4px 0 0; color: #9a8d79; font-size: 9px; }
.review-more { color: #9a8d79; font-size: 10px; }
.upcoming-list { display: flex; flex-direction: column; gap: 0; margin: 0; padding: 0; list-style: none; }
.upcoming-list li { padding: 8px 0; border-top: 1px solid #ede6dc; }
.upcoming-list span { color: #7a6c58; font-family: var(--mono); font-size: 9px; }
.upcoming-list p { margin: 2px 0; color: #46534d; font-family: var(--serif); font-size: 11.5px; line-height: 1.6; }
.upcoming-list small { color: #9d907d; font-size: 9px; }
.review-note { margin-top: 12px; padding: 9px 10px; border-radius: 8px; background: #f6f1e6; color: #837665; font-size: 9.5px; line-height: 1.75; }
.review-note strong { color: #695c49; }
.review-note p { margin: 3px 0 0; }
@media (max-width: 1100px) { .review-grid { grid-template-columns: 1fr; } .review-hero { flex-wrap: wrap; } .hero-number { border-right: 0; } }
</style>
