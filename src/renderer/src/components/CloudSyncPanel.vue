<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Check, CircleAlert, CloudDownload, CloudUpload, LoaderCircle, Save, ShieldAlert } from 'lucide-vue-next'
import type { CloudConfigView } from '@shared/types'
import { friendlyError } from '@/lib/format'

const emit = defineEmits<{
  toast: [payload: { type: 'info' | 'success' | 'warning' | 'error'; message: string }]
  changed: []
}>()
const config = ref<CloudConfigView | null>(null)
const endpoint = ref('')
const username = ref('')
const password = ref('')
const busy = ref<'load' | 'save' | 'upload' | 'download' | 'mobile' | 'import' | null>('load')
const error = ref('')
const message = ref('')
const localPath = ref('')
const snapshotImportMessage = ref('')

async function load(): Promise<void> {
  busy.value = 'load'
  error.value = ''
  try {
    const view = await window.studyApi.getCloudConfig()
    config.value = view
    endpoint.value = view.endpoint
    username.value = view.username
    password.value = ''
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    busy.value = null
  }
}

async function save(): Promise<void> {
  if (busy.value) return
  busy.value = 'save'
  error.value = ''
  message.value = ''
  try {
    const view = await window.studyApi.saveCloudConfig({
      endpoint: endpoint.value,
      username: username.value,
      password: password.value.trim() || undefined
    })
    config.value = view
    password.value = ''
    message.value = '云同步配置已保存。密码由系统安全存储加密，界面不回显。'
    emit('toast', { type: 'success', message: '云同步配置已保存。' })
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    busy.value = null
  }
}

async function upload(): Promise<void> {
  if (busy.value) return
  busy.value = 'upload'
  error.value = ''
  message.value = ''
  localPath.value = ''
  try {
    const result = await window.studyApi.cloudUploadBackup()
    message.value = result.message
    emit('toast', { type: 'success', message: '已把本地快照上传到云端。' })
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    busy.value = null
  }
}

async function download(): Promise<void> {
  if (busy.value) return
  busy.value = 'download'
  error.value = ''
  message.value = ''
  localPath.value = ''
  try {
    const result = await window.studyApi.cloudDownloadBackup()
    message.value = result.message
    localPath.value = result.localPath
    emit('toast', { type: 'success', message: '云端备份已下载到本地 backups 目录。' })
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    busy.value = null
  }
}

async function exportMobileSnapshot(): Promise<void> {
  if (busy.value) return
  busy.value = 'mobile'
  error.value = ''
  message.value = ''
  localPath.value = ''
  try {
    const json = await window.studyApi.getMobileSnapshotJson()
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'zhisheng-mobile-study-latest.json'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1500)
    message.value = '已生成手机 JSON 快照（错题/收藏/统计/复习/近期考试历史）。在手机“学习工具 → 从下方 JSON 恢复”粘贴该 JSON；恢复会覆盖手机这些基础字段，不含 API Key、单词进度、AI 记录、自定义题。'
    emit('toast', { type: 'success', message: '已生成手机 JSON 快照。' })
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    busy.value = null
  }
}

async function importMobileSnapshot(event: Event): Promise<void> {
  if (busy.value) return
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  busy.value = 'import'
  error.value = ''
  message.value = ''
  localPath.value = ''
  snapshotImportMessage.value = ''
  try {
    const summary = await window.studyApi.importMobileSnapshotJson(await file.text())
    snapshotImportMessage.value = `已合并：收藏 +${summary.favoritesAdded}（已有 ${summary.favoritesExisting}），错题 +${summary.wrongAdded}（已有 ${summary.wrongExisting}），复习计划 ${summary.reviewUpserted} 条；未知题号跳过 ${summary.skippedUnknownQuestions}，无效记录 ${summary.skippedInvalid}。未导入：统计/每日记录/考试历史/AI/自定义题/画板/单词进度。`
    emit('toast', { type: 'success', message: '已合并手机快照的收藏、错题与复习计划。' })
    emit('changed')
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    busy.value = null
    input.value = ''
  }
}

onMounted(() => void load())
</script>

