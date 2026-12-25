<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  CircleAlert,
  CircleCheck,
  CircleX,
  Crosshair,
  FileText,
  Layers,
  Lightbulb,
  ListChecks,
  LoaderCircle,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target
} from 'lucide-vue-next'
import {
  COPYRIGHT_STATUS_LABEL,
  SOURCE_TYPE_LABEL
} from '@shared/catalog'
import { formatAnswer } from '@shared/grading'
import type { AiExplanationRecord, AttemptItemRecord, QuestionRecord } from '@shared/types'
import MathContent from './MathContent.vue'
import OptionAnalysisPanel from './OptionAnalysisPanel.vue'
import { friendlyError } from '@/lib/format'
import { buildRuleVariants, type RuleVariant } from '@/lib/variantRules'

const props = defineProps<{
  question: QuestionRecord
  item: AttemptItemRecord
  index: number
  total: number
}>()

const locked = computed(() => props.item.submittedAt !== null)
const isCorrect = computed(() => props.item.isCorrect === true)
const userAnswerText = computed(() => formatAnswer(props.question.type, props.item.answer, props.question.options))
const standardAnswerText = computed(() => formatAnswer(props.question.type, props.question.answer, props.question.options))
const resultClass = computed(() => (isCorrect.value ? 'is-correct' : 'is-wrong'))

const aiExplanation = ref<AiExplanationRecord | null>(null)
const aiLoading = ref(false)
const aiError = ref('')
let aiLoadToken = 0
const ruleVariants = ref<RuleVariant[]>([])
const revealedVariants = ref<number[]>([])

function generateRuleVariants(): void {
  ruleVariants.value = buildRuleVariants(props.question)
  revealedVariants.value = []
}

function revealVariant(index: number): void {
  if (!revealedVariants.value.includes(index)) revealedVariants.value = [...revealedVariants.value, index]
}

async function loadAiExplanation(): Promise<void> {
  const token = ++aiLoadToken
  aiExplanation.value = null
  aiError.value = ''
  if (!locked.value || isCorrect.value) return
  try {
    const existing = await window.studyApi.getAiExplanation(props.item.id)
    if (token === aiLoadToken) aiExplanation.value = existing
  } catch {
    // A missing cached explanation is not an error; the user can generate it on demand.
  }
}

async function explainWithAi(): Promise<void> {
  if (aiLoading.value) return
  aiLoading.value = true
  aiError.value = ''
  try {
    aiExplanation.value = await window.studyApi.explainWrongAnswer(props.item.id)
  } catch (error) {
    aiError.value = friendlyError(error)
  } finally {
    aiLoading.value = false
  }
}

watch(
  () => [props.item.id, props.item.submittedAt, props.item.isCorrect] as const,
  () => {
    void loadAiExplanation()
    ruleVariants.value = []
    revealedVariants.value = []
  },
  { immediate: true }
)
</script>

