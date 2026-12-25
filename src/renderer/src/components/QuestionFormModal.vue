<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  BookOpen,
  Check,
  CircleAlert,
  Info,
  LoaderCircle,
  Plus,
  Trash2
} from 'lucide-vue-next'
import {
  COPYRIGHT_STATUS_LABEL,
  DIFFICULTY_LABEL,
  QUESTION_TYPES,
  QUESTION_TYPE_LABEL,
  SUBJECTS
} from '@shared/catalog'
import {
  SOURCE_TYPE_OPTIONS,
  COPYRIGHT_STATUS_OPTIONS,
  blankQuestionInput,
  normalizeQuestionInput,
  validateQuestionInput
} from '@shared/validation'
import type {
  AppOverview,
  QuestionCreateInput,
  QuestionOption,
  QuestionRecord,
  QuestionType
} from '@shared/types'
import BaseModal from './BaseModal.vue'
import { friendlyError } from '@/lib/format'

const props = defineProps<{
  open: boolean
  overview: AppOverview
}>()

const emit = defineEmits<{
  close: []
  created: [question: QuestionRecord]
  toast: [payload: { type: 'info' | 'success' | 'warning' | 'error'; message: string }]
}>()

const form = ref<QuestionCreateInput>(blankQuestionInput())
const aliasText = ref('')
const mistakesText = ref('')
const tagsText = ref('')
const confirmed = ref(false)
const errors = ref<string[]>([])
const busy = ref<'draft' | 'publish' | null>(null)
const errorAnchor = ref<HTMLElement | null>(null)

const typeOptions = computed(() =>
  QUESTION_TYPES
    .filter((value) => !(form.value.subject === 'math' && value === 'true_false'))
    .map((value) => ({ value, label: QUESTION_TYPE_LABEL[value] }))
)
const difficultyOptions = ([1, 2, 3, 4, 5] as const).map((value) => ({
  value,
  label: `${value} · ${DIFFICULTY_LABEL[value]}`
}))
const copyrightOptions = COPYRIGHT_STATUS_OPTIONS.map((item) => ({
  value: item.value,
  label: `${item.label}（${COPYRIGHT_STATUS_LABEL[item.value]}）`
}))

const selectedSubjectChapters = computed(
  () => props.overview.subjects.find((subject) => subject.code === form.value.subject)?.chapters ?? []
)
const isChoice = computed(() => form.value.type === 'single_choice' || form.value.type === 'multiple_choice')
const fillAnswerText = computed(() => (typeof form.value.answer === 'string' ? form.value.answer : ''))
const materialText = computed({
  get: () => form.value.material ?? '',
  set: (value: string) => {
    form.value.material = value
  }
})
const accessedAtText = computed({
  get: () => form.value.source.accessedAt ?? '',
  set: (value: string) => {
    form.value.source.accessedAt = value || null
  }
})
const sourceUrlText = computed({
  get: () => form.value.source.url ?? '',
  set: (value: string) => {
    form.value.source.url = value
  }
})
const sourceLocatorText = computed({
  get: () => form.value.source.locator ?? '',
  set: (value: string) => {
    form.value.source.locator = value
  }
})
const copyrightAttributionText = computed({
  get: () => form.value.copyright.attribution ?? '',
  set: (value: string) => {
    form.value.copyright.attribution = value
  }
})

function defaultOptions(): QuestionOption[] {
  return ['A', 'B', 'C', 'D'].map((key) => ({ key, text: '' }))
}

function resetForm(): void {
  form.value = blankQuestionInput()
  aliasText.value = ''
  mistakesText.value = ''
  tagsText.value = ''
  confirmed.value = false
  errors.value = []
  busy.value = null
}

watch(
  () => props.open,
  (open) => {
    if (open) resetForm()
  }
)

watch(
  () => form.value.type,
  (next) => {
    if (!props.open) return
    if (next === 'single_choice' || next === 'multiple_choice') {
      if (form.value.options.length < 2) form.value.options = defaultOptions()
      form.value.answer = next === 'multiple_choice' ? [] : ''
    } else {
      form.value.options = []
      form.value.answer = next === 'true_false' ? true : ''
    }
  }
)

