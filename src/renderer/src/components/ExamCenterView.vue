<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { ClipboardList, Clock3, FileText, ListChecks, ShieldAlert, Sparkles, Timer } from 'lucide-vue-next'
import { SUBJECTS } from '@shared/catalog'
import type { AppOverview, Difficulty, ExamKind, ExamStartRequest, SubjectCode } from '@shared/types'

const props = defineProps<{ overview: AppOverview }>()
const emit = defineEmits<{
  startExam: [request: ExamStartRequest]
  openTools: []
  openSettings: []
}>()

const activeKind = ref<ExamKind>('mock')
const forms = reactive<Record<ExamKind, { subject: string; count: number; minutes: number; difficulty: string }>>({
  mock: { subject: 'all', count: 25, minutes: 45, difficulty: 'all' },
  smart: { subject: 'all', count: 20, minutes: 30, difficulty: 'all' },
  timed: { subject: 'all', count: 10, minutes: 15, difficulty: 'all' }
})
const starting = ref(false)
const progressSummary = computed(() =>
  SUBJECTS.map((subject) => {
    const selected = new Set(props.overview.learningProgress?.[subject.code] ?? [])
    const subjectInfo = props.overview.subjects.find((item) => item.code === subject.code)
    const chapters = (subjectInfo?.chapters ?? []).filter((chapter) => selected.has(chapter.name))
    const count = chapters.reduce((sum, chapter) => sum + chapter.count, 0)
    return `${subject.shortName} ${chapters.length} 章/${count} 题`
  }).join(' · ')
)

const kinds: Array<{ code: ExamKind; title: string; kicker: string; desc: string }> = [
  { code: 'mock', title: '原创模拟卷', kicker: 'MOCK PAPER', desc: '按四科/单科和章节均匀抽题，覆盖整卷节奏；全部为本项目原创题，不是官方真题。' },
  { code: 'smart', title: '智能组卷', kicker: 'SMART PAPER', desc: '优先从错题更集中的章节抽题，再搭配其他章节，生成针对薄弱处的练习卷。' },
  { code: 'timed', title: '限时训练', kicker: 'TIMED SPRINT', desc: '小题量、短时间，训练考场节奏；到时自动交卷，未作答按未得分处理。' }
]

function start(): void {
  if (starting.value) return
  const form = forms[activeKind.value]
  const count = Math.round(Number(form.count))
  const minutes = Math.round(Number(form.minutes))
  if (!Number.isFinite(count) || count < 1 || count > 200) return
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 600) return
  starting.value = true
  const request: ExamStartRequest = {
    kind: activeKind.value,
    subject: form.subject === 'all' ? null : (form.subject as SubjectCode),
    questionCount: count,
    durationMinutes: minutes,
    difficulty: form.difficulty === 'all' ? null : (Number(form.difficulty) as Difficulty)
  }
  emit('startExam', request)
  window.setTimeout(() => {
    starting.value = false
  }, 800)
}
</script>

<template>
  <div class="page-shell exam-centre-page">
    <header class="page-heading">
      <div>
        <p class="page-kicker">EXAM CENTRE · 模拟考试</p>
        <h1 class="page-title">把练习变成有截止时间的考试</h1>
        <p class="page-desc">原创模拟卷、智能组卷、限时训练都在这里。生成后进入左侧做题区与右侧画板，带倒计时与交卷；题目只从<strong>当前学习进度所勾选的章节</strong>里出，全部来自已审核题库，<strong>不是官方真题</strong>。</p>
      </div>
    </header>

    <div class="exam-tabs">
      <button v-for="kind in kinds" :key="kind.code" type="button" :class="{ active: activeKind === kind.code }" @click="activeKind = kind.code">
        <ClipboardList v-if="kind.code === 'mock'" :size="19" />
        <Sparkles v-else-if="kind.code === 'smart'" :size="19" />
        <Timer v-else :size="19" />
        <span><strong>{{ kind.title }}</strong><small>{{ kind.kicker }}</small></span>
      </button>
    </div>

    <section class="exam-builder card">
      <div class="builder-copy">
        <p class="section-kicker">{{ kinds.find((kind) => kind.code === activeKind)?.kicker }}</p>
        <h2>{{ kinds.find((kind) => kind.code === activeKind)?.title }}</h2>
        <p>{{ kinds.find((kind) => kind.code === activeKind)?.desc }}</p>
      </div>
      <form class="builder-form" @submit.prevent="start">
        <label>
          <span>科目范围</span>
          <select v-model="forms[activeKind].subject" aria-label="模拟考试科目">
            <option value="all">四科综合</option>
            <option v-for="subject in SUBJECTS" :key="subject.code" :value="subject.code">{{ subject.name }}</option>
          </select>
        </label>
        <label>
          <span>题量</span>
          <input v-model.number="forms[activeKind].count" type="number" min="1" max="200" step="1" aria-label="模拟考试题量" />
        </label>
        <label>
          <span>限时（分钟）</span>
          <input v-model.number="forms[activeKind].minutes" type="number" min="1" max="600" step="1" aria-label="模拟考试分钟数" />
        </label>
        <label>
          <span>难度</span>
          <select v-model="forms[activeKind].difficulty" aria-label="模拟考试难度">
            <option value="all">混合难度</option>
            <option v-for="level in 5" :key="level" :value="String(level)">{{ level }} 档</option>
          </select>
        </label>
        <button class="btn btn-primary builder-start" type="submit" :disabled="starting">
          <ListChecks :size="16" />
          {{ starting ? '正在组卷…' : '生成并开始考试' }}
        </button>
      </form>
    </section>
    <p class="builder-progress-note">
      当前抽题范围：<strong>{{ progressSummary }}</strong>
      <button type="button" class="btn btn-sm" @click="emit('openSettings')">修改学习进度</button>
    </p>

    <div class="exam-explain">
      <article><Clock3 :size="17" /><div><strong>自动交卷</strong><p>到倒计时结束会自动交卷；未提交的题按 0 分计，已勾选但未提交的选项不会自动算作答。</p></div></article>
      <article><ListChecks :size="17" /><div><strong>交卷后看结果</strong><p>显示总分（百分制，按题量等权）、全对/少选题数与各科正确率；<strong>多选题少选得 1 分，选错/多选或未选 0 分，全对得本题满分</strong>。结果会进入“统计”的考试历史。</p></div></article>
      <article><ShieldAlert :size="17" /><div><strong>考试范围与授权</strong><p>试卷只抽本机已审核题。山东 2027 官方真题未取得复制许可，所以未内置；可在“学习工具 → 批量导入”导入你有权使用的题目。</p></div></article>
    </div>

    <section class="official-strip">
      <div>
        <p class="section-kicker">ABOUT REAL PAPERS</p>
        <h3>官方真题：未内置，不用“模拟”冒充</h3>
        <p>山东省教育招生考试院 2027 考试要求没有样题；官网也未授权复制转载。本版没有官方真题与标准答案文件；如果你有书面授权或自己整理的材料，可自行批量导入，每题会标明来源与版权声明。</p>
      </div>
      <button class="btn" type="button" @click="emit('openTools')"><FileText :size="15" /> 去学习工具导入</button>
    </section>
  </div>
