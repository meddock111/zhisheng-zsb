import type { RealPaperQuestionKind, SubjectCode } from './types'

/** One homogeneous group of questions inside an exam section. */
export interface AiPaperQuestionGroup {
  kind: RealPaperQuestionKind
  typeLabel: string
  /** One score per question; its length is the number of questions to generate. */
  scores: number[]
  instructions?: string
  /** Optional smaller request size when a model needs shorter JSON output per call. */
  chunkSize?: number
}

export interface AiPaperBlueprintSection {
  title: string
  instructions: string
  groups: AiPaperQuestionGroup[]
}

export interface AiPaperBlueprint {
  id: string
  subject: SubjectCode
  name: string
  durationMinutes: number
  totalScore: number
  questionCount: number
  sections: AiPaperBlueprintSection[]
}

const fill = (n: number, score: number): number[] => Array.from({ length: n }, () => score)

/**
 * Only the section/question-type/score structure is taken from the user-provided
 * real papers. Every generated question is original AI content and is explicitly
 * labelled “AI 原创 · 非真题” by the UI.
 */
export const AI_PAPER_BLUEPRINTS: readonly AiPaperBlueprint[] = [
  {
    id: 'math-sh-2025',
    subject: 'math',
    name: '2025 山东高数（一）真题结构',
    durationMinutes: 120,
    totalScore: 100,
    questionCount: 21,
    sections: [
      { title: '一、单项选择题', instructions: '每题只有一个正确选项。', groups: [{ kind: 'single_choice', typeLabel: '单项选择题', scores: fill(5, 3) }] },
      { title: '二、填空题', instructions: '填写最简结果。', groups: [{ kind: 'fill_blank', typeLabel: '填空题', scores: fill(5, 3) }] },
      { title: '三、计算题', instructions: '写出必要的计算步骤。', groups: [{ kind: 'subjective', typeLabel: '计算题', scores: fill(8, 6), chunkSize: 2 }] },
      { title: '四、应用题', instructions: '结合题意列式并作答。', groups: [{ kind: 'subjective', typeLabel: '应用题', scores: fill(2, 7) }] },
      { title: '五、证明题', instructions: '写出证明过程，注明所用定理与条件。', groups: [{ kind: 'subjective', typeLabel: '证明题', scores: fill(1, 8) }] }
    ]
  },
  {
    id: 'english-sh-2023',
    subject: 'english',
    name: '2023 山东英语真题结构',
    durationMinutes: 120,
    totalScore: 100,
    questionCount: 33,
    sections: [
      {
        title: 'Part I Cloze（选词填空）',
        instructions: '阅读一段原创英文短文，从 A–D 中为每个空选择最佳选项。',
        groups: [{ kind: 'single_choice', typeLabel: '选词填空', scores: fill(10, 1.5), chunkSize: 5, instructions: '请写一段连续的英文短文（约 180–250 词）作为 material；出一组 5 个四选一填空，material 在每题重复同一短文。短文须包含 5 个空位，并在 material 中用 ___ 标出。' }]
      },
      {
        title: 'Part II Reading Comprehension — Section A',
        instructions: '3 篇原创英文短文，每篇 5 道四选一。',
        groups: [{ kind: 'single_choice', typeLabel: '阅读理解', scores: fill(15, 2), chunkSize: 5, instructions: '每组 5 题共用一篇原创英文短文（120–200 词）。请把该短文放在每题的 material 字段；题干用英文；options 为英文四选一。' }]
      },
      {
        title: 'Part II Reading Comprehension — Section B',
        instructions: '一篇短文后的 5 道四选一。',
        groups: [{ kind: 'single_choice', typeLabel: '阅读理解', scores: fill(5, 3), chunkSize: 5, instructions: '5 题共用一篇原创英文短文（120–200 词），material 在每题重复同一短文；题干和选项用英文。' }]
      },
      {
        title: 'Part III Translation',
        instructions: 'Section A 英译汉，Section B 汉译英。',
        groups: [
          { kind: 'subjective', typeLabel: '英译汉', scores: [10], instructions: '给出一段约 80–120 词的原创英文段落，stem 只写英文原文，answer 写完整中文参考译文。' },
          { kind: 'subjective', typeLabel: '汉译英', scores: [10], instructions: '给出一段约 80–120 字的中文段落，stem 写中文原文，answer 写完整英文参考译文。' }
        ]
      },
      {
        title: 'Part IV Writing',
        instructions: '根据题目要求写一篇不少于 120 词的英语作文。',
        groups: [{ kind: 'subjective', typeLabel: '写作题', scores: [20], instructions: '给出一项清晰的写作任务和要点，考生用英文写作；answer 写一篇原创英文参考范文。' }]
      }
    ]
  },
  {
    id: 'computer-sh-2025',
    subject: 'computer',
    name: '2025 山东计算机真题结构',
    durationMinutes: 120,
    totalScore: 100,
    questionCount: 65,
    sections: [
      { title: '一、单项选择题', instructions: '每题只有一个正确选项。', groups: [{ kind: 'single_choice', typeLabel: '单项选择题', scores: fill(20, 1) }] },
      { title: '二、多项选择题', instructions: '每题至少有两个正确选项。', groups: [{ kind: 'multiple_choice', typeLabel: '多项选择题', scores: fill(10, 2) }] },
      { title: '三、判断题', instructions: '正确选“正确”，错误选“错误”。', groups: [{ kind: 'true_false', typeLabel: '判断题', scores: fill(10, 1) }] },
      { title: '四、填空题', instructions: '填写简洁的标准答案。', groups: [{ kind: 'fill_blank', typeLabel: '填空题', scores: fill(10, 1) }] },
      { title: '五、操作题', instructions: '按题目要求写出操作步骤或结果。', groups: [{ kind: 'subjective', typeLabel: '操作题', scores: fill(10, 3), chunkSize: 2 }] },
      { title: '六、分析题', instructions: '分析题目并写出结论与理由。', groups: [{ kind: 'subjective', typeLabel: '分析题', scores: fill(5, 2), chunkSize: 2 }] }
    ]
  },
  {
    id: 'chinese-sh-2025',
    subject: 'chinese',
    name: '2025 山东大学语文真题结构',
    durationMinutes: 120,
    totalScore: 100,
    questionCount: 40,
    sections: [
      { title: '一、单项选择题', instructions: '每题只有一个正确选项。', groups: [{ kind: 'single_choice', typeLabel: '单项选择题', scores: fill(10, 1) }] },
      { title: '二、填空题', instructions: '填写标准答案。', groups: [{ kind: 'fill_blank', typeLabel: '填空题', scores: fill(10, 1) }] },
      {
        title: '三、解释下列句子中加点词的意义',
        instructions: '解释句中指定字词。',
        groups: [{ kind: 'subjective', typeLabel: '词语解释', scores: fill(10, 1), chunkSize: 3, instructions: '题干给出简短的文言句子，用【】标出要解释的词；answer 给出该词的语境义。' }]
      },
      {
        title: '四、将下列文言文翻译成现代汉语',
        instructions: '逐句翻译为现代汉语。',
        groups: [{ kind: 'subjective', typeLabel: '文言文翻译', scores: [3, 3, 4], chunkSize: 2, instructions: '给出一句简短文言文，answer 写现代汉语参考译文。' }]
      },
      {
        title: '五、阅读分析题',
        instructions: '阅读作品，回答分析题。',
        groups: [{ kind: 'subjective', typeLabel: '阅读分析题', scores: [3, 5, 4, 4, 4], chunkSize: 2, instructions: '给出一段原创或公有领域的短篇作品/古诗节选作为 material，提出分析题；answer 写参考要点；不得复制现代版权作品。' }]
      },
      {
        title: '六、写作题',
        instructions: '第 1 题为应用文，第 2 题为议论文或记叙文。',
        groups: [
          { kind: 'subjective', typeLabel: '应用文写作', scores: [10], instructions: '给出一个应用文写作情境与格式要求，answer 写原创作文。' },
          { kind: 'subjective', typeLabel: '议论文写作', scores: [30], instructions: '给出一个议论文/记叙文写作任务，answer 写原创作文或详细提纲与范文。' }
        ]
      }
    ]
  }
]

export function getAiPaperBlueprint(id: string): AiPaperBlueprint | null {
  return AI_PAPER_BLUEPRINTS.find((item) => item.id === id) ?? null
}

export function blueprintScoreSum(blueprint: AiPaperBlueprint): number {
  return blueprint.sections.reduce((sum, section) => sum + section.groups.reduce((s, g) => s + g.scores.reduce((a, b) => a + b, 0), 0), 0)
}
