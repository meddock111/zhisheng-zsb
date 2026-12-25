export interface GreekSymbol {
  label: string
  short: string
  name: string
}

export interface MathOperatorSymbol {
  label: string
  name: string
}

export const GREEK_SYMBOLS: GreekSymbol[] = [
  { label: 'α', short: 'alpha', name: '阿尔法 alpha' },
  { label: 'β', short: 'beta', name: '贝塔 beta' },
  { label: 'γ', short: 'gamma', name: '伽马 gamma' },
  { label: 'δ', short: 'delta', name: '德尔塔 delta（常写作 derta）' },
  { label: 'Δ', short: 'Delta', name: '德尔塔 Delta' },
  { label: 'ε', short: 'epsilon', name: '艾普西隆 epsilon' },
  { label: 'θ', short: 'theta', name: '西塔 theta' },
  { label: 'λ', short: 'lambda', name: '拉姆达 lambda' },
  { label: 'μ', short: 'mu', name: '缪 mu' },
  { label: 'π', short: 'pi', name: '派 pi' },
  { label: 'ρ', short: 'rho', name: '柔 rho' },
  { label: 'σ', short: 'sigma', name: '西格玛 sigma' },
  { label: 'φ', short: 'phi', name: '斐 phi' },
  { label: 'ω', short: 'omega', name: '欧米伽 omega' },
  { label: 'Ω', short: 'Omega', name: '欧米伽 Omega' },
  { label: '∞', short: '无穷', name: '无穷大 infinity' }
]

export const MATH_OPERATOR_SYMBOLS: MathOperatorSymbol[] = [
  { label: 'ln', name: '自然对数' }, { label: 'log', name: '对数' }, { label: 'lim', name: '极限' },
  { label: 'sin', name: '正弦' }, { label: 'cos', name: '余弦' }, { label: 'tan', name: '正切' },
  { label: '√', name: '根号' }, { label: 'x²', name: 'x 的平方' }, { label: 'eˣ', name: 'e 的 x 次方' },
  { label: 'π', name: '派' }, { label: '±', name: '正负号' }, { label: '≤', name: '小于等于' },
  { label: '≥', name: '大于等于' }, { label: '≠', name: '不等于' }, { label: '≈', name: '约等于' },
  { label: '→', name: '箭头' }, { label: '⇒', name: '推出' }, { label: '∑', name: '求和' },
  { label: '∫', name: '积分' }, { label: '∈', name: '属于' }, { label: '∪', name: '并集' },
  { label: '∩', name: '交集' }, { label: '°', name: '度' }, { label: '1/2', name: '二分之一' }
]
