<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import { X } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    subtitle?: string
    width?: string
    tone?: 'light' | 'dark'
  }>(),
  { subtitle: '', width: '680px', tone: 'light' }
)
const emit = defineEmits<{ close: [] }>()

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && props.open) {
    event.stopPropagation()
    emit('close')
  }
}

watch(
  () => props.open,
  (open) => {
    if (open) window.addEventListener('keydown', onKeydown)
    else window.removeEventListener('keydown', onKeydown)
  },
  { immediate: true }
)

onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="open" class="modal-backdrop" @mousedown.self="$emit('close')">
        <section
          class="modal-card"
          :class="`tone-${tone}`"
          :style="{ width }"
          role="dialog"
          aria-modal="true"
          :aria-label="title"
        >
          <header class="modal-head">
            <div class="modal-title-wrap">
              <div>
                <h2>{{ title }}</h2>
                <p v-if="subtitle">{{ subtitle }}</p>
              </div>
            </div>
            <button class="modal-close" type="button" aria-label="关闭弹窗" @click="$emit('close')">
              <X :size="19" />
            </button>
          </header>
          <div class="modal-body">
            <slot />
          </div>
          <footer v-if="$slots.footer" class="modal-footer">
            <slot name="footer" />
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  z-index: 300;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 28px;
  background: rgba(12, 28, 26, 0.5);
  backdrop-filter: blur(4px);
  animation: fade-in 0.16s ease;
}

.modal-card {
  display: flex;
  max-width: calc(100vw - 48px);
  max-height: calc(100vh - 48px);
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 20px;
  background: var(--card);
  box-shadow: 0 30px 90px rgba(6, 24, 22, 0.32), 0 6px 20px rgba(6, 24, 22, 0.16);
  animation: modal-in 0.2s cubic-bezier(0.2, 0.75, 0.25, 1);
}

.modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  padding: 23px 25px 17px;
  border-bottom: 1px solid var(--line-soft);
  background: linear-gradient(180deg, #fffefb 0%, #faf7f0 100%);
}

.modal-head h2 {
  margin: 0;
  font-family: var(--serif);
  font-size: 22px;
  line-height: 1.35;
  letter-spacing: 0.02em;
}

.modal-head p {
  margin: 5px 0 0;
  color: var(--ink-soft);
  font-size: 12px;
  line-height: 1.6;
}

.modal-close {
  display: inline-flex;
  width: 34px;
  height: 34px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border: 1px solid var(--line-soft);
  border-radius: 50%;
  color: var(--ink-soft);
  transition: background 0.15s ease, color 0.15s ease, transform 0.15s ease;
}

.modal-close:hover {
  background: #eee7da;
  color: var(--ink);
  transform: rotate(4deg);
}

.modal-body {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  padding: 22px 25px 24px;
}

.modal-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px 25px;
  border-top: 1px solid var(--line-soft);
  background: #faf7f0;
}

.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.16s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}
</style>
