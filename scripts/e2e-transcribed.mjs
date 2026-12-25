#!/usr/bin/env node
/** 专项验收：2026年12月一模 大学语文 / 高等数学（一）全文抄录卷。
 * 核对：无需PDF、题目与答案在考后显示、40/21题、客观题自动判分、数学符号键盘、只保留高数一原卷库。
 */
import { _electron as electron } from 'playwright-core'
import { mkdirSync, rmSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ARTIFACTS = resolve(ROOT, 'artifacts')
const SHOTS = resolve(ARTIFACTS, 'screenshots')
const DATA_DIR = resolve(ARTIFACTS, 'e2e-user-data', 'acceptance-transcribed')
rmSync(DATA_DIR, { recursive: true, force: true })
mkdirSync(DATA_DIR, { recursive: true })
mkdirSync(SHOTS, { recursive: true })

const pageErrors = []
const consoleErrors = []
const steps = []
function log(message) {
  const line = `[e2e-transcribed] ${message}`
  console.log(line)
  steps.push(message)
}

let app = null
try {
  const env = { ...process.env, ZSB_STUDY_DATA_DIR: DATA_DIR }
  delete env.ELECTRON_RUN_AS_NODE
  app = await electron.launch({
    executablePath: resolve(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe'),
    args: ['.'],
    cwd: ROOT,
    env,
    timeout: 30000
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(20000)
  page.on('pageerror', (error) => pageErrors.push(String(error)))
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()) })
  await page.waitForLoadState('domcontentloaded')
  await page.locator('.question-number').waitFor({ state: 'visible' })

  await page.locator('.topbar .nav-item').filter({ hasText: '真题卷' }).click()
  await page.locator('.real-paper-page').waitFor({ state: 'visible' })
  await page.waitForFunction(() => document.querySelectorAll('.real-card').length >= 2)
  assert.equal(await page.locator('.real-card').count(), 22, '应内置22套抄录卷（2021–2025二十套 + 2026年12月两份）')
  assert.match(await page.locator('.real-paper-page').innerText(), /大学语文第一次模拟试题/)
  assert.match(await page.locator('.real-paper-page').innerText(), /高等数学（一）第一次模拟试题/)
  log('内置抄录卷：大学语文40题/100分、高数一21题/100分，均直接显示在真题卷页，不靠PDF')

  // ---- 语文卷：先作答，交卷后才出现参考答案 ----
  const chineseCard = page.locator('.real-card').filter({ hasText: '大学语文第一次模拟试题' })
  await chineseCard.getByRole('button', { name: '开始考试', exact: true }).click()
  await page.locator('.real-exam').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.real-question').count(), 40, '语文卷应抄录40题')
  assert.equal(await page.locator('.result-reference').count(), 0, '作答过程中不应提前显示答案')
  assert.equal(await page.locator('.result-explain').count(), 0, '作答过程中不应提前显示解析')
  assert.match(await page.locator('.real-question').first().innerText(), /墨家在先秦时期影响极大/)
  await page.locator('input[type="radio"][name="cn-01"][value="B"]').check()
  await page.locator('#real-fill-cn-11').fill('礼记')
  assert.equal(await page.locator('.result-reference').count(), 0, '填写后、交卷前仍不显示答案')
  await page.getByRole('button', { name: '交卷并看参考答案', exact: true }).click()
  await page.locator('.real-result').waitFor({ state: 'visible' })
  await page.locator('.score-box strong').waitFor({ state: 'visible' })
  const chineseResultText = await page.locator('.real-result').innerText()
  assert.match(chineseResultText, /参考答案/, '交卷后应显示参考答案')
  assert.match(chineseResultText, /客观题：2 \/ 20 全对，得 2 \/ 20 分/, '语文客观题答对2题（单选1+填空1），满分20')
  const chineseRefs = await page.locator('.result-reference').allTextContents()
  assert.equal(chineseRefs.length, 40, '交卷后40题的参考答案都应可查看')
  assert.match(chineseRefs[0], /B/)
  assert.match(chineseRefs[10], /礼记/)
  assert.match(await page.locator('.real-result').innerText(), /评分参考/)
  await page.screenshot({ path: resolve(SHOTS, '23-transcribed-chinese-result.png') })
  await page.getByRole('button', { name: '返回真题卷档案', exact: true }).click()
  await page.locator('.real-card').first().waitFor({ state: 'visible' })
  log('语文卷：40题全部抄录；作答中0答案泄漏；交卷后40题参考答案/评分参考全部可见；单选2分+填空1分客观判分正确')

  // ---- 数学一：含符号键盘，答案同样交卷后给 ----
  const mathCard = page.locator('.real-card').filter({ hasText: '高等数学（一）第一次模拟试题' })
  await mathCard.getByRole('button', { name: '开始考试', exact: true }).click()
  await page.locator('.real-exam').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.real-question').count(), 21, '高数一卷应抄录21题')
  assert.match(await page.locator('.real-question').first().innerText(), /高阶无穷小/)
  assert.equal(await page.locator('.result-reference').count(), 0, '数学作答过程中不应提前显示答案')
  await page.locator('input[type="radio"][name="m1-01"][value="A"]').check()
  await page.locator('#real-fill-m1-06').fill('(1,3]')
  const q7 = page.locator('#real-fill-m1-07')
  await q7.fill('(')
  const symbolToggle = page.getByRole('button', { name: '第7题数学符号键盘', exact: true })
  await symbolToggle.click()
  await page.locator('#real-symbol-palette-m1-07').waitFor({ state: 'visible' })
  await page.getByRole('button', { name: '插入 π 派 pi', exact: true }).click()
  assert.equal(await q7.inputValue(), '(π', '符号键盘应把 π 插入答案光标处')
  await page.keyboard.type(',0)')
  assert.equal(await q7.inputValue(), '(π,0)')
  await page.locator('#real-fill-m1-08').fill('π/2')
  assert.equal(await page.locator('.result-reference').count(), 0, '填写后、交卷前仍不显示数学答案')
  await page.getByRole('button', { name: '交卷并看参考答案', exact: true }).click()
  await page.locator('.real-result').waitFor({ state: 'visible' })
  assert.match(await page.locator('.real-result').innerText(), /参考答案/)
  assert.match(await page.locator('.real-result').innerText(), /评分参考/)
  const mathRefs = await page.locator('.result-reference').allTextContents()
  assert.equal(mathRefs.length, 21, '数学交卷后21题参考答案全部可查看')
  assert.match(mathRefs[10], /1\/3|\\frac|三分之一|1 3/, '第11题参考答案应为1/3')
  assert.match(mathRefs[19], /e2|e\/2|frac e2|面积|切线/i, '第20题应给切线/面积参考答案')
  const mathResultText = await page.locator('.real-result').innerText()
  assert.match(mathResultText, /客观题：4 \/ 8 全对，得 12 \/ 24 分/, '数学客观题答对4道（单选Q1 + 填空Q6/Q7/Q8），满分24')
  await page.screenshot({ path: resolve(SHOTS, '24-transcribed-math-result.png') })
  await page.getByRole('button', { name: '返回真题卷档案', exact: true }).click()
  await page.locator('.real-card').first().waitFor({ state: 'visible' })
  log('高数一卷：21题全部抄录；答题中0答案泄漏；单选/填空/主观自评齐全；符号键盘π插入到光标；交卷后21题参考答案/评分参考可见；客观题判分正常')

  // ---- 原卷库只保留高数一 ----
  await page.getByRole('button', { name: /真题原卷库（20 套）/ }).click()
  await page.locator('.real-source-library').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.source-row').count(), 20, 'PDF原卷库共20套')
  await page.locator('select[aria-label="原卷库学科筛选"]').selectOption('math')
  assert.equal(await page.locator('.source-row').count(), 5, '数学原卷只保留5套高数一')
  const mathSourceText = await page.locator('.source-list').innerText()
  assert.match(mathSourceText, /高等数学（一）|高数（一）/)
  assert.doesNotMatch(mathSourceText, /高等数学（二）|高等数学（三）|高数（二）|高数（三）/)
  log('原卷库：20套/23份；数学仅高数一5套，数二/数三条目与PDF已移除')

  assert.deepEqual(pageErrors, [], `pageerror: ${pageErrors.join('; ')}`)
  assert.deepEqual(consoleErrors, [], `console.error: ${consoleErrors.join('; ')}`)
  log('无 pageerror、无 console.error；专项通过')
  console.log(`[e2e-transcribed] steps=${steps.length} passed=true`)
} finally {
  if (app) await app.close().catch(() => {})
}
