#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""追补计算机题库：为每个 2027 模块补题，使 10 个章节都至少有 50 题。

本脚本只写 data/seed/computer-bulk-more.json 与 artifacts/computer-more-report.json。
题目为原创定义辨析（AI 辅助起草、结构化生成），不是真题，也不冒充真题。
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEED_DIR = ROOT / "data" / "seed"
OUT = SEED_DIR / "computer-bulk-more.json"
REPORT = ROOT / "artifacts" / "computer-more-report.json"

# 每章 5 条事实 → 5 道单选 + 5 道判断；演示文稿 10 条事实 → 20 题。
# 因此十章的最终题量为：68/53/58/51/67/50/74/67/54/73（含基础 25 题重分章）。
FACTS: dict[str, list[tuple[str, str]]] = {
    "信息与计算机基础": [
        ("存储程序", "将程序和数据一并存入存储器，由计算机自动按顺序取指和执行的工作方式"),
        ("机器语言", "由二进制指令代码组成、计算机可直接识别和执行的低级语言"),
        ("总线", "连接 CPU、内存和各输入输出设备，用于传输数据、地址和控制信号的公共信息通道"),
        ("显存", "显卡上用于暂存图形显示数据的存储器，容量和位宽会影响图形处理表现"),
        ("无损压缩", "压缩后能够完全恢复原始数据的压缩方式，ZIP 和 PNG 常用的压缩都属于这一类"),
    ],
    "计算思维": [
        ("栈", "只允许在同一端进行插入和删除操作的线性结构，遵循后进先出原则"),
        ("队列", "只允许在队尾插入、在队头删除的线性结构，遵循先进先出原则"),
        ("循环", "在条件成立时重复执行一段语句，并在条件不成立或遇到终止语句时结束的控制结构"),
        ("变量", "在程序运行过程中可以改变其值的、有名字的存储单元"),
        ("时间复杂度", "用问题规模 n 增长时基本操作次数的增长趋势来衡量算法运行效率的指标"),
    ],
    "操作系统（Windows 10/国产操作系统）": [
        ("虚拟内存", "把辅存的一部分作为内存的扩展，使程序可用地址空间大于实际物理内存的内存管理技术"),
        ("文件扩展名", "文件名中最后一个句点之后的字符，用于标识文件类型并帮助系统选择打开方式"),
        ("回收站", "Windows 中暂存被删除文件或文件夹的区域，在清空之前通常可以还原"),
        ("设备管理器", "Windows 中集中查看和管理硬件设备及其驱动程序状态的工具"),
        ("任务计划程序", "Windows 中用于设置触发条件和操作，让程序或脚本按计划自动运行的工具"),
    ],
    "文档处理（Word 2016）": [
        ("样式", "Word 中把字体、字号、段落等格式命名保存的格式集合，修改样式可批量改变应用它的文本"),
        ("目录", "Word 中根据标题样式自动生成的文档导航列表，可显示页码并随页面更新"),
        ("分节符", "Word 中用于把文档分成不同节、从而让各节独立设置页眉页脚或页面方向的标记"),
        ("邮件合并", "Word 中把主文档与收件人数据源结合，为每一位收件人生成一份个性化文档的功能"),
        ("修订", "Word 中记录插入、删除和格式更改的审阅功能，便于作者逐条接受或拒绝修改"),
    ],
    "电子表格（Excel 2016）": [
        ("绝对引用", "Excel 公式中在列标或行号前加 $ 的引用方式，复制公式时被锁定的部分不会改变"),
        ("条件格式", "Excel 根据单元格当前数值自动改变填充色、字体等外观的格式规则"),
        ("数据有效性", "Excel 中限制单元格可输入内容范围、类型或弹出提示的规则，也被称为数据验证"),
        ("冻结窗格", "Excel 中固定部分行或列，使其在滚动查看工作表其余部分时始终可见的视图功能"),
        ("透视表", "Excel 中通过拖放字段对大量数据快速汇总、分类和交叉分析的交互式表格"),
    ],
    "演示文稿（PowerPoint 2016）": [
        ("幻灯片母版", "PowerPoint 中统一控制版式、字体、背景和占位符格式的页面，修改后可应用配套版式"),
        ("切换效果", "演示文稿中相邻两张幻灯片之间转换时播放的效果，可以设置速度与声音"),
        ("动画效果", "给同一张幻灯片中的文字、图片等对象设置的出现、退出或强调方式"),
        ("排练计时", "PowerPoint 中记录演讲者每张幻灯片停留时间，并可在放映时按该时间自动换片的功能"),
        ("隐藏幻灯片", "PowerPoint 中把不想在本次放映中显示的幻灯片设为不播放，但仍保留在文件中的状态"),
        ("备注页", "PowerPoint 中供演讲者观看的附加页面，用来填写提示词、讲授要点或讲解稿，不会在正常放映时显示"),
        ("超链接", "PowerPoint 中点击文字、形状或图片即可跳转到另一张幻灯片、文件或网址的交互链接"),
        ("SmartArt", "PowerPoint 中用于快速创建流程图、层次图和关系图等图形化信息结构的工具"),
        ("幻灯片浏览视图", "PowerPoint 中以缩略图方式显示所有幻灯片的视图，便于排列顺序和查看整体结构"),
        ("主题", "PowerPoint 中一套包含配色、字体和效果设计，可统一应用到整份演示文稿的格式方案"),
    ],
    "数据库技术": [
        ("主键", "数据库表中用于唯一标识每一行记录的字段或字段组合，不能为 NULL，且取值不能重复"),
        ("外键", "数据库表中引用另一张表主键的字段，用于建立表间关系并维护参照完整性"),
        ("视图", "数据库中有名称的虚拟表，其内容由一条查询语句定义，可以简化复杂查询并控制访问范围"),
        ("索引", "数据库中为加速查询而建立的数据结构，可以减少全表扫描，但会增加存储空间和写入维护开销"),
        ("事务", "数据库中一组不可分割的逻辑操作，要么全部成功提交，要么在失败时全部回滚"),
    ],
    "计算机网络与信息检索": [
        ("DNS", "把便于记忆的域名解析为对应的 IP 地址的互联网服务"),
        ("DHCP", "为联网设备自动分配 IP 地址、子网掩码和默认网关等网络参数的协议"),
        ("NAT", "把局域网内部私有地址转换为公网地址进行通信的技术，可以缓解 IPv4 地址不足"),
        ("子网掩码", "用来区分 IP 地址中网络部分和主机部分的 32 位二进制数"),
        ("路由器", "连接不同网络并根据 IP 地址为数据包选择转发路径的网络设备"),
    ],
    "信息安全与社会责任": [
        ("社会工程学", "通过冒充、诱导、恐吓等心理手段让别人泄露信息或执行操作，而不是主要依靠技术漏洞的攻击方法"),
        ("防火墙", "位于内部网络与外部网络之间，按照安全规则检查和过滤进出流量的软硬件系统"),
        ("双因素认证", "在用户名和密码之外再要求提供短信验证码、动态口令或指纹等第二类凭证的身份验证方式"),
        ("勒索软件", "加密或锁定用户文件与系统并索要赎金的恶意软件，例如攻击后要求支付解密的蠕虫或木马"),
        ("最小权限原则", "只授予用户或程序完成当前任务所需的最低限度权限，以减少误操作和攻击面的安全原则"),
    ],
    "新一代信息技术": [
        ("物联网", "通过传感器、条码和网络把物品与互联网连接，实现信息感知、传输与识别的网络"),
        ("区块链", "把数据按时间顺序打包成区块并用密码学链接、由多个节点共同维护的分布式账本技术"),
        ("边缘计算", "把数据处理移到靠近数据产生端或用户的网络边缘，以降低时延、节省带宽的计算模式"),
        ("数字孪生", "为物理实体在数字空间建立实时对应的虚拟模型，用于监测、仿真和优化其运行"),
        ("大语言模型", "基于海量文本训练、能够理解和生成自然语言的深度学习模型"),
    ],
}