<template>
  <div class="analysis-panel">
    <div v-if="!locked" class="analysis-locked-state">
      <div class="empty-illustration" aria-hidden="true">
        <div class="illus-paper">
          <span />
          <span />
          <span class="short" />
          <div class="illus-check"><CircleCheck :size="25" /></div>
        </div>
      </div>
      <p class="eyebrow">ANALYSIS · 解析</p>
      <h2>提交后，打开标准解析</h2>
      <p class="empty-copy">
        提交本题后，这里会切换到“我的作答—标准步骤—错误定位—修改方法—同类变式”。
        同时，右侧画板的原始过程将被锁定，避免提交后改动。
      </p>
      <div class="preview-list">
        <span><ListChecks :size="15" /> 标准步骤</span>
        <span><Crosshair :size="15" /> 错因标签</span>
        <span><Lightbulb :size="15" /> 修改方法</span>
      </div>
      <p class="phase-note">第一版提供标准步骤、错因标签与订正建议；逐步骤对比、变式推送为第二版。</p>
    </div>

    <template v-else>
      <div class="analysis-hero" :class="resultClass">
        <div class="hero-icon">
          <CircleCheck v-if="isCorrect" :size="29" />
          <CircleX v-else :size="29" />
        </div>
        <div class="hero-copy">
          <span class="eyebrow">JUDGEMENT · 第 {{ index + 1 }} / {{ total }} 题</span>
          <h2>{{ isCorrect ? '回答正确' : '回答错误' }}</h2>
          <p>{{ isCorrect ? '作答与标准答案一致，自动判分通过。' : '已自动记录到错题本，并按错因标签归档。' }}</p>
        </div>
        <span class="hero-lock"><Lock :size="12" /> 过程已锁定</span>
      </div>

      <section class="analysis-section">
        <header class="section-heading">
          <span class="section-index">01</span>
          <div>
            <p class="section-kicker">MY RESPONSE</p>
            <h3>我的作答</h3>
          </div>
        </header>
        <div class="answer-compare">
          <div class="answer-box" :class="isCorrect ? 'answer-ok' : 'answer-bad'">
            <span class="answer-label">你的答案</span>
            <div class="answer-value">
              <MathContent :text="userAnswerText" />
            </div>
          </div>
          <div class="answer-box answer-key">
            <span class="answer-label">标准答案</span>
            <div class="answer-value">
              <MathContent :text="standardAnswerText" />
            </div>
          </div>
        </div>
        <p class="inline-note">
          原过程已锁定在“画板”页，可随时回看与导出。第一版按最终答案自动判分，不进行逐行步骤对比；步骤级诊断见第二版设计。
        </p>
      </section>

      <OptionAnalysisPanel
        v-if="question.type === 'single_choice' || question.type === 'multiple_choice'"
        :question="question"
      />

      <section v-if="locked && !isCorrect" class="analysis-section ai-coach-section">
        <header class="section-heading">
          <span class="section-index ai-index">AI</span>
          <div>
            <p class="section-kicker">AI COACH · WHY &amp; HOW</p>
            <h3>AI 错题精讲</h3>
          </div>
          <span class="phase-tag ai-phase">需自备接口 · 人工核对</span>
        </header>

        <template v-if="aiExplanation">
          <div class="ai-coach-meta">
            <span><Sparkles :size="12" /> {{ aiExplanation.provider }} · {{ aiExplanation.model }}</span>
            <span>已保存到本地，仅本次作答可见</span>
          </div>
          <div class="ai-coach-block ai-why">
            <h4>为什么这么做</h4>
            <MathContent :text="aiExplanation.content.why" />
          </div>
          <div class="ai-coach-block ai-how">
            <h4>怎么做</h4>
            <MathContent :text="aiExplanation.content.how" />
            <ol class="ai-step-list">
              <li v-for="(step, stepIndex) in aiExplanation.content.steps" :key="stepIndex">
                <MathContent :text="step" />
              </li>
            </ol>
          </div>
          <div class="ai-coach-grid">
            <div class="ai-coach-block ai-mistake">
              <h4>你错在哪</h4>
              <MathContent :text="aiExplanation.content.mistake" />
            </div>
            <div class="ai-coach-block ai-fix">
              <h4>怎么改</h4>
              <MathContent :text="aiExplanation.content.fix" />
            </div>
          </div>
          <div v-if="aiExplanation.content.diagnosisSteps?.length" class="ai-diagnosis">
            <h4>逐步骤错因诊断 <small>AI 根据最终错误答案推断，未看到的步骤标“不确定”</small></h4>
            <ol>
              <li v-for="(entry, entryIndex) in aiExplanation.content.diagnosisSteps" :key="entryIndex" :class="`diag-${entry.status}`">
                <span class="diag-index">{{ String(entryIndex + 1).padStart(2, '0') }}</span>
                <div><strong>{{ entry.status === 'correct' ? '这一步可能正确' : entry.status === 'wrong' ? '这一步可能出错' : '这一步不确定' }} · {{ entry.step }}</strong><p><MathContent :text="entry.note" /></p></div>
              </li>
            </ol>
          </div>
          <p class="ai-coach-warning">
            <CircleAlert :size="13" />
            AI 生成内容仅供启发，可能出错；请与标准步骤、自己的验算或老师核对。若无法确认，以标准解析为准。
          </p>
        </template>

        <template v-else>
          <div class="ai-coach-empty">
            <div class="ai-coach-icon">
              <LoaderCircle v-if="aiLoading" :size="21" class="spin" />
              <Sparkles v-else :size="21" />
            </div>
            <div>
              <strong>{{ aiLoading ? 'AI 正在针对你的错误作答写讲解…' : '让 AI 讲清这道错题：为什么这么做、怎么做' }}</strong>
              <p v-if="!aiLoading">
                AI 会结合题干、标准步骤和你的错误答案，生成“为什么这么做 / 怎么做 / 你错在哪 / 怎么改”。
                只发送本题数据；需先在设置中配置 OpenAI 兼容接口。
              </p>
              <p v-else>正在请求模型并校验返回内容，最长约 90 秒；生成后会缓存到本地。</p>
            </div>
            <button v-if="!aiLoading" type="button" class="btn btn-sm ai-explain-btn" @click="explainWithAi">
              <Sparkles :size="14" />
              生成 AI 精讲
            </button>
          </div>
          <p v-if="aiError" class="ai-coach-error">
            <CircleAlert :size="14" />
            <span>{{ aiError }}</span>
            <button type="button" @click="explainWithAi"><RefreshCw :size="12" /> 重试</button>
          </p>
        </template>
      </section>

      <section class="analysis-section">
        <header class="section-heading">
          <span class="section-index">03</span>
          <div>
            <p class="section-kicker">STANDARD SOLUTION</p>
            <h3>标准步骤</h3>
          </div>
        </header>
        <ol class="steps-list">
          <li v-for="(step, stepIndex) in question.explanationSteps" :key="stepIndex" class="step-item">
            <span class="step-number">{{ stepIndex + 1 }}</span>
            <div class="step-content">
              <h4>{{ step.title }}</h4>
              <MathContent :text="step.content" />
            </div>
          </li>
        </ol>
      </section>

      <section class="analysis-section">
        <header class="section-heading">
          <span class="section-index">04</span>
          <div>
            <p class="section-kicker">ERROR LOCALIZATION</p>
            <h3>错误定位</h3>
          </div>
          <span class="phase-tag">按结果定位 · v1</span>
        </header>
        <p class="section-lead">
          <template v-if="isCorrect">本题作答正确，无需纠错；仍建议对照下面的高频错因做一次复核。</template>
          <template v-else>你的答案与标准答案不一致。已按结果定位到本题及关联错因；若配置了 AI 接口，可在下方生成“逐步骤错因诊断”（基于错误答案推断，无法判断的步骤会标为不确定）。</template>
        </p>
        <div class="tag-cloud">
          <span v-for="tag in question.errorTags" :key="tag" class="cause-tag">
            <Target :size="12" />
            {{ tag }}
          </span>
        </div>
        <div class="mistake-box">
          <div class="mistake-title">
            <Crosshair :size="15" />
            本题高频错误
          </div>
          <ul>
            <li v-for="(mistake, mistakeIndex) in question.commonMistakes" :key="mistakeIndex">
              <MathContent :text="mistake" />
            </li>
          </ul>
        </div>
      </section>

      <section class="analysis-section">
        <header class="section-heading">
          <span class="section-index">05</span>
          <div>
            <p class="section-kicker">HOW TO FIX IT</p>
            <h3>修改方法</h3>
          </div>
        </header>
        <div class="advice-card">
          <Lightbulb :size="18" />
          <div>
            <MathContent :text="question.correctionAdvice || '请对照标准步骤重算一遍，并用自己的话写出每一步的依据。'" />
          </div>
        </div>
        <p class="inline-note">订正后先独立重做，不直接照抄答案；下面的规则变式可用来检查是否真正掌握同类方法。</p>
      </section>

      <section class="analysis-section">
        <header class="section-heading">
          <span class="section-index">06</span>
          <div>
            <p class="section-kicker">TRANSFER PRACTICE</p>
            <h3>规则变式</h3>
          </div>
          <span class="phase-tag">数学 · 参数化规则</span>
        </header>
        <template v-if="question.subject === 'math'">
          <div v-if="ruleVariants.length === 0" class="variants-placeholder">
            <div class="variants-icon"><Sparkles :size="22" /></div>
            <div>
              <strong>按本章节的公式规则，现算 3 道变式</strong>
              <p>覆盖高数（一）的七模块；参数随机、答案由规则现场计算，不写入正式题库、不冒充已审核题。生成后先自己作答，再点“查看变式答案”。</p>
            </div>
            <button class="btn btn-sm" type="button" @click="generateRuleVariants">生成规则变式</button>
          </div>
          <div v-else class="rule-variant-list">
            <article v-for="(variant, variantIndex) in ruleVariants" :key="variant.id" class="rule-variant-card">
              <header><span>变式 {{ variantIndex + 1 }}</span><small>{{ variant.knowledgePoint }}</small></header>
              <MathContent :text="variant.stem" />
              <ul class="variant-options">
                <li v-for="option in variant.options" :key="option.key"><b>{{ option.key }}.</b> <MathContent :text="option.text" /></li>
              </ul>
              <div class="variant-reveal-row">
                <span class="variant-answer">{{ revealedVariants.includes(variantIndex) ? `答案：${variant.answer}` : '答案已隐藏，请先独立完成' }}</span>
                <button type="button" class="btn btn-sm" @click="revealVariant(variantIndex)">{{ revealedVariants.includes(variantIndex) ? '已显示' : '查看变式答案' }}</button>
              </div>
              <ol v-if="revealedVariants.includes(variantIndex)" class="variant-steps">
                <li v-for="(step, stepIndex) in variant.explanationSteps" :key="stepIndex"><MathContent :text="step" /></li>
              </ol>
            </article>
            <button class="btn btn-sm" type="button" @click="generateRuleVariants"><Sparkles :size="14" /> 换一组</button>
          </div>
        </template>
        <div v-else class="variants-placeholder">
          <div class="variants-icon">
            <Sparkles :size="22" />
          </div>
          <div>
            <strong>规则变式当前覆盖山东高数（一）七个模块</strong>
            <p>其他科目没有安全的确定性自动判分模板；可到“AI 出题”生成初稿（必须人工审核后入库）。这里不把未经审核的自动生成题塞进你的练习。</p>
          </div>
          <span class="lock-chip"><Lock :size="12" /> 数学规则引擎</span>
        </div>
      </section>

      <details class="source-details">
        <summary>
          <ShieldCheck :size="15" />
          来源、版权与审核记录
        </summary>
        <dl>
          <div>
            <dt>版本</dt>
            <dd>v{{ question.version }} · 题号 {{ question.id }}</dd>
          </div>
          <div>
            <dt>来源</dt>
            <dd>{{ SOURCE_TYPE_LABEL[question.source.type] }} · {{ question.source.title }}</dd>
          </div>
          <div v-if="question.source.locator">
            <dt>定位</dt>
            <dd>{{ question.source.locator }}</dd>
          </div>
          <div>
            <dt>版权</dt>
            <dd>{{ COPYRIGHT_STATUS_LABEL[question.copyright.status] }} · {{ question.copyright.license }}</dd>
          </div>
          <div>
            <dt>审核</dt>
            <dd>{{ question.review.note }}</dd>
          </div>
          <div v-if="question.copyright.attribution">
            <dt>署名</dt>
            <dd>{{ question.copyright.attribution }}</dd>
          </div>
        </dl>
        <p v-if="question.source.url" class="source-url">
          <FileText :size="12" />
          {{ question.source.url }}
        </p>
      </details>
    </template>
  </div>
