<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Bot,
  Check,
  CircleAlert,
  LoaderCircle,
  ShieldAlert,
  Sparkles
} from 'lucide-vue-next'
import {
  DIFFICULTY_LABEL,
  QUESTION_TYPES,
  QUESTION_TYPE_LABEL,
  SUBJECTS,
  isSubjectCode
} from '@shared/catalog'
import type {
  AiQuestionResult,
  AppOverview,
  Difficulty,
  QuestionRecord,
  QuestionType,
  SubjectCode
} from '@shared/types'
import BaseModal from './BaseModal.vue'
import MathContent from './MathContent.vue'
import { excerpt, friendlyError } from '@/lib/format'

const props = defineProps<{
  open: boolean
  overview: AppOverview
}>()

const emit = defineEmits<{
  close: []
  generated: [questions: QuestionRecord[]]
}>()

const subject = ref<SubjectCode>('math')
const chapter = ref('')
const knowledgePoint = ref('')
const type = ref<QuestionType>('single_choice')
const difficulty = ref<Difficulty>(2)
const count = ref(2)
const busy = ref(false)
const error = ref('')
const result = ref<AiQuestionResult | null>(null)

const typeOptions = computed(() =>
  QUESTION_TYPES
    .filter((value) => !(subject.value === 'math' && value === 'true_false'))
    .map((value) => ({ value, label: QUESTION_TYPE_LABEL[value] }))
)
const difficultyOptions = ([1, 2, 3, 4, 5] as const).map((value) => ({
  value,
  label: `${value} · ${DIFFICULTY_LABEL[value]}`
}))
const subjectInfo = computed(() => props.overview.subjects.find((item) => item.code === subject.value))

watch(
  () => props.open,
  (open) => {
    if (open) {
      error.value = ''
      result.value = null
      busy.value = false
      if (!isSubjectCode(subject.value)) subject.value = 'math'
      if (!chapter.value) chapter.value = subjectInfo.value?.chapters[0]?.name ?? ''
    }
  }
)

watch(subject, () => {
  if (subject.value === 'math' && type.value === 'true_false') type.value = 'single_choice'
  chapter.value = subjectInfo.value?.chapters[0]?.name ?? ''
  result.value = null
  error.value = ''
})

async function generate(): Promise<void> {
  if (busy.value) return
  if (!chapter.value.trim()) {
    error.value = '请填写章节（可从下拉列表选择，也可输入新章节）'
    return
  }
  busy.value = true
  error.value = ''
  result.value = null
  try {
    const response = await window.studyApi.generateAiQuestions({
      subject: subject.value,
      chapter: chapter.value.trim(),
      knowledgePoint: knowledgePoint.value.trim(),
      type: type.value,
      difficulty: difficulty.value,
      count: count.value
    })
    result.value = response
    if (response.questions.length > 0) emit('generated', response.questions)
    if (response.questions.length === 0) {
      error.value = response.rejected.length > 0
        ? `AI 返回的题目均未通过结构校验：${response.rejected.map((item) => item.reason).join('；')}`
        : 'AI 没有生成可入库的题目，请重试或调整参数。'
    }
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    busy.value = false
  }
}

function close(): void {
  if (!busy.value) emit('close')
}
</script>

