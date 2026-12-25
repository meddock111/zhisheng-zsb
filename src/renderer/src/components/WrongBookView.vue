<script setup lang="ts">
import { computed, onActivated, onMounted, ref } from 'vue'
import {
  BookOpen,
  CircleAlert,
  Clock3,
  LoaderCircle,
  Play,
  RotateCcw,
  Trash2
} from 'lucide-vue-next'
import { formatAnswer } from '@shared/grading'
import type { WrongQuestionRecord } from '@shared/types'
import MathContent from './MathContent.vue'
import { excerpt, formatDateTime, friendlyError } from '@/lib/format'

const emit = defineEmits<{
  startPool: [mode: 'wrong']
  changed: []
  toast: [payload: { type: 'info' | 'success' | 'warning' | 'error'; message: string }]
}>()

const rows = ref<WrongQuestionRecord[]>([])
const loading = ref(true)
const loadError = ref('')
const busyId = ref<string | null>(null)

const subjectCounts = computed(() => {
  const counts = new Map<string, number>()
  for (const row of rows.value) counts.set(row.question.subjectName, (counts.get(row.question.subjectName) ?? 0) + 1)
  return [...counts.entries()].map(([name, count]) => ({ name, count }))
})

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    rows.value = await window.studyApi.listWrongQuestions()
  } catch (error) {
    loadError.value = friendlyError(error)
  } finally {
    loading.value = false
  }
}

async function remove(questionId: string): Promise<void> {
  busyId.value = questionId
  try {
    await window.studyApi.removeWrongQuestion(questionId)
    rows.value = rows.value.filter((row) => row.question.id !== questionId)
    emit('changed')
    emit('toast', { type: 'info', message: '已移出错题本；作答记录仍保留在本地数据库中。' })
  } catch (error) {
    emit('toast', { type: 'error', message: `移出错题失败：${friendlyError(error)}` })
  } finally {
    busyId.value = null
  }
}

function start(): void {
  if (rows.value.length === 0) return
  emit('startPool', 'wrong')
}

onMounted(() => void load())
onActivated(() => {
  if (!loading.value) void load()
})
</script>

<template>
  <div class="page-shell wrong-page">
    <header class="page-heading">
      <div>
        <p class="page-kicker">MISTAKE NOTEBOOK · 错题本</p>
        <h1 class="page-title">把做错的题，变成下一次的分数</h1>
        <p class="page-desc">
          第一版会在客观题提交错误时自动收录错题，记录错误次数与最近一次错误答案。
          提交后的原画板仍锁定保留，可随时重新打开练习。“间隔复习（1/2/4/7 天）”与“顽固错题升级”将在第二版启用。
        </p>
      </div>
      <button class="btn btn-primary retry-button" type="button" :disabled="loading || rows.length === 0" @click="start">
        <Play :size="16" fill="currentColor" />
        开始重练 · {{ rows.length }} 题
      </button>
    </header>

    <section v-if="!loading && rows.length > 0" class="wrong-summary">
      <div class="summary-lead">
        <span class="summary-number">{{ rows.length }}</span>
        <span>道待攻克错题</span>
      </div>
      <div class="summary-chips">
        <span v-for="item in subjectCounts" :key="item.name" class="chip chip-neutral">{{ item.name }} · {{ item.count }}</span>
      </div>
      <p class="summary-tip"><CircleAlert :size="13" /> 点击“重练全部错题”会按当前错题重新组卷；旧记录保留但不再继续。</p>
    </section>

    <div v-if="loading" class="empty-state">
      <LoaderCircle :size="26" class="spin" />
      <p>正在读取本地错题本…</p>
    </div>

    <div v-else-if="loadError" class="empty-state">
      <CircleAlert :size="26" />
      <h3>错题本读取失败</h3>
      <p>{{ loadError }}</p>
      <button class="btn" type="button" @click="load">重新读取</button>
    </div>

    <div v-else-if="rows.length === 0" class="empty-state card empty-card">
      <div class="empty-mark"><RotateCcw :size="29" /></div>
      <h3>错题本还是空的</h3>
      <p>回到章节练习，提交客观题后系统会自动判分；答错的题会出现在这里，并带着错因标签进入下一次重练。</p>
    </div>

    <div v-else class="wrong-list">
      <article v-for="(row, index) in rows" :key="row.question.id" class="wrong-card">
        <div class="wrong-card-top">
          <span class="wrong-order">{{ String(index + 1).padStart(2, '0') }}</span>
          <span class="chip">{{ row.question.subjectName }}</span>
          <span class="wrong-chapter">{{ row.question.chapter }} · {{ row.question.knowledgePoint }}</span>
          <span class="wrong-count">错 {{ row.wrongCount }} 次</span>
        </div>
        <div class="wrong-stem">
          <MathContent :text="row.question.stem" />
        </div>
        <div v-if="row.question.material" class="wrong-material">
          <span>材料</span>
          <MathContent :text="excerpt(row.question.material, 180)" />
        </div>
        <div class="wrong-compare">
          <div class="compare-item compare-bad">
            <span>上次误答</span>
            <strong><MathContent :text="formatAnswer(row.question.type, row.lastWrongAnswer, row.question.options)" /></strong>
          </div>
          <div class="compare-item compare-key">
            <span>标准答案</span>
            <strong><MathContent :text="formatAnswer(row.question.type, row.question.answer, row.question.options)" /></strong>
          </div>
          <div class="compare-tags">
            <span v-for="tag in row.question.errorTags.slice(0, 3)" :key="tag"># {{ tag }}</span>
          </div>
        </div>
        <div class="wrong-card-foot">
          <span class="wrong-time"><Clock3 :size="12" /> 最近答错 {{ formatDateTime(row.lastWrongAt) }} · 首次 {{ formatDateTime(row.firstWrongAt) }}</span>
          <div class="wrong-actions">
            <button
              type="button"
              class="remove-wrong"
              :disabled="busyId === row.question.id"
              title="已掌握：移出错题本"
              @click="remove(row.question.id)"
            >
              <LoaderCircle v-if="busyId === row.question.id" :size="13" class="spin" />
              <Trash2 v-else :size="13" />
              已掌握，移出
            </button>
          </div>
        </div>
      </article>
    </div>

    <div class="local-hint">
      <BookOpen :size="15" />
      <span>错题记录与作答数据只写在本机 SQLite 数据库，不会上传网络。</span>
    </div>
  </div>
