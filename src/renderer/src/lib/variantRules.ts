import type { QuestionRecord } from '@shared/types'

export interface RuleVariant {
  id: string
  chapter: string
  knowledgePoint: string
  stem: string
  options: Array<{ key: string; text: string }>
  answer: string
  explanationSteps: string[]
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1))
    ;[copy[index], copy[swap]] = [copy[swap], copy[index]]
  }
  return copy
}

function choice(stem: string, correct: string, distractors: string[], explanation: string[], chapter: string, knowledgePoint: string, index: number): RuleVariant {
  const unique = [...new Set(distractors.map(String).filter((value) => value !== correct))]
  let cursor = 1
  while (unique.length < 3) unique.push(String(Number(correct) + cursor++ || cursor))
  const values = shuffle([correct, ...unique.slice(0, 3)])
  const keys = ['A', 'B', 'C', 'D']
  const options = values.map((text, optionIndex) => ({ key: keys[optionIndex], text }))
  return {
    id: `rule-variant-${Date.now()}-${index}`,
    chapter,
    knowledgePoint,
    stem,
    options,
    answer: keys[values.indexOf(correct)],
    explanationSteps: explanation
  }
}

export function buildRuleVariants(question: QuestionRecord): RuleVariant[] {
  if (question.subject !== 'math') return []
  const chapter = question.chapter
  const variants: RuleVariant[] = []
  for (let index = 0; index < 3; index += 1) {
    if (chapter === '函数、极限与连续') {
      const a = randInt(1, 5) * 2
      const correct = String((a * a) / 2)
      variants.push(
        choice(
          `计算极限 $\\displaystyle\\lim_{x\\to0}\\frac{1-\\cos ${a}x}{x^2}$ 的值为（　）。`,
          correct,
          [String(a * a), String(a), String(2 * a * a)],
          [
            `使用等价无穷小：$1-\\cos u\\sim\\frac{u^2}{2}$，所以 $1-\\cos ${a}x\\sim\\frac{${a}a^2x^2}{2}=\\frac{${a * a}x^2}{2}$。`,
            `原式 $=\\frac{${a * a}x^2/2}{x^2}=\\frac{${a * a}}{2}=${correct}$。注意分子是 $1-\\cos ${a}x$ 时，系数 ${a} 也要平方。`
          ],
          chapter,
          '等价无穷小：1-cos u ~ u²/2',
          index
        )
      )
    } else if (chapter === '导数与微分') {
      const a = randInt(1, 5)
      const b = randInt(1, 5)
      const c = randInt(1, 9)
      const correct = String(3 + 2 * a + b)
      variants.push(
        choice(
          `设 $f(x)=x^3+${a}x^2+${b}x+${c}$，则 $f'(1)=$（　）。`,
          correct,
          [String(3 + a + b), String(2 * a + b), String(1 + a + b)],
          [
            `逐项求导：$f'(x)=3x^2+${2 * a}x+${b}$。`,
            `代入 $x=1$：$f'(1)=3+${2 * a}+${b}=${correct}$；常数项 ${c} 的导数为 0。`
          ],
          chapter,
          '幂函数求导与导数值',
          index
        )
      )
    } else if (chapter === '积分学') {
      const a = randInt(2, 6)
      const b = randInt(1, 7)
      const correct = String(a * a + a * b)
      variants.push(
        choice(
          `计算定积分 $\\displaystyle\\int_0^{${a}}(2x+${b})\\,dx$ 的值为（　）。`,
          correct,
          [String(a * a), String(a + a * b), String(2 * a + b)],
          [
            `先求原函数：$x^2+${b}x$。`,
            `代入上下限：$(${a}^2+${b}\\cdot${a})-0=${a * a}+${a * b}=${correct}$。注意定积分的结果是一个数，不是函数。`
          ],
          chapter,
          '定积分基本计算',
          index
        )
      )
    } else if (chapter.includes('向量') || chapter.includes('空间解析几何')) {
      const ax = randInt(1, 5)
      const ay = randInt(1, 5)
      const az = randInt(1, 5)
      const bx = randInt(1, 4)
      const by = randInt(1, 4)
      const bz = randInt(1, 4)
      const correct = String(ax * bx + ay * by + az * bz)
      variants.push(
        choice(
          `已知 $\\vec a=(${ax},${ay},${az})$，$\\vec b=(${bx},${by},${bz})$，则 $\\vec a\\cdot\\vec b=$（　）。`,
          correct,
          [String(ax * bx + ay * by + az * bz + 2), String(ax * bx * ay * by + az * bz), String(ax + ay + az + bx + by + bz)],
          [
            `数量积用坐标公式：$\\vec a\\cdot\\vec b=${ax}\\times${bx}+${ay}\\times${by}+${az}\\times${bz}$。`,
            `逐项计算：$=${correct}$。数量积的结果是实数，不是向量。`
          ],
          chapter,
          '向量数量积的坐标运算',
          index
        )
      )
    } else if (chapter === '多元函数微积分') {
      const a = randInt(1, 5)
      const b = randInt(1, 5)
      const correct = String(a + 3 * b)
      variants.push(
        choice(
          `设 $z=${a}x^2y+${b}y^3$，则 $\\left.\\dfrac{\\partial z}{\\partial y}\\right|_{(1,1)}=$（　）。`,
          correct,
          [String(2 * a + 3 * b), String(a + b), String(a + 3 * b + 1)],
          [
            `对 $y$ 求偏导时把 $x$ 当常数：$\\dfrac{\\partial z}{\\partial y}=${a}x^2+${3 * b}y^2$。`,
            `代入 $(1,1)$：$=${a}+${3 * b}=${correct}$。注意 $${a}x^2y$ 对 $y$ 的导数是 ${a}x^2，不是 ${a}xy。`
          ],
          chapter,
          '偏导数计算',
          index
        )
      )
    } else if (chapter === '无穷级数') {
      const a = randInt(1, 6)
      const correct = String(2 * a)
      variants.push(
        choice(
          `幂级数 $\\displaystyle\\sum_{n=0}^{\\infty}\\frac{${a}}{2^n}$ 的和为（　）。`,
          correct,
          [String(a), String(3 * a), String(4 * a)],
          [
            `这是首项为 ${a}、公比为 $\\frac12$ 的等比级数，$|q|<1$ 所以收敛。`,
            `和 $S=\\frac{a_0}{1-q}=\\frac{${a}}{1-\\frac12}=${2 * a}$。不要漏掉 $n=0$ 的首项。`
          ],
          chapter,
          '几何级数的和',
          index
        )
      )
    } else if (chapter === '常微分方程') {
      const a = randInt(1, 4) * 2
      const b = randInt(0, 6)
      const correct = String(2 * a + b)
      variants.push(
        choice(
          `微分方程 $y'=${a}x$ 满足 $y(0)=${b}$，则 $y(2)=$（　）。`,
          correct,
          [String(a + b), String(4 * a + b), String(a * a / 2 + b)],
          [
            `分离变量积分：$y=\\int ${a}x\\,dx=\\frac{${a}}{2}x^2+C$。`,
            `由 $y(0)=${b}$ 得 $C=${b}$，所以 $y(2)=${a / 2}\\times4+${b}=${2 * a}+${b}=${correct}$。`
          ],
          chapter,
          '可分离变量微分方程',
          index
        )
      )
    }
  }
  return variants
}
