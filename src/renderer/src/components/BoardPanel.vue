<script setup lang="ts">
import { ref } from 'vue'
import {
  BookOpen,
  ChevronLeft,
  Lock,
  LoaderCircle,
  Maximize2,
  Minimize2,
  PenLine
} from 'lucide-vue-next'
import type { AttemptItemRecord, BoardDocument, QuestionRecord } from '@shared/types'
import WhiteboardCanvas from './WhiteboardCanvas.vue'
import AnalysisPanel from './AnalysisPanel.vue'

const props = defineProps<{
  question: QuestionRecord
  item: AttemptItemRecord
  index: number
  total: number
  activeTab: 'board' | 'analysis'
  fullscreen: boolean
  fileBase: string
  hasBoardAnswerReview?: boolean
  boardAnswerBusy?: boolean
}>()

const emit = defineEmits<{
  'update:activeTab': [tab: 'board' | 'analysis']
  'toggle-collapse': []
  'toggle-fullscreen': []
  'board-change': [board: BoardDocument]
  'save-state': [payload: { state: 'saving' | 'saved' | 'error'; at?: string; message?: string }]
  toast: [payload: { type: 'info' | 'success' | 'warning' | 'error'; message: string }]
  'open-board-answer': []
}>()

const whiteboardRef = ref<{ flush: () => Promise<boolean>; captureAnswerImage?: () => Promise<{ dataUrl: string; width: number; height: number }> } | null>(null)

async function setTab(tab: 'board' | 'analysis'): Promise<void> {
  if (tab === props.activeTab) return
  if (tab === 'analysis' && whiteboardRef.value) {
    await whiteboardRef.value.flush()
  }
  emit('update:activeTab', tab)
}

async function flush(): Promise<boolean> {
  if (!whiteboardRef.value) return true
  return whiteboardRef.value.flush()
}

async function captureAnswerImage(): Promise<{ dataUrl: string; width: number; height: number }> {
  if (!whiteboardRef.value?.captureAnswerImage) throw new Error('画板尚未准备好，请稍后再试')
  return whiteboardRef.value.captureAnswerImage()
}

defineExpose({ flush, captureAnswerImage })
</script>

<template>
  <aside class="right-panel" :class="{ 'is-fullscreen': fullscreen }" aria-label="画板与解析面板">
    <div class="panel-head">
      <div class="panel-tabs" role="tablist" aria-label="右栏内容">
        <button
          type="button"
          role="tab"
          class="panel-tab"
          :class="{ active: activeTab === 'board' }"
          :aria-selected="activeTab === 'board'"
          @click="setTab('board')"
        >
          <PenLine :size="15" />
          画板
          <span v-if="item.submittedAt" class="tab-lock"><Lock :size="10" /></span>
        </button>
        <button
          type="button"
          role="tab"
          class="panel-tab"
          :class="{ active: activeTab === 'analysis' }"
          :aria-selected="activeTab === 'analysis'"
          @click="setTab('analysis')"
        >
          <BookOpen :size="15" />
          解析
          <span v-if="item.submittedAt" class="tab-dot" aria-hidden="true" />
        </button>
      </div>
      <div class="panel-controls">
        <span class="panel-caption">第 {{ index + 1 }} / {{ total }} 题</span>
        <button
          v-if="question.subject === 'math'"
          type="button"
          class="panel-control-btn board-answer-btn"
          :class="{ active: hasBoardAnswerReview }"
          :disabled="boardAnswerBusy"
          :aria-label="hasBoardAnswerReview ? '查看画板答案审核' : '提交画板答案'"
          :title="hasBoardAnswerReview ? '查看已保存的画板答案与 AI 审核' : '提交当前画板给 AI 审核（可选择保存或不保存）'"
          @click="emit('open-board-answer')"
        >
          <LoaderCircle v-if="boardAnswerBusy" :size="15" class="spin" />
          <span v-else aria-hidden="true">📤</span>
          <span class="board-answer-label">{{ boardAnswerBusy ? '审核中…' : hasBoardAnswerReview ? '画板审核' : '提交画板' }}</span>
        </button>
        <button
          type="button"
          class="panel-control-btn"
          :aria-label="fullscreen ? '退出全屏' : '全屏画板与解析'"
          :title="fullscreen ? '退出全屏 (Esc)' : '全屏画板与解析'"
          @click="emit('toggle-fullscreen')"
        >
          <Minimize2 v-if="fullscreen" :size="16" />
          <Maximize2 v-else :size="16" />
        </button>
        <button
          type="button"
          class="panel-control-btn"
          aria-label="收起右栏"
          title="收起右栏，专注做题"
          @click="emit('toggle-collapse')"
        >
          <ChevronLeft v-if="fullscreen" :size="17" />
          <svg v-else width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M15 4v16" />
            <path d="m10 9-3 3 3 3" />
          </svg>
        </button>
      </div>
    </div>
    <div class="panel-content">
      <div v-show="activeTab === 'board'" class="whiteboard-pane">
        <WhiteboardCanvas
          :key="item.id"
          ref="whiteboardRef"
          :item-id="item.id"
          :initial-board="item.board"
          :locked="item.submittedAt !== null"
          :file-base="fileBase"
          :palm-rejection="true"
          @board-change="emit('board-change', $event)"
          @save-state="emit('save-state', $event)"
          @toast="emit('toast', $event)"
        />
      </div>
      <div v-show="activeTab === 'analysis'" class="analysis-pane">
        <AnalysisPanel :question="question" :item="item" :index="index" :total="total" />
      </div>
    </div>
  </aside>
