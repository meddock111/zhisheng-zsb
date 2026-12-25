<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CircleAlert, LoaderCircle, RefreshCw, Sparkles } from 'lucide-vue-next'
import type { ChoiceOptionAnalysisRecord, QuestionRecord } from '@shared/types'
import MathContent from './MathContent.vue'
import { friendlyError } from '@/lib/format'

const props = defineProps<{ question: QuestionRecord }>()

const record = ref<ChoiceOptionAnalysisRecord | null>(null)
const loading = ref(false)
const error = ref('')
const configured = ref(true)
let loadToken = 0

const correctKeys = computed(() => new Set(Array.isArray(props.question.answer) ? props.question.answer : [String(props.question.answer)]))
const analysisByKey = computed(() => new Map((record.value?.items ?? []).map((item) => [item.key, item.content])))

async function generate(): Promise<void> {
  if (loading.value) return
  const token = loadToken
  loading.value = true
  error.value = ''
  try {
    const next = await window.studyApi.generateChoiceOptionAnalysis(props.question.id)
    if (token === loadToken) record.value = next
  } catch (cause) {
    if (token === loadToken) error.value = friendlyError(cause)
  } finally {
    if (token === loadToken) loading.value = false
  }
}

async function load(): Promise<void> {
  const token = ++loadToken
  record.value = null
  error.value = ''
  loading.value = false
  try {
    const existing = await window.studyApi.getChoiceOptionAnalysis(props.question.id)
    if (token !== loadToken) return
    if (existing) {
      record.value = existing
      return
    }
    const config = await window.studyApi.getAiConfig()
    if (token !== loadToken) return
    configured.value = config.hasApiKey
    // 用户已经配置 AI 时，打开选择题解析就自动逐项生成一次并缓存；未配置则保留按钮，不静默报错。
    if (config.hasApiKey) void generate()
  } catch (cause) {
    if (token === loadToken) error.value = friendlyError(cause)
  }
}

watch(
  () => props.question.id,
  () => {
    void load()
  },
  { immediate: true }
)
</script>

<template>
  <section class="analysis-section option-analysis-section" data-testid="option-analysis">
    <header class="section-heading">
      <span class="section-index">02</span>
      <div>
        <p class="section-kicker">OPTION BY OPTION</p>
        <h3>逐项辨析</h3>
      </div>
      <button class="btn btn-sm option-generate-btn" type="button" :disabled="loading" @click="generate">
        <LoaderCircle v-if="loading" :size="13" class="spin" />
        <RefreshCw v-else-if="record" :size="13" />
        <Sparkles v-else :size="13" />
        {{ loading ? 'AI 正在逐项分析…' : record ? '重新生成' : 'AI 逐项辨析' }}
      </button>
    </header>

    <p class="section-lead">
      选择题不只看正确答案：逐个说明每个选项“是什么、为什么选、为什么不选”。错误选项会指出错在哪里、是哪种典型干扰。
      <template v-if="record">已缓存到本机，下次打开不再重复请求。</template>
      <template v-else-if="!loading && configured">已配置 AI，打开解析会自动生成一次（每题只生成一次）。</template>
      <template v-else-if="!loading">先在“设置 → AI 接口”配置 API；配置后回到本题，会自动逐项生成。</template>
    </p>

    <p v-if="error" class="option-analysis-error" role="alert">
      <CircleAlert :size="14" />
      <span>{{ error }}</span>
      <button type="button" @click="generate"><RefreshCw :size="12" /> 重试</button>
    </p>

    <div v-if="loading && !record" class="option-analysis-loading">
      <LoaderCircle :size="18" class="spin" />
      <span>AI 正在读题干、逐个核对选项，说明每个选项是什么、为什么选或不选…</span>
    </div>

    <template v-else-if="record">
      <p v-if="record.summary" class="option-analysis-summary"><MathContent :text="record.summary" /></p>
      <div class="option-analysis-list">
        <article
          v-for="option in question.options"
          :key="option.key"
          class="option-analysis-row"
          :class="correctKeys.has(option.key) ? 'is-correct' : 'is-wrong'"
          :data-option-key="option.key"
        >
          <header class="option-analysis-row-head">
            <span class="option-letter">{{ option.key }}</span>
            <div class="option-text"><MathContent :text="option.text" /></div>
            <span class="option-verdict">{{ correctKeys.has(option.key) ? '正确项' : '不选' }}</span>
          </header>
          <div class="option-analysis-body">
            <MathContent v-if="analysisByKey.get(option.key)" :text="analysisByKey.get(option.key) || ''" />
            <p v-else class="option-missing">本次 AI 返回缺少这个选项的说明，请点右上角“重新生成”。</p>
          </div>
        </article>
      </div>
      <p class="option-analysis-meta">
        <Sparkles :size="12" />
        逐项辨析由 {{ record.provider }} · {{ record.model }} 生成；AI 可能看错或算错，请与标准步骤、自己的验算或老师核对。
      </p>
    </template>

    <div v-else-if="!loading" class="option-analysis-empty">
      <div class="option-preview-list">
        <div v-for="option in question.options" :key="option.key" class="option-preview-row" :class="{ correct: correctKeys.has(option.key) }">
          <span class="option-letter">{{ option.key }}</span>
          <div class="option-text"><MathContent :text="option.text" /></div>
          <span class="option-verdict">{{ correctKeys.has(option.key) ? '正确项' : '不选' }}</span>
        </div>
      </div>
      <p class="option-empty-note">
        {{ configured ? '点右上角“AI 逐项辨析”，让 AI 逐个说明每个选项。' : '现在可以先看每个选项的正确/不选状态；配置 AI 后可生成详细原因。' }}
      </p>
    </div>
  </section>
