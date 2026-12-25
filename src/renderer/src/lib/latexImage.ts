import katex from 'katex'
import { toPng } from 'html-to-image'

export interface RenderedLatex {
  dataUrl: string
  width: number
  height: number
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('公式图片渲染结果无法载入'))
    image.src = src
  })
}

export async function renderLatexToPng(latex: string, color = '#1f2b2a'): Promise<RenderedLatex> {
  const expression = latex.trim().replace(/^\$\$?|\$\$?$/g, '').trim()
  if (!expression) throw new Error('请输入 LaTeX 公式')
  if (expression.length > 1500) throw new Error('公式过长，请分为多个公式插入')
  const html = katex.renderToString(expression, {
    displayMode: true,
    throwOnError: true,
    strict: 'ignore',
    trust: false,
    output: 'html'
  })
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = [
    'position:fixed',
    'left:-100000px',
    'top:0',
    'display:inline-block',
    'padding:16px 20px',
    'background:transparent',
    `color:${color}`,
    'font-size:32px',
    'line-height:1.2',
    'pointer-events:none'
  ].join(';')
  host.innerHTML = html
  document.body.appendChild(host)
  try {
    if (document.fonts?.ready) await document.fonts.ready
    const dataUrl = await toPng(host as HTMLElement, {
      pixelRatio: 2,
      backgroundColor: 'transparent',
      cacheBust: false,
      waitForFonts: true,
      timeout: 25000
    })
    const image = await loadImageElement(dataUrl)
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('公式图片为空')
    return { dataUrl, width: image.naturalWidth, height: image.naturalHeight }
  } finally {
    host.remove()
  }
}
