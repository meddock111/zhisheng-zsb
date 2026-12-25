<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleX,
  Flag,
  LayoutGrid,
  Lightbulb,
  LoaderCircle,
  Sigma,
  Star,
  X
} from 'lucide-vue-next'
import {
  DIFFICULTY_LABEL,
  QUESTION_TYPE_LABEL
} from '@shared/catalog'
import { formatAnswer } from '@shared/grading'
import type { AnswerValue, AttemptItemRecord, QuestionRecord } from '@shared/types'
import MathContent from './MathContent.vue'
import { pad2 } from '@/lib/format'
import { GREEK_SYMBOLS, MATH_OPERATOR_SYMBOLS } from '@/lib/mathSymbols'
import rawStudyTips from '../../../../data/study-tips.json'
import rawQuestionTipMap from '../../../../data/question-tip-map.json'

interface HintTip {
  id: string
  title: string
  content: string
  mnemonic?: string
  example?: string
  caution?: string
}

interface QuestionTipMap {
  tips: Record<string, string>
  formulaTips?: Record<string, string>
}

const hintTips = new Map<string, HintTip>((rawStudyTips as HintTip[]).map((tip) => [tip.id, tip]))
const questionTipMap = (rawQuestionTipMap as QuestionTipMap).tips

const props = defineProps<{
  question: QuestionRecord
  item: AttemptItemRecord
  index: number
  total: number
  completedCount: number
  bookmarked: boolean
  flagged: boolean
  submitting: boolean
}>()

const emit = defineEmits<{
  answer: [value: AnswerValue]
  submit: []
  prev: []
  next: []
  openSheet: []
  openChapters: []
  toggleBookmark: []
  toggleFlag: []
}>()

const locked = computed(() => props.item.submittedAt !== null)
const tipOpen = ref(false)
const symbolPaletteOpen = ref(false)
const fillInputRef = ref<HTMLInputElement | null>(null)
const hintTip = computed<HintTip | null>(() => {
  const tipId = questionTipMap[props.question.id]
  return tipId ? hintTips.get(tipId) ?? null : null
})
const formulaHintTip = computed<HintTip | null>(() => {
  const tipId = (rawQuestionTipMap as QuestionTipMap).formulaTips?.[`${props.question.subject}|${props.question.chapter}`]
  return tipId ? hintTips.get(tipId) ?? null : null
})
watch(() => props.question.id, () => { tipOpen.value = false; symbolPaletteOpen.value = false })
const typeLabel = computed(() => QUESTION_TYPE_LABEL[props.question.type])
const correctText = computed(() => formatAnswer(props.question.type, props.question.answer, props.question.options))
const myAnswerText = computed(() => formatAnswer(props.question.type, props.item.answer, props.question.options))
const answered = computed(() => {
  if (props.item.answer === null) return false
  if (Array.isArray(props.item.answer)) return props.item.answer.length > 0
  if (typeof props.item.answer === 'string') return props.item.answer.trim().length > 0
  return true
})
const fillValue = computed(() => (typeof props.item.answer === 'string' ? props.item.answer : ''))

function isSelectedKey(key: string): boolean {
  if (Array.isArray(props.item.answer)) return props.item.answer.includes(key)
  return props.item.answer === key
}

function isCorrectKey(key: string): boolean {
  if (Array.isArray(props.question.answer)) return props.question.answer.includes(key)
  return props.question.answer === key
}

function optionClass(key: string): Record<string, boolean> {
  const selected = isSelectedKey(key)
  const correct = isCorrectKey(key)
  return {
    'is-selected': !locked.value && selected,
    'is-correct': locked.value && correct,
    'is-wrong': locked.value && selected && !correct,
    'is-dimmed': locked.value && !correct && !selected
  }
}

function chooseOption(key: string, event?: MouseEvent): void {
  if (locked.value) return
  if (props.question.type === 'single_choice') {
    emit('answer', key)
    if (event && event.detail > 0) (event.currentTarget as HTMLElement | null)?.blur()
    return
  }
  if (props.question.type === 'multiple_choice') {
    const current = new Set(Array.isArray(props.item.answer) ? props.item.answer : [])
    if (current.has(key)) current.delete(key)
    else current.add(key)
    emit('answer', current.size > 0 ? [...current].sort() : null)
    if (event && event.detail > 0) (event.currentTarget as HTMLElement | null)?.blur()
  }
}

function chooseBoolean(value: boolean, event?: MouseEvent): void {
  if (locked.value) return
  emit('answer', value)
  if (event && event.detail > 0) (event.currentTarget as HTMLElement | null)?.blur()
}

