<script setup lang="ts">
import { computed } from 'vue'
import type { BoardAnswerReviewRecord } from '@shared/types'
import MathContent from './MathContent.vue'

const props = defineProps<{ review: BoardAnswerReviewRecord }>()
const labels = {
  correct: '式子正确',
  partial: '部分正确',
  incorrect: '有错误',
  unclear: '看不清 / 无法判断'
} as const
const marks = { correct: '✓', partial: '!', incorrect: '✕', unclear: '?' } as const
const verdict = computed(() => props.review.content.verdict)
const verdictLabel = computed(() => labels[verdict.value] || labels.unclear)
const mark = computed(() => marks[verdict.value] || '?')
</script>

<template>
  <section class="board-review-card" data-testid="board-answer-review">
    <div class="review-hero" :class="`is-${verdict}`">
      <span class="review-mark" aria-hidden="true">{{ mark }}</span>
      <div class="review-hero-copy">
        <p>AI 画板审核 · {{ verdictLabel }}</p>
        <strong><MathContent :text="review.content.summary" /></strong>
      </div>
      <span class="review-confidence">置信度 {{ review.content.confidence }}%</span>
    </div>
    <div class="review-grid">
      <figure class="review-image">
        <figcaption>保存的画板答案</figcaption>
        <img :src="review.imageDataUrl" alt="保存的画板答案截图" />
      </figure>
      <div class="review-copy">
        <section>
          <h4>AI 识别到的式子 / 步骤</h4>
          <p class="recognized"><MathContent :text="review.content.recognizedExpression || '（没有识别到可辨认的数学式子）'" /></p>
        </section>
        <section v-if="review.content.issues.length">
          <h4>可能的问题</h4>
          <ul>
            <li v-for="(issue, index) in review.content.issues" :key="`issue-${index}`"><MathContent :text="issue" /></li>
          </ul>
        </section>
        <section v-if="review.content.suggestions.length">
          <h4>怎么改 / 下一步检查</h4>
          <ul>
            <li v-for="(suggestion, index) in review.content.suggestions" :key="`suggestion-${index}`"><MathContent :text="suggestion" /></li>
          </ul>
        </section>
      </div>
    </div>
    <p class="review-meta">
      {{ review.provider }} · {{ review.model }} · {{ new Date(review.createdAt).toLocaleString() }}。
      审核只针对图片里能看清的手写式子，AI 可能辨认错误；以题目标准答案和原解析为准。
    </p>
  </section>
</template>

<style scoped>
.board-review-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: #35463e;
  font-size: 12px;
  line-height: 1.8;
}

.review-hero {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 11px 13px;
  border: 1px solid #cbdccd;
  border-radius: 12px;
  background: #f2f8f3;
}
.review-hero.is-partial { border-color: #e5d1a6; background: #fff9ec; }
.review-hero.is-incorrect { border-color: #e6c0b4; background: #fcf2ee; }
.review-hero.is-unclear { border-color: #d8d2c2; background: #f8f6f0; }
.review-mark {
  display: inline-flex;
  width: 31px;
  height: 31px;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #2e7a5e;
  color: #fffef8;
  font-size: 18px;
  font-weight: 800;
}
.is-partial .review-mark { background: #b27d24; }
.is-incorrect .review-mark { background: #b24f39; }
.is-unclear .review-mark { background: #7d7669; }
.review-hero-copy { min-width: 0; flex: 1; }
.review-hero-copy p { margin: 0 0 2px; color: #6c7b6f; font-family: var(--mono); font-size: 9px; font-weight: 700; letter-spacing: 0.05em; }
.review-hero-copy strong { display: block; color: #294c3e; font-family: var(--serif); font-size: 15px; line-height: 1.55; }
.review-confidence { flex: 0 0 auto; color: #7e887d; font-family: var(--mono); font-size: 9px; white-space: nowrap; }
.review-grid { display: grid; grid-template-columns: minmax(180px, 0.8fr) minmax(0, 1.2fr); gap: 13px; align-items: start; }
.review-image { margin: 0; }
.review-image figcaption { margin-bottom: 4px; color: #8b7d67; font-size: 10px; font-weight: 700; }
.review-image img { display: block; width: 100%; max-height: 280px; object-fit: contain; border: 1px solid #e0d2b9; border-radius: 10px; background: #fff; }
.review-copy section + section { margin-top: 8px; }
.review-copy h4 { margin: 0 0 3px; color: #6e5a3d; font-size: 11px; }
.review-copy p { margin: 0; }
.recognized { padding: 8px 10px; border-left: 3px solid #8fb3a1; border-radius: 0 8px 8px 0; background: #f5faf7; line-height: 1.9; overflow-x: auto; }
.review-copy ul { margin: 0; padding-left: 18px; color: #5c594f; }
.review-copy li + li { margin-top: 3px; }
.review-meta { margin: 0; padding-top: 8px; border-top: 1px dashed #ddd3c2; color: #948a79; font-size: 10px; line-height: 1.7; }
@media (max-width: 720px) {
  .review-grid { grid-template-columns: 1fr; }
  .review-confidence { display: none; }
}
</style>
