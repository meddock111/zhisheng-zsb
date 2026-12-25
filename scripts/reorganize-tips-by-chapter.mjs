#!/usr/bin/env node
/**
 * 给全部技巧补上 chapter（对齐题库章节），并为原先没有技巧的章节补充新卡。
 * 幂等：已存在的 title 不会重复添加；每次写回 data/study-tips.json 都重新按学科/编号排序。
 * 运行：node scripts/reorganize-tips-by-chapter.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const FILE = resolve(ROOT, 'data', 'study-tips.json')
const SUBJECT_ORDER = ['math', 'english', 'computer', 'chinese']

/** 旧 category（考点/专题）→ 题库章节 */
const CATEGORY_TO_CHAPTER = {
  math: {
    学习与应试: '学习与应试',
    函数: '函数、极限与连续',
    极限与连续: '函数、极限与连续',
    一元函数微分学: '导数与微分',
    一元函数积分学: '积分学',
    向量代数与空间解析几何: '空间解析几何与向量代数',
    多元函数微积分学: '多元函数微积分',
    无穷级数: '无穷级数',
    常微分方程: '常微分方程'
  },
  english: {
    时态: '词汇与语法',
    被动语态: '词汇与语法',
    主谓一致: '词汇与语法',
    连词: '词汇与语法',
    状语从句: '语法进阶',
    非谓语动词: '语法进阶',
    定语从句: '语法进阶',
    名词性从句: '语法进阶',
    虚拟语气: '语法进阶',
    倒装句: '语法进阶',
    强调句: '语法进阶',
    翻译技巧: '翻译',
    写作模板: '写作基础'
  },
  computer: {
    进制转换: '信息与计算机基础',
    数据编码: '信息与计算机基础',
    'Windows 操作': '操作系统（Windows 10/国产操作系统）',
    'Word 排版': '文档处理（Word 2016）',
    'PowerPoint 放映': '演示文稿（PowerPoint 2016）',
    'Excel 引用': '电子表格（Excel 2016）',
    'Excel 函数': '电子表格（Excel 2016）',
    数据库基础: '数据库技术',
    'SQL 查询': '数据库技术',
    'SQL 基础': '数据库技术',
    数据库事务: '数据库技术',
    计算机网络: '计算机网络与信息检索',
    信息安全: '信息安全与社会责任',
    新技术: '新一代信息技术'
  },
  chinese: {
    病句辨析: '语言基础运用',
    修辞速辨: '语言基础运用',
    文言虚词: '文言文阅读',
    文言句式: '文言文阅读',
    文言语法: '文言文阅读',
    文言翻译: '文言文阅读',
    应用文格式: '应用文与写作',
    应用文文种: '应用文与写作',
    名句默写: '名篇名句默写',
    作家作品: '文学与文化常识'
  }
}

