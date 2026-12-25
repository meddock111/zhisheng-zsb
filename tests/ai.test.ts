import { afterEach, describe, expect, it } from 'vitest'
import { AiService, type AiKeyVault } from '../src/main/ai'
import type { AiQuestionRequest } from '../src/shared/types'
import { createTestRepository, expectAppError, expectRejectedCode, seedBank, type TestContext } from './helpers'

let ctx: TestContext | null = null
const TOTAL = seedBank.questions.length

afterEach(() => {
  ctx?.cleanup()
  ctx = null
})

const vault: AiKeyVault = {
  encrypt: (plain) => `vault:${Buffer.from(plain, 'utf8').toString('base64')}`,
  decrypt: (cipher) => Buffer.from(cipher.replace(/^vault:/, ''), 'base64').toString('utf8')
}

interface FetchCall {
  url: string
  init: RequestInit | undefined
}

function makeService(responses: string[]): { service: AiService; calls: FetchCall[] } {
  if (!ctx) throw new Error('ctx missing')
  const calls: FetchCall[] = []
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    calls.push({ url: String(input), init })
    const next = responses.shift()
    if (next === undefined) throw new Error('mock fetch queue exhausted')
    return new Response(JSON.stringify({ choices: [{ message: { content: next } }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    })
  }) as typeof fetch
  return { service: new AiService(ctx.repo, vault, fetchImpl), calls }
}

const generatedCandidate = {
  knowledgePoint: 'AI 出题测试知识点',
  stem: '下列关于 AI 出题测试的单选题，哪一项是本题的正确选项？',
  material: null,
  options: [
    { key: 'A', text: 'A 项：题意设定的正确项' },
    { key: 'B', text: 'B 项：与题意相反的干扰项' },
    { key: 'C', text: 'C 项：无关概念' },
    { key: 'D', text: 'D 项：偷换条件' }
  ],
  answer: 'A',
  explanationSteps: [
    { title: '核对条件', content: '按题目设定逐项对照，只有 A 项与题意一致。' },
    { title: '作出结论', content: '因此选择 A。' }
  ],
  commonMistakes: ['把 B 项当成正确项，未注意其与题意相反。', '没有逐项排除 C、D 项。'],
  errorTags: ['AI 测试', '条件核对'],
  correctionAdvice: '先圈出题干条件，再逐项对照。'
}

const generateRequest: AiQuestionRequest = {
  subject: 'computer',
  chapter: 'AI 出题测试章节',
  knowledgePoint: 'AI 出题测试知识点',
  type: 'single_choice',
  difficulty: 2,
  count: 1
}

const explanationCandidate = {
  why: '因为这道题要考查条件与选项的一一对应。',
  how: '先读题干限定条件，再逐项对照，最后排除不符合项。',
  mistake: '你选择了 B 项，它把条件说反了。',
  fix: '圈出“正确”二字，逐项写出成立或不成立的理由后再选。',
  steps: ['读题并圈出限定词', '逐项核对条件', '排除相反与无关的选项'],
  diagnosisSteps: [
    { step: '读题并圈出限定词', status: 'unclear', note: '无法从最终错误答案判断你是否圈出了限定词。' },
    { step: '逐项核对条件', status: 'wrong', note: '选 B 说明把相反的条件当成了正确项。' },
    { step: '排除相反与无关的选项', status: 'wrong', note: '没有排除与题意相反的 B 项。' }
  ]
}