<template>
  <div class="cloud-panel">
    <div>
      <h2>云同步（WebDAV 快照）</h2>
      <p>用你已有的 WebDAV 兼容网盘/服务器做<strong>手动快照同步</strong>：把一个 SQLite 备份上传到固定路径，或下载最新备份到本地 <code>backups/</code>。它不是逐条记录的实时双向合并，也不会偷偷在后台联网。</p>
    </div>
    <div v-if="busy === 'load'" class="cloud-state"><LoaderCircle :size="18" class="spin" /> 读取云同步配置…</div>
    <template v-else>
      <section class="cloud-card">
        <div class="cloud-form">
          <label class="span-2"><span>WebDAV 目录 URL *</span><input v-model="endpoint" type="url" placeholder="例如：https://dav.example.com/dav/zhisheng" spellcheck="false" aria-label="WebDAV 目录 URL" /></label>
          <label><span>用户名</span><input v-model="username" type="text" autocomplete="username" aria-label="WebDAV 用户名" /></label>
          <label><span>应用专用密码 <small>{{ config?.hasPassword ? '已保存；留空保持不变' : '本机安全存储，不回显' }}</small></span><input v-model="password" type="password" autocomplete="new-password" :placeholder="config?.hasPassword ? '已保存，不显示；需要更换时再输入' : '请填 WebDAV 应用密码' " aria-label="WebDAV 密码" /></label>
        </div>
        <p class="cloud-hint"><ShieldAlert :size="13" /> 密码通过系统安全存储加密；程序只会请求 <code>&lt;目录URL&gt;/zhisheng-study-latest.db</code>。不要把应用密码写进 URL。{{ config?.passwordHint }}</p>
        <div class="cloud-actions">
          <button class="btn btn-sm btn-primary" type="button" :disabled="busy !== null" @click="save"><LoaderCircle v-if="busy === 'save'" :size="14" class="spin" /><Save v-else :size="14" /> 保存配置</button>
          <button class="btn btn-sm" type="button" :disabled="busy !== null || !config?.endpoint" @click="upload"><LoaderCircle v-if="busy === 'upload'" :size="14" class="spin" /><CloudUpload v-else :size="14" /> 上传当前快照</button>
          <button class="btn btn-sm" type="button" :disabled="busy !== null || !config?.endpoint" @click="download"><LoaderCircle v-if="busy === 'download'" :size="14" class="spin" /><CloudDownload v-else :size="14" /> 下载最新云端备份</button>
          <button class="btn btn-sm" type="button" :disabled="busy !== null" @click="exportMobileSnapshot"><LoaderCircle v-if="busy === 'mobile'" :size="14" class="spin" /><CloudDownload v-else :size="14" /> 生成手机 JSON 快照</button>
        </div>
        <p v-if="message" class="cloud-message"><Check :size="14" /> {{ message }}</p>
        <p v-if="localPath" class="cloud-path">下载文件：<code>{{ localPath }}</code></p>
        <p v-if="error" class="cloud-error"><CircleAlert :size="14" /> {{ error }}</p>
      </section>
      <section class="cloud-warning">
        <strong>恢复边界</strong>
        <p>下载的备份<strong>不会覆盖当前学习库</strong>。要恢复，请先关闭应用并备份当前 <code>study.db</code>，再把下载的 <code>cloud-study-*.db</code> 复制为 <code>study.db</code> 并删除同目录的 WAL/SHM 文件后重启。上传/下载时不会包含 API Key 的明文；但备份包含题库、作答与 AI 记录，请使用你信任的网盘。</p>
      </section>
      <section class="cloud-warning">
        <strong>手机端快照（SQLite → JSON）</strong>
        <p>“生成手机 JSON 快照”会把桌面 SQLite 中的错题、收藏、答对/答错统计、复习计划、近期考试历史导出成手机版可读的 <code>study</code> 快照。手机用“学习工具 → 从下方 JSON 恢复”导入（会覆盖手机端这些基础数据）。<strong>不含</strong> API Key、单词进度、AI 批改/试卷、自定义题与画板；手机 → 桌面可用下方“导入手机 JSON 快照”反向合并。</p>
      </section>
      <section class="cloud-warning">
        <strong>导入手机 JSON 快照（手机 → 桌面，反向合并）</strong>
        <p>选手机“本地备份”导出的 JSON：<strong>只合并收藏、未解决错题、复习计划</strong>，不覆盖已有题目和答题明细。桌面统计/每日记录/考试历史仍以本地答题明细为准，不导入手机统计；AI 记录、自定义题、画板、单词进度也不导入；未知题号会跳过。导入后可切到错题/收藏/复习页查看。</p>
        <input type="file" accept=".json,application/json" aria-label="选择手机 JSON 快照文件" :disabled="busy !== null" @change="importMobileSnapshot" />
        <p v-if="snapshotImportMessage" class="cloud-message">{{ snapshotImportMessage }}</p>
      </section>
    </template>
  </div>
</template>

<style scoped>
.cloud-panel { display: flex; flex-direction: column; gap: 10px; }
.cloud-panel h2 { margin: 0 0 4px; font-family: var(--serif); font-size: 21px; }
.cloud-panel p { margin: 0; color: #7f7668; font-size: 10.5px; line-height: 1.8; }
.cloud-panel code { padding: 1px 4px; border-radius: 3px; background: #f1ecdf; color: #74603e; font-family: var(--mono); font-size: 9px; word-break: break-all; }
.cloud-state { display: flex; align-items: center; gap: 6px; padding: 24px 0; color: #887c6a; font-size: 11px; }
.cloud-card { padding: 14px 15px; border: 1px solid var(--line); border-radius: 12px; background: #fffdf9; }
.cloud-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px 12px; }
.cloud-form .span-2 { grid-column: span 2; }
.cloud-form label { display: flex; flex-direction: column; gap: 4px; }
.cloud-form label > span { color: #6f6454; font-size: 10px; font-weight: 600; }
.cloud-form label small { margin-left: 4px; color: #9e917d; font-weight: 400; }
.cloud-form input { height: 33px; padding: 0 8px; border: 1px solid #dcd2c1; border-radius: 8px; background: #fffefa; color: #3f4a43; font-size: 11px; }
.cloud-hint { display: flex; align-items: flex-start; gap: 5px; margin-top: 8px !important; color: #8d806c !important; font-size: 9.5px !important; }
.cloud-hint svg { flex: 0 0 auto; margin-top: 2px; }
.cloud-actions { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 10px; }
.cloud-message, .cloud-error { display: flex; align-items: flex-start; gap: 5px; margin-top: 8px !important; overflow-wrap: anywhere; }
.cloud-message { color: #2d644c !important; }.cloud-error { color: var(--danger) !important; }
.cloud-path { margin-top: 6px !important; }
.cloud-warning { padding: 11px 12px; border: 1px solid #ddcdb5; border-radius: 10px; background: #fbf5e9; color: #7f6f57; }
.cloud-warning strong { font-size: 11px; }.cloud-warning p { margin-top: 3px; font-size: 10px; }
</style>
