#!/usr/bin/env node
/** 手机 PWA 验收：真实 Edge（Chromium）窄屏、答题、错题/收藏、技巧、离线重开。 */
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const PORT = 4173
const BASE = `http://127.0.0.1:${PORT}/`
const steps = []
let server = null
let browser = null

function log(message) {
  console.log(`[e2e-mobile] ${message}`)
  steps.push({ at: new Date().toISOString(), message })
}

async function waitServer() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(BASE)
      if (response.ok) return
    } catch {
      // not ready yet
    }
    await new Promise((done) => setTimeout(done, 250))
  }
  throw new Error('mobile server did not start')
}

try {
  if (!existsSync(EDGE)) throw new Error(`未找到 Edge：${EDGE}`)
  server = spawn(process.execPath, [resolve(ROOT, 'mobile', 'serve.mjs'), String(PORT)], { cwd: ROOT, stdio: 'ignore' })
  await waitServer()
  browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--no-first-run', '--no-default-browser-check'] })
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'allow'
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  const errors = []
  let mockVideoRequested = false
  let mockAiRequested = 0
  let mockOptionAnalysisRequests = 0
  let mockPaperRequests = 0
  let mockPaperSerial = 0
  let mockPaperSingleFailures = 0
  let mockPaperDuplicateInjected = false
  let mockSingleRequests = 0
  let mockSingleSerial = 0
  let mockRealPaperExplainRequests = 0
  const qwenRequests = []
  let mockBoardReviewRequests = 0
  let mockDavStore = ''
  let mockDavUrl = ''
  let mockCollabRevision = 1
  let mockCollabPosts = 0
  let mockCollabOptions = 0
  let mockCollabBoard = {
    schemaVersion: 1, background: 'grid',
    items: [
      { id: 'host-stroke-1', type: 'stroke', tool: 'pen', points: [{ x: 40, y: 40, p: 0.5 }, { x: 160, y: 90, p: 0.5 }], color: '#1b6b63', size: 4, opacity: 1 },
      { id: 'host-text-1', type: 'text', x: 60, y: 150, text: 'E2E 主机板书', color: '#2f5b4d', fontSize: 20 },
      { id: 'host-shape-1', type: 'shape', shape: 'rect', x1: 240, y1: 60, x2: 360, y2: 150, color: '#8b4f36', size: 3 }
    ]
  }
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  await page.route('https://player.bilibili.com/**', async (route) => {
    mockVideoRequested = true
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<html><body>mock Bilibili player for mobile E2E</body></html>' })
  })
  await page.route('https://mock-ai.local/**', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'POST,OPTIONS' } })
      return
    }
    mockAiRequested += 1
    const grade = {
      score: 82, level: '良好', summary: '手机版 AI 批改 E2E：主要扣分在论证不够具体。',
      strengths: ['结构清楚', '观点明确'], issues: [{ location: '第二段', problem: '缺少例子', fix: '补一个具体事例' }],
      nextSteps: ['补充论据'], revisedExcerpt: '可以补上生活中的例子。'
    }
    const explanation = {
      why: '先看题目要判断的知识点，再决定用哪条规则。', how: '先排除错误选项，再用定义验证。',
      mistake: '选到了干扰项，忽略了题目中的限制条件。', fix: '下次先圈出限制条件再逐一验证。',
      steps: ['读题圈条件', '验证选项', '代回检查'],
      diagnosisSteps: [{ step: '读题', status: 'unclear', note: '没有过程，只能根据最终答案推断' }, { step: '比较选项', status: 'wrong', note: '可能漏看限制条件' }]
    }
    let joined = ''
    let isExplain = false
    let requestMaxTokens = 0
    try {
      const payload = JSON.parse(route.request().postData() || '{}')
      requestMaxTokens = Number(payload.max_tokens) || 0
      joined = (payload.messages || [])
        .map((message) =>
          Array.isArray(message.content)
            ? message.content.map((part) => (typeof part === 'string' ? part : String(part?.text ?? ''))).join('\n')
            : String(message.content || '')
        )
        .join('\n')
      isExplain = joined.includes('请讲解下面这道错题')
    } catch { /* ignore */ }
    if (joined.includes('逐项辨析') && joined.includes('correctKeys')) {
      mockOptionAnalysisRequests += 1
      const keys = [...new Set([...joined.matchAll(/"key":"([A-H])"/g)].map((match) => match[1]))]
      const correctMatch = /"correctKeys":\[([^\]]*)\]/.exec(joined)
      const correctKeys = correctMatch ? [...correctMatch[1].matchAll(/"([A-H])"/g)].map((match) => match[1]) : []
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify({
        summary: '手机 E2E Mock 逐项辨析：正确项符合题干，其余选项为干扰项。',
        items: keys.map((key) => ({ key, content: correctKeys.includes(key) ? `选项 ${key} 正确：符合题干条件，应选。` : `不选选项 ${key}：该项是干扰项，不符合题干条件。` }))
      }) } }] }) })
      return
    }
    if (joined.includes('【STUDY_IMAGE_IMPORT】')) {
      const isAnswer = joined.includes('只看答案')
      const isTip = joined.includes('公式技巧口诀')
      const imageAnalysis = isAnswer
        ? {
            kind: 'answer', confidence: 88, summary: '手机 E2E Mock：识别到答案与解析截图', transcript: '原式 = 1/6',
            notes: ['答案截图未含完整题干'],
            answerCard: { subject: 'math', chapter: '极限', title: '手机 E2E 图片答案：1-cos x 极限题', content: '原式 $=\\frac16$。由 $1-\\cos x\\sim\\frac{x^2}{2}$、$\\sin3x\\sim3x$ 得。', explanation: '等价无穷小替换' }
          }
        : isTip
          ? {
              kind: 'tip', confidence: 90, summary: '手机 E2E Mock：识别到等价无穷小技巧', transcript: '1-cos x ~ x²/2', notes: [],
              tip: { subject: 'math', chapter: '函数极限与连续', category: '等价无穷小', title: '手机 E2E 图片技巧：1-cos x 的等价替换', content: '当 $x\\to0$ 时，$1-\\cos x\\sim\\frac{x^2}{2}$。', mnemonic: '一减余弦，二分之方', example: '$\\lim_{x\\to0}\\frac{1-\\cos x}{x^2}=\\frac12$。', caution: '不要漏掉系数 $\\frac12$。', keywords: ['1-cos x', '等价无穷小'], difficulty: 1 }
            }
          : {
              kind: 'question', confidence: 93, summary: '手机 E2E Mock：识别到一道等价无穷小单选题', transcript: '当 x→0 时，lim (1-cos x)/(x sin 3x)', notes: ['题目图片清晰，选项/答案由 Mock 给出'],
              question: {
                subject: 'math', chapter: '极限', knowledgePoint: '等价无穷小代换', type: 'single_choice', difficulty: 2,
                stem: '【手机 E2E 图片题】当 $x\\to0$ 时，$\\lim_{x\\to0}\\frac{1-\\cos x}{x\\sin 3x}=$（ ）。',
                options: [{ key: 'A', text: '$\\frac16$' }, { key: 'B', text: '$1$' }, { key: 'C', text: '$\\frac13$' }, { key: 'D', text: '$0$' }],
                answer: 'A', explanationSteps: [{ title: '等价替换', content: '$1-\\cos x\\sim\\frac{x^2}{2}$，$\\sin3x\\sim3x$。' }, { title: '求极限', content: '原式 $=\\frac{x^2/2}{3x^2}=\\frac16$。' }],
                commonMistakes: ['漏掉 3x 的系数 3'], errorTags: ['等价无穷小'], correctionAdvice: '先写等价替换再约分'
              }
            }
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(imageAnalysis) } }] }) })
      return
    }
    if (joined.includes('【AI_SINGLE_REQUEST】')) {
      mockSingleRequests += 1
      const kind = /kind=([a-z_]+)/.exec(joined)?.[1] ?? 'single_choice'
      const count = Number(/count=(\d+)/.exec(joined)?.[1] ?? '1')
      const items = Array.from({ length: count }, () => {
        const serial = ++mockSingleSerial
        const base = {
          knowledgePoint: 'AI 草稿自测', stem: `【AI 单题草稿 #${serial}】下列选项中符合题意的是（　）。`, material: null,
          explanationSteps: [{ title: '第一步', content: '先读题干，再排除错误选项。' }, { title: '第二步', content: '把答案代回检查。' }],
          commonMistakes: ['只看题干不看限制条件'], errorTags: ['审题不细'], correctionAdvice: '先圈出限制条件再作答。'
        }
        if (kind === 'single_choice') return { ...base, options: [{ key: 'A', text: '干扰项 A' }, { key: 'B', text: '正确项 B' }, { key: 'C', text: '干扰项 C' }, { key: 'D', text: '干扰项 D' }], answer: 'B' }
        if (kind === 'multiple_choice') return { ...base, options: [{ key: 'A', text: '正确项 A' }, { key: 'B', text: '干扰项 B' }, { key: 'C', text: '正确项 C' }, { key: 'D', text: '干扰项 D' }], answer: ['A', 'C'] }
        if (kind === 'true_false') return { ...base, options: [], answer: true }
        return { ...base, options: [], answer: 'E2E 填空答案' }
      })
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(items) } }] }) })
      return
    }
    if (joined.includes('【AI_PAPER_REQUEST】')) {
      mockPaperRequests += 1
      const kind = /kind=([a-z_]+)/.exec(joined)?.[1] ?? 'single_choice'
      const count = Number(/count=(\d+)/.exec(joined)?.[1] ?? '1')
      if (kind === 'single_choice' && count === 5 && mockPaperSingleFailures < 2) {
        mockPaperSingleFailures += 1
        const broken = [
          { stem: '【截断样例 #1】请选择符合题意的选项（　）。', material: null, options: [{ key: 'A', text: '甲' }, { key: 'B', text: '乙' }, { key: 'C', text: '丙' }, { key: 'D', text: '丁' }], answer: 'A', explanation: 'E2E 截断样例一。' },
          { stem: '【截断样例 #2】请选择符合题意的选项（　）。', material: null, options: [{ key: 'A', text: '甲' }, { key: 'B', text: '乙' }, { key: 'C', text: '丙' }, { key: 'D', text: '丁' }], answer: 'B', explanation: 'E2E 截断样例二。' }
        ]
        const content = `以下是题目（少量说明 + 数组末尾被截断）：\n${JSON.stringify(broken).slice(0, -1)}`
        await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { role: 'assistant', content } }] }) })
        return
      }
      const items = Array.from({ length: count }, () => {
        const serial = ++mockPaperSerial
        const base = { stem: `【AI 整卷自测 #${serial}】请选择符合题意的选项（　）。`, material: null, explanation: '手机版 AI 整卷 E2E Mock。' }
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
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(items) } }] }) })
      return
    }
    if (joined.includes('请基于这道真题卷题目生成 AI 解析')) {
      mockRealPaperExplainRequests += 1
      const analysis = {
        why: '先把题目看成两个单位合并，再直接引用基本加法事实，所以不用列方程。',
        formulas: ['$a+b=b+a$：加法交换律，调整顺序结果不变。', '$1+1=2$：基本加法事实，可直接引用。'],
        steps: ['读题确认是两个 1 相加。', '引用 $1+1=2$。', '对照选项选 B。']
      }
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(analysis) } }] }) })
      return
    }
    if (joined.includes('请审核学生上传的“画板答案”图片')) {
      mockBoardReviewRequests += 1
      const review = {
        verdict: 'correct',
        recognizedExpression: '$1+1=2$',
        isCorrectExpression: true,
        summary: '已识别到 $1+1=2$，等式成立，计算正确。',
        issues: [],
        suggestions: ['继续保持：把关键等式写完整。'],
        confidence: 91
      }
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(review) } }] }) })
      return
    }
    if (joined.includes('接口连通性测试')) {
      // 模拟推理模型：max_tokens 太小时思考占满预算、content 为空；aiChat 应自动抬高预算重试。
      const reasoningOnly = requestMaxTokens > 0 && requestMaxTokens < 4096
      const content = reasoningOnly ? '' : 'OK'
      const message = reasoningOnly ? { role: 'assistant', content: '', reasoning_content: '先理解这是一次连通性测试，再准备回复 OK。' } : { role: 'assistant', content }
      const finishReason = reasoningOnly ? 'length' : 'stop'
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ choices: [{ message, finish_reason: finishReason }] }) })
      return
    }
    if (joined.includes('【VISION_TEST_IMAGE】')) {
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { role: 'assistant', content: '红色，蓝色' } }] }) })
      return
    }
    const reply = isExplain ? explanation : grade
    await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(reply) } }] }) })
  })
  await page.route('https://dashscope.aliyuncs.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'POST,OPTIONS' } })
      return
    }
    let payload = {}
    try { payload = JSON.parse(route.request().postData() || '{}') } catch { payload = {} }
    qwenRequests.push({ url: route.request().url(), body: payload })
    await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'OK' }, finish_reason: 'stop' }] }) })
  })
  await page.route('https://mock-dav.local/**', async (route) => {
    const request = route.request()
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,PUT,OPTIONS' }
    if (request.method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: cors }); return }
    mockDavUrl = request.url()
    if (request.method() === 'PUT') {
      mockDavStore = request.postData() || ''
      await route.fulfill({ status: 201, headers: cors, body: '' })
      return
    }
    if (request.method() === 'GET') {
      if (!mockDavStore) { await route.fulfill({ status: 404, headers: cors, body: 'not found' }); return }
      await route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: mockDavStore })
      return
    }
    await route.fulfill({ status: 405, headers: cors, body: 'method not allowed' })
  })
  await page.route('https://collab-mock.local/**', async (route) => {
    const request = route.request()
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS' }
    if (request.method() === 'OPTIONS') {
      mockCollabOptions += 1
      await route.fulfill({ status: 204, headers: cors })
      return
    }
    const url = new URL(request.url())
    const code = url.searchParams.get('code')
    const fail = (status, message) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ message }) })
    if (code !== '123456') { await fail(403, '房间码不正确'); return }
    if (request.method() === 'GET') {
      await route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ board: mockCollabBoard, revision: mockCollabRevision, title: 'E2E 协作房间' }) })
      return
    }
    if (request.method() === 'POST') {
      const body = JSON.parse(request.postData() || '{}')
      if (body.code !== '123456') { await fail(403, '房间码不正确'); return }
      mockCollabBoard = body.board
      mockCollabRevision += 1
      mockCollabPosts += 1
      await route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ revision: mockCollabRevision }) })
      return
    }
    await fail(405, 'method not allowed')
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.locator('.setup-card').waitFor({ state: 'visible' })
  const total = await page.evaluate(() => window.__zhishengMobile.getQuestions().length)
  assert.equal(total, 8449)
  const subjectCounts = await page.evaluate(() => {
    const qs = window.__zhishengMobile.getQuestions()
    return ['math', 'english', 'computer', 'chinese'].map((subject) => qs.filter((q) => q.subject === subject).length)
  })
  assert.deepEqual(subjectCounts, [2424, 1505, 2615, 1905])
  log(`Edge 窄屏首屏加载，题库 8449（四科 ${subjectCounts.join('/')}；已剔除母题变式/数学判断题）`)

  await page.locator('#subject-select').selectOption('math')
  await page.locator('#chapter-select').selectOption('极限')
  await page.locator('[data-action="start"]').click()
  await page.locator('.question-card').waitFor({ state: 'visible' })
  const firstOrder = await page.evaluate(() => [...window.__zhishengMobile.getState().session.ids])
  await page.locator('[data-action="exit"]').click()
  await page.locator('[data-action="start"]').click()
  await page.locator('.question-card').waitFor({ state: 'visible' })
  const secondOrder = await page.evaluate(() => [...window.__zhishengMobile.getState().session.ids])
  assert.equal(firstOrder.length, 255, '清洗后函数、极限与连续章节应为 255 题')
  assert.equal(secondOrder.length, firstOrder.length)
  assert.deepEqual([...secondOrder].sort(), [...firstOrder].sort())
  assert.notDeepEqual(secondOrder, firstOrder)
  assert.notEqual(secondOrder[0], firstOrder[0])
  // 固定用 math-01 验证公式速查/小技巧，避免 244 题随机顺序把点击目标落到超长生成的题目上造成不稳定。
  const firstChoiceIndex = await page.evaluate(() => window.__zhishengMobile.getState().session.ids.indexOf('math-01'))
  await page.evaluate((index) => { window.__zhishengMobile.getState().session.index = index }, firstChoiceIndex)
  await page.locator('[data-tab="practice"]').click()
  await page.locator('.question-card').waitFor({ state: 'visible' })
  const first = await page.evaluate(() => {
    const s = window.__zhishengMobile.getState().session
    const q = window.__zhishengMobile.getQuestions().find((item) => item.id === s.ids[s.index])
    return { id: q.id, answer: q.answer, type: q.type }
  })
  assert.equal(first.type, 'single_choice')
  const tipMapCheck = await page.evaluate(() => {
    const known = window.__zhishengMobile.getQuestionTip('math-01')
    const s = window.__zhishengMobile.getState().session
    const current = window.__zhishengMobile.getQuestionTip(s.ids[s.index])
    const byQ = (id) => window.__zhishengMobile.getQuestionTip(id)
    return {
      knownTitle: known ? known.title : '', currentTitle: current ? current.title : '',
      equivalenceTip: byQ('math-26') ? byQ('math-26').id : '',
      powerTip: byQ('math-36') ? byQ('math-36').id : '',
      simplifyTip: byQ('math-46') ? byQ('math-46').id : '',
      truthTip: byQ('math-48') ? byQ('math-48').id : '',
      newTipCount: window.__zhishengMobile.getTips().filter((tip) => ['tip-math-289', 'tip-math-290', 'tip-math-291', 'tip-math-292', 'tip-math-293'].includes(tip.id)).length,
      formulaCount: window.__zhishengMobile.getTips().filter((tip) => ['tip-math-294', 'tip-math-295', 'tip-math-296', 'tip-math-297', 'tip-math-298', 'tip-math-299', 'tip-math-300'].includes(tip.id)).length,
      formulaTips: ['math-01', 'math-02', 'math-03', 'math-04', 'math-07', 'math-18', 'math-22'].map((id) => {
        const t = window.__zhishengMobile.getQuestionFormulaTip(id)
        return t ? t.id : ''
      })
    }
  })
  assert.equal(tipMapCheck.knownTitle, '1-cos x 的等价替换')
  assert.equal(tipMapCheck.equivalenceTip, 'tip-math-291')
  assert.equal(tipMapCheck.powerTip, 'tip-math-292')
  assert.equal(tipMapCheck.simplifyTip, 'tip-math-293')
  assert.equal(tipMapCheck.truthTip, 'tip-math-293')
  assert.equal(tipMapCheck.newTipCount, 5)
  assert.equal(tipMapCheck.formulaCount, 7)
  assert.deepEqual(tipMapCheck.formulaTips, ['tip-math-294', 'tip-math-295', 'tip-math-296', 'tip-math-297', 'tip-math-298', 'tip-math-299', 'tip-math-300'])
  await page.locator('[data-action="toggle-practice-tip"]').first().click()
  await page.locator('#practice-tip-panel').waitFor({ state: 'visible' })
  const mobileTipText = await page.locator('#practice-tip-panel').innerText()
  assert.match(mobileTipText, /做题提醒/)
  if (tipMapCheck.currentTitle) {
    assert(mobileTipText.includes(tipMapCheck.currentTitle), '当前题若匹配到技巧卡，面板应显示对应标题')
    assert.equal(await page.locator('#practice-tip-panel .practice-tip-card').count(), 1)
    assert.match(mobileTipText, /例题拆解/)
    assert.match(mobileTipText, /易错提醒/)
  } else {
    assert.match(mobileTipText, /暂无强匹配的技巧卡/)
    assert.equal(await page.locator('#practice-tip-panel .practice-tip-card').count(), 0)
  }
  assert.equal(await page.locator('#practice-tip-panel .practice-tip-formula').count(), 1)
  const mobileFormulaSummary = page.locator('#practice-tip-panel .practice-tip-formula summary')
  assert.match(await mobileFormulaSummary.innerText(), /本章公式速查/)
  await mobileFormulaSummary.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  await mobileFormulaSummary.click()
  const mobileFormulaText = await page.locator('#practice-tip-panel .practice-tip-formula').innerText()
  assert.match(mobileFormulaText, /重要极限/)
  assert.match(mobileFormulaText, /等价无穷小/)
  const mobileTipClose = page.locator('#practice-tip-panel [data-action="toggle-practice-tip"]')
  await mobileTipClose.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  await mobileTipClose.click()
  await page.locator('#practice-tip-panel').waitFor({ state: 'detached' })
  await page.locator('[data-testid="practice-board"]').waitFor({ state: 'visible' })
  const inlineBoardCanvas = page.locator('[data-testid="practice-board"] #draw-canvas')
  await inlineBoardCanvas.scrollIntoViewIfNeeded()
  assert.equal(await inlineBoardCanvas.evaluate((canvas) => canvas.width > 0), true, '练习题目下方画板应已初始化')
  const inlineBoardBox = await inlineBoardCanvas.boundingBox()
  assert(inlineBoardBox && inlineBoardBox.width > 200 && inlineBoardBox.height > 200, '练习页内嵌画板应有可绘制尺寸')
  await page.mouse.move(inlineBoardBox.x + 30, inlineBoardBox.y + 35)
  await page.mouse.down()
  await page.mouse.move(inlineBoardBox.x + 160, inlineBoardBox.y + 120, { steps: 6 })
  await page.mouse.up()
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getState().boardDoc.items.length), 1, '练习题目下方画板应能落笔')
  // 画板答案：练习题也能提交；先验证“不保存”不落库、不发起 AI 请求
  const practiceReviewKey = `practice:${first.id}`
  assert.equal(await page.evaluate((key) => window.__zhishengMobile.getBoardReviews()[key] || null, practiceReviewKey), null)
  await page.locator('[data-action="practice-board-answer"]').click()
  await page.locator('[data-testid="board-answer-modal"]').waitFor({ state: 'visible' })
  assert.match(await page.locator('[data-testid="board-answer-modal"]').innerText(), /保存画板并交给 AI 审核/)
  await page.locator('[data-action="board-answer-discard"]').click()
  await page.locator('[data-testid="board-answer-modal"]').waitFor({ state: 'detached' })
  assert.equal(await page.evaluate((key) => window.__zhishengMobile.getBoardReviews()[key] || null, practiceReviewKey), null, '不保存不应写入画板审核记录')
  assert.equal(mockBoardReviewRequests, 0, '不保存不应请求 AI 审核')
  await page.locator('[data-testid="practice-board"] [data-action="board-undo"]').click()
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getState().boardDoc.items.length), 0)

  // ---------- 横屏适配：844×390 双栏 + 画板固定可视 + 转回竖屏 ----------
  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(350)
  await page.evaluate(() => window.scrollTo(0, 0))
  const landscapeMetrics = await page.evaluate(() => {
    const rect = (selector) => document.querySelector(selector).getBoundingClientRect()
    const question = rect('.practice-question-column')
    const board = rect('.practice-board-section')
    const topbar = rect('.topbar')
    const nav = rect('.bottom-nav')
    const canvas = document.getElementById('draw-canvas')
    const canvasRect = canvas.getBoundingClientRect()
    const boardStyle = getComputedStyle(document.querySelector('.practice-board-section'))
    const pageHeadStyle = getComputedStyle(document.querySelector('#main > .page-head'))
    return {
      mainClass: document.getElementById('main').className,
      questionRight: question.right, boardLeft: board.left, boardTop: board.top,
      topbarHeight: topbar.height, navHeight: nav.height,
      boardPosition: boardStyle.position, boardMaxHeight: boardStyle.maxHeight,
      pageHeadDisplay: pageHeadStyle.display,
      canvasCssWidth: canvasRect.width, canvasCssHeight: canvasRect.height,
      canvasBottom: canvasRect.bottom,
      canvasInitialized: canvas.width > 0 && canvas.height > 0,
      noHorizontalOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1
    }
  })
  assert.equal(landscapeMetrics.mainClass, 'practice-main')
  assert(landscapeMetrics.questionRight <= landscapeMetrics.boardLeft, '横屏时题目列应在画板列左侧，不能重叠')
  assert(landscapeMetrics.topbarHeight <= 46, '横屏顶栏应压缩')
  assert(landscapeMetrics.navHeight <= 46, '横屏底部导航应压缩')
  assert.equal(landscapeMetrics.boardPosition, 'sticky')
  assert.equal(landscapeMetrics.pageHeadDisplay, 'none')
  assert(landscapeMetrics.boardMaxHeight !== 'none')
  assert(landscapeMetrics.canvasInitialized && landscapeMetrics.canvasCssWidth > 200, '横屏画板应重新初始化且保持可绘制宽度')
  assert(landscapeMetrics.canvasCssHeight >= 180 && landscapeMetrics.canvasCssHeight <= 330, '横屏画板高度应适配视口')
  assert(landscapeMetrics.canvasBottom <= 390 - landscapeMetrics.navHeight + 2, '横屏画板应位于首屏可视区，不被底部导航遮挡')
  assert.equal(landscapeMetrics.noHorizontalOverflow, true)
  await page.screenshot({ path: resolve(ROOT, 'artifacts', 'screenshots', '24-mobile-landscape-practice.png'), fullPage: false })
  const landscapeCanvas = await page.locator('[data-testid="practice-board"] #draw-canvas').boundingBox()
  assert(landscapeCanvas && landscapeCanvas.width > 200 && landscapeCanvas.height >= 180)
  await page.mouse.move(landscapeCanvas.x + 25, landscapeCanvas.y + 25)
  await page.mouse.down()
  await page.mouse.move(landscapeCanvas.x + 150, landscapeCanvas.y + 95, { steps: 6 })
  await page.mouse.up()
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getState().boardDoc.items.length), 1, '横屏画板也应能落笔')
  await page.locator('[data-testid="practice-board"] [data-action="board-undo"]').click()
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getState().boardDoc.items.length), 0)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(350)
  await page.evaluate(() => window.scrollTo(0, 0))
  const portraitAgain = await page.evaluate(() => {
    const q = document.querySelector('.practice-question-column').getBoundingClientRect()
    const b = document.querySelector('.practice-board-section').getBoundingClientRect()
    const c = document.getElementById('draw-canvas').getBoundingClientRect()
    return { boardBelowQuestion: b.top >= q.bottom - 1, canvasHeight: c.height }
  })
  assert.equal(portraitAgain.boardBelowQuestion, true, '转回竖屏后应恢复题目在上、画板在下')
  assert(portraitAgain.canvasHeight > 300, '转回竖屏后画板高度应恢复竖屏尺寸')

  await page.locator(`input[name="answer"][value="${first.answer}"]`).check()
  await page.locator('[data-action="submit"]').click()
  await page.locator('.feedback.ok').waitFor({ state: 'visible' })
  assert.match(await page.locator('.feedback.ok').innerText(), /回答正确/)
  const mobileOptionAnalysis = page.locator('[data-testid="mobile-option-analysis"]')
  await mobileOptionAnalysis.waitFor({ state: 'visible' })
  assert.equal(await mobileOptionAnalysis.locator('.option-analysis-item').count(), 4, '手机版选择题逐项辨析应覆盖四个选项')
  assert.match(await mobileOptionAnalysis.innerText(), /正确项/)
  assert.match(await mobileOptionAnalysis.innerText(), /不选/)
  assert.match(await mobileOptionAnalysis.innerText(), /漏掉分母|系数/)
  await mobileOptionAnalysis.scrollIntoViewIfNeeded()
  await page.waitForTimeout(120)
  await page.screenshot({ path: resolve(ROOT, 'artifacts', 'screenshots', '35-mobile-option-analysis.png'), fullPage: false })
  log('手机版选择题逐项辨析：math-01 解析中每个选项都说明是什么、为什么选/不选（A 正确，B/C/D 指出系数漏乘等错因）')
  log('章节练习开始（两次开始顺序不同、同为章节全题集），点“小技巧”显示做题提醒/相关技巧卡/本章公式速查，题目下方内嵌演算画板可落笔/撤销；844×390 横屏双栏（题目左/画板右 sticky、压缩顶底栏、画板首屏可见可落笔）并转回竖屏，选择一道单选题答对 → 显示“回答正确”与解析')

  await page.locator('[data-action="next"]').click()
  let second = await page.evaluate(() => {
    const s = window.__zhishengMobile.getState().session
    const q = window.__zhishengMobile.getQuestions().find((item) => item.id === s.ids[s.index])
    return { id: q.id, answer: q.answer, options: q.options.map((o) => o.key), type: q.type }
  })
  if (second.type !== 'single_choice') {
    const nextChoiceIndex = await page.evaluate(() => {
      const s = window.__zhishengMobile.getState().session
      const qs = window.__zhishengMobile.getQuestions()
      return s.ids.findIndex((id) => !s.results[id] && qs.find((q) => q.id === id).type === 'single_choice')
    })
    await page.evaluate((index) => { window.__zhishengMobile.getState().session.index = index }, nextChoiceIndex)
    await page.locator('[data-tab="practice"]').click()
    await page.locator('.question-card').waitFor({ state: 'visible' })
    second = await page.evaluate(() => {
      const s = window.__zhishengMobile.getState().session
      const q = window.__zhishengMobile.getQuestions().find((item) => item.id === s.ids[s.index])
      return { id: q.id, answer: q.answer, options: q.options.map((o) => o.key), type: q.type }
    })
  }
  assert.equal(second.type, 'single_choice')
  const wrongKey = second.options.find((key) => key !== second.answer)
  await page.locator(`input[name="answer"][value="${wrongKey}"]`).check()
  await page.locator('[data-action="submit"]').click()
  await page.locator('.feedback.bad').waitFor({ state: 'visible' })
  const afterWrong = await page.evaluate(() => window.__zhishengMobile.getState())
  assert(afterWrong.wrong.includes(second.id))
  assert.equal(afterWrong.stats.answered, 2)
  await page.locator('[data-action="favorite"]').click()
  assert((await page.evaluate(() => window.__zhishengMobile.getState().favorites)).includes(second.id))
  await page.screenshot({ path: resolve(ROOT, 'artifacts', 'screenshots', '20-mobile-practice.png'), fullPage: false })
  log('第二题故意答错 → 自动进错题本，并收藏题目；统计/本地状态更新')
  await page.evaluate(() => localStorage.setItem('zhisheng.mobile.ai.v1', JSON.stringify({ baseUrl: 'https://mock-ai.local/v1', model: 'mock-model', apiKey: 'test-key' })))
  await page.locator('[data-action="ai-explain"]').click()
  await page.locator('.ai-explain-result').waitFor({ state: 'visible' })
  assert.match(await page.locator('.ai-explain-result').innerText(), /为什么这么做/)
  assert.match(await page.locator('.ai-explain-result').innerText(), /逐步骤误因推断/)
  log('AI 错题精讲：错误作答 → Mock 返回 why/how/mistake/fix + 逐步骤误因推断')

  await page.locator('[data-tab="tips"]').click()
  await page.locator('#tip-search').fill('1-cos')
  await page.locator('#tip-search-form button').click()
  await page.locator('.tip-card').first().waitFor({ state: 'visible' })
  assert.match(await page.locator('.tips-list').innerText(), /cos/i)
  await page.screenshot({ path: resolve(ROOT, 'artifacts', 'screenshots', '21-mobile-tips.png'), fullPage: false })
  await page.locator('#tip-search').fill('通分')
  await page.locator('#tip-search-form button').click()
  await page.locator('.tip-card').first().waitFor({ state: 'visible' })
  assert.match(await page.locator('.tips-list').innerText(), /通分/)
  await page.locator('#tip-search').fill('')
  await page.locator('#tip-search-form button').click()
  await page.locator('#tip-chapter-select').selectOption('函数、极限与连续')
  await page.waitForTimeout(150)
  assert.equal(await page.locator('.tip-card').count(), 132)
  assert.equal(await page.locator('.tips-chapter-heading').count(), 1)
  assert.match(await page.locator('.tips-chapter-heading').innerText(), /函数、极限与连续/)
  assert.equal(await page.locator('.tip-type-box').count(), 2, '手机版同类型技巧应各装一个框：极限与连续 / 函数')
  assert.equal(await page.locator('.tip-type-box[data-tip-type="极限与连续"] .tip-card').count(), 82)
  assert.equal(await page.locator('.tip-type-box[data-tip-type="函数"] .tip-card').count(), 50)
  assert.equal(
    await page.locator('.tip-type-box[data-tip-type="极限与连续"] .tip-card').nth(1).evaluate((element) => getComputedStyle(element).borderTopStyle),
    'dashed',
    '手机版同类型框内相邻技巧应有虚线分隔'
  )
  await page.screenshot({ path: resolve(ROOT, 'artifacts', 'screenshots', '30-mobile-tips-grouped.png'), fullPage: false })
  await page.locator('[data-action="tip-subject"][data-value="english"]').click()
  assert.equal(await page.locator('#tip-chapter-select').inputValue(), 'all')
  await page.locator('#tip-chapter-select').selectOption('阅读理解')
  await page.waitForTimeout(150)
  assert.equal(await page.locator('.tip-card').count(), 6)
  assert.equal(await page.locator('.tip-card').first().getAttribute('data-tip-chapter'), '阅读理解')
  await page.locator('[data-action="tip-subject"][data-value="all"]').click()
  await page.locator('#tip-chapter-select').selectOption('all')
  assert.equal(await page.locator('.tip-card').count(), 428)
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getTips().length), 428)
  log('手机版技巧库按章节：428 条 / 30 章；高数·函数极限与连续 132 条 = 极限与连续 82 + 函数 50，同类型各装一框、框内虚线 ◆ 分隔 → 切换学科自动重置 → 英语·阅读理解 6 条')
  await page.locator('[data-tab="videos"]').click()
  await page.locator('.video-card').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.video-course-chips button').count(), 4)
  await page.locator('.video-course-chips button').filter({ hasText: '英语' }).click()
  assert.equal(await page.locator('#video-episode-select option').count(), 62)
  await page.getByRole('button', { name: '加载 B 站官方播放器', exact: true }).click()
  await page.locator('iframe.mobile-bili-frame').waitFor({ state: 'visible' })
  const mobileIframeSrc = await page.locator('iframe.mobile-bili-frame').getAttribute('src')
  assert.match(mobileIframeSrc, /player\.bilibili\.com\/player\.html\?bvid=BV1FD786aE5M&page=1/)
  await page.waitForTimeout(300)
  assert(mockVideoRequested, '手机版也应请求 B 站官方嵌入播放器（E2E route mock）')
  await page.screenshot({ path: resolve(ROOT, 'artifacts', 'screenshots', '22-mobile-videos.png'), fullPage: false })
  log('手机版视频课堂：4 门课、英语 62 集、点击加载官方 embed URL（E2E route 模拟）')
  await page.locator('[data-tab="words"]').click()
  await page.locator('.word-card-mobile').waitFor({ state: 'visible' })
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getWords().length), 3786)
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getWordMeta().coreCount), 2903)
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getWordMeta().basicCount), 883)
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getWords().find((word) => word.word === 'are').level), 'basic')
  assert.match(await page.locator('.vocab-word').innerText(), /state/i)
  await page.locator('[data-action="word-level"][data-level="basic"]').click()
  await page.waitForTimeout(150)
  assert.match(await page.locator('.vocab-word').innerText(), /the/i)
  assert.match(await page.locator('.vocab-phonetic').innerText(), /ðə/)
  await page.locator('[data-action="word-reveal"]').click()
  await page.locator('.word-revealed-mobile').waitFor({ state: 'visible' })
  assert.match(await page.locator('.word-revealed-mobile').innerText(), /art\. 那/)
  await page.screenshot({ path: resolve(ROOT, 'artifacts', 'screenshots', '25-mobile-words.png'), fullPage: false })
  await page.locator('[data-action="word-known"]').click()
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('zhisheng.mobile.words.v1')).known.length), 1)
  await page.locator('[data-action="word-level"][data-level="core"]').click()
  await page.waitForTimeout(150)
  await page.locator('#word-search-input').fill('database')
  await page.locator('#word-search-form button').click()
  await page.locator('.word-result-row').first().waitFor({ state: 'visible' })
  await page.locator('.word-result-row').first().click()
  assert.equal((await page.locator('.vocab-word').innerText()).trim(), 'database')
  assert.match(await page.locator('.word-revealed-mobile').innerText(), /数据库/)
  log('手机版背单词：3786 词（核心 2903 / 小学基础 883），基础区含 the/is/are，核心 state/database 可查；标记已掌握')
  await page.locator('[data-tab="wrong"]').click()
  await page.locator('.collection-card').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.collection-card').count(), 1)
  await page.locator('[data-tab="favorite"]').click()
  await page.locator('.collection-card').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.collection-card').count(), 1)
  await page.locator('[data-tab="me"]').click()
  await page.locator('.stat-grid').waitFor({ state: 'visible' })
  assert.match(await page.locator('.stat-grid').innerText(), /2/)
  log('技巧库搜索 1-cos 命中；错题 1 条、收藏 1 条、我的页统计可见')

  await page.locator('[data-action="goto-tab"][data-target-tab="exam"]').click()
  await page.locator('#exam-subject-select').waitFor({ state: 'visible' })
  await page.locator('#exam-subject-select').selectOption('math')
  await page.locator('#exam-count-select').selectOption('5')
  await page.locator('#exam-minutes-select').selectOption('10')
  await page.locator('[data-action="exam-start"]').click()
  await page.locator('[data-testid="exam-card"]').waitFor({ state: 'visible' })
  assert.match(await page.locator('#exam-clock').innerText(), /^\d\d:\d\d$/)
  await page.locator('[data-action="exam-submit"]').click()
  await page.locator('.exam-result').waitFor({ state: 'visible' })
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('zhisheng-mobile-v1')).examHistory.length), 1)
  await page.screenshot({ path: resolve(ROOT, 'artifacts', 'screenshots', '27-mobile-exam.png'), fullPage: false })
  await page.locator('[data-action="exam-new"]').click()
  await page.locator('#exam-subject-select').waitFor({ state: 'visible' })
  await page.locator('[data-tab="me"]').click()
  await page.locator('[data-action="goto-tab"][data-target-tab="review"]').click()
  assert.match(await page.locator('.stat-grid').innerText(), /2/)
  assert.match(await page.locator('body').innerText(), /今天没有到期题/)
  await page.locator('[data-tab="me"]').click()
  await page.locator('[data-action="goto-tab"][data-target-tab="stats"]').click()
  assert.match(await page.locator('.stat-grid').innerText(), /已考考试\s*1/)
  assert.equal(await page.locator('[data-testid="daily-chart"] .daily-col').count(), 14)
  log('手机版模拟考试：随机 5 题、10 分钟倒计时、交卷成绩与考试历史；间隔复习队列 2 条、完整统计四科正确率')

  await page.locator('[data-tab="me"]').click()
  await page.locator('#me-ai-settings').waitFor({ state: 'visible' })
  await page.locator('#me-ai-base-url').fill('https://mock-ai.local/v1')
  await page.locator('#me-ai-model').fill('mock-model')
  await page.locator('#me-ai-api-key').fill('test-key')
  await page.locator('[data-action="me-ai-save-config"]').click()
  assert.match(await page.evaluate(() => localStorage.getItem('zhisheng.mobile.ai.v1')), /mock-ai\.local/)
  assert.match(await page.locator('#me-ai-settings').innerText(), /API Key 已保存到本机/)
  await page.locator('[data-action="me-ai-test"]').click()
  await page.locator('#me-ai-test-result').waitFor({ state: 'visible' })
  assert.match(await page.locator('#me-ai-test-result').innerText(), /连接成功/)
  assert.equal(mockAiRequested - mockOptionAnalysisRequests, 3)
  await page.locator('[data-action="goto-tab"][data-target-tab="ai"]').first().click()
  await page.locator('#ai-prompt').fill('写一段关于坚持的议论文')
  await page.locator('#ai-answer').fill('坚持是成功的重要因素，生活中很多例子可以说明这一点。')
  await page.locator('#ai-rubric').fill('论点明确，论据充分')
  await page.locator('[data-action="ai-grade-run"]').click()
  await page.locator('.ai-result').waitFor({ state: 'visible' })
  assert.match(await page.locator('.ai-result').innerText(), /82 分/)
  assert.equal(mockAiRequested - mockOptionAnalysisRequests, 4)
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('zhisheng-mobile-v1')).aiGrades.length), 1)
  log('手机版“我的”页直接填写 API Key/模型并保存 → 测试 API 连接（模拟推理模型空 content，自动提高 max_tokens 重试成功）→ AI 批改 Mock 返回 82 分 / 问题与修改建议 → 保存记录；阿里百炼 Qwen4-Max 根地址自动补 compatible-mode/v1 + enable_thinking:false 测试通过')

  await page.locator('[data-tab="me"]').click()
  await page.locator('#me-ai-base-url').fill('https://dashscope.aliyuncs.com')
  await page.locator('#me-ai-model').fill('qwen4-max')
  await page.locator('#me-ai-api-key').fill('qwen-test-key')
  await page.locator('[data-action="me-ai-test"]').click()
  await page.locator('#me-ai-test-result').waitFor({ state: 'visible' })
  assert.match(await page.locator('#me-ai-test-result').innerText(), /连接成功/)
  assert.equal(qwenRequests.length, 1)
  assert.equal(qwenRequests[0].url, 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions')
  assert.equal(qwenRequests[0].body.model, 'qwen4-max')
  assert.equal(qwenRequests[0].body.enable_thinking, false)
  assert.equal(qwenRequests[0].body.stream, false)
  const qwenChecks = await page.evaluate(() => {
    const endpoint = window.__zhishengMobile.aiEndpointForTest
    const body = window.__zhishengMobile.aiRequestBodyForTest
    return {
      root: endpoint('https://dashscope.aliyuncs.com'),
      apiV1: endpoint('https://dashscope.aliyuncs.com/api/v1'),
      compatible: endpoint('https://dashscope.aliyuncs.com/compatible-mode/v1'),
      qwen: body({ model: 'qwen4-max' }, 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', 24),
      deepseek: body({ model: 'deepseek-chat' }, 'https://api.deepseek.com/v1/chat/completions', 24)
    }
  })
  assert.equal(qwenChecks.root, 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions')
  assert.equal(qwenChecks.apiV1, 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions')
  assert.equal(qwenChecks.compatible, 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions')
  assert.equal(qwenChecks.qwen.enable_thinking, false)
  assert.equal(qwenChecks.deepseek.enable_thinking, undefined)

  await page.locator('#me-ai-base-url').fill('https://mock-ai.local/v1')
  await page.locator('#me-ai-model').fill('mock-model')
  await page.locator('#me-ai-api-key').fill('test-key')
  await page.locator('[data-action="me-ai-save-config"]').click()
  assert.match(await page.evaluate(() => localStorage.getItem('zhisheng.mobile.ai.v1')), /mock-ai\.local/)

  // 识图插件：主模型 mock-model 不支持识图，给画板答案审核配置专用视觉模型
  await page.locator('#me-vision-base-url').fill('https://mock-ai.local/v1')
  await page.locator('#me-vision-model').fill('mock-vision')
  await page.locator('[data-action="me-vision-save"]').click()
  assert.match(await page.locator('#me-vision-settings').innerText(), /识图插件配置已保存到本机/)
  const visionCfg = await page.evaluate(() => JSON.parse(localStorage.getItem('zhisheng.mobile.ai.v1')))
  assert.equal(visionCfg.visionBaseUrl, 'https://mock-ai.local/v1')
  assert.equal(visionCfg.visionModel, 'mock-vision')
  assert.equal(visionCfg.apiKey, 'test-key', '保存识图插件不应丢掉主模型 Key')
  await page.locator('[data-action="me-vision-test"]').click()
  await page.locator('#me-vision-test-result').waitFor({ state: 'visible' })
  assert.match(await page.locator('#me-vision-test-result').innerText(), /识图插件连接成功/)

  await page.locator('[data-tab="me"]').click()
  await page.locator('[data-action="goto-tab"][data-target-tab="real"]').click()
  await page.locator('#ai-paper-template-select').waitFor({ state: 'visible' })
  const parseChecks = await page.evaluate(() => {
    const good = [
      { stem: '解析样例一（　）', material: null, options: [{ key: 'A', text: '甲' }], answer: 'A', explanation: '一' },
      { stem: '解析样例二（　）', material: null, options: [{ key: 'A', text: '乙' }], answer: 'A', explanation: '二' }
    ]
    const parse = window.__zhishengMobile.parseAiArrayForTest
    const reply = window.__zhishengMobile.parseAiReplyForTest
    return {
      fenced: parse(`以下是题目：\n\`\`\`json\n${JSON.stringify(good)}\n\`\`\`\n（注：共 2 题，见[说明]）`),
      objectWithProse: parse(`说明[注意]：${JSON.stringify({ questions: good })}`),
      truncated: parse(JSON.stringify(good).slice(0, -1)),
      trailingComma: parse(`[${JSON.stringify(good[0])},${JSON.stringify(good[1])},]`),
      garbage: parse('抱歉，本次无法返回 JSON [格式损坏'),
      replyArray: reply({ choices: [{ message: { content: [{ type: 'text', text: 'A' }, { type: 'text', text: 'B' }] }, finish_reason: 'stop' }] }),
      replyLegacyText: reply({ choices: [{ text: 'legacy-text' }] }),
      replyResponses: reply({ output_text: 'responses-text' }),
      replyReasoningOnly: reply({ choices: [{ message: { content: '', reasoning_content: 'thinking-only' }, finish_reason: 'length' }] })
    }
  })
  assert(parseChecks.fenced.ok && parseChecks.fenced.value.length === 2, '应能从带说明文字的 fenced JSON 提取题目数组')
  assert(parseChecks.objectWithProse.ok && parseChecks.objectWithProse.value.length === 2, '应能从带说明文字的 {questions:[...]} 提取题目数组')
  assert(parseChecks.truncated.ok && parseChecks.truncated.value.length === 2, '应能抢救被截断但对象完整的题目')
  assert(parseChecks.trailingComma.ok && parseChecks.trailingComma.value.length === 2, '应能修复数组末尾多余逗号')
  assert.equal(parseChecks.garbage.ok, false, '损坏到没有完整题目的响应应明确失败')
  assert.equal(parseChecks.replyArray.value.content, 'AB')
  assert.equal(parseChecks.replyLegacyText.value.content, 'legacy-text')
  assert.equal(parseChecks.replyResponses.value.content, 'responses-text')
  assert.equal(parseChecks.replyReasoningOnly.value.content, '')
  assert.match(parseChecks.replyReasoningOnly.value.reasoning, /thinking-only/)
  assert.equal(parseChecks.replyReasoningOnly.value.finishReason, 'length')
  await page.locator('#ai-paper-template-select').selectOption('math-sh-2025')
  await page.locator('[data-action="ai-paper-generate"]').click()
  await page.locator('.ai-paper-question').first().waitFor({ state: 'visible', timeout: 60000 })
  assert.equal(await page.locator('.ai-paper-question').count(), 21)
  assert.equal(mockPaperDuplicateInjected, true, 'E2E 应故意注入 1 道重复题验证自动查重')
  const mobilePaperDedupe = await page.evaluate(() => {
    const paper = window.__zhishengMobile.getState().aiPapers[0]
    const stems = paper.sections.flatMap((section) => section.questions.map((question) => question.stem))
    return { duplicate: window.__zhishengMobile.paperDuplicateForTest(stems), count: stems.length, sourceTitle: paper.sourceTitle }
  })
  assert.equal(mobilePaperDedupe.duplicate, null, 'AI 整卷生成后不应有重复/高度相似题干')
  assert.equal(mobilePaperDedupe.count, 21)
  assert.match(mobilePaperDedupe.sourceTitle, /已自动查重.*跳过重复候选 \d+ 道并重出/)
  assert.equal(mockPaperRequests, 13, '注入重复题后应自动多请求补齐，且其余题目量保持不变')
  assert.equal(mockPaperSingleFailures, 2)
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('zhisheng-mobile-v1')).aiPapers.length), 23, '内置22套抄录卷 + 生成的1套AI仿真卷')
  assert.match(await page.locator('body').innerText(), /AI 原创 · 非真题/)
  const firstPaperQuestion = await page.evaluate(() => window.__zhishengMobile.getState().aiPapers[0].sections[0].questions[0])
  assert.equal(firstPaperQuestion.kind, 'single_choice')
  await page.locator('[data-action="ai-paper-start"]').click()
  await page.locator('[data-testid="exam-card"]').waitFor({ state: 'visible' })
  assert.match(await page.locator('.page-head').innerText(), /AI 原创仿真卷/)
  await page.locator('[data-testid="exam-scratch-card"]').waitFor({ state: 'visible' })
  const scratchCanvas = page.locator('#exam-scratch-canvas')
  await scratchCanvas.scrollIntoViewIfNeeded()
  const scratchBox = await scratchCanvas.boundingBox()
  assert(scratchBox && scratchBox.width > 200 && scratchBox.height > 120, '手机真题卷演算板应有绘制区域')
  await page.mouse.move(scratchBox.x + scratchBox.width * 0.2, scratchBox.y + scratchBox.height * 0.25)
  await page.mouse.down()
  await page.mouse.move(scratchBox.x + scratchBox.width * 0.72, scratchBox.y + scratchBox.height * 0.55, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(200)
  const scratchInfo = await page.evaluate(() => {
    const exam = window.__zhishengMobile.getState().exam
    const strokes = exam && exam.scratch ? (exam.scratch[exam.ids[exam.index]] || []) : []
    return { count: strokes.length, points: strokes.reduce((sum, stroke) => sum + stroke.points.length, 0) }
  })
  assert(scratchInfo.count >= 1 && scratchInfo.points >= 3, '手机真题卷演算板应保存笔迹')
  const paperReviewKey = await page.evaluate(() => {
    const exam = window.__zhishengMobile.getState().exam
    return `paper:${exam.paperId}:${exam.ids[exam.index]}`
  })
  await page.locator('[data-action="exam-board-answer"]').click()
  await page.locator('[data-testid="board-answer-modal"]').waitFor({ state: 'visible' })
  assert.match(await page.locator('[data-testid="board-answer-modal"]').innerText(), /保存画板并交给 AI 审核/)
  await page.locator('[data-action="board-answer-save"]').click()
  await page.locator('[data-testid="board-answer-modal"] [data-testid="board-answer-review"]').waitFor({ state: 'visible', timeout: 20000 })
  const mobileBoardReviewText = await page.locator('[data-testid="board-answer-review"]').innerText()
  assert.match(mobileBoardReviewText, /式子正确/)
  assert.match(mobileBoardReviewText, /等式成立/)
  assert.equal(mockBoardReviewRequests, 1)
  const mobileSavedReview = await page.evaluate((key) => window.__zhishengMobile.getBoardReviews()[key] || null, paperReviewKey)
  assert.equal(mobileSavedReview.content.verdict, 'correct')
  assert.equal(mobileSavedReview.content.isCorrectExpression, true)
  assert(mobileSavedReview.imageDataUrl.startsWith('data:image/jpeg;base64,'), '保存的画板答案应为压缩 JPEG')
  assert(mobileSavedReview.imageDataUrl.length > 5000, '保存的画板答案图片应非空')
  await page.locator('[data-testid="board-answer-auto-ok"]').waitFor({ state: 'visible', timeout: 15000 })
  const mobileAutoPaperAnswer = await page.evaluate((id) => {
    const exam = window.__zhishengMobile.getState().exam
    return exam && exam.answers ? exam.answers[id] : null
  }, firstPaperQuestion.id)
  assert.equal(mobileAutoPaperAnswer, firstPaperQuestion.answer, '画板审核 correct 后应自动把该题作答设为标准答案')
  await page.screenshot({ path: resolve(ROOT, 'artifacts', 'screenshots', '29-mobile-board-answer-review.png'), fullPage: false })
  await page.locator('.board-answer-actions [data-action="board-answer-close"]').click()
  await page.locator('[data-testid="board-answer-modal"]').waitFor({ state: 'detached' })
  assert.match(await page.locator('[data-action="exam-board-answer"]').innerText(), /查看画板审核/)
  await page.locator(`input[name="answer"][value="${firstPaperQuestion.answer}"]`).check()
  await page.locator('[data-action="exam-submit"]').click()
  await page.locator('.exam-result').waitFor({ state: 'visible' })
  assert.match(await page.locator('.exam-result').innerText(), /客观题\s*3\s*\/\s*30/)
  assert.equal(await page.locator('.exam-result-question').count(), 21)
  const firstResultOptionList = page.locator('.exam-result-question').first().locator('.exam-result-options .exam-result-option')
  assert.equal(await firstResultOptionList.count(), 4, '数学卷结果解析应带出全部选项')
  assert.match(await firstResultOptionList.nth(1).innerText(), /正确项 B/)
  assert.match(await firstResultOptionList.nth(1).innerText(), /正确答案/)
  assert.match(await firstResultOptionList.nth(1).innerText(), /你的选择/)
  assert.equal(await page.locator('input[data-self-score]').count(), 11)
  const firstAiBlock = page.locator('.exam-ai-analysis').first()
  await firstAiBlock.locator('[data-action="exam-ai-explain"]').click()
  await firstAiBlock.locator('.ai-explain-result').waitFor({ state: 'visible' })
  const mobileAiText = await firstAiBlock.innerText()
  assert.match(mobileAiText, /为什么这么做/)
  assert.match(mobileAiText, /可用的快速公式 \/ 结论/)
  assert.match(mobileAiText, /快速解答步骤/)
  assert.match(mobileAiText, /加法交换律/)
  assert.equal(mockRealPaperExplainRequests, 1)
  await page.locator('input[data-self-score]').first().fill('5')
  await page.locator('input[data-self-score]').first().dispatchEvent('change')
  await page.waitForTimeout(150)
  assert.match(await page.locator('.exam-result').innerText(), /主观题自评\s*5\s*\/\s*70/)
  assert.match(await page.locator('.exam-score').innerText(), /8\s*\/\s*100/)
  await page.locator('[data-action="exam-paper-back"]').click()
  await page.locator('[data-action="ai-paper-back"]').click()
  await page.locator('.ai-paper-card').first().waitFor({ state: 'visible' })
  assert.match(await page.locator('.ai-paper-card').first().innerText(), /21 题/)
  log('手机版 AI 整套出卷：说明文字/代码围栏/截断/尾逗号 JSON 容错 → 首批截断自动重试并拆成 3+2 题 → 一次生成 21 题整卷 → 演算板按题写字 → 画板答案保存并 AI 识图审核（识别 $1+1=2$，式子正确）→ 整套作答 → 交卷后 21 题均可看解析/生成 AI 解析（为什么/快速公式/步骤）→ 客观题自动判分 3/30 → 主观题自评后总分 8/100')

  await page.locator('[data-tab="me"]').click()
  await page.locator('[data-action="goto-tab"][data-target-tab="bank"]').click()
  await page.locator('#ai-q-chapter-input').fill('极限')
  await page.locator('#ai-q-type-select').selectOption('single_choice')
  await page.locator('#ai-q-count-select').selectOption('1')
  await page.locator('[data-action="ai-question-generate"]').click()
  await page.locator('.bank-draft').first().waitFor({ state: 'visible' })
  assert.equal(mockSingleRequests, 1)
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getState().userQuestions.length), 1)
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getState().userQuestions[0].status), 'draft')
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getQuestions().length), 8449)
  await page.locator('[data-action="ai-question-approve"]').first().click()
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getQuestions().length), 8450)
  await page.locator('[data-action="ai-question-unapprove"]').first().click()
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getQuestions().length), 8449)
  log('手机版题库管理：AI 单题出题 → 草稿不会直接进练习 → 确认入库后题目 8449→8450 → 撤回恢复 8449')

  const authorizedSample = {
    title: 'E2E 授权导入真题卷', subject: 'math', year: 2024, durationMinutes: 10, totalScore: 10,
    sourceTitle: 'E2E 用户授权样例', license: '仅 E2E 测试', sections: [{
      title: '一、单项选择题', instructions: '', questions: [{
        number: '1', typeLabel: '单项选择题', kind: 'single_choice', material: null,
        stem: '【E2E 授权真题】$1+1=$（　）', options: [{ key: 'A', text: '1' }, { key: 'B', text: '2' }, { key: 'C', text: '3' }, { key: 'D', text: '4' }],
        answer: 'B', score: 10, explanation: '$1+1=2$。'
      }]
    }]
  }
  await page.locator('[data-tab="me"]').click()
  await page.locator('[data-action="goto-tab"][data-target-tab="real"]').click()
  await page.locator('#real-import-text').fill(JSON.stringify(authorizedSample))
  await page.locator('#real-import-grant').check()
  await page.locator('[data-action="real-import-json"]').click()
  await page.locator('.ai-paper-question').first().waitFor({ state: 'visible' })
  assert.equal(await page.locator('.ai-paper-question').count(), 1)
  assert.match(await page.locator('.page-head').innerText(), /授权导入真题卷/)
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getState().aiPapers[0].origin), 'authorized')
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getState().aiPapers.length), 24, '内置22套抄录卷 + AI仿真卷 + 授权导入1套')
  await page.locator('[data-action="ai-paper-back"]').click()
  await page.locator('.ai-paper-card').first().waitFor({ state: 'visible' })
  assert.match(await page.locator('.ai-paper-card').first().innerText(), /授权导入/)
  log('手机版授权真题 JSON 导入：必须勾选授权声明 → 导入后显示“授权导入”卡片 → 可查看/整套作答')

  // 内置抄录卷：语文一模40题 / 高数一一模21题，手机也可整套作答，交卷后看参考答案
  const mobileChineseCard = page.locator('.ai-paper-card').filter({ hasText: '大学语文第一次模拟试题' })
  await mobileChineseCard.getByRole('button', { name: '查看试卷与参考答案', exact: true }).click()
  await page.locator('.ai-paper-question').first().waitFor({ state: 'visible' })
  assert.equal(await page.locator('.ai-paper-question').count(), 40, '手机版语文抄录卷40题')
  assert.match(await page.locator('.page-head').innerText(), /大学语文第一次模拟试题/)
  assert.match(await page.locator('body').innerText(), /用户提供 · 全文抄录/)
  await page.locator('[data-action="ai-paper-start"]').click()
  await page.locator('[data-testid="exam-card"]').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.exam-result').count(), 0, '手机版作答中不应提前显示成绩/参考答案')
  await page.locator('input[name="answer"][value="B"]').check()
  await page.locator('[data-action="exam-submit"]').click()
  await page.locator('.exam-result').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.exam-result-question').count(), 40, '交卷后40题参考答案解析')
  const mobileChineseResult = await page.locator('.exam-result').innerText()
  assert.match(mobileChineseResult, /参考答案/, '手机版交卷后给参考答案')
  assert.match(mobileChineseResult, /客观题 1 \/ 20 分/, '手机版客观题自动判分正常')
  await page.locator('[data-action="exam-paper-back"]').click()
  await page.locator('[data-action="ai-paper-back"]').click()
  await page.locator('.ai-paper-card').first().waitFor({ state: 'visible' })
  assert.match(await page.locator('.ai-paper-card').filter({ hasText: '高等数学（一）第一次模拟试题' }).innerText(), /21 题/)
  log('手机版内置抄录卷：大学语文40题可直接作答，作答中不显示答案/成绩，交卷后40题参考答案可见；高数一一模21题也在列表中')

  await page.locator('[data-testid="pdf-library"] summary').click()
  await page.locator('[data-action="open-pdf"][data-file="1741763043784_6222.pdf"]').click()
  await page.waitForFunction(() => document.getElementById('pdf-status')?.innerText.includes('/ 2'))
  assert.equal(await page.locator('#pdf-canvas').evaluate((canvas) => canvas.width > 0), true)
  await page.locator('[data-action="pdf-next"]').click()
  await page.waitForFunction(() => document.getElementById('pdf-status')?.innerText.includes('第 2 / 2 页'))
  await page.locator('[data-action="pdf-back"]').click()
  await page.locator('[data-testid="pdf-library"]').waitFor({ state: 'visible' })
  log('手机版真题原卷 PDF 库：20 套 / 23 份（数学只保留高数一），打开 2024 英语答案 PDF → 第 1/2 页 canvas 渲染 → 下一页 → 返回列表')

  await page.locator('[data-tab="me"]').click()
  await page.locator('[data-action="goto-tab"][data-target-tab="tools"]').click()
  await page.locator('[data-action="tools-export"]').click()
  const backupBefore = await page.locator('#tools-backup-text').inputValue()
  const backupObject = JSON.parse(backupBefore)
  assert.equal(backupObject.app, 'zhisheng-mobile')
  assert.equal(backupObject.aiConfig.apiKey, undefined)
  const altered = JSON.parse(backupBefore)
  altered.study.stats.answered = 999
  await page.locator('#tools-backup-text').fill(JSON.stringify(altered))
  page.once('dialog', async (dialog) => { await dialog.accept() })
  await page.locator('[data-action="tools-restore"]').click()
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getState().stats.answered), 999)
  await page.locator('#dav-url').fill('https://mock-dav.local/dav/')
  await page.locator('#dav-username').fill('e2e')
  await page.locator('#dav-password').fill('secret')
  await page.locator('[data-action="tools-save-dav"]').click()
  await page.locator('[data-action="tools-cloud-upload"]').click()
  await page.locator('.feedback.ok').filter({ hasText: '已上传当前学习快照' }).waitFor({ state: 'visible' })
  assert(mockDavStore.includes('"zhisheng-mobile"'))
  assert.match(mockDavUrl, /zhisheng-mobile-study-latest\.json$/)
  await page.locator('#tools-backup-text').fill('')
  await page.locator('[data-action="tools-cloud-download"]').click()
  await page.locator('.feedback.ok').filter({ hasText: '已下载最新快照' }).waitFor({ state: 'visible' })
  assert.match(await page.locator('#tools-backup-text').inputValue(), /zhisheng-mobile/)
  log('手机版学习工具：导出备份（不含 API Key）→ 恢复（统计修改为 999）→ WebDAV 上传/下载快照 Mock')

  await page.locator('[data-tab="me"]').click()
  await page.locator('[data-action="goto-tab"][data-target-tab="board"]').click()
  await page.locator('#draw-canvas').waitFor({ state: 'visible' })
  assert.equal(await page.locator('#draw-canvas').evaluate((canvas) => canvas.width > 0), true)
  const dragBoard = async (fromX, fromY, toX, toY) => {
    await page.locator('#draw-canvas').scrollIntoViewIfNeeded()
    const box = await page.locator('#draw-canvas').boundingBox()
    assert(box && box.width > 100 && box.height > 100)
    await page.mouse.move(box.x + fromX, box.y + fromY)
    await page.mouse.down()
    await page.mouse.move(box.x + toX, box.y + toY, { steps: 6 })
    await page.mouse.up()
  }
  const boardSnapshot = () => page.evaluate(() => {
    const doc = window.__zhishengMobile.getState().boardDoc
    const last = doc.items[doc.items.length - 1] || {}
    return { count: doc.items.length, type: last.type, tool: last.tool, shape: last.shape, points: last.points ? last.points.length : 0, opacity: last.opacity, text: last.text, width: last.width, height: last.height, src: String(last.src || '').slice(0, 22) }
  })
  await dragBoard(35, 50, 190, 150)
  await page.waitForTimeout(200)
  let boardInfo = await boardSnapshot()
  assert.equal(boardInfo.count, 1)
  assert.equal(boardInfo.type, 'stroke')
  assert.equal(boardInfo.tool, 'pen')
  assert(boardInfo.points >= 2)
  await page.locator('[data-action="board-undo"]').click()
  assert.equal((await boardSnapshot()).count, 0)
  await page.locator('[data-action="board-redo"]').click()
  assert.equal((await boardSnapshot()).count, 1)

  await page.locator('[data-action="board-tool"][data-tool="highlighter"]').click()
  await dragBoard(60, 220, 260, 250)
  boardInfo = await boardSnapshot()
  assert.equal(boardInfo.type, 'stroke')
  assert.equal(boardInfo.tool, 'highlighter')
  assert.equal(boardInfo.opacity, 0.35)
  assert(boardInfo.points >= 2)

  await page.locator('[data-action="board-tool"][data-tool="rect"]').click()
  await dragBoard(90, 100, 210, 190)
  boardInfo = await boardSnapshot()
  assert.equal(boardInfo.type, 'shape')
  assert.equal(boardInfo.shape, 'rect')
  assert.equal(boardInfo.count, 3)

  await page.locator('#board-text-input').fill('E2E 画板文字')
  await page.locator('[data-action="board-add-text"]').click()
  boardInfo = await boardSnapshot()
  assert.equal(boardInfo.type, 'text')
  assert.equal(boardInfo.text, 'E2E 画板文字')
  assert.equal(boardInfo.count, 4)

  const tinyPng = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAFUlEQVR4nGPUj/b9z4AHMOGTHD4KAOg/AebcYp/9AAAAAElFTkSuQmCC'
  await page.locator('#board-image-input').setInputFiles({ name: 'board-e2e.png', mimeType: 'image/png', buffer: Buffer.from(tinyPng, 'base64') })
  await page.waitForFunction(() => {
    const doc = window.__zhishengMobile.getState().boardDoc
    const last = doc.items[doc.items.length - 1]
    return Boolean(last && last.type === 'image' && last.width > 0)
  })
  boardInfo = await boardSnapshot()
  assert.equal(boardInfo.type, 'image')
  assert.equal(boardInfo.width, 32)
  assert.equal(boardInfo.height, 32)
  assert.match(boardInfo.src, /^data:image\/png;base64/)
  assert.equal(boardInfo.count, 5)
  assert.equal(await page.locator('[aria-label="画板缩放比例"]').innerText(), '100%')
  await page.locator('[data-action="board-zoom-in"]').click()
  await page.waitForFunction(() => document.querySelector('[aria-label="画板缩放比例"]')?.textContent === '125%')
  const zoomedBoard = await page.evaluate(() => window.__zhishengMobile.getBoardViewport())
  assert.equal(zoomedBoard.zoom, 1.25)
  assert(zoomedBoard.panX < 0 && zoomedBoard.panY < 0)
  await page.locator('[data-action="board-tool"][data-tool="pan"]').click()
  const beforeBoardPan = await page.evaluate(() => window.__zhishengMobile.getBoardViewport())
  await dragBoard(100, 100, 140, 150)
  const afterBoardPan = await page.evaluate(() => window.__zhishengMobile.getBoardViewport())
  assert.equal(afterBoardPan.zoom, 1.25)
  assert(afterBoardPan.panX > beforeBoardPan.panX && afterBoardPan.panY > beforeBoardPan.panY)
  assert.equal((await boardSnapshot()).count, 5)
  await page.locator('[data-action="board-zoom-reset"]').click()
  const resetBoardView = await page.evaluate(() => window.__zhishengMobile.getBoardViewport())
  assert.deepEqual(resetBoardView, { zoom: 1, panX: 0, panY: 0 })
  await page.locator('[data-action="board-zoom-in"]').click()
  await page.waitForFunction(() => document.querySelector('[aria-label="画板缩放比例"]')?.textContent === '125%')
  const [boardPdf] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-action="board-export-pdf"]').click()
  ])
  assert.match(boardPdf.suggestedFilename(), /\.pdf$/)
  assert.equal((await page.evaluate(() => window.__zhishengMobile.getBoardViewport())).zoom, 1.25)
  for (let i = 0; i < 10; i += 1) {
    const zoomIn = page.locator('[data-action="board-zoom-in"]')
    if (await zoomIn.isDisabled()) break
    await zoomIn.click()
  }
  assert.equal((await page.evaluate(() => window.__zhishengMobile.getBoardViewport())).zoom, 3)
  for (let i = 0; i < 20; i += 1) {
    const zoomOut = page.locator('[data-action="board-zoom-out"]')
    if (await zoomOut.isDisabled()) break
    await zoomOut.click()
  }
  assert.equal((await page.evaluate(() => window.__zhishengMobile.getBoardViewport())).zoom, 0.5)
  await page.locator('[data-action="board-zoom-reset"]').click()
  await page.locator('[data-action="board-tool"][data-tool="pen"]').click()
  await page.evaluate(() => {
    const canvas = document.getElementById('draw-canvas')
    const rect = canvas.getBoundingClientRect()
    const fire = (type, x, y, pressure) => canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 777, pointerType: 'pen', isPrimary: true,
      pressure, buttons: type === 'pointerup' ? 0 : 1, clientX: rect.left + x, clientY: rect.top + y
    }))
    fire('pointerdown', 80, 280, 0.8)
    fire('pointermove', 100, 300, 0.25)
    fire('pointermove', 130, 320, 0.95)
    fire('pointerup', 130, 320, 0)
  })
  await page.waitForFunction(() => window.__zhishengMobile.getState().boardDoc.items.length === 6)
  const pressureInfo = await page.evaluate(() => {
    const items = window.__zhishengMobile.getState().boardDoc.items
    const last = items[items.length - 1]
    return { type: last.type, tool: last.tool, pressures: last.points.map((point) => point.p) }
  })
  assert.equal(pressureInfo.type, 'stroke')
  assert.equal(pressureInfo.tool, 'pen')
  assert.equal(pressureInfo.pressures.length, 3)
  assert(pressureInfo.pressures[0] > pressureInfo.pressures[1])
  assert(pressureInfo.pressures[2] > pressureInfo.pressures[1])
  assert(pressureInfo.pressures.every((pressure) => pressure > 0 && pressure <= 1))
  await page.locator('[data-action="board-tool"][data-tool="select"]').click()
  const beforeBoardMove = await page.evaluate(() => {
    const items = window.__zhishengMobile.getState().boardDoc.items
    const last = items[items.length - 1]
    return { id: last.id, x: last.points[0].x, y: last.points[0].y, count: items.length }
  })
  await dragBoard(105, 300, 140, 340)
  const afterBoardMove = await page.evaluate(() => {
    const items = window.__zhishengMobile.getState().boardDoc.items
    const last = items[items.length - 1]
    return { id: last.id, x: last.points[0].x, y: last.points[0].y, count: items.length }
  })
  assert.equal(afterBoardMove.id, beforeBoardMove.id)
  assert(Math.abs((afterBoardMove.x - beforeBoardMove.x) - 35) < 4)
  assert(Math.abs((afterBoardMove.y - beforeBoardMove.y) - 40) < 4)
  assert.equal(afterBoardMove.count, 6)
  assert.equal(await page.locator('[data-action="board-delete-selected"]').isDisabled(), false)
  await page.locator('[data-action="board-delete-selected"]').click()
  assert.equal((await boardSnapshot()).count, 5)
  await page.locator('[data-action="board-undo"]').click()
  assert.equal((await boardSnapshot()).count, 6)
  await page.locator('#board-latex-input').fill('\\frac{1}{2}+\\sqrt{x}')
  await page.locator('[data-action="board-add-latex"]').click()
  await page.waitForFunction(() => window.__zhishengMobile.getState().boardDoc.items.length === 7)
  const latexInfo = await page.evaluate(() => {
    const items = window.__zhishengMobile.getState().boardDoc.items
    const last = items[items.length - 1]
    return { type: last.type, kind: last.kind, src: String(last.src || '').slice(0, 22), width: last.width, height: last.height, alt: last.alt, x: last.x }
  })
  assert.equal(latexInfo.type, 'image')
  assert.equal(latexInfo.kind, 'latex')
  assert.match(latexInfo.src, /^data:image\/png;base64/)
  assert(latexInfo.width > 20 && latexInfo.height >= 30)
  assert.equal(latexInfo.alt, '\\frac{1}{2}+\\sqrt{x}')
  const latexCanvasBox = await page.locator('#draw-canvas').boundingBox()
  assert(latexCanvasBox && Math.abs(latexInfo.x + latexInfo.width / 2 - latexCanvasBox.width / 2) < 2)
  await page.locator('[data-action="board-tool"][data-tool="select"]').click()
  await dragBoard(30, 205, 280, 375)
  const lassoSelection = await page.evaluate(() => {
    const ids = window.__zhishengMobile.getBoardSelection()
    const items = window.__zhishengMobile.getState().boardDoc.items
    const position = (item) => item.type === 'stroke'
      ? { x: item.points[0].x, y: item.points[0].y }
      : item.type === 'shape' ? { x: item.x1, y: item.y1 } : { x: item.x, y: item.y }
    return { ids, count: items.length, positions: items.filter((item) => ids.includes(item.id)).map((item) => ({ id: item.id, ...position(item) })) }
  })
  assert(lassoSelection.ids.length >= 2)
  assert.equal(lassoSelection.count, 7)
  await dragBoard(160, 235, 180, 245)
  const movedSelection = await page.evaluate(() => {
    const ids = window.__zhishengMobile.getBoardSelection()
    const items = window.__zhishengMobile.getState().boardDoc.items
    const position = (item) => item.type === 'stroke'
      ? { x: item.points[0].x, y: item.points[0].y }
      : item.type === 'shape' ? { x: item.x1, y: item.y1 } : { x: item.x, y: item.y }
    return { ids, positions: items.filter((item) => ids.includes(item.id)).map((item) => ({ id: item.id, ...position(item) })) }
  })
  assert.deepEqual(movedSelection.ids, lassoSelection.ids)
  for (const before of lassoSelection.positions) {
    const after = movedSelection.positions.find((item) => item.id === before.id)
    assert(after && Math.abs((after.x - before.x) - 20) < 4 && Math.abs((after.y - before.y) - 10) < 4)
  }
  await page.locator('[data-action="board-delete-selected"]').click()
  assert.equal((await boardSnapshot()).count, 7 - lassoSelection.ids.length)
  await page.locator('[data-action="board-undo"]').click()
  assert.equal((await boardSnapshot()).count, 7)
  log('手机版草稿画板增强：笔/荧光笔/橡皮 + 形状（直线/箭头/矩形/圆/三角形/坐标轴）+ 纯文字/图片 + KaTeX LaTeX 公式 → 透明 PNG + 撤销/重做/清空 + 50–300% 缩放/平移 + PNG/PDF 整板导出 + 压感笔迹 + 点选/框选多选移动/删除 + 掌托误触过滤')

  await page.locator('[data-tab="me"]').click()
  await page.locator('[data-action="goto-tab"][data-target-tab="bank"]').click()
  const draftsBefore = await page.evaluate(() => window.__zhishengMobile.getState().userQuestions.length)
  await page.locator('.bulk-import summary').click()
  const bulkSample = [
    '@科目: math', '@章节: 极限', '@知识点: 批量导入自测', '@题型: single_choice', '@难度: 2',
    '@题干: 【批量导入 E2E】下列哪个选项是正确答案？', '@选项A: 干扰项 A', '@选项B: 正确项 B', '@选项C: 干扰项 C', '@选项D: 干扰项 D',
    '@答案: B', '@解析1: 先读题干。', '@解析2: 再验证选项。', '@常见错误1: 没有核对题干条件。', '@错因标签: 审题, 测试', '@修改方法: 先圈出限制条件。'
  ].join('\n')
  await page.locator('#bulk-import-text').fill(bulkSample)
  await page.locator('[data-action="bulk-import-run"]').click()
  await page.locator('.bulk-import .feedback.ok').waitFor({ state: 'visible' })
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getState().userQuestions.length), draftsBefore + 1)
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getQuestions().length), 8449)
  log('手机版批量导入文本模板：@字段 + --- 分隔 → 解析存入草稿（不直接进练习）')

  await page.locator('[data-action="ai-question-edit"]').first().click()
  await page.locator('[data-testid="bank-edit-panel"]').waitFor({ state: 'visible' })
  await page.locator('#bank-edit-stem').fill('【批量导入 E2E 已编辑】下列哪个选项是正确答案？')
  await page.locator('#bank-edit-answer').fill('A')
  await page.locator('[data-action="ai-question-save-edit"]').click()
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getState().userQuestions[0].answer), 'A')
  assert.match(await page.evaluate(() => window.__zhishengMobile.getState().userQuestions[0].stem), /已编辑/)
  log('手机版题库人工编辑：改题干与单选答案 B→A → 保存回草稿')

  const bulkFileSample = [
    '@科目: math', '@章节: 极限', '@题型: single_choice', '@难度: 1',
    '@题干: 【文本文件导入 E2E】下列哪个选项是正确答案？', '@选项A: 干扰项 A', '@选项B: 干扰项 B', '@选项C: 正确项 C', '@选项D: 干扰项 D', '@答案: C',
    '@解析1: 文本文件读取成功。'
  ].join('\n')
  const draftsBeforeFile = await page.evaluate(() => window.__zhishengMobile.getState().userQuestions.length)
  await page.locator('#bulk-import-file').setInputFiles({ name: 'bulk-sample.txt', mimeType: 'text/plain', buffer: Buffer.from(bulkFileSample, 'utf8') })
  await page.waitForFunction(() => document.getElementById('bulk-import-text')?.value.includes('文本文件导入 E2E'))
  await page.locator('[data-action="bulk-import-run"]').click()
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getState().userQuestions.length), draftsBeforeFile + 1)
  log('手机版批量导入文本文件：选择 .txt 模板 → 读取填入 → 解析存入草稿')

  const xmlEscape = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const columnName = (index) => {
    let name = ''
    let n = index + 1
    while (n > 0) { const m = (n - 1) % 26; name = String.fromCharCode(65 + m) + name; n = Math.floor((n - 1) / 26) }
    return name
  }
  const makeSyntheticXlsx = (headers, records) => {
    const strings = []
    const stringIndex = new Map()
    const sid = (value) => {
      const text = String(value ?? '')
      if (!stringIndex.has(text)) { stringIndex.set(text, strings.length); strings.push(text) }
      return stringIndex.get(text)
    }
    const rowsXml = [headers, ...records].map((values, r) => `<row r="${r + 1}">${values.map((value, c) => `<c r="${columnName(c)}${r + 1}" t="s"><v>${sid(value)}</v></c>`).join('')}</row>`).join('')
    const shared = `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">${strings.map((text) => `<si><t xml:space="preserve">${xmlEscape(text)}</t></si>`).join('')}</sst>`
    const sheet = `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>`
    return Buffer.from(zipSync({ 'xl/sharedStrings.xml': strToU8(shared), 'xl/worksheets/sheet1.xml': strToU8(sheet) }))
  }
  const makeSyntheticDocx = (paragraphs) => {
    const body = paragraphs.map((line) => `<w:p><w:r><w:t xml:space="preserve">${xmlEscape(line)}</w:t></w:r></w:p>`).join('')
    const documentXml = `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`
    return Buffer.from(zipSync({ 'word/document.xml': strToU8(documentXml) }))
  }

  const xlsxHeaders = ['科目', '章节', '知识点', '题型', '难度', '题干', '选项A', '选项B', '选项C', '选项D', '答案', '解析1', '错因标签', '修改方法']
  const xlsxRecord = ['数学', '极限', 'XLSX 导入自测', 'single_choice', '2', '【XLSX 导入 E2E】下列哪个选项是正确答案？', '干扰项 A', '正确项 B', '干扰项 C', '干扰项 D', 'B', '由题干和选项可判断 B 正确。', '审题,测试', '先核对题干条件。']
  const draftsBeforeXlsx = await page.evaluate(() => window.__zhishengMobile.getState().userQuestions.length)
  await page.locator('#bulk-import-file').setInputFiles({ name: 'bulk-sample.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: makeSyntheticXlsx(xlsxHeaders, [xlsxRecord]) })
  await page.waitForFunction(() => document.getElementById('bulk-import-text')?.value.includes('XLSX 导入 E2E'))
  await page.locator('[data-action="bulk-import-run"]').click()
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getState().userQuestions.length), draftsBeforeXlsx + 1)
  const xlsxDraft = await page.evaluate(() => window.__zhishengMobile.getState().userQuestions[0])
  assert.equal(xlsxDraft.type, 'single_choice')
  assert.equal(xlsxDraft.answer, 'B')
  assert.equal(xlsxDraft.chapter, '极限')
  assert.match(xlsxDraft.stem, /XLSX 导入 E2E/)
  assert.equal(xlsxDraft.options.length, 4)
  assert.equal(xlsxDraft.status, 'draft')
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getQuestions().length), 8449)
  log('手机版批量导入 Excel：选择 .xlsx → 解析共享字符串与工作表 → 表头转草稿（单选答案 B、4 选项，不入练习）')

  const docxParagraphs = [
    '@科目: computer', '@章节: 信息与计算机基础', '@题型: true_false',
    '@题干: 【DOCX 导入 E2E】判断：2 是偶数。', '@答案: 正确', '@解析1: 2 能被 2 整除，所以是偶数。'
  ]
  const draftsBeforeDocx = await page.evaluate(() => window.__zhishengMobile.getState().userQuestions.length)
  await page.locator('#bulk-import-file').setInputFiles({ name: 'bulk-sample.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: makeSyntheticDocx(docxParagraphs) })
  await page.waitForFunction(() => document.getElementById('bulk-import-text')?.value.includes('DOCX 导入 E2E'))
  await page.locator('[data-action="bulk-import-run"]').click()
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getState().userQuestions.length), draftsBeforeDocx + 1)
  const docxDraft = await page.evaluate(() => window.__zhishengMobile.getState().userQuestions[0])
  assert.equal(docxDraft.type, 'true_false')
  assert.equal(docxDraft.answer, true)
  assert.match(docxDraft.stem, /DOCX 导入 E2E/)
  assert.equal(docxDraft.status, 'draft')
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getQuestions().length), 8449)
  log('手机版批量导入 Word：选择 .docx → 提取段落文本 → 解析为判断题草稿（答案 true，不入练习）')

  await page.locator('[data-tab="me"]').click()
  await page.locator('[data-action="goto-tab"][data-target-tab="collab"]').click()
  await page.locator('#collab-url').fill('https://collab-mock.local/zhisheng-collab')
  await page.locator('#collab-code').fill('123456')
  await page.locator('[data-action="collab-join"]').click()
  await page.waitForFunction(() => window.__zhishengMobile.getCollab().joined === true)
  await page.locator('[data-testid="collab-room"]').waitFor({ state: 'visible' })
  assert.match(await page.locator('#collab-status').innerText(), /房间画板 3 项：笔迹 1 \/ 形状 1 \/ 文字 1 \/ 图片 0/)
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getCollab().revision), 1)
  assert.equal(await page.locator('#collab-canvas').evaluate((canvas) => canvas.width > 0 && canvas.height > 0), true)
  await page.locator('#collab-canvas').scrollIntoViewIfNeeded()
  await page.screenshot({ path: resolve(ROOT, 'artifacts', 'screenshots', '28-mobile-collab.png'), fullPage: false })

  mockCollabRevision = 2
  mockCollabBoard = { ...mockCollabBoard, items: [...mockCollabBoard.items, { id: 'host-text-2', type: 'text', x: 80, y: 220, text: 'E2E 主机更新', color: '#8b4f36', fontSize: 18 }] }
  await page.locator('[data-action="collab-poll"]').click()
  await page.waitForFunction(() => window.__zhishengMobile.getCollab().revision === 2)
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getCollab().board.items.length), 4)
  assert.match(await page.locator('.feedback.ok').innerText(), /已同步房间最新版本 2/)

  await page.locator('#collab-canvas').scrollIntoViewIfNeeded()
  const collabBox = await page.locator('#collab-canvas').boundingBox()
  assert(collabBox && collabBox.width > 100 && collabBox.height > 100)
  await page.mouse.move(collabBox.x + collabBox.width * 0.25, collabBox.y + collabBox.height * 0.55)
  await page.mouse.down()
  await page.mouse.move(collabBox.x + collabBox.width * 0.55, collabBox.y + collabBox.height * 0.7, { steps: 5 })
  await page.mouse.move(collabBox.x + collabBox.width * 0.75, collabBox.y + collabBox.height * 0.5, { steps: 5 })
  await page.mouse.up()
  await page.waitForFunction(() => window.__zhishengMobile.getCollab().dirty === true)
  const collabAfterDraw = await page.evaluate(() => {
    const state = window.__zhishengMobile.getCollab()
    const item = state.board.items[state.board.items.length - 1]
    return { count: state.board.items.length, revision: state.revision, dirty: state.dirty, type: item.type, tool: item.tool, points: item.points.length }
  })
  assert.equal(collabAfterDraw.count, 5)
  assert.equal(collabAfterDraw.dirty, true)
  assert.equal(collabAfterDraw.type, 'stroke')
  assert.equal(collabAfterDraw.tool, 'pen')
  assert(collabAfterDraw.points >= 2)
  await page.locator('[data-action="collab-send"]').click()
  await page.waitForFunction(() => window.__zhishengMobile.getCollab().revision === 3 && window.__zhishengMobile.getCollab().dirty === false)
  assert.equal(mockCollabPosts, 1)
  assert.equal(mockCollabBoard.items.length, 5)
  assert.equal(mockCollabBoard.items.at(-1).type, 'stroke')
  assert(mockCollabBoard.items.at(-1).points.length >= 2)
  await page.locator('[data-action="collab-leave"]').click()
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getCollab().joined), false)
  log('手机版协作白板：地址+房间码加入（3 项）→ 拉取主机版本 2 → 画布续画一笔 → 发送整板版本 3（POST）→ 退出')

  // 手机版图片入库：相册选图（支持拍照/粘贴）→ AI 识别分类 → 题目 / 答案卡 / 技巧分别入库
  await page.locator('[data-tab="image"]').click()
  await page.locator('.image-import-card').waitFor({ state: 'visible' })
  assert.match(await page.locator('.page-head').innerText(), /图片入库/)
  const imageFile = { name: 'qq-screenshot.png', mimeType: 'image/png', buffer: Buffer.from(tinyPng, 'base64') }
  await page.locator('#image-import-file').setInputFiles(imageFile)
  await page.locator('#image-import-preview').waitFor({ state: 'visible' })
  assert.match(await page.locator('.image-import-preview').innerText(), /qq-screenshot\.png/)
  await page.locator('#image-import-hint').fill('高数极限题，识别为题目')
  await page.locator('[data-action="image-import-analyze"]').click()
  await page.locator('.image-kind-badge.kind-question').waitFor({ state: 'visible' })
  assert.match(await page.locator('[data-testid="image-result"]').innerText(), /手机 E2E 图片题/)
  await page.locator('[data-action="image-import-save-question"][data-publish="1"]').click()
  await page.locator('.image-saved-box').waitFor({ state: 'visible' })
  assert.match(await page.locator('.image-saved-box').innerText(), /已保存到题库/)
  const imageQuestionState = await page.evaluate(() => {
    const state = window.__zhishengMobile.getState()
    const item = state.userQuestions[0]
    return { source: item.source, status: item.status, stem: item.stem, count: window.__zhishengMobile.getQuestions().length, progress: state.progress.math || [] }
  })
  assert.equal(imageQuestionState.source, 'image-ai')
  assert.equal(imageQuestionState.status, 'approved')
  assert.match(imageQuestionState.stem, /手机 E2E 图片题/)
  assert.equal(imageQuestionState.count, 8450)
  assert(imageQuestionState.progress.includes('极限'), '保存题目后应把本章节加入学习进度')
  await page.screenshot({ path: resolve(ROOT, 'artifacts', 'screenshots', '33-mobile-image-question.png'), fullPage: false })

  await page.locator('[data-action="image-import-clear"]').first().click()
  await page.locator('#image-import-preview').waitFor({ state: 'detached' })
  await page.locator('#image-import-file').setInputFiles(imageFile)
  await page.locator('#image-import-preview').waitFor({ state: 'visible' })
  await page.locator('#image-import-hint').fill('只看答案和解析')
  await page.locator('[data-action="image-import-analyze"]').click()
  await page.locator('.image-kind-badge.kind-answer').waitFor({ state: 'visible' })
  assert.match(await page.locator('[data-testid="image-result"]').innerText(), /手机 E2E 图片答案/)
  await page.locator('[data-action="image-import-save-answer"]').click()
  await page.locator('.image-saved-box').waitFor({ state: 'visible' })
  assert.match(await page.locator('.image-saved-box').innerText(), /已保存到题库 · 图片答案卡/)
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getState().imageAnswerCards.length), 1)

  await page.locator('[data-action="image-import-clear"]').first().click()
  await page.locator('#image-import-preview').waitFor({ state: 'detached' })
  await page.locator('#image-import-file').setInputFiles(imageFile)
  await page.locator('#image-import-preview').waitFor({ state: 'visible' })
  await page.locator('#image-import-hint').fill('公式技巧口诀')
  await page.locator('[data-action="image-import-analyze"]').click()
  await page.locator('.image-kind-badge.kind-tip').waitFor({ state: 'visible' })
  assert.match(await page.locator('[data-testid="image-result"]').innerText(), /手机 E2E 图片技巧/)
  await page.locator('[data-action="image-import-save-tip"]').click()
  await page.locator('.image-saved-box').waitFor({ state: 'visible' })
  assert.match(await page.locator('.image-saved-box').innerText(), /已保存到技巧库/)
  const mobileUserTip = await page.evaluate(() => window.__zhishengMobile.getState().userTips[0])
  assert.equal(mobileUserTip.source, 'user_image')
  assert.equal(await page.evaluate(() => window.__zhishengMobile.getTips().length), 429)

  await page.locator('[data-tab="tips"]').click()
  await page.locator('.tips-list').waitFor({ state: 'visible' })
  await page.locator('#tip-search').fill('手机 E2E 图片技巧')
  await page.locator('#tip-search-form button[type="submit"]').click()
  const mobileImageTipCard = page.locator('.tip-card').filter({ hasText: '手机 E2E 图片技巧' })
  await mobileImageTipCard.waitFor({ state: 'visible' })
  assert.match(await mobileImageTipCard.innerText(), /图片入库/)
  assert.match(await mobileImageTipCard.innerText(), /1-cos x 的等价替换/)

  await page.locator('[data-tab="me"]').click()
  await page.locator('[data-action="goto-tab"][data-target-tab="bank"]').click()
  await page.locator('[data-testid="image-answer-cards"]').waitFor({ state: 'visible' })
  assert.match(await page.locator('[data-testid="image-answer-cards"]').innerText(), /手机 E2E 图片答案/)
  assert.match(await page.locator('.bank-draft').first().innerText(), /手机 E2E 图片题/)
  await page.locator('[data-testid="image-answer-cards"]').scrollIntoViewIfNeeded()
  await page.waitForTimeout(150)
  await page.screenshot({ path: resolve(ROOT, 'artifacts', 'screenshots', '34-mobile-image-answer-cards.png'), fullPage: false })
  log('手机版图片入库：选图 → AI 识别分类 → 题目保存到题库（已审核并加入学习进度）→ 答案卡保存到题库 → 技巧保存到技巧库并可搜索')

  // 已配置 AI 时，非内置校对的选择题在提交后自动生成“逐项辨析”并缓存
  await page.evaluate(() => {
    const state = window.__zhishengMobile.getState()
    state.session = { subject: 'math', chapter: '积分学', ids: ['math-add-1460'], index: 0, results: {} }
  })
  await page.locator('[data-tab="practice"]').click()
  await page.locator('.question-card').waitFor({ state: 'visible' })
  await page.locator('input[name="answer"][value="A"]').check()
  await page.locator('[data-action="submit"]').click()
  await page.locator('.feedback').waitFor({ state: 'visible' })
  await page.waitForFunction(() => {
    const record = window.__zhishengMobile.getState().optionAnalyses?.['math-add-1460']
    return Boolean(record && Array.isArray(record.items) && record.items.length === 4)
  }, { timeout: 15000 })
  const generatedOptionRecord = await page.evaluate(() => window.__zhishengMobile.getState().optionAnalyses['math-add-1460'])
  assert.equal(generatedOptionRecord.items.length, 4)
  assert.match(generatedOptionRecord.items.find((item) => item.key === 'A').content, /正确/)
  assert.match(generatedOptionRecord.items.find((item) => item.key === 'B').content, /不选/)
  await page.locator('.option-analysis-text').first().waitFor({ state: 'visible' })
  assert.match(await page.locator('[data-testid="mobile-option-analysis"]').innerText(), /逐项辨析/)
  log('手机版选择题逐项辨析（AI 自动生成）：非内置校对题 math-add-1460 提交后自动请求 AI，四个选项均生成“是什么/为什么选或不选”并缓存本机')

  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await context.setOffline(true)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.question-card').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.question-card').count(), 1)
  await page.locator('[data-tab="tips"]').click()
  await page.locator('.tips-list').waitFor({ state: 'visible' })
  assert((await page.locator('.tip-card').count()) >= 1)
  await context.setOffline(false)
  log('Service Worker 接管后刷新，断网仍能打开练习页与技巧库')
  assert.deepEqual(errors, [], errors.join('\n'))

  writeFileSync(
    resolve(ROOT, 'artifacts', 'mobile-pwa-e2e-report.json'),
    JSON.stringify({ finishedAt: new Date().toISOString(), passed: true, steps, edge: EDGE, counts: subjectCounts, errors }, null, 2) + '\n',
    'utf8'
  )
  log('手机 PWA 验收通过：0 pageerror / 0 console.error')
} catch (error) {
  console.error('[e2e-mobile] FAILED:', error)
  try {
    if (browser) {
      const pages = browser.contexts().flatMap((context) => context.pages())
      if (pages[0]) await pages[0].screenshot({ path: resolve(ROOT, 'artifacts', 'screenshots', 'e2e-mobile-failure.png') })
    }
  } catch { /* ignore */ }
  writeFileSync(
    resolve(ROOT, 'artifacts', 'mobile-pwa-e2e-report.json'),
    JSON.stringify({ finishedAt: new Date().toISOString(), passed: false, failure: String(error?.stack ?? error), steps }, null, 2) + '\n',
    'utf8'
  )
  process.exitCode = 1
} finally {
  try { if (browser) await browser.close() } catch { /* ignore */ }
  try { if (server) server.kill() } catch { /* ignore */ }
}