describe('AI 接口配置与安全存储', () => {
  it('未配置 Key 时拒绝调用；保存后配置视图不回显 Key，请求发往兼容端点并带模型与 Bearer Key', async () => {
    ctx = createTestRepository()
    const { service, calls } = makeService(['OK'])
    expect(service.getConfigView().hasApiKey).toBe(false)
    await expectRejectedCode(service.testConnection(), 'AI_NOT_CONFIGURED')
    const view = service.saveConfig({
      providerName: '测试 AI',
      baseUrl: 'https://mock.local/v1/',
      model: 'mock-model',
      apiKey: 'sk-super-secret'
    })
    expect(view.hasApiKey).toBe(true)
    expect(view.baseUrl).toBe('https://mock.local/v1')
    expect(view.keyHint).toContain('系统安全存储')
    expect(JSON.stringify(view)).not.toContain('sk-super-secret')
    const stored = ctx.repo.getSettingValue('ai_config') ?? ''
    expect(stored).not.toContain('sk-super-secret')
    expect(stored).toContain('vault:')
    const result = await service.testConnection()
    expect(result.message).toContain('连接成功')
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://mock.local/v1/chat/completions')
    const headers = calls[0].init?.headers as Record<string, string>
    expect(headers.Authorization).toBe('Bearer sk-super-secret')
    const body = JSON.parse(String(calls[0].init?.body)) as { model: string; messages: Array<{ content: string }> }
    expect(body.model).toBe('mock-model')
    expect(body.messages[0].content).toContain('连通性测试')
  })

  it('拒绝非 http(s) URL，并允许更换 Key / 清除 Key / 留空保持已有 Key', async () => {
    ctx = createTestRepository()
    const { service } = makeService([])
    expectAppError(() => service.saveConfig({ baseUrl: 'ftp://mock.local', model: 'm', apiKey: 'k' }), 'VALIDATION_ERROR')
    service.saveConfig({ baseUrl: 'https://mock.local/v1', model: 'm1', apiKey: 'key-one' })
    let view = service.saveConfig({ baseUrl: 'https://mock.local/v1', model: 'm2' })
    expect(view.hasApiKey).toBe(true)
    const stored1 = JSON.parse(ctx.repo.getSettingValue('ai_config') ?? '{}') as { encryptedApiKey: string }
    view = service.saveConfig({ baseUrl: 'https://mock.local/v1', model: 'm2', apiKey: 'key-two' })
    const stored2 = JSON.parse(ctx.repo.getSettingValue('ai_config') ?? '{}') as { encryptedApiKey: string }
    expect(stored2.encryptedApiKey).not.toBe(stored1.encryptedApiKey)
    view = service.saveConfig({ baseUrl: 'https://mock.local/v1', model: 'm2', clearApiKey: true })
    expect(view.hasApiKey).toBe(false)
  })
})

