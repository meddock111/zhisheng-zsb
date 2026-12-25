<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  BookOpen,
  ChevronRight,
  Play,
  RotateCcw,
  TriangleAlert
} from 'lucide-vue-next'
import type { AppOverview, LearningProgress, SubjectCode } from '@shared/types'
import BaseModal from './BaseModal.vue'

const props = defineProps<{
  open: boolean
  overview: AppOverview
  learningProgress: LearningProgress
}>()

const emit = defineEmits<{
  close: []
  select: [subject: SubjectCode, chapter: string, restart: boolean]
}>()

const selectedSubject = ref<SubjectCode>('math')
const confirming = ref<{ subject: SubjectCode; chapter: string } | null>(null)

const subject = computed(() => props.overview.subjects.find((item) => item.code === selectedSubject.value) ?? props.overview.subjects[0])
const progressChapters = computed(() =>
  (subject.value?.chapters ?? []).filter((chapter) => (props.learningProgress?.[selectedSubject.value] ?? []).includes(chapter.name))
)
const progressQuestionCount = computed(() => progressChapters.value.reduce((sum, chapter) => sum + chapter.count, 0))
function subjectProgressCount(code: SubjectCode): number {
  const selected = props.learningProgress?.[code] ?? []
  const subjectInfo = props.overview.subjects.find((item) => item.code === code)
  return (subjectInfo?.chapters ?? []).filter((chapter) => selected.includes(chapter.name)).reduce((sum, chapter) => sum + chapter.count, 0)
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      confirming.value = null
      const firstWithQuestions = props.overview.subjects.find((item) => subjectProgressCount(item.code) > 0)
      if (firstWithQuestions) selectedSubject.value = firstWithQuestions.code
    }
  }
)

function choose(subjectCode: SubjectCode): void {
  selectedSubject.value = subjectCode
  confirming.value = null
}

function startChapter(chapter: string, restart: boolean): void {
  emit('select', selectedSubject.value, chapter, restart)
}
</script>

<template>
  <BaseModal
    :open="open"
    title="选择练习章节"
    subtitle="第一版只进入已审核入库的原创基础题；切换练习不会删除旧记录"
    width="790px"
    @close="emit('close')"
  >
    <div class="chapter-layout">
      <aside class="subject-list" aria-label="科目">
        <button
          v-for="item in overview.subjects"
          :key="item.code"
          type="button"
          class="subject-option"
          :class="{ active: selectedSubject === item.code }"
          @click="choose(item.code)"
        >
          <span class="subject-avatar">{{ item.shortName.slice(0, 1) }}</span>
          <span class="subject-copy">
            <strong>{{ item.name }}</strong>
            <small>{{ (learningProgress[item.code] ?? []).length }}/{{ item.chapterCount }} 章 · {{ subjectProgressCount(item.code) }} 题</small>
          </span>
          <ChevronRight :size="15" />
        </button>
        <div class="subject-scope-note">
          <BookOpen :size="14" />
          <span>范围参考山东 2027 公共基础课考试要求；题库为原创基础题，不是官方真题。</span>
        </div>
      </aside>

      <section class="chapter-area">
        <div class="chapter-area-head">
          <div>
            <p class="area-kicker">{{ subject?.code.toUpperCase() }} · CHAPTERS</p>
            <h3>{{ subject?.name }}</h3>
          </div>
          <span class="chapter-total">进度内 {{ progressQuestionCount }} 题</span>
        </div>

        <div v-if="progressChapters.length === 0" class="empty-state chapter-empty">
          <BookOpen :size="28" />
          <h3>当前学习进度没有本题目的章节</h3>
          <p>请到“设置 → 学习进度”勾选要学的章节；本章节练习只从已勾选的章节出题。</p>
        </div>

        <div v-else class="chapter-list">
          <article v-for="(chapter, index) in progressChapters" :key="chapter.name" class="chapter-row">
            <span class="chapter-index">{{ String(index + 1).padStart(2, '0') }}</span>
            <div class="chapter-copy">
              <strong>{{ chapter.name }}</strong>
              <small>{{ chapter.count }} 道题 · 自动判分 · 分题保存画板</small>
            </div>
            <div class="chapter-actions">
              <button type="button" class="start-btn" @click="startChapter(chapter.name, false)">
                <Play :size="14" fill="currentColor" />
                开始 / 继续
              </button>
              <button
                type="button"
                class="restart-link"
                title="新建一套空白练习，旧记录保留但不再继续"
                @click="confirming = { subject: selectedSubject, chapter: chapter.name }"
              >
                <RotateCcw :size="12" />
                重新开始
              </button>
            </div>
          </article>
        </div>
      </section>
    </div>

    <div v-if="confirming" class="restart-confirm" role="alert">
      <div class="restart-warning-icon"><TriangleAlert :size="20" /></div>
      <div class="restart-confirm-copy">
        <strong>重新开始“{{ confirming.chapter }}”？</strong>
        <p>新的练习会从空白答卷开始；旧记录的作答与错题仍保留在本地数据库中，但旧练习不会再作为当前进度打开。</p>
      </div>
      <div class="restart-confirm-actions">
        <button type="button" class="btn btn-sm" @click="confirming = null">取消</button>
        <button type="button" class="btn btn-sm btn-danger" @click="startChapter(confirming.chapter, true)">确认重新开始</button>
      </div>
    </div>
  </BaseModal>