watch(
  () => form.value.subject,
  (subject) => {
    if (subject === 'math' && form.value.type === 'true_false') form.value.type = 'single_choice'
  }
)

function addOption(): void {
  if (form.value.options.length >= 8) return
  const nextKey = String.fromCharCode(65 + form.value.options.length)
  form.value.options.push({ key: nextKey, text: '' })
}

function removeOption(index: number): void {
  if (form.value.options.length <= 2) return
  form.value.options.splice(index, 1)
  form.value.options.forEach((option, optionIndex) => {
    option.key = String.fromCharCode(65 + optionIndex)
  })
  const keys = form.value.options.map((option) => option.key)
  if (form.value.type === 'single_choice') {
    if (typeof form.value.answer !== 'string' || !keys.includes(form.value.answer)) form.value.answer = ''
  } else if (form.value.type === 'multiple_choice' && Array.isArray(form.value.answer)) {
    form.value.answer = form.value.answer.filter((key) => keys.includes(key))
  }
}

function isMultiChecked(key: string): boolean {
  return Array.isArray(form.value.answer) && form.value.answer.includes(key)
}

function toggleMultiAnswer(key: string): void {
  const current = new Set(Array.isArray(form.value.answer) ? form.value.answer : [])
  if (current.has(key)) current.delete(key)
  else current.add(key)
  form.value.answer = [...current].sort()
}

function onFillAnswerInput(event: Event): void {
  form.value.answer = (event.target as HTMLInputElement).value
}

function onSourceTypeChange(): void {
  if (form.value.source.type === 'original') {
    form.value.copyright.status = 'original'
    form.value.copyright.license = form.value.copyright.license || '原创题目与解析；仅授权本项目使用'
    if (!form.value.source.title.trim() || form.value.source.title === '用户手动录入 · 原创') {
      form.value.source.title = '用户手动录入 · 原创'
    }
  }
}

function addStep(): void {
  form.value.explanationSteps.push({
    title: `第 ${form.value.explanationSteps.length + 1} 步`,
    content: ''
  })
}

function removeStep(index: number): void {
  if (form.value.explanationSteps.length <= 1) return
  form.value.explanationSteps.splice(index, 1)
}

function onFormKeydown(event: KeyboardEvent): void {
  if (!props.open) return
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault()
    event.stopPropagation()
    void submit(false)
  }
}

onMounted(() => window.addEventListener('keydown', onFormKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onFormKeydown))

async function showErrors(nextErrors: string[]): Promise<void> {
  errors.value = nextErrors
  await nextTick()
  errorAnchor.value?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}

