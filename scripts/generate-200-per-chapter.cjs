/**
 * 批量补题：每个科目每个章节 +200 道独立原创题（AI 辅助起草，结构校验 + 去重）。
 *
 * 运行方式（必须用 Electron 以解密 safeStorage 里的 AI Key）：
 *   electron scripts/generate-200-per-chapter.cjs
 * 密钥临时文件 artifacts/_enc.txt 由维护脚本生成，运行后删除；本脚本不打印/不保存明文 Key。
 * 生成结果写入 data/seed/{subject}-bulk-200.json；支持中断后继续（按章节计数）。
 */
const { app, safeStorage } = require('electron')
const fs = require('fs')
const path = require('path')

const ROOT = 'C:/AAAzsb'
const MODEL = 'deepseek-v4.1-flash'
const TARGET_ADD = 200
const BATCH = 20
const CONCURRENCY = Number(process.env.QGEN_CONCURRENCY || 8)
const SUBJECTS = ['math', 'english', 'computer', 'chinese']
const SUBJECT_NAME = { math: '高等数学（一）', english: '英语', computer: '计算机', chinese: '大学语文' }

const LOG = path.join(ROOT, 'artifacts', 'qbank-200-progress.log')
const log = (line) => {
  const text = `[${new Date().toISOString()}] ${line}`
  console.log(text)
  try { fs.appendFileSync(LOG, text + '\n') } catch { /* ignore */ }
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const normStem = (s) => String(s || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase()

function loadJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return fallback }
}

function seedFile(subject) { return path.join(ROOT, 'data', 'seed', `${subject}-bulk-200.json`) }

function cleanText(v, max = 12000) { return typeof v === 'string' ? v.trim().slice(0, max) : '' }

function cleanItem(raw, subject, chapter, reading, stemSet) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  let type = String(raw.type || '').trim()
  if (!['single_choice', 'multiple_choice', 'true_false', 'fill_blank'].includes(type)) return null
  if (subject === 'math' && type === 'true_false') return null
  const stem = cleanText(raw.stem, 12000)
  if (stem.length < 8 || /母题|原题|变式判断|变式填空|上面的题|该题的正确答案/.test(stem)) return null
  const key = normStem(stem)
  if (stemSet.has(key)) return null

  const material = reading
    ? cleanText(raw.material, 12000)
    : (typeof raw.material === 'string' && raw.material.trim() ? cleanText(raw.material, 12000) : null)
  if (reading && material.length < 20) return null

  let options = []
  let answer
  let answerAliases = []
  if (type === 'single_choice' || type === 'multiple_choice') {
    if (!Array.isArray(raw.options) || raw.options.length !== 4) return null
    options = raw.options.map((o) => ({
      key: String(o && o.key || '').trim().toUpperCase(),
      text: cleanText(o && o.text, 4000)
    }))
    if (options.some((o) => !/^[A-D]$/.test(o.key) || !o.text)) return null
    if (new Set(options.map((o) => o.key)).size !== 4) return null
    if (new Set(options.map((o) => o.text)).size !== 4) return null
    if (type === 'single_choice') {
      answer = String(raw.answer || '').trim().toUpperCase()
      if (!options.some((o) => o.key === answer)) return null
    } else {
      if (!Array.isArray(raw.answer)) return null
      answer = [...new Set(raw.answer.map((x) => String(x).trim().toUpperCase()))].sort()
      if (answer.length < 2 || answer.length > options.length) return null
      if (answer.some((x) => !options.some((o) => o.key === x))) return null
    }
  } else if (type === 'true_false') {
    if (typeof raw.answer !== 'boolean') return null
    answer = raw.answer
    options = []
  } else {
    const value = raw.answer
    if (typeof value !== 'string' && typeof value !== 'number') return null
    answer = String(value).trim()
    if (!answer || answer.length > 500) return null
    options = []
    const aliases = Array.isArray(raw.answerAliases) ? raw.answerAliases : []
    answerAliases = [...new Set(aliases.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()).slice(0, 8))]
  }

  let difficulty = Number(raw.difficulty)
  if (!Number.isInteger(difficulty)) difficulty = 2
  difficulty = Math.max(1, Math.min(5, difficulty))
  if (subject === 'math' && difficulty < 2) difficulty = 2
  if (subject === 'computer' && difficulty > 2) difficulty = 2

  const rawSteps = Array.isArray(raw.explanationSteps) ? raw.explanationSteps : []
  const explanationSteps = rawSteps
    .map((s) => ({ title: cleanText(s && s.title, 120) || '解析', content: cleanText(s && s.content, 8000) }))
    .filter((s) => s.content)
    .slice(0, 4)
  if (explanationSteps.length === 0) {
    const ans = Array.isArray(answer) ? answer.join('、') : typeof answer === 'boolean' ? (answer ? '正确' : '错误') : answer
    explanationSteps.push({ title: '答案', content: `正确答案：${ans}` })
  }
  const mistakes = Array.isArray(raw.commonMistakes)
    ? raw.commonMistakes.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 1000)).slice(0, 4)
    : []
  if (mistakes.length === 0) mistakes.push('审题不仔细，忽略题干限定条件。')
  const tags = Array.isArray(raw.errorTags)
    ? raw.errorTags.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 40)).slice(0, 5)
    : []
  if (tags.length === 0) tags.push(chapter)
  const advice = cleanText(raw.correctionAdvice, 4000) || '回到教材复习该知识点，再做同类题巩固。'
  const kp = cleanText(raw.knowledgePoint, 80) || chapter

  return {
    id: '', subject, chapter, knowledgePoint: kp, type, difficulty, stem, material, options,
    answer, answerAliases, explanationSteps, commonMistakes: mistakes, errorTags: tags,
    correctionAdvice: advice, version: 1
  }
}

