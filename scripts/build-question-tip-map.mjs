#!/usr/bin/env node
/**
 * 为每道题匹配一条“小技巧”卡（同科目范围，优先本章；只有在题干/知识点/标题出现足够具体的词时才挂卡）。
 * 输出 data/question-tip-map.json + artifacts/question-tip-map-report.json。
 * 没有强匹配的题不硬塞无关技巧，客户端会只显示每道题自带的 correctionAdvice 做题提醒。
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const questions = JSON.parse(readFileSync(resolve(ROOT, 'data/question-bank.json'), 'utf8')).questions
const tips = JSON.parse(readFileSync(resolve(ROOT, 'data/study-tips.json'), 'utf8'))
const norm = (s) => String(s || '').toLowerCase()
  .replace(/\\(sin|cos|tan|arcsin|arccos|arctan|ln|log|exp|lim|sim|to|infty|cdot|times|div|alpha|beta|theta|pi|int|sum|prod|sqrt|left|right|quad|qquad|text|mathrm|mathbf|frac|dfrac)/g, (m) => m.slice(1))
  .replace(/\\[a-zA-Z]+/g, '')
  .replace(/[\s$\\{}^_~`'"“”‘’·•:：,，。；;.!！?？()（）\[\]【】<>《》<>=+\-*/|]/g, '')
  .trim()
const STOP = new Set('will would shall should can could may might must do does did done have has had having be is are was were been being am to of and or but so that this these those it its they them their there here not no yes if when while because although though each every either neither both all any some more most less least than as for by with at in on from into over under up down out off again further then once only just also too very much many few other same such own'.split(' '))
const subjTips = {}
for (const t of tips) (subjTips[t.subject] ??= []).push(t)
const df = {}
for (const subject in subjTips) {
  const d = {}
  for (const t of subjTips[subject]) for (const kw of new Set(t.keywords.map(norm))) d[kw] = (d[kw] || 0) + 1
  df[subject] = d
}
const qText = (q) => ({
  kp: norm(q.knowledgePoint), stem: norm(q.stem), mat: norm(q.material || ''),
  tags: norm((q.errorTags || []).join(' ')),
  expl: norm([...(q.explanationSteps || []).map((s) => s.title + ' ' + s.content), ...(q.commonMistakes || []), q.correctionAdvice || ''].join(' '))
})
const bigrams = (s) => { const a = []; for (let i = 0; i < s.length - 1; i += 1) a.push(s.slice(i, i + 2)); return new Set(a) }

function score(q, t, subject) {
  const x = qText(q)
  const N = (subjTips[subject] || []).length
  const tn = norm(t.title), nk = norm(t.keywords.join(' '))
  const chunks = String(q.knowledgePoint || '').split(/[与和及、，,：:；;\/（）()\s+的]/).map(norm).filter((c) => c.length >= 2)
  let s = 0
  let strong = false
  let hitInQuestion = false
  const hits = []
  const sources = []
  for (const kw of t.keywords || []) {
    const n = norm(kw)
    if (!n || n.length < 2) continue
    const weight = 1 + Math.log(1 + N / (1 + (df[subject]?.[n] || 0)))
    let h = 0
    if (x.kp.includes(n)) { h += (26 + n.length * 10) * weight; hitInQuestion = true; if (n.length >= 3 || tn.includes(n)) strong = true }
    else if (x.stem.includes(n) && !STOP.has(n) && n.length >= 3) { h += (15 + n.length * 3) * weight; hitInQuestion = true; if (n.length >= 3 || tn.includes(n)) strong = true }
    else if (x.mat.includes(n) && n.length >= 3) { h += (8 + n.length * 1.2) * weight; hitInQuestion = true; if (n.length >= 3 || tn.includes(n)) strong = true }
    if (x.tags.includes(n)) h += (14 + n.length * 2.5) * weight
    if (x.expl.includes(n)) h += (12 + n.length * 3) * weight
    if (h > 0) { s += h; hits.push(kw); sources.push(n) }
  }
  if (tn.length >= 4 && (x.kp.includes(tn) || x.stem.includes(tn))) { s += 60; strong = true; hitInQuestion = true }
  for (const c of chunks) {
    if (c.length >= 2 && (nk.includes(c) || tn.includes(c))) {
      s += 20
      if (c.length >= 3) strong = true
      hitInQuestion = true
    }
  }
  const kb = bigrams(x.kp), tb = bigrams(tn + ' ' + nk)
  let overlap = 0
  for (const b of kb) if (tb.has(b)) overlap += 1
  s += Math.min(140, overlap * 11)
  const legacyChapter = { '函数': '函数、极限与连续', '极限': '函数、极限与连续', '连续': '函数、极限与连续' }[q.chapter]
  if (t.chapter === q.chapter || (legacyChapter && t.chapter === legacyChapter)) s += 120
  return { s, strong, hitInQuestion, hits }
}

