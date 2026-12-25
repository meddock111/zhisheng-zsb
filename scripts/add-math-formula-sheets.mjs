#!/usr/bin/env node
/** 新增 7 章“山东专升本高数公式速查”长卡（tip-math-294…300），覆盖高数各章公式与小技巧。 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const path = resolve(ROOT, 'data', 'study-tips.json')
const tips = JSON.parse(readFileSync(path, 'utf8'))
const C = (id, title, chapter, category, content, mnemonic, example, caution, keywords, difficulty = 2) => ({
  id, subject: 'math', chapter, category, title, content, mnemonic, example, caution, keywords, difficulty, source: 'original', verified: true
})
const NEW_TIPS = [
  C('tip-math-294', '山东专升本高数公式速查①：函数、极限与连续', '函数、极限与连续', '极限与连续',
    String.raw`【函数】奇偶：$f(-x)=f(x)$ 为偶，$f(-x)=-f(x)$ 为奇；周期：$f(x+T)=f(x)$。指数：$a^{m+n}=a^m a^n$，$(a^m)^n=a^{mn}$，$(ab)^n=a^n b^n$，$a^{-n}=1/a^n$，$a^{m/n}=\sqrt[n]{a^m}$。对数：$\log_a(xy)=\log_a x+\log_a y$，$\log_a(x/y)=\log_a x-\log_a y$，$\log_a x^n=n\log_a x$，$\log_a b=\ln b/\ln a$。
【重要极限】$\lim_{x\to0}\frac{\sin x}{x}=1$；$\lim_{x\to0}(1+x)^{1/x}=e$；$\lim_{x\to\infty}(1+1/x)^x=e$；更一般 $\lim_{x\to0}(1+ax)^{b/x}=e^{ab}$，$\lim_{x\to\infty}(1+a/x)^{bx}=e^{ab}$。
【等价无穷小（Δ→0）】$\sin\Delta\sim\tan\Delta\sim\arcsin\Delta\sim\arctan\Delta\sim e^\Delta-1\sim\ln(1+\Delta)\sim\Delta$；$1-\cos\Delta\sim\frac{\Delta^2}{2}$；$\sqrt{1+\Delta}-1\sim\frac{\Delta}{2}$；$(1+\Delta)^\alpha-1\sim\alpha\Delta$；$a^\Delta-1\sim\Delta\ln a$。
【连续与间断】$f$ 在 $x_0$ 连续 $\Leftrightarrow \lim_{x\to x_0}f(x)=f(x_0)$。左右极限都存在且相等→可去间断点；都存在但不等→跳跃间断点；至少一个为无穷→无穷间断点；振荡→振荡间断点。
【闭区间】有界、最值、介值、零点定理：$f$ 在 $[a,b]$ 连续且 $f(a)f(b)<0$ ⇒ 至少有一个零点。
【渐近线】水平 $y=b$：$\lim_{x\to\pm\infty}f(x)=b$；垂直 $x=a$：$\lim_{x\to a}f(x)=\infty$；斜 $y=kx+b$：$k=\lim_{x\to\infty}\frac{f(x)}{x}$，$b=\lim_{x\to\infty}[f(x)-kx]$。
【常用】$\lim_{x\to0}\frac{\sin ax}{bx}=\frac ab$；$\lim_{x\to0}\frac{1-\cos ax}{bx^2}=\frac{a^2}{2b}$；$\lim_{x\to0}\frac{e^{ax}-1}{bx}=\frac ab$；$\lim_{x\to0}\frac{\ln(1+ax)}{bx}=\frac ab$。`,
    '先判型再化简；等价只换乘除，1^∞ 拆 1+□ 配 e；连续看极限等于函数值。',
    String.raw`例：$\displaystyle\lim_{x\to0}\frac{1-\cos2x}{x\ln(1+3x)}$。$1-\cos2x\sim\frac{(2x)^2}{2}=2x^2$，$\ln(1+3x)\sim3x$，分母 $x\cdot3x=3x^2$，原式 $=\frac{2x^2}{3x^2}=\frac23$。再如 $\displaystyle\lim_{x\to\infty}\left(\frac{x+3}{x+2}\right)^{3x}$：底数 $=1+\frac1{x+2}$，$u=\frac1{x+2},v=3x$，$uv\to3$，极限 $e^3$。`,
    String.raw`等价无穷小只用于乘除因子；$\ln(1+\Box)$ 里的 $\Box\to0$ 才能换；$\infty-\infty$ 先通分或有理化；分段点连续要比较极限与函数值；别把 $\frac00$ 直接约成1。`,
    ['公式速查', '高数公式', '函数公式', '极限公式', '重要极限', '等价无穷小', '连续', '间断点', '渐近线'], 3),
  C('tip-math-295', '山东专升本高数公式速查②：导数与微分', '导数与微分', '一元函数微分学',
    String.raw`【定义与几何】$f'(x_0)=\lim_{\Delta x\to0}\frac{f(x_0+\Delta x)-f(x_0)}{\Delta x}=\lim_{x\to x_0}\frac{f(x)-f(x_0)}{x-x_0}$。切线 $y-f(x_0)=f'(x_0)(x-x_0)$；法线 $y-f(x_0)=-\frac1{f'(x_0)}(x-x_0)$（$f'(x_0)\ne0$）。
【基本表】$(C)'=0$；$(x^\alpha)'=\alpha x^{\alpha-1}$；$(a^x)'=a^x\ln a$；$(e^x)'=e^x$；$(\log_a x)'=\frac1{x\ln a}$；$(\ln x)'=\frac1x$；$(\sin x)'=\cos x$；$(\cos x)'=-\sin x$；$(\tan x)'=\sec^2x$；$(\cot x)'=-\csc^2x$；$(\sec x)'=\sec x\tan x$；$(\csc x)'=-\csc x\cot x$；$(\arcsin x)'=\frac1{\sqrt{1-x^2}}$；$(\arccos x)'=-\frac1{\sqrt{1-x^2}}$；$(\arctan x)'=\frac1{1+x^2}$；$(\operatorname{arccot}x)'=-\frac1{1+x^2}$。
【法则】$(u\pm v)'=u'\pm v'$；$(uv)'=u'v+uv'$；$\left(\frac uv\right)'=\frac{u'v-uv'}{v^2}$；复合：$[f(g(x))]'=f'(g(x))g'(x)$；反函数：$\frac{dy}{dx}=\frac1{dx/dy}$；参数：$x=\varphi(t),y=\psi(t)$，$\frac{dy}{dx}=\frac{\psi'(t)}{\varphi'(t)}$；隐函数两边对 $x$ 求导；对数求导：$y'=y(\ln y)'$。
【微分与高阶】$dy=f'(x)dx$；$d^2y=f''(x)dx^2$；$(uv)^{(n)}=\sum_{k=0}^n C_n^k u^{(k)}v^{(n-k)}$。
【中值与洛必达】罗尔：$f(a)=f(b)$、可导 ⇒ $f'(\xi)=0$；拉格朗日：$f(b)-f(a)=f'(\xi)(b-a)$；柯西：$\frac{f(b)-f(a)}{g(b)-g(a)}=\frac{f'(\xi)}{g'(\xi)}$；洛必达只用于 $\frac00$ 或 $\frac\infty\infty$。
【单调与极值】$f'>0$ 递增，$f'<0$ 递减；极值点：$f'=0$ 或不存在且左右变号；$f''>0$ 凹，$f''<0$ 凸；拐点：$f''=0$ 或不存在且左右变号；驻点不一定是极值点。`,
    '基本表 + 四则 + 链式；隐函数 y 当函数，参数分母用 φ′；极值先看定义域。',
    String.raw`例：$y=(x^2+1)e^{2x}$，求 $y'$。乘积法则加复合：$y'=2x e^{2x}+(x^2+1)\cdot2e^{2x}=2e^{2x}(x^2+x+1)$。`,
    String.raw`链式要乘内层导数；隐函数对 $x$ 求导时 $y$ 要乘 $y'$；参数/反函数导数别把分子分母倒过来；洛必达前先验证 $\frac00$ 或 $\frac\infty\infty$，每次求导后整理；极值先看定义域。`,
    ['公式速查', '高数公式', '导数公式', '求导法则', '微分', '中值定理', '洛必达', '单调性', '极值', '凹凸'], 3),
  C('tip-math-296', '山东专升本高数公式速查③：积分学', '积分学', '一元函数积分学',
    String.raw`【不定积分基本表】$\int0\,dx=C$；$\int x^\alpha dx=\frac{x^{\alpha+1}}{\alpha+1}+C\ (\alpha\ne-1)$；$\int\frac1x dx=\ln|x|+C$；$\int e^xdx=e^x+C$；$\int a^xdx=\frac{a^x}{\ln a}+C$；$\int\sin x\,dx=-\cos x+C$；$\int\cos x\,dx=\sin x+C$；$\int\sec^2x\,dx=\tan x+C$；$\int\csc^2x\,dx=-\cot x+C$；$\int\sec x\tan x\,dx=\sec x+C$；$\int\csc x\cot x\,dx=-\csc x+C$；$\int\frac1{1+x^2}dx=\arctan x+C$；$\int\frac1{\sqrt{1-x^2}}dx=\arcsin x+C$；$\int\tan x\,dx=-\ln|\cos x|+C$；$\int\cot x\,dx=\ln|\sin x|+C$；$\int\sec x\,dx=\ln|\sec x+\tan x|+C$；$\int\csc x\,dx=\ln|\csc x-\cot x|+C$。
【换元与分部】第一类：$\int f(\varphi(x))\varphi'(x)dx=\int f(u)du$；第二类：$x=\varphi(t)$；分部：$\int u\,dv=uv-\int v\,du$；三角代换：$\sqrt{a^2-x^2}\to x=a\sin t$，$\sqrt{a^2+x^2}\to x=a\tan t$，$\sqrt{x^2-a^2}\to x=a\sec t$；有理函数先部分分式。
【定积分与变限】$\int_a^b f(x)dx=F(b)-F(a)$；线性、区间可加、比较、估值；对称区间：奇函数积分为0，偶函数为 $2\int_0^a f$；$\int_0^a f(x)dx=\int_0^a f(a-x)dx$；$\frac d{dx}\int_a^{\varphi(x)}f(t)dt=f(\varphi(x))\varphi'(x)$；$\frac d{dx}\int_{\psi(x)}^{\varphi(x)}f(t)dt=f(\varphi)\varphi'-f(\psi)\psi'$。
【反常积分】$\int_a^{+\infty}f=\lim_{t\to+\infty}\int_a^t f$；$\int_a^b\frac{dx}{(x-a)^p}$：$p<1$ 收敛、$p\ge1$ 发散；$\int_1^{+\infty}\frac{dx}{x^p}$：$p>1$ 收敛、$p\le1$ 发散。
【应用】面积 $A=\int_a^b|f(x)-g(x)|dx$；绕 $x$ 轴体积 $V=\pi\int_a^b y^2dx$；绕 $y$ 轴柱壳 $V=2\pi\int_a^b x|y|dx$；平均值 $\bar f=\frac1{b-a}\int_a^b f\,dx$；弧长 $s=\int_a^b\sqrt{1+(y')^2}\,dx$。`,
    '积分表要默写；换元换上下限；分部按“反对幂指三”选 u；定积分先看对称与奇偶。',
    String.raw`例：$\int_0^1xe^xdx$。设 $u=x,dv=e^xdx$，则 $du=dx,v=e^x$：原式 $=[xe^x]_0^1-\int_0^1e^xdx=e-(e-1)=1$。`,
    String.raw`换元后要换上下限；不定积分要 $+C$；$\ln|x|$ 别丢绝对值；变上限先看上限是否复合函数；奇偶性要求区间关于原点对称；无界点先拆区间再取极限。`,
    ['公式速查', '高数公式', '积分公式', '不定积分', '定积分', '换元', '分部积分', '牛顿莱布尼茨', '反常积分', '积分应用'], 3),
  C('tip-math-297', '山东专升本高数公式速查④：常微分方程', '常微分方程', '常微分方程',
    String.raw`【基本概念】含未知函数及其导数的方程叫微分方程；通解中独立任意常数个数等于阶数；由初值条件确定特解。
【可分离变量】$\frac{dy}{dx}=f(x)g(y)$ ⇒ $\int\frac{dy}{g(y)}=\int f(x)dx+C$（$g(y)\ne0$）；另检查 $g(y_0)=0$ 的常数解。
【齐次方程】$\frac{dy}{dx}=\varphi(y/x)$，令 $u=y/x$，$y=ux$，$y'=u+xu'$ ⇒ $u+xu'=\varphi(u)$。
【一阶线性】$y'+P(x)y=Q(x)$ ⇒ $y=e^{-\int Pdx}\left(\int Q e^{\int Pdx}dx+C\right)$。
【可降阶】$y^{(n)}=f(x)$ 逐次积分；$y''=f(x,y')$ 令 $p=y'$；$y''=f(y,y')$ 令 $p=y'$，$y''=p\frac{dp}{dy}$。
【二阶常系数齐次】$y''+py'+qy=0$，特征方程 $r^2+pr+q=0$：两不等实根 $r_1,r_2$：$y=C_1e^{r_1x}+C_2e^{r_2x}$；重根 $r$：$y=(C_1+C_2x)e^{rx}$；共轭复根 $\alpha\pm i\beta$：$y=e^{\alpha x}(C_1\cos\beta x+C_2\sin\beta x)$。
【二阶常系数非齐次】通解=齐次通解+特解。$f(x)=e^{\lambda x}P_m(x)$：设 $y^*=x^k e^{\lambda x}Q_m(x)$，$k$ 为 $\lambda$ 是特征根的重数（0/1/2）；$f=e^{\alpha x}[P_m\cos\beta x+Q_n\sin\beta x]$：设 $y^*=x^k e^{\alpha x}[R_l\cos\beta x+S_l\sin\beta x]$，$l=\max(m,n)$，$k$ 按 $\alpha\pm i\beta$ 是否为特征根取0或1。`,
    '可分离先分离；一阶线性套公式；二阶看特征根；重根乘 x，非齐次看 λ 重数。',
    String.raw`例：解 $y'+2y=e^{-x}$。$P=2,Q=e^{-x}$，$e^{\int Pdx}=e^{2x}$，$y=e^{-2x}\left(\int e^{-x}e^{2x}dx+C\right)=e^{-2x}(e^x+C)=e^{-x}+Ce^{-2x}$。`,
    String.raw`通解任意常数个数要等于阶数；分离变量除 $g(y)$ 前先查 $g(y)=0$ 丢解；特征根重根要乘 $x$；非齐次特解看 $\lambda$ 是否特征根；积分常数 $C$ 不要漏。`,
    ['公式速查', '高数公式', '微分方程', '一阶线性', '可分离变量', '齐次方程', '二阶常系数', '特征方程', '特解'], 3),
  C('tip-math-298', '山东专升本高数公式速查⑤：向量代数与空间解析几何', '空间解析几何与向量代数', '向量代数与空间解析几何',
    String.raw`【向量】$a=(x_1,y_1,z_1)$，$|a|=\sqrt{x_1^2+y_1^2+z_1^2}$；方向余弦 $(\cos\alpha,\cos\beta,\cos\gamma)=\frac a{|a|}$；$a\cdot b=x_1x_2+y_1y_2+z_1z_2=|a||b|\cos\theta$；$a\times b=(y_1z_2-z_1y_2,\ z_1x_2-x_1z_2,\ x_1y_2-y_1x_2)$，$|a\times b|=|a||b|\sin\theta$；$a\parallel b\Leftrightarrow a\times b=0$（分量成比例）；$a\perp b\Leftrightarrow a\cdot b=0$。
【平面】点法式 $A(x-x_0)+B(y-y_0)+C(z-z_0)=0$；一般式 $Ax+By+Cz+D=0$，法向量 $n=(A,B,C)$；两平面夹角 $\cos\theta=\frac{|n_1\cdot n_2|}{|n_1||n_2|}$。
【直线】方向向量 $s=(m,n,p)$，对称式 $\frac{x-x_0}{m}=\frac{y-y_0}{n}=\frac{z-z_0}{p}$；参数式 $x=x_0+mt,y=y_0+nt,z=z_0+pt$；两直线夹角 $\cos\theta=\frac{|s_1\cdot s_2|}{|s_1||s_2|}$；线面夹角 $\sin\varphi=\frac{|s\cdot n|}{|s||n|}$。
【距离】点 $P_0(x_0,y_0,z_0)$ 到平面 $Ax+By+Cz+D=0$：$d=\frac{|Ax_0+By_0+Cz_0+D|}{\sqrt{A^2+B^2+C^2}}$；点到直线：$d=\frac{|\overrightarrow{P_0P_1}\times s|}{|s|}$；两平行平面：$\frac{|D_1-D_2|}{\sqrt{A^2+B^2+C^2}}$。
【曲面与曲线】球面 $(x-a)^2+(y-b)^2+(z-c)^2=R^2$；柱面 $x^2+y^2=R^2$；椭球面 $\frac{x^2}{a^2}+\frac{y^2}{b^2}+\frac{z^2}{c^2}=1$；空间曲线 $x=x(t),y=y(t),z=z(t)$，在 $xOy$ 面的投影是消去 $t$ 得 $F(x,y)=0$。`,
    '向量先点乘看垂直、叉乘看平行；平面点法式；直线参数式最稳；距离公式都带绝对值。',
    String.raw`例：过点 $(1,2,3)$ 且法向量 $n=(2,-1,1)$ 的平面：$2(x-1)-(y-2)+(z-3)=0$，整理得 $2x-y+z-3=0$。`,
    String.raw`点法式要用真正法向量；两平面夹角取锐角加绝对值；直线对称式有分母为0时改参数式；点面距分子代点坐标并取绝对值；叉积顺序反了会变号。`,
    ['公式速查', '高数公式', '向量', '数量积', '向量积', '平面方程', '直线方程', '空间距离', '曲面'], 2),
  C('tip-math-299', '山东专升本高数公式速查⑥：多元函数微积分', '多元函数微积分', '多元函数微积分学',
    String.raw`【偏导与全微分】$f_x(x_0,y_0)=\lim_{\Delta x\to0}\frac{f(x_0+\Delta x,y_0)-f(x_0,y_0)}{\Delta x}$，$f_y$ 同理；$dz=f_xdx+f_ydy$；可微⇒连续；偏导连续⇒可微。
【复合函数】$z=f(u,v),u=u(x,y),v=v(x,y)$：$\frac{\partial z}{\partial x}=f_u u_x+f_v v_x$，$\frac{\partial z}{\partial y}=f_u u_y+f_v v_y$。
【隐函数】$F(x,y)=0$：$\frac{dy}{dx}=-\frac{F_x}{F_y}$；$F(x,y,z)=0$：$\frac{\partial z}{\partial x}=-\frac{F_x}{F_z}$，$\frac{\partial z}{\partial y}=-\frac{F_y}{F_z}$。
【极值】驻点 $f_x=f_y=0$；$A=f_{xx},B=f_{xy},C=f_{yy}$：$AC-B^2>0$ 且 $A<0$ 极大、$A>0$ 极小；$AC-B^2<0$ 不是极值；$=0$ 另判。条件极值：$L=f+\lambda\varphi$，解 $f_x+\lambda\varphi_x=0$，$f_y+\lambda\varphi_y=0$，$\varphi=0$。
【方向导数与梯度】$\operatorname{grad}f=(f_x,f_y)$；沿单位向量 $l=(\cos\alpha,\cos\beta)$：$\frac{\partial f}{\partial l}=f_x\cos\alpha+f_y\cos\beta$；最大方向为梯度方向，最大值为 $|\operatorname{grad}f|$。
【二重积分】X型：$\int_a^b dx\int_{y_1(x)}^{y_2(x)}f(x,y)dy$；Y型：$\int_c^d dy\int_{x_1(y)}^{x_2(y)}f(x,y)dx$；极坐标 $x=r\cos\theta,y=r\sin\theta$，$dxdy=r\,dr\,d\theta$；圆/扇形用极坐标，先 $r$ 后 $\theta$。对称性：$D$ 关于 $y$ 轴对称，$f$ 关于 $x$ 为奇则积分为0，偶则为 $2$ 倍。`,
    '偏导逐个求；全微分两项；隐函数带负号；极值先求 A B C；二重极坐标别忘 r。',
    String.raw`例：设 $z=x^2y+e^y$，则 $z_x=2xy$，$z_y=x^2+e^y$，$dz=2xy\,dx+(x^2+e^y)dy$。`,
    String.raw`偏导存在不一定连续或可微；复合/隐函数别漏中间变量；极值判别先算 $A,B,C$；二重积分换极坐标别忘了 $r$；用对称性前先看区域与被积函数奇偶。`,
    ['公式速查', '高数公式', '偏导数', '全微分', '复合函数求导', '隐函数求导', '多元极值', '方向导数', '梯度', '二重积分', '极坐标'], 3),
  C('tip-math-300', '山东专升本高数公式速查⑦：无穷级数', '无穷级数', '无穷级数',
    String.raw`【基本】$\sum u_n$ 收敛 $\Leftrightarrow$ 部分和极限存在；收敛必要条件 $\lim u_n=0$（反之不成立）；$\lim u_n\ne0$ ⇒ 发散。
【常用级数】几何 $\sum q^n$：$|q|<1$ 收敛于 $\frac1{1-q}$，$|q|\ge1$ 发散；$p$ 级数 $\sum\frac1{n^p}$：$p>1$ 收敛，$p\le1$ 发散；调和级数发散。
【正项级数】比较、极限比较；比值 $\lim\left|\frac{u_{n+1}}{u_n}\right|=\rho$；根值 $\lim\sqrt[n]{|u_n|}=\rho$：$\rho<1$ 绝对收敛，$\rho>1$ 发散，$\rho=1$ 失效；还可积分判别。
【交错】$\sum(-1)^nu_n$（$u_n>0$）若 $u_n$ 递减且 $\lim u_n=0$ ⇒ 收敛（莱布尼茨）；否则另判。
【绝对/条件】$\sum|u_n|$ 收敛为绝对收敛；$\sum u_n$ 收敛但 $\sum|u_n|$ 发散为条件收敛；绝对收敛⇒收敛。
【幂级数】$\sum a_n(x-x_0)^n$：$\rho=\lim\left|\frac{a_{n+1}}{a_n}\right|$（或 $\rho=\limsup\sqrt[n]{|a_n|}$），$R=1/\rho$；$|x-x_0|<R$ 绝对收敛，$>R$ 发散，端点单独代入判断。逐项求导/积分收敛半径不变，端点重新判断。
【麦克劳林展开】$e^x=\sum\frac{x^n}{n!}$（$x\in\mathbb R$）；$\sin x=\sum\frac{(-1)^n x^{2n+1}}{(2n+1)!}$；$\cos x=\sum\frac{(-1)^n x^{2n}}{(2n)!}$；$\ln(1+x)=\sum_{n=1}^\infty\frac{(-1)^{n-1}x^n}{n}$（$-1<x\le1$）；$\frac1{1-x}=\sum x^n$（$|x|<1$）；$(1+x)^\alpha=1+\alpha x+\frac{\alpha(\alpha-1)}{2!}x^2+\cdots$（$|x|<1$）。`,
    '收敛先看通项是否→0；正项用比值/根值；ρ=1 失效；端点单独代；展开记成立区间。',
    String.raw`例：求 $\sum_{n=1}^\infty\frac{x^n}{n}$ 的收敛域。$\rho=\lim\left|\frac{a_{n+1}}{a_n}\right|=\lim\frac{n}{n+1}=1$，$R=1$；端点 $x=1$ 为调和级数发散，$x=-1$ 为交错调和级数收敛，所以收敛域 $[-1,1)$。`,
    String.raw`比值/根值 $\rho=1$ 时失效，不能下结论；端点必须单独代；交错级数先看 $u_n$ 递减趋0；绝对收敛与条件收敛别混；幂级数求导/积分后端点可能变化；展开式要写清成立区间。`,
    ['公式速查', '高数公式', '无穷级数', '收敛判别', '比值判别法', '根值判别法', '交错级数', '幂级数', '收敛半径', '泰勒级数', '麦克劳林'], 3)
]
for (const tip of NEW_TIPS) {
  if (tips.some((item) => item.id === tip.id)) continue
  let insertAt = tips.length
  for (let index = 0; index < tips.length; index += 1) if (tips[index].subject === 'math') insertAt = index + 1
  tips.splice(insertAt, 0, tip)
}
writeFileSync(path, JSON.stringify(tips, null, 2) + '\n', 'utf8')
console.log('tips', tips.length, 'math', tips.filter((t) => t.subject === 'math').length)
