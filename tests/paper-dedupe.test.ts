import { describe, expect, it } from 'vitest'
import { findDuplicatePaperStem, isDuplicatePaperStem, normalizePaperStem, paperStemSimilarity } from '../src/shared/paperDedupe'

describe('AI 整卷查重：题干规范化与相似判断', () => {
  it('只改写空格、标点、括号和 LaTeX 排版时仍判为同一题', () => {
    const a = '求极限 $\\lim_{x\\to0}\\frac{1-\\cos x}{x\\sin 3x}$ 的值为（　）。'
    const b = '求极限  $\\lim_{x\\to 0}\\frac{1-\\cos x}{x\\sin3x}$ 的值为()'
    expect(normalizePaperStem(a)).toContain('求极限')
    expect(isDuplicatePaperStem(a, b)).toBe(true)
    expect(paperStemSimilarity(a, b)).toBe(1)
  })

  it('不同考点/不同题干不应误判为重复', () => {
    expect(isDuplicatePaperStem('求极限 $\\lim_{x\\to0}\\frac{\\sin 2x}{x}$', '曲线 $y=\\frac{x^2+1}{x}$ 的斜渐近线方程为')).toBe(false)
    expect(isDuplicatePaperStem('设函数 $f(x)=x^2$，求 $f\'(1)$', '当 $x\\to0$ 时，$\\sin x$ 与 $x$ 是等价无穷小')).toBe(false)
  })

  it('最终检查能返回重复题的索引，正常卷返回 null', () => {
    const stems = ['第一题：求极限', '第二题：求导数', '第一题：求极限']
    expect(findDuplicatePaperStem(stems)?.secondIndex).toBe(2)
    expect(findDuplicatePaperStem(['第一题：求极限', '第二题：求导数'])).toBeNull()
  })
})
