#!/usr/bin/env node
/** v2.0 新功能 UI 验收：技巧库、统计、限时训练、批量导入、AI 批改、协作房间。 */
import { _electron as electron } from 'playwright-core'
import http from 'node:http'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ARTIFACTS = resolve(ROOT, 'artifacts')
const SHOTS = resolve(ARTIFACTS, 'screenshots')
const DATA_DIR = resolve(ARTIFACTS, 'e2e-user-data', 'acceptance-v2')
const IMPORT_FILE = resolve(ARTIFACTS, 'e2e-v2-import.md')
const REAL_PAPER_FILE = resolve(ARTIFACTS, 'e2e-v2-authorized-paper.json')
const IMAGE_FILE = resolve(ARTIFACTS, 'e2e-image-import.png')
const MOBILE_SNAPSHOT_FILE = resolve(ARTIFACTS, 'e2e-v2-mobile-snapshot.json')
const E2E_IMAGE_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
writeFileSync(IMAGE_FILE, Buffer.from(E2E_IMAGE_BASE64, 'base64'))
rmSync(DATA_DIR, { recursive: true, force: true })
mkdirSync(DATA_DIR, { recursive: true })
mkdirSync(SHOTS, { recursive: true })
const steps = []
let mockVideoRequested = false
const mockGeneratedQuestion = {
  knowledgePoint: 'AI 试卷自测',
  stem: '【AI 试卷自测】下列选项中属于本次 AI 出题唯一正确项的是（　）。',
  material: null,
  options: [
    { key: 'A', text: '未按约定设置的干扰项一' },
    { key: 'B', text: '按约定设置的唯一正确项' },
    { key: 'C', text: '与约定无关的干扰项二' },
    { key: 'D', text: '与约定相反的干扰项三' }
  ],
  answer: 'B',
  explanationSteps: [
    { title: '核对约定', content: '约定说明 B 为唯一正确项。' },
    { title: '得出结论', content: '逐项对照后选 B。' }
  ],
  commonMistakes: ['误选 A 项，未核对约定。', '只凭选项长度猜测。'],
  errorTags: ['AI 试卷自测', '题干核对'],
  correctionAdvice: '先读题干约定，再逐项比较并排除。'
}
let app = null
let page = null
let mockServer = null
const pageErrors = []
const consoleErrors = []
let mockPaperSerial = 0
let mockPaperDuplicateInjected = false
let mockRealPaperExplainCalls = 0
let mockBoardReviewCalls = 0

function log(message) {
  const line = `[e2e-v2] ${message}`
  console.log(line)
  steps.push({ at: new Date().toISOString(), message })
}

