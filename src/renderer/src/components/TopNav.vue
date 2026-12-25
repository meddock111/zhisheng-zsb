<script setup lang="ts">
import { BarChart3, BookOpen, ClipboardList, FileText, HardDrive, ImagePlus, Languages, Library, Lightbulb, RotateCcw, Settings, Star, Video, Wrench } from 'lucide-vue-next'
import type { AppOverview } from '@shared/types'

type ViewName = 'practice' | 'exam' | 'real' | 'videos' | 'words' | 'wrong' | 'review' | 'favorite' | 'tips' | 'image' | 'stats' | 'tools' | 'bank'

defineProps<{ view: ViewName; overview: AppOverview | null }>()
const emit = defineEmits<{
  navigate: [view: ViewName]
  openChapters: []
  openSettings: []
}>()

const navItems = [
  { key: 'practice', label: '章节练习', icon: BookOpen, target: 'practice' as ViewName },
  { key: 'exam', label: '模拟考试', icon: ClipboardList, target: 'exam' as ViewName },
  { key: 'real', label: '真题卷', icon: FileText, target: 'real' as ViewName },
  { key: 'videos', label: '视频课堂', icon: Video, target: 'videos' as ViewName },
  { key: 'words', label: '背单词', icon: Languages, target: 'words' as ViewName },
  { key: 'wrong', label: '错题重练', icon: RotateCcw, target: 'wrong' as ViewName, soon: false },
  { key: 'review', label: '间隔复习', icon: RotateCcw, target: 'review' as ViewName },
  { key: 'favorite', label: '收藏', icon: Star, target: 'favorite' as ViewName, soon: false },
  { key: 'tips', label: '技巧库', icon: Lightbulb, target: 'tips' as ViewName },
  { key: 'image', label: '图片入库', icon: ImagePlus, target: 'image' as ViewName },
  { key: 'stats', label: '统计', icon: BarChart3, target: 'stats' as ViewName },
  { key: 'tools', label: '学习工具', icon: Wrench, target: 'tools' as ViewName },
  { key: 'bank', label: '题库管理', icon: Library, target: 'bank' as ViewName, soon: false }
]

function onItem(key: string, target: ViewName): void {
  if (target) {
    if (key === 'practice') emit('openChapters')
    else emit('navigate', target)
  }
}

function badgeFor(key: string, overview: AppOverview | null): number {
  if (!overview) return 0
  if (key === 'wrong') return overview.wrongCount
  if (key === 'favorite') return overview.favoriteCount
  if (key === 'review') return overview.reviewDueCount
  return 0
}
</script>

<template>
  <header class="topbar">
    <button class="brand" type="button" aria-label="知升专升本首页" @click="emit('navigate', 'practice')">
      <span class="brand-mark" aria-hidden="true">升</span>
      <span class="brand-copy">
        <strong>知升</strong>
        <small>专升本 · 本地刷题</small>
      </span>
    </button>

    <nav class="main-nav" aria-label="主导航">
      <template v-for="item in navItems" :key="item.key">
        <button
          class="nav-item"
          :class="{ active: item.target === view }"
          type="button"
          :title="item.label"
          @click="onItem(item.key, item.target)"
        >
          <component :is="item.icon" :size="15" :stroke-width="2" />
          <span>{{ item.label }}</span>
          <span v-if="badgeFor(item.key, overview) > 0" class="nav-count">{{ badgeFor(item.key, overview) }}</span>
        </button>
      </template>
    </nav>

    <div class="topbar-right">
      <span class="local-pill" title="所有作答、画板与错题仅保存在这台电脑的 SQLite 数据库中">
        <HardDrive :size="13" />
        仅本机
      </span>
      <button class="settings-btn" type="button" aria-label="设置" title="设置与本地数据" @click="emit('openSettings')">
        <Settings :size="18" />
      </button>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  position: relative;
  z-index: 40;
  display: flex;
  height: 58px;
  align-items: center;
  gap: 22px;
  padding: 0 22px;
  color: #f7f0df;
  background:
    radial-gradient(circle at 14% -50%, rgba(236, 191, 111, 0.22), transparent 40%),
    linear-gradient(106deg, #164740 0%, #0f3734 49%, #0b2c2b 100%);
  box-shadow: 0 1px 0 rgba(255, 255, 255, 0.07), 0 8px 24px rgba(16, 35, 32, 0.18);
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  flex: 0 0 auto;
  color: inherit;
  text-align: left;
}

