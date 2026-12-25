<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { BookMarked, ChevronLeft, ChevronRight, Eye, RotateCcw, Search, Star, Volume2 } from 'lucide-vue-next'
import rawData from '../../../../data/english-vocabulary.json'

interface WordExample { en: string; zh: string; enId: string; zhId: string; form: string }
interface WordEntry {
  id: string
  word: string
  phonetic: string
  partOfSpeech: string[]
  posRaw: string
  translation: string[]
  definition: string
  examples: WordExample[]
  level: 'core' | 'basic'
  source: string
}
interface WordMeta {
  count: number
  title: string
  note: string
  examples: { withExamples: number; withoutExamples: number }
  wordSource: { name: string; license: string; url: string }
  exampleSource: { name: string; license: string; attribution: string; url: string }
  coreCount: number
  basicCount: number
  levels: Record<'core' | 'basic', { label: string; count: number; note: string }>
  vocationalSource?: {
    name: string
    rawEntries: number; singleWords: number; duplicateSingles: number; added: number
    addedCore: number; addedBasic: number; phrasesSkipped: number; note: string
  }
  [key: string]: unknown
}

const data = rawData as unknown as { meta: WordMeta; words: WordEntry[] }
const words = data.words
const STORE_KEY = 'zhisheng.words.v1'
const emit = defineEmits<{ toast: [payload: { type: 'info' | 'success' | 'warning' | 'error'; message: string }] }>()

const initial = (() => {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') as Record<string, unknown>
    const savedLevel: 'core' | 'basic' = parsed.level === 'basic' ? 'basic' : 'core'
    const levelLength = words.filter((entry) => entry.level === savedLevel).length
    return {
      level: savedLevel,
      index: Number.isInteger(parsed.index) && parsed.level ? Math.max(0, Math.min(levelLength - 1, Number(parsed.index))) : 0,
      known: Array.isArray(parsed.known) ? (parsed.known as string[]) : [],
      learning: Array.isArray(parsed.learning) ? (parsed.learning as string[]) : [],
      favorites: Array.isArray(parsed.favorites) ? (parsed.favorites as string[]) : []
    }
  } catch {
    return { level: 'core' as const, index: 0, known: [] as string[], learning: [] as string[], favorites: [] as string[] }
  }
})()
const index = ref(initial.index)
const level = ref<'core' | 'basic'>(initial.level)
const known = ref<string[]>(initial.known)
const learning = ref<string[]>(initial.learning)
const favoriteIds = ref<string[]>(initial.favorites)
const mode = ref<'study' | 'list'>('study')
const revealed = ref(false)
const search = ref('')
const speechMessage = ref('')

const activeWords = computed(() => words.filter((entry) => entry.level === level.value))
const current = computed(() => activeWords.value[Math.max(0, Math.min(activeWords.value.length - 1, index.value))])
const knownSet = computed(() => new Set(known.value))
const learningSet = computed(() => new Set(learning.value))
const favoriteSet = computed(() => new Set(favoriteIds.value))
const isKnown = computed(() => knownSet.value.has(current.value.id))
const isLearning = computed(() => learningSet.value.has(current.value.id))
const isFavorite = computed(() => favoriteSet.value.has(current.value.id))
const progress = computed(() => {
  const levelIds = new Set(activeWords.value.map((entry) => entry.id))
  return Math.round((known.value.filter((id) => levelIds.has(id)).length / Math.max(1, activeWords.value.length)) * 100)
})
const filtered = computed(() => {
  const query = search.value.trim().toLowerCase()
  const results: { word: WordEntry; index: number }[] = []
  for (let i = 0; i < activeWords.value.length; i += 1) {
    const entry = activeWords.value[i]
    if (query && !`${entry.word} ${entry.translation.join(' ')} ${entry.partOfSpeech.join(' ')}`.toLowerCase().includes(query)) continue
    results.push({ word: entry, index: i })
    if (results.length >= 120) break
  }
  return results
})

function save(): void {
  localStorage.setItem(STORE_KEY, JSON.stringify({
    level: level.value,
    index: index.value,
    known: known.value,
    learning: learning.value,
    favorites: favoriteIds.value
  }))
}

function go(delta: number): void {
  index.value = (index.value + delta + activeWords.value.length) % activeWords.value.length
  revealed.value = false
  speechMessage.value = ''
  window.speechSynthesis?.cancel()
  save()
}

function setLevel(next: 'core' | 'basic'): void {
  if (level.value === next) return
  level.value = next
  index.value = 0
  revealed.value = false
  search.value = ''
  speechMessage.value = ''
  window.speechSynthesis?.cancel()
  save()
}

