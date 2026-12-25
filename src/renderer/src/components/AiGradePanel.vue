<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Check, CircleAlert, FilePenLine, History, LoaderCircle, PenLine, Sparkles } from 'lucide-vue-next'
import { SUBJECTS } from '@shared/catalog'
import type { AiGradeRecord, AiGradeRequest, SubjectCode } from '@shared/types'
import MathContent from './MathContent.vue'
import { excerpt, formatDateTime, friendlyError } from '@/lib/format'

const emit = defineEmits<{ toast: [payload: { type: 'info' | 'success' | 'warning' | 'error'; message: string }] }>()
const kind = ref<'solution' | 'essay'>('solution')
const subject = ref<'none' | SubjectCode>('chinese')
const prompt = ref('')
const answer = ref('')
const rubric = ref('')
const busy = ref(false)
const error = ref('')
const grades = ref<AiGradeRecord[]>([])
const selected = ref<AiGradeRecord | null>(null)

async function loadHistory(): Promise<void> {
  try {
    grades.value = await window.studyApi.listAiGrades()
  } catch {
    // History is optional; grading still works.
  }
}

async function submitGrade(): Promise<void> {
  if (busy.value) return
  if (!prompt.value.trim()) {
    error.value = kind.value === 'essay' ? '请填写作文题目与要求。' : '请填写题目或作答任务。'
    return
  }
  if (answer.value.trim().length < 10) {
    error.value = '请至少填写 10 个字的作答内容。'
    return
  }
  busy.value = true
  error.value = ''
  try {
    const request: AiGradeRequest = {
      kind: kind.value,
      subject: subject.value === 'none' ? null : subject.value,
      prompt: prompt.value,
      answer: answer.value,
      rubric: rubric.value
    }
    const result = await window.studyApi.gradeWork(request)
    selected.value = result
    grades.value = [result, ...grades.value].slice(0, 20)
    emit('toast', { type: 'success', message: 'AI 批改完成；这是参考性批改，不是官方评分。' })
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    busy.value = false
  }
}

onMounted(() => void loadHistory())
</script>

