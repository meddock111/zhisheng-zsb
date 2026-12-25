<script setup lang="ts">
import { computed } from 'vue'
import { Check, CircleAlert, Clock3, LoaderCircle, Save } from 'lucide-vue-next'
import { formatClock, formatDuration } from '@/lib/format'

const props = defineProps<{
  elapsedMs: number
  saveState: 'saved' | 'saving' | 'error'
  savedAt: string | Date | null
  saveError?: string
}>()

const timeText = computed(() => formatDuration(props.elapsedMs))
const saveText = computed(() => {
  if (props.saveState === 'saving') return '正在保存…'
  if (props.saveState === 'error') return '保存失败，请稍后重试'
  return `已保存 · ${formatClock(props.savedAt)}`
})
</script>

<template>
  <footer class="status-bar">
    <div class="status-left">
      <span class="status-block timer" title="本次练习的累计作答时间（切换页面或最小化时暂停）">
        <Clock3 :size="14" />
        <span class="status-key">计时</span>
        <strong class="mono">{{ timeText }}</strong>
      </span>
      <span class="status-sep" />
      <span class="status-block save-state" :class="`save-${saveState}`" :title="saveError || '作答、画板与计时自动写入本地 SQLite'">
        <LoaderCircle v-if="saveState === 'saving'" :size="14" class="spin" />
        <CircleAlert v-else-if="saveState === 'error'" :size="14" />
        <Check v-else-if="saveState === 'saved'" :size="14" />
        <Save v-else :size="14" />
        <span>{{ saveText }}</span>
      </span>
    </div>
    <div class="status-hints" aria-label="快捷键提示">
      <span><kbd>←</kbd><kbd>→</kbd> 切题</span>
      <span><kbd>1</kbd>–<kbd>4</kbd> 作答</span>
      <span><kbd>Enter</kbd> 提交</span>
      <span><kbd>F</kbd> 收藏</span>
      <span class="hint-muted">数据仅保存在本机</span>
    </div>
  </footer>
</template>

<style scoped>
.status-bar {
  display: flex;
  height: 33px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex: 0 0 auto;
  padding: 0 18px;
  background: #12322f;
  color: rgba(244, 238, 225, 0.83);
  font-size: 11px;
  user-select: none;
}

.status-left,
.status-hints,
.status-block {
  display: flex;
  align-items: center;
}

.status-left {
  gap: 13px;
  min-width: 0;
}

.status-block {
  gap: 6px;
  white-space: nowrap;
}

.status-block.timer strong {
  color: #fff3d5;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.status-key {
  color: rgba(244, 238, 225, 0.5);
}

.status-sep {
  width: 1px;
  height: 13px;
  background: rgba(244, 238, 225, 0.17);
}

.save-state.save-error {
  color: #f7b9ae;
}

.save-state.save-saved svg {
  color: #90ceb5;
}

.status-hints {
  justify-content: flex-end;
  gap: 13px;
  white-space: nowrap;
  color: rgba(244, 238, 225, 0.58);
  overflow: hidden;
}

.status-hints kbd {
  display: inline-flex;
  min-width: 17px;
  height: 18px;
  align-items: center;
  justify-content: center;
  margin: 0 2px;
  padding: 0 4px;
  border: 1px solid rgba(244, 238, 225, 0.18);
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.04);
  color: rgba(255, 248, 233, 0.82);
  font-family: var(--mono);
  font-size: 9px;
  line-height: 1;
}

.hint-muted {
  color: rgba(244, 238, 225, 0.35);
}

@media (max-width: 1220px) {
  .hint-muted,
  .status-hints span:nth-child(4) {
    display: none;
  }
}
</style>
