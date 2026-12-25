<script setup lang="ts">
import { ref } from 'vue'
import { Check, CircleAlert, FileSpreadsheet, FileText, LoaderCircle, Upload } from 'lucide-vue-next'
import { IMPORT_TEMPLATE_TEXT, IMPORT_XLSX_HEADERS, parseImportFile, type ImportPreview } from '@/lib/bulkImport'
import { friendlyError } from '@/lib/format'

const emit = defineEmits<{
  changed: []
  toast: [payload: { type: 'info' | 'success' | 'warning' | 'error'; message: string }]
}>()

const preview = ref<ImportPreview | null>(null)
const reading = ref(false)
const importing = ref(false)
const confirmed = ref(false)
const error = ref('')
const result = ref('')
const fileInput = ref<HTMLInputElement | null>(null)

async function onFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  reading.value = true
  error.value = ''
  result.value = ''
  preview.value = null
  confirmed.value = false
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    preview.value = parseImportFile(file.name, bytes)
    if (preview.value.total === 0) error.value = '没有解析到题目。请确认字段模板或 Excel 表头。'
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    reading.value = false
  }
}

function reset(): void {
  preview.value = null
  error.value = ''
  confirmed.value = false
  result.value = ''
  if (fileInput.value) fileInput.value.value = ''
}

async function importBatch(): Promise<void> {
  if (!preview.value || importing.value) return
  if (!confirmed.value) {
    emit('toast', { type: 'warning', message: '请先勾选“我有权使用这些题目”的声明。' })
    return
  }
  if (preview.value.inputs.length === 0) return
  importing.value = true
  error.value = ''
  try {
    const plainInputs = JSON.parse(JSON.stringify(preview.value.inputs)) as typeof preview.value.inputs
    const imported = await window.studyApi.importQuestionsBatch(plainInputs)
    result.value = `成功保存 ${imported.created} 道草稿${imported.skipped ? `；跳过 ${imported.skipped} 道重复题` : ''}${imported.errors.length ? `；${imported.errors.length} 道失败：${imported.errors.slice(0, 3).map((item) => `第${item.index}题 ${item.message}`).join('；')}` : ''}。草稿不会进入练习，请到题库管理逐题确认入库。`
    emit('toast', { type: imported.created > 0 ? 'success' : 'warning', message: `批量导入：保存 ${imported.created} 道草稿。` })
    emit('changed')
    preview.value = null
    if (fileInput.value) fileInput.value.value = ''
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    importing.value = false
  }
}
</script>

<template>
  <div class="import-panel">
    <div class="import-intro">
      <div>
        <h2>批量导入到草稿</h2>
        <p>支持 <strong>Excel .xlsx、Word .docx、Markdown .md、LaTeX 文本 .tex / .txt</strong>。导入只创建<strong>本地草稿</strong>，不会直接进入练习；请在题库管理中逐题核对答案、来源和版权后“确认入库”。</p>
      </div>
      <input ref="fileInput" class="file-input" type="file" accept=".xlsx,.docx,.md,.markdown,.tex,.txt" aria-label="选择批量导入文件" @change="onFile" />
    </div>

    <div v-if="reading" class="import-state"><LoaderCircle :size="20" class="spin" /> 正在解析文件…</div>
    <div v-if="error" class="import-error"><CircleAlert :size="15" /> {{ error }}</div>
    <div v-if="result" class="import-result"><Check :size="15" /> {{ result }}</div>

    <section v-if="preview" class="preview-card">
      <header>
        <div>
          <p class="kicker">IMPORT PREVIEW · {{ preview.fileName }}</p>
          <h3>解析到 {{ preview.total }} 道题，{{ preview.inputs.length }} 道可导入</h3>
        </div>
        <button class="btn btn-sm" type="button" @click="reset">重新选择</button>
      </header>
      <div v-if="preview.errors.length" class="preview-errors">
        <strong>以下题目未通过校验（不会导入）：</strong>
        <ul><li v-for="item in preview.errors.slice(0, 12)" :key="item.index">第 {{ item.index }} 题：{{ item.message }}</li></ul>
        <p v-if="preview.errors.length > 12">还有 {{ preview.errors.length - 12 }} 条错误未显示。</p>
      </div>
      <div v-if="preview.inputs.length" class="preview-list">
        <article v-for="(question, index) in preview.inputs.slice(0, 6)" :key="`${question.chapter}-${index}`">
          <span>{{ String(index + 1).padStart(2, '0') }}</span>
          <div><p>{{ question.subject }} · {{ question.chapter }} · {{ question.type }} · 难度 {{ question.difficulty }}</p><strong>{{ question.stem.slice(0, 100) }}</strong></div>
        </article>
        <p v-if="preview.inputs.length > 6" class="preview-more">仅预览前 6 道；其余 {{ preview.inputs.length - 6 }} 道也会一起导入。</p>
      </div>
      <label class="rights-check">
        <input v-model="confirmed" type="checkbox" />
        <span>我确认：对这些题目拥有原创权、书面授权或其他合法使用权，并会自行核对答案、来源与版权；我理解这些题将以“用户导入”来源保存为本地草稿。</span>
      </label>
      <div class="preview-actions">
        <button class="btn btn-primary" type="button" :disabled="importing || preview.inputs.length === 0 || !confirmed" @click="importBatch">
          <LoaderCircle v-if="importing" :size="15" class="spin" />
          <Upload v-else :size="15" />
          {{ importing ? '正在写入草稿…' : `导入 ${preview.inputs.length} 道为草稿` }}
        </button>
        <span>导入后不会自动发布；重复题会按内容哈希跳过。</span>
      </div>
    </section>

    <section class="format-card">
      <header><FileText :size="17" /><h3>Markdown / LaTeX / Word 段落模板</h3></header>
      <p>用 <code>@字段:</code> 写题，每道题之间加一行 <code>---</code>；解析和常见错误可写多条编号：<code>@解析1:</code>、<code>@解析2:</code>。Word 请用普通段落保存同样格式（暂不解析 Word 表格）；.md / .tex / .txt 直接按 UTF-8 读取。</p>
      <textarea class="template-area" readonly :value="IMPORT_TEMPLATE_TEXT" aria-label="批量导入文本模板" />
    </section>
    <section class="format-card excel-card">
      <header><FileSpreadsheet :size="17" /><h3>Excel .xlsx 表头说明</h3></header>
      <p>第一行为表头，第一行以下每行一题；列名保持下列名称（顺序可调整）：“选项A–D”“解析1/2”“常见错误1/2”“错因标签”“修改方法”“来源链接”“材料”。选择题至少填选项 A、B；判断/填空不要填选项。支持富文本与共享字符串，暂不支持旧版 .xls，也不支持读取图片。</p>
      <div class="header-chips"><span v-for="header in IMPORT_XLSX_HEADERS" :key="header">{{ header }}</span></div>
    </section>
  </div>
