<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import {
  Bot,
  Check,
  CircleAlert,
  Eye,
  EyeOff,
  LoaderCircle,
  Save,
  Sparkles,
  Trash2
} from 'lucide-vue-next'
import type { AiConfigView } from '@shared/types'
import { friendlyError } from '@/lib/format'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{
  toast: [payload: { type: 'info' | 'success' | 'warning' | 'error'; message: string }]
}>()

const loading = ref(true)
const busy = ref<'save' | 'test' | 'clear' | 'test-vision' | 'clear-vision' | null>(null)
const providerName = ref('OpenAI 兼容')
const baseUrl = ref('https://api.deepseek.com/v1')
const model = ref('deepseek-chat')
const apiKey = ref('')
const showKey = ref(false)
const visionBaseUrl = ref('')
const visionModel = ref('')
const visionApiKey = ref('')
const showVisionKey = ref(false)
const visionModelSuggestions = [
  'qwen4-max',
  'deepseek-v4.1-flash-1214',
  'qwen3-vl-plus',
  'qwen3-vl-max',
  'qwen-vl-plus',
  'gpt-4o-mini'
]
const config = ref<AiConfigView | null>(null)
const message = ref('')
const error = ref('')

async function loadConfig(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const result = await window.studyApi.getAiConfig()
    config.value = result
    providerName.value = result.providerName
    baseUrl.value = result.baseUrl
    model.value = result.model
    apiKey.value = ''
    visionBaseUrl.value = result.visionBaseUrl || ''
    visionModel.value = result.visionModel || ''
    visionApiKey.value = ''
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    loading.value = false
  }
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      message.value = ''
      error.value = ''
      showKey.value = false
      showVisionKey.value = false
      void loadConfig()
    }
  }
)

onMounted(() => {
  if (props.open) void loadConfig()
})

function payload(clearApiKey = false, clearVisionApiKey = false) {
  return {
    providerName: providerName.value,
    baseUrl: baseUrl.value,
    model: model.value,
    apiKey: apiKey.value.trim() || undefined,
    clearApiKey,
    visionBaseUrl: visionBaseUrl.value.trim(),
    visionModel: visionModel.value.trim(),
    visionApiKey: visionApiKey.value.trim() || undefined,
    clearVisionApiKey
  }
}

async function saveConfig(): Promise<void> {
  if (busy.value) return
  busy.value = 'save'
  message.value = ''
  error.value = ''
  try {
    const result = await window.studyApi.saveAiConfig(payload())
    config.value = result
    apiKey.value = ''
    visionApiKey.value = ''
    message.value = 'AI 接口与识图插件配置已保存。API Key 只保存在主进程可解密的系统安全存储中。'
    emit('toast', { type: 'success', message: 'AI 接口配置已保存。' })
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    busy.value = null
  }
}

async function testConnection(): Promise<void> {
  if (busy.value) return
  busy.value = 'test'
  message.value = ''
  error.value = ''
  try {
    const result = await window.studyApi.testAiConnection()
    message.value = result.message
    emit('toast', { type: 'success', message: 'AI 接口连接测试成功。' })
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    busy.value = null
  }
}

async function clearKey(): Promise<void> {
  if (busy.value) return
  busy.value = 'clear'
  message.value = ''
  error.value = ''
  try {
    const result = await window.studyApi.saveAiConfig(payload(true))
    config.value = result
    apiKey.value = ''
    message.value = '已清除保存的 API Key。AI 出题与讲解在重新配置前不可用。'
    emit('toast', { type: 'info', message: '已清除 AI API Key。' })
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    busy.value = null
  }
}

async function testVisionConnection(): Promise<void> {
  if (busy.value) return
  busy.value = 'test-vision'
  message.value = ''
  error.value = ''
  try {
    const result = await window.studyApi.testAiVisionConnection()
    message.value = result.message
    emit('toast', { type: 'success', message: '识图插件连接测试成功。' })
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    busy.value = null
  }
}

