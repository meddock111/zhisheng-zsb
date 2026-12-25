<script setup lang="ts">
import { computed, onActivated, onMounted, ref } from 'vue'
import { BarChart3, CalendarClock, Check, CircleAlert, LoaderCircle, RefreshCw, Target } from 'lucide-vue-next'
import type { StudyStats } from '@shared/types'
import { friendlyError } from '@/lib/format'

const stats = ref<StudyStats | null>(null)
const loading = ref(true)
const error = ref('')

async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    stats.value = await window.studyApi.getStudyStats()
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    loading.value = false
  }
}

const maxDaily = computed(() => Math.max(1, ...(stats.value?.daily.map((day) => day.answered) ?? [0])))
const dailyTotal = computed(() => stats.value?.daily.reduce((sum, day) => sum + day.answered, 0) ?? 0)

onMounted(() => void load())
onActivated(() => {
  if (!loading.value) void load()
})
</script>

<template>
  <div class="page-shell stats-page">
    <header class="page-heading">
      <div>
        <p class="page-kicker">STUDY ANALYTICS · 学习统计</p>
        <h1 class="page-title">看见自己的正确率与节奏</h1>
        <p class="page-desc">统计来自本机 SQLite 的真实作答记录；没有云同步数据，也不虚构排名。</p>
      </div>
      <button class="btn" type="button" :disabled="loading" @click="load">
        <RefreshCw :size="15" :class="{ spin: loading }" />
        刷新统计
      </button>
    </header>

    <div v-if="loading && !stats" class="stats-empty"><LoaderCircle :size="24" class="spin" /> 正在计算本地学习记录…</div>
    <div v-else-if="error && !stats" class="stats-empty stats-error">
      <CircleAlert :size="23" /> {{ error }}
      <button class="btn btn-sm" type="button" @click="load">重试</button>
    </div>
    <template v-else-if="stats">
      <section class="stat-tiles">
        <article class="stat-tile">
          <span class="tile-icon teal"><Target :size="20" /></span>
          <div><p>累计作答</p><strong>{{ stats.totalAnswered }}<small> 题</small></strong><span>已提交的选择/判断/填空作答</span></div>
        </article>
        <article class="stat-tile">
          <span class="tile-icon blue"><Check :size="20" /></span>
          <div><p>总正确率</p><strong>{{ stats.accuracy }}<small>%</small></strong><span>答对 {{ stats.totalCorrect }} 题</span></div>
        </article>
        <article class="stat-tile">
          <span class="tile-icon amber"><CalendarClock :size="20" /></span>
          <div><p>待复习</p><strong>{{ stats.reviewDueCount }}<small> 题</small></strong><span>到期后会出现在“间隔复习”</span></div>
        </article>
        <article class="stat-tile">
          <span class="tile-icon violet"><BarChart3 :size="20" /></span>
          <div><p>已完成考试</p><strong>{{ stats.examsCompleted }}<small> 场</small></strong><span>模拟卷 / 智能组卷 / 限时训练</span></div>
        </article>
      </section>

      <div class="stats-grid">
        <section class="stats-card daily-card">
          <header><div><p class="section-kicker">LAST 14 DAYS</p><h3>近 14 天作答</h3></div><span>{{ dailyTotal }} 题</span></header>
          <div class="bar-chart" role="img" aria-label="近14天作答柱状图">
            <div v-for="day in stats.daily" :key="day.date" class="bar-column" :title="`${day.date}：${day.answered} 题，正确 ${day.correct}`">
              <div class="bar-track">
                <div class="bar-fill" :style="{ height: `${day.answered ? Math.max(4, (day.answered / maxDaily) * 100) : 0}%` }">
                  <i :style="{ height: `${day.answered ? (day.correct / day.answered) * 100 : 0}%` }" />
                </div>
              </div>
              <span>{{ day.date.slice(5) }}</span>
            </div>
          </div>
          <p class="chart-legend"><i class="legend-total" /> 作答量 <i class="legend-correct" /> 其中正确</p>
        </section>

        <section class="stats-card subject-card">
          <header><div><p class="section-kicker">BY SUBJECT</p><h3>四科正确率</h3></div></header>
          <div v-for="subject in stats.subjects" :key="subject.code" class="subject-row">
            <div class="subject-row-top"><strong>{{ subject.name }}</strong><span>{{ subject.answered }} 题 · {{ subject.accuracy }}%</span></div>
            <div class="accuracy-track"><span :style="{ width: `${subject.accuracy}%` }" /></div>
          </div>
          <p v-if="stats.totalAnswered === 0" class="stats-hint">还没有提交作答。去章节练习答几题后，这里会自动更新。</p>
        </section>
      </div>

      <section class="stats-card exams-card">
        <header><div><p class="section-kicker">EXAM HISTORY</p><h3>最近考试</h3></div></header>
        <div v-if="stats.recentExams.length === 0" class="stats-hint">还没有交卷记录。可在“模拟考试”生成原创模拟卷、智能组卷或限时训练。</div>
        <table v-else class="exam-table">
          <thead><tr><th>考试</th><th>类型</th><th>题量</th><th>正确</th><th>得分</th><th>交卷时间</th></tr></thead>
          <tbody>
            <tr v-for="exam in stats.recentExams" :key="exam.attemptId">
              <td>{{ exam.title }}<small v-if="exam.autoSubmitted"> · 到点自动交卷</small></td>
              <td>{{ exam.kind === 'mock' ? '原创模拟卷' : exam.kind === 'smart' ? '智能组卷' : '限时训练' }}</td>
              <td>{{ exam.answered }} / {{ exam.total }}</td>
              <td>{{ exam.correct }}</td>
              <td><strong>{{ exam.score }}</strong></td>
              <td>{{ exam.finishedAt ? new Date(exam.finishedAt).toLocaleString('zh-CN', { hour12: false }) : '—' }}</td>
            </tr>
          </tbody>
        </table>
      </section>
      <p class="stats-foot">生成于 {{ new Date(stats.generatedAt).toLocaleString('zh-CN', { hour12: false }) }}。正确率只统计已提交的客观题；AI 批改分数不计入这里。</p>
    </template>
  </div>
