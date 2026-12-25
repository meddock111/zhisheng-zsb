<script setup lang="ts">
import { CircleAlert, CircleCheck, Info, X } from 'lucide-vue-next'

export interface ToastMessage {
  id: number
  type: 'success' | 'error' | 'info' | 'warning'
  message: string
}

defineProps<{ toasts: ToastMessage[] }>()
defineEmits<{ dismiss: [id: number] }>()
</script>

<template>
  <Teleport to="body">
    <div class="toast-stack" aria-live="polite">
      <TransitionGroup name="toast">
        <div v-for="toast in toasts" :key="toast.id" class="toast-item" :class="`toast-${toast.type}`">
          <CircleCheck v-if="toast.type === 'success'" :size="18" />
          <CircleAlert v-else-if="toast.type === 'error' || toast.type === 'warning'" :size="18" />
          <Info v-else :size="18" />
          <span>{{ toast.message }}</span>
          <button type="button" aria-label="关闭提示" @click="$emit('dismiss', toast.id)">
            <X :size="15" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-stack {
  position: fixed;
  z-index: 500;
  bottom: 46px;
  right: 20px;
  display: flex;
  width: min(380px, calc(100vw - 40px));
  flex-direction: column;
  align-items: flex-end;
  gap: 9px;
  pointer-events: none;
}

.toast-item {
  display: flex;
  max-width: 100%;
  align-items: flex-start;
  gap: 9px;
  padding: 11px 12px 11px 14px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 12px;
  background: #1f3532;
  color: #f9f5eb;
  box-shadow: 0 12px 32px rgba(10, 28, 26, 0.24);
  font-size: 13px;
  line-height: 1.55;
  pointer-events: auto;
}

.toast-item > svg {
  flex: 0 0 auto;
  margin-top: 2px;
}

.toast-item > span {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
}

.toast-item > button {
  display: inline-flex;
  width: 22px;
  height: 22px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  margin-top: 0;
  border-radius: 6px;
  color: rgba(255, 255, 255, 0.6);
}

.toast-item > button:hover {
  background: rgba(255, 255, 255, 0.1);
  color: white;
}

.toast-success {
  background: #1a4f43;
}

.toast-error {
  background: #773328;
}

.toast-warning {
  background: #63451d;
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(-6px) translateX(12px);
}
</style>
