<script setup lang="ts">
import { computed } from 'vue'
import { LoaderCircle, Save, Sparkles } from 'lucide-vue-next'
import type { BoardAnswerReviewRecord } from '@shared/types'
import BaseModal from './BaseModal.vue'
import BoardAnswerReviewCard from './BoardAnswerReviewCard.vue'
import MathContent from './MathContent.vue'

const props = defineProps<{
  open: boolean
  questionStem: string
  imageDataUrl: string
  review: BoardAnswerReviewRecord | null
  pending: boolean
  busy: boolean
  error: string
  autoSubmitted?: boolean
}>()

const emit = defineEmits<{
  close: []
  save: []
  discard: []
  resubmit: []
}>()

const title = computed(() => {
  if (props.busy) return 'AI 正在审核画板答案'
  if (props.review && !props.pending) return 'AI 画板答案审核'
  return '保存画板并交给 AI 审核？'
})
const subtitle = computed(() => (props.pending ? '请选择“保存并 AI 审核”或“不保存”' : '保存的画板答案与 AI 审核结果'))
</script>

<template>
  <BaseModal :open="open" :title="title" :subtitle="subtitle" width="820px" @close="emit('close')">
    <div class="board-answer-modal" data-testid="board-answer-modal">
      <div class="board-answer-question">
        <span>本题</span>
        <div><MathContent :text="questionStem" /></div>
      </div>

      <div v-if="busy" class="board-answer-busy" role="status">
        <LoaderCircle :size="22" class="spin" />
        <strong>AI 正在看图、辨认式子和逐项核对…</strong>
        <p>正在检查等号两边、符号、系数、定义域/适用条件；请稍等几秒。审核完成后只保存这一张画板答案。</p>
        <img v-if="imageDataUrl" :src="imageDataUrl" alt="等待审核的画板答案" />
      </div>

      <template v-else>
        <p v-if="error" class="board-answer-error" role="alert">{{ error }}</p>

        <template v-if="review && !pending">
          <p v-if="autoSubmitted" class="board-answer-auto-ok" data-testid="board-answer-auto-ok" role="status">
            ✅ AI 判定正确，已自动提交本题并计为回答正确。可关闭本窗口查看标准解析，或点“查看解析”。
          </p>
          <BoardAnswerReviewCard :review="review" />
        </template>
        <template v-else>
          <div class="board-answer-choice">
            <figure>
              <figcaption>即将提交的画板答案</figcaption>
              <img :src="imageDataUrl" alt="要提交的画板答案截图" />
            </figure>
            <div class="board-answer-choice-copy">
              <h3>保存后会怎么审核？</h3>
              <p>AI 会识别画板里的手写式子/关键步骤，检查是不是与本题相符、等号/符号/系数/条件是否正确，并给出具体问题和修改建议。</p>
              <ul>
                <li><strong>保存并 AI 审核</strong>：把这张画板作为“画板答案”保存，并调用识图模型审核。</li>
                <li><strong>审核判定 correct（核心式子和关键步骤正确）</strong>：会自动把本题提交并计为回答正确，不用再手动输入答案或按提交。</li>
                <li><strong>不保存</strong>：关闭并保留当前草稿，不保存为答案，也不发起 AI 请求。</li>
              </ul>
              <p class="board-answer-hint">当前模型没有识图能力时，会提示到“设置 → AI 接口 → 识图插件”填写支持图片的模型（如 qwen4-max / qwen3-vl-plus / gpt-4o）。</p>
            </div>
          </div>
        </template>
      </template>
    </div>

    <template #footer>
      <template v-if="busy">
        <button type="button" class="btn btn-sm" @click="emit('close')">后台继续</button>
      </template>
      <template v-else-if="error && pending">
        <button type="button" class="btn btn-sm" @click="emit('discard')">不保存</button>
        <button type="button" class="btn btn-sm btn-primary" @click="emit('save')"><Sparkles :size="14" /> 重试 AI 审核</button>
      </template>
      <template v-else-if="review && !pending">
        <template v-if="autoSubmitted">
          <button type="button" class="btn btn-sm btn-primary" @click="emit('close')">查看解析</button>
        </template>
        <template v-else>
          <button type="button" class="btn btn-sm" @click="emit('resubmit')">重新提交当前画板</button>
          <button type="button" class="btn btn-sm btn-primary" @click="emit('close')">关闭</button>
        </template>
      </template>
      <template v-else>
        <button type="button" class="btn btn-sm" @click="emit('discard')">不保存</button>
        <button type="button" class="btn btn-sm btn-primary" @click="emit('save')"><Save :size="14" /> 保存并 AI 审核</button>
      </template>
    </template>
  </BaseModal>
</template>

<style scoped>
.board-answer-modal { display: flex; flex-direction: column; gap: 12px; color: #37483f; font-size: 12px; line-height: 1.8; }
.board-answer-question { display: flex; align-items: flex-start; gap: 9px; padding: 9px 11px; border: 1px solid #e4d8c3; border-radius: 10px; background: #fffdf8; }
.board-answer-question > span { flex: 0 0 auto; margin-top: 2px; padding: 1px 6px; border-radius: 5px; background: #eaf1eb; color: #356350; font-size: 10px; font-weight: 700; }
.board-answer-question > div { min-width: 0; overflow-x: auto; }
.board-answer-question :deep(p) { margin: 0; }
.board-answer-busy { display: flex; align-items: center; flex-direction: column; gap: 7px; padding: 20px 16px; text-align: center; }
.board-answer-busy strong { color: #2e5e4c; font-family: var(--serif); font-size: 16px; }
.board-answer-busy p { margin: 0; color: #7e786b; font-size: 11px; }
.board-answer-busy img { max-width: min(100%, 520px); max-height: 240px; margin-top: 8px; object-fit: contain; border: 1px solid #e0d3bc; border-radius: 9px; background: #fff; }
.board-answer-error { margin: 0; padding: 9px 11px; border: 1px solid #e5c1b5; border-radius: 9px; background: #fcf3ed; color: #914a37; font-size: 11px; white-space: pre-wrap; }
.board-answer-auto-ok { margin: 0; padding: 9px 11px; border: 1px solid #9fcbb6; border-radius: 9px; background: #eaf6ef; color: #245b44; font-size: 12px; font-weight: 700; }
.board-answer-choice { display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr); gap: 15px; align-items: start; }
.board-answer-choice figure { margin: 0; }
.board-answer-choice figcaption { margin-bottom: 5px; color: #87775f; font-size: 10px; font-weight: 700; }
.board-answer-choice img { display: block; width: 100%; max-height: 310px; object-fit: contain; border: 1px solid #dfd2ba; border-radius: 10px; background: #fff; }
.board-answer-choice-copy h3 { margin: 0 0 5px; color: #4e5e52; font-family: var(--serif); font-size: 15px; }
.board-answer-choice-copy p { margin: 0 0 6px; }
.board-answer-choice-copy ul { margin: 0 0 7px; padding-left: 18px; color: #575e55; }
.board-answer-choice-copy li + li { margin-top: 3px; }
.board-answer-hint { padding: 7px 9px; border-radius: 7px; background: #f7f1e6; color: #7e6d55; font-size: 10.5px; }
@media (max-width: 720px) {
  .board-answer-choice { grid-template-columns: 1fr; }
}
</style>