</template>

<style scoped>
.wrong-page {
  background:
    radial-gradient(circle at 4% 0%, rgba(219, 188, 143, 0.22), transparent 28%),
    transparent;
}

.retry-button {
  flex: 0 0 auto;
  min-height: 44px;
  padding-left: 19px;
  padding-right: 19px;
}

.wrong-summary {
  display: flex;
  max-width: 1120px;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px 17px;
  margin: 0 auto 14px;
  padding: 12px 17px;
  border: 1px solid #e1dacd;
  border-radius: 12px;
  background: rgba(255, 253, 248, 0.75);
}

.summary-lead {
  display: flex;
  align-items: baseline;
  gap: 5px;
  color: var(--ink-soft);
  font-size: 12px;
}

.summary-number {
  color: var(--teal-dark);
  font-family: Georgia, serif;
  font-size: 26px;
  font-weight: 700;
  line-height: 1;
}

.summary-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.summary-tip {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 0 0 0 auto;
  color: #918776;
  font-size: 10.5px;
  line-height: 1.6;
}

.wrong-list {
  display: flex;
  max-width: 1120px;
  flex-direction: column;
  gap: 11px;
  margin: 0 auto;
}

.wrong-card {
  position: relative;
  overflow: hidden;
  padding: 15px 19px 12px;
  border: 1px solid #e0d8ca;
  border-radius: 15px;
  background: #fffefa;
  box-shadow: 0 1px 2px rgba(44, 38, 27, 0.03), 0 9px 26px rgba(44, 38, 27, 0.045);
}

.wrong-card::before {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 3px;
  background: linear-gradient(180deg, #c4735d, #e0b494);
  content: "";
}

.wrong-card-top {
  display: flex;
  min-width: 0;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.wrong-order {
  margin-right: 3px;
  color: #b0a493;
  font-family: var(--mono);
  font-size: 10px;
  font-weight: 600;
}

.wrong-chapter {
  overflow: hidden;
  color: var(--muted);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wrong-count {
  margin-left: auto;
  padding: 2px 8px;
  border: 1px solid #e7c4b8;
  border-radius: 99px;
  background: #fbede7;
  color: #8d4131;
  font-size: 10px;
  font-weight: 700;
  white-space: nowrap;
}

.wrong-stem {
  margin-top: 8px;
  color: #263430;
  font-family: var(--serif);
  font-size: 15px;
  line-height: 1.9;
}

.wrong-stem :deep(.math-content) {
  line-height: 1.9;
}

.wrong-material {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 7px;
  padding: 7px 11px;
  border-radius: 8px;
  background: #f8f3e9;
  color: #6b6457;
  font-size: 11px;
  line-height: 1.75;
}

.wrong-material > span {
  flex: 0 0 auto;
  color: #a0845e;
  font-weight: 700;
}

.wrong-compare {
  display: flex;
  align-items: stretch;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 11px;
}

.compare-item {
  display: flex;
  min-width: 0;
  align-items: baseline;
  gap: 7px;
  padding: 5px 9px;
  border: 1px solid #e2dacd;
  border-radius: 7px;
  background: #faf7f1;
  font-size: 11px;
}

.compare-item > span {
  flex: 0 0 auto;
  color: var(--muted);
  font-size: 9.5px;
}

.compare-item strong {
  min-width: 0;
  font-weight: 600;
}

.compare-item strong :deep(.math-content) {
  line-height: 1.6;
}

.compare-bad {
  border-color: #e9c8bf;
  background: #fcf1ec;
  color: #8a3528;
}

.compare-key {
  border-color: #bcd7cc;
  background: #eef7f2;
  color: #1e5c42;
}

.compare-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  margin-left: auto;
}

.compare-tags span {
  color: #8c6e49;
  font-size: 10px;
}

.wrong-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 11px;
  padding-top: 9px;
  border-top: 1px dashed #e3dbcf;
}

.wrong-time {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #9a9387;
  font-size: 10px;
}

.remove-wrong {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 7px;
  border-radius: 6px;
  color: #8f8575;
  font-size: 10px;
  transition: background 0.14s ease, color 0.14s ease;
}

.remove-wrong:hover:not(:disabled) {
  background: #fbede7;
  color: #913e2e;
}

.empty-card {
  max-width: 760px;
  margin: 12px auto 0;
  padding-top: 58px;
  padding-bottom: 58px;
}

.empty-mark {
  display: inline-flex;
  width: 58px;
  height: 58px;
  align-items: center;
  justify-content: center;
  border-radius: 17px 17px 17px 4px;
  background: #e5efeb;
  color: var(--teal);
}

.local-hint {
  display: flex;
  max-width: 1120px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin: 23px auto 0;
  color: #958d7f;
  font-size: 10.5px;
}

@media (max-width: 900px) {
  .summary-tip {
    margin-left: 0;
    flex-basis: 100%;
  }
  .page-heading {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
