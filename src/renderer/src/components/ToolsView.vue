<script setup lang="ts">
import { ref } from 'vue'
import { Cloud, FileUp, Sparkles, Users, Wrench } from 'lucide-vue-next'
import BatchImportPanel from './BatchImportPanel.vue'
import AiGradePanel from './AiGradePanel.vue'
import CloudSyncPanel from './CloudSyncPanel.vue'
import CollabPanel from './CollabPanel.vue'

const emit = defineEmits<{
  changed: []
  toast: [payload: { type: 'info' | 'success' | 'warning' | 'error'; message: string }]
}>()

type ToolTab = 'import' | 'grade' | 'cloud' | 'collab'
const tab = ref<ToolTab>('import')
const tabs: Array<{ code: ToolTab; label: string; desc: string }> = [
  { code: 'import', label: '批量导入', desc: 'Word / Excel / Markdown / LaTeX → 本地草稿' },
  { code: 'grade', label: 'AI 批改', desc: '主观解答与作文的参考性反馈' },
  { code: 'cloud', label: '云同步', desc: 'WebDAV 快照上传与下载' },
  { code: 'collab', label: '协作白板', desc: '同一局域网共享画板，逐次保存同步' }
]
</script>

<template>
  <div class="page-shell tools-page">
    <header class="page-heading">
      <div>
        <p class="page-kicker">STUDY WORKBENCH · 学习工具</p>
        <h1 class="page-title">导入、批改与同步</h1>
        <p class="page-desc">这里的工作都只影响本地数据或向你配置的服务发送请求；导入先成为草稿，AI 批改与云同步需要你主动点击。所有能力都写明边界，不假装官方接口。</p>
      </div>
    </header>
    <div class="tool-tabs">
      <button v-for="item in tabs" :key="item.code" type="button" :class="{ active: tab === item.code }" @click="tab = item.code">
        <FileUp v-if="item.code === 'import'" :size="18" />
        <Sparkles v-else-if="item.code === 'grade'" :size="18" />
        <Cloud v-else-if="item.code === 'cloud'" :size="18" />
        <Users v-else :size="18" />
        <span><strong>{{ item.label }}</strong><small>{{ item.desc }}</small></span>
      </button>
    </div>
    <div class="tool-content card">
      <BatchImportPanel v-if="tab === 'import'" @changed="emit('changed')" @toast="emit('toast', $event)" />
      <AiGradePanel v-else-if="tab === 'grade'" @toast="emit('toast', $event)" />
      <CollabPanel v-else-if="tab === 'collab'" />
      <CloudSyncPanel v-else @toast="emit('toast', $event)" @changed="emit('changed')" />
    </div>
    <p class="tool-footer"><Wrench :size="12" /> 导入模板支持 .xlsx / .docx / .md / .tex / .txt。官方真题与第三方题库因授权未内置，可由你自行导入有权使用的材料。</p>
  </div>
</template>

<style scoped>
.tools-page { overflow-y: auto; }
.tool-tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 9px; margin-bottom: 12px; }
.tool-tabs button { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: rgba(255, 254, 250, .75); color: #786b59; text-align: left; }
.tool-tabs button.active { border-color: #8e7652; background: #fff9ed; color: #4d3c26; }
.tool-tabs span { display: flex; flex-direction: column; }
.tool-tabs strong { font-family: var(--serif); font-size: 14px; }
.tool-tabs small { margin-top: 2px; color: #9a8c78; font-size: 8.5px; }
.tool-content { padding: 18px 20px; }
.tool-footer { display: flex; align-items: center; gap: 5px; margin: 12px 0 0; color: #988b78; font-size: 9.5px; }
</style>