const tipsById = new Map(tips.map((t) => [t.id, t]))
// 用户三张图整理出的新技巧卡，按知识点强制挂到对应题型的“小技巧”里。
const KNOWLEDGE_POINT_TIP_OVERRIDE = {
  '等价无穷小代换（指数对数型）': 'tip-math-291',
  '等价无穷小的识别（多选）': 'tip-math-291',
  '无穷小阶的比较': 'tip-math-291',
  '重要极限（幂指型）': 'tip-math-292',
  '第二个重要极限与幂指函数极限': 'tip-math-292',
  '连续性与待定常数': 'tip-math-293',
  '极限与连续的真假判断': 'tip-math-293'
}
const CHAPTER_FORMULA_TIPS = {
  '函数、极限与连续': 'tip-math-294',
  '函数': 'tip-math-294',
  '极限': 'tip-math-294',
  '连续': 'tip-math-294',
  '导数与微分': 'tip-math-295',
  '积分学': 'tip-math-296',
  '常微分方程': 'tip-math-297',
  '空间解析几何与向量代数': 'tip-math-298',
  '多元函数微积分': 'tip-math-299',
  '无穷级数': 'tip-math-300'
}
const formulaTips = {}
for (const [chapter, tipId] of Object.entries(CHAPTER_FORMULA_TIPS)) {
  if (tipsById.has(tipId)) formulaTips[`math|${chapter}`] = tipId
}
const formulaTipIds = new Set(Object.values(CHAPTER_FORMULA_TIPS))
const by = {}
for (const q of questions) (by[q.subject + '|' + q.chapter] ??= []).push(q)
const map = {}
const details = []
const chapterStats = {}
let lowCount = 0
for (const [key, arr] of Object.entries(by)) {
  const subject = key.split('|')[0]
  let matched = 0
  for (const q of arr) {
    // 公式速查长卡另行按章节附加，不参与“本题最相关单条技巧”的竞争，避免抢走更具体的技巧卡。
    const ranked = tips.filter((t) => t.subject === subject && !formulaTipIds.has(t.id)).map((t) => ({ t, ...score(q, t, subject) })).sort((a, b) => b.s - a.s)
    const top = ranked[0]
    const second = ranked[1]
    const forcedTipId = KNOWLEDGE_POINT_TIP_OVERRIDE[q.knowledgePoint]
    if (forcedTipId && tipsById.has(forcedTipId)) {
      map[q.id] = forcedTipId
      matched += 1
      details.push({ questionId: q.id, subject: q.subject, chapter: q.chapter, knowledgePoint: q.knowledgePoint, tipId: forcedTipId, tipTitle: tipsById.get(forcedTipId).title, forced: true })
      continue
    }
    if (top && top.strong && top.s >= 150 && top.hitInQuestion) {
      map[q.id] = top.t.id
      matched += 1
      details.push({ questionId: q.id, subject: q.subject, chapter: q.chapter, knowledgePoint: q.knowledgePoint, tipId: top.t.id, tipTitle: top.t.title, score: Math.round(top.s), margin: Math.round(top.s - (second?.s || 0)), hits: top.hits.slice(0, 6) })
    } else {
      lowCount += 1
      details.push({ questionId: q.id, subject: q.subject, chapter: q.chapter, knowledgePoint: q.knowledgePoint, tipId: null, top: top ? { tipId: top.t.id, title: top.t.title, score: Math.round(top.s), strong: top.strong, hits: top.hits.slice(0, 4) } : null })
    }
  }
  chapterStats[key] = { questions: arr.length, matched, fallback: arr.length - matched }
  console.log(key, 'matched', matched, '/', arr.length)
}
const out = {
  schemaVersion: 1,
  generatedAt: '2026-12-25',
  source: 'data/question-bank.json + data/study-tips.json',
  method: '同科目范围评分（知识点/题干/标题长词优先，同章加权；无强匹配不挂卡）；用户三张图整理的新技巧卡按知识点优先挂到对应题；没有匹配的题只显示每道题自带的 correctionAdvice 做题提醒',
  questionCount: questions.length,
  matchedCount: Object.keys(map).length,
  fallbackCount: lowCount,
  tips: map,
  formulaTips
}
mkdirSync(resolve(ROOT, 'artifacts'), { recursive: true })
writeFileSync(resolve(ROOT, 'data', 'question-tip-map.json'), JSON.stringify(out, null, 2) + '\n', 'utf8')
const report = { generatedAt: out.generatedAt, questionCount: questions.length, matchedCount: out.matchedCount, fallbackCount: lowCount, chapterStats, matches: details }
writeFileSync(resolve(ROOT, 'artifacts', 'question-tip-map-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8')
console.log(JSON.stringify({ matched: out.matchedCount, fallback: lowCount, total: questions.length }))