<template>
  <BaseModal
    :open="open"
    title="AI 出题"
    subtitle="OpenAI 兼容接口按山东 2027 考纲生成初稿；全部先进入“待审核”，不会直接进入练习"
    width="790px"
    @close="close"
  >
    <div class="ai-question-modal">
      <div class="ai-banner">
        <div class="ai-banner-icon"><Bot :size="21" /></div>
        <div>
          <strong>AI 只负责起草，你负责最终判断</strong>
          <p>
            生成题会标记 <span class="origin-chip">AI 生成</span> 并写入“待审核”。只有你在题库管理中逐题核对答案、解析、事实依据和原创性、勾选确认后，才会进入正式题库与练习。
            请不要把 AI 输出当作官方真题或直接用于收费发布。
          </p>
        </div>
      </div>

      <div class="ai-form-grid">
        <label>
          <span class="field-label">科目</span>
          <select v-model="subject" class="select-input" aria-label="AI 出题科目">
            <option v-for="item in SUBJECTS" :key="item.code" :value="item.code">{{ item.name }}</option>
          </select>
        </label>
        <label>
          <span class="field-label">章节 * <small>可选已有或输入新章节</small></span>
          <input v-model="chapter" class="text-input" list="ai-chapter-options" maxlength="80" placeholder="如：多元函数微积分" aria-label="AI 出题章节" />
          <datalist id="ai-chapter-options">
            <option v-for="item in subjectInfo?.chapters ?? []" :key="item.name" :value="item.name" />
          </datalist>
        </label>
        <label class="span-2">
          <span class="field-label">知识点 <small>可留空，让 AI 在章节范围内自定</small></span>
          <input v-model="knowledgePoint" class="text-input" maxlength="80" placeholder="如：二重积分交换积分次序" aria-label="AI 出题知识点" />
        </label>
        <label>
          <span class="field-label">题型</span>
          <select v-model="type" class="select-input" aria-label="AI 出题题型">
            <option v-for="item in typeOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
        </label>
        <label>
          <span class="field-label">难度</span>
          <select v-model="difficulty" class="select-input" aria-label="AI 出题难度">
            <option v-for="item in difficultyOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
        </label>
        <label>
          <span class="field-label">一次生成数量</span>
          <select v-model.number="count" class="select-input" aria-label="AI 出题数量">
            <option :value="1">1 题</option>
            <option :value="2">2 题</option>
            <option :value="3">3 题</option>
          </select>
        </label>
        <div class="scope-note">
          <ShieldAlert :size="15" />
          <span>山东 2027 高数（一）不考线代、概率；英语无听力；具体以命题时按所选科目约束为准。</span>
        </div>
      </div>

      <div v-if="error" class="ai-error-box" role="alert">
        <CircleAlert :size="16" />
        <span>{{ error }}</span>
        <button v-if="/未配置|AI_NOT_CONFIGURED|配置/.test(error)" type="button" @click="emit('close')">关闭后到设置配置</button>
      </div>

      <div v-if="busy" class="ai-thinking">
        <LoaderCircle :size="21" class="spin" />
        <div>
          <strong>AI 正在出题…</strong>
          <p>需要请求所配置的模型，最长约 90 秒。请不要关闭应用；生成后会先进入待审核。</p>
        </div>
      </div>

      <div v-if="result && result.questions.length > 0" class="ai-result">
        <header>
          <div>
            <p class="result-kicker">GENERATED · 待审核</p>
            <h3>已生成 {{ result.questions.length }} 道初稿</h3>
          </div>
          <span class="pending-badge"><CircleAlert :size="13" /> 待人工核对，不入练习</span>
        </header>
        <div v-for="(question, index) in result.questions" :key="question.id" class="ai-result-card">
          <div class="result-card-top">
            <span class="result-index">{{ String(index + 1).padStart(2, '0') }}</span>
            <span class="chip chip-amber">{{ QUESTION_TYPE_LABEL[question.type] }}</span>
            <span class="result-kp">{{ question.knowledgePoint }}</span>
            <span class="origin-chip">AI 生成</span>
          </div>
          <MathContent :text="question.stem" class="result-stem" />
          <p class="result-meta">已通过结构校验并写入本地题库 · 状态：待审核 · 不会出现在章节练习中</p>
        </div>
        <p v-if="result.rejected.length > 0" class="rejected-note">
          另有 {{ result.rejected.length }} 道未通过结构校验，未写入题库：
          {{ result.rejected.map((item) => `第${item.index}题：${item.reason}`).join('；') }}
        </p>
        <p class="result-tip"><Check :size="13" /> 请关闭本窗口，到题库管理的“待审核”列表逐题核对并确认入库。</p>
      </div>
    </div>

    <template #footer>
      <span class="footer-note">AI 输出可能有误；必须人工确认。</span>
      <button type="button" class="btn" :disabled="busy" @click="close">关闭</button>
      <button type="button" class="btn btn-primary" :disabled="busy" @click="generate">
        <LoaderCircle v-if="busy" :size="16" class="spin" />
        <Sparkles v-else :size="16" />
        {{ busy ? 'AI 正在出题…' : result && result.questions.length > 0 ? '再生成一组' : '让 AI 出题' }}
      </button>
    </template>
  </BaseModal>
</template>

<style scoped>
.ai-question-modal {
  display: flex;
  flex-direction: column;
  gap: 13px;
}

