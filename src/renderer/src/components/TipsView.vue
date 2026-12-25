<script setup lang="ts">
import { computed, onActivated, onMounted, ref } from 'vue'
import { Bookmark, BookmarkCheck, CircleAlert, Lightbulb, Search, Shuffle, Star } from 'lucide-vue-next'
import { SUBJECTS } from '@shared/catalog'
import MathContent from './MathContent.vue'
import rawTips from '../../../../data/study-tips.json'
import rawTipChapters from '../../../../data/study-tip-chapters.json'

interface StudyTip {
  id: string
  subject: 'math' | 'english' | 'computer' | 'chinese'
  chapter: string
  category: string
  title: string
  content: string
  mnemonic: string
  example: string
  caution: string
  keywords: string[]
  difficulty: number
  source: string
  verified: boolean
}

const baseTips = rawTips as StudyTip[]
const userTips = ref<StudyTip[]>([])
const tips = computed<StudyTip[]>(() => [...baseTips, ...userTips.value])
const tipChapters = rawTipChapters as Record<StudyTip['subject'], string[]>
const search = ref('')
const subjectFilter = ref<'all' | StudyTip['subject']>('all')
const chapterFilter = ref('all')
const onlyFavorites = ref(false)
const favoriteIds = ref<string[]>([])
const highlightedId = ref<string | null>(null)
const FAVORITES_KEY = 'zhisheng.tips.favorites.v1'

const subjectTabs = computed(() => [
  { code: 'all' as const, label: '全部' },
  ...SUBJECTS.map((subject) => ({ code: subject.code as StudyTip['subject'], label: subject.shortName }))
])

const categoryFilter = ref('all')

function chapterKey(subject: StudyTip['subject'], chapter: string): string {
  return `${subject}::${chapter}`
}

const chapterOptions = computed(() => {
  const subjects = subjectFilter.value === 'all'
    ? (SUBJECTS.map((subject) => subject.code) as StudyTip['subject'][])
    : [subjectFilter.value]
  return subjects.flatMap((subject) => [...new Set([...(tipChapters[subject] ?? []), ...tips.value.filter((tip) => tip.subject === subject).map((tip) => tip.chapter)])].map((chapter) => ({
    key: chapterKey(subject, chapter),
    subject,
    chapter,
    count: tips.value.filter((tip) => tip.subject === subject && tip.chapter === chapter).length,
  }))).filter((item) => item.count > 0)
})

const categoryOptions = computed(() => {
  const source = tips.value.filter((tip) => {
    if (subjectFilter.value !== 'all' && tip.subject !== subjectFilter.value) return false
    if (chapterFilter.value !== 'all' && chapterKey(tip.subject, tip.chapter) !== chapterFilter.value) return false
    return true
  })
  return [...new Set(source.map((tip) => tip.category))]
})

function loadFavorites(): void {
  try {
    const parsed = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? '[]') as unknown
    favoriteIds.value = Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    favoriteIds.value = []
  }
}

async function loadUserTips(): Promise<void> {
  try {
    const rows = await window.studyApi.listUserTips()
    userTips.value = rows.map((row) => ({
      id: row.id,
      subject: row.subject,
      chapter: row.chapter,
      category: row.category,
      title: row.title,
      content: row.content,
      mnemonic: row.mnemonic,
      example: row.example,
      caution: row.caution,
      keywords: row.keywords,
      difficulty: row.difficulty,
      source: row.source,
      verified: row.verified
    }))
  } catch {
    userTips.value = []
  }
}

function toggleFavorite(id: string): void {
  if (favoriteIds.value.includes(id)) favoriteIds.value = favoriteIds.value.filter((item) => item !== id)
  else favoriteIds.value = [...favoriteIds.value, id]
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(favoriteIds.value))
}

