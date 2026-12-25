#!/usr/bin/env node
/** 把用户三张图（等价无穷小表、极限四则、未定式思维导图）整理为 5 条详细技巧卡（tip-math-289…293）。 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const path = resolve(ROOT, 'data', 'study-tips.json')
const tips = JSON.parse(readFileSync(path, 'utf8'))
const NEW_TIPS = [
  {
    id: 'tip-math-289', subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '极限四则运算：先判存在，再逐项拆',
    content: String.raw`设 $\lim f(x)=A$、$\lim g(x)=B$（$A,B$ 都是有限常数），则：$\lim[f(x)\pm g(x)]=A\pm B$，$\lim[f(x)g(x)]=AB$，$\lim\dfrac{f(x)}{g(x)}=\dfrac{A}{B}$（必须 $B\ne0$）；还有 $\lim kf(x)=kA$、$\lim[f(x)]^n=A^n$。使用前先逐项求极限：只有每一项极限都存在且有限、商的分母极限不为 $0$，才能拆开。遇 $\frac00$、$\frac\infty\infty$ 或分母极限为 $0$，四则法则不能直接用，要先因式分解、有理化、通分或等价无穷小。`,
    mnemonic: '先判存在，再拆四则；分母为零，先化简。',
    example: String.raw`例：$\displaystyle\lim_{x\to2}\frac{x^2+3x-1}{x+1}$。分子极限 $2^2+3\cdot2-1=9$，分母极限 $2+1=3\ne0$，所以原式 $=\frac93=3$。反例：$\displaystyle\lim_{x\to1}\frac{x^2-1}{x-1}$ 的分母极限为 $0$，不能直接写商法则；先把 $x^2-1=(x-1)(x+1)$，因为 $x\to1$ 时 $x\ne1$，约去 $x-1$ 得 $\frac{x+1}{1}\to2$。`,
    caution: String.raw`四项前提逐条核对：①和差积商的极限都存在且有限；②商的分母极限不为 $0$；③拆之前先检查是不是未定式；④$\frac00$ 不能“0除以0等于1”或直接约成1，必须对分子分母做合法的代数变形并注明 $x\ne x_0$。`,
    keywords: ['极限四则运算', '和差积商', '分母不为0', '逐项求极限', '极限存在', '四则法则', '常数倍'],
    difficulty: 2, source: 'original', verified: true
  },
  {
    id: 'tip-math-290', subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '未定式路线图：0/0、∞−∞、∞/∞、0·∞ 怎么选',
    content: String.raw`先代入判型，再选方法：① $\frac00$：先看能否因式分解约去零因式；有根号就有理化；有 $\ln(1+\Box)$、$e^\Box-1$、$1-\cos\Box$ 时可等价替换（只换乘除因子）；都不行再洛必达或泰勒。② $\frac\infty\infty$：分子分母同除最高次项（抓大头），有根号先提最高次并注意 $\sqrt{x^2}=|x|$，$x\to-\infty$ 时 $|x|=-x$。③ $\infty-\infty$：分式差先通分；根式差乘共轭有理化；$\ln a-\ln b=\ln\frac ab$ 合并。④ $0\cdot\infty$：写成 $\frac0{1/\infty}$ 或 $\frac\infty{1/0}$，化为 $\frac00$ 或 $\frac\infty\infty$。`,
    mnemonic: '先判型，再化简；能约先约，有根乘共轭，分式差先通分。',
    example: String.raw`例：$\displaystyle\lim_{x\to1}\left(\frac1{x-1}-\frac2{x^2-1}\right)$。先判型：两项都趋于无穷，是 $\infty-\infty$ 型。因 $x^2-1=(x-1)(x+1)$，公分母是 $(x-1)(x+1)$；第一项分子分母同乘 $x+1$：$\frac1{x-1}=\frac{x+1}{x^2-1}$。所以原式 $=\frac{(x+1)-2}{x^2-1}=\frac{x-1}{(x-1)(x+1)}$。由于 $x\to1$ 时 $x\ne1$，可约去 $x-1$，得 $\frac1{x+1}\to\frac12$。`,
    caution: String.raw`① 看到 $\infty-\infty$ 不要直接抓大头；②通分要分子分母同乘同一个式子，示例中第一项必须乘 $x+1$；③约分前注明 $x\ne1$；④$0\cdot\infty$ 不能直接说“等于0”。`,
    keywords: ['未定式', '0/0', '∞−∞', '∞/∞', '0·∞', '通分', '有理化', '抓大头', '路线图'],
    difficulty: 3, source: 'original', verified: true
  },
  {
    id: 'tip-math-291', subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '常用等价无穷小总表：把 Δ 当成方框',
    content: String.raw`当 $\Delta\to0$ 时：$$\sin\Delta\sim\tan\Delta\sim\arcsin\Delta\sim\arctan\Delta\sim e^\Delta-1\sim\ln(1+\Delta)\sim\Delta,$$ $$\sqrt{1+\Delta}-1\sim\frac{\Delta}{2},\quad (1+\Delta)^\alpha-1\sim\alpha\Delta,\quad a^\Delta-1\sim\Delta\ln a\quad(a>0,a\ne1),$$ $$1-\cos\Delta\sim\frac{\Delta^2}{2}.$$ 二阶/三阶差：$\Delta-\ln(1+\Delta)\sim\frac{\Delta^2}{2}$；$\Delta-\sin\Delta\sim\frac{\Delta^3}{6}$；$\tan\Delta-\Delta\sim\frac{\Delta^3}{3}$；$\tan\Delta-\sin\Delta\sim\frac{\Delta^3}{2}$。`,
    mnemonic: '一阶全是 Δ，二阶余弦二分之一，三阶记 6、3、2；Δ 必须趋于 0。',
    example: String.raw`例：$\displaystyle\lim_{x\to0}\frac{\ln(1+2x)}{\sqrt{1+4x}-1}$。令 $\Delta=2x\to0$，$\ln(1+2x)\sim2x$；再令根号里 $\Delta=4x$，则 $\sqrt{1+4x}-1=(1+4x)^{1/2}-1\sim\frac12(4x)=2x$。分子、分母都是乘除因子，分别替换：原式 $=\frac{2x}{2x}=1$。若把 $\sqrt{1+4x}-1$ 误写成 $4x$，就漏了 $\frac12$。`,
    caution: String.raw`①必须 $\Delta\to0$；②$\sin 3x\sim3x$，$1-\cos3x\sim\frac92x^2$，系数和平方都要带上；③等价替换只用于乘除因子，加减项先变形；④$\log_a$ 与 $\ln$ 不同，$a^\Delta-1\sim\Delta\ln a$ 的系数别丢。`,
    keywords: ['等价无穷小总表', '等价无穷小', 'Δ代换', '根式等价', '1-cos', '二阶无穷小', '三阶无穷小'],
    difficulty: 2, source: 'original', verified: true
  },
  {
    id: 'tip-math-292', subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '1+□ 结构：幂指型极限先拆 1 再配指数',
    content: String.raw`$1^\infty$ 型（底数 $\to1$、指数 $\to\infty$）的核心是把底数写成 $1+u$（$u\to0$）： $$(1+u)^v=\left[(1+u)^{1/u}\right]^{uv}\to e^{\lim uv}.$$ 所以 $\lim_{x\to0}(1+ax)^{b/x}=e^{ab}$；$\lim_{x\to\infty}\left(1+\frac ax\right)^{bx}=e^{ab}$。若底数是分式，先用“分子 $-$ 分母”改写：$\frac{P}{Q}=1+\frac{P-Q}{Q}$。另：$(1+u)^\alpha-1\sim\alpha u$（$u\to0$）是普通等价无穷小，不是 $1^\infty$ 型。`,
    mnemonic: '底数拆成一加□，指数乘□取极限，答案就是 e 的多少次方。',
    example: String.raw`例 1：$\displaystyle\lim_{x\to0}(1+3x)^{1/x}$。取 $u=3x\to0$、$v=\frac1x$，则 $uv=3$，原式 $=\lim[(1+u)^{1/u}]^{uv}=e^3$。例 2：$\displaystyle\lim_{x\to\infty}\left(\frac{x+1}{x-2}\right)^x$。先拆：$x+1=(x-2)+3$，所以 $\frac{x+1}{x-2}=1+\frac3{x-2}$。取 $u=\frac3{x-2}\to0$、$v=x$，则 $uv=\frac{3x}{x-2}\to3$，原式 $=e^3$。`,
    caution: String.raw`①先确认 $u\to0$（底数确实 $1+u\to1$），指数确实 $\to\infty$；②配 $1/u$ 后多出的 $uv$ 要单独求极限；③$(1+u)^\alpha-1\sim\alpha u$ 与 $(1+u)^v$ 是两回事，前者是差、后者是幂；④底数须大于0。`,
    keywords: ['1+□', '1的无穷型', '1^∞', '幂指型', '第二个重要极限', '幂指函数', '指数化', '凑1'],
    difficulty: 3, source: 'original', verified: true
  },
  {
    id: 'tip-math-293', subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '0/0 先化简：约分、有理化、通分怎么做',
    content: String.raw`$\frac00$ 型先做代数化简，不要一上来就洛必达或直接替换：①因式分解后约去零因式：如 $x^2-1=(x-1)(x+1)$，$x^2-16=(x-4)(x+4)$；因为 $x\to x_0$ 时 $x\ne x_0$，可约去；②根式差乘共轭：$\sqrt A-\sqrt B=\frac{A-B}{\sqrt A+\sqrt B}$；③分式差先通分：找公分母，把每项分子分母同乘缺的因式，再合并分子、因式分解、约分。`,
    mnemonic: '能约先约，有根乘共轭，分式差先通分；约分注明 x≠x0。',
    example: String.raw`①约分：$\lim_{x\to1}\frac{x^2-1}{x-1}=\lim_{x\to1}\frac{(x-1)(x+1)}{x-1}=\lim_{x\to1}(x+1)=2$。②有理化：$\lim_{x\to0}\frac{\sqrt{1+x}-1}{x}=\lim_{x\to0}\frac{(1+x)-1}{x(\sqrt{1+x}+1)}=\lim_{x\to0}\frac1{\sqrt{1+x}+1}=\frac12$。③通分：$\lim_{x\to1}\left(\frac1{x-1}-\frac2{x^2-1}\right)=\lim_{x\to1}\frac{x+1-2}{(x-1)(x+1)}=\lim_{x\to1}\frac{x-1}{(x-1)(x+1)}=\lim_{x\to1}\frac1{x+1}=\frac12$。`,
    caution: String.raw`①通分时每一项都要分子分母同乘，比如 $\frac1{x-1}$ 要变 $\frac{x+1}{(x-1)(x+1)}$；②$\sqrt{1+x}-1$ 的有理化是乘 $\sqrt{1+x}+1$，不是平方；③平方差 $x^2-16=(x-4)(x+4)$ 别写错符号；④约分前写 $x\ne1$（或相应点），极限只看趋近过程。`,
    keywords: ['0/0型', '约分', '因式分解', '有理化', '共轭', '通分', '公分母', '化简', '根式极限'],
    difficulty: 2, source: 'original', verified: true
  }
]
for (const tip of NEW_TIPS) {
  if (tips.some((item) => item.id === tip.id)) continue
  let insertAt = tips.length
  for (let index = 0; index < tips.length; index += 1) if (tips[index].subject === 'math') insertAt = index + 1
  tips.splice(insertAt, 0, tip)
}
writeFileSync(path, JSON.stringify(tips, null, 2) + '\n', 'utf8')
console.log('tips', tips.length, 'math', tips.filter((t) => t.subject === 'math').length)
