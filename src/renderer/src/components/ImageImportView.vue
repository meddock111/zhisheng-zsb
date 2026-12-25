<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue'
import { BookOpen, CheckCircle2, CircleAlert, ClipboardPaste, FileText, ImagePlus, Lightbulb, LoaderCircle, RotateCcw, Save, ShieldCheck, Sparkles, Trash2, Upload } from 'lucide-vue-next'
import type { AppOverview, QuestionCreateInput, StudyImageAnalysis } from '@shared/types'
import rawTipChapters from '../../../../data/study-tip-chapters.json'
import MathContent from './MathContent.vue'
import { fileToDataUrl, normalizeImageDataUrl } from '@/lib/imageTools'
import { friendlyError } from '@/lib/format'

const props = defineProps<{ overview: AppOverview | null }>()
const emit = defineEmits<{
  changed: []
  toast: [payload: { type: 'info' | 'success' | 'warning' | 'error'; message: string }]
}>()

const fileInput = ref<HTMLInputElement | null>(null)
const imageDataUrl = ref('')
const imageName = ref('')
const imageSize = ref<{ width: number; height: number } | null>(null)
const hint = ref('')
const dragOver = ref(false)
const preparing = ref(false)
const analyzing = ref(false)
const error = ref('')
const analysis = ref<StudyImageAnalysis | null>(null)
const saving = ref(false)
const saveError = ref('')
const saved = ref<{ kind: string; id: string; title: string; detail: string } | null>(null)

const problemImage = computed(() => imageDataUrl.value.length > 0)
const isBusy = computed(() => preparing.value || analyzing.value || saving.value)

function kindLabel(kind: StudyImageAnalysis['kind']): string {
  return { question: '题目', answer: '答案 / 解析', tip: '技巧', unknown: '未识别' }[kind] || kind
}

function kindClass(kind: StudyImageAnalysis['kind']): string {
  return `kind-${kind}`
}

function friendlyKind(type: string): string {
  return { single_choice: '单选题', multiple_choice: '多选题', true_false: '判断题', fill_blank: '填空题' }[type] || type
}

function answerText(answer: unknown): string {
  if (Array.isArray(answer)) return answer.join('、')
  if (typeof answer === 'boolean') return answer ? '正确' : '错误'
  return String(answer ?? '')
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

function resetForNewImage(): void {
  analysis.value = null
  saved.value = null
  error.value = ''
  saveError.value = ''
}

async function prepareFile(file: File, sourceLabel: string): Promise<void> {
  preparing.value = true
  error.value = ''
  analysis.value = null
  saved.value = null
  try {
    if (!file.type.startsWith('image/')) throw new Error('仅支持 PNG、JPG、WebP 图片')
    if (file.size > 25 * 1024 * 1024) throw new Error('图片超过 25MB，请压缩后再上传')
    const raw = await fileToDataUrl(file)
    let normalized = await normalizeImageDataUrl(raw, 1800, 0.88)
    if (normalized.dataUrl.length > 3_300_000) normalized = await normalizeImageDataUrl(raw, 1500, 0.82)
    if (normalized.dataUrl.length > 3_500_000) normalized = await normalizeImageDataUrl(raw, 1200, 0.78)
    imageDataUrl.value = normalized.dataUrl
    imageSize.value = { width: normalized.width, height: normalized.height }
    imageName.value = file.name && file.name.toLowerCase() !== 'image.png' ? file.name.slice(0, 80) : sourceLabel
  } catch (cause) {
    error.value = friendlyError(cause)
    imageDataUrl.value = ''
    imageSize.value = null
  } finally {
    preparing.value = false
  }
}

async function onFileSelected(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) await prepareFile(file, '本地上传图片')
  input.value = ''
}

function pickFile(): void {
  if (isBusy.value) return
  fileInput.value?.click()
}

function onDrop(event: DragEvent): void {
  dragOver.value = false
  if (isBusy.value) return
  const file = event.dataTransfer?.files?.[0]
  if (file) void prepareFile(file, '拖入的图片')
}

