import katex from 'katex'

// Keep the delimiters in sync with math() in mobile/app.js.
export function checkMathTips(tips, categories) {
  const counts = Object.fromEntries(categories.map(key => [key, 0]))
  const errors = []
  let formulas = 0
  for (const tip of tips) {
    if (Object.hasOwn(counts, tip.category)) counts[tip.category]++
    else errors.push(`${tip.id} 数学章节不在九章目录内：${tip.category}`)
    for (const field of ['title', 'content', 'mnemonic', 'example', 'caution']) {
      const source = String(tip[field] ?? '')
      const location = `${tip.id}.${field}`
      const rest = source.replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g, (_, block, inline) => {
        formulas++
        const tex = block || inline
        if (/[\u0000-\u001f]|(^|[^\\a-z])(?:sqrt|log|ln|sin|cos|infty|cdot|frac)(?![a-z]{2})/.test(tex)) {
          errors.push(`${location} 请检查公式转义：${tex}`)
        }
        try {
          if (!(block || inline).trim()) throw new Error('空公式')
          katex.renderToString(block || inline, { displayMode: Boolean(block), throwOnError: true, strict: 'error' })
        } catch (error) { errors.push(`${location} 公式错误：${error.message}`) }
        return ''
      })
      if (rest.includes('$')) errors.push(`${location} 有未配对的公式分隔符`)
    }
  }
  return { counts, formulas, errors }
}
