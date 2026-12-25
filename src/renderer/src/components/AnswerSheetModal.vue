<script setup lang="ts">
import { computed } from 'vue'
import BaseModal from './BaseModal.vue'
import type { AttemptItemRecord, QuestionRecord } from '@shared/types'

const props = defineProps<{
  open: boolean
  items: AttemptItemRecord[]
  questions: QuestionRecord[]
  currentIndex: number
}>()

const emit = defineEmits<{ close: []; select: [index: number] }>()

const stats = computed(() => {
  const submitted = props.items.filter((item) => item.submittedAt !== null)
  return {
    submitted: submitted.length,
    correct: submitted.filter((item) => item.isCorrect).length,
    wrong: submitted.filter((item) => item.isCorrect === false).length,
    answered: props.items.filter((item) => hasAnswer(item)).length
  }
})

function hasAnswer(item: AttemptItemRecord): boolean {
  if (item.answer === null) return false
  if (Array.isArray(item.answer)) return item.answer.length > 0
  if (typeof item.answer === 'string') return item.answer.trim().length > 0
  return true
}

function stateOf(index: number): 'correct' | 'wrong' | 'answered' | 'empty' {
  const item = props.items[index]
  if (item.submittedAt !== null) return item.isCorrect ? 'correct' : 'wrong'
  return hasAnswer(item) ? 'answered' : 'empty'
}

function select(index: number): void {
  emit('select', index)
  emit('close')
}
</script>

<template>
  <BaseModal :open="open" title="答题卡" subtitle="点击题号可跳转；颜色表示当前作答状态" width="660px" @close="emit('close')">
    <div class="sheet-summary">
      <div class="summary-cell">
        <span>已提交</span>
        <strong>{{ stats.submitted }}<small>/ {{ items.length }}</small></strong>
      </div>
      <div class="summary-cell summary-correct">
        <span>正确</span>
        <strong>{{ stats.correct }}</strong>
      </div>
      <div class="summary-cell summary-wrong">
        <span>错误</span>
        <strong>{{ stats.wrong }}</strong>
      </div>
      <div class="summary-cell summary-answered">
        <span>已答未提交</span>
        <strong>{{ Math.max(0, stats.answered - stats.submitted) }}</strong>
      </div>
      <div class="summary-cell summary-empty">
        <span>未作答</span>
        <strong>{{ items.length - stats.answered }}</strong>
      </div>
    </div>
    <div class="sheet-legend">
      <span><i class="legend-dot dot-current" /> 当前题</span>
      <span><i class="legend-dot dot-correct" /> 正确</span>
      <span><i class="legend-dot dot-wrong" /> 错误</span>
      <span><i class="legend-dot dot-answered" /> 已答未提交</span>
      <span><i class="legend-dot dot-empty" /> 未作答</span>
    </div>
    <div class="sheet-grid">
      <button
        v-for="(item, index) in items"
        :key="item.id"
        type="button"
        class="sheet-cell"
        :class="[`state-${stateOf(index)}`, { current: index === currentIndex }]"
        :aria-label="`第 ${index + 1} 题，${stateOf(index) === 'correct' ? '正确' : stateOf(index) === 'wrong' ? '错误' : stateOf(index) === 'answered' ? '已答未提交' : '未作答'}`"
        @click="select(index)"
      >
        <span class="sheet-index">{{ index + 1 }}</span>
        <span class="sheet-type">{{ questions[index]?.subjectName }}</span>
      </button>
    </div>
    <p class="sheet-note">提交后才能看到对错；提交后的原画板过程会被锁定。</p>
  </BaseModal>
</template>

<style scoped>
.sheet-summary {
  display: grid;
  grid-template-columns: 1.5fr repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 14px;
}

.summary-cell {
  display: flex;
  min-width: 0;
  flex-direction: column;
  padding: 10px 12px;
  border: 1px solid #e2dacd;
  border-radius: 10px;
  background: #faf7f1;
}

.summary-cell span {
  color: var(--muted);
  font-size: 10px;
  white-space: nowrap;
}

.summary-cell strong {
  margin-top: 3px;
  font-family: Georgia, serif;
  font-size: 23px;
  line-height: 1.15;
}

.summary-cell small {
  color: var(--muted);
  font-family: var(--sans);
  font-size: 11px;
  font-weight: 400;
}

.summary-correct strong {
  color: var(--ok);
}

.summary-wrong strong {
  color: var(--danger);
}

.summary-answered strong {
  color: #a16e29;
}

.summary-empty strong {
  color: var(--muted);
}

.sheet-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 13px;
  color: var(--ink-soft);
  font-size: 10.5px;
}

.sheet-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.legend-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.dot-current {
  background: var(--teal);
  box-shadow: 0 0 0 2px #d9ebe6;
}

.dot-correct {
  background: var(--ok);
}

.dot-wrong {
  background: var(--danger);
}

.dot-answered {
  background: #d5a04e;
}

.dot-empty {
  border: 1px solid #c9c1b4;
  background: #fffefa;
}

.sheet-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
}

.sheet-cell {
  display: flex;
  min-height: 58px;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  border: 1px solid #ded6c8;
  border-radius: 9px;
  background: #fffefa;
  transition: transform 0.12s ease, border-color 0.12s ease, box-shadow 0.12s ease;
}

.sheet-cell:hover {
  border-color: #8fb3ab;
  box-shadow: 0 4px 12px rgba(31, 74, 65, 0.08);
  transform: translateY(-1px);
}

.sheet-index {
  font-family: Georgia, serif;
  font-size: 17px;
  font-weight: 700;
  line-height: 1.1;
}

.sheet-type {
  margin-top: 3px;
  color: var(--muted);
  font-size: 8.5px;
  white-space: nowrap;
}

.sheet-cell.state-correct {
  border-color: #aacfbb;
  background: var(--ok-soft);
  color: #17583f;
}

.sheet-cell.state-wrong {
  border-color: #e1b5ab;
  background: var(--danger-soft);
  color: #863025;
}

.sheet-cell.state-answered {
  border-color: #dfc39c;
  background: var(--amber-soft);
  color: #80541f;
}

.sheet-cell.current {
  box-shadow: 0 0 0 2px var(--teal), 0 5px 12px rgba(23, 100, 92, 0.15);
}

.sheet-note {
  margin: 17px 0 0;
  color: var(--muted);
  font-size: 11px;
  line-height: 1.7;
  text-align: center;
}

@media (max-width: 600px) {
  .sheet-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .sheet-summary {
    grid-template-columns: repeat(3, 1fr);
  }
}
</style>