function mark(kind: 'known' | 'learning'): void {
  const id = current.value.id
  if (kind === 'known') {
    if (!knownSet.value.has(id)) known.value = [...known.value, id]
    learning.value = learning.value.filter((item) => item !== id)
  } else {
    if (!learningSet.value.has(id)) learning.value = [...learning.value, id]
    known.value = known.value.filter((item) => item !== id)
  }
  save()
  go(1)
}

function toggleFavorite(): void {
  const id = current.value.id
  favoriteIds.value = favoriteSet.value.has(id) ? favoriteIds.value.filter((item) => item !== id) : [...favoriteIds.value, id]
  save()
}

async function speak(accent: 'us' | 'uk'): Promise<void> {
  const word = current.value.word
  speechMessage.value = `正在朗读 ${word}（${accent === 'uk' ? '英式' : '美式'}；若系统未安装对应口音，会自动使用可用的英语语音）…`
  try {
    const ok = await window.studyApi.speakWord(word, accent)
    speechMessage.value = ok ? '' : '系统没有可用的英语语音包，朗读失败。请安装 Windows 英语语音（文本转语音）后重试。'
  } catch {
    speechMessage.value = '系统朗读调用失败；可以稍后重试或使用系统词典。'
  }
}

function showWord(wordIndex: number): void {
  index.value = wordIndex
  revealed.value = true
  mode.value = 'study'
  speechMessage.value = ''
  save()
}

function resetProgress(): void {
  if (!window.confirm('确定清空背单词进度（掌握、生词、收藏）吗？词库和技巧库不会删除。')) return
  known.value = []
  learning.value = []
  favoriteIds.value = []
  index.value = 0
  revealed.value = false
  save()
  emit('toast', { type: 'info', message: '背单词进度已清空。' })
}

onMounted(() => {
  // Speech synthesis can be late to populate voices; the click handler also reads
  // them each time, so no warm-up is required.
  if (!Array.isArray(initial.known)) save()
})
onBeforeUnmount(() => window.speechSynthesis?.cancel())
</script>