function booleanClass(value: boolean): Record<string, boolean> {
  const selected = props.item.answer === value
  const correct = props.question.answer === value
  return {
    'is-selected': !locked.value && selected,
    'is-correct': locked.value && correct,
    'is-wrong': locked.value && selected && !correct,
    'is-dimmed': locked.value && !correct && !selected
  }
}

function onFillInput(event: Event): void {
  if (locked.value) return
  emit('answer', (event.target as HTMLInputElement).value)
}

function onFillEnter(event: KeyboardEvent): void {
  if (locked.value) return
  if (answered.value) {
    event.preventDefault()
    emit('submit')
  }
}

function insertFillSymbol(text: string): void {
  if (locked.value) return
  const input = fillInputRef.value
  const current = input?.value ?? fillValue.value
  const start = input?.selectionStart ?? current.length
  const end = input?.selectionEnd ?? current.length
  const next = current.slice(0, start) + text + current.slice(end)
  emit('answer', next)
  void nextTick(() => {
    const el = fillInputRef.value
    if (!el) return
    el.focus()
    const caret = Math.min(next.length, start + text.length)
    el.setSelectionRange(caret, caret)
  })
}
</script>

<template>
  <section class="question-panel" aria-label="做题区">
    <div class="context-bar">
      <div class="context-path">
        <span class="subject-tag">{{ question.subjectName }}</span>
        <span class="path-text">{{ question.chapter }}</span>
        <span class="path-dot">·</span>
        <span class="path-detail">{{ question.knowledgePoint }}</span>
      </div>
      <button class="chapter-switch" type="button" @click="emit('openChapters')">
        <span>切换章节</span>
        <ChevronDown :size="14" />
      </button>
    </div>

    <div class="question-scroll">
      <article class="question-card">
        <header class="question-head">
          <div class="head-topline">
            <span class="eyebrow">QUESTION {{ pad2(index + 1) }}</span>
            <span class="progress-text">已完成 <strong>{{ completedCount }}</strong> / {{ total }}</span>
          </div>
          <div class="head-main">
            <div>
              <h1 class="question-number">
                第 {{ index + 1 }} 题
                <span>/ {{ total }}</span>
              </h1>
              <div class="meta-row">
                <span class="type-badge">{{ typeLabel }}</span>
                <span class="difficulty" :title="`难度：${DIFFICULTY_LABEL[question.difficulty]}`">
                  <span class="difficulty-label">难度</span>
                  <i v-for="level in 5" :key="level" :class="{ filled: level <= question.difficulty }" />
                </span>
                <span class="meta-separator" />
                <span class="meta-text">{{ DIFFICULTY_LABEL[question.difficulty] }} · 原创题</span>
              </div>
            </div>
            <div class="head-actions">
              <button
                class="mark-button tip-hint-button"
                :class="{ active: tipOpen }"
                type="button"
                :aria-expanded="tipOpen"
                aria-controls="question-tip-panel"
                :title="tipOpen ? '收起本题小技巧' : '查看本题小技巧'"
                @click="tipOpen = !tipOpen"
              >
                <Lightbulb :size="15" :fill="tipOpen ? 'currentColor' : 'none'" />
                <span>小技巧</span>
              </button>
              <button
                class="mark-button"
                :class="{ active: bookmarked }"
                type="button"
                :aria-pressed="bookmarked"
                :title="bookmarked ? '取消收藏 (F)' : '收藏本题 (F)'"
                @click="emit('toggleBookmark')"
              >
                <Star :size="16" :fill="bookmarked ? 'currentColor' : 'none'" />
                <span>{{ bookmarked ? '已收藏' : '收藏' }}</span>
              </button>
              <button
                class="mark-button"
                :class="{ 'flag-active': flagged }"
                type="button"
                :aria-pressed="flagged"
                :title="flagged ? '取消存疑标记' : '标记存疑，提醒之后核对'"
                @click="emit('toggleFlag')"
              >
                <Flag :size="15" :fill="flagged ? 'currentColor' : 'none'" />
                <span>{{ flagged ? '已存疑' : '标记存疑' }}</span>
              </button>
            </div>
          </div>
        </header>

        <div v-if="tipOpen" id="question-tip-panel" class="question-tip-panel" role="note" aria-label="本题小技巧">
          <header class="tip-panel-head">
            <strong><Lightbulb :size="15" /> 本题小技巧</strong>
            <button type="button" class="tip-panel-close" aria-label="收起小技巧" @click="tipOpen = false"><X :size="14" /></button>
          </header>
          <div class="tip-reminder">
            <span class="tip-label">做题提醒</span>
            <MathContent :text="question.correctionAdvice" />
          </div>
          <div v-if="hintTip" class="tip-recommend" :data-tip-id="hintTip.id">
            <div class="tip-recommend-head"><span class="tip-chip">技巧卡 · 相关</span><strong>{{ hintTip.title }}</strong></div>
            <MathContent :text="hintTip.content" />
            <p v-if="hintTip.mnemonic" class="tip-mnemonic"><b>口诀</b><MathContent :text="hintTip.mnemonic" /></p>
            <p v-if="hintTip.example" class="tip-example"><b>例题拆解</b><MathContent :text="hintTip.example" /></p>
            <p v-if="hintTip.caution" class="tip-caution"><b>易错提醒</b><MathContent :text="hintTip.caution" /></p>
          </div>
          <p v-else class="tip-no-match">这道题暂无强匹配的技巧卡，先按“做题提醒”的思路作答；也可在底部“技巧”里按章节查找更多方法。</p>
          <details v-if="formulaHintTip" class="tip-formula-sheet" :data-formula-tip-id="formulaHintTip.id">
            <summary>📘 本章公式速查：{{ formulaHintTip.title }}</summary>
            <div class="tip-formula-body">
              <MathContent :text="formulaHintTip.content" />
              <p v-if="formulaHintTip.mnemonic" class="tip-mnemonic"><b>速记</b><MathContent :text="formulaHintTip.mnemonic" /></p>
              <p v-if="formulaHintTip.example" class="tip-example"><b>用法示例</b><MathContent :text="formulaHintTip.example" /></p>
              <p v-if="formulaHintTip.caution" class="tip-caution"><b>适用条件 / 易错</b><MathContent :text="formulaHintTip.caution" /></p>
            </div>
          </details>
        </div>

        <div class="stem-block">
          <MathContent :text="question.stem" class="stem" />
        </div>

        <div v-if="question.material" class="material-block">
          <div class="material-label">材料 / MATERIAL</div>
          <MathContent :text="question.material" class="material-text" />
        </div>

        <div v-if="question.type === 'single_choice' || question.type === 'multiple_choice'" class="options">
          <button
            v-for="option in question.options"
            :key="option.key"
            type="button"
            class="option-row"
            :class="optionClass(option.key)"
            :disabled="locked"
            :aria-pressed="isSelectedKey(option.key)"
            :data-option="option.key"
            @click="chooseOption(option.key, $event)"
          >
            <span class="option-key">{{ option.key }}</span>
            <span class="option-content">
              <MathContent :text="option.text" />
            </span>
            <span class="option-state" aria-hidden="true">
              <CircleCheck v-if="locked && isCorrectKey(option.key)" :size="19" />
              <CircleX v-else-if="locked && isSelectedKey(option.key) && !isCorrectKey(option.key)" :size="19" />
              <Check v-else-if="isSelectedKey(option.key)" :size="17" />
            </span>
          </button>
          <p v-if="question.type === 'multiple_choice'" class="multi-hint">多选题 · 可选择多个选项，选全且无多选才得分</p>
        </div>

        <div v-else-if="question.type === 'true_false'" class="boolean-options">
          <button
            type="button"
            class="boolean-option"
            :class="booleanClass(true)"
            :disabled="locked"
            :aria-pressed="item.answer === true"
            data-option="true"
            @click="chooseBoolean(true, $event)"
          >
            <span class="boolean-symbol">✓</span>
            <span>
              <strong>正确</strong>
              <small>True</small>
            </span>
            <CircleCheck v-if="locked && question.answer === true" :size="20" />
            <CircleX v-else-if="locked && item.answer === true && question.answer !== true" :size="20" />
          </button>
          <button
            type="button"
            class="boolean-option"
            :class="booleanClass(false)"
            :disabled="locked"
            :aria-pressed="item.answer === false"
            data-option="false"
            @click="chooseBoolean(false, $event)"
          >
            <span class="boolean-symbol">×</span>
            <span>
              <strong>错误</strong>
              <small>False</small>
            </span>
            <CircleCheck v-if="locked && question.answer === false" :size="20" />
            <CircleX v-else-if="locked && item.answer === false && question.answer !== false" :size="20" />
          </button>
        </div>

        <div v-else class="fill-block">
          <label class="field-label" for="fill-answer">你的答案</label>
          <div class="fill-answer-row">
            <div class="fill-input-wrap" :class="{ correct: locked && item.isCorrect, wrong: locked && item.isCorrect === false }">
              <input
                id="fill-answer"
                ref="fillInputRef"
                type="text"
                class="fill-input"
                :value="fillValue"
                :disabled="locked"
                placeholder="在这里输入答案，按 Enter 提交"
                autocomplete="off"
                spellcheck="false"
                @input="onFillInput"
                @keydown.enter="onFillEnter"
              />
              <CircleCheck v-if="locked && item.isCorrect" :size="20" />
              <CircleX v-else-if="locked && item.isCorrect === false" :size="20" />
            </div>
            <button
              type="button"
              class="symbol-toggle"
              :class="{ active: symbolPaletteOpen }"
              :disabled="locked"
              data-testid="fill-symbol-toggle"
              :aria-expanded="symbolPaletteOpen"
              aria-controls="fill-symbol-palette"
              aria-label="打开数学符号键盘"
              title="键盘打不出的希腊字母、ln、√、∞ 等符号，点这里插入到光标处"
              @mousedown.prevent
              @click="symbolPaletteOpen = !symbolPaletteOpen"
            >
              <Sigma :size="16" />
              <span>数学符号</span>
            </button>
          </div>
          <div v-if="symbolPaletteOpen && !locked" id="fill-symbol-palette" class="symbol-palette" data-testid="fill-symbol-palette" role="group" aria-label="数学符号键盘">
            <div class="symbol-palette-head">
              <strong>数学符号键盘</strong>
              <span>点一下插入到答案光标处；δ=delta（derta），α=alpha，β=beta，θ=theta，λ=lambda，π=pi，√=根号，∞=无穷大</span>
            </div>
            <div class="symbol-group-label">希腊字母</div>
            <div class="symbol-grid greek-grid">
              <button
                v-for="symbol in GREEK_SYMBOLS"
                :key="`greek-${symbol.label}`"
                type="button"
                class="symbol-key greek-key"
                :data-symbol="symbol.label"
                :title="`插入 ${symbol.label}（${symbol.name}）`"
                :aria-label="`插入 ${symbol.label} ${symbol.name}`"
                @mousedown.prevent
                @click="insertFillSymbol(symbol.label)"
              >
                <b>{{ symbol.label }}</b><small>{{ symbol.short }}</small>
              </button>
            </div>
            <div class="symbol-group-label">函数 · 运算 · 集合</div>
            <div class="symbol-grid operator-grid">
              <button
                v-for="symbol in MATH_OPERATOR_SYMBOLS"
                :key="`op-${symbol.label}`"
                type="button"
                class="symbol-key"
                :data-symbol="symbol.label"
                :title="`插入 ${symbol.label}（${symbol.name}）`"
                :aria-label="`插入 ${symbol.label} ${symbol.name}`"
                @mousedown.prevent
                @click="insertFillSymbol(symbol.label)"
              >
                {{ symbol.label }}
              </button>
            </div>
          </div>
          <p class="fill-tip">填空题按规范化后的文本比对；支持的可接受写法已由题库维护者核对。</p>
        </div>

        <div v-if="locked" class="result-strip" :class="item.isCorrect ? 'result-correct' : 'result-wrong'">
          <div class="result-icon">
            <CircleCheck v-if="item.isCorrect" :size="25" />
            <CircleX v-else :size="25" />
          </div>
          <div class="result-copy">
            <strong>{{ item.isCorrect ? '回答正确' : '回答错误' }}</strong>
            <p>
              <template v-if="item.isCorrect">你的判断与标准答案一致，已自动判分。</template>
              <template v-else>已自动加入错题本，可在“错题重练”中再次练习。</template>
              <span class="result-answer">标准答案：</span><MathContent :text="correctText" class="inline-result-answer" />
            </p>
          </div>
          <span class="result-note">过程已锁定</span>
        </div>
      </article>
    </div>

    <footer class="question-footer">
      <button class="btn btn-ghost nav-prev" type="button" :disabled="index === 0" @click="emit('prev')">
        <ChevronLeft :size="17" />
        上一题
      </button>
      <div class="footer-center">
        <button
          class="btn submit-btn"
          :class="locked ? 'submitted-btn' : 'btn-primary'"
          type="button"
          :disabled="locked || submitting || !answered"
          :title="!answered && !locked ? '请先作答再提交' : undefined"
          @click="emit('submit')"
        >
          <LoaderCircle v-if="submitting" :size="17" class="spin" />
          <CheckCheck v-else-if="!locked" :size="17" />
          <Check v-else :size="17" />
          {{ locked ? '已提交' : submitting ? '正在提交…' : '提交答案' }}
        </button>
        <button class="sheet-link" type="button" @click="emit('openSheet')">
          <LayoutGrid :size="15" />
          答题卡
        </button>
      </div>
      <button class="btn btn-ghost nav-next" type="button" :disabled="index === total - 1" @click="emit('next')">
        下一题
        <ChevronRight :size="17" />
      </button>
    </footer>
  </section>