</template>

<style scoped>
.stats-page { overflow-y: auto; }
.stats-empty { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 70px 20px; color: #898276; }
.stats-error { color: var(--danger); }
.stat-tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
.stat-tile { display: flex; align-items: flex-start; gap: 10px; padding: 16px; border: 1px solid var(--line); border-radius: 14px; background: rgba(255, 254, 250, .86); }
.tile-icon { display: inline-flex; width: 36px; height: 36px; align-items: center; justify-content: center; flex: 0 0 auto; border-radius: 10px; }
.tile-icon.teal { background: #e1efea; color: #1e685c; }
.tile-icon.blue { background: #e4edf7; color: #315b8a; }
.tile-icon.amber { background: #f5ead6; color: #8d6226; }
.tile-icon.violet { background: #ebe4f5; color: #694e95; }
.stat-tile p { margin: 0; color: #898174; font-size: 10px; }
.stat-tile strong { display: block; margin: 1px 0 2px; font-family: var(--serif); font-size: 27px; line-height: 1.2; }
.stat-tile strong small { font-family: inherit; font-size: 11px; font-weight: 500; color: #8b8375; }
.stat-tile div > span { color: #978f81; font-size: 9.5px; }
.stats-grid { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 14px; margin-bottom: 14px; }
.stats-card { padding: 16px 18px; border: 1px solid var(--line); border-radius: 14px; background: rgba(255, 254, 250, .88); }
.stats-card > header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; }
.stats-card h3 { margin: 2px 0 0; font-family: var(--serif); font-size: 17px; }
.stats-card header > span { color: #8a7c66; font-family: var(--mono); font-size: 10px; }
.section-kicker { margin: 0; color: #a18a65; font-family: var(--mono); font-size: 8px; font-weight: 700; letter-spacing: .12em; }
.bar-chart { display: flex; align-items: flex-end; gap: 7px; height: 160px; padding: 6px 2px 0; }
.bar-column { display: flex; min-width: 0; flex: 1; flex-direction: column; align-items: center; gap: 5px; height: 100%; }
.bar-column > span { color: #a39a8b; font-family: var(--mono); font-size: 8px; white-space: nowrap; }
.bar-track { display: flex; width: 100%; min-height: 0; flex: 1; align-items: flex-end; justify-content: center; }
.bar-fill { position: relative; display: block; width: 70%; max-width: 20px; min-height: 2px; overflow: hidden; border-radius: 4px 4px 1px 1px; background: #c9dcd5; }
.bar-fill i { position: absolute; left: 0; right: 0; bottom: 0; display: block; background: #2d786b; }
.chart-legend { display: flex; gap: 4px 12px; align-items: center; margin: 8px 0 0; color: #958c7e; font-size: 9.5px; }
.chart-legend i { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 3px; }
.legend-total { background: #c9dcd5; }.legend-correct { background: #2d786b; }
.subject-row { margin-bottom: 10px; }
.subject-row-top { display: flex; justify-content: space-between; gap: 10px; margin-bottom: 4px; font-size: 11px; }
.subject-row-top span { color: #8d8374; font-family: var(--mono); font-size: 9.5px; }
.accuracy-track { height: 6px; overflow: hidden; border-radius: 99px; background: #eee7db; }
.accuracy-track span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #3a8172, #79ad9a); }
.stats-hint { color: #8e8679; font-size: 11px; line-height: 1.8; }
.exam-table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
.exam-table th { padding: 0 8px 7px 0; color: #9a8e7c; font-weight: 500; text-align: left; }
.exam-table td { padding: 8px 8px 8px 0; border-top: 1px solid #ebe4d8; color: #46534e; }
.exam-table small { color: #aa7a4e; }
.stats-foot { margin: 12px 0 0; color: #9b9284; font-size: 9.5px; }
@media (max-width: 1100px) { .stat-tiles { grid-template-columns: repeat(2, 1fr); } .stats-grid { grid-template-columns: 1fr; } }
</style>
