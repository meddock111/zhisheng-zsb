#!/usr/bin/env node
/**
 * 刷新 B 站「视频课堂」的课程/分集快照。
 * 只读取公开视频页的标题、分P、合集目录与免费状态，不下载视频、不绕过付费。
 * 运行：node scripts/update-bilibili-courses.mjs（需要 Microsoft Edge）
 */
import { chromium } from 'playwright-core'
import { existsSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const SOURCES = [
  { id: 'math-sh-1', subject: 'math', bvid: 'BV1Me516mExt', mode: 'pages' },
  { id: 'english-sh-2027', subject: 'english', bvid: 'BV1FD786aE5M', mode: 'pages' },
  { id: 'computer-sh-2027', subject: 'computer', bvid: 'BV1Hx4y167LR', mode: 'season' },
  { id: 'chinese-2027', subject: 'chinese', bvid: 'BV1joWqzVEDr', mode: 'pages' }
]

function cleanTitle(value) {
  return String(value || '').replace(/\s+/g, ' ').trim()
}

try {
  if (!existsSync(EDGE)) throw new Error(`找不到 Edge：${EDGE}`)
  const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--no-first-run'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const courses = []
  for (const source of SOURCES) {
    await page.goto(`https://www.bilibili.com/video/${source.bvid}/`, { waitUntil: 'domcontentloaded', timeout: 40000 })
    await page.waitForTimeout(1800)
    const snapshot = await page.evaluate(() => {
      const state = window.__INITIAL_STATE__ || {}
      const video = state.videoData || {}
      const season = video.ugc_season || null
      return {
        bvid: video.bvid,
        title: video.title,
        owner: video.owner && video.owner.name,
        desc: (video.desc || '').slice(0, 500),
        duration: video.duration,
        pubdate: video.pubdate,
        ctime: video.ctime,
        pages: (video.pages || []).map((part) => ({ page: part.page, title: part.part, duration: part.duration, cid: part.cid })),
        seasonTitle: season && season.title,
        seasonId: season && season.id,
        episodes: season ? season.sections.flatMap((section) => (section.episodes || []).map((episode) => ({ bvid: episode.bvid, title: episode.title, duration: episode.arc && episode.arc.duration, cid: episode.cid }))) : [],
        isCharge: Boolean(video.is_upower_exclusive),
        rights: video.rights || null
      }
    })
    const rights = snapshot.rights || {}
    const isFree = snapshot.isCharge === false && !rights.pay && !rights.ugc_pay && !rights.arc_pay
    if (!isFree) throw new Error(`${source.id} 当前不是免费可看（isCharge/pay 检查失败），未写入快照`)
    let episodes = []
    if (source.mode === 'season') {
      if (!snapshot.episodes.length) throw new Error(`${source.id} 没读到合集目录`)
      episodes = snapshot.episodes.map((episode, index) => ({
        index: index + 1,
        bvid: episode.bvid,
        page: 1,
        title: cleanTitle(episode.title),
        durationSeconds: Number(episode.duration) || 0
      }))
    } else {
      if (!snapshot.pages.length) throw new Error(`${source.id} 没读到分P目录`)
      episodes = snapshot.pages.map((part) => ({
        index: Number(part.page),
        bvid: source.bvid,
        page: Number(part.page),
        title: cleanTitle(part.title),
        durationSeconds: Number(part.duration) || 0
      }))
    }
    courses.push({
      id: source.id,
      subject: source.subject,
      title: cleanTitle(source.mode === 'season' ? snapshot.seasonTitle || snapshot.title : snapshot.title),
      owner: snapshot.owner || '',
      bvid: source.bvid,
      pageUrl: `https://www.bilibili.com/video/${source.bvid}/`,
      seasonId: snapshot.seasonId || null,
      seasonTitle: snapshot.seasonTitle || null,
      description: cleanTitle(snapshot.desc),
      durationSeconds: Number(snapshot.duration) || 0,
      publishedAt: snapshot.pubdate ? new Date(snapshot.pubdate * 1000).toISOString() : null,
      freeVerified: true,
      rightsSnapshot: { isCharge: snapshot.isCharge, pay: rights.pay ?? null, ugc_pay: rights.ugc_pay ?? null },
      episodes
    })
    console.log(`${source.id}: ${courses[courses.length - 1].title} — ${episodes.length} 集；免费状态核验通过`)
  }
  await browser.close()
  const result = {
    schemaVersion: 1,
    source: 'bilibili-public-pages',
    verifiedAt: new Date().toISOString(),
    verificationMethod: 'Microsoft Edge 打开公开视频页，读取 __INITIAL_STATE__.videoData 的标题、分P、合集目录与 is_upower_exclusive/rights；只确认核验当时免费可看，不保证长期免费。',
    note: '只提供 B 站官方公开嵌入播放器与本应用内的目录；不下载视频、不抓取视频文件、不绕过付费/登录。视频版权归各 UP 主/权利人，真实播放页可能随 UP 主修改。',
    courses
  }
  writeFileSync(resolve(ROOT, 'data', 'bilibili-courses.json'), JSON.stringify(result, null, 2) + '\n', 'utf8')
  console.log(`已写入 data/bilibili-courses.json；${courses.length} 门课，${courses.reduce((sum, course) => sum + course.episodes.length, 0)} 个分集`)
} catch (error) {
  console.error('[update-bilibili-courses] FAILED:', error)
  process.exitCode = 1
}