</template>

<style scoped>
.analysis-panel {
  height: 100%;
  overflow-y: auto;
  padding: 20px 20px 38px;
  background:
    radial-gradient(circle at 100% 0%, rgba(226, 196, 146, 0.17), transparent 28%),
    linear-gradient(180deg, #fbf8f1 0%, #f7f2e8 100%);
}

.analysis-locked-state {
  display: flex;
  min-height: 100%;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  padding: 28px 22px 60px;
  text-align: center;
}

.empty-illustration {
  position: relative;
  width: 112px;
  height: 102px;
  margin-bottom: 20px;
}

.empty-illustration::before {
  position: absolute;
  inset: 8px 0 0 0;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(215, 193, 157, 0.38), transparent 66%);
  content: "";
}

.illus-paper {
  position: absolute;
  top: 7px;
  left: 22px;
  width: 67px;
  height: 82px;
  padding: 22px 12px 0;
  border: 1px solid #d6ccba;
  border-radius: 8px;
  background: #fffdf7;
  box-shadow: 8px 8px 0 rgba(23, 100, 92, 0.08), 0 8px 24px rgba(64, 50, 31, 0.08);
  transform: rotate(-4deg);
}

.illus-paper > span {
  display: block;
  height: 4px;
  margin-bottom: 8px;
  border-radius: 2px;
  background: #e3dacb;
}

