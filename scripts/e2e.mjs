#!/usr/bin/env node
/**
 * 真实 Electron 端到端验收脚本。
 * 运行：node scripts/e2e.mjs（需先执行 electron-vite build）
 * 使用独立 userData 目录与真实 SQLite 文件；仅替换主进程保存对话框以验证导出落盘。
 */
import { _electron as electron } from 'playwright-core'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import http from 'node:http'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ARTIFACTS = resolve(ROOT, 'artifacts')
const SHOTS = resolve(ARTIFACTS, 'screenshots')
const EXPORTS = resolve(ARTIFACTS, 'exports')
const DATA_DIR = resolve(ARTIFACTS, 'e2e-user-data', 'acceptance')
const UPLOAD_FIXTURE = resolve(ARTIFACTS, 'e2e-user-data', 'upload-fixture.png')
const ELECTRON = resolve(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe')

rmSync(DATA_DIR, { recursive: true, force: true })
mkdirSync(DATA_DIR, { recursive: true })
mkdirSync(SHOTS, { recursive: true })
mkdirSync(EXPORTS, { recursive: true })

// 主 E2E 要逐题操作固定的 math-01/math-12/...；练习顺序另有随机性单测覆盖。
const env = { ...process.env, ZSB_STUDY_DATA_DIR: DATA_DIR, ZSB_DISABLE_SHUFFLE: '1' }
delete env.ELECTRON_RUN_AS_NODE

const steps = []
const consoleErrors = []
const pageErrors = []
let app = null
let page = null
let mockAiServer = null
let mockAiBase = ''
const mockAiRequests = []
let mockBoardReviewRequests = 0
let baseApproved = 0

const mockGeneratedQuestion = {
  knowledgePoint: 'AI 出题接口自测',
  stem: '【接口自测】根据题干约定，下列选项中属于本次 AI 出题测试唯一正确项的是（　）。',
  material: null,
  options: [
    { key: 'A', text: '未按题干约定设置的干扰项一' },
    { key: 'B', text: '按题干约定设置的唯一正确项' },
    { key: 'C', text: '与题干约定无关的干扰项二' },
    { key: 'D', text: '与题干约定相反的干扰项三' }
  ],
  answer: 'B',
  explanationSteps: [
    { title: '核对题干约定', content: '题干约定说明 B 项为本次接口自测的唯一正确项，其余选项均未按约定设置。' },
    { title: '得出结论', content: '逐项对照后只有 B 符合约定，故选 B。' }
  ],
  commonMistakes: ['误选 A 项，未核对题干约定。', '只凭选项长度猜测，没有逐项对照。'],
  errorTags: ['接口自测', '题干核对'],
  correctionAdvice: '先读题干约定，再逐项比较并排除。'
}

const mockExplanation = {
  why: '分段函数在分界点连续，需要左、右极限都等于该点的函数值。',
  how: '当 x 不等于 1 时先约分得到 x+1，再求 x 趋近 1 时的极限，最后令 a 等于这个极限值。',
  mistake: '你误选了 A（0），可能是直接把 x=1 代入分式后看到 0/0，就匆忙下结论，没有先约分求极限。',
  fix: '先因式分解并约分，再求极限；连续要求极限值等于函数值，因此 a 应取极限值 2。',
  steps: ['写出连续条件：极限等于函数值', '对 x 不等于 1 时因式分解并约分，求极限得 2', '令 a 等于极限值 2']
}

const mockBoardReview = {
  verdict: 'correct',
  recognizedExpression: '$\\lim_{x\\to0}\\frac{1-\\cos x}{x\\sin 3x}=\\frac16$',
  isCorrectExpression: true,
  summary: '已识别到等价无穷小替换：分母化成 $3x^2$，分子化成 $x^2/2$，比值 $1/6$，式子成立。',
  issues: [],
  suggestions: ['继续保持：替换后检查 $x$ 的次数是否一致。'],
  confidence: 92
}

function startMockAiServer() {
  return new Promise((resolveServer) => {
    mockAiServer = http.createServer((request, response) => {
      let body = ''
      request.on('data', (chunk) => {
        body += chunk
      })
      request.on('end', () => {
        let data = {}
        try {
          data = JSON.parse(body)
        } catch {
          // The mock only receives JSON from our OpenAI-compatible client.
        }
        const messages = Array.isArray(data.messages) ? data.messages : []
        const joined = messages
          .map((message) =>
            Array.isArray(message.content)
              ? message.content.map((part) => (typeof part === 'string' ? part : String(part?.text ?? ''))).join('\n')
              : String(message.content ?? '')
          )
          .join('\n')
        mockAiRequests.push({ url: request.url, auth: request.headers.authorization, data })
        let content = 'OK'
        if (joined.includes('【VISION_TEST_IMAGE】')) content = '红色，蓝色'
        else if (joined.includes('逐项辨析') && joined.includes('correctKeys')) {
          const keys = [...new Set([...joined.matchAll(/"key":"([A-H])"/g)].map((match) => match[1]))]
          const correctMatch = /"correctKeys":\[([^\]]*)\]/.exec(joined)
          const correctKeys = correctMatch ? [...correctMatch[1].matchAll(/"([A-H])"/g)].map((match) => match[1]) : []
          content = JSON.stringify({
            summary: 'E2E Mock 逐项辨析：正确项符合题干，其余选项为干扰项。',
            items: keys.map((key) => ({ key, content: correctKeys.includes(key) ? `选项 ${key} 正确：符合题干条件，应选。` : `不选选项 ${key}：该项是干扰项，不符合题干条件。` }))
          })
        }
        else if (joined.includes('连通性测试')) content = 'OK'
        else if (joined.includes('请生成')) content = JSON.stringify([mockGeneratedQuestion])
        else if (joined.includes('请讲解下面这道错题')) content = JSON.stringify(mockExplanation)
        else if (joined.includes('请审核学生上传的“画板答案”图片')) {
          mockBoardReviewRequests += 1
          content = JSON.stringify(mockBoardReview)
        }
        response.writeHead(200, { 'Content-Type': 'application/json' })
        response.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content } }] }))
      })
    })
    mockAiServer.listen(0, '127.0.0.1', () => {
      const address = mockAiServer.address()
      mockAiBase = `http://127.0.0.1:${address.port}/v1`
      resolveServer()
    })
  })
}

function log(message) {
  const line = `[e2e] ${message}`
  console.log(line)
  steps.push({ at: new Date().toISOString(), message })
}

async function launch() {
  app = await electron.launch({
    executablePath: ELECTRON,
    args: ['.'],
    cwd: ROOT,
    env,
    timeout: 30000
  })
  page = await app.firstWindow()
  page.setDefaultTimeout(12000)
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => pageErrors.push(String(error)))
  await page.waitForLoadState('domcontentloaded')
  return app
}