</template>

<style scoped>
.question-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  height: 100%;
  flex-direction: column;
  background:
    radial-gradient(circle at 0% 0%, rgba(236, 216, 180, 0.28), transparent 30%),
    linear-gradient(180deg, #f3eee4 0%, #efe9de 100%);
}

.context-bar {
  display: flex;
  min-height: 44px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex: 0 0 auto;
  padding: 7px clamp(16px, 2.3vw, 30px);
  border-bottom: 1px solid rgba(219, 210, 194, 0.8);
  background: rgba(255, 253, 248, 0.48);
}

.context-path {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
  color: var(--ink-soft);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
}

.subject-tag {
  display: inline-flex;
  align-items: center;
  padding: 3px 8px;
  border-radius: 5px;
  background: var(--teal);
  color: #fffaf0;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.path-text {
  color: var(--ink);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
}

.path-dot,
.path-detail {
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
}

.chapter-switch {
  display: inline-flex;
  height: 28px;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 7px;
  color: var(--teal-dark);
  font-size: 11.5px;
  font-weight: 600;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.chapter-switch:hover {
  border-color: #d7cfc0;
  background: rgba(255, 255, 255, 0.6);
}

.question-scroll {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  padding: clamp(17px, 2.1vw, 28px) clamp(16px, 2.3vw, 30px) 26px;
}

.question-card {
  position: relative;
  max-width: 880px;
  margin: 0 auto;
  overflow: hidden;
  border: 1px solid #e3dccf;
  border-radius: 18px;
  background:
    linear-gradient(90deg, rgba(23, 100, 92, 0.045) 0, rgba(23, 100, 92, 0.045) 1px, transparent 1px),
    #fffefa;
  background-position: 30px 0;
  background-size: 1px 100%;
  background-repeat: no-repeat;
  box-shadow: 0 1px 1px rgba(48, 44, 34, 0.03), 0 12px 38px rgba(48, 44, 34, 0.065);
}

.question-head {
  padding: 22px 30px 0 36px;
}

.head-topline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
}