.illus-paper > span.short {
  width: 64%;
}

.illus-check {
  position: absolute;
  right: -21px;
  bottom: -3px;
  display: flex;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  border: 3px solid #fbf8f1;
  border-radius: 50%;
  background: var(--teal);
  color: #fff6dd;
  box-shadow: 0 5px 13px rgba(23, 100, 92, 0.23);
}

.analysis-locked-state .eyebrow,
.analysis-hero .eyebrow {
  margin: 0;
  color: var(--teal);
  font-family: var(--mono);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.13em;
}

.analysis-locked-state h2 {
  margin: 7px 0 7px;
  font-family: var(--serif);
  font-size: 22px;
  line-height: 1.4;
}

.empty-copy {
  max-width: 390px;
  margin: 0;
  color: var(--ink-soft);
  font-size: 12.5px;
  line-height: 1.95;
}

.preview-list {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 7px;
  margin-top: 19px;
}

.preview-list span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 9px;
  border: 1px solid #dfd7ca;
  border-radius: 99px;
  background: rgba(255, 253, 247, 0.7);
  color: var(--ink-soft);
  font-size: 11px;
}

.phase-note {
  max-width: 400px;
  margin: 23px 0 0;
  padding-top: 14px;
  border-top: 1px dashed #d9d0c2;
  color: #8d8678;
  font-size: 10.5px;
  line-height: 1.8;
}