</template>

<style scoped>
.import-panel { display: flex; flex-direction: column; gap: 12px; }
.import-intro { display: flex; align-items: flex-start; gap: 14px; justify-content: space-between; }
.import-intro h2 { margin: 0 0 4px; font-family: var(--serif); font-size: 21px; }
.import-intro p { margin: 0; color: #7f7667; font-size: 10.5px; line-height: 1.8; }
.file-input { flex: 0 0 auto; max-width: 250px; padding: 7px 8px; border: 1px dashed #b6a487; border-radius: 9px; background: #fffaf0; color: #6a5a42; font-size: 10px; }
.import-state { display: flex; align-items: center; gap: 6px; padding: 18px; color: #80756a; font-size: 11px; }
.import-error, .import-result { display: flex; align-items: flex-start; gap: 5px; padding: 9px 11px; border-radius: 8px; font-size: 10.5px; line-height: 1.7; overflow-wrap: anywhere; }
.import-error { border: 1px solid #e4bcb2; background: #fbede7; color: #89372b; }
.import-result { border: 1px solid #b7d1c3; background: #eef6f0; color: #2c614d; }
.preview-card, .format-card { padding: 14px 15px; border: 1px solid var(--line); border-radius: 12px; background: #fffdf9; }
.preview-card > header { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.kicker { margin: 0; color: #a18a65; font-family: var(--mono); font-size: 8px; font-weight: 700; letter-spacing: .1em; }
.preview-card h3 { margin: 2px 0 8px; font-family: var(--serif); font-size: 17px; }
.preview-errors { margin-bottom: 9px; padding: 8px 10px; border-radius: 8px; background: #fbeee8; color: #843f30; font-size: 10px; line-height: 1.7; }
.preview-errors ul { margin: 3px 0 0; padding-left: 18px; }
.preview-errors p { margin: 3px 0 0; }
.preview-list article { display: flex; align-items: flex-start; gap: 8px; padding: 8px 0; border-top: 1px solid #eee6d9; }
.preview-list article > span { color: #ab9b81; font-family: var(--mono); font-size: 9px; padding-top: 2px; }
.preview-list p { margin: 0 0 2px; color: #9a8c77; font-size: 9px; }
.preview-list strong { display: block; color: #405048; font-family: var(--serif); font-size: 12px; font-weight: 500; line-height: 1.6; }
.preview-more { margin: 2px 0 0; color: #9e917e; font-size: 9.5px; }
.rights-check { display: flex; align-items: flex-start; gap: 7px; margin-top: 10px; padding: 9px 10px; border: 1px solid #e0d4c0; border-radius: 8px; background: #fbf7ed; color: #655b4c; font-size: 10px; line-height: 1.75; }
.rights-check input { margin-top: 2px; }
.preview-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 9px; margin-top: 9px; }
.preview-actions span { color: #988c79; font-size: 9.5px; }
.format-card > header { display: flex; align-items: center; gap: 6px; color: #6e5b40; }
.format-card h3 { margin: 0; font-family: var(--serif); font-size: 15px; }
.format-card > p { margin: 5px 0 8px; color: #807565; font-size: 10px; line-height: 1.8; }
.format-card code { padding: 1px 4px; border-radius: 3px; background: #f2ecdf; color: #7b5f37; font-family: var(--mono); font-size: 9px; }
.template-area { width: 100%; height: 225px; padding: 10px; resize: vertical; border: 1px solid #ddd2bf; border-radius: 8px; background: #faf6ec; color: #4d534a; font-family: var(--mono); font-size: 10px; line-height: 1.65; white-space: pre; }
.header-chips { display: flex; flex-wrap: wrap; gap: 5px; }
.header-chips span { padding: 2px 6px; border: 1px solid #ded2bf; border-radius: 5px; background: #f8f2e6; color: #7e6a4a; font-size: 9px; }
</style>
