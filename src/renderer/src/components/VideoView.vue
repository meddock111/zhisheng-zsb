<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { CircleAlert, ExternalLink, ListVideo, Play, ShieldCheck, Sparkles } from 'lucide-vue-next'
import { SUBJECTS, isSubjectCode } from '@shared/catalog'
import rawData from '../../../../data/bilibili-courses.json'

interface BilibiliEpisode {
  index: number
  bvid: string
  page: number
  title: string
  durationSeconds: number
}

interface BilibiliCourse {
  id: string
  subject: string
  title: string
  owner: string
  bvid: string
  pageUrl: string
  seasonId: number | null
  seasonTitle: string | null
  description: string
  durationSeconds: number
  publishedAt: string | null
  freeVerified: boolean
  rightsSnapshot: { isCharge: boolean; pay: number | null; ugc_pay: number | null }
  episodes: BilibiliEpisode[]
}

const data = rawData as unknown as {
  schemaVersion: number
  source: string
  verifiedAt: string
  verificationMethod: string
  note: string
  courses: BilibiliCourse[]
}
const courses = data.courses
const STORE_KEY = 'zhisheng.video.last.v1'
const selectedCourseId = ref(courses[0]?.id ?? '')
const episodeIndex = ref(0)
const loaded = ref(false)
const search = ref('')
const error = ref('')

const savedState = (() => {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') as { courseId?: string; indexes?: Record<string, number> }
  } catch {
    return {} as { courseId?: string; indexes?: Record<string, number> }
  }
})()
if (savedState.courseId && courses.some((course) => course.id === savedState.courseId)) selectedCourseId.value = savedState.courseId

const course = computed(() => courses.find((item) => item.id === selectedCourseId.value) ?? courses[0])
const currentEpisode = computed(() => course.value?.episodes[episodeIndex.value] ?? null)
const currentEpisodeUrl = computed(() =>
  currentEpisode.value ? `https://www.bilibili.com/video/${currentEpisode.value.bvid}?page=${currentEpisode.value.page}` : course.value?.pageUrl ?? ''
)
const embedUrl = computed(() => {
  const episode = currentEpisode.value
  if (!episode) return ''
  return `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(episode.bvid)}&page=${episode.page}&high_quality=1&danmaku=0&autoplay=0`
})
const filteredEpisodes = computed(() => {
  const query = search.value.trim().toLowerCase()
  return (course.value?.episodes ?? [])
    .map((episode, index) => ({ episode, index }))
    .filter(({ episode }) => !query || [episode.title, episode.index].join(' ').toLowerCase().includes(query))
})

function persist(): void {
  const indexes = { ...(savedState.indexes ?? {}), [selectedCourseId.value]: episodeIndex.value }
  savedState.courseId = selectedCourseId.value
  savedState.indexes = indexes
  localStorage.setItem(STORE_KEY, JSON.stringify(savedState))
}

function selectCourse(courseId: string): void {
  if (courseId === selectedCourseId.value) return
  selectedCourseId.value = courseId
  const saved = savedState.indexes?.[courseId] ?? 0
  const target = courses.find((item) => item.id === courseId)
  episodeIndex.value = target && saved >= 0 && saved < target.episodes.length ? saved : 0
  loaded.value = false
  search.value = ''
  error.value = ''
  persist()
}

function selectEpisode(index: number): void {
  if (index === episodeIndex.value && loaded.value) return
  episodeIndex.value = index
  loaded.value = true
  error.value = ''
  persist()
}

function moveEpisode(delta: number): void {
  const total = course.value?.episodes.length ?? 0
  const next = Math.max(0, Math.min(total - 1, episodeIndex.value + delta))
  selectEpisode(next)
}

function startPlayer(): void {
  loaded.value = true
  persist()
}

async function openOnBilibili(url: string): Promise<void> {
  try {
    await window.studyApi.openExternal(url)
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : String(caught)
  }
}

function formatDuration(seconds: number): string {
  if (!seconds) return '—'
  const total = Math.round(seconds)
  const minutes = Math.floor(total / 60)
  return minutes >= 60 ? `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分` : `${minutes} 分钟`
}

function subjectName(code: string): string {
  return SUBJECTS.find((subject) => subject.code === code)?.name ?? code
}

function subjectShort(code: string): string {
  return SUBJECTS.find((subject) => subject.code === code)?.shortName ?? code
}

watch(episodeIndex, () => persist())
onMounted(() => {
  if (!isSubjectCode(course.value?.subject)) {
    // Data is validated at build time; this guard only keeps TS/template safe.
    error.value = '课程数据科目不合法'
  }
})
</script>