.analysis-hero {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 21px;
  padding: 14px 14px;
  border: 1px solid #b9d6c5;
  border-radius: 14px;
  background: linear-gradient(105deg, #e6f3eb, #f3f8f4);
}

.analysis-hero.is-wrong {
  border-color: #e5c1b8;
  background: linear-gradient(105deg, #faeae4, #fcf2ee);
}

.hero-icon {
  display: inline-flex;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 12px;
  background: var(--ok);
  color: #fffdf5;
  box-shadow: 0 5px 14px rgba(31, 117, 86, 0.22);
}

.is-wrong .hero-icon {
  background: var(--danger);
  box-shadow: 0 5px 14px rgba(184, 76, 60, 0.2);
}

.hero-copy {
  min-width: 0;
  flex: 1;
}

.hero-copy h2 {
  margin: 2px 0 2px;
  color: #195a42;
  font-family: var(--serif);
  font-size: 21px;
  line-height: 1.3;
}

.is-wrong .hero-copy h2 {
  color: #863125;
}

.hero-copy p {
  margin: 0;
  color: var(--ink-soft);
  font-size: 11.5px;
  line-height: 1.6;
}

.hero-lock {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  align-self: flex-start;
  flex: 0 0 auto;
  padding: 3px 6px;
  border: 1px solid rgba(62, 80, 74, 0.22);
  border-radius: 5px;
  color: var(--ink-soft);
  font-size: 9px;
  white-space: nowrap;
}

.analysis-section {
  margin-bottom: 21px;
  padding: 17px 17px 18px;
  border: 1px solid #e5ded2;
  border-radius: 14px;
  background: rgba(255, 254, 250, 0.84);
  box-shadow: 0 3px 16px rgba(43, 41, 32, 0.03);
}

.section-heading {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  margin-bottom: 12px;
}

.section-index {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 8px 8px 8px 2px;
  background: var(--teal);
  color: #fff8e7;
  font-family: var(--mono);
  font-size: 10px;
  font-weight: 700;
}

.section-kicker {
  margin: 0;
  color: #8b856f;
  font-family: var(--mono);
  font-size: 8.5px;
  font-weight: 600;
  letter-spacing: 0.12em;
}

.section-heading h3 {
  margin: 1px 0 0;
  font-family: var(--serif);
  font-size: 18px;
  line-height: 1.35;
  letter-spacing: 0.025em;
}

.phase-tag {
  margin-left: auto;
  align-self: center;
  flex: 0 0 auto;
  padding: 2px 7px;
  border: 1px solid #ddd0b8;
  border-radius: 99px;
  color: #8d704b;
  font-size: 9px;
  white-space: nowrap;
}

.answer-compare {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.answer-box {
  min-width: 0;
  padding: 10px 11px;
  border: 1px solid #dcd6c9;
  border-radius: 9px;
  background: #fbf8f2;
}

.answer-box.answer-ok {
  border-color: #b7d5c3;
  background: #edf6f0;
}

.answer-box.answer-bad {
  border-color: #e5bdb5;
  background: #fbede8;
}

.answer-box.answer-key {
  border-color: #bdd6d1;
  background: #eff7f5;
}

.answer-label {
  display: block;
  margin-bottom: 4px;
  color: var(--muted);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.answer-value {
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.7;
}

.answer-value :deep(.math-content) {
  line-height: 1.7;
}

.inline-note,
.section-lead {
  margin: 10px 0 0;
  color: var(--ink-soft);
  font-size: 11.5px;
  line-height: 1.85;
}

.steps-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.step-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.step-number {
  display: inline-flex;
  width: 22px;
  height: 22px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  margin-top: 2px;
  border: 1px solid #d4ccbd;
  border-radius: 50%;
  background: #faf7f0;
  color: var(--teal-dark);
  font-family: Georgia, serif;
  font-size: 11px;
  font-weight: 700;
}

.step-content {
  min-width: 0;
  flex: 1;
}

.step-content h4 {
  margin: 0 0 2px;
  color: #293a36;
  font-size: 12.5px;
  font-weight: 700;
  line-height: 1.5;
}

.step-content :deep(.math-content) {
  color: #44504c;
  font-size: 12.5px;
  line-height: 1.9;
}

.tag-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}

.cause-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border: 1px solid #e1c9b2;
  border-radius: 99px;
  background: #fbf1e4;
  color: #81572c;
  font-size: 10.5px;
  font-weight: 600;
}

.mistake-box {
  margin-top: 13px;
  padding: 11px 12px 11px 13px;
  border-left: 3px solid #c9915a;
  border-radius: 3px 9px 9px 3px;
  background: #faf4e9;
}

.mistake-title {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 5px;
  color: #805d35;
  font-size: 11px;
  font-weight: 700;
}

.mistake-box ul {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 0;
  padding: 0 0 0 16px;
}

.mistake-box li {
  color: #5a5142;
  font-size: 11.5px;
  line-height: 1.8;
}

.mistake-box li::marker {
  color: #bc8b56;
}

.mistake-box :deep(.math-content) {
  line-height: 1.8;
}

.advice-card {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 12px 12px;
  border: 1px solid #c7ddd7;
  border-radius: 10px;
  background: #eef7f4;
  color: #23433d;
}

.advice-card > svg {
  flex: 0 0 auto;
  margin-top: 3px;
  color: #ad7a35;
}

.advice-card :deep(.math-content) {
  font-size: 12.5px;
  line-height: 1.9;
}

.variants-placeholder {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 11px 12px;
  border: 1px dashed #d3c7b3;
  border-radius: 11px;
  background: #faf6ed;
}

.variants-icon {
  display: inline-flex;
  width: 34px;
  height: 34px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 9px;
  background: #eee3cf;
  color: #a27a45;
}

.variants-placeholder > div:nth-child(2) {
  min-width: 0;
  flex: 1;
}

.variants-placeholder strong {
  display: block;
  color: #4e463a;
  font-size: 12px;
  line-height: 1.55;
}

.variants-placeholder p {
  margin: 3px 0 0;
  color: #817667;
  font-size: 11px;
  line-height: 1.8;
}

.lock-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: 0 0 auto;
  padding: 3px 6px;
  border-radius: 5px;
  background: #e9e0d1;
  color: #80735e;
  font-size: 9px;
  white-space: nowrap;
}

.source-details {
  margin-top: 2px;
  padding: 11px 13px;
  border: 1px solid #e3dccf;
  border-radius: 11px;
  background: rgba(250, 247, 240, 0.7);
  color: var(--ink-soft);
  font-size: 11px;
}

.source-details summary {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--ink-soft);
  font-weight: 600;
  cursor: pointer;
  list-style: none;
  user-select: none;
}