.eyebrow {
  color: var(--teal);
  font-family: var(--mono);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
}

.progress-text {
  color: var(--muted);
  font-size: 11.5px;
}

.progress-text strong {
  color: var(--teal-dark);
  font-family: var(--mono);
  font-weight: 700;
}

.head-main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-top: 7px;
}

.question-number {
  margin: 0;
  color: var(--ink);
  font-family: var(--serif);
  font-size: clamp(25px, 2.1vw, 31px);
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: 0.015em;
}

.question-number span {
  color: #aaa192;
  font-family: Georgia, serif;
  font-size: 15px;
  font-weight: 400;
  letter-spacing: 0;
}

.meta-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  color: var(--muted);
  font-size: 11px;
}

.type-badge {
  display: inline-flex;
  padding: 1px 7px;
  border: 1px solid #c7ded8;
  border-radius: 5px;
  background: #edf6f3;
  color: var(--teal-dark);
  font-size: 10.5px;
  font-weight: 700;
}

.difficulty {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.difficulty-label {
  margin-right: 2px;
}

.difficulty i {
  display: inline-block;
  width: 10px;
  height: 4px;
  border-radius: 2px;
  background: #e5ded2;
}

.difficulty i.filled {
  background: #c68b4d;
}

.meta-separator {
  width: 1px;
  height: 10px;
  background: #d9d1c4;
}

.meta-text {
  color: #8d877a;
}

.head-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 2px;
  margin-top: -3px;
}

