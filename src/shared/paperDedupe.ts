/**
 * AI 整套卷查重：保留题目内容，去掉 LaTeX 排版差异；相似题用字符二元组 Dice 系数判断。
 * 只用于 AI 原创仿真卷，不影响真题原卷/授权导入的原文。
 */
export function normalizePaperStem(value: string): string {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\\left|\\right/g, '')
    .replace(/\\[,;!]/g, '')
    .replace(/[\s$，。；：！？、,.!?;:'"“”‘’（）()【】[\]{}<>《》]/g, '')
    .replace(/[−–—]/g, '-')
    .trim()
}

function bigrams(text: string): Set<string> {
  const set = new Set<string>()
  if (text.length === 1) set.add(text)
  for (let index = 0; index < text.length - 1; index += 1) set.add(text.slice(index, index + 2))
  return set
}

export function paperStemSimilarity(a: string, b: string): number {
  const left = normalizePaperStem(a)
  const right = normalizePaperStem(b)
  if (!left || !right) return 0
  if (left === right) return 1
  if (left.length < 12 || right.length < 12) return 0
  const lengthRatio = Math.min(left.length, right.length) / Math.max(left.length, right.length)
  if (lengthRatio < 0.7) return 0
  const leftSet = bigrams(left)
  const rightSet = bigrams(right)
  let overlap = 0
  for (const shingle of leftSet) if (rightSet.has(shingle)) overlap += 1
  return (2 * overlap) / (leftSet.size + rightSet.size)
}

export const PAPER_DUPLICATE_SIMILARITY = 0.95

export function isDuplicatePaperStem(a: string, b: string, threshold = PAPER_DUPLICATE_SIMILARITY): boolean {
  const left = normalizePaperStem(a)
  const right = normalizePaperStem(b)
  if (!left || !right) return false
  if (left === right) return true
  return paperStemSimilarity(a, b) >= threshold
}

export interface DuplicateStemPair {
  firstIndex: number
  secondIndex: number
  first: string
  second: string
  similarity: number
}

/** 返回生成结果里第一对重复题；没有重复返回 null。用于“出完题后再检查一遍”。 */
export function findDuplicatePaperStem(stems: string[], threshold = PAPER_DUPLICATE_SIMILARITY): DuplicateStemPair | null {
  for (let right = 0; right < stems.length; right += 1) {
    for (let left = 0; left < right; left += 1) {
      if (isDuplicatePaperStem(stems[left] || '', stems[right] || '', threshold)) {
        return {
          firstIndex: left,
          secondIndex: right,
          first: stems[left] || '',
          second: stems[right] || '',
          similarity: paperStemSimilarity(stems[left] || '', stems[right] || '')
        }
      }
    }
  }
  return null
}