.source-details summary::-webkit-details-marker {
  display: none;
}

.source-details dl {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 12px 0 0;
}

.source-details dl > div {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  gap: 6px;
}

.source-details dt {
  color: var(--muted);
}

.source-details dd {
  margin: 0;
  overflow-wrap: anywhere;
  line-height: 1.7;
}

.source-url {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  margin: 10px 0 0;
  padding-top: 9px;
  border-top: 1px dashed #dcd3c3;
  color: #8b7a60;
  font-family: var(--mono);
  font-size: 9.5px;
  overflow-wrap: anywhere;
}

.source-url svg {
  flex: 0 0 auto;
  margin-top: 2px;
}

.ai-coach-section {
  border-color: #d9cdea;
  background: linear-gradient(180deg, #fefcff 0%, #fbf8ff 100%);
}

.ai-index {
  background: #6e52a6 !important;
  font-family: var(--mono);
  font-size: 9px !important;
}

.ai-phase {
  border-color: #d7c9ea !important;
  color: #6e5892 !important;
}

.ai-coach-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 5px;
  margin-bottom: 10px;
  color: #8a7a9f;
  font-size: 9.5px;
}

.ai-coach-meta span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.ai-coach-block {
  padding: 10px 11px;
  border: 1px solid #e2d8ef;
  border-radius: 9px;
  background: rgba(255, 254, 250, 0.85);
  color: #414a45;
}