async function submit(publish: boolean): Promise<void> {
  if (busy.value) return
  if (publish && !confirmed.value) {
    await showErrors(['请先勾选“我已核对答案、解析与来源”，再确认入库。'])
    return
  }
  const raw = JSON.parse(JSON.stringify(form.value)) as QuestionCreateInput
  raw.answerAliases = aliasText.value
    .split(/\r?\n|[,，、]/)
    .map((item) => item.trim())
    .filter(Boolean)
  raw.commonMistakes = mistakesText.value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean)
  raw.errorTags = tagsText.value
    .split(/[,，、\n]/)
    .map((item) => item.trim())
    .filter(Boolean)
  const normalized = normalizeQuestionInput(raw)
  const problems = validateQuestionInput(normalized)
  if (problems.length > 0) {
    await showErrors(problems)
    return
  }
  busy.value = publish ? 'publish' : 'draft'
  errors.value = []
  try {
    const record = await window.studyApi.createQuestion({
      input: normalized,
      publish,
      reviewNote: publish
        ? '用户勾选“已核对答案、解析与来源”后手动入库；第一版手动录题'
        : '用户保存的手动草稿，尚未经人工确认发布'
    })
    emit('created', record)
    emit('toast', {
      type: 'success',
      message: publish ? '题目已通过前端与服务端双重校验并正式入库。' : '已保存为本地草稿，草稿不会进入练习。'
    })
  } catch (error) {
    await showErrors([friendlyError(error)])
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    title="手动录题"
    subtitle="第一版仅支持单题手动录入；Word / Excel / Markdown / LaTeX 批量导入与 AI 出题在后续版本实现"
    width="960px"
    @close="emit('close')"
  >
    <form class="question-form" @submit.prevent="submit(false)">
      <div class="form-intro">
        <div class="intro-icon"><BookOpen :size="21" /></div>
        <div>
          <strong>录入前请确认：你有权使用题目、解析与图片</strong>
          <p>
            严禁复制未授权的真题、教辅、付费题库、详解和图片。公式用 <code>$...$</code>（行内）或
            <code>$$...$$</code>（块级），代码用三重反引号代码块。保存草稿不进入练习；勾选核对声明并确认后才进入正式题库。
          </p>
        </div>
      </div>

      <div v-if="errors.length > 0" ref="errorAnchor" class="form-errors" role="alert">
        <div class="errors-head"><CircleAlert :size="17" /> 请修正以下 {{ errors.length }} 项后再保存</div>
        <ul>
          <li v-for="(message, index) in errors" :key="index">{{ message }}</li>
        </ul>
      </div>

      <section class="form-section">
        <header class="form-section-head">
          <span>01</span>
          <div>
            <p>TAXONOMY &amp; TYPE</p>
            <h3>归属、题型与难度</h3>
          </div>
        </header>
        <div class="form-grid grid-4">
          <label>
            <span class="field-label">科目 *</span>
            <select v-model="form.subject" class="select-input" aria-label="科目">
              <option v-for="subject in SUBJECTS" :key="subject.code" :value="subject.code">{{ subject.name }}</option>
            </select>
          </label>
          <label>
            <span class="field-label">题型 *</span>
            <select v-model="form.type" class="select-input" aria-label="题型">
              <option v-for="item in typeOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label>
            <span class="field-label">难度 *</span>
            <select v-model.number="form.difficulty" class="select-input" aria-label="难度">
              <option v-for="item in difficultyOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label>
            <span class="field-label">章节 * <small>可输入新章节</small></span>
            <input
              v-model="form.chapter"
              class="text-input"
              list="question-chapter-options"
              maxlength="80"
              placeholder="如：函数、极限与连续"
              aria-label="章节"
            />
            <datalist id="question-chapter-options">
              <option v-for="chapter in selectedSubjectChapters" :key="chapter.name" :value="chapter.name" />
            </datalist>
          </label>
          <label class="span-2">
            <span class="field-label">知识点 *</span>
            <input v-model="form.knowledgePoint" class="text-input" maxlength="80" placeholder="尽量具体，用于错因归档与后续变式组卷" aria-label="知识点" />
          </label>
          <div class="span-2 form-inline-note">
            <Info :size="14" />
            第一版不执行 AI 自动校验。你勾选声明前，请自己完成答案验算、语法/概念/文本依据核对。
          </div>
        </div>
      </section>

      <section class="form-section">
        <header class="form-section-head">
          <span>02</span>
          <div>
            <p>STEM &amp; MATERIAL</p>
            <h3>题干与材料</h3>
          </div>
        </header>
        <label>
          <span class="field-label">题干 *</span>
          <textarea
            v-model="form.stem"
            class="textarea-input"
            rows="4"
            maxlength="12000"
            placeholder="输入完整题干。数学公式可写：求极限 $\lim_{x\to0}\frac{\sin x}{x}$ 的值。"
            aria-label="题干"
          />
        </label>
        <label class="top-gap">
          <span class="field-label">材料 <small>可选：阅读文章、代码、案例等</small></span>
          <textarea
            v-model="materialText"
            class="textarea-input"
            rows="3"
            maxlength="12000"
            placeholder="阅读材料、Python 代码块等。代码可用三重反引号包裹。"
            aria-label="材料"
          />
        </label>
      </section>

      <section class="form-section">
        <header class="form-section-head">
          <span>03</span>
          <div>
            <p>OPTIONS &amp; ANSWER</p>
            <h3>选项与标准答案</h3>
          </div>
        </header>

        <template v-if="isChoice">
          <div class="form-option-list">
            <div v-for="(option, index) in form.options" :key="index" class="form-option-row">
              <span class="form-option-key">{{ option.key }}</span>
              <input
                v-model="option.text"
                class="text-input"
                maxlength="4000"
                :placeholder="`选项 ${option.key} 的内容（支持 $...$ 公式）`"
                :aria-label="`选项 ${option.key}`"
              />
              <button
                type="button"
                class="icon-btn option-remove"
                :disabled="form.options.length <= 2"
                :aria-label="`删除选项 ${option.key}`"
                title="删除选项"
                @click="removeOption(index)"
              >
                <Trash2 :size="15" />
              </button>
            </div>
          </div>
          <button type="button" class="btn btn-sm add-option-btn" :disabled="form.options.length >= 8" @click="addOption">
            <Plus :size="14" />
            添加选项（最多 8 个）
          </button>

          <div class="answer-picker">
            <span class="field-label">{{ form.type === 'single_choice' ? '标准答案（单选）*' : '标准答案（多选，至少两项）*' }}</span>
            <div class="answer-picker-grid">
              <button
                v-for="option in form.options"
                :key="option.key"
                type="button"
                class="answer-pick-btn"
                :class="{ active: form.type === 'single_choice' ? form.answer === option.key : isMultiChecked(option.key) }"
                :aria-pressed="form.type === 'single_choice' ? form.answer === option.key : isMultiChecked(option.key)"
                @click="form.type === 'single_choice' ? (form.answer = option.key) : toggleMultiAnswer(option.key)"
              >
                <span>{{ option.key }}</span>
                {{ form.type === 'single_choice' ? '单选' : '多选' }}
              </button>
            </div>
          </div>
        </template>

        <template v-else-if="form.type === 'true_false'">
          <span class="field-label">标准答案 *</span>
          <div class="boolean-picker">
            <button
              type="button"
              class="boolean-pick-btn"
              :class="{ active: form.answer === true }"
              :aria-pressed="form.answer === true"
              @click="form.answer = true"
            >
              正确 <small>True</small>
            </button>
            <button
              type="button"
              class="boolean-pick-btn"
              :class="{ active: form.answer === false }"
              :aria-pressed="form.answer === false"
              @click="form.answer = false"
            >
              错误 <small>False</small>
            </button>
          </div>
        </template>

        <template v-else>
          <div class="form-grid grid-2">
            <label>
              <span class="field-label">标准答案 *</span>
              <input
                :value="fillAnswerText"
                class="text-input"
                maxlength="500"
                placeholder="如：12 或 encouraging"
                aria-label="填空题标准答案"
                @input="onFillAnswerInput"
              />
            </label>
            <label>
              <span class="field-label">可接受的其他写法 <small>每行一个 / 用逗号分隔</small></span>
              <textarea
                v-model="aliasText"
                class="textarea-input"
                rows="2"
                placeholder="如：12.0&#10;$12$"
                aria-label="填空题答案别名"
              />
            </label>
          </div>
          <p class="form-help">填空判分采用 NFKC、去首尾空白、英文小写、合并连续空白后的精确比对。别名必须是完整答案，不是关键词包含。</p>
        </template>
      </section>

      <section class="form-section">
        <header class="form-section-head">
          <span>04</span>
          <div>
            <p>STANDARD STEPS</p>
            <h3>分步解析 *</h3>
          </div>
          <button type="button" class="btn btn-sm add-step-btn" @click="addStep">
            <Plus :size="14" />
            增加一步
          </button>
        </header>
        <div class="step-editor-list">
          <div v-for="(step, index) in form.explanationSteps" :key="index" class="step-editor">
            <span class="step-editor-index">{{ index + 1 }}</span>
            <div class="step-editor-fields">
              <input v-model="step.title" class="text-input step-title-input" maxlength="120" :placeholder="`第 ${index + 1} 步的标题`" :aria-label="`第 ${index + 1} 步标题`" />
              <textarea
                v-model="step.content"
                class="textarea-input"
                rows="2"
                maxlength="8000"
                placeholder="写出依据、公式变形、代入和结论；支持 $...$ 公式。"
                :aria-label="`第 ${index + 1} 步内容`"
              />
            </div>
            <button
              type="button"
              class="icon-btn option-remove"
              :disabled="form.explanationSteps.length <= 1"
              :aria-label="`删除第 ${index + 1} 步`"
              title="删除这一步"
              @click="removeStep(index)"
            >
              <Trash2 :size="15" />
            </button>
          </div>
        </div>
      </section>

      <section class="form-section">
        <header class="form-section-head">
          <span>05</span>
          <div>
            <p>ERROR TAGS &amp; CORRECTION</p>
            <h3>常见错误、错因标签与修改方法</h3>
          </div>
        </header>
        <div class="form-grid grid-2">
          <label>
            <span class="field-label">常见错误 * <small>每行一条</small></span>
            <textarea
              v-model="mistakesText"
              class="textarea-input"
              rows="4"
              placeholder="如：通分时漏掉括号，导致分子符号错误。&#10;如：只换算部分单位，漏掉平方关系。"
              aria-label="常见错误"
            />
          </label>
          <div class="form-stack">
            <label>
              <span class="field-label">错因标签 * <small>用逗号、顿号或换行分隔</small></span>
              <input v-model="tagsText" class="text-input" placeholder="如：时态、现在完成时、since 时间状语" aria-label="错因标签" />
            </label>
            <label>
              <span class="field-label">修改方法 / 订正建议</span>
              <textarea
                v-model="form.correctionAdvice"
                class="textarea-input"
                rows="3"
                maxlength="4000"
                placeholder="给出可以执行的订正动作，例如先写公式、再确认符号、最后代回检查。"
                aria-label="修改方法"
              />
            </label>
          </div>
        </div>
      </section>

      <section class="form-section">
        <header class="form-section-head">
          <span>06</span>
          <div>
            <p>SOURCE, COPYRIGHT &amp; REVIEW</p>
            <h3>来源、版权与审核信息</h3>
          </div>
        </header>
        <div class="form-grid grid-3">
          <label>
            <span class="field-label">来源类型 *</span>
            <select v-model="form.source.type" class="select-input" aria-label="来源类型" @change="onSourceTypeChange">
              <option v-for="item in SOURCE_TYPE_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label class="span-2">
            <span class="field-label">来源标题 *</span>
            <input v-model="form.source.title" class="text-input" maxlength="300" placeholder="原创题目请注明“用户手动录入 · 原创”；其他来源写准确标题" aria-label="来源标题" />
          </label>
          <label class="span-2">
            <span class="field-label">来源 URL <small>非原创来源必须填写可核验链接</small></span>
            <input v-model="sourceUrlText" class="text-input" type="url" placeholder="https://…" aria-label="来源 URL" />
          </label>
          <label>
            <span class="field-label">来源定位 <small>页码/题号/章节</small></span>
            <input v-model="sourceLocatorText" class="text-input" maxlength="500" placeholder="如：第 2 页 例 3" aria-label="来源定位" />
          </label>
          <label>
            <span class="field-label">来源核对日期</span>
            <input v-model="accessedAtText" class="text-input" type="date" aria-label="来源核对日期" />
          </label>
          <label>
            <span class="field-label">版权状态 *</span>
            <select v-model="form.copyright.status" class="select-input" aria-label="版权状态">
              <option v-for="item in copyrightOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label class="span-2">
            <span class="field-label">版权许可说明 *</span>
            <input v-model="form.copyright.license" class="text-input" maxlength="300" placeholder="原创、CC BY 4.0、已获书面授权（编号）等，写明具体依据" aria-label="版权许可说明" />
          </label>
          <label>
            <span class="field-label">署名 / 归属 <small>可选</small></span>
            <input v-model="copyrightAttributionText" class="text-input" maxlength="500" placeholder="如：引文出处或作者署名" aria-label="版权署名" />
          </label>
          <label class="span-3">
            <span class="field-label">版权备注</span>
            <textarea v-model="form.copyright.note" class="textarea-input" rows="2" maxlength="2000" placeholder="说明是否改编、是否含第三方素材、许可核验依据；未确认权属的题目不能入库。" aria-label="版权备注" />
          </label>
        </div>

        <label class="confirm-check">
          <input v-model="confirmed" type="checkbox" />
          <span>
            <strong>我已核对答案、解析与来源，确认本题可以入库</strong>
            <small>
              不勾选只能“保存为草稿”；勾选后“确认无误并入库”才会把审核状态设为已核验。
              AI 生成题必须先标记待审核并经人工确认，第一版界面不提供 AI 生成入口。
            </small>
          </span>
        </label>
      </section>

      <button type="submit" class="sr-only" tabindex="-1">提交</button>
    </form>

    <template #footer>
      <span class="footer-tip">Ctrl + Enter 可快速保存草稿</span>
      <button class="btn" type="button" :disabled="busy !== null" @click="emit('close')">取消</button>
      <button class="btn" type="button" :disabled="busy !== null" @click="submit(false)">
        <LoaderCircle v-if="busy === 'draft'" :size="15" class="spin" />
        保存为草稿
      </button>
      <button class="btn btn-primary" type="button" :disabled="busy !== null || !confirmed" @click="submit(true)">
        <LoaderCircle v-if="busy === 'publish'" :size="15" class="spin" />
        <Check v-else :size="15" />
        确认无误并入库
      </button>
    </template>
  </BaseModal>
</template>

<style scoped>
.question-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.form-intro {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 11px 12px;
  border: 1px solid #cfe1db;
  border-radius: 11px;
  background: #eef7f4;
}

.intro-icon {
  display: inline-flex;
  width: 34px;
  height: 34px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 9px;
  background: var(--teal);
  color: #fff8e7;
}

.form-intro strong {
  display: block;
  color: #244840;
  font-size: 12px;
}

.form-intro p {
  margin: 2px 0 0;
  color: #597168;
  font-size: 10.5px;
  line-height: 1.75;
}

.form-intro code {
  padding: 1px 4px;
  border-radius: 3px;
  background: #dceae6;
  color: #28574d;
  font-family: var(--mono);
  font-size: 0.95em;
}

.form-errors {
  padding: 11px 13px;
  border: 1px solid #e2b6ac;
  border-radius: 10px;
  background: #fbebe6;
  color: #832f24;
}

.errors-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
}