function onPaste(event: ClipboardEvent): void {
  if (isBusy.value) return
  const target = event.target as HTMLElement | null
  if (target?.closest?.('input, textarea, [contenteditable="true"]')) return
  const items = event.clipboardData?.items
  if (!items) return
  for (const item of Array.from(items)) {
    if (!item.type.startsWith('image/')) continue
    const file = item.getAsFile()
    if (file) {
      event.preventDefault()
      void prepareFile(file, 'QQ/微信剪贴板截图')
      return
    }
  }
}

function removeImage(): void {
  if (isBusy.value) return
  imageDataUrl.value = ''
  imageName.value = ''
  imageSize.value = null
  hint.value = ''
  resetForNewImage()
}

async function analyze(): Promise<void> {
  if (!imageDataUrl.value) {
    error.value = '请先 Ctrl+V 粘贴截图，或点“选择图片/文件”上传'
    return
  }
  analyzing.value = true
  error.value = ''
  saveError.value = ''
  saved.value = null
  try {
    const questionChapters: Record<string, string[]> = {}
    for (const subject of props.overview?.subjects ?? []) questionChapters[subject.code] = subject.chapters.map((chapter) => chapter.name)
    const tipChapters = rawTipChapters as Record<string, string[]>
    analysis.value = await window.studyApi.analyzeStudyImage({
      imageDataUrl: imageDataUrl.value,
      hint: hint.value.trim(),
      questionChapters,
      tipChapters
    })
  } catch (cause) {
    error.value = friendlyError(cause)
    emit('toast', { type: 'error', message: error.value })
  } finally {
    analyzing.value = false
  }
}

function buildQuestionInput(): QuestionCreateInput | null {
  const question = analysis.value?.question
  if (!question) return null
  const type = question.type
  const options = type === 'single_choice' || type === 'multiple_choice' ? question.options : []
  const answer = type === 'multiple_choice'
    ? (Array.isArray(question.answer) ? question.answer : String(question.answer ?? '').split('').filter(Boolean))
    : type === 'true_false'
      ? Boolean(question.answer)
      : String(question.answer ?? '')
  const explanationSteps = question.explanationSteps?.length
    ? question.explanationSteps
    : [{ title: '解析', content: 'AI 未提供详细解析，请核对参考答案后补充。' }]
  return {
    subject: question.subject,
    chapter: question.chapter || '图片入库',
    knowledgePoint: question.knowledgePoint || '图片识题',
    type,
    difficulty: (question.difficulty || 2) as QuestionCreateInput['difficulty'],
    stem: question.stem,
    material: question.material ?? null,
    options,
    answer,
    answerAliases: type === 'fill_blank' ? (question.answerAliases ?? []) : [],
    explanationSteps,
    commonMistakes: question.commonMistakes?.length ? question.commonMistakes : ['图片识题：请核对题干、选项与答案是否抄全。'],
    errorTags: question.errorTags?.length ? question.errorTags : ['图片识题'],
    correctionAdvice: question.correctionAdvice || '核对 AI 识别结果；如有误，可在题库管理中编辑。',
    source: {
      type: 'user_import',
      title: `用户上传图片 · AI识别（${imageName.value || '截屏'}）`.slice(0, 300),
      url: null,
      locator: `图片入库 ${new Date().toISOString()}`,
      accessedAt: today()
    },
    copyright: {
      status: 'authorized',
      license: '用户上传图片，授权本项目本机个人学习使用',
      attribution: null,
      note: '用户上传图片由 AI 识别整理；非官方题目；保存前请核对题干、选项、答案与解析。'
    },
    version: 1
  }
}