.mark-button {
  display: inline-flex;
  height: 31px;
  align-items: center;
  gap: 4px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 8px;
  color: var(--muted);
  font-size: 11px;
  transition: background 0.15s ease, color 0.15s ease;
}

.mark-button:hover {
  background: #f5f0e6;
  color: var(--ink);
}

.mark-button.active {
  color: #ad6e21;
}

.mark-button.flag-active {
  color: #aa4d36;
}

.tip-hint-button {
  color: #7c6337;
}

.tip-hint-button.active {
  background: #fff4dc;
  color: #8a5a14;
}

.question-tip-panel {
  margin: 8px 30px 0 36px;
  padding: 11px 13px;
  border: 1px solid #d8bf8c;
  border-radius: 12px;
  background: #fffaf0;
  color: #4c574d;
  font-size: 11px;
  line-height: 1.8;
}

.tip-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 5px;
  color: #72551f;
}

.tip-panel-head strong {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
}

.tip-panel-close {
  display: inline-flex;
  width: 24px;
  height: 24px;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #8d7a59;
  cursor: pointer;
}

.tip-panel-close:hover {
  background: #f4e8d1;
}

.tip-reminder {
  padding: 8px 10px;
  border: 1px solid #eadcc2;
  border-radius: 8px;
  background: #fffdf8;
}