.ai-coach-block h4 {
  margin: 0 0 4px;
  color: #5a4386;
  font-size: 11.5px;
  font-weight: 700;
}

.ai-coach-block :deep(.math-content) {
  font-size: 12.5px;
  line-height: 1.9;
}

.ai-coach-block.ai-why {
  border-left: 3px solid #8c72be;
  margin-bottom: 8px;
}

.ai-coach-block.ai-how {
  border-left: 3px solid #639b8e;
  margin-bottom: 8px;
}

.ai-step-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin: 8px 0 0;
  padding-left: 20px;
}

.ai-step-list li {
  color: #47554e;
  font-size: 12px;
  line-height: 1.8;
}

.ai-step-list li::marker {
  color: #6e52a6;
  font-weight: 700;
}

.ai-coach-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.ai-coach-block.ai-mistake {
  border-left: 3px solid #c8846b;
  background: #fdf7f1;
}

.ai-coach-block.ai-mistake h4 {
  color: #8e4d3b;
}

.ai-coach-block.ai-fix {
  border-left: 3px solid #c5a05e;
  background: #fcf9f0;
}

.ai-coach-block.ai-fix h4 {
  color: #7b5e30;
}

.rule-variant-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.rule-variant-list > .btn {
  align-self: flex-start;
}

.rule-variant-card {
  padding: 10px 11px;
  border: 1px solid #e0d5c1;
  border-radius: 9px;
  background: #fffdf7;
  color: #3b4b43;
}

.rule-variant-card > header {
  display: flex;
  align-items: baseline;
  gap: 7px;
  margin-bottom: 4px;
}