async function saveQuestion(publish: boolean): Promise<void> {
  const input = buildQuestionInput()
  if (!input) return
  saving.value = true
  saveError.value = ''
  try {
    const plainInput = JSON.parse(JSON.stringify(input)) as QuestionCreateInput
    const record = await window.studyApi.createQuestion({
      input: plainInput,
      publish,
      reviewNote: publish
        ? '用户上传图片，AI识别后点击保存并确认核对后入库（非官方）'
        : '用户上传图片，AI识别后存为草稿，待人工核对'
    })
    saved.value = {
      kind: 'question',
      id: record.id,
      title: publish ? '已保存到题库' : '已存为题库草稿',
      detail: publish ? '现在可在“题库管理”查看；已审核题会进入对应章节练习。' : '已进入“题库管理 → 草稿”，核对并确认入库后才会进入练习。'
    }
    emit('changed')
    emit('toast', { type: 'success', message: saved.value.title + '：' + (input.knowledgePoint || input.stem.slice(0, 30)) })
  } catch (cause) {
    saveError.value = friendlyError(cause)
  } finally {
    saving.value = false
  }
}

async function saveAnswer(): Promise<void> {
  const card = analysis.value?.answerCard
  if (!card) return
  saving.value = true
  saveError.value = ''
  try {
    const record = await window.studyApi.saveImageAnswerCard(JSON.parse(JSON.stringify({
      subject: card.subject,
      chapter: card.chapter || '图片入库',
      title: card.title || '图片答案/解析',
      content: card.content,
      explanation: card.explanation || '',
      sourceTitle: `用户上传图片 · AI识别答案/解析（${imageName.value || '截屏'}）`
    })))
    saved.value = {
      kind: 'answer',
      id: record.id,
      title: '已保存到题库 · 图片答案卡',
      detail: '答案卡保存在“题库管理 → 图片答案卡（不进入练习）”，可随时查看、删除。'
    }
    emit('changed')
    emit('toast', { type: 'success', message: '答案/解析已保存到题库的图片答案卡' })
  } catch (cause) {
    saveError.value = friendlyError(cause)
  } finally {
    saving.value = false
  }
}

async function saveTip(): Promise<void> {
  const tip = analysis.value?.tip
  if (!tip) return
  saving.value = true
  saveError.value = ''
  try {
    const record = await window.studyApi.saveUserTip(JSON.parse(JSON.stringify({
      subject: tip.subject,
      chapter: tip.chapter || '图片入库',
      category: tip.category || '图片技巧',
      title: tip.title,
      content: tip.content,
      mnemonic: tip.mnemonic || '',
      example: tip.example || '',
      caution: tip.caution || '',
      keywords: tip.keywords ?? [],
      difficulty: tip.difficulty || 2
    })))
    saved.value = {
      kind: 'tip',
      id: record.id,
      title: '已保存到技巧库',
      detail: '打开“技巧库”即可按科目/章节搜索到这张图片技巧卡（来源：图片入库）。'
    }
    emit('changed')
    emit('toast', { type: 'success', message: '技巧已保存到技巧库：' + tip.title })
  } catch (cause) {
    saveError.value = friendlyError(cause)
  } finally {
    saving.value = false
  }
}

function startNext(): void {
  imageDataUrl.value = ''
  imageName.value = ''
  imageSize.value = null
  hint.value = ''
  resetForNewImage()
}

function addPasteListener(): void {
  window.addEventListener('paste', onPaste)
}
function removePasteListener(): void {
  window.removeEventListener('paste', onPaste)
}

onMounted(addPasteListener)
onActivated(addPasteListener)
onDeactivated(removePasteListener)
onBeforeUnmount(removePasteListener)
</script>