<template>
  <div class="grade-panel">
    <div class="grade-head">
      <div>
        <h2>AI 自动批改与作文批改</h2>
        <p>提交一段主观解答或作文，AI 会按步骤/评分维度指出问题、给出修改建议。它<strong>不是官方阅卷</strong>，也不保证提分；需要先在设置中配置 AI 接口，提交内容会发送给你配置的服务商。</p>
      </div>
      <div class="kind-tabs">
        <button type="button" :class="{ active: kind === 'solution' }" @click="kind = 'solution'"><PenLine :size="14" /> 主观解答批改</button>
        <button type="button" :class="{ active: kind === 'essay' }" @click="kind = 'essay'"><FilePenLine :size="14" /> 作文批改</button>
      </div>
    </div>

    <div class="grade-grid">
      <form class="grade-form" @submit.prevent="submitGrade">
        <label>
          <span>科目（可留空）</span>
          <select v-model="subject">
            <option value="none">通用</option>
            <option v-for="item in SUBJECTS" :key="item.code" :value="item.code">{{ item.name }}</option>
          </select>
        </label>
        <label>
          <span>{{ kind === 'essay' ? '作文题目与要求 *' : '题目 / 作答任务 *' }}</span>
          <textarea v-model="prompt" rows="4" maxlength="8000" :placeholder="kind === 'essay' ? '如：以“慢下来”为题写一篇不少于 800 字的议论文。' : '粘贴或输入题目、已知条件与要求。'" />
        </label>
        <label>
          <span>{{ kind === 'essay' ? '我的作文 *' : '我的解答 *' }} <small>至少 10 个字</small></span>
          <textarea v-model="answer" rows="10" maxlength="20000" :placeholder="kind === 'essay' ? '在此输入或粘贴作文全文…' : '写出你的步骤与答案；数学公式可用 $...$。'" />
        </label>
        <label>
          <span>补充评分标准 / 教师要求（可选）</span>
          <textarea v-model="rubric" rows="2" maxlength="4000" placeholder="如：立意 30 分、结构 25 分、语言 25 分、格式 20 分；或只指出步骤 2 的符号错误。" />
        </label>
        <p v-if="error" class="grade-error"><CircleAlert :size="14" /> {{ error }}</p>
        <button class="btn btn-primary" type="submit" :disabled="busy">
          <LoaderCircle v-if="busy" :size="15" class="spin" />
          <Sparkles v-else :size="15" />
          {{ busy ? 'AI 正在批改…' : kind === 'essay' ? '开始 AI 作文批改' : '开始 AI 批改' }}
        </button>
        <p class="grade-note">只在你主动点击时联网。AI 输出可能有误；请与老师、标准答案和自己的判断核对，不要把 AI 分数当作官方结论。</p>
      </form>

      <section v-if="selected" class="grade-result">
        <header>
          <div><p class="kicker">AI GRADE RESULT · {{ selected.kind === 'essay' ? '作文' : '解答' }}</p><h3>参考评分 <strong>{{ selected.content.score }}</strong><small>/ 100</small> · {{ selected.content.level }}</h3></div>
          <span class="model-tag">{{ selected.provider }} · {{ selected.model }}</span>
        </header>
        <div class="result-block summary"><h4>总评与扣分依据</h4><MathContent :text="selected.content.summary" /></div>
        <div v-if="selected.content.strengths.length" class="result-block good"><h4>做得好的地方</h4><ul><li v-for="(item, index) in selected.content.strengths" :key="index"><MathContent :text="item" /></li></ul></div>
        <div v-if="selected.content.issues.length" class="result-block bad"><h4>需要修改的地方</h4><ol><li v-for="(issue, index) in selected.content.issues" :key="index"><strong>{{ issue.location || '整体' }}</strong><MathContent :text="issue.problem" /><p>改法：<MathContent :text="issue.fix" /></p></li></ol></div>
        <div v-if="selected.content.nextSteps.length" class="result-block"><h4>下一步练习</h4><ul><li v-for="(item, index) in selected.content.nextSteps" :key="index"><MathContent :text="item" /></li></ul></div>
        <div v-if="selected.content.revisedExcerpt" class="result-block"><h4>示范修改片段</h4><MathContent :text="selected.content.revisedExcerpt" /></div>
        <p class="result-disclaimer"><CircleAlert :size="12" /> AI 批改是参考性反馈，不是官方评分；分数不进入统计。</p>
      </section>
      <section v-else class="grade-empty"><Sparkles :size="27" /><strong>你的批改结果会显示在这里</strong><p>可以先在左侧选“作文批改”，粘贴一篇自己的作文，试试维度反馈。</p></section>
    </div>

    <section class="grade-history">
      <header><History :size="16" /><h3>最近批改记录</h3><span>{{ grades.length }} 条</span></header>
      <div v-if="grades.length === 0" class="history-empty">还没有 AI 批改记录。</div>
      <button v-for="grade in grades" :key="grade.id" type="button" class="history-row" :class="{ active: selected?.id === grade.id }" @click="selected = grade">
        <span class="history-score">{{ grade.content.score }}</span>
        <span class="history-main"><strong>{{ excerpt(grade.prompt, 52) }}</strong><small>{{ grade.kind === 'essay' ? '作文批改' : '解答批改' }} · {{ formatDateTime(grade.createdAt) }} · {{ grade.provider }} / {{ grade.model }}</small></span>
        <Check v-if="selected?.id === grade.id" :size="14" />
      </button>
    </section>
  </div>
</template>

