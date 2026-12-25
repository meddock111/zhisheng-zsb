#!/usr/bin/env node
/** v2.0 新模块的最小 UI 冒烟（在完成正式数据前也能跑）。 */
import { _electron as electron } from 'playwright-core'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DATA_DIR = resolve(ROOT, 'artifacts', 'e2e-user-data', 'v2-ui-smoke')
rmSync(DATA_DIR, { recursive: true, force: true })
mkdirSync(DATA_DIR, { recursive: true })
const env = { ...process.env, ZSB_STUDY_DATA_DIR: DATA_DIR }
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({
  executablePath: resolve(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe'),
  args: ['.'],
  cwd: ROOT,
  env,
  timeout: 30000
})
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.locator('.question-number').waitFor({ state: 'visible' })
  const overview = await page.evaluate(() => window.studyApi.getOverview())
  console.log('overview', overview.totalApproved, overview.subjects.map((subject) => subject.questionCount), 'reviewDue', overview.reviewDueCount)
  await page.locator('.topbar .nav-item').filter({ hasText: '技巧库' }).click()
  await page.locator('.tips-page').waitFor({ state: 'visible' })
  const tipCount = await page.locator('.tip-card').count()
  assert(tipCount >= 100, `tips count ${tipCount}`)
  await page.locator('input[aria-label="搜索解题技巧"]').fill('1-cos')
  await page.waitForTimeout(200)
  const filteredTipCount = await page.locator('.tip-card').count()
  assert(filteredTipCount >= 1, 'search 1-cos should match tips')
  console.log('tips', tipCount, 'filtered', filteredTipCount)
  await page.locator('.topbar .nav-item').filter({ hasText: '统计' }).click()
  await page.locator('.stats-page').waitFor({ state: 'visible' })
  await page.locator('.stat-tiles').waitFor({ state: 'visible' })
  await page.locator('.topbar .nav-item').filter({ hasText: '间隔复习' }).click()
  await page.locator('.review-page').waitFor({ state: 'visible' })
  await page.locator('.review-hero').waitFor({ state: 'visible' })
  await page.locator('.topbar .nav-item').filter({ hasText: '学习工具' }).click()
  await page.locator('.tools-page').waitFor({ state: 'visible' })
  await page.locator('textarea.template-area').waitFor({ state: 'visible' })
  await page.locator('.tool-tabs button').filter({ hasText: 'AI 批改' }).click()
  await page.locator('.grade-panel').waitFor({ state: 'visible' })
  await page.locator('.tool-tabs button').filter({ hasText: '云同步' }).click()
  await page.locator('.cloud-panel').waitFor({ state: 'visible' })
  await page.locator('.topbar .nav-item').filter({ hasText: '模拟考试' }).click()
  await page.locator('.exam-centre-page').waitFor({ state: 'visible' })
  await page.screenshot({ path: resolve(ROOT, 'artifacts', 'screenshots', '13-exam-centre.png') })
  await page.locator('.topbar .nav-item').filter({ hasText: '章节练习' }).click()
  await page.locator('.modal-card').filter({ hasText: '选择练习章节' }).waitFor({ state: 'visible' })
  await page.keyboard.press('Escape')
  await page.goto(page.url()) // reload not needed; keep same isolated app if goBack fails
  assert.deepEqual(errors, [], errors.join('\n'))
  console.log('v2 UI smoke passed')
} finally {
  await app.close()
}