.tip-label {
  display: inline-block;
  margin-right: 6px;
  padding: 1px 6px;
  border-radius: 5px;
  background: #e9efe7;
  color: #3e6356;
  font-size: 10px;
  font-weight: 700;
}

.tip-recommend {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed #e1d2b8;
}

.tip-recommend-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 3px;
  color: #5a4525;
}

.tip-recommend-head strong {
  font-size: 11px;
}

.tip-chip {
  padding: 1px 6px;
  border-radius: 5px;
  background: #f2e4c5;
  color: #7d5d21;
  font-size: 9px;
}

.tip-mnemonic {
  margin: 5px 0 0;
  color: #6f5a35;
}

.tip-mnemonic b {
  margin-right: 4px;
  color: #8a6b32;
}

.tip-example, .tip-caution {
  margin: 6px 0 0;
  padding: 7px 9px;
  border-radius: 7px;
  line-height: 1.8;
}

.tip-example {
  background: #fffdf7;
  border: 1px solid #eadcc2;
}

.tip-caution {
  background: #fff6ed;
  border: 1px solid #efd8bf;
}

.tip-example b, .tip-caution b {
  display: block;
  margin-bottom: 2px;
  color: #7a5a2d;
  font-size: 10px;
}

.tip-formula-sheet {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed #e1d2b8;
}

.tip-formula-sheet summary {
  color: #6f5221;
  cursor: pointer;
  font-weight: 700;
  line-height: 1.7;
}

.tip-formula-body {
  margin-top: 7px;
  padding: 9px 10px;
  border: 1px solid #eadcc2;
  border-radius: 8px;
  background: #fffdf8;
  line-height: 1.9;
}

.tip-formula-body .tip-example,
.tip-formula-body .tip-caution {
  display: block;
}

.tip-no-match {
  margin: 7px 0 0;
  color: #8f7f63;
  font-size: 10px;
  line-height: 1.7;
}

.stem-block {
  padding: 19px 30px 0 36px;
}

.stem {
  color: #24312f;
  font-family: var(--serif);
  font-size: clamp(16px, 1.27vw, 18px);
  line-height: 2.02;
  letter-spacing: 0.012em;
}

.material-block {
  margin: 17px 30px 0 36px;
  padding: 13px 17px 14px;
  border-left: 3px solid #c59b62;
  border-radius: 3px 10px 10px 3px;
  background: #f8f3e9;
}

.material-label {
  margin-bottom: 6px;
  color: #9a7747;
  font-family: var(--mono);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.13em;
}

.material-text {
  color: #3c4642;
  font-size: 14px;
  line-height: 1.95;
}

.options {
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 18px 30px 5px 36px;
}

.option-row {
  display: flex;
  width: 100%;
  min-height: 49px;
  align-items: center;
  gap: 12px;
  padding: 9px 13px 9px 10px;
  border: 1px solid #e5ded2;
  border-radius: 11px;
  background: #fffefa;
  color: var(--ink);
  text-align: left;
  transition: border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease, transform 0.12s ease;
}

.option-row:hover:not(:disabled) {
  border-color: #a5c4bd;
  background: #fbfdfb;
  box-shadow: 0 4px 16px rgba(33, 74, 67, 0.06);
  transform: translateX(1px);
}

.option-row:disabled {
  cursor: default;
}

.option-key {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border: 1px solid #ded6c8;
  border-radius: 8px;
  background: #f7f3eb;
  color: #5b5a51;
  font-family: Georgia, "Times New Roman", serif;
  font-size: 14px;
  font-weight: 700;
  line-height: 1;
  transition: all 0.15s ease;
}

.option-content {
  min-width: 0;
  flex: 1;
  font-size: 14px;
  line-height: 1.85;
}

.option-content :deep(.math-content) {
  line-height: 1.85;
}

.option-state {
  display: inline-flex;
  width: 22px;
  height: 22px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border: 1px solid #dcd4c6;
  border-radius: 50%;
  color: transparent;
}

.option-row.is-selected {
  border-color: #6f9e94;
  background: #f1f8f5;
  box-shadow: 0 0 0 2px rgba(23, 100, 92, 0.07);
}

.option-row.is-selected .option-key {
  border-color: var(--teal);
  background: var(--teal);
  color: #fffdf6;
}

.option-row.is-selected .option-state {
  border-color: var(--teal);
  background: var(--teal);
  color: #fffaf0;
}