async function shot(name) {
  // E2E actions happen faster than a human would; dismiss transient toasts so
  // documentation screenshots show the page itself rather than old notifications.
  const closeButtons = page.locator('.toast-item > button')
  for (let index = (await closeButtons.count()) - 1; index >= 0; index -= 1) {
    await closeButtons.nth(index).click({ timeout: 800 }).catch(() => {})
  }
  await page.waitForTimeout(250)
  await page.screenshot({ path: resolve(SHOTS, `${name}.png`) })
}

async function overview() {
  return page.evaluate(() => window.studyApi.getOverview())
}

async function latestAttempt() {
  return page.evaluate(() => window.studyApi.getLatestActiveAttempt())
}

async function poll(label, getter, predicate, timeout = 9000, interval = 120) {
  const started = Date.now()
  let last
  while (Date.now() - started < timeout) {
    last = await getter()
    if (predicate(last)) return last
    await page.waitForTimeout(interval)
  }
  throw new Error(`等待超时：${label}；最后值=${JSON.stringify(last)?.slice(0, 700)}`)
}

async function currentBoardCount(itemId) {
  const payload = await latestAttempt()
  return payload.attempt.items.find((item) => item.id === itemId)?.board.items.length ?? -1
}

async function waitBoardCount(itemId, expected) {
  return poll(`画板元素数=${expected}`, () => currentBoardCount(itemId), (count) => count === expected)
}

async function canvasDrag(from, to, modifiers = []) {
  const box = await page.locator('.board-canvas').boundingBox()
  assert(box, '画板 canvas 应有布局尺寸')
  await page.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1])
  await page.mouse.down()
  for (const item of modifiers) await page.keyboard.down(item)
  const count = 12
  for (let i = 1; i <= count; i += 1) {
    await page.mouse.move(
      box.x + box.width * (from[0] + ((to[0] - from[0]) * i) / count),
      box.y + box.height * (from[1] + ((to[1] - from[1]) * i) / count),
      { steps: 2 }
    )
  }
  for (const item of modifiers) await page.keyboard.up(item)
  await page.mouse.up()
}

async function option(key) {
  await page.locator(`.option-row[data-option="${key}"]`).click()
}

async function submitAndWait(result) {
  await page.locator('.submit-btn').click()
  await page.locator('.analysis-hero h2').filter({ hasText: result === 'correct' ? '回答正确' : '回答错误' }).waitFor({
    state: 'visible'
  })
  await page.locator('.panel-tab.active').filter({ hasText: '解析' }).waitFor({ state: 'visible' })
}

async function stubSaveDialog(filePath) {
  await app.evaluate(({ dialog }, targetPath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: targetPath })
  }, filePath)
}

async function fillManualQuestion({ chapter, point, stem, type = 'true_false', step, mistakes, tags, advice, answer = '' }) {
  await page.selectOption('select[aria-label="科目"]', 'computer')
  await page.selectOption('select[aria-label="题型"]', type)
  await page.selectOption('select[aria-label="难度"]', '2')
  await page.fill('input[aria-label="章节"]', chapter)
  await page.fill('input[aria-label="知识点"]', point)
  await page.fill('textarea[aria-label="题干"]', stem)
  if (type === 'fill_blank') await page.fill('input[aria-label="填空题标准答案"]', answer)
  await page.fill('textarea[aria-label="第 1 步内容"]', step)
  await page.fill('textarea[aria-label="常见错误"]', mistakes)
  await page.fill('input[aria-label="错因标签"]', tags)
  await page.fill('textarea[aria-label="修改方法"]', advice)
}

async function configureAiThroughSettings() {
  await page.locator('.topbar .settings-btn').click()
  const settings = page.locator('.modal-card').filter({ hasText: '设置、AI 接口与本地数据' })
  await settings.waitFor({ state: 'visible' })
  await settings.locator('input[aria-label="AI Base URL"]').waitFor({ state: 'visible' })
  await settings.locator('input[aria-label="AI 服务商显示名"]').fill('本地 Mock AI')
  await settings.locator('input[aria-label="AI 模型名称"]').fill('mock-model')
  await settings.locator('input[aria-label="AI Base URL"]').fill(mockAiBase)
  await settings.locator('input[aria-label="AI API Key"]').fill('sk-e2e-test-key')
  await settings.getByRole('button', { name: '保存 AI 设置', exact: true }).click()
  await settings.locator('.ai-message').waitFor({ state: 'visible' })
  await settings.getByRole('button', { name: '测试连接', exact: true }).click()
  await poll(
    'AI 设置页测试连接成功',
    async () => (await settings.locator('.ai-message').innerText()).trim(),
    (text) => text.includes('连接成功'),
    12000
  )
  await settings.locator('input[aria-label="AI 识图 Base URL"]').fill(mockAiBase)
  await settings.locator('input[aria-label="AI 识图模型"]').fill('mock-vision')
  await settings.getByRole('button', { name: '保存识图插件', exact: true }).click()
  await poll(
    '识图插件配置已保存',
    async () => page.evaluate(() => window.studyApi.getAiConfig()),
    (view) => view.visionModel === 'mock-vision' && view.visionBaseUrl === mockAiBase,
    12000
  )
  await settings.getByRole('button', { name: /测试识图连接/ }).click()
  await poll(
    '识图插件连接测试成功',
    async () => (await settings.locator('.ai-message').innerText()).trim(),
    (text) => text.includes('识图插件连接成功'),
    12000
  )
  // The API key must never be echoed back to the renderer.
  assert.equal(await settings.locator('input[aria-label="AI API Key"]').inputValue(), '')
  const configView = await page.evaluate(() => window.studyApi.getAiConfig())
  assert.equal(configView.hasApiKey, true)
  assert.equal(configView.visionModel, 'mock-vision')
  assert.equal(Object.prototype.hasOwnProperty.call(configView, 'apiKey'), false)
  assert.equal(JSON.stringify(configView).includes('sk-e2e-test-key'), false)
  await settings.locator('.modal-close').click()
  await settings.waitFor({ state: 'hidden' })
}

