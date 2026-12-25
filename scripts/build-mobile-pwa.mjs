#!/usr/bin/env node
/** 把最新题库、技巧库、KaTeX 与图标复制进 mobile/，并生成可直接部署的 zip。 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve, relative, sep, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zipSync } from 'fflate'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const MOBILE = join(ROOT, 'mobile')
mkdirSync(join(MOBILE, 'data'), { recursive: true })
mkdirSync(join(MOBILE, 'vendor'), { recursive: true })
mkdirSync(join(MOBILE, 'icons'), { recursive: true })
cpSync(join(ROOT, 'node_modules/fflate/LICENSE'), join(MOBILE, 'vendor/fflate-LICENSE.txt'))
cpSync(join(ROOT, 'node_modules/fflate/esm/browser.js'), join(MOBILE, 'vendor/fflate.js'))
cpSync(join(ROOT, 'data', 'question-bank.json'), join(MOBILE, 'data', 'question-bank.json'))
cpSync(join(ROOT, 'data', 'study-tips.json'), join(MOBILE, 'data', 'study-tips.json'))
cpSync(join(ROOT, 'data', 'question-tip-map.json'), join(MOBILE, 'data', 'question-tip-map.json'))
cpSync(join(ROOT, 'data', 'study-tip-chapters.json'), join(MOBILE, 'data', 'study-tip-chapters.json'))
cpSync(join(ROOT, 'data', 'bilibili-courses.json'), join(MOBILE, 'data', 'bilibili-courses.json'))
cpSync(join(ROOT, 'data', 'english-vocabulary.json'), join(MOBILE, 'data', 'english-vocabulary.json'))
cpSync(join(ROOT, 'data', 'ai-paper-blueprints.json'), join(MOBILE, 'data', 'ai-paper-blueprints.json'))
cpSync(join(ROOT, 'data', 'real-exam-sources.json'), join(MOBILE, 'data', 'real-exam-sources.json'))
cpSync(join(ROOT, 'data', 'transcribed-real-papers.json'), join(MOBILE, 'data', 'transcribed-real-papers.json'))
rmSync(join(MOBILE, 'data', 'real-exam-pdfs'), { recursive: true, force: true })
cpSync(join(ROOT, 'data', 'real-exam-pdfs'), join(MOBILE, 'data', 'real-exam-pdfs'), { recursive: true })
const pdfjsBuild = join(ROOT, 'artifacts', 'pdfjs-dist', 'package', 'build')
if (existsSync(join(pdfjsBuild, 'pdf.min.mjs')) && existsSync(join(pdfjsBuild, 'pdf.worker.min.mjs'))) {
  cpSync(join(pdfjsBuild, 'pdf.min.mjs'), join(MOBILE, 'vendor', 'pdf.min.js'))
  cpSync(join(pdfjsBuild, 'pdf.worker.min.mjs'), join(MOBILE, 'vendor', 'pdf.worker.min.js'))
} else if (existsSync(join(MOBILE, 'vendor', 'pdf.min.js')) && existsSync(join(MOBILE, 'vendor', 'pdf.worker.min.js'))) {
  // GitHub 源码快照不包含 artifacts/pdfjs-dist；仓库已提交 mobile/vendor 的构建产物，直接复用。
  console.log('未找到 artifacts/pdfjs-dist，复用 mobile/vendor 中已提交的 PDF.js 文件')
} else {
  throw new Error('缺少 PDF.js：请把 pdfjs-dist 的 build/pdf.min.mjs 与 pdf.worker.min.mjs 放入 artifacts/pdfjs-dist/package/build 或 mobile/vendor/')
}
cpSync(join(ROOT, 'node_modules', 'katex', 'dist', 'katex.min.js'), join(MOBILE, 'vendor', 'katex.min.js'))
cpSync(join(ROOT, 'node_modules', 'jspdf', 'dist', 'jspdf.umd.min.js'), join(MOBILE, 'vendor', 'jspdf.umd.min.js'))
cpSync(join(ROOT, 'node_modules', 'jspdf', 'LICENSE'), join(MOBILE, 'vendor', 'jspdf-LICENSE.txt'))
cpSync(join(ROOT, 'node_modules', 'html-to-image', 'dist', 'html-to-image.js'), join(MOBILE, 'vendor', 'html-to-image.js'))
cpSync(join(ROOT, 'node_modules', 'html-to-image', 'LICENSE'), join(MOBILE, 'vendor', 'html-to-image-LICENSE.txt'))
cpSync(join(ROOT, 'node_modules', 'katex', 'dist', 'katex.min.css'), join(MOBILE, 'vendor', 'katex.min.css'))
cpSync(join(ROOT, 'node_modules', 'katex', 'dist', 'fonts'), join(MOBILE, 'vendor', 'fonts'), { recursive: true })
cpSync(join(ROOT, 'build', 'icon.png'), join(MOBILE, 'icons', 'icon-512.png'))

function walk(dir) {
  const entries = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) entries.push(...walk(full))
    else entries.push(full)
  }
  return entries
}

const archive = {}
for (const file of walk(MOBILE)) {
  if (file.endsWith('.zip')) continue
  archive[relative(MOBILE, file).split(sep).join('/')] = new Uint8Array(readFileSync(file))
}
const zip = zipSync(archive, { level: 6 })
const target = join(ROOT, 'release', 'ZhiSheng-Mobile-PWA-2.0.0.zip')
mkdirSync(dirname(target), { recursive: true })
writeFileSync(target, zip)
console.log(`已生成手机 PWA：${target}（${(zip.length / 1024 / 1024).toFixed(2)} MiB，${Object.keys(archive).length} 个文件）`)