function startMockAiServer() {
  return new Promise((resolveServer) => {
    mockServer = http.createServer((request, response) => {
      let body = ''
      request.on('data', (chunk) => {
        body += chunk
      })
      request.on('end', () => {
        let joined = ''
        try {
          const payload = JSON.parse(body)
          joined = (payload.messages || [])
            .map((message) =>
              Array.isArray(message.content)
                ? message.content.map((part) => (typeof part === 'string' ? part : String(part?.text ?? ''))).join('\n')
                : String(message.content || '')
            )
            .join('\n')
        } catch {
          joined = body
        }
        if (joined.includes('逐项辨析') && joined.includes('correctKeys')) {
          const keys = [...new Set([...joined.matchAll(/"key":"([A-H])"/g)].map((match) => match[1]))]
          const correctMatch = /"correctKeys":\[([^\]]*)\]/.exec(joined)
          const correctKeys = correctMatch ? [...correctMatch[1].matchAll(/"([A-H])"/g)].map((match) => match[1]) : []
          response.writeHead(200, { 'Content-Type': 'application/json' })
          response.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify({
            summary: 'E2E Mock 逐项辨析：正确项符合题干，其余选项为干扰项。',
            items: keys.map((key) => ({ key, content: correctKeys.includes(key) ? `选项 ${key} 正确：符合题干条件，应选。` : `不选选项 ${key}：该项是干扰项，不符合题干条件。` }))
          }) } }] }))
          return
        }
        if (joined.includes('请识别这张图片并分类')) {
          const isAnswer = joined.includes('只看答案')
          const isTip = joined.includes('公式技巧口诀')
          const imageAnalysis = isAnswer
            ? {
                kind: 'answer', confidence: 88, summary: 'E2E Mock：识别到答案与解析截图', transcript: '原式 = 1/6',
                notes: ['答案截图未含完整题干'],
                answerCard: { subject: 'math', chapter: '极限', title: 'E2E 图片答案：1-cos x 极限题', content: '原式 $=\\frac16$。由 $1-\\cos x\\sim\\frac{x^2}{2}$、$\\sin3x\\sim3x$ 得。', explanation: '等价无穷小替换' }
              }
            : isTip
              ? {
                  kind: 'tip', confidence: 90, summary: 'E2E Mock：识别到等价无穷小技巧', transcript: '1-cos x ~ x²/2', notes: [],
                  tip: { subject: 'math', chapter: '函数极限与连续', category: '等价无穷小', title: 'E2E 图片技巧：1-cos x 的等价替换', content: '当 $x\\to0$ 时，$1-\\cos x\\sim\\frac{x^2}{2}$。', mnemonic: '一减余弦，二分之方', example: '$\\lim_{x\\to0}\\frac{1-\\cos x}{x^2}=\\frac12$。', caution: '不要漏掉系数 $\\frac12$。', keywords: ['1-cos x', '等价无穷小'], difficulty: 1 }
                }
              : {
                  kind: 'question', confidence: 93, summary: 'E2E Mock：识别到一道等价无穷小单选题', transcript: '当 x→0 时，lim (1-cos x)/(x sin 3x)', notes: ['题目图片清晰，选项/答案由 Mock 给出'],
                  question: {
                    subject: 'math', chapter: '极限', knowledgePoint: '等价无穷小代换', type: 'single_choice', difficulty: 2,
                    stem: '【E2E 图片题】当 $x\\to0$ 时，$\\lim_{x\\to0}\\frac{1-\\cos x}{x\\sin 3x}=$（ ）。',
                    options: [{ key: 'A', text: '$\\frac16$' }, { key: 'B', text: '$1$' }, { key: 'C', text: '$\\frac13$' }, { key: 'D', text: '$0$' }],
                    answer: 'A', explanationSteps: [{ title: '等价替换', content: '$1-\\cos x\\sim\\frac{x^2}{2}$，$\\sin3x\\sim3x$。' }, { title: '求极限', content: '原式 $=\\frac{x^2/2}{3x^2}=\\frac16$。' }],
                    commonMistakes: ['漏掉 3x 的系数 3'], errorTags: ['等价无穷小'], correctionAdvice: '先写等价替换再约分'
                  }
                }
          response.writeHead(200, { 'Content-Type': 'application/json' })
          response.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(imageAnalysis) } }] }))
          return
        }
        if (joined.includes('【AI_PAPER_REQUEST】')) {
          const kind = /kind=([a-z_]+)/.exec(joined)?.[1] ?? 'single_choice'
          const count = Number(/count=(\d+)/.exec(joined)?.[1] ?? '1')
          const items = Array.from({ length: count }, () => {
            const serial = ++mockPaperSerial
            const base = { stem: `【AI 整卷自测 #${serial}】请选择符合题意的选项（　）。`, material: null, explanation: 'E2E 本地 Mock：用于验证整套卷生成，不是真实 AI。' }
            if (kind === 'single_choice') return { ...base, options: [{ key: 'A', text: '干扰项 A' }, { key: 'B', text: '正确项 B' }, { key: 'C', text: '干扰项 C' }, { key: 'D', text: '干扰项 D' }], answer: 'B' }
            if (kind === 'multiple_choice') return { ...base, options: [{ key: 'A', text: '正确项 A' }, { key: 'B', text: '干扰项 B' }, { key: 'C', text: '正确项 C' }, { key: 'D', text: '干扰项 D' }], answer: ['A', 'C'] }
            if (kind === 'true_false') return { ...base, options: [], answer: true }
            if (kind === 'fill_blank') return { ...base, options: [], answer: 'E2E 答案' }
            return { ...base, options: [], answer: 'E2E 参考答案（Mock）' }
          })
          if (!mockPaperDuplicateInjected && items.length >= 2) {
            items[1].stem = items[0].stem
            mockPaperDuplicateInjected = true
          }
          response.writeHead(200, { 'Content-Type': 'application/json' })
          response.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(items) } }] }))
          return
        }
        if (joined.includes('请基于这道真题卷题目生成 AI 解析')) {
          mockRealPaperExplainCalls += 1
          const analysis = {
            why: '先把 1+1 还原为两个单位合并，再直接引用基本加法事实，因此不需要列方程。',
            formulas: ['$a+b=b+a$：加法交换律，调整顺序不改变结果。', '$1+1=2$：基本加法事实，看到两个相同单位可直接得出。'],
            steps: ['读题确认是两个 1 相加。', '引用基本事实 $1+1=2$。', '检查选项并选 B。']
          }
          response.writeHead(200, { 'Content-Type': 'application/json' })
          response.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(analysis) } }] }))
          return
        }
        if (joined.includes('请审核学生上传的“画板答案”图片')) {
          mockBoardReviewCalls += 1
          const review = {
            verdict: 'correct',
            recognizedExpression: '$1+1=2$',
            isCorrectExpression: true,
            summary: '已识别到 $1+1=2$，等式成立，计算正确。',
            issues: [],
            suggestions: ['继续保持：把关键等式写完整。'],
            confidence: 90
          }
          response.writeHead(200, { 'Content-Type': 'application/json' })
          response.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(review) } }] }))
          return
        }
        if (joined.includes('请生成')) {
          response.writeHead(200, { 'Content-Type': 'application/json' })
          response.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify([mockGeneratedQuestion]) } }] }))
          return
        }
        const grade = {
          score: 82,
          level: '良好',
          summary: '解答思路方向正确，主要失分在最后一步的系数核对。',
          strengths: ['先判断了极限类型', '写出了关键等价无穷小'],
          issues: [{ location: '第二步', problem: '分母的系数没有平方。', fix: '写清 (3x)^2 或按规则重算系数。' }],
          nextSteps: ['再练 3 道同类极限替换题'],
          revisedExcerpt: '分母为 x·3x=3x²，原式为 (x²/2)/(3x²)=1/6。'
        }
        response.writeHead(200, { 'Content-Type': 'application/json' })
        response.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(grade) } }] }))
      })
    })
    mockServer.listen(0, '127.0.0.1', () => {
      const address = mockServer.address()
      resolveServer(`http://127.0.0.1:${address.port}/v1`)
    })
  })
}

async function nav(label) {
  await page.locator('.topbar .nav-item').filter({ hasText: label }).click()
}

async function shot(name) {
  await page.waitForTimeout(200)
  await page.screenshot({ path: resolve(SHOTS, `${name}.png`) })
}