<template>
  <div class="page-shell image-import-page">
    <header class="page-heading">
      <div>
        <p class="page-kicker">IMAGE TO BANK · 图片入库</p>
        <h1 class="page-title">截图一粘贴，AI 帮你入库</h1>
        <p class="page-desc">
          QQ / 微信截图后，直接在本页按 <kbd>Ctrl</kbd>+<kbd>V</kbd> 粘贴；也可以点按钮选文件，或把图片拖进来。
          AI 会识别图片是<strong>题目</strong>、<strong>答案 / 解析</strong>还是<strong>技巧</strong>：
          题目 → 题库；答案 / 解析 → 题库的“图片答案卡”；技巧 → 技巧库。全部先给你预览，再点保存。
        </p>
      </div>
      <div class="heading-actions">
        <button class="btn" type="button" :disabled="isBusy" @click="startNext"><RotateCcw :size="14" /> 清空 / 下一张</button>
      </div>
    </header>

    <div class="image-import-grid">
      <section class="import-card upload-card">
        <header class="card-head">
          <div><p class="section-kicker">STEP 1 · 粘贴或上传</p><h2><ImagePlus :size="17" /> 图片</h2></div>
          <span v-if="problemImage" class="file-chip"><FileText :size="12" /> {{ imageName || '剪贴板截图' }} <small v-if="imageSize">{{ imageSize.width }}×{{ imageSize.height }}</small></span>
        </header>

        <input ref="fileInput" class="sr-only" type="file" accept="image/png,image/jpeg,image/webp" aria-label="选择题目截图或图片文件" @change="onFileSelected" />

        <div
          v-if="!problemImage"
          class="paste-zone"
          :class="{ dragging: dragOver }"
          role="button"
          tabindex="0"
          aria-label="粘贴、点击选择或拖入截图"
          @click="pickFile"
          @keydown.enter.prevent="pickFile"
          @keydown.space.prevent="pickFile"
          @paste="onPaste"
          @dragover.prevent="dragOver = true"
          @dragleave.prevent="dragOver = false"
          @drop.prevent="onDrop"
        >
          <div class="paste-icon"><ClipboardPaste :size="30" /></div>
          <strong>在这里按 Ctrl+V 粘贴 QQ / 微信截图</strong>
          <p>或者 <u>点击选择图片/文件</u>，把 PNG / JPG / WebP 拖进来也行</p>
          <div class="paste-tips"><span>题目</span><span>答案 / 解析</span><span>公式技巧</span><span>口诀方法</span></div>
          <small>图片仅在本机压缩后发给已配置的识图模型，不保存原图；识别结果先预览再入库。</small>
        </div>
        <div v-else class="preview-box">
          <img :src="imageDataUrl" alt="待识别的截图预览" />
          <div class="preview-actions">
            <button class="btn btn-sm" type="button" :disabled="isBusy" @click="pickFile"><Upload :size="13" /> 换一张</button>
            <button class="btn btn-sm" type="button" :disabled="isBusy" @click="removeImage"><Trash2 :size="13" /> 移除</button>
          </div>
        </div>

        <label class="hint-label" for="image-import-hint">补充说明（可选）</label>
        <input id="image-import-hint" v-model="hint" class="hint-input" type="text" maxlength="500" :disabled="isBusy" placeholder="如：这是高数一的题 / 只看公式技巧 / 这是英语阅读答案解析" />
        <button class="btn btn-primary big analyze-btn" type="button" :disabled="!problemImage || isBusy" @click="analyze">
          <LoaderCircle v-if="analyzing" :size="16" class="spin" />
          <Sparkles v-else :size="16" />
          {{ analyzing ? 'AI 正在识别并分类…' : 'AI 识别并分类' }}
        </button>
        <p v-if="preparing" class="hint"><LoaderCircle :size="12" class="spin" /> 正在压缩图片…</p>
        <p v-if="error" class="feedback bad" role="alert"><CircleAlert :size="14" /> {{ error }}</p>
        <p class="privacy-note"><ShieldCheck :size="13" /> 使用“设置 → AI 接口”的识图模型（主模型支持图片时自动用主模型）。图片不会上传到本项目服务器。</p>
      </section>

      <section class="import-card result-card">
        <header class="card-head">
          <div><p class="section-kicker">STEP 2 · 预览并保存</p><h2><Sparkles :size="17" /> AI 识别结果</h2></div>
          <span v-if="analysis" class="kind-badge" :class="kindClass(analysis.kind)">{{ kindLabel(analysis.kind) }} · 把握 {{ analysis.confidence }}%</span>
        </header>

        <div v-if="!analysis && !analyzing" class="result-empty">
          <Sparkles :size="26" />
          <strong>识别结果会显示在这里</strong>
          <p>支持题目（单选/多选/判断/填空/解答）、答案/解析截图、公式口诀和技巧卡。</p>
          <p class="result-empty-small">AI 识别可能有误：保存前看一眼题干、选项、答案，再决定保存到题库还是先存草稿。</p>
        </div>
        <div v-else-if="analyzing" class="result-empty">
          <LoaderCircle :size="26" class="spin" />
          <strong>正在读图、转写文字、判断类型…</strong>
          <p>一般需要几秒；若图片看不清或模型不支持识图，会给出具体提示。</p>
        </div>

        <template v-else-if="analysis">
          <div class="analysis-summary">
            <p>{{ analysis.summary }}</p>
            <div v-if="analysis.notes.length" class="note-list"><span v-for="(note, index) in analysis.notes" :key="index"><CircleAlert :size="12" /> {{ note }}</span></div>
          </div>

          <template v-if="analysis.kind === 'question' && analysis.question">
            <div class="draft-meta">
              <span>{{ analysis.question.subject }}</span><span>{{ analysis.question.chapter }}</span><span>{{ friendlyKind(analysis.question.type) }}</span><span>难度 {{ analysis.question.difficulty }}/5</span>
            </div>
            <div class="draft-block"><label>题干</label><div class="draft-content"><MathContent :text="analysis.question.stem" /></div></div>
            <div v-if="analysis.question.material" class="draft-block"><label>材料</label><div class="draft-content"><MathContent :text="analysis.question.material" /></div></div>
            <div v-if="analysis.question.options.length" class="draft-block"><label>选项</label><div class="draft-options"><span v-for="option in analysis.question.options" :key="option.key"><b>{{ option.key }}.</b> <MathContent :text="option.text" /></span></div></div>
            <div class="draft-block answer-block"><label>答案</label><div class="draft-content answer-content"><MathContent :text="answerText(analysis.question.answer)" /></div></div>
            <div class="draft-block"><label>解析 / 步骤</label><div class="draft-steps"><div v-for="(step, index) in analysis.question.explanationSteps" :key="index"><strong>{{ step.title || `步骤 ${index + 1}` }}</strong><MathContent :text="step.content" /></div></div></div>
            <div v-if="analysis.question.commonMistakes.length" class="draft-block"><label>常见错误</label><ul class="draft-list"><li v-for="(item, index) in analysis.question.commonMistakes" :key="index">{{ item }}</li></ul></div>
            <div class="draft-tags"><span v-for="tag in analysis.question.errorTags" :key="tag">#{{ tag }}</span></div>
            <div class="save-row">
              <button class="btn btn-primary" type="button" :disabled="saving || saved !== null" @click="saveQuestion(true)"><LoaderCircle v-if="saving" :size="14" class="spin" /><Save v-else :size="14" /> 保存到题库</button>
              <button class="btn" type="button" :disabled="saving || saved !== null" @click="saveQuestion(false)"><FileText :size="14" /> 存为草稿（稍后核对）</button>
            </div>
            <p class="save-hint">“保存到题库”会把题目按已审核题写入题库，可直接在章节练习里做到；若想先改题，选“存为草稿”，到题库管理编辑后再确认入库。</p>
          </template>

          <template v-else-if="analysis.kind === 'answer' && analysis.answerCard">
            <div class="draft-meta"><span>{{ analysis.answerCard.subject }}</span><span>{{ analysis.answerCard.chapter }}</span><span>答案 / 解析</span></div>
            <div class="draft-block"><label>标题</label><div class="draft-content">{{ analysis.answerCard.title }}</div></div>
            <div class="draft-block answer-block"><label>答案 / 解析内容</label><div class="draft-content"><MathContent :text="analysis.answerCard.content" /></div></div>
            <div v-if="analysis.answerCard.explanation" class="draft-block"><label>补充说明</label><div class="draft-content"><MathContent :text="analysis.answerCard.explanation" /></div></div>
            <div class="save-row">
              <button class="btn btn-primary" type="button" :disabled="saving || saved !== null" @click="saveAnswer"><LoaderCircle v-if="saving" :size="14" class="spin" /><Save v-else :size="14" /> 保存到题库 · 图片答案卡</button>
            </div>
            <p class="save-hint">答案卡保存在“题库管理 → 图片答案卡（不进入练习）”，适合单独收藏答案/解析/答题步骤截图；不会冒充成一道练习题。</p>
          </template>

          <template v-else-if="analysis.kind === 'tip' && analysis.tip">
            <div class="draft-meta"><span>{{ analysis.tip.subject }}</span><span>{{ analysis.tip.chapter }}</span><span>{{ analysis.tip.category }}</span><span>技巧</span></div>
            <div class="draft-block"><label>标题</label><div class="draft-content"><strong>{{ analysis.tip.title }}</strong></div></div>
            <div class="draft-block answer-block"><label>核心内容</label><div class="draft-content"><MathContent :text="analysis.tip.content" /></div></div>
            <div v-if="analysis.tip.mnemonic" class="draft-block"><label>口诀</label><div class="draft-content"><MathContent :text="analysis.tip.mnemonic" /></div></div>
            <div v-if="analysis.tip.example" class="draft-block"><label>例子</label><div class="draft-content"><MathContent :text="analysis.tip.example" /></div></div>
            <div v-if="analysis.tip.caution" class="draft-block"><label>易错提醒</label><div class="draft-content"><MathContent :text="analysis.tip.caution" /></div></div>
            <div v-if="analysis.tip.keywords.length" class="draft-tags"><span v-for="tag in analysis.tip.keywords" :key="tag">#{{ tag }}</span></div>
            <div class="save-row">
              <button class="btn btn-primary" type="button" :disabled="saving || saved !== null" @click="saveTip"><LoaderCircle v-if="saving" :size="14" class="spin" /><Save v-else :size="14" /> 保存到技巧库</button>
            </div>
            <p class="save-hint">保存后打开“技巧库”即可搜索到（会优先归到你选的章节/分类）。</p>
          </template>

          <template v-else>
            <div class="unknown-box"><CircleAlert :size="18" /><div><strong>没有识别出可入库的内容</strong><p>{{ analysis.summary || '请换一张更清晰、只包含题目/答案/技巧的图片。' }}</p></div></div>
          </template>

          <p v-if="saveError" class="feedback bad" role="alert"><CircleAlert :size="14" /> {{ saveError }}</p>
          <div v-if="saved" class="saved-box" role="status">
            <CheckCircle2 :size="18" />
            <div><strong>{{ saved.title }}</strong><p>{{ saved.detail }}</p><span class="mono">{{ saved.id }}</span></div>
            <button class="btn btn-sm" type="button" @click="startNext">继续识别下一张</button>
          </div>

          <details v-if="analysis.transcript" class="transcript"><summary>查看图片文字转写</summary><pre>{{ analysis.transcript }}</pre></details>
        </template>
      </section>
    </div>

    <div class="image-import-note">
      <ShieldCheck :size="15" />
      <p>识别的是图片上的内容，不是官方题库；AI 可能看错公式、选项或字母。保存前请确认；题目入库后仍可在“题库管理”找到对应题号；技巧保存到“技巧库”；答案卡在“题库管理”页底部。</p>
    </div>
  </div>
