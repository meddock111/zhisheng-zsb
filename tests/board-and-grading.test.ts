import { describe, expect, it } from 'vitest'
import {
  constrainShapeEndpoint,
  getItemBounds,
  hitTestTopmost,
  itemsInLasso,
  pointInPolygon,
  translateItem
} from '../src/renderer/src/lib/boardGeometry'
import { emptyBoard, validateBoardDocument } from '../src/shared/board'
import { answerShapeError, formatAnswer, gradeAnswer, isPartialMultipleChoice } from '../src/shared/grading'
import type { BoardDocument, QuestionRecord, ShapeItem, StrokeItem } from '../src/shared/types'

const stroke: StrokeItem = {
  id: 's1',
  type: 'stroke',
  tool: 'pen',
  points: [
    { x: 10, y: 10, p: 1 },
    { x: 100, y: 60, p: 0.5 }
  ],
  color: '#112233',
  size: 4,
  opacity: 1
}

const shape: ShapeItem = {
  id: 's2',
  type: 'shape',
  shape: 'rect',
  x1: 200,
  y1: 200,
  x2: 260,
  y2: 250,
  color: '#b84c3c',
  size: 3
}

describe('画板数据与几何', () => {
  it('空画板通过运行时校验，非法数据被拒绝', () => {
    expect(validateBoardDocument(emptyBoard())).toBeNull()
    expect(validateBoardDocument({ ...emptyBoard(), items: [stroke, shape] })).toBeNull()
    expect(validateBoardDocument({ ...emptyBoard(), schemaVersion: 2 })).toContain('版本')
    expect(validateBoardDocument({ ...emptyBoard(), background: 'dots' })).toContain('背景')
    expect(
      validateBoardDocument({ ...emptyBoard(), items: [{ ...stroke, color: 'red; background:url(x)' }] })
    ).toContain('不合法')
    expect(
      validateBoardDocument({
        ...emptyBoard(),
        items: [{ ...stroke, points: [{ x: 1, y: 2, p: 3 }] }]
      })
    ).toContain('不合法')
    const image = {
      id: 'img',
      type: 'image',
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      src: 'javascript:alert(1)',
      kind: 'upload',
      alt: ''
    }
    expect(validateBoardDocument({ ...emptyBoard(), items: [image] })).toContain('不合法')
  })

  it('套索可选择范围内的元素，范围外仍保留', () => {
    const polygon = [
      { x: 0, y: 0 },
      { x: 130, y: 0 },
      { x: 130, y: 100 },
      { x: 0, y: 100 }
    ]
    expect(pointInPolygon({ x: 20, y: 20 }, polygon)).toBe(true)
    expect(pointInPolygon({ x: 180, y: 20 }, polygon)).toBe(false)
    expect(itemsInLasso([stroke, shape], polygon)).toEqual(['s1'])
  })

  it('套索覆盖巨型元素边角也会选择', () => {
    const polygon = [
      { x: 195, y: 195 },
      { x: 210, y: 195 },
      { x: 210, y: 210 },
      { x: 195, y: 210 }
    ]
    expect(itemsInLasso([stroke, shape], polygon)).toContain('s2')
  })

  it('平移不改变原始对象，命中测试选择最上层元素', () => {
    const moved = translateItem(shape, 10, -20)
    expect(moved.x1).toBe(210)
    expect(shape.x1).toBe(200)
    const bounds = getItemBounds(shape)
    expect(bounds.x).toBeLessThanOrEqual(194)
    expect(hitTestTopmost([shape, { ...shape, id: 'top' }], { x: 220, y: 220 })).toBe('top')
    expect(hitTestTopmost([stroke], { x: 500, y: 500 })).toBeNull()
  })

  it('Shift 约束直线到 45° 方向并约束矩形为正方形', () => {
    const line = constrainShapeEndpoint('line', 0, 0, 100, 20, true)
    expect(line.y).toBeCloseTo(0, 6)
    expect(line.x).toBeCloseTo(Math.hypot(100, 20), 6)
    expect(constrainShapeEndpoint('rect', 0, 0, 30, 10, true)).toEqual({ x: 30, y: 30 })
  })
})

describe('客观题判分', () => {
  const base: QuestionRecord = {
    id: 'q-test',
    origin: 'human',
    subject: 'math',
    subjectName: '高等数学（一）',
    chapter: '测试',
    knowledgePoint: '测试',
    type: 'single_choice',
    difficulty: 2,
    stem: '测试',
    material: null,
    options: [
      { key: 'A', text: '1' },
      { key: 'B', text: '2' }
    ],
    answer: 'A',
    answerAliases: [],
    explanationSteps: [{ title: '步骤', content: '内容' }],
    commonMistakes: ['错误'],
    errorTags: ['标签'],
    correctionAdvice: '',
    source: { type: 'original', title: '原创', url: null, locator: null, accessedAt: null },
    copyright: { status: 'original', license: '原创', attribution: null, note: '' },
    review: { status: 'approved', reviewedBy: 'test', reviewedAt: null, note: '' },
    version: 1,
    status: 'active',
    createdAt: '',
    updatedAt: ''
  }

  it('单选严格按选项字母判分', () => {
    expect(gradeAnswer(base, 'A')).toBe(true)
    expect(gradeAnswer(base, 'B')).toBe(false)
    expect(gradeAnswer(base, 'a')).toBe(false)
    expect(answerShapeError(base, 'C')).toContain('有效选项')
  })

  it('多选不计顺序且不能漏选或多选', () => {
    const multi: QuestionRecord = { ...base, type: 'multiple_choice', answer: ['A', 'B'] }
    expect(gradeAnswer(multi, ['B', 'A'])).toBe(true)
    expect(gradeAnswer(multi, ['A'])).toBe(false)
    expect(gradeAnswer(multi, ['A', 'B', 'B'])).toBe(false)
  })

  it('多选题少选判定：只选部分正确项才算少选；含错项/全选不算', () => {
    expect(isPartialMultipleChoice(['A'], ['A', 'B'])).toBe(true)
    expect(isPartialMultipleChoice(['A'], ['A', 'B', 'C'])).toBe(true)
    expect(isPartialMultipleChoice(['A', 'C'], ['A', 'B', 'C'])).toBe(true)
    expect(isPartialMultipleChoice(['A', 'B', 'C'], ['A', 'B', 'C'])).toBe(false)
    expect(isPartialMultipleChoice(['A', 'B', 'D'], ['A', 'B', 'C'])).toBe(false)
    expect(isPartialMultipleChoice([], ['A', 'B'])).toBe(false)
    expect(isPartialMultipleChoice(['A'], [])).toBe(false)
  })

  it('判断与填空支持别名和规范化', () => {
    expect(gradeAnswer({ ...base, type: 'true_false', options: [], answer: true }, true)).toBe(true)
    expect(gradeAnswer({ ...base, type: 'true_false', options: [], answer: true }, false)).toBe(false)
    const fill: QuestionRecord = {
      ...base,
      type: 'fill_blank',
      options: [],
      answer: 'x=2',
      answerAliases: ['2', 'X = 2']
    }
    expect(gradeAnswer(fill, ' 2 ')).toBe(true)
    expect(gradeAnswer(fill, 'x=3')).toBe(false)
    expect(gradeAnswer(fill, '')).toBe(false)
    expect(formatAnswer('true_false', false, [])).toBe('错误')
  })
})