describe('AI 出题：结构校验、待审核与人工确认', () => {
  it('生成的有效题只能以待审核/AI 来源进入题库，不进入练习；人工确认后才计入已审核', async () => {
    ctx = createTestRepository()
    const candidateString = JSON.stringify(generatedCandidate)
    const invalidCandidate = JSON.stringify({ ...generatedCandidate, stem: '缺少解析的题目', explanationSteps: [] })
    const { service } = makeService([JSON.stringify([generatedCandidate, JSON.parse(invalidCandidate)])])
    service.saveConfig({ providerName: '测试 AI', baseUrl: 'https://mock.local/v1', model: 'mock-model', apiKey: 'sk-test' })
    const request = { ...generateRequest, count: 2 }
    const result = await service.generateQuestions(request)
    expect(result.questions).toHaveLength(1)
    expect(result.rejected).toHaveLength(1)
    expect(result.rejected[0].reason).toContain('标准步骤')
    const generated = result.questions[0]
    expect(generated.id.startsWith('ai-')).toBe(true)
    expect(generated.origin).toBe('ai')
    expect(generated.review.status).toBe('pending')
    expect(generated.review.reviewedBy).toBeNull()
    expect(generated.source.title).toContain('AI 辅助生成初稿')
    expect(generated.chapter).toBe('AI 出题测试章节')
    expect(ctx.repo.getOverview()).toMatchObject({ totalApproved: TOTAL, totalAll: TOTAL + 1, pendingCount: 1 })
    expect(ctx.repo.listBankQuestions().some((q) => q.id === generated.id && q.review.status === 'pending')).toBe(true)
    expect(ctx.repo.getAttemptItem('not-existing')).toBeNull()
    expect(candidateString.length).toBeGreaterThan(0)
    // Pending AI questions never enter chapter practice.
    expectAppError(() => ctx!.repo.startChapterAttempt('computer', 'AI 出题测试章节', false), 'NO_QUESTIONS')
    expectAppError(() => ctx!.repo.publishQuestion(generated.id), 'INVALID_REVIEW_STATE')
    const approved = ctx.repo.approvePendingQuestion(generated.id)
    expect(approved.review.status).toBe('approved')
    expect(approved.origin).toBe('ai')
    expect(approved.review.reviewedBy).toBe('local-user-confirmation')
    expect(approved.review.note).toContain('人工核对')
    expect(ctx.repo.getOverview()).toMatchObject({ totalApproved: TOTAL + 1, pendingCount: 0 })
    const attempt = ctx.repo.startChapterAttempt('computer', 'AI 出题测试章节', false)
    expect(attempt.questions).toHaveLength(1)
    expect(attempt.questions[0].id).toBe(generated.id)
    const record = ctx.repo.db.prepare('SELECT * FROM ai_generations WHERE id = ?').get(result.generationId) as {
      status: string
      question_ids_json: string
    }
    expect(record.status).toBe('pending_review')
    expect(record.question_ids_json).toContain(generated.id)
  })

  it('相同 AI 题再次生成会被内容哈希去重；AI 返回非 JSON 时记录失败且不写题', async () => {
    ctx = createTestRepository()
    const { service } = makeService([JSON.stringify([generatedCandidate]), JSON.stringify([generatedCandidate]), '这不是 JSON'])
    service.saveConfig({ providerName: '测试 AI', baseUrl: 'https://mock.local/v1', model: 'mock-model', apiKey: 'sk-test' })
    const first = await service.generateQuestions(generateRequest)
    expect(first.questions).toHaveLength(1)
    const second = await service.generateQuestions(generateRequest)
    expect(second.questions).toHaveLength(0)
    expect(second.rejected[0].reason).toContain('重复')
    await expectRejectedCode(service.generateQuestions(generateRequest), 'AI_RESPONSE_INVALID')
    expect(ctx.repo.getOverview()).toMatchObject({ totalApproved: TOTAL, totalAll: TOTAL + 1, pendingCount: 1 })
    const records = ctx.repo.db.prepare('SELECT status, error FROM ai_generations ORDER BY rowid').all() as Array<{
      status: string
      error: string | null
    }>
    expect(records.filter((row) => row.status === 'failed').length).toBeGreaterThanOrEqual(2)
    expect(records.at(-1)?.error).toContain('JSON')
  })
})

