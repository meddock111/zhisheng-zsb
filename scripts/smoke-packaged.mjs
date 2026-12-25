#!/usr/bin/env node
/** 冒烟打包后的 release/win-unpacked 可执行文件。不替代完整 E2E。 */
import { _electron as electron } from 'playwright-core'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const exe = resolve(ROOT, 'release', 'win-unpacked', '知升专升本.exe')
const dataDir = resolve(ROOT, 'artifacts', 'e2e-user-data', 'packaged-smoke')
if (!existsSync(exe)) throw new Error(`找不到打包产物：${exe}，请先运行 pnpm dist:dir`)
rmSync(dataDir, { recursive: true, force: true })
mkdirSync(dataDir, { recursive: true })
const env = { ...process.env, ZSB_STUDY_DATA_DIR: dataDir }
delete env.ELECTRON_RUN_AS_NODE

let app
let page
let result
try {
  app = await electron.launch({ executablePath: exe, args: [], cwd: ROOT, env, timeout: 45000 })
  page = await app.firstWindow()
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.waitForLoadState('domcontentloaded')
  await page.locator('.question-number').filter({ hasText: '第 1 题' }).waitFor({ state: 'visible' })
  const info = await page.evaluate(() => window.studyApi.getAppInfo())
  const overview = await page.evaluate(() => window.studyApi.getOverview())
  assert.equal(await page.title(), '知升专升本')
  assert(overview.totalApproved >= 2000, '打包版题库应至少 2000 题')
  assert(info.version === '2.0.0', '打包版版本应为 2.0.0')
  assert(overview.subjects.every((subject) => subject.questionCount >= 490), '清洗后四科题量各应至少 490 题')
  assert.equal(overview.totalApproved, 8449, '打包版题库应为补题后的 8449 题')
  const easyMathCount = await page.evaluate(async () => {
    const bankQuestions = await window.studyApi.listBankQuestions()
    return bankQuestions.filter((question) => question.subject === 'math' && question.difficulty === 1).length
  })
  assert.equal(easyMathCount, 141, '数学入门（难度1）应补到 141 题')
  // 用户截图中的报错回归：数学、难度1、25题应能正常生成，不再提示“只有22道”。
  const easyExam = await page.evaluate(() =>
    window.studyApi.startExamAttempt({
      kind: 'mock',
      subject: 'math',
      difficulty: 1,
      questionCount: 25,
      durationMinutes: 30
    })
  )
  assert.equal(easyExam.attempt.items.length, 25, '数学入门 25 题模拟卷应生成 25 道题')
  assert.equal(new Set(easyExam.attempt.items.map((item) => item.questionId)).size, 25, '25 题不应重复')
  assert(easyExam.questions.every((question) => question.subject === 'math' && question.difficulty === 1 && question.type !== 'true_false'))
  await page.evaluate((attemptId) => window.studyApi.finishExamAttempt(attemptId, false), easyExam.attempt.id)
  // 多选题计分规则回归：计算机难度3共34题（14道多选）全量入卷，可直接挑多选验证少选/错选/全对。
  const scoringExam = await page.evaluate(() =>
    window.studyApi.startExamAttempt({
      kind: 'mock',
      subject: 'computer',
      difficulty: 3,
      questionCount: 34,
      durationMinutes: 30
    })
  )
  const multiItems = scoringExam.attempt.items.filter(
    (item) => scoringExam.questions.find((question) => question.id === item.questionId)?.type === 'multiple_choice'
  )
  assert.equal(multiItems.length, 14, '计算机难度3应包含14道多选题')
  const questionFor = (item) => scoringExam.questions.find((question) => question.id === item.questionId)
  const fullItem = multiItems[0]
  const partialItem = multiItems[1]
  const wrongItem = multiItems[2]
  const fullQuestion = questionFor(fullItem)
  const partialQuestion = questionFor(partialItem)
  const wrongQuestion = questionFor(wrongItem)
  assert(Array.isArray(fullQuestion.answer) && fullQuestion.answer.length >= 2)
  assert(Array.isArray(partialQuestion.answer) && partialQuestion.answer.length >= 2)
  assert(Array.isArray(wrongQuestion.answer) && wrongQuestion.answer.length >= 2)
  const wrongKey = wrongQuestion.options.map((option) => option.key).find((key) => !wrongQuestion.answer.includes(key))
  assert(wrongKey, '应有错误选项可用于错选回归')
  await page.evaluate(({ itemId, answer }) => window.studyApi.submitAnswer(itemId, answer), { itemId: fullItem.id, answer: fullQuestion.answer })
  await page.evaluate(({ itemId, answer }) => window.studyApi.submitAnswer(itemId, answer), { itemId: partialItem.id, answer: [partialQuestion.answer[0]] })
  await page.evaluate(({ itemId, answer }) => window.studyApi.submitAnswer(itemId, answer), { itemId: wrongItem.id, answer: [wrongKey] })
  const scoringResult = await page.evaluate((attemptId) => window.studyApi.finishExamAttempt(attemptId, false), scoringExam.attempt.id)
  assert.equal(scoringResult.correct, 1, '全对1题')
  assert.equal(scoringResult.partial, 1, '少选1题')
  assert.equal(scoringResult.score, 3.9, '34题等权：全对2.9 + 少选1 = 3.9')
  assert(info.dbPath.startsWith(dataDir), '打包版应使用隔离测试数据目录')
  // Packaged build blocks http(s) at the main-process layer. App must still be usable after a reload.
  await page.reload()
  await page.locator('.question-number').waitFor({ state: 'visible' })
  assert.deepEqual(errors, [])
  const shot = resolve(ROOT, 'artifacts', 'screenshots', '11-packaged-app.png')
  await page.screenshot({ path: shot })
  result = { passed: true, title: await page.title(), version: info.version, dbPath: info.dbPath, approved: overview.totalApproved, screenshot: shot }
  console.log('[packaged-smoke] PASS', JSON.stringify(result))
} catch (error) {
  result = { passed: false, error: String(error?.stack ?? error) }
  console.error('[packaged-smoke] FAIL', error)
  process.exitCode = 1
} finally {
  try {
    if (app) await app.close()
  } catch {
    // ignore
  }
  writeFileSync(resolve(ROOT, 'artifacts', 'packaged-smoke-report.json'), JSON.stringify(result, null, 2) + '\n', 'utf8')
}