function parseContent(content) {
  let text = String(content || '').trim()
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  if (start >= 0 && end > start) text = text.slice(start, end + 1)
  const data = JSON.parse(text)
  if (Array.isArray(data)) return data
  if (data && Array.isArray(data.questions)) return data.questions
  throw new Error('not a JSON array')
}

function buildPrompt(subject, chapter, kps, reading, lastStems, n) {
  const isMath = subject === 'math'
  const typeRule = isMath
    ? '题型只能用 single_choice、multiple_choice、fill_blank；**绝对禁止 true_false**。'
    : '题型可用 single_choice、multiple_choice、true_false、fill_blank。'
  const diffRule = isMath
    ? '难度只用 2–5（不要出难度 1）。'
    : subject === 'computer'
      ? '难度只用 1–2（不要出难度 3–5）。'
      : '难度 1–5 混合。'
  const materialRule = reading
    ? '本章是阅读/鉴赏类：每道题都必须有一段原创简短材料放在 material（英文约 40–90 词；中文约 80–160 字；古诗文鉴赏可给原创短文言/公有领域常见短句，不要编造名篇原文或作者）；题干必须只根据该材料就能作答。'
    : 'material 一般为 null（只有题目确需材料时才给短材料）。'
  const languageRule = subject === 'english'
    ? '英语题的题干、选项、阅读材料用英文；解析和纠错可用中文。'
    : subject === 'chinese'
      ? '语文题用中文；文学常识、篇目、作者、文言词义必须准确，不确定就不要出该知识点；不编造引文。'
      : subject === 'computer'
        ? '计算机题用中文；事实必须准确，基于计算机基础、Windows 10、Office 2016、数据库与网络常识；不要编造版本号或具体命令。'
        : '数学题用中文；所有计算必须自行验算，题干简洁、答案唯一；公式用 $...$。'
  return `你是山东专升本（2027）命题老师。请为「${SUBJECT_NAME[subject]}」科目、章节「${chapter}」新出 ${n} 道**彼此独立、可单独作答**的原创客观题。
参考知识点范围（不要照抄已有题干，可以换情境/换角度）：${kps.slice(0, 12).join('；') || chapter}
已生成题干（避免重复，不要照抄）：${lastStems.slice(-4).map((s) => s.slice(0, 70)).join(' / ') || '无'}
硬性要求：
1. 不得出现“母题、原题、变式判断、变式填空、上面的题、该题的正确答案”等引用；每道题必须完整自足，不依赖其他题。
2. ${typeRule}
3. 单选：A-D 四个选项、仅 1 个正确，answer 为选项字母；多选：A-D 四个选项、2-4 个正确，answer 为升序字母数组；判断：options=[]、answer=true/false；填空：options=[]、answer 为简洁且唯一的字符串（一般不含单位，答案长度<=30字）。
4. ${diffRule}
5. ${materialRule}
6. ${languageRule}
7. 题目要具体、无歧义、不考争议内容；不要出主观题、论述题、作文题；不要把同一道题换个数字重复出。
只输出严格合法的 JSON 数组，不要 Markdown 代码围栏、不要解释。恰好输出 ${n} 项。每项字段：
knowledgePoint(字符串), type, difficulty(1-5整数), stem, material(null或字符串), options([{key,text}]或[]), answer, answerAliases(数组), explanationSteps([{title,content}]，1-2步简短解析), commonMistakes([1条]), errorTags([1-3项]), correctionAdvice(字符串)。`
}