.form-errors ul {
  margin: 5px 0 0;
  padding-left: 23px;
  font-size: 11px;
  line-height: 1.75;
}

.form-section {
  padding: 15px 16px 16px;
  border: 1px solid #e2dacd;
  border-radius: 13px;
  background: #fffdf9;
}

.form-section-head {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 12px;
}

.form-section-head > span {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 8px 8px 8px 2px;
  background: #e7e0d4;
  color: #6b5b47;
  font-family: var(--mono);
  font-size: 10px;
  font-weight: 700;
}

.form-section-head > div {
  min-width: 0;
  flex: 1;
}

.form-section-head p {
  margin: 0;
  color: #9a9284;
  font-family: var(--mono);
  font-size: 8px;
  font-weight: 600;
  letter-spacing: 0.11em;
}

.form-section-head h3 {
  margin: 1px 0 0;
  font-family: var(--serif);
  font-size: 17px;
  line-height: 1.35;
}

.form-grid {
  display: grid;
  gap: 11px 13px;
}

.grid-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.grid-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.grid-4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.grid-4 > label:nth-child(4) {
  grid-column: span 1;
}

.grid-4 > label:nth-child(5) {
  grid-column: span 2;
}

.span-2 {
  grid-column: span 2;
}

.span-3 {
  grid-column: span 3;
}