</template>

<style scoped>
.exam-centre-page { overflow-y: auto; }
.exam-tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 14px; }
.exam-tabs button { display: flex; align-items: center; gap: 9px; padding: 12px 13px; border: 1px solid var(--line); border-radius: 12px; background: rgba(255, 254, 250, .75); color: #6e6556; text-align: left; transition: all .15s; }
.exam-tabs button:hover { border-color: #b9a98d; }
.exam-tabs button.active { border-color: #8f7550; background: #fffaf0; color: #453725; box-shadow: 0 4px 14px rgba(112, 84, 42, .08); }
.exam-tabs button span { display: flex; flex-direction: column; }
.exam-tabs strong { font-family: var(--serif); font-size: 15px; }
.exam-tabs small { margin-top: 2px; color: #a29074; font-family: var(--mono); font-size: 8px; letter-spacing: .08em; }
.exam-builder { display: grid; grid-template-columns: minmax(0, .8fr) minmax(0, 1.4fr); gap: 22px; align-items: center; padding: 20px 22px; margin-bottom: 14px; }
.builder-copy h2 { margin: 3px 0 5px; font-family: var(--serif); font-size: 23px; }
.builder-copy p:last-child { margin: 0; color: #807769; font-size: 10.5px; line-height: 1.85; }
.section-kicker { margin: 0; color: #a18a65; font-family: var(--mono); font-size: 8px; font-weight: 700; letter-spacing: .12em; }
.builder-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.builder-form label { display: flex; flex-direction: column; gap: 4px; }
.builder-form label > span { color: #7e7362; font-size: 10px; font-weight: 600; }
.builder-form input, .builder-form select { height: 34px; padding: 0 9px; border: 1px solid #dcd2c2; border-radius: 8px; background: #fffdf8; color: #35443d; font-size: 11px; }
.builder-start { grid-column: span 2; height: 37px; }
.builder-progress-note { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: -3px 0 14px; padding: 8px 12px; border: 1px dashed #cfdcd4; border-radius: 9px; background: #f7fbf8; color: #64766c; font-size: 10.5px; line-height: 1.6; }
.builder-progress-note strong { color: #335849; font-weight: 600; }
.exam-explain { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 14px; }
.exam-explain article { display: flex; gap: 8px; padding: 12px 13px; border: 1px solid #e0d7c8; border-radius: 11px; background: rgba(255, 253, 248, .72); }
.exam-explain svg { flex: 0 0 auto; margin-top: 2px; color: #8b744f; }
.exam-explain strong { font-size: 11px; color: #4b463b; }
.exam-explain p { margin: 3px 0 0; color: #857c6d; font-size: 9.5px; line-height: 1.75; }
.official-strip { display: flex; align-items: center; gap: 20px; padding: 16px 18px; border: 1px solid #dbc9ae; border-radius: 12px; background: #fbf5e9; }
.official-strip h3 { margin: 3px 0 4px; font-family: var(--serif); font-size: 16px; }
.official-strip p:last-child { margin: 0; color: #84745e; font-size: 10px; line-height: 1.75; }
@media (max-width: 1050px) { .exam-builder { grid-template-columns: 1fr; } .exam-explain { grid-template-columns: 1fr; } .official-strip { align-items: flex-start; flex-direction: column; } }
</style>