const filtered = computed(() => {
  const query = search.value.trim().toLowerCase()
  return tips.value.filter((tip) => {
    if (subjectFilter.value !== 'all' && tip.subject !== subjectFilter.value) return false
    if (chapterFilter.value !== 'all' && chapterKey(tip.subject, tip.chapter) !== chapterFilter.value) return false
    if (categoryFilter.value !== 'all' && tip.category !== categoryFilter.value) return false
    if (onlyFavorites.value && !favoriteIds.value.includes(tip.id)) return false
    if (!query) return true
    return [tip.title, tip.chapter, tip.category, tip.content, tip.mnemonic, tip.example, tip.caution, tip.keywords.join(' ')]
      .join(' ')
      .toLowerCase()
      .includes(query)
  })
})

const groupedFiltered = computed(() => {
  const subjects = subjectFilter.value === 'all'
    ? (SUBJECTS.map((subject) => subject.code) as StudyTip['subject'][])
    : [subjectFilter.value]
  return subjects.flatMap((subject) => [...new Set([...(tipChapters[subject] ?? []), ...tips.value.filter((tip) => tip.subject === subject).map((tip) => tip.chapter)])].flatMap((chapter) => {
    const chapterTips = filtered.value.filter((tip) => tip.subject === subject && tip.chapter === chapter)
    if (!chapterTips.length) return []
    const typeMap = new Map<string, StudyTip[]>()
    for (const tip of chapterTips) {
      if (!typeMap.has(tip.category)) typeMap.set(tip.category, [])
      typeMap.get(tip.category)?.push(tip)
    }
    const types = [...typeMap.entries()].map(([category, tips]) => ({
      key: `${subject}::${chapter}::${category}`,
      category,
      tips
    }))
    return [{ key: chapterKey(subject, chapter), subject, chapter, tips: chapterTips, types }]
  }))
})

function setSubject(subject: 'all' | StudyTip['subject']): void {
  subjectFilter.value = subject
  chapterFilter.value = 'all'
  categoryFilter.value = 'all'
}