<style scoped>
.grade-panel { display: flex; flex-direction: column; gap: 13px; }
.grade-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 15px; }
.grade-head h2 { margin: 0 0 4px; font-family: var(--serif); font-size: 21px; }
.grade-head p { margin: 0; color: #817768; font-size: 10.5px; line-height: 1.8; }
.kind-tabs { display: flex; flex: 0 0 auto; gap: 4px; padding: 3px; border: 1px solid #dfd5c3; border-radius: 9px; background: #f9f3e7; }
.kind-tabs button { display: inline-flex; align-items: center; gap: 4px; padding: 6px 9px; border-radius: 6px; color: #84745d; font-size: 10px; white-space: nowrap; }
.kind-tabs button.active { background: #fffdf8; color: #573f23; font-weight: 700; box-shadow: 0 1px 4px rgba(101, 76, 40, .1); }
.grade-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; align-items: start; }
.grade-form { display: flex; flex-direction: column; gap: 9px; padding: 15px; border: 1px solid var(--line); border-radius: 12px; background: #fffdf9; }
.grade-form label { display: flex; flex-direction: column; gap: 4px; }
.grade-form label > span { color: #6e6557; font-size: 10.5px; font-weight: 600; }
.grade-form label small { margin-left: 3px; color: #a1937e; font-weight: 400; }
.grade-form select, .grade-form textarea { padding: 7px 8px; border: 1px solid #dcd2c1; border-radius: 8px; background: #fffefa; color: #3e4942; font-size: 11px; line-height: 1.7; }
.grade-form textarea { resize: vertical; }
.grade-form button { align-self: flex-start; }
.grade-note { margin: 0; color: #998e7d; font-size: 9.5px; line-height: 1.75; }
.grade-error { display: flex; align-items: flex-start; gap: 4px; margin: 0; color: var(--danger); font-size: 10.5px; line-height: 1.6; overflow-wrap: anywhere; }
.grade-result { padding: 15px 16px; border: 1px solid #d8cbe9; border-radius: 13px; background: linear-gradient(170deg, #fcf9ff, #fffdf9); }
.grade-result > header { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
.grade-result h3 { margin: 2px 0 8px; font-family: var(--serif); font-size: 17px; }
.grade-result h3 strong { color: #6c4c97; font-size: 27px; }
.grade-result h3 small { color: #9c8c9f; font-size: 10px; font-weight: 400; }
.kicker { margin: 0; color: #927aa9; font-family: var(--mono); font-size: 8px; font-weight: 700; letter-spacing: .1em; }
.model-tag { flex: 0 0 auto; padding: 2px 6px; border: 1px solid #d6c8e7; border-radius: 99px; color: #7b6595; font-size: 9px; }
.result-block { margin-top: 8px; padding: 9px 10px; border: 1px solid #e4daea; border-radius: 8px; background: #fffefa; font-size: 11px; line-height: 1.75; color: #475249; }
.result-block h4 { margin: 0 0 3px; color: #5c447d; font-size: 11px; }
.result-block ul, .result-block ol { margin: 0; padding-left: 18px; }
.result-block li { margin-bottom: 4px; }
.result-block p { margin: 3px 0 0; }
.result-block.bad { background: #fdf6f1; border-color: #ead4c6; }
.result-block.bad h4 { color: #8b4d36; }
.result-block.good { background: #f7faf3; border-color: #d6e1c7; }
.result-block.good h4 { color: #456444; }
.result-disclaimer { display: flex; align-items: flex-start; gap: 4px; margin: 9px 0 0; color: #9a8d9d; font-size: 9.5px; line-height: 1.7; }
.grade-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 370px; padding: 20px; border: 1px dashed #d8cdbc; border-radius: 13px; color: #b0a28b; text-align: center; }
.grade-empty strong { margin-top: 8px; color: #8a7b63; font-family: var(--serif); font-size: 16px; }
.grade-empty p { margin: 4px 0 0; color: #a4967e; font-size: 10px; }
.grade-history { padding: 14px 15px; border: 1px solid var(--line); border-radius: 12px; background: #fffdf9; }
.grade-history > header { display: flex; align-items: center; gap: 6px; margin-bottom: 7px; color: #68563f; }
.grade-history h3 { margin: 0; font-family: var(--serif); font-size: 15px; }
.grade-history header > span { margin-left: auto; color: #9e907b; font-family: var(--mono); font-size: 9px; }
.history-empty { color: #9f927f; font-size: 10px; }
.history-row { display: flex; align-items: center; gap: 9px; width: 100%; padding: 7px 6px; border-top: 1px solid #efe7da; text-align: left; }
.history-row.active { background: #f8f2e9; }
.history-score { display: inline-flex; width: 30px; height: 30px; align-items: center; justify-content: center; flex: 0 0 auto; border-radius: 8px; background: #ece3f4; color: #65468e; font-family: var(--serif); font-size: 15px; }
.history-main { display: flex; min-width: 0; flex: 1; flex-direction: column; }
.history-main strong { overflow: hidden; color: #425048; font-size: 10.5px; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.history-main small { color: #a0917c; font-size: 9px; }
@media (max-width: 1100px) { .grade-grid { grid-template-columns: 1fr; } .grade-head { flex-direction: column; } }
</style>
