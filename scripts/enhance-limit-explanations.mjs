#!/usr/bin/env node
/**
 * 把“函数、极限与连续”中批量题的错误占位符、乱码与过于简略的解析改写为可直接照抄的详细步骤。
 * 覆盖：等价无穷小代换（指数对数型）、重要极限（幂指型）、连续性与待定常数、
 * 无穷小阶的比较、极限与连续的真假判断（含它们的判断题/填空题变式）。
 * 同时把数学批量生成的 "1x" 系数残留安全规范成 "x"（保留 \frac1x 这种 1/x 写法）。
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const FILES = ['math.json', 'math-bulk.json', 'math-bulk2.json'].map((name) => resolve(ROOT, 'data', 'seed', name))
const arrays = new Map(FILES.map((file) => [file, JSON.parse(readFileSync(file, 'utf8'))]))
const limitRows = []
for (const [file, rows] of arrays) for (const row of rows) if (row.chapter === '函数、极限与连续') limitRows.push({ file, row })

const S = (title, content) => ({ title, content })
const BASE = {
  'math-12': [
    S('判断类型并把底数拆成 1+□', String.raw`当 $x\to\infty$ 时，$\frac{x+1}{x-2}\to1$，指数 $x\to\infty$，所以是 $1^\infty$ 型。先把分式写成 $1+$分式：因为 $x+1=(x-2)+3$，所以 $\frac{x+1}{x-2}=1+\frac{3}{x-2}$。这里 $u=\frac3{x-2}\to0$，指数 $v=x$。`),
    S('配重要极限并求指数因子', String.raw`用 $(1+u)^{1/u}\to e$：$\left(1+\frac3{x-2}\right)^x=\left[\left(1+\frac3{x-2}\right)^{\frac{x-2}{3}}\right]^{\frac{3x}{x-2}}$。方括号内趋于 $e$，外层指数 $\frac{3x}{x-2}=\frac3{1-2/x}\to3$。`),
    S('得出结果', String.raw`原式 $=e^3$，选 C。核对：$u\cdot v=\frac3{x-2}\cdot x\to3$，所以极限是 $e^{u v}\to e^3$。`)
  ],
  'math-26': [
    S('判断极限类型', String.raw`当 $x\to0$ 时，$2x\to0$，分子 $e^{2x}-1\to0$、分母 $\ln(1+2x)\to0$，所以是 $\frac00$ 型。`),
    S('写等价无穷小（为什么能换）', String.raw`把 $2x$ 看成方框 $\Box$：$\Box\to0$ 时 $e^\Box-1\sim\Box$，$\ln(1+\Box)\sim\Box$。因此分子 $e^{2x}-1\sim2x$，分母 $\ln(1+2x)\sim2x$。分子、分母各自都是整个乘除因子，可以分别替换；只对乘除因子替换，不能把和式里的某一项单独换。`),
    S('代入约分求值', String.raw`$\displaystyle\lim_{x\to0}\frac{e^{2x}-1}{\ln(1+2x)}=\lim_{x\to0}\frac{2x}{2x}=1$。`)
  ],
  'math-27': [
    S('判断极限类型', String.raw`当 $x\to0$ 时，$3x\to0$、$4x\to0$，分子 $\ln(1+3x)\to0$、分母 $\sqrt{1+4x}-1\to0$，所以是 $\frac00$ 型。`),
    S('写等价无穷小（系数和根式）', String.raw`把 $3x$ 看成方框：$\ln(1+3x)\sim3x$。分母用 $(1+\Box)^\alpha-1\sim\alpha\Box$：$\sqrt{1+4x}-1=(1+4x)^{1/2}-1\sim\frac12\cdot4x=2x$。注意 $\sqrt{1+4x}$ 的指数是 $\frac12$，所以系数是 $\frac12\times4=2$，不能漏掉 $\frac12$。`),
    S('代入约分求值', String.raw`原式 $=\displaystyle\lim_{x\to0}\frac{3x}{2x}=\frac32$。`)
  ],
  'math-28': [
    S('为什么不能直接换', String.raw`当 $x\to0$ 时 $\tan(3x)\to0$、$\sin(3x)\to0$，是 $\frac00$ 型。若把两项都换成 $3x$，分子 $3x-3x=0$，会把真正的三阶差丢掉，所以要先变形。`),
    S('因式分解成乘积', String.raw`$\tan u-\sin u=\frac{\sin u}{\cos u}-\sin u=\sin u\left(\frac1{\cos u}-1\right)=\sin u\cdot\frac{1-\cos u}{\cos u}=\tan u(1-\cos u)$。取 $u=3x\to0$，则 $\tan u\sim u$，$1-\cos u\sim\frac{u^2}{2}$。`),
    S('约分求值', String.raw`$\tan(3x)-\sin(3x)\sim3x\cdot\frac{(3x)^2}{2}=\frac{27}{2}x^3$，所以 $\displaystyle\lim_{x\to0}\frac{\tan(3x)-\sin(3x)}{x^3}=\frac{27}{2}$。`)
  ],
  'math-29': [
    S('判断极限类型', String.raw`当 $x\to0$ 时，$2x\to0$、$4x\to0$，分子 $1-\cos(2x)\to0$、分母 $x\ln(1+4x)\to0$，是 $\frac00$ 型。`),
    S('写等价无穷小（平方与系数）', String.raw`$1-\cos(2x)\sim\frac{(2x)^2}{2}=\frac{4x^2}{2}=2x^2$；$\ln(1+4x)\sim4x$。因此分母 $x\ln(1+4x)\sim x\cdot4x=4x^2$。平方要作用在整个 $2x$ 上，不是只平方 $x$。`),
    S('代入约分求值', String.raw`原式 $=\displaystyle\lim_{x\to0}\frac{2x^2}{4x^2}=\frac12$。`)
  ],
  'math-30': [
    S('判断极限类型', String.raw`当 $x\to0$ 时，$3x\to0$、$2x\to0$，分子 $e^{3x}-1\to0$、分母 $\ln(1+2x)\to0$，是 $\frac00$ 型。`),
    S('写等价无穷小', String.raw`把 $3x$ 看成方框，$e^{3x}-1\sim3x$；把 $2x$ 看成方框，$\ln(1+2x)\sim2x$。分子、分母都是乘除因子，可以分别替换。`),
    S('代入约分求值', String.raw`原式 $=\displaystyle\lim_{x\to0}\frac{3x}{2x}=\frac32$。`)
  ],
  'math-31': [
    S('判断极限类型', String.raw`当 $x\to0$ 时，$x\to0$、$2x\to0$，分子 $\ln(1+x)\to0$、分母 $\sqrt{1+2x}-1\to0$，是 $\frac00$ 型。`),
    S('写等价无穷小', String.raw`$\ln(1+x)\sim x$；$\sqrt{1+2x}-1=(1+2x)^{1/2}-1\sim\frac12\cdot2x=x$。根式的指数是 $\frac12$，它与 $2x$ 相乘后系数变成 $1$。`),
    S('代入约分求值', String.raw`原式 $=\displaystyle\lim_{x\to0}\frac{x}{x}=1$。`)
  ],
  'math-32': [
    S('为什么不能直接换', String.raw`当 $x\to0$ 时 $\tan(2x)\to0$、$\sin(2x)\to0$，是 $\frac00$ 型。两项都换成 $2x$ 会抵消成0，丢掉真正的三阶项，所以先因式分解。`),
    S('因式分解成乘积', String.raw`$\tan u-\sin u=\frac{\sin u}{\cos u}-\sin u=\sin u\cdot\frac{1-\cos u}{\cos u}=\tan u(1-\cos u)$。取 $u=2x\to0$，$\tan u\sim u$，$1-\cos u\sim\frac{u^2}{2}$。`),
    S('约分求值', String.raw`$\tan(2x)-\sin(2x)\sim2x\cdot\frac{(2x)^2}{2}=\frac{8}{2}x^3=4x^3$，所以原极限 $=\displaystyle\lim_{x\to0}\frac{4x^3}{x^3}=4$。`)
  ],
  'math-33': [
    S('判断极限类型', String.raw`当 $x\to0$ 时，$3x\to0$，分子 $1-\cos(3x)\to0$、分母 $x\ln(1+3x)\to0$，是 $\frac00$ 型。`),
    S('写等价无穷小', String.raw`$1-\cos(3x)\sim\frac{(3x)^2}{2}=\frac92x^2$；$\ln(1+3x)\sim3x$，所以分母 $x\ln(1+3x)\sim x\cdot3x=3x^2$。`),
    S('代入约分求值', String.raw`原式 $=\displaystyle\lim_{x\to0}\frac{\frac92x^2}{3x^2}=\frac{9}{6}=\frac32$。`)
  ],
  'math-34': [
    S('判断极限类型', String.raw`当 $x\to0$ 时，$2x\to0$、$3x\to0$，分子 $e^{2x}-1\to0$、分母 $\ln(1+3x)\to0$，是 $\frac00$ 型。`),
    S('写等价无穷小', String.raw`$e^{2x}-1\sim2x$；$\ln(1+3x)\sim3x$。分子分母都是乘除因子，可分别替换。`),
    S('代入约分求值', String.raw`原式 $=\displaystyle\lim_{x\to0}\frac{2x}{3x}=\frac23$。`)
  ],
  'math-35': [
    S('判断极限类型', String.raw`当 $x\to0$ 时，$x\to0$，分子 $\ln(1+x)\to0$、分母 $\sqrt{1+x}-1\to0$，是 $\frac00$ 型。`),
    S('写等价无穷小', String.raw`$\ln(1+x)\sim x$；$\sqrt{1+x}-1=(1+x)^{1/2}-1\sim\frac12x$。根式指数 $\frac12$ 给出系数 $\frac12$。`),
    S('代入约分求值', String.raw`原式 $=\displaystyle\lim_{x\to0}\frac{x}{x/2}=2$。`)
  ],
  'math-36': [
    S('识别类型', String.raw`当 $x\to0$ 时，底数 $1+3x\to1$、指数 $\frac1x\to\infty$，是 $1^\infty$ 型。`),
    S('把底数写成 1+u 并配指数', String.raw`取 $u=3x\to0$、$v=\frac1x$，则 $uv=3$。$(1+3x)^{1/x}=\left[(1+3x)^{1/(3x)}\right]^{3x\cdot(1/x)}=\left[(1+3x)^{1/(3x)}\right]^3$；方括号内是 $(1+u)^{1/u}$，趋于 $e$。`),
    S('写出结果', String.raw`原式 $=e^3$。`)
  ],
  'math-37': [
    S('识别类型并拆 1+□', String.raw`当 $x\to\infty$ 时，$\frac{x+3}{x+4}\to1$、指数 $x\to\infty$，是 $1^\infty$ 型。因为 $(x+3)-(x+4)=-1$，所以 $\frac{x+3}{x+4}=1+\frac{(x+3)-(x+4)}{x+4}=1-\frac1{x+4}=1+\frac{-1}{x+4}$。取 $u=\frac{-1}{x+4}\to0$、$v=x$。`),
    S('配重要极限并求 uv', String.raw`$u\cdot v=\frac{-x}{x+4}=\frac{-1}{1+4/x}\to-1$。把原式写成 $\left[(1+u)^{1/u}\right]^{uv}$，方括号内趋于 $e$，所以整体趋于 $e^{-1}$。`),
    S('写出结果', String.raw`原式 $=e^{-1}$。`)
  ],
  'math-38': [
    S('识别类型', String.raw`当 $x\to0$ 时，$\cos(2x)\to1$，指数 $\frac1{x^2}\to\infty$，是 $1^\infty$ 型。`),
    S('取对数，化成 0/0', String.raw`设原极限为 $L$，则 $\ln L=\lim_{x\to0}\frac{\ln\cos(2x)}{x^2}$。令 $u=\cos(2x)-1\to0$，则 $\ln\cos(2x)=\ln(1+u)\sim u$；又 $1-\cos(2x)\sim\frac{(2x)^2}{2}=2x^2$，所以 $u=\cos(2x)-1\sim-2x^2$。`),
    S('求对数极限再还原', String.raw`$\ln L=\lim_{x\to0}\frac{-2x^2}{x^2}=-2$，因此 $L=e^{-2}$。`)
  ],
  'math-39': [
    S('识别类型', String.raw`当 $x\to0$ 时，$1+\sin x\to1$、指数 $\frac1x\to\infty$，是 $1^\infty$ 型。`),
    S('把底数写成 1+u 并配指数', String.raw`取 $u=\sin x\to0$、$v=\frac1x$，则 $uv=\frac{\sin x}{x}\to1$。原式 $=\left[(1+\sin x)^{1/\sin x}\right]^{\sin x/x}$，方括号内趋于 $e$。`),
    S('写出结果', String.raw`原极限 $=e^1=e$。`)
  ],
  'math-40': [
    S('识别类型', String.raw`当 $x\to0$ 时，$1+x\to1$、指数 $\frac2x\to\infty$，是 $1^\infty$ 型。`),
    S('把底数写成 1+u 并配指数', String.raw`取 $u=x\to0$、$v=\frac2x$，则 $uv=2$。原式 $=\left[(1+x)^{1/x}\right]^{2}$；方括号内趋于 $e$。`),
    S('写出结果', String.raw`原式 $=e^2$。`)
  ],
  'math-41': [
    S('识别类型并拆 1+□', String.raw`当 $x\to\infty$ 时，$\frac{x+2}{x+1}\to1$、指数 $2x\to\infty$，是 $1^\infty$ 型。因为 $(x+2)-(x+1)=1$，所以 $\frac{x+2}{x+1}=1+\frac1{x+1}$。取 $u=\frac1{x+1}\to0$、$v=2x$。`),
    S('配重要极限并求 uv', String.raw`$uv=\frac{2x}{x+1}=\frac2{1+1/x}\to2$。原式 $=\left[(1+u)^{1/u}\right]^{uv}$，方括号内趋于 $e$，所以整体趋于 $e^2$。`),
    S('写出结果', String.raw`原式 $=e^2$。`)
  ],
  'math-42': [
    S('识别类型', String.raw`当 $x\to0$ 时，$\cos x\to1$，指数 $\frac1{x^2}\to\infty$，是 $1^\infty$ 型。`),
    S('取对数，化成 0/0', String.raw`设原极限为 $L$，则 $\ln L=\lim_{x\to0}\frac{\ln\cos x}{x^2}$。令 $u=\cos x-1\to0$，$\ln\cos x=\ln(1+u)\sim u$；又 $1-\cos x\sim\frac{x^2}{2}$，所以 $u=\cos x-1\sim-\frac{x^2}{2}$。`),
    S('求对数极限再还原', String.raw`$\ln L=\lim_{x\to0}\frac{-x^2/2}{x^2}=-\frac12$，因此 $L=e^{-1/2}$。`)
  ],
  'math-43': [
    S('识别类型', String.raw`当 $x\to0$ 时，$1+\sin(2x)\to1$、指数 $\frac1x\to\infty$，是 $1^\infty$ 型。`),
    S('把底数写成 1+u 并配指数', String.raw`取 $u=\sin(2x)\to0$、$v=\frac1x$，则 $uv=\frac{\sin(2x)}{x}\to2$。原式 $=\left[(1+u)^{1/u}\right]^{uv}$，方括号内趋于 $e$，整体趋于 $e^2$。`),
    S('写出结果', String.raw`原极限 $=e^2$。`)
  ],
  'math-44': [
    S('识别类型', String.raw`当 $x\to0$ 时，$1+x\to1$、指数 $\frac3x\to\infty$，是 $1^\infty$ 型。`),
    S('把底数写成 1+u 并配指数', String.raw`取 $u=x\to0$、$v=\frac3x$，则 $uv=3$。原式 $=\left[(1+x)^{1/x}\right]^3$，方括号内趋于 $e$。`),
    S('写出结果', String.raw`原式 $=e^3$。`)
  ],
  'math-45': [
    S('识别类型并拆 1+□', String.raw`当 $x\to\infty$ 时，$\frac{x+3}{x+2}\to1$、指数 $3x\to\infty$，是 $1^\infty$ 型。因为 $(x+3)-(x+2)=1$，所以 $\frac{x+3}{x+2}=1+\frac1{x+2}$。取 $u=\frac1{x+2}\to0$、$v=3x$。`),
    S('配重要极限并求 uv', String.raw`$uv=\frac{3x}{x+2}=\frac3{1+2/x}\to3$。原式 $=\left[(1+u)^{1/u}\right]^{uv}$，方括号内趋于 $e$，整体趋于 $e^3$。`),
    S('写出结果', String.raw`原式 $=e^3$。`)
  ],
  'math-46': [
    S('写出连续的条件', String.raw`函数在 $x=1$ 处连续，必须满足 $\displaystyle\lim_{x\to1}f(x)=f(1)=k$。先求 $x\to1$ 的极限。`),
    S('因式分解并约分（为什么能约）', String.raw`$x^2-1=(x-1)(x+1)$。因为 $x\to1$ 时 $x\ne1$，所以 $x-1\ne0$，可以约去：$\frac{x^2-1}{x-1}=\frac{(x-1)(x+1)}{x-1}=x+1$。`),
    S('求极限并定常数', String.raw`$\displaystyle\lim_{x\to1}(x+1)=1+1=2$。由连续性 $k=f(1)=\lim_{x\to1}f(x)=2$。`)
  ],
  'math-47': [
    S('写出连续的条件', String.raw`函数在 $x=0$ 处连续，必须满足 $f(0)=k=\lim_{x\to0}f(x)$。先求极限。`),
    S('等价无穷小求极限', String.raw`当 $x\to0$ 时，$e^x-1\sim x$，所以 $\displaystyle\lim_{x\to0}\frac{e^x-1}{x}=\lim_{x\to0}\frac{x}{x}=1$。`),
    S('由连续性定常数', String.raw`$k=f(0)=\lim_{x\to0}f(x)=1$。此时 $f(0)=1$ 与极限相等，连续。`)
  ],
  'math-48': [
    S('写出连续的条件', String.raw`函数在 $x=0$ 处连续，必须满足 $f(0)=k=\lim_{x\to0}f(x)$。`),
    S('等价无穷小求极限', String.raw`当 $x\to0$ 时，$\sin3x\sim3x$，$\tan x\sim x$，所以 $\displaystyle\lim_{x\to0}\frac{\sin3x}{\tan x}=\lim_{x\to0}\frac{3x}{x}=3$。`),
    S('由连续性定常数', String.raw`$k=f(0)=\lim_{x\to0}f(x)=3$。此时补定义后极限值等于函数值，连续。`)
  ],
  'math-49': [
    S('写出连续的条件', String.raw`函数在 $x=0$ 处连续，必须满足 $f(0)=k=\lim_{x\to0}f(x)$。`),
    S('根式用等价无穷小求极限', String.raw`把 $2x$ 看成方框，$\sqrt{1+2x}-1=(1+2x)^{1/2}-1\sim\frac12\cdot2x=x$，所以 $\displaystyle\lim_{x\to0}\frac{\sqrt{1+2x}-1}{x}=\lim_{x\to0}\frac{x}{x}=1$。也可以用有理化：$\frac{\sqrt{1+2x}-1}{x}=\frac{(1+2x)-1}{x(\sqrt{1+2x}+1)}=\frac2{\sqrt{1+2x}+1}\to1$。`),
    S('由连续性定常数', String.raw`$k=f(0)=\lim_{x\to0}f(x)=1$。`)
  ],
  'math-50': [
    S('写出连续的条件', String.raw`函数在 $x=0$ 处连续，必须满足 $f(0)=k=\lim_{x\to0}f(x)$。`),
    S('等价无穷小求极限', String.raw`当 $x\to0$ 时，$1-\cos2x\sim\frac{(2x)^2}{2}=2x^2$，所以 $\displaystyle\lim_{x\to0}\frac{1-\cos2x}{x^2}=\lim_{x\to0}\frac{2x^2}{x^2}=2$。`),
    S('由连续性定常数', String.raw`$k=f(0)=\lim_{x\to0}f(x)=2$。`)
  ],
  'math-51': [
    S('写出连续的条件', String.raw`函数在 $x=4$ 处连续，必须满足 $f(4)=k=\lim_{x\to4}f(x)$。`),
    S('因式分解并约分（为什么能约）', String.raw`$x^2-16=(x-4)(x+4)$。因为 $x\to4$ 时 $x\ne4$，所以 $x-4\ne0$，可约去：$\frac{x^2-16}{x-4}=\frac{(x-4)(x+4)}{x-4}=x+4$。`),
    S('求极限并定常数', String.raw`$\displaystyle\lim_{x\to4}(x+4)=4+4=8$，所以 $k=f(4)=8$。`)
  ],
  'math-52': [
    S('写出连续的条件', String.raw`函数在 $x=0$ 处连续，必须满足 $f(0)=k=\lim_{x\to0}f(x)$。`),
    S('等价无穷小求极限', String.raw`当 $x\to0$ 时，$4x\to0$，$e^{4x}-1\sim4x$，所以 $\displaystyle\lim_{x\to0}\frac{e^{4x}-1}{x}=\lim_{x\to0}\frac{4x}{x}=4$。`),
    S('由连续性定常数', String.raw`$k=f(0)=\lim_{x\to0}f(x)=4$。`)
  ],
  'math-53': [
    S('写出连续的条件', String.raw`函数在 $x=0$ 处连续，必须满足 $f(0)=k=\lim_{x\to0}f(x)$。`),
    S('等价无穷小求极限', String.raw`当 $x\to0$ 时，$\sin4x\sim4x$，$\tan3x\sim3x$，所以 $\displaystyle\lim_{x\to0}\frac{\sin4x}{\tan3x}=\lim_{x\to0}\frac{4x}{3x}=\frac43$。`),
    S('由连续性定常数', String.raw`$k=f(0)=\lim_{x\to0}f(x)=\frac43$。`)
  ],
  'math-54': [
    S('写出连续的条件', String.raw`函数在 $x=0$ 处连续，必须满足 $f(0)=k=\lim_{x\to0}f(x)$。`),
    S('根式用等价无穷小求极限', String.raw`把 $4x$ 看成方框，$\sqrt{1+4x}-1=(1+4x)^{1/2}-1\sim\frac12\cdot4x=2x$，所以 $\displaystyle\lim_{x\to0}\frac{\sqrt{1+4x}-1}{x}=\lim_{x\to0}\frac{2x}{x}=2$。也可有理化：$\frac{(1+4x)-1}{x(\sqrt{1+4x}+1)}=\frac4{\sqrt{1+4x}+1}\to2$。`),
    S('由连续性定常数', String.raw`$k=f(0)=\lim_{x\to0}f(x)=2$。`)
  ],
  'math-65': [
    S('分别化简 α 与 β', String.raw`当 $x\to0$ 时，$1-\cos(2x)\sim\frac{(2x)^2}{2}=\frac{4x^2}{2}=2x^2$；又 $\beta(x)=2x^2$。`),
    S('求比值极限', String.raw`$\displaystyle\lim_{x\to0}\frac{\alpha(x)}{\beta(x)}=\lim_{x\to0}\frac{2x^2}{2x^2}=1$。`),
    S('按定义判断', String.raw`比值极限为 $1$，所以 $\alpha(x)$ 与 $\beta(x)$ 是等价无穷小。`)
  ],
  'math-66': [
    S('分别化简 α 与 β', String.raw`当 $x\to0$ 时，$1-\cos x\sim\frac{x^2}{2}$；$\beta(x)=3x^2$。`),
    S('求比值极限', String.raw`$\displaystyle\lim_{x\to0}\frac{\alpha(x)}{\beta(x)}=\lim_{x\to0}\frac{x^2/2}{3x^2}=\frac16$。`),
    S('按定义判断', String.raw`比值极限为非零常数 $\frac16\ne1$，所以同阶但非等价。`)
  ],
  'math-67': [
    S('分别化简 α 与 β', String.raw`当 $x\to0$ 时，$\log(1+x)\sim x$（这里按自然对数计）；$\beta(x)=2x$。`),
    S('求比值极限', String.raw`$\displaystyle\lim_{x\to0}\frac{\log(1+x)}{2x}=\lim_{x\to0}\frac{x}{2x}=\frac12$。`),
    S('按定义判断', String.raw`比值极限为非零常数 $\frac12\ne1$，所以同阶但非等价。`)
  ],
  'math-68': [
    S('分别化简 α 与 β', String.raw`当 $x\to0$ 时，$2x\to0$，$\log(1+2x)\sim2x$；$\beta(x)=2x$。`),
    S('求比值极限', String.raw`$\displaystyle\lim_{x\to0}\frac{\log(1+2x)}{2x}=\lim_{x\to0}\frac{2x}{2x}=1$。`),
    S('按定义判断', String.raw`比值极限为 $1$，所以是等价无穷小。`)
  ],
  'math-69': [
    S('把 α 变形成乘积', String.raw`$\alpha(x)=-\sin x+\tan x=\tan x-\sin x=\frac{\sin x}{\cos x}-\sin x=\sin x\cdot\frac{1-\cos x}{\cos x}=\tan x(1-\cos x)$。`),
    S('等价替换并求比值', String.raw`当 $x\to0$ 时 $\tan x\sim x$、$1-\cos x\sim\frac{x^2}{2}$，所以 $\alpha(x)\sim x\cdot\frac{x^2}{2}=\frac12x^3$。故 $\displaystyle\lim_{x\to0}\frac{\alpha(x)}{\beta(x)}=\lim_{x\to0}\frac{\frac12x^3}{x^3}=\frac12$。`),
    S('按定义判断', String.raw`比值极限为非零常数 $\frac12\ne1$，所以同阶但非等价。`)
  ],
  'math-70': [
    S('把 α 变形成乘积', String.raw`$\alpha(x)=-\sin(2x)+\tan(2x)=\tan(2x)-\sin(2x)=\tan(2x)(1-\cos(2x))$，因为 $\tan u-\sin u=\frac{\sin u}{\cos u}-\sin u=\sin u\cdot\frac{1-\cos u}{\cos u}=\tan u(1-\cos u)$。`),
    S('等价替换并求比值', String.raw`当 $x\to0$ 时，$u=2x$，$\tan u\sim u=2x$、$1-\cos u\sim\frac{u^2}{2}=\frac{(2x)^2}{2}=2x^2$，所以 $\alpha(x)\sim2x\cdot2x^2=4x^3$。故 $\displaystyle\lim_{x\to0}\frac{\alpha(x)}{\beta(x)}=\lim_{x\to0}\frac{4x^3}{4x^3}=1$。`),
    S('按定义判断', String.raw`比值极限为 $1$，所以是等价无穷小。`)
  ],
  'math-71': [
    S('分别化简 α 与 β', String.raw`把 $4x$ 看成方框：$\sqrt{1+4x}-1=(1+4x)^{1/2}-1\sim\frac12\cdot4x=2x$；$\beta(x)=x$。`),
    S('求比值极限', String.raw`$\displaystyle\lim_{x\to0}\frac{\sqrt{1+4x}-1}{x}=\lim_{x\to0}\frac{2x}{x}=2$。`),
    S('按定义判断', String.raw`比值极限为非零常数 $2\ne1$，所以同阶但非等价。`)
  ],
  'math-72': [
    S('分别化简 α 与 β', String.raw`把 $2x$ 看成方框：$\sqrt{1+2x}-1=(1+2x)^{1/2}-1\sim\frac12\cdot2x=x$；$\beta(x)=2x$。`),
    S('求比值极限', String.raw`$\displaystyle\lim_{x\to0}\frac{\sqrt{1+2x}-1}{2x}=\lim_{x\to0}\frac{x}{2x}=\frac12$。`),
    S('按定义判断', String.raw`比值极限为非零常数 $\frac12\ne1$，所以同阶但非等价。`)
  ],
  'math-73': [
    S('分别化简 α 与 β', String.raw`当 $x\to0$ 时，$1-\cos(2x)\sim\frac{(2x)^2}{2}=2x^2$；$\beta(x)=x$。`),
    S('求比值极限', String.raw`$\displaystyle\lim_{x\to0}\frac{\alpha(x)}{\beta(x)}=\lim_{x\to0}\frac{2x^2}{x}=\lim_{x\to0}2x=0$。`),
    S('按定义判断', String.raw`比值极限为 $0$，说明 $\alpha(x)$ 比 $\beta(x)$ 趋于 $0$ 更快（分母是更高阶），所以 $\alpha(x)$ 是比 $\beta(x)$ 高阶的无穷小。`)
  ],
  'math-74': [
    S('分别化简 α 与 β', String.raw`当 $x\to0$ 时，$\sin x\sim x$，所以 $x\sin x\sim x^2$；$\beta(x)=x^4$。`),
    S('求比值极限', String.raw`$\displaystyle\lim_{x\to0}\frac{x\sin x}{x^4}=\lim_{x\to0}\frac{x^2}{x^4}=\lim_{x\to0}\frac1{x^2}=+\infty$。`),
    S('按定义判断', String.raw`比值极限为 $+\infty$，所以 $\alpha(x)$ 是比 $\beta(x)$ 低阶的无穷小（$\beta$ 趋于0更快，是高阶）。`)
  ],
  'math-75': [
    S('判断连续性要比较的两个量', String.raw`函数在 $x=2$ 连续需 $\displaystyle\lim_{x\to2}f(x)=f(2)=4$；先求极限。`),
    S('因式分解约分求极限', String.raw`$x^2-4=(x-2)(x+2)$，且 $x\to2$ 时 $x\ne2$，所以 $\frac{x^2-4}{x-2}=\frac{(x-2)(x+2)}{x-2}=x+2$。故 $\displaystyle\lim_{x\to2}f(x)=2+2=4$。`),
    S('对照结论', String.raw`极限值 $4$ 与 $f(2)=4$ 相等，所以函数在 $x=2$ 处连续，命题正确。`)
  ],
  'math-76': [
    S('确定要验证的极限', String.raw`命题是 $\displaystyle\lim_{x\to0}\frac{e^{2x}-1}{\ln(1+x)}=2$；先算左边极限。`),
    S('写等价无穷小', String.raw`当 $x\to0$ 时，$2x\to0$、$x\to0$，所以 $e^{2x}-1\sim2x$，$\ln(1+x)\sim x$。分子、分母都是乘除因子，可分别替换。`),
    S('代入并比较', String.raw`左边 $=\displaystyle\lim_{x\to0}\frac{2x}{x}=2$，恰好等于右边 $2$，所以命题正确。`)
  ],
  'math-77': [
    S('分左右求极限', String.raw`考察 $f(x)=\frac{|x-2|}{x-2}$ 在 $x=2$ 处的左右极限：$x\to2^-$ 时 $x-2<0$，$|x-2|=-(x-2)$，所以 $\frac{|x-2|}{x-2}=-1$；$x\to2^+$ 时 $x-2>0$，$|x-2|=x-2$，所以 $\frac{|x-2|}{x-2}=1$。`),
    S('接间断点分类', String.raw`左右极限都存在且有限，但 $-1\ne1$，不相等；按分类是跳跃间断点。`),
    S('对照结论', String.raw`所以 $x=2$ 是跳跃间断点，命题正确。`)
  ],
  'math-78': [
    S('连续要比较的两个量', String.raw`函数在 $x=0$ 处补充定义 $f(0)=2$；要检查 $\displaystyle\lim_{x\to0}\frac{\sin2x}{x}$ 是否等于2。`),
    S('等价无穷小求极限', String.raw`当 $x\to0$ 时，$\sin2x\sim2x$，所以 $\displaystyle\lim_{x\to0}\frac{\sin2x}{x}=\lim_{x\to0}\frac{2x}{x}=2$。`),
    S('对照结论', String.raw`极限值 $2=f(0)$，所以补充定义后函数在 $x=0$ 连续，命题正确。`)
  ],
  'math-79': [
    S('判断连续性要比较的两个量', String.raw`函数在 $x=3$ 连续需 $\displaystyle\lim_{x\to3}f(x)=f(3)=7$；先求极限。`),
    S('因式分解约分求极限', String.raw`$x^2-9=(x-3)(x+3)$，且 $x\to3$ 时 $x\ne3$，所以 $\frac{x^2-9}{x-3}=\frac{(x-3)(x+3)}{x-3}=x+3$。故 $\displaystyle\lim_{x\to3}f(x)=3+3=6$。`),
    S('对照结论', String.raw`极限值 $6$ 不等于 $f(3)=7$，所以函数在 $x=3$ 处不连续，命题错误。`)
  ],
  'math-80': [
    S('确定要验证的极限', String.raw`命题是 $\displaystyle\lim_{x\to0}\frac{e^x-1}{\ln(1+2x)}=2$；先算左边极限。`),
    S('写等价无穷小', String.raw`当 $x\to0$ 时，$e^x-1\sim x$，$\ln(1+2x)\sim2x$；且分子分母是乘除因子，可分别替换。`),
    S('代入并比较', String.raw`左边 $=\displaystyle\lim_{x\to0}\frac{x}{2x}=\frac12$，不等于右边的 $2$，所以命题错误。`)
  ],
  'math-81': [
    S('先化简并看极限', String.raw`对 $x\ne3$，$x^2-9=(x-3)(x+3)$，所以 $\frac{x^2-9}{x-3}=\frac{(x-3)(x+3)}{x-3}=x+3$。`),
    S('求左右极限并判型', String.raw`$\displaystyle\lim_{x\to3^-}f(x)=\lim_{x\to3^+}f(x)=3+3=6$，左右极限存在且相等；虽然 $x=3$ 处无定义，但这是可去间断点，不是跳跃间断点。`),
    S('对照结论', String.raw`命题称“跳跃间断点”，与可去间断点不符，所以命题错误。`)
  ],
  'math-82': [
    S('连续要比较的两个量', String.raw`函数在 $x=0$ 补充定义 $f(0)=1$；要检查 $\displaystyle\lim_{x\to0}\frac{\sin x}{2x}$ 是否等于1。`),
    S('等价无穷小求极限', String.raw`当 $x\to0$ 时，$\sin x\sim x$，所以 $\displaystyle\lim_{x\to0}\frac{\sin x}{2x}=\lim_{x\to0}\frac{x}{2x}=\frac12$。`),
    S('对照结论', String.raw`极限值 $\frac12\ne f(0)=1$，所以不连续，命题错误。`)
  ]
}

const protectedFrac = /\\[dt]?frac1x/g
function normalizeStrings(value) {
  if (typeof value === 'string') {
    return value.replace(protectedFrac, (m) => `\uE000${m}\uE000`).replace(/1x/g, 'x').replace(/\uE000/g, '')
  }
  if (Array.isArray(value)) return value.map(normalizeStrings)
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) value[key] = normalizeStrings(value[key])
    return value
  }
  return value
}

let changedOneX = 0
for (const { row } of limitRows) {
  const before = JSON.stringify(row)
  normalizeStrings(row)
  if (JSON.stringify(row) !== before) changedOneX += 1
}

const patched = []
for (const { row } of limitRows) {
  const match = String(row.stem || '').match(/母题(math-\d+)/)
  const motherId = match ? match[1] : row.id
  const baseSteps = BASE[motherId]
  if (!baseSteps) continue
  const oldSteps = Array.isArray(row.explanationSteps) ? row.explanationSteps : []
  const hasIntro = oldSteps.length > 0 && /^变式.*说明$/.test(oldSteps[0].title)
  row.explanationSteps = hasIntro ? [oldSteps[0], ...baseSteps] : baseSteps.map((step) => ({ ...step }))
  patched.push({ id: row.id, motherId, steps: row.explanationSteps.length })
}

for (const [file, rows] of arrays) writeFileSync(file, JSON.stringify(rows, null, 2) + '\n', 'utf8')
mkdirSync(resolve(ROOT, 'artifacts'), { recursive: true })
writeFileSync(resolve(ROOT, 'artifacts', 'limit-explanation-rewrite-report.json'), JSON.stringify({
  generatedAt: '2026-12-25',
  patchedQuestions: patched.length,
  patchedMotherIds: Object.keys(BASE),
  patched,
  oneXNormalizedQuestions: changedOneX
}, null, 2) + '\n', 'utf8')
console.log(JSON.stringify({ patched: patched.length, mothers: Object.keys(BASE).length, oneXNormalizedQuestions: changedOneX }))
let leftover = 0
for (const { row } of limitRows) for (const step of row.explanationSteps || []) if (/1x/.test(step.content)) leftover += 1
console.log('leftover1xInExplanationSteps', leftover)
