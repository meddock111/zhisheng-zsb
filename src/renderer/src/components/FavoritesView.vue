<script setup lang="ts">
import { onActivated, onMounted, ref } from 'vue'
import {
  BookOpen,
  CircleAlert,
  LoaderCircle,
  Play,
  Star,
  Trash2
} from 'lucide-vue-next'
import type { QuestionRecord } from '@shared/types'
import MathContent from './MathContent.vue'
import { formatDateTime, friendlyError } from '@/lib/format'
import { DIFFICULTY_LABEL, QUESTION_TYPE_LABEL } from '@shared/catalog'

const emit = defineEmits<{
  startPool: [mode: 'favorite']
  changed: []
  toast: [payload: { type: 'info' | 'success' | 'warning' | 'error'; message: string }]
}>()

const rows = ref<QuestionRecord[]>([])
const loading = ref(true)
const loadError = ref('')
const busyId = ref<string | null>(null)

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    rows.value = await window.studyApi.listFavoriteQuestions()
  } catch (error) {
    loadError.value = friendlyError(error)
  } finally {
    loading.value = false
  }
}

async function remove(questionId: string): Promise<void> {
  busyId.value = questionId
  try {
    await window.studyApi.toggleBookmark(questionId)
    rows.value = rows.value.filter((row) => row.id !== questionId)
    emit('changed')
    emit('toast', { type: 'info', message: '已取消收藏。' })
  } catch (error) {
    emit('toast', { type: 'error', message: `取消收藏失败：${friendlyError(error)}` })
  } finally {
    busyId.value = null
  }
}

function start(): void {
  if (rows.value.length === 0) return
  emit('startPool', 'favorite')
}

onMounted(() => void load())
onActivated(() => {
  if (!loading.value) void load()
})
</script>

<template>
  <div class="page-shell favorites-page">
    <header class="page-heading">
      <div>
        <p class="page-kicker">BOOKMARKS · 我的收藏</p>
        <h1 class="page-title">收藏的题，随时回来再做一遍</h1>
        <p class="page-desc">
          做题时点击“收藏”，或按 F 键，即可把题目加入这里。收藏是本地记录，不随题库版本更新而丢失。
        </p>
      </div>
      <button class="btn btn-primary" type="button" :disabled="loading || rows.length === 0" @click="start">
        <Play :size="16" fill="currentColor" />
        练习收藏 · {{ rows.length }} 题
      </button>
    </header>

    <div v-if="loading" class="empty-state">
      <LoaderCircle :size="26" class="spin" />
      <p>正在读取本地收藏…</p>
    </div>
    <div v-else-if="loadError" class="empty-state">
      <CircleAlert :size="26" />
      <h3>收藏读取失败</h3>
      <p>{{ loadError }}</p>
      <button class="btn" type="button" @click="load">重新读取</button>
    </div>
    <div v-else-if="rows.length === 0" class="empty-state card favorite-empty">
      <div class="empty-mark"><Star :size="29" /></div>
      <h3>还没有收藏题目</h3>
      <p>回到章节练习，把值得二刷的题点一下“收藏”。之后可以在这里一键组卷，专门练这些题。</p>
    </div>
    <div v-else class="favorite-grid">
      <article v-for="(question, index) in rows" :key="question.id" class="favorite-card">
        <div class="favorite-card-top">
          <span class="favorite-order">{{ String(index + 1).padStart(2, '0') }}</span>
          <span class="chip">{{ question.subjectName }}</span>
          <span class="chip chip-neutral">{{ QUESTION_TYPE_LABEL[question.type] }}</span>
          <span class="favorite-difficulty">{{ DIFFICULTY_LABEL[question.difficulty] }}</span>
        </div>
        <p class="favorite-chapter">{{ question.chapter }} · {{ question.knowledgePoint }}</p>
        <div class="favorite-stem">
          <MathContent :text="question.stem" />
        </div>
        <div class="favorite-tags">
          <span v-for="tag in question.errorTags.slice(0, 3)" :key="tag"># {{ tag }}</span>
        </div>
        <div class="favorite-foot">
          <span><BookOpen :size="12" /> 题目更新于 {{ formatDateTime(question.updatedAt) }}</span>
          <button type="button" :disabled="busyId === question.id" @click="remove(question.id)">
            <LoaderCircle v-if="busyId === question.id" :size="13" class="spin" />
            <Trash2 v-else :size="13" />
            取消收藏
          </button>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.favorites-page {
  background: radial-gradient(circle at 94% 0%, rgba(228, 197, 131, 0.2), transparent 30%);
}

.page-heading .btn {
  flex: 0 0 auto;
  min-height: 44px;
}

.favorite-empty {
  max-width: 760px;
  margin: 24px auto 0;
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
  background: #f5ead2;
  color: #a5742e;
}

.favorite-grid {
  display: grid;
  max-width: 1120px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 13px;
  margin: 0 auto;
}

.favorite-card {
  display: flex;
  min-width: 0;
  flex-direction: column;
  padding: 15px 17px 12px;
  border: 1px solid #e0d8ca;
  border-radius: 15px;
  background: #fffefa;
  box-shadow: 0 1px 2px rgba(44, 38, 27, 0.03), 0 9px 26px rgba(44, 38, 27, 0.045);
}

.favorite-card-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.favorite-order {
  margin-right: 3px;
  color: #b0a493;
  font-family: var(--mono);
  font-size: 10px;
  font-weight: 600;
}

.favorite-difficulty {
  margin-left: auto;
  color: #98775a;
  font-size: 10px;
}

.favorite-chapter {
  margin: 8px 0 0;
  color: var(--muted);
  font-size: 10.5px;
}

.favorite-stem {
  display: -webkit-box;
  margin-top: 6px;
  overflow: hidden;
  color: #283631;
  font-family: var(--serif);
  font-size: 15px;
  line-height: 1.9;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
}

.favorite-stem :deep(.math-content) {
  line-height: 1.9;
}

.favorite-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 9px;
}

.favorite-tags span {
  color: #8d7658;
  font-size: 10px;
}

.favorite-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: auto;
  padding-top: 12px;
}

.favorite-foot > span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #9a9387;
  font-size: 10px;
}

.favorite-foot button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 7px;
  border-radius: 6px;
  color: #8f8575;
  font-size: 10px;
}

.favorite-foot button:hover:not(:disabled) {
  background: #f6eee2;
  color: #8e5e25;
}

@media (max-width: 900px) {
  .favorite-grid {
    grid-template-columns: 1fr;
  }
  .page-heading {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