<template>
  <div class="page-shell words-page">
    <header class="page-heading">
      <div>
        <p class="page-kicker">VOCABULARY · 背单词</p>
        <h1 class="page-title">{{ level === 'core' ? '专升本核心英语' : '小学基础英语' }} <span class="word-count">{{ activeWords.length }}</span> 词</h1>
        <p class="page-desc">看单词 → 回忆中文 → 显示释义和<strong>双语例句</strong> → 标记认识/不认识。支持<strong>美音/英音朗读</strong>、音标、词性、中译和来源标注；<strong>小学基础词汇已单独分区</strong>，不会混在核心词里。</p>
      </div>
      <div class="mode-switch" role="tablist" aria-label="背单词模式">
        <button type="button" :class="{ active: mode === 'study' }" @click="mode = 'study'"><BookMarked :size="13" /> 背单词</button>
        <button type="button" :class="{ active: mode === 'list' }" @click="mode = 'list'"><Search :size="13" /> 词表搜索</button>
      </div>
    </header>

    <div class="level-switch" role="tablist" aria-label="词汇分层">
      <button type="button" :class="{ active: level === 'core' }" @click="setLevel('core')"><span>核心词汇</span><b>{{ data.meta.levels.core.count }}</b></button>
      <button type="button" :class="{ active: level === 'basic' }" @click="setLevel('basic')"><span>小学基础词汇</span><b>{{ data.meta.levels.basic.count }}</b></button>
      <small>{{ level === 'core' ? '专升本 / 高职高专扩展词汇' : '按小学常见教材主题整理 · 非官方词表' }}</small>
    </div>

    <section class="vocab-stats">
      <span><b>{{ known.length }}</b> 已掌握</span>
      <span><b>{{ learning.length }}</b> 生词</span>
      <span><b>{{ favoriteIds.length }}</b> 收藏</span>
      <span class="vocab-progress"><i :style="{ width: `${progress}%` }"></i><em>{{ progress }}%</em></span>
    </section>

    <template v-if="mode === 'study'">
      <section class="word-card">
        <header class="word-card-head">
          <span class="word-pos">{{ current.partOfSpeech.join(' / ') }} <small v-if="current.posRaw">{{ current.posRaw }}</small></span>
          <span class="word-index">第 {{ index + 1 }} / {{ activeWords.length }} 个</span>
        </header>
        <div class="word-main">
          <h2>{{ current.word }}</h2>
          <p v-if="current.phonetic" class="word-phonetic">/{{ current.phonetic }}/</p>
          <p v-else class="word-phonetic word-phonetic-missing">音标暂缺</p>
          <div class="word-audio">
            <button type="button" class="btn btn-sm" @click="speak('us')"><Volume2 :size="14" /> 美音</button>
            <button type="button" class="btn btn-sm" @click="speak('uk')"><Volume2 :size="14" /> 英音</button>
            <button type="button" class="fav-word" :class="{ active: isFavorite }" :aria-label="isFavorite ? '取消收藏单词' : '收藏单词'" @click="toggleFavorite"><Star :size="15" /> {{ isFavorite ? '已收藏' : '收藏' }}</button>
            <span v-if="speechMessage" class="speech-message">{{ speechMessage }}</span>
          </div>
        </div>
        <div class="word-rule"></div>
        <div v-if="!revealed" class="word-hidden">
          <p>先在心里回忆它的中文意思和用法，再点下面按钮核对。</p>
          <button type="button" class="btn btn-primary" @click="revealed = true"><Eye :size="15" /> 显示中文释义、词性和例句</button>
        </div>
        <div v-else class="word-revealed">
          <div class="word-translation"><p v-for="line in current.translation" :key="line">{{ line }}</p></div>
          <p v-if="current.definition" class="word-definition"><b>英文释义</b>{{ current.definition }}</p>
          <div class="word-examples">
            <p class="examples-label">双语例句 <small>来自 Tatoeba</small></p>
            <template v-if="current.examples.length">
              <blockquote v-for="example in current.examples" :key="example.enId + example.en">
                <p>{{ example.en }}</p>
                <p class="example-zh">{{ example.zh }}</p>
                <small>#{{ example.enId }} · 词形 {{ example.form }}</small>
              </blockquote>
            </template>
            <p v-else class="no-example">这个词暂时没有匹配到双语例句，可先看英文释义和中文释义。</p>
          </div>
        </div>
        <footer class="word-actions">
          <button type="button" class="btn btn-sm" @click="go(-1)"><ChevronLeft :size="15" /> 上一个</button>
          <button type="button" class="btn btn-sm" @click="go(1)">跳过 <ChevronRight :size="15" /></button>
          <button type="button" class="btn btn-sm learning-btn" @click="mark('learning')">不认识，加入生词</button>
          <button type="button" class="btn btn-sm primary-word-btn" @click="mark('known')">认识，标记已掌握</button>
        </footer>
        <p class="word-status"><span v-if="isKnown">当前词已标为“已掌握”</span><span v-else-if="isLearning">当前词在“生词”中</span><span v-else>尚未标记；先看释义再决定</span></p>
      </section>
    </template>

    <template v-else>
      <section class="word-list-panel">
        <label class="word-search"><Search :size="15" /><input v-model="search" type="search" placeholder="搜索英文单词或中文释义，例如 limit、极限、动词…" aria-label="搜索英语单词" autofocus /></label>
        <p class="word-list-hint">显示 {{ filtered.length }} 条{{ filtered.length >= 120 ? '（最多显示前 120 条，可输入关键词缩小范围）' : '' }}；点击任意词进入背诵卡。</p>
        <div class="word-table">
          <button v-for="item in filtered" :key="item.word.id" type="button" class="word-row" @click="showWord(item.index)">
            <span class="word-row-index">{{ String(item.index + 1).padStart(4, '0') }}</span>
            <span class="word-row-word">{{ item.word.word }} <small v-if="item.word.phonetic">/{{ item.word.phonetic }}/</small><small v-else>音标暂缺</small></span>
            <span class="word-row-pos">{{ item.word.partOfSpeech.join(' / ') }}</span>
            <span class="word-row-trans">{{ item.word.translation.join('；') }}</span>
            <span class="word-row-mark">{{ knownSet.has(item.word.id) ? '已掌握' : learningSet.has(item.word.id) ? '生词' : '' }}</span>
          </button>
          <p v-if="filtered.length === 0" class="empty-word-search">没有匹配的单词，试试只输入词根或中文。</p>
        </div>
      </section>
    </template>

    <section class="word-provenance">
      <p><b>词库说明</b>{{ data.meta.note }}</p>
      <p v-if="data.meta.vocationalSource"><b>新增词源</b>{{ data.meta.vocationalSource.name }}（用户提供，OCR 识别）；共 {{ data.meta.vocationalSource.rawEntries }} 条，单字词 {{ data.meta.vocationalSource.singleWords }} 个，已有重复 {{ data.meta.vocationalSource.duplicateSingles }} 个，新增 {{ data.meta.vocationalSource.added }} 个（核心 {{ data.meta.vocationalSource.addedCore }}，基础 {{ data.meta.vocationalSource.addedBasic }}）；{{ data.meta.vocationalSource.phrasesSkipped }} 条短语/词组未并入单词卡。</p>
      <p><b>词条来源</b>{{ data.meta.wordSource.name }} · {{ data.meta.wordSource.license }}。 <b>例句来源</b>{{ data.meta.exampleSource.name }} · {{ data.meta.exampleSource.license }}；Tatoeba 贡献者，例句保留句子编号。英语例句为原句，中文翻译可能为繁体。当前 {{ data.meta.examples.withExamples }} 词有例句，{{ data.meta.examples.withoutExamples }} 词暂无例句。</p>
      <div class="words-foot-actions"><button type="button" class="btn btn-sm" @click="resetProgress"><RotateCcw :size="13" /> 清空背词进度</button><span>学习记录只在本机 localStorage；不会上传。</span></div>
    </section>
  </div>