try {
  const mockBase = await startMockAiServer()
  const env = { ...process.env, ZSB_STUDY_DATA_DIR: DATA_DIR }
  delete env.ELECTRON_RUN_AS_NODE
  app = await electron.launch({
    executablePath: resolve(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe'),
    args: ['.'],
    cwd: ROOT,
    env,
    timeout: 30000
  })
  page = await app.firstWindow()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (error) => pageErrors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  await page.waitForLoadState('domcontentloaded')
  await page.route('https://player.bilibili.com/**', async (route) => {
    mockVideoRequested = true
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<html><body>mock Bilibili player for E2E</body></html>' })
  })
  await page.locator('.question-number').waitFor({ state: 'visible' })

  const overview = await page.evaluate(() => window.studyApi.getOverview())
  const minPerSubject = Number(process.env.ZSB_E2E_MIN_PER_SUBJECT ?? 490)
  assert(overview.subjects.every((subject) => subject.questionCount >= minPerSubject), `四科都应有至少 ${minPerSubject} 题`)
  log(`首启题库 ${overview.subjects.map((subject) => subject.questionCount).join('/')}，合计 ${overview.totalApproved}`)

  await nav('技巧库')
  await page.locator('.tips-page').waitFor({ state: 'visible' })
  const tipCount = await page.locator('.tip-card').count()
  assert(tipCount === 428, `技巧库应有 428 条按章节整理的卡片，实际 ${tipCount}`)
  assert.equal(await page.locator('.tip-chapter-heading').count(), 30, '四科技巧应按 30 个题库章节分组展示')
  await page.locator('select[aria-label="技巧章节"]').selectOption('math::函数、极限与连续')
  await page.waitForTimeout(200)
  assert.equal(await page.locator('.tip-card').count(), 132)
  assert.match(await page.locator('.tips-grid').innerText(), /高数 · 函数、极限与连续/)
  assert.equal(await page.locator('.tip-type-box').count(), 2, '函数极限章节应按“极限与连续 / 函数”两个类型各装一个框')
  assert.equal(await page.locator('.tip-type-box[data-tip-type="极限与连续"] .tip-card').count(), 82)
  assert.equal(await page.locator('.tip-type-box[data-tip-type="函数"] .tip-card').count(), 50)
  assert.equal(
    await page.locator('.tip-type-box[data-tip-type="极限与连续"] .tip-card').nth(1).evaluate((element) => getComputedStyle(element).borderTopStyle),
    'dashed',
    '同类型框内相邻技巧应有虚线分隔'
  )
  await shot('14b-tips-grouped')
  await page.locator('select[aria-label="技巧章节"]').selectOption('english::阅读理解')
  await page.waitForTimeout(200)
  assert.equal(await page.locator('.tip-card').count(), 6)
  assert.match(await page.locator('.tips-grid').innerText(), /阅读理解/)
  await page.locator('select[aria-label="技巧章节"]').selectOption('all')
  await page.waitForTimeout(200)
  assert.equal(await page.locator('.tip-card').count(), 428)
  await page.locator('input[aria-label="搜索解题技巧"]').fill('1-cos')
  await page.waitForTimeout(200)
  assert((await page.locator('.tip-card').count()) >= 1, '应能搜到 1-cos 技巧')
  assert.match(await page.locator('.tips-grid').innerText(), /cos/)
  await page.locator('input[aria-label="搜索解题技巧"]').fill('抓大头')
  await page.waitForTimeout(200)
  assert((await page.locator('.tip-card').count()) >= 1, '应能搜到抓大头技巧')
  assert.match(await page.locator('.tips-grid').innerText(), /抓大头/)
  await shot('14-tips')
  log(`技巧库 ${tipCount} 条按 30 个章节分组；同类型（考点）技巧装同一个框、框内虚线 ◆ 分隔（函数极限 132 = 极限与连续 82 + 函数 50 两框 / 英语·阅读理解 6），可搜索含 1-cos x ~ x²/2 与抓大头卡片`)

  await nav('背单词')
  await page.locator('.words-page').waitFor({ state: 'visible' })
  assert.match(await page.locator('.level-switch').innerText(), /2903/)
  assert.match(await page.locator('.level-switch').innerText(), /883/)
  await page.locator('.level-switch').getByRole('button', { name: /小学基础词汇/ }).click()
  await page.waitForTimeout(150)
  assert.match(await page.locator('.word-main h2').innerText(), /^the$/i)
  assert.match(await page.locator('.word-phonetic').innerText(), /ðə/)
  await page.getByRole('button', { name: '显示中文释义、词性和例句', exact: true }).click()
  await page.locator('.word-revealed').waitFor({ state: 'visible' })
  assert.match(await page.locator('.word-revealed').innerText(), /art\. 那/)
  assert((await page.locator('.word-examples blockquote').count()) >= 1)
  await shot('26-english-words')
  await page.getByRole('button', { name: '认识，标记已掌握', exact: true }).click()
  await page.waitForTimeout(200)
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('zhisheng.words.v1')).known.length), 1)
  await page.locator('.level-switch').getByRole('button', { name: /核心词汇/ }).click()
  await page.waitForTimeout(150)
  assert.match(await page.locator('.word-main h2').innerText(), /^state$/i)
  await page.locator('.mode-switch').getByRole('button', { name: '词表搜索', exact: true }).click()
  await page.locator('input[aria-label="搜索英语单词"]').fill('database')
  await page.locator('.word-row').first().waitFor({ state: 'visible' })
  assert((await page.locator('.word-row').count()) >= 1)
  await page.locator('.word-row').first().click()
  assert.equal((await page.locator('.word-main h2').innerText()).trim(), 'database')
  assert.match(await page.locator('.word-revealed').innerText(), /数据库/)
  await page.locator('.mode-switch').getByRole('button', { name: '词表搜索', exact: true }).click()
  await page.locator('input[aria-label="搜索英语单词"]').fill('abstract')
  await page.locator('.word-row').first().waitFor({ state: 'visible' })
  assert.match(await page.locator('.word-row').first().innerText(), /abstract/)
  log('背单词：3786 词分核心 2903 / 小学基础 883（the 在基础区、is/are 也在基础区）；新增 PDF 词 abstract 可查；标记已掌握，搜索 database')

  await nav('统计')
  await page.locator('.stat-tiles').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.stat-tile').count(), 4)
  log('统计页显示累计作答、正确率、待复习与已考考试')

  await nav('模拟考试')
  await page.locator('.exam-centre-page').waitFor({ state: 'visible' })
  await page.locator('.exam-tabs button').filter({ hasText: '限时训练' }).click()
  await page.locator('select[aria-label="模拟考试科目"]').selectOption('math')
  await page.locator('input[aria-label="模拟考试题量"]').fill('3')
  await page.locator('input[aria-label="模拟考试分钟数"]').fill('5')
  await page.getByRole('button', { name: '生成并开始考试', exact: true }).click()
  await page.locator('.exam-bar').waitFor({ state: 'visible' })
  assert.match(await page.locator('.exam-bar').innerText(), /限时训练/)
  assert.equal(await page.locator('.question-number').filter({ hasText: '第 1 题' }).count(), 1)
  await shot('15-exam-running')
  await page.locator('.exam-bar-clock button').filter({ hasText: '提前交卷' }).click()
  await page.locator('.exam-result-body').waitFor({ state: 'visible' })
  assert.match(await page.locator('.exam-result-body').innerText(), /总分/)
  assert.match(await page.locator('.exam-result-body').innerText(), /未答/)
  await shot('15b-exam-result')
  await page.getByRole('button', { name: '关闭结果', exact: true }).click()
  log('限时训练：生成 3 题、显示倒计时、手动提前交卷并展示结果')

  await nav('统计')
  await page.locator('.exam-table tbody tr').first().waitFor({ state: 'visible' })
  assert.match(await page.locator('.exam-table').innerText(), /限时训练/)
  log('考试历史进入统计页')

  const importMarkdown = [
    '@科目: math',
    '@章节: E2E v2 批量导入章节',
    '@知识点: 批量导入测试',
    '@题型: single_choice',
    '@难度: 1',
    '@题干: 曲线 $y=x^2$ 在 $x=1$ 处的切线斜率是（　）。',
    '@选项A: $1$',
    '@选项B: $2$',
    '@选项C: $0$',
    '@选项D: $-1$',
    '@答案: B',
    '@解析1: 先求导：$y\'=2x$。',
    '@解析2: 代入 $x=1$，斜率为 2，选 B。',
    '@常见错误1: 把 $x=1$ 代入原函数而不是导函数。',
    '@常见错误2: 把切线斜率当作函数值。',
    '@错因标签: 导数, 切线',
    '@修改方法: 先求导，再代切点横坐标。'
  ].join('\n')
  writeFileSync(IMPORT_FILE, importMarkdown + '\n', 'utf8')
  await nav('学习工具')
  await page.locator('.tools-page').waitFor({ state: 'visible' })
  await page.locator('input[aria-label="选择批量导入文件"]').setInputFiles(IMPORT_FILE)
  await page.locator('.preview-card').waitFor({ state: 'visible' })
  assert.match(await page.locator('.preview-card').innerText(), /1 道可导入/)
  await page.locator('.rights-check input').check()
  await page.getByRole('button', { name: /导入 1 道为草稿/ }).click()
  await page.locator('.import-result').waitFor({ state: 'visible' })
  assert.match(await page.locator('.import-result').innerText(), /成功保存 1 道草稿/)
  await shot('16-batch-import')
  log('Markdown 批量导入：解析、声明勾选、写入 1 道草稿')

  await page.evaluate(async (base) => {
    await window.studyApi.saveAiConfig({
      providerName: 'E2E Mock AI', baseUrl: base, model: 'mock-grade-model', apiKey: 'sk-e2e-v2',
      visionBaseUrl: base, visionModel: 'mock-vision'
    })
  }, mockBase)
  await page.locator('.tool-tabs button').filter({ hasText: 'AI 批改' }).click()
  await page.locator('.grade-panel').waitFor({ state: 'visible' })
  await page.locator('.grade-form textarea').nth(0).fill('求极限 lim(x→0)(1-cos x)/(x sin 3x)，写出步骤。')
  await page.locator('.grade-form textarea').nth(1).fill('当 x→0 时，1-cos x ~ x²/2，sin 3x ~ 3x，所以原式 = (x²/2)/(x·3x) = 1/6。')
  await page.getByRole('button', { name: '开始 AI 批改', exact: true }).click()
  await page.locator('.grade-result').waitFor({ state: 'visible' })
  assert.match(await page.locator('.grade-result h3').innerText(), /82/)
  assert.ok((await page.locator('.history-row').count()) >= 1)
  await shot('17-ai-grade')
  log('AI 批改：界面提交解答 → 本地 Mock 返回 82 分成绩单、问题与修改建议')

  await page.locator('.tool-tabs button').filter({ hasText: '云同步' }).click()
  await page.locator('.cloud-panel').waitFor({ state: 'visible' })
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll('.cloud-actions button')].find((item) => item.textContent?.includes('生成手机 JSON 快照'))
    return Boolean(button && !button.disabled)
  })
  const mobileSnapshot = JSON.parse(await page.evaluate(() => window.studyApi.getMobileSnapshotJson()))
  assert.equal(mobileSnapshot.app, 'zhisheng-mobile')
  assert.equal(mobileSnapshot.version, 1)
  assert(Array.isArray(mobileSnapshot.study.wrong) && Array.isArray(mobileSnapshot.study.favorites))
  assert.equal(typeof mobileSnapshot.study.stats.answered, 'number')
  assert.equal(typeof mobileSnapshot.study.stats.correct, 'number')
  assert(mobileSnapshot.study.subjectStats && typeof mobileSnapshot.study.subjectStats.math.answered === 'number')
  assert(mobileSnapshot.study.daily && typeof mobileSnapshot.study.daily === 'object')
  assert(mobileSnapshot.study.boardDoc && mobileSnapshot.study.boardDoc.schemaVersion === 1)
  assert(!/apiKey|sk-e2e/i.test(JSON.stringify(mobileSnapshot)))
  await page.getByRole('button', { name: /生成手机 JSON 快照/ }).click()
  await page.locator('.cloud-message').filter({ hasText: '已生成手机 JSON 快照' }).waitFor({ state: 'visible' })

  const importSnapshot = structuredClone(mobileSnapshot)
  importSnapshot.study.favorites = ['math-01']
  importSnapshot.study.wrong = ['math-02']
  importSnapshot.study.review = { 'math-02': { level: 0, interval: 1, dueAt: Date.now() + 86400000 } }
  importSnapshot.study.stats = { answered: 987, correct: 654 }
  writeFileSync(MOBILE_SNAPSHOT_FILE, JSON.stringify(importSnapshot), 'utf8')
  await page.locator('input[aria-label="选择手机 JSON 快照文件"]').setInputFiles(MOBILE_SNAPSHOT_FILE)
  await page.getByText(/已合并：收藏 \+1/).waitFor({ state: 'visible' })
  const imported = JSON.parse(await page.evaluate(() => window.studyApi.getMobileSnapshotJson()))
  assert(imported.study.favorites.includes('math-01'))
  assert(imported.study.wrong.includes('math-02'))
  assert.equal(imported.study.review['math-02'].interval, 1)
  assert(imported.study.stats.answered < 987, '手机统计不应被反向导入')

  await page.locator('.tool-tabs button').filter({ hasText: '协作白板' }).click()
  await page.locator('.collab-panel').waitFor({ state: 'visible' })
  await page.getByRole('button', { name: '开启协作房间', exact: true }).click()
  await page.locator('.collab-share').waitFor({ state: 'visible' })
  assert.match(await page.locator('input[aria-label="当前协作房间码"]').inputValue(), /^\d{6}$/)
  assert.match(await page.locator('input[aria-label="当前协作房间地址"]').inputValue(), /^http:\/\//)
  await shot('18-collab-whiteboard')
  await page.getByRole('button', { name: '结束并离开', exact: true }).click()
  await page.locator('.collab-entry').waitFor({ state: 'visible' })
  log('协作白板界面：开启房间得到地址/房间码，退出后房间关闭')

  await nav('视频课堂')
  await page.locator('.video-page').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.course-tabs button').count(), 4)
  assert.equal(await page.locator('.episode-row').count(), 79)
  await page.locator('.course-tabs button').filter({ hasText: '英语' }).click()
  assert.equal(await page.locator('.episode-row').count(), 62)
  assert.equal(await page.locator('iframe.bilibili-frame').count(), 0)
  await page.getByRole('button', { name: '点击加载 B 站官方播放器', exact: true }).click()
  await page.locator('iframe.bilibili-frame').waitFor({ state: 'visible' })
  const iframeSrc = await page.locator('iframe.bilibili-frame').getAttribute('src')
  assert.match(iframeSrc, /player\.bilibili\.com\/player\.html\?bvid=BV1FD786aE5M&page=1/)
  await page.locator('.episode-search input').fill('虚拟')
  assert((await page.locator('.episode-row').count()) >= 1)
  await page.waitForTimeout(300)
  assert(mockVideoRequested, '应实际请求官方嵌入播放器 URL（E2E 中由本地 route 模拟返回）')
  await shot('22-bilibili-classroom')
  log('B站视频课堂：四科课程与 79/62/217/49 集目录、点击后才加载官方 embed 播放器、分集搜索')

  const authorizedPaper = {
    title: 'E2E 授权测试真题卷（非真实题）',
    subject: 'math',
    year: 2026,
    province: '山东',
    durationMinutes: 60,
    totalScore: 12,
    sourceTitle: 'E2E 测试用授权来源',
    sourceUrl: 'https://example.test/e2e-paper',
    license: '仅用于本机自动化测试的授权声明，不是真实真题',
    sections: [
      {
        title: '一、选择题',
        instructions: '',
        questions: [
          { id: 'q1', number: '1', typeLabel: '单项选择题', kind: 'single_choice', stem: '1+1=（　）。', options: ['1', '2', '3', '4'], answer: 'B', score: 3, explanation: '1+1=2。' },
          { id: 'q2', number: '2', typeLabel: '多项选择题', kind: 'multiple_choice', stem: '选出偶数。', options: ['2', '3', '4', '5'], answer: ['A', 'C'], score: 3, explanation: '2 和 4 是偶数。' }
        ]
      },
      {
        title: '二、解答题',
        instructions: '写出步骤。',
        questions: [
          { id: 'q3', number: '3', typeLabel: '计算题', kind: 'subjective', stem: '求函数 y=x^2 的导数。', answer: 'y\'=2x', score: 6, explanation: '评分参考：结果正确得 6 分。' }
        ]
      }
    ]
  }
  writeFileSync(REAL_PAPER_FILE, JSON.stringify(authorizedPaper, null, 2) + '\n', 'utf8')
  await nav('真题卷')
  await page.locator('.real-paper-page').waitFor({ state: 'visible' })
  await page.waitForFunction(() => document.querySelectorAll('.real-card').length >= 2)
  assert.equal(await page.locator('.real-card').count(), 22, '应内置22套全文抄录卷（2021–2025二十套 + 2026年12月两份）')
  const builtinText = await page.locator('.real-papers-list').innerText().catch(async () => await page.locator('.real-paper-page').innerText())
  assert.match(builtinText, /大学语文第一次模拟试题/)
  assert.match(builtinText, /高等数学（一）第一次模拟试题/)
  await page.getByRole('button', { name: '导入授权真题卷', exact: true }).click()
  await page.locator('input[aria-label="选择真题卷 JSON 文件"]').setInputFiles(REAL_PAPER_FILE)
  await page.locator('.import-preview').waitFor({ state: 'visible' })
  assert.match(await page.locator('.import-preview').innerText(), /3 题/)
  await page.locator('.grant-check input').check()
  await page.getByRole('button', { name: '导入本地真题卷', exact: true }).click()
  await page.waitForFunction(() => document.querySelectorAll('.real-card').length >= 3)
  assert.equal(await page.locator('.real-card').count(), 23, '内置22套 + 授权导入1套')
  const importedRealCard = page.locator('.real-card').filter({ hasText: 'E2E 授权测试真题卷' })
  await importedRealCard.getByRole('button', { name: '开始考试', exact: true }).click()
  await page.locator('.real-exam').waitFor({ state: 'visible' })
  await page.getByRole('button', { name: /演算板/ }).first().click()
  await page.locator('.real-scratch-panel').waitFor({ state: 'visible' })
  const scratchCanvas = page.locator('.real-scratch-canvas canvas.board-canvas')
  await scratchCanvas.scrollIntoViewIfNeeded()
  const scratchBox = await scratchCanvas.boundingBox()
  assert(scratchBox && scratchBox.width > 200 && scratchBox.height > 120, '真题卷内嵌演算板应可见并有绘制区域')
  await page.mouse.move(scratchBox.x + scratchBox.width * 0.25, scratchBox.y + scratchBox.height * 0.3)
  await page.mouse.down()
  await page.mouse.move(scratchBox.x + scratchBox.width * 0.65, scratchBox.y + scratchBox.height * 0.55, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(350)
  const scratchInk = await scratchCanvas.evaluate((canvas) => {
    const context = canvas.getContext('2d')
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    let dark = 0
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index] < 90 && pixels[index + 1] < 110 && pixels[index + 2] < 110) dark += 1
    }
    return dark
  })
  assert(scratchInk > 20, '真题卷演算板应实际接收笔迹')
  await page.locator('.real-scratch-head .board-answer-trigger').click()
  await page.locator('[data-testid="board-answer-modal"]').waitFor({ state: 'visible' })
  await page.getByRole('button', { name: '保存并 AI 审核', exact: true }).click()
  await page.locator('[data-testid="board-answer-modal"] .board-review-card').waitFor({ state: 'visible', timeout: 15000 })
  const realPaperBoardReviewText = await page.locator('.board-review-card').innerText()
  assert.match(realPaperBoardReviewText, /式子正确/)
  assert.match(realPaperBoardReviewText, /等式成立/)
  assert.equal(mockBoardReviewCalls, 1)
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await page.locator('[data-testid="board-answer-modal"]').waitFor({ state: 'detached' })
  await page.locator('.real-scratch-head .board-answer-trigger').click()
  await page.locator('[data-testid="board-answer-modal"] .board-review-card').waitFor({ state: 'visible' })
  assert.match(await page.locator('.board-review-card').innerText(), /等式成立/)
  assert.equal(mockBoardReviewCalls, 1, '重新打开已保存审核不应重复请求 AI')
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await page.locator('[data-testid="board-answer-modal"]').waitFor({ state: 'detached' })
  await page.getByRole('button', { name: '收起演算板', exact: true }).click()
  await page.locator('input[type="radio"][name="q1"][value="B"]').check()
  const multipleBoxes = page.locator('.real-question').nth(1).locator('input[type="checkbox"]')
  await multipleBoxes.nth(0).check()
  await multipleBoxes.nth(2).check()
  await page.locator('.real-question textarea').fill('y\'=2x，先用幂函数求导公式。')
  await page.getByRole('button', { name: '交卷并看参考答案', exact: true }).click()
  await page.locator('.real-result').waitFor({ state: 'visible' })
  await page.locator('.score-box strong').waitFor({ state: 'visible' })
  const firstResultOptions = page.locator('.real-result .result-options').first()
  assert.equal(await firstResultOptions.locator('.result-option').count(), 4, '真题卷结果解析应显示全部选项，不只显示答案')
  const firstCorrectOption = firstResultOptions.locator('.result-option.is-correct')
  assert.equal(await firstCorrectOption.count(), 1)
  assert.match(await firstCorrectOption.innerText(), /2/)
  assert.match(await firstCorrectOption.innerText(), /正确答案/)
  assert.match(await firstCorrectOption.innerText(), /你的选择/)
  await page.getByRole('button', { name: /生成 AI 解析/ }).first().click()
  await page.locator('.result-ai .ai-analysis-body').first().waitFor({ state: 'visible' })
  const aiAnalysisText = await page.locator('.result-ai').first().innerText()
  assert.match(aiAnalysisText, /为什么这么做/)
  assert.match(aiAnalysisText, /可用的快速公式 \/ 结论/)
  assert.match(aiAnalysisText, /快速解答步骤/)
  assert.match(aiAnalysisText, /加法交换律/)
  assert.equal(mockRealPaperExplainCalls, 1)
  await page.locator('input[aria-label="第3题自评分"]').fill('4')
  await page.locator('input[aria-label="第3题自评分"]').dispatchEvent('input')
  await page.getByRole('button', { name: '保存成绩到档案', exact: true }).click()
  await page.locator('.saved-tip').waitFor({ state: 'visible' })
  await page.getByRole('button', { name: '返回真题卷档案', exact: true }).click()
  await importedRealCard.locator('.last-score').waitFor({ state: 'visible' })
  assert.match(await importedRealCard.locator('.last-score').innerText(), /10 \/ 12/)
  await shot('19-authorised-real-paper')
  await page.getByRole('button', { name: /真题原卷库（20 套）/ }).click()
  await page.locator('.real-source-library').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.source-row').count(), 20)
  await page.locator('select[aria-label="原卷库学科筛选"]').selectOption('math')
  assert.equal(await page.locator('.source-row').count(), 5, '数学只保留高等数学（一）5套')
  assert.equal(await page.locator('.source-row').filter({ hasText: /高等数学（二）|高等数学（三）|高数二|高数三/ }).count(), 0)
  await page.locator('select[aria-label="原卷库学科筛选"]').selectOption('computer')
  assert.equal(await page.locator('.source-row').count(), 5)
  await page.locator('select[aria-label="原卷库年份筛选"]').selectOption('2024')
  assert.equal(await page.locator('.source-row').count(), 1)
  assert.match(await page.locator('.source-row').innerText(), /2024 山东专升本计算机文化基础真题/)
  await page.getByRole('button', { name: /真题原卷库（20 套）/ }).click()
  await page.locator('.heading-actions .btn-ai').first().click()
  await page.locator('.real-ai-card').waitFor({ state: 'visible' })
  await page.locator('select[aria-label="AI 整套出卷模板"]').selectOption('computer-sh-2025')
  await page.locator('select[aria-label="AI 整套出卷难度"]').selectOption('3')
  await page.getByRole('button', { name: '生成一整套仿真卷', exact: true }).click()
  await page.locator('.real-card .ai-origin-badge').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.real-card').count(), 24, '内置22套抄录卷 + 授权导入1套 + AI仿真卷1套')
  const aiPaperCard = await page.locator('.real-card').first().innerText()
  assert.match(aiPaperCard, /AI 原创仿真卷/)
  assert.match(aiPaperCard, /2025 山东计算机真题结构/)
  assert.match(aiPaperCard, /65 题/)
  assert.match(aiPaperCard, /100 分/)
  assert.match(aiPaperCard, /已自动查重.*跳过重复候选 \d+ 道并重出/)
  assert.equal(mockPaperDuplicateInjected, true, 'E2E 应故意注入 1 道重复题验证查重')
  await shot('19b-ai-practice-paper')
  await page.locator('.real-card').first().getByRole('button', { name: '开始考试', exact: true }).click()
  await page.locator('.real-exam').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.real-section').count(), 6)
  assert.equal(await page.locator('.real-question').count(), 65)
  await page.getByRole('button', { name: '放弃本次考试', exact: true }).click()
  await page.locator('.real-card').first().waitFor({ state: 'visible' })
  log('真题卷：演算板写字 → 画板答案保存并 AI 识图审核（正确），关闭后可重新打开且不重复请求 → 授权导入 → 分区作答 → 交卷后生成 AI 解析（为什么/快速公式/步骤）→ 客观判分/主观自评/存档；AI 整套出卷按 2025 计算机结构一次生成 65 题/100 分仿真卷（6 个大题）')

  await nav('题库管理')
  await page.locator('.bank-page').waitFor({ state: 'visible' })
  await page.locator('select[aria-label="按审核状态筛选"]').selectOption('draft')
  await page.locator('.bank-table tbody tr.is-draft').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.bank-table tbody tr.is-draft').count(), 1)
  log('批量导入题在题库管理显示为 1 条草稿，不进入练习')

  // 图片入库：QQ 截图粘贴 → AI 分类 题目 / 答案 / 技巧 → 保存到题库/技巧库
  const pasteScreenshot = async () => {
    await page.evaluate((base64) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
      const file = new File([bytes], 'qq-screenshot.png', { type: 'image/png' })
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(file)
      const event = new ClipboardEvent('paste', { clipboardData: dataTransfer, bubbles: true, cancelable: true })
      document.body.dispatchEvent(event)
    }, E2E_IMAGE_BASE64)
    await page.locator('.image-import-page .preview-box img').waitFor({ state: 'visible' })
  }
  await nav('图片入库')
  await page.locator('.image-import-page').waitFor({ state: 'visible' })
  assert.match(await page.locator('.image-import-page').innerText(), /截图一粘贴，AI 帮你入库/)
  await pasteScreenshot()
  assert.match(await page.locator('.upload-card .file-chip').innerText(), /qq-screenshot\.png|QQ\/微信剪贴板截图/)
  await page.locator('#image-import-hint').fill('高数极限题，识别为题目')
  await page.getByRole('button', { name: 'AI 识别并分类', exact: true }).click()
  await page.locator('.kind-badge.kind-question').waitFor({ state: 'visible' })
  assert.match(await page.locator('.result-card').innerText(), /E2E 图片题/)
  await page.getByRole('button', { name: '保存到题库', exact: true }).click()
  await page.locator('.saved-box').waitFor({ state: 'visible' })
  assert.match(await page.locator('.saved-box').innerText(), /已保存到题库/)
  const imageQuestion = await page.evaluate(async () => (await window.studyApi.listBankQuestions()).find((question) => question.stem.includes('E2E 图片题')))
  assert(imageQuestion && imageQuestion.review.status === 'approved', 'AI 识别题目应保存进题库为已审核题')

  await page.getByRole('button', { name: '清空 / 下一张', exact: true }).click()
  await page.locator('.paste-zone').waitFor({ state: 'visible' })
  await page.locator('input[aria-label="选择题目截图或图片文件"]').setInputFiles(IMAGE_FILE)
  await page.locator('.preview-box img').waitFor({ state: 'visible' })
  await page.locator('#image-import-hint').fill('只看答案和解析')
  await page.getByRole('button', { name: 'AI 识别并分类', exact: true }).click()
  await page.locator('.kind-badge.kind-answer').waitFor({ state: 'visible' })
  assert.match(await page.locator('.result-card').innerText(), /E2E 图片答案/)
  await page.getByRole('button', { name: '保存到题库 · 图片答案卡', exact: true }).click()
  await page.locator('.saved-box').waitFor({ state: 'visible' })
  assert.match(await page.locator('.saved-box').innerText(), /已保存到题库 · 图片答案卡/)
  assert.equal((await page.evaluate(async () => await window.studyApi.listImageAnswerCards())).length, 1)

  await page.getByRole('button', { name: '清空 / 下一张', exact: true }).click()
  await page.locator('.paste-zone').waitFor({ state: 'visible' })
  await pasteScreenshot()
  await page.locator('#image-import-hint').fill('公式技巧口诀')
  await page.getByRole('button', { name: 'AI 识别并分类', exact: true }).click()
  await page.locator('.kind-badge.kind-tip').waitFor({ state: 'visible' })
  assert.match(await page.locator('.result-card').innerText(), /E2E 图片技巧/)
  await page.getByRole('button', { name: '保存到技巧库', exact: true }).click()
  await page.locator('.saved-box').waitFor({ state: 'visible' })
  assert.match(await page.locator('.saved-box').innerText(), /已保存到技巧库/)
  const userTipList = await page.evaluate(async () => await window.studyApi.listUserTips())
  assert.equal(userTipList.length, 1)
  assert.equal(userTipList[0].source, 'user_image')

  await nav('技巧库')
  await page.locator('.tips-page').waitFor({ state: 'visible' })
  await page.locator('.tips-search input').fill('E2E 图片技巧')
  await page.waitForTimeout(250)
  const imageTipCard = page.locator('.tip-card').filter({ hasText: 'E2E 图片技巧' })
  await imageTipCard.waitFor({ state: 'visible' })
  assert.match(await imageTipCard.innerText(), /图片入库/)
  assert.match(await imageTipCard.innerText(), /1-cos x 的等价替换/)

  await nav('题库管理')
  await page.locator('.bank-page').waitFor({ state: 'visible' })
  await page.locator('.answer-cards-panel').waitFor({ state: 'visible' })
  assert.match(await page.locator('.answer-cards-panel').innerText(), /E2E 图片答案/)
  await shot('25-image-import-answer-cards')
  log('图片入库：QQ 截图 Ctrl+V 粘贴 / 文件上传 → AI 识别并分类 → 题目保存到题库（已审核）→ 答案/解析保存为题库图片答案卡 → 技巧保存到技巧库并可搜索')

  assert.deepEqual(pageErrors, [], pageErrors.join('\n'))
  assert.deepEqual(consoleErrors, [], consoleErrors.join('\n'))
  writeFileSync(
    resolve(ARTIFACTS, 'e2e-v2-report.json'),
    JSON.stringify({ finishedAt: new Date().toISOString(), passed: true, steps, pageErrors, consoleErrors, counts: overview.subjects.map((subject) => subject.questionCount) }, null, 2) + '\n',
    'utf8'
  )
  log('v2 新功能 UI 验收通过，无 pageerror / console.error')
} catch (error) {
  console.error('[e2e-v2] FAILED:', error)
  try {
    if (page && !page.isClosed()) await page.screenshot({ path: resolve(SHOTS, 'e2e-v2-failure.png') })
  } catch {
    // ignore
  }
  writeFileSync(
    resolve(ARTIFACTS, 'e2e-v2-report.json'),
    JSON.stringify({ finishedAt: new Date().toISOString(), passed: false, failure: String(error?.stack ?? error), steps, pageErrors, consoleErrors }, null, 2) + '\n',
    'utf8'
  )
  process.exitCode = 1
} finally {
  try {
    if (app) await app.close()
  } catch {
    // ignore
  }
  try {
    if (mockServer) mockServer.close()
  } catch {
    // ignore
  }
}