function pickRandom(): void {
  if (filtered.value.length === 0) return
  const chosen = filtered.value[Math.floor(Math.random() * filtered.value.length)]
  highlightedId.value = chosen.id
  requestAnimationFrame(() => {
    document.getElementById(`tip-${chosen.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  })
}

function subjectLabel(code: StudyTip['subject']): string {
  return SUBJECTS.find((subject) => subject.code === code)?.shortName ?? code
}

onMounted(() => {
  loadFavorites()
  void loadUserTips()
})
onActivated(() => {
  void loadUserTips()
})
</script>

<template>
  <div class="page-shell tips-page">
    <header class="page-heading">
      <div>
        <p class="page-kicker">MEMORIZE &amp; APPLY · 解题技巧库</p>
        <h1 class="page-title">能直接背的公式、口诀与判断规则</h1>
        <p class="page-desc">四科解题技巧卡片：先背核心结论，再看什么时候用、一个原例和易错提醒。全库按“学科 → 题库章节 → 考点专题”归类，数学含函数、极限、导数、积分、几何、多元、级数、微分方程与学习应试；<strong>同一类型的技巧放在同一个框里，框内用带 ◆ 的虚线分隔</strong>。比如图一的极限题：当 x→0 时，1−cos x 与 x²/2 等价，sin 3x 与 3x 等价，所以原式 = (x²/2)/(3x²) = 1/6。</p>
      </div>
      <button class="btn" type="button" :disabled="filtered.length === 0" @click="pickRandom"><Shuffle :size="15" /> 抽一张背</button>
    </header>

    <section class="tips-query">
      <label class="tips-search"><Search :size="16" /><input v-model="search" type="search" placeholder="搜索：等价无穷小、1-cos x、主谓一致、SQL…" aria-label="搜索解题技巧" /></label>
      <div class="tips-subjects">
        <button v-for="item in subjectTabs" :key="item.code" type="button" :class="{ active: subjectFilter === item.code }" @click="setSubject(item.code)">{{ item.label }}</button>
      </div>
      <div class="tips-secondary">
        <label><span>章节</span><select v-model="chapterFilter" aria-label="技巧章节" @change="categoryFilter = 'all'"><option value="all">全部章节</option><option v-for="item in chapterOptions" :key="item.key" :value="item.key">{{ subjectLabel(item.subject) }} · {{ item.chapter }}（{{ item.count }}）</option></select></label>
        <label><span>考点</span><select v-model="categoryFilter" aria-label="技巧分类"><option value="all">全部考点</option><option v-for="category in categoryOptions" :key="category" :value="category">{{ category }}</option></select></label>
        <button type="button" class="tip-fav-filter" :class="{ active: onlyFavorites }" @click="onlyFavorites = !onlyFavorites"><Star :size="14" /> 只看收藏 {{ favoriteIds.length }}</button>
        <span class="tips-count">共 {{ tips.length }} 条 · 当前显示 {{ filtered.length }} 条</span>
      </div>
    </section>

    <section class="tip-callout">
      <div class="callout-mark"><Lightbulb :size="22" /></div>
      <div>
        <strong>背结论，不背题：等价无穷小不能随便跨加减用</strong>
        <p>在乘积、商中可对因式作等价替换；加减项在替换后主项抵消或系数相加为 0 时，必须改用泰勒展开或洛必达。例如 sin x − x 与 −x³/6 等价，不能写成 x − x = 0。技巧卡里每条都会标注适用条件和易错点。</p>
      </div>
    </section>

    <div v-if="filtered.length === 0" class="tips-empty">
      <CircleAlert :size="24" />
      <strong>没有匹配的技巧卡片</strong>
      <p>试试清空搜索、切换科目，或取消“只看收藏”。</p>
    </div>
    <div v-else class="tips-grid">
      <template v-for="group in groupedFiltered" :key="group.key">
        <h2 class="tip-chapter-heading" :data-tip-chapter-group="group.key">
          <span>{{ subjectLabel(group.subject) }} · {{ group.chapter }}</span>
          <small>{{ group.tips.length }} 条</small>
        </h2>
        <section
          v-for="type in group.types"
          :key="type.key"
          class="tip-type-box"
          :class="`subject-${group.subject}`"
          :data-tip-type="type.category"
        >
          <header class="tip-type-heading">
            <span class="tip-type-dot" aria-hidden="true" />
            <h3>{{ type.category }}</h3>
            <small>{{ type.tips.length }} 条技巧</small>
          </header>
          <div class="tip-type-items">
            <article v-for="tip in type.tips" :id="`tip-${tip.id}`" :key="tip.id" class="tip-card" :class="[`subject-${tip.subject}`, { highlighted: highlightedId === tip.id }]">
              <header>
                <span class="tip-subject">{{ subjectLabel(tip.subject) }}</span>
                <span v-if="tip.source === 'user_image'" class="tip-image-badge">图片入库</span>
                <button type="button" class="tip-star" :aria-label="favoriteIds.includes(tip.id) ? '取消收藏这条技巧' : '收藏这条技巧'" :title="favoriteIds.includes(tip.id) ? '取消收藏' : '收藏'" @click="toggleFavorite(tip.id)">
                  <BookmarkCheck v-if="favoriteIds.includes(tip.id)" :size="16" /><Bookmark v-else :size="16" />
                </button>
              </header>
              <h2>{{ tip.title }}</h2>
              <div class="tip-content"><MathContent :text="tip.content" /></div>
              <div v-if="tip.mnemonic" class="tip-mnemonic"><span>背法 / 用法</span><p><MathContent :text="tip.mnemonic" /></p></div>
              <div v-if="tip.example" class="tip-example"><span>例</span><p><MathContent :text="tip.example" /></p></div>
              <div class="tip-caution"><span>易错</span><p><MathContent :text="tip.caution" /></p></div>
              <footer><span v-for="keyword in tip.keywords.slice(0, 4)" :key="keyword">#{{ keyword }}</span><em>难度 {{ tip.difficulty }}/5</em></footer>
            </article>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>

<style scoped>
.tips-page { overflow-y: auto; }
.tip-image-badge { margin-left: 5px; padding: 1px 6px; border-radius: 999px; background: #eaf4ef; color: #2d6b59; font-size: 9px; font-weight: 700; vertical-align: middle; }
.tips-query { margin-bottom: 12px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 13px; background: rgba(255, 254, 250, .86); }
.tips-search { display: flex; align-items: center; gap: 7px; padding: 7px 9px; border: 1px solid #dbd1c1; border-radius: 9px; background: #fffefa; color: #9a8b77; }
.tips-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: #3e4c44; font-size: 12px; }
.tips-subjects { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 9px; }
.tips-subjects button { padding: 4px 10px; border: 1px solid transparent; border-radius: 99px; color: #7e735f; font-size: 10.5px; }
.tips-subjects button.active { border-color: #a68d65; background: #f7efe0; color: #5d4526; font-weight: 700; }
.tips-secondary { display: flex; align-items: center; flex-wrap: wrap; gap: 9px; margin-top: 9px; color: #8e826f; font-size: 9.5px; }
.tips-secondary label { display: flex; align-items: center; gap: 4px; }
.tips-secondary select { padding: 3px 5px; border: 1px solid #d9cebc; border-radius: 6px; background: #fffdf8; font-size: 10px; color: #665843; }
.tip-fav-filter { display: inline-flex; align-items: center; gap: 3px; padding: 4px 8px; border: 1px solid #ddd1bf; border-radius: 7px; color: #84765f; font-size: 10px; }
.tip-fav-filter.active { border-color: #b69860; background: #faf1df; color: #6a5027; }
.tips-count { margin-left: auto; color: #a1937f; font-family: var(--mono); font-size: 9px; }
.tip-callout { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 14px; padding: 12px 14px; border: 1px solid #d7c7aa; border-radius: 12px; background: linear-gradient(100deg, #fbf4e5, #fdf9f1); }
.callout-mark { display: inline-flex; width: 34px; height: 34px; align-items: center; justify-content: center; flex: 0 0 auto; border-radius: 9px 9px 9px 3px; background: #d7b77f; color: #453b28; }
.tip-callout strong { display: block; color: #5c4a30; font-family: var(--serif); font-size: 13px; }
.tip-callout p { margin: 4px 0 0; color: #807157; font-size: 10.5px; line-height: 1.8; }
.tips-empty { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 55px 20px; color: #9a8d7b; }
.tips-empty strong { font-family: var(--serif); color: #776c5b; font-size: 16px; }
.tips-empty p { margin: 0; font-size: 10px; }
.tips-grid { display: flex; flex-direction: column; gap: 14px; align-items: stretch; }
.tip-card { position: relative; padding: 14px 15px; border: 1px solid #dfd5c5; border-top: 3px solid #b69a6e; border-radius: 12px; background: #fffdf8; box-shadow: 0 3px 14px rgba(78, 61, 35, .04); scroll-margin-top: 20px; }
.tip-card.subject-math { border-top-color: #4d8a7d; }
.tip-card.subject-english { border-top-color: #668bb4; }
.tip-card.subject-computer { border-top-color: #8d76ae; }
.tip-card.subject-chinese { border-top-color: #b98555; }
.tip-card.highlighted { box-shadow: 0 0 0 3px rgba(197, 153, 81, .25); }
.tip-chapter-heading { grid-column: 1 / -1; display: flex; align-items: baseline; gap: 8px; margin: 6px 0 -3px; padding: 6px 2px 5px; border-bottom: 1px solid #d8c9b1; color: #4e5e52; font-family: var(--serif); font-size: 17px; }
.tip-chapter-heading small { margin-left: auto; color: #a08f79; font-family: var(--mono); font-size: 9px; font-weight: 400; }
.tip-card > header { display: flex; align-items: center; gap: 5px; }
.tip-subject { padding: 2px 6px; border-radius: 4px; background: #eaf0ed; color: #4e6a60; font-size: 9px; font-weight: 700; }
.subject-english .tip-subject { background: #e8eef5; color: #516d8b; }
.subject-computer .tip-subject { background: #ece7f4; color: #675486; }
.subject-chinese .tip-subject { background: #f4e9dc; color: #7c5e3e; }
.tip-category { color: #a19179; font-size: 9.5px; }
.tip-star { margin-left: auto; color: #ad8c55; }
.tip-card h2 { margin: 8px 0 5px; color: #3f4d45; font-family: var(--serif); font-size: 18px; }
.tip-content { padding: 10px 11px; border-left: 3px solid #b7c9bf; border-radius: 0 8px 8px 0; background: #f7faf6; color: #31463d; font-size: 13px; line-height: 1.95; }
.tip-content :deep(.math-content) { line-height: 1.95; }
.tip-mnemonic, .tip-example, .tip-caution { margin-top: 7px; font-size: 10.5px; line-height: 1.8; }
.tip-mnemonic > span, .tip-example > span, .tip-caution > span { display: inline-block; min-width: 27px; margin-right: 3px; padding: 1px 5px; border-radius: 4px; font-size: 9px; font-weight: 700; }
.tip-mnemonic > span { background: #eef3e8; color: #5f7654; }.tip-mnemonic p, .tip-example p, .tip-caution p { display: inline; margin: 0; color: #6e6b5e; }
.tip-example > span { background: #f2eadf; color: #86683c; }.tip-example { color: #746b5e; }
.tip-caution > span { background: #fbede7; color: #964c36; }.tip-caution { padding: 7px 9px; border-radius: 7px; background: #fdf8f4; color: #755e51; }
.tip-caution p { color: #7d6558; }
.tip-card > footer { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 7px; margin-top: 9px; padding-top: 7px; border-top: 1px dashed #e4d9c8; }
.tip-card footer span { color: #a08f79; font-size: 9px; }
.tip-card footer em { margin-left: auto; color: #b0a18a; font-family: var(--mono); font-size: 8.5px; font-style: normal; }
.tip-type-box { overflow: hidden; border: 1px solid #dfd5c5; border-radius: 14px; background: #fffdf8; box-shadow: 0 3px 14px rgba(78, 61, 35, .04); --type-accent: #b69a6e; }
.tip-type-box.subject-math { --type-accent: #4d8a7d; }
.tip-type-box.subject-english { --type-accent: #668bb4; }
.tip-type-box.subject-computer { --type-accent: #8d76ae; }
.tip-type-box.subject-chinese { --type-accent: #b98555; }
.tip-type-heading { display: flex; align-items: center; gap: 8px; margin: 0; padding: 10px 15px; border-bottom: 1px solid #eadfce; background: linear-gradient(180deg, #fffaf2, #fdf8ef); }
.tip-type-heading h3 { margin: 0; color: #4b5b50; font-family: var(--serif); font-size: 16px; }
.tip-type-dot { flex: 0 0 auto; width: 8px; height: 8px; border-radius: 50%; background: var(--type-accent); }
.tip-type-heading small { margin-left: auto; color: #a08f79; font-family: var(--mono); font-size: 9.5px; font-weight: 400; }
.tip-type-items { padding: 0 15px 4px; }
.tip-type-items .tip-card { margin: 0; padding: 14px 0; border: 0; border-radius: 0; background: transparent; box-shadow: none; }
.tip-type-items .tip-card + .tip-card { border-top: 1px dashed #d8c7a9; padding-top: 20px; }
.tip-type-items .tip-card + .tip-card::before { content: '◆'; position: absolute; top: -8px; left: 50%; transform: translateX(-50%); padding: 0 8px; background: #fffdf8; color: #bca57b; font-size: 8px; line-height: 1; }
.tip-type-items .tip-card.highlighted { border-radius: 8px; box-shadow: inset 0 0 0 2px rgba(197, 153, 81, .45); }
@media (max-width: 1100px) { .tips-grid { gap: 11px; } }
</style>
