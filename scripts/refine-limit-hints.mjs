#!/usr/bin/env node
/** 把重要极限（幂指型）与连续性与待定常数题型的 generic a/b/c 提示改成本题实际数字的“配方”步骤。 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const files = ['math.json', 'math-bulk.json', 'math-bulk2.json'].map((name) => resolve(ROOT, 'data', 'seed', name))
const arrays = new Map(files.map((file) => [file, JSON.parse(readFileSync(file, 'utf8'))]))
const H = (advice, mistakes) => ({ advice, mistakes })
const HINTS = {
  'math-12': H(String.raw`底数 $\frac{x+1}{x-2}$ 的分母是 $x-2$：把分子写成 $(x-2)+3$（$x+1=x-2+3$），底数 $=1+\frac3{x-2}$。令 $u=\frac3{x-2}$、$v=x$，先算 $uv=\frac{3x}{x-2}\to3$，原式 $=[(1+u)^{1/u}]^{uv}\to e^3$。`, [String.raw`把 $\frac{x+1}{x-2}$ 直接当成 $1+\frac1{x-2}$：分子应是“分母 $+$ 余数”，余数是 $(x+1)-(x-2)=3$，不是1。`, String.raw`只把底数改成 $1+u$，忘记指数还要乘 $v=x$；本例 $uv=\frac{3x}{x-2}\to3$，答案 $e^3$，不是 $e$。`]),
  'math-36': H(String.raw`底数已是 $1+u$：$u=3x\to0$，指数 $v=\frac1x$；先算 $uv=3x\cdot\frac1x=3$，所以原式 $=[(1+u)^{1/u}]^{uv}\to e^3$。`, [String.raw`把 $(1+3x)^{1/x}$ 的指数配成 $\frac1{3x}$ 后，忘记把多出来的 $3x\cdot\frac1x=3$ 放到 $e$ 的指数上。`, String.raw`把 $3x$ 当成了 $3+x$，或漏掉 $x\to0$ 时 $1+3x\to1$ 的检查。`]),
  'math-37': H(String.raw`底数 $\frac{x+3}{x+4}$ 的分母是 $x+4$：把分子写成 $(x+4)-1$（$x+3=x+4-1$），底数 $=1+\frac{-1}{x+4}$。令 $u=\frac{-1}{x+4}$、$v=x$，$uv=\frac{-x}{x+4}\to-1$，原式 $=e^{-1}$。`, [String.raw`分子写成 $(x+4)+1$ 得到 $e$：余数应是 $(x+3)-(x+4)=-1$，符号不能反。`, String.raw`只换成 $1-\frac1{x+4}$ 后直接把指数写成 $-1$；要算 $uv=\frac{-x}{x+4}\to-1$，答案 $e^{-1}$。`]),
  'math-38': H(String.raw`底数 $\cos2x=1+(\cos2x-1)$，$u=\cos2x-1\sim-\frac{(2x)^2}{2}=-2x^2$，指数 $v=\frac1{x^2}$。取对数：$\ln L=\lim\frac{\ln(1+u)}{x^2}=\lim\frac{-2x^2}{x^2}=-2$，所以 $L=e^{-2}$。`, [String.raw`把 $1-\cos2x\sim2x^2$ 的符号用反：这里是 $\cos2x-1\sim-2x^2$，所以 ln 的极限是 $-2$，不是 $2$。`, String.raw`把 $\cos2x-1$ 的系数算成 $-\frac{x^2}{2}$：平方作用在整个 $2x$ 上，$1-\cos2x\sim2x^2$。`]),
  'math-39': H(String.raw`底数 $1+\sin x$ 已是 $1+u$，$u=\sin x\sim x$；指数 $v=\frac1x$，$uv=\frac{\sin x}{x}\to1$，原式 $=e$。`, [String.raw`把 $\sin x$ 直接替换成 $x$ 后忘记还要与 $v=\frac1x$ 相乘；$uv=\frac{\sin x}{x}\to1$。`, String.raw`误写成 $(1+\sin x)^{1/x}\to1^\infty=1$；$1^\infty$ 是未定式，必须配指数。`]),
  'math-40': H(String.raw`底数 $1+x$，$u=x$，指数 $v=\frac2x$；$uv=x\cdot\frac2x=2$，所以原式 $=e^2$。`, [String.raw`把指数系数 $2$ 丢掉，写成 $e$：$uv=2$，答案 $e^2$。`, String.raw`配指数时把 $(1+x)^{1/x}$ 写成 $(1+x)$ 就结束；要保留指数 $2$。`]),
  'math-41': H(String.raw`底数 $\frac{x+2}{x+1}$ 的分母是 $x+1$：分子写成 $(x+1)+1$，底数 $=1+\frac1{x+1}$。令 $u=\frac1{x+1}$、$v=2x$，$uv=\frac{2x}{x+1}\to2$，原式 $=e^2$。`, [String.raw`把 $\frac{x+2}{x+1}$ 拆成 $1+\frac1{x+2}$：分母是 $x+1$，余数 $2-1=1$ 要与分母 $x+1$ 配对。`, String.raw`忘记 $v=2x$ 中的系数2，误得 $e$；$uv=\frac{2x}{x+1}\to2$。`]),
  'math-42': H(String.raw`底数 $\cos x=1+(\cos x-1)$，$u=\cos x-1\sim-\frac{x^2}{2}$，$v=\frac1{x^2}$。取对数：$\ln L=\lim\frac{\ln(1+u)}{x^2}=\lim\frac{-x^2/2}{x^2}=-\frac12$，所以 $L=e^{-1/2}$。`, [String.raw`把 $1-\cos x\sim\frac{x^2}{2}$ 的符号直接搬到 $\cos x-1$ 时漏掉负号，得到 $e^{1/2}$。`, String.raw`把 $\frac1{x^2}$ 与 $-\frac{x^2}{2}$ 相乘算错：结果应为 $-\frac12$。`]),
  'math-43': H(String.raw`底数 $1+\sin2x$，$u=\sin2x\sim2x$；$v=\frac1x$，$uv=\frac{\sin2x}{x}\to2$，原式 $=e^2$。`, [String.raw`把 $\sin2x\sim2x$ 的系数2漏掉，得到 $e$；应为 $e^2$。`, String.raw`忘记 $v=\frac1x$ 与 $u=\sin2x$ 要相乘，不能只看底数。`]),
  'math-44': H(String.raw`底数 $1+x$，$u=x$，指数 $v=\frac3x$；$uv=3$，所以原式 $=e^3$。`, [String.raw`漏掉指数系数3，得到 $e$；$uv=x\cdot\frac3x=3$。`, String.raw`把底数 $1+x$ 错看成 $1+3x$。`]),
  'math-45': H(String.raw`底数 $\frac{x+3}{x+2}$ 的分母是 $x+2$：把分子写成 $(x+2)+1$（$x+3=x+2+1$），底数 $=1+\frac1{x+2}$。令 $u=\frac1{x+2}$、$v=3x$，$uv=\frac{3x}{x+2}\to3$，原式 $=e^3$。`, [String.raw`把底数拆成 $1+\frac3{x+2}$：余数应是 $(x+3)-(x+2)=1$，不是3。`, String.raw`把指数 $3x$ 中的3与底数的1混淆，或忘记 $uv=\frac{3x}{x+2}\to3$。`]),
  'math-46': H(String.raw`连续三步：①要求 $\lim_{x\to1}f(x)=f(1)=k$；②$x^2-1=(x-1)(x+1)$，$x\to1$ 时 $x\ne1$，可约去 $x-1$，得 $x+1$；③极限 $=1+1=2$，所以 $k=2$。`, [String.raw`把 $x^2-1$ 因式分解成 $(x-1)^2$：平方差应是 $(x-1)(x+1)$。`, String.raw`约去 $x-1$ 时忘记前提 $x\ne1$；极限过程 $x\to1$ 允许 $x\ne1$，但最后不能写 $f(1)=\frac{0}{0}$。`]),
  'math-47': H(String.raw`连续要求 $k=f(0)=\lim_{x\to0}\frac{e^x-1}{x}$。因为 $x\to0$ 时 $e^x-1\sim x$，所以 $\frac{e^x-1}{x}\sim\frac{x}{x}=1$，故 $k=1$。`, [String.raw`把 $e^x-1$ 换成 $x$ 时没有检查 $x\to0$；或误写成 $e^x\sim x$。`, String.raw`把 $k$ 当成别的值；连续要求 $k=\lim_{x\to0}f(x)=1$。`]),
  'math-48': H(String.raw`$\sin3x\sim3x$（不是 $\sin3\cdot x$），$\tan x\sim x$，所以 $\frac{\sin3x}{\tan x}\sim\frac{3x}{x}=3$；连续要求 $k=3$。`, [String.raw`把 $\sin3x$ 写成 $3\sin x$ 或 $\sin3\cdot x$；应为 $\sin(3x)\sim3x$。`, String.raw`把 $\tan x\sim x$ 写成 $\tan x\sim1$，或忘记先检查 $f(0)=k$。`]),
  'math-49': H(String.raw`把 $2x$ 看成方框：$\sqrt{1+2x}-1=(1+2x)^{1/2}-1\sim\frac12\cdot2x=x$，所以 $\frac{x}{x}=1$，由连续性 $k=1$。也可有理化：$\frac{(1+2x)-1}{x(\sqrt{1+2x}+1)}=\frac{2}{\sqrt{1+2x}+1}\to1$。`, [String.raw`把 $\sqrt{1+2x}-1$ 直接等价成 $2x$，漏掉根式系数 $\frac12$。`, String.raw`有理化时只乘分子不乘分母；必须乘 $\frac{\sqrt{1+2x}+1}{\sqrt{1+2x}+1}$。`]),
  'math-50': H(String.raw`$1-\cos2x\sim\frac{(2x)^2}{2}=2x^2$（平方作用在整个 $2x$ 上），所以 $\frac{2x^2}{x^2}=2$，由连续性 $k=2$。`, [String.raw`把 $1-\cos2x$ 写成 $\frac{x^2}{2}$ 或只平方 $x$，漏掉系数4。`, String.raw`把 $1-\cos2x$ 当成 $x$ 的等价无穷小，忘记它是二阶无穷小。`]),
  'math-51': H(String.raw`$x^2-16=(x-4)(x+4)$，$x\to4$ 时 $x\ne4$，可约去 $x-4$ 得 $x+4$，极限 $=4+4=8$；由连续性 $k=8$。`, [String.raw`把 $x^2-16$ 分解成 $(x-4)^2$：平方差公式是 $(x-4)(x+4)$。`, String.raw`约分时忘记写 $x\ne4$，或把 $f(4)=k$ 与极限混为一谈。`]),
  'math-52': H(String.raw`$x\to0$ 时 $e^{4x}-1\sim4x$，所以 $\frac{e^{4x}-1}{x}\sim\frac{4x}{x}=4$，由连续性 $k=4$。`, [String.raw`把 $e^{4x}-1\sim4x$ 的系数4漏掉，误得 $k=1$。`, String.raw`把 $e^{4x}$ 写成 $e^4\cdot x$；应把 $4x$ 当整体放入 $e^{\Box}$。`]),
  'math-53': H(String.raw`$\sin4x\sim4x$，$\tan3x\sim3x$，所以 $\frac{\sin4x}{\tan3x}\sim\frac{4x}{3x}=\frac43$；由连续性 $k=\frac43$。`, [String.raw`把 $\tan3x$ 写成 $\tan3\cdot x$ 或 $\tan3x\sim3$；应为 $\tan(3x)\sim3x$。`, String.raw`分子分母系数写反：$\sin4x\sim4x$ 在上，$\tan3x\sim3x$ 在下，答案是 $\frac43$。`]),
  'math-54': H(String.raw`把 $4x$ 看成方框：$\sqrt{1+4x}-1=(1+4x)^{1/2}-1\sim\frac12\cdot4x=2x$，所以 $\frac{2x}{x}=2$，由连续性 $k=2$。也可有理化得 $\frac4{\sqrt{1+4x}+1}\to2$。`, [String.raw`把 $\sqrt{1+4x}-1$ 直接等价成 $4x$，漏掉系数 $\frac12$。`, String.raw`有理化时忘记乘共轭；共轭是 $\sqrt{1+4x}+1$，乘后分子是 $1+4x-1=4x$。`])
}
let changed=0
for (const [file, rows] of arrays) {
  for (const q of rows) {
    if (q.chapter !== '函数、极限与连续') continue
    const m = String(q.stem || '').match(/母题(math-\d+)/)
    const mother = m ? m[1] : q.id
    const hint = HINTS[mother]
    if (!hint) continue
    q.correctionAdvice = hint.advice
    q.commonMistakes = hint.mistakes
    changed += 1
  }
  writeFileSync(file, JSON.stringify(rows, null, 2) + '\n', 'utf8')
}
console.log(JSON.stringify({ hintsMothers: Object.keys(HINTS).length, changedQuestions: changed }))