<template>
  <div class="page-shell video-page">
    <header class="page-heading">
      <div>
        <p class="page-kicker">BILIBILI CLASSROOM · 视频课堂</p>
        <h1 class="page-title">B 站免费全程课 · 内置播放</h1>
        <p class="page-desc">四科各一门免费公开全程课，<strong>本应用内加载哔哩哔哩官方播放器</strong>直接观看；不下载视频、不搬运、不绕过付费。课程与分集目录是 <span class="mono">{{ data.verifiedAt.slice(0, 10) }}</span> 的快照，UP 主可能随时调整。</p>
      </div>
      <span class="free-badge"><ShieldCheck :size="14" /> 核验时免费可看</span>
    </header>

    <section class="video-notice">
      <ExternalLink :size="16" />
      <p>播放由 B 站官方 iframe 播放器提供；视频、广告、弹幕与版权归各 UP 主 / 权利人。若内嵌播放器加载失败、需要登录或本页被网络阻断，点“在 B 站打开”即可在系统浏览器观看。应用不会下载视频文件，也不会把你的学习数据发给 B 站。</p>
    </section>

    <div class="course-tabs" role="tablist" aria-label="选择视频科目">
      <button
        v-for="item in courses"
        :key="item.id"
        type="button"
        :class="{ active: item.id === selectedCourseId }"
        role="tab"
        :aria-selected="item.id === selectedCourseId"
        @click="selectCourse(item.id)"
      >
        <span class="course-tab-subject">{{ subjectShort(item.subject) }}</span>
        <span><strong>{{ subjectName(item.subject) }}</strong><small>{{ item.episodes.length }} 集 · {{ item.owner }}</small></span>
      </button>
    </div>

    <div v-if="course" class="video-layout">
      <section class="video-main">
        <div class="player-frame">
          <div v-if="!loaded" class="player-placeholder">
            <button type="button" class="play-big" aria-label="加载并播放本集" @click="startPlayer"><Play :size="31" /></button>
            <p class="kicker">OFFICIAL BILIBILI EMBED PLAYER</p>
            <h2>{{ currentEpisode?.title }}</h2>
            <p>{{ subjectName(course.subject) }} · 第 {{ episodeIndex + 1 }} / {{ course.episodes.length }} 集 · {{ course.owner }}</p>
            <button type="button" class="btn btn-primary" @click="startPlayer"><Play :size="16" /> 点击加载 B 站官方播放器</button>
            <small>点击后页面才会请求 player.bilibili.com；视频内容由 B 站提供。</small>
          </div>
          <iframe
            v-else
            :src="embedUrl"
            :title="`B站视频：${currentEpisode?.title}`"
            class="bilibili-frame"
            allow="autoplay; fullscreen; picture-in-picture"
            allowfullscreen
            referrerpolicy="no-referrer"
          />
        </div>
        <div class="now-playing">
          <div>
            <p class="kicker">NOW PLAYING · 第 {{ episodeIndex + 1 }} / {{ course.episodes.length }} 集</p>
            <h2>{{ currentEpisode?.title }}</h2>
            <p>{{ course.title }} · UP 主 {{ course.owner }} · 该集 {{ formatDuration(currentEpisode?.durationSeconds ?? 0) }}</p>
          </div>
          <div class="episode-arrows">
            <button type="button" class="btn btn-sm" :disabled="episodeIndex <= 0" @click="moveEpisode(-1)">上一集</button>
            <button type="button" class="btn btn-sm btn-primary" :disabled="episodeIndex >= course.episodes.length - 1" @click="moveEpisode(1)">下一集</button>
          </div>
        </div>
        <div class="open-actions">
          <button type="button" class="btn btn-sm" @click="openOnBilibili(currentEpisodeUrl)"><ExternalLink :size="14" /> 在 B 站打开本集</button>
          <button type="button" class="btn btn-sm" @click="openOnBilibili(course.pageUrl)"><ExternalLink :size="14" /> 打开课程原页面</button>
          <span v-if="course.seasonTitle">合集：{{ course.seasonTitle }}</span>
        </div>
        <p v-if="error" class="video-error"><CircleAlert :size="14" /> {{ error }}</p>
        <p class="video-footnote">本页只是课程导航与官方播放器入口。课程标题、简介与“更新中/已完结”等状态是 UP 主自行发布的内容，不代表官方或本应用承诺；如课程含付费资料/讲义领取等信息，本应用不参与、不收费，也不保证第三方服务。</p>
      </section>

      <aside class="episode-panel">
        <header>
          <span class="episode-icon"><ListVideo :size="18" /></span>
          <div><p class="kicker">EPISODE LIST</p><h2>{{ course.episodes.length }} 集 · {{ course.owner }}</h2></div>
        </header>
        <label class="episode-search"><Sparkles :size="14" /><input v-model="search" type="search" placeholder="搜索分集标题…" aria-label="搜索视频分集" /></label>
        <div class="episode-list">
          <button
            v-for="{ episode, index } in filteredEpisodes"
            :key="`${episode.bvid}-${episode.page}-${index}`"
            type="button"
            class="episode-row"
            :class="{ active: index === episodeIndex }"
            @click="selectEpisode(index)"
          >
            <span class="episode-number">{{ String(episode.index).padStart(2, '0') }}</span>
            <span class="episode-title">{{ episode.title }}</span>
            <span class="episode-duration">{{ Math.round(episode.durationSeconds / 60) }}′</span>
          </button>
          <p v-if="filteredEpisodes.length === 0" class="episode-empty">没有匹配的分集。</p>
        </div>
        <p v-if="search" class="episode-count">匹配 {{ filteredEpisodes.length }} 集</p>
      </aside>
    </div>

    <section class="video-provenance">
      <p class="kicker">SOURCE &amp; CHECK</p>
      <h3>来源核验与使用边界</h3>
      <p>{{ data.verificationMethod }}</p>
      <p>{{ data.note }}</p>
      <p>快照时间：{{ new Date(data.verifiedAt).toLocaleString('zh-CN', { hour12: false }) }}。四门课均核对 `is_upower_exclusive=false`、`pay=0`、`ugc_pay=0`；后续是否变更免费状态以 B 站页面为准；本应用不会为任何视频收费，也不会自动续播付费内容。</p>
    </section>
  </div>