</template>

<style scoped>
.option-analysis-section {
  border: 1px solid #e2d9c8;
  border-radius: 14px;
  padding: 14px 15px 13px;
  background: linear-gradient(155deg, #fffdf8 0%, #fbf6ec 100%);
}
.option-analysis-section .section-heading { margin-bottom: 5px; }
.option-generate-btn { margin-left: auto; flex: 0 0 auto; }
.option-analysis-error {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: 8px 0;
  padding: 7px 9px;
  border: 1px solid #e3b9ad;
  border-radius: 8px;
  background: #fff5f1;
  color: #a14332;
  font-size: 11px;
  line-height: 1.65;
}
.option-analysis-error button { margin-left: auto; display: inline-flex; align-items: center; gap: 3px; color: #8c3c2d; font-size: 10px; text-decoration: underline; white-space: nowrap; }
.option-analysis-loading {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px;
  border: 1px dashed #d9c9ad;
  border-radius: 9px;
  background: #fffdf7;
  color: #806a4a;
  font-size: 11.5px;
  line-height: 1.6;
}
.option-analysis-summary {
  margin: 6px 0 9px;
  padding: 8px 10px;
  border-left: 3px solid #c79a55;
  border-radius: 0 8px 8px 0;
  background: #fbf3e4;
  color: #5e4d37;
  font-size: 11.5px;
  line-height: 1.75;
}
.option-analysis-list { display: flex; flex-direction: column; gap: 7px; }
.option-analysis-row { padding: 8px 9px; border: 1px solid #e8dfcf; border-radius: 10px; background: #fffefa; }
.option-analysis-row.is-correct { border-color: #b8d8c8; background: #f4faf7; }
.option-analysis-row.is-wrong { border-color: #edd5cb; background: #fffaf7; }
.option-analysis-row-head, .option-preview-row { display: flex; align-items: flex-start; gap: 7px; }
.option-letter {
  display: inline-flex;
  width: 22px;
  height: 22px;
  flex: 0 0 22px;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  background: #f0e7d8;
  color: #6c5637;
  font-family: var(--mono);
  font-size: 11px;
  font-weight: 700;
}
.is-correct .option-letter { background: #2f7a62; color: #fff; }
.is-wrong .option-letter { background: #b8604b; color: #fff; }
.option-text { min-width: 0; flex: 1; color: #33473c; font-size: 12px; line-height: 1.65; }
.option-text :deep(.math-content) { line-height: 1.7; }
.option-verdict { flex: 0 0 auto; margin-top: 2px; padding: 1px 6px; border-radius: 999px; font-size: 9.5px; font-weight: 700; }
.is-correct .option-verdict { background: #dff1e7; color: #23624f; }
.is-wrong .option-verdict { background: #f9e6df; color: #9c4431; }
.option-analysis-body { margin: 6px 0 0 29px; padding-top: 6px; border-top: 1px dashed #e8ddcb; color: #4d594f; font-size: 11.5px; line-height: 1.8; }
.option-analysis-body :deep(.math-content) { line-height: 1.85; }
.is-wrong .option-analysis-body { color: #6f4d40; }
.option-missing { margin: 0; color: #a16549; }
.option-analysis-meta { display: flex; align-items: flex-start; gap: 5px; margin: 9px 0 0; color: #99876d; font-size: 10px; line-height: 1.65; }
.option-analysis-meta svg { margin-top: 2px; flex: 0 0 auto; }
.option-analysis-empty { display: flex; flex-direction: column; gap: 7px; }
.option-preview-list { display: flex; flex-direction: column; gap: 4px; }
.option-preview-row { padding: 5px 7px; border: 1px solid #ede3d3; border-radius: 8px; background: #fffefa; }
.option-preview-row.correct { border-color: #c6e0d2; background: #f5fbf8; }
.option-preview-row.correct .option-letter { background: #2f7a62; color: #fff; }
.option-preview-row.correct .option-verdict { background: #dff1e7; color: #23624f; }
.option-empty-note { margin: 0; color: #8f7d64; font-size: 11px; line-height: 1.65; }
.option-empty-note + .option-empty-note { margin-top: -3px; }
@media (max-width: 1180px) {
  .option-generate-btn { margin-left: 0; }
  .option-analysis-section .section-heading { flex-wrap: wrap; }
}
</style>