async function callApi(key, cfg, prompt) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 180000)
  try {
    const res = await fetch(cfg.baseUrl.replace(/\/$/, '') + '/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 10000,
        temperature: 0.55,
        enable_thinking: false
      }),
      signal: controller.signal
    })
    const body = await res.text()
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${body.slice(0, 240)}`)
    const json = JSON.parse(body)
    const content = String(json.choices?.[0]?.message?.content || '')
    if (!content.trim()) throw new Error('empty content; finish=' + String(json.choices?.[0]?.finish_reason))
    return parseContent(content)
  } finally {
    clearTimeout(timer)
  }
}

app.setPath('userData', 'C:/Users/q0531/AppData/Roaming/知升专升本')
let exiting = false
function finish(code) {
  if (exiting) return
  exiting = true
  app.exit(code)
}

app.whenReady().then(async () => {
  try {
    const enc = loadJson(path.join(ROOT, 'artifacts', '_enc.txt'), null)
    if (!enc || !enc.key) throw new Error('missing artifacts/_enc.txt')
    const key = safeStorage.decryptString(Buffer.from(enc.key, 'base64'))
    const cfg = { baseUrl: enc.baseUrl, model: MODEL }
    const bank = loadJson(path.join(ROOT, 'data', 'question-bank.json'), { questions: [] }).questions
    const chapters = []
    const kpMap = {}
    for (const subject of SUBJECTS) {
      const by = new Map()
      for (const q of bank) {
        if (q.subject !== subject) continue
        if (!by.has(q.chapter)) by.set(q.chapter, { count: 0, kps: [] })
        const e = by.get(q.chapter)
        e.count += 1
        if (q.knowledgePoint && !e.kps.includes(q.knowledgePoint)) e.kps.push(q.knowledgePoint)
      }
      let entries = [...by.entries()]
      if (subject === 'math') {
        const order = ['函数', '极限', '连续', '导数与微分', '积分学', '常微分方程', '空间解析几何与向量代数', '多元函数微积分', '无穷级数']
        entries.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
      }
      for (const [chapter, info] of entries) {
        chapters.push({ subject, chapter, kps: info.kps })
        kpMap[`${subject}|${chapter}`] = info
      }
    }

    const rowsBySubject = {}
    const stemSet = new Set()
    for (const subject of SUBJECTS) {
      rowsBySubject[subject] = loadJson(seedFile(subject), [])
      if (!Array.isArray(rowsBySubject[subject])) rowsBySubject[subject] = []
    }
    for (const q of bank) if (q.stem) stemSet.add(normStem(q.stem))
    for (const subject of SUBJECTS) for (const q of rowsBySubject[subject]) if (q.stem) stemSet.add(normStem(q.stem))
    const nextId = {}
    for (const subject of SUBJECTS) {
      let max = 0
      for (const q of rowsBySubject[subject]) {
        const m = /-(\d+)$/.exec(q.id || '')
        if (m) max = Math.max(max, Number(m[1]))
      }
      nextId[subject] = max + 1
    }
    const countFor = (subject, chapter) => rowsBySubject[subject].filter((q) => q.chapter === chapter).length
    const totalRemaining = () => chapters.reduce((sum, c) => sum + Math.max(0, TARGET_ADD - countFor(c.subject, c.chapter)), 0)
    const readingChapters = new Set(['阅读理解', '现代文阅读', '文言文阅读', '古诗文鉴赏'])
    const inFlight = new Set()
    let completedBatches = 0
    log(`start target=+${TARGET_ADD}/chapter chapters=${chapters.length} model=${MODEL} concurrency=${CONCURRENCY} remaining=${totalRemaining()}`)

    const writeSubject = (subject) => {
      const tmp = seedFile(subject) + '.tmp'
      fs.writeFileSync(tmp, JSON.stringify(rowsBySubject[subject], null, 2) + '\n', 'utf8')
      fs.renameSync(tmp, seedFile(subject))
    }

    async function generateOne(c) {
      const subject = c.subject
      const chapter = c.chapter
      const keyId = subject + '|' + chapter
      const have = countFor(subject, chapter)
      const need = TARGET_ADD - have
      const n = Math.min(BATCH, need)
      const reading = readingChapters.has(chapter)
      const lastStems = rowsBySubject[subject].filter((q) => q.chapter === chapter).slice(-6).map((q) => q.stem)
      const prompt = buildPrompt(subject, chapter, c.kps, reading, lastStems, n)
      const raw = await callApi(key, cfg, prompt)
      let accepted = 0
      for (const item of raw) {
        if (accepted >= need) break
        const cleaned = cleanItem(item, subject, chapter, reading, stemSet)
        if (!cleaned) continue
        const keyStem = normStem(cleaned.stem)
        if (stemSet.has(keyStem)) continue
        stemSet.add(keyStem)
        cleaned.id = `${subject}-add-${String(nextId[subject]++).padStart(4, '0')}`
        rowsBySubject[subject].push(cleaned)
        accepted += 1
      }
      if (accepted === 0) throw new Error('no valid items in batch')
      writeSubject(subject)
      completedBatches += 1
      log(`[${completedBatches}] ${subject}/${chapter} +${accepted} => ${have + accepted}/${TARGET_ADD}; remaining=${totalRemaining()}`)
    }

    async function worker(workerId) {
      let attempts = 0
      while (true) {
        if (totalRemaining() <= 0) return
        const c = chapters.find((x) => !inFlight.has(x.subject + '|' + x.chapter) && countFor(x.subject, x.chapter) < TARGET_ADD)
        if (!c) { await sleep(700); continue }
        const id = c.subject + '|' + c.chapter
        inFlight.add(id)
        try {
          await generateOne(c)
          attempts = 0
        } catch (e) {
          attempts += 1
          log(`ERROR worker${workerId} ${id}: ${String(e).slice(0, 350)}`)
          await sleep(Math.min(20000, 2000 + attempts * 1500))
        } finally {
          inFlight.delete(id)
        }
      }
    }

    const workers = Array.from({ length: CONCURRENCY }, (_, i) => worker(i + 1))
    await Promise.all(workers)
    for (const subject of SUBJECTS) writeSubject(subject)
    const summary = Object.fromEntries(SUBJECTS.map((s) => [s, chapters.filter((c) => c.subject === s).reduce((n, c) => n + countFor(s, c.chapter), 0)]))
    log(`DONE ${JSON.stringify(summary)}`)
    finish(0)
  } catch (e) {
    log('FATAL ' + String(e && e.stack || e).slice(0, 1000))
    finish(1)
  }
})