</template>

<style scoped>
.chapter-layout {
  display: grid;
  grid-template-columns: 235px minmax(0, 1fr);
  gap: 22px;
  min-height: 350px;
}

.subject-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-right: 18px;
  border-right: 1px solid var(--line-soft);
}

.subject-option {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 9px;
  padding: 8px 8px;
  border: 1px solid transparent;
  border-radius: 10px;
  color: var(--ink-soft);
  text-align: left;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.subject-option:hover {
  background: #f7f2e9;
}

.subject-option.active {
  border-color: #c7dbd5;
  background: #edf6f3;
}

.subject-option > svg {
  margin-left: auto;
  flex: 0 0 auto;
  opacity: 0.4;
}

.subject-avatar {
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 9px 9px 9px 3px;
  background: #e9e1d3;
  color: #65523a;
  font-family: var(--serif);
  font-size: 16px;
  font-weight: 700;
}

.subject-option.active .subject-avatar {
  background: var(--teal);
  color: #fff8e7;
}

.subject-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
  line-height: 1.35;
}

.subject-copy strong {
  overflow: hidden;
  color: var(--ink);
  font-size: 12.5px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.subject-copy small {
  margin-top: 3px;
  color: var(--muted);
  font-size: 9.5px;
}

.subject-scope-note {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: auto;
  padding: 10px 8px 0;
  color: #8d877b;
  font-size: 10px;
  line-height: 1.7;
}

.subject-scope-note svg {
  flex: 0 0 auto;
  margin-top: 2px;
  color: #aa8a5f;
}

.chapter-area {
  min-width: 0;
}

.chapter-area-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.area-kicker {
  margin: 0;
  color: var(--teal);
  font-family: var(--mono);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.1em;
}

.chapter-area-head h3 {
  margin: 2px 0 0;
  font-family: var(--serif);
  font-size: 20px;
}

.chapter-total {
  flex: 0 0 auto;
  color: var(--muted);
  font-size: 10.5px;
  white-space: nowrap;
}

.chapter-list {
  display: flex;
  max-height: 330px;
  flex-direction: column;
  gap: 7px;
  overflow-y: auto;
  padding-right: 4px;
}

.chapter-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 10px;
  border: 1px solid #e4dccf;
  border-radius: 11px;
  background: #fefcf8;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.chapter-row:hover {
  border-color: #c5d7d1;
  box-shadow: 0 4px 14px rgba(37, 71, 64, 0.05);
}

.chapter-index {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 8px;
  background: #f2ecdf;
  color: #8d795d;
  font-family: var(--mono);
  font-size: 10px;
  font-weight: 600;
}

.chapter-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  line-height: 1.4;
}

.chapter-copy strong {
  overflow: hidden;
  color: var(--ink);
  font-size: 12.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chapter-copy small {
  margin-top: 2px;
  color: var(--muted);
  font-size: 9.5px;
}

.chapter-actions {
  display: flex;
  align-items: flex-end;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 3px;
}

.start-btn {
  display: inline-flex;
  height: 28px;
  align-items: center;
  gap: 4px;
  padding: 0 8px;
  border-radius: 7px;
  background: var(--teal);
  color: #fff9e9;
  font-size: 10.5px;
  font-weight: 700;
  white-space: nowrap;
  transition: background 0.15s ease;
}

.start-btn:hover {
  background: var(--teal-dark);
}

.restart-link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 3px;
  color: #9c8870;
  font-size: 9px;
}

.restart-link:hover {
  color: var(--danger);
}

.chapter-empty {
  padding-top: 60px;
}

.chapter-empty h3 {
  font-size: 18px;
}

.restart-confirm {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-top: 17px;
  padding: 12px 12px;
  border: 1px solid #e8c7b9;
  border-radius: 11px;
  background: #fbf0e9;
}

.restart-warning-icon {
  display: inline-flex;
  flex: 0 0 auto;
  color: #a85839;
}

.restart-confirm-copy {
  min-width: 0;
  flex: 1;
}

.restart-confirm-copy strong {
  color: #733c2c;
  font-size: 12px;
}

.restart-confirm-copy p {
  margin: 3px 0 0;
  color: #856755;
  font-size: 10.5px;
  line-height: 1.7;
}

.restart-confirm-actions {
  display: flex;
  flex: 0 0 auto;
  gap: 5px;
}

@media (max-width: 700px) {
  .chapter-layout {
    grid-template-columns: 1fr;
  }
  .subject-list {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    padding-right: 0;
    padding-bottom: 12px;
    border-right: 0;
    border-bottom: 1px solid var(--line-soft);
  }
  .subject-scope-note {
    display: none;
  }
}
</style>