.ai-banner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 11px 12px;
  border: 1px solid #d8cdea;
  border-radius: 11px;
  background: linear-gradient(115deg, #f4f0fb, #fbf8ff);
}

.ai-banner-icon {
  display: inline-flex;
  width: 34px;
  height: 34px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 9px 9px 9px 3px;
  background: #7255a8;
  color: #fff8e9;
}

.ai-banner strong {
  display: block;
  color: #46356a;
  font-size: 12px;
}

.ai-banner p {
  margin: 3px 0 0;
  color: #756b85;
  font-size: 10.5px;
  line-height: 1.75;
}

.origin-chip {
  display: inline-flex;
  padding: 1px 6px;
  border: 1px solid #d4c4e7;
  border-radius: 99px;
  background: #eee7f8;
  color: #694998;
  font-size: 9px;
  font-weight: 700;
  white-space: nowrap;
}

.ai-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
}

.ai-form-grid .span-2 {
  grid-column: span 2;
}

.field-label small {
  margin-left: 4px;
  color: #9f998c;
  font-size: 9.5px;
  font-weight: 400;
  letter-spacing: 0;
}

.scope-note {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 7px 9px;
  border: 1px dashed #d9d0bf;
  border-radius: 8px;
  background: #fbf8f2;
  color: #898173;
  font-size: 9.5px;
  line-height: 1.65;
}

.scope-note svg {
  flex: 0 0 auto;
  margin-top: 1px;
  color: #9d7a4f;
}

.ai-error-box {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid #e5bcb2;
  border-radius: 9px;
  background: #fbece7;
  color: #87362a;
  font-size: 11px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.ai-error-box svg {
  flex: 0 0 auto;
  margin-top: 2px;
}

.ai-error-box span {
  flex: 1;
}

.ai-error-box button {
  flex: 0 0 auto;
  padding: 2px 7px;
  border: 1px solid currentColor;
  border-radius: 5px;
  font-size: 9.5px;
  white-space: nowrap;
}

.ai-thinking {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px;
  border: 1px solid #d9d0e8;
  border-radius: 10px;
  background: #f7f3fc;
  color: #654d94;
}

.ai-thinking strong {
  display: block;
  font-size: 12px;
}

.ai-thinking p {
  margin: 2px 0 0;
  color: #85799d;
  font-size: 10px;
  line-height: 1.6;
}

.ai-result {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid #e3d3b8;
  border-radius: 11px;
  background: #fdfaf3;
}

.ai-result > header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.result-kicker {
  margin: 0;
  color: #a77b41;
  font-family: var(--mono);
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.1em;
}

.ai-result h3 {
  margin: 1px 0 0;
  font-family: var(--serif);
  font-size: 17px;
}

.pending-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  padding: 3px 7px;
  border: 1px solid #dfc39b;
  border-radius: 99px;
  background: #fcf0dc;
  color: #825a25;
  font-size: 9px;
  font-weight: 600;
  white-space: nowrap;
}

.ai-result-card {
  padding: 9px 10px;
  border: 1px solid #e7decf;
  border-radius: 9px;
  background: #fffefa;
}

.result-card-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.result-index {
  color: #ad9e89;
  font-family: var(--mono);
  font-size: 9px;
}

.result-kp {
  overflow: hidden;
  color: #82796c;
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.result-stem {
  max-height: 5.6em;
  margin-top: 5px;
  overflow: hidden;
  color: #2c3934;
  font-family: var(--serif);
  font-size: 13px;
  line-height: 1.8;
}

.result-stem :deep(.math-content) {
  line-height: 1.8;
}

.result-meta {
  margin: 4px 0 0;
  color: #a19a8d;
  font-size: 9.5px;
}

.rejected-note {
  margin: 0;
  padding: 7px 9px;
  border-radius: 7px;
  background: #faece6;
  color: #8b3d2d;
  font-size: 10px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.result-tip {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 0;
  color: #4c6c56;
  font-size: 10px;
  line-height: 1.6;
}

.footer-note {
  margin-right: auto;
  color: #9a9387;
  font-size: 10px;
}

@media (max-width: 650px) {
  .ai-form-grid {
    grid-template-columns: 1fr;
  }
  .ai-form-grid .span-2 {
    grid-column: span 1;
  }
}
</style>