describe('错题 AI 精讲：只针对错题、缓存到本地、字段完整', () => {
  it('答错后生成并缓存 why/how/mistake/fix/steps；切回不重复请求；对正确题拒绝', async () => {
    ctx = createTestRepository()
    const { service, calls } = makeService([JSON.stringify(explanationCandidate)])
    service.saveConfig({ providerName: '测试 AI', baseUrl: 'https://mock.local/v1', model: 'mock-model', apiKey: 'sk-test' })
    const attempt = ctx.repo.startChapterAttempt('math', '极限', false)
    const wrongItem = attempt.attempt.items.find((item) => item.questionId === 'math-01')!
    ctx.repo.submitAnswer(wrongItem.id, 'B')
    const explanation = await service.explainWrongAnswer(wrongItem.id)
    expect(explanation.content.why).toContain('一一对应')
    expect(explanation.content.how).toContain('逐项对照')
    expect(explanation.content.mistake).toContain('B')
    expect(explanation.content.steps).toHaveLength(3)
    expect(explanation.content.diagnosisSteps).toHaveLength(3)
    expect(explanation.content.diagnosisSteps?.[0].status).toBe('unclear')
    expect(explanation.content.diagnosisSteps?.[1].status).toBe('wrong')
    expect(explanation.model).toBe('mock-model')
    expect(calls).toHaveLength(1)
    const body = JSON.parse(String(calls[0].init?.body)) as { messages: Array<{ content: string }> }
    expect(body.messages[1].content).toContain('studentWrongAnswer')
    expect(body.messages[1].content).toContain('B. ')
    expect(body.messages[0].content).toContain('山东专升本')
    expect(service.getExplanation(wrongItem.id)?.id).toBe(explanation.id)
    const cached = await service.explainWrongAnswer(wrongItem.id)
    expect(cached.id).toBe(explanation.id)
    expect(calls).toHaveLength(1)
    const rightItem = attempt.attempt.items.find((item) => item.questionId === 'math-12')!
    ctx.repo.submitAnswer(rightItem.id, 'C')
    await expectRejectedCode(service.explainWrongAnswer(rightItem.id), 'NOT_WRONG_QUESTION')
    const unsubmittedItem = attempt.attempt.items.find((item) => item.questionId === 'math-09')!
    await expectRejectedCode(service.explainWrongAnswer(unsubmittedItem.id), 'NOT_WRONG_QUESTION')
  })

  it('AI 讲解字段缺失时拒绝并返回可读错误，不写缓存', async () => {
    ctx = createTestRepository()
    const { service } = makeService([JSON.stringify({ why: '只有为什么', how: '', mistake: '', fix: '', steps: [] })])
    service.saveConfig({ providerName: '测试 AI', baseUrl: 'https://mock.local/v1', model: 'mock-model', apiKey: 'sk-test' })
    const attempt = ctx.repo.startChapterAttempt('math', '极限', false)
    const wrongItem = attempt.attempt.items.find((item) => item.questionId === 'math-01')!
    ctx.repo.submitAnswer(wrongItem.id, 'B')
    await expectRejectedCode(service.explainWrongAnswer(wrongItem.id), 'AI_RESPONSE_INVALID')
    expect(service.getExplanation(wrongItem.id)).toBeNull()
  })
})

describe('AI 主观解答批改与作文批改', () => {
  it('返回 0–100 评分、问题清单与修改建议，并保存历史记录', async () => {
    ctx = createTestRepository()
    const gradeResponse = {
      score: 78,
      level: '良好',
      summary: '立意明确，结构基本完整，但第三段论据没有紧扣中心。',
      strengths: ['开头点题清楚', '段间有过渡'],
      issues: [
        { location: '第三段', problem: '论据与中心论点关联较弱。', fix: '补充一句回扣中心的解释。' }
      ],
      nextSteps: ['用“观点—例证—回扣”练习一个主体段'],
      revisedExcerpt: '第三段可在举例后补充一句分析。'
    }
    const { service } = makeService([JSON.stringify(gradeResponse)])
    service.saveConfig({ providerName: '测试 AI', baseUrl: 'https://mock.local/v1', model: 'mock-model', apiKey: 'sk-test' })
    const record = await service.gradeWork({
      kind: 'essay',
      subject: 'chinese',
      prompt: '以“慢下来”为题写一篇不少于 800 字的议论文。',
      answer: '慢下来并非停滞，而是给思考留出空间。我们在匆忙中常常忽略真正重要的问题。'
    })
    expect(record.kind).toBe('essay')
    expect(record.subject).toBe('chinese')
    expect(record.content.score).toBe(78)
    expect(record.content.issues).toHaveLength(1)
    expect(record.content.issues[0].fix).toContain('回扣')
    expect(record.provider).toBe('测试 AI')
    expect(service.listGrades()).toHaveLength(1)
    expect(service.listGrades()[0].id).toBe(record.id)
  })

  it('拒绝非法评分范围与过短作答，不写历史', async () => {
    ctx = createTestRepository()
    const { service } = makeService([JSON.stringify({ score: 120, summary: '无效分数' })])
    service.saveConfig({ providerName: '测试 AI', baseUrl: 'https://mock.local/v1', model: 'mock-model', apiKey: 'sk-test' })
    await expectRejectedCode(service.gradeWork({ kind: 'solution', subject: 'math', prompt: '求极限。', answer: '太短的答案。' }), 'VALIDATION_ERROR')
    await expectRejectedCode(service.gradeWork({ kind: 'solution', subject: 'math', prompt: '求极限。', answer: '这是一段长度超过十个字的解答过程。' }), 'AI_RESPONSE_INVALID')
    expect(service.listGrades()).toHaveLength(0)
  })
})