.rule-variant-card > header span {
  color: #806746;
  font-family: var(--mono);
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: .08em;
}

.rule-variant-card > header small {
  color: #a09079;
  font-size: 9px;
}

.rule-variant-card :deep(.math-content) {
  font-size: 12px;
  line-height: 1.85;
}

.variant-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 3px 10px;
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
  color: #5e655b;
}

.variant-options li {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  font-size: 11px;
}

.variant-options b {
  color: #8c7048;
}

.variant-reveal-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 7px;
  padding-top: 6px;
  border-top: 1px dashed #e5dac8;
}

.variant-answer {
  color: #8d7d66;
  font-size: 9.5px;
}

.variant-steps {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: 6px 0 0;
  padding: 7px 8px 7px 24px;
  border-radius: 7px;
  background: #f7f2e7;
  color: #665e51;
  font-size: 10px;
  line-height: 1.75;
}

.ai-diagnosis {
  margin-top: 9px;
  padding: 10px 11px;
  border: 1px solid #e3d4bd;
  border-radius: 9px;
  background: #fdfaf2;
}

.ai-diagnosis h4 {
  margin: 0 0 6px;
  color: #6d5634;
  font-size: 11.5px;
}

.ai-diagnosis h4 small {
  margin-left: 5px;
  color: #a18e70;
  font-size: 9px;
  font-weight: 400;
}

.ai-diagnosis ol {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ai-diagnosis li {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 6px 7px;
  border-radius: 6px;
  background: #f7f1e4;
}

.diag-index {
  color: #a49376;
  font-family: var(--mono);
  font-size: 9px;
  padding-top: 2px;
}

.ai-diagnosis strong {
  color: #5c5344;
  font-size: 10.5px;
  line-height: 1.6;
}

.ai-diagnosis p {
  margin: 2px 0 0;
  color: #807564;
  font-size: 10px;
  line-height: 1.65;
}

.ai-diagnosis .diag-wrong {
  background: #fbede7;
}

.ai-diagnosis .diag-wrong strong {
  color: #8d4332;
}

.ai-diagnosis .diag-unclear {
  background: #f4f1ea;
}

.ai-coach-warning {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  margin: 9px 0 0;
  color: #928a7e;
  font-size: 10px;
  line-height: 1.65;
}

.ai-coach-warning svg {
  flex: 0 0 auto;
  margin-top: 2px;
  color: #ad8e63;
}

.ai-coach-empty {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.ai-coach-icon {
  display: inline-flex;
  width: 36px;
  height: 36px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 10px 10px 10px 3px;
  background: #eae2f6;
  color: #6e52a6;
}

.ai-coach-empty > div:nth-child(2) {
  min-width: 0;
  flex: 1;
}

.ai-coach-empty strong {
  display: block;
  color: #463c59;
  font-size: 11.5px;
  line-height: 1.6;
}

.ai-coach-empty p {
  margin: 4px 0 0;
  color: #82798e;
  font-size: 10.5px;
  line-height: 1.8;
}

.ai-explain-btn {
  flex: 0 0 auto;
  border-color: #cdbde3;
  background: #f3ecfc;
  color: #5c438b;
}

.ai-explain-btn:hover:not(:disabled) {
  border-color: #aa8fce;
  background: #eee4fb;
}

.ai-coach-error {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  margin: 10px 0 0;
  padding: 8px 9px;
  border: 1px solid #e7c0b6;
  border-radius: 8px;
  background: #fbece7;
  color: #84372b;
  font-size: 10.5px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.ai-coach-error > span {
  flex: 1;
}

.ai-coach-error svg {
  flex: 0 0 auto;
  margin-top: 2px;
}

.ai-coach-error button {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: 0 0 auto;
  padding: 2px 6px;
  border: 1px solid currentColor;
  border-radius: 5px;
  font-size: 9.5px;
  white-space: nowrap;
}

@media (max-width: 1300px) {
  .analysis-panel {
    padding-left: 14px;
    padding-right: 14px;
  }
  .analysis-section {
    padding-left: 13px;
    padding-right: 13px;
  }
}
</style>