.brand-mark {
  display: inline-flex;
  width: 34px;
  height: 34px;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(251, 236, 201, 0.32);
  border-radius: 10px 10px 10px 3px;
  background: #f7e5b9;
  color: #16453f;
  font-family: var(--serif);
  font-size: 20px;
  font-weight: 800;
  line-height: 1;
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.28);
}

.brand-copy {
  display: flex;
  flex-direction: column;
  line-height: 1.1;
}

.brand-copy strong {
  font-family: var(--serif);
  font-size: 20px;
  letter-spacing: 0.12em;
}

.brand-copy small {
  margin-top: 4px;
  color: rgba(247, 240, 223, 0.57);
  font-size: 9px;
  font-weight: 500;
  letter-spacing: 0.1em;
  white-space: nowrap;
}

.main-nav {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 2px;
  flex: 1;
  overflow-x: auto;
  scrollbar-width: none;
}

.nav-item {
  position: relative;
  display: inline-flex;
  height: 32px;
  align-items: center;
  gap: 5px;
  padding: 0 9px;
  border-radius: 8px;
  color: rgba(247, 240, 223, 0.74);
  font-size: 12.5px;
  font-weight: 500;
  white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease;
}

.nav-item:hover {
  background: rgba(255, 247, 229, 0.09);
  color: #fff9ea;
}

.nav-item.active {
  background: rgba(255, 244, 219, 0.13);
  color: #fff4d9;
  font-weight: 700;
  box-shadow: inset 0 -2px 0 #e2b56d;
}

.nav-item.soon {
  color: rgba(247, 240, 223, 0.47);
}

.nav-item sup {
  margin-left: 1px;
  padding: 1px 4px;
  border: 1px solid rgba(247, 240, 223, 0.15);
  border-radius: 4px;
  font-size: 8px;
  font-weight: 600;
  line-height: 1.4;
  opacity: 0.8;
}

.nav-divider {
  width: 1px;
  height: 17px;
  margin: 0 6px;
  background: rgba(255, 247, 229, 0.17);
}

.nav-count {
  display: inline-flex;
  min-width: 17px;
  height: 17px;
  align-items: center;
  justify-content: center;
  padding: 0 4px;
  border-radius: 99px;
  background: #d99a53;
  color: #1d332f;
  font-family: var(--mono);
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}

.local-pill {
  display: inline-flex;
  height: 27px;
  align-items: center;
  gap: 5px;
  padding: 0 9px;
  border: 1px solid rgba(247, 240, 223, 0.19);
  border-radius: 99px;
  color: rgba(247, 240, 223, 0.78);
  font-size: 10.5px;
  letter-spacing: 0.04em;
  white-space: nowrap;
}

.settings-btn {
  display: inline-flex;
  width: 33px;
  height: 33px;
  align-items: center;
  justify-content: center;
  border: 1px solid transparent;
  border-radius: 9px;
  color: rgba(247, 240, 223, 0.76);
  transition: background 0.15s ease, color 0.15s ease;
}

.settings-btn:hover {
  border-color: rgba(255, 255, 255, 0.1);
  background: rgba(255, 247, 229, 0.09);
  color: #fff5dc;
}

@media (max-width: 1320px) {
  .topbar {
    gap: 14px;
    padding: 0 16px;
  }
  .brand-copy small {
    display: none;
  }
  .nav-item {
    padding: 0 7px;
    font-size: 12px;
  }
  .nav-item sup {
    display: none;
  }
  .local-pill {
    display: none;
  }
}

@media (max-width: 1185px) {
  .brand-copy {
    display: none;
  }
  .nav-item svg {
    display: none;
  }
}
</style>
