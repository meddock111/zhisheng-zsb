import { afterEach, describe, expect, it } from 'vitest'
import { AiService, type AiKeyVault } from '../src/main/ai'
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

function configure(service: AiService): void {
  service.saveConfig({ baseUrl: 'https://text.local/v1', model: 'deepseek-chat', apiKey: 'sk-choice' })
}

describe('选择题逐项辨析', () => {
  it('内置校对题 math-09 不需要 AI：四个选项全有“为什么选/不选”，C 说明高阶无穷小', () => {
    ctx = createTestRepository()
    const { service, calls } = makeService([])
    const cached = service.getChoiceOptionAnalysis('math-09')
    expect(cached).not.toBeNull()
    expect(cached?.items).toHaveLength(4)
    expect(cached?.items.map((item) => item.key)).toEqual(['A', 'B', 'C', 'D'])
    expect(cached?.items.find((item) => item.key === 'C')?.content).toContain('高阶')
    expect(cached?.items.find((item) => item.key === 'C')?.content).toContain('\\frac{x^2}{2}')
    expect(cached?.items.find((item) => item.key === 'B')?.content).toContain('\\tan x')
    expect(cached?.provider).toBe('知升教研')
    expect(calls).toHaveLength(0)
  })

  it('其他选择题：请求 AI 逐项解释每个选项，校验覆盖全部选项并缓存到本机', async () => {
    ctx = createTestRepository()
    const question = ctx.repo.getQuestion('math-add-1460')
    expect(question).not.toBeNull()
    const items = question!.options.map((option) => ({
      key: option.key,
      content: `${option.key} 项：${option.key === String(question!.answer) ? '正确，代入计算得本题答案。' : '不选，该选项是计算错误得到的干扰值。'}`
    }))
    const { service, calls } = makeService([JSON.stringify({ summary: '正确项 A；B/C/D 为系数/积分限错误产生的干扰项。', items })])
    configure(service)
    const record = await service.generateChoiceOptionAnalysis('math-add-1460')
    expect(calls).toHaveLength(1)
    const body = calls[0].body as { messages: Array<{ content: string }>; model: string }
    expect(body.model).toBe('deepseek-chat')
    expect(body.messages[0].content).toContain('逐项辨析')
    expect(body.messages[1].content).toContain('每个选项')
    expect(body.messages[1].content).toContain('错在哪里')
    expect(body.messages[1].content).toContain('math-add-1460')
    expect(record.questionId).toBe('math-add-1460')
    expect(record.items.map((item) => item.key)).toEqual(question!.options.map((option) => option.key))
    expect(record.items[1].content).toContain('不选')
    expect(record.provider).toBeTruthy()
    expect(record.provider).not.toBe('知升教研')
    const cached = service.getChoiceOptionAnalysis('math-add-1460')
    expect(cached?.items).toHaveLength(question!.options.length)
    expect(cached?.summary).toContain('干扰项')
    // 已缓存后再次读取不再请求 AI
    expect(service.getChoiceOptionAnalysis('math-add-1460')?.items[0].content).toBe(record.items[0].content)
  })

  it('AI 漏掉某个选项时拒绝缓存并报 AI_RESPONSE_INVALID', async () => {
    ctx = createTestRepository()
    const question = ctx.repo.getQuestion('math-add-1460')!
    const { service } = makeService([
      JSON.stringify({ summary: '只有 A', items: [{ key: 'A', content: '只分析了 A 项。' }] })
    ])
    configure(service)
    await expectRejectedCode(service.generateChoiceOptionAnalysis('math-add-1460'), 'AI_RESPONSE_INVALID')
    expect(service.getChoiceOptionAnalysis('math-add-1460')).toBeNull()
    expect(question.options.length).toBeGreaterThan(1)
  })

  it('非选择题不能生成逐项辨析', async () => {
    ctx = createTestRepository()
    const fill = ctx.repo.listBankQuestions().find((item) => item.type === 'fill_blank')
    expect(fill).toBeTruthy()
    const { service } = makeService([])
    await expectRejectedCode(service.generateChoiceOptionAnalysis(fill!.id), 'VALIDATION_ERROR')
    expect(service.getChoiceOptionAnalysis(fill!.id)).toBeNull()
  })
})