</template>

<style scoped>
.words-page { overflow-y: auto; }
.word-count { color: #b0874d; font-family: var(--mono); font-size: .72em; }
.mode-switch { display: flex; align-items: center; gap: 4px; padding: 4px; border: 1px solid #d9cbb4; border-radius: 10px; background: #f8f2e6; flex: 0 0 auto; }
.mode-switch button { display: inline-flex; align-items: center; gap: 4px; min-height: 30px; padding: 4px 9px; border: 0; border-radius: 7px; background: transparent; color: #87765e; font-size: 10.5px; }
.mode-switch button.active { background: #fffdf8; color: #3e5c4d; font-weight: 700; box-shadow: 0 1px 4px rgba(70, 52, 29, .08); }
.level-switch { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
.level-switch button { display: inline-flex; align-items: baseline; gap: 6px; min-height: 35px; padding: 5px 12px; border: 1px solid #d9cbb4; border-radius: 9px; background: #fbf7ef; color: #8b795f; font-size: 10.5px; }
.level-switch button b { color: #987344; font-family: var(--mono); font-size: 9.5px; }
.level-switch button.active { border-color: #7d9f8b; background: #eef6ef; color: #345644; font-weight: 700; }
.level-switch small { margin-left: 4px; color: #a49580; font-size: 9px; }
.word-phonetic-missing { color: #a79a88; font-family: inherit; font-size: 12px; font-weight: 500; }
.vocab-stats { display: flex; align-items: center; gap: 13px; margin-bottom: 11px; padding: 9px 12px; border: 1px solid #ddd2c0; border-radius: 10px; background: #fbf7ef; color: #897b68; font-size: 10px; }
.vocab-stats b { margin-right: 2px; color: #3d5c4c; font-family: var(--serif); font-size: 17px; }
.vocab-progress { position: relative; height: 7px; flex: 1; min-width: 80px; overflow: hidden; border-radius: 99px; background: #e7dccb; }
.vocab-progress i { display: block; height: 100%; border-radius: inherit; background: #6c9b82; }
.vocab-progress em { position: absolute; right: 4px; top: -2px; color: #fffdf8; font-size: 7px; font-style: normal; }
.word-card { padding: 18px 22px 14px; border: 1px solid var(--line); border-radius: 14px; background: #fffdf8; box-shadow: 0 4px 18px rgba(70, 52, 29, .04); }
.word-card-head { display: flex; align-items: center; justify-content: space-between; color: #8e7c62; font-family: var(--mono); font-size: 9px; }
.word-pos { padding: 3px 8px; border-radius: 5px; background: #e7efe8; color: #326250; font-family: var(--sans); font-size: 10px; font-weight: 700; }
.word-pos small { margin-left: 4px; color: #8da28e; font-weight: 400; }
.word-main { display: flex; align-items: baseline; flex-wrap: wrap; column-gap: 13px; row-gap: 3px; margin-top: 12px; }
.word-main h2 { margin: 0; color: #28483c; font-family: var(--serif); font-size: 42px; line-height: 1.15; letter-spacing: .01em; }
.word-phonetic { margin: 0; color: #967b52; font-family: var(--mono); font-size: 14px; }
.word-audio { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-left: auto; }
.fav-word { display: inline-flex; align-items: center; gap: 3px; min-height: 28px; padding: 3px 7px; border: 1px solid #dccdb5; border-radius: 7px; background: #fffaf1; color: #957246; font-size: 10px; }
.fav-word.active { border-color: #caaa6e; background: #fcf0d9; color: #80581e; }
.speech-message { width: 100%; color: #9b8e7a; font-size: 9px; text-align: right; }
.word-rule { height: 1px; margin: 13px 0; background: linear-gradient(90deg, #e8dcc9, transparent); }
.word-hidden { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0 14px; color: #8e806c; font-size: 11px; }
.word-hidden p { margin: 0; }
.word-revealed { padding-top: 1px; }
.word-translation p { margin: 4px 0; color: #314c40; font-family: var(--serif); font-size: 17px; line-height: 1.65; }
.word-definition { margin: 9px 0 0; color: #817560; font-size: 11px; line-height: 1.8; }
.word-definition b { margin-right: 7px; color: #917549; font-family: var(--mono); font-size: 9px; }
.word-examples { margin-top: 12px; padding-top: 9px; border-top: 1px dashed #e3d8c6; }
.examples-label { margin: 0 0 5px; color: #7c6b53; font-family: var(--serif); font-size: 12px; font-weight: 700; }
.examples-label small { margin-left: 4px; color: #aa9b85; font-family: var(--sans); font-size: 9px; font-weight: 400; }
.word-examples blockquote { margin: 0 0 8px; padding: 8px 11px; border-left: 3px solid #9dbda9; border-radius: 0 8px 8px 0; background: #f5f9f4; }
.word-examples blockquote p { margin: 0; color: #3f574b; font-size: 12px; line-height: 1.7; }
.word-examples .example-zh { color: #7f7462; font-size: 11px; }
.word-examples blockquote small { display: block; margin-top: 2px; color: #b1a28c; font-family: var(--mono); font-size: 8px; }
.no-example { margin: 0 0 8px; padding: 9px 10px; border-radius: 7px; background: #faf5eb; color: #8d7e68; font-size: 10px; line-height: 1.8; }
.word-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 8px; }
.word-actions .btn { min-height: 32px; font-size: 10px; }
.learning-btn { border-color: #d5b1a0; background: #fbefe7; color: #8b4d36; }
.primary-word-btn { border-color: #397563; background: #3f7b68; color: #fff9ea; }
.word-status { margin: 9px 0 0; color: #a1917c; font-size: 9.5px; }
.word-list-panel { border: 1px solid var(--line); border-radius: 13px; background: #fffdf8; overflow: hidden; }
.word-search { display: flex; align-items: center; gap: 7px; margin: 12px 13px 0; padding: 7px 10px; border: 1px solid #dbcfba; border-radius: 8px; background: #fffefa; color: #9a8a72; }
.word-search input { width: 100%; border: 0; outline: 0; background: transparent; color: #3d5044; font-size: 12px; }
.word-list-hint { margin: 6px 14px 8px; color: #9e907b; font-size: 9px; }
.word-table { display: flex; max-height: 560px; flex-direction: column; overflow-y: auto; border-top: 1px solid #eee5d8; }
.word-row { display: grid; grid-template-columns: 40px 185px 80px minmax(0, 1fr) 44px; align-items: center; gap: 8px; width: 100%; min-height: 36px; padding: 6px 13px; border-bottom: 1px solid #f0e9dd; background: transparent; color: #55604f; text-align: left; }
.word-row:hover { background: #f8f3e9; }
.word-row-index { color: #b0a28d; font-family: var(--mono); font-size: 8px; }
.word-row-word { color: #345345; font-family: var(--serif); font-size: 14px; font-weight: 700; }
.word-row-word small { color: #9f8b70; font-family: var(--mono); font-size: 9px; font-weight: 400; }
.word-row-pos { color: #907e64; font-size: 9px; }
.word-row-trans { overflow: hidden; color: #7c7364; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.word-row-mark { color: #67927a; font-size: 9px; text-align: right; }
.empty-word-search { padding: 26px 15px; color: #978a76; font-size: 11px; text-align: center; }
.word-provenance { margin-top: 13px; padding: 12px 14px; border: 1px solid #e2d7c4; border-radius: 11px; background: #fbf6eb; color: #8d7e68; font-size: 9.5px; line-height: 1.8; }
.word-provenance p { margin: 0 0 4px; overflow-wrap: anywhere; }
.word-provenance b { margin-right: 5px; color: #7e6848; }
.words-foot-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 9px; margin-top: 7px; }
.words-foot-actions .btn { min-height: 29px; font-size: 9.5px; }
@media (max-width: 1000px) { .word-row { grid-template-columns: 35px 155px 75px minmax(0, 1fr) 38px; } .word-audio { margin-left: 0; width: 100%; } }
</style>