.field-label small {
  margin-left: 4px;
  color: #a19a8e;
  font-size: 9.5px;
  font-weight: 400;
  letter-spacing: 0;
}

.top-gap {
  margin-top: 11px;
}

.form-inline-note {
  display: flex;
  min-height: 36px;
  align-items: center;
  gap: 6px;
  align-self: end;
  padding: 6px 9px;
  border: 1px dashed #dbd1bf;
  border-radius: 8px;
  background: #faf6ee;
  color: #8d8170;
  font-size: 10px;
  line-height: 1.55;
}

.form-inline-note svg {
  flex: 0 0 auto;
  color: #a78960;
}

.form-option-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-option-row {
  display: flex;
  align-items: center;
  gap: 7px;
}

.form-option-key {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border: 1px solid #dbd2c2;
  border-radius: 7px;
  background: #f5f0e6;
  color: #5b594f;
  font-family: Georgia, serif;
  font-size: 13px;
  font-weight: 700;
}

.option-remove {
  width: 30px;
  height: 30px;
  flex: 0 0 auto;
  color: #9a8d7c;
}

.option-remove:hover:not(:disabled) {
  background: #fbede7;
  color: var(--danger);
}

.add-option-btn,
.add-step-btn {
  margin-top: 8px;
  min-height: 30px;
}