describe('真题卷考后 AI 解析', () => {
  function paperInput() {
    return {
      title: 'E2E 真题卷 AI 解析测试（非真实题）', subject: 'math', year: 2026, province: '山东', durationMinutes: 60, totalScore: 5,
      sourceTitle: '测试授权来源', sourceUrl: 'https://example.test/paper', license: '仅本地自动化测试',
      sections: [{
        title: '一、选择题', instructions: '',
        questions: [{ id: 'q1', number: '1', typeLabel: '单项选择题', kind: 'single_choice', stem: '1+1=（　）。', options: ['1', '2', '3', '4'], answer: 'B', score: 5, explanation: '1+1=2。' }]
      }]
    }
  }

  it('基于题目/作答/原解析返回 why/formulas/steps，并把上下文发给 AI', async () => {
    ctx = createTestRepository()
    const analysisCandidate = {
      why: '因为题目是两个单位合并，可以直接引用基本加法事实。',
      formulas: ['$a+b=b+a$（加法交换律）', '$1+1=2$（基本加法事实）'],
      steps: ['读出两个 1 相加', '直接引用基本事实', '对照选项选 B']
    }
    const { service, calls } = makeService([JSON.stringify(analysisCandidate)])
    service.saveConfig({ providerName: '测试 AI', baseUrl: 'https://mock.local/v1', model: 'mock-model', apiKey: 'sk-test' })
    const paper = ctx.repo.importRealPaper(paperInput())
    const question = paper.sections[0].questions[0]
    const analysis = await service.explainRealPaperQuestion({ paperId: paper.id, questionId: question.id, studentAnswer: 'A' })
    expect(analysis.content.why).toContain('基本加法事实')
    expect(analysis.content.formulas).toEqual(['$a+b=b+a$（加法交换律）', '$1+1=2$（基本加法事实）'])
    expect(analysis.content.steps).toHaveLength(3)
    expect(analysis.provider).toBe('测试 AI')
    expect(analysis.model).toBe('mock-model')
    expect(calls).toHaveLength(1)
    const body = JSON.parse(String(calls[0].init?.body)) as { messages: Array<{ content: string }> }
    const context = body.messages[1].content
    expect(context).toContain('请基于这道真题卷题目生成 AI 解析')
    expect(context).toContain('"studentAnswer":"A"')
    expect(context).toContain('"referenceAnswer":"B"')
    expect(context).toContain('1+1=（　）')
    expect(context).toContain('1+1=2。')
  })

  it('题目不存在或 AI 缺少 why/formulas/steps 时拒绝', async () => {
    ctx = createTestRepository()
    const { service } = makeService([JSON.stringify({ why: '只有思路，没有公式和步骤' })])
    service.saveConfig({ providerName: '测试 AI', baseUrl: 'https://mock.local/v1', model: 'mock-model', apiKey: 'sk-test' })
    const paper = ctx.repo.importRealPaper(paperInput())
    const question = paper.sections[0].questions[0]
    await expectRejectedCode(service.explainRealPaperQuestion({ paperId: paper.id, questionId: 'not-found', studentAnswer: 'A' }), 'REAL_PAPER_QUESTION_NOT_FOUND')
    await expectRejectedCode(service.explainRealPaperQuestion({ paperId: paper.id, questionId: question.id, studentAnswer: 'A' }), 'AI_RESPONSE_INVALID')
  })
})