.option-row.is-correct {
  border-color: #78b095;
  background: var(--ok-soft);
}

.option-row.is-correct .option-key,
.option-row.is-correct .option-state {
  border-color: var(--ok);
  background: var(--ok);
  color: #fffef8;
}

.option-row.is-correct .option-state {
  border: 0;
  background: transparent;
  color: var(--ok);
}

.option-row.is-wrong {
  border-color: #d99487;
  background: var(--danger-soft);
}

.option-row.is-wrong .option-key {
  border-color: var(--danger);
  background: var(--danger);
  color: #fffdf4;
}

.option-row.is-wrong .option-state {
  border: 0;
  color: var(--danger);
}

.option-row.is-dimmed {
  opacity: 0.58;
}

.multi-hint {
  margin: 1px 0 0 5px;
  color: var(--muted);
  font-size: 11px;
}

.boolean-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  padding: 20px 30px 5px 36px;
}

.boolean-option {
  display: flex;
  min-height: 66px;
  align-items: center;
  gap: 11px;
  padding: 10px 15px;
  border: 1px solid #e5ded2;
  border-radius: 12px;
  background: #fffefa;
  color: var(--ink);
  text-align: left;
  transition: border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
}

.boolean-option:hover:not(:disabled) {
  border-color: #a5c4bd;
  box-shadow: 0 4px 16px rgba(33, 74, 67, 0.06);
}

.boolean-option .boolean-symbol {
  display: inline-flex;
  width: 30px;
  height: 30px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border: 1px solid #ded6c8;
  border-radius: 8px;
  background: #f7f3eb;
  color: #5b5a51;
  font-family: Georgia, serif;
  font-size: 18px;
  font-weight: 700;
}

.boolean-option > span:nth-child(2) {
  display: flex;
  flex: 1;
  flex-direction: column;
  line-height: 1.35;
}

.boolean-option strong {
  font-size: 15px;
  font-weight: 700;
}

.boolean-option small {
  margin-top: 2px;
  color: var(--muted);
  font-size: 10px;
  letter-spacing: 0.04em;
}

.boolean-option > svg {
  flex: 0 0 auto;
}

.boolean-option.is-selected {
  border-color: #6f9e94;
  background: #f1f8f5;
  box-shadow: 0 0 0 2px rgba(23, 100, 92, 0.07);
}

.boolean-option.is-selected .boolean-symbol {
  border-color: var(--teal);
  background: var(--teal);
  color: #fffaf0;
}

.boolean-option.is-correct {
  border-color: #78b095;
  background: var(--ok-soft);
  color: var(--ok);
}

.boolean-option.is-correct .boolean-symbol {
  border-color: var(--ok);
  background: var(--ok);
  color: #fffaf0;
}

.boolean-option.is-wrong {
  border-color: #d99487;
  background: var(--danger-soft);
  color: var(--danger);
}

.boolean-option.is-wrong .boolean-symbol {
  border-color: var(--danger);
  background: var(--danger);
  color: #fffaf0;
}

.boolean-option.is-dimmed {
  opacity: 0.58;
}

.fill-block {
  padding: 20px 30px 4px 36px;
}

.fill-answer-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.fill-input-wrap {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
}

.fill-input {
  width: 100%;
  height: 48px;
  padding: 10px 44px 10px 14px;
  border: 1px solid #cfc6b6;
  border-radius: 10px;
  background: #fffefa;
  color: var(--ink);
  font-family: var(--serif);
  font-size: 17px;
  outline: none;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.fill-input:focus {
  border-color: #6e9b92;
  box-shadow: 0 0 0 3px rgba(23, 100, 92, 0.1);
}

.fill-input:disabled {
  color: var(--ink);
  opacity: 1;
  -webkit-text-fill-color: var(--ink);
}

.fill-input-wrap > svg {
  position: absolute;
  right: 13px;
}

.fill-input-wrap.correct .fill-input {
  border-color: #6da78d;
  background: var(--ok-soft);
}

.fill-input-wrap.correct > svg {
  color: var(--ok);
}

.fill-input-wrap.wrong .fill-input {
  border-color: #d79487;
  background: var(--danger-soft);
}

.fill-input-wrap.wrong > svg {
  color: var(--danger);
}

.symbol-toggle {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 48px;
  padding: 0 12px;
  border: 1px solid #b9cec4;
  border-radius: 10px;
  background: #f1f8f4;
  color: #245b48;
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.16s ease, border-color 0.16s ease;
}

.symbol-toggle:hover:not(:disabled),
.symbol-toggle.active {
  border-color: #4f8c78;
  background: #dcefe5;
}

.symbol-toggle:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.symbol-palette {
  margin-top: 8px;
  padding: 10px 11px 11px;
  border: 1px solid #cdded4;
  border-radius: 11px;
  background: #f8fcf9;
}

.symbol-palette-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 9px;
  margin-bottom: 7px;
}