</template>

<style scoped>
.video-page { overflow-y: auto; }
.free-badge { display: inline-flex; align-items: center; gap: 5px; align-self: flex-start; flex: 0 0 auto; padding: 6px 10px; border: 1px solid #b9d5c0; border-radius: 99px; background: #eef7ef; color: #2b6546; font-size: 10px; font-weight: 700; white-space: nowrap; }
.video-notice { display: flex; align-items: flex-start; gap: 7px; margin-bottom: 12px; padding: 10px 12px; border: 1px solid #d6ccae; border-radius: 10px; background: #fbf6e8; color: #7c6c54; }
.video-notice svg { flex: 0 0 auto; margin-top: 2px; color: #8d744b; }
.video-notice p { margin: 0; font-size: 10px; line-height: 1.8; }
.course-tabs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
.course-tabs button { display: flex; align-items: center; gap: 8px; min-height: 56px; padding: 9px 11px; border: 1px solid var(--line); border-radius: 11px; background: rgba(255, 253, 249, .83); color: #776c59; text-align: left; }
.course-tabs button:hover { border-color: #bca98a; }
.course-tabs button.active { border-color: #806641; background: #fff8eb; color: #4d3c26; box-shadow: 0 3px 12px rgba(114, 83, 37, .09); }
.course-tab-subject { display: inline-flex; width: 34px; height: 34px; align-items: center; justify-content: center; flex: 0 0 auto; border-radius: 9px 9px 9px 3px; background: #e2eee8; color: #2a6251; font-family: var(--serif); font-size: 11px; font-weight: 700; }
.course-tabs button:nth-child(2) .course-tab-subject { background: #e6eef7; color: #3d6188; }
.course-tabs button:nth-child(3) .course-tab-subject { background: #eee6f5; color: #654f8b; }
.course-tabs button:nth-child(4) .course-tab-subject { background: #f5e8db; color: #7d5a39; }
.course-tabs button span:last-child { display: flex; min-width: 0; flex-direction: column; }
.course-tabs strong { overflow: hidden; font-family: var(--serif); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.course-tabs small { overflow: hidden; margin-top: 2px; color: #9a8c77; font-size: 8.5px; text-overflow: ellipsis; white-space: nowrap; }
.video-layout { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(260px, .65fr); gap: 13px; align-items: start; }
.video-main, .episode-panel, .video-provenance { border: 1px solid var(--line); border-radius: 13px; background: #fffdf9; }
.video-main { overflow: hidden; }
.player-frame { position: relative; aspect-ratio: 16 / 9; overflow: hidden; background: #112c29; }
.bilibili-frame { display: block; width: 100%; height: 100%; border: 0; }
.player-placeholder { position: absolute; inset: 0; display: flex; align-items: center; flex-direction: column; justify-content: center; gap: 5px; padding: 18px 24px; color: #f5ead5; text-align: center; background: radial-gradient(circle at 50% 35%, rgba(101, 143, 125, .48), transparent 48%), linear-gradient(145deg, #164b43, #0e2d2b); }
.player-placeholder .kicker { color: #d3b37d; }
.player-placeholder h2 { max-width: 620px; margin: 2px 0; font-family: var(--serif); font-size: clamp(16px, 2vw, 23px); line-height: 1.45; }
.player-placeholder p { margin: 0 0 3px; color: rgba(250, 240, 219, .69); font-size: 10.5px; }
.player-placeholder small { color: rgba(250, 240, 219, .51); font-size: 9px; }
.play-big { display: inline-flex; width: 62px; height: 62px; align-items: center; justify-content: center; margin-bottom: 3px; border: 1px solid rgba(255, 243, 202, .35); border-radius: 50%; background: #f5e3b6; color: #14483f; box-shadow: 0 5px 20px rgba(0, 0, 0, .25); }
.play-big:hover { transform: scale(1.04); }
.player-placeholder .btn { margin-top: 2px; }
.now-playing { display: flex; align-items: flex-start; justify-content: space-between; gap: 13px; padding: 12px 14px 6px; }
.now-playing h2 { margin: 2px 0 3px; color: #30483f; font-family: var(--serif); font-size: 17px; line-height: 1.45; }
.now-playing p:last-child { margin: 0; color: #91846f; font-size: 10px; }
.episode-arrows { display: flex; flex: 0 0 auto; gap: 5px; }
.open-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; padding: 5px 14px 11px; color: #9b8c75; font-size: 9.5px; }
.video-footnote { margin: 0; padding: 9px 14px 12px; border-top: 1px dashed #e5dac7; color: #9c907d; font-size: 9.5px; line-height: 1.8; }
.video-error { display: flex; gap: 5px; margin: 0 14px 10px; color: var(--danger); font-size: 10px; }
.episode-panel { display: flex; max-height: 605px; flex-direction: column; overflow: hidden; }
.episode-panel > header { display: flex; align-items: center; gap: 7px; padding: 12px 13px 8px; }
.episode-icon { display: inline-flex; width: 30px; height: 30px; align-items: center; justify-content: center; border-radius: 8px; background: #e5efe9; color: #356454; }
.episode-panel h2 { margin: 1px 0 0; font-family: var(--serif); font-size: 14px; }
.episode-search { display: flex; align-items: center; gap: 5px; margin: 0 12px 7px; padding: 5px 8px; border: 1px solid #ded3c1; border-radius: 8px; background: #fffefa; color: #9a8b76; }
.episode-search input { width: 100%; min-width: 0; border: 0; outline: 0; background: transparent; color: #435348; font-size: 11px; }
.episode-list { display: flex; min-height: 0; flex: 1; flex-direction: column; overflow-y: auto; padding: 0 7px 8px; }
.episode-row { display: flex; width: 100%; align-items: flex-start; gap: 7px; padding: 7px 6px; border-radius: 6px; color: #5f6559; text-align: left; }
.episode-row:hover { background: #f8f2e8; }
.episode-row.active { background: #edf5ef; color: #264f43; font-weight: 700; }
.episode-number { flex: 0 0 auto; color: #aa9982; font-family: var(--mono); font-size: 8.5px; padding-top: 2px; }
.episode-title { min-width: 0; flex: 1; font-size: 10.5px; line-height: 1.55; }
.episode-duration { flex: 0 0 auto; color: #b0a18a; font-family: var(--mono); font-size: 8px; padding-top: 2px; }
.episode-empty { margin: 14px 6px; color: #9e917e; font-size: 10px; }
.episode-count { margin: 0 12px 7px; color: #9b8c76; font-size: 9px; }
.video-provenance { margin-top: 13px; padding: 13px 15px; }
.video-provenance h3 { margin: 2px 0 5px; font-family: var(--serif); font-size: 16px; }
.video-provenance p { margin: 3px 0; color: #8c7d67; font-size: 10px; line-height: 1.8; overflow-wrap: anywhere; }
.kicker { margin: 0; color: #9d8258; font-family: var(--mono); font-size: 8px; font-weight: 700; letter-spacing: .12em; }
.mono { font-family: var(--mono); }
@media (max-width: 1050px) { .video-layout { grid-template-columns: 1fr; } .episode-panel { max-height: 380px; } .course-tabs { grid-template-columns: repeat(2, 1fr); } }
</style>
