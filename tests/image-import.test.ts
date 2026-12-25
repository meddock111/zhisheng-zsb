import { afterEach, describe, expect, it } from 'vitest'
import { AiService, type AiKeyVault } from '../src/main/ai'
import type { QuestionCreateInput } from '../src/shared/types'
import { createTestRepository, expectRejectedCode, type TestContext } from './helpers'

let ctx: TestContext | null = null

afterEach(() => {
  ctx?.cleanup()
  ctx = null
})

const vault: AiKeyVault = {
  encrypt: (plain) => `vault:${Buffer.from(plain, 'utf8').toString('base64')}`,
  decrypt: (cipher) => Buffer.from(cipher.replace(/^vault:/, ''), 'base64').toString('utf8')
}

function makeService(responses: string[]): { service: AiService; calls: Array<{ body: Record<string, unknown> }> } {
  if (!ctx) throw new Error('ctx missing')
  const calls: Array<{ body: Record<string, unknown> }> = []
  const fetchImpl = (async (_input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    calls.push({ body: JSON.parse(String(init?.body)) as Record<string, unknown> })
    const next = responses.shift()
    if (next === undefined) throw new Error('mock fetch queue exhausted')
    return new Response(JSON.stringify({ choices: [{ message: { content: next } }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    })
  }) as typeof fetch
  return { service: new AiService(ctx.repo, vault, fetchImpl), calls }
}

const image = 'data:image/png;base64,AAAA'
const chapters = {
  math: ['函数', '极限', '连续', '导数与微分', '积分学'],
  english: ['词汇与语法', '阅读理解'],
  computer: ['计算机基础'],
  chinese: ['文学常识']
}
const tipChapters = {
  math: ['函数极限与连续', '导数与微分', '学习与应试'],
  english: ['词汇与语法', '学习与应试'],
  computer: ['计算机基础'],
  chinese: ['文学常识']
}

async function configure(service: AiService): Promise<void> {
  service.saveConfig({
    baseUrl: 'https://text.local/v1',
    model: 'deepseek-chat',
    apiKey: 'sk-text',
    visionBaseUrl: 'https://vision.local/v1',
    visionModel: 'mock-vision',
    visionApiKey: 'sk-vision'
  })
}

const questionResponse = {
  kind: 'question',
  confidence: 93,
  summary: '识别到一道等价无穷小单选题',
  transcript: '当 x→0 时，lim ...',
  notes: ['题目图片清晰'],
  question: {
    subject: 'math',
    chapter: '极限',
    knowledgePoint: '等价无穷小代换',
    type: 'single_choice',
    difficulty: 2,
    stem: '当 $x\\to0$ 时，$\\lim_{x\\to0}\\frac{1-\\cos x}{x\\sin 3x}=$（ ）。',
    options: [{ key: 'A', text: '$\\frac16$' }, { key: 'B', text: '$1$' }, { key: 'C', text: '$\\frac13$' }, { key: 'D', text: '$0$' }],
    answer: 'A',
    explanationSteps: [{ title: '等价替换', content: '$1-\\cos x\\sim\\frac{x^2}{2}$，$\\sin3x\\sim3x$。' }, { title: '求极限', content: '原式 $=\\frac{x^2/2}{3x^2}=\\frac16$。' }],
    commonMistakes: ['漏掉 3x 的系数 3'],
    errorTags: ['等价无穷小'],
    correctionAdvice: '先写等价替换再约分'
  }
}

const answerResponse = {
  kind: 'answer',
  confidence: 88,
  summary: '识别到一道极限题的答案与解析',
  transcript: '原式 = 1/6 ...',
  notes: ['答案截图未含完整题干'],
  answerCard: {
    subject: 'math',
    chapter: '极限',
    title: '1-cos x 极限题的答案与步骤',
    content: '原式 $=\\frac16$。由 $1-\\cos x\\sim\\frac{x^2}{2}$，$\\sin 3x\\sim3x$ 得。',
    explanation: '等价无穷小替换'
  }
}

const tipResponse = {
  kind: 'tip',
  confidence: 90,
  summary: '识别到一条等价无穷小口诀',
  transcript: '1-cos x ~ x²/2',
  notes: [],
  tip: {
    subject: 'math',
    chapter: '函数极限与连续',
    category: '等价无穷小',
    title: '1-cos x 的等价替换',
    content: '当 $x\\to0$ 时，$1-\\cos x\\sim\\frac{x^2}{2}$。',
    mnemonic: '一减余弦，二分之方',
    example: '$\\lim_{x\\to0}\\frac{1-\\cos x}{x^2}=\\frac12$。',
    caution: '不要漏掉系数 $\\frac12$。',
    keywords: ['1-cos x', '等价无穷小'],
    difficulty: 1
  }
}

describe('图片入库：AI 识别题目 / 答案 / 技巧并保存', () => {
  it('题目：带图请求识图模型，解析为题库输入并保存为已审核题', async () => {
    ctx = createTestRepository(false)
    const { service, calls } = makeService([JSON.stringify(questionResponse)])
    await configure(service)
    const analysis = await service.analyzeStudyImage({ imageDataUrl: image, hint: '高数极限题', questionChapters: chapters, tipChapters })
    expect(calls).toHaveLength(1)
    const body = calls[0].body as { model: string; messages: Array<{ content: unknown }> }
    expect(body.model).toBe('mock-vision')
    const userContent = body.messages[1].content as Array<{ type: string; text?: string; image_url?: { url: string } }>
    expect(userContent[0].text).toContain('题目章节清单')
    expect(userContent[0].text).toContain('高数极限题')
    expect(userContent[1].image_url?.url).toBe(image)
    expect(analysis.kind).toBe('question')
    expect(analysis.question?.type).toBe('single_choice')
    expect(analysis.question?.answer).toBe('A')
    expect(analysis.question?.options).toHaveLength(4)
    expect(analysis.question?.explanationSteps).toHaveLength(2)

    const q = analysis.question!
    const input: QuestionCreateInput = {
      subject: q.subject,
      chapter: q.chapter,
      knowledgePoint: q.knowledgePoint,
      type: q.type,
      difficulty: q.difficulty,
      stem: q.stem,
      material: q.material,
      options: q.options,
      answer: q.answer,
      answerAliases: q.answerAliases,
      explanationSteps: q.explanationSteps,
      commonMistakes: q.commonMistakes,
      errorTags: q.errorTags,
      correctionAdvice: q.correctionAdvice,
      source: { type: 'user_import', title: '用户上传图片 · AI识别（QQ截图）', url: null, locator: '图片入库 test', accessedAt: '2026-12-25' },
      copyright: { status: 'authorized', license: '用户上传图片，仅本机个人学习', attribution: null, note: 'AI识别整理，非官方题' },
      version: 1
    }
    const saved = ctx.repo.createQuestion({ input, publish: true, reviewNote: '用户上传图片，AI识别后点击保存并确认核对后入库' })
    expect(saved.review.status).toBe('approved')
    expect(saved.stem).toContain('1-\\cos x')
    expect(ctx.repo.listBankQuestions().some((item) => item.id === saved.id)).toBe(true)
  })

  it('答案/解析：保存为题库图片答案卡（不进入练习），可列出与删除', async () => {
    ctx = createTestRepository(false)
    const { service } = makeService([JSON.stringify(answerResponse)])
    await configure(service)
    const analysis = await service.analyzeStudyImage({ imageDataUrl: image, questionChapters: chapters, tipChapters })
    expect(analysis.kind).toBe('answer')
    expect(analysis.answerCard?.title).toContain('1-cos x')
    expect(analysis.answerCard?.content).toContain('\\frac16')
    const record = ctx.repo.saveImageAnswerCard({
      subject: analysis.answerCard!.subject,
      chapter: analysis.answerCard!.chapter,
      title: analysis.answerCard!.title,
      content: analysis.answerCard!.content,
      explanation: analysis.answerCard!.explanation,
      sourceTitle: '用户上传图片 · AI识别答案/解析'
    })
    expect(record.id).toMatch(/^answer-card-/)
    expect(ctx.repo.listImageAnswerCards()).toHaveLength(1)
    expect(ctx.repo.listImageAnswerCards()[0].title).toBe('1-cos x 极限题的答案与步骤')
    ctx.repo.deleteImageAnswerCard(record.id)
    expect(ctx.repo.listImageAnswerCards()).toHaveLength(0)
  })

  it('技巧：保存为用户技巧卡，技巧库可读到 source=user_image 的卡片', async () => {
    ctx = createTestRepository(false)
    const { service } = makeService([JSON.stringify(tipResponse)])
    await configure(service)
    const analysis = await service.analyzeStudyImage({ imageDataUrl: image, questionChapters: chapters, tipChapters })
    expect(analysis.kind).toBe('tip')
    expect(analysis.tip?.title).toBe('1-cos x 的等价替换')
    expect(analysis.tip?.keywords).toContain('等价无穷小')
    const saved = ctx.repo.saveUserTip(analysis.tip!)
    expect(saved.id).toMatch(/^user-tip-/)
    expect(saved.source).toBe('user_image')
    expect(saved.subject).toBe('math')
    expect(ctx.repo.listUserTips()).toHaveLength(1)
    expect(ctx.repo.listUserTips()[0].content).toContain('1-\\cos x')
    ctx.repo.deleteUserTip(saved.id)
    expect(ctx.repo.listUserTips()).toHaveLength(0)
  })

  it('非图片 data URL 会被拒绝；识别为 unknown 不强行生成题目', async () => {
    ctx = createTestRepository(false)
    const { service } = makeService([JSON.stringify({ kind: 'unknown', confidence: 20, summary: '图片只是聊天记录', transcript: '你好', notes: [] })])
    await configure(service)
    await expectRejectedCode(service.analyzeStudyImage({ imageDataUrl: 'data:text/plain;base64,AAAA' }), 'VALIDATION_ERROR')
    const analysis = await service.analyzeStudyImage({ imageDataUrl: image })
    expect(analysis.kind).toBe('unknown')
    expect(analysis.question).toBeUndefined()
    expect(analysis.answerCard).toBeUndefined()
    expect(analysis.tip).toBeUndefined()
  })
})