.add-step-btn {
  margin-top: 0;
  margin-left: auto;
  flex: 0 0 auto;
}

.answer-picker {
  margin-top: 13px;
  padding-top: 11px;
  border-top: 1px dashed #ddd5c7;
}

.answer-picker-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.answer-pick-btn {
  display: inline-flex;
  height: 30px;
  align-items: center;
  gap: 5px;
  padding: 0 11px;
  border: 1px solid #d9d0c2;
  border-radius: 8px;
  background: #faf7f0;
  color: #70695e;
  font-size: 10.5px;
  transition: all 0.14s ease;
}

.answer-pick-btn > span {
  font-family: Georgia, serif;
  font-size: 13px;
  font-weight: 700;
}

.answer-pick-btn:hover {
  border-color: #accbc3;
}

.answer-pick-btn.active {
  border-color: var(--teal);
  background: var(--teal);
  color: #fff9e8;
  box-shadow: 0 4px 10px rgba(23, 100, 92, 0.17);
}

.boolean-picker {
  display: flex;
  gap: 8px;
}

.boolean-pick-btn {
  display: inline-flex;
  height: 38px;
  align-items: center;
  gap: 6px;
  padding: 0 16px;
  border: 1px solid #d9d0c2;
  border-radius: 9px;
  background: #faf7f1;
  color: #5f665f;
  font-size: 12px;
  font-weight: 600;
}