</template>

<style scoped>
.image-import-page { padding-bottom: 30px; }
.image-import-page .page-desc { max-width: 960px; }
.image-import-page kbd { padding: 1px 5px; border: 1px solid #d7c9b3; border-bottom-width: 2px; border-radius: 5px; background: #fffaf0; font-family: var(--mono); font-size: 11px; }
.image-import-grid { display: grid; grid-template-columns: minmax(300px, 0.9fr) minmax(360px, 1.1fr); gap: 16px; align-items: start; }
.import-card { padding: 16px 16px 18px; border: 1px solid var(--line); border-radius: 14px; background: #fffdf9; box-shadow: 0 3px 14px rgba(54, 43, 27, 0.04); }
.card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
.card-head h2 { display: flex; align-items: center; gap: 6px; margin: 2px 0 0; font-family: var(--serif); font-size: 19px; }
.section-kicker { margin: 0; color: #a18763; font-family: var(--mono); font-size: 9px; font-weight: 700; letter-spacing: 0.14em; }
.file-chip { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; padding: 3px 8px; overflow: hidden; border: 1px solid #d9ccba; border-radius: 20px; background: #fbf6ec; color: #6d5a41; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.file-chip small { color: #a28e73; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; }
.paste-zone { display: flex; min-height: 238px; padding: 22px 16px; border: 1.5px dashed #c9b89e; border-radius: 13px; background: linear-gradient(140deg, #fffcf5, #fbf5e9); flex-direction: column; align-items: center; justify-content: center; gap: 6px; text-align: center; cursor: pointer; transition: border-color .15s ease, background .15s ease, transform .15s ease; }
.paste-zone:hover, .paste-zone:focus-visible, .paste-zone.dragging { border-color: #2f7460; background: #f2faf6; outline: none; transform: translateY(-1px); }
.paste-icon { display: inline-flex; width: 58px; height: 58px; align-items: center; justify-content: center; margin-bottom: 4px; border-radius: 17px 17px 17px 5px; background: #e8f3ee; color: #2d6d5b; }
.paste-zone strong { font-size: 15px; color: #354a3f; }
.paste-zone p { margin: 0; color: #86765f; font-size: 12px; }
.paste-zone u { color: #2b6d5c; text-underline-offset: 3px; }
.paste-zone small { max-width: 370px; margin-top: 7px; color: #9a8b76; font-size: 10px; line-height: 1.7; }
.paste-tips { display: flex; flex-wrap: wrap; gap: 5px; justify-content: center; margin-top: 8px; }
.paste-tips span { padding: 2px 8px; border-radius: 999px; background: #fff; color: #79664d; font-size: 10px; box-shadow: 0 0 0 1px #ede1cd inset; }
.preview-box { display: flex; min-height: 238px; padding: 8px; border: 1px solid #e6d9c5; border-radius: 13px; background: #f9f3e8; flex-direction: column; gap: 8px; }
.preview-box img { width: 100%; max-height: 420px; min-height: 150px; object-fit: contain; border-radius: 8px; background: #fff; }
.preview-actions { display: flex; gap: 6px; justify-content: flex-end; }
.hint-label { display: block; margin: 12px 0 4px; color: #6b5a44; font-size: 11px; font-weight: 700; }
.hint-input { width: 100%; height: 34px; padding: 0 10px; border: 1px solid #d8cbb7; border-radius: 8px; background: #fffefa; color: #394940; font-size: 12px; outline: none; }
.hint-input:focus { border-color: #2f7460; box-shadow: 0 0 0 3px rgba(47, 116, 96, 0.1); }
.analyze-btn { width: 100%; margin-top: 10px; justify-content: center; }
.privacy-note, .image-import-note { display: flex; align-items: flex-start; gap: 6px; margin: 10px 0 0; color: #8c7d68; font-size: 10px; line-height: 1.7; }
.feedback { display: flex; align-items: flex-start; gap: 5px; margin: 9px 0 0; padding: 7px 9px; border-radius: 8px; font-size: 11px; line-height: 1.6; }
.feedback.bad { border: 1px solid #e4bbb0; background: #fff5f1; color: #a14332; }
.kind-badge { flex: 0 0 auto; padding: 3px 9px; border-radius: 999px; font-size: 10px; font-weight: 700; }
.kind-question { background: #e9f2fb; color: #235b8d; }
.kind-answer { background: #f3edfb; color: #664397; }
.kind-tip { background: #fff2d8; color: #91631a; }
.kind-unknown { background: #f3eee6; color: #806b51; }
.result-empty { display: flex; min-height: 290px; padding: 24px; flex-direction: column; align-items: center; justify-content: center; gap: 7px; text-align: center; color: #8e7e68; }
.result-empty strong { color: #546054; font-size: 14px; }
.result-empty p { max-width: 380px; margin: 0; font-size: 11px; line-height: 1.7; }
.result-empty-small { color: #aa9a84; font-size: 10px !important; }
.analysis-summary { margin-bottom: 10px; padding: 8px 10px; border-radius: 9px; background: #f8f3e9; color: #544b3d; font-size: 11.5px; line-height: 1.7; }
.analysis-summary p { margin: 0; }
.note-list { display: flex; flex-direction: column; gap: 3px; margin-top: 5px; color: #8a6a3b; font-size: 10.5px; }
.note-list span { display: inline-flex; align-items: flex-start; gap: 4px; }
.draft-meta { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 9px; }
.draft-meta span { padding: 2px 8px; border: 1px solid #e2d6c2; border-radius: 999px; background: #fffaf0; color: #70604a; font-size: 10px; }
.draft-block { margin-top: 9px; }
.draft-block > label { display: block; margin-bottom: 3px; color: #967c58; font-size: 10px; font-weight: 700; letter-spacing: .04em; }
.draft-content { padding: 8px 10px; border: 1px solid #e9decd; border-radius: 9px; background: #fffefa; color: #39473e; font-size: 12px; line-height: 1.8; overflow-wrap: anywhere; }
.answer-block .draft-content { border-color: #c9dfd6; background: #f4faf7; }
.answer-content { color: #245c4d; font-weight: 600; }
.draft-options { display: flex; flex-direction: column; gap: 4px; padding: 8px 10px; border: 1px solid #e9decd; border-radius: 9px; background: #fffefa; font-size: 12px; line-height: 1.75; }
.draft-options span { display: block; }
.draft-steps { display: flex; flex-direction: column; gap: 6px; }
.draft-steps > div { padding: 7px 9px; border-left: 2px solid #dcc9aa; background: #fdf8ef; border-radius: 0 7px 7px 0; font-size: 11.5px; line-height: 1.75; }
.draft-steps strong { display: block; margin-bottom: 2px; color: #6d5b43; font-size: 11px; }
.draft-list { margin: 0; padding-left: 18px; color: #6d5b43; font-size: 11.5px; line-height: 1.8; }
.draft-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
.draft-tags span { padding: 2px 7px; border-radius: 5px; background: #f1ebdf; color: #7a6a52; font-size: 10px; }
.save-row { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 13px; }
.save-hint { margin: 7px 0 0; color: #998a75; font-size: 10px; line-height: 1.7; }
.unknown-box { display: flex; align-items: flex-start; gap: 9px; padding: 16px; border: 1px solid #e7d8c0; border-radius: 10px; background: #fffaf1; color: #7c6242; }
.unknown-box strong { display: block; margin-bottom: 3px; }
.unknown-box p { margin: 0; font-size: 11.5px; line-height: 1.7; }
.saved-box { display: flex; align-items: flex-start; gap: 8px; margin-top: 12px; padding: 10px; border: 1px solid #a9d1c0; border-radius: 11px; background: #eef9f3; color: #245c4d; }
.saved-box > div { flex: 1; min-width: 0; }
.saved-box strong { display: block; font-size: 12.5px; }
.saved-box p { margin: 3px 0 4px; color: #4e7465; font-size: 11px; line-height: 1.6; }
.saved-box .mono { display: block; overflow: hidden; color: #7d9388; font-family: var(--mono); font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }
.transcript { margin-top: 12px; padding: 7px 9px; border: 1px solid #e9decd; border-radius: 8px; background: #fffcf6; color: #7d6e58; font-size: 11px; }
.transcript summary { cursor: pointer; }
.transcript pre { max-height: 240px; margin: 8px 0 0; overflow: auto; white-space: pre-wrap; word-break: break-word; font-family: var(--mono); font-size: 10.5px; line-height: 1.65; }
.image-import-note { margin-top: 14px; padding: 10px 12px; border: 1px solid #e8dcc8; border-radius: 10px; background: #fffcf5; }
.image-import-note p { margin: 0; }
@media (max-width: 1020px) { .image-import-grid { grid-template-columns: 1fr; } }
</style>
