import { afterEach, describe, expect, it } from 'vitest'
import { AiService, type AiKeyVault } from '../src/main/ai'
import type { BoardAnswerReviewRequest } from '../src/shared/types'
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

const baseReviewRequest: BoardAnswerReviewRequest = {
  contextKey: 'practice:math-01',
  questionId: 'math-01',
  subject: 'math',
  questionStem: '求极限 $\\lim_{x\\to0}\\frac{1-\\cos x}{x\\sin 3x}$。',
  referenceAnswer: 'A',
  referenceExplanation: '等价无穷小：$1-\\cos x\\sim x^2/2$，$\\sin3x\\sim3x$，极限 $1/6$。',
  imageDataUrl: 'data:image/jpeg;base64,AAAA'
}

const reviewContent = {
  verdict: 'correct',
  recognizedExpression: '$\\lim_{x\\to0}\\frac{1-\\cos x}{x\\sin 3x}=\\frac16$',
  isCorrectExpression: true,
  summary: '已识别到等价无穷小替换，式子成立。',
  issues: [],
  suggestions: ['检查 $x$ 的次数是否一致。'],
  confidence: 91
}

describe('识图插件与画板答案审核', () => {
  it('主模型是文本模型且未配置识图插件时，拒绝审核并提示配置识图插件', async () => {
    ctx = createTestRepository()
    const { service } = makeService([])
    service.saveConfig({ baseUrl: 'https://text.local/v1', model: 'deepseek-chat', apiKey: 'sk-text' })
    await expectRejectedCode(service.reviewBoardAnswer(baseReviewRequest), 'AI_VISION_NOT_CONFIGURED')
  })

  it('配置独立识图插件后：请求发到识图模型，带图片 data URL，解析 JSON 并保存审核记录', async () => {
    ctx = createTestRepository()
    const { service, calls } = makeService([JSON.stringify(reviewContent)])
    service.saveConfig({
      baseUrl: 'https://text.local/v1',
      model: 'deepseek-chat',
      apiKey: 'sk-text',
      visionBaseUrl: 'https://vision.local/v1/',
      visionModel: 'mock-vision',
      visionApiKey: 'sk-vision'
    })
    const view = service.getConfigView()
    expect(view.visionBaseUrl).toBe('https://vision.local/v1')
    expect(view.visionModel).toBe('mock-vision')
    expect(view.hasVisionApiKey).toBe(true)
    expect(JSON.stringify(view)).not.toContain('sk-vision')

    const record = await service.reviewBoardAnswer(baseReviewRequest)
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://vision.local/v1/chat/completions')
    const headers = calls[0].init?.headers as Record<string, string>
    expect(headers.Authorization).toBe('Bearer sk-vision')
    const body = JSON.parse(String(calls[0].init?.body)) as {
      model: string
      messages: Array<{ role: string; content: unknown }>
      enable_thinking?: boolean
    }
    expect(body.model).toBe('mock-vision')
    const userContent = body.messages[1]?.content as Array<{ type: string; text?: string; image_url?: { url: string } }>
    expect(userContent[0].type).toBe('text')
    expect(userContent[0].text).toContain('请审核学生上传的“画板答案”图片')
    expect(userContent[0].text).toContain('referenceExplanation')
    expect(userContent[1].type).toBe('image_url')
    expect(userContent[1].image_url?.url).toBe(baseReviewRequest.imageDataUrl)
    expect(record.content.verdict).toBe('correct')
    expect(record.content.isCorrectExpression).toBe(true)
    expect(record.content.confidence).toBe(91)
    expect(record.content.recognizedExpression).toContain('1-\\cos x')
    expect(record.imageDataUrl).toBe(baseReviewRequest.imageDataUrl)
    expect(record.model).toBe('mock-vision')

    const stored = service.getBoardAnswerReview('practice:math-01')
    expect(stored?.content.verdict).toBe('correct')
    expect(stored?.imageDataUrl).toBe(baseReviewRequest.imageDataUrl)
  })

  it('阿里百炼识图地址会补 compatible-mode/v1，Qwen 请求自动关闭 enable_thinking', async () => {
    ctx = createTestRepository()
    const { service, calls } = makeService(['左红右蓝'])
    service.saveConfig({
      baseUrl: 'https://text.local/v1',
      model: 'deepseek-chat',
      apiKey: 'sk-text',
      visionBaseUrl: 'https://dashscope.aliyuncs.com',
      visionModel: 'qwen4-max',
      visionApiKey: 'sk-qwen'
    })
    const result = await service.testVisionConnection()
    expect(result.message).toContain('识图插件连接成功')
    expect(calls[0].url).toBe('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions')
    const body = JSON.parse(String(calls[0].init?.body)) as {
      enable_thinking?: boolean
      model: string
      messages: Array<{ role: string; content: unknown }>
    }
    expect(body.model).toBe('qwen4-max')
    expect(body.enable_thinking).toBe(false)
    const content = body.messages[0]?.content as Array<{ type: string; text?: string; image_url?: { url: string } }>
    expect(content[0].type).toBe('text')
    expect(content[0].text).toContain('【VISION_TEST_IMAGE】')
    expect(content[1].type).toBe('image_url')
    expect(content[1].image_url?.url).toMatch(/^data:image\/png;base64,/)
  })

  it('主模型 deepseek-v4.1-flash-1214 通过千问 API 可直接识图（无需识图插件）', async () => {
    ctx = createTestRepository()
    const { service, calls } = makeService([JSON.stringify(reviewContent)])
    service.saveConfig({
      baseUrl: 'https://cn-beijing.maas.qianwenaiapi.com/compatible-mode/v1',
      model: 'deepseek-v4.1-flash-1214',
      apiKey: 'sk-qianwen'
    })
    const record = await service.reviewBoardAnswer({ ...baseReviewRequest, contextKey: 'practice:math-02', questionId: 'math-02' })
    expect(record.content.verdict).toBe('correct')
    expect(calls[0].url).toBe('https://cn-beijing.maas.qianwenaiapi.com/compatible-mode/v1/chat/completions')
    const body = JSON.parse(String(calls[0].init?.body)) as {
      model: string
      enable_thinking?: boolean
      messages: Array<{ role: string; content: unknown }>
    }
    expect(body.model).toBe('deepseek-v4.1-flash-1214')
    expect(body.enable_thinking).toBe(false)
    const content = body.messages[1]?.content as Array<{ type: string; image_url?: { url: string } }>
    expect(content[1].type).toBe('image_url')
    expect(content[1].image_url?.url).toBe(baseReviewRequest.imageDataUrl)
  })

  it('识图插件只填模型时沿用主模型 Base URL 和 Key，并用真实红蓝图验证连通', async () => {
    ctx = createTestRepository()
    const { service, calls } = makeService(['红色，蓝色'])
    service.saveConfig({
      baseUrl: 'https://cn-beijing.maas.qianwenaiapi.com/compatible-mode/v1',
      model: 'deepseek-chat',
      apiKey: 'sk-main',
      visionModel: 'qwen4-max'
    })
    const result = await service.testVisionConnection()
    expect(result.message).toContain('识图插件连接成功')
    expect(calls[0].url).toBe('https://cn-beijing.maas.qianwenaiapi.com/compatible-mode/v1/chat/completions')
    const headers = calls[0].init?.headers as Record<string, string>
    expect(headers.Authorization).toBe('Bearer sk-main')
    const body = JSON.parse(String(calls[0].init?.body)) as { model: string; enable_thinking?: boolean }
    expect(body.model).toBe('qwen4-max')
    expect(body.enable_thinking).toBe(false)
  })

  it('识图连通测试只返回 OK/不读图时会失败，不假装识图成功', async () => {
    ctx = createTestRepository()
    const { service } = makeService(['OK'])
    service.saveConfig({
      baseUrl: 'https://cn-beijing.maas.qianwenaiapi.com/compatible-mode/v1',
      model: 'qwen4-max',
      apiKey: 'sk-main'
    })
    await expectRejectedCode(service.testVisionConnection(), 'AI_VISION_TEST_FAILED')
  })
})