const NEW_TIPS = [
  // ───────────── 数学：向量代数与空间解析几何（4）─────────────
  {
    subject: 'math', chapter: '空间解析几何与向量代数', category: '向量代数与空间解析几何',
    title: '两向量夹角：锐角、直角、钝角由点积符号判断',
    content: String.raw`设 $\vec a,\vec b$ 为非零向量，夹角 $\theta\in[0,\pi]$，则 $\cos\theta=\dfrac{\vec a\cdot\vec b}{|\vec a||\vec b|}$。$\vec a\cdot\vec b>0$ 时 $\theta<90^\circ$，等于 $0$ 时 $\theta=90^\circ$，小于 $0$ 时 $\theta>90^\circ$。`,
    mnemonic: '点积正，锐角；点积零，直角；点积负，钝角。',
    example: String.raw`$\vec a=(1,1,0)$、$\vec b=(2,-1,0)$：$\vec a\cdot\vec b=1>0$，所以两向量夹角为锐角。`,
    caution: '夹角范围是 0° 到 180°，点积为负时是钝角而不是负角；用符号判断前先确认两个向量都不是零向量。',
    keywords: ['向量夹角', '数量积', '锐角', '钝角'], difficulty: 2
  },
  {
    subject: 'math', chapter: '空间解析几何与向量代数', category: '向量代数与空间解析几何',
    title: '两平面平行或垂直：只看法向量',
    content: String.raw`平面 $A_1x+B_1y+C_1z+D_1=0$ 与 $A_2x+B_2y+C_2z+D_2=0$ 的法向量分别为 $\vec n_1=(A_1,B_1,C_1)$、$\vec n_2=(A_2,B_2,C_2)$。两平面平行 $\Leftrightarrow \vec n_1\parallel\vec n_2$（还要排除两平面重合）；两平面垂直 $\Leftrightarrow \vec n_1\cdot\vec n_2=0$。`,
    mnemonic: '面看面法向量：平行看比例，垂直点积零。',
    example: String.raw`$x+2y-z+1=0$ 与 $2x+4y-2z-3=0$ 的法向量 $(1,2,-1)\parallel(2,4,-2)$，且常数项不成同一比例，所以两平面平行。`,
    caution: '法向量平行只能说明两平面平行或重合，还要看常数项；垂直只能靠法向量点积为零来判断。',
    keywords: ['平面方程', '法向量', '平行', '垂直'], difficulty: 2
  },
  {
    subject: 'math', chapter: '空间解析几何与向量代数', category: '向量代数与空间解析几何',
    title: '直线与平面：方向向量与法向量定关系',
    content: String.raw`直线方向向量 $\vec s=(m,n,p)$，平面法向量 $\vec n=(A,B,C)$。直线与平面平行 $\Leftrightarrow \vec s\cdot\vec n=0$（且直线上一点不在平面内）；直线与平面垂直 $\Leftrightarrow \vec s\parallel\vec n$。`,
    mnemonic: '线面平行＝方向垂直法向量；线面垂直＝方向平行法向量。',
    example: String.raw`直线 $\dfrac{x-1}{1}=\dfrac{y+1}{2}=\dfrac{z}{-1}$ 的方向向量 $\vec s=(1,2,-1)$，平面 $x+2y-z+3=0$ 的法向量 $\vec n=(1,2,-1)$，$\vec s\parallel\vec n$，所以直线垂直于平面。`,
    caution: String.raw`$\vec s\cdot\vec n=0$ 只保证方向与平面平行，必须再确认直线上一点不在平面内，否则直线在平面内。`,
    keywords: ['直线与平面', '方向向量', '法向量', '位置关系'], difficulty: 2
  },
  {
    subject: 'math', chapter: '空间解析几何与向量代数', category: '向量代数与空间解析几何',
    title: '两直线位置关系：先比方向向量，再看点',
    content: String.raw`两直线方向向量 $\vec s_1,\vec s_2$：$\vec s_1\parallel\vec s_2$ 时两直线平行或重合；$\vec s_1\cdot\vec s_2=0$ 时两直线垂直。既不平行也不垂直时，还要结合点的坐标判断是相交还是异面。`,
    mnemonic: '先比方向：平行比比例，垂直点积零；重合相交再找点。',
    example: String.raw`$\vec s_1=(1,1,0)$、$\vec s_2=(0,0,1)$：点积为 $0$，两直线互相垂直。`,
    caution: '方向向量不平行不代表一定相交，可能异面；方向向量平行时还要看两直线是否重合。',
    keywords: ['空间直线', '方向向量', '平行', '垂直', '异面'], difficulty: 2
  },

  // ───────────── 数学：多元函数微积分（4）─────────────
  {
    subject: 'math', chapter: '多元函数微积分', category: '多元函数微积分学',
    title: '二元函数定义域：把每个限制条件取交集',
    content: String.raw`求 $z=f(x,y)$ 的定义域：分母不为 $0$；偶次根式内 $\ge0$；对数真数 $>0$；反正弦、反余弦的自变量在 $[-1,1]$ 内。把每个条件写出来，最后取公共部分（交集）。`,
    mnemonic: '分母非零根号非负，对数真数正，反三角夹在负一到一。',
    example: String.raw`$z=\sqrt{1-x^2-y^2}+\ln x$：$\sqrt{1-x^2-y^2}$ 要求 $x^2+y^2\le1$，$\ln x$ 要求 $x>0$，公共部分为 $\{(x,y)\mid x^2+y^2\le1,\ x>0\}$。`,
    caution: '定义域是平面上的区域，最后要把多个条件取交集；只写其中一个不等式会漏掉限制。',
    keywords: ['二元函数', '定义域', '不等式组', '交集'], difficulty: 1
  },
  {
    subject: 'math', chapter: '多元函数微积分', category: '多元函数微积分学',
    title: '二元极限不存在：沿两条路径得不同值',
    content: String.raw`若点 $(x,y)$ 沿不同路径趋近 $(x_0,y_0)$ 时，$f(x,y)$ 趋于不同的值，则二重极限不存在。常取直线 $y=kx$ 或 $y=kx^2$ 等路径比较：两条路径结果不同，就可以判定极限不存在。`,
    mnemonic: '不同路径，不同结果，极限不存在。',
    example: String.raw`$\lim\limits_{(x,y)\to(0,0)}\dfrac{xy}{x^2+y^2}$：沿 $y=kx$ 得 $\dfrac{k}{1+k^2}$，随 $k$ 改变而改变，所以极限不存在。`,
    caution: '沿一条路径得到值不能证明极限存在；两条路径结果相同也不能证明存在。要证明存在，需要夹逼或极坐标统一估计。',
    keywords: ['二元函数', '二重极限', '路径', '不存在'], difficulty: 2
  },
  {
    subject: 'math', chapter: '多元函数微积分', category: '多元函数微积分学',
    title: '二元函数连续：极限值等于函数值',
    content: String.raw`$z=f(x,y)$ 在点 $(x_0,y_0)$ 连续，须同时满足：该点有定义、二重极限存在、$\lim\limits_{(x,y)\to(x_0,y_0)}f(x,y)=f(x_0,y_0)$。初等函数在其定义域内是连续的。`,
    mnemonic: '有定义、极限存在、极限等于函数值——三条都齐才连续。',
    example: String.raw`$f(x,y)=\dfrac{xy}{x^2+y^2}$（$(x,y)\ne(0,0)$）在原点处无论怎样规定函数值都不连续，因为极限不存在。`,
    caution: '偏导数存在不能推出连续；不能像一元函数那样直接把点代入就认为极限存在。',
    keywords: ['二元函数', '连续', '极限', '初等函数'], difficulty: 2
  },
  {
    subject: 'math', chapter: '多元函数微积分', category: '多元函数微积分学',
    title: '二重积分的三条常用性质：可加、比较、估值',
    content: String.raw`若 $D=D_1\cup D_2$（只在边界相交），则 $\iint_D f\,d\sigma=\iint_{D_1}f\,d\sigma+\iint_{D_2}f\,d\sigma$；在 $D$ 上若 $f\le g$，则 $\iint_D f\,d\sigma\le\iint_D g\,d\sigma$；若在 $D$ 上 $m\le f\le M$、$D$ 的面积是 $S$，则 $mS\le\iint_D f\,d\sigma\le MS$。`,
    mnemonic: '区域可加分开算，函数大小比大小，面积乘最值夹中间。',
    example: String.raw`在 $D:x^2+y^2\le1$ 上 $0\le x^2+y^2\le1$，且 $D$ 的面积 $S=\pi$，所以 $0\le\iint_D(x^2+y^2)\,d\sigma\le\pi$。`,
    caution: '比较性质要求在同一区域上；估值定理中的 m、M 是函数在 D 上的最小值、最大值，不是边界上随便取的点值。',
    keywords: ['二重积分', '性质', '区域可加', '比较', '估值'], difficulty: 2
  },

  // ───────────── 数学：无穷级数（4）─────────────
  {
    subject: 'math', chapter: '无穷级数', category: '无穷级数',
    title: '调和级数：通项趋于 0 却发散',
    content: String.raw`调和级数 $\sum\limits_{n=1}^{\infty}\dfrac1n$ 发散。它是 $p$ 级数中 $p=1$ 的情形；虽然通项 $\dfrac1n\to0$，但通项趋于 0 只是收敛的必要条件，不是充分条件。`,
    mnemonic: '通项归零不算数，调和级数照样散。',
    example: String.raw`判断 $\sum\limits_{n=1}^{\infty}\dfrac{1}{n+1}$ 的敛散性：它比调和级数只少首项 $1$，所以也发散。`,
    caution: String.raw`不能写“因为 $1/n\to0$，所以收敛”；比较判别时要记住调和级数是发散的基准。`,
    keywords: ['调和级数', 'p 级数', '发散', '必要条件'], difficulty: 1
  },
  {
    subject: 'math', chapter: '无穷级数', category: '无穷级数',
    title: '幂级数和函数：先逐项求导或逐项积分凑已知展开',
    content: String.raw`在收敛区间内幂级数可以逐项求导、逐项积分。通项系数含 $n$ 或 $n(n-1)$ 时，先求和再逐项积分；系数是 $\frac1n$ 或缺少 $n$ 时，先逐项求导再积分还原。还原时注意从哪一项开始、要不要补常数项，并写清收敛域。`,
    mnemonic: '系数有 n 先求和再积分；系数缺 n 先求导再积分还原。',
    example: String.raw`$\sum\limits_{n=0}^{\infty}\dfrac{x^n}{n+1}=\dfrac1x\sum\limits_{n=1}^{\infty}\dfrac{x^n}{n}=-\dfrac{\ln(1-x)}{x}$，$x\in[-1,1)$ 且 $x\ne0$；$x=0$ 时级数和为 $1$。`,
    caution: '逐项求导、逐项积分只保证在收敛区间内有效；积分还原会多出常数项，可用代入特殊值确定；端点收敛性要单独讨论。',
    keywords: ['幂级数', '和函数', '逐项求导', '逐项积分'], difficulty: 3
  },
  {
    subject: 'math', chapter: '无穷级数', category: '无穷级数',
    title: '常用麦克劳林级数：五条必背',
    content: String.raw`$e^x=\sum\limits_{n=0}^{\infty}\dfrac{x^n}{n!}$（$x\in\mathbb R$）；$\sin x=\sum\limits_{n=0}^{\infty}\dfrac{(-1)^nx^{2n+1}}{(2n+1)!}$；$\cos x=\sum\limits_{n=0}^{\infty}\dfrac{(-1)^nx^{2n}}{(2n)!}$；$\ln(1+x)=\sum\limits_{n=1}^{\infty}\dfrac{(-1)^{n-1}x^n}{n}$（$-1<x\le1$）；$\dfrac1{1-x}=\sum\limits_{n=0}^{\infty}x^n$（$|x|<1$）。`,
    mnemonic: '指数阶乘不跳号；正余弦奇偶跳；对数交错；几何公比就是 x。',
    example: String.raw`求 $\lim\limits_{x\to0}\dfrac{\cos x-1}{x^2}$：由 $\cos x=1-\dfrac{x^2}{2!}+o(x^2)$，原式 $=\lim\limits_{x\to0}\dfrac{-x^2/2}{x^2}=-\dfrac12$。`,
    caution: String.raw`$\ln(1+x)$ 的展开只在 $-1<x\le1$ 成立；$\sin x$、$\cos x$ 的阶乘分母别写错；用于求极限时要带余项 $o(x^n)$。`,
    keywords: ['麦克劳林级数', 'e^x', 'sin x', 'cos x', 'ln(1+x)', '1/(1-x)'], difficulty: 2
  },
  {
    subject: 'math', chapter: '无穷级数', category: '无穷级数',
    title: '缺项幂级数：对整体通项做比值，不直接套 aₙ',
    content: String.raw`形如 $\sum a_nx^{2n}$、$\sum a_nx^{2n+1}$ 的缺项幂级数，把整个 $a_nx^{kn}$ 看作通项 $u_n$，用 $\lim\left|\dfrac{u_{n+1}}{u_n}\right|<1$ 求 $x$ 的范围，再单独检查端点。`,
    mnemonic: '缺项不套公式，整体通项做比值；端点代回原级数判。',
    example: String.raw`$\sum\limits_{n=1}^{\infty}\dfrac{x^{2n}}{n}$：$\left|\dfrac{u_{n+1}}{u_n}\right|=\dfrac{n}{n+1}x^2\to x^2$，得 $|x|<1$；$x=\pm1$ 时 $\sum\frac1n$ 发散，故收敛域为 $(-1,1)$。`,
    caution: '只出现偶数次幂时不是标准 $\\sum a_nx^n$ 形式，直接套 $R=1/\\lim|a_{n+1}/a_n|$ 会出错；端点必须回代原级数。',
    keywords: ['幂级数', '缺项', '收敛半径', '比值判别法'], difficulty: 3
  },

  // ───────────── 数学：常微分方程（3）─────────────
  {
    subject: 'math', chapter: '常微分方程', category: '常微分方程',
    title: '齐次微分方程：令 u=y/x 化为可分离变量',
    content: String.raw`若 $y'=f\left(\dfrac yx\right)$，令 $u=\dfrac yx$，则 $y=ux$、$y'=u+xu'$，方程化为 $u+xu'=f(u)$，即 $\dfrac{du}{f(u)-u}=\dfrac{dx}{x}$，积分后把 $u$ 换回 $\dfrac yx$。`,
    mnemonic: '见到 y/x，设 u=y/x；y′=u+xu′；化成可分离再回代。',
    example: String.raw`$y'=\dfrac yx+1$：令 $u=y/x$，得 $u+xu'=u+1$，即 $\dfrac{du}{dx}=\dfrac1x$，$u=\ln|x|+C$，故 $y=x(\ln|x|+C)$。`,
    caution: '分离变量时除以 $f(u)-u$，要先检查 $f(u)-u=0$ 是否给出漏掉的常解；最后记得把 u 换回 y/x。',
    keywords: ['齐次微分方程', '换元', '可分离变量', 'y/x'], difficulty: 3
  },
  {
    subject: 'math', chapter: '常微分方程', category: '常微分方程',
    title: '微分方程应用题：设变量→列关系→解方程→代初值',
    content: '应用题先设出未知函数（如 y(t)），把“变化率等于什么”翻译成微分方程，再根据题设找出初始条件；求通解后代入初始条件确定常数，最后回到实际背景说明单位与取值范围。',
    mnemonic: '设函数、列方程、找初值、解出来、回背景。',
    example: '某细菌数量 y 的增长率与当前数量成正比：y′=ky，初值 y(0)=100，解得 y=100e^(kt)；若每小时翻倍，则 e^k=2，y=100·2^t。',
    caution: '“增长率为常数”与“增长率与当前量成正比”是两种不同模型；初始条件不用会留下任意常数，最后答案要符合实际范围。',
    keywords: ['微分方程应用', '建模', '初始条件', '增长率'], difficulty: 3
  },
  {
    subject: 'math', chapter: '常微分方程', category: '常微分方程',
    title: '解完微分方程：代回原方程核对通解与特解',
    content: String.raw`求出解后代回原方程验证两边恒等。含 $n$ 个任意常数的解称为 $n$ 阶方程的通解，由初始条件确定常数后得到特解；还要检查是否在分离变量、两边相除时漏掉了常解。`,
    mnemonic: '一阶一个 C，二阶两个 C；代回原式验一验，条件用完才是特解。',
    example: String.raw`验证 $y=Ce^{2x}$ 是 $y'-2y=0$ 的解：$y'=2Ce^{2x}=2y$；若 $y(0)=3$，则 $C=3$，特解为 $y=3e^{2x}$。`,
    caution: '通解中任意常数的个数要与方程的阶数一致；只满足初始条件但代回不恒等，说明解错了。',
    keywords: ['通解', '特解', '初始条件', '检验'], difficulty: 2
  },

  // ───────────── 英语：阅读理解（6）─────────────
  {
    subject: 'english', chapter: '阅读理解', category: '阅读理解',
    title: '细节理解题：定位关键词，再回原文比对',
    content: '细节题先读题干，圈出人名、地名、数字、时间等定位词；回到原文找到所在句及前后一句，再逐项比对选项与原文，警惕偷换对象、扩大范围和无中生有。',
    mnemonic: '题干圈词，原文定位，选项逐句比。',
    example: "题干问 When does the library close on Thursdays? 时，回原文找 Thursdays 所在句，答案必须与同一日期的开放时间一致，不能用其他日期的信息代替。",
    caution: '选项里出现原文没提到的绝对词（always、never）要警惕；同一个词在原文多次出现时，用题干其他限定信息定位。',
    keywords: ['细节理解题', '定位', '阅读理解'], difficulty: 2
  },
  {
    subject: 'english', chapter: '阅读理解', category: '阅读理解',
    title: '主旨大意题：抓首尾段与高频复现词',
    content: '主旨题优先看首段、尾段和各段首句，找反复出现的主题词；正确选项应覆盖全文主旨，范围不能过大或过小，也不能只概括某一段的细节。',
    mnemonic: '首尾段 + 段首句，高频主题词就是主旨。',
    example: "全文反复谈 library 借阅与开放时间的变化，问 What is the passage mainly about? 时应选能概括全文的选项，而不是只涉及一处开放时间的细节项。",
    caution: '以偏概全（只概括一段）和过度推断（加入作者没说的态度）是常见干扰；标题题还要简洁、有吸引力而不过度。',
    keywords: ['主旨大意题', 'main idea', '阅读理解'], difficulty: 2
  },
  {
    subject: 'english', chapter: '阅读理解', category: '阅读理解',
    title: '词义猜测题：先看上下文线索，再代入验证',
    content: '先判断画线词在句中的成分与情感色彩，再看同义复现、解释说明、转折（but、however）或因果（because、so）等线索推断词义；最后把选项放回原句读一遍。',
    mnemonic: '看前后句，找并列与转折；选项放回去，逻辑读得通。',
    example: "原文 He lacked confidence and dared not speak in class. 中 lacked 与 dared not speak 呼应，可推出与“缺乏”相近。",
    caution: '不要只凭词形或熟义猜；熟词生义要看上下文；指代题要找的是前文名词，而不是句中其他代词。',
    keywords: ['词义猜测题', 'context', '上下文', '阅读理解'], difficulty: 2
  },
  {
    subject: 'english', chapter: '阅读理解', category: '阅读理解',
    title: '推理判断题：原文有据，只走一步',
    content: '推理题先回原文找支持句，再作最小幅度的逻辑推断；正确选项必须能在原文找到依据。含 infer、suggest、imply、probably 的题目依然要忠于原文。',
    mnemonic: '有依据才推，推一步就停；原文没说，千万别编。',
    example: "原文 The notice asks visitors to use the main entrance after 5 p.m. 可推出 5 点后走主入口，但不能推出“所有入口 5 点后都关闭”。",
    caution: '照抄原文的选项有时不是推理题答案；但加入常识、扩大范围或绝对化的选项通常错误。',
    keywords: ['推理判断题', 'infer', 'imply', '阅读理解'], difficulty: 3
  },
  {
    subject: 'english', chapter: '阅读理解', category: '阅读理解',
    title: '作者态度题：抓评价词、转折词与首尾句',
    content: '作者的态度常藏在评价性形容词、副词和转折词之后，如 unfortunately、valuable、however、yet；只陈述事实的说明文可能没有明显态度，要回到末段总结。',
    mnemonic: '转折之后见态度，评价词上定褒贬。',
    example: "原文 The plan sounds attractive, yet its cost is worrying. 中的 yet 表明作者对成本持担忧态度，而不是完全赞成。",
    caution: '作者态度不等于文中某个人物的态度；若选项出现 indifferent、biased 等过强或侮辱性的词，要特别核对原文依据。',
    keywords: ['作者态度题', 'attitude', '转折词', '阅读理解'], difficulty: 3
  },
  {
    subject: 'english', chapter: '阅读理解', category: '阅读理解',
    title: '指代题：向前找与它一致的先行词',
    content: '遇到 it、they、this、that、these、those 等指代题，回到前文找单复数、人称、语义都一致的名词或句子；this、that 也可以指代前面整句或整件事。',
    mnemonic: '代词往前看，单复数一致，语义能替换。',
    example: "The new library opens earlier than before. This has made young readers happy. 中 This 指前一句“图书馆提前开放”这件事。",
    caution: '不要把最近的词一律当作先行词；先看单复数，再代回原句检查逻辑是否通顺。',
    keywords: ['指代题', 'reference', '代词', '阅读理解'], difficulty: 2
  },

  // ───────────── 计算机：计算思维（7）─────────────
  {
    subject: 'computer', chapter: '计算思维', category: '二分查找',
    title: '二分查找：先有序，再折半',
    content: '二分查找只适用于按关键字有序的顺序表。每次与中间元素比较，把查找范围缩小一半；含 n 个元素的最坏比较次数约为 ⌈log₂(n+1)⌉，n=1000 时约 10 次。',
    mnemonic: '有序才能二分，每次砍一半，log₂ n 次找完。',
    example: '在 1000 个升序元素中查找：范围 1000→500→250→…→1，最多约 10 次比较，时间复杂度 O(log n)。',
    caution: '无序数组要先排序才能二分；折半查找基于顺序存储（数组），链表不能随机访问中间元素。',
    keywords: ['二分查找', '有序表', '比较次数', '计算思维'], difficulty: 2
  },
  {
    subject: 'computer', chapter: '计算思维', category: '算法与复杂度',
    title: '时间复杂度：数循环层次与实际执行次数',
    content: '读程序算时间复杂度：先看循环执行次数随 n 如何增长。单层循环 i=1..n 是 O(n)；两层独立嵌套各 n 次是 O(n²)；每轮把规模减半是 O(log n)；多项式求和时只保留最高阶，去掉常数系数。',
    mnemonic: '单层 n、双层 n²、折半 log n；常数系数都丢掉，只留最高阶。',
    example: 'for i in range(n): for j in range(n): s+=1 共执行 n×n 次，时间复杂度为 O(n²)。',
    caution: '不要只看循环层数：内层次数依赖外层变量时要实际求和；O(1) 表示与 n 无关，不是“只执行一次”。',
    keywords: ['时间复杂度', '循环', '大O', '计算思维'], difficulty: 2
  },
  {
    subject: 'computer', chapter: '计算思维', category: '线性结构',
    title: '栈与队列：后进先出与先进先出',
    content: '栈只在栈顶插入、删除，后进先出（LIFO）；队列在队尾插入、在队头删除，先进先出（FIFO）。出栈序列必须满足“后进先出”，出队序列与入队顺序一致。',
    mnemonic: '栈：后来先走；队：先来先走。',
    example: '依次入栈 1、2、3 后，出栈序列可以是 3,2,1 或 2,3,1，但不可能是 3,1,2——3 出栈后栈顶是 2。',
    caution: '栈和队列都是操作受限的线性表；注意题目问的是出栈序列还是出队序列，队列的出队顺序是固定的。',
    keywords: ['栈', '队列', 'LIFO', 'FIFO', '计算思维'], difficulty: 1
  },
  {
    subject: 'computer', chapter: '计算思维', category: '排序与查找',
    title: '三种排序：先数趟数和比较次数',
    content: '冒泡排序：相邻元素比较、逆序交换，每趟把最值送到一端，n 个元素最多 n−1 趟；选择排序：每趟从未排序区选出最值放到已排序区末尾，共 n−1 趟；插入排序：把每个元素插入前面的有序区，基本有序时接近 O(n)。三种排序通常都是 O(n²)。',
    mnemonic: '冒泡相邻换，选择找最值，插入挤有序；都是 n² 级，最好看是否基本有序。',
    example: '对 n=5 的数组做冒泡排序，最多需要 4 趟；各趟比较次数最多依次为 4、3、2、1。',
    caution: '冒泡可在某趟无交换时提前结束；选择排序的比较次数与初始顺序无关（恒为 n(n−1)/2），交换次数才与初始顺序有关。',
    keywords: ['冒泡排序', '选择排序', '插入排序', '排序趟数'], difficulty: 2
  },
  {
    subject: 'computer', chapter: '计算思维', category: '递归与算法',
    title: '递归：先写基准情形，再追踪每层返回',
    content: '阅读递归程序：先找终止条件（基准情形），再写出递推关系并逐层展开；递归调用次数等于每层分支数之和，返回时自底向上代入。',
    mnemonic: '先找出口，再写关系；逐层展开，往回代入。',
    example: 'def f(n): return 1 if n==1 else n*f(n-1)。f(4)=4×3×2×1=24，递归深度为 4。',
    caution: '缺少基准情形会无限递归；递归深度太大可能栈溢出；不是所有递归都要改循环，但循环通常更省内存。',
    keywords: ['递归', '基准情形', '递推', '计算思维'], difficulty: 2
  },
  {
    subject: 'computer', chapter: '计算思维', category: '程序阅读',
    title: '程序阅读题：用表格逐行跟踪变量',
    content: '先看程序的输入和初值，再逐行执行，把每轮循环结束时变量的值记在纸上或表格中；循环题重点找循环变量、终止条件和累加规律。',
    mnemonic: '初值先写，逐行跟踪；循环变量决定停，累加变量看规律。',
    example: 's=0; for i in range(1,5): s+=i → i 依次为 1,2,3,4，s 依次变为 1,3,6,10，输出 10。',
    caution: 'range(a,b) 不含 b；注意 i+=1 的位置会影响循环次数；取余、整除、比较运算要按语言的优先级计算。',
    keywords: ['程序阅读', '变量跟踪', '循环', '计算思维'], difficulty: 2
  },
  {
    subject: 'computer', chapter: '计算思维', category: '算法基础',
    title: '算法的五大特征：有穷、确定、可行、输入、输出',
    content: '算法具有五个特征：有穷性（有限步结束）、确定性（每一步含义明确无二义）、可行性（每一步都能用基本运算实现）、输入（可以有零个或多个）、输出（至少有一个）。',
    mnemonic: '有穷确定可行，零或多入，至少一出。',
    example: '“一直执行到结果满意为止”没有明确的终止条件，不满足有穷性，不是算法。',
    caution: '程序不等于算法：程序可以有无限循环，但算法必须在有限步后结束；可行性指每一步都能实际执行。',
    keywords: ['算法特征', '有穷性', '确定性', '计算思维'], difficulty: 1
  },

  // ───────────── 语文：现代文阅读（7）─────────────
  {
    subject: 'chinese', chapter: '现代文阅读', category: '表现手法',
    title: '表现手法：衬托与对比怎么分',
    content: '衬托是“以宾衬主”：用次要事物突出主要事物，分正衬、反衬；对比是“两相对照”：把两种对立事物或同一事物的两面放在一起比较。阅读题先看作者想突出哪一个，再看两者有没有主次。',
    mnemonic: '有主有次是衬托，地位并列比不同是对比。',
    example: '“月光静静地铺在小院里。墙上的树影随风轻晃，反而把小院衬得更加幽静。”以树影的动反衬小院的静，是反衬。',
    caution: '不要一看到并列就把对比和衬托混为一谈；要先判断有没有主次之分，再判断是对立比较还是以次衬主。',
    keywords: ['表现手法', '衬托', '对比', '反衬', '现代文阅读'], difficulty: 2
  },
  {
    subject: 'chinese', chapter: '现代文阅读', category: '修辞赏析',
    title: '修辞赏析题：手法 + 对象 + 效果 + 情感',
    content: '赏析句子的修辞：先点名修辞手法，再写“把什么比作什么／赋予什么人的动作／强调了什么”，最后写表达效果和作者情感。常见模板：比喻——形象生动地写出了……；拟人——赋予事物人的情态，写出……。',
    mnemonic: '点手法、找对象、说效果、落到情。',
    example: '“月光静静地铺在小院里”——“铺”字把月光当作可以铺展的东西来写，生动写出月光均匀洒满小院，营造宁静柔和的氛围。',
    caution: '只写“生动形象”而不结合具体内容会丢分；有多个修辞时要逐个说明；不要把表达方式与修辞手法混在一起答。',
    keywords: ['修辞赏析', '比喻', '拟人', '现代文阅读'], difficulty: 2
  },
  {
    subject: 'chinese', chapter: '现代文阅读', category: '结构作用',
    title: '段落作用题：内容上写了什么，结构上起什么作用',
    content: '开头段：点题、引出话题、奠定感情基调、设置悬念；中间段：承上启下、照应前文、补充说明、推动情节；结尾段：总结全文、点明中心、升华主题、首尾呼应。答题先概括段落内容，再写结构作用。',
    mnemonic: '开头点题引悬念，中间承上又启下，结尾点题升华呼应。',
    example: '文章结尾再次写到旧书店的灯光，既照应开头，也以意象收束，含蓄表达对旧书店的留恋。',
    caution: '要结合段落内容和位置具体分析，不能只背套话；按“内容 + 结构”两点作答更容易踩全得分点。',
    keywords: ['段落作用', '结构作用', '开头结尾', '现代文阅读'], difficulty: 2
  },
  {
    subject: 'chinese', chapter: '现代文阅读', category: '句子含义',
    title: '句子含义题：表层意思 + 深层含义 + 情感',
    content: '先解释句中关键词的字面义，再结合上下文写出比喻义、象征义，最后点出作者情感或主旨。常见答题句式：“表面上写了……，实际上指……，表达了……。”',
    mnemonic: '先翻字面，再挖深层，最后点情。',
    example: '“原来我怀念的不是旧伞，而是有人肯为一根线等过一夜的耐心。”表层写修伞，深层写怀念肯为他人付出耐心的温情，表达对那份关怀的怀念。',
    caution: '不能只复述句子；要抓“不是……而是……”这类转折对比；深层含义要从全文主旨和人物情感出发。',
    keywords: ['句子含义', '表层深层', '句子赏析', '现代文阅读'], difficulty: 3
  },
  {
    subject: 'chinese', chapter: '现代文阅读', category: '人物形象',
    title: '人物形象分析：身份 + 事件 + 描写方法 + 性格',
    content: '先概括人物的身份或处境，再结合文中具体事件（做什么、说什么、怎么想），从外貌、动作、语言、神态、心理描写中提炼性格特征，分点作答：“性格特点 + 文中依据”。',
    mnemonic: '身份先交代，事情举出来，描写跟着走，性格分点答。',
    example: '文中父亲每次都把旧伞修好，还肯为一根线等上一夜，体现他耐心、细致、节俭的形象。',
    caution: '要有文本依据，不能只贴性格标签；人物性格可能有多面性，要分点概括；次要人物要注意其衬托作用。',
    keywords: ['人物形象', '描写方法', '现代文阅读'], difficulty: 3
  },
  {
    subject: 'chinese', chapter: '现代文阅读', category: '标题作用',
    title: '标题的作用：线索、主题、人物、悬念、双关',
    content: '标题常见作用：①作为全文线索，贯穿情节；②点明主旨或点出写作对象；③概括主要人物或事件；④设置悬念，吸引读者；⑤有比喻、象征或双关意味。答题从“内容、结构、手法”三方面切入。',
    mnemonic: '线索、主旨、人物、悬念、双关，五点轮流查。',
    example: '《旧伞》既作为线索串联全文，也以旧伞象征肯为他人等待的耐心，点明主题。',
    caution: '要结合文章内容和文体作答，不是所有标题都答“设置悬念”；标题若有比喻、双关也要点明。',
    keywords: ['标题作用', '线索', '主题', '现代文阅读'], difficulty: 2
  },
  {
    subject: 'chinese', chapter: '现代文阅读', category: '信息类文本',
    title: '信息类文本：先读题干，再回材料筛选整合',
    content: '信息类文本选择题先读题干和选项，圈出时间、范围、程度、因果等限定词，再回材料找对应区间逐项比对；主观题按“观点 + 材料依据”分点作答，先提炼再整合，不照抄整段。',
    mnemonic: '题干先读圈限定，回文对比找区间；限定词不放过，观点要有材料撑。',
    example: '材料说“慢读不是拒绝新媒介，而是不被新媒介牵着走”，符合材料的理解必须保留“不是拒绝”与“不被牵着走”两层意思。',
    caution: '不要凭常识或自身经验代替材料；注意绝对化（必然、完全）、强加因果、无中生有等常见设错。',
    keywords: ['信息类文本', '筛选整合', '现代文阅读'], difficulty: 2
  },

  // ───────────── 语文：古诗文鉴赏（9）─────────────
  {
    subject: 'chinese', chapter: '古诗文鉴赏', category: '叙事详略',
    title: '文言叙事文：详略安排为人物和主旨服务',
    content: '史传、叙事散文常详写人物言行，略写战争或背景。判断详略的作用：详写某段是为了突出人物性格或说理主旨；略写是交代背景、铺垫，避免喧宾夺主。',
    mnemonic: '详写看人物主旨，略写是背景铺垫。',
    example: '《烛之武退秦师》详写烛之武的说辞，略写秦晋围郑的战争过程，突出其外交才能和说理艺术。',
    caution: '不要只答“详略得当”，要具体说详写什么、略写什么、各有什么作用。',
    keywords: ['文言叙事', '详略', '文言散文', '古诗文鉴赏'], difficulty: 3
  },
  {
    subject: 'chinese', chapter: '古诗文鉴赏', category: '人物形象',
    title: '文言人物形象：从言行细节与他人的评价概括',
    content: '概括文言文中的人物：①找人物自己的言行和神态；②找他人的评价或对比衬托；③看作者在结尾的评论（如“君子曰”）。用“性格／品质 + 文中依据”作答。',
    mnemonic: '言行看主角，评价看旁人，结尾看作者。',
    example: '《郑伯克段于鄢》中颍考叔“食舍肉”以孝心启发庄公，表现他纯孝、善谏；结尾“君子曰”进一步肯定他的孝。',
    caution: '人物形象要贴着文本分析，不能只背结论；注意作者的态度是赞美还是批判；概括时兼顾正面与反面。',
    keywords: ['人物形象', '文言文', '人物评价', '古诗文鉴赏'], difficulty: 3
  },
  {
    subject: 'chinese', chapter: '古诗文鉴赏', category: '辞令艺术',
    title: '劝说辞令：看对象、利害和语气',
    content: '分析外交辞令或劝谏艺术：先看说话对象（谁对谁说）与目的；再看用什么利害、比喻、典故或对比来说服；最后看语气与策略（委婉含蓄、以退为进、步步推进）。',
    mnemonic: '看对象、明目的、摆利害、选语气。',
    example: '《烛之武退秦师》中烛之武站在秦伯的立场分析“灭郑利晋、留郑利秦”，用利益对比说服秦伯退兵，委婉而有逻辑。',
    caution: '要结合具体语句分析，不要只贴“善于辞令”；辞令风格可能是委婉、从容、以理服人、以情动人等。',
    keywords: ['辞令艺术', '劝说', '文言文', '古诗文鉴赏'], difficulty: 3
  },
  {
    subject: 'chinese', chapter: '古诗文鉴赏', category: '写景手法',
    title: '写景手法：动静、视听、远近、衬托',
    content: '分析写景：看动静结合（以动衬静、化静为动）、视听结合（形声色味）、观察角度与远近高低、白描与工笔、正面描写与侧面烘托、借景抒情。先点手法，再结合句子说写出了什么特点。',
    mnemonic: '动静视听加远近，正面侧面与抒情。',
    example: '《兰亭集序》“此地有崇山峻岭，茂林修竹；又有清流激湍，映带左右”，从远山到近水，动静相衬、视听结合，写出环境的清幽雅致。',
    caution: '修辞手法与表现手法不要混淆；散文写景往往为了抒情或议论，答题要写出景物特点及作者情感。',
    keywords: ['写景手法', '动静结合', '视听结合', '古诗文鉴赏'], difficulty: 3
  },
  {
    subject: 'chinese', chapter: '古诗文鉴赏', category: '意象与情感',
    title: '古诗意象情感：意象 + 修饰词 + 注释',
    content: '把握诗歌情感：圈出诗中意象（月、柳、酒、雁等）及其修饰语，结合题目、作者、注释和关键词（悲、喜、孤、思）判断情感；答题写“情感 + 依据诗句”。',
    mnemonic: '意象定意境，修饰定色调，注释补背景。',
    example: '“枯藤老树昏鸦，小桥流水人家”以枯藤、老树、昏鸦等意象营造萧瑟氛围，表达游子思乡之苦。',
    caution: '同一意象在不同诗中可表达不同情感，不能只背意象寓意；情感可能多种并存，要分点说明。',
    keywords: ['意象', '情感', '意境', '古诗文鉴赏'], difficulty: 2
  },
  {
    subject: 'chinese', chapter: '古诗文鉴赏', category: '炼字',
    title: '炼字题：看含义、看手法、看效果、看情感',
    content: '炼字题按“释义 + 手法 + 效果 + 情感”作答：先解释该字在句中的意思，再点出手法（拟人、比喻、通感、以动衬静等），然后说写出了什么景象或特点，最后点出情感。',
    mnemonic: '一释二法三景象，最后落到情与志。',
    example: '“春风又绿江南岸”的“绿”：名词用作动词，“吹绿”的意思，化静为动，写出春风吹拂下江南生机勃勃的景象，表达诗人的喜悦。',
    caution: '不能只解释字义；若问“哪个字好”，要与别的字比较；注意词类活用和倒装。',
    keywords: ['炼字', '古诗鉴赏', '答题方法', '古诗文鉴赏'], difficulty: 3
  },
  {
    subject: 'chinese', chapter: '古诗文鉴赏', category: '表达技巧',
    title: '诗歌表达技巧：借景抒情、虚实结合、用典、衬托',
    content: '常见表达技巧：借景抒情／融情于景（景物 + 情感）、虚实结合（眼前实景 + 想象或回忆）、用典（引用典故含蓄表达）、衬托／对比／象征、直抒胸臆。答题先指出技巧，再结合诗句说明效果。',
    mnemonic: '景中藏情、虚中见实、典中表意、比中显情。',
    example: '杜甫《望岳》末尾“会当凌绝顶，一览众山小”由望山联想到将来登顶，虚写登顶之景，表达勇于攀登、俯视一切的雄心。',
    caution: '“借景抒情”是抒情方式，“比喻、拟人”是修辞手法，问“手法”时要按题干要求答；技巧要结合具体句子说明。',
    keywords: ['表达技巧', '借景抒情', '虚实结合', '用典'], difficulty: 3
  },
  {
    subject: 'chinese', chapter: '古诗文鉴赏', category: '语言风格',
    title: '诗歌语言风格：看用词、句式与情感基调',
    content: '常见语言风格：清新自然、豪放雄浑、委婉含蓄、沉郁顿挫、平实质朴、风趣幽默。判断时看用词（口语或华丽）、句式（长短、对仗）、意象色调以及情感基调。',
    mnemonic: '用词定朴素或华美，意象定明快或沉郁，情感定豪放或含蓄。',
    example: '“大江东去，浪淘尽，千古风流人物”气势开阔、意象宏大，体现豪放雄浑的风格。',
    caution: '答题要具体：先用两三个风格词概括，再结合诗句举例；不能只贴一个“豪放”而不给依据。',
    keywords: ['语言风格', '豪放', '沉郁', '古诗文鉴赏'], difficulty: 3
  },
  {
    subject: 'chinese', chapter: '古诗文鉴赏', category: '内容理解',
    title: '文言散文理解题：逐项回原文找依据',
    content: '对文言选段“理解不正确的一项”，逐项回到原文核对人物、事件、时间、因果和作者评价；常见的设错有张冠李戴、曲解文意、无中生有、因果倒置。',
    mnemonic: '逐项回原文，对人对事对时间，看因果与评价。',
    example: '《郑伯克段于鄢》结尾“君子曰”表达的是对颍考叔孝行的称赞，若选项说“批评颍考叔”则与原文相反。',
    caution: '选项可能做同义转述，不要只看字面是否与原文一致；特别注意是否把“作者说”与“人物说”搞混。',
    keywords: ['文言文理解', '理解分析题', '文意理解', '古诗文鉴赏'], difficulty: 3
  },

  // ───────────── 数学：等价无穷小扩展（22 条，2026-12-24 补）─────────────
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '常用等价无穷小·一阶速查',
    content: String.raw`当 $u\to0$ 时：$\sin u\sim u$，$\tan u\sim u$，$\arcsin u\sim u$，$\arctan u\sim u$；$e^u-1\sim u$，$a^u-1\sim u\ln a$（$a>0,\ a\ne1$）；$\ln(1+u)\sim u$，$\log_a(1+u)\sim\dfrac{u}{\ln a}$（$a>0,\ a\ne1$）；$(1+u)^\alpha-1\sim\alpha u$（$\alpha\ne0$）。`,
    mnemonic: String.raw`三角反三角都归 u；指数对数幂减 1，系数别丢：指数带 ln a，对数除 ln a，幂带 α。`,
    example: String.raw`$u=3x$ 时，$\sin3x\sim3x$，$e^{3x}-1\sim3x$，$\ln(1-2x)\sim-2x$，$\sqrt{1+4x}-1\sim2x$。`,
    caution: String.raw`必须确认 $u\to0$；等价替换最安全用于乘除因子，和差中先验证主项不会抵消，否则改用泰勒展开或提公因式。`,
    keywords: ['等价无穷小', '一阶', '速查表', 'sin x', 'ln(1+x)', 'e^x-1'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '常用等价无穷小·二阶速查',
    content: String.raw`当 $u\to0$ 时：$1-\cos u\sim\dfrac{u^2}{2}$，$\sec u-1\sim\dfrac{u^2}{2}$；$u-\ln(1+u)\sim\dfrac{u^2}{2}$，$\ln(1+u)-u\sim-\dfrac{u^2}{2}$；$e^u-1-u\sim\dfrac{u^2}{2}$，$a^u-1-u\ln a\sim\dfrac{(\ln a)^2}{2}u^2$；$(1+u)^\alpha-1-\alpha u\sim\dfrac{\alpha(\alpha-1)}{2}u^2$；$\ln\cos u\sim-\dfrac{u^2}{2}$，$1-\cos^\alpha u\sim\dfrac{\alpha u^2}{2}$。`,
    mnemonic: String.raw`二阶看平方：1−cos、sec−1、e^u−1−u 都取 +u²/2；ln(1+u)−u 取 −u²/2。`,
    example: String.raw`$\lim\limits_{u\to0}\dfrac{e^u-1-u}{u^2}=\dfrac12$；$\lim\limits_{u\to0}\dfrac{\ln\cos u}{u^2}=-\dfrac12$。`,
    caution: String.raw`这些是“减掉一次主部后”的等价；不能先把 $e^u-1$ 换成 $u$，再与原式的 $-u$ 相减得 0。`,
    keywords: ['等价无穷小', '二阶', '1-cos x', 'sec x', 'e^x-1-x'], difficulty: 3
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '常用等价无穷小·三阶速查',
    content: String.raw`当 $u\to0$ 时：$u-\sin u\sim\dfrac{u^3}{6}$，$\tan u-u\sim\dfrac{u^3}{3}$，$\arcsin u-u\sim\dfrac{u^3}{6}$，$u-\arctan u\sim\dfrac{u^3}{3}$；$\tan u-\sin u\sim\dfrac{u^3}{2}$，$\arcsin u-\arctan u\sim\dfrac{u^3}{2}$，$\tan u-\arcsin u\sim\dfrac{u^3}{6}$，$\arctan u-\sin u\sim-\dfrac{u^3}{6}$。`,
    mnemonic: String.raw`立方系数记清楚：六分之一、三分之一、二分之一；谁减谁决定正负号。`,
    example: String.raw`$\lim\limits_{u\to0}\dfrac{u-\sin u}{u^3}=\dfrac16$，$\lim\limits_{u\to0}\dfrac{\tan u-\sin u}{u^3}=\dfrac12$。`,
    caution: String.raw`低阶项会互相抵消，不能把 $\tan u$、$\sin u$ 都换成 $u$ 后得到 0；必须用三阶差。`,
    keywords: ['等价无穷小', '三阶', 'tan x - sin x', 'x - sin x'], difficulty: 3
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: 'arcsin x−x 与 x−arctan x 的三阶差',
    content: String.raw`当 $x\to0$ 时，$\arcsin x-x\sim\dfrac{x^3}{6}$；$x-\arctan x\sim\dfrac{x^3}{3}$。`,
    mnemonic: String.raw`反正弦减 x：六分之立方；x 减反正切：三分之立方。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{\arcsin x-x}{x^3}=\dfrac16$；$\lim\limits_{x\to0}\dfrac{x-\arctan x}{x^3}=\dfrac13$。`,
    caution: String.raw`注意减的顺序：$\arcsin x-x$ 为正，$x-\arcsin x$ 为负；$x-\arctan x$ 为正。`,
    keywords: ['arcsin x-x', 'x-arctan x', '三阶', '等价无穷小'], difficulty: 3
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: 'e^x−1−x 与 ln(1+x)−x 的二阶差',
    content: String.raw`当 $x\to0$ 时，$e^x-1-x\sim\dfrac{x^2}{2}$；$\ln(1+x)-x\sim-\dfrac{x^2}{2}$。`,
    mnemonic: String.raw`指数减一减 x 是正半边，对数减 x 是负半边。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{e^x-1-x}{x^2}=\dfrac12$；$\lim\limits_{x\to0}\dfrac{\ln(1+x)-x}{x^2}=-\dfrac12$。`,
    caution: String.raw`不能先把 $e^x-1$ 换成 $x$ 再与原式 $-x$ 抵消得 0；要保留二阶主部。`,
    keywords: ['e^x-1-x', 'ln(1+x)-x', '二阶'], difficulty: 3
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '(1+x)^α 的二阶余项',
    content: String.raw`当 $x\to0$ 时，$(1+x)^\alpha-1-\alpha x\sim\dfrac{\alpha(\alpha-1)}{2}x^2$。特别地 $\sqrt{1+x}=1+\dfrac{x}{2}-\dfrac{x^2}{8}+o(x^2)$。`,
    mnemonic: String.raw`一阶 α，二阶 α(α−1)/2；α=1/2 时二阶是 −1/8。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{\sqrt{1+x}-1-\frac{x}{2}}{x^2}=-\dfrac18$。`,
    caution: String.raw`$\alpha$ 为常数；当 $\alpha=1$ 时二阶系数为 0，此时要往更高阶看，不能套二阶等价。`,
    keywords: ['二项式', '(1+x)^α', '二阶'], difficulty: 3
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: 'sec x−1 与 1−cos^α x 的二阶等价',
    content: String.raw`当 $x\to0$ 时，$\sec x-1\sim\dfrac{x^2}{2}$；对常数 $\alpha$，$1-\cos^\alpha x\sim\dfrac{\alpha x^2}{2}$。`,
    mnemonic: String.raw`正割减一取半方；余弦幂减一乘 α。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{\sec x-1}{x^2}=\dfrac12$；$\alpha=2$ 时 $1-\cos^2x=\sin^2x\sim x^2$。`,
    caution: String.raw`$\sec x=\dfrac1{\cos x}$，不是 $\cos x$；$\cos^\alpha x$ 中 α 不能漏。`,
    keywords: ['sec x-1', 'cos^α x', '二阶'], difficulty: 3
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: 'ln cos x 与 ln(1+x+x²) 的主部',
    content: String.raw`当 $x\to0$ 时，$\ln\cos x\sim-\dfrac{x^2}{2}$；$\ln(1+x+x^2)\sim x$。`,
    mnemonic: String.raw`对数里先看真数减 1 的最低阶：cos x−1 是二次，x+x² 是一次。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{\ln\cos x}{x^2}=-\dfrac12$；$\lim\limits_{x\to0}\dfrac{\ln(1+x+x^2)}{x}=1$。`,
    caution: String.raw`$\ln(1+u)\sim u$ 要 $u\to0$；$\ln\cos x=\ln(1+(\cos x-1))$，所以主部是 $\cos x-1\sim-\frac{x^2}{2}$。`,
    keywords: ['ln cos x', 'ln(1+x+x²)', '主部'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: 'a^x−1−x ln a 的二阶余项',
    content: String.raw`当 $x\to0$ 时，$a^x-1-x\ln a\sim\dfrac{(\ln a)^2}{2}x^2$（$a>0,\ a\ne1$）。`,
    mnemonic: String.raw`指数函数减一次项后，二阶系数是 ln a 的平方除以 2。`,
    example: String.raw`$a=2$ 时 $\lim\limits_{x\to0}\dfrac{2^x-1-x\ln2}{x^2}=\dfrac{(\ln2)^2}{2}$。`,
    caution: String.raw`一次项是 $x\ln a$，不是 $x$；平方后恒正，别丢 $\ln a$。`,
    keywords: ['a^x-1', '二阶余项', 'ln a'], difficulty: 3
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '(1+x)^(1/x)−e 的等价',
    content: String.raw`当 $x\to0$ 时，$(1+x)^{1/x}-e\sim-\dfrac e2 x$。`,
    mnemonic: String.raw`先取对数：ln(1+x)/x = 1−x/2+…；再 exp 减 e 得 −e x/2。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{(1+x)^{1/x}-e}{x}=-\dfrac e2$。`,
    caution: String.raw`不能把 $(1+x)^{1/x}$ 直接写成常数 e；作差前先整体取对数并展开到 x 项。`,
    keywords: ['1∞型', '(1+x)^(1/x)', 'e'], difficulty: 4
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: 'tan x−arcsin x 与 arctan x−sin x',
    content: String.raw`当 $x\to0$ 时，$\tan x-\arcsin x\sim\dfrac{x^3}{6}$；$\arctan x-\sin x\sim-\dfrac{x^3}{6}$。`,
    mnemonic: String.raw`正切减反正弦正六分一；反正切减正弦负六分一。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{\tan x-\arcsin x}{x^3}=\dfrac16$。`,
    caution: String.raw`这两组不是 1/2：$\tan x-\sin x$ 与 $\arcsin x-\arctan x$ 才是 $\frac{x^3}{2}$。`,
    keywords: ['tan x-arcsin x', 'arctan x-sin x', '三阶'], difficulty: 4
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '根式：(1+x) 开 n 次方减 1',
    content: String.raw`当 $x\to0$ 时，$\sqrt{1+x}-1\sim\dfrac{x}{2}$，$\sqrt[3]{1+x}-1\sim\dfrac{x}{3}$；一般地 $(1+x)^{1/n}-1\sim\dfrac xn$（$n$ 为正整数）。`,
    mnemonic: String.raw`开 n 次方减 1，取 x 除以 n。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{\sqrt{1+x}-1}{x}=\dfrac12$。`,
    caution: String.raw`根号内必须是 $1+x$；$\sqrt{1+x^2}-1\sim\dfrac{x^2}{2}$，先把 $u=x^2$。`,
    keywords: ['根式', 'n次根', '(1+x)^(1/n)'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '复合嵌套：内层趋零时整体当 u',
    content: String.raw`若 $u(x)\to0$，则 $\sin u\sim u$，$\tan u\sim u$，$\arcsin u\sim u$，$\arctan u\sim u$，$e^u-1\sim u$，$\ln(1+u)\sim u$，$1-\cos u\sim\dfrac{u^2}{2}$。`,
    mnemonic: String.raw`里层趋零整体当 u，外层照换；先换里层，再算外层。`,
    example: String.raw`$x\to0$ 时 $\ln(1+\sin x)\sim\sin x\sim x$；$1-\cos(x^2)\sim\dfrac{x^4}{2}$。`,
    caution: String.raw`要确认内层 $u\to0$（$x\to0$ 时 $\sin x\to0$）；内层不趋 0 时不能套用。`,
    keywords: ['复合', '内层', 'sin x', '嵌套'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '(1+x)^x−1 与 sin x(1−cos x)',
    content: String.raw`当 $x\to0$ 时，$(1+x)^x-1\sim x^2$；$\sin x\,(1-\cos x)\sim\dfrac{x^3}{2}$。`,
    mnemonic: String.raw`$(1+x)^x=e^{x\ln(1+x)}$，指数上 $x\cdot x=x^2$；sin x 乘 1−cos x 取二分一立方。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{(1+x)^x-1}{x^2}=1$。`,
    caution: String.raw`$(1+x)^x$ 的指数是 x，$(1+x)^{1/x}$ 的指数是 1/x，两者展开完全不同。`,
    keywords: ['(1+x)^x', 'sin x(1-cos x)', '等价无穷小'], difficulty: 3
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '乘积型：几个等价因子各自换',
    content: String.raw`若在同一极限过程中各因子都是无穷小，可对每个乘除因子分别用等价无穷小。例：$x\to0$ 时 $\sin x\tan x\sim x^2$；$(1-\cos x)\tan x\sim\dfrac{x^3}{2}$；$x\ln(1+x)\sim x^2$；$(e^x-1)(\sqrt{1+x}-1)\sim\dfrac{x^2}{2}$。`,
    mnemonic: String.raw`乘积拆因子，各自等价换；系数随因子一起乘。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{\sin2x\cdot\ln(1+3x)}{1-\cos x}$：分子 $\sim2x\cdot3x=6x^2$，分母 $\sim\dfrac{x^2}{2}$，极限为 $12$。`,
    caution: String.raw`只在乘除结构中逐因子换；和差项不能直接逐项换（先验证主项不抵消）。`,
    keywords: ['乘积', '等价替换', '因子'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: 'x→+∞ 时的等价小量：令 t=1/x',
    content: String.raw`当 $x\to+\infty$ 时令 $t=\dfrac1x\to0$ 套用等价表：$\sin\dfrac1x\sim\dfrac1x$，$\ln(1+\dfrac1x)\sim\dfrac1x$，$e^{1/x}-1\sim\dfrac1x$；又 $\sqrt{x^2+1}-x=\dfrac1{\sqrt{x^2+1}+x}\sim\dfrac1{2x}$，$(1+\dfrac1x)^x-e\sim-\dfrac{e}{2x}$。`,
    mnemonic: String.raw`x 趋于正无穷先设 t=1/x；根式差先有理化，指数型先取对数。`,
    example: String.raw`$\lim\limits_{x\to+\infty} x\left(\sqrt{x^2+1}-x\right)=\lim\limits_{x\to+\infty}\dfrac{x}{\sqrt{x^2+1}+x}=\dfrac12$。`,
    caution: String.raw`这是对 $t\to0$ 等价表的换元，不是把 $\sin x$ 在 $x\to\infty$ 时换掉；根式差要写对 $x\to+\infty$ 的方向。`,
    keywords: ['x→∞', '倒代换', '根式有理化'], difficulty: 3
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '等价替换还是泰勒展开：怎么选',
    content: String.raw`乘除因子优先用等价替换；和差中若最低阶项互相抵消（如 $\tan x-\sin x$、$x-\sin x$、$e^x-1-x$），必须用泰勒/麦克劳林展开到首个不抵消的阶，或先提公因式变形。`,
    mnemonic: String.raw`乘除换等价，和差看主部；抵消就展开，展开同阶再相减。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{\sin x-x}{x^3}$：只换 $\sin x\sim x$ 得 0，错；展开 $\sin x=x-\frac{x^3}{6}+o(x^3)$ 得 $-\frac16$。`,
    caution: String.raw`展开阶数要足够：分子分母最低非零阶一致才能得非零有限值；不要只展开一半。`,
    keywords: ['等价替换', '泰勒', '和差', '抵消'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '带系数与多倍角的等价：别漏 k 和 k²',
    content: String.raw`当 $x\to0$、$k\ne0$ 为常数时：$\sin kx\sim kx$，$\tan kx\sim kx$，$\arcsin kx\sim kx$，$\arctan kx\sim kx$，$e^{kx}-1\sim kx$，$\ln(1+kx)\sim kx$，$a^{kx}-1\sim kx\ln a$，$1-\cos kx\sim\dfrac{k^2x^2}{2}$，$(1+kx)^\alpha-1\sim\alpha kx$。`,
    mnemonic: String.raw`一次项系数照搬；一减余弦出现 k²，二次项系数别忘平方。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{1-\cos3x}{x\sin2x}=\dfrac{9x^2/2}{x\cdot2x}=\dfrac94$。`,
    caution: String.raw`一减余弦是二阶，k 要平方；$\sin kx$ 等一次项只乘 k 不平方。`,
    keywords: ['多倍角', '系数', '1-cos kx'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '四阶余项：cos x 与 sin x 减到二阶/三阶',
    content: String.raw`当 $x\to0$ 时，$\cos x-1+\dfrac{x^2}{2}\sim\dfrac{x^4}{24}$；$\sin x-x+\dfrac{x^3}{6}\sim\dfrac{x^5}{120}$。`,
    mnemonic: String.raw`减掉前两项还不等零：cos 的下一项是正四阶/24，sin 的下一项是五阶/120。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{\cos x-1+\frac{x^2}{2}}{x^4}=\dfrac1{24}$。`,
    caution: String.raw`注意符号：$\cos x=1-\frac{x^2}{2}+\frac{x^4}{24}-\cdots$，所以 $\cos x-1+\frac{x^2}{2}$ 为正。`,
    keywords: ['四阶', 'cos x', 'sin x', '麦克劳林'], difficulty: 4
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '三阶余项：ln(1+x) 与 e^x 减到二阶',
    content: String.raw`当 $x\to0$ 时，$\ln(1+x)-x+\dfrac{x^2}{2}\sim\dfrac{x^3}{3}$；$e^x-1-x-\dfrac{x^2}{2}\sim\dfrac{x^3}{6}$。`,
    mnemonic: String.raw`对数交错减：+x³/3；指数阶乘减：+x³/6。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{\ln(1+x)-x+x^2/2}{x^3}=\dfrac13$。`,
    caution: String.raw`它们的符号都为正；如果展开阶数不够会得到 0。`,
    keywords: ['三阶余项', 'ln(1+x)', 'e^x'], difficulty: 4
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '复合嵌套的高阶例：1−cos(1−cos x)',
    content: String.raw`当 $x\to0$ 时，$1-\cos x\sim\dfrac{x^2}{2}$，所以 $1-\cos(1-\cos x)\sim\dfrac12\left(\dfrac{x^2}{2}\right)^2=\dfrac{x^4}{8}$；$\sin(\sin x)\sim x$。`,
    mnemonic: String.raw`外层 1−cos u 取 u²/2，再把 u=1−cos x≈x²/2 代进去。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{1-\cos(1-\cos x)}{x^4}=\dfrac18$。`,
    caution: String.raw`每层只取主项，阶数相乘（x² 的平方是 x⁴）；别把 1−cos(1−cos x) 当成一阶无穷小。`,
    keywords: ['复合', '1-cos', '高阶', '嵌套'], difficulty: 3
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '根式差：√(1+x)−√(1−x) 与 √(1+x²)−1',
    content: String.raw`当 $x\to0$ 时，$\sqrt{1+x}-\sqrt{1-x}\sim x$；$\sqrt{1+x^2}-1\sim\dfrac{x^2}{2}$。前者也可分子有理化：$\dfrac{2x}{\sqrt{1+x}+\sqrt{1-x}}$。`,
    mnemonic: String.raw`根式差先有理化；根号里是 x² 的就是二阶小量。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{\sqrt{1+x}-\sqrt{1-x}}{x}=1$。`,
    caution: String.raw`$\sqrt{1+x}-\sqrt{1-x}$ 的一次项相减得 $2x$，系数要算；别直接说两个根式都∼1。`,
    keywords: ['根式差', '有理化', 'sqrt(1+x)'], difficulty: 2
  },

  // ───────────── 数学：山东专升本高数一「快速出数」结论（30 条，2026-12-24 补）─────────────
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '1^∞ 型秒算：e 的指数先求极限',
    content: String.raw`若 $u(x)\to1$、$v(x)\to\infty$，则 $\lim u^v=\exp\bigl(\lim v(u-1)\bigr)$（指数极限存在）。常用：$\lim\limits_{x\to0}(1+ax)^{b/x}=e^{ab}$，$\lim\limits_{x\to\infty}(1+a/x)^{bx}=e^{ab}$。`,
    mnemonic: String.raw`底 1 指数无穷：先算 v(u−1) 的极限，结果放 e 的头顶。`,
    example: String.raw`$\lim\limits_{x\to0}(1+3x)^{2/x}=e^6$；$\lim\limits_{x\to\infty}(1+2/x)^{3x}=e^6$。`,
    caution: String.raw`必须底→1且指数→∞；u−1 是真正的底减 1；指数的极限存在才可写成 e 的幂。`,
    keywords: ['1^∞', 'e^{ab}', '重要极限'], difficulty: 3
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '两个重要极限的“方框整体化”',
    content: String.raw`$\square\to0$ 时 $\lim\limits_{\square\to0}\dfrac{\sin\square}{\square}=1$，$\lim(1+\square)^{1/\square}=e$；$\square\to\infty$ 时 $\lim(1+1/\square)^\square=e$。方框可以是 $3x$、$\sin x$、$x^2$ 等整体。`,
    mnemonic: String.raw`方框是整体：趋于0配 sin□/□ 与 (1+□)^{1/□}；趋于∞配 (1+1/□)^□。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{\sin3x}{5x}=\dfrac35$；$\lim\limits_{x\to0}(1+\sin x)^{1/x}=e$。`,
    caution: String.raw`先验证方框趋于 0 还是 ∞；系数不要丢；$(1+\square)^{1/\square}$ 不能写成 $(1+\square)^{\square}$。`,
    keywords: ['重要极限', '方框整体化', 'sin x/x'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: 'n→∞ 开方极限：n^{1/n} 与 max 型',
    content: String.raw`$\lim\limits_{n\to\infty}\sqrt[n]{n}=1$，$\lim\limits_{n\to\infty}\sqrt[n]{a}=1$（$a>0$）；若 $a,b>0$，则 $\lim\limits_{n\to\infty}(a^n+b^n)^{1/n}=\max\{a,b\}$。`,
    mnemonic: String.raw`开 n 次方：n 和正数都归 1；两个同指数底数谁大谁称王。`,
    example: String.raw`$\lim\limits_{n\to\infty}(3^n+4^n)^{1/n}=4$。`,
    caution: String.raw`$a,b>0$ 且同指数才能用；有系数时先提出最大项再夹逼；不是同指数不能直接取 max。`,
    keywords: ['数列极限', 'n^{1/n}', '夹逼'], difficulty: 3
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '极限题第一反应：先判型，再选招',
    content: String.raw`求极限先代值判型：$0/0$ 优先等价无穷小、泰勒或洛必达；$\infty/\infty$ 优先抓大头（最高次项/增长最快项）；$\infty-\infty$ 先通分或有理化；$0\cdot\infty$ 化为 $0/0$ 或 $\infty/\infty$；$1^\infty$ 用 $e^{\lim v(u-1)}$。数列 $n$ 项和优先夹逼或提 $1/n$ 化定积分。`,
    mnemonic: String.raw`先判型、先化简、再选法：等价、泰勒、抓大头、洛必达、重要极限。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{\tan x-\sin x}{x^3}$：$0/0$ 但主项抵消，用三阶等价得 $\dfrac12$；$\lim\limits_{x\to\infty}\dfrac{3x^3-x}{2x^3+1}$：抓大头得 $\dfrac32$。`,
    caution: String.raw`不要一上来洛必达；能约分/等价替换先化简；洛必达只适用于 $0/0$、$\infty/\infty$ 的商式。`,
    keywords: ['极限题型', '未定式', '解题顺序'], difficulty: 2
  },
  {
    subject: 'math', chapter: '导数与微分', category: '一元函数微分学',
    title: 'n 阶导数秒算：指数与三角',
    content: String.raw`$(e^{ax})^{(n)}=a^ne^{ax}$；$(\sin ax)^{(n)}=a^n\sin\bigl(ax+\tfrac{n\pi}{2}\bigr)$；$(\cos ax)^{(n)}=a^n\cos\bigl(ax+\tfrac{n\pi}{2}\bigr)$（$a$ 为常数）。`,
    mnemonic: String.raw`指数照抄乘 aⁿ；正余弦转 n 个 π/2，aⁿ 别忘。`,
    example: String.raw`$(\sin2x)^{(5)}=2^5\sin\bigl(2x+\tfrac{5\pi}{2}\bigr)=32\cos2x$。`,
    caution: String.raw`角度里的 $+n\pi/2$ 不要写成整个乘；内层系数 $a$ 每求导一次乘一次，共 $a^n$。`,
    keywords: ['高阶导数', 'n阶导数', 'sin ax'], difficulty: 3
  },
  {
    subject: 'math', chapter: '导数与微分', category: '一元函数微分学',
    title: 'n 阶导数秒算：幂、对数与分式',
    content: String.raw`$(x^\mu)^{(n)}=\mu(\mu-1)\cdots(\mu-n+1)x^{\mu-n}$；$(\ln(1+x))^{(n)}=\dfrac{(-1)^{n-1}(n-1)!}{(1+x)^n}$（$n\ge1$）；$\left(\dfrac1{ax+b}\right)^{(n)}=\dfrac{(-1)^nn!a^n}{(ax+b)^{n+1}}$。`,
    mnemonic: String.raw`幂连乘降 n；对数交错 (n−1)!；分式 n! 乘 aⁿ，符号 (−1)ⁿ。`,
    example: String.raw`$\left(\dfrac1{x+2}\right)^{(3)}=\dfrac{(-1)^3 3!}{(x+2)^4}=-\dfrac6{(x+2)^4}$。`,
    caution: String.raw`幂函数若 $n$ 超过正整数指数 $m$，$n$ 阶导为 0；对数公式的 $n$ 从 1 起；分式分母指数是 $n+1$，别写错。`,
    keywords: ['高阶导数', 'n阶导数', 'ln(1+x)'], difficulty: 4
  },
  {
    subject: 'math', chapter: '导数与微分', category: '一元函数微分学',
    title: '用麦克劳林系数秒求 f 的高阶导数值',
    content: String.raw`若 $f(x)=\sum_{n=0}^\infty a_nx^n$（在 $0$ 附近），则 $f^{(n)}(0)=n!\,a_n$。先展开，找 $x^n$ 的系数，再乘 $n!$。`,
    mnemonic: String.raw`n 阶导在 0 = 展开式 xⁿ 的系数 × n!。`,
    example: String.raw`$e^{2x}=\sum\limits_{n=0}^\infty\dfrac{2^nx^n}{n!}$，故 $(e^{2x})^{(n)}(0)=2^n$；$f(x)=x^2e^x$ 的 $x^5$ 系数为 $\tfrac1{3!}$，所以 $f^{(5)}(0)=5!\cdot\tfrac1{3!}=20$。`,
    caution: String.raw`系数是麦克劳林展开的系数（含阶乘分母），不是直接等于导数值；注意展开点必须是 0。`,
    keywords: ['麦克劳林', '高阶导数', '泰勒系数'], difficulty: 3
  },
  {
    subject: 'math', chapter: '导数与微分', category: '一元函数微分学',
    title: '奇偶函数求导规律：偶导奇，奇导偶',
    content: String.raw`可导偶函数满足 $f'(-x)=-f'(x)$（导数为奇函数），且在 $x=0$ 可导时 $f'(0)=0$；可导奇函数的导数是偶函数。`,
    mnemonic: String.raw`偶函数→导数为奇，0 处斜率为 0；奇函数→导数为偶。`,
    example: String.raw`$f(x)=x^2$ 是偶函数，$f'(0)=0$；$f(x)=\sin x$ 是奇函数，$f'(x)=\cos x$ 是偶函数。`,
    caution: String.raw`要求可导；偶函数在 0 处不一定可导（如 $|x|$）；奇函数在 0 处可导也不要求导数为 0。`,
    keywords: ['奇偶性', '导数', 'f′(0)=0'], difficulty: 2
  },
  {
    subject: 'math', chapter: '导数与微分', category: '一元函数微分学',
    title: '隐函数求导公式：F_x 与 F_y 带负号',
    content: String.raw`设 $F(x,y)=0$ 确定可导函数 $y=y(x)$，且 $F_y\ne0$，则 $y'=-\dfrac{F_x}{F_y}$，其中 $F_x,F_y$ 是 $F$ 对 $x,y$ 的偏导数。`,
    mnemonic: String.raw`隐函数斜率 = −Fx/Fy；分子是 x 的偏导，分母是 y 的偏导。`,
    example: String.raw`$x^2+y^2=9$：$F_x=2x,F_y=2y$，$y'=-\frac xy$。`,
    caution: String.raw`别漏负号；$F_y=0$ 不能直接除，需个别判断（如圆在 $(3,0)$ 处切线竖直）。`,
    keywords: ['隐函数求导', '偏导数', '切线斜率'], difficulty: 2
  },
  {
    subject: 'math', chapter: '导数与微分', category: '一元函数微分学',
    title: '导数定义秒算：f(x0+ah)−f(x0−bh)',
    content: String.raw`若 $f'(x_0)$ 存在，则 $\lim\limits_{h\to0}\dfrac{f(x_0+ah)-f(x_0-bh)}{h}=(a+b)f'(x_0)$；特别地 $\lim\limits_{h\to0}\dfrac{f(x_0+h)-f(x_0-h)}{2h}=f'(x_0)$。`,
    mnemonic: String.raw`两个增量前的系数相加，乘 f′(x0)；分母若带 2 再除 2。`,
    example: String.raw`已知 $f'(1)=2$，则 $\lim\limits_{h\to0}\dfrac{f(1+2h)-f(1-h)}{h}=3\times2=6$。`,
    caution: String.raw`前提是 $f'(x_0)$ 存在；增量异号时系数是 $a+b$（不是 $a-b$）；分母别漏 2。`,
    keywords: ['导数定义', '极限', '增量'], difficulty: 2
  },
  {
    subject: 'math', chapter: '导数与微分', category: '一元函数微分学',
    title: 'f(0)=0 且可导：lim f(x)/x = f′(0)',
    content: String.raw`若 $f(0)=0$ 且 $f'(0)$ 存在，则 $\lim\limits_{x\to0}\dfrac{f(x)}x=f'(0)$。`,
    mnemonic: String.raw`分子在 0 处为 0，除以 x 的极限就是 0 处导数。`,
    example: String.raw`$f(x)=\ln(1+x)$ 满足 $f(0)=0,f'(0)=1$，所以 $\lim\limits_{x\to0}\dfrac{\ln(1+x)}x=1$。`,
    caution: String.raw`必须 $f(0)=0$ 且 $f'(0)$ 存在；若 $f(0)\ne0$，极限不是 $f'(0)$。`,
    keywords: ['导数定义', 'f(x)/x', '极限'], difficulty: 2
  },
  {
    subject: 'math', chapter: '积分学', category: '一元函数积分学',
    title: '0→π 的 x·f(sin x) 积分：直接换成 π/2',
    content: String.raw`若 $f$ 连续，则 $\int_0^\pi x f(\sin x)\,dx=\dfrac\pi2\int_0^\pi f(\sin x)\,dx$。`,
    mnemonic: String.raw`0 到 π，x 乘 sin 的函数：把 x 换成 π/2 提出来，原积分照算。`,
    example: String.raw`$\int_0^\pi x\sin x\,dx=\dfrac\pi2\int_0^\pi\sin x\,dx=\pi$；$\int_0^\pi x\sin^2x\,dx=\dfrac{\pi^2}{4}$。`,
    caution: String.raw`只对 $f(\sin x)$ 的对称结构（$x$ 换成 $\pi-x$ 后不变）成立；$f(\cos x)$ 不能直接套；别漏常数 $\pi/2$。`,
    keywords: ['定积分', '对称', 'x f(sin x)'], difficulty: 3
  },
  {
    subject: 'math', chapter: '积分学', category: '一元函数积分学',
    title: '点火公式推广：0→π 与 0→2π',
    content: String.raw`令 $I_n=\int_0^{\pi/2}\sin^nx\,dx$（与 $\int_0^{\pi/2}\cos^nx\,dx$ 相同）。则 $\int_0^\pi\sin^nx\,dx=2I_n$；$\int_0^{2\pi}\sin^nx\,dx=0$（$n$ 为奇数），$=4I_n$（$n$ 为偶数）。`,
    mnemonic: String.raw`0 到 π 翻倍；0 到 2π：偶数四倍，奇数归零。`,
    example: String.raw`$\int_0^{2\pi}\sin^4x\,dx=4\cdot\frac34\cdot\frac12\cdot\frac\pi2=\frac{3\pi}{4}$；$\int_0^{2\pi}\sin^5x\,dx=0$。`,
    caution: String.raw`只对 $\sin^n$ 的这三个标准区间直接套；$\cos^n$ 的 $[0,\pi]$ 区间要另按奇偶性判断。`,
    keywords: ['Wallis', '点火公式', '定积分'], difficulty: 3
  },
  {
    subject: 'math', chapter: '积分学', category: '一元函数积分学',
    title: '对称区间积分：拆成偶部，奇部自动消',
    content: String.raw`$\int_{-a}^{a}f(x)\,dx=\int_0^a[f(x)+f(-x)]\,dx$。所以奇函数部分积分为 0，偶函数部分翻倍；不奇不偶的混合式也可拆开算。`,
    mnemonic: String.raw`不奇不偶别怕：0 到 a 上把 f(x)+f(−x) 加起来再积分。`,
    example: String.raw`$\int_{-1}^{1}(x^2+x)\,dx=\int_0^1[(x^2+x)+(x^2-x)]dx=\int_0^1 2x^2dx=\dfrac23$。`,
    caution: String.raw`要求区间关于原点对称；偶部为 $\frac{f(x)+f(-x)}2$；别把奇部误保留。`,
    keywords: ['定积分', '对称区间', '奇偶性'], difficulty: 2
  },
  {
    subject: 'math', chapter: '积分学', category: '一元函数积分学',
    title: '定积分几何意义：半圆面积直接写 πa²/2',
    content: String.raw`$\int_{-a}^{a}\sqrt{a^2-x^2}\,dx=\dfrac{\pi a^2}{2}$，$\int_0^a\sqrt{a^2-x^2}\,dx=\dfrac{\pi a^2}{4}$（$a>0$）。`,
    mnemonic: String.raw`被积函数是上半圆：整半圆面积 πa²/2，一半是四分之一圆。`,
    example: String.raw`$\int_{-2}^{2}\sqrt{4-x^2}\,dx=2\pi$；$\int_0^1\sqrt{1-x^2}\,dx=\dfrac\pi4$。`,
    caution: String.raw`根号内必须是 $a^2-x^2$ 且前面取正；圆域 $x^2+y^2\le a^2$ 的面积是 $\pi a^2$，这里是半圆别混。`,
    keywords: ['定积分', '几何意义', '圆面积'], difficulty: 2
  },
  {
    subject: 'math', chapter: '积分学', category: '一元函数积分学',
    title: 'Beta 型定积分：∫₀¹ xᵐ(1−x)ⁿ dx 直接用阶乘',
    content: String.raw`对非负整数 $m,n$，$\int_0^1x^m(1-x)^n\,dx=\dfrac{m!\,n!}{(m+n+1)!}$。`,
    mnemonic: String.raw`0 到 1 幂乘积：分子 m! n!，分母 (m+n+1)!。`,
    example: String.raw`$\int_0^1x^2(1-x)^3dx=\dfrac{2!\,3!}{6!}=\dfrac1{60}$。`,
    caution: String.raw`只限 0 到 1 且幂次非负整数；有额外系数/常数要另提；这是答案速算，大题仍写分部或换元过程。`,
    keywords: ['定积分', 'Beta函数', '阶乘'], difficulty: 3
  },
  {
    subject: 'math', chapter: '积分学', category: '一元函数积分学',
    title: '分部积分直接结果速查：xeˣ、x sin x、ln x、arctan x',
    content: String.raw`$\int xe^xdx=(x-1)e^x+C$，$\int x^2e^xdx=(x^2-2x+2)e^x+C$；$\int x\sin xdx=-x\cos x+\sin x+C$，$\int x\cos xdx=x\sin x+\cos x+C$；$\int\ln x\,dx=x\ln x-x+C$，$\int\arctan x\,dx=x\arctan x-\dfrac12\ln(1+x^2)+C$。`,
    mnemonic: String.raw`多项式×e/三角：保留 x 并降次；ln、arctan 单独时直接套；最后加 C。`,
    example: String.raw`$\int_0^1 xe^xdx=(x-1)e^x\big|_0^1=1$。`,
    caution: String.raw`只对不定积分直接套表；定积分要代上下限；漏写 $C$ 不定积分会扣。`,
    keywords: ['分部积分', '不定积分', '直接结果'], difficulty: 3
  },
  {
    subject: 'math', chapter: '积分学', category: '一元函数积分学',
    title: '反常积分直接值：指数与 p 积分',
    content: String.raw`$\int_0^{+\infty}e^{-ax}dx=\dfrac1a$（$a>0$）；$\int_1^{+\infty}\dfrac{dx}{x^p}=\dfrac1{p-1}$（$p>1$）；$\int_0^1\dfrac{dx}{x^p}=\dfrac1{1-p}$（$p<1$）。`,
    mnemonic: String.raw`0 到 ∞ 的 e 的 −ax：1/a；1 到 ∞：1/(p−1)；0 到 1：1/(1−p)。`,
    example: String.raw`$\int_0^\infty e^{-2x}dx=\dfrac12$；$\int_1^\infty\dfrac{dx}{x^2}=1$；$\int_0^1\dfrac{dx}{\sqrt x}=2$。`,
    caution: String.raw`先确认参数范围，范围不对则发散不是代公式；$p=1$ 对数发散；结果不要漏常数。`,
    keywords: ['反常积分', 'p积分', '直接结果'], difficulty: 3
  },
  {
    subject: 'math', chapter: '积分学', category: '一元函数积分学',
    title: '旋转体体积公式汇总：绕 x 用 π∫y²，绕 y 用 2π∫xy',
    content: String.raw`绕 $x$ 轴（圆盘）：$V=\pi\int_a^b[y(x)]^2dx$；绕 $y$ 轴（柱壳）：$V=2\pi\int_a^b x\,|y(x)|\,dx$（$0\le a<b$）；两曲线间的旋转体用外半径²−内半径²。`,
    mnemonic: String.raw`绕 x 轴：π∫y²；绕 y 轴：2π∫xy；转轴决定半径，半径平方别漏。`,
    example: String.raw`$y=\sqrt x$ 在 $[0,1]$ 绕 $x$ 轴：$V=\pi\int_0^1x\,dx=\frac\pi2$；绕 $y$ 轴：$V=2\pi\int_0^1x\sqrt x\,dx=\frac{4\pi}{5}$。`,
    caution: String.raw`绕 y 轴的柱壳公式多一个 x，绕 x 轴是 πy²；区间不能跨过 y 轴负区间（或加绝对值和分段）；旋转体体积与面积不要混。`,
    keywords: ['旋转体体积', '圆盘法', '柱壳法'], difficulty: 3
  },
  {
    subject: 'math', chapter: '多元函数微积分', category: '多元函数微积分学',
    title: '二重积分轮换对称性：x 和 y 可互换',
    content: String.raw`若积分区域 $D$ 关于直线 $y=x$ 对称，则 $\iint_D f(x,y)\,d\sigma=\iint_D f(y,x)\,d\sigma$；若 $f(x,y)=-f(y,x)$（反对称），则 $D$ 上积分为 0。`,
    mnemonic: String.raw`区域关于 y=x 对称，x、y 可互换；反对称积分归零。`,
    example: String.raw`$D:x^2+y^2\le1$ 关于 $y=x$ 对称，$\iint_D(x-y)\,d\sigma=0$，而 $\iint_D(x^2+y^2)\,d\sigma=\frac\pi2$。`,
    caution: String.raw`先验证区域关于 $y=x$ 真的对称（如圆、正方形、$x+y\le1$ 的三角形）；仅关于 x 轴/ y 轴对称不能轮换。`,
    keywords: ['二重积分', '轮换对称', 'y=x'], difficulty: 3
  },
  {
    subject: 'math', chapter: '多元函数微积分', category: '多元函数微积分学',
    title: '圆域二重积分秒算：πR² 与 πR⁴/2',
    content: String.raw`设 $D:x^2+y^2\le R^2$，则 $\iint_D1\,d\sigma=\pi R^2$，$\iint_D(x^2+y^2)\,d\sigma=\dfrac{\pi R^4}{2}$，$\iint_Dx\,d\sigma=\iint_Dy\,d\sigma=0$。`,
    mnemonic: String.raw`圆面积 πR²；x²+y² 用极坐标成 πR⁴/2；一次项奇函数为 0。`,
    example: String.raw`$\iint_{x^2+y^2\le4}(x^2+y^2)\,d\sigma=\dfrac{\pi\cdot16}{2}=8\pi$。`,
    caution: String.raw`仅对圆心在原点的圆域；偏心圆或环域需换元/极坐标重算；一次项奇函数积分为 0。`,
    keywords: ['二重积分', '圆域', '极坐标'], difficulty: 2
  },
  {
    subject: 'math', chapter: '多元函数微积分', category: '多元函数微积分学',
    title: '极坐标定限：极点在区域内、边界、区域外',
    content: String.raw`极坐标：$x=r\cos\theta,y=r\sin\theta,d\sigma=r\,dr\,d\theta$。极点在区域内：$\theta:0\to2\pi$，$r:0\to\rho(\theta)$；极点在边界上：$\theta$ 取两条边界方向，$r:0\to\rho(\theta)$；极点在区域外：从原点引两条切线定 $\theta$ 范围，$r:\rho_1(\theta)\to\rho_2(\theta)$。`,
    mnemonic: String.raw`先画区域和原点：内→θ走一圈；边界→找两条边界；外→切线夹出θ，r从内到外。`,
    example: String.raw`$D:x^2+y^2\le2x$（圆心 $(1,0)$，过原点）：以原点为极点，$r\le2\cos\theta$，$\theta\in[-\tfrac\pi2,\tfrac\pi2]$。`,
    caution: String.raw`千万别漏 $r$ 因子；θ 范围要看区域所在半平面/象限；过原点的圆 $r\le2a\cos\theta$ 的区间别写错。`,
    keywords: ['极坐标', '二重积分', '定限'], difficulty: 3
  },
  {
    subject: 'math', chapter: '无穷级数', category: '无穷级数',
    title: '幂级数求和必记的几个结果',
    content: String.raw`$\sum\limits_{n=1}^\infty\dfrac{x^n}{n}=-\ln(1-x)$（$-1\le x<1$）；$\sum\limits_{n=1}^\infty nx^n=\dfrac{x}{(1-x)^2}$（$|x|<1$）；$\sum\limits_{n=0}^\infty\dfrac{x^n}{n!}=e^x$（$x\in\mathbb R$）。`,
    mnemonic: String.raw`xⁿ/n 积成 −ln(1−x)；n xⁿ 是 x/(1−x)²；阶乘分之一是 e 的展开。`,
    example: String.raw`$\sum\limits_{n=1}^\infty\dfrac1{n\cdot2^n}=\ln2$；$\sum\limits_{n=1}^\infty\dfrac n{2^n}=2$。`,
    caution: String.raw`先求收敛域；端点单独看；中心不在 0 时要把 $x$ 换成 $x-x_0$。`,
    keywords: ['幂级数', '和函数', 'e^x'], difficulty: 3
  },
  {
    subject: 'math', chapter: '常微分方程', category: '常微分方程',
    title: '二阶常系数齐次方程：k² 型直接写解',
    content: String.raw`$y''+k^2y=0$ 的通解为 $y=C_1\cos kx+C_2\sin kx$；$y''-k^2y=0$ 的通解为 $y=C_1e^{kx}+C_2e^{-kx}$；$y''=0$ 的通解为 $y=C_1+C_2x$。`,
    mnemonic: String.raw`加 k² → 正余弦；减 k² → 双指数；k=0 → 线性函数。`,
    example: String.raw`$y''+9y=0$：$r^2+9=0$，$r=\pm3i$，$y=C_1\cos3x+C_2\sin3x$。`,
    caution: String.raw`符号别反：$y''+k^2y=0$ 是虚根变三角；$y''-k^2y=0$ 才是实指数；$k=0$ 是重根 0。`,
    keywords: ['特征方程', '二阶常系数', '通解'], difficulty: 2
  },
  {
    subject: 'math', chapter: '空间解析几何与向量代数', category: '向量代数与空间解析几何',
    title: '向量叉积的面积直接读数：三角形是平行四边形的一半',
    content: String.raw`两向量 $\vec a,\vec b$ 张成的平行四边形面积为 $|\vec a\times\vec b|$；以 $\vec a,\vec b$ 为邻边的三角形面积为 $\dfrac12|\vec a\times\vec b|$。`,
    mnemonic: String.raw`叉积模长=平行四边形面积；三角形再除以 2。`,
    example: String.raw`$\vec a=(1,0,0)$，$\vec b=(0,2,0)$：$|\vec a\times\vec b|=2$，三角形面积为 1。`,
    caution: String.raw`叉积结果是向量，取模才是面积；不要用点积算面积；二维向量的叉积可写成 $|x_1y_2-x_2y_1|$。`,
    keywords: ['向量积', '面积', '叉积'], difficulty: 2
  },
  {
    subject: 'math', chapter: '空间解析几何与向量代数', category: '向量代数与空间解析几何',
    title: '过三点的平面：两向量叉积直接给法向量',
    content: String.raw`已知不共线三点 $A,B,C$，取 $\vec n=\overrightarrow{AB}\times\overrightarrow{AC}$，再过 $A$ 写平面点法式 $\vec n\cdot(x-x_A,y-y_A,z-z_A)=0$。`,
    mnemonic: String.raw`三点定面：两条边向量叉积就是法向量，代入任一点写点法式。`,
    example: String.raw`$A(1,0,0),B(0,1,0),C(0,0,1)$：$\overrightarrow{AB}=(-1,1,0),\overrightarrow{AC}=(-1,0,1)$，$\vec n=(1,1,1)$，平面 $x+y+z=1$。`,
    caution: String.raw`叉积顺序反了只差一个负号（同平面）；三点不能共线；第二个向量别用错起点。`,
    keywords: ['平面方程', '叉积', '点法式'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '洛必达前先化简：约分、等价、提非零因子',
    content: String.raw`求 $0/0$、$\infty/\infty$ 极限时，先做不改变极限的化简：约去公因式、提出非零极限的因子、对乘除因子用等价无穷小、根式有理化；再用洛必达，通常少求好几轮导。`,
    mnemonic: String.raw`先约、先提、先等价；能化简就别对复杂式子直接洛必达。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{\ln(1+2x)}{\sin3x}$：用等价 $2x\sim3x$ 直接得 $\dfrac23$，不用洛必达。`,
    caution: String.raw`等价替换只限乘除因子；和差错换会丢主部；洛必达仍需每步检查 $0/0$ 或 $\infty/\infty$。`,
    keywords: ['洛必达', '化简', '极限'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '常用基础极限速查：一眼能写出的几个数',
    content: String.raw`$\lim\limits_{x\to0}\dfrac{\sin x}{x}=1$，$\lim\limits_{x\to0}\dfrac{\tan x}{x}=1$，$\lim\limits_{x\to0}\dfrac{\arcsin x}{x}=\lim\limits_{x\to0}\dfrac{\arctan x}{x}=1$；$\lim\limits_{x\to0}\dfrac{1-\cos x}{x^2}=\dfrac12$，$\lim\limits_{x\to0}\dfrac{e^x-1}{x}=1$，$\lim\limits_{x\to0}\dfrac{\ln(1+x)}{x}=1$；$\lim\limits_{x\to0}(1+x)^{1/x}=e$，$\lim\limits_{x\to\infty}(1+\frac1x)^x=e$。`,
    mnemonic: String.raw`一阶都归 1，一减余弦半方，指数对数差商为 1，两个 e 的极限。`,
    example: String.raw`$\lim\limits_{x\to0}\dfrac{1-\cos2x}{x^2}=2$；$\lim\limits_{x\to0}(1+2x)^{1/x}=e^2$。`,
    caution: String.raw`分母的幂次要和等价阶匹配（一阶/二阶）；这些是 $x\to0$（或标明的 $\infty$）时的值，不能任意点直接代入。`,
    keywords: ['基础极限', '速查', '重要极限'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: 'n 项和夹逼速算：同分母放缩到两端',
    content: String.raw`若 $n$ 项和每项的分母介于 $n^2+1$ 与 $n^2+n$ 之间，如 $\sum_{k=1}^n\dfrac n{n^2+k}$，则夹在 $\dfrac{n^2}{n^2+n}$ 与 $\dfrac{n^2}{n^2+1}$ 之间；两端都趋于 1，所以极限为 1。`,
    mnemonic: String.raw`n 项同形：把分母统一放成最小/最大，乘 n 项；两端夹住再取极限。`,
    example: String.raw`$\lim\limits_{n\to\infty}\sum_{k=1}^n\dfrac n{n^2+k}=1$。`,
    caution: String.raw`放缩方向要保住上界和下界；项数要乘对；两端极限必须相同才能夹出答案。`,
    keywords: ['夹逼', 'n项和', '数列极限'], difficulty: 3
  },
  {
    subject: 'math', chapter: '学习与应试', category: '学习与应试',
    title: '高数一条件反射清单：看到什么先想什么',
    content: String.raw`① $0/0$：等价无穷小 → 泰勒 → 洛必达；② $\infty/\infty$：抓大头；③ $\infty-\infty$：通分/有理化；④ $1^\infty$：$e^{\lim v(u-1)}$；⑤ 变限积分：直接代上限乘导数；⑥ 对称区间：奇偶、区间再现；⑦ $\sin^n x$ 积分：点火公式；⑧ 圆域二重积分：极坐标（别漏 $r$）；⑨ 高阶乘积导：莱布尼茨；⑩ 二阶常系数齐次：特征方程；⑪ 幂级数求和：逐项求导/积分 + 已知展开。`,
    mnemonic: String.raw`判型→化简→选公式；对称、周期、奇偶、泰勒优先考虑。`,
    example: String.raw`看到 $\int_0^{\pi/2}\sin^3x\,dx$ 想点火得 $\dfrac23$；看到 $\lim\limits_{x\to\infty}\dfrac{x^2+1}{3x^2-2}$ 想抓大头得 $\dfrac13$。`,
    caution: String.raw`口诀只提示方向：每步要验证前提（可导、连续、收敛域、参数范围），不能跳过条件直接套。`,
    keywords: ['条件反射', '题型索引', '高数一'], difficulty: 2
  },

  // ───────────── 数学：79 集课程目录审计后补缺口（初等预备 + 证明套路，18 条）─────────────
  {
    subject: 'math', chapter: '函数、极限与连续', category: '函数',
    title: '一元二次方程三件套：判别式、求根公式、韦达定理',
    content: String.raw`对 $ax^2+bx+c=0$（$a\ne0$）：判别式 $\Delta=b^2-4ac$；$\Delta>0$ 两不等实根，$\Delta=0$ 重根，$\Delta<0$ 无实根。求根 $x=\dfrac{-b\pm\sqrt{b^2-4ac}}{2a}$；韦达 $x_1+x_2=-\dfrac ba$、$x_1x_2=\dfrac ca$。`,
    mnemonic: String.raw`判别式定根数，求根公式带 ±，韦达和负 ba 积 ca。`,
    example: String.raw`$x^2-5x+6=0$：$\Delta=25-24=1$，$x=2,3$；且 $2+3=5$、$2\times3=6$。`,
    caution: String.raw`先确认 $a\ne0$；$\Delta<0$ 在实数范围无根；韦达是“和=负 b/a、积=c/a”，符号别反。`,
    keywords: ['一元二次方程', '判别式', '韦达定理'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '函数',
    title: '一元二次不等式：大于取两边，小于取中间',
    content: String.raw`设 $a>0$，$ax^2+bx+c=0$ 的两实根为 $x_1<x_2$：$ax^2+bx+c>0$ 的解为 $x<x_1$ 或 $x>x_2$；$<0$ 的解为 $x_1<x<x_2$。$a<0$ 时先两边乘 $-1$ 变号。`,
    mnemonic: String.raw`开口向上：大于零取两边，小于零取中间；a<0 先翻号。`,
    example: String.raw`$x^2-5x+6<0$：根为 2,3，所以解集 $(2,3)$。`,
    caution: String.raw`先化首项系数为正；$\Delta=0$ 时要画图判断；解集端点开闭按严格/非严格不等号写。`,
    keywords: ['一元二次不等式', '解集', '判别式'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '函数',
    title: '绝对值不等式：小于夹中间，大于分两边',
    content: String.raw`对 $a>0$：$|x|<a\Leftrightarrow -a<x<a$；$|x|>a\Leftrightarrow x<-a$ 或 $x>a$。对一般 $|A(x)|<a$ 化为 $-a<A(x)<a$；含绝对值的函数或积分先找零点分段去绝对值。`,
    mnemonic: String.raw`小于夹中间，大于分两边；零点分段去绝对值。`,
    example: String.raw`$|2x-1|<3\Rightarrow -3<2x-1<3\Rightarrow -1<x<2$。`,
    caution: String.raw`右侧 $a$ 必须为正；不要直接把绝对值符号摘掉；积分里变号要按区间拆开。`,
    keywords: ['绝对值', '不等式', '分段'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '函数',
    title: '分式不等式：移项通分，不能直接乘分母',
    content: String.raw`解 $\dfrac{P(x)}{Q(x)}>0$ 不能直接乘 $Q(x)$（符号未知）。先移项通分成 $\dfrac{R(x)}{Q(x)}>0$，再等价于 $R(x)Q(x)>0$ 且 $Q(x)\ne0$，用零点分区间判符号。`,
    mnemonic: String.raw`移项、通分、化乘积；标零点、穿线、避开分母零点。`,
    example: String.raw`$\dfrac{x-1}{x+2}>0\Leftrightarrow (x-1)(x+2)>0$，解 $x<-2$ 或 $x>1$。`,
    caution: String.raw`千万不能直接乘分母；分母零点要挖掉；分式方程的增根也要验。`,
    keywords: ['分式不等式', '移项通分', '符号'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '函数',
    title: '二元一次方程组：先消元，再回代',
    content: String.raw`解 $\begin{cases}a_1x+b_1y=c_1\\a_2x+b_2y=c_2\end{cases}$：系数好对齐用加减消元，否则用代入消元；先消去一个未知数，再回代求另一个。`,
    mnemonic: String.raw`一个方程解出一个元，或加减凑同系数；先消元，后回代。`,
    example: String.raw`$x+y=5$、$x-y=1$ 两式相加得 $2x=6$，$x=3$，回代 $y=2$。`,
    caution: String.raw`方程两边同乘时不能漏常数项；解出一个变量别忘回代；无解/无穷多解要由系数比判断。`,
    keywords: ['二元一次方程组', '消元法', '代入'], difficulty: 1
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '函数',
    title: '同角三角函数关系与特殊角值',
    content: String.raw`$\sin^2x+\cos^2x=1$，$\tan x=\dfrac{\sin x}{\cos x}$，$1+\tan^2x=\sec^2x$。特殊角：$\sin\frac\pi6=\frac12,\sin\frac\pi4=\frac{\sqrt2}2,\sin\frac\pi3=\frac{\sqrt3}2$；$\cos\frac\pi6=\frac{\sqrt3}2,\cos\frac\pi4=\frac{\sqrt2}2,\cos\frac\pi3=\frac12$；$\tan\frac\pi4=1$。`,
    mnemonic: String.raw`同角平方和为 1，商是正切；30/45/60 的 sin 是 √1/√2/√3 都除以 2。`,
    example: String.raw`$\sin\frac\pi3\cos\frac\pi6=\frac{\sqrt3}2\cdot\frac{\sqrt3}2=\frac34$。`,
    caution: String.raw`$\sec^2x=1+\tan^2x$ 要求 $\cos x\ne0$；特殊角值分母都是 2，别记混。`,
    keywords: ['三角函数', '同角关系', '特殊角'], difficulty: 1
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '函数',
    title: '诱导公式：奇变偶不变，符号看象限',
    content: String.raw`$\sin(\pi-x)=\sin x$，$\cos(\pi-x)=-\cos x$，$\sin(\pi+x)=-\sin x$，$\cos(\pi+x)=-\cos x$；$\sin(-x)=-\sin x$，$\cos(-x)=\cos x$；$\sin(\frac\pi2-x)=\cos x$，$\cos(\frac\pi2-x)=\sin x$。`,
    mnemonic: String.raw`π 的加减看符号，负角正弦变号余弦不变；π/2 减要变名；把原函数看成锐角定象限。`,
    example: String.raw`$\sin\frac{5\pi}6=\sin(\pi-\frac\pi6)=\frac12$；$\cos\frac{5\pi}6=-\cos\frac\pi6=-\frac{\sqrt3}2$。`,
    caution: String.raw`“奇偶”指 $\frac\pi2$ 的倍数奇偶，不是角本身；符号看变换后角所在象限的原函数符号。`,
    keywords: ['诱导公式', '三角函数', '符号'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '函数',
    title: '二倍角与降幂：sin2x、cos2x、1±cos2x',
    content: String.raw`$\sin2x=2\sin x\cos x$；$\cos2x=\cos^2x-\sin^2x=2\cos^2x-1=1-2\sin^2x$；降幂：$\sin^2x=\dfrac{1-\cos2x}{2}$，$\cos^2x=\dfrac{1+\cos2x}{2}$。`,
    mnemonic: String.raw`正弦二倍两相乘；余弦三种写法；降幂配 1±cos2x。`,
    example: String.raw`$\int\sin^2x\,dx=\int\dfrac{1-\cos2x}{2}\,dx=\dfrac x2-\dfrac{\sin2x}{4}+C$。`,
    caution: String.raw`$1-\cos2x=2\sin^2x$、$1+\cos2x=2\cos^2x$ 别记反；降幂公式前面的 1/2 别丢。`,
    keywords: ['二倍角', '降幂公式', 'sin2x'], difficulty: 2
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '函数',
    title: '常用平面/立体几何：面积、体积、勾股',
    content: String.raw`$S_{\triangle}=\frac12\times\text{底}\times\text{高}$；$S_{\text{圆}}=\pi r^2$，$C=2\pi r$；勾股 $a^2+b^2=c^2$；$V_{\text{柱}}=Sh$，$V_{\text{锥}}=\frac13Sh$，$V_{\text{球}}=\frac43\pi r^3$，$S_{\text{球}}=4\pi r^2$。`,
    mnemonic: String.raw`三角形底高一半；圆面积 πr²；柱 Sh、锥 1/3、球 4/3πr³。`,
    example: String.raw`半径 2 的球体积 $\frac43\pi\cdot8=\frac{32\pi}3$。`,
    caution: String.raw`锥体别忘 1/3；球体积与表面积别混；单位要统一。`,
    keywords: ['几何图形', '面积', '体积'], difficulty: 1
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '函数',
    title: '集合运算：交、并、补与子集个数',
    content: String.raw`$A\cap B=\{x\mid x\in A\text{且}x\in B\}$，$A\cup B=\{x\mid x\in A\text{或}x\in B\}$，补集 $C_UA=\{x\in U\mid x\notin A\}$；$A\subseteq B$ 表示 A 的每个元素都在 B 中。含 $n$ 个元素的集合有 $2^n$ 个子集、$2^n-1$ 个真子集。`,
    mnemonic: String.raw`交集都满足，并集至少一个；子集 2ⁿ，真子集减一。`,
    example: String.raw`$A=\{1,2\},B=\{2,3\}$：$A\cap B=\{2\}$，$A\cup B=\{1,2,3\}$。`,
    caution: String.raw`空集是任何集合的子集；交集并集别弄反；区间端点开闭要注意。`,
    keywords: ['集合', '交集', '并集', '子集'], difficulty: 1
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '函数',
    title: '常用逻辑：命题否定与充分必要条件',
    content: String.raw`“对任意 $x$，$P(x)$”的否定是“存在 $x$，使 $\neg P(x)$”；“存在 $x$，使 $P(x)$”的否定是“对任意 $x$，$\neg P(x)$”。若 $p\Rightarrow q$，则 $p$ 是 $q$ 的充分条件，$q$ 是 $p$ 的必要条件；$p\Leftrightarrow q$ 时互为充要。`,
    mnemonic: String.raw`全称否定变存在，存在否定变全称；箭头由前指后：前充分、后必要。`,
    example: String.raw`“$\forall x>0,\ x^2>0$”的否定是“$\exists x>0,\ x^2\le0$”。`,
    caution: String.raw`否定要换量词并否定结论；充分必要方向别看反；反例要满足全部前提。`,
    keywords: ['常用逻辑', '命题否定', '充分必要'], difficulty: 1
  },
  {
    subject: 'math', chapter: '函数、极限与连续', category: '函数',
    title: '指数运算法则与分数指数幂',
    content: String.raw`$a^ma^n=a^{m+n}$，$(a^m)^n=a^{mn}$，$(ab)^n=a^nb^n$，$\dfrac{a^m}{a^n}=a^{m-n}$，$a^{-n}=\dfrac1{a^n}$，$a^{m/n}=\sqrt[n]{a^m}$（$a>0$，$m,n$ 为整数，$n\ge2$）。`,
    mnemonic: String.raw`同底乘加除减，幂的幂相乘；负指数取倒数，分数指数变根式。`,
    example: String.raw`$8^{2/3}=(2^3)^{2/3}=2^2=4$；$2^{-3}=\frac18$。`,
    caution: String.raw`底数要满足使各式有意义（$a>0$ 最稳）；$a^{m/n}\ne a^m/a^n$；负号在指数上表示倒数。`,
    keywords: ['指数运算', '分数指数幂', '根式'], difficulty: 1
  },
  {
    subject: 'math', chapter: '导数与微分', category: '一元函数微分学',
    title: '根的唯一性：端点异号保存在，导数同号保唯一',
    content: String.raw`若 $f$ 在 $[a,b]$ 连续且 $f(a)f(b)<0$，则 $(a,b)$ 内至少有一个零点（零点存在定理）。若还能证明 $f'(x)>0$（或 $<0$）在区间内恒成立，则 $f$ 严格单调，零点至多一个；因此恰有一个。`,
    mnemonic: String.raw`端点异号保“存在”，导数同号保“唯一”；存在 + 单调 = 恰好一个。`,
    example: String.raw`$f(x)=x^3+x-1$：$f(0)=-1,f(1)=1$，且 $f'(x)=3x^2+1>0$，所以 $(0,1)$ 内恰有一个零点，进而在 $\mathbb R$ 上唯一。`,
    caution: String.raw`存在定理要求闭区间连续且端点异号；单调性必须证明，不能用“看起来单调”。`,
    keywords: ['零点存在定理', '根的唯一性', '单调性'], difficulty: 2
  },
  {
    subject: 'math', chapter: '导数与微分', category: '一元函数微分学',
    title: '恒等式证明：导数恒为 0 则差为常数',
    content: String.raw`若 $f'(x)=0$ 在区间 $I$ 上恒成立，则 $f(x)=C$；要证两个函数恒等，可证它们的差导数为 0，再取一个点定常数。`,
    mnemonic: String.raw`要证恒等，作差求导；导数全零变常数，代一点定值。`,
    example: String.raw`$(\arcsin x+\arccos x)'=0$，且 $x=0$ 时值为 $\frac\pi2$，故 $\arcsin x+\arccos x=\frac\pi2$。`,
    caution: String.raw`要在同一连续区间上；分段点要检查连续性；仅证导数相同还要用一点对齐常数。`,
    keywords: ['恒等式证明', '导数', 'arcsin'], difficulty: 2
  },
  {
    subject: 'math', chapter: '导数与微分', category: '一元函数微分学',
    title: '拉格朗日中值定理证明不等式：写成 f′(ξ)(b−a)',
    content: String.raw`若 $f$ 在 $[a,b]$ 连续、在 $(a,b)$ 可导，则存在 $\xi\in(a,b)$ 使 $f(b)-f(a)=f'(\xi)(b-a)$。证明不等式时把函数差写成这个形式，再用 $f'$ 的范围放缩。`,
    mnemonic: String.raw`函数差 = 导数中值 × 区间长；证不等式就看导数的上下界。`,
    example: String.raw`$e^b-e^a=e^\xi(b-a)$（$\xi\in(a,b)$）。若 $b>a$，则 $e^a(b-a)<e^b-e^a<e^b(b-a)$。`,
    caution: String.raw`$\xi$ 在 $a,b$ 之间，不是任意点；需要闭区间连续、开区间可导；放缩方向由 $b-a$ 的正负决定。`,
    keywords: ['拉格朗日中值定理', '不等式证明', 'e^x'], difficulty: 3
  },
  {
    subject: 'math', chapter: '导数与微分', category: '一元函数微分学',
    title: '中值定理证明题：从结论反推辅助函数',
    content: String.raw`含 $f'(\xi)$ 的等式常可写为某个 $F'(\xi)=0$：如 $f'(\xi)+g'(\xi)f(\xi)=0$ 取 $F(x)=e^{g(x)}f(x)$；$\xi f'(\xi)+k f(\xi)=0$ 取 $F(x)=x^k f(x)$。先凑原函数，再用罗尔定理。`,
    mnemonic: String.raw`看到 f′、f 混在一起，先找原函数：乘或除积分因子 e^{∫} 或幂函数。`,
    example: String.raw`若 $f(0)=f(1)=0$，证存在 $\xi\in(0,1)$ 使 $\xi f'(\xi)+f(\xi)=0$：取 $F(x)=x f(x)$，$F(0)=F(1)=0$，由罗尔 $F'(\xi)=0$。`,
    caution: String.raw`构造的 F 要满足罗尔/拉格朗日条件（连续、可导、端点相等）；先验证条件再写结论。`,
    keywords: ['辅助函数', '罗尔定理', '中值定理证明'], difficulty: 3
  },
  {
    subject: 'math', chapter: '导数与微分', category: '一元函数微分学',
    title: '用罗尔定理证明拉格朗日中值定理：作弦函数',
    content: String.raw`设 $f$ 在 $[a,b]$ 连续、在 $(a,b)$ 可导，令 $k=\dfrac{f(b)-f(a)}{b-a}$，构造 $F(x)=f(x)-f(a)-k(x-a)$。则 $F(a)=F(b)=0$，由罗尔定理存在 $\xi\in(a,b)$ 使 $F'(\xi)=0$，即 $f'(\xi)=k$。`,
    mnemonic: String.raw`弦斜率 k 减掉：F= f(x)−f(a)−k(x−a)；罗尔得 F'=0，重排即拉格朗日。`,
    example: String.raw`$F(x)=f(x)-f(a)-\frac{f(b)-f(a)}{b-a}(x-a)$ 两端都等于 0，直接套罗尔。`,
    caution: String.raw`减掉的是“弦直线”而不是乱减；$F'(x)=f'(x)-k$；必须先保证连续/可导/端点相等。`,
    keywords: ['罗尔定理', '拉格朗日中值定理', '辅助函数'], difficulty: 2
  },
  {
    subject: 'math', chapter: '导数与微分', category: '一元函数微分学',
    title: '三个常用切线放缩：e^x≥1+x、ln x≤x−1、sin x≤x',
    content: String.raw`对实数 $x$：$e^x\ge1+x$（等号 $x=0$）；对 $x>0$：$\ln x\le x-1$（等号 $x=1$）；对 $x\ge0$：$\sin x\le x$（等号 $x=0$）。证明不等式时也可用导数写差函数、看最小值。`,
    mnemonic: String.raw`指数在切线上方，对数在切线下方，正弦不超过 x。`,
    example: String.raw`$e^{0.1}\ge1.1$；$\ln2\le1$；$\sin0.2\le0.2$。`,
    caution: String.raw`注意取值范围与等号点；$\ln x\le x-1$ 要 $x>0$；这些是常用放缩，不能离开条件乱套。`,
    keywords: ['切线放缩', '不等式证明', 'e^x≥1+x'], difficulty: 2
  },

  {
    subject: 'math', chapter: '函数、极限与连续', category: '极限与连续',
    title: '等价无穷小数轴法：两根数轴记二阶与三阶差',
    content: String.raw`当 $x>0$ 且 $x\to0^+$ 时，五个函数按从小到大排成“数轴”：$\arctan x<\sin x<x<\arcsin x<\tan x$，任意**相邻两格之差**都 $\sim x^3/6$；再加一根二阶数轴：$\ln(1+x)<x<e^x-1$，相邻两格之差都 $\sim x^2/2$。例如 $\tan x-\arcsin x\sim x^3/6$，$e^x-1-\ln(1+x)\sim x^2$。`,
    mnemonic: String.raw`三阶：arctan — sin — x — arcsin — tan，相邻一格 x³/6；二阶：ln(1+x) — x — eˣ−1，相邻一格 x²/2。减得越远，格数相加。`,
    example: String.raw`$x-\sin x\sim x^3/6$；$\sin x-\arctan x\sim x^3/6$；$x-\ln(1+x)\sim x^2/2$；$e^x-1-\ln(1+x)\sim x^2$。`,
    caution: String.raw`数轴顺序按 $x>0$ 记；$x<0$ 时左右顺序反过来，但差值仍带 $x^3$ 的符号，公式两边同乘仍成立。等价替换只能直接用于乘除因子；相减时必须用这些已给差值公式（不能只换成相邻主项）。`,
    keywords: ['数轴法', '等价无穷小', '三阶差', '二阶差'], difficulty: 3
  }
]

function numOf(id) {
  return Number(String(id).split('-').pop())
}

function ordered(tip) {
  return {
    id: tip.id,
    subject: tip.subject,
    chapter: tip.chapter,
    category: tip.category,
    title: tip.title,
    content: tip.content,
    mnemonic: tip.mnemonic,
    example: tip.example,
    caution: tip.caution,
    keywords: tip.keywords,
    difficulty: tip.difficulty,
    source: 'original',
    verified: true
  }
}

const tips = JSON.parse(readFileSync(FILE, 'utf8'))
const allTitles = new Set(tips.map((tip) => tip.title.replace(/\s+/g, '')))
const out = []
const added = []

for (const subject of SUBJECT_ORDER) {
  const existing = tips.filter((tip) => tip.subject === subject).sort((a, b) => numOf(a.id) - numOf(b.id))
  let nextNumber = existing.reduce((max, tip) => Math.max(max, numOf(tip.id)), 0) + 1
  for (const tip of existing) {
    const chapter = tip.chapter || CATEGORY_TO_CHAPTER[subject]?.[tip.category]
    if (!chapter) throw new Error(`${tip.id} 的 category「${tip.category}」没有章节映射`)
    out.push(ordered({ ...tip, chapter }))
  }
  for (const extra of NEW_TIPS.filter((tip) => tip.subject === subject)) {
    const normalized = extra.title.replace(/\s+/g, '')
    if (allTitles.has(normalized)) continue
    allTitles.add(normalized)
    const id = `tip-${subject}-${String(nextNumber).padStart(3, '0')}`
    nextNumber += 1
    out.push(ordered({ id, ...extra }))
    added.push(`${id} [${extra.chapter}] ${extra.title}`)
  }
}

writeFileSync(FILE, `${JSON.stringify(out, null, 2)}\n`, 'utf8')
const counts = Object.fromEntries(SUBJECT_ORDER.map((subject) => [subject, out.filter((tip) => tip.subject === subject).length]))
const chapterCounts = Object.fromEntries(SUBJECT_ORDER.map((subject) => {
  const map = {}
  for (const tip of out.filter((item) => item.subject === subject)) map[tip.chapter] = (map[tip.chapter] || 0) + 1
  return [subject, map]
}))
console.log(JSON.stringify({ total: out.length, counts, chapterCounts, added: added.length, addedTitles: added }, null, 2))