async function run() {
  await startMockAiServer()
  log(`本地 OpenAI 兼容 Mock 服务已启动：${mockAiBase}（仅用于自动化验收，不是真实模型）`)
  log('启动第一轮 Electron 应用（独立 userData）')
  await launch()
  await page.locator('.question-number').filter({ hasText: '第 1 题' }).waitFor({ state: 'visible' })
  await page.waitForTimeout(500)

  let ov = await overview()
  baseApproved = ov.totalApproved
  assert(ov.subjects.every((subject) => subject.questionCount >= 490), '清洗后四科题量应各至少 490 题')
  assert.equal(ov.subjects.reduce((sum, subject) => sum + subject.questionCount, 0), baseApproved)
  const bankClean = await page.evaluate(async () => {
    const bankQuestions = await window.studyApi.listBankQuestions()
    return {
      total: bankQuestions.length,
      variantCount: bankQuestions.filter((question) => String(question.stem).includes('母题')).length,
      mathTrueFalse: bankQuestions.filter((question) => question.subject === 'math' && question.type === 'true_false').length,
      mathTypes: [...new Set(bankQuestions.filter((question) => question.subject === 'math').map((question) => question.type))].sort()
    }
  })
  assert.equal(baseApproved, 8449)
  assert.equal(bankClean.total, 8449)
  assert.equal(bankClean.variantCount, 0, '题库不应包含“母题变式”套壳题')
  assert.equal(bankClean.mathTrueFalse, 0, '高等数学不设判断题')
  assert.deepEqual(bankClean.mathTypes, ['fill_blank', 'multiple_choice', 'single_choice'])
  assert.match(ov.scopeNote, /山东/)
  assert.equal(await page.title(), '知升专升本')
  log('首屏载入、题库 8449（数学 2424/英语 1505/计算机 2615/语文 1905）；无“母题变式”套壳题，数学无判断题，数学仅单选/多选/填空')
  await shot('01-practice-initial')

  // Right panel fullscreen / collapse / expand.
  await page.locator('button[aria-label="全屏画板与解析"]').click()
  await page.locator('.right-panel.is-fullscreen').waitFor({ state: 'visible' })
  await page.keyboard.press('Escape')
  await page.locator('.right-panel.is-fullscreen').waitFor({ state: 'detached' })
  await page.locator('button[aria-label="收起右栏"]').click()
  await page.locator('.expand-right-tab').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.right-panel').count(), 0)
  await page.locator('.expand-right-tab').click()
  await page.locator('.right-panel .board-canvas').waitFor({ state: 'visible' })
  log('右栏全屏（Esc 退出）、收起、展开均正常')

  await configureAiThroughSettings()
  log('设置页配置 OpenAI 兼容接口：OS 安全存储保存 Key、不回显 Key、Mock 连通性测试通过')

  const firstAttempt = await latestAttempt()
  const mathAttemptId = firstAttempt.attempt.id
  const firstItemId = firstAttempt.attempt.items[0].id
  assert.equal(firstAttempt.attempt.items[0].questionId, 'math-01')
  const initialChapterItems = firstAttempt.attempt.items.length
  assert(initialChapterItems >= 5, '函数极限章节应至少有 5 题')
  log(`SQLite 练习会话含 ${initialChapterItems} 道数学题，当前为 math-01`)

  // ---------- 本题小技巧 ----------
  await page.locator('.question-panel .tip-hint-button').click()
  await page.locator('#question-tip-panel').waitFor({ state: 'visible' })
  const questionTipText = await page.locator('#question-tip-panel').innerText()
  assert.match(questionTipText, /做题提醒/)
  assert.match(questionTipText, /1-cos x 的等价替换/)
  assert.match(questionTipText, /一减余弦/)
  assert.equal(await page.locator('#question-tip-panel .tip-recommend').getAttribute('data-tip-id'), 'tip-math-001')
  assert.match(questionTipText, /例题拆解/)
  assert.match(questionTipText, /易错提醒/)
  assert.equal(await page.locator('#question-tip-panel .tip-formula-sheet').count(), 1)
  assert.equal(await page.locator('#question-tip-panel .tip-formula-sheet').getAttribute('data-formula-tip-id'), 'tip-math-294')
  assert.match(await page.locator('#question-tip-panel .tip-formula-sheet summary').innerText(), /本章公式速查/)
  await page.locator('#question-tip-panel .tip-formula-sheet summary').click()
  const formulaSheetText = await page.locator('#question-tip-panel .tip-formula-sheet').innerText()
  assert.match(formulaSheetText, /重要极限/)
  assert.match(formulaSheetText, /等价无穷小/)
  assert.match(formulaSheetText, /连续与间断/)
  await page.locator('#question-tip-panel .tip-panel-close').click()
  await page.locator('#question-tip-panel').waitFor({ state: 'detached' })
  log('本题小技巧按钮：math-01 展开显示做题提醒 + 匹配技巧卡「1-cos x 的等价替换/口诀/例题拆解/易错提醒」+ 本章公式速查，关闭后不遮挡做题')

  // ---------- 画板 ----------
  await page.locator('button[data-tool="pen"]').click()
  await canvasDrag([0.25, 0.3], [0.42, 0.5])
  await waitBoardCount(firstItemId, 1)
  log('鼠标钢笔笔迹已保存到 SQLite')

  await page.locator('button[aria-label="撤销"]').click()
  await waitBoardCount(firstItemId, 0)
  await page.locator('button[aria-label="重做"]').click()
  await waitBoardCount(firstItemId, 1)
  log('撤销 / 重做往返正确')

  await page.locator('button[data-tool="rect"]').click()
  await canvasDrag([0.56, 0.3], [0.72, 0.48])
  await waitBoardCount(firstItemId, 2)
  log('矩形工具在画板上生成元素')

  // lasso: cover both items, move selection, keep them
  await page.locator('button[data-tool="lasso"]').click()
  await canvasDrag([0.14, 0.2], [0.82, 0.62])
  await page.locator('.selection-bar').waitFor({ state: 'visible' })
  assert.match(await page.locator('.selection-bar').innerText(), /已选\s*2\s*项/)
  const beforeMove = await latestAttempt()
  const beforeX = beforeMove.attempt.items.find((item) => item.id === firstItemId).board.items[0].points[0].x
  const box = await page.locator('.board-canvas').boundingBox()
  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.4)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.32, box.y + box.height * 0.37, { steps: 8 })
  await page.mouse.up()
  await poll(
    '套索移动后第一个笔迹点的 x 改变',
    async () => {
      const payload = await latestAttempt()
      return payload.attempt.items.find((item) => item.id === firstItemId).board.items[0].points[0].x
    },
    (x) => Math.abs(x - beforeX) > 1
  )
  await page.locator('.selection-clear').click()
  log('套索圈选 2 项并拖动移动，位置已落盘')

  await page.locator('button[aria-label="插入文字"]').click()
  await page.locator('.insert-textarea').fill('换元后先平方，再代回检验。')
  await page.locator('.insert-panel button[type="submit"]').click()
  await waitBoardCount(firstItemId, 3)
  assert.equal((await latestAttempt()).attempt.items[0].board.items.at(-1).type, 'text')
  log('文字插入成功')

  await page.locator('button[aria-label="插入 LaTeX 公式"]').click()
  await page.locator('.insert-input').fill('\\frac{1}{2}\\int_0^1 x^2\\,dx')
  await page.locator('.insert-panel button[type="submit"]').click()
  await poll(
    'LaTeX 被渲染为透明 PNG 并插入',
    async () => {
      const payload = await latestAttempt()
      return payload.attempt.items.find((item) => item.id === firstItemId).board.items.map((item) => item.type + ':' + (item.kind ?? ''))
    },
    (list) => list.length === 4 && list[3] === 'image:latex',
    18000
  )
  log('LaTeX 公式经 KaTeX + html-to-image 栅格化后插入')

  await page.screenshot({ path: UPLOAD_FIXTURE, clip: { x: 360, y: 200, width: 260, height: 150 } })
  await page.locator('input[type="file"]').setInputFiles(UPLOAD_FIXTURE)
  await poll(
    '上传图片后画板共有 5 个元素',
    async () => {
      const payload = await latestAttempt()
      return payload.attempt.items.find((item) => item.id === firstItemId).board.items
    },
    (items) => items.length === 5 && items.at(-1).type === 'image' && items.at(-1).kind === 'upload',
    9000
  )
  log('本地图片上传、压缩与插入成功')

  await page.locator('button[aria-label="放大画板"]').click()
  assert.equal((await page.locator('.zoom-value').innerText()).trim(), '115%')
  await page.locator('button[aria-label="重置画板缩放"]').click()
  assert.equal((await page.locator('.zoom-value').innerText()).trim(), '100%')
  await page.locator('select[aria-label="画板底纹"]').selectOption('lines')
  await poll(
    '底纹切换为横线并落盘',
    async () => (await latestAttempt()).attempt.items.find((item) => item.id === firstItemId).board.background,
    (background) => background === 'lines'
  )
  log('缩放 +15% / 重置与底纹切换落盘成功')
  await page.waitForTimeout(500)
  await shot('02-board-filled')

  // Export PNG + PDF by stubbing only the main-process save dialog.
  const pngPath = resolve(EXPORTS, 'e2e-board.png')
  const pdfPath = resolve(EXPORTS, 'e2e-board.pdf')
  rmSync(pngPath, { force: true })
  rmSync(pdfPath, { force: true })
  await stubSaveDialog(pngPath)
  await page.locator('button[aria-label="导出 PNG"]').click()
  await poll('PNG 导出文件写入', async () => existsSync(pngPath) && statSync(pngPath).size, (size) => Boolean(size), 15000)
  const pngBytes = readFileSync(pngPath)
  assert.equal(pngBytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', '导出文件应具有 PNG 签名')
  assert(pngBytes.length > 5000, 'PNG 导出内容应非空')
  await page.waitForFunction(() => !document.querySelector('button[aria-label="导出 PNG"]')?.disabled)
  await stubSaveDialog(pdfPath)
  await page.locator('button[aria-label="导出 PDF"]').click()
  await poll('PDF 导出文件写入', async () => existsSync(pdfPath) && statSync(pdfPath).size, (size) => Boolean(size), 15000)
  const pdfBytes = readFileSync(pdfPath)
  assert.equal(pdfBytes.subarray(0, 4).toString(), '%PDF', '导出文件应具有 PDF 签名')
  assert(pdfBytes.length > 1000)
  log(`PNG（${pngBytes.length}B）与 PDF（${pdfBytes.length}B）通过系统保存对话框导出成功`)

  // ---------- 画板答案：保存/不保存 + AI 识图审核 ----------
  assert.equal(await page.evaluate(() => window.studyApi.getBoardAnswerReview('practice:math-01')), null)
  await page.locator('button[aria-label="提交画板答案"]').click()
  await page.locator('[data-testid="board-answer-modal"]').waitFor({ state: 'visible' })
  assert.match(await page.locator('[data-testid="board-answer-modal"]').innerText(), /保存并 AI 审核/)
  await page.getByRole('button', { name: '不保存', exact: true }).click()
  await page.locator('[data-testid="board-answer-modal"]').waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => window.studyApi.getBoardAnswerReview('practice:math-01')), null, '点“不保存”不应写入画板审核记录')
  assert.equal(mockBoardReviewRequests, 0, '点“不保存”不应发起 AI 识图请求')
  await page.locator('button[aria-label="提交画板答案"]').click()
  await page.locator('[data-testid="board-answer-modal"]').waitFor({ state: 'visible' })
  await page.getByRole('button', { name: '保存并 AI 审核', exact: true }).click()
  await page.locator('[data-testid="board-answer-modal"] .board-review-card').waitFor({ state: 'visible', timeout: 15000 })
  const boardReviewText = await page.locator('.board-review-card').innerText()
  assert.match(boardReviewText, /式子正确/)
  assert.match(boardReviewText, /等价无穷小替换/)
  assert.match(boardReviewText, /式子成立/)
  assert.equal(mockBoardReviewRequests, 1)
  const savedBoardReview = await page.evaluate(() => window.studyApi.getBoardAnswerReview('practice:math-01'))
  assert.equal(savedBoardReview.content.verdict, 'correct')
  assert.equal(savedBoardReview.content.isCorrectExpression, true)
  assert(savedBoardReview.imageDataUrl.startsWith('data:image/jpeg;base64,'), '保存的画板答案应为压缩后的 JPEG 图片')
  assert(savedBoardReview.imageDataUrl.length > 5000, '保存的画板答案图片应非空')
  await page.locator('[data-testid="board-answer-auto-ok"]').waitFor({ state: 'visible', timeout: 15000 })
  await poll(
    'AI 判正确后 math-01 自动提交并判为正确',
    async () => {
      const current = await latestAttempt()
      const item = current?.attempt.items.find((entry) => entry.questionId === 'math-01')
      return item?.submittedAt ? [Boolean(item.submittedAt), item.isCorrect] : null
    },
    (value) => Array.isArray(value) && value[0] === true && value[1] === true
  )
  await shot('02b-board-answer-review')
  await page.getByRole('button', { name: '查看解析', exact: true }).click()
  await page.locator('[data-testid="board-answer-modal"]').waitFor({ state: 'detached' })
  await page.locator('button[aria-label="查看画板答案审核"]').waitFor({ state: 'visible' })
  await page.locator('.analysis-hero h2').filter({ hasText: '回答正确' }).waitFor({ state: 'visible' })
  await page.locator('.panel-tab.active').filter({ hasText: '解析' }).waitFor({ state: 'visible' })
  ov = await overview()
  assert.equal(ov.wrongCount, 0, '答对不应进入错题本')
  await shot('03-analysis-correct')
  log('画板答案：点“不保存”不写记录也不请求 AI；点“保存并 AI 审核”返回“式子正确”后自动提交 math-01，可重新打开查看审核')
  log('AI 画板审核正确 → math-01 自动判为回答正确、解析面板自动打开（无需再手选或点提交）')
  const optionAnalysis = page.locator('[data-testid="option-analysis"]')
  await optionAnalysis.waitFor({ state: 'visible' })
  assert.equal(await optionAnalysis.locator('.option-analysis-row').count(), 4, '选择题解析应逐项列出 A/B/C/D 四个选项')
  assert.match(await optionAnalysis.innerText(), /正确项/)
  assert.match(await optionAnalysis.innerText(), /不选/)
  assert.match(await optionAnalysis.innerText(), /漏掉分母/)
  assert.match(await optionAnalysis.innerText(), /典型误算|系数/)
  log('选择题逐项辨析：math-01 解析中每个选项都说明“是什么/为什么选或不选”，A 正确，B/C/D 分别指出系数漏乘等典型错因')

  await page.getByRole('tab', { name: /画板/ }).click()
  await page.locator('.lock-ribbon').waitFor({ state: 'visible' })
  const countAfterLock = await currentBoardCount(firstItemId)
  await canvasDrag([0.2, 0.77], [0.5, 0.82])
  await page.waitForTimeout(600)
  assert.equal(await currentBoardCount(firstItemId), countAfterLock, '提交后画板内容不能再改变')
  const blockedMessage = await page.evaluate(async () => {
    const payload = await window.studyApi.getLatestActiveAttempt()
    const target = payload.attempt.items[0]
    const forged = structuredClone(target.board)
    forged.items.push({
      id: 'forged', type: 'stroke', tool: 'pen', points: [{ x: 1, y: 1, p: 1 }],
      color: '#000000', size: 2, opacity: 1
    })
    try {
      await window.studyApi.saveBoard(target.id, forged)
      return '保存意外成功'
    } catch (error) {
      return String(error?.message ?? error)
    }
  })
  assert.match(blockedMessage, /锁定/, '服务端应拒绝提交后改写画板')
  log('提交后界面与服务端双重锁定原画板过程，锁定写请求被拒绝')
  await page.getByRole('tab', { name: /解析/ }).click()

  await page.locator('.question-footer .nav-next').click()
  await page.locator('.question-number').filter({ hasText: '第 2 题' }).waitFor({ state: 'visible' })
  await page.locator('.question-footer .nav-next').click()
  await page.locator('.question-number').filter({ hasText: '第 3 题' }).waitFor({ state: 'visible' })
  await option('A') // math-12 的正确答案是 C，这里故意选 A
  await submitAndWait('wrong')
  ov = await overview()
  assert.equal(ov.wrongCount, 1, '答错应自动进入错题本')
  await shot('04-analysis-wrong-math08')
  log('第 3 题（math-12）故意选错：自动判错并进入错题本')
  await page.locator('.ai-coach-section .ai-explain-btn').waitFor({ state: 'visible' })
  await page.locator('.ai-coach-section .ai-explain-btn').click()
  await page.locator('.ai-coach-block.ai-why').waitFor({ state: 'visible', timeout: 15000 })
  const aiCoachText = await page.locator('.ai-coach-section').innerText()
  assert(aiCoachText.includes('为什么这么做'))
  assert(aiCoachText.includes('怎么做'))
  assert(aiCoachText.includes('你错在哪'))
  assert(aiCoachText.includes('怎么改'))
  await page.locator('.ai-coach-section').scrollIntoViewIfNeeded()
  await shot('04b-ai-explanation')
  await page.locator('.analysis-panel').evaluate((element) => {
    element.scrollTop = 0
  })
  log('AI 错题精讲：Mock 接口返回“为什么这么做/怎么做/你错在哪/怎么改”，已缓存并本地展示')

  await page.locator('.head-actions .mark-button:not(.tip-hint-button)').nth(0).click()
  await page.locator('.head-actions .mark-button:not(.tip-hint-button)').nth(1).click()
  await poll(
    '收藏与存疑计数各为 1',
    async () => {
      const current = await overview()
      return [current.favoriteCount, current.flaggedCount]
    },
    ([favorite, flagged]) => favorite === 1 && flagged === 1
  )
  log('收藏与标记存疑状态已写入 SQLite')

  await page.locator('.sheet-link').click()
  await page.locator('.modal-card').filter({ hasText: '答题卡' }).waitFor({ state: 'visible' })
  assert.equal(await page.locator('.sheet-cell').count(), initialChapterItems)
  await page.locator('.sheet-cell').nth(0).click()
  await page.locator('.question-number').filter({ hasText: '第 1 题' }).waitFor({ state: 'visible' })
  await poll(
    '答题卡跳回第 1 题并显示解析',
    async () => (await page.locator('.panel-tab.active').innerText()).trim(),
    (text) => text.includes('解析')
  )
  log(`答题卡显示 ${initialChapterItems} 格状态，点击题号可跳回已提交题并打开解析`)

  // ---------- 章节切换 ----------
  await page.locator('.chapter-switch').click()
  const chapterModal = page.locator('.modal-card').filter({ hasText: '选择练习章节' })
  await chapterModal.waitFor({ state: 'visible' })
  await chapterModal.locator('.subject-option').filter({ hasText: '英语' }).click()
  await chapterModal.locator('.chapter-row').filter({ hasText: '词汇与语法' }).locator('.start-btn').click()
  await page.locator('.context-path .subject-tag').filter({ hasText: '英语' }).waitFor({ state: 'visible' })
  const englishVocabCount = ov.subjects
    .find((subject) => subject.code === 'english')
    ?.chapters.find((chapter) => chapter.name === '词汇与语法')?.count
  assert(englishVocabCount && englishVocabCount >= 7, '英语词汇与语法章节应至少有 7 题')
  await page.locator('.progress-text').filter({ hasText: `0 / ${englishVocabCount}` }).waitFor({ state: 'visible' })
  log(`通过章节选择器切换到英语 · 词汇与语法（${englishVocabCount} 题）`)

  // ---------- 错题本 ----------
  await page.locator('.topbar .nav-item').filter({ hasText: '错题重练' }).click()
  await page.locator('.wrong-page').waitFor({ state: 'visible' })
  await page.locator('.wrong-card').filter({ hasText: '极限' }).waitFor({ state: 'visible' })
  assert.equal(await page.locator('.wrong-card').count(), 1)
  await shot('05-wrong-book')
  await page.locator('.retry-button').click()
  await poll(
    '错题重练会话只有 1 题',
    async () => (await page.locator('.progress-text').innerText()).trim(),
    (text) => text.replace(/\s+/g, ' ') === '已完成 0 / 1'
  )
  await page.locator('.option-row[data-option="C"]').click()
  await submitAndWait('correct')
  assert.equal((await overview()).wrongCount, 1, '第一版正确重练后不会自动移出错题本')
  await page.locator('.topbar .nav-item').filter({ hasText: '错题重练' }).click()
  await page.locator('.wrong-page').waitFor({ state: 'visible' })
  await page.locator('.remove-wrong').click()
  await page.locator('.wrong-page .empty-card').waitFor({ state: 'visible' })
  await poll('移出错题本后计数为 0', async () => (await overview()).wrongCount, (count) => count === 0)
  assert.match(await page.locator('.wrong-page').innerText(), /错题本还是空的|错题本/)
  log('错题重练成功完成；手动“已掌握，移出”后错题计数归零')

  // ---------- 收藏 ----------
  await page.locator('.topbar .nav-item').filter({ hasText: '收藏' }).click()
  await page.locator('.favorites-page').waitFor({ state: 'visible' })
  // 收藏的是刚提交错误的 math-12（分段函数连续性），而不是 math-01。
  await page.locator('.favorite-card').filter({ hasText: '第二个重要极限与幂指函数极限' }).waitFor({ state: 'visible' })
  await page.locator('.favorites-page .page-heading .btn-primary').click()
  await poll(
    '收藏练习只有 1 题',
    async () => (await page.locator('.progress-text').innerText()).trim(),
    (text) => text.replace(/\s+/g, ' ') === '已完成 0 / 1'
  )
  await page.locator('.option-row[data-option="C"]').click()
  await submitAndWait('correct')
  await page.locator('.topbar .nav-item').filter({ hasText: '收藏' }).click()
  await page.locator('.favorites-page').waitFor({ state: 'visible' })
  await page.locator('.favorite-foot button').click()
  await page.locator('.favorites-page .empty-state').waitFor({ state: 'visible' })
  await poll('取消收藏后收藏计数为 0', async () => (await overview()).favoriteCount, (count) => count === 0)
  log('收藏练习成卷、作答正确；取消收藏后收藏计数归零')

  // ---------- 题库管理与手动录题 ----------
  await page.locator('.topbar .nav-item').filter({ hasText: '题库管理' }).click()
  await page.locator('.bank-page').waitFor({ state: 'visible' })
  await page.locator('.bank-table tbody tr').first().waitFor({ state: 'visible' })
  assert.equal(await page.locator('.bank-table tbody tr').count(), Math.min(40, baseApproved))
  await shot('06-bank-initial')
  await page.getByRole('button', { name: '手动录题', exact: true }).click()
  await page.locator('.modal-card').filter({ hasText: '手动录题' }).waitFor({ state: 'visible' })
  await fillManualQuestion({
    chapter: 'E2E 手动录题章节',
    point: '断电后的存储器',
    stem: '判断题：计算机断电后，RAM 中尚未保存的数据通常会丢失。',
    step: 'RAM 是易失性存储器；断电后其中的数据通常丢失，因此应选“正确”。',
    mistakes: '把 RAM 与 ROM 混淆，误以为断电后数据仍保留。',
    tags: '存储器，易失性，RAM',
    advice: '用两列表对比 RAM 与 ROM 的断电特性，再做一次判断。'
  })
  await page.locator('.confirm-check input[type="checkbox"]').check()
  await page.locator('.modal-body').evaluate((element) => {
    element.scrollTop = 0
  })
  await page.waitForTimeout(150)
  await shot('07-manual-form')
  await page.locator('.modal-card .modal-footer button').filter({ hasText: '确认无误并入库' }).click()
  await poll('手动判断题入库成功', async () => (await overview()).totalApproved, (count) => count === baseApproved + 1, 15000)
  const afterManual = await overview()
  const manualChapter = afterManual.subjects.find((subject) => subject.code === 'computer')?.chapters.find((chapter) => chapter.name === 'E2E 手动录题章节')
  assert.equal(manualChapter?.count, 1, '新章节与题量应出现在本地题库统计中')
  await shot('08-bank-after-manual')
  log(`通过真实表单录入判断题并确认入库：已审核 ${baseApproved + 1} 题，新章节统计可见`)

  // Draft -> publish path through the UI
  await page.getByRole('button', { name: '手动录题', exact: true }).click()
  await page.locator('.modal-card').filter({ hasText: '手动录题' }).waitFor({ state: 'visible' })
  await fillManualQuestion({
    chapter: 'E2E 草稿章节',
    point: 'IPv4 地址位数',
    stem: 'IPv4 地址由 ______ 位二进制数组成。',
    type: 'fill_blank',
    answer: '32',
    step: 'IPv4 地址分 4 段，每段 8 位，因此总长度为 4×8=32 位。',
    mistakes: '把 IPv4 的 32 位与 IPv6 的 128 位混淆。',
    tags: 'IPv4，网络基础',
    advice: '将 IPv4 与 IPv6 的地址长度并列记忆。'
  })
  // The form advertises Ctrl+Enter as the draft shortcut; use it here so the
  // submit path is tested through the hotkey as well as the footer button.
  await page.keyboard.press('Control+Enter')
  await poll(
    '草稿保存且不进入正式题库',
    async () => {
      const current = await overview()
      return [current.draftCount, current.totalApproved]
    },
    ([draft, approved]) => draft === 1 && approved === baseApproved + 1,
    12000
  )
  await page.locator('select[aria-label="按审核状态筛选"]').selectOption('draft')
  await page.locator('.bank-table tbody tr.is-draft').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.bank-table tbody tr.is-draft .review-pill').innerText(), '草稿')
  await page.locator('.bank-table tbody tr.is-draft .row-action').click()
  const publishModal = page.locator('.modal-card').filter({ hasText: '确认草稿入库' })
  await publishModal.waitFor({ state: 'visible' })
  await publishModal.locator('.confirm-check input[type="checkbox"]').check()
  await publishModal.locator('.modal-footer button').filter({ hasText: '确认并入库' }).click()
  await poll(
    `草稿发布后已审核 ${baseApproved + 2}、草稿 0`,
    async () => {
      const current = await overview()
      return [current.totalApproved, current.draftCount, current.totalAll]
    },
    ([approved, draft, all]) => approved === baseApproved + 2 && draft === 0 && all === baseApproved + 2,
    12000
  )
  assert.equal(await page.locator('.bank-table tbody tr.is-draft').count(), 0)
  log(`填空题草稿保存后不进入练习；二次确认后发布，正式题库达到 ${baseApproved + 2} 题`)

  // ---------- AI 出题 → 待审核 → 人工审核入库 ----------
  await page.getByRole('button', { name: 'AI 出题', exact: true }).click()
  const aiModal = page.locator('.modal-card').filter({ hasText: 'AI 只负责起草' })
  await aiModal.waitFor({ state: 'visible' })
  await aiModal.locator('select[aria-label="AI 出题科目"]').selectOption('computer')
  await aiModal.locator('input[aria-label="AI 出题章节"]').fill('AI E2E 出题章节')
  await aiModal.locator('input[aria-label="AI 出题知识点"]').fill('AI 出题接口自测')
  await aiModal.locator('select[aria-label="AI 出题题型"]').selectOption('single_choice')
  await aiModal.locator('select[aria-label="AI 出题数量"]').selectOption('1')
  await aiModal.getByRole('button', { name: '让 AI 出题', exact: true }).click()
  await aiModal.locator('.ai-result-card').waitFor({ state: 'visible', timeout: 20000 })
  assert.equal(await aiModal.locator('.ai-result-card').count(), 1)
  assert.match(await aiModal.locator('.pending-badge').innerText(), /待人工核对/)
  await poll(
    'AI 初稿写入待审核，不增加已审核题量',
    async () => {
      const current = await overview()
      return [current.totalApproved, current.pendingCount, current.totalAll]
    },
    ([approved, pending, all]) => approved === baseApproved + 2 && pending === 1 && all === baseApproved + 3
  )
  await shot('07b-ai-generated')
  await aiModal.locator('.modal-footer button').filter({ hasText: '关闭' }).click()
  await aiModal.waitFor({ state: 'hidden' })
  await page.locator('.bank-table tbody tr.is-pending').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.bank-table tbody tr.is-pending').count(), 1)
  const pendingRowText = await page.locator('.bank-table tbody tr.is-pending').innerText()
  assert.match(pendingRowText, /AI 生成/)
  assert.match(pendingRowText, /待审核/)
  await page.locator('.bank-table tbody tr.is-pending .row-action').click()
  const aiReviewModal = page.locator('.modal-card').filter({ hasText: '审核 AI 生成题并入库' })
  await aiReviewModal.waitFor({ state: 'visible' })
  await aiReviewModal.locator('.confirm-ai-warning').waitFor({ state: 'visible' })
  await aiReviewModal.locator('.confirm-check input[type="checkbox"]').check()
  await aiReviewModal.locator('.modal-footer button').filter({ hasText: '审核通过并入库' }).click()
  await poll(
    'AI 题经人工确认后入库',
    async () => {
      const current = await overview()
      return [current.totalApproved, current.pendingCount, current.totalAll]
    },
    ([approved, pending, all]) => approved === baseApproved + 3 && pending === 0 && all === baseApproved + 3,
    12000
  )
  const bankWithAi = await page.evaluate(() => window.studyApi.listBankQuestions())
  const approvedAiRow = bankWithAi.find((question) => question.origin === 'ai')
  assert(approvedAiRow && approvedAiRow.review.status === 'approved' && approvedAiRow.chapter === 'AI E2E 出题章节')
  log(`AI 出题（Mock 兼容接口）生成 1 道初稿 → 待审核（不入练习）→ 人工勾选确认 → 已审核题库 ${baseApproved + 3} 题`)

  // ---------- 设置与备份 ----------
  await page.locator('.topbar .settings-btn').click()
  const settings = page.locator('.modal-card').filter({ hasText: '设置、AI 接口与本地数据' })
  await settings.waitFor({ state: 'visible' })
  assert.match(await settings.innerText(), /仅本机/)
  assert.match(await settings.innerText(), /WAL/)
  await settings.getByRole('button', { name: '立即备份', exact: true }).click()
  await settings.locator('.backup-result').waitFor({ state: 'visible' })
  const backupPath = (await settings.locator('.backup-result .mono').innerText()).trim()
  assert(existsSync(backupPath), `备份文件应实际存在：${backupPath}`)
  assert(statSync(backupPath).size > 10000)
  await shot('09-settings')
  await settings.locator('.modal-close').click()
  await settings.waitFor({ state: 'hidden' })
  log(`设置页显示本地数据路径；立即备份生成可验证文件 ${backupPath}`)

  // Resume the math chapter so the pre-restart active attempt is the one that
  // owns the rich board (stroke, rectangle, text, LaTeX image, upload image).
  await page.locator('.topbar .nav-item').filter({ hasText: '章节练习' }).click()
  const mathPicker = page.locator('.modal-card').filter({ hasText: '选择练习章节' })
  await mathPicker.waitFor({ state: 'visible' })
  await mathPicker.locator('.subject-option').filter({ hasText: '高等数学' }).click()
  await mathPicker.locator('.chapter-row').filter({ hasText: '极限' }).locator('.start-btn').click()
  await page.locator('.context-path .subject-tag').filter({ hasText: '高等数学' }).waitFor({ state: 'visible' })
  await page.locator('.question-number').filter({ hasText: '第 2 题' }).waitFor({ state: 'visible' })
  // Make the resumed math attempt the most recently updated one so restart opens it.
  // startChapterAttempt(resume) itself is read-only, so use its stable attempt/item ids.
  await page.evaluate(async ({ attemptId, itemId }) => {
    await window.studyApi.heartbeat({ attemptId, itemId, deltaMs: 1000 })
  }, { attemptId: mathAttemptId, itemId: firstItemId })
  await poll('恢复的数学会话成为最近活跃会话', async () => (await latestAttempt()).attempt.id, (id) => id === mathAttemptId)
  const resumedMath = await latestAttempt()
  const math01 = resumedMath.attempt.items.find((item) => item.questionId === 'math-01')
  assert(math01?.submittedAt, '恢复的数学会话应保留已提交的 math-01')
  assert.equal(math01.board.items.length, 5, '恢复的数学会话应保留 5 个画板元素')
  const beforeQuit = await overview()
  const beforeAttempt = await latestAttempt()
  const beforeItem = beforeAttempt.attempt.items.find((item) => item.questionId === 'math-01')
  assert.equal(beforeAttempt.attempt.id, resumedMath.attempt.id)
  assert.equal(beforeQuit.totalApproved, baseApproved + 3)
  log('准备重启应用，核验数据持久化')
  await app.close()
  app = null
  page = null
  await new Promise((resolveSleep) => setTimeout(resolveSleep, 500))

  await launch()
  await page.locator('.question-number').filter({ hasText: '第 2 题' }).waitFor({ state: 'visible' })
  await page.locator('.context-path .subject-tag').filter({ hasText: '高等数学' }).waitFor({ state: 'visible' })
  await page.waitForTimeout(600)
  const afterRestart = await overview()
  assert.equal(afterRestart.totalApproved, baseApproved + 3, '重启后已审核题量应保持')
  assert.equal(afterRestart.totalAll, baseApproved + 3)
  assert.equal(afterRestart.draftCount, 0)
  assert.equal(afterRestart.wrongCount, 0)
  assert.equal(afterRestart.favoriteCount, 0)
  const restartedAttempt = await latestAttempt()
  assert(restartedAttempt, '重启后仍应恢复上次进行中的练习')
  const restoredItems = restartedAttempt.attempt.items
  const restoredTarget = restoredItems.find((item) => item.questionId === beforeItem.questionId)
  assert(restoredTarget?.submittedAt, '重启后上次已提交题目的提交状态应保留')
  assert.equal(restoredTarget.board.items.length, 5, '重启后画板原过程（5 个元素）应保留')
  assert.equal(restoredTarget.submittedAt, beforeItem.submittedAt, '重启后提交时间应保持不变')
  assert.deepEqual(restoredTarget.board, beforeItem.board, '重启后画板 JSON 应与退出前一致')
  assert.equal(restartedAttempt.attempt.id, beforeAttempt.attempt.id)
  const bankAfter = await page.evaluate(() => window.studyApi.listBankQuestions())
  assert(bankAfter.some((q) => q.chapter === 'E2E 手动录题章节' && q.review.status === 'approved'))
  assert(bankAfter.some((q) => q.chapter === 'E2E 草稿章节' && q.type === 'fill_blank' && q.review.status === 'approved'))
  assert(bankAfter.some((q) => q.origin === 'ai' && q.chapter === 'AI E2E 出题章节' && q.review.status === 'approved'))
  await shot('10-restarted-same-data')
  log(`重启后 ${baseApproved + 3} 道已审核题、已提交答案、锁定画板、手动录题、AI 题与统计均从同一 SQLite 恢复`)

  // ---------- 版式展示截图（重启后的空白 math-09 上做一页干净的草稿） ----------
  const showcaseItem = restartedAttempt.attempt.items.find((item) => item.questionId === 'math-09')
  assert(showcaseItem, '重启后应停留在 math-09（首道未提交题）')
  assert.equal(showcaseItem.board.items.length, 0)
  await page.locator('button[aria-label="插入文字"]').click()
  await page.locator('.insert-textarea').fill('等价无穷小（x→0）：')
  await page.locator('.insert-panel button[type="submit"]').click()
  await waitBoardCount(showcaseItem.id, 1)
  const insertedText = (await latestAttempt()).attempt.items.find((item) => item.id === showcaseItem.id).board.items[0]
  await page.locator('button[data-tool="lasso"]').click()
  await canvasDrag([0.2, 0.32], [0.83, 0.52])
  await page.locator('.selection-bar').waitFor({ state: 'visible' })
  const canvasBox = await page.locator('.board-canvas').boundingBox()
  await page.mouse.move(canvasBox.x + insertedText.x + 70, canvasBox.y + insertedText.y + 10)
  await page.mouse.down()
  await page.mouse.move(canvasBox.x + insertedText.x + 70 - 65, canvasBox.y + insertedText.y + 10 - 105, { steps: 8 })
  await page.mouse.up()
  await poll(
    '展示页文字被套索移到左上',
    async () => {
      const payload = await latestAttempt()
      return payload.attempt.items.find((item) => item.id === showcaseItem.id).board.items[0].y
    },
    (y) => y < insertedText.y - 80
  )
  await page.locator('.selection-clear').click()
  await page.locator('button[data-tool="axes"]').click()
  await canvasDrag([0.18, 0.79], [0.7, 0.32])
  await waitBoardCount(showcaseItem.id, 2)
  await page.locator('button[aria-label="插入 LaTeX 公式"]').click()
  await page.locator('.insert-input').fill('1-\\cos x\\sim\\frac{x^2}{2},\\qquad \\ln(1+x)\\sim x')
  await page.locator('.insert-panel button[type="submit"]').click()
  await poll(
    '展示页公式插入完成',
    async () => (await latestAttempt()).attempt.items.find((item) => item.id === showcaseItem.id).board.items.length,
    (count) => count === 3,
    18000
  )
  await page.waitForTimeout(300)
  await shot('12-board-showcase')
  log('重启后的 math-09 上生成一页含文字、坐标系与 LaTeX 的干净草稿，并截图留档')

  assert(mockAiRequests.length >= 3, '应实际调用 Mock AI：连通性测试、AI 出题、错题精讲')
  assert(mockAiRequests.every((request) => request.url === '/v1/chat/completions'), 'AI 请求应发往 OpenAI 兼容的 /chat/completions 端点')
  assert(mockAiRequests.every((request) => request.auth === 'Bearer sk-e2e-test-key'), 'AI 请求应携带保存的 Bearer Key')
  assert(mockAiRequests.some((request) => JSON.stringify(request.data).includes('请生成')), 'AI 出题应真实发送生成提示')
  assert(mockAiRequests.some((request) => JSON.stringify(request.data).includes('请讲解下面这道错题')), '错题精讲应真实发送错题上下文')
  assert(mockBoardReviewRequests >= 1, '画板答案应真实发送给识图模型审核')
  assert(
    mockAiRequests.some((request) => JSON.stringify(request.data).includes('data:image/jpeg;base64,')),
    '画板审核请求应包含画板截图 data URL'
  )

  assert.deepEqual(pageErrors, [], `渲染进程不应有未捕获异常：${pageErrors.join(' | ')}`)
  assert.deepEqual(consoleErrors, [], `浏览器控制台不应有 error：${consoleErrors.join(' | ')}`)
  log('无 pageerror、无 console.error；E2E 全部通过')
}

let failure = null
try {
  await run()
} catch (error) {
  failure = error
  console.error('[e2e] FAILED:', error)
  try {
    if (page && !page.isClosed()) await page.screenshot({ path: resolve(SHOTS, 'e2e-failure.png') })
  } catch {
    // Ignore failure screenshot errors.
  }
} finally {
  try {
    if (app) await app.close()
  } catch {
    // Ignore close errors.
  }
  try {
    if (mockAiServer) mockAiServer.close()
  } catch {
    // Ignore mock server close errors.
  }
  const report = {
    finishedAt: new Date().toISOString(),
    passed: failure === null,
    failure: failure ? String(failure?.stack ?? failure) : null,
    steps,
    pageErrors,
    consoleErrors,
    mockAiRequestCount: mockAiRequests.length
  }
  writeFileSync(resolve(ARTIFACTS, 'e2e-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8')
  console.log(`[e2e] report: artifacts/e2e-report.json; steps=${steps.length}; passed=${failure === null}`)
}

process.exit(failure ? 1 : 0)