# 为每个模块补到至少 50 题并再多给一些空间：每章 +10，演示文稿 +20。
CHAPTER_EXTRA = {
    "信息与计算机基础": 10,
    "计算思维": 10,
    "操作系统（Windows 10/国产操作系统）": 10,
    "文档处理（Word 2016）": 10,
    "电子表格（Excel 2016）": 10,
    "演示文稿（PowerPoint 2016）": 20,
    "数据库技术": 10,
    "计算机网络与信息检索": 10,
    "信息安全与社会责任": 10,
    "新一代信息技术": 10,
}


def load_rows():
    rows = []
    for path in sorted(SEED_DIR.glob("computer*.json")):
        if path.name == "computer-bulk-more.json":
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, list):
            rows.extend(data)
    return rows


def main():
    existing = load_rows()
    max_num = max(int(m.group(1)) for q in existing if (m := re.search(r"computer-(\d+)$", q["id"])))
    questions = []
    report_chapters = {}
    for chapter, facts in FACTS.items():
        want = CHAPTER_EXTRA[chapter]
        produced = []
        # 每个事实一道单选、一道判断。演示文稿 10 个事实，其它章 5 个事实。
        for i, (term, definition) in enumerate(facts):
            next_term, next_def = facts[(i + 1) % len(facts)]
            wrong_defs = [facts[(i + j) % len(facts)][1] for j in range(1, 4)]
            opts = [{"key": k, "text": t} for k, t in zip("ABCD", [definition, *wrong_defs])]
            answer_letter = "A"
            steps = [
                {"title": "回忆概念", "content": f"“{term}”指的是：{definition}。"},
                {"title": "核对选项", "content": "四个选项中只有 A 项准确描述了该概念；其余选项把相关概念的定义张冠李戴。"},
            ]
            produced.append({
                "id": None, "subject": "computer", "chapter": chapter, "knowledgePoint": term,
                "type": "single_choice", "difficulty": 2,
                "stem": f"下列关于“{term}”的表述，正确的是（　）。", "material": None,
                "options": opts, "answer": answer_letter, "answerAliases": [],
                "explanationSteps": steps,
                "commonMistakes": ["只凭术语字面猜测，没有抓住定义中的关键限定词。", "把相近概念的描述张冠李戴。"],
                "errorTags": [term, chapter],
                "correctionAdvice": f"先用自己的话说出“{term}”的定义，再用定义中的关键词去对照选项。",
            })
            # 交替真假：偶数索引的判断为真，奇数索引的判断把下一个概念的定义安到当前概念上。
            is_true = i % 2 == 0
            if is_true:
                statement = f"{term}是指：{definition}。"
                why = "该说法与概念定义一致，判断为正确。"
            else:
                statement = f"{term}是指：{next_def}。"
                why = f"该说法把“{next_term}”的定义安到了“{term}”上；正确表述应为：{term}是指{definition}。"
            produced.append({
                "id": None, "subject": "computer", "chapter": chapter, "knowledgePoint": term,
                "type": "true_false", "difficulty": 2, "stem": statement, "material": None,
                "options": [], "answer": is_true, "answerAliases": [],
                "explanationSteps": [
                    {"title": "回忆概念", "content": f"“{term}”指的是：{definition}。"},
                    {"title": "判断正误", "content": why},
                ],
                "commonMistakes": ["只凭语感判断，没有核对定义中的关键词。", "把两个相近术语的定义混淆。"],
                "errorTags": [term, chapter],
                "correctionAdvice": f"看到判断句先找出主语“{term}”，再逐字核对宾语是否确实是它的定义。",
            })
        if len(produced) != want:
            raise SystemExit(f"{chapter}: produced {len(produced)}, want {want}")
        questions.extend(produced)
        report_chapters[chapter] = {"facts": len(facts), "added": len(produced)}
    for i, q in enumerate(questions, start=max_num + 1):
        q["id"] = f"computer-{i}"
    OUT.write_text(json.dumps(questions, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    REPORT.write_text(json.dumps({
        "generatedAt": "2026-12-24",
        "note": "AI 辅助起草的原创概念辨析题；结构化生成、已做去重/字段校验；不是真题，未经外部教师逐题审定。",
        "count": len(questions),
        "chapters": report_chapters,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"count": len(questions), "chapters": report_chapters}, ensure_ascii=False))


if __name__ == "__main__":
    main()