.symbol-palette-head strong {
  color: #275744;
  font-size: 12px;
}

.symbol-palette-head span {
  color: #718477;
  font-size: 10px;
  line-height: 1.6;
}

.symbol-group-label {
  margin: 4px 0 4px;
  color: #60766a;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.03em;
}

.symbol-grid {
  display: grid;
  gap: 4px;
}

.greek-grid {
  grid-template-columns: repeat(8, minmax(0, 1fr));
}

.operator-grid {
  grid-template-columns: repeat(12, minmax(0, 1fr));
}

.symbol-key {
  min-width: 0;
  min-height: 28px;
  padding: 3px 2px;
  border: 1px solid #cdded4;
  border-radius: 6px;
  background: #fff;
  color: #234d3d;
  font-family: 'Cambria Math', 'Times New Roman', var(--serif);
  font-size: 13px;
  line-height: 1.15;
  cursor: pointer;
}

.symbol-key:hover,
.symbol-key:focus-visible {
  border-color: #4f8c78;
  background: #e4f3eb;
  outline: none;
}

.greek-key {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
}

.greek-key b {
  font-size: 15px;
  font-weight: 600;
}

.greek-key small {
  max-width: 100%;
  overflow: hidden;
  color: #74877b;
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 8px;
  line-height: 1.1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 1180px) {
  .operator-grid {
    grid-template-columns: repeat(8, minmax(0, 1fr));
  }
}

.fill-tip {
  margin: 5px 0 0;
  color: var(--muted);
  font-size: 11px;
}

.result-strip {
  display: flex;
  align-items: center;
  gap: 11px;
  margin: 18px 30px 25px 36px;
  padding: 11px 14px;
  border: 1px solid #bfdccb;
  border-radius: 11px;
  background: var(--ok-soft);
  color: #17543f;
}

.result-strip.result-wrong {
  border-color: #e6bfb6;
  background: var(--danger-soft);
  color: #7e2d22;
}

.result-icon {
  display: inline-flex;
  flex: 0 0 auto;
}

.result-copy {
  min-width: 0;
  flex: 1;
}

.result-copy strong {
  display: block;
  font-size: 13.5px;
  line-height: 1.4;
}

.result-copy p {
  margin: 2px 0 0;
  font-size: 12px;
  line-height: 1.75;
}

.result-answer {
  font-weight: 700;
}

.inline-result-answer {
  display: inline !important;
  white-space: normal !important;
}

.inline-result-answer :deep(.math-content) {
  display: inline;
}

.result-note {
  flex: 0 0 auto;
  padding: 3px 6px;
  border: 1px solid currentColor;
  border-radius: 5px;
  font-size: 9px;
  opacity: 0.6;
  white-space: nowrap;
}

.question-footer {
  display: flex;
  min-height: 60px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex: 0 0 auto;
  padding: 10px clamp(16px, 2.3vw, 30px);
  border-top: 1px solid rgba(214, 205, 188, 0.85);
  background: rgba(250, 247, 240, 0.88);
  backdrop-filter: blur(8px);
}

.nav-prev,
.nav-next {
  min-width: 92px;
  min-height: 38px;
  border-color: #dcd4c6;
  background: #fffdf8;
}

.footer-center {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
}

.submit-btn {
  min-width: 134px;
  min-height: 40px;
  font-size: 13.5px;
}

.submit-btn.submitted-btn {
  border-color: #d4d5cc;
  background: #efeee7;
  color: #777a70;
  box-shadow: none;
  opacity: 1;
}

.sheet-link {
  display: inline-flex;
  height: 36px;
  align-items: center;
  gap: 4px;
  padding: 0 9px;
  border-radius: 8px;
  color: var(--ink-soft);
  font-size: 11.5px;
  transition: background 0.15s ease, color 0.15s ease;
}

.sheet-link:hover {
  background: #ede7db;
  color: var(--teal-dark);
}

@media (max-width: 1260px) {
  .question-head {
    padding-left: 29px;
    padding-right: 22px;
  }
  .stem-block,
  .options,
  .fill-block,
  .boolean-options {
    padding-left: 29px;
    padding-right: 22px;
  }
  .material-block,
  .result-strip {
    margin-left: 29px;
    margin-right: 22px;
  }
  .mark-button span {
    display: none;
  }
}
</style>
