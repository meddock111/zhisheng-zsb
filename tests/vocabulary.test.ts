import { describe, expect, it } from 'vitest'
import vocabulary from '../data/english-vocabulary.json'

describe('分层英语词汇', () => {
  const words = vocabulary.words

  it('公开版核心/基础分层完整，基础词含 are/is 等常用词；用户 PDF 词表 474 词已移除', () => {
    const meta = vocabulary.meta
    expect(words).toHaveLength(meta.count)
    expect(new Set(words.map((word) => word.word)).size).toBe(words.length)
    expect(new Set(words.map((word) => word.id)).size).toBe(words.length)
    expect(meta.coreCount).toBe(2430)
    expect(meta.basicCount).toBe(882)
    expect(meta.coreCount + meta.basicCount).toBe(words.length)
    for (const word of words) expect(['core', 'basic']).toContain(word.level)
    for (const word of ['and', 'am', 'is', 'are', 'i', 'the', 'was', 'were', 'has', 'had', 'does', 'did']) {
      expect(words.find((entry) => entry.word === word)?.level).toBe('basic')
    }
    expect(words.find((entry) => entry.word === 'the')?.level).toBe('basic')
    expect(words.find((entry) => entry.word === 'state')?.level).toBe('core')
    expect(meta.vocationalSource.removedInPublicRepo).toBe(true)
    expect(meta.vocationalSource.removedCount).toBe(474)
    expect(words.some((word) => word.source === 'vocational-3000')).toBe(false)
  })
})