.boolean-pick-btn small {
  color: #999083;
  font-size: 9px;
  font-weight: 400;
}

.boolean-pick-btn.active {
  border-color: var(--teal);
  background: #e9f4f0;
  color: var(--teal-dark);
  box-shadow: 0 0 0 2px rgba(23, 100, 92, 0.08);
}

.form-help {
  margin: 7px 0 0;
  color: #8e877a;
  font-size: 10px;
  line-height: 1.7;
}

.step-editor-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.step-editor {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.step-editor-index {
  display: inline-flex;
  width: 25px;
  height: 25px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  margin-top: 3px;
  border-radius: 50%;
  background: #eaf2ef;
  color: var(--teal-dark);
  font-family: Georgia, serif;
  font-size: 11px;
  font-weight: 700;
}

.step-editor-fields {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 5px;
}

.step-title-input {
  min-height: 32px;
  font-weight: 600;
}

.form-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.confirm-check {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 14px;
  padding: 10px 11px;
  border: 1px solid #d2ded5;
  border-radius: 10px;
  background: #f0f7f2;
  cursor: pointer;
}

.confirm-check input {
  width: 15px;
  height: 15px;
  flex: 0 0 auto;
  margin-top: 2px;
  accent-color: var(--teal);
}

.confirm-check strong {
  display: block;
  color: #285040;
  font-size: 11.5px;
}

.confirm-check small {
  display: block;
  margin-top: 2px;
  color: #6e7e72;
  font-size: 10px;
  line-height: 1.7;
}

.footer-tip {
  margin-right: auto;
  color: #969083;
  font-size: 10px;
}

@media (max-width: 880px) {
  .grid-4,
  .grid-3 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .grid-4 > label:nth-child(4) {
    grid-column: span 2;
  }
  .grid-4 > label:nth-child(5) {
    grid-column: span 2;
  }
  .span-2,
  .span-3 {
    grid-column: span 2;
  }
}

@media (max-width: 620px) {
  .grid-2,
  .grid-4,
  .grid-3 {
    grid-template-columns: 1fr;
  }
  .span-2,
  .span-3,
  .grid-4 > label:nth-child(4),
  .grid-4 > label:nth-child(5) {
    grid-column: span 1;
  }
}
</style>