async function clearVisionKey(): Promise<void> {
  if (busy.value) return
  busy.value = 'clear-vision'
  message.value = ''
  error.value = ''
  try {
    const result = await window.studyApi.saveAiConfig(payload(false, true))
    config.value = result
    visionApiKey.value = ''
    message.value = '已清除识图插件单独保存的 API Key。'
    emit('toast', { type: 'info', message: '已清除识图插件 API Key。' })
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <section class="settings-card ai-card">
    <header class="settings-card-head">
      <span class="settings-icon ai"><Sparkles :size="18" /></span>
      <div>
        <p class="settings-kicker">AI INTERFACE · OPENAI COMPATIBLE</p>
        <h3>AI 接口与 AI 出题</h3>
      </div>
      <span class="status-chip" :class="{ off: !config?.hasApiKey }">
        <Check v-if="config?.hasApiKey" :size="12" />
        <CircleAlert v-else :size="12" />
        {{ config?.hasApiKey ? '已配置' : '未配置' }}
      </span>
    </header>

    <p class="ai-lead">
      填写任意 <strong>OpenAI Chat Completions 兼容</strong>接口（例如 DeepSeek、OpenAI 或兼容网关），AI 才能根据山东 2027 考纲生成原创题初稿，并为答错的题写“为什么这么做、怎么做”的针对性讲解。未配置时不会发起任何 AI 网络请求。
    </p>

    <div v-if="loading" class="ai-loading"><LoaderCircle :size="17" class="spin" /> 正在读取本地 AI 配置…</div>
    <template v-else>
      <div class="ai-form-grid">
        <label>
          <span class="field-label">服务商显示名</span>
          <input v-model="providerName" class="text-input" maxlength="80" placeholder="OpenAI 兼容" aria-label="AI 服务商显示名" />
        </label>
        <label>
          <span class="field-label">模型名称 *</span>
          <input v-model="model" class="text-input" maxlength="160" placeholder="deepseek-chat" aria-label="AI 模型名称" />
        </label>
        <label class="span-2">
          <span class="field-label">Base URL * <small>通常以 /v1 结尾；程序会请求 &lt;Base URL&gt;/chat/completions</small></span>
          <input v-model="baseUrl" class="text-input" maxlength="500" placeholder="https://api.deepseek.com/v1" aria-label="AI Base URL" spellcheck="false" />
        </label>
        <label class="span-2">
          <span class="field-label">API Key <small>{{ config?.hasApiKey ? '已保存；留空保持不变' : '只保存在本机主进程' }}</small></span>
          <div class="key-wrap">
            <input
              v-model="apiKey"
              class="text-input"
              :type="showKey ? 'text' : 'password'"
              maxlength="500"
              :placeholder="config?.hasApiKey ? '已保存，不在界面回显；需要更换时再输入' : 'sk-…'"
              aria-label="AI API Key"
              autocomplete="off"
              spellcheck="false"
            />
            <button type="button" class="icon-btn" :aria-label="showKey ? '隐藏 API Key' : '显示 API Key'" :title="showKey ? '隐藏' : '显示'" @click="showKey = !showKey">
              <EyeOff v-if="showKey" :size="16" />
              <Eye v-else :size="16" />
            </button>
          </div>
        </label>
      </div>
      <p class="key-hint"><Bot :size="13" /> {{ config?.keyHint || '尚未加载 Key 状态' }}。Key 不回传给渲染层；由 Electron safeStorage（Windows 上为系统凭据保护）加密后存入本地数据库。</p>

      <div class="ai-actions">
        <button type="button" class="btn btn-sm btn-primary" :disabled="busy !== null" @click="saveConfig">
          <LoaderCircle v-if="busy === 'save'" :size="14" class="spin" />
          <Save v-else :size="14" />
          保存 AI 设置
        </button>
        <button type="button" class="btn btn-sm" :disabled="busy !== null || !config?.hasApiKey" @click="testConnection">
          <LoaderCircle v-if="busy === 'test'" :size="14" class="spin" />
          <Sparkles v-else :size="14" />
          测试连接
        </button>
        <button type="button" class="btn btn-sm ai-clear" :disabled="busy !== null || !config?.hasApiKey" @click="clearKey">
          <Trash2 :size="14" />
          清除 API Key
        </button>
        <span class="ai-provider-tag">{{ config?.providerName || providerName }}</span>
      </div>

      <section class="vision-plugin" aria-label="识图插件设置">
        <h4>识图插件（画板答案审核）</h4>
        <p class="vision-lead">
          做题/真题卷里保存的画板答案会交给识图模型检查“写的式子对不对”。若主模型支持图片（如
          <code>qwen4-max</code>、<code>deepseek-v4.1-flash-1214</code>、<code>qwen3-vl-plus</code>、<code>gpt-4o</code>），这里可留空，自动用主模型识图；
          若主模型不支持识图（如 DeepSeek 文本模型），在这里填一个支持图片的 OpenAI 兼容模型即可作为“识图插件”。
          <strong>插件只需填模型</strong>：Base URL 留空沿用主模型地址；同一地址时 API Key 也可留空沿用主 Key。阿里千问 API 可先试 <code>qwen4-max</code> 或 <code>deepseek-v4.1-flash-1214</code>。
        </p>
        <div class="ai-form-grid">
          <label>
            <span class="field-label">识图 Base URL <small>可留空：沿用主模型地址</small></span>
            <input v-model="visionBaseUrl" class="text-input" maxlength="500" placeholder="留空即沿用主模型 Base URL；也可填 https://dashscope.aliyuncs.com/compatible-mode/v1" aria-label="AI 识图 Base URL" spellcheck="false" />
          </label>
          <label>
            <span class="field-label">识图模型 <small>填了才启用插件；可留空自动用主模型</small></span>
            <input v-model="visionModel" class="text-input" maxlength="160" list="ai-vision-model-suggestions" placeholder="例如 qwen4-max / deepseek-v4.1-flash-1214 / qwen3-vl-plus" aria-label="AI 识图模型" />
            <datalist id="ai-vision-model-suggestions">
              <option v-for="name in visionModelSuggestions" :key="name" :value="name" />
            </datalist>
          </label>
          <label class="span-2">
            <span class="field-label">识图 API Key <small>{{ config?.hasVisionApiKey ? '已保存；留空保持不变' : (config?.visionKeyHint || '可留空沿用同地址主模型 Key') }}</small></span>
            <div class="key-wrap">
              <input
                v-model="visionApiKey"
                class="text-input"
                :type="showVisionKey ? 'text' : 'password'"
                maxlength="500"
                :placeholder="config?.hasVisionApiKey ? '已保存，不在界面回显；需要更换时再输入' : 'sk-…（留空则尝试沿用主模型 Key）'"
                aria-label="AI 识图 API Key"
                autocomplete="off"
                spellcheck="false"
              />
              <button type="button" class="icon-btn" :aria-label="showVisionKey ? '隐藏识图 API Key' : '显示识图 API Key'" @click="showVisionKey = !showVisionKey">
                <EyeOff v-if="showVisionKey" :size="16" />
                <Eye v-else :size="16" />
              </button>
            </div>
          </label>
        </div>
        <p class="key-hint"><Bot :size="13" /> {{ config?.visionKeyHint || '未配置识图插件' }}。识图请求只发送当前保存的画板答案图片、题目与参考答案，不改动成绩。</p>
        <div class="ai-actions">
          <button type="button" class="btn btn-sm btn-primary" :disabled="busy !== null" @click="saveConfig">
            <LoaderCircle v-if="busy === 'save'" :size="14" class="spin" />
            <Save v-else :size="14" />
            保存识图插件
          </button>
          <button type="button" class="btn btn-sm" :disabled="busy !== null" @click="testVisionConnection">
            <LoaderCircle v-if="busy === 'test-vision'" :size="14" class="spin" />
            <Sparkles v-else :size="14" />
            测试识图连接（发红蓝图实测）
          </button>
          <button v-if="config?.hasVisionApiKey" type="button" class="btn btn-sm ai-clear" :disabled="busy !== null" @click="clearVisionKey">
            <Trash2 :size="14" />
            清除识图 Key
          </button>
        </div>
        <p class="vision-test-note">“测试识图连接”会发送一张左红右蓝的测试图：模型必须答出红/蓝两色才算通过，避免“只发文字”的假连通测试；测试不会读取你的画板。</p>
      </section>

      <p v-if="message" class="ai-message"><Check :size="13" /> {{ message }}</p>
      <p v-if="error" class="ai-error"><CircleAlert :size="13" /> {{ error }}</p>
      <p class="ai-disclaimer">
        AI 生成题<strong>永远不会直接进入练习</strong>：它们先进入“题库管理 → 待审核”，只有你逐题核对答案、解析与来源并确认后才入库。
        错题 AI 讲解会与本题、本次错误答案一起发送给所配置的服务商；请勿在自录题中放入个人敏感信息。AI 可能出错，请以标准解析与人工核对为准。
      </p>
    </template>
  </section>
</template>

<style scoped>
.ai-card {
  margin-bottom: 14px;
}

.settings-icon.ai {
  background: #eee9fa;
  color: #6c4eae;
}

.status-chip.off {
  border-color: #e1ccb5;
  background: #fbf1e5;
  color: #8a5c2c;
}

.ai-lead {
  margin: 0 0 11px;
  color: #666f66;
  font-size: 10.5px;
  line-height: 1.8;
}

.ai-loading {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 0;
  color: #8a877c;
  font-size: 11px;
}

.ai-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px 11px;
  margin-top: 8px;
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

.key-wrap {
  display: flex;
  align-items: center;
  gap: 4px;
}

.key-wrap .text-input {
  min-width: 0;
  flex: 1;
  font-family: var(--mono);
  font-size: 11px;
}

.key-hint {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  margin: 8px 0 0;
  color: #8a8477;
  font-size: 10px;
  line-height: 1.65;
}

.key-hint svg {
  flex: 0 0 auto;
  margin-top: 2px;
  color: #7961a8;
}

.ai-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 11px;
}

.ai-clear {
  color: #8e5141;
}

.ai-provider-tag {
  margin-left: auto;
  padding: 2px 8px;
  border: 1px solid #d7cdeb;
  border-radius: 99px;
  background: #f3effa;
  color: #66508f;
  font-size: 9px;
  white-space: nowrap;
}

.vision-plugin {
  margin-top: 14px;
  padding: 13px 14px;
  border: 1px solid #ddd2ee;
  border-radius: 13px;
  background: #fbf8ff;
}

.vision-plugin h4 {
  margin: 0 0 5px;
  color: #5e478c;
  font-family: var(--serif);
  font-size: 14px;
}

.vision-lead {
  margin: 0 0 9px;
  color: #766b87;
  font-size: 10.5px;
  line-height: 1.8;
}

.vision-lead code {
  padding: 1px 4px;
  border-radius: 4px;
  background: #efe8fb;
  color: #5d4789;
  font-family: var(--mono);
  font-size: 9px;
}

.vision-test-note {
  margin: 7px 0 0;
  color: #8b8199;
  font-size: 9px;
  line-height: 1.7;
}

.ai-message,
.ai-error {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  margin: 9px 0 0;
  color: #2d6a50;
  font-size: 10.5px;
  line-height: 1.6;
}

.ai-message svg,
.ai-error svg {
  flex: 0 0 auto;
  margin-top: 2px;
}

.ai-error {
  color: var(--danger);
  overflow-wrap: anywhere;
}

.ai-disclaimer {
  margin: 10px 0 0;
  padding-top: 9px;
  border-top: 1px dashed #ddd4c5;
  color: #8e8678;
  font-size: 10px;
  line-height: 1.75;
}

.ai-disclaimer strong {
  color: #7d5c9e;
}

@media (max-width: 760px) {
  .ai-form-grid {
    grid-template-columns: 1fr;
  }
  .ai-form-grid .span-2 {
    grid-column: span 1;
  }
}
</style>
