#!/usr/bin/env node
/**
 * 生成并校验 data/seed/english-bulk-b.json（英语原创题 english-266 … english-505）。
 *
 * 约束：
 * - 只写 data/seed/english-bulk-b.json 与 artifacts/english-bulk-b-report.json；
 * - 不写 data/question-bank.json，不修改现有种子、src、tests 或文档；
 * - Ajv 校验前仅在内存中按 scripts/build-qbank.mjs 的规则补齐 version/source/copyright/review。
 *
 * 数据约定（为压缩脚本篇幅使用短键，输出仍为完整的 15 字段）：
 *   ch: 0 词汇与语法 / 1 语法进阶 / 2 写作基础
 *   t : s 单选 / m 多选 / f 填空
 *   k : knowledgePoint, d: difficulty, q: stem, o: 选项文本（打乱后输出 A–D）
 *   a : 单选为正确选项原下标；多选为原下标数组；填空为答案字符串
 *   e : 解析段落数组（至少 2 条；字符串或以 [标题, 内容] 表示）
 *   m : commonMistakes, g: errorTags, c: correctionAdvice
 *   al: 可选的 answerAliases
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SEED_DIR = resolve(ROOT, 'data', 'seed')
const OUT_PATH = resolve(SEED_DIR, 'english-bulk-b.json')
const REPORT_PATH = resolve(ROOT, 'artifacts', 'english-bulk-b-report.json')
const SCHEMA_PATH = resolve(ROOT, 'schemas', 'question.schema.json')
const EXISTING_PATH = resolve(SEED_DIR, 'english.json')

const FIRST_ID = 266
const EXPECTED_COUNT = 240
const CHAPTERS = ['词汇与语法', '语法进阶', '写作基础']
const EXPECTED_CHAPTER_COUNTS = [100, 90, 50]
const TYPE_MAP = { s: 'single_choice', m: 'multiple_choice', f: 'fill_blank' }
const LETTERS = ['A', 'B', 'C', 'D']
const FIELD_ORDER = [
  'id', 'subject', 'chapter', 'knowledgePoint', 'type', 'difficulty', 'stem', 'material',
  'options', 'answer', 'answerAliases', 'explanationSteps', 'commonMistakes', 'errorTags',
  'correctionAdvice'
]
const ALLOWED_TYPES = ['single_choice', 'multiple_choice', 'fill_blank']

// ---------------------------------------------------------------------------
// 题目数据。每组为一个数组，最后由 rawItems 依次拼接。
// ---------------------------------------------------------------------------

// 一、词汇与语法：时态（前 21 题中的 20 题；另 1 题在选择题组）
const vocabA1 = [
  {
    ch: 0, k: '一般过去时与现在完成时：明确过去时间状语', t: 's', d: 1,
    q: 'I ______ my report yesterday, so I can hand it in now.',
    o: ['finished', 'have finished', 'finish', 'had finished'], a: 0,
    e: [
      'yesterday 是明确的过去时间状语，叙述昨天已经完成的动作要用一般过去时 finished。现在完成时不能与 yesterday、last week 这类明确的过去时间状语连用。',
      'have finished 与 yesterday 冲突；finish 是一般现在时；had finished 表示“过去的过去”，句中缺少相应的过去参照点。句意为“我昨天完成了报告，所以现在可以交了”。'
    ],
    m: [
      '看到 now 就误选现在完成时 have finished，忽略 yesterday 已经把动作限定在过去。',
      '把 had finished 当作“已经完成”的万能形式，忽视它需要另一个过去时间作参照。'
    ],
    g: ['一般过去时', '现在完成时', '时间状语'],
    c: '遇到 yesterday、last week、in 2020 等明确过去时间，先锁定一般过去时；判断完成时之前先确认句中是否有 since、for、so far 等完成时标志。'
  },
  {
    ch: 0, k: '过去进行时：while 引导的背景动作', t: 'f', d: 2,
    q: '用括号中所给动词的适当形式填空（每空两词）：While I ______ (have) dinner, the power suddenly went off.',
    a: 'was having',
    e: [
      'while 表示“在……期间”，强调过去某个时刻正在进行的背景动作；主语 I 为第一人称单数，be 动词用 was，have 的现在分词为 having。',
      'went off 是一般过去时，表示突然打断背景动作的短动作。整句意为“我正吃晚饭时，突然停电了”，因此用过去进行时 was having。'
    ],
    m: [
      '忽略 while 对持续背景动作的提示，只填 had 或 have。',
      '把 have 的现在分词错拼成 haveing，或忘记与主语 I 搭配的 be 动词用 was。'
    ],
    g: ['过去进行时', 'while', '动词形式'],
    c: '先圈出 while 和突然发生的 went off，判断空格是“被打断的持续动作”；再按主语人称写 was/were + 动词-ing。'
  },
  {
    ch: 0, k: '将来完成时：by the end of + 将来时间', t: 's', d: 2,
    q: 'By the end of next month, the volunteers ______ the new reading room.',
    o: ['will have painted', 'have painted', 'will paint', 'painted'], a: 0,
    e: [
      'by the end of next month 表示“到下个月底为止”，强调在将来某个时间点之前已经完成的动作，用将来完成时 will have + 过去分词。',
      'paint 的过去分词是 painted；主语 the volunteers 与 paint 是主动关系，不需要被动语态。句意为“到下个月底，志愿者们将已粉刷完新阅览室”。'
    ],
    m: [
      '看到 next month 就只用一般将来时 will paint，忽略 by the end of 所强调的“截止时间前完成”。',
      '误把 by the end of 当成一般现在时的标志，或漏掉 have 写成 will painted。'
    ],
    g: ['将来完成时', 'by the end of', '时间状语'],
    c: '把 by + 将来时间点看作“将来完成时信号”：will have + 过去分词；再检查主语与动词的主被动关系。'
  },
  {
    ch: 0, k: '现在完成进行时：for 引导的持续动作', t: 's', d: 2,
    q: 'The students ______ for the coming English contest for three weeks.',
    o: ['have been preparing', 'prepared', 'prepare', 'had prepared'], a: 0,
    e: [
      'for three weeks 表示持续三周，且动作从过去开始一直延续到现在，强调持续过程，用现在完成进行时 have/has been doing。主语 The students 为复数，用 have been。',
      'prepared 只陈述过去，prepare 是一般现在时，had prepared 需要过去参照点；本句没有过去时间，故用 have been preparing。'
    ],
    m: [
      '看到 for three weeks 就选一般过去时 prepared，忽略动作仍可能持续到现在。',
      '写成 have been prepare 或 has been preparing，漏掉 -ing 或弄错主语一致的 have。'
    ],
    g: ['现在完成进行时', 'for 时间段', '主谓一致'],
    c: '看到 for + 时间段且动作持续到现在，先尝试 have/has been doing；再检查主语单复数与动词 -ing 形式。'
  },
  {
    ch: 0, k: '过去完成时的被动语态：by the time 的先后', t: 's', d: 2,
    q: 'By the time the ambulance arrived, the injured man ______ to a nearby hospital.',
    o: ['had been taken', 'has been taken', 'was taken', 'is taken'], a: 0,
    e: [
      'by the time the ambulance arrived 指“到救护车到达时为止”，受伤男子被送往医院发生在到达之前，即“过去的过去”，用过去完成时；he 与 take 是被动关系，需用 had been taken。',
      'has been taken 是现在完成时的被动，与 arrived 的过去参照不符；was taken 只是一般过去时的被动，不能明确表示更早发生；is taken 是现在时。'
    ],
    m: [
      '只看到“被送往”就选一般过去时的被动 was taken，忽略 by the time 所要求的先后层次。',
      '写成 had taken，把被动语态误作主动语态。'
    ],
    g: ['过去完成时', '被动语态', 'by the time'],
    c: '先由 by the time + 过去时判断主句为“过去的过去”，再判断主语与动词的被动关系，写成 had been + 过去分词。'
  },
  {
    ch: 0, k: '一般现在时表按时刻表发生的将来动作', t: 's', d: 1,
    q: 'The last train to Jinan ______ at 10:40 p.m. every day.',
    o: ['leaves', 'left', 'will leave', 'has left'], a: 0,
    e: [
      '按时刻表、日程表发生的将来动作常用一般现在时表示，尤其句中有 every day 说明这是固定安排，用 leaves。',
      'left 是过去时；will leave 虽可表将来，但 every day 强调日常班次安排；has left 是现在完成时，不能与 every day 这种重复时间状语连用。'
    ],
    m: [
      '看到将来含义就选 will leave，忽略时刻表 + every day 的固定安排用一般现在时。',
      '受 every day 的形式影响，把 every day 误作现在完成时标志。'
    ],
    g: ['一般现在时', '时刻表将来', '时间状语'],
    c: '若句子说的是按时刻表、日程表发生的将来动作，优先考虑一般现在时；见到 every day 时不要再选现在完成时。'
  },
  {
    ch: 0, k: '现在进行时表计划好的将来安排', t: 's', d: 2,
    q: 'We ______ the school library at nine tomorrow morning; the librarian has already agreed.',
    o: ['are visiting', 'visit', 'visited', 'have visited'], a: 0,
    e: [
      'are visiting 可表示已经安排好的将来计划，句中 tomorrow morning 与 the librarian has already agreed 说明这是确定好的安排。',
      'visit 是一般现在时，不能表示这一具体将来安排；visited 是过去时；have visited 是现在完成时，与 tomorrow morning 冲突。'
    ],
    m: [
      '看到 tomorrow 就只想到 will visit，忽略现在进行时也可表示近期已安排好的将来动作。',
      '把 visit 当作可按时刻表用的动词，选一般现在时 visit，忽略主语是具体的一群人。'
    ],
    g: ['现在进行时', '将来安排', '时间状语'],
    c: '判断将来表达时除 will 外，还要想到 be doing 可表示已安排好的计划；题干出现 agreed、arranged 等词时尤其要留意。'
  },
  {
    ch: 0, k: '将来进行时：at this time tomorrow', t: 's', d: 2,
    q: 'At this time tomorrow, we ______ the final match on the playground.',
    o: ['will be playing', 'will play', 'play', 'have played'], a: 0,
    e: [
      'at this time tomorrow 指“明天这个时候”，强调将来某一时刻正在进行的动作，用将来进行时 will be + 现在分词。',
      'play 的现在分词是 playing，故用 will be playing；will play 只陈述将来会发生，不强调“那一刻正在进行”；play 是一般现在时；have played 是现在完成时。'
    ],
    m: [
      '忽略 at this time tomorrow 对“将来某时正在进行”的提示，只选 will play。',
      '写成 will playing 或 will be play，漏掉 be 或现在分词。'
    ],
    g: ['将来进行时', 'at this time tomorrow', '动词形式'],
    c: '看到 at this time tomorrow、at eight o’clock tomorrow 等将来时间点，先考虑将来进行时 will be doing。'
  },
  {
    ch: 0, k: 'used to 表示过去习惯', t: 's', d: 2,
    q: 'My grandfather ______ to the radio every morning before breakfast, but now he prefers silence.',
    o: ['used to listen', 'is used to listen', 'used to listening', 'was used to listen'], a: 0,
    e: [
      'used to + 动词原形表示过去常常做某事，与后半句 but now 形成过去与现在的对比，故用 used to listen。',
      'be used to doing 表示“习惯于做某事”，结构是 be used to + 动名词；is/was used to listening 才符合该结构。选项里 is/was used to listen 把两种结构混在一起，均不成立。'
    ],
    m: [
      '把 used to do（过去常常）与 be used to doing（习惯于）混用，误选 was used to listen。',
      '看到 to 就填动名词 listening，忽略 used to 表过去习惯时 to 后接动词原形。'
    ],
    g: ['used to', '固定结构', '过去习惯'],
    c: '把 used to do（过去常常）、be used to doing（习惯于）、be used to do（被用来做）三种结构并排记忆，并看 be 动词是否存在来区分。'
  },
  {
    ch: 0, k: 'be going to 表有迹象的预测', t: 's', d: 1,
    q: 'Look at those dark clouds. It ______ this afternoon.',
    o: ['is going to rain', 'rains', 'will be rained', 'has rained'], a: 0,
    e: [
      '前句 Look at those dark clouds 提供了眼前迹象，be going to 可表示根据迹象作出的预测，故用 is going to rain。',
      'rains 是一般现在时；will be rained 是被动语态，rain 作“下雨”讲时不用被动；has rained 是现在完成时，不能表示对下午的预测。'
    ],
    m: [
      '无视 dark clouds 的明显迹象而选一般现在时 rains。',
      '把 rain 当及物动词，误选被动语态 will be rained。'
    ],
    g: ['be going to', '预测', '时态'],
    c: '有 Look at...、I think 等迹象或判断依据时，常可用 be going to 表预测；同时注意 rain 作“下雨”讲时为不及物动词。'
  },
  {
    ch: 0, k: '现在完成时：This is the first time that...', t: 's', d: 2,
    q: 'This is the first time that I ______ such a well-organized job fair.',
    o: ['have attended', 'attended', 'attend', 'had attended'], a: 0,
    e: [
      'This/It is the first time that... 句型中，that 从句通常用现在完成时，表示“这是第一次做某事”，故用 have attended。',
      'attended 只陈述过去；attend 是一般现在时；had attended 是过去完成时，需要主句为过去时（如 This was the first time...）。'
    ],
    m: [
      '只按 attended 的字面过去含义选择一般过去时，忽略“第一次”句型要求现在完成时。',
      '把 This is the first time 与 It was the first time 的时态对应关系混淆。'
    ],
    g: ['现在完成时', 'the first time', '固定句型'],
    c: '记住“This/It is the first time that + 现在完成时”与“This/It was the first time that + 过去完成时”的对应关系。'
  },
  {
    ch: 0, k: '主将从现：if 条件状语从句', t: 's', d: 1,
    q: 'If it ______ tomorrow, the sports meeting will be put off.',
    o: ['rains', 'will rain', 'rained', 'is raining'], a: 0,
    e: [
      'if 引导条件状语从句，主句用一般将来时 will be put off 时，从句用一般现在时表将来，即“主将从现”，故填 rains。',
      'will rain 在条件从句中一般不使用；rained 与 tomorrow 的将来含义不符；is raining 是现在进行时，不能与 tomorrow 搭配。'
    ],
    m: [
      '受主句 will 的影响，在 if 从句中也写 will rain。',
      '看到 tomorrow 就选现在进行时 is raining，忽略条件从句的时态规则。'
    ],
    g: ['条件状语从句', '主将从现', '一般现在时'],
    c: '遇到 if/unless/when 等引导的时间或条件状语从句，若主句是一般将来时，从句通常用一般现在时表将来。'
  },
  {
    ch: 0, k: '现在完成时：already 的位置与用法', t: 's', d: 1,
    q: 'The train has ______ left, so we have to wait for the next one.',
    o: ['already', 'yet', 'ever', 'since'], a: 0,
    e: [
      'already 意为“已经”，常位于助动词 has 与过去分词 left 之间，用于肯定句；此处说明火车已经开走，故用 already。',
      'yet 常用于否定句或疑问句句末；ever 常问“曾经”，多用于疑问句；since 表“自从”，与现在完成时连用时要接时间点，不能放在 has 和 left 之间。'
    ],
    m: [
      '把 already 与 yet 的句式位置混用，认为空格在句中也填 yet。',
      '受现在完成时影响，把 since 当成通用副词填入。'
    ],
    g: ['现在完成时', 'already', '副词辨析'],
    c: 'already 多用于肯定句、位于助动词之后；yet 多用于否定句和疑问句句末；ever 多用于疑问句。先判断句式再选副词。'
  },
  {
    ch: 0, k: '过去进行时：while 引导的伴随背景', t: 's', d: 1,
    q: 'While I ______ the instructions, my cousin was checking the tickets online.',
    o: ['was reading', 'read', 'have read', 'had read'], a: 0,
    e: [
      'while 引导两个同时进行的过去动作，主句用 was checking，从句也用过去进行时；主语 I 搭配 was，故用 was reading。',
      'read 的过去式与原形同形，但这里表持续背景，应用 was reading；have read 是现在完成时；had read 是过去完成时，需要另一个过去的参照。'
    ],
    m: [
      '把 read 的过去式当作唯一可能，忽略 while 强调同时持续。',
      '写成 were reading，忽视主语 I 对应的 be 动词是 was。'
    ],
    g: ['过去进行时', 'while', '同时动作'],
    c: 'while 常连接两个同时进行的过去持续动作；确认过去时间背景后，检查两个分句是否都用 was/were doing。'
  },
  {
    ch: 0, k: '过去完成时：before 引导的先后动作', t: 's', d: 2,
    q: 'The guest had left before we ______ back from the airport.',
    o: ['got', 'have got', 'get', 'had got'], a: 0,
    e: [
      '主句用过去完成时 had left 表示客人先离开；before 从句中的“我们回来”发生在之后，是过去的一般事实，用一般过去时 got。',
      'have got 是现在完成时；get 是一般现在时；had got 会表示“过去的过去”，与 before 的先后顺序重复且不合逻辑。'
    ],
    m: [
      '误以为 before 从句也要用过去完成时，选 had got。',
      '忽略主句的 had left 已给出过去参照，错选现在完成时 have got。'
    ],
    g: ['过去完成时', '一般过去时', 'before 从句'],
    c: '过去完成时表示“过去的过去”；before/after 引导的从句常承接时间先后，先判断哪个动作更早，再用相应时态。'
  },
  {
    ch: 0, k: '现在完成进行时：强调持续导致的结果', t: 's', d: 2,
    q: 'Your eyes are red. You ______ at the screen for too long.',
    o: ['have been staring', 'stare', 'stared', 'had stared'], a: 0,
    e: [
      '“眼睛红”是眼前结果，for too long 表示动作持续到现在，现在完成进行时 have been staring 强调持续的过程及其结果。',
      'stare 是一般现在时；stared 是一般过去时；had stared 是过去完成时，缺少过去参照点。主语 You 用 have。'
    ],
    m: [
      '只看到系动词 are 就选一般现在时 stare，无法解释 red eyes 的持续成因。',
      '写成 has been staring 或 have staring，弄错 have/has 或漏掉 been。'
    ],
    g: ['现在完成进行时', '现在结果', 'for 时间段'],
    c: '看到现在的结果 + for + 时间段，优先考虑现在完成进行时；主语为 you/we/they/复数名词时用 have been doing。'
  },
  {
    ch: 0, k: 'since 引导时间状语从句的时态配合', t: 's', d: 2,
    q: 'Since the new rules ______, the library has been much quieter.',
    o: ['were introduced', 'have introduced', 'introduced', 'are introduced'], a: 0,
    e: [
      'since 引导的时间状语从句用一般过去时，主句用现在完成时；rules 与 introduce 是被动关系，故从句用一般过去时的被动 were introduced。',
      'have introduced 是现在完成时主动；introduced 是主动语态；are introduced 是一般现在时被动。'
    ],
    m: [
      '看到 since 就以为从句也要用现在完成时，误选 have introduced。',
      '漏掉被动语态，把规则当作“自己引入自己”，误选 introduced。'
    ],
    g: ['since 从句', '时态配合', '被动语态'],
    c: 'since 从句通常用一般过去时，主句用现在完成时；判断从句时态后，再补查主语与动词的主被动关系。'
  },
  {
    ch: 0, k: '一般现在时：客观事实与科学真理', t: 's', d: 1,
    q: 'Water ______ at 100 degrees Celsius at sea level.',
    o: ['boils', 'is boiling', 'boiled', 'will boil'], a: 0,
    e: [
      '表示客观事实、科学真理的句子用一般现在时，不受说话时间影响；water 是不可数名词，谓语用第三人称单数 boils。',
      'is boiling 强调此刻正在沸腾；boiled 是一般过去时；will boil 是一般将来时，均不能表达普遍真理。'
    ],
    m: [
      '受汉语“水在沸腾”影响，选现在进行时 is boiling。',
      '误以为要用将来时 will boil 表示“会沸腾”，忽略这是科学事实。'
    ],
    g: ['一般现在时', '客观事实', '主谓一致'],
    c: '判断时态时先问句子是陈述具体动作还是普遍真理：科学事实、时刻表、客观规律通常用一般现在时，主语为第三人称单数时动词加 -s。'
  },
  {
    ch: 0, k: '现在完成时：so far 的时间标志', t: 's', d: 2,
    q: 'So far, more than 200 students ______ for the volunteer program.',
    o: ['have signed up', 'signed up', 'sign up', 'had signed up'], a: 0,
    e: [
      'so far 意为“到目前为止”，常与现在完成时连用；students 与 sign up 是主动关系，复数主语用 have signed up。',
      'signed up 是一般过去时，不能与 so far 搭配表示持续至今；sign up 是一般现在时；had signed up 是过去完成时，缺少过去参照。'
    ],
    m: [
      '忽略 so far 对现在完成时的提示，选一般过去时 signed up。',
      '把 sign up 误作被动结构，写出 have been signed up for the program。'
    ],
    g: ['现在完成时', 'so far', '固定搭配'],
    c: '看到 so far、up to now、in recent years 等标志，优先考虑现在完成时；再核对主语单复数与 sign up for 的搭配。'
  },
  {
    ch: 0, k: '一般将来时表临时决定或主动提供帮助', t: 's', d: 1,
    q: 'Don’t worry. I ______ you with the heavy box.',
    o: ['will help', 'help', 'helped', 'have helped'], a: 0,
    e: [
      '说话时看到对方需要帮助，临时作出提供帮助的决定，常用 will + 动词原形，故用 will help。',
      'help 是一般现在时；helped 是一般过去时；have helped 是现在完成时，均不符合临时决定将来提供帮助的语境。'
    ],
    m: [
      '把 will 只当作“预测将来”的标志，不知道它还可以表示说话时的临时决定或提供帮助。',
      '选 have helped 是用现在完成时陈述已完成的帮助，忽略帮助尚未发生。'
    ],
    g: ['一般将来时', 'will', '语用功能'],
    c: 'will 除表预测外，还可表说话时临时作出的决定、主动提供帮助或承诺；这类语境常出现在对话中。'
  }
]

// 一、词汇与语法：主谓一致
const vocabA2 = [
  {
    ch: 0, k: 'either...or... 的主谓一致：就近原则', t: 's', d: 2,
    q: 'Either the manager or his assistants ______ responsible for the schedule.',
    o: ['are', 'is', 'was', 'has been'], a: 0,
    e: [
      'either A or B 作主语时，谓语与靠近它的 B 保持一致；本题靠近谓语的是复数 his assistants，故用 are。',
      'is 是第三人称单数；was 是单数过去式；has been 是现在完成时单数，三者都不能与 his assistants 保持一致。'
    ],
    m: [
      '只看到句首的 the manager 就选单数 is，忽略 or 后的 his assistants 更靠近谓语。',
      '知道就近原则却选 was，忽略本句没有过去时间语境。'
    ],
    g: ['主谓一致', 'either...or...', '就近原则'],
    c: 'either...or...、neither...nor...、not only...but also... 作主语时，谓语通常与最近的主语保持一致，先圈出最近的名词再判断单复数。'
  },
  {
    ch: 0, k: 'each of + 复数名词的主谓一致', t: 'f', d: 2,
    q: '用括号中所给动词的适当形式填空：Each of the participants ______ (receive) a small gift at the end of every workshop.',
    a: 'receives',
    e: [
      'each of + 复数名词作主语时，中心词是 each，谓语动词用第三人称单数；every workshop 也表明这是一般性陈述，用一般现在时，故填 receives。',
      'participants 只是介词 of 的宾语，不决定谓语单复数；不能用 receive 或 have received。'
    ],
    m: [
      '看到 participants 是复数就填 receive，忽略 each of 的中心词是单数。',
      '填 received，把 every workshop 的一般性陈述误作过去事实。'
    ],
    g: ['主谓一致', 'each of', '一般现在时'],
    c: 'each/every/either/neither 等作主语或修饰主语时通常视为单数；each of + 复数名词的中心词仍是 each。'
  },
  {
    ch: 0, k: 'together with 的主谓一致：就远原则', t: 's', d: 2,
    q: 'The teacher, together with two students, ______ invited to the opening ceremony.',
    o: ['was', 'were', 'have been', 'are'], a: 0,
    e: [
      'together with two students 是插入的伴随成分，主语中心词仍是单数 the teacher，谓语用单数；开学典礼是已发生的过去事件，应用 was invited。',
      'were 是复数；have been 是复数现在完成时；are 是复数现在时，均与 the teacher 不一致。'
    ],
    m: [
      '看到 two students 就选复数 were，忽视 together with 引导的插入成分不影响主语数。',
      '选 are 或 have been，忽略句意指向过去。'
    ],
    g: ['主谓一致', 'together with', '就远原则'],
    c: '主语后接 together with、as well as、along with、rather than 等插入成分时，谓语仍与前面的主语中心词一致，不要被插入成分中的复数名词干扰。'
  },
  {
    ch: 0, k: 'there be 的主谓一致：就近原则', t: 's', d: 1,
    q: 'There ______ a notebook and two pens in the lost-and-found box.',
    o: ['is', 'are', 'were', 'have been'], a: 0,
    e: [
      'there be 句型中，be 动词与后面最靠近的名词保持一致；离 be 最近的是单数 a notebook，且句意为一般陈述，故用 is。',
      'are 和 were 都是复数形式；have been 不能用于 there be 的存在句。'
    ],
    m: [
      '把 a notebook and two pens 当成一个整体并列主语而选 are，忽略 there be 的就近原则。',
      '选 have been，把 there be 与 have/has 的存在表达混用。'
    ],
    g: ['主谓一致', 'there be', '就近原则'],
    c: 'there be 句型的 be 动词看其后第一个名词的单复数；遇到并列主语时，先看紧挨着 be 的那一项。'
  },
  {
    ch: 0, k: 'news 作不可数名词的主谓一致', t: 's', d: 1,
    q: 'The news about the scholarship ______ reassuring to all the applicants.',
    o: ['is', 'are', 'were', 'have been'], a: 0,
    e: [
      'news 虽以 -s 结尾，但表示“消息”时是不可数名词，谓语用单数；此处陈述当前情况，用 is。',
      'are 和 were 是复数谓语；have been 是复数现在完成时，都不能与不可数主语 news 搭配。'
    ],
    m: [
      '看到 news 以 s 结尾就把它当作复数，误选 are 或 were。',
      '选 have been，既弄错主谓一致，又添加了原文没有的完成时含义。'
    ],
    g: ['主谓一致', '不可数名词', 'news'],
    c: 'news、information、advice、equipment、homework 等是不可数名词，谓语用单数；不能仅凭词尾 -s 判断复数。'
  },
  {
    ch: 0, k: '学科名词 physics 的主谓一致', t: 's', d: 1,
    q: 'Physics ______ a difficult subject for many first-year students.',
    o: ['is', 'are', 'were', 'have been'], a: 0,
    e: [
      'physics 表示学科名称时是单数概念，谓语用单数；句子陈述一般事实，故用 is。',
      'are 和 were 是复数；have been 是复数现在完成时。虽然 physics 以 -s 结尾，但不能据此判断为复数。'
    ],
    m: [
      '以 -s 结尾的学科名词误作复数，选 are 或 have been。',
      '看到 first-year students 就误把谓语与他们一致，忽略真正的主语是 Physics。'
    ],
    g: ['主谓一致', '学科名词', '不可数概念'],
    c: 'physics、maths、politics 等表示学科时是单数；若表示具体学科研究活动或多次实践，才可能按复数处理，基础题通常按单数。'
  },
  {
    ch: 0, k: '表示时间、金钱的度量名词作主语的主谓一致', t: 's', d: 2,
    q: 'Twenty dollars ______ enough for the two tickets.',
    o: ['is', 'are', 'were', 'have been'], a: 0,
    e: [
      '表示金钱、时间、距离等的度量短语作主语时，通常看作一个整体，谓语用单数；本句用 is。',
      'are 和 were 把 dollars 当作普通复数；have been 是复数现在完成时，均不符合整体概念。'
    ],
    m: [
      '看到 dollars 是复数就选 are，忽略“二十美元”是一个整体金额。',
      '选 have been，无依据地使用现在完成时。'
    ],
    g: ['主谓一致', '度量名词', '整体概念'],
    c: '时间、金钱、距离、重量等度量作主语并看作一个整体时，谓语用单数；若强调一笔笔具体的钱或一个个具体时段，才可能用复数。'
  },
  {
    ch: 0, k: 'a pair of 短语的主谓一致', t: 's', d: 1,
    q: 'This pair of gloves ______ on the shelf by the door.',
    o: ['is', 'are', 'were', 'have been'], a: 0,
    e: [
      '主语中心词是单数名词 pair，of gloves 只是后置修饰语；a pair of 表示“一副”，谓语与 pair 一致，用 is。',
      'are 和 were 是复数；have been 是复数现在完成时。gloves 不决定谓语单复数。'
    ],
    m: [
      '看到 gloves 就选 are，忽略主语中心词是 pair。',
      '选 have been，无依据地使用现在完成时。'
    ],
    g: ['主谓一致', 'a pair of', '中心词'],
    c: 'a pair of、a piece of、a bottle of 等“量词 + of + 复数名词”结构，谓语与量词保持单数一致，除非量词本身是复数。'
  },
  {
    ch: 0, k: 'not only...but also... 的主谓一致', t: 's', d: 2,
    q: 'Not only the students but also the teacher ______ interested in the new online course.',
    o: ['is', 'are', 'were', 'have been'], a: 0,
    e: [
      'not only A but also B 作主语时，谓语与靠近它的 B 保持一致；靠近谓语的是单数 the teacher，且句子陈述当前情况，故用 is。',
      'are 和 were 与单数 the teacher 不一致；have been 是复数现在完成时。'
    ],
    m: [
      '把 not only...but also... 与 both...and... 混淆，误以为总用复数谓语而选 are。',
      '看到 the students 就选 were，忽略 but also 后的 the teacher 才是就近主语。'
    ],
    g: ['主谓一致', 'not only...but also...', '就近原则'],
    c: 'both...and... 连接主语时谓语用复数；not only...but also...、either...or...、neither...nor... 连接主语时谓语与最近的主语一致。'
  },
  {
    ch: 0, k: 'a number of + 复数名词的主谓一致', t: 's', d: 2,
    q: 'A number of volunteers ______ already arrived at the community center.',
    o: ['have', 'has', 'is', 'was'], a: 0,
    e: [
      'a number of 意为“许多”，修饰复数名词 volunteers，谓语用复数；already 提示现在完成时，故用 have arrived。',
      'has 是第三人称单数，不能与复数主语搭配；is/was 后不能接过去分词 arrived 构成现在完成时。'
    ],
    m: [
      '把 a number of（许多）与 the number of（……的数量）混淆，误用单数 has。',
      '选 is 或 was，忽略空格后是过去分词 arrived，需要助动词 have/has。'
    ],
    g: ['主谓一致', 'a number of', '现在完成时'],
    c: 'the number of + 复数名词的中心词是 number，谓语用单数；a number of + 复数名词意为“许多”，谓语用复数。'
  },
  {
    ch: 0, k: 'one of + 复数名词后定语从句的主谓一致', t: 's', d: 2,
    q: 'He is one of the students who ______ English novels in their spare time.',
    o: ['enjoy', 'enjoys', 'is enjoying', 'has enjoyed'], a: 0,
    e: [
      '关系代词 who 指代先行词 the students（复数），因此从句谓语用复数 enjoy；in their spare time 中的 their 也提示 who 指代学生们。',
      'enjoys 是第三人称单数；is enjoying 和 has enjoyed 也都是单数形式，不能与复数先行词 students 一致。'
    ],
    m: [
      '看到 one 就认为关系从句的谓语要用单数 enjoys，忽略 who 的先行词是 students。',
      '忽略句末 their 的复数提示，把 who 的先行词误解为 one of the students 中的 one。'
    ],
    g: ['主谓一致', '定语从句', 'one of + 复数名词'],
    c: '“one of + 复数名词 + who/that...”中，关系词通常指代复数名词，从句谓语用复数；若前面有 the only 修饰 one，则从句谓语用单数。'
  }
]

// 一、词汇与语法：冠词、代词、介词
const vocabA3 = [
  {
    ch: 0, k: '不定冠词 a/an：an hour 的哑音 h', t: 'f', d: 1,
    q: '用适当的冠词填空（不填则写 /）：It took me ______ hour to finish the test.',
    a: 'an',
    e: [
      'hour 的 h 不发音，开头的音素是元音 /aʊ/，因此用不定冠词 an。',
      '不定冠词的选择看读音而非字母；hour 前不能用 a，也不能用定冠词 the，因为这里泛指“一个小时”。'
    ],
    m: [
      '只看 hour 以辅音字母 h 开头就填 a。',
      '把 an 与 a 的用法记成“元音字母前用 an”，忽略 hour 的 h 不发音。'
    ],
    g: ['冠词', 'a/an', '读音规则'],
    c: '判断 a/an 时先读出单词开头的音素：元音音素前用 an（an hour、an honest boy），辅音音素前用 a（a useful book、a university）。'
  },
  {
    ch: 0, k: 'a + 序数词表示“再一次”', t: 's', d: 2,
    q: 'I have read the book twice, and I would like to read it ______ third time.',
    o: ['a', 'the', 'one', 'another'], a: 0,
    e: [
      'a + 序数词表示“又一、再一”，a third time 意为“再读一次”，与前文 twice 相呼应。',
      'the third time 强调“第三次”这一特定次序；one third 意为“三分之一”；another 后不能直接接序数词 third。'
    ],
    m: [
      '把“再读一次”误解为“第三次”，选 the third time。',
      '认为 another 和 a 可以互换，写出 another third time。'
    ],
    g: ['冠词', '序数词', '固定用法'],
    c: 'a/an + 序数词表示“又一、再一”，相当于 another；the + 序数词强调排序上的“第几”。看语境是重复追加还是明确排序。'
  },
  {
    ch: 0, k: '冠词：play the piano 与 play basketball 的搭配', t: 's', d: 1,
    q: 'My sister can play ______ piano, while I prefer playing ______ basketball.',
    o: ['the; /', '/; the', 'the; the', 'a; the'], a: 0,
    e: [
      'play 后接西洋乐器名词时用 the，play the piano；接球类运动名词时不加冠词，play basketball。因此两个空依次是 the、不填。',
      '西洋乐器前用 the 是固定用法；球类运动前通常不加冠词。把两者都加 the 或把乐器前的 the 漏掉都不符合习惯搭配。'
    ],
    m: [
      '把乐器与球类用同一条规则处理，误选两个 the 或两个都不填。',
      '认为 play piano 与 play the piano 都可以，忽略乐器前必须加 the 的常考搭配。'
    ],
    g: ['冠词', 'play + 乐器/球类', '固定搭配'],
    c: '记住“play + the + 西洋乐器；play + 球类/棋类（不加冠词）”；遇到两空题分别检查每个名词所属的类别。'
  },
  {
    ch: 0, k: 'the + 形容词表示一类人', t: 's', d: 1,
    q: 'The government has built a new home for ______ elderly in the town.',
    o: ['the', 'an', 'a', '不填'], a: 0,
    e: [
      '“the + 形容词”可以表示一类人，the elderly 意为“老年人”，符合 for 后面指整个人群的语境。',
      'an/a 后需要接单数可数名词，elderly 作形容词不能这样用；不填冠词则无法表达“老年人这一群体”。'
    ],
    m: [
      '把 elderly 当名词，误以为可以直接用 an elderly 指一个人。',
      '忽略 the + 形容词表示一类人的用法，选不填。'
    ],
    g: ['冠词', 'the + 形容词', '固定用法'],
    c: 'the rich、the poor、the young、the elderly、the disabled 等表示一类人时用 the + 形容词，谓语通常用复数；表示具体一个人时要用形容词 + 名词。'
  },
  {
    ch: 0, k: 'most 与 most of 的用法：限定词位置', t: 's', d: 2,
    q: '______ students in our class take part in the morning run.',
    o: ['Most', 'The most', 'Most of', 'The most of'], a: 0,
    e: [
      'most 可直接修饰复数名词，表示“大多数”，most students 意为“大多数学生”。',
      '“most of + 限定词 + 复数名词”才成立，如 most of the students；此处 students 前没有 the、my 等限定词，不能用 most of。the most 是最高级形式，不能修饰这里的 students。'
    ],
    m: [
      '把 most students 与 most of the students 两种结构混用，选 Most of。',
      '把 most 当成最高级，误选 The most。'
    ],
    g: ['限定词', 'most', '冠词'],
    c: 'most + 复数名词（泛指大多数）；most of + the/these/my + 复数名词（特指其中大多数）。先看名词前有没有限定词。'
  },
  {
    ch: 0, k: '反身代词：by oneself 的用法', t: 'f', d: 1,
    q: '用括号中所给代词的正确形式填空：The little girl made the model plane all by ______ (she).',
    a: 'herself',
    e: [
      'by oneself 是固定搭配，意为“独自、靠自己”；主语 The little girl 是女孩，反身代词用 herself。',
      'her 是宾格，不能与 by 搭配表示“独自”；she 是主格；hers 是名词性物主代词。'
    ],
    m: [
      '误填 her，把 by her（被某人）与 by herself（独自）混淆。',
      '把主格 she 直接放在介词后，忽略介词后需要用反身代词。'
    ],
    g: ['反身代词', 'by oneself', '代词形式'],
    c: '主语和宾语指同一人时，宾语用反身代词；by oneself = alone，注意与 by + 宾格（被某人）区分。'
  },
  {
    ch: 0, k: '比较结构中的 that 指代前面提到的不可数或单数名词', t: 's', d: 2,
    q: 'The climate here is much milder than ______ of my hometown.',
    o: ['that', 'it', 'this', 'one'], a: 0,
    e: [
      '比较的对象是“这里的气候”与“我家乡的气候”，为避免重复，用 that 指代前面出现的不可数名词 the climate。',
      'it 指代同类同物，不能指代另一个地方的气候；this 是近指代词；one 用来替代可数名词单数，不能替代不可数名词 climate。'
    ],
    m: [
      '看到单数名词 climate 就选 one，忽略 one 只能替代可数名词。',
      '用 it 直接指代 my hometown 的气候，造成比较对象不一致。'
    ],
    g: ['代词', '比较结构', 'that 指代'],
    c: '比较结构中为避免重复，用 that 代替前面的不可数名词或单数可数名词，用 those 代替复数名词；it 指同类同物，one 代替可数名词泛指。'
  },
  {
    ch: 0, k: 'one...the other... 表示两者中的另一个', t: 's', d: 1,
    q: 'I have two dictionaries: one is for beginners, and ______ is for advanced learners.',
    o: ['the other', 'another', 'other', 'the others'], a: 0,
    e: [
      '总共两本词典，one 指其中一本，另一本特指剩下的那一本，用 the other。',
      'another 指三者或以上中的“另一个”；other 不能单独作主语指代；the others 是复数，至少指两个以上。'
    ],
    m: [
      '忽略题干的 two dictionaries，误用 another 表示“另一个”。',
      '把 the other 与 the others 混用，选出复数形式。'
    ],
    g: ['代词', 'the other', '两者中的另一个'],
    c: '两者中的“一个……另一个”用 one...the other...；不定数目中的“另一个”用 another；复数中的“其余全部”用 the others。'
  },
  {
    ch: 0, k: 'another 表示“再一个、另一个”', t: 's', d: 1,
    q: 'Could you show me ______ pair of shoes? This pair is too tight.',
    o: ['another', 'other', 'the other', 'others'], a: 0,
    e: [
      'another 可表示“再一个、另外一个”，后接单数名词 pair，another pair of shoes 意为“另一双鞋”。',
      'other 后通常接复数名词；the other 特指两者中的另一个，而鞋不止两双；others 后不能再接名词。'
    ],
    m: [
      '把 another 与 the other 混用，认为“另一双”一定要用 the other。',
      '写成 other pair，忽略 other 作形容词泛指“其他的”时通常接复数名词。'
    ],
    g: ['代词', 'another', '限定词'],
    c: 'another + 单数可数名词 = 再一个/另一个；other + 复数名词 = 其他的；the other + 单数名词 = 两者中的另一个；others = 其他人/物。'
  },
  {
    ch: 0, k: 'it 作形式主语：It is + adj. + for sb. to do', t: 's', d: 1,
    q: '______ is important for us to develop a habit of reading every day.',
    o: ['It', 'That', 'This', 'One'], a: 0,
    e: [
      'it 可作形式主语，真正的主语是不定式短语 to develop a habit...；It is important for us to do sth. 是固定句型。',
      'That 和 This 不能代替后置的不定式作形式主语；One 作代词时表示“一个人/一个”，不能用于该句型。'
    ],
    m: [
      '找不到主语就误用 That，把形式主语 it 与指示代词混淆。',
      '忽略 for us 后的不定式才是真正主语，选 One。'
    ],
    g: ['it 作形式主语', '固定句型', '代词'],
    c: 'It is + 形容词 + (for/of sb.) + to do sth. 中 it 是形式主语，不定式是真正主语；不要因为句首缺主语而误用 that/this。'
  },
  {
    ch: 0, k: '人称代词宾格：并列宾语', t: 's', d: 1,
    q: 'The teacher praised Tom and ______ for our group project.',
    o: ['me', 'I', 'my', 'mine'], a: 0,
    e: [
      '空格与 Tom 并列作及物动词 praised 的宾语，应使用宾格 me。',
      'I 是主格，只能作主语；my 是形容词性物主代词，后需接名词；mine 是名词性物主代词，不能与 Tom 并列作宾语。'
    ],
    m: [
      '以为“我和 Tom”在句首都用 I，就在宾语位置也误填 I，忽略这里作 praised 的宾语。',
      '把 my 和 mine 混入，造出 praised Tom and my 这样的错误并列。'
    ],
    g: ['人称代词', '宾格', '并列宾语'],
    c: '判断代词格要看它在句中的成分：主语用主格，动词或介词的宾语用宾格；并列代词也要各自检查成分，而不是只看语序。'
  },
  {
    ch: 0, k: '时间介词：具体某一天的上午用 on', t: 'f', d: 1,
    q: '用适当的介词填空（从 on、in、at、for 中选择）：The opening ceremony will be held ______ the morning of May 4.',
    a: 'on',
    e: [
      '泛指“在上午”用 in the morning，但 morning 后接 of May 4 限定了具体日期，就改用 on，即 on the morning of May 4。',
      'in 用于笼统的上午/下午/晚上；at 用于具体时刻；for 表持续时间，均不能与 the morning of May 4 搭配。'
    ],
    m: [
      '只记住 in the morning，忽略后文 of May 4 把时间限定到具体一天。',
      '用 at 修饰 morning，混淆 at 7:00 与 on the morning of... 的用法。'
    ],
    g: ['介词', '时间介词', 'on the morning of'],
    c: '时间介词口诀：in + 年/月/季节/笼统的上午；on + 具体某天或具体某天的上午/下午；at + 时刻。'
  },
  {
    ch: 0, k: '时间介词：by 表示“不迟于”', t: 's', d: 1,
    q: 'Please send your application form to the office ______ Friday.',
    o: ['by', 'until', 'at', 'since'], a: 0,
    e: [
      'by + 时间点表示“不迟于、在……之前”，强调截止期限，send...by Friday 意为“最晚周五寄到”。',
      'until 表示动作持续到某时，常与延续性动词连用；at 用于具体时刻；since 与现在完成时连用表“自从”，均不符合“申请截止”的语境。'
    ],
    m: [
      '把 by 与 until 混用，认为“到周五”都可以。',
      '受 send 的影响选 at，把 Friday（一天）当成具体时刻。'
    ],
    g: ['介词', 'by 截止时间', 'until 辨析'],
    c: 'by + 时间点 = 不迟于（截止）；until + 时间点 = 动作持续到某时。send/finish/submit 这类一次性动作与 by 搭配更自然。'
  },
  {
    ch: 0, k: '时间介词：during 表示“在……期间”', t: 's', d: 1,
    q: 'Nobody spoke ______ the meeting.',
    o: ['during', 'for', 'since', 'at'], a: 0,
    e: [
      'during 表示“在……期间”，后接活动名词 the meeting，指会议进行期间没人发言。',
      'for 后接时间段（如 for two hours）；since 后接时间点；at 用于具体时刻或短暂活动，常说 at the meeting 表“在会上”，但此处强调整个开会期间，during 最合适。'
    ],
    m: [
      '看到 the meeting 就选 at the meeting，忽略句意强调“会议期间一直没人说话”。',
      '把 during 与 for 混用，后接 for the meeting 变成“为了会议”。'
    ],
    g: ['介词', 'during', '时间介词'],
    c: 'during + 活动/事件名词表示“在……期间”；for + 时间段；at + 具体时刻。遇到 meeting 这类活动名词时，先看句意是“期间”还是“在场的某一刻”。'
  },
  {
    ch: 0, k: '时间介词：for + 时间段与 since + 时间点', t: 's', d: 1,
    q: 'My uncle has taught English in this school ______ ten years.',
    o: ['for', 'since', 'from', 'during'], a: 0,
    e: [
      'ten years 是一段时间，与现在完成时 has taught 连用要用 for，表示动作持续十年。',
      'since 后接过去的时间点（如 since 2015）；from 常与 to 连用表起止；during 后接特定活动或时期，不与 ten years 这样的纯时间段连用。'
    ],
    m: [
      '看到现在完成时就只想到 since，忽略 ten years 是时间段而非时间点。',
      '选 from，但句中缺少 from...to... 的对应终点。'
    ],
    g: ['介词', 'for 时间段', '现在完成时'],
    c: 'for + 时间段（ten years、a week）；since + 过去时间点（2015、last year、he came here）。先判断后面是“段”还是“点”。'
  },
  {
    ch: 0, k: 'besides 与 beside 的辨析', t: 's', d: 1,
    q: '______ English, she speaks French quite well.',
    o: ['Besides', 'Beside', 'Without', 'Unless'], a: 0,
    e: [
      'besides 意为“除……之外还有”，表示包含关系，Besides English 即“除了英语之外（还会）法语”。',
      'beside 意为“在……旁边”，不表“除……之外”；without 表“没有”，不合逻辑；unless 是连词，后接从句。'
    ],
    m: [
      '把 besides 与 beside 的拼写混淆，选了表示“在……旁边”的 beside。',
      '受汉语“除了”影响，把 besides 误解为排除在外而选 without。'
    ],
    g: ['介词', 'besides', '形近词'],
    c: 'besides = in addition to（包括在内）；except = 不包括；beside = next to（在……旁边）。拼写只差一个 s，意义差别很大。'
  },
  {
    ch: 0, k: '交通方式介词：by bus 的固定搭配', t: 'f', d: 1,
    q: '用适当的介词填空：My father usually goes to work ______ bus, but today he drove.',
    a: 'by',
    e: [
      'by + 交通工具名词（不加冠词）可表示出行方式，by bus 意为“乘公交车”，与后文 drove 形成对比。',
      'on 后需接交通工具的限定形式，如 on a bus；in 后接 car 等时需有冠词；with 不表示交通方式。'
    ],
    m: [
      '把 by 与 on 混用，写出 on bus；若用 on 则应为 on a bus。',
      '在 by 后加冠词，写成 by a bus，忽略 by + 交通工具不加冠词的固定用法。'
    ],
    g: ['介词', 'by bus', '交通方式'],
    c: 'by + 交通工具（by bus/bike/train/plane）不加冠词；on/in + the/a + 交通工具（on the bus/in a car）要加限定词。'
  },
  {
    ch: 0, k: 'apply to 的搭配：适用于', t: 's', d: 2,
    q: 'The new bike-sharing rules apply ______ everyone on campus.',
    o: ['to', 'for', 'with', 'at'], a: 0,
    e: [
      'apply to sb./sth. 可表示“适用于某人/某物”，rules apply to everyone 意为“规则适用于所有人”。',
      'apply for 表示“申请得到某个职位或机会”；apply with 不构成这里的搭配；apply at 常用于“向某处申请”，不表示“适用于”。'
    ],
    m: [
      '看到 apply 就选 for，误把“适用于”理解成“申请”。',
      '混淆 apply to 与 apply for：前者对象是规则适用的对象，后者后接申请的目标。'
    ],
    g: ['介词', 'apply to', '固定搭配'],
    c: 'apply to = 适用于；apply for = 申请；apply to sb. for sth. = 向某人申请某物。做题时先看主语是 rules 还是人。'
  },
  {
    ch: 0, k: 'be good for 与 be good at 的辨析', t: 's', d: 1,
    q: 'The eye exercises are good ______ our eyes.',
    o: ['for', 'to', 'at', 'with'], a: 0,
    e: [
      'be good for... 意为“对……有益”，符合眼保健操对眼睛有好处的句意。',
      'be good at... 意为“擅长……”，主语通常是人；be good to... 意为“对……友善”；be good with... 意为“善于应付……”，均与“对眼睛有益”不符。'
    ],
    m: [
      '把 be good for（对……有益）与 be good at（擅长）混淆，误选 at。',
      '误以为 good to our eyes 可以表示“对眼睛有益”，忽略 be good to 多指“对某人友善”。'
    ],
    g: ['介词', 'be good for', '固定搭配'],
    c: 'be good for = 对……有益/有好处；be good at = 擅长；be good to = 对……友好；be good with = 善于与……相处/处理。'
  },
  {
    ch: 0, k: 'be interested in 的固定搭配', t: 's', d: 1,
    q: 'More and more young people are interested ______ learning a second language.',
    o: ['in', 'on', 'at', 'with'], a: 0,
    e: [
      'be interested in doing sth. 是固定搭配，意为“对做某事感兴趣”，in 后接动名词 learning。',
      'interested 不与 on、at、with 构成“对……感兴趣”的搭配。'
    ],
    m: [
      '忽视 interested 后应接 in，受汉语“对……感兴趣”影响误选 on。',
      '认为 in 后只能接名词，看到 learning 就误以为要选 to。'
    ],
    g: ['介词', 'be interested in', '固定搭配'],
    c: '关注“形容词/动词 + 介词”的固定搭配：be interested in、be good at、be afraid of、be proud of；介词后接名词或动名词。'
  },
  {
    ch: 0, k: 'complain about 的固定搭配', t: 's', d: 1,
    q: 'The customer complained ______ the slow service at the counter.',
    o: ['about', 'for', 'to', 'with'], a: 0,
    e: [
      'complain about sth. 表示“抱怨某事”，此处抱怨的对象是 the slow service，故用 about。',
      'complain to sb. 表示“向某人抱怨”，后面应接人；complain for 与 complain with 不构成该搭配。'
    ],
    m: [
      '忽略空格后是事物 the slow service，误用 complain to。',
      '受汉语“为……抱怨”影响选 for，忽略 complain about 才是固定搭配。'
    ],
    g: ['介词', 'complain about', '固定搭配'],
    c: 'complain to sb. about/of sth. 中，to 后接抱怨对象（人），about/of 后接抱怨内容（事）。本题空格后是事物，故用 about。'
  },
  {
    ch: 0, k: 'be absent from 的固定搭配', t: 's', d: 1,
    q: 'Tom was absent ______ school yesterday because he had a bad cold.',
    o: ['from', 'of', 'in', 'at'], a: 0,
    e: [
      'be absent from... 是固定搭配，意为“缺席、不在……”，from 后接地点或活动。',
      'absent of、absent in、absent at 都不能表示“缺席某地/某活动”；in 通常用于 be absent in... 表示“不在此处而在别处”，与 school 搭配不当。'
    ],
    m: [
      '把 absent 与 present 的介词混淆，误用 absent at school。',
      '受汉语“缺席的”影响用 of，忽略固定搭配 be absent from。'
    ],
    g: ['介词', 'be absent from', '固定搭配'],
    c: 'absent 的反义结构是 present at；表示“缺席……”用 be absent from。把 present at 与 absent from 成对记忆。'
  }
]

// 一、词汇与语法：词形变化、情态动词、固定搭配
const vocabB = [
  {
    ch: 0, k: '词形变化：actual → actually（副词修饰形容词）', t: 'f', d: 1,
    q: '用括号中所给词的适当形式填空：Although the plan sounded simple, it was ______ (actual) quite difficult to carry out.',
    a: 'actually',
    e: [
      '空格修饰后面的形容词 difficult，表示“实际上相当困难”，需要副词；actual 的副词形式是 actually。',
      '系动词 was 后是形容词 difficult 作表语，空格是修饰它的状语，不能用形容词 actual，也不能用名词 action。'
    ],
    m: [
      '看到 was 后就填形容词 actual，忽略空格还在修饰 difficult。',
      '把 actual 的副词拼成 actualy，漏掉一个 l。'
    ],
    g: ['词形变化', '副词', '修饰形容词'],
    c: '先判断空格在句中修饰谁：修饰形容词、动词、整个句子用副词；修饰名词用形容词；系动词后作表语用形容词。'
  },
  {
    ch: 0, k: '词形变化：succeed → success（名词作表语）', t: 's', d: 1,
    q: 'The event was a great ______, and everyone enjoyed it.',
    o: ['success', 'successful', 'successfully', 'succeed'], a: 0,
    e: [
      '冠词 a 与形容词 great 后需要中心名词，a great success 意为“一次很大的成功”，故用 success。',
      'successful 是形容词，不能单独作 a great 后的中心词；successfully 是副词；succeed 是动词。'
    ],
    m: [
      '看到 was 就选形容词 successful，没有注意前面还有冠词 a 和 great，需要名词。',
      '把 success 与 succeed 的词性混淆，选动词原形。'
    ],
    g: ['词形变化', '名词', 'success'],
    c: '先看空格前的限定词和形容词（a great ______），判断空格需要名词；succeed（动词）→ success（名词）→ successful（形容词）→ successfully（副词）。'
  },
  {
    ch: 0, k: '词形变化：decide → decision（make a decision）', t: 'f', d: 1,
    q: '用括号中所给词的适当形式填空：After a long discussion, the committee finally made a ______ (decide) about the new library rules.',
    a: 'decision',
    e: [
      'make a decision 是固定搭配，意为“作出决定”；a 后需要单数可数名词，decide 的名词形式是 decision。',
      'decide 是动词，不能放在冠词 a 后作宾语；decisive 是形容词“果断的”，decidedly 是副词。'
    ],
    m: [
      '把 decide 直接放在 a 后，忽略冠词后需要名词。',
      '把 decision 拼成 decideion 或 descision。'
    ],
    g: ['词形变化', '名词', 'make a decision'],
    c: '记住“make a decision = decide”；a/an 后接单数可数名词，先确定词性再拼写。'
  },
  {
    ch: 0, k: '词形变化：care → careless（形容词修饰名词）', t: 'f', d: 1,
    q: '用括号中所给词的适当形式填空：The driver was fined for his ______ (care) driving; he had run through a red light.',
    a: 'careless',
    e: [
      '空格修饰名词 driving，需要形容词；后文“闯了红灯”说明是粗心驾驶，故用 careless。',
      'care 是名词或动词；careful 意为“小心的”，与闯红灯的语境矛盾；carefully 是副词。'
    ],
    m: [
      '只根据 care 的常见派生词填 careful，忽略后文闯红灯说明是“粗心”。',
      '用副词 carefully 修饰 driving，忽略空格前有物主代词 his，需要形容词。'
    ],
    g: ['词形变化', '形容词', 'careless'],
    c: '先根据语境判断褒贬（闯红灯→粗心），再确定词性：his 后接形容词修饰 driving；care → careless（粗心）→ carelessly（副词）。'
  },
  {
    ch: 0, k: '词形变化：explain → explanation（a clear 后接名词）', t: 'f', d: 2,
    q: '用括号中所给词的适当形式填空：The new grammar rule needs a clear ______ (explain) before we apply it.',
    a: 'explanation',
    e: [
      'need 后需要名词作宾语，且空格前有 a clear 限定；explain 的名词形式是 explanation，意为“解释”。',
      'explain 是动词；explained 是过去式或过去分词；explaining 是动名词，不能用在 a clear 后作名词宾语。'
    ],
    m: [
      '用动词 explain 作 needs 的宾语，忽略 a clear 后需要名词。',
      '把 explanation 拼成 explaination，多写一个 i。'
    ],
    g: ['词形变化', '名词', 'explanation'],
    c: '注意 explain → explanation 的拼写变化（去掉 i）；a clear ______ 结构需要名词，意为“清楚的解释”。'
  },
  {
    ch: 0, k: '词形变化：invite → invitation（冠词后接名词）', t: 's', d: 1,
    q: 'I was happy to receive an ______ to attend the school art festival.',
    o: ['invitation', 'invite', 'inviting', 'invitational'], a: 0,
    e: [
      '冠词 an 后需要元音音素开头的名词，invitation 意为“邀请”，an invitation to attend... 符合句意。',
      'invite 是动词；inviting 是形容词“诱人的”或动名词；invitational 意为“邀请赛的”，不能构成 an invitational to attend。'
    ],
    m: [
      '看到 an 后直接填动词 invite，忽略冠词后需要名词。',
      '选择形容词 inviting，把“收到邀请”误解为“收到诱人的东西”。'
    ],
    g: ['词形变化', '名词', 'invitation'],
    c: 'invite（动词）→ invitation（名词）；“收到邀请”用 receive an invitation to do sth.，注意 invitation 的拼写与介词 to。'
  },
  {
    ch: 0, k: '词形变化：happy → happiness（介词后接名词）', t: 's', d: 1,
    q: 'The little boy’s face was filled with ______ when he saw his mother.',
    o: ['happiness', 'happy', 'happily', 'happen'], a: 0,
    e: [
      'be filled with 后需要名词作介词宾语，表示“充满幸福”，happy 的名词形式是 happiness。',
      'happy 是形容词；happily 是副词；happen 是动词。三者都不能作 with 的宾语。'
    ],
    m: [
      '空格前有 with 却填形容词 happy，忽略介词后要接名词。',
      '把 happy 变名词时漏掉 y→i 的变化，写成 happyness。'
    ],
    g: ['词形变化', '名词', 'happiness'],
    c: '介词 with 后接名词；happy → happiness（y 变 i 加 -ness），happily 是副词，注意区分词尾。'
  },
  {
    ch: 0, k: '词形变化：depend → dependent（be dependent on）', t: 's', d: 2,
    q: 'Whether the trip will be held is heavily ______ on the weather.',
    o: ['dependent', 'depend', 'dependence', 'dependently'], a: 0,
    e: [
      'be dependent on 是固定搭配，意为“取决于、依赖”，空格在 is 后需要形容词作表语，故用 dependent。',
      'depend 是动词；dependence 是名词；dependently 是副词，不能与 is 构成 be dependent on 这一结构。'
    ],
    m: [
      '看到 is 后就选动词 depend，忽略 be 后需要形容词作表语。',
      '选名词 dependence，把 be dependent on 与 depend on 的句型混淆。'
    ],
    g: ['词形变化', '形容词', 'be dependent on'],
    c: 'depend（动词）→ dependent（形容词）→ dependence（名词）；“取决于”用 be dependent on 或 depend on，注意 be 动词是否存在。'
  },
  {
    ch: 0, k: '词形变化：apply → application（application form）', t: 'f', d: 1,
    q: '用括号中所给词的适当形式填空：Applicants must submit their ______ (apply) forms before the end of this month.',
    a: 'application',
    e: [
      'application form 是固定搭配，意为“申请表”；空格修饰名词 forms，需要名词作定语，apply 的名词形式是 application。',
      'apply 是动词；applied 是过去式/过去分词或形容词“应用的”；applicant 意为“申请人”，applicant forms 不是“申请表”。'
    ],
    m: [
      '用动词 apply 直接修饰 forms，忽略名词作定语的需要。',
      '把 applicant（申请人）与 application（申请）混淆，写成 applicant forms。'
    ],
    g: ['词形变化', '名词', 'application form'],
    c: 'apply → application（申请，名词）→ applicant（申请人）；“申请表”是 application form，“申请信”是 application letter，注意与申请人区分。'
  },
  {
    ch: 0, k: '词形变化：strong → strengths（one of + 最高级 + 复数名词）', t: 'f', d: 2,
    q: '用括号中所给词的适当形式填空：One of her greatest ______ (strong) is her ability to stay calm under pressure.',
    a: 'strengths',
    e: [
      'one of + 最高级 + 复数名词，表示“最……的之一”；strong 的名词形式是 strength，此处需用复数 strengths。',
      'strength 意为“力量、长处”；strong 是形容词，strongly 是副词，strengthen 是动词，均不能作 one of 后面的名词。'
    ],
    m: [
      '填 strength 的单数形式，忽略 one of 后要接复数名词。',
      '把 strong 的名词形式拼错，如 strengthth 或 strenght。'
    ],
    g: ['词形变化', '名词复数', 'one of + 复数名词'],
    c: 'one of + the/形容词最高级 + 复数名词；strong → strength（名词）→ strengths（复数），注意拼写是 strength，不是 strenght。'
  },
  {
    ch: 0, k: '词形变化：safe → safety（for one’s safety）', t: 'f', d: 1,
    q: '用括号中所给词的适当形式填空：For your ______ (safe), please fasten your seat belt before the plane takes off.',
    a: 'safety',
    e: [
      'for one’s safety 是固定短语，意为“为了某人的安全”；your 后需要名词，safe 的名词形式是 safety。',
      'safe 是形容词，safely 是副词，save 是动词；三者都不能放在 your 后作介词 for 的宾语。'
    ],
    m: [
      '填形容词 safe，忽略 your 后需要名词。',
      '把 safety 拼成 safty 或 saftey。'
    ],
    g: ['词形变化', '名词', 'for one’s safety'],
    c: 'safe（形容词）→ safety（名词）→ safely（副词）；for one’s safety = 为了某人的安全，your 后必须接名词。'
  },
  {
    ch: 0, k: '词形变化：suggest → suggestion（可数名词）', t: 's', d: 1,
    q: 'Thank you for your helpful ______ about how to improve our notice board.',
    o: ['suggestion', 'suggest', 'suggestive', 'suggesting'], a: 0,
    e: [
      'your helpful 后需要名词，且 about 引出建议内容；suggest 的名词形式是 suggestion，a suggestion about... 符合句意。',
      'suggest 是动词；suggestive 是形容词“暗示的、引人联想的”；suggesting 是动名词，不能与 your helpful 搭配构成这里的名词中心词。'
    ],
    m: [
      '把动词 suggest 直接放在 your helpful 后，忽略形容词后需要名词。',
      '选形容词 suggestive，把“有用的建议”误解为“有暗示性的”。'
    ],
    g: ['词形变化', '名词', 'suggestion'],
    c: 'suggest（动词）→ suggestion（可数名词，建议）；“一条建议”是 a suggestion，“提出建议”是 make a suggestion。注意义项和词性。'
  },
  {
    ch: 0, k: '词形变化：able → ability（名词）', t: 's', d: 1,
    q: 'The course aims to develop students’ ______ to communicate in English.',
    o: ['ability', 'able', 'ably', 'enable'], a: 0,
    e: [
      'students’ 后需要名词，ability to do sth. 是固定搭配，意为“做某事的能力”，故用 ability。',
      'able 是形容词；ably 是副词；enable 是动词，都不能放在所有格 students’ 后作中心词。'
    ],
    m: [
      '看到 students’ 后直接填形容词 able，忽略所有格后需要名词。',
      '混淆 ability 与 able 的拼写，或误选动词 enable。'
    ],
    g: ['词形变化', '名词', 'ability'],
    c: 'able（形容词）→ ability（名词）→ enable（动词，使能够）；“做某事的能力”用 ability to do sth.，注意 to 后接动词原形。'
  },
  {
    ch: 0, k: '情态动词 could 表过去具备的能力', t: 's', d: 1,
    q: 'My little brother ______ swim across the pool when he was only six.',
    o: ['could', 'can', 'must', 'need'], a: 0,
    e: [
      'when he was only six 指过去，表示过去具备的能力用 could + 动词原形；could 是 can 的过去式。',
      'can 表现在的能力；must 表必须或肯定推测；need 作情态动词多用于否定句和疑问句，均不能表示过去的能力。'
    ],
    m: [
      '忽略 when he was only six 的过去时间，选现在时 can。',
      '把 could 只当作 can 的礼貌式，忽视它还能表示过去能力。'
    ],
    g: ['情态动词', 'could', '过去能力'],
    c: '表示过去具备的一般能力用 could；表示过去某次具体成功做到某事常用 was/were able to 或 managed to。先看时间状语。'
  },
  {
    ch: 0, k: '情态动词 needn’t 表“不必”', t: 's', d: 1,
    q: 'You ______ take your umbrella today; the sky is clear.',
    o: ['needn’t', 'mustn’t', 'can’t', 'wouldn’t'], a: 0,
    e: [
      '后半句“天空晴朗”说明没有必要带伞，needn’t + 动词原形表示“不必”，符合句意。',
      'mustn’t 表“禁止”；can’t 表“不能/不可能”；wouldn’t 表意愿的否定或过去将来，都不能表示“不必”。'
    ],
    m: [
      '把 needn’t（不必）与 mustn’t（禁止）混用，选 mustn’t。',
      '把 can’t 当作“不必”的意思，忽略它主要表能力或推测。'
    ],
    g: ['情态动词', 'needn’t', '不必与禁止'],
    c: 'needn’t do = don’t have to do（不必）；mustn’t do = 禁止；shouldn’t do = 不应该。先判断是“没有义务”还是“被禁止”。'
  },
  {
    ch: 0, k: '情态动词 must 表规定与义务', t: 's', d: 1,
    q: 'All visitors ______ show their ID cards before entering the research center.',
    o: ['must', 'may', 'could', 'would'], a: 0,
    e: [
      '句子陈述进入研究中心的明确规定，must 表“必须、务必”，语气最强，符合安全管理的规定语境。',
      'may 表许可或可能；could 表过去能力或委婉请求；would 表意愿或过去习惯，都不如 must 能表达强制性的规定。'
    ],
    m: [
      '把 may（可以）与 must（必须）混淆，选语气过弱的 may。',
      '把 could 当作 must 的委婉表达，忽略制度性规定需要明确的情态动词。'
    ],
    g: ['情态动词', 'must', '规定与义务'],
    c: '通告、规则中的“必须/务必”用 must；许可“可以”用 may/can；“建议”用 should。做情态动词题先判断语义功能。'
  },
  {
    ch: 0, k: '情态动词 May 表请求许可', t: 's', d: 1,
    q: '— ______ I use your phone for a moment? — Sure, go ahead.',
    o: ['May', 'Must', 'Need', 'Should'], a: 0,
    e: [
      '向对方请求许可常用 May I...?，答语 Sure, go ahead 表示同意，语气正式而有礼貌。',
      'Must I...? 问“我必须……吗”；Need I...? 问“我需要……吗”；Should I...? 问“我应该……吗”，都偏离“请求使用电话”的许可语境。'
    ],
    m: [
      '把 Must I...? 当作请求许可，忽略 must 也可以表“必须”。',
      '把 Should I...? 当作 May I...? 的礼貌说法，忽略两者语义不同。'
    ],
    g: ['情态动词', 'May I...?', '请求许可'],
    c: '请求许可用 May I...? / Can I...? / Could I...?；回答肯定常用 Sure./Go ahead./Of course.；Must/Should 的疑问句分别询问必要性和建议。'
  },
  {
    ch: 0, k: '情态动词 should 表建议', t: 's', d: 1,
    q: 'You look tired. You ______ take a short break.',
    o: ['should', 'must', 'may', 'need'], a: 0,
    e: [
      '看到对方疲倦，提出“应该休息一下”的建议，用 should + 动词原形最自然。',
      'must 语气过强，像命令；may 表许可或推测；need 作情态动词多用于否定和疑问，均不合建议的语境。'
    ],
    m: [
      '把“建议”用 must 表达，忽略 must 通常表强制。',
      '选 need，忽略 need 作情态动词时很少用于肯定建议。'
    ],
    g: ['情态动词', 'should', '提出建议'],
    c: 'should/ought to 表建议或义务；must 表必须；may 表许可/可能；need 多用于否定/疑问。语气的强弱要和语境匹配。'
  },
  {
    ch: 0, k: '情态动词 mustn’t 表禁止', t: 's', d: 1,
    q: 'Students ______ use mobile phones during the exam.',
    o: ['mustn’t', 'needn’t', 'wouldn’t', 'couldn’t'], a: 0,
    e: [
      '考试期间使用手机属于被禁止的行为，mustn’t 表“禁止、不许”，符合考场规则的语气。',
      'needn’t 表“不必”；wouldn’t 表意愿的否定或过去将来；couldn’t 表过去不能或推测，都不能表达规则的禁止。'
    ],
    m: [
      '把 needn’t（不必）当作“不能”，忽视考场手机是“禁止使用”。',
      '把 couldn’t（不能）当作禁止，忽略它主要表能力或推测的否定。'
    ],
    g: ['情态动词', 'mustn’t', '禁止'],
    c: 'mustn’t = 禁止；needn’t = 不必；can’t = 不能（能力/可能性）。考场、图书馆等规则中的“禁止”通常用 mustn’t 或 be not allowed to。'
  },
  {
    ch: 0, k: '固定搭配：take part in 参加活动', t: 's', d: 1,
    q: 'More than fifty students ______ in the English speech contest last week.',
    o: ['took part', 'joined', 'attended', 'took place'], a: 0,
    e: [
      'take part in + 活动，意为“参加”；last week 指过去，故用过去式 took part，与后面的 in 搭配。',
      'joined 后接组织或人群（join the club/join us），join in 才可接活动；attended 是及物动词，后直接接活动，不与 in 搭配；took place 意为“发生”，不及物，不能以学生作主语。'
    ],
    m: [
      '选 joined，但 joined 后一般不接 in + 活动（join in 可以，join 不行）。',
      '把 took place（发生）与 took part in（参加）混用。'
    ],
    g: ['固定搭配', 'take part in', '短语动词'],
    c: 'take part in + 活动 = 参加；join + 组织/人；join in + 活动；attend + 会议/婚礼/课。注意空格后的介词 in 和空格前的学生作主语。'
  },
  {
    ch: 0, k: '短语动词：look after 照看', t: 's', d: 1,
    q: 'Would you please ______ my dog while I am away on business?',
    o: ['look after', 'look for', 'look up', 'look at'], a: 0,
    e: [
      'look after 意为“照看、照顾”，与 my dog 搭配，符合“出差时帮忙照看狗”的请求。',
      'look for 意为“寻找”；look up 意为“查阅、拜访”；look at 意为“看”，都不符合照顾宠物的语境。'
    ],
    m: [
      '把 look after 与 look at 混用，只看到“看”就选 look at。',
      '把 look for（寻找）当作“照顾”，忽略狗并不是丢失的。'
    ],
    g: ['固定搭配', 'look after', '短语动词'],
    c: 'look after = take care of 照顾；look for 寻找；look up 查阅；look out 小心；look through 浏览。把 look 短语按小品词意义分组记忆。'
  },
  {
    ch: 0, k: '短语动词：give up doing 放弃做某事', t: 's', d: 1,
    q: 'He did not ______ trying until he finally passed the driving test.',
    o: ['give up', 'give away', 'give out', 'give in'], a: 0,
    e: [
      'give up doing sth. 意为“放弃做某事”，give up trying 即“放弃尝试”；did not 后接动词原形。',
      'give away 意为“赠送、泄露”；give out 意为“分发、耗尽”；give in 意为“屈服”，后不接 trying，且语义不符。'
    ],
    m: [
      '选 give in，但 give in 是不及物的“屈服”，后面不能直接接 trying。',
      '把 give up 与 give out 混淆，误以为 give out 是“放弃”。'
    ],
    g: ['固定搭配', 'give up', '动名词'],
    c: 'give up + (doing) sth. = 放弃；give up 后接动词时用动名词；give in = 屈服（不及物）；give out = 分发/用完；give away = 赠送/泄露。'
  },
  {
    ch: 0, k: '固定搭配：make up one’s mind 下定决心', t: 's', d: 1,
    q: 'After visiting two universities, she finally ______ to study nursing.',
    o: ['made up her mind', 'made up her thought', 'took up her mind', 'kept up her mind'], a: 0,
    e: [
      'make up one’s mind to do sth. 是固定搭配，意为“下定决心做某事”，与主语 she 对应用 her mind，过去式 made。',
      '英语中没有 make up one’s thought、take up one’s mind 或 keep up one’s mind 这样的搭配。'
    ],
    m: [
      '受汉语“想法”影响，把 mind 写成 thought，造出 made up her thought。',
      '把 make up one’s mind 与 make a decision 的搭配混成 take up her mind。'
    ],
    g: ['固定搭配', 'make up one’s mind', '动词短语'],
    c: 'make up one’s mind to do sth. = decide to do sth.；注意 mind 前用形容词性物主代词（my/your/her），to 后接动词原形。'
  },
  {
    ch: 0, k: '短语动词：put off 推迟', t: 's', d: 1,
    q: 'The outdoor concert had to be ______ because of the heavy rain.',
    o: ['put off', 'put on', 'put out', 'put up'], a: 0,
    e: [
      'put off 意为“推迟”，had to be put off 是“不得不被推迟”，与 because of the heavy rain 的因果逻辑一致。',
      'put on 意为“穿上、上演”；put out 意为“扑灭”；put up 意为“张贴、搭建、提高”，都不符合“因大雨推迟”的语境。'
    ],
    m: [
      '把 put off（推迟）与 put out（扑灭）混淆，选 put out。',
      '忽略空格前的 be，put on 虽可表示“上演”，但大雨不会使演出被上演。'
    ],
    g: ['固定搭配', 'put off', '被动语态'],
    c: 'put off = 推迟（后接名词或动名词）；put on = 穿上/上演；put out = 扑灭；put up = 举起/张贴/搭建；put away = 收好。'
  },
  {
    ch: 0, k: '短语动词：run out of 用完', t: 's', d: 1,
    q: 'We had to stop the experiment because we had ______ the special paper.',
    o: ['run out of', 'run out', 'run into', 'run over'], a: 0,
    e: [
      'run out of sth. 意为“用完某物”，后面接宾语 the special paper；had 后接过去分词 run，构成过去完成时。',
      'run out 表示“用完”时是不及物的，后面不能接宾语；run into 意为“偶然遇到、撞上”；run over 意为“碾过、溢出”，均不符合。'
    ],
    m: [
      '只写 run out，忽略后面还有宾语 the special paper，需要加 of。',
      '把 run out of 与 run into 混淆，选 run into。'
    ],
    g: ['固定搭配', 'run out of', '过去完成时'],
    c: 'run out of + 宾语 = 用完某物（人作主语）；run out = 用完（物作主语）；run into = 偶遇/撞上；run over = 碾过。看主语和后面有没有宾语。'
  },
  {
    ch: 0, k: '短语动词：look up 查阅', t: 's', d: 1,
    q: 'If you do not know the word, you can ______ it in the dictionary.',
    o: ['look up', 'look for', 'look after', 'look through'], a: 0,
    e: [
      'look up 意为“查阅（词典、资料等）”，look it up in the dictionary 即“在词典里查它”，代词 it 放在 look 和 up 之间。',
      'look for 意为“寻找”；look after 意为“照顾”；look through 意为“浏览”，都不符合“在词典中查单词”的语境。'
    ],
    m: [
      '受汉语“查词典”影响选 look for，忽略 look for 是“寻找”。',
      '选 look after，把“查阅”与“照顾”混淆。'
    ],
    g: ['固定搭配', 'look up', '代词位置'],
    c: 'look up = 查阅（代词宾语放中间：look it up）；look for = 寻找；look after = 照顾；look through = 浏览。注意“动词 + 副词”短语中代词放中间。'
  },
  {
    ch: 0, k: '固定搭配：be responsible for 对……负责', t: 'f', d: 1,
    q: '用适当的介词填空：The class monitor is responsible ______ keeping the classroom clean.',
    a: 'for',
    e: [
      'be responsible for (doing) sth. 是固定搭配，意为“对（做）某事负责”，for 后接动名词 keeping。',
      'responsible 不与 of、to、with 构成“对……负责”的搭配；be responsible to sb. 表示“对某人负责”，后面应接人。'
    ],
    m: [
      '受汉语“对……负责”影响填 of，误用 be responsible of。',
      '把 responsible 与 reply 等词的介词搭配混淆，填 to 后接 keeping。'
    ],
    g: ['介词', 'be responsible for', '固定搭配'],
    c: 'be responsible for sth./doing sth. = 对……负责；be responsible to sb. = 对某人负责。注意 for 后接事物或动名词，to 后接人。'
  },
  {
    ch: 0, k: '固定搭配：pay attention to 注意', t: 'f', d: 1,
    q: '用适当的介词填空：Please pay attention ______ the safety instructions before the experiment.',
    a: 'to',
    e: [
      'pay attention to sth. 是固定搭配，意为“注意某事”，to 是介词，后接名词 the safety instructions。',
      'attention 不与 on、for、at 构成“注意”的搭配。'
    ],
    m: [
      '受汉语“把注意力放在……上”影响填 on，误用 pay attention on。',
      '把 attention 与 attend 的搭配混淆，填 for 或 at。'
    ],
    g: ['介词', 'pay attention to', '固定搭配'],
    c: 'pay attention to + 名词/动名词 = 注意……；同义结构有 take notice of、focus on。注意 to 是介词，后接动词时要用 -ing。'
  },
  {
    ch: 0, k: '固定搭配：prefer doing A to doing B', t: 's', d: 2,
    q: 'My roommate prefers reading novels ______ watching short videos.',
    o: ['to', 'than', 'from', 'with'], a: 0,
    e: [
      'prefer doing A to doing B 是固定结构，意为“比起做 B 更喜欢做 A”，此处用 to 连接两个动名词。',
      'prefer 不与 than、from、with 构成这里的搭配；若要用 than，结构应为 prefer to do A rather than do B。'
    ],
    m: [
      '把 prefer...to... 与 would rather...than... 混用，选 than。',
      '受汉语“比起”影响用 from，忽略 prefer 的固定介词是 to。'
    ],
    g: ['固定搭配', 'prefer...to...', '动名词'],
    c: 'prefer doing A to doing B = 比起 B 更喜欢 A；prefer to do A rather than do B 是另一结构。注意 to 在这里是介词，后接动名词。'
  },
  {
    ch: 0, k: '固定结构：would rather do A than do B', t: 's', d: 2,
    q: 'I would rather walk home ______ wait for the crowded bus.',
    o: ['than', 'to', 'then', 'from'], a: 0,
    e: [
      'would rather do A than do B 表示“宁愿做 A 而不愿做 B”，than 后接动词原形 wait，与 walk 并列。',
      'to 不能用于 would rather...than... 的 than 位置；then 是副词“然后”；from 是介词，均不能构成该比较结构。'
    ],
    m: [
      '把 would rather...than... 与 prefer...to... 混用，选 to。',
      '把 than 与 then 拼写混淆，选 then。'
    ],
    g: ['固定结构', 'would rather...than...', '平行结构'],
    c: 'would rather do A than do B = 宁愿做 A 而不愿做 B；would rather + 从句时用过去式表虚拟。注意 than 后与 rather 后动词形式并列。'
  },
  {
    ch: 0, k: '固定搭配：suggest doing sth.', t: 'f', d: 1,
    q: '用括号中所给动词的适当形式填空：The doctor suggested ______ (eat) more vegetables and taking regular exercise.',
    a: 'eating',
    e: [
      'suggest doing sth. 表示“建议做某事”，suggest 后接动名词作宾语；and 后 taking 也提示空格应为 -ing 形式，故填 eating。',
      'suggest 不能直接接不定式 to eat，也不能接动词原形 eat；若用 that 从句，应为 suggested that he (should) eat...。'
    ],
    m: [
      '受汉语“建议去吃”影响填 to eat，忽略 suggest 后不能直接接不定式。',
      '填 eat，忽略 suggest 后动词作宾语要用动名词。'
    ],
    g: ['固定搭配', 'suggest doing', '动名词'],
    c: 'suggest doing sth. = 建议做某事；suggest that sb. (should) do sth. = 建议某人做某事；不可说 suggest sb. to do sth.。同类动词还有 advise doing（建议做）等。'
  },
  {
    ch: 0, k: '固定搭配：insist on doing', t: 's', d: 1,
    q: 'The customers insisted ______ speaking to the manager.',
    o: ['on', 'in', 'to', 'for'], a: 0,
    e: [
      'insist on doing sth. 是固定搭配，意为“坚持做某事”，on 是介词，后接动名词 speaking。',
      'insist 不与 in、to、for 构成“坚持做某事”的搭配；insist that... 后接从句是另一结构。'
    ],
    m: [
      '受汉语“坚持要”影响填 to，误用 insist to do。',
      '把 insist on 与 be interested in 等搭配混淆，填 in。'
    ],
    g: ['介词', 'insist on', '固定搭配'],
    c: 'insist on/upon doing sth. = 坚持做某事；insist that + 从句 = 坚持说/坚持要求。注意介词搭配与从句结构的区别。'
  }
]

// 一、词汇与语法：基础从句与虚拟语气（其余基础句法在语法进阶中覆盖）
const vocabC = [
  {
    ch: 0, k: '宾语从句：what 在从句中作 meant 的宾语', t: 's', d: 2,
    q: 'I could not understand ______ the speaker meant by that example.',
    o: ['what', 'that', 'which', 'how'], a: 0,
    e: [
      '空格引导宾语从句，同时在从句中作 meant 的宾语：meant what by that example。what 能在从句中充当成分，意为“什么”。',
      'that 引导宾语从句时不作成分，但 meant 后缺少宾语；which 需在有限范围内选择且后接名词；how 是方式副词，不能作 meant 的宾语。'
    ],
    m: [
      '看到宾语从句就填 that，忽略 meant 后缺宾语。',
      '把 what 与 how 混淆，以为 how 可以作 meant 的宾语。'
    ],
    g: ['宾语从句', 'what', '连接代词'],
    c: '选择宾语从句连接词时，先看从句是否缺成分：缺主语、宾语或表语用 what/who 等；不缺成分、只起连接作用用 that；表“是否”用 whether/if。'
  },
  {
    ch: 0, k: '主语从句：句首用 Whether 不用 If', t: 's', d: 2,
    q: '______ or not we can finish the project on time depends on everyone’s effort.',
    o: ['Whether', 'If', 'That', 'What'], a: 0,
    e: [
      '句首引导主语从句且后面有 or not，表示“是否”，应用 Whether，构成 Whether or not we can finish... 作主语。',
      'If 一般不能引导位于句首的主语从句；That 引导主语从句时不作成分且不能与 or not 搭配表“是否”；What 需要在从句中充当主语或宾语，而本从句成分完整。'
    ],
    m: [
      '看到“是否”就选 If，忽略句首主语从句通常用 Whether。',
      '把 Whether...or not 与 that 从句混淆，选 That。'
    ],
    g: ['主语从句', 'whether', '连接词'],
    c: '主语从句位于句首表“是否”用 whether，不用 if；if 只引导宾语从句或条件状语从句。看到 or not 更应优先考虑 whether。'
  },
  {
    ch: 0, k: '定语从句：先行词为地点且从句缺地点状语用 where', t: 's', d: 2,
    q: 'This is the village ______ my grandparents spent most of their lives.',
    o: ['where', 'which', 'that', 'when'], a: 0,
    e: [
      '先行词 the village 是地点，从句 my grandparents spent most of their lives 成分完整，缺地点状语 in the village，故用关系副词 where。',
      'which/that 是关系代词，需在从句中作主语或宾语，而本从句不缺主语或宾语；when 指时间，不能引导地点先行词。若用 which，应为 in which。'
    ],
    m: [
      '看到 village 就用 which，忽略从句本身不缺主语或宾语，缺的是地点状语。',
      '把 where 与 when 混用，选 when。'
    ],
    g: ['定语从句', 'where', '关系副词'],
    c: '选关系词时先看从句缺什么：缺主语/宾语用 which/that/who；缺状语用 where/when/why。地点先行词且从句成分完整，选 where（= in which）。'
  },
  {
    ch: 0, k: '条件状语从句：unless 表“除非”', t: 's', d: 2,
    q: 'You will not pass the interview ______ you prepare for it carefully.',
    o: ['unless', 'if', 'because', 'although'], a: 0,
    e: [
      '句意为“除非你认真准备，否则不会通过面试”。unless 相当于 if...not，引导否定条件的从句，符合逻辑。',
      'if 会变成“如果你认真准备，就不会通过”，与常理相反；because 表原因；although 表让步，都不能构成合理的条件关系。'
    ],
    m: [
      '把 unless 与 if 混为一谈，忽略 unless 本身含否定意义。',
      '受“如果认真准备就会通过”的正面逻辑影响，选 if。'
    ],
    g: ['条件状语从句', 'unless', '连词'],
    c: 'unless = if...not（除非）；使用时要检查主从句的逻辑关系。把 unless 换成 if...not 读一遍，看句意是否通顺。'
  },
  {
    ch: 0, k: 'wish 后的虚拟语气：与现在事实相反', t: 's', d: 2,
    q: 'I wish I ______ more time to prepare for the speech contest.',
    o: ['had', 'have', 'will have', 'am having'], a: 0,
    e: [
      'wish 后的宾语从句表示与现在事实相反的愿望时，用一般过去时；have 的过去式是 had，故用 had。',
      'have 是一般现在时，will have 是一般将来时，am having 是现在进行时，都不能表示与现在事实相反的虚拟。'
    ],
    m: [
      '把 wish 后的从句当作普通宾语从句，用一般现在时 have。',
      '知道要用虚拟语气，却误用 would have 或 had had。'
    ],
    g: ['虚拟语气', 'wish', '与现在事实相反'],
    c: 'wish + 从句：与现在相反用一般过去时（be 常用 were）；与过去相反用过去完成时；与将来相反用 would/could + 动词原形。'
  }
]

// 一、词汇与语法：多项选择题组
const vocabMulti = [
  {
    ch: 0, k: '时态辨错：现在完成时不能与明确过去时间状语连用', t: 'm', d: 2,
    q: 'A student is proofreading a diary entry. Which TWO sentences are grammatically correct?',
    o: [
      'I have seen the film last night.',
      'I saw the film last night.',
      'She has finished her homework two hours ago.',
      'She finished her homework two hours ago.'
    ],
    a: [1, 3],
    e: [
      '一般过去时与明确过去时间状语 last night、two hours ago 连用，表示过去某个时间完成的动作，故含 saw、finished 的两句正确。',
      '现在完成时强调过去动作对现在的影响，不能与 last night、two hours ago 这类明确的过去时间状语连用，故含 have seen、has finished 的两句错误。'
    ],
    m: [
      '看到 last night、two hours ago 仍选现在完成时。',
      '把“动作已完成”一律等同于现在完成时，忽略明确过去时间状语。'
    ],
    g: ['时态辨错', '现在完成时', '一般过去时'],
    c: '看到 last night、yesterday、two hours ago 等明确过去时间，直接用一般过去时；现在完成时不与这些状语连用。'
  },
  {
    ch: 0, k: '主谓一致辨错：the list of 与 the number of', t: 'm', d: 2,
    q: 'A teacher is checking a notice about a scholarship. Which TWO sentences are grammatically correct?',
    o: [
      'The list of names is on the desk.',
      'The list of names are on the desk.',
      'The number of applicants have increased.',
      'The number of applicants has increased.'
    ],
    a: [0, 3],
    e: [
      'the list 的中心词是单数 list，of names 是后置定语，故谓语用 is；the number of 的中心词是单数 number，谓语用 has increased。这两句正确。',
      '把 names 或 applicants 当作主语中心词，会误用复数谓语 are、have；这两句主谓不一致。'
    ],
    m: [
      '看到 of 后的复数名词就选复数谓语。',
      '混淆 the number of 与 a number of 的主谓一致。'
    ],
    g: ['主谓一致辨错', 'the number of', '中心词'],
    c: '先去掉 of 短语找中心词：the list of... → list 单数；the number of... → number 单数；a number of... → 谓语复数。'
  },
  {
    ch: 0, k: '冠词辨错：a useful 与 play the violin', t: 'm', d: 2,
    q: 'A student is checking an English composition. Which TWO sentences use articles correctly?',
    o: [
      'He bought an useful dictionary for his sister.',
      'He bought a useful dictionary for his sister.',
      'The girl played the violin at the school concert.',
      'The girl played violin at the school concert.'
    ],
    a: [1, 2],
    e: [
      'useful 虽以元音字母 u 开头，但读音以辅音 /juː/ 开始，应用 a；西洋乐器前用 the，play the violin 正确。这两句冠词使用正确。',
      'an useful 只看字母不看读音；play violin 漏掉乐器前的 the。这两句错误。'
    ],
    m: [
      '以字母 u 判断 a/an，忽略 useful 的读音以辅音开头。',
      '忘记 play + 乐器需要 the。'
    ],
    g: ['冠词辨错', 'a/an', 'play the violin'],
    c: '判断 a/an 要看读音；play + 西洋乐器用 the，play + 球类不加冠词。'
  },
  {
    ch: 0, k: '介词辨错：at 8:00 与 arrive at the airport', t: 'm', d: 2,
    q: 'Which TWO sentences use prepositions correctly?',
    o: [
      'The lecture will begin on 8:00 a.m. tomorrow.',
      'The lecture will begin at 8:00 a.m. tomorrow.',
      'We arrived in the airport half an hour early.',
      'We arrived at the airport half an hour early.'
    ],
    a: [1, 3],
    e: [
      '具体时刻 8:00 前用 at；arrive at 用于较小地点（airport、station、school），故这两句介词正确。',
      'on 用于具体某天而不是时刻；arrive in 用于大地点（城市、国家），机场通常用 arrive at。这两句错误。'
    ],
    m: [
      '把 at 与 on 的时间用法混用。',
      '认为 arrive in 可以接机场。'
    ],
    g: ['介词辨错', 'at 时刻', 'arrive at'],
    c: '时间：at 时刻、on 某天、in 月/年/季节；地点：arrive at 小地点、arrive in 大地点。'
  },
  {
    ch: 0, k: '词形辨错：形容词修饰名词与 -ed 形容词', t: 'm', d: 2,
    q: 'A student is checking a description of a school trip. Which TWO sentences use word forms correctly?',
    o: [
      'The teacher spoke highly of her creative idea.',
      'The teacher spoke highly of her creatively idea.',
      'The students were excited about the coming trip.',
      'The students were exciting about the coming trip.'
    ],
    a: [0, 2],
    e: [
      'creative 是形容词，修饰名词 idea；excited 描述学生的感受，表示“感到兴奋的”，故这两句正确。',
      'creatively 是副词，不能修饰名词 idea；exciting 意为“令人兴奋的”，主语通常是物或事件，不能描述 the students 的感受。'
    ],
    m: [
      '用副词 creatively 修饰名词 idea。',
      '把 excited 与 exciting 的 -ed/-ing 用法混淆。'
    ],
    g: ['词形辨错', '形容词', '-ed/-ing 形容词'],
    c: '修饰名词用形容词；-ed 形容词多描述人的感受，-ing 形容词多描述事物“令人……的”。'
  },
  {
    ch: 0, k: '情态动词辨错：mustn’t 与 don’t have to', t: 'm', d: 2,
    q: 'A teacher is explaining laboratory rules. Which TWO sentences are both grammatically and logically correct?',
    o: [
      'You mustn’t bring food into the chemistry lab.',
      'You mustn’t to bring food into the chemistry lab.',
      'You don’t have to bring food into the chemistry lab; lunch will be provided.',
      'You don’t have to bring food into the chemistry lab; it is not allowed.'
    ],
    a: [0, 2],
    e: [
      'mustn’t 后接动词原形，表示“禁止”，mustn’t bring 正确；don’t have to 表示“不必”，后半句 lunch will be provided 说明不必带，逻辑通顺，故这两句正确。',
      'mustn’t 后误加 to（mustn’t to bring）；don’t have to 与 it is not allowed（不允许）语义冲突，前者说“不必”，后者说“禁止”，逻辑不一致。'
    ],
    m: [
      '在 mustn’t 后误加 to。',
      '把 don’t have to（不必）与 mustn’t（禁止）混用。'
    ],
    g: ['情态动词辨错', 'mustn’t', 'don’t have to'],
    c: 'mustn’t do = 禁止；don’t have to do = 不必。情态动词后接动词原形，不能加 to。'
  },
  {
    ch: 0, k: '固定搭配辨错：take part in 与 be responsible for', t: 'm', d: 2,
    q: 'A student is checking a volunteer application letter. Which TWO sentences use collocations correctly?',
    o: [
      'We took part in the school volunteer activity.',
      'We took part the school volunteer activity.',
      'She is responsible for organizing the meeting.',
      'She is responsible to organizing the meeting.'
    ],
    a: [0, 2],
    e: [
      'take part in 是固定搭配，后接活动；be responsible for doing sth. 表示“负责做某事”，for 后接动名词 organizing。这两句正确。',
      'take part 后漏掉介词 in；be responsible to 后应接人，不接动名词 organizing。这两句错误。'
    ],
    m: [
      '把 take part 当成及物短语，漏掉 in。',
      '把 be responsible for 与 be responsible to 混用。'
    ],
    g: ['固定搭配辨错', 'take part in', 'be responsible for'],
    c: 'take part in + 活动；be responsible for + 事物/动名词；be responsible to + 人。'
  },
  {
    ch: 0, k: '定语从句辨错：which 作宾语与 where 作地点状语', t: 'm', d: 2,
    q: 'Which TWO sentences contain correct relative clauses?',
    o: [
      'The book which I borrowed from the library is very useful.',
      'The book what I borrowed from the library is very useful.',
      'This is the room where we held the class meeting.',
      'This is the room which we held the class meeting.'
    ],
    a: [0, 2],
    e: [
      '先行词 the book 指物，关系代词 which 在从句中作 borrowed 的宾语，可省略但用 which 正确；先行词 the room 是地点，从句缺地点状语 in the room，用关系副词 where 正确。',
      'what 不能引导有先行词的定语从句；用 which 时，定语从句 we held the class meeting 缺少地点状语，应为 in which。这两句错误。'
    ],
    m: [
      '用 what 引导定语从句。',
      '地点先行词后直接用 which，漏掉介词 in。'
    ],
    g: ['定语从句辨错', 'which', 'where'],
    c: '先行词后是否用 which/what：有先行词用 which，不用 what；从句缺状语时用 where（= in which）。'
  },
  {
    ch: 0, k: '虚拟语气辨错：suggest that 与 if I were', t: 'm', d: 2,
    q: 'Which TWO sentences use the subjunctive mood correctly?',
    o: [
      'I suggest that she takes the earlier bus.',
      'I suggest that she take the earlier bus.',
      'If I am you, I would apologize to her.',
      'If I were you, I would apologize to her.'
    ],
    a: [1, 3],
    e: [
      'suggest 表“建议”时，that 从句用 (should) + 动词原形，故 she take 正确；与现在事实相反的 if 条件句，be 动词惯用 were，故 If I were you 正确。',
      'suggest 从句用 takes 是陈述语气；与现在事实相反的虚拟条件句用 am 是错误的，应用 were。'
    ],
    m: [
      '在 suggest 后的 that 从句中用第三人称单数 takes。',
      '在虚拟条件句中用 am 而不是 were。'
    ],
    g: ['虚拟语气辨错', 'suggest that', 'if I were'],
    c: '建议/要求/命令类动词后的 that 从句用 (should) + 动词原形；与现在事实相反的 if 从句中 be 动词常用 were。'
  },
  {
    ch: 0, k: '非谓语辨错：现在分词作定语与过去分词作状语', t: 'm', d: 2,
    q: 'Which TWO sentences use non-finite verbs correctly?',
    o: [
      'The boy sitting by the window is my cousin.',
      'The boy sat by the window is my cousin.',
      'Seen from the hill, the town looks beautiful.',
      'Seeing from the hill, the town looks beautiful.'
    ],
    a: [0, 2],
    e: [
      'the boy 与 sit 是主动关系，用现在分词 sitting 作后置定语；the town 与 see 是被动关系，用过去分词 Seen 作状语。这两句正确。',
      'sat 是谓语动词的过去式，不能直接作后置定语；Seeing 表主动，城镇不能主动“看”，与主句主语 the town 的逻辑关系不符。'
    ],
    m: [
      '用谓语过去式 sat 作后置定语。',
      '判断分词时忽略主句主语 town 与 see 的被动关系，用 Seeing。'
    ],
    g: ['非谓语辨错', '现在分词定语', '过去分词状语'],
    c: '先找逻辑主语，再判断主动/被动：主动用现在分词，被动用过去分词；分词短语的逻辑主语要与主句主语一致。'
  }
]

// 二、语法进阶：非谓语动词
const grammarA = [
  {
    ch: 1, k: '非谓语：现在分词完成式作状语', t: 's', d: 2,
    q: '______ all his homework, the boy went out to play basketball.',
    o: ['Having finished', 'Finished', 'To finish', 'Finish'], a: 0,
    e: [
      '“完成作业”发生在“出去打球”之前，且 the boy 与 finish 是主动关系，用现在分词的完成式 Having finished 作时间状语。',
      'Finished 是过去分词，表被动；To finish 表目的；Finish 是动词原形，均不能表示主动且先于主句动作发生。'
    ],
    m: [
      '只按主动关系选 Finishing，忽略“完成作业”先于“出去打球”，需用完成式。',
      '把 Finished 当作 Having finished 的省略，忽略语法上此处应使用完成式。'
    ],
    g: ['非谓语动词', '现在分词完成式', '时间状语'],
    c: '分词作状语时先判断逻辑主语的主动/被动：主动用 -ing，被动用 -ed；再判断动作是否先于主句谓语发生，若是主动且先发生，用 Having done。'
  },
  {
    ch: 1, k: '非谓语：过去分词作原因状语（be encouraged by）', t: 'f', d: 2,
    q: '用括号中所给词的适当形式填空：______ (encourage) by the teacher’s words, the students felt more confident about the project.',
    a: 'Encouraged',
    e: [
      '句首空格与主句主语 the students 构成逻辑上的被动关系：学生“被老师的话鼓励”。过去分词 Encouraged 作原因状语，相当于 Because they were encouraged by...。',
      '现在分词 Encouraging 表主动；To encourage 表目的；句首用 Encourage 原形也不能作状语。注意句首首字母大写。'
    ],
    m: [
      '忽略 the students 是“被鼓励”的对象，填现在分词 Encouraging。',
      '想到“被鼓励”但选 To encourage，把原因状语误作目的状语。'
    ],
    g: ['非谓语动词', '过去分词作状语', '被动关系'],
    c: '句首分词状语的逻辑主语是主句主语。先问“主语与动词是主动还是被动”，被动用过去分词；再检查是否需要首字母大写。'
  },
  {
    ch: 1, k: '非谓语：现在分词作伴随状语', t: 'f', d: 2,
    q: '用括号中所给词的适当形式填空：The teacher entered the classroom, ______ (carry) a pile of test papers in her hands.',
    a: 'carrying',
    e: [
      '空格作伴随状语，主句主语 The teacher 与 carry 是主动关系，用现在分词 carrying，表示“手里拿着……走进教室”。',
      'carried 是过去分词，表被动；to carry 表目的；carry 是动词原形，均不能作这里的伴随状语。'
    ],
    m: [
      '看到逗号后就用过去分词 carried，忽略老师与 carry 是主动关系。',
      '填 to carry，把它误解为原因状语，忽略手中拿着试卷是伴随动作。'
    ],
    g: ['非谓语动词', '现在分词', '伴随状语'],
    c: '伴随状语常用现在分词，且逻辑主语与主句主语一致；同时判断主动/被动：主动用 -ing，被动用 -ed。'
  },
  {
    ch: 1, k: '独立主格结构：Weather permitting', t: 'f', d: 3,
    q: '用括号中所给词的适当形式填空：Weather ______ (permit), we will hold the sports meeting in the playground tomorrow.',
    a: 'permitting',
    e: [
      '逗号前是独立主格结构：Weather 是 permit 的逻辑主语，天气“允许”是主动关系，用现在分词 permitting，构成 Weather permitting（如果天气允许）。',
      'permit 是谓语动词原形，不能放在独立主格中；permitted 表被动；to permit 也不符合独立主格结构。'
    ],
    m: [
      '填 permits，把它当作完整句子，导致逗号连接两个句子，且缺少连词。',
      '填 permitted，忽略 Weather 与 permit 是主动关系。'
    ],
    g: ['独立主格', '现在分词', 'Weather permitting'],
    c: '独立主格 = 名词/代词 + 非谓语；逻辑主语与动词主动用 -ing、被动用 -ed。Weather permitting = If weather permits。'
  },
  {
    ch: 1, k: 'with 复合结构：with + 宾语 + 过去分词', t: 'f', d: 2,
    q: '用适当的介词填空（从 with、as、for、since 中选择）：______ all the preparations made, the volunteers set off for the village.',
    a: 'With',
    e: [
      'with + 宾语 + 宾语补足语可构成复合结构；all the preparations 与 make 是被动关系，made 为过去分词，with all the preparations made 意为“一切准备就绪后”。',
      'As、For、Since 都不能构成“介词 + 宾语 + 过去分词”的复合结构；若用 As 则需要接完整从句（As all the preparations were made）。'
    ],
    m: [
      '受汉语“当……时”影响填 As，但 As 后需要完整从句，不能用 made 直接作谓语。',
      '填 For 或 Since，忽略 with 复合结构的固定用法。'
    ],
    g: ['with 复合结构', '过去分词', '介词'],
    c: 'with + 宾语 + doing（主动/进行）/ done（被动/完成）/ to do（将来）是常见复合结构；先判断宾语与动词的关系，再检查介词。'
  },
  {
    ch: 1, k: '不定式完成式：seems to have done', t: 's', d: 2,
    q: 'The old man seems ______ a lot of photographs during his journey in Xinjiang last year.',
    o: ['to have taken', 'to take', 'taking', 'to be taking'], a: 0,
    e: [
      'last year 说明拍照发生在过去，且先于“现在看起来”这一判断；用不定式完成式 to have taken 表示动作已完成。',
      'to take 是一般式，通常指现在或将来；taking 不能直接接在 seems 后作表语；to be taking 表示正在进行，与 last year 不符。'
    ],
    m: [
      '忽略 last year 的过去时间，选 to take。',
      '知道动作已发生，却写成 to took 或 having taken，不熟悉不定式完成式的结构。'
    ],
    g: ['非谓语动词', '不定式完成式', 'seem to do'],
    c: 'seem/appear + to do：动作与谓语同时或之后用一般式；动作先于谓语用完成式 to have done；被动用 to be done。'
  },
  {
    ch: 1, k: '动名词完成被动式作状语：Not having been invited', t: 's', d: 3,
    q: '______ to the party, she decided to stay at home and read.',
    o: ['Not having been invited', 'Not having invited', 'Not invite', 'Not to invite'], a: 0,
    e: [
      'she 与 invite 是被动关系，且“没有被邀请”发生在“决定待在家里”之前，用现在分词完成被动式 Not having been invited 作原因状语。',
      'Not having invited 是主动形式，意思变成“她没有邀请别人”；Not invite 是动词原形；Not to invite 表目的，均不符合。'
    ],
    m: [
      '忽略“她”是被邀请的对象，误用主动式 Not having invited。',
      '只想到被动，写成 Not been invited 这样的不完整形式。'
    ],
    g: ['非谓语动词', '完成被动式', '原因状语'],
    c: '现在分词完成被动式结构为 having been + 过去分词；否定词 not 放在 having 前。先判断主动/被动，再判断动作先后。'
  },
  {
    ch: 1, k: '不定式的被动式：be expected to be done', t: 'f', d: 2,
    q: '用括号中所给动词的适当形式填空：The new library is expected ______ (complete) by the end of this year.',
    a: 'to be completed',
    e: [
      '主语 The new library 与 complete 是被动关系，expect 的被动结构 is expected 后接不定式，故用 to be completed；by the end of this year 表示将来的截止时间。',
      'to complete 是主动式，图书馆不能自己完成自己；completing 不能接在 is expected 后；completed 也不能构成 expect to do 的结构。'
    ],
    m: [
      '填 to complete，忽略图书馆是“被建成”的。',
      '忘记 is expected to do 的被动形式为 to be done，写成 to be complete。'
    ],
    g: ['非谓语动词', '不定式被动式', 'be expected to'],
    c: 'be expected to do sth. 中，若主语与 do 是被动关系，要用 to be done；先找主语，再判断主语与不定式动词的关系。'
  },
  {
    ch: 1, k: 'remember doing 与 remember to do 的区别', t: 's', d: 2,
    q: 'I clearly remember ______ the door before I left, so I don’t understand why it was open.',
    o: ['locking', 'to lock', 'lock', 'locked'], a: 0,
    e: [
      'remember doing sth. 表示“记得做过某事”，动作已发生；这里“锁门”发生在 left 之前，且说话人记得自己做过，故用 locking。',
      'remember to do sth. 表示“记得要做某事”，动作尚未发生；lock 是原形；locked 不能直接作 remember 的宾语。'
    ],
    m: [
      '看到 remember 就选 to lock，忽略这里说的是已经发生过的“锁门”。',
      '把 remember doing 与 remember to do 混淆，选 to lock。'
    ],
    g: ['非谓语动词', 'remember doing', 'remember to do'],
    c: 'remember/forget/regret + doing 指已发生的动作；+ to do 指尚未发生的动作。先判断动作是否已经发生。'
  },
  {
    ch: 1, k: 'regret to do 与 regret doing 的区别', t: 's', d: 2,
    q: 'We regret ______ you that your application has not been successful.',
    o: ['to inform', 'informing', 'inform', 'informed'], a: 0,
    e: [
      'regret to do sth. 常表示“遗憾地要做某事（通常要说令人不快的话）”，regret to inform you 是正式通知的固定表达。',
      'regret doing sth. 表示“后悔做过某事”；inform 是原形；informed 不能直接作 regret 的宾语。'
    ],
    m: [
      '把 regret to inform 与 regret informing 混用，忽略这里是“遗憾地通知”。',
      '选 inform 原形，忽略 regret 后需要非谓语。'
    ],
    g: ['非谓语动词', 'regret to do', '固定表达'],
    c: 'regret to do = 遗憾地（要做）；regret doing = 后悔做了。正式通知常用 We regret to inform you that...。'
  },
  {
    ch: 1, k: 'need doing 表被动含义：need repairing', t: 'f', d: 2,
    q: '用括号中所给动词的适当形式填空：Your bike needs ______ (repair); the chain is too loose.',
    a: 'repairing',
    e: [
      'need doing 可表示“需要被……”，主动形式表被动意义，相当于 need to be repaired；Your bike 是“被修理”的对象，故填 repairing。',
      'need to repair 是主动结构，表示主语自己修理；repaired 是过去式或过去分词，不能直接作 needs 的宾语；repair 原形也不符合。'
    ],
    m: [
      '填 to repair，把“自行车需要被修”误写成主动的 need to repair。',
      '填 repaired，忽略 need doing 这一主动表被动的结构。'
    ],
    g: ['非谓语动词', 'need doing', '主动表被动'],
    c: 'need/want/require + doing = 需要被……（主动形式表被动）；也可写成 need to be done。注意主语通常是“物”。'
  },
  {
    ch: 1, k: 'There is no point (in) doing sth.', t: 'f', d: 2,
    q: '用括号中所给动词的适当形式填空：There is no point ______ (worry) about the mistake now; let’s find a way to correct it.',
    a: 'worrying',
    e: [
      'There is no point (in) doing sth. 是固定句型，意为“做某事没有意义”；point 后接动名词 worrying，介词 in 可省略。',
      'worry 是动词原形，to worry 是不定式，都不能直接用于这个句型；worried 是形容词或过去分词。'
    ],
    m: [
      '填 to worry，误用 There is no point to do sth.。',
      '填 worry，忽略 point 后需要用动名词。'
    ],
    g: ['固定句型', '动名词', 'There is no point'],
    c: 'It is no use/good doing sth.；There is no point (in) doing sth.；be worth doing sth. 这些句型后都接动名词。'
  },
  {
    ch: 1, k: 'only to do 表示出乎意料的结果', t: 's', d: 2,
    q: 'He hurried to the station, only ______ that the train had left.',
    o: ['to find', 'to finding', 'found', 'find'], a: 0,
    e: [
      'only + 不定式常表示出乎意料或令人失望的结果，only to find 意为“结果却发现”，符合火车已开走的语境。',
      'to finding 结构错误，found 是过去式或过去分词，find 是动词原形，均不能与 only 构成表示意外结果的不定式结构。'
    ],
    m: [
      '选 found 或 find，把 only 后的结果状语误用为过去式或动词原形。',
      '把 only to find 写成 only to finding，忽略不定式符号 to 后要接动词原形。'
    ],
    g: ['非谓语动词', 'only to do', '结果状语'],
    c: 'only to do 常作结果状语，表示出乎意料的结果；现在分词作结果状语多表自然而然的结果。看语境是否强调“没想到”。'
  },
  {
    ch: 1, k: 'be worth doing 的主动表被动', t: 's', d: 2,
    q: 'The museum is well worth ______, especially for students interested in history.',
    o: ['visiting', 'to visit', 'visit', 'visited'], a: 0,
    e: [
      'be worth doing 是固定结构，主动形式表被动意义，意为“值得被……”，故用 visiting。',
      'worth 后不能接不定式 to visit；visit 原形和 visited 过去分词也不能构成 be worth doing 这一结构。'
    ],
    m: [
      '按汉语“值得去参观”选 to visit，忽略 be worth doing 后接动名词。',
      '选 visit 原形，忽略 worth 后接 -ing 的固定用法。'
    ],
    g: ['固定结构', 'be worth doing', '主动表被动'],
    c: 'be worth doing = 值得做（主动形式表被动）；be worthy of being done / to be done 是另一组结构，注意不要混用。'
  },
  {
    ch: 1, k: 'can’t help doing 情不自禁做某事', t: 'f', d: 2,
    q: '用括号中所给动词的适当形式填空：When she heard the funny story, she couldn’t help ______ (laugh).',
    a: 'laughing',
    e: [
      'can’t help doing sth. 意为“情不自禁做某事”，help 后接动名词，故用 laughing。',
      'can’t help to do sth. 意为“不能帮助做某事”，与听到笑话的语境不符；laugh 原形与 to laugh 都不符合这里“忍不住笑”的固定搭配。'
    ],
    m: [
      '把 can’t help doing 与 can’t help to do 混淆，填 to laugh。',
      '填 laugh 原形，忽略 help 后接动名词的固定用法。'
    ],
    g: ['固定搭配', 'can’t help doing', '动名词'],
    c: 'can’t help doing = 情不自禁做；can’t help (to) do = 不能帮忙做。语境是“忍不住”时用 doing。'
  },
  {
    ch: 1, k: 'object to doing sth. 反对做某事', t: 'f', d: 2,
    q: '用括号中所给动词的适当形式填空：The residents objected to ______ (turn) the old park into a car park.',
    a: 'turning',
    e: [
      'object to doing sth. 意为“反对做某事”，to 是介词，后接动名词 turning。',
      'object to 后不能接动词原形 turn 或不定式 to turn；turned 是过去式或过去分词，不能作介词宾语。'
    ],
    m: [
      '把 object to 中的 to 当作不定式符号，填 turn 或 to turn。',
      '忽略 to 是介词，后面必须接名词或动名词。'
    ],
    g: ['固定搭配', 'object to doing', '介词 to'],
    c: 'object to、look forward to、be used to、pay attention to 中的 to 都是介词，后接名词或动名词。'
  },
  {
    ch: 1, k: 'It is no use doing sth.', t: 'f', d: 1,
    q: '用括号中所给动词的适当形式填空：It is no use ______ (cry) over spilt milk.',
    a: 'crying',
    e: [
      'It is no use doing sth. 是固定句型，意为“做某事没有用”；use 后接动名词 crying。',
      'It is no use to do sth. 不是规范表达；cry 原形和过去式 cried 也都不能直接用于这个句型。'
    ],
    m: [
      '按汉语“没有用”选 to cry，误用 It is no use to do。',
      '填 cry 原形，忽略 use 后要接动名词。'
    ],
    g: ['固定句型', '动名词', 'It is no use'],
    c: 'It is no use/good doing sth.；There is no point (in) doing sth.；be worth doing sth. 这几类句型后面都接动名词。'
  }
]

// 二、语法进阶：定语从句与名词性从句
const grammarB = [
  {
    ch: 1, k: '定语从句：介词 + which（listen to）', t: 's', d: 2,
    q: 'The lecture ______ we were listening was given by a visiting professor.',
    o: ['to which', 'which', 'that', 'to that'], a: 0,
    e: [
      'listen 是不及物动词，listen to the lecture 是固定搭配；关系代词 which 指代 the lecture，介词 to 提到关系代词前，故用 to which。',
      'which/that 直接引导从句时，listen 后缺少介词 to；to that 中 that 不能紧跟在介词后引导定语从句。'
    ],
    m: [
      '只看到先行词 the lecture 就选 which，忽略 listen 后必须接 to。',
      '选 that，忽略介词后不能用 that 引导定语从句。'
    ],
    g: ['定语从句', '介词 + which', 'listen to'],
    c: '“介词 + which/whom”引导定语从句时，先还原从句中的固定搭配（listen to、depend on、pay attention to 等），再把介词提到关系词前。'
  },
  {
    ch: 1, k: '定语从句：介词 + whom', t: 's', d: 2,
    q: 'The colleague ______ I share the office is very patient.',
    o: ['with whom', 'with who', 'who', 'that'], a: 0,
    e: [
      'share the office with sb. 是固定搭配；先行词 the colleague 指人，关系代词作介词 with 的宾语，用 with whom。',
      'with who 中 who 不能紧跟在介词后作宾语；who 和 that 单独使用时，从句 I share the office 缺少 with 的宾语结构，搭配不完整。'
    ],
    m: [
      '忽略 share...with... 的介词 with，选 who/that。',
      '介词后误用 who 而不是 whom。'
    ],
    g: ['定语从句', '介词 + whom', 'share with'],
    c: '介词后指人用 whom、指物用 which；先把从句还原为完整句子（I share the office with the colleague），再判断用哪个关系词。'
  },
  {
    ch: 1, k: '定语从句：whose 表所属关系', t: 's', d: 1,
    q: 'The writer ______ novel won the prize will give a talk tomorrow.',
    o: ['whose', 'who', 'which', 'whom'], a: 0,
    e: [
      '先行词 The writer 与 novel 是所属关系（the writer’s novel），关系词在从句中作 novel 的定语，用 whose。',
      'who/whom 指人但不能修饰名词 novel；which 指物，也不能表示“作家的”。'
    ],
    m: [
      '选 who，只看到先行词是人，忽略后面还有名词 novel 需要限定。',
      '把 whose 只用于指物，忽略它也可以指人。'
    ],
    g: ['定语从句', 'whose', '所属关系'],
    c: 'whose 在定语从句中作定语，后面必须接名词，指人指物均可：the writer whose novel... = the writer’s novel...。'
  },
  {
    ch: 1, k: '非限制性定语从句：which 指代整个主句', t: 's', d: 2,
    q: 'He forgot to bring his ticket, ______ made it impossible for him to enter.',
    o: ['which', 'that', 'what', 'it'], a: 0,
    e: [
      '逗号后是非限制性定语从句，which 指代前面整个主句“他忘了带票”这件事，并在从句中作主语。',
      'that 不能引导非限制性定语从句；what 不能引导带先行词的定语从句；it 是代词，不能连接两个句子。'
    ],
    m: [
      '看到逗号就选 that，忽略非限制性定语从句不能用 that。',
      '选 it，造出逗号连接两个独立句子的病句。'
    ],
    g: ['定语从句', '非限制性定语从句', 'which 指代整句'],
    c: '逗号后的非限制性定语从句，指代前面整个句子时用 which，不用 that、what 或 it；注意判断从句是否缺主语。'
  },
  {
    ch: 1, k: '非限制性定语从句：As we all know', t: 's', d: 2,
    q: '______ we all know, regular exercise is good for our health.',
    o: ['As', 'Which', 'That', 'What'], a: 0,
    e: [
      'As we all know 是常见句型，As 引导非限制性定语从句，意为“正如我们大家所知”，可置于句首。',
      'Which 引导非限制性定语从句时一般不放句首；That 不能引导非限制性定语从句；What 不能引导带先行词的定语从句。'
    ],
    m: [
      '选 Which，忽略 which 引导的非限制性从句一般不位于句首。',
      '选 That，忽略逗号后的非限制性定语从句不能用 that。'
    ],
    g: ['定语从句', 'As', '非限制性定语从句'],
    c: 'As 引导非限制性定语从句可位于句首，意为“正如”；which 引导的非限制性定语从句通常位于主句之后。常见 As we all know、As is known to all。'
  },
  {
    ch: 1, k: '定语从句：the reason why...', t: 's', d: 2,
    q: 'The reason ______ he was late for the meeting was that his car broke down.',
    o: ['why', 'which', 'when', 'what'], a: 0,
    e: [
      '先行词是 the reason，从句 he was late for the meeting 缺原因状语，用关系副词 why 引导，相当于 for which。',
      'which 是关系代词，需在从句中作主语或宾语，本从句不缺；when 指时间；what 不能引导有先行词的定语从句。'
    ],
    m: [
      '看到 reason 就选 which，忽略从句缺原因状语。',
      '把 why 与 because 混用，误以为表语从句和定语从句都用 because。'
    ],
    g: ['定语从句', 'why', 'the reason'],
    c: 'the reason why... = the reason for which...；后面主句的“原因是……”用 The reason is that...，注意 why 与 that 所处的从句不同。'
  },
  {
    ch: 1, k: '定语从句：the way 后的关系词', t: 's', d: 2,
    q: 'I don’t like the way ______ he treats his classmates.',
    o: ['that', 'which', 'what', 'how'], a: 0,
    e: [
      '先行词 the way 后接定语从句，从句 he treats his classmates 成分完整，可用 that 或 in which 引导，也可省略关系词。',
      'which 不能直接用于 the way 后作状语关系词（需 in which）；what 不能引导有先行词的定语从句；how 不能引导定语从句。'
    ],
    m: [
      '按汉语“他对待同学的方式”选 how，忽略 how 不能引导定语从句。',
      '选 which，忽略 the way 后应为 in which 或 that。'
    ],
    g: ['定语从句', 'the way', 'that'],
    c: 'the way 后接定语从句用 that / in which 或省略关系词，不用 how；判断从句是否缺少方式状语。'
  },
  {
    ch: 1, k: '定语从句：抽象地点名词后的 where', t: 's', d: 2,
    q: 'The company is facing a situation ______ it must cut costs or close a factory.',
    o: ['where', 'which', 'that', 'when'], a: 0,
    e: [
      '先行词 situation 是抽象地点，从句 it must cut costs or close a factory 成分完整，缺地点状语 in the situation，用关系副词 where。',
      'which/that 是关系代词，需要充当从句的主语或宾语；when 只用于时间先行词。'
    ],
    m: [
      '只把 where 用于具体地点，看到 situation 就选 which。',
      '选 when，把抽象地点误作时间。'
    ],
    g: ['定语从句', 'where', '抽象地点'],
    c: 'where 除指具体地点外，还可用于 situation、case、point、stage 等抽象地点名词后，等于 in which。'
  },
  {
    ch: 1, k: 'the only one of... 后的定语从句主谓一致', t: 's', d: 2,
    q: 'She is the only one of the students who ______ the difficult question correctly.',
    o: ['has answered', 'have answered', 'answer', 'answering'], a: 0,
    e: [
      'the only one of the students 强调“唯一的一个学生”，关系词 who 的先行词是 the only one，从句谓语用单数 has answered。',
      'have answered 是复数；answer 是一般现在时复数或原形；answering 不能作谓语，均不符合。'
    ],
    m: [
      '看到 students 就选复数 have answered，忽略 the only one 才修饰 who 的先行词。',
      '把 the only one of 与 one of 后的定语从句主谓一致混为一谈。'
    ],
    g: ['主谓一致', 'the only one of', '定语从句'],
    c: 'one of + 复数名词 + who + 复数谓语；the only one of + 复数名词 + who + 单数谓语。看 one 前有没有 the only。'
  },
  {
    ch: 1, k: '定语从句：时间先行词后的 when', t: 's', d: 1,
    q: 'I still remember the day ______ we first met at the school gate.',
    o: ['when', 'which', 'that', 'where'], a: 0,
    e: [
      '先行词 the day 是时间，从句 we first met at the school gate 成分完整，缺时间状语 on the day，用关系副词 when 引导。',
      'which/that 是关系代词，本从句不缺主语或宾语；where 指地点，与先行词 day 不符。'
    ],
    m: [
      '看到 the day 后的从句成分完整仍选 which，忽略缺的是时间状语。',
      '把 when 与 where 混用，忽略先行词是 the day。'
    ],
    g: ['定语从句', 'when', '时间先行词'],
    c: '先行词表示时间、从句缺时间状语用 when（= on/in which）；若从句缺主语或宾语，则用 which/that。先分析从句成分。'
  },
  {
    ch: 1, k: '非限制性定语从句：whose 指人', t: 's', d: 2,
    q: 'Mr. Wang, ______ son studies abroad, often helps us with English.',
    o: ['whose', 'who', 'whom', 'which'], a: 0,
    e: [
      '逗号后是非限制性定语从句，先行词 Mr. Wang 与 son 是所属关系，关系词作 son 的定语，用 whose。',
      'who/whom 不能直接修饰名词 son；which 指物，且不能表示人的所属关系。'
    ],
    m: [
      '选 who，忽略后面的名词 son 需要所属关系限定。',
      '看到逗号就认为只能用 which，忽略先行词是人。'
    ],
    g: ['定语从句', 'whose', '非限制性定语从句'],
    c: 'whose 作定语后接名词，指人指物均可；非限制性定语从句中也要根据“所属关系 + 名词”判断，而不是一律用 which。'
  },
  {
    ch: 1, k: '非限制性定语从句：先行词为物作主语', t: 's', d: 1,
    q: 'The book, ______ was published in 1998, is still popular among teenagers.',
    o: ['which', 'that', 'who', 'what'], a: 0,
    e: [
      '逗号之间是非限制性定语从句，先行词 the book 指物，关系词在从句中作主语，用 which。',
      'that 不能引导非限制性定语从句；who 指人；what 不能引导有先行词的定语从句。'
    ],
    m: [
      '看到定语从句就选 that，忽略逗号后的非限制性定语从句不能用 that。',
      '把先行词 the book 误作人而选 who。'
    ],
    g: ['定语从句', '非限制性定语从句', 'which'],
    c: '非限制性定语从句指物作主语用 which，不用 that；指人作主语用 who，作宾语用 whom。先看逗号，再看先行词和成分。'
  },
  {
    ch: 1, k: '定语从句：all 后的关系代词 that', t: 's', d: 2,
    q: 'All ______ you need to take with you is a valid ID card.',
    o: ['that', 'which', 'what', 'who'], a: 0,
    e: [
      '先行词是不定代词 All，关系代词在从句中作 need 的宾语，常用 that，故用 that。',
      'which 一般不用于 all 之后引导限制性定语从句；what 不能引导有先行词的定语从句；who 指人，先行词 All 指物。'
    ],
    m: [
      '选 which，忽略 all 后习惯用 that 引导定语从句。',
      '选 what，忽略前面已有先行词 All。'
    ],
    g: ['定语从句', 'all that', '关系代词'],
    c: '先行词为 all、everything、anything、nothing 等不定代词时，关系代词常用 that；有先行词时不用 what 连接。'
  },
  {
    ch: 1, k: '主语从句：what 在从句中作 said 的宾语', t: 's', d: 2,
    q: '______ the speaker said at the meeting impressed all of us.',
    o: ['What', 'That', 'Which', 'Whether'], a: 0,
    e: [
      '空格引导主语从句并在从句中作 said 的宾语，意为“演讲者所说的话”，用 What。',
      'That 引导主语从句时不作成分，而 said 后缺少宾语；Which 需在限定范围内选择；Whether 表“是否”，从句成分完整，均不符合。'
    ],
    m: [
      '看到句首从句就选 That，忽略 said 后缺宾语。',
      '把 What 与 Whether 混淆，误以为句首一律用 Whether。'
    ],
    g: ['主语从句', 'what', '连接代词'],
    c: '主语从句连接词的选择看从句缺不缺成分：缺主语/宾语/表语用 what/who 等；成分完整用 that；表“是否”用 whether。'
  },
  {
    ch: 1, k: '主语从句：whatever 引导主语从句', t: 's', d: 2,
    q: '______ happens in the experiment, you must record it carefully.',
    o: ['Whatever', 'However', 'Whoever', 'Wherever'], a: 0,
    e: [
      '空格引导让步状语从句，从句 happens 缺主语，表示“无论发生什么”，用 Whatever，并在从句中作主语。',
      'However 后接形容词或副词；Whoever 指人；Wherever 指地点，均不能与 happens 搭配作主语。'
    ],
    m: [
      '选 However，忽略后面是动词 happens 而不是形容词。',
      '选 Whoever，忽略实验里发生的通常是“事情”而不是人。'
    ],
    g: ['让步状语从句', 'whatever', '连接代词'],
    c: 'whatever = no matter what，在从句中可作主语、宾语或表语；whoever 指人，however 后接形容词/副词，wherever 指地点。'
  },
  {
    ch: 1, k: '让步状语从句：however + 形容词/副词', t: 's', d: 2,
    q: '______ difficult the task is, we must finish it on time.',
    o: ['However', 'Whatever', 'Whoever', 'Wherever'], a: 0,
    e: [
      '空格后是形容词 difficult，表示“无论多么困难”，用 However + 形容词 + 主语 + 谓语。',
      'Whatever 后接名词或从句中缺主语/宾语；Whoever 指人；Wherever 指地点，均不能直接修饰 difficult。'
    ],
    m: [
      '选 Whatever，忽略 difficult 是形容词。',
      '把 However 与 Whatever 混用，不熟悉“however + adj./adv.”结构。'
    ],
    g: ['让步状语从句', 'however', '连接副词'],
    c: 'however + 形容词/副词 + 主语 + 谓语 = 无论多么……；whatever + 名词/从句；whoever 指人；wherever 指地点。'
  },
  {
    ch: 1, k: '介词后的宾语从句：whether 不用 if', t: 's', d: 2,
    q: 'The success of the plan depends on ______ the team can work together.',
    o: ['whether', 'if', 'that', 'what'], a: 0,
    e: [
      '空格位于介词 on 后，引导宾语从句表“是否”，介词后一般用 whether 而不用 if。',
      'that 不表“是否”；what 需要在从句中作主语或宾语，而 the team can work together 成分完整。'
    ],
    m: [
      '看到“是否”就选 if，忽略介词 on 后通常用 whether。',
      '选 that，忽略句意需要“是否”的含义。'
    ],
    g: ['宾语从句', 'whether', '介词后从句'],
    c: '介词后、句首主语从句中、与 or not 直接连用时，表“是否”用 whether 而不用 if；普通动词后的宾语从句两者都可。'
  },
  {
    ch: 1, k: '同位语从句：what 引导并充当 announce 的宾语', t: 's', d: 2,
    q: 'I have no idea ______ the manager will announce at the meeting.',
    o: ['what', 'that', 'which', 'whether'], a: 0,
    e: [
      'idea 后的从句说明“想法”的具体内容；从句中 announce 是及物动词，需要宾语，用 what 引导并在从句中作宾语。',
      'that 引导同位语从句时不作成分，但 announce 后缺少宾语；which 需在有限范围内选择；whether 表“是否”，均不符合。'
    ],
    m: [
      '看到 idea 后就选 that，忽略 announce 后缺宾语。',
      '把同位语从句一律用 that 引导，不分析从句成分。'
    ],
    g: ['同位语从句', 'what', '连接代词'],
    c: '同位语从句用 that 时从句成分完整；若从句缺主语或宾语，要用 what 等连接代词。idea、fact、news 后的从句尤其要分析成分。'
  },
  {
    ch: 1, k: '主语从句：whoever 作主语', t: 's', d: 2,
    q: '______ wants to join the volunteer team should sign up before Friday.',
    o: ['Whoever', 'Whomever', 'Who', 'Whose'], a: 0,
    e: [
      '空格引导主语从句并在从句中作 wants 的主语，表示“无论谁”，用 Whoever。',
      'Whomever 是宾格，不能作 wants 的主语；Who 引导主语从句时多表疑问；Whose 后需接名词，不能直接作主语。'
    ],
    m: [
      '选 Whomever，忽略它在从句中作主语。',
      '选 Who，把“无论谁”误用为疑问代词。'
    ],
    g: ['主语从句', 'whoever', '连接代词'],
    c: 'whoever = anyone who / no matter who，在从句中作主语；whomever 只作宾语。判断连接词在从句中作什么成分。'
  },
  {
    ch: 1, k: '让步状语从句：whatever 后接主语和谓语', t: 's', d: 2,
    q: '______ you do, don’t forget to lock the back door.',
    o: ['Whatever', 'However', 'Whoever', 'Wherever'], a: 0,
    e: [
      '空格引导让步状语从句，从句 you do 中 do 缺宾语，用 Whatever 并在从句中作 do 的宾语，表示“无论你做什么”。',
      'However 后接形容词或副词；Whoever 只能作主语；Wherever 指地点。后三者都不能作 do 的宾语。'
    ],
    m: [
      '选 However，忽略后面是 you do，不是形容词/副词。',
      '选 Whoever，忽略 do 后缺的是宾语而不是主语。'
    ],
    g: ['让步状语从句', 'whatever', '连接代词'],
    c: 'whatever 在从句中可作主语、宾语或表语；however 修饰形容词/副词；whoever 指人；wherever 指地点。看从句缺什么成分。'
  },
  {
    ch: 1, k: '同位语从句：There is no doubt that...', t: 's', d: 1,
    q: 'There is no doubt ______ he will win the game.',
    o: ['that', 'whether', 'what', 'if'], a: 0,
    e: [
      'There is no doubt that... 是固定句型，that 引导同位语从句说明 doubt 的内容，从句 he will win the game 成分完整。',
      'whether 表“是否”，与 no doubt 的肯定含义矛盾；what 需要在从句中作成分；if 不能引导同位语从句。'
    ],
    m: [
      '受 doubt 影响选 whether，忽略 no doubt 表示“毫无疑问”。',
      '选 if，忽略 if 不能引导同位语从句。'
    ],
    g: ['同位语从句', 'that', 'no doubt'],
    c: 'There is no doubt that... = 毫无疑问……；doubt 前有 no 时，后面的同位语从句用 that；doubt 前没有否定词时可用 whether。'
  },
  {
    ch: 1, k: '同位语从句：the fact that...', t: 's', d: 2,
    q: 'The fact ______ he lied to his parents made them very sad.',
    o: ['that', 'which', 'what', 'whether'], a: 0,
    e: [
      'the fact 后接同位语从句说明事实内容，从句 he lied to his parents 成分完整，用 that 引导，that 不作成分。',
      'which 引导定语从句时需在从句中作主语或宾语，本从句不缺成分；what 不能引导同位语从句；whether 表“是否”，与 fact 的确定含义不符。'
    ],
    m: [
      '选 which，把同位语从句与定语从句混淆。',
      '选 what，忽略从句成分完整。'
    ],
    g: ['同位语从句', 'the fact that', 'that'],
    c: 'the fact that... 是同位语从句，that 不作成分但不能省略；the fact which... 是定语从句，which 要在从句中作成分。'
  },
  {
    ch: 1, k: 'it 作形式主语：It is said that...', t: 's', d: 1,
    q: '______ is said that the library will extend its opening hours next term.',
    o: ['It', 'That', 'This', 'What'], a: 0,
    e: [
      'It is said that... 是固定句型，it 作形式主语，真正的主语是 that 从句。',
      'That/This 不能代替 that 从句作形式主语；What 需要在从句中作成分，而 that 从句成分完整。'
    ],
    m: [
      '看到句首缺少主语就选 That，忽略 It is said that 是固定句型。',
      '选 What，忽略后面的 that 从句成分完整。'
    ],
    g: ['it 作形式主语', '固定句型', '主语从句'],
    c: 'It is said/reported/believed that... 是固定被动句型，it 是形式主语，that 从句是真正主语；类似的还有 It is important that...。'
  },
  {
    ch: 1, k: '表语从句：The reason is that...', t: 's', d: 2,
    q: 'The reason for his absence is ______ he had to look after his sick mother.',
    o: ['that', 'because', 'why', 'what'], a: 0,
    e: [
      '主语是 The reason，系动词 is 后的表语从句说明原因，用 that 引导，构成 The reason is that...，从句成分完整。',
      'because 不用于 The reason is because... 的规范书面表达；why 是关系副词，不能引导成分完整的表语从句；what 需要在从句中作成分。'
    ],
    m: [
      '按汉语“原因是……”选 because，忽略规范表达 The reason is that...。',
      '选 why，与 the reason why 的定语从句结构混淆。'
    ],
    g: ['表语从句', 'The reason is that', 'that'],
    c: 'The reason (for...) is that... 是规范表达；“the reason why... is that...” 中 why 引导定语从句，that 引导表语从句。'
  },
  {
    ch: 1, k: '主语从句：what 在从句中作主语', t: 's', d: 2,
    q: '______ matters most is not how much we have but how we use it.',
    o: ['What', 'That', 'Which', 'Whether'], a: 0,
    e: [
      '空格引导主语从句，并在从句中作 matters 的主语，表示“……最重要”，用 What。',
      'That 引导主语从句时不作成分，而 matters 缺主语；Which 需在限定范围内；Whether 表“是否”，均不符合。'
    ],
    m: [
      '选 That，忽略 matters 前缺少主语。',
      '选 Which，忽略句意不是在一定范围内选择。'
    ],
    g: ['主语从句', 'what', '连接代词'],
    c: 'what 引导主语从句时可在从句中作主语、宾语或表语；that 引导主语从句时不作成分。看从句是否缺成分。'
  }
]

// 二、语法进阶：状语从句、倒装、虚拟语气与情态动词
const grammarC1 = [
  {
    ch: 1, k: '倒装：No sooner...than...', t: 's', d: 2,
    q: 'No sooner had she entered the room ______ the phone rang.',
    o: ['than', 'when', 'then', 'as'], a: 0,
    e: [
      'No sooner...than... 意为“一……就……”，是固定结构；No sooner 置于句首时主句用部分倒装 had she entered，后接 than 引导的从句。',
      'when 用于 hardly...when... 或 scarcely...when...；then 是副词；as 不构成该结构。'
    ],
    m: [
      '把 No sooner...than... 与 Hardly...when... 混用，选 when。',
      '没注意固定搭配，选 then。'
    ],
    g: ['倒装句', 'No sooner...than...', '固定结构'],
    c: 'No sooner + 助动词 + 主语 + 动词... + than...；Hardly/Scarcely + 助动词 + 主语 + 动词... + when...。两组搭配不能交叉。'
  },
  {
    ch: 1, k: '倒装：Hardly...when...', t: 's', d: 2,
    q: 'Hardly had we sat down ______ the lights went out.',
    o: ['when', 'than', 'that', 'while'], a: 0,
    e: [
      'Hardly...when... 表示“一……就……”，Hardly 置于句首用部分倒装 had we sat down，后接 when 从句。',
      'than 用于 No sooner...than...；that 不能构成该结构；while 表“当……时”，不表示“一……就……”。'
    ],
    m: [
      '把 Hardly 与 No sooner 的搭配混淆，选 than。',
      '选 while，按“当……时”理解，忽略固定搭配。'
    ],
    g: ['倒装句', 'Hardly...when...', '固定结构'],
    c: 'Hardly/Scarcely...when... 与 No sooner...than... 都表“一……就……”，但后半句连词不同；句首否定词触发部分倒装。'
  },
  {
    ch: 1, k: '倒装：Not until 位于句首的部分倒装', t: 's', d: 2,
    q: 'Not until he had read the whole report ______ the mistake.',
    o: ['did he find', 'he found', 'he did find', 'had he found'], a: 0,
    e: [
      'Not until 引导时间状语置于句首，主句要用部分倒装：助动词 did 提前，主语 he 后接动词原形 find，构成 did he find。',
      'he found 是正常语序，未倒装；he did find 中 did 位置仍是陈述语序；had he found 是过去完成时，与句意不符且 not until 从句已用过去完成时。'
    ],
    m: [
      '选 he found，把 Not until 当作普通时间状语，忽略句首否定触发的倒装。',
      '选 had he found，混淆时态与倒装。'
    ],
    g: ['倒装句', 'Not until', '部分倒装'],
    c: 'Not until + 状语置于句首时，主句用部分倒装（did he find）；从句用陈述语序（he had read）。注意主句动词还原为原形。'
  },
  {
    ch: 1, k: '倒装：Only when 引导状语从句', t: 's', d: 2,
    q: 'Only when you have finished your homework ______ to watch the video.',
    o: ['are you allowed', 'you are allowed', 'you allow', 'are you allowing'], a: 0,
    e: [
      'Only 修饰 when 引导的时间状语从句并置于句首，主句用部分倒装：are you allowed to watch...。',
      'you are allowed 是正常语序，未倒装；you allow 时态和语态不符；are you allowing 是主动进行时，意思不对。'
    ],
    m: [
      '选 you are allowed，忽略 Only + 状语从句置于句首时主句要部分倒装。',
      '把主句和从句都倒装，而 when 从句仍用正常语序。'
    ],
    g: ['倒装句', 'Only when', '部分倒装'],
    c: 'Only + 状语（或状语从句）位于句首时，主句部分倒装，从句不倒装；本句主句为被动，提前 are 得 are you allowed。'
  },
  {
    ch: 1, k: '倒装：Only if 条件状语从句', t: 's', d: 3,
    q: 'Only if you book a ticket in advance ______ stand a chance of getting a seat.',
    o: ['will you', 'you will', 'do you', 'you do'], a: 0,
    e: [
      'Only if 引导条件状语从句位于句首，主句用部分倒装：will you stand...。',
      'you will 是正常语序，未倒装；do you 与 stand 搭配不对，do you stand 会改变时态和语气；you do 未倒装。'
    ],
    m: [
      '选 you will，忽略 Only if 位于句首时主句要倒装。',
      '选 do you，忽略空格后是动词原形 stand，前面应为 will 而不是 do。'
    ],
    g: ['倒装句', 'Only if', '部分倒装'],
    c: 'Only if + 条件从句 + 助动词/情态动词 + 主语 + 动词...；注意只看 Only 修饰的状语是否在句首，条件从句本身保持陈述语序。'
  },
  {
    ch: 1, k: '倒装：So + 形容词/副词 + that 结构的倒装', t: 's', d: 2,
    q: 'So rapidly ______ that all of us were amazed.',
    o: ['did the robot move', 'the robot moved', 'moved the robot', 'the robot did move'], a: 0,
    e: [
      'So + 副词 + that... 结构中，So rapidly 置于句首，主句用部分倒装：did the robot move。',
      'the robot moved 是正常语序，未倒装；moved the robot 语序错误，主语和谓语位置颠倒；the robot did move 是强调结构，位置不适用于 so...that 倒装。'
    ],
    m: [
      '选 the robot moved，忽略 So + 副词置于句首的倒装要求。',
      '选 moved the robot，把部分倒装与完全倒装混淆。'
    ],
    g: ['倒装句', 'so...that', '部分倒装'],
    c: 'so + adj./adv. + that... 中，so 部分置于句首时主句部分倒装；若主语是名词，助动词提前而不是把实义动词完全提前。'
  },
  {
    ch: 1, k: 'such...that 与 so...that 的辨析', t: 's', d: 2,
    q: 'It was ______ a moving film that many in the audience burst into tears.',
    o: ['such', 'so', 'very', 'too'], a: 0,
    e: [
      'such + a/an + 形容词 + 单数可数名词 + that...，此处 a moving film 是名词短语，故用 such。',
      'so 修饰形容词或副词，结构应为 so moving a film；very 与 too 不能与 that 构成“如此……以至于”的结果状语从句。'
    ],
    m: [
      '看到 moving 是形容词就选 so，忽略后面还有 a moving film 的名词短语结构。',
      '按 so moving a film 的语序套用，误选 so。'
    ],
    g: ['结果状语从句', 'such...that', 'so...that'],
    c: 'such + a/an + adj. + 单数名词 + that；so + adj./adv. + that；so + adj. + a/an + 单数名词 + that。看空格后是名词短语还是形容词。'
  },
  {
    ch: 1, k: '让步状语从句：no matter how + 形容词/副词', t: 's', d: 2,
    q: '______ hard the task is, we should not give up.',
    o: ['No matter how', 'No matter what', 'No matter who', 'No matter where'], a: 0,
    e: [
      'hard 在这里是形容词/副词，表示“无论多么困难”，用 No matter how + 形容词/副词 + 主语 + 谓语。',
      'No matter what 后接名词或从句缺主语/宾语；No matter who 指人；No matter where 指地点，均不能修饰 hard。'
    ],
    m: [
      '选 No matter what，忽略 hard 是形容词/副词。',
      '选 No matter who，把“无论任务多难”误解为“无论谁”。'
    ],
    g: ['让步状语从句', 'no matter how', '连接词'],
    c: 'no matter how = however（无论多么），后接形容词/副词；no matter what = whatever，后接名词或从句；no matter who = whoever，指人。'
  },
  {
    ch: 1, k: '倒装：as 引导让步状语从句', t: 's', d: 2,
    q: 'Tired ______ he was, he kept on working until midnight.',
    o: ['as', 'although', 'because', 'since'], a: 0,
    e: [
      'as 引导让步状语从句时，可把表语 Tired 提到 as 前，构成“形容词 + as + 主语 + be”的倒装，意为“虽然他累了”。',
      'although 引导让步从句时用正常语序（Although he was tired）；because 表原因；since 表原因或时间，均不符合句意。'
    ],
    m: [
      '选 although，忽略 although 不能用于该倒装结构。',
      '选 because，把让步关系误作原因。'
    ],
    g: ['倒装句', 'as 让步从句', '形容词语序'],
    c: 'as/though 引导让步状语时，常把表语、状语或动词原形提前：Tired as he was...；although 不用于这种倒装。'
  },
  {
    ch: 1, k: '条件状语从句：unless 与 if...not', t: 's', d: 2,
    q: 'You will miss the early bus ______ you leave right now.',
    o: ['unless', 'if', 'until', 'once'], a: 0,
    e: [
      '句意为“除非你马上出发，否则会错过早班车”。unless 相当于 if...not，符合主将从现的否定条件。',
      'if 会变成“如果你马上出发，就会错过早班车”，与常理相反；until 和 once 都不能构成“除非”的条件。'
    ],
    m: [
      '忽略主句 will miss 的否定结果，选 if。',
      '选 until，把“除非”与“直到”混淆。'
    ],
    g: ['条件状语从句', 'unless', '主将从现'],
    c: 'unless = if...not；主句为一般将来时，条件从句用一般现在时。把 unless 替换为 if...not，检查句意是否合理。'
  },
  {
    ch: 1, k: '条件状语从句：provided that', t: 's', d: 2,
    q: 'You may borrow the equipment ______ you promise to return it by Friday.',
    o: ['provided that', 'unless', 'although', 'as if'], a: 0,
    e: [
      'provided that 意为“只要、条件是”，引导条件状语从句，符合“只要答应周五前归还就可以借用”的句意。',
      'unless 表“除非”；although 表让步；as if 表“好像”，三者都不能表达这里的条件。'
    ],
    m: [
      '选 unless，把“条件是”误作“除非”。',
      '选 although，把条件关系与让步关系混淆。'
    ],
    g: ['条件状语从句', 'provided that', '连词'],
    c: 'provided (that)、providing (that)、on condition that 意为“只要、条件是”，相当于 if；注意与 unless（除非）区别。'
  },
  {
    ch: 1, k: '让步/对比状语从句：While 表“而”', t: 's', d: 2,
    q: '______ some students prefer online courses, others still value classroom discussions.',
    o: ['While', 'Because', 'Unless', 'Until'], a: 0,
    e: [
      'While 可表示前后对比，意为“而、然而”，连接两个并列的对比分句，符合“一些学生喜欢网课，另一些学生重视课堂讨论”的句意。',
      'Because 表原因；Unless 表否定条件；Until 表时间，均不能表达这里的对比关系。'
    ],
    m: [
      '只把 While 记作“当……时”，选 Because 或 Until。',
      '把 While 与 Unless 混用，选 Unless。'
    ],
    g: ['状语从句', 'While', '对比'],
    c: 'While 可引导时间状语从句（当……时），也可表示对比（而、然而）；根据前后分句的逻辑关系判断。'
  },
  {
    ch: 1, k: '目的/条件状语从句：in case', t: 's', d: 2,
    q: 'Take an umbrella with you ______ it rains on your way home.',
    o: ['in case', 'as long as', 'as though', 'in order that'], a: 0,
    e: [
      'in case 意为“以防、万一”，引导目的或条件状语从句，符合“带把伞以防回家路上下雨”。',
      'as long as 表条件“只要”；as though 表“好像”；in order that 表目的“为了”，均不能表达“以防”。'
    ],
    m: [
      '选 in order that，忽略后面是“以防下雨”而不是“为了下雨”。',
      '把 in case 与 as long as 混淆。'
    ],
    g: ['状语从句', 'in case', '连词'],
    c: 'in case = 以防、万一，引导条件/目的从句，从句可用一般现在时表将来；in case of 后接名词。'
  },
  {
    ch: 1, k: '时间状语从句：Ever since 与现在完成时', t: 's', d: 1,
    q: '______ she moved to Shanghai, she has kept in touch with her high-school friends.',
    o: ['Ever since', 'Until', 'Unless', 'While'], a: 0,
    e: [
      'since 引导时间状语从句，主句用现在完成时 has kept；Ever since 强调“自从……一直”，符合句意。',
      'Until 表示“直到”，主句通常用延续性动词的肯定式或否定式；Unless 表条件；While 表同时/对比。'
    ],
    m: [
      '看到 has kept 却选 Until，忽略“自从搬到上海”的起点含义。',
      '把 Ever since 与 While 混用，忽略主句现在完成时对 since 的提示。'
    ],
    g: ['时间状语从句', 'ever since', '现在完成时'],
    c: 'since/ever since 引导时间状语从句时，从句用一般过去时，主句常用现在完成时；表示“自从……以来”。'
  },
  {
    ch: 1, k: '时间/条件状语从句：Once', t: 's', d: 1,
    q: '______ you make a promise, you should try your best to keep it.',
    o: ['Once', 'Unless', 'Although', 'Whether'], a: 0,
    e: [
      'Once 可引导时间或条件状语从句，意为“一旦……”，符合“一旦许下诺言就应尽力遵守”的句意。',
      'Unless 表“除非”；Although 表让步；Whether 表“是否”，均不符合这里的条件逻辑。'
    ],
    m: [
      '选 Unless，把“一旦”误作“除非”。',
      '选 Although，把条件关系误作让步。'
    ],
    g: ['状语从句', 'once', '连词'],
    c: 'once 作连词意为“一旦……就……”，引导时间/条件状语从句；主句常用一般将来时或情态动词，从句用一般现在时。'
  },
  {
    ch: 1, k: '虚拟语气：混合条件句（过去条件 + 现在结果）', t: 's', d: 3,
    q: 'If I hadn’t missed the train, I ______ in Beijing now.',
    o: ['would be', 'would have been', 'will be', 'am'], a: 0,
    e: [
      'if 从句用 had missed 表示与过去事实相反；主句有 now，表示与现在事实相反的结果，因此用 would + 动词原形 be，即 would be。',
      'would have been 表示与过去事实相反的结果；will be 和 am 是陈述语气，不能用于虚拟条件句的主句。'
    ],
    m: [
      '看到从句 had missed 就一律用 would have been，忽略 now 指向现在。',
      '选 would have been，把混合条件句误作纯粹的过去虚拟。'
    ],
    g: ['虚拟语气', '混合条件句', 'would be'],
    c: '混合条件句要分别看时间：从句指过去用 had done，主句指现在用 would do；主句指过去用 would have done。抓住 now、yesterday 等时间词。'
  },
  {
    ch: 1, k: '虚拟语气：If only 表过去遗憾', t: 's', d: 2,
    q: 'If only I ______ more attention to the teacher’s advice at that time!',
    o: ['had paid', 'paid', 'have paid', 'pay'], a: 0,
    e: [
      'If only 表示“要是……就好了”，at that time 明确指过去，与过去事实相反的愿望用过去完成时 had paid。',
      'paid 是一般过去时，通常表与现在相反；have paid 是现在完成时；pay 原形，都不符合过去遗憾的语境。'
    ],
    m: [
      '看到 If only 就只用一般过去时 paid，忽略 at that time 指过去。',
      '选 have paid，把 If only 后的结构当作现在完成时。'
    ],
    g: ['虚拟语气', 'If only', '过去遗憾'],
    c: 'If only 后接过去完成时表对过去的遗憾；接一般过去时表对现在的遗憾；接 would/could + 动词原形表对将来的愿望。'
  },
  {
    ch: 1, k: '虚拟语气：wish 后与过去事实相反', t: 's', d: 2,
    q: 'I wish I ______ the opportunity to study abroad when I was in college.',
    o: ['had had', 'have had', 'had', 'would have'], a: 0,
    e: [
      'when I was in college 指过去，wish 后表示与过去事实相反的愿望用过去完成时 had had（had 是 have 的过去分词）。',
      'have had 是现在完成时；had 是一般过去时，表与现在相反；would have 后面缺过去分词，结构不完整。'
    ],
    m: [
      '看到 wish 就用一般过去时 had，忽略 when I was in college 的过去时间。',
      '把 had had 当作错误形式，漏掉一个 had 选 had。'
    ],
    g: ['虚拟语气', 'wish', '过去完成时'],
    c: 'wish + 过去完成时（had done）表对过去的遗憾；wish + 一般过去时表对现在的遗憾；wish + would do 表对将来的愿望。'
  },
  {
    ch: 1, k: '虚拟语气：as if 后的 were', t: 's', d: 2,
    q: 'He spoke to me as if he ______ my father.',
    o: ['were', 'is', 'has been', 'will be'], a: 0,
    e: [
      'as if 后的从句表示与现在事实相反的假设，be 动词用 were，故用 were；主语 he 在虚拟语气中也用 were。',
      'is 是陈述语气；has been 是现在完成时；will be 是一般将来时，都不表示与现在事实相反的虚拟。'
    ],
    m: [
      '看到主语 he 就选 is，忽略 as if 从句的虚拟语气。',
      '知道要用虚拟，但按真实条件用 was；正式考试中此处常用 were。'
    ],
    g: ['虚拟语气', 'as if', 'were'],
    c: 'as if/as though 引导的从句表与现在事实相反时用一般过去时（be 常用 were）；表与过去相反用过去完成时。'
  },
  {
    ch: 1, k: '虚拟语气：would rather + 过去完成时', t: 's', d: 2,
    q: 'I would rather you ______ me the truth yesterday.',
    o: ['had told', 'told', 'have told', 'tell'], a: 0,
    e: [
      'would rather 后接从句表示“宁愿某人做某事”，yesterday 指过去，与过去事实相反用过去完成时 had told。',
      'told 是一般过去时，多表对现在或将来的愿望；have told 是现在完成时；tell 原形是动词原形，不符合时态。'
    ],
    m: [
      '看到 would rather 就用一般过去时 told，忽略 yesterday 指过去。',
      '选 have told，误把现在完成时当作虚拟形式。'
    ],
    g: ['虚拟语气', 'would rather', '过去完成时'],
    c: 'would rather + 从句：与现在/将来相反用一般过去时；与过去相反用过去完成时。看到 yesterday 等过去时间要用 had done。'
  },
  {
    ch: 1, k: '虚拟语气：It’s high time that...', t: 's', d: 2,
    q: 'It’s high time we ______ something about the noise from the building site.',
    o: ['did', 'do', 'have done', 'will do'], a: 0,
    e: [
      'It’s high time that... 意为“该做某事了”，that 从句用一般过去时表虚拟，故用 did。',
      'do 是一般现在时；have done 是现在完成时；will do 是一般将来时，都不符合该句型的虚拟形式。'
    ],
    m: [
      '按真实时间选 do，忽略 It’s high time 后的从句要用虚拟语气。',
      '选 have done，把“该做了”误作现在完成时。'
    ],
    g: ['虚拟语气', 'It’s high time', '一般过去时'],
    c: 'It is high time (that) + 主语 + 一般过去时（或 should + 动词原形）；意为“该做某事了”，是固定虚拟句型。'
  },
  {
    ch: 1, k: '虚拟语气：But for 引出隐含条件', t: 's', d: 2,
    q: '______ your timely help, we would not have finished the project on time.',
    o: ['But for', 'Except for', 'Apart from', 'Thanks to'], a: 0,
    e: [
      'but for 意为“要不是……”，引出与过去事实相反的隐含条件，主句 would not have finished 也用了虚拟形式。',
      'except for 和 apart from 表“除……之外”；thanks to 表“多亏”，都不能与 would not have finished 构成反事实的虚拟。'
    ],
    m: [
      '把 but for 与 except for 混用，忽略后半句的虚拟语气。',
      '选 thanks to，按真实原因理解，与 would not have finished 矛盾。'
    ],
    g: ['虚拟语气', 'But for', '隐含条件'],
    c: 'but for = 要不是（后接名词），主句用虚拟：过去 would have done，现在 would do；注意与 except for（除……之外）区别。'
  },
  {
    ch: 1, k: '虚拟语气：without 引出的隐含条件', t: 's', d: 2,
    q: 'Without your support, I ______ the competition last week.',
    o: ['would not have won', 'did not win', 'have not won', 'will not win'], a: 0,
    e: [
      'Without your support 是隐含的虚拟条件“要是没有你的支持”，last week 指过去，主句用 would not have + 过去分词 won。',
      'did not win 是一般过去时陈述；have not won 是现在完成时；will not win 是一般将来时，都不能表示与过去事实相反的虚拟。'
    ],
    m: [
      '看到 last week 就选一般过去时 did not win，忽略 without 引出的虚拟条件。',
      '选 have not won，把虚拟语气与现在完成时混淆。'
    ],
    g: ['虚拟语气', 'without', '过去事实相反'],
    c: 'without/but for + 名词可引出隐含虚拟条件；主句时间决定形式：过去 would have done，现在 would do。看句中的时间状语。'
  },
  {
    ch: 1, k: '虚拟语气：if + were to do 表将来', t: 's', d: 2,
    q: 'If it ______ tomorrow, the outdoor concert would be cancelled.',
    o: ['were to rain', 'rains', 'rained', 'had rained'], a: 0,
    e: [
      'if 从句表示对将来情况的假设，可用 were to + 动词原形，主句用 would + 动词原形，故用 were to rain。',
      'rains 是真实条件的陈述语气；rained 表与现在事实相反；had rained 表与过去事实相反，均与 tomorrow 和主句 would be cancelled 不匹配。'
    ],
    m: [
      '选 rains，按真实条件句处理，忽略主句 would be cancelled 的虚拟。',
      '选 rained，忽略 tomorrow 指将来；将来虚拟可用 were to do。'
    ],
    g: ['虚拟语气', 'were to do', '将来假设'],
    c: 'if 虚拟条件句：与现在相反用一般过去时；与过去相反用过去完成时；与将来相反可用 were to do / should do / 一般过去时。'
  }
]

// 二、语法进阶：情态动词完成式、强调、省略与比较
const grammarC2 = [
  {
    ch: 1, k: '情态动词完成式：should have done 表本应做而未做', t: 's', d: 2,
    q: 'You ______ me about the change earlier; I would have made better preparations.',
    o: ['should have told', 'should tell', 'must tell', 'would tell'], a: 0,
    e: [
      'should have + 过去分词表示“本应该做而实际没做”，与后半句 would have made 的虚拟语气呼应，故用 should have told。',
      'should tell 表现在或将来应该；must tell 表必须；would tell 表意愿或过去将来，均不能表达对过去的遗憾或责备。'
    ],
    m: [
      '选 should tell，忽略 earlier 和 would have made 指向过去。',
      '选 would tell，把 would 与 should 的虚拟含义混用。'
    ],
    g: ['情态动词', 'should have done', '虚拟语气'],
    c: 'should/ought to have done = 本应做而未做；shouldn’t have done = 本不该做却做了；needn’t have done = 本不必做却做了。'
  },
  {
    ch: 1, k: '情态动词完成式：could have done 表过去本可以做而未做', t: 's', d: 2,
    q: 'We ______ the earlier train, but we did not leave the office in time.',
    o: ['could have taken', 'can take', 'could take', 'must have taken'], a: 0,
    e: [
      'could have + 过去分词表示“过去本可以做而未做”，后半句 but we did not leave... 说明实际没赶上，故用 could have taken。',
      'can take 表现在或将来；could take 只表过去能力，不表示“本可以却没有”；must have taken 表对过去的肯定推测，与 but 分句矛盾。'
    ],
    m: [
      '选 could take，忽略“本可以但实际没有”的含义。',
      '选 must have taken，把“本可以”误作“一定做了”。'
    ],
    g: ['情态动词', 'could have done', '过去未实现'],
    c: 'could have done = 过去本可以做（实际没做）；must have done = 对过去的肯定推测；can’t have done = 对过去的否定推测。'
  },
  {
    ch: 1, k: '情态动词完成式：needn’t have done 表本不必做却做了', t: 's', d: 2,
    q: 'You ______ so much food for the picnic; there were only two of us.',
    o: ['needn’t have brought', 'mustn’t have brought', 'needn’t bring', 'didn’t need bring'], a: 0,
    e: [
      'needn’t have + 过去分词表示“过去本不必做却做了”；后半句 there were only two of us 说明带那么多食物是多余的，故用 needn’t have brought。',
      'mustn’t have brought 不表示“本不必”；needn’t bring 表现在或将来；didn’t need bring 不符合 need 的用法（应为 didn’t need to bring）。'
    ],
    m: [
      '把 needn’t have done 与 didn’t need to do 混用。',
      '选 mustn’t have brought，误把 mustn’t 当作“本不必”。'
    ],
    g: ['情态动词', 'needn’t have done', '过去多余动作'],
    c: 'needn’t have done = 过去本不必做却做了；didn’t need to do = 过去不必做（一般指没有做）；mustn’t have done 不是规范表达。'
  },
  {
    ch: 1, k: '情态动词完成式：shouldn’t have done 表本不该做却做了', t: 's', d: 2,
    q: 'I ______ your dictionary without asking; please forgive me.',
    o: ['shouldn’t have borrowed', 'shouldn’t borrow', 'mustn’t borrow', 'needn’t have borrowed'], a: 0,
    e: [
      'shouldn’t have + 过去分词表示“本不应该做却做了”，这里为未经允许借了词典而道歉，故用 shouldn’t have borrowed。',
      'shouldn’t borrow 表现在或将来；mustn’t borrow 表禁止；needn’t have borrowed 表“本不必借却借了”，与语境不符。'
    ],
    m: [
      '选 shouldn’t borrow，忽略借词典已经发生。',
      '选 needn’t have borrowed，把“不该”误作“不必”。'
    ],
    g: ['情态动词', 'shouldn’t have done', '道歉语境'],
    c: 'shouldn’t have done = 本不该做却做了（含责备/后悔）；needn’t have done = 本不必做却做了；mustn’t 表禁止，不与 have done 表过去遗憾。'
  },
  {
    ch: 1, k: '情态动词完成式：might have done 表对过去的弱推测', t: 's', d: 2,
    q: 'The road is wet. It ______ recently.',
    o: ['might have rained', 'might rain', 'must rain', 'can rain'], a: 0,
    e: [
      '“路面湿”是现在的证据，recently 指过去近期，对过去发生的情况作不太确定的推测用 might have + 过去分词，故用 might have rained。',
      'might rain 表对将来的推测；must rain 和 can rain 不能与 recently 连用表示对过去的推测。'
    ],
    m: [
      '选 might rain，忽略 recently 和“路面湿”是对已发生情况的推测。',
      '选 must rain，忽略 must 表肯定推测时，对过去要用 must have done。'
    ],
    g: ['情态动词', 'might have done', '过去推测'],
    c: '对过去的推测：must have done（肯定）、can’t have done（否定）、may/might have done（可能）、could have done（可能）。对现在推测用 must/may/might + 动词原形。'
  },
  {
    ch: 1, k: '情态动词完成式：can’t have done 表否定推测', t: 's', d: 2,
    q: 'The ground is dry. It ______ last night.',
    o: ['can’t have rained', 'mustn’t have rained', 'can’t rain', 'didn’t have to rain'], a: 0,
    e: [
      '“地面是干的”与“昨晚下过雨”矛盾，对过去情况的否定推测用 can’t have + 过去分词，故用 can’t have rained。',
      'mustn’t have rained 不是规范表达；can’t rain 是表现在或将来；didn’t have to rain 意为“不必下雨”，语义不通。'
    ],
    m: [
      '把 mustn’t 当作 must 的否定来表否定推测，选 mustn’t have rained。',
      '选 can’t rain，忽略 last night 指过去。'
    ],
    g: ['情态动词', 'can’t have done', '否定推测'],
    c: '对过去的否定推测用 can’t/couldn’t have done，不用 mustn’t have done；mustn’t 表禁止。看句子是对现在还是过去情况的推测。'
  },
  {
    ch: 1, k: '强调句：It was...that...', t: 's', d: 2,
    q: 'It was in the school library ______ I first met Professor Wang.',
    o: ['that', 'where', 'which', 'when'], a: 0,
    e: [
      '本句是强调句型 It was + 被强调部分（in the school library）+ that + 其余部分，去掉 It was...that 后仍为完整句子，故用 that。',
      'where/which/when 都不能构成强调句型；若用 where 则变成定语从句结构，但先行词和句子关系不成立。'
    ],
    m: [
      '看到 in the school library 是地点就选 where，忽略这是强调句。',
      '把强调句与定语从句混淆，选 which。'
    ],
    g: ['强调句', 'It was...that...', '连接词'],
    c: '判断强调句：去掉 It is/was 和连接词后，句子仍完整且意思不变，则用 that；强调人时也可用 who，但地点、时间仍常用 that。'
  },
  {
    ch: 1, k: '强调谓语：do/does/did + 动词原形', t: 's', d: 2,
    q: 'I ______ hope that you will consider my suggestion.',
    o: ['do', 'did', 'does', 'done'], a: 0,
    e: [
      '在肯定句中用 do/does/did + 动词原形可以强调谓语，意为“的确、确实”；主语 I 且为现在时，用 do hope。',
      'did 表过去强调，与后面的 will consider 时态不协调；does 用于第三人称单数；done 是过去分词，不能作助动词强调。'
    ],
    m: [
      '选 did，忽略“希望”是现在的态度，且后面是 will consider。',
      '选 does 或 done，不清楚强调谓语用 do/does/did + 动词原形。'
    ],
    g: ['强调句', 'do + 动词原形', '谓语强调'],
    c: '强调谓语用 do/does/did + 动词原形，时态由 do 体现；强调主语、宾语、状语等句子成分用 It is/was...that... 强调句。'
  },
  {
    ch: 1, k: '倒装：So + 助动词 + 主语 表“也一样”', t: 's', d: 2,
    q: '— I have already seen the exhibition. — So ______ I, and I found it really inspiring.',
    o: ['have', 'do', 'am', 'did'], a: 0,
    e: [
      '“So + 助动词 + 主语”表示前面所说的情况也适用于后者；上句用现在完成时 have seen，故用 So have I。',
      'do/am/did 与上句的助动词 have 不一致；若用“So I have”则表示“确实如此”，语序不同且语义不同。'
    ],
    m: [
      '选 do，忽略上句谓语是 have seen（现在完成时）。',
      '把 So have I（我也是）与 So I have（确实如此）的语序混用。'
    ],
    g: ['倒装句', 'So + 助动词 + 主语', '现在完成时'],
    c: 'So + 助动词 + 主语 = 也一样；So + 主语 + 助动词 = 确实如此。助动词的时态和人称要与前句保持一致。'
  },
  {
    ch: 1, k: '倒装：nor/neither + 助动词 + 主语', t: 's', d: 2,
    q: 'My brother can’t drive, and nor ______ my sister.',
    o: ['can', 'does', 'is', 'has'], a: 0,
    e: [
      '前句谓语是 can’t drive，用 can 的情态动词；nor 位于分句句首时要部分倒装：nor can my sister，表示“我妹妹也不会”。',
      'does/is/has 与前句的情态动词 can 不一致，且不能构成“也不会开车”的省略结构。'
    ],
    m: [
      '选 does，忽略前句是 can’t drive 而非一般现在时实义动词。',
      '把 nor 后的语序写成 nor my sister can，忘记倒装。'
    ],
    g: ['倒装句', 'nor', '情态动词'],
    c: '表示“某人也不……”时用 Neither/Nor + 助动词/情态动词 + 主语；助动词与前句保持一致，前句有情态动词 can 则用 can。'
  },
  {
    ch: 1, k: '比较结构：The more..., the more...', t: 's', d: 1,
    q: '______ you practise speaking English, the more confident you will become.',
    o: ['The more', 'More', 'The most', 'Much more'], a: 0,
    e: [
      '“The + 比较级..., the + 比较级...”表示“越……，就越……”。前半句缺比较级 more，且 the 不能省略，故用 The more。',
      'More 缺少 the，不能构成该结构；The most 是最高级；Much more 不能直接用于该句型句首。'
    ],
    m: [
      '选 More，忽略 the + 比较级结构中的 the。',
      '选 The most，把 more 与最高级 most 混用。'
    ],
    g: ['比较结构', 'the more...the more', '比较级'],
    c: '“The + 比较级 + 主谓, the + 比较级 + 主谓”表示“越……越……”；比较级前的 the 不能省略，most 是最高级。'
  },
  {
    ch: 1, k: '比较结构：not so much A as B', t: 's', d: 3,
    q: 'The success was due not so much to luck ______ to careful planning.',
    o: ['as', 'than', 'but', 'that'], a: 0,
    e: [
      'not so much A as B 是固定比较结构，意为“与其说是 A，不如说是 B”，后半句用 as，并保留 to careful planning。',
      'than 用于普通比较级；but 不构成 not so much...as...；that 也不能与前面的 not so much 搭配。'
    ],
    m: [
      '选 than，忽略 not so much...as... 是固定结构。',
      '选 but，受 not only...but also... 干扰。'
    ],
    g: ['比较结构', 'not so much...as...', '固定结构'],
    c: 'not so much A as B = 与其说是 A，不如说是 B；注意 as 后可接名词、介词短语或从句。'
  },
  {
    ch: 1, k: '比较级 + than any other + 单数名词', t: 's', d: 2,
    q: 'The Yangtze River is longer than ______ river in China.',
    o: ['any other', 'any', 'other', 'the other'], a: 0,
    e: [
      '同一范围内比较时，为避免把主语自身也算进去，用“比较级 + than any other + 单数名词”，故用 any other。',
      'any river 包括 the Yangtze River 自身，逻辑上变成“长江比长江长”；other 后接单数名词时缺限定词；the other 指两者中的另一个，不符合。'
    ],
    m: [
      '选 any river，忽略长江本身也是中国的一条河。',
      '选 other river，忽略 other 前缺 any。'
    ],
    g: ['比较结构', 'any other', '同一范围比较'],
    c: '同一范围内比较：比较级 + than any other + 单数名词；不同范围比较：比较级 + than any + 名词。判断是否要把主语自身排除。'
  },
  {
    ch: 1, k: '倒装：So + 形容词/副词 + that... 的部分倒装', t: 's', d: 2,
    q: 'So loudly ______ that the whole street could hear him.',
    o: ['did he sing', 'he sang', 'sang he', 'he did sing'], a: 0,
    e: [
      'So loudly 置于句首，主句用部分倒装：助动词 did 提前，主语 he 后接动词原形 sing，即 did he sing。',
      'he sang 是正常语序，未倒装；sang he 是完全倒装语序错误；he did sing 是强调结构，不用于 so...that 的倒装。'
    ],
    m: [
      '选 he sang，忽略 So loudly 置于句首要求部分倒装。',
      '把部分倒装写成完全倒装 sang he。'
    ],
    g: ['倒装句', 'so...that', '部分倒装'],
    c: 'so + 形容词/副词位于句首时，主句要部分倒装：助动词 + 主语 + 动词原形；that 引导的结果状语从句保持正常语序。'
  },
  {
    ch: 1, k: '倒装：Not only...but also... 前倒后不倒', t: 's', d: 2,
    q: 'Not only ______ the exam, but he also got the highest score.',
    o: ['did he pass', 'he passed', 'he did pass', 'passed he'], a: 0,
    e: [
      'Not only 位于句首时，前一分句用部分倒装：did he pass；but also 后的分句保持正常语序 he also got...。',
      'he passed 是正常语序，未倒装；he did pass 是强调结构；passed he 是完全倒装，均不符合。'
    ],
    m: [
      '选 he passed，忽略 Not only 位于句首的倒装。',
      '把 but also 后面的分句也倒装，写出 but also did he get...。'
    ],
    g: ['倒装句', 'Not only...but also...', '部分倒装'],
    c: 'Not only 位于句首连接分句时，前倒后不倒：Not only did he pass..., but he also got...；若连接主语则不倒装。'
  },
  {
    ch: 1, k: 'it 作形式宾语：find it + adj. + to do', t: 's', d: 2,
    q: 'I find it hard ______ the difference between the two words.',
    o: ['to tell', 'telling', 'tell', 'told'], a: 0,
    e: [
      'find it + 形容词 + to do sth. 中 it 是形式宾语，真正宾语是不定式 to tell；tell the difference 意为“辨别区别”。',
      'telling 不能作 find 的真正宾语结构中的不定式；tell 和 told 也不能直接放在形容词 hard 后。'
    ],
    m: [
      '选 telling，忽略 find it hard 后要用不定式 to do 作真正宾语。',
      '选 tell 原形，忽略这里是 find it hard to do 的固定结构。'
    ],
    g: ['it 作形式宾语', '不定式', 'find it + adj.'],
    c: 'find/think/make/consider + it + 形容词/名词 + to do/that 从句；it 是形式宾语，不定式或从句才是真正宾语。'
  },
  {
    ch: 1, k: 'enough to do 结构', t: 's', d: 1,
    q: 'The room is not big enough ______ twenty people.',
    o: ['to hold', 'holding', 'hold', 'held'], a: 0,
    e: [
      '“形容词/副词 + enough + to do”表示“足够……可以做某事”，故用不定式 to hold。',
      'enough 后不能接动名词 holding 表目的；hold 和 held 也不能直接接在 enough 后。'
    ],
    m: [
      '选 holding，忽略 enough 后常用不定式 to do。',
      '选 hold 原形，漏掉 to。'
    ],
    g: ['固定结构', 'enough to do', '不定式'],
    c: 'big enough to do sth. = 足够大，可以容纳/做……；enough 修饰形容词时放在形容词之后，后接不定式。'
  },
  {
    ch: 1, k: 'too...to... 结构', t: 's', d: 1,
    q: 'The box was too heavy for the little boy ______.',
    o: ['to carry', 'carrying', 'carry', 'carried'], a: 0,
    e: [
      '“too + 形容词 + for sb. + to do”表示“太……以至于某人不能做……”，故用不定式 to carry。',
      'carrying 是现在分词，carry 是动词原形，carried 是过去分词，都不能直接用于 too...to... 的不定式结构。'
    ],
    m: [
      '选 carry，忽略 too...to... 中 to 后要用动词原形（带 to 的不定式）。',
      '选 carrying，把不定式误作分词。'
    ],
    g: ['固定结构', 'too...to...', '不定式'],
    c: 'too + adj./adv. + to do = 太……而不能……；for sb. 可放在不定式前说明动作执行者。注意 to 后接动词原形。'
  },
  {
    ch: 1, k: '固定结构：cannot help but do', t: 's', d: 2,
    q: 'We cannot help but ______ at his funny performance.',
    o: ['laugh', 'laughing', 'to laugh', 'laughed'], a: 0,
    e: [
      'cannot help but do sth. 是固定结构，意为“忍不住做某事、不得不做”，but 后接动词原形 laugh。',
      'cannot help laughing 也可以表达“忍不住笑”，但本题已有 but，后面不能接 laughing；to laugh 和 laughed 也不符合 cannot help but 的结构。'
    ],
    m: [
      '受 cannot help doing 的影响填 laughing，忽略本题有 but。',
      '填 to laugh，误用 cannot help but to do。'
    ],
    g: ['固定结构', 'cannot help but do', '动名词与不定式'],
    c: 'cannot help doing = cannot help but do = 情不自禁做某事。有 but 时后接动词原形，没有 but 时用动名词。'
  },
  {
    ch: 1, k: '固定句型：Would you mind doing...?', t: 's', d: 1,
    q: 'Would you mind ______ the window? It is a bit cold in here.',
    o: ['closing', 'to close', 'close', 'closed'], a: 0,
    e: [
      'Would you mind doing...? 是委婉请求的固定句型，mind 后接动名词，故用 closing。',
      'mind 后不能接不定式 to close；close 和 closed 也不能直接作 mind 的宾语。'
    ],
    m: [
      '选 to close，把 Would you mind 后误用不定式。',
      '选 close 原形，忽略 mind 后要接动名词。'
    ],
    g: ['固定句型', 'mind doing', '动名词'],
    c: 'Would you mind doing...? 表示“你介意做……吗？”，mind 后接动名词；肯定回答常用 Of course not./Not at all.。'
  }
]

// 二、语法进阶：多项选择题组
const grammarMulti = [
  {
    ch: 1, k: '非谓语进阶辨错：完成式与完成被动式', t: 'm', d: 3,
    q: 'A student is reviewing sentence patterns for the writing test. Which TWO sentences are grammatically correct?',
    o: [
      'Having finished the report, she went home.',
      'Having finishing the report, she went home.',
      'Not having been invited, he stayed at home.',
      'Not having been invite, he stayed at home.'
    ],
    a: [0, 2],
    e: [
      '“完成报告”先于“回家”，且 she 与 finish 主动，用完成式 Having finished；“未被邀请”发生在“待在家”之前且 he 与 invite 被动，用完成被动式 Not having been invited。这两句正确。',
      'Having finishing 中完成式结构应为 having + 过去分词，不能用现在分词；Not having been invite 中被动式应为 been + 过去分词 invited，不能用原形 invite。'
    ],
    m: [
      '把完成式写成 having + doing。',
      '在被动完成式里漏掉过去分词，写成 been invite。'
    ],
    g: ['非谓语进阶辨错', '完成式', '完成被动式'],
    c: '现在分词完成式 having done；完成被动式 having been done；否定 not 放在最前。结构中的 done 必须是过去分词。'
  },
  {
    ch: 1, k: '定语从句进阶辨错：介词 + whom 与 whose', t: 'm', d: 3,
    q: 'A student is proofreading a letter of application. Which TWO sentences are grammatically correct?',
    o: [
      'The professor to whom I wrote the email has replied.',
      'The professor to who I wrote the email has replied.',
      'The candidate whose application was late still received an interview.',
      'The candidate who application was late still received an interview.'
    ],
    a: [0, 2],
    e: [
      'write to sb. 中介词 to 提前后，指人要用 whom：to whom I wrote the email；whose 在从句中作 application 的定语，表所属关系。这两句正确。',
      '介词后不能用 who 作宾语，应为 whom；who 不能直接修饰名词 application，表所属关系要用 whose。'
    ],
    m: [
      '认为 who 和 whom 可以任意替换，写出 to who。',
      '在名词 application 前用 who，忽略所属关系。'
    ],
    g: ['定语从句进阶辨错', '介词 + whom', 'whose'],
    c: '介词后指人用 whom、指物用 which；whose 作定语后接名词。可以把定语从句还原成完整句来检查介词和所属关系。'
  },
  {
    ch: 1, k: '倒装与虚拟语气进阶辨错：No sooner 与 If only', t: 'm', d: 3,
    q: 'A student is checking a notice for a debate club. Which TWO sentences are grammatically correct?',
    o: [
      'No sooner had the bell rung than the students rushed out.',
      'No sooner the bell had rung than the students rushed out.',
      'If only I had taken your advice earlier.',
      'If only I have taken your advice earlier.'
    ],
    a: [0, 2],
    e: [
      'No sooner...than... 中 No sooner 置于句首，主句用部分倒装 had the bell rung；If only 后接过去完成时 had taken 表对过去的遗憾。这两句正确。',
      'No sooner 后是正常语序 the bell had rung，未倒装；If only 后表过去遗憾应用过去完成时，have taken 是现在完成时。'
    ],
    m: [
      'No sooner 后不倒装，写成 the bell had rung。',
      'If only 后误用现在完成时 have taken。'
    ],
    g: ['倒装句', '虚拟语气', 'No sooner...than...', 'If only'],
    c: 'No sooner + had + 主语 + done + than...；If only 后接过去完成时表过去遗憾。先判断是否触发倒装，再判断虚拟时间。'
  },
  {
    ch: 1, k: '比较与状语从句辨错：any other 与 not so much...as', t: 'm', d: 3,
    q: 'A student is editing a report about a school project. Which TWO sentences are correct in both grammar and logic?',
    o: [
      'The Yangtze River is longer than any other river in China.',
      'The Yangtze River is longer than any river in China.',
      'The delay was caused not so much by the weather as by poor planning.',
      'The delay was caused not so much by the weather than by poor planning.'
    ],
    a: [0, 2],
    e: [
      '同一范围内比较用 than any other + 单数名词，any other river 把长江自身排除在外，逻辑正确；not so much A as B 是固定结构，意为“与其说……不如说……”。这两句正确。',
      'any river 包括长江自身，造成“长江比长江长”的逻辑错误；not so much...as... 中不能用 than。这两句错误。'
    ],
    m: [
      '忽略比较范围包括长江自身，选 any river。',
      '把 not so much...as... 与比较级 than 混用。'
    ],
    g: ['比较结构', 'any other', 'not so much...as...'],
    c: '同一范围比较用 than any other + 单数名词；not so much A as B 是固定搭配。比较题既看语法，也看比较对象是否排除了自身。'
  }
]

// 三、写作基础：应用文格式、语域与段落写作（均为客观题）
const writingA = [
  {
    ch: 2, k: '申请邮件开头：直接说明写信目的', t: 's', d: 1,
    q: 'You are applying for a part-time position at a city library. Which opening is most appropriate for your email?',
    o: [
      'I am writing to apply for the part-time position advertised on your website.',
      'Hey, give me the job.',
      'I am writing to ask whether you like reading books.',
      'What is the salary? I will not say anything else.'
    ],
    a: 0,
    e: [
      '申请邮件的开头应直接、清楚地说明写信目的和申请的岗位，语气礼貌正式。I am writing to apply for... 这句话既说明写信目的，也点明申请岗位，信息明确，符合语域。',
      'Hey, give me the job 过于直接、口语化；询问对方是否喜欢读书与申请岗位无关；只问工资并以 I will not say anything else 结尾，语气生硬且信息不完整。'
    ],
    m: [
      '把开头写成单纯的问候或与申请无关的问题，收件人无法快速了解来信目的。',
      '认为越短越好而用祈使句 Give me the job，忽略正式申请邮件的礼貌语域。'
    ],
    g: ['申请邮件', '开头', '语域'],
    c: '申请邮件首段可用“I am writing to apply for + 岗位（+ 信息来源）”，再简要说明自身条件；避免命令句、无关提问和口语化表达。'
  },
  {
    ch: 2, k: '正式邮件结尾：Yours sincerely 与 Best wishes 的语域', t: 's', d: 1,
    q: 'You have finished a job application email to a company you do not know well. Which closing is most appropriate?',
    o: ['Yours sincerely,', 'Cheers,', 'See you,', 'Love,'],
    a: 0,
    e: [
      'Yours sincerely 是正式邮件的常用结束语，语气礼貌、得体，适合写给不熟悉的公司或招聘人员。',
      'Cheers、See you 属于熟人间的非正式表达；Love 更用于亲密关系，都不适合正式求职邮件。'
    ],
    m: [
      '把 Cheers 当作通用的“谢谢”用于求职邮件，忽略其口语化语域。',
      '用 See you 或 Love 结束正式邮件，把邮件当成私人聊天。'
    ],
    g: ['正式邮件', '结束语', '语域'],
    c: '正式邮件结束语可用 Yours sincerely / Yours faithfully / Best regards 等；Cheers、See you、Love 留给非正式场合。'
  },
  {
    ch: 2, k: '投诉邮件主题行：事由具体明确', t: 's', d: 1,
    q: 'You stayed in a hotel and want to complain about the noise from the room above. Which email subject line is most appropriate?',
    o: ['Complaint about Noise from Room 506', 'Hello', 'Important!!!', 'My Stay'],
    a: 0,
    e: [
      '投诉邮件的主题行应让收件人迅速了解邮件事由和关键信息。Complaint about Noise from Room 506 点明“投诉”和“506 房间的噪音”，简洁明确。',
      'Hello 没有信息量；Important!!! 只用夸张标点制造紧迫感；My Stay 过于笼统，看不出是投诉。'
    ],
    m: [
      '只写问候语或模糊的 My Stay，收件人无法预判邮件内容。',
      '用多个感叹号表达情绪，忽略投诉邮件需要正式、客观的语域。'
    ],
    g: ['投诉邮件', '主题行', '语域'],
    c: '主题行用“事由 + 关键对象/地点”的名词短语，如 Complaint about Noise from Room 506；避免空泛、夸张标点和纯问候语。'
  },
  {
    ch: 2, k: '正式邮件称呼：Dear Sir or Madam 的用法', t: 's', d: 1,
    q: 'You are writing a formal email to a company whose manager’s name you do not know. Which salutation is most appropriate?',
    o: ['Dear Sir or Madam,', 'Hi there,', 'Hello friend,', 'Hey guys,'],
    a: 0,
    e: [
      '不知道收件人姓名、写信给公司或机构时，可用 Dear Sir or Madam, 作为正式称呼。',
      'Hi there、Hello friend、Hey guys 都过于口语化，不适合首次写给机构的正式邮件。'
    ],
    m: [
      '用 Hi there 或 Hey guys 作为正式邮件称呼，忽略双方并不熟悉。',
      '知道对方是经理却不知道姓名，仍用 Dear friend，语域不当。'
    ],
    g: ['正式邮件', '称呼', '语域'],
    c: '知道姓名用 Dear Mr./Ms. + 姓；不知道姓名可用 Dear Sir or Madam, 或 Dear Hiring Manager,；避免 Hi there、Hey guys 等非正式称呼。'
  },
  {
    ch: 2, k: '非正式邮件开头：问候朋友近况', t: 's', d: 1,
    q: 'You are writing to an old friend who has just moved to another city. Which opening is most natural?',
    o: [
      'How is everything going in your new city?',
      'I am writing to apply for the position advertised on your website.',
      'Dear Sir or Madam,',
      'We regret to inform you that your application was unsuccessful.'
    ],
    a: 0,
    e: [
      '写给老朋友的非正式邮件可用轻松、亲切的问候开头，How is everything going in your new city? 自然地关心对方在新城市的生活。',
      '申请职位、Dear Sir or Madam 和 We regret to inform you... 都是正式商务/公函表达，与熟人邮件不符。'
    ],
    m: [
      '把正式申请信的开头套用到朋友邮件中，忽略收件人是老朋友。',
      '认为所有英语邮件都必须正式，连问候朋友也用 Dear Sir or Madam。'
    ],
    g: ['非正式邮件', '开头', '语域'],
    c: '根据收件人选择语域：朋友用 How is everything going? / I hope you are doing well. 等亲切说法；机构用 I am writing to... 等正式表达。'
  },
  {
    ch: 2, k: '申请邮件：用一句话说明写信目的', t: 's', d: 1,
    q: 'You are writing an email to apply for a summer volunteer program. Which sentence states your purpose most clearly?',
    o: [
      'I am writing to apply for the summer volunteer program.',
      'I like summer.',
      'Please read my email.',
      'I am writing because I have a pen.'
    ],
    a: 0,
    e: [
      '申请邮件的首段应直接说明写信目的：I am writing to apply for the summer volunteer program. 点明申请项目，信息完整。',
      'I like summer 与申请项目无关；Please read my email 没有说明目的；I am writing because I have a pen 逻辑不通。'
    ],
    m: [
      '用与申请无关的爱好或事实开头，让收件人找不到写信目的。',
      '只说 Please read my email，却没有说明要申请什么。'
    ],
    g: ['申请邮件', '写信目的', '语域'],
    c: '首段用 I am writing to apply for... / I am writing to express my interest in... 直接点明目的和具体项目。'
  },
  {
    ch: 2, k: '正式语域：避免缩写形式', t: 's', d: 1,
    q: 'You are writing a formal letter of application. Which sentence avoids contractions and uses formal language?',
    o: [
      'I do not have much work experience, but I am eager to learn.',
      'I don’t have much work experience, but I’m eager to learn.',
      'I ain’t got much work experience, and I wanna learn.',
      'I got no experience, but I’m dying to learn.'
    ],
    a: 0,
    e: [
      '正式书面语通常不使用 don’t、I’m 等缩写；I do not have much work experience, but I am eager to learn. 用 do not 和 I am，用词正式、礼貌。',
      'I don’t have much... 和 I got no experience... 使用 don’t、I’m 等缩写；I ain’t got... 中的 ain’t、wanna 属于非正式甚至不规范的表达，都不适合正式申请信。'
    ],
    m: [
      '把 I’m、don’t 等口语缩写写进正式申请信，忽略书面语域。',
      '用 ain’t、wanna 等口语词代替正式表达。'
    ],
    g: ['正式语域', '缩写', '申请信'],
    c: '正式书面语一般把 don’t、I’m、can’t 等展开为 do not、I am、cannot；避免 ain’t、wanna、gonna 等口语形式。'
  },
  {
    ch: 2, k: '正式请求：Could you please...?', t: 's', d: 1,
    q: 'You need information about a course from the course office. Which sentence is the most polite request?',
    o: [
      'Could you please send me some information about the course?',
      'Send me the information now.',
      'Give me everything about the course.',
      'You must tell me about the course.'
    ],
    a: 0,
    e: [
      'Could you please + 动词原形是礼貌的请求方式，语气委婉，适合向课程办公室咨询。',
      'Send me...now 是命令句，语气生硬；Give me everything about the course 过于强硬、要求不明确；You must tell me... 带有强迫意味。'
    ],
    m: [
      '把祈使句当作礼貌请求，写出 Send me...now。',
      '用 must 向机构提出要求，语气像命令而不是询问。'
    ],
    g: ['正式请求', '礼貌表达', '语域'],
    c: '向机构或陌生人提请求时用 Could you please...? / I would be grateful if you could...；避免祈使句和 must。'
  },
  {
    ch: 2, k: '正式道歉：I apologize for the delay', t: 's', d: 1,
    q: 'You are replying late to a professor’s email. Which sentence is most appropriate for a formal apology?',
    o: [
      'I apologize for the delay in replying to your email.',
      'Sorry I was lazy.',
      'You emailed me too early.',
      'I forgot, so what?'
    ],
    a: 0,
    e: [
      '正式道歉应说明道歉的事由并表示责任，I apologize for the delay in replying to your email. 语气正式、得体。',
      'Sorry I was lazy 过于随意且把原因归结为个人懒惰；You emailed me too early 在推卸责任；I forgot, so what? 既不礼貌也不正式。'
    ],
    m: [
      '用 Sorry I was lazy 这类口语化、自贬的表达代替正式道歉。',
      '把迟回邮件归咎于对方，忽略道歉信应承担责任。'
    ],
    g: ['正式邮件', '道歉', '语域'],
    c: '正式道歉可用 I apologize for the delay in... / I am sorry for not replying sooner.，并简要说明原因、提出补救；避免推卸责任和反问。'
  },
  {
    ch: 2, k: '投诉信开头：I am writing to complain about...', t: 's', d: 1,
    q: 'You are writing a letter of complaint to a bookstore about a damaged book you received. Which opening is most appropriate?',
    o: [
      'I am writing to complain about a damaged book I ordered from your store.',
      'You people are all thieves.',
      'I want to complain about my homework.',
      'I am writing to apply for a job in your store.'
    ],
    a: 0,
    e: [
      '投诉信开头应客观说明投诉对象和问题：I am writing to complain about a damaged book I ordered from your store.，信息具体、语气正式。',
      'You people are all thieves 是人身攻击；抱怨作业与书店无关；申请工作不是投诉。'
    ],
    m: [
      '用辱骂或夸张指责开头，忽略投诉信应陈述事实。',
      '没有点明具体问题（收到破损的书），只写 I want to complain。'
    ],
    g: ['投诉信', '开头', '语域'],
    c: '投诉信开头可用 I am writing to complain about + 问题/订单，然后客观陈述事实、说明期望的解决方式。避免侮辱性语言。'
  },
  {
    ch: 2, k: '婉拒邀请：I regret to say that I cannot...', t: 's', d: 1,
    q: 'You cannot attend your classmate’s birthday party. Which reply politely declines the invitation?',
    o: [
      'I regret to say that I cannot attend your birthday party.',
      'I would be delighted to come to your party.',
      'No, I do not like your party.',
      'Thanks for inviting me, but I will not come because I hate parties.'
    ],
    a: 0,
    e: [
      '婉拒邀请应表示感谢、说明不能参加并表达遗憾：I regret to say that I cannot attend your birthday party. 语气礼貌而明确。',
      'I would be delighted to come 是接受邀请；No, I do not like your party 和 because I hate parties 过于无礼，会伤害对方感情。'
    ],
    m: [
      '把接受邀请的句子 I would be delighted to come 当作婉拒。',
      '直接说 I hate parties，忽略拒绝也需要顾及对方感受。'
    ],
    g: ['邀请回复', '婉拒', '语域'],
    c: '婉拒可用 Thank you for inviting me, but I regret to say that I cannot attend...；先感谢、再说明不能参加、最后表达祝愿。'
  },
  {
    ch: 2, k: '通知标题：English Club Members Wanted 类标题', t: 's', d: 1,
    q: 'The school English club needs new members. Which title is most suitable for the notice?',
    o: ['English Club Members Wanted', 'A Story About My Holiday', 'My Favourite Food', 'How to Make a Kite'],
    a: 0,
    e: [
      '通知标题应简洁地说明事由。English Club Members Wanted 意为“英语俱乐部招募成员”，对象和目的清楚。',
      'A Story About My Holiday、My Favourite Food、How to Make a Kite 都是记叙文或说明文标题，不能提示这是招新通知。'
    ],
    m: [
      '把通知写成个人故事或食谱，忽略标题要概括通知事由。',
      '选与“招募成员”无关的标题，读者无法判断通知内容。'
    ],
    g: ['通知', '标题', '应用文'],
    c: '通知标题用简短的名词短语或 Wanted 结构点明主题，如 English Club Members Wanted、Volunteers Wanted、Notice on...。'
  },
  {
    ch: 2, k: '通知要素：who、what、when、where、contact', t: 's', d: 2,
    q: 'A notice must give the key information for readers. Which item is NOT necessary in a notice about an English speech contest?',
    o: [
      'The contest’s date and place.',
      'The organizer’s favourite colour.',
      'Who can take part in the contest.',
      'How to sign up and whom to contact.'
    ],
    a: 1,
    e: [
      '通知需要说明活动的时间、地点、参加对象和报名/联系方式等关键信息。日期地点、参赛对象、报名方式和联系人都是必要信息。',
      '组织者最喜欢的颜色与英语演讲比赛的时间、地点、参与方式和报名无关，不是通知的必要信息。'
    ],
    m: [
      '认为通知越详细越好，把组织者的个人喜好写进去，反而让关键信息不突出。',
      '忽略报名方式和联系人，导致读者不知道如何参加。'
    ],
    g: ['通知', '信息完整性', '应用文'],
    c: '写通知先列清 who / what / when / where / how (contact) 五要素；与活动无关的个人信息可删去。'
  },
  {
    ch: 2, k: '寻物启事：描述物品、时间地点与联系方式', t: 's', d: 1,
    q: 'You lost a student ID card on campus. Which sentence gives the most useful description for a lost notice?',
    o: [
      'I lost my student ID card in the dining hall yesterday; please call me at 138-0000-0000.',
      'I lost something. Please help me.',
      'I lost my ID card because I am careless.',
      'Please return my card to me now.'
    ],
    a: 0,
    e: [
      '寻物启事应说明丢失物品、丢失时间地点和联系方式，方便拾到者归还。I lost my student ID card in the dining hall yesterday; please call me at 138-0000-0000. 包含 student ID card、dining hall、yesterday 和电话号码，信息完整。',
      'I lost something 没有说明物品；只解释自己粗心没有提供查找线索；Please return my card to me now 没有说明如何联系。'
    ],
    m: [
      '只写 I lost something，拾到者无法判断是不是你的物品。',
      '写了很多原因或请求，却没有提供丢失地点和联系方式。'
    ],
    g: ['寻物启事', '信息完整性', '应用文'],
    c: '寻物启事用 Lost: + 物品及特征 + 时间地点 + 联系方式（Please call...）。信息越具体，越容易找回。'
  },
  {
    ch: 2, k: '招领启事：拾到物品的基本信息与联系方式', t: 's', d: 1,
    q: 'You found a blue wallet in the school library. Which notice gives the owner enough information to claim it?',
    o: [
      'Found: A blue wallet was found in the school library on Monday. Please go to Room 204 to claim it.',
      'Found a wallet.',
      'Who lost a blue wallet? Come and get it.',
      'I like blue wallets very much.'
    ],
    a: 0,
    e: [
      '招领启事应写明拾到物品的特征、拾到的时间和地点，以及认领地点或联系方式。Found: A blue wallet was found in the school library on Monday. Please go to Room 204 to claim it. 给出 blue wallet、school library、Monday 和 Room 204，信息完整。',
      'Found a wallet 太笼统；Come and get it 没有说明去哪里认领；I like blue wallets 与招领无关。'
    ],
    m: [
      '只写 Found a wallet，忽略颜色、地点和认领方式等关键信息。',
      '把招领启事写成个人感受，没有能让失主认领的线索。'
    ],
    g: ['招领启事', '信息完整性', '应用文'],
    c: '招领启事可用 Found: + 物品及特征 + 时间地点 + 认领方式（Please contact... / Please go to...）；不要泄露过多物品细节以便核对。'
  },
  {
    ch: 2, k: '活动通知：时间、地点、内容、参与方式', t: 's', d: 2,
    q: 'Your class will hold a reading-sharing meeting. Which announcement includes all the key information?',
    o: [
      'Class Reading-sharing Meeting: Friday 3 p.m., Room 302. Bring a book you would like to recommend.',
      'Reading-sharing Meeting: next week.',
      'Reading is important.',
      'Come to our meeting if you like.'
    ],
    a: 0,
    e: [
      '活动通知需说清活动名称、时间、地点以及参与方式/要求。Class Reading-sharing Meeting: Friday 3 p.m., Room 302. Bring a book you would like to recommend. 给出 meeting、Friday 3 p.m.、Room 302 和 bring a book，信息完整。',
      'next week 时间不具体；Reading is important 只是观点；Come to our meeting if you like 没有时间、地点和活动内容。'
    ],
    m: [
      '只喊口号 Reading is important，没有可执行的时间地点。',
      '写 Come to our meeting 却不说明何时何地，读者无法参加。'
    ],
    g: ['活动通知', '信息完整性', '应用文'],
    c: '活动通知应包含活动名称、时间、地点、内容和参与要求；用简洁的句子或分条列出，方便读者快速获取信息。'
  },
  {
    ch: 2, k: '通知正文：说明任务与集合信息', t: 's', d: 1,
    q: 'The Student Union is looking for volunteers for a clean-up day. Which sentence is most suitable for a notice?',
    o: [
      'Volunteers are needed for the campus clean-up day. Meet at the north gate at 8 a.m. on Saturday.',
      'I am so glad to tell you my good news.',
      'Dear Tom, how are you?',
      'Once upon a time there was a forest.'
    ],
    a: 0,
    e: [
      '通知正文应直接说明需要什么志愿者、活动内容和集合时间地点。Volunteers are needed for the campus clean-up day. Meet at the north gate at 8 a.m. on Saturday. 包含 volunteers、campus clean-up day、north gate、8 a.m. Saturday 等关键信息。',
      'I am so glad... 是私人分享；Dear Tom 是私人信件开头；Once upon a time... 是故事开头，都不符合通知文体。'
    ],
    m: [
      '把通知与私人邮件混淆，用 Dear Tom 开头。',
      '用故事式的 Once upon a time 开头，没有传达活动信息。'
    ],
    g: ['通知', '正文', '应用文'],
    c: '通知正文开门见山：先说明事由（Volunteers are needed for...），再给时间、地点、任务和联系方式；不用私人称呼和故事开头。'
  },
  {
    ch: 2, k: '正式语域：向老师申请延期的委婉表达', t: 's', d: 2,
    q: 'You are emailing a teacher to ask for an extension on an assignment. Which sentence is most appropriate?',
    o: [
      'I am writing to ask whether it would be possible to submit my assignment by Friday.',
      'Give me more time for the homework.',
      'I cannot finish it, so it is your problem.',
      'Hey, can I hand it in late or what?'
    ],
    a: 0,
    e: [
      '向老师申请延期应说明请求并保持礼貌。I am writing to ask whether it would be possible to submit my assignment by Friday. 用委婉问句，语气得体。',
      'Give me more time 是命令；it is your problem 推卸责任；Hey...or what? 过于口语化且不礼貌。'
    ],
    m: [
      '用祈使句 Give me more time 向老师提要求，忽略对方身份和礼貌。',
      '用 or what? 这类反问结尾，语气显得不耐烦。'
    ],
    g: ['正式邮件', '请求延期', '语域'],
    c: '请求延期可用 I am writing to ask whether it would be possible to... / Would it be possible to...? 并说明原因、提出新的截止时间。'
  },
  {
    ch: 2, k: '段落主题句：概括全段中心', t: 's', d: 1,
    q: 'A student is writing a paragraph about the benefits of morning exercise. Which sentence is the best topic sentence?',
    o: [
      'Morning exercise brings several benefits to students.',
      'I once bought a pair of running shoes.',
      'My neighbour likes to water flowers in the morning.',
      'Some students like to read at night.'
    ],
    a: 0,
    e: [
      '主题句应概括全段中心并限定话题。Morning exercise brings several benefits to students. 点明“晨练对学生有若干好处”，下文可展开列举。',
      '买跑鞋、邻居浇花、学生晚上看书都没有概括“晨练的好处”，不能统领全段。'
    ],
    m: [
      '把某个具体细节当作主题句，例如 I once bought a pair of running shoes。',
      '选与段落主题无关的句子，导致整段缺乏中心。'
    ],
    g: ['主题句', '段落写作', '概括'],
    c: '主题句要包含话题（morning exercise）和中心观点（benefits），并尽量为下文列举留出空间；具体例子和细节放在支撑句中。'
  },
  {
    ch: 2, k: '支撑句：用具体细节支持观点', t: 's', d: 2,
    q: 'A paragraph begins with “The school library is a comfortable place to study.” Which sentence best supports this idea?',
    o: [
      'Its reading rooms are bright, quiet and equipped with soft chairs.',
      'The library closes at ten in the evening.',
      'Our school was founded in 1995.',
      'Many students prefer basketball to football.'
    ],
    a: 0,
    e: [
      '支撑句应围绕“图书馆是舒适的学习场所”提供具体细节。明亮的阅览室、安静的环境和舒适的椅子正好说明“comfortable”。',
      '闭馆时间、学校建校年份和学生的球类偏好都与“舒适”无关，不能直接支持主题句。'
    ],
    m: [
      '选与主题有微弱关系但不直接支持“comfortable”的细节，如闭馆时间。',
      '只看句子是否与 library 有关，忽略支撑句必须服务于段落的中心观点。'
    ],
    g: ['支撑句', '细节', '段落写作'],
    c: '支撑句要回答“为什么主题句成立”：用具体例子、细节或理由支持观点，并不断回看是否与主题句直接相关。'
  },
  {
    ch: 2, k: '段落统一性：删除与中心无关的句子', t: 's', d: 2,
    q: 'A paragraph explains how to prepare for a job interview. Which sentence does NOT belong in the paragraph?',
    o: [
      'The interview room was painted blue last summer.',
      'You should research the company before the interview.',
      'Prepare clear answers to common interview questions.',
      'Arrive fifteen minutes early and dress neatly.'
    ],
    a: 0,
    e: [
      '段落应围绕“如何准备面试”展开。研究公司、准备常见问题答案、提前到达并着装整洁都属于面试准备；而面试室去年夏天刷成蓝色与如何准备无关。',
      'The interview room was painted blue last summer. 只是关于房间颜色的细节，不能说明面试准备方法，属于离题句。'
    ],
    m: [
      '只因句子含有 interview 就认为它属于该段，忽略它与“准备方法”的语义关联。',
      '把具体但无关的颜色信息当作支撑细节，破坏段落统一性。'
    ],
    g: ['段落统一性', '离题句', '段落写作'],
    c: '检查每句话是否直接服务于段落中心：若句子只是含有关键词但与主题无关，应删除或移到别处。'
  },
  {
    ch: 2, k: '段落结尾句：总结并呼应主题', t: 's', d: 1,
    q: 'A paragraph about the importance of daily reading needs a concluding sentence. Which is the best choice?',
    o: [
      'In short, reading every day opens our minds and enriches our lives.',
      'For example, I read a novel last month.',
      'Reading can be done in a library.',
      'My sister prefers drawing to reading.'
    ],
    a: 0,
    e: [
      '结尾句应总结全段并呼应主题。In short, reading every day opens our minds and enriches our lives. 用 In short 总结“每日阅读的益处”，简洁有力。',
      'For example 引出例子，不是总结；Reading can be done in a library 是细节；My sister prefers drawing 与主题无关。'
    ],
    m: [
      '在结尾处又举新例子，没有总结全文。',
      '选与 daily reading 的重要性无关的句子作为结尾。'
    ],
    g: ['结尾句', '段落写作', '总结'],
    c: '结尾句可用 In short / In conclusion / Therefore 等总结语，回顾段落中心并给出结论；不要再引入新的例子或无关信息。'
  },
  {
    ch: 2, k: '段落过渡：用承上启下的句子引出下文', t: 's', d: 2,
    q: 'A paragraph about the problems caused by food waste ends here. Which sentence best introduces a following paragraph about solutions?',
    o: [
      'There are several practical ways to reduce food waste.',
      'In conclusion, food waste is a serious problem.',
      'For example, my family threw away some rice yesterday.',
      'I once read a story about a farmer.'
    ],
    a: 0,
    e: [
      '下一段要谈解决办法，过渡句应自然引出“解决办法”这一新话题。There are several practical ways to reduce food waste. 用 ways to reduce 明确引出下文。',
      'In conclusion 是结束全文的信号，不适合再引出新段；For example 仍属举例；I once read a story 与解决办法无关。'
    ],
    m: [
      '用 In conclusion 结束本段，却又想引出下一段，逻辑矛盾。',
      '选另一个例子句，无法承上启下过渡到“解决办法”。'
    ],
    g: ['段落过渡', '承上启下', '段落写作'],
    c: '过渡句要概括上文并提示下文内容；从“问题”转入“解决办法”时，可用 There are several ways to... 等句子。'
  },
  {
    ch: 2, k: '写作简洁：避免冗余表达', t: 's', d: 2,
    q: 'Which sentence expresses the idea most concisely?',
    o: [
      'The meeting was cancelled because of the heavy snow.',
      'The meeting was cancelled due to the fact that there was heavy snow.',
      'The meeting was cancelled because of the reason that it snowed heavily.',
      'The meeting was cancelled for the reason that the snow was heavy.'
    ],
    a: 0,
    e: [
      '简洁表达应删去不必要的词语，直接说 because of the heavy snow 即可，意思清楚且只用一个介词短语。',
      'due to the fact that、because of the reason that、for the reason that 都是冗长的套语，可以简化为 because / because of。'
    ],
    m: [
      '认为 due to the fact that 比 because 更正式，忽略它冗长且没有必要。',
      '用 because of the reason that 造成语义重复（because of 与 the reason）。'
    ],
    g: ['简洁表达', '冗余', '写作基础'],
    c: '能用一个词表达就不用短语：because of the fact that → because；due to the reason that → because。删去重复、空洞的词语。'
  }
]

// 三、写作基础：连接词、词形改错与句子改错
const writingB = [
  {
    ch: 2, k: '连接词：however 表转折', t: 's', d: 1,
    q: 'The exam was difficult; ______, most students passed it.',
    o: ['however', 'therefore', 'for example', 'in addition'], a: 0,
    e: [
      '前后句是“考试很难”与“大多数学生通过了”的转折关系，用 however，置于分号后、逗号前，表“然而”。',
      'therefore 表结果；for example 表举例；in addition 表递进，都不符合这里的转折逻辑。'
    ],
    m: [
      '看到“考试难”就选 therefore，误以为“难”是“通过”的原因。',
      '忽略 however 是副词，置于分号后时其后要用逗号隔开。'
    ],
    g: ['连接词', 'however', '转折'],
    c: '先判断前后句是因果、转折、举例还是递进；however 是副词，常置于分号或句号后并用逗号隔开。'
  },
  {
    ch: 2, k: '连接词：therefore 表结果', t: 's', d: 1,
    q: 'The road was flooded. ______, the sports meeting was put off.',
    o: ['Therefore', 'However', 'For example', 'In addition'], a: 0,
    e: [
      '“道路被淹”导致“运动会推迟”，前后是因果关系，用 Therefore 表“因此”，置于句首并用逗号隔开。',
      'However 表转折；For example 表举例；In addition 表递进，都不能表达这里的结果关系。'
    ],
    m: [
      '把 Therefore 与 However 混用，忽略前后是因果关系。',
      '选择 For example，误以为需要举例。'
    ],
    g: ['连接词', 'therefore', '因果'],
    c: 'therefore 是副词，常置于句首并用逗号隔开，表“因此”；因果连接还可用 as a result、consequently 等。'
  },
  {
    ch: 2, k: '连接词：for example 表举例', t: 's', d: 1,
    q: 'Many students take part-time jobs. ______, Li Ming works as a waiter at weekends.',
    o: ['For example', 'However', 'Therefore', 'In conclusion'], a: 0,
    e: [
      '后句 Li Ming 的兼职经历是用具体例子说明“许多学生做兼职”，用 For example 引出例子。',
      'However 表转折；Therefore 表结果；In conclusion 表总结，都不符合举例的逻辑。'
    ],
    m: [
      '选 Therefore，误把例子当作结果。',
      '忽略 For example 后要用逗号与句子隔开。'
    ],
    g: ['连接词', 'for example', '举例'],
    c: 'for example / for instance 用于举例，可用逗号与句子隔开；例子必须能支持前面的观点。'
  },
  {
    ch: 2, k: '连接词：in addition 表递进', t: 's', d: 1,
    q: 'The hotel is close to the station. ______, it offers free breakfast.',
    o: ['In addition', 'However', 'For example', 'In conclusion'], a: 0,
    e: [
      '“离车站近”和“提供免费早餐”都是酒店的优点，是并列递进关系，用 In addition 表“此外”。',
      'However 表转折；For example 表举例；In conclusion 表总结，均不符合这里的递进关系。'
    ],
    m: [
      '把 In addition 与 However 混用，忽略两个优点之间是递进。',
      '用 For example，但后面并不是对前句的举例说明。'
    ],
    g: ['连接词', 'in addition', '递进'],
    c: 'in addition / moreover / furthermore 表递进；however 表转折；therefore 表结果；for example 表举例。先判断逻辑再选词。'
  },
  {
    ch: 2, k: '连接词：on the other hand 表对比', t: 's', d: 1,
    q: 'Living in a big city has many advantages. ______, the cost of living there is high.',
    o: ['On the other hand', 'For example', 'In addition', 'As a result'], a: 0,
    e: [
      '前句说大城市生活的优点，后句说生活成本高这一缺点，两者形成对比，用 On the other hand 表“另一方面”。',
      'For example 表举例；In addition 表递进；As a result 表结果，都不能表达优缺点之间的对比。'
    ],
    m: [
      '只看到两个都是关于 big city 的句子就选 In addition，忽略优点是优点、缺点是缺点。',
      '把 On the other hand 与 For example 混用，忽略其对比功能。'
    ],
    g: ['连接词', 'on the other hand', '对比'],
    c: 'on the other hand 用于对比同一事物的另一方面；in addition 用于补充同向信息。判断两句是“同向”还是“反向”。'
  },
  {
    ch: 2, k: '让步连词：although 不与 but 连用', t: 's', d: 1,
    q: '______ it was raining heavily, we decided to go out.',
    o: ['Although', 'But', 'Because', 'So'], a: 0,
    e: [
      '逗号前后是让步关系：“虽然下着大雨，我们还是决定出去”。Although 引导让步状语从句，主句前不再加 but。',
      'But 是并列连词，不能放在句首引导这个从句；Because 表原因，逻辑变成“因为下大雨所以出去”；So 表结果，也不符合。'
    ],
    m: [
      '在 Although 从句后再加 but，写出 Although..., but... 的重复连词结构。',
      '选 Because，把让步关系误作原因。'
    ],
    g: ['让步状语从句', 'although', '连词'],
    c: 'although/though 引导让步从句，不能与 but 连用；如需并列连词可用 but，但不能再保留 although。'
  },
  {
    ch: 2, k: '原因表达：because of 后接名词短语', t: 's', d: 1,
    q: 'The match was cancelled ______ the heavy rain.',
    o: ['because of', 'because', 'although', 'so'], a: 0,
    e: [
      '空格后是名词短语 the heavy rain，表示原因，用 because of；because 是连词，后接完整从句。',
      'because 后需要主语和谓语（because it rained heavily）；although 表让步；so 表结果，均不符合。'
    ],
    m: [
      '选 because，忽略后面只有名词短语 the heavy rain。',
      '看到“因为”就用 because，不区分 because 与 because of 的词性。'
    ],
    g: ['原因表达', 'because of', 'because'],
    c: 'because + 从句；because of + 名词/代词/动名词；due to、owing to 后也接名词短语。看空格后是句子还是短语。'
  },
  {
    ch: 2, k: '让步表达：despite 后接名词短语', t: 's', d: 1,
    q: '______ the heavy rain, the outdoor concert went on as planned.',
    o: ['Despite', 'Although', 'Because', 'If'], a: 0,
    e: [
      '空格后是名词短语 the heavy rain，前后是让步关系“尽管下大雨，露天音乐会仍照常进行”，用介词 Despite。',
      'Although 是连词，后接从句；Because 后需接完整从句表原因；If 表条件，也不符合让步逻辑。'
    ],
    m: [
      '选 Although，忽略其后需要主谓完整的从句。',
      '把 Despite 与 Because of 混用，忽略句意是让步而非原因。'
    ],
    g: ['让步表达', 'despite', '介词'],
    c: 'despite/in spite of + 名词或动名词；although/though + 从句。可以记：despite the rain = although it rained。'
  },
  {
    ch: 2, k: '总结连接词：In conclusion', t: 's', d: 1,
    q: '______, regular exercise is beneficial to both body and mind.',
    o: ['In conclusion', 'For example', 'However', 'In addition'], a: 0,
    e: [
      '空格在句首并用逗号隔开，后句总结“规律锻炼对身心都有益”，用 In conclusion 表“总之、综上所述”。',
      'For example 表举例；However 表转折；In addition 表递进，都不能在此总结全文。'
    ],
    m: [
      '把总结词与举例词混用，选 For example。',
      '忽略 In conclusion 后常用逗号与句子隔开。'
    ],
    g: ['连接词', 'in conclusion', '总结'],
    c: '总结段可用 In conclusion / In short / To sum up；举例用 for example；转折用 however；递进用 in addition。'
  },
  {
    ch: 2, k: '结果连接词：As a result', t: 's', d: 1,
    q: 'He missed the bus. ______, he was late for school.',
    o: ['As a result', 'However', 'For example', 'In addition'], a: 0,
    e: [
      '“错过公交车”与“迟到”是因果关系，用 As a result 表“结果是”。',
      'However 表转折；For example 表举例；In addition 表递进，都不符合这里的因果关系。'
    ],
    m: [
      '选 In addition，把因果误作递进。',
      '忽略 As a result 后用逗号隔开，并在语义上表示结果。'
    ],
    g: ['连接词', 'as a result', '因果'],
    c: 'as a result / therefore / consequently 表结果；however / nevertheless 表转折；in addition / moreover 表递进。'
  },
  {
    ch: 2, k: '写作词形：consequence → consequently 表结果', t: 'f', d: 2,
    q: '用括号中所给词的适当形式填空：The road was closed; ______ (consequence), we had to take a longer route.',
    a: 'consequently',
    e: [
      '分号后需要连接副词说明结果，consequence 的副词形式是 consequently，意为“因此”。',
      'consequence 是名词，不能直接放在分号后作连接副词；本句空格修饰整个后句，表结果，应用 consequently。'
    ],
    m: [
      '填名词 consequence，忽略分号后需要副词连接结果。',
      '把 consequently 拼成 consequantly。'
    ],
    g: ['词形变化', '连接副词', 'consequence'],
    c: 'consequence（名词）→ consequently（副词，“因此”）；副词可修饰整个句子，常见于分号后并用逗号隔开。'
  },
  {
    ch: 2, k: '写作词形：additional → Additionally 表递进', t: 'f', d: 2,
    q: '用括号中所给词的适当形式填空：______ (additional), the library will open on Sunday mornings.',
    a: 'Additionally',
    e: [
      '句首空格后接逗号，需要一个副词修饰整个句子，表示“此外”，additional 的副词形式是 Additionally，注意首字母大写。',
      'additional 是形容词，需修饰名词；addition 是名词；此处不能用它们直接作句首状语。'
    ],
    m: [
      '填 Additional，把形容词误作句首副词。',
      '写出 In additional 这样的错误搭配。'
    ],
    g: ['词形变化', '连接副词', 'additional'],
    c: 'additional（形容词）→ additionally（副词，“此外”）；句首副词后用逗号隔开。同义表达有 In addition, / Moreover,。'
  },
  {
    ch: 2, k: '写作词形：careful → carefully 修饰动词', t: 'f', d: 1,
    q: '用括号中所给词的适当形式填空：Please check your essay ______ (careful) before you hand it in.',
    a: 'carefully',
    e: [
      '空格修饰动词 check，表示“仔细地检查”，需要副词 carefully。',
      'careful 是形容词，通常修饰名词或作表语；此处修饰动词 check，应用副词形式。'
    ],
    m: [
      '填形容词 careful，忽略它修饰的是动词 check。',
      '把 carefully 写成 carefuly，漏掉一个 l。'
    ],
    g: ['词形变化', '副词', 'careful'],
    c: '修饰动词、形容词或整个句子用副词；careful（形容词）→ carefully（副词）。注意 check sth. carefully 的搭配。'
  },
  {
    ch: 2, k: '写作词形：logic → logically 修饰过去分词', t: 'f', d: 2,
    q: '用括号中所给词的适当形式填空：The paragraph is well organized, ______ (logic) developed and easy to follow.',
    a: 'logically',
    e: [
      '空格修饰过去分词 developed，说明“逻辑上展开”，需要副词 logically，并与 well organized 并列。',
      'logic 是名词；logical 是形容词；此处修饰 developed，应用副词。'
    ],
    m: [
      '填形容词 logical 修饰 developed，忽略副词修饰动词/分词。',
      '填 logic，忽略名词不能直接作方式状语。'
    ],
    g: ['词形变化', '副词', 'logic'],
    c: 'logic（名词）→ logical（形容词）→ logically（副词）；修饰 developed、organized 等过去分词时用副词。'
  },
  {
    ch: 2, k: '写作词形：explain → explanation 作宾语', t: 'f', d: 1,
    q: '用括号中所给词的适当形式填空：She gave a clear ______ (explain) of the problem.',
    a: 'explanation',
    e: [
      '空格在冠词 a 和形容词 clear 后作 gave 的宾语，需要名词 explanation，意为“解释”。',
      'explain 是动词；explained 是过去式或过去分词；explaining 是动名词，不能用在 a clear 后作名词宾语。'
    ],
    m: [
      '填动词 explain 作 gave 的宾语，忽略 a clear 后需要名词。',
      '把 explanation 拼成 explaination。'
    ],
    g: ['词形变化', '名词', 'explanation'],
    c: 'explain（动词）→ explanation（名词）；a clear ______ 结构中需要名词作 gave 的宾语。注意 explanation 的拼写：explain + ation（去掉 i）。'
  },
  {
    ch: 2, k: '写作词形：strong → strengthen 作谓语', t: 'f', d: 2,
    q: '用括号中所给词的适当形式填空：The last sentence should ______ (strong) the writer’s main argument.',
    a: 'strengthen',
    e: [
      '情态动词 should 后接动词原形，表示“加强、增强”，strong 的动词形式是 strengthen。',
      'strong 是形容词；strongly 是副词；strengthened 是过去式或过去分词，不能直接接在 should 后作谓语。'
    ],
    m: [
      '填形容词 strong，忽略 should 后需要动词原形。',
      '把 strengthen 写成 strenghten，调换了字母顺序。'
    ],
    g: ['词形变化', '动词', 'strengthen'],
    c: 'strong（形容词）→ strengthen（动词，“加强”）；should、can、will 等情态动词后接动词原形。'
  },
  {
    ch: 2, k: '句子改错：逗号粘连（comma splice）', t: 's', d: 2,
    q: 'Which sentence is correctly written?',
    o: [
      'The lecture was long, so many students felt tired.',
      'The lecture was long, many students felt tired.',
      'The lecture was long; many students, felt tired.',
      'The lecture was long many students felt tired.'
    ],
    a: 0,
    e: [
      '两个独立分句需要并列连词（so）或分号、句号连接。The lecture was long, so many students felt tired. 用 so 连接，正确。',
      '只用一个逗号连接两个完整句子会造成逗号粘连（comma splice）；分号后误加逗号、或两个句子之间没有任何标点，也都是错误的。'
    ],
    m: [
      '用逗号连接两个完整句子，写出 The lecture was long, many students felt tired.。',
      '分号后滥用逗号，或在两个完整句子之间不加任何标点。'
    ],
    g: ['句子改错', '逗号粘连', '标点'],
    c: '两个独立分句之间要用“句号/分号/并列连词（and、but、so 等）+ 逗号”连接；不能只用逗号。'
  },
  {
    ch: 2, k: '句子改错：句子片段（sentence fragment）', t: 's', d: 2,
    q: 'Which of the following is a complete sentence?',
    o: [
      'Because the library was closed, we studied at home.',
      'Because the library was closed.',
      'Although he studied hard.',
      'When the bell rang.'
    ],
    a: 0,
    e: [
      '完整句子需要有主语和谓语，并能独立表达意思。Because the library was closed, we studied at home. 中 Because 引导的是从句，后面有主句 we studied at home，整句完整。',
      'Because...、Although...、When... 单独出现时只是从属从句，缺少主句，属于句子片段。'
    ],
    m: [
      '看到有 because、although 等词就认为是从句，忽略后面没有主句时只是片段。',
      '把 When the bell rang. 当作完整句，其实它需要主句才能独立成句。'
    ],
    g: ['句子改错', '句子片段', '从句'],
    c: '检查句子有没有主句：从属连词 because/although/when 引导的从句不能单独成句，必须与主句搭配。'
  },
  {
    ch: 2, k: '句子改错：垂悬修饰语（dangling modifier）', t: 's', d: 2,
    q: 'Which sentence has a correctly placed modifier?',
    o: [
      'Walking through the park, I saw a beautiful fountain.',
      'Walking through the park, a beautiful fountain was seen.',
      'Walking through the park, the fountain caught my eye.',
      'Walking through the park, a fountain suddenly appeared.'
    ],
    a: 0,
    e: [
      '分词短语 Walking through the park 的逻辑主语应与主句主语一致。Walking through the park, I saw a beautiful fountain. 中主句主语 I 是“走过公园”的执行者，分词短语的逻辑主语与主句主语一致，位置正确。',
      '其余三句的主句主语分别是 a beautiful fountain、the fountain、a fountain，喷泉不能“走过公园”，分词短语成为垂悬修饰语。'
    ],
    m: [
      '忽略分词短语的逻辑主语，选 the fountain caught my eye。',
      '认为被动语态 was seen 可以避免明确主语，忽略它仍然没有说明是谁走过公园。'
    ],
    g: ['句子改错', '垂悬修饰语', '分词'],
    c: '分词短语作状语时，其逻辑主语必须与主句主语一致；否则应改写主句主语或把分词短语改成状语从句。'
  },
  {
    ch: 2, k: '句子改错：only 的位置与句意', t: 's', d: 2,
    q: 'Which sentence means “I met him this morning and at no other time”?',
    o: ['I met him only this morning.', 'I only met him this morning.', 'I met only him this morning.', 'Only I met him this morning.'],
    a: 0,
    e: [
      'only 应紧靠它修饰的成分。要表达“只在这个早上（而不是别的早上）见到他”，only 放在 this morning 前，即 I met him only this morning.',
      'I only met him 可能表示“我只做了见到他这件事”；I met only him 表示只见他一个人；Only I met him 表示只有我见到了他。'
    ],
    m: [
      '把 only 放在动词前，误以为意思相同，忽略 only 修饰对象的变化。',
      '看到 only 在句首就选 Only I...，忽略该句强调“只有我”。'
    ],
    g: ['句子改错', 'only 的位置', '修饰语'],
    c: 'only 应靠近被修饰的词：only this morning（只在这个早上）、only him（只见他）、only I（只有我）。位置不同，句意不同。'
  },
  {
    ch: 2, k: '句子改错：双谓语与关系代词', t: 's', d: 2,
    q: 'Which correction makes the sentence “He is a student works hard in our class.” grammatically correct?',
    o: ['Change “works” to “who works”.', 'Change “is” to “was”.', 'Change “works” to “worked”.', 'Remove “a”.'],
    a: 0,
    e: [
      '原句 is 已经是谓语，works 不能再作谓语。应用关系代词 who 引导定语从句，改为 He is a student who works hard in our class.',
      '改 is 为 was 或改 works 为 worked 仍然保留两个谓语；去掉 a 也不能解决双谓语问题。'
    ],
    m: [
      '只改时态，没有识别“一个简单句不能有两个谓语动词”的问题。',
      '把 works 改成 worked，误以为改时态就能让句子成立。'
    ],
    g: ['句子改错', '双谓语', '定语从句'],
    c: '一个分句只能有一个谓语动词；若名词后还有动词，要用关系代词 who/which/that 引导定语从句，或改用并列/分词结构。'
  },
  {
    ch: 2, k: '句子改错：平行结构', t: 's', d: 2,
    q: 'Which sentence uses parallel structure correctly?',
    o: [
      'The course helps students to read, to write and to speak confidently.',
      'The course helps students reading, to write and speaking confidently.',
      'The course helps students to read, writing and speak confidently.',
      'The course helps students read, to writing and speak confidently.'
    ],
    a: 0,
    e: [
      'and 连接的并列成分形式应一致。The course helps students to read, to write and to speak confidently. 用三个不定式 to read, to write and to speak，平行结构正确。',
      '其余句子混用 reading、to write、speaking、writing 等不同形式，and 前后的结构不平行。'
    ],
    m: [
      '只检查每个词是否与课程活动有关，忽略 and 前后应使用相同形式。',
      '写成 to read, writing and speak，混合不定式与动名词。'
    ],
    g: ['句子改错', '平行结构', '不定式'],
    c: 'and、or、but 连接的并列成分要同形：不定式与不定式、动名词与动名词、形容词与形容词。可列成 A, B and C 检查形式是否一致。'
  }
]

// 三、写作基础：多项选择题组
const writingMulti = [
  {
    ch: 2, k: '投诉邮件的正式语域：陈述事实与礼貌诉求', t: 'm', d: 2,
    q: 'You stayed at a hotel and want to complain about noise. Which TWO sentences are appropriate for a formal complaint email?',
    o: [
      'I am writing to complain about the noise from the room above during my stay on May 5.',
      'Your hotel is the worst place I have ever seen, and you should be ashamed.',
      'I would appreciate it if you could look into this matter and let me know what you will do.',
      'Hey buddy, the room was so noisy that I couldn’t sleep. Sort it out!'
    ],
    a: [0, 2],
    e: [
      '正式投诉信应客观陈述事实、提出合理诉求。I am writing to complain about... 说明投诉事由与时间；I would appreciate it if you could... 礼貌提出请求，均符合正式语域。',
      'Your hotel is the worst place... 用 the worst place、ashamed 进行人身攻击，过于情绪化；Hey buddy, the room was so noisy... 的 Hey buddy、Sort it out! 过于口语化且态度强硬，均不适合正式投诉邮件。'
    ],
    m: [
      '把愤怒辱骂当作有力投诉，忽略正式邮件应客观、礼貌。',
      '使用 Hey buddy、Sort it out! 等口语表达，语域不当。'
    ],
    g: ['投诉邮件', '正式语域', '语域'],
    c: '正式投诉：说明事实（时间、地点、问题）→ 说明影响 → 礼貌提出期望（I would appreciate it if...）。避免辱骂、感叹号和随意称呼。'
  },
  {
    ch: 2, k: '寻物启事的必要信息：物品特征、时间地点与联系方式', t: 'm', d: 2,
    q: 'A student has lost a student ID card and is writing a notice. Which TWO items should the notice include?',
    o: [
      'The card owner’s name and contact details.',
      'A description of the card and where it was lost.',
      'The weather on the day it was lost.',
      'The history of the school library.'
    ],
    a: [0, 1],
    e: [
      '寻物启事要让拾到者能够确认物品并联系失主，必须包括物品特征（如卡的颜色、姓名）与丢失地点，以及失主姓名和联系方式。',
      '天气和校史与找到学生证无关，不是寻物启事需要的信息。'
    ],
    m: [
      '只描述物品不写联系方式，拾到者无法归还。',
      '把无关的天气信息当作必要内容。'
    ],
    g: ['寻物启事', '信息完整性', '应用文'],
    c: '寻物启事五要素：Lost + 物品及特征 + 丢失时间地点 + 失主姓名/联系方式。信息不足时，拾到者无法确认或联系。'
  },
  {
    ch: 2, k: '连接词辨错：however 与 nevertheless', t: 'm', d: 2,
    q: 'Which TWO sentences use linking words correctly?',
    o: [
      'The museum was closed; however, we still enjoyed our trip.',
      'The museum was closed; therefore, we still enjoyed our trip.',
      'The bag was heavy; nevertheless, she carried it upstairs.',
      'The bag was heavy; for example, she carried it upstairs.'
    ],
    a: [0, 2],
    e: [
      'however 与 nevertheless 都可表转折。博物馆关门但我们仍玩得开心、包很重但她仍搬上楼，前后均是转折关系，连接词使用正确。',
      'therefore 表结果，但“博物馆关门”不是“玩得开心”的原因；for example 表举例，包重也不是搬上楼这个动作的例子。这两句连接词使用错误。'
    ],
    m: [
      '看到前后是两件事就选 therefore，忽略逻辑上是转折而非因果。',
      '把 for example 当作顺承或转折连接词。'
    ],
    g: ['连接词辨错', 'however', 'nevertheless'],
    c: '连接词要匹配前后逻辑：转折 however/nevertheless；结果 therefore/as a result；举例 for example；递进 in addition。'
  },
  {
    ch: 2, k: '句子改错：逗号粘连与 although...but', t: 'm', d: 2,
    q: 'Which TWO sentences are grammatically correct and properly punctuated?',
    o: [
      'The rain stopped, and we went out for a walk.',
      'The rain stopped, we went out for a walk.',
      'Although it was late, we decided to finish the report.',
      'Although it was late, but we decided to finish the report.'
    ],
    a: [0, 2],
    e: [
      '两个独立分句用并列连词 and + 逗号连接，The rain stopped, and we went out for a walk. 正确；although 引导让步从句，主句前不再加 but，Although it was late, we decided to finish the report. 正确。',
      'The rain stopped, we went out for a walk. 只用逗号连接两个独立分句，是逗号粘连；Although it was late, but we decided to finish the report. 中 although 与 but 同时出现，重复连词。'
    ],
    m: [
      '认为逗号可以连接两个完整句子。',
      '写出 Although..., but... 的中式英语结构。'
    ],
    g: ['句子改错', '逗号粘连', 'although...but'],
    c: '两个独立分句用句号、分号或“并列连词 + 逗号”连接；although/though 不与 but 连用。'
  }
]

// __INSERT_DATA_ABOVE__

const vocabA = [...vocabA1, ...vocabA2, ...vocabA3]
const grammarC = [...grammarC1, ...grammarC2]

const rawItems = [
  ...vocabA,
  ...vocabB,
  ...vocabC,
  ...vocabMulti,
  ...grammarA,
  ...grammarB,
  ...grammarC,
  ...grammarMulti,
  ...writingA,
  ...writingB,
  ...writingMulti
]

// ---------------------------------------------------------------------------
// 选项确定性打乱：解析里从不使用选项字母，答案字母由打乱后的位置算出。
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0
  return function next() {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffleOptions(texts, seed) {
  const deck = texts.map((text, originalIndex) => ({ text, originalIndex }))
  const random = mulberry32(seed)
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

function buildQuestion(raw, index) {
  const id = `english-${FIRST_ID + index}`
  const type = TYPE_MAP[raw.t]
  if (!type) throw new Error(`${id}: 未知题型 ${raw.t}`)
  let options = []
  let answer
  if (type === 'fill_blank') {
    answer = raw.a
  } else {
    if (!Array.isArray(raw.o) || raw.o.length !== 4) throw new Error(`${id}: 选择题必须有 4 个选项`)
    if (new Set(raw.o).size !== 4) throw new Error(`${id}: 选项文本重复`)
    const deck = shuffleOptions(raw.o, (0x9e3779b1 ^ Math.imul(FIRST_ID + index, 2654435761)) >>> 0)
    options = deck.map((entry, position) => ({ key: LETTERS[position], text: entry.text }))
    if (type === 'single_choice') {
      if (!Number.isInteger(raw.a) || raw.a < 0 || raw.a >= 4) throw new Error(`${id}: 单选的 a 应为正确原下标`)
      answer = LETTERS[deck.findIndex((entry) => entry.originalIndex === raw.a)]
    } else {
      if (!Array.isArray(raw.a) || raw.a.length < 2 || new Set(raw.a).size !== raw.a.length) {
        throw new Error(`${id}: 多选答案下标不合法`)
      }
      if (raw.a.some((value) => !Number.isInteger(value) || value < 0 || value >= 4)) {
        throw new Error(`${id}: 多选答案下标越界`)
      }
      answer = deck
        .map((entry, position) => (raw.a.includes(entry.originalIndex) ? LETTERS[position] : null))
        .filter(Boolean)
        .sort()
    }
  }
  if (!Array.isArray(raw.e) || raw.e.length < 2) throw new Error(`${id}: 至少需要 2 步解析`)
  const steps = raw.e.map((entry, stepIndex) => {
    if (Array.isArray(entry)) return { title: entry[0], content: entry[1] }
    const titles = ['考点定位', '逐项核对', '补充说明', '易错提醒']
    return { title: titles[Math.min(stepIndex, titles.length - 1)], content: entry }
  })
  const conclusion = type === 'fill_blank'
    ? `故填 ${answer}。`
    : `故选 ${Array.isArray(answer) ? answer.join('、') : answer}。`
  const lastStep = steps[steps.length - 1]
  const lastContent = String(lastStep.content).trim()
  lastStep.content = `${lastContent}${/[。！？；]$/.test(lastContent) ? '' : ' '}${conclusion}`
  // 括号提示型填空题补上“每空 N 词”，避免“needs repairing / needs to be repaired”
  // 这类同样可接受的异写造成答案不唯一；N 由主答案自动数出。
  let stem = raw.q
  if (type === 'fill_blank' && stem.startsWith('用括号中所给') && !stem.includes('每空')) {
    const wordCount = String(answer).trim().split(/\s+/).length
    const label = wordCount === 1 ? '一' : wordCount === 2 ? '两' : wordCount === 3 ? '三' : String(wordCount)
    stem = stem.replace('填空：', `填空（每空${label}词）：`)
  }
  return {
    id,
    subject: 'english',
    chapter: CHAPTERS[raw.ch],
    knowledgePoint: raw.k,
    type,
    difficulty: raw.d,
    stem,
    material: null,
    options,
    answer,
    answerAliases: raw.al ?? [],
    explanationSteps: steps,
    commonMistakes: raw.m,
    errorTags: raw.g,
    correctionAdvice: raw.c
  }
}

const questions = rawItems.map(buildQuestion)

// ---------------------------------------------------------------------------
// 机械校验
// ---------------------------------------------------------------------------
const failures = []
const fail = (message) => failures.push(message)
const normalize = (value) => String(value).replace(/\s+/g, ' ').trim().toLowerCase()

if (questions.length !== EXPECTED_COUNT) {
  fail(`题目总数应为 ${EXPECTED_COUNT}，实际 ${questions.length}`)
}

const existingEnglish = JSON.parse(readFileSync(EXISTING_PATH, 'utf8'))
const existingStems = new Map(existingEnglish.map((q) => [normalize(q.stem), q.id]))
const existingKnowledgePoints = new Map(existingEnglish.map((q) => [normalize(q.knowledgePoint), q.id]))
const existingIds = new Set(existingEnglish.map((q) => q.id))

const ids = new Set()
const stems = new Map()
const knowledgePoints = new Map()
const contentSignatures = new Map()
const singleAnswerCounts = { A: 0, B: 0, C: 0, D: 0 }
const chapterCounts = Object.fromEntries(CHAPTERS.map((chapter) => [chapter, 0]))
const typeCounts = Object.fromEntries(ALLOWED_TYPES.map((type) => [type, 0]))
const chapterTypeCounts = Object.fromEntries(
  CHAPTERS.map((chapter) => [chapter, Object.fromEntries(ALLOWED_TYPES.map((type) => [type, 0]))])
)
const difficultyCounts = {}

for (let index = 0; index < questions.length; index += 1) {
  const q = questions[index]
  const expectedId = `english-${FIRST_ID + index}`
  if (q.id !== expectedId) fail(`ID 不连续：位置 ${index} 应为 ${expectedId}，实际 ${q.id}`)
  if (ids.has(q.id) || existingIds.has(q.id)) fail(`题目编号重复：${q.id}`)
  ids.add(q.id)
  if (Object.keys(q).join(',') !== FIELD_ORDER.join(',')) fail(`${q.id}: 15 字段集合或顺序不符`)
  if (q.subject !== 'english') fail(`${q.id}: subject 必须为 english`)
  if (!CHAPTERS.includes(q.chapter)) fail(`${q.id}: 章节不在约定范围内：${q.chapter}`)
  if (!ALLOWED_TYPES.includes(q.type)) fail(`${q.id}: 题型不允许：${q.type}`)
  if (!Number.isInteger(q.difficulty) || q.difficulty < 1 || q.difficulty > 5) fail(`${q.id}: difficulty 不合法`)
  if (typeof q.stem !== 'string' || q.stem.trim().length === 0) fail(`${q.id}: stem 为空`)
  if (q.material !== null) fail(`${q.id}: material 必须为 null`)
  if (!Array.isArray(q.answerAliases)) fail(`${q.id}: answerAliases 类型错误`)

  const stemKey = normalize(q.stem)
  if (stems.has(stemKey)) fail(`${q.id}: 题干与 ${stems.get(stemKey)} 重复`)
  stems.set(stemKey, q.id)
  if (existingStems.has(stemKey)) fail(`${q.id}: 题干与现有题 ${existingStems.get(stemKey)} 重复`)

  const kpKey = normalize(q.knowledgePoint)
  if (knowledgePoints.has(kpKey)) fail(`${q.id}: knowledgePoint 与 ${knowledgePoints.get(kpKey)} 重复`)
  knowledgePoints.set(kpKey, q.id)
  if (existingKnowledgePoints.has(kpKey)) {
    fail(`${q.id}: knowledgePoint 与现有题 ${existingKnowledgePoints.get(kpKey)} 重复`)
  }

  const keys = q.options.map((option) => option.key)
  const optionTexts = q.options.map((option) => option.text)
  if (q.type !== 'fill_blank' && keys.join(',') !== 'A,B,C,D') {
    fail(`${q.id}: 选项字母不是连续的 A–D（仅支持 4 个选项）`)
  }
  if (new Set(optionTexts).size !== optionTexts.length) fail(`${q.id}: 选项文本重复`)
  if (optionTexts.some((text) => typeof text !== 'string' || text.trim() === '')) fail(`${q.id}: 选项文本为空`)

  if (q.type === 'single_choice') {
    if (typeof q.answer !== 'string' || !keys.includes(q.answer)) fail(`${q.id}: 单选答案不在选项内`)
    if (q.answerAliases.length !== 0) fail(`${q.id}: 选择题 answerAliases 应为空`)
    singleAnswerCounts[q.answer] += 1
  } else if (q.type === 'multiple_choice') {
    if (!Array.isArray(q.answer) || q.answer.length < 2) fail(`${q.id}: 多选答案至少 2 项`)
    if (new Set(q.answer).size !== q.answer.length) fail(`${q.id}: 多选答案重复`)
    if (q.answer.some((letter) => !keys.includes(letter))) fail(`${q.id}: 多选答案不在选项内`)
    if (q.answer.join(',') !== [...q.answer].sort().join(',')) fail(`${q.id}: 多选答案未升序`)
    if (q.answerAliases.length !== 0) fail(`${q.id}: 选择题 answerAliases 应为空`)
  } else {
    if (typeof q.answer !== 'string' || q.answer.trim() === '') fail(`${q.id}: 填空题 answer 应为非空字符串`)
    if (q.options.length !== 0) fail(`${q.id}: 填空题 options 应为 []`)
    if (!q.stem.includes('______')) fail(`${q.id}: 填空题干未包含空位 ______`)
    if (new Set(q.answerAliases).size !== q.answerAliases.length) fail(`${q.id}: answerAliases 重复`)
    if (q.answerAliases.includes(q.answer)) fail(`${q.id}: answerAliases 不应重复主答案`)
  }

  if (!Array.isArray(q.explanationSteps) || q.explanationSteps.length < 2) fail(`${q.id}: 至少需要 2 步解析`)
  for (const [stepIndex, step] of (q.explanationSteps ?? []).entries()) {
    if (typeof step.title !== 'string' || step.title.trim() === '') fail(`${q.id}: 第 ${stepIndex + 1} 步解析缺少 title`)
    if (typeof step.content !== 'string' || step.content.trim() === '') fail(`${q.id}: 第 ${stepIndex + 1} 步解析缺少 content`)
  }
  if (!Array.isArray(q.commonMistakes) || q.commonMistakes.length < 2) fail(`${q.id}: 至少需要 2 条 commonMistakes`)
  if (new Set(q.commonMistakes).size !== q.commonMistakes.length) fail(`${q.id}: commonMistakes 重复`)
  if (q.commonMistakes.some((text) => typeof text !== 'string' || text.trim() === '')) fail(`${q.id}: commonMistakes 存在空项`)
  if (!Array.isArray(q.errorTags) || q.errorTags.length < 2) fail(`${q.id}: 至少需要 2 个 errorTags`)
  if (new Set(q.errorTags).size !== q.errorTags.length) fail(`${q.id}: errorTags 重复`)
  if (q.errorTags.some((text) => typeof text !== 'string' || text.trim() === '')) fail(`${q.id}: errorTags 存在空项`)
  if (typeof q.correctionAdvice !== 'string' || q.correctionAdvice.trim() === '') fail(`${q.id}: correctionAdvice 为空`)

  const signature = JSON.stringify([
    normalize(q.chapter), normalize(q.knowledgePoint), normalize(q.stem), q.type,
    q.options.map((option) => normalize(option.text)).sort(), q.answer
  ])
  if (contentSignatures.has(signature)) fail(`${q.id}: 内容签名与 ${contentSignatures.get(signature)} 重复`)
  contentSignatures.set(signature, q.id)

  chapterCounts[q.chapter] += 1
  typeCounts[q.type] += 1
  chapterTypeCounts[q.chapter][q.type] += 1
  difficultyCounts[q.difficulty] = (difficultyCounts[q.difficulty] ?? 0) + 1
}

for (const [chapterIndex, chapter] of CHAPTERS.entries()) {
  if (chapterCounts[chapter] !== EXPECTED_CHAPTER_COUNTS[chapterIndex]) {
    fail(`章节 ${chapter} 数量应为 ${EXPECTED_CHAPTER_COUNTS[chapterIndex]}，实际 ${chapterCounts[chapter]}`)
  }
}
const allIds = new Set([...ids, ...existingIds])
if (allIds.size !== ids.size + existingIds.size) fail('新题与现有英语题存在重复 ID')
const allStems = new Set([...stems.keys(), ...existingStems.keys()])
if (allStems.size !== stems.size + existingStems.size) fail('新题与现有英语题存在重复题干')

// ---------------------------------------------------------------------------
// 仅在内存中补齐正式题库字段，再用 question.schema.json 做 Ajv 校验。
// 这里的补齐值逐项沿用 scripts/build-qbank.mjs（不写出正式库）。
// ---------------------------------------------------------------------------
function enrichForSchema(question) {
  return {
    ...question,
    version: 1,
    source: {
      type: 'original',
      title: '项目原创基础题（范围参考山东省 2027 年专升本公共基础课考试要求）',
      url: 'https://www.sdzk.cn/NewsInfo.aspx?NewsID=7445',
      locator: '仅用于核对山东省 2027 年考试要求范围；题干、选项与解析均为原创',
      accessedAt: '2026-12-23'
    },
    copyright: {
      status: 'original',
      license: '原创题目与解析；仅授权本项目使用',
      attribution: null,
      note: '未复制任何未授权真题、教辅、付费题库或图片。'
    },
    review: {
      status: 'approved',
      reviewedBy: 'authoring-qa-pipeline',
      reviewedAt: '2026-12-23',
      note: '来源与结构已校验；英语语法依据逐项核对；非官方真题，非 AI 生成。'
    }
  }
}

const schema = JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'))
const ajv = new Ajv2020({ allErrors: true, strict: false })
ajv.addSchema(schema)
const validateQuestion = ajv.compile(schema)
const ajvErrors = []
const enrichedQuestions = questions.map((question) => enrichForSchema(question))
for (const question of enrichedQuestions) {
  if (!validateQuestion(question)) {
    for (const error of validateQuestion.errors ?? []) {
      ajvErrors.push(`${question.id} ${error.instancePath || '/'}: ${error.message}`)
    }
  }
}
if (ajvErrors.length > 0) fail(...ajvErrors)
if (Object.keys(enrichedQuestions[0]).length !== 19) fail('内存补齐后的字段数应为 19（15 + version/source/copyright/review）')

if (failures.length > 0) {
  console.error(`校验失败，共 ${failures.length} 项：`)
  for (const message of failures) console.error(` - ${message}`)
  process.exit(1)
}

const serialized = `${JSON.stringify(questions, null, 2)}\n`
writeFileSync(OUT_PATH, serialized, 'utf8')

const sha256 = createHash('sha256').update(serialized, 'utf8').digest('hex')
const report = {
  generatedBy: 'scripts/generate-english-bulk-b.mjs',
  generatedAt: new Date().toISOString(),
  outputFile: 'data/seed/english-bulk-b.json',
  questionCount: questions.length,
  idRange: { first: questions[0].id, last: questions[questions.length - 1].id, continuous: true },
  chapters: CHAPTERS,
  chapterCounts,
  typeCounts,
  chapterTypeCounts,
  difficultyCounts,
  singleChoiceAnswerDistribution: singleAnswerCounts,
  knowledgePoint: {
    uniqueCount: knowledgePoints.size,
    uniqueAcrossExistingEnglish: [...knowledgePoints.keys()].every((key) => !existingKnowledgePoints.has(key)),
    list: questions.map((q) => q.knowledgePoint)
  },
  duplicateChecks: {
    idsUniqueWithinNew: ids.size === questions.length,
    idsUniqueWithExistingEnglish: allIds.size === ids.size + existingIds.size,
    stemsUniqueWithinNew: stems.size === questions.length,
    stemsUniqueWithExistingEnglish: allStems.size === stems.size + existingStems.size,
    knowledgePointsUniqueWithinNew: knowledgePoints.size === questions.length,
    contentSignaturesUnique: contentSignatures.size === questions.length
  },
  mechanicalChecks: {
    all15FieldsInOrder: true,
    subjectAllEnglish: true,
    chaptersOnlyAllowed: true,
    typesOnlyAllowed: true,
    singleChoiceAnswerInOptions: true,
    multipleChoiceAtLeastTwoAscending: true,
    fillBlankAnswerNonEmptyAndOptionsEmpty: true,
    explanationStepsAtLeastTwo: true,
    commonMistakesAtLeastTwo: true,
    errorTagsAtLeastTwo: true,
    correctionAdviceNonEmpty: true
  },
  ajvSchemaValidation: {
    schema: 'schemas/question.schema.json',
    mode: 'in-memory enrichment mirroring scripts/build-qbank.mjs (version/source/copyright/review); formal question bank not written',
    validatedCount: enrichedQuestions.length,
    valid: ajvErrors.length === 0,
    errors: ajvErrors
  },
  answerVerificationRules: [
    '单选：answer 为 A–D 之一且必须存在于本题选项 key 中，answerAliases 为空。',
    '多选：answer 为 2–4 个不重复、升序排列的选项 key，全部存在于选项中，answerAliases 为空。',
    '填空：answer 为非空字符串，options 为 []；可接受的异写才会写入 answerAliases，本批填空均设计为唯一写法。',
    '所有题目：题干、选项文本非空；每题选项文本互不相同；每题至少 2 步解析、2 条常见错误、2 个错误标签与非空纠错建议。'
  ],
  coverageAreas: [
    '时态（一般时、进行时、完成时、完成进行时、将来完成时、过去完成时、主将从现）',
    '主谓一致（就近原则、each、the number of、a number of、数量与集体概念、not only...but also）',
    '冠词、代词、介词与固定搭配（take part in、be responsible for、look up、prefer...to 等）',
    '词形变化（名词、形容词、副词、形容词最高级与复数、分词形容词）',
    '情态动词及情态动词完成式（must、needn’t、should have done、needn’t have done 等）',
    '从句（定语从句、名词性从句、状语从句、同位语从句）',
    '非谓语动词（动名词、不定式、现在分词、过去分词、完成式、被动式、独立主格、with 复合结构）',
    '倒装、强调、省略与比较结构（Not until、Hardly、No sooner、Only、So...that、the more...the more 等）',
    '虚拟语气（if、wish、as if、would rather、It is high time、but for、混合条件句等）',
    '写作基础（邮件与书信格式、语域、启事与通知、连接词、段落统一与连贯、句子改错、平行结构、简洁表达）'
  ],
  sha256,
  notes: [
    '本批为原创题目，非官方真题；没有复制任何真题、教辅或付费题库。',
    '第 1 章词汇与语法侧重基础词法句法，第 2 章语法进阶侧重复杂结构与辨错，第 3 章写作基础只含客观题。',
    '选择题选项在最终种子中按固定种子确定性打乱，解析文字不依赖选项字母；结论中的字母由打乱结果生成。',
    '英语语法存在个别英美用法差异，本批刻意避开拼写变体争议和两可答案，填空题均设计为唯一写法。'
  ]
}
mkdirSync(dirname(REPORT_PATH), { recursive: true })
writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, 'utf8')

console.log(JSON.stringify({
  output: 'data/seed/english-bulk-b.json',
  count: questions.length,
  chapterCounts,
  typeCounts,
  difficultyCounts,
  singleAnswerCounts,
  ajvValidated: enrichedQuestions.length,
  sha256
}, null, 2))