</template>

<style scoped>
.right-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  height: 100%;
  flex-direction: column;
  overflow: hidden;
  background: #fbf8f1;
}

.panel-head {
  display: flex;
  height: 45px;
  align-items: stretch;
  justify-content: space-between;
  flex: 0 0 auto;
  padding: 0 10px 0 12px;
  border-bottom: 1px solid #dfd6c8;
  background: #f9f5ed;
}

.panel-tabs {
  display: flex;
  align-items: stretch;
  gap: 4px;
}

.panel-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 11px;
  color: #7c8178;
  font-size: 12.5px;
  font-weight: 600;
  transition: color 0.15s ease;
}

.panel-tab:hover {
  color: var(--teal-dark);
}

.panel-tab.active {
  color: var(--teal-dark);
  font-weight: 700;
}

.panel-tab.active::after {
  position: absolute;
  bottom: -1px;
  left: 10px;
  right: 10px;
  height: 2px;
  border-radius: 2px 2px 0 0;
  background: var(--teal);
  content: "";
}

.tab-lock {
  display: inline-flex;
  width: 16px;
  height: 16px;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #ece4d6;
  color: #8c7c65;
}

.tab-dot {
  width: 5px;
  height: 5px;
  margin-left: 1px;
  border-radius: 50%;
  background: #c38442;
}

.panel-controls {
  display: flex;
  align-items: center;
  gap: 2px;
}

.panel-caption {
  margin-right: 3px;
  color: #9b9588;
  font-family: var(--mono);
  font-size: 9.5px;
  white-space: nowrap;
}

.panel-control-btn {
  display: inline-flex;
  width: 29px;
  height: 29px;
  align-items: center;
  justify-content: center;
  border: 1px solid transparent;
  border-radius: 7px;
  color: #777e75;
  transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.panel-control-btn:hover {
  border-color: #ded5c6;
  background: #fffdf8;
  color: var(--teal-dark);
}

.panel-control-btn.board-answer-btn {
  width: auto;
  gap: 4px;
  padding: 0 7px;
  border-color: #ded2bb;
  background: #fffaf0;
  color: #755d39;
  font-size: 10px;
  font-weight: 600;
}

.panel-control-btn.board-answer-btn:hover {
  border-color: #c9b58f;
  background: #fff5df;
  color: #6c4d1f;
}

.panel-control-btn.board-answer-btn.active {
  border-color: #a9c4b6;
  background: #eef6f0;
  color: #2f6251;
}

.panel-control-btn.board-answer-btn:disabled {
  opacity: 0.55;
}

.board-answer-label {
  white-space: nowrap;
}

.panel-content {
  position: relative;
  min-height: 0;
  flex: 1;
}

.whiteboard-pane,
.analysis-pane {
  position: absolute;
  inset: 0;
  min-height: 0;
}

.analysis-pane {
  overflow: hidden;
}

.right-panel.is-fullscreen {
  position: fixed;
  z-index: 180;
  inset: 0;
  width: 100vw;
  height: 100vh;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.3), 0 20px 80px rgba(0, 0, 0, 0.25);
}

.right-panel.is-fullscreen .panel-head {
  height: 52px;
  padding-left: 22px;
  padding-right: 18px;
}

.right-panel.is-fullscreen .panel-tab {
  padding-left: 16px;
  padding-right: 16px;
  font-size: 14px;
}
</style>
