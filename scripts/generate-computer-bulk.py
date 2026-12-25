#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成山东 2027 计算机基础新增 480 题（原创）。

只读 data/seed/computer.json（用于去重），只写 data/seed/computer-bulk.json 与
artifacts/computer-bulk-report.json。不读取/修改正式题库。

设计：
  * 十模块按配额生成，最终 computer-26 … computer-505 连续编号；
  * 概念题来自结构化「术语—描述」表，用定义→术语、术语—描述配对、判断、
    填空、多选等不同题型考察不同条目，避免只做换序；
  * 进制/补码/图像/音频/单位/Excel/网络/数据库等计算题在生成时即复算；
  * SQL 题在 SQLite 内存库实际执行，代码题实际用 Python / Node 运行，
    运行结果才进入选项；校验脚本会再次独立执行。
"""
from __future__ import annotations

import json
import ipaddress
import math
import os
import random
import re
import shutil
import sqlite3
import subprocess
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEED_PATH = ROOT / "data" / "seed" / "computer.json"
OUT_PATH = ROOT / "data" / "seed" / "computer-bulk.json"
REPORT_PATH = ROOT / "artifacts" / "computer-bulk-report.json"

rng = random.Random(20261223)
questions: list[dict] = []
CHECKS: list[dict] = []          # 每项 {qid, kind, ...}，qid 稍后回填
_check_by_obj: dict[int, list[dict]] = {}

CHAPTERS = [
    ("信息与计算机基础", 55),
    ("计算思维", 40),
    ("操作系统（Windows 10/国产操作系统）", 45),
    ("文档处理（Word 2016）", 40),
    ("电子表格（Excel 2016）", 55),
    ("演示文稿（PowerPoint 2016）", 30),
    ("数据库技术", 60),
    ("计算机网络与信息检索", 55),
    ("信息安全与社会责任", 40),
    ("新一代信息技术", 60),
]
CHAPTER_COUNT = dict(CHAPTERS)
MODULE_TAG = {
    "信息与计算机基础": "信息与计算机基础",
    "计算思维": "计算思维",
    "操作系统（Windows 10/国产操作系统）": "操作系统",
    "文档处理（Word 2016）": "Word 2016",
    "电子表格（Excel 2016）": "Excel 2016",
    "演示文稿（PowerPoint 2016）": "PowerPoint 2016",
    "数据库技术": "数据库技术",
    "计算机网络与信息检索": "计算机网络与信息检索",
    "信息安全与社会责任": "信息安全与社会责任",
    "新一代信息技术": "新一代信息技术",
}
TYPE_LABELS = {
    "single_choice": "单选题",
    "multiple_choice": "多选题",
    "true_false": "判断题",
    "fill_blank": "填空题",
}


def _trim(text: str, n: int = 90) -> str:
    text = str(text).replace("\n", " ")
    return text if len(text) <= n else text[: n - 1] + "…"


def _dedupe(items):
    seen = set()
    out = []
    for item in items:
        if item not in seen:
            seen.add(item)
            out.append(item)
    return out


def _add_question(typ, ch, kp, diff, stem, material, options, answer, aliases,
                  steps, mistakes, tags, advice):
    assert ch in CHAPTER_COUNT, ch
    assert typ in TYPE_LABELS, typ
    assert 1 <= diff <= 5
    assert isinstance(stem, str) and stem.strip()
    assert material is None or isinstance(material, str)
    assert len(stem) <= 12000 and (material is None or len(material) <= 12000)
    assert isinstance(aliases, list)
    assert len(set(aliases)) == len(aliases)
    assert len(steps) >= 2, (kp, stem, steps)
    for step in steps:
        assert set(step) == {"title", "content"}
        assert 1 <= len(step["title"]) <= 120
        assert 1 <= len(step["content"]) <= 8000, (kp, len(step["content"]))
    mistakes = _dedupe([str(x) for x in mistakes if str(x).strip()])
    assert len(mistakes) >= 2, (kp, mistakes)
    for m in mistakes:
        assert len(m) <= 1000
    tags = _dedupe([str(x) for x in tags if str(x).strip()])
    assert len(tags) >= 2, (kp, tags)
    for t in tags:
        assert len(t) <= 40, t
    assert isinstance(advice, str) and advice.strip() and len(advice) <= 4000
    assert len(kp) <= 80 and len(ch) <= 80
    q = {
        "id": None,
        "subject": "computer",
        "chapter": ch,
        "knowledgePoint": kp,
        "type": typ,
        "difficulty": diff,
        "stem": stem,
        "material": material,
        "options": options,
        "answer": answer,
        "answerAliases": aliases,
        "explanationSteps": steps,
        "commonMistakes": mistakes,
        "errorTags": tags,
        "correctionAdvice": advice,
    }
    questions.append(q)
    return q


def _check(q, kind, **kwargs):
    rec = {"qid": None, "_q": q, "kind": kind}
    rec.update(kwargs)
    CHECKS.append(rec)
    return q


def _step(title, content):
    return {"title": title, "content": content}


def _base_tags(ch, kp, extra):
    return _dedupe([kp, MODULE_TAG[ch], *extra])


def _default_advice(kp, extra=""):
    return (f"先把“{kp}”的核心定义或规则用自己的话写出来，再对照题干逐项核对条件；"
            f"遇到相近概念时列出至少一个区别关键词，避免只凭印象作答。{extra}").strip()


def _default_mistakes(typ, kp, wrong_texts=(), correct_texts=()):
    if typ == "single_choice":
        ms = [f"误选“{_trim(t)}”，没有把选项与题干限定条件逐项核对。" for t in wrong_texts[:2]]
    elif typ == "multiple_choice":
        ms = [f"漏选：没有把“{_trim(t)}”识别为正确项。" for t in correct_texts[:1]]
        ms += [f"多选：把“{_trim(t)}”误判为正确项。" for t in wrong_texts[:1]]
    elif typ == "true_false":
        ms = [f"对“{kp}”的规则记忆不准确，把题干说法判反。",
              "没有逐句核对题干中的限定词，把“一定/必须/只能”等绝对化表述忽略掉。"]
    else:
        ms = ["只凭语义相近就填写，没有使用题目要求的规范术语。",
              f"对“{kp}”的表述记忆模糊，把相关概念混用。"]
    if len(ms) < 2:
        ms.append("没有结合教材定义逐项核对，凭语感作答。")
    return _dedupe(ms)[:3]


def sc(ch, kp, diff, stem, correct, wrongs, *, steps, material=None,
       mistakes=None, tags=None, advice=None, checks=None):
    """单选题；正确项与干扰项都会打乱，answer 取打乱后的字母。"""
    texts = [correct] + list(wrongs)
    assert len(texts) >= 4, (kp, stem)
    assert len(texts) <= 6
    assert len(set(texts)) == len(texts), (kp, texts)
    order = list(texts)
    rng.shuffle(order)
    options = [{"key": chr(65 + i), "text": t} for i, t in enumerate(order)]
    letter = next(o["key"] for o in options if o["text"] == correct)
    steps = list(steps) + [_step("核对作答", f"逐项核对后，正确选项为 {letter}。")]
    if mistakes is None:
        mistakes = _default_mistakes("single_choice", kp, wrong_texts=wrongs, correct_texts=[correct])
    if tags is None:
        tags = _base_tags(ch, kp, ["概念辨析"])
    if advice is None:
        advice = _default_advice(kp)
    q = _add_question("single_choice", ch, kp, diff, stem, material, options, letter, [],
                      steps, mistakes, tags, advice)
    for c in checks or []:
        _check(q, **c)
    return q


def mc(ch, kp, diff, stem, correct, wrongs, *, steps, material=None,
       mistakes=None, tags=None, advice=None, checks=None):
    """多选题；correct 为至少 2 个正确项文本，wrongs 为 1–2 个干扰项文本。"""
    correct = list(correct)
    wrongs = list(wrongs)
    assert len(correct) >= 2
    assert 4 <= len(correct) + len(wrongs) <= 6
    texts = correct + wrongs
    assert len(set(texts)) == len(texts), (kp, texts)
    order = list(texts)
    rng.shuffle(order)
    options = [{"key": chr(65 + i), "text": t} for i, t in enumerate(order)]
    answer = sorted(o["key"] for o in options if o["text"] in correct)
    assert len(answer) >= 2
    steps = list(steps) + [_step("核对作答", f"符合题意的选项为 {'、'.join(answer)}。")]
    if mistakes is None:
        mistakes = _default_mistakes("multiple_choice", kp, wrong_texts=wrongs, correct_texts=correct)
    if tags is None:
        tags = _base_tags(ch, kp, ["多选题"])
    if advice is None:
        advice = _default_advice(kp, "多选题要对每个选项单独判断，不能找到一个正确项就停止。")
    q = _add_question("multiple_choice", ch, kp, diff, stem, material, options, answer, [],
                      steps, mistakes, tags, advice)
    for c in checks or []:
        _check(q, **c)
    return q


def tf(ch, kp, diff, statement, answer, *, steps, material=None,
       mistakes=None, tags=None, advice=None, checks=None):
    assert isinstance(answer, bool)
    steps = list(steps) + [_step("作出判断", f"因此，题干中的说法{'正确' if answer else '错误'}。")]
    if mistakes is None:
        mistakes = _default_mistakes("true_false", kp)
    if tags is None:
        tags = _base_tags(ch, kp, ["判断题"])
    if advice is None:
        advice = _default_advice(kp, "判断题要找出绝对化措辞和限定条件，再判断其是否成立。")
    q = _add_question("true_false", ch, kp, diff, statement, material, [], answer, [],
                      steps, mistakes, tags, advice)
    for c in checks or []:
        _check(q, **c)
    return q


def fill(ch, kp, diff, stem, answer, *, steps, aliases=None, material=None,
         mistakes=None, tags=None, advice=None, checks=None):
    assert isinstance(answer, str) and answer.strip() and len(answer) <= 500
    aliases = _dedupe(list(aliases or []))
    assert answer not in aliases
    steps = list(steps) + [_step("写出答案", f"因此应填：{answer}。")]
    if mistakes is None:
        mistakes = _default_mistakes("fill_blank", kp)
    if tags is None:
        tags = _base_tags(ch, kp, ["填空题"])
    if advice is None:
        advice = _default_advice(kp, "填空题要写题目要求的规范术语或数值，不要写解释性长句。")
    q = _add_question("fill_blank", ch, kp, diff, stem, material, [], answer, aliases,
                      steps, mistakes, tags, advice)
    for c in checks or []:
        _check(q, **c)
    return q


# ---------------------------------------------------------------------------
# 概念题自动生成器：把「术语—描述」表转成不同题型
# ---------------------------------------------------------------------------

def _mix_other_terms(table, idx, k=3):
    pool = [j for j in range(len(table)) if j != idx]
    picked = rng.sample(pool, k)
    return picked


def concept_desc_sc(ch, table, idx, context, *, diff=2, prefix=""):
    """给出描述，选术语。table 为 [(term, desc), ...]。"""
    term, desc = table[idx]
    other_idx = _mix_other_terms(table, idx, 3)
    distractors = [table[j][0] for j in other_idx]
    stem = f"{prefix}“{desc}”描述的是（　）。"
    steps = [
        _step("提取描述要点", f"题干给出的关键含义是：{desc}"),
        _step("匹配术语", f"这一定义对应的规范术语是“{term}”，而不是其他相近概念。"),
    ]
    mistakes = [
        f"误选“{distractors[0]}”，没有抓住描述中的功能或适用对象。",
        f"把“{term}”与“{distractors[1]}”的特点混在一起，只凭字面印象判断。",
    ]
    q = sc(ch, term, diff, stem, term, distractors, steps=steps, mistakes=mistakes,
           tags=_base_tags(ch, term, [context]),
           advice=f"复习“{term}”时先抓住定义中的核心动词和适用对象；再与“{distractors[0]}”“{distractors[1]}”等相近术语作对比。")
    return q


def concept_pair_sc(ch, table, idxs, context, *, diff=2, prefix=""):
    """四个术语的“术语—描述”配对，只有一个选项对应正确。"""
    assert len(idxs) == 4 and len(set(idxs)) == 4
    group = [table[i] for i in idxs]
    correct_pos = rng.randrange(4)
    # 选项按术语顺序排列，再整体打乱；除正确项外，把后面的描述轮换给前一个术语。
    option_pairs = []
    for pos, (term, desc) in enumerate(group):
        if pos == correct_pos:
            option_pairs.append((term, desc))
        else:
            option_pairs.append((term, group[(pos + 1) % 4][1]))
    order = list(range(4))
    rng.shuffle(order)
    options_texts = [f"{option_pairs[i][0]}——{option_pairs[i][1]}" for i in order]
    correct_text = f"{group[correct_pos][0]}——{group[correct_pos][1]}"
    assert options_texts.count(correct_text) == 1
    wrong_pairs = [option_pairs[pos] for pos in range(4) if pos != correct_pos]
    stem = (f"{prefix}围绕“{'、'.join(t for t, _ in group)}”四个术语，"
            f"下列“术语——描述”对应正确的是（　）。")
    steps = [
        _step("定位正确配对",
              f"“{group[correct_pos][0]}”的准确含义是：{group[correct_pos][1]}，"
              f"与选项中的表述一致。"),
        _step("核对错配",
              f"其余三项都把术语与另一术语的描述搭配，例如“{wrong_pairs[0][0]}”被配成了"
              f"“{wrong_pairs[0][1]}”，与它的定义不符。"),
    ]
    mistakes = [
        f"把“{wrong_pairs[0][0]}”解释成“{wrong_pairs[0][1]}”，没有核对术语的真正含义。",
        "只记得描述的大意，把同一组中两个术语的功能或适用对象对调。",
    ]
    q = sc(ch, context, diff, stem, correct_text,
           [t for t in options_texts if t != correct_text], steps=steps,
            mistakes=mistakes, tags=_base_tags(ch, context, ["术语对应", "概念辨析"]))
    return q


def concept_tf(ch, table, i, j, answer, context, *, diff=2, prefix=""):
    """i 是题干术语，j 是描述来源；answer=False 时 j != i，属于张冠李戴。"""
    term_i, desc_i = table[i]
    term_j, desc_j = table[j]
    assert (i == j) == answer
    stem = f"{prefix}判断：{term_i}是指{desc_j}。"
    if answer:
        steps = [
            _step("对照定义", f"“{term_i}”的规范含义是：{desc_i}，与题干表述一致。"),
            _step("确认判断", "题干没有偷换术语或改变适用条件，因此该说法正确。"),
        ]
        mistakes = [
            f"把“{term_i}”的定义与相近概念对调，误判为错误。",
            "忽略题干中的限定条件，把本来正确的表述判错。",
        ]
    else:
        steps = [
            _step("还原正确定义", f"“{term_i}”的规范含义是：{desc_i}。"),
            _step("定位错配",
                  f"题干给的是“{term_j}”的描述：{desc_j}。把两个术语混淆才会认为题干正确，"
                  f"故该说法错误。"),
        ]
        mistakes = [
            f"把“{term_i}”与“{term_j}”混为一谈，误判为正确。",
            f"只看到熟悉的短语就下结论，没有核对“{term_i}”的完整定义。",
        ]
    q = tf(ch, term_i, diff, stem, answer, steps=steps, mistakes=mistakes,
           tags=_base_tags(ch, context, ["判断题", "概念辨析"]))
    return q


def concept_fill(ch, table, idx, context, *, diff=2, prefix="", aliases=None):
    term, desc = table[idx]
    stem = f"{prefix}“{desc}”对应的规范术语是 ______。"
    other = table[_mix_other_terms(table, idx, 1)[0]][0]
    steps = [
        _step("抓住描述", f"题干中的关键信息是：{desc}。"),
        _step("确定术语", f"符合这一含义的规范术语是“{term}”，应填入空格。"),
    ]
    mistakes = [
        "只写出对术语的口语化解释，没有填写规范名称。",
        f"把“{term}”与“{other}”混用，填成了另一个术语。",
    ]
    q = fill(ch, term, diff, stem, term, aliases=aliases, steps=steps, mistakes=mistakes,
             tags=_base_tags(ch, context, ["填空题", "概念辨析"]))
    return q


def concept_multi(ch, table, idxs, correct_idxs, context, *, diff=3, prefix=""):
    """5 个术语—描述配对，选出所有正确配对。correct_idxs 是 table 下标集合。"""
    assert len(idxs) == 5 and len(set(idxs)) == 5
    correct_set = set(correct_idxs)
    assert len(correct_set) >= 2
    option_text = {}
    correct_texts = []
    wrong_texts = []
    for pos, idx in enumerate(idxs):
        term, desc = table[idx]
        if idx in correct_set:
            text = f"{term}——{desc}"
            correct_texts.append(text)
        else:
            # 与循环中的下一个术语的描述配对，保证是错误的张冠李戴。
            other_desc = table[idxs[(pos + 1) % 5]][1]
            text = f"{term}——{other_desc}"
            wrong_texts.append(text)
        option_text[idx] = text
    terms = "、".join(table[i][0] for i in idxs)
    stem = (f"{prefix}下列关于“{terms}”的术语与描述对应，正确的有（　）。")
    steps = [
        _step("逐项核对正确项",
              "、".join(f"“{table[i][0]}”对应“{table[i][1]}”" for i in idxs if i in correct_set)
              + "，这些对应与规范定义一致。"),
        _step("识别错配项",
              f"其余配对把术语换成了别的术语的描述，例如“{wrong_texts[0]}”并不成立。"),
    ]
    q = mc(ch, context, diff, stem, correct_texts, wrong_texts, steps=steps,
           tags=_base_tags(ch, context, ["多选题", "术语对应"]))
    return q


def _wrong_numbers(correct, candidates, need=3):
    """把候选干扰数转成字符串，保证唯一且不等于正确答案。"""
    out = []
    for c in list(candidates) + [correct + 1, correct - 1, correct + 10, correct - 10,
                                 correct * 2, correct // 2]:
        if c != correct and isinstance(c, int) and str(c) not in out:
            out.append(str(c))
        if len(out) == need:
            break
    assert len(out) == need, (correct, candidates)
    return out


# ===========================================================================
# 一、信息与计算机基础（55）
# ===========================================================================

CH1 = "信息与计算机基础"

C1_TABLE = [
    ("冯·诺依曼体系结构", "以二进制表示数据和指令，把程序和数据预先存入存储器，由控制器按序取指执行"),
    ("运算器", "负责算术运算和逻辑运算的核心部件"),
    ("控制器", "从存储器取出指令、分析指令并产生控制信号，协调各部件工作"),
    ("程序计数器", "存放下一条将要执行指令的地址"),
    ("高速缓冲存储器", "位于 CPU 与主存之间，依据程序访问的局部性缓解两者速度差异"),
    ("随机存取存储器", "CPU 可随机读写、断电后所存信息丢失的易失性存储器"),
    ("只读存储器", "正常工作时只能读取、断电后信息仍不丢失的非易失性存储器，常用于存放固件"),
    ("虚拟内存", "借助外存扩展逻辑地址空间，使程序不必全部装入物理内存即可运行"),
    ("地址总线", "传送 CPU 发出的内存或 I/O 地址信号，其位数影响可寻址空间的大小"),
    ("数据总线", "在 CPU、内存与 I/O 设备之间传送数据，通常可以双向传输"),
    ("控制总线", "传送读/写命令、中断请求、时钟等控制与状态信号"),
    ("字长", "CPU 一次能并行处理的二进制位数，通常等于通用寄存器的宽度"),
    ("主频", "CPU 时钟信号的频率，常用 GHz 或 MHz 表示，反映时钟周期的长短"),
    ("固件", "固化在非易失性存储器中的程序，常负责硬件初始化与基本控制"),
    ("系统软件", "为计算机系统提供基础管理、支撑并营造应用运行环境的软件类别"),
    ("编译程序", "把高级语言源程序整个翻译为目标程序，翻译后程序可独立运行"),
    ("解释程序", "逐条翻译并立即执行源程序语句，通常不生成独立的目标程序"),
    ("汇编语言", "用助记符表示机器指令的低级程序设计语言，需要汇编程序翻译"),
    ("指令", "计算机执行某种操作的命令，通常由操作码和地址码组成"),
    ("位", "计算机中数据的最小单位，只能取 0 或 1 两个值"),
    ("字节", "通常由 8 个二进制位组成的基本存储单位"),
    ("显卡", "负责图形处理并把显示数据输出到显示器的部件"),
    ("固态硬盘", "采用闪存芯片存储数据、没有机械运动部件的外存"),
    ("输入设备", "把外界信息转换为计算机可处理形式的设备，如键盘、鼠标、扫描仪"),
    ("输出设备", "把计算机处理结果呈现给用户的设备，如显示器、打印机、音箱"),
    ("操作系统", "管理计算机硬件与软件资源，并为用户和程序提供接口的系统软件"),
    ("寄存器", "CPU 内部用于暂存操作数、地址或中间结果的高速存储单元"),
    ("总线", "连接 CPU、内存和 I/O 设备并传送信息的一组公共信号线"),
    ("外存", "长期保存程序和数据、断电后信息不丢失的大容量存储设备，如硬盘、U 盘"),
    ("中断", "CPU 暂停当前程序，转去处理紧急事件，处理完后再返回原程序的机制"),
]


def _c1_index(term):
    for i, (t, _) in enumerate(C1_TABLE):
        if t == term:
            return i
    raise KeyError(term)


def build_ch1_calc():
    # ---------- 进制转换 18 题 ----------
    # 二进制 -> 十进制（4）
    for bits in ["10110110", "1100101", "10011100", "101011"]:
        val = int(bits, 2)
        drop_first = int(bits[1:], 2)
        drop_last = int(bits[:-1], 2)
        wrongs = _wrong_numbers(val, [drop_first, drop_last, val ^ 1])
        terms = " + ".join(
            f"{b}×2^{len(bits) - 1 - i}" for i, b in enumerate(bits) if b == "1"
        )
        sc(
            CH1, "二进制转十进制", 1,
            f"与二进制数 {bits}₂ 等值的十进制数是（　）。",
            str(val), wrongs,
            steps=[
                _step("按权展开",
                      "从右向左给二进制位编号，最右一位权值为 2⁰，向左依次为 2¹、2²……，"
                      "只把二进制位为 1 的权值相加。"),
                _step("逐位计算", f"{bits}₂ = {terms} = {val}。"),
            ],
            tags=_base_tags(CH1, "二进制转十进制", ["进制转换", "按权展开"]),
            advice="先把二进制数从右向左标出位权，再挑出各位为 1 的权值相加；算完可用除 2 取余法倒推检查。",
            checks=[{"kind": "expr", "expr": f"int('{bits}', 2)", "expected": val,
                     "desc": f"{bits}₂ → 十进制"}],
        )

    # 十进制 -> 二进制（3）
    for n in [173, 92, 210]:
        bits = format(n, "b")
        trace = []
        x = n
        while x > 0:
            q, r = divmod(x, 2)
            trace.append(f"{x}÷2={q}余{r}")
            x = q
        wrongs = []
        for s in [bits[::-1].lstrip("0") or "0", format(n + 1, "b"), format(n - 1, "b"),
                  format(n * 2, "b")]:
            if s != bits and s not in wrongs:
                wrongs.append(s)
        sc(
            CH1, "十进制转二进制", 1,
            f"十进制数 {n} 转换成二进制数是（　）。",
            bits, wrongs[:3],
            steps=[
                _step("除 2 取余", "用 2 不断除十进制数，记录每次的余数，直到商为 0。"),
                _step("逆序排列", "；".join(trace) +
                      f"。把余数从最后一次到第一次排列，得到 {bits}₂。"),
            ],
            tags=_base_tags(CH1, "十进制转二进制", ["进制转换", "除二取余"]),
            advice="余数要逆序读出；写完用按权展开验算，例如最高位权值应不超过原数。",
            checks=[{"kind": "expr", "expr": f"format({n}, 'b')", "expected": bits,
                     "desc": f"{n} → 二进制"}],
        )

    # 十六进制 -> 十进制（3）
    for hx in ["2A6", "1F4", "4D2"]:
        val = int(hx, 16)
        digit_terms = []
        for i, ch in enumerate(hx):
            d = int(ch, 16)
            exp = len(hx) - 1 - i
            digit_terms.append(f"{d}×16^{exp}")
        sc(
            CH1, "十六进制转十进制", 1,
            f"十六进制数 {hx}₁₆ 转换为十进制数是（　）。",
            str(val), _wrong_numbers(val, [val - 16, val + 16, int(hx[::-1], 16)]),
            steps=[
                _step("按权展开", "十六进制各位的权值是 16 的整数次幂，A～F 分别表示 10～15。"),
                _step("逐位计算", f"{hx}₁₆ = {' + '.join(digit_terms)} = {val}。"),
            ],
            tags=_base_tags(CH1, "十六进制转十进制", ["进制转换", "按权展开"]),
            advice="先把字母换成十进制数字，再按 16 的幂展开；注意 16⁰=1，不要从 16 开始乘。",
            checks=[{"kind": "expr", "expr": f"int('{hx}', 16)", "expected": val,
                     "desc": f"{hx}₁₆ → 十进制"}],
        )

    # 十进制 -> 十六进制（2）
    for n in [300, 175]:
        hx = format(n, "X")
        trace = []
        x = n
        while x > 0:
            q, r = divmod(x, 16)
            ds = format(r, "X")
            trace.append(f"{x}÷16={q}余{ds}")
            x = q
        sc(
            CH1, "十进制转十六进制", 1,
            f"十进制数 {n} 转换成十六进制数是（　）。",
            hx, [format(n + 1, "X"), format(n - 1, "X"), format(n + 16, "X")],
            steps=[
                _step("除 16 取余", "用 16 不断除十进制数，记录余数（10～15 用 A～F 表示），直到商为 0。"),
                _step("逆序读数", "；".join(trace) + f"。把余数逆序排列，得到 {hx}₁₆。"),
            ],
            tags=_base_tags(CH1, "十进制转十六进制", ["进制转换", "除十六取余"]),
            advice="除 16 取余时余数可能大于 9，要马上写成 A～F；最后仍然逆序排列。",
            checks=[{"kind": "expr", "expr": f"format({n}, 'X')", "expected": hx,
                     "desc": f"{n} → 十六进制"}],
        )

    # 二进制 -> 十六进制（1）
    sc(
        CH1, "二进制转十六进制", 2,
        "二进制数 11011010 转换为十六进制数是（　）。",
        "DA", ["DB", "EA", "B4"],
        steps=[
            _step("四位一组", "从低位向高位每 4 位分成一组：1101 1010。"),
            _step("逐组转换", "1101₂=13=D₁₆，1010₂=10=A₁₆，合并得 DA₁₆。"),
        ],
        tags=_base_tags(CH1, "二进制转十六进制", ["进制转换", "四位一组"]),
        advice="从小数点向两侧每 4 位分组，不足补 0；记住 10～15 对应 A～F。",
        checks=[{"kind": "expr", "expr": "format(int('11011010', 2), 'X')", "expected": "DA",
                 "desc": "11011010₂ → 十六进制"}],
    )

    # 十六进制 -> 二进制（1）
    sc(
        CH1, "十六进制转二进制", 2,
        "把十六进制数 5E 的每一位展开为 4 位二进制，结果是（　）。",
        "01011110", ["01011111", "01011100", "00111110"],
        steps=[
            _step("逐位展开", "5₁₆=0101₂，E₁₆=14=1110₂。"),
            _step("顺序拼接", "按原顺序拼接 0101 与 1110，得 01011110₂（也就是 1011110₂）。"),
        ],
        tags=_base_tags(CH1, "十六进制转二进制", ["进制转换", "四位展开"]),
        advice="十六进制一位正好对应四位二进制，E 展开为 1110 而不是 1111；保留每组 4 位便于核对。",
        checks=[{"kind": "expr", "expr": "format(int('5E', 16), '08b')", "expected": "01011110",
                 "desc": "0x5E → 8 位二进制"}],
    )

    # 二进制加法（1）
    sc(
        CH1, "二进制加法", 2,
        "二进制数 1011₂ 与 110₂ 相加，结果的十进制数是（　）。",
        "17", ["16", "18", "13"],
        steps=[
            _step("对齐相加", "按位右对齐：1011₂+0110₂。从最低位加起，满二进一，得 10001₂。"),
            _step("转成十进制", "10001₂=16+1=17；也可先转十进制：11+6=17。"),
        ],
        tags=_base_tags(CH1, "二进制加法", ["进制运算", "满二进一"]),
        advice="先按位对齐、从右向左相加，满 2 进 1；最后把结果转回十进制核对。",
        checks=[{"kind": "expr", "expr": "int('1011', 2) + int('110', 2)", "expected": 17,
                 "desc": "1011₂+110₂"}],
    )

    # 按位与（1）
    sc(
        CH1, "按位与运算", 2,
        "二进制数 10101100 与 01101011 进行按位与（AND）运算，结果的十进制数是（　）。",
        "40", ["47", "172", "100"],
        steps=[
            _step("逐位对齐", "两数都按 8 位对齐：10101100 与 01101011。"),
            _step("按位与并转十进制",
                  "只有对应位同时为 1 结果才为 1，得 00101000₂；"
                  "换算为十进制是 32+8=40。"),
        ],
        tags=_base_tags(CH1, "按位与运算", ["位运算", "逻辑运算"]),
        advice="按位与要同一位对齐，逐列写出结果；常见错误是把逻辑与（&&）的真假当成了位运算。",
        checks=[{"kind": "expr",
                 "expr": "int('10101100', 2) & int('01101011', 2)", "expected": 40,
                 "desc": "10101100 AND 01101011"}],
    )

    # 混合进制相加（2）
    sc(
        CH1, "混合进制转换", 2,
        "计算 101101₂ + 2B₁₆，结果的十进制数是（　）。",
        "88", ["86", "90", "84"],
        steps=[
            _step("统一进制", "101101₂=45，2B₁₆=2×16+11=43。"),
            _step("求和", "45+43=88，所以结果为 88。"),
        ],
        tags=_base_tags(CH1, "混合进制转换", ["进制转换", "计算"]),
        advice="不同进制不能直接按位相加；先统一转为十进制，再计算。",
        checks=[{"kind": "expr",
                 "expr": "int('101101', 2) + int('2B', 16)", "expected": 88,
                 "desc": "101101₂+2B₁₆"}],
    )
    sc(
        CH1, "混合进制转换", 2,
        "计算 27₈ + 1A₁₆，结果的十进制数是（　）。",
        "49", ["47", "51", "53"],
        steps=[
            _step("统一进制", "27₈=2×8+7=23，1A₁₆=1×16+10=26。"),
            _step("求和", "23+26=49，所以结果为 49。"),
        ],
        tags=_base_tags(CH1, "混合进制转换", ["八进制", "十六进制"]),
        advice="看到不同进制的数先别直接相加，分别转成十进制后再求和。",
        checks=[{"kind": "expr",
                 "expr": "int('27', 8) + int('1A', 16)", "expected": 49,
                 "desc": "27₈+1A₁₆"}],
    )

    # ---------- 8 位补码 4 题 ----------
    for bits, val, explanation in [
        ("11010010", -46, "最高位为 1，是负数。按位取反再加 1：11010010 → 00101101 + 1 = 00101110，"
                                  "即十进制的 46，所以原补码表示 -46。"),
        ("10101111", -81, "最高位为 1，是负数。按位取反再加 1：10101111 → 01010000 + 1 = 01010001，"
                                  "即十进制的 81，所以原补码表示 -81。"),
        ("10000000", -128, "最高位为 1，是负数。按位取反再加 1：10000000 → 01111111 + 1 = 10000000，"
                                   "即十进制的 128，所以原补码表示 -128（8 位补码的最小值）。"),
    ]:
        unsigned = int(bits, 2)
        others = _wrong_numbers(val, [val + 1, -val, unsigned])
        sc(
            CH1, "补码求真值", 3,
            f"已知一个 8 位二进制补码为 {bits}，它表示的十进制整数是（　）。",
            str(val), others,
            steps=[
                _step("判断正负", "补码的最高位是符号位；最高位为 1 表示负数，不能直接按无符号数读数。"),
                _step("求绝对值", explanation),
            ],
            tags=_base_tags(CH1, "补码求真值", ["补码", "有符号整数"]),
            advice="负数补码求真值：连同符号位按位取反，末位加 1 得到绝对值，再添负号；可用权值法 -128+…复核。",
            checks=[{"kind": "expr", "expr": f"int('{bits}', 2) - 256", "expected": val,
                     "desc": f"8 位补码 {bits} 的真值"}],
        )
    sc(
        CH1, "真值求补码", 3,
        "十进制整数 -37 的 8 位二进制补码是（　）。",
        "11011011", ["11011010", "10100101", "00100101"],
        steps=[
            _step("写出绝对值的二进制", "37=32+4+1=00100101₂，写成 8 位形式为 00100101。"),
            _step("取反加一", "按位取反得 11011010，末位加 1 得 11011011，这就是 -37 的 8 位补码。"),
        ],
        tags=_base_tags(CH1, "真值求补码", ["补码", "负数表示"]),
        advice="负数的补码是对绝对值的二进制“取反加一”；不要忘记把结果写成 8 位，也不要只取反忘了加 1。",
        checks=[{"kind": "expr", "expr": "format((-37) % 256, '08b')", "expected": "11011011",
                 "desc": "-37 的 8 位补码"}],
    )

    # ---------- 数据量 10 题 ----------
    sc(
        CH1, "位图数据量", 2,
        "一幅分辨率为 1024×768、颜色深度为 24 位的未压缩位图图像，其存储容量约为（　）。"
        "（按 1 MB=1024×1024 B 计算）",
        "2.25 MB", ["0.75 MB", "1.5 MB", "3 MB"],
        steps=[
            _step("算像素总数", "1024×768=786432 个像素。"),
            _step("算总字节数", "24 位=3 字节/像素，786432×3=2359296 B。"),
            _step("换算成 MB", "2359296÷(1024×1024)=2.25，所以约为 2.25 MB。"),
        ],
        tags=_base_tags(CH1, "位图数据量", ["图像数据量", "存储容量"]),
        advice="公式：数据量(B)=水平像素数×垂直像素数×颜色深度(位)÷8；最后再按 1024 的幂换算单位。",
        checks=[{"kind": "expr", "expr": "1024*768*24//8/(1024*1024)", "expected": 2.25,
                 "desc": "1024×768×24bit → MiB"}],
    )
    sc(
        CH1, "位图数据量", 2,
        "一幅 640×480 像素、颜色深度为 16 位的未压缩位图图像，其存储容量是（　）。"
        "（按 1 KB=1024 B 计算）",
        "600 KB", ["300 KB", "1200 KB", "4800 KB"],
        steps=[
            _step("算总位数", "640×480×16=4915200 位。"),
            _step("化为字节并换算", "4915200÷8=614400 B，614400÷1024=600 KB。"),
        ],
        tags=_base_tags(CH1, "位图数据量", ["图像数据量", "单位换算"]),
        advice="先把位除以 8 变成字节，再除以 1024 变成 KB；两个 1024 不能只除一次。",
        checks=[{"kind": "expr", "expr": "640*480*16//8//1024", "expected": 600,
                 "desc": "640×480×16bit → KiB"}],
    )
    sc(
        CH1, "位图数据量", 2,
        "一幅 800×600 像素、24 位真彩色的未压缩位图图像，其数据量是多少字节（　）。",
        "1440000", ["144000", "14400000", "240000"],
        steps=[
            _step("确定每像素字节数", "24 位÷8=3 字节/像素。"),
            _step("相乘求字节数", "800×600×3=1440000 B。"),
        ],
        tags=_base_tags(CH1, "位图数据量", ["图像数据量", "字节"]),
        advice="题干问“多少字节”就不要除以 1024；颜色深度是“位”，要先换算成字节。",
        checks=[{"kind": "expr", "expr": "800*600*24//8", "expected": 1440000,
                 "desc": "800×600×24bit → 字节"}],
    )
    sc(
        CH1, "音频数据量", 2,
        "一段时长为 10 秒的未压缩 PCM 音频，采样频率为 44100 Hz、采样深度为 16 位、双声道，"
        "其数据量是多少字节（　）。",
        "1764000", ["882000", "3528000", "441000"],
        steps=[
            _step("明确每秒数据量", "每秒采样 44100 次；每次每声道 16 位=2 字节，双声道再乘 2。"),
            _step("计算总字节数", "44100×2×2×10=1764000 B。"),
        ],
        tags=_base_tags(CH1, "音频数据量", ["PCM", "采样频率"]),
        advice="公式：数据量(B)=采样频率×采样深度(位)×声道数×时长(秒)÷8；别漏乘声道数。",
        checks=[{"kind": "expr", "expr": "44100*16*2*10//8", "expected": 1764000,
                 "desc": "44.1kHz/16bit/双声道/10s"}],
    )
    sc(
        CH1, "音频数据量", 2,
        "一段时长为 20 秒的未压缩 PCM 音频，采样频率为 8000 Hz、采样深度为 8 位、单声道，"
        "其数据量是多少字节（　）。",
        "160000", ["16000", "320000", "1280000"],
        steps=[
            _step("计算每秒字节数", "8000 次/秒×1 字节/次×1 声道=8000 B/s。"),
            _step("乘时长", "8000×20=160000 B。"),
        ],
        tags=_base_tags(CH1, "音频数据量", ["PCM", "单声道"]),
        advice="8 位正好是 1 字节，单声道不用乘 2；写出单位时把“位”和“字节”分清。",
        checks=[{"kind": "expr", "expr": "8000*8*1*20//8", "expected": 160000,
                 "desc": "8kHz/8bit/单声道/20s"}],
    )
    sc(
        CH1, "汉字编码存储", 2,
        "采用 GB2312 编码存储 2000 个汉字，若每个汉字占 2 字节，共需多少字节（　）。",
        "4000", ["2000", "6000", "8000"],
        steps=[
            _step("确认每字字节数", "GB2312 编码中一个汉字占 2 个字节。"),
            _step("相乘", "2000×2=4000 B。"),
        ],
        tags=_base_tags(CH1, "汉字编码存储", ["GB2312", "字节计算"]),
        advice="GB2312 一个汉字固定 2 字节；若题目改为 UTF-8，常用汉字通常占 3 字节，要看清楚编码。",
        checks=[{"kind": "expr", "expr": "2000*2", "expected": 4000, "desc": "2000 个汉字×2 B"}],
    )
    sc(
        CH1, "UTF-8 汉字存储", 2,
        "采用 UTF-8 编码存储 1500 个常用汉字，若每个汉字占 3 字节，共需多少字节（　）。",
        "4500", ["3000", "1500", "6000"],
        steps=[
            _step("确认编码长度", "题目已说明 UTF-8 下每个汉字占 3 字节。"),
            _step("相乘", "1500×3=4500 B。"),
        ],
        tags=_base_tags(CH1, "UTF-8 汉字存储", ["UTF-8", "字节计算"]),
        advice="不同编码下汉字所占字节数不同：GB2312 的汉字通常 2 字节，UTF-8 的常用汉字通常 3 字节，按题干条件计算。",
        checks=[{"kind": "expr", "expr": "1500*3", "expected": 4500, "desc": "1500 个汉字×3 B"}],
    )
    sc(
        CH1, "存储容量单位换算", 1,
        "按 1 GB=1024 MB 换算，2 GB 等于多少 MB（　）。",
        "2048", ["2000", "1024", "4096"],
        steps=[
            _step("明确进率", "GB 到 MB 的进率是 1024。"),
            _step("计算", "2×1024=2048 MB。"),
        ],
        tags=_base_tags(CH1, "存储容量单位换算", ["GB", "MB"]),
        advice="计算机存储容量单位按 2¹⁰=1024 进率换算；不要把 1 GB 当成 1000 MB。",
        checks=[{"kind": "expr", "expr": "2*1024", "expected": 2048, "desc": "2 GB → MB"}],
    )
    sc(
        CH1, "存储容量单位换算", 2,
        "按 1 GB=1024×1024 KB 换算，1.5 GB 等于多少 KB（　）。",
        "1572864", ["1500000", "1536000", "1048576"],
        steps=[
            _step("写出进率", "1 GB=1024 MB，1 MB=1024 KB，所以 1 GB=1024² KB。"),
            _step("乘法计算", "1.5×1024×1024=1572864 KB。"),
        ],
        tags=_base_tags(CH1, "存储容量单位换算", ["GB", "KB"]),
        advice="跨两级单位要乘两次 1024；计算时不要用十进制的 1000 代替 1024。",
        checks=[{"kind": "expr", "expr": "int(1.5*1024*1024)", "expected": 1572864,
                 "desc": "1.5 GB → KB"}],
    )
    sc(
        CH1, "存储容量单位换算", 2,
        "按 1 GB=2³⁰ B 计算，4 GB 的存储空间合多少字节（　）。",
        "4294967296", ["4000000000", "4096000000", "2147483648"],
        steps=[
            _step("确定换算关系", "1 GB=1024³ B=2³⁰ B=1073741824 B。"),
            _step("乘 4", "4×1073741824=4294967296 B。"),
        ],
        tags=_base_tags(CH1, "存储容量单位换算", ["GB", "字节"]),
        advice="记住 1 GB=2³⁰ B；4 GB 是 2³² B，约 42.95 亿字节，别与 4×10⁹ 混淆。",
        checks=[{"kind": "expr", "expr": "4*2**30", "expected": 4294967296,
                 "desc": "4 GB → 字节"}],
    )


def build_ch1_concept():
    # 定义→术语 10 题
    for term in ["运算器", "程序计数器", "虚拟内存", "地址总线", "编译程序",
                 "输入设备", "控制器", "固件", "主频", "操作系统"]:
        concept_desc_sc(CH1, C1_TABLE, _c1_index(term), "计算机基础概念")

    # 术语—描述配对 5 题
    pair_groups = [
        ["只读存储器", "随机存取存储器", "高速缓冲存储器", "固态硬盘"],
        ["冯·诺依曼体系结构", "数据总线", "控制总线", "字节"],
        ["系统软件", "解释程序", "汇编语言", "字长"],
        ["位", "显卡", "输出设备", "指令"],
        ["寄存器", "总线", "外存", "中断"],
    ]
    for g in pair_groups:
        concept_pair_sc(CH1, C1_TABLE, [_c1_index(t) for t in g], "计算机基础概念")

    # 判断题 3 题
    concept_tf(CH1, C1_TABLE, _c1_index("高速缓冲存储器"), _c1_index("高速缓冲存储器"),
               True, "存储体系")
    concept_tf(CH1, C1_TABLE, _c1_index("只读存储器"), _c1_index("随机存取存储器"),
               False, "存储体系")
    concept_tf(CH1, C1_TABLE, _c1_index("地址总线"), _c1_index("数据总线"),
               False, "系统总线")

    # 填空 2 题
    fill(
        CH1, "指令的组成", 1,
        "计算机执行某种操作的命令通常由操作码和 ______ 两部分组成。",
        "地址码",
        aliases=["操作数地址", "地址字段", "地址部分"],
        steps=[
            _step("回忆指令格式", "一条指令通常包括操作码和地址码（或操作数地址）两部分。"),
            _step("区分作用", "操作码指出“做什么”，地址码给出操作数或下一条指令的地址。"),
        ],
        mistakes=["把“操作码”与“地址码”的作用对调，误填操作码。",
                  "只写“操作数”，忽略了指令格式中这部分称为地址码。"],
        tags=_base_tags(CH1, "指令的组成", ["填空题", "指令系统"]),
        advice="记住指令=操作码+地址码：操作码决定操作类型，地址码指出操作数在哪里。",
    )
    concept_fill(CH1, C1_TABLE, _c1_index("中断"), "计算机基础概念")

    # 多选 3 题
    concept_multi(
        CH1, C1_TABLE,
        [_c1_index(t) for t in ["随机存取存储器", "只读存储器", "高速缓冲存储器", "固态硬盘", "虚拟内存"]],
        {_c1_index(t) for t in ["随机存取存储器", "只读存储器", "固态硬盘"]},
        "存储器与存储体系",
    )
    concept_multi(
        CH1, C1_TABLE,
        [_c1_index(t) for t in ["运算器", "控制器", "地址总线", "数据总线", "控制总线"]],
        {_c1_index(t) for t in ["运算器", "控制器", "控制总线"]},
        "CPU 与系统总线",
    )
    concept_multi(
        CH1, C1_TABLE,
        [_c1_index(t) for t in ["系统软件", "固件", "程序计数器", "输入设备", "输出设备"]],
        {_c1_index(t) for t in ["系统软件", "固件", "输入设备"]},
        "计算机软硬件基础",
    )


def build_ch1():
    build_ch1_calc()
    build_ch1_concept()
    assert len([q for q in questions if q["chapter"] == CH1]) == CHAPTER_COUNT[CH1], (
        len([q for q in questions if q["chapter"] == CH1]), CHAPTER_COUNT[CH1]
    )


# ===========================================================================
# 二、计算思维（40）
# ===========================================================================

CH2 = "计算思维"

C2_TABLE = [
    ("算法", "为解决特定问题而设计的由有限个操作步骤组成的有穷指令序列"),
    ("有穷性", "算法必须在执行有限个步骤之后结束，不能无限循环"),
    ("确定性", "算法中每一步都有确定的含义，不会产生二义性"),
    ("输入", "算法可以有零个或多个外部输入，用来提供初始数据"),
    ("输出", "算法至少有一个输出，用来表示求解结果"),
    ("可行性", "算法中每一步都可以通过基本运算在有限时间内完成"),
    ("流程图", "用规定的图形符号、文字说明和流程线表示算法执行过程的图示"),
    ("起止框", "圆角矩形或椭圆形，用来表示算法的开始或结束"),
    ("处理框", "矩形，用来表示赋值、计算等处理步骤"),
    ("判断框", "菱形，用来表示条件判断并根据判断结果选择分支"),
    ("输入输出框", "平行四边形，用来表示数据的输入或输出"),
    ("连接点", "小圆圈，用来把流程图中不同位置但属于同一流程的连线连接起来"),
    ("顺序结构", "各步骤按自上而下的先后次序依次执行，执行完前一步才执行下一步"),
    ("选择结构", "根据条件判断的结果，从两条或多条处理路径中选择一条执行"),
    ("循环结构", "在条件成立时重复执行某些步骤，直到条件不再成立"),
    ("栈", "只允许在表的一端进行插入和删除操作、遵循后进先出原则的线性表"),
    ("队列", "只允许在队尾插入、在队头删除、遵循先进先出原则的线性表"),
    ("线性表", "由有限个同类型数据元素组成的有序序列"),
    ("链表", "用指针域连接结点，结点在内存中不必连续存放的存储结构"),
    ("二叉树", "每个结点最多有两棵子树、且子树有左右之分的树形结构"),
    ("哈希表", "通过散列函数把关键字映射到存储位置以提高查找效率的数据结构"),
    ("时间复杂度", "用问题规模 n 的函数来度量算法运行时间随 n 增长的趋势"),
    ("空间复杂度", "度量算法在运行过程中所需额外存储空间随问题规模增长的趋势"),
    ("冒泡排序", "重复比较相邻元素并把逆序的相邻元素交换，使较大元素逐步移到末尾"),
    ("选择排序", "每一趟从未排序区中选出最小（或最大）元素，放到已排序区的末尾"),
    ("插入排序", "把待排序元素逐个插入到前面已排好序的有序区中的适当位置"),
    ("二分查找", "在有序表中通过不断与中间元素比较来把查找范围缩小一半的查找方法"),
    ("递归", "在函数定义中直接或间接地调用函数自身来求解问题的方法"),
    ("枚举法", "在有限的可能解集合中逐一列举并检验，直到找出满足条件的解"),
    ("分治法", "把一个大问题划分成若干个规模较小的同类子问题，分别求解后再合并结果"),
    ("动态规划", "利用子问题的重叠性质，保存已求得的子问题结果以避免重复计算的算法思想"),
    ("贪心法", "在每一步选择中都采取当前状态下最好或最优的选择，希望得到全局最优解"),
    ("广度优先搜索", "从起点出发，按距离由近到远依次访问相邻结点，通常借助队列实现"),
    ("深度优先搜索", "从起点出发，沿一条路径尽可能深入地访问，无法继续时回溯，通常借助栈或递归实现"),
    ("逻辑与", "只有在两个命题都为真时结果才为真的逻辑运算"),
    ("逻辑或", "只要两个命题中至少一个为真结果就为真的逻辑运算"),
    ("逻辑非", "把真命题变为假、假命题变为真的逻辑运算"),
]


def _c2_index(term):
    for i, (t, _) in enumerate(C2_TABLE):
        if t == term:
            return i
    raise KeyError(term)


def _find_node():
    node = shutil.which("node")
    if node:
        return node, os.environ.copy()
    exe = os.environ.get("DSH_NODE_EXECUTABLE")
    if exe and Path(exe).exists():
        env = os.environ.copy()
        env["ELECTRON_RUN_AS_NODE"] = "1"
        return exe, env
    raise RuntimeError("未找到 Node.js：代码题必须实际运行验证")


def run_python_code(code):
    r = subprocess.run([sys.executable, "-I", "-c", code], capture_output=True,
                       text=True, encoding="utf-8", timeout=30)
    if r.returncode != 0:
        raise RuntimeError(f"Python 运行失败：{r.stderr}")
    return r.stdout.rstrip("\r\n")


def run_js_code(code):
    node, env = _find_node()
    r = subprocess.run([node, "-e", code], capture_output=True, text=True,
                       encoding="utf-8", env=env, timeout=30)
    if r.returncode != 0:
        raise RuntimeError(f"Node 运行失败：{r.stderr}")
    return r.stdout.rstrip("\r\n")


CH2_CODE = [
    {
        "lang": "python", "kp": "Python 循环与条件", "difficulty": 1,
        "code": "total = 0\nfor i in range(1, 8):\n    if i % 2 == 0:\n        total += i\nprint(total)",
        "wrongs": ["16", "28", "10"],
        "steps": [
            ("确定循环范围", "range(1, 8) 生成 1、2、3、4、5、6、7，不含 8。"),
            ("筛选并累加", "其中偶数只有 2、4、6，total 依次加上它们，得到 2+4+6=12。"),
        ],
        "mistakes": ["把 range(1, 8) 误认为包含 8，多加了 8 得到 20。",
                     "把偶数判断写成奇数，累加 1+3+5+7 得到 16。"],
    },
    {
        "lang": "python", "kp": "Python 字符串切片", "difficulty": 2,
        "code": 's = "专升本2027"\nprint(s[3:7], len(s))',
        "wrongs": ["2027 6", "升本20 7", "2027 4"],
        "steps": [
            ("确定长度与下标", "“专升本2027”由 3 个汉字和 4 个数字组成，长度为 7，下标从 0 到 6。"),
            ("执行切片与输出", "s[3:7] 取下标 3、4、5、6 的字符，即“2027”；print 用空格分隔两个值，"
                              "输出“2027 7”。"),
        ],
        "mistakes": ["把切片结束位置 7 当成包含在内，误以为会多取一个字符。",
                     "按一个汉字占 3 个字节计算下标，混淆了字符下标与字节位置。"],
    },
    {
        "lang": "python", "kp": "Python while 循环与整除", "difficulty": 2,
        "code": "n = 1234\ns = 0\nwhile n > 0:\n    s += n % 10\n    n //= 10\nprint(s)",
        "wrongs": ["9", "14", "1234"],
        "steps": [
            ("第一轮", "n=1234，n%10=4，s=4，n=123。"),
            ("后续各轮", "依次取出 3、2、1：s=4+3+2+1=10，n 最终变为 0，循环结束。"),
        ],
        "mistakes": ["把 n % 10 当成取最高位，得到错误结果。",
                     "写成普通的除法 n / 10，使 n 变成小数而无法结束循环。"],
    },
    {
        "lang": "python", "kp": "Python 递归", "difficulty": 2,
        "code": "def f(n):\n    if n <= 1:\n        return 1\n    return n * f(n - 1)\n\nprint(f(5))",
        "wrongs": ["24", "15", "1200"],
        "steps": [
            ("展开递归", "f(5)=5×f(4)，f(4)=4×f(3)，依此类推，边界 f(1)=1。"),
            ("逐层回代", "f(5)=5×4×3×2×1=120。注意 f(1)=1，所以 f(2)=2×1=2。"),
        ],
        "mistakes": ["把累乘误写成累加，得到 5+4+3+2+1=15。",
                     "忽略 n<=1 的边界，继续递归 f(0) 导致递归无法正确终止。"],
    },
    {
        "lang": "python", "kp": "Python 字典操作", "difficulty": 2,
        "code": 'scores = {"A": 80, "B": 75, "C": 90}\nscores["B"] = 85\nprint(sum(scores.values()), scores.get("D", 0))',
        "wrongs": ["245 0", "255 None", "250 0"],
        "steps": [
            ("更新字典值", "scores[\"B\"]=85 把 B 对应的值从 75 改为 85，三个值为 80、85、90。"),
            ("求和并取默认值", "sum(scores.values())=255；键 D 不存在，get(\"D\",0) 返回默认值 0，"
                              "输出“255 0”。"),
        ],
        "mistakes": ["忘记第二次赋值已把 75 改成 85，仍按原值求和使用 245。",
                     "认为 scores.get(\"D\", 0) 会插入键 D 或返回 None，混淆 get 的默认值语义。"],
    },
    {
        "lang": "python", "kp": "Python 集合运算", "difficulty": 2,
        "code": "a = {1, 2, 3, 4}\nb = {3, 4, 5}\nprint(len(a & b), len(a | b))",
        "wrongs": ["2 6", "3 5", "1 4"],
        "steps": [
            ("交集", "a & b 只保留两边都有的元素 {3, 4}，长度为 2。"),
            ("并集", "a | b 合并并去重，得到 {1, 2, 3, 4, 5}，长度为 5。"),
        ],
        "mistakes": ["把 & 当成并集、把 | 当成交集，两个数值写反。",
                     "并集简单相加 4+3=7，没有把重复的 3、4 去重。"],
    },
    {
        "lang": "python", "kp": "Python 列表推导式", "difficulty": 2,
        "code": "nums = [x * x for x in range(1, 6) if x % 2 == 1]\nprint(nums)",
        "wrongs": ["[1, 4, 9, 16, 25]", "[1, 9, 25, 49]", "[2, 4, 6]"],
        "steps": [
            ("筛出奇数", "range(1, 6) 生成 1～5，条件 x % 2 == 1 只留下 1、3、5。"),
            ("平方后成表", "分别平方得到 1、9、25，列表推导式结果打印为 [1, 9, 25]。"),
        ],
        "mistakes": ["忽略 if 条件，把 1～5 全部平方，得到 [1, 4, 9, 16, 25]。",
                     "误以为 range(1, 6) 包含 6，多算出 6 的平方 36。"],
    },
    {
        "lang": "python", "kp": "Python 列表方法", "difficulty": 2,
        "code": "a = [3, 1, 2]\na.sort()\na.append(a.pop(0))\nprint(a)",
        "wrongs": ["[1, 2, 3]", "[2, 3, 1, 3]", "[1, 2, 3, 1]"],
        "steps": [
            ("排序", "a.sort() 原地把列表排成 [1, 2, 3]。"),
            ("弹出并追加", "a.pop(0) 弹出并返回首元素 1，列表变成 [2, 3]；再 append(1)，"
                          "得到 [2, 3, 1]。"),
        ],
        "mistakes": ["把 pop(0) 当成删除最后一个元素，得到对列表尾部的操作。",
                     "认为 a.append(a.pop(0)) 会把 1 留在原位置，列表排序后应当已经改变。"],
    },
    {
        "lang": "javascript", "kp": "JavaScript 循环", "difficulty": 1,
        "code": "let s = 0;\nfor (let i = 1; i <= 6; i++) {\n  s += i * i;\n}\nconsole.log(s);",
        "wrongs": ["21", "36", "90"],
        "steps": [
            ("列出循环值", "i 从 1 到 6，每次累加 i*i。"),
            ("求和", "1+4+9+16+25+36=91。循环条件 i<=6 包含 6。"),
        ],
        "mistakes": ["误把平方和当成 1～6 的和 21。",
                     "以为 i<=6 不包含 6，少加 36 得到 55。"],
    },
    {
        "lang": "javascript", "kp": "JavaScript 数组高阶方法", "difficulty": 2,
        "code": 'const arr = [3, 1, 4, 1, 5];\nconst out = arr.filter(x => x > 2).map(x => x * 2).join("-");\nconsole.log(out);',
        "wrongs": ["6-8-10-", "3-4-5", "6-2-8-2-10"],
        "steps": [
            ("filter 筛选", "arr.filter(x => x > 2) 保留 3、4、5。"),
            ("map 与 join", "每个元素乘 2 得到 6、8、10，join(\"-\") 用连字符连接，输出“6-8-10”。"),
        ],
        "mistakes": ["忘记 filter 会丢掉不满足条件的元素，把原数组全部乘 2。",
                     "把 join 当成普通拼接字符串，误以为会保留末尾多余的连字符。"],
    },
    {
        "lang": "javascript", "kp": "JavaScript 对象遍历", "difficulty": 2,
        "code": "const obj = { a: 2, b: 3 };\nlet total = 0;\nfor (const k in obj) {\n  total += obj[k];\n}\nconsole.log(total, Object.keys(obj).length);",
        "wrongs": ["5 3", "6 2", "a b"],
        "steps": [
            ("for...in 遍历键", "k 依次取键名“a”“b”，obj[k] 分别取到值 2、3。"),
            ("求和并取键数", "total=2+3=5，Object.keys(obj).length=2，console.log 以空格分隔输出“5 2”。"),
        ],
        "mistakes": ["把 for...in 的 k 当成值，误认为会遍历 2、3 并相加两次。",
                     "把 console.log 的多个参数当成字符串直接相连，误选“5 3”或“52”。"],
    },
]


def build_ch2_code():
    for item in CH2_CODE:
        code, lang = item["code"], item["lang"]
        expected = run_python_code(code) if lang == "python" else run_js_code(code)
        assert expected not in item["wrongs"], (item["kp"], expected)
        assert len(item["wrongs"]) == 3
        fence = "python" if lang == "python" else "javascript"
        material = f"```{fence}\n{code}\n```"
        label = "Python" if lang == "python" else "JavaScript"
        steps = [_step(t, c) for t, c in item["steps"]]
        sc(
            CH2, item["kp"], item["difficulty"],
            f"阅读下面关于“{item['kp']}”的 {label} 程序，程序运行后输出（　）。",
            expected, item["wrongs"], material=material, steps=steps,
            mistakes=item["mistakes"],
            tags=_base_tags(CH2, item["kp"], ["代码执行", "程序阅读"]),
            advice=f"阅读 {label} 程序时先写出关键变量的初值与变化过程，再逐轮模拟或把循环展开到边界；"
                    f"特别留意 0/1 起始下标、循环边界和运算符优先级。",
            checks=[{"kind": "code", "language": lang, "code": code,
                     "stdout": expected, "desc": item["kp"]}],
        )


def build_ch2_trace():
    # 1. 二分查找
    sc(
        CH2, "二分查找最坏比较次数", 2,
        "在按升序排列的 512 个元素中采用二分查找，按每次先比较中间元素、未命中就把候选范围"
        "缩小一半的通常实现，最多需要比较多少次（　）。",
        "10", ["8", "9", "11"],
        steps=[
            _step("写出折半关系", "每比较一次，候选范围最多缩小为原来的一半；512=2⁹。"),
            _step("计算判定树高度", "二分查找的判定树最多有 ⌊log₂512⌋+1=9+1=10 层，"
                                 "最坏情况下要比较到最深层的元素。"),
        ],
        tags=_base_tags(CH2, "二分查找最坏比较次数", ["二分查找", "复杂度计算"]),
        advice="记住最坏比较次数为 ⌊log₂n⌋+1（n 为元素个数），也可用 n 的二进制位数快速核对：512 的二进制有 10 位。",
        checks=[{"kind": "expr", "expr": "(512).bit_length()", "expected": 10,
                 "desc": "512 元素二分查找最坏比较次数"}],
    )
    sc(
        CH2, "冒泡排序比较次数", 2,
        "对 20 个元素的数组进行冒泡排序，在最坏情况下（初始完全逆序）共需要比较多少次相邻元素（　）。",
        "190", ["200", "210", "400"],
        steps=[
            _step("按趟统计", "第 1 趟比较 19 次，第 2 趟 18 次……最后一趟 1 次。"),
            _step("求和", "19+18+…+1=20×19÷2=190。"),
        ],
        tags=_base_tags(CH2, "冒泡排序比较次数", ["排序", "复杂度计算"]),
        advice="n 个元素的冒泡排序最坏比较次数为 n(n-1)/2；有“提前结束”优化时只会在已经有序时减少趟数，最坏情况不变。",
        checks=[{"kind": "expr", "expr": "20*(20-1)//2", "expected": 190,
                 "desc": "冒泡排序 n=20 最坏比较次数"}],
    )
    sc(
        CH2, "栈的出栈序列", 2,
        "从空栈开始，依次执行：入栈 A、入栈 B、出栈、入栈 C、入栈 D、出栈、出栈。"
        "依次出栈的元素序列是（　）。",
        "B、D、C", ["B、C、D", "A、B、C", "D、C、B"],
        steps=[
            _step("逐次模拟", "入栈 A、B 后栈顶是 B；第一次出栈得到 B，栈中剩 A。"),
            _step("继续模拟", "再入栈 C、D，栈顶为 D；随后两次出栈依次得到 D、C。故序列为 B、D、C。"),
        ],
        tags=_base_tags(CH2, "栈的出栈序列", ["栈", "后进先出"]),
        advice="做栈题时把栈画成开口向上的容器，只允许在栈顶进出；每执行一步操作就更新栈内元素。",
        checks=[{"kind": "python",
                 "code": "st=[]\nout=[]\nfor op, x in [('push','A'),('push','B'),('pop',None),('push','C'),('push','D'),('pop',None),('pop',None)]:\n    if op=='push': st.append(x)\n    else: out.append(st.pop())\nprint('、'.join(out))",
                 "expected": "B、D、C", "desc": "栈操作模拟"}],
    )
    sc(
        CH2, "队列的队头元素", 2,
        "从空队列开始，依次执行：入队 1、入队 2、入队 3、出队、入队 4、出队。此时队头元素是（　）。",
        "3", ["1", "2", "4"],
        steps=[
            _step("模拟前两次出队", "入队 1、2、3 后出队的是 1；再入队 4，队列为 [2,3,4]。"),
            _step("确定队头", "第二次出队的是 2，此时队列为 [3,4]，队头是 3。"),
        ],
        tags=_base_tags(CH2, "队列的队头元素", ["队列", "先进先出"]),
        advice="队列只在队头删除、队尾插入；把队列从左到右画成队列，每步删除最左、插入最右。",
        checks=[{"kind": "python",
                 "code": "from collections import deque\nq=deque()\nfor x in [1,2,3]: q.append(x)\nq.popleft(); q.append(4); q.popleft()\nprint(q[0])",
                 "expected": "3", "desc": "队列操作模拟"}],
    )
    sc(
        CH2, "真值表行数", 1,
        "含有三个命题变元 p、q、r 的命题公式，其真值表共有多少行（　）。",
        "8", ["3", "6", "9"],
        steps=[
            _step("每个变元两种取值", "每个命题变元有“真、假”两种可能。"),
            _step("乘法原理", "三个变元共有 2×2×2=2³=8 种真值组合，故真值表有 8 行。"),
        ],
        tags=_base_tags(CH2, "真值表行数", ["逻辑运算", "计数"]),
        advice="n 个命题变元的真值表行数为 2ⁿ；不要与变元个数 3 或组合数混淆。",
        checks=[{"kind": "expr", "expr": "2**3", "expected": 8, "desc": "3 个变元的真值组合数"}],
    )
    sc(
        CH2, "满二叉树的叶子结点数", 2,
        "一棵有 31 个结点的满二叉树，其叶子结点数为（　）。",
        "16", ["15", "8", "31"],
        steps=[
            _step("利用满二叉树结点数公式", "满二叉树结点数 n=2^h-1，31=2⁵-1，所以树高 h=5。"),
            _step("求叶子数", "第 5 层全为叶子，叶子数 2^(5-1)=16；也可用 (n+1)/2 计算。"),
        ],
        tags=_base_tags(CH2, "满二叉树的叶子结点数", ["二叉树", "树的性质"]),
        advice="满二叉树的叶子数=(结点总数+1)/2；别把度为 2 的结点个数当作叶子数。",
        checks=[{"kind": "expr", "expr": "(31+1)//2", "expected": 16,
                 "desc": "31 结点满二叉树叶子数"}],
    )
    sc(
        CH2, "递归调用次数", 2,
        "已知递归函数 f(n)：当 n=1 时返回 1，否则返回 n×f(n-1)。调用 f(6) 时，"
        "函数 f 一共被调用多少次（包括最初的调用）（　）。",
        "6", ["5", "7", "720"],
        steps=[
            _step("展开调用链", "f(6)→f(5)→f(4)→f(3)→f(2)→f(1)，边界 n=1 不再递归。"),
            _step("计数", "调用链上的 n 依次为 6、5、4、3、2、1，共 6 次；720 是返回值而不是调用次数。"),
        ],
        tags=_base_tags(CH2, "递归调用次数", ["递归", "计数"]),
        advice="求调用次数时只数函数被调用的层数（含边界调用），不要把递归的返回值与调用次数混为一谈。",
        checks=[{"kind": "python",
                 "code": "calls=[]\ndef f(n):\n    calls.append(n)\n    return 1 if n==1 else n*f(n-1)\nf(6)\nprint(len(calls))",
                 "expected": "6", "desc": "f(6) 递归调用计数"}],
    )
    sc(
        CH2, "循环伪代码跟踪", 2,
        "阅读下面的伪代码，程序结束时输出的 s 值是（　）。",
        "2500", ["4950", "2550", "100"],
        material="```text\ni = 1\ns = 0\nwhile i <= 99:\n    s = s + i\n    i = i + 2\nprint(s)\n```",
        steps=[
            _step("确定取值序列", "i 从 1 开始每次加 2，依次取 1、3、5、…、99，共 50 个数。"),
            _step("用等差数列求和", "s=1+3+5+…+99=(1+99)×50÷2=2500。若误把所有整数相加会得到 4950。"),
        ],
        tags=_base_tags(CH2, "循环伪代码跟踪", ["循环", "等差数列"]),
        advice="循环题先列出前几轮和最后一轮，确认步长与终止条件；再用等差数列公式快速求和。",
        checks=[{"kind": "expr", "expr": "sum(range(1,100,2))", "expected": 2500,
                 "desc": "1+3+…+99"}],
    )
    sc(
        CH2, "无向完全图的边数", 1,
        "5 个顶点的无向完全图共有多少条边（　）。",
        "10", ["5", "20", "25"],
        steps=[
            _step("每个顶点与其余顶点相连", "每个顶点都与另外 4 个顶点相连，产生 5×4=20 个端点计数。"),
            _step("每条边被重复计数一次", "每条边连接两个顶点，所以边数=5×4÷2=10。"),
        ],
        tags=_base_tags(CH2, "无向完全图的边数", ["图", "组合计数"]),
        advice="无向完全图 Kₙ 的边数为 n(n-1)/2；有向完全图则每条无向边对应两条弧。",
        checks=[{"kind": "expr", "expr": "5*4//2", "expected": 10, "desc": "K5 的边数"}],
    )
    sc(
        CH2, "枚举计数", 1,
        "某系统的口令由 4 位数字组成，每一位都可以取 0～9 且允许重复，共有多少种不同口令（　）。",
        "10000", ["1000", "6561", "5040"],
        steps=[
            _step("分步计数", "第 1 位有 10 种选择，第 2 位仍有 10 种，依此类推。"),
            _step("乘法原理", "10×10×10×10=10⁴=10000。若不允许重复且首位不能为 0，才是 9×9×8×7 等。"),
        ],
        tags=_base_tags(CH2, "枚举计数", ["枚举法", "乘法原理"]),
        advice="先看清是否允许重复、有无首位限制；允许重复且每位 10 种选择时总数是 10 的位数次方。",
        checks=[{"kind": "expr", "expr": "10**4", "expected": 10000, "desc": "4 位数字口令数"}],
    )


def build_ch2_concept():
    for term in ["算法", "有穷性", "栈", "二分查找", "哈希表", "递归", "贪心法", "逻辑与"]:
        concept_desc_sc(CH2, C2_TABLE, _c2_index(term), "算法与数据结构概念")
    for g in [
        ["流程图", "起止框", "判断框", "输入输出框"],
        ["队列", "链表", "二叉树", "线性表"],
        ["冒泡排序", "选择排序", "插入排序", "二分查找"],
        ["分治法", "动态规划", "广度优先搜索", "深度优先搜索"],
    ]:
        concept_pair_sc(CH2, C2_TABLE, [_c2_index(t) for t in g], "算法与数据结构概念")
    concept_tf(CH2, C2_TABLE, _c2_index("有穷性"), _c2_index("有穷性"), True, "算法特征")
    concept_tf(CH2, C2_TABLE, _c2_index("栈"), _c2_index("队列"), False, "线性结构")
    concept_tf(CH2, C2_TABLE, _c2_index("时间复杂度"), _c2_index("空间复杂度"), False, "算法分析")
    concept_fill(CH2, C2_TABLE, _c2_index("递归"), "算法与数据结构概念")
    concept_fill(CH2, C2_TABLE, _c2_index("时间复杂度"), "算法与数据结构概念")

    mc(
        CH2, "算法的特征", 2,
        "关于算法的特征，下列说法正确的有（　）。",
        ["有穷性：算法应在执行有限个步骤后结束",
         "确定性：算法中每一步的含义明确，不产生二义性",
         "可行性：算法中的每一步都能通过有限次基本运算完成",
         "算法可以没有输入，但至少应有一个输出"],
        ["算法必须至少有一个输入，否则无法执行"],
        steps=[
            _step("逐项判断", "有穷性、确定性、可行性都是算法的基本特征；算法允许有零个或多个输入，"
                            "但至少有一个输出，这三项以及“可无输入但有输出”的说法都正确。"),
            _step("排除错误项", "“必须至少有一个输入”不成立：例如求 1～100 的和可以不需要外部输入。"),
        ],
        tags=_base_tags(CH2, "算法的特征", ["多选题", "算法特征"]),
        advice="记住算法的五个特征：有穷性、确定性、可行性、零个或多个输入、至少一个输出；注意输入与输出的数量要求不同。",
    )
    mc(
        CH2, "栈与队列", 2,
        "关于栈、队列和线性结构的说法，正确的有（　）。",
        ["栈遵循后进先出原则，只能在栈顶插入和删除",
         "队列遵循先进先出原则，在队尾插入、在队头删除",
         "链表中结点的存储位置不必连续",
         "二叉树的每个结点最多有两棵子树"],
        ["在栈中，先入栈的元素一定先出栈"],
        steps=[
            _step("核对栈与队列", "栈是 LIFO，队列是 FIFO；两者都是操作受限的线性结构，前两条正确，"
                                "“先入栈的元素一定先出栈”与 LIFO 相反。"),
            _step("核对存储与树", "链表用指针连接结点，不必连续存放；二叉树的每个结点最多有两棵子树，"
                                "这两条正确。"),
        ],
        tags=_base_tags(CH2, "栈与队列", ["多选题", "线性结构"]),
        advice="把栈画成只有一个开口的桶、队列画成两端开口的管道；再记住链表不要求连续存储、二叉树的度不超过 2。",
    )


def build_ch2():
    build_ch2_code()
    build_ch2_trace()
    build_ch2_concept()
    assert len([q for q in questions if q["chapter"] == CH2]) == CHAPTER_COUNT[CH2], (
        len([q for q in questions if q["chapter"] == CH2]), CHAPTER_COUNT[CH2]
    )


# ===========================================================================
# 三、操作系统（Windows 10 / 国产操作系统）（45）
# ===========================================================================

CH3 = "操作系统（Windows 10/国产操作系统）"

C3_TABLE = [
    ("桌面", "Windows 10 启动后供用户放置图标、打开程序和窗口的主要工作区域"),
    ("任务栏", "通常位于屏幕底部、包含“开始”按钮、搜索框、任务视图图标和应用图标的横条"),
    ("通知区域", "任务栏右侧显示时钟、网络、音量及后台程序状态图标的区域"),
    ("开始菜单", "单击“开始”按钮或按 Windows 徽标键后出现的程序、设置和文件入口"),
    ("文件资源管理器", "用于浏览磁盘、文件夹和文件，并提供复制、移动、重命名等操作的管理工具"),
    ("此电脑", "文件资源管理器中汇总显示本机磁盘、文件夹和网络位置的入口"),
    ("回收站", "暂时存放从硬盘删除的文件或文件夹、便于需要时还原的系统文件夹"),
    ("库", "把不同位置的文件夹集中显示的逻辑集合，便于统一检索和管理"),
    ("快捷方式", "扩展名为 .lnk、通过链接指向目标程序或文件的小文件"),
    ("文件扩展名", "文件名最后一个点之后的部分，通常用于标识文件类型并关联打开程序"),
    ("只读属性", "设置后文件内容不能直接修改、只能读取的属性"),
    ("隐藏属性", "设置后文件或文件夹在默认设置下不显示在资源管理器中的属性"),
    ("剪贴板", "内存中用于临时存放被复制或剪切的数据、供粘贴操作使用的区域"),
    ("驱动器", "为磁盘分区或移动存储设备分配的盘符，如 C:、D:、E:"),
    ("根目录", "磁盘分区中最顶层的目录，例如 C:\\"),
    ("主文件名", "文件名中最后一个点之前的部分，用于标识文件本体"),
    ("通配符", "在文件名搜索或命令行中表示任意字符或任意长度字符的特殊字符"),
    ("NTFS", "Windows 10 常用的文件系统，支持权限、加密、长文件名和较大的分区容量"),
    ("FAT32", "兼容性好但单个文件最大约 4 GB、不适合存放超大文件的一种文件系统"),
    ("文件路径", "从盘符或根目录开始逐级指明文件所在位置的字符串"),
    ("绝对路径", "从盘符（根目录）开始写起、不依赖当前工作目录的完整路径"),
    ("相对路径", "以当前工作目录为起点表示文件位置的路径"),
    ("系统盘", "安装 Windows 操作系统并存放系统文件的分区，通常为 C 盘"),
    ("设备管理器", "集中查看和管理硬件设备、更新或回滚设备驱动程序的工具"),
    ("磁盘管理", "用于查看磁盘分区、初始化磁盘、更改盘符或压缩分区的工具"),
    ("任务管理器", "用于查看进程、性能和启动项，并可结束无响应程序的工具"),
    ("控制面板", "Windows 10 中集中调整系统设置和打开传统管理工具的入口"),
    ("用户账户控制", "在程序尝试更改系统设置或安装软件时提示管理员确认的安全机制"),
    ("安全模式", "只加载最基本的驱动和服务、用于排查系统故障的启动方式"),
]

C3_DOMESTIC = [
    ("统信 UOS", "统信软件推出、基于 Linux 内核的国产桌面与服务器操作系统，提供统一的桌面环境和应用生态"),
    ("银河麒麟", "麒麟软件推出、基于 Linux 内核并支持多种国产 CPU 平台的国产操作系统"),
    ("鸿蒙", "华为推出、面向全场景多终端协同的分布式操作系统"),
    ("openEuler", "华为主导开源、面向数字基础设施、基于 Linux 内核的操作系统"),
    ("深度 Deepin", "以桌面体验见长、由深度社区和统信推动发展的国产 Linux 发行版"),
    ("中标麒麟", "中标软件推出的国产 Linux 操作系统品牌，常用于桌面和服务器"),
    ("红旗 Linux", "国内较早推出的国产 Linux 操作系统系列"),
    ("龙蜥 Anolis OS", "阿里云等发起的开源 Linux 发行版，面向服务器和云场景"),
]


def _c3_index(term, table=C3_TABLE):
    for i, (t, _) in enumerate(table):
        if t == term:
            return i
    raise KeyError(term)


C3_SHORTCUTS = [
    ("Ctrl+Z", "撤销上一步操作", "在 Windows 10 的大多数应用中", "撤销"),
    ("Ctrl+A", "全选当前窗口或文档中的全部内容", "在 Windows 10 的文件资源管理器或大多数应用中", "全选"),
    ("Win+D", "显示桌面，再次按下可恢复原来打开的窗口", "在 Windows 10 中", "显示或恢复桌面"),
    ("Win+E", "打开文件资源管理器", "在 Windows 10 中", "打开文件资源管理器"),
    ("Win+L", "锁定当前用户并返回登录界面", "在 Windows 10 中", "锁定计算机"),
    ("Alt+Tab", "在打开的应用窗口之间切换", "在 Windows 10 中", "切换已打开的窗口"),
    ("Win+R", "打开“运行”对话框", "在 Windows 10 中", "打开“运行”对话框"),
    ("F2", "重命名选中的文件或文件夹", "在 Windows 10 的文件资源管理器中", "重命名选中的项目"),
    ("Shift+Delete", "永久删除选中的项目而不送入回收站", "在 Windows 10 的文件资源管理器中", "永久删除选中的项目"),
    ("Win+Shift+S", "打开截图和草图，截取屏幕的一部分", "在 Windows 10 中", "截取屏幕的一部分"),
    ("Win+I", "打开“设置”窗口", "在 Windows 10 中", "打开“设置”"),
    ("Win+Tab", "打开任务视图，查看已打开的窗口", "在 Windows 10 中", "打开任务视图"),
    ("Ctrl+X", "剪切选中的内容", "在 Windows 10 的大多数应用中", "剪切选中的内容"),
    ("Ctrl+Y", "重做被撤销的操作", "在 Windows 10 的大多数应用中", "重做被撤销的操作"),
    ("Ctrl+Alt+Delete", "打开包含锁定、切换用户等选项的安全屏幕", "在 Windows 10 中", "打开安全选项屏幕"),
    ("Alt+PrintScreen", "把当前活动窗口的画面复制到剪贴板", "在 Windows 10 中", "截取当前活动窗口到剪贴板"),
]


def _shortcut_by_key(key):
    for k, action, where, short in C3_SHORTCUTS:
        if k == key:
            return action, where, short
    raise KeyError(key)


def build_ch3_shortcuts():
    sc_keys = ["Ctrl+Z", "Ctrl+A", "Win+D", "Win+E", "Win+L", "Alt+Tab",
               "Win+R", "F2", "Shift+Delete", "Win+Shift+S"]
    all_keys = [x[0] for x in C3_SHORTCUTS] + ["Delete", "Ctrl+C", "Ctrl+V", "Ctrl+S", "PrintScreen"]
    for key in sc_keys:
        action, where, short = _shortcut_by_key(key)
        pool = []
        for k in all_keys:
            if k != key and k not in pool:
                pool.append(k)
        rng.shuffle(pool)
        wrongs = pool[:3]
        wrong_reasons = []
        for wk in wrongs:
            try:
                wa = _shortcut_by_key(wk)[0]
            except KeyError:
                wa = "其他功能"
            wrong_reasons.append(f"{wk} 用于{wa}")
        stem = f"{where}，要{action}，可按的快捷键是（　）。"
        sc(
            CH3, "Windows 10 常用快捷键", 1, stem, key, wrongs,
            steps=[
                _step("回忆按键功能", f"{key} 的作用是{action}。"),
                _step("排除干扰组合", "；".join(wrong_reasons) + "，均不是题干要求的功能。"),
            ],
            mistakes=[f"把 {wrongs[0]} 当成了“{short}”的快捷键，实际上它用于{_shortcut_by_key(wrongs[0])[0] if wrongs[0] in all_keys and wrongs[0] in [x[0] for x in C3_SHORTCUTS] else '其他功能'}。",
                      "只记住按键中的一两个字母，没有区分 Ctrl、Alt、Shift 与 Windows 徽标键的组合。"],
            tags=_base_tags(CH3, "Windows 10 常用快捷键", ["快捷键", "Windows 10"]),
            advice="把快捷键按“修饰键+字母”分类记忆，并在 Windows 10 中实际按一遍观察界面变化；注意 Win 键、Ctrl 键和 Alt 键不能混用。",
        )
    for key in ["Ctrl+X", "Ctrl+Y", "Win+Tab"]:
        action, where, short = _shortcut_by_key(key)
        fill(
            CH3, "Windows 10 常用快捷键", 1,
            f"{where}，要{action}，应使用的快捷键是 ______。",
            key,
            aliases=[key.replace("+", "＋"), key.lower()],
            steps=[
                _step("确定操作", f"题干要求的功能是{action}。"),
                _step("写出组合键", f"在 Windows 10 中该操作对应的快捷键是 {key}。"),
            ],
            mistakes=["把 Ctrl 键写成 Alt 键，导致组合键含义改变。",
                      "只写出字母而漏掉修饰键，快捷键不完整。"],
            tags=_base_tags(CH3, "Windows 10 常用快捷键", ["填空题", "快捷键"]),
            advice="填写快捷键时把修饰键和字母写完整，字母不区分大小写，但 Ctrl、Alt、Shift、Win 不能省略或写错。",
        )
    tf(
        CH3, "Windows 10 锁定与注销", 1,
        "在 Windows 10 中，按 Win+L 会锁定当前用户并回到登录界面，原来运行的程序仍保持运行状态。",
        True,
        steps=[
            _step("区分锁定与注销", "Win+L 是锁定，不关闭程序；注销会结束当前用户的会话并关闭其程序。"),
            _step("对照题干", "题干说的是锁定且程序继续运行，与 Windows 10 的行为一致。"),
        ],
        mistakes=["把“锁定”与“注销”混为一谈，误以为按 Win+L 会关闭所有程序。",
                  "把 Win+L 与 Alt+F4 混淆，Alt+F4 是关闭当前活动窗口。"],
        tags=_base_tags(CH3, "Windows 10 锁定与注销", ["快捷键", "判断题"]),
        advice="记住“锁定=留在登录界面但不关闭程序，注销=结束会话并关闭该用户的程序”，可用 Win+L 实际观察。",
    )
    tf(
        CH3, "Windows 10 永久删除", 1,
        "在 Windows 10 中，按 Ctrl+Z 可以永久删除当前选中的文件，被删除的文件不会进入回收站。",
        False,
        steps=[
            _step("还原快捷键作用", "Ctrl+Z 用于撤销上一步操作，不是删除文件。"),
            _step("指出正确的删除方式", "要永久删除而不送入回收站，通常按 Shift+Delete；普通 Delete 一般会把硬盘上的文件送入回收站。"),
        ],
        mistakes=["把 Ctrl+Z 与 Shift+Delete 混淆，误以为 Ctrl+Z 是永久删除。",
                  "忽视“永久删除”这一限定，把普通 Delete 与 Shift+Delete 当成同一操作。"],
        tags=_base_tags(CH3, "Windows 10 永久删除", ["快捷键", "判断题"]),
        advice="区分 Delete（通常进回收站）与 Shift+Delete（永久删除，不进回收站），Ctrl+Z 则是撤销；做判断题先圈出“永久”等限定词。",
    )


def build_ch3_windows():
    # 文件与文件夹管理：6 个定义题
    for term in ["文件资源管理器", "回收站", "快捷方式", "只读属性", "剪贴板", "文件路径"]:
        concept_desc_sc(CH3, C3_TABLE, _c3_index(term), "Windows 10 文件管理", prefix="在 Windows 10 中，")
    # 配对 2 题
    for g in [
        ["桌面", "任务栏", "通知区域", "开始菜单"],
        ["此电脑", "库", "文件扩展名", "主文件名"],
    ]:
        concept_pair_sc(CH3, C3_TABLE, [_c3_index(t) for t in g], "Windows 10 界面与文件概念",
                        prefix="在 Windows 10 中，")
    # 判断 2 题
    concept_tf(CH3, C3_TABLE, _c3_index("快捷方式"), _c3_index("快捷方式"), True,
               "Windows 10 文件管理", prefix="在 Windows 10 中，")
    concept_tf(CH3, C3_TABLE, _c3_index("回收站"), _c3_index("剪贴板"), False,
               "Windows 10 文件管理", prefix="在 Windows 10 中，")
    # 填空 2 题
    concept_fill(CH3, C3_TABLE, _c3_index("通配符"), "Windows 10 文件管理", prefix="在 Windows 10 中，")
    concept_fill(CH3, C3_TABLE, _c3_index("绝对路径"), "Windows 10 文件管理", prefix="在 Windows 10 中，")

    mc(
        CH3, "Windows 10 文件和文件夹操作", 2,
        "关于 Windows 10 中的文件和文件夹，下列说法正确的有（　）。",
        ["从硬盘删除的文件通常先进入回收站，需要时可以还原",
         "把文件的属性设为只读，可以防止内容被意外修改",
         "快捷方式通常以 .lnk 为扩展名，删除快捷方式不会删除目标文件",
         "隐藏文件在文件资源管理器中开启显示隐藏项目后可以看到"],
        ["文件的扩展名相同，说明两个文件的内容一定完全相同"],
        steps=[
            _step("逐项核对文件管理规则", "硬盘删除一般进回收站；只读属性限制修改；.lnk 快捷方式只是链接；"
                                      "隐藏项目可通过“查看”选项卡显示。这些说法都正确。"),
            _step("排除错误项", "扩展名只表示文件类型与默认打开方式，不能保证内容相同，例如两个 .txt 文件内容可以完全不同。"),
        ],
        tags=_base_tags(CH3, "Windows 10 文件和文件夹操作", ["多选题", "文件管理"]),
        advice="把“属性、扩展名、快捷方式、回收站”四个概念分开记：扩展名定类型、属性定权限、快捷方式是指针、回收站只是暂存。",
    )
    mc(
        CH3, "Windows 10 磁盘与文件系统", 2,
        "关于 Windows 10 的文件系统与磁盘管理，下列说法正确的有（　）。",
        ["NTFS 支持文件权限和加密等安全特性",
         "FAT32 分区中的单个文件大小不能超过约 4 GB",
         "格式化分区会清除该分区上的数据",
         "磁盘管理可以为分区更改或分配盘符"],
        ["一块物理硬盘只能划分一个分区"],
        steps=[
            _step("核对文件系统特性", "NTFS 支持权限、加密和较大的分区；FAT32 的单文件上限约为 4 GB，"
                                    "这两个特性常作为区别记忆。"),
            _step("核对磁盘操作", "格式化会重建文件系统并清除该分区数据；磁盘管理可以分配或更改盘符。"
                                "一块物理硬盘可以划分为多个分区，故最后一项错误。"),
        ],
        tags=_base_tags(CH3, "Windows 10 磁盘与文件系统", ["多选题", "磁盘管理"]),
        advice="比较 NTFS 与 FAT32 时抓住权限/加密与单文件 4 GB 上限；分区是针对物理磁盘划分的逻辑区域，一个磁盘可以有多个分区。",
    )

    # 系统工具：3 个定义题
    for term in ["设备管理器", "用户账户控制", "任务管理器"]:
        concept_desc_sc(CH3, C3_TABLE, _c3_index(term), "Windows 10 系统工具",
                        prefix="在 Windows 10 中，")
    # 命令行 2 题
    sc(
        CH3, "Windows 10 命令提示符", 2,
        "在 Windows 10 的命令提示符中，要查看本机所有网络适配器的 IP 地址、子网掩码和默认网关等详细配置，应使用（　）。",
        "ipconfig /all", ["ping", "dir", "tasklist"],
        steps=[
            _step("明确命令用途", "ipconfig 显示 IP 配置，加上 /all 可查看物理地址、DNS 和网关等详细信息。"),
            _step("排除其他命令", "ping 用于测试连通性，dir 列出目录，tasklist 显示进程列表。"),
        ],
        tags=_base_tags(CH3, "Windows 10 命令提示符", ["命令行", "ipconfig"]),
        advice="记住常见命令：ipconfig 看 IP、ping 测连通、tracert 查路由、nslookup 查 DNS、tasklist 看进程、dir 列目录。",
    )
    sc(
        CH3, "Windows 10 命令提示符", 2,
        "在 Windows 10 的命令提示符中，要测试本机到另一台主机的网络连通性，最常用的命令是（　）。",
        "ping", ["ipconfig", "cd", "md"],
        steps=[
            _step("回忆命令功能", "ping 向目标主机发送 ICMP 回显请求并等待应答，用于测试连通性。"),
            _step("排除其他命令", "ipconfig 查看 IP 配置，cd 切换目录，md 创建目录。"),
        ],
        tags=_base_tags(CH3, "Windows 10 命令提示符", ["命令行", "ping"]),
        advice="ping 后接主机名或 IP 地址；若显示“请求超时”只说明 ICMP 应答未收到，不能直接断定对方一定关机。",
    )
    concept_tf(CH3, C3_TABLE, _c3_index("任务管理器"), _c3_index("任务管理器"), True,
               "Windows 10 系统工具", prefix="在 Windows 10 中，")
    mc(
        CH3, "Windows 10 任务管理器", 2,
        "关于 Windows 10 任务管理器，下列说法正确的有（　）。",
        ["可以查看正在运行的进程及其 CPU、内存占用",
         "可以结束无响应的进程或应用程序",
         "可以查看硬件的性能曲线",
         "可以管理开机启动项"],
        ["任务管理器只能查看进程，不能结束任何进程"],
        steps=[
            _step("回忆任务管理器功能", "“进程”选项卡可结束进程，“性能”选项卡查看硬件曲线，"
                                      "“启动”选项卡管理开机启动项。"),
            _step("排除错误项", "“不能结束任何进程”与任务管理器的实际功能相反，错误。"),
        ],
        tags=_base_tags(CH3, "Windows 10 任务管理器", ["多选题", "系统工具"]),
        advice="任务管理器常用功能：查看并结束进程、看性能、管理启动项、查看用户和服务；结束系统关键进程可能影响系统稳定性。",
    )


def build_ch3_domestic():
    for term in ["统信 UOS", "鸿蒙", "openEuler"]:
        concept_desc_sc(CH3, C3_DOMESTIC, _c3_index(term, C3_DOMESTIC), "国产操作系统",
                        prefix="关于国产操作系统，")
    concept_pair_sc(
        CH3, C3_DOMESTIC,
        [_c3_index(t, C3_DOMESTIC) for t in ["银河麒麟", "龙蜥 Anolis OS", "红旗 Linux", "深度 Deepin"]],
        "国产操作系统", prefix="关于国产操作系统，",
    )
    concept_tf(CH3, C3_DOMESTIC, _c3_index("鸿蒙", C3_DOMESTIC),
               _c3_index("鸿蒙", C3_DOMESTIC), True, "国产操作系统",
               prefix="关于国产操作系统，")
    concept_fill(CH3, C3_DOMESTIC, _c3_index("银河麒麟", C3_DOMESTIC), "国产操作系统",
                 prefix="关于国产操作系统，")
    mc(
        CH3, "国产操作系统基础", 2,
        "关于我国自主研发的操作系统，下列说法正确的有（　）。",
        ["统信 UOS 是基于 Linux 内核的国产操作系统",
         "银河麒麟支持多种国产 CPU 平台",
         "openEuler 是华为主导开源的操作系统",
         "鸿蒙面向全场景多终端协同，属于分布式操作系统"],
        ["国产操作系统都必须依赖 Windows 内核才能运行"],
        steps=[
            _step("核对国产系统", "统信 UOS、银河麒麟、openEuler 都属于 Linux 生态的国产操作系统；"
                                "鸿蒙采用分布式设计，面向多终端协同。"),
            _step("排除错误项", "国产系统有自己的内核与生态，并不都依赖 Windows 内核；"
                              "把“自主”理解为“完全不用开源技术”也不准确。"),
        ],
        tags=_base_tags(CH3, "国产操作系统基础", ["多选题", "国产操作系统"]),
        advice="按“厂商—内核/生态—典型特点”整理：统信 UOS、银河麒麟、openEuler 基于 Linux，鸿蒙强调多终端分布式协同，不要与 Windows 混为一谈。",
    )


def build_ch3_calc():
    sc(
        CH3, "簇与文件占用空间", 2,
        "某 NTFS 分区的簇大小为 4 KB（4096 字节），一个文件的大小为 9000 字节。"
        "该文件在这个分区上实际占用多少字节的磁盘空间（　）。",
        "12288", ["8192", "9000", "16384"],
        steps=[
            _step("计算所需簇数", "一个簇放不下 9000 字节，9000÷4096=2.197…，需要向上取整为 3 个簇。"),
            _step("计算占用空间", "3×4096=12288 字节；文件末簇没有被完全利用的空间称为簇内碎片。"),
        ],
        tags=_base_tags(CH3, "簇与文件占用空间", ["磁盘管理", "存储计算"]),
        advice="文件占用空间 = 向上取整(文件大小÷簇大小)×簇大小；文件大小不等于实际占用空间。",
        checks=[{"kind": "expr", "expr": "((9000+4096-1)//4096)*4096", "expected": 12288,
                 "desc": "9000 B 文件、4 KiB 簇的实际占用"}],
    )
    sc(
        CH3, "分页式存储的地址位数", 2,
        "某系统采用 32 位逻辑地址，页面大小为 4 KB。在分页存储管理中，页内偏移地址占多少位（　）。",
        "12", ["10", "16", "20"],
        steps=[
            _step("把页面大小写成 2 的幂", "4 KB=4×1024 B=2¹² B，即一个页面有 2¹² 个编址单位。"),
            _step("确定偏移位数", "页内偏移地址要能区分页面内的 2¹² 个单元，因此占 12 位；"
                               "剩下的 32−12=20 位可作为页号。"),
        ],
        tags=_base_tags(CH3, "分页式存储的地址位数", ["分页存储", "地址计算"]),
        advice="页内偏移位数=log₂(页面大小)；逻辑地址总位数减去偏移位数就是页号位数。注意 1 KB=2¹⁰ B。",
        checks=[{"kind": "expr", "expr": "(4096).bit_length()-1", "expected": 12,
                 "desc": "4 KiB 页面的页内偏移位数"}],
    )


def build_ch3():
    build_ch3_shortcuts()
    build_ch3_windows()
    build_ch3_domestic()
    build_ch3_calc()
    assert len([q for q in questions if q["chapter"] == CH3]) == CHAPTER_COUNT[CH3], (
        len([q for q in questions if q["chapter"] == CH3]), CHAPTER_COUNT[CH3]
    )


# ===========================================================================
# 四、文档处理（Word 2016）（40）
# ===========================================================================

CH4 = "文档处理（Word 2016）"

C4_TABLE = [
    ("功能区", "位于标题栏下方、按选项卡分组汇集命令按钮的区域"),
    ("选项卡", "功能区中按功能分类的标签，如“开始”“插入”“布局”"),
    ("上下文选项卡", "选中图片、表格等对象时才出现的专用选项卡"),
    ("标尺", "显示在文档上方和左侧、用于查看和调整缩进、制表位及页边距的刻度条"),
    ("导航窗格", "用于按标题浏览文档结构、搜索文本或切换页面的窗格"),
    ("样式", "一组已命名的字符格式和段落格式的组合，可快速统一文档外观"),
    ("大纲视图", "以可折叠的标题层级显示文档结构、便于调整章节次序的视图"),
    ("页面视图", "按纸张打印效果显示页面、可编辑页眉页脚等元素的视图"),
    ("阅读视图", "以全屏方式阅读文档、隐藏大多数编辑工具的视图"),
    ("草稿视图", "不显示页眉页脚和图形对象、适合快速录入文字的简化视图"),
    ("分节符", "把文档分成若干节、使各节可独立设置页面方向、页边距和页眉页脚的符号"),
    ("分页符", "强制后续内容从新的一页开始、但不产生新节的符号"),
    ("页眉", "位于每页顶端、可显示标题、页码或单位名称的区域"),
    ("页脚", "位于每页底端、常用来放置页码、日期或版权信息的区域"),
    ("域", "能够随文档内容或设置自动更新的特殊代码，例如页码、目录和交叉引用"),
    ("邮件合并", "将主文档与数据源结合、批量生成多份个性化文档的功能"),
    ("主文档", "邮件合并中存放固定内容和合并域、作为每份文档共同模板的文档"),
    ("数据源", "邮件合并中提供收件人姓名、地址等可变信息的表格或数据库"),
    ("题注", "为图片、表格、公式等对象添加的编号和说明文字"),
    ("脚注", "位于页面底端、用于解释或引用当前页内容的注释"),
    ("尾注", "位于文档末尾或节末尾、对正文进行补充说明的注释"),
    ("目录", "根据标题样式和页码自动生成的文档内容导航列表"),
    ("书签", "为文档中某个位置或选定内容起的名称，可供超链接或交叉引用跳转"),
    ("超链接", "点击后可以跳转到文档其他位置、网页或文件的文本或对象"),
    ("交叉引用", "引用文档中已存在的标题、书签、图表编号等位置并保持关联的字段"),
    ("修订", "记录作者对文档所做的插入、删除和格式修改，便于审阅者接受或拒绝"),
    ("批注", "不直接改动正文、附加在文档旁供作者和审阅者讨论的注释"),
    ("模板", "预先设置好样式、页面布局等内容的文件，新建文档时可作为起点"),
    ("主题", "统一设置文档的字体、颜色和效果的一组格式方案"),
    ("水印", "铺在页面内容后方、通常用来显示“草稿”“机密”等提示的淡化文字或图片"),
    ("文本框", "可自由放置并设置文字环绕方式、用于在页面任意位置排布文字的容器"),
    ("首字下沉", "把段落第一个字符放大并下沉若干行、用于美化排版的一种格式"),
    ("分栏", "把页面中的文字安排成一栏或多栏、可调整栏宽和间距的页面布局"),
    ("制表位", "用于控制按 Tab 键后文本起始位置的水平定位标记"),
    ("段落标记", "显示段落结束位置的格式标记，开启后每个段落末尾显示弯箭头"),
    ("格式刷", "把已选内容的字体、段落等格式复制给其他内容的工具"),
    ("选择性粘贴", "只粘贴剪贴板内容的部分属性（如只粘贴文本或图片）的粘贴方式"),
    ("查找和替换", "按文字或格式查找内容并批量替换为指定文字或格式的功能"),
    ("字数统计", "统计文档的页数、字数、字符数和段落数等信息的工具"),
    ("拼写和语法检查", "检查文档中的拼写与语法问题并在需要时给出修改建议的功能"),
    ("压缩图片", "在保留足够显示质量的前提下减小文档中图片文件大小的功能"),
    ("文字环绕", "设置图片等对象与周围文字之间的排列关系，如嵌入型、四周型等"),
    ("组合", "把多个图形对象合并为一个整体以便同时移动、设置格式的操作"),
    ("重复标题行", "设置表格的第一行或多行在跨页时自动重复出现"),
    ("合并单元格", "把相邻的多个单元格并成一个单元格、常用于复杂表头的操作"),
    ("排序", "按文字、数字或日期对表格内容重新排列的功能"),
    ("公式", "在表格单元格中参与计算的域，如 =SUM(ABOVE) 可对上方单元格求和"),
    ("宏", "用 VBA 等记录或编写、可自动完成一系列操作的程序"),
]


def _c4_index(term):
    for i, (t, _) in enumerate(C4_TABLE):
        if t == term:
            return i
    raise KeyError(term)


def _word_tab_sc(action, tab):
    tabs = ["开始", "插入", "设计", "布局", "引用", "邮件", "审阅", "视图"]
    wrong_tabs = rng.sample([x for x in tabs if x != tab], 3)
    sc(
        CH4, "Word 2016 功能区选项卡", 1,
        f"在 Word 2016 中，要{action}，通常应使用功能区的（　）选项卡。",
        tab, wrong_tabs,
        steps=[
            _step("定位命令", f"在 Word 2016 的功能区中，与“{action}”相关的命令位于“{tab}”选项卡。"),
            _step("排除其他选项卡", f"{'、'.join(wrong_tabs)} 选项卡提供的是其他类型的命令，不是完成该操作的首选位置。"),
        ],
        mistakes=[f"把“{action}”误认为在“{wrong_tabs[0]}”选项卡中。",
                  "只记住命令名称而没有记住功能区选项卡的分组，导致找不到命令。"],
        tags=_base_tags(CH4, "Word 2016 功能区选项卡", ["Word 2016", "功能区", "选项卡"]),
        advice="按“开始做格式、插入加对象、设计改外观、布局调页面、引用加注释、邮件做合并、审阅做校对、视图换看法”来记忆 Word 2016 的选项卡分工。",
    )


def build_ch4():
    # 定义题 7
    for term in ["样式", "导航窗格", "分节符", "邮件合并", "题注", "修订", "域"]:
        concept_desc_sc(CH4, C4_TABLE, _c4_index(term), "Word 2016 文档处理",
                        prefix="在 Word 2016 中，")
    # 配对 3
    for g in [
        ["页面视图", "大纲视图", "阅读视图", "草稿视图"],
        ["页眉", "页脚", "脚注", "尾注"],
        ["目录", "书签", "超链接", "交叉引用"],
    ]:
        concept_pair_sc(CH4, C4_TABLE, [_c4_index(t) for t in g], "Word 2016 文档处理",
                        prefix="在 Word 2016 中，")
    # 功能区选项卡 7
    _word_tab_sc("把当前节的纸张方向设置为横向", "布局")
    _word_tab_sc("把当前节的内容分为两栏排版", "布局")
    _word_tab_sc("在文档开头插入自动生成的目录", "引用")
    _word_tab_sc("给选中的图片添加编号和说明文字（题注）", "引用")
    _word_tab_sc("使用邮件合并批量生成带不同姓名的通知书", "邮件")
    _word_tab_sc("开启修订功能以记录后续的插入和删除", "审阅")
    _word_tab_sc("显示或隐藏编辑窗口上方的水平标尺", "视图")

    # 显式单选 2
    sc(
        CH4, "上下文选项卡", 2,
        "在 Word 2016 中，选中图片后功能区才出现的“图片工具｜格式”选项卡属于（　）。",
        "上下文选项卡", ["常规选项卡", "文件选项卡", "加载项选项卡"],
        steps=[
            _step("判断出现条件", "“图片工具｜格式”只有在选中图片等相应对象时才出现，对象不同出现的工具也不同。"),
            _step("对应概念", "这种随所选对象出现、用于编辑该对象的选项卡称为上下文选项卡。"),
        ],
        tags=_base_tags(CH4, "上下文选项卡", ["Word 2016", "功能区"]),
        advice="看到“选中某对象后才出现”的选项卡，就想到上下文选项卡；它通常嵌在普通选项卡右侧并带有彩色标题。",
    )
    sc(
        CH4, "自动目录与标题样式", 2,
        "在 Word 2016 中，要让文档中的各级标题自动生成到目录中，通常应先给这些标题应用（　）。",
        "标题样式（如“标题 1”“标题 2”）",
        ["手动加粗和放大字号", "超链接", "随机字体颜色"],
        steps=[
            _step("理解目录生成依据", "Word 2016 的自动目录默认按已应用的内置标题样式（或指定的大纲级别）收集条目并生成页码。"),
            _step("排除无效做法", "只手动放大、加粗文字并没有应用标题样式，目录功能无法识别其为标题；超链接和字体颜色也不能替代标题样式。"),
        ],
        tags=_base_tags(CH4, "自动目录与标题样式", ["Word 2016", "目录", "样式"]),
        advice="先应用“标题 1/2/3”等样式，再通过“引用→目录”插入自动目录；手动修改标题外观不会自动进入目录。",
    )

    # 多选 5
    mc(
        CH4, "Word 2016 的文档视图", 2,
        "关于 Word 2016 的文档视图，下列说法正确的有（　）。",
        ["页面视图按打印效果显示页面，可以编辑页眉和页脚",
         "大纲视图按可折叠的标题层级显示文档，便于调整章节次序",
         "阅读视图以全屏方式显示文档，隐藏大多数编辑工具",
         "草稿视图不显示页眉页脚和图片，适合快速录入文字"],
        ["Web 版式视图的显示效果与打印出来的效果完全一致"],
        steps=[
            _step("逐项核对四种视图", "页面视图接近打印效果；大纲视图看标题层级；阅读视图适合全屏阅读；"
                                  "草稿视图最简化。这四项正确。"),
            _step("排除错误项", "Web 版式视图按窗口大小排版，并不保证与打印效果一致，故该项错误。"),
        ],
        tags=_base_tags(CH4, "Word 2016 的文档视图", ["多选题", "视图"]),
        advice="用“页面看打印、大纲调结构、阅读适合看、草稿适合写”区分四种视图；Web 版式视图不是打印预览。",
    )
    mc(
        CH4, "Word 2016 分节符与分页符", 2,
        "关于 Word 2016 中的分节符与分页符，下列说法正确的有（　）。",
        ["分节符可以把文档分成可独立设置页面格式的节",
         "分页符只强制换页，不会产生新的节",
         "删除分节符后，其前后两节会合并为同一节",
         "不同节可以分别设置纸张方向、页边距和页眉页脚"],
        ["插入分页符后，前后两部分就可以分别设置不同的纸张方向"],
        steps=[
            _step("区分两种符号", "分节符划分“节”，节是页面设置的基本单位；分页符只控制换页，不改变节的划分。"),
            _step("核对影响", "删除分节符会把两节合并；不同节可独立设置纸张方向、页边距和页眉页脚。"
                            "所以需要分节符才能分别设置方向，最后一项错误。"),
        ],
        tags=_base_tags(CH4, "Word 2016 分节符与分页符", ["多选题", "页面布局"]),
        advice="记住“分页不分节、分节可独立设置页面格式”；需要同一文档混用横竖页面、不同页眉时，插入分节符。",
    )
    mc(
        CH4, "Word 2016 邮件合并", 2,
        "关于 Word 2016 的邮件合并，下列说法正确的有（　）。",
        ["邮件合并需要主文档和数据源两类文件",
         "合并后的结果可以批量生成多份内容相近但收件人不同的文档",
         "主文档中可插入姓名、地址等合并域",
         "Excel 工作表可以作为邮件合并的数据源"],
        ["邮件合并只能发送电子邮件，不能生成可打印的文档"],
        steps=[
            _step("理解组成与作用", "邮件合并把不变的内容放在主文档、可变的信息放在数据源，通过插入合并域，"
                                  "可以批量生成信件、通知书等；数据源可以是 Word 表格或 Excel 工作表。"),
            _step("排除错误项", "邮件合并的合并结果既可以打印也可以另存，并非只能发送电子邮件；"
                              "最后一项说法错误。"),
        ],
        tags=_base_tags(CH4, "Word 2016 邮件合并", ["多选题", "邮件合并"]),
        advice="把邮件合并分成三步记：准备主文档→连接数据源并插入合并域→完成并合并；主文档放固定内容，数据源放变化信息。",
    )
    mc(
        CH4, "Word 2016 表格操作", 3,
        "关于 Word 2016 的表格操作，下列说法正确的有（　）。",
        ["可以合并单元格，也可以拆分单元格",
         "可以设置表格的标题行在跨页时重复出现",
         "可以按指定列对表格中的文字或数字排序",
         "可以在单元格中使用 =SUM(ABOVE) 等公式进行简单计算"],
        ["Word 表格中的公式只能计算当前单元格的值，不能引用上下左右的数值"],
        steps=[
            _step("核对常用操作", "Word 2016 表格支持合并、拆分单元格，支持排序和重复标题行；"
                                "在“表格工具｜布局”中还可以插入公式，=SUM(ABOVE) 对上方单元格求和。"),
            _step("排除错误项", "单元格公式可以通过 ABOVE、LEFT、RIGHT、BELOW 等位置参数引用相邻单元格，"
                              "“不能引用”的说法错误。"),
        ],
        tags=_base_tags(CH4, "Word 2016 表格操作", ["多选题", "表格"]),
        advice="Word 表格既能排版也能做简单计算；记住 =SUM(ABOVE) 的意义，以及“重复标题行”在表格跨页时的作用。",
    )
    mc(
        CH4, "Word 2016 修订与批注", 2,
        "关于 Word 2016 的修订和批注，下列说法正确的有（　）。",
        ["修订会记录对文档所做的插入、删除和格式修改",
         "审阅者可以对修订选择接受或拒绝",
         "批注是附加在文档旁的讨论意见，不会直接改动正文",
         "在审阅窗格中可以查看文档中的修订和批注"],
        ["接受修订后，原文档中的所有删除内容都会恢复"],
        steps=[
            _step("区分修订与批注", "修订直接记录对正文的增删改，并可被接受或拒绝；批注只是附加意见，不改变正文。"),
            _step("排除错误项", "接受修订后，删除类修订会使相关内容从文档中删除，并不会恢复；"
                              "该说法与“接受修订”的含义相反。"),
        ],
        tags=_base_tags(CH4, "Word 2016 修订与批注", ["多选题", "审阅"]),
        advice="修订是“对正文的修改记录”，批注是“对正文的意见”；接受插入会让插入内容留下，接受删除会让删除生效。",
    )

    # 判断题 8：4 个概念 + 4 个显式
    concept_tf(CH4, C4_TABLE, _c4_index("分页符"), _c4_index("分节符"), False,
               "Word 2016 页面布局", prefix="在 Word 2016 中，")
    concept_tf(CH4, C4_TABLE, _c4_index("分节符"), _c4_index("分节符"), True,
               "Word 2016 页面布局", prefix="在 Word 2016 中，")
    concept_tf(CH4, C4_TABLE, _c4_index("数据源"), _c4_index("主文档"), False,
               "Word 2016 邮件合并", prefix="在 Word 2016 中，")
    concept_tf(CH4, C4_TABLE, _c4_index("修订"), _c4_index("修订"), True,
               "Word 2016 文档审阅", prefix="在 Word 2016 中，")
    tf(
        CH4, "Word 2016 插入分页符", 1,
        "在 Word 2016 中，按 Ctrl+Enter 可以在光标处插入分页符，使后续内容从新的一页开始。",
        True,
        steps=[
            _step("回忆快捷键", "在 Word 2016 中，Ctrl+Enter 是插入分页符的快捷键。"),
            _step("对照题干", "分页符强制后续内容从新的一页开始，题干描述与快捷键作用一致。"),
        ],
        mistakes=["把 Ctrl+Enter 与 Shift+Enter 混淆；Shift+Enter 插入的是手动换行符（软回车），不换页。",
                  "把分页符与分节符混为一谈，认为按 Ctrl+Enter 后可以单独设置下一节的页面方向。"],
        tags=_base_tags(CH4, "Word 2016 插入分页符", ["Word 2016", "快捷键", "判断题"]),
        advice="区分 Enter（新段落）、Shift+Enter（换行）、Ctrl+Enter（分页）和分节符（页面布局新节）；插入后在“开始”中显示编辑标记查看。",
    )
    tf(
        CH4, "Word 2016 草稿视图", 1,
        "在 Word 2016 的草稿视图中，页眉、页脚和图片会按照打印效果完整显示。",
        False,
        steps=[
            _step("回忆草稿视图特点", "草稿视图是简化视图，不显示页眉、页脚和图片，主要用于快速输入和编辑文字。"),
            _step("指出正确视图", "要看打印效果应切换到页面视图；因此题干说法错误。"),
        ],
        mistakes=["把草稿视图与页面视图混淆，误以为草稿视图也按打印效果显示。",
                  "不知道草稿视图会隐藏页眉页脚和图片，只看到文字就以为所有对象都显示了。"],
        tags=_base_tags(CH4, "Word 2016 草稿视图", ["Word 2016", "视图", "判断题"]),
        advice="草稿视图适合写文字，不显示页眉页脚和图片；要检查打印排版，应切换到页面视图。",
    )
    tf(
        CH4, "Word 2016 删除分节符", 2,
        "在 Word 2016 中，删除一个分节符后，它前后两节会合并为同一节。",
        True,
        steps=[
            _step("理解分节符作用", "分节符是节的边界，删除边界后原本分开的两个节就失去分隔。"),
            _step("判断结果", "分节符合并后，前后内容处于同一节，页面设置也随之共用；因此该说法正确。"),
        ],
        mistakes=["认为删除分节符只删除一条不可见的线，不会影响页面布局。",
                  "把分页符当成节边界，误以为删除分节符与普通换页无关。"],
        tags=_base_tags(CH4, "Word 2016 删除分节符", ["Word 2016", "页面布局", "判断题"]),
        advice="分节符是“节的边界”，删除后相邻两节合并；删除前先确认不想保留哪一节特有的纸张方向、页眉页脚等设置。",
    )
    tf(
        CH4, "Word 2016 批注与正文", 1,
        "在 Word 2016 中，插入批注会直接改动正文内容，并在正文中留下永久的修订记录。",
        False,
        steps=[
            _step("区分批注与修订", "批注是附加在文档旁边的注释，不直接修改正文；修订才是对正文增删改的记录。"),
            _step("对照题干", "题干把批注说成会直接改动正文并留下修订记录，混淆了批注与修订，因此错误。"),
        ],
        mistakes=["把批注与修订混为一谈，以为写批注会直接改正文。",
                  "认为只要出现批注就算正文被修改，忽视了批注和修订的区别。"],
        tags=_base_tags(CH4, "Word 2016 批注与正文", ["Word 2016", "批注", "判断题"]),
        advice="批注=旁注意见，不动正文；修订=记录对正文的增删改。想提出修改建议又不想直接改稿时用批注。",
    )

    # 填空题 8
    for term in ["格式刷", "批注", "主题", "制表位", "首字下沉"]:
        concept_fill(CH4, C4_TABLE, _c4_index(term), "Word 2016 文档处理",
                     prefix="在 Word 2016 中，")
    fill(
        CH4, "Word 2016 默认文件格式", 1,
        "在 Word 2016 中，新建并保存普通文档时默认使用的文件扩展名是 ______。",
        ".docx",
        aliases=["docx", "DOCX"],
        steps=[
            _step("回忆默认保存格式", "Word 2016 默认以 Office Open XML 格式保存文档，扩展名为 .docx。"),
            _step("区分其他格式", "旧版 .doc 是兼容格式；.dotx 是模板；.txt 是纯文本，均不是普通文档的默认格式。"),
        ],
        mistakes=["填写成旧版 .doc，误把兼容格式当作默认格式。",
                  "混淆模板扩展名 .dotx 与普通文档扩展名 .docx。"],
        tags=_base_tags(CH4, "Word 2016 默认文件格式", ["Word 2016", "文件格式", "填空题"]),
        advice="Word 2016 默认文档为 .docx，模板为 .dotx；若需要保存宏则使用 .docm 等启用宏的格式。",
    )
    fill(
        CH4, "Word 2016 分页快捷键", 1,
        "在 Word 2016 中，要在光标处插入分页符、让后续内容从新的一页开始，可按 ______ 键。",
        "Ctrl+Enter",
        aliases=["Ctrl＋Enter", "ctrl+enter", "Ctrl+回车"],
        steps=[
            _step("回忆快捷键", "Word 2016 中插入分页符的快捷键是 Ctrl+Enter。"),
            _step("与其他键区分", "Enter 另起一段，Shift+Enter 是手动换行，三者作用不同。"),
        ],
        mistakes=["填写 Shift+Enter，误把换行符当作分页符。",
                  "填写 Alt+Enter，混淆了不同修饰键的功能。"],
        tags=_base_tags(CH4, "Word 2016 分页快捷键", ["Word 2016", "快捷键", "填空题"]),
        advice="记住 Enter 新段、Shift+Enter 换行、Ctrl+Enter 分页；分页符只换页，不会产生可独立设置页面格式的新节。",
    )
    fill(
        CH4, "Word 2016 分节符", 2,
        "在 Word 2016 中，如果想让同一文档中的某一页使用与其他页不同的纸张方向，需要在该页的前后插入 ______。",
        "分节符",
        aliases=["分节符（下一页）", "分节符（连续）"],
        steps=[
            _step("明确页面设置的单位", "Word 的纸张方向、页边距、页眉页脚等页面级设置以“节”为单位。"),
            _step("选择分隔方式", "要单独设置某一页，需用分节符把它划为一个独立的节；普通分页符不能实现。"),
        ],
        mistakes=["填写分页符，误以为换页就能单独设置纸张方向。",
                  "填写换行符或段落标记，混淆了文字换行与页面布局。"],
        tags=_base_tags(CH4, "Word 2016 分节符", ["Word 2016", "页面布局", "填空题"]),
        advice="“同一文档混用横竖页、不同页眉、不同分栏”都先想到分节符；分页符只换页，不能独立设置页面格式。",
    )

    _assert_ch4_count()


def _assert_ch4_count():
    assert len([q for q in questions if q["chapter"] == CH4]) == CHAPTER_COUNT[CH4], (
        len([q for q in questions if q["chapter"] == CH4]), CHAPTER_COUNT[CH4]
    )


# ===========================================================================
# 五、电子表格（Excel 2016）（55）
# ===========================================================================

CH5 = "电子表格（Excel 2016）"

S1_MD = (
    "|  | A | B | C |\n"
    "|---|---|---|---|\n"
    "| 1 | 姓名 | 成绩 | 班级 |\n"
    "| 2 | 张宁 | 88 | 一班 |\n"
    "| 3 | 李洁 | 72 | 一班 |\n"
    "| 4 | 王强 | 59 | 二班 |\n"
    "| 5 | 赵敏 | 93 | 二班 |\n"
    "| 6 | 陈晨 | 缺考 | 一班 |"
)

LOOKUP_MD = (
    "|  | A | B |\n"
    "|---|---|---|\n"
    "| 1 | 编号 | 成绩 |\n"
    "| 2 | A001 | 75 |\n"
    "| 3 | A002 | 88 |\n"
    "| 4 | A003 | 62 |\n"
    "| 5 | A004 | 91 |"
)

EXCEL_FORMULA_ITEMS = [
    # (知识点, 公式, 正确答案, 三个干扰项, 两个步骤, 复算表达式, 期望值, 是否用 S1 表, 难易)
    ("COUNTIF 单条件计数", '=COUNTIF(B2:B6,">=60")', "3", ["2", "4", "5"],
     ["COUNTIF 在 B2:B6 中数数值大于或等于 60 的单元格；“缺考”是文本，不参与数值比较。",
      "满足条件的是 88、72、93，共 3 个；59 不满足，因此结果为 3。"],
     "sum(1 for x in [88,72,59,93] if x>=60)", 3, True, 2),
    ("AVERAGE 忽略文本", "=AVERAGE(B2:B6)", "78", ["70", "62.4", "93"],
     ["AVERAGE 只对数值求平均，会忽略区域中的文本“缺考”和空白单元格，因此参与平均的是 88、72、59、93 四个数。",
      "(88+72+59+93)÷4=312÷4=78。"],
     "int(sum([88,72,59,93])/4)", 78, True, 2),
    ("SUMIF 单条件求和", '=SUMIF(C2:C6,"二班",B2:B6)', "152", ["59", "93", "312"],
     ["SUMIF 在条件区域 C2:C6 中找“二班”，再把对应 B 列的数值相加。",
      "二班对应王强 59、赵敏 93，59+93=152。"],
     "sum(s for s,c in [(88,'一班'),(72,'一班'),(59,'二班'),(93,'二班')] if c=='二班')", 152, True, 2),
    ("COUNTIFS 多条件计数", '=COUNTIFS(C2:C6,"一班",B2:B6,">=60")', "2",
     ["1", "3", "4"],
     ["COUNTIFS 要求同时满足“班级为一班”且“成绩≥60”。",
      "一班的成绩有 88、72、“缺考”，其中数值达到 60 的有 88 与 72，共 2 个。"],
     "sum(1 for s,c in [(88,'一班'),(72,'一班'),(59,'二班'),(93,'二班')] if c=='一班' and s>=60)", 2, True, 2),
    ("SUMIFS 多条件求和", '=SUMIFS(B2:B6,C2:C6,"二班",B2:B6,">=60")', "93",
     ["152", "59", "312"],
     ["SUMIFS 的求和区域在第一个参数，后面成对给出条件区域和条件。",
      "二班中满足成绩≥60 的只有赵敏的 93；王强的 59 不满足，所以结果为 93。"],
     "sum(s for s,c in [(88,'一班'),(72,'一班'),(59,'二班'),(93,'二班')] if c=='二班' and s>=60)", 93, True, 2),
    ("AVERAGEIF 单条件求平均", '=AVERAGEIF(C2:C6,"二班",B2:B6)', "76",
     ["59", "93", "152"],
     ["AVERAGEIF 找到二班的两个成绩 59 和 93，并对它们求平均。",
      "(59+93)÷2=76。"],
     "int(sum(s for s,c in [(88,'一班'),(72,'一班'),(59,'二班'),(93,'二班')] if c=='二班')/2)", 76, True, 2),
    ("COUNT 统计数值个数", "=COUNT(B2:B6)", "4", ["3", "5", "6"],
     ["COUNT 只统计区域中的数值单元格，文本“缺考”和空白不计入。",
      "B2:B6 中的数值是 88、72、59、93，共 4 个。"],
     "sum(1 for x in [88,72,59,93,'缺考'] if isinstance(x,int))", 4, True, 1),
    ("COUNTA 统计非空个数", "=COUNTA(B2:B6)", "5", ["4", "3", "6"],
     ["COUNTA 统计非空单元格，文本“缺考”只要不为空也算一个。",
      "B2:B6 中五个单元格都不为空，因此返回 5。"],
     "sum(1 for x in [88,72,59,93,'缺考'] if x!='')", 5, True, 1),
    ("IF 与 AND 嵌套", '=IF(AND(B2>=60,B2<90),"合格","其他")', "合格",
     ["其他", "不合格", "TRUE"],
     ["先算 AND(B2>=60,B2<90)：B2=88，88≥60 且 88<90 两个条件都成立，AND 返回 TRUE。",
      "IF 的第一个参数为 TRUE，返回第二个参数“合格”。"],
     "'合格' if (88>=60 and 88<90) else '其他'", "合格", True, 2),
    ("IF 与 OR 嵌套", '=IF(OR(B4>=60,B4<0),"是","否")', "否",
     ["是", "合格", "0"],
     ["B4=59：59≥60 不成立，59<0 也不成立，OR 返回 FALSE。",
      "IF 的条件为 FALSE，返回第三个参数“否”。"],
     "'是' if (59>=60 or 59<0) else '否'", "否", True, 2),
    ("LARGE 求第 k 大值", "=LARGE(B2:B5,2)", "88", ["93", "72", "59"],
     ["把 B2:B5 的四个成绩从大到小排列为 93、88、72、59。",
      "LARGE 的第二个参数 2 表示取第 2 大值，即 88。"],
     "sorted([88,72,59,93],reverse=True)[1]", 88, True, 1),
    ("RANK.EQ 排名", "=RANK.EQ(B2,$B$2:$B$5,0)", "2",
     ["1", "3", "4"],
     ["第三个参数 0 表示降序排名；$B$2:$B$5 是绝对引用，范围不随公式复制而改变。",
      "四个成绩降序为 93、88、72、59；B2=88 排第 2，返回 2。"],
     "1+sorted([88,72,59,93],reverse=True).index(88)", 2, True, 2),
    ("COUNTIF 组合统计", '=COUNTIF(B2:B6,">=60")-COUNTIF(B2:B6,">=90")', "2",
     ["1", "3", "4"],
     ["先分别统计：成绩≥60 的有 88、72、93 共 3 个；成绩≥90 的只有 93 共 1 个。",
      "两者相减表示 60≤成绩<90 的人数：3−1=2。"],
     "sum(1 for x in [88,72,59,93] if x>=60)-sum(1 for x in [88,72,59,93] if x>=90)", 2, True, 2),
    ("MAX 与 MIN", "=MAX(B2:B5)-MIN(B2:B5)", "34",
     ["35", "31", "93"],
     ["B2:B5 中最大值为 93，最小值为 59。",
      "93−59=34，所以结果为 34。"],
     "max([88,72,59,93])-min([88,72,59,93])", 34, True, 1),
    ("MEDIAN 求中位数", "=MEDIAN(B2:B5)", "80",
     ["78", "72", "93"],
     ["四个成绩升序为 59、72、88、93；偶数个数据的中位数是中间两数的平均值。",
      "(72+88)÷2=80，所以结果为 80。"],
     "(sorted([88,72,59,93])[1]+sorted([88,72,59,93])[2])/2", 80, True, 2),
    ("LEFT 文本函数", "=LEFT(A1,4)", "comp", ["computer", "uter", "2027"],
     ["A1 的内容为 computer2027；LEFT 从文本最左侧开始取。",
      "LEFT(A1,4) 取前 4 个字符 c、o、m、p，结果为 comp。"],
     "'computer2027'[:4]", "comp", False, 1),
    ("MID 文本函数", "=MID(A1,2,3)", "omp", ["comp", "ompu", "mput"],
     ["MID 的第二个参数是起始位置（从 1 开始），第三个参数是截取长度。",
      "A1=computer2027，从第 2 个字符开始取 3 个字符：o、m、p，结果为 omp。"],
     "'computer2027'[1:4]", "omp", False, 1),
    ("LEN 文本长度", "=LEN(A1)", "12", ["10", "11", "13"],
     ["A1 中的文本为 computer2027：computer 是 8 个字母，2027 是 4 个数字。",
      "LEN 统计字符总数，8+4=12，所以结果为 12。"],
     "len('computer2027')", 12, False, 1),
    ("ROUND 的四舍五入", "=ROUND(1234.567,-2)", "1200",
     ["1230", "1300", "1000"],
     ["ROUND 的第二个参数为 −2，表示保留到百位（小数点左边第二位）。",
      "1234.567 按百位四舍五入：十位是 3，舍去，得 1200。"],
     "round(1234.567,-2)", 1200, False, 2),
    ("INT 与 MOD", "=INT(-2.3)+MOD(-7,3)", "-1",
     ["1", "-3", "3"],
     ["INT 向下取整，INT(-2.3)=−3；MOD 返回余数且结果与除数同号，MOD(-7,3)=2。",
      "−3+2=−1，所以结果为 −1。"],
     "int(-2.3//1)+(-7)%3", -1, False, 3),
    ("VLOOKUP 精确匹配", '=VLOOKUP("A003",$A$2:$B$5,2,FALSE)', "62",
     ["A003", "88", "91"],
     ["VLOOKUP 在区域 A2:B5 的第一列查找“A003”，找到后返回同一行第 2 列的值。",
      "A003 在第 4 行，其 B 列成绩为 62；FALSE 表示精确匹配，所以结果为 62。"],
     "dict(zip(['A001','A002','A003','A004'],[75,88,62,91]))['A003']", 62, "lookup", 2),
    ("INDEX 与 MATCH", '=INDEX(B2:B5,MATCH("A004",A2:A5,0))', "91",
     ["A004", "62", "88"],
     ["MATCH(\"A004\",A2:A5,0) 在 A2:A5 中精确查找 A004，返回它在该区域中的相对位置 4。",
      "INDEX(B2:B5,4) 取 B2:B5 中第 4 个值，即 91。"],
     "dict(zip(['A001','A002','A003','A004'],[75,88,62,91]))['A004']", 91, "lookup", 2),
]


def build_ch5_calc():
    for kp, formula, correct, wrongs, explain, expr, expected, mat_kind, diff in EXCEL_FORMULA_ITEMS:
        material = S1_MD if mat_kind is True else (LOOKUP_MD if mat_kind == "lookup" else None)
        if mat_kind is False:
            material = "A1 单元格中的内容为：`computer2027`"
            stem = f"在 Excel 2016 中，若 A1 单元格的内容为 computer2027，在空白单元格中输入公式 `{formula}` 后，显示的结果是（　）。"
        elif mat_kind == "lookup":
            stem = (f"某成绩表如下。在 Excel 2016 的空白单元格中输入公式 `{formula}` 后，"
                    f"显示的结果是（　）。")
        else:
            stem = (f"某班级工作表的部分数据如下。在 Excel 2016 的空白单元格中输入公式 "
                    f"`{formula}` 后，显示的结果是（　）。")
        steps = [
            _step("按函数语义分步分析", explain[0]),
            _step("计算并确认结果", explain[1]),
        ]
        sc(
            CH5, kp, diff, stem, correct, wrongs, material=material, steps=steps,
            mistakes=[f"没有按函数各参数的含义计算，误选了“{wrongs[0]}”。",
                      "忽略区域中的文本或空白，或把函数参数顺序记错，导致结果偏差。"],
            tags=_base_tags(CH5, kp, ["Excel 2016", "公式计算"]),
            advice="做函数题时先圈出区域、条件、第几个参数和匹配方式：COUNTIF/SUMIF 看条件，"
                   "AVERAGE 系列自动忽略文本和空单元格，查找函数要确认精确/近似匹配。",
            checks=[{"kind": "expr", "expr": expr, "expected": expected,
                     "desc": f"Excel 2016：{kp} {formula}"}],
        )


def build_ch5_features():
    # 3 道功能基础单选
    sc(
        CH5, "Excel 2016 默认文件格式", 1,
        "在 Excel 2016 中，新建并保存普通工作簿时默认使用的文件扩展名是（　）。",
        ".xlsx", [".xls", ".csv", ".docx"],
        steps=[
            _step("回忆默认保存格式", "Excel 2016 默认以 Office Open XML 格式保存工作簿，扩展名为 .xlsx。"),
            _step("区分其他格式", ".xls 是旧版二进制工作簿格式，.csv 是逗号分隔文本，.docx 是 Word 文档格式。"),
        ],
        tags=_base_tags(CH5, "Excel 2016 默认文件格式", ["Excel 2016", "文件格式", "单选题"]),
        advice="Excel 2016 的默认工作簿扩展名是 .xlsx；启用宏的工作簿通常保存为 .xlsm，模板为 .xltx。",
    )
    sc(
        CH5, "名称框的作用", 1,
        "在 Excel 2016 的编辑栏左侧，名称框的主要作用是（　）。",
        "显示当前单元格或区域的名称，也可用于快速定位单元格",
        ["输入公式并显示计算结果", "设置单元格的字体和边框", "切换工作簿的视图方式"],
        steps=[
            _step("识别界面元素", "编辑栏左侧的名称框位于列标与编辑栏之间，通常会显示当前活动单元格的地址。"),
            _step("判断用途", "名称框还可输入名称或地址并按 Enter 跳转，或为区域定义名称；公式在编辑栏中输入，字体在“开始”中设置。"),
        ],
        tags=_base_tags(CH5, "名称框的作用", ["Excel 2016", "界面", "单选题"]),
        advice="名称框在编辑栏左边，显示当前单元格地址；编辑栏右侧的 fx 按钮用于插入函数。",
    )
    sc(
        CH5, "Excel 公式的起始符", 1,
        "在 Excel 2016 中，要在单元格中输入公式，输入内容通常应以（　）开头。",
        "=", ["+", "@", "#"],
        steps=[
            _step("回忆公式的约定", "Excel 2016 中用等号“=”作为公式的起始标志，后接表达式、函数或单元格引用。"),
            _step("区分输入性质", "直接输入 12+3 会被当作文本；输入 =12+3 才会被当作公式计算。"),
        ],
        tags=_base_tags(CH5, "Excel 公式的起始符", ["Excel 2016", "公式", "单选题"]),
        advice="以“=”开头才会被 Excel 识别为公式；若希望强制把以等号开头的内容当作文本，可先输入英文单引号。",
    )

    # 8 道多选
    mc(
        CH5, "Excel 2016 引用类型", 2,
        "关于 Excel 2016 中的相对引用、绝对引用和混合引用，下列说法正确的有（　）。",
        ["A1 是相对引用，复制公式时行号和列号都可能改变",
         "$A$1 是绝对引用，复制公式时行号和列号都不改变",
         "A$1 是混合引用，列号相对、行号绝对",
         "$A1 是混合引用，列号绝对、行号相对"],
        ["$A$1 是混合引用，复制公式时只有列号保持不变"],
        steps=[
            _step("看美元符号锁定了什么", "“$”在字母前锁定列，在数字前锁定行；两个都有是绝对引用，只有一个则是混合引用。"),
            _step("逐项核对", "A1 无 $ 为相对引用；$A$1 行列都锁定；A$1 锁定行；$A1 锁定列。最后一项把绝对引用说成混合引用，错误。"),
        ],
        tags=_base_tags(CH5, "Excel 2016 引用类型", ["多选题", "引用"]),
        advice="判断引用类型看 $ 的位置：$ 在谁前面就锁定谁；复制公式时锁定部分不变、未锁定部分按方向和步长偏移。",
    )
    mc(
        CH5, "Excel 2016 错误值", 2,
        "关于 Excel 2016 中常见的错误值，下列说法正确的有（　）。",
        ["#DIV/0! 表示公式中除数为零或除数引用了空单元格",
         "#VALUE! 表示参数或操作数的类型不正确",
         "#NAME? 表示公式中使用了无法识别的名称",
         "#N/A 通常表示查找函数找不到匹配的值"],
        ["#REF! 表示公式的计算结果为 0"],
        steps=[
            _step("逐一匹配错误值含义", "#DIV/0! 与除零有关；#VALUE! 与数据类型不符有关；#NAME? 与无法识别的名称有关；#N/A 与查找无结果有关。"),
            _step("排除错误项", "#REF! 表示引用无效（如删除了被引用的单元格），不是结果为 0；故最后一项错误。"),
        ],
        tags=_base_tags(CH5, "Excel 2016 错误值", ["多选题", "错误排查"]),
        advice="把错误值按关键字记：#DIV/0! 除零、#VALUE! 类型、#NAME? 名称、#REF! 引用、#N/A 查找不到；# 号满屏通常是列宽不足。",
    )
    mc(
        CH5, "Excel 2016 计数函数", 2,
        "关于 Excel 2016 的计数函数，下列说法正确的有（　）。",
        ["COUNT 统计区域中数值单元格的个数",
         "COUNTA 统计区域中非空单元格的个数",
         "COUNTIF 按指定条件统计单元格个数",
         "COUNTBLANK 统计区域中空白单元格的个数"],
        ["COUNTA 只统计数值，不统计文本"],
        steps=[
            _step("区分四个函数", "COUNT 只数数值；COUNTA 数所有非空；COUNTIF 按条件计数；COUNTBLANK 数空白。"),
            _step("排除错误项", "COUNTA 会把文本也计为非空，故“只统计数值”错误，而 COUNT 才有这种限制。"),
        ],
        tags=_base_tags(CH5, "Excel 2016 计数函数", ["多选题", "统计函数"]),
        advice="COUNT 数数字、COUNTA 数非空、COUNTBLANK 数空白、COUNTIF/COUNTIFS 按条件数；重点区分 COUNT 与 COUNTA。",
    )
    mc(
        CH5, "Excel 2016 逻辑函数", 2,
        "关于 Excel 2016 的 IF、AND 和 OR 函数，下列说法正确的有（　）。",
        ["IF 函数有逻辑判断、条件为真时的值和条件为假时的值三个参数",
         "AND 在所有条件都为真时返回 TRUE",
         "OR 在至少一个条件为真时返回 TRUE",
         "IF 函数可以嵌套在其他 IF 或函数中使用"],
        ["AND 只要有一个条件为真，就返回 TRUE"],
        steps=[
            _step("回忆函数的逻辑", "IF(条件, 真值, 假值) 三参数；AND 要求全部为真；OR 只要有一个为真；IF 可以嵌套。"),
            _step("排除错误项", "“只要有一个条件为真就返回 TRUE”是 OR 的规则，不是 AND；故该项错误。"),
        ],
        tags=_base_tags(CH5, "Excel 2016 逻辑函数", ["多选题", "逻辑函数"]),
        advice="记 AND=全部满足、OR=至少一个满足；IF 的三个参数依次为条件、为真时的值、为假时的值。",
    )
    mc(
        CH5, "Excel 2016 求和函数", 2,
        "关于 Excel 2016 的求和函数，下列说法正确的有（　）。",
        ["SUM 对指定的一个或多个数值参数求和",
         "SUMIF 按一个条件对相应区域求和",
         "SUMIFS 可以按多个条件对求和区域求和",
         "SUMPRODUCT 可以先把数组对应元素相乘再求和"],
        ["SUMIFS 只能用于文本求和，不能对数值求和"],
        steps=[
            _step("比较求和函数", "SUM 直接求和；SUMIF 单条件；SUMIFS 多条件；SUMPRODUCT 计算对应元素乘积之和。"),
            _step("排除错误项", "SUMIFS 当然可以对数值区域求和，不能用于数值求和的限制并不存在，故最后一项错误。"),
        ],
        tags=_base_tags(CH5, "Excel 2016 求和函数", ["多选题", "求和"]),
        advice="SUMIF 是“区域、条件、[求和区域]”三参数，SUMIFS 是“求和区域、条件区域1、条件1、…”，注意参数顺序不同。",
    )
    mc(
        CH5, "Excel 2016 VLOOKUP 函数", 3,
        "关于 Excel 2016 中 VLOOKUP 函数的用法，下列说法正确的有（　）。",
        ["VLOOKUP 在指定区域的第一列中查找查找值",
         "第 4 个参数为 FALSE 或 0 时表示精确匹配",
         "第 4 个参数为 TRUE 或 1 时可进行近似匹配，通常要求查找列升序排列",
         "找到匹配项后，返回区域中指定列序号处的值"],
        ["VLOOKUP 默认在区域的第一行中查找，而不是在第一列中查找"],
        steps=[
            _step("回忆语法", "VLOOKUP(查找值, 查找区域, 返回列序号, [匹配方式])：纵向在区域第一列查找，按列序号返回。"),
            _step("核对匹配方式", "FALSE/0 为精确匹配；TRUE/1 为近似匹配且通常要求首列升序。"
                                "“在第一行查找”混淆了 HLOOKUP，故错误。"),
        ],
        tags=_base_tags(CH5, "Excel 2016 VLOOKUP 函数", ["多选题", "查找函数"]),
        advice="VLOOKUP 是纵向按列查找：在第一列找，返回指定列；默认第四参数为 TRUE（近似匹配），考试中多数题需要写 FALSE 精确匹配。",
    )
    mc(
        CH5, "Excel 2016 图表类型", 2,
        "关于 Excel 2016 中常见图表类型的适用场景，下列说法正确的有（　）。",
        ["折线图适合表现数值随时间等连续变化的趋势",
         "饼图适合表现各部分占整体的比例",
         "柱形图适合比较不同类别的数值大小",
         "散点图适合观察两个数值变量之间的关系"],
        ["饼图最适合显示多个数据系列随时间的连续变化趋势"],
        steps=[
            _step("按用途选图", "看趋势用折线图，看占比用饼图，比较类别用柱形图，看两变量关系用散点图。"),
            _step("排除错误项", "饼图适合一个数据系列中各部分的占比，不适合表现多个系列的时间趋势；该说法错误。"),
        ],
        tags=_base_tags(CH5, "Excel 2016 图表类型", ["多选题", "图表"]),
        advice="记住“趋势折线、占比饼、类别柱形、相关散点”；饼图一般只用一组数据，折线图可以容纳多个系列。",
    )
    mc(
        CH5, "Excel 2016 数据管理与冻结窗格", 2,
        "关于 Excel 2016 中的数据管理，下列说法正确的有（　）。",
        ["使用自动筛选可以只显示符合条件的行",
         "排序可以按多个关键字依次进行",
         "冻结窗格可使滚动工作表时被冻结的行列保持不动",
         "条件格式可以根据单元格的值自动改变显示格式"],
        ["冻结窗格后，被冻结的行列会随滚动条一起滚出窗口"],
        steps=[
            _step("逐项核对数据管理操作", "自动筛选按条件显示行；排序可按多个关键字；条件格式按值自动改变格式；三项都正确。"),
            _step("核对冻结窗格", "冻结窗格的目的正是让指定的行或列在滚动时保持不动，因此“随滚动条滚出窗口”错误。"),
        ],
        tags=_base_tags(CH5, "Excel 2016 数据管理与冻结窗格", ["多选题", "数据管理"]),
        advice="冻结窗格后冻结区域固定不动；筛选只隐藏不符合条件的行，不会删除数据；排序前要注意扩展选定区域。",
    )

    # 10 道判断
    tf(
        CH5, "Excel 2016 文本型数字", 2,
        "在 Excel 2016 中，在单元格先输入英文单引号再输入 001（即 '001），该内容会被当作文本，前导零可以保留显示。",
        True,
        steps=[
            _step("理解英文单引号的作用", "在 Excel 2016 中，英文单引号是把后续输入强制当作文本的输入前缀，不属于单元格内容。"),
            _step("对照题干", "因此 '001 会按文本保存并显示 001，不会当作数值 1 而丢掉前导零，题干正确。"),
        ],
        mistakes=["认为单引号会直接显示在单元格中，或认为输入 001 一定保留前导零。",
                  "把英文单引号与中文引号混淆，或者误以为该操作把数字变成了日期。"],
        tags=_base_tags(CH5, "Excel 2016 文本型数字", ["判断题", "数据类型"]),
        advice="输入长数字编号、前导零时，可用英文单引号强制按文本保存，也可先把单元格格式设为文本再输入。",
    )
    tf(
        CH5, "Excel 2016 除零错误", 1,
        "在 Excel 2016 中，公式 =1/0 会显示 #DIV/0! 错误值。",
        True,
        steps=[
            _step("回忆错误值规则", "当公式的除数为 0 或引用了空单元格时，Excel 2016 返回 #DIV/0!。"),
            _step("对照题干", "=1/0 的除数为 0，因此显示 #DIV/0!，题干正确。"),
        ],
        mistakes=["把 #DIV/0! 与 #VALUE! 混淆，以为除零会返回类型错误。",
                  "认为 Excel 会像普通算术一样显示“除数为零”的提示文字，而不是错误值。"],
        tags=_base_tags(CH5, "Excel 2016 除零错误", ["判断题", "错误值"]),
        advice="#DIV/0! 是除零或除以空单元格；可用 IFERROR 兜底，或先检查除数是否为零。",
    )
    tf(
        CH5, "Excel 2016 列宽不足", 2,
        "在 Excel 2016 中，当列宽不足以显示较长的数值或日期时，单元格中可能显示一串 # 号。",
        True,
        steps=[
            _step("回忆显示规则", "数值或日期无法在现有列宽内完整显示时，Excel 会在单元格中显示若干 # 号。"),
            _step("核对表述", "题干说的是“可能显示”，并未说数据被删除；加宽列后可正常显示，故正确。"),
        ],
        mistakes=["以为出现 # 号表示单元格数据已经损坏或丢失。",
                  "把列宽不足与 #REF!、#VALUE! 等公式错误混为一谈；文本过长时通常会被相邻单元格遮住而不是显示 # 号。"],
        tags=_base_tags(CH5, "Excel 2016 列宽不足", ["判断题", "界面显示"]),
        advice="看到一串 # 先加宽列；公式错误值带有简称（#REF!、#VALUE! 等）与单纯的 # 号填充不同。",
    )
    tf(
        CH5, "Excel 2016 删除引用行", 2,
        "在 Excel 2016 中，如果删除了公式所引用的整行，公式中对应的引用可能变为 #REF! 错误。",
        True,
        steps=[
            _step("理解引用失效", "公式引用的单元格被删除（如删除整行或整列）后，原来的地址不再存在。"),
            _step("判断错误类型", "这时 Excel 返回 #REF!（无效引用），故题干正确。"),
        ],
        mistakes=["以为删除行后公式一定自动找到替代数据，不会出错。",
                  "把 #REF! 与 #N/A 混淆；#N/A 多用于查找不到，引用失效是 #REF!。"],
        tags=_base_tags(CH5, "Excel 2016 删除引用行", ["判断题", "错误值"]),
        advice="删除被公式引用的行列前先检查依赖；看到 #REF! 就查找公式中哪些引用已经失效，可用撤销恢复。",
    )
    tf(
        CH5, "Excel 2016 相对引用", 1,
        "在 Excel 2016 中，复制包含相对引用的公式时，相对引用的行号和列号会随目标位置自动调整。",
        True,
        steps=[
            _step("回忆相对引用的定义", "相对引用只写列标和行号，如 A1；复制公式时，引用按移动的行数、列数同步偏移。"),
            _step("判断题干", "题干描述符合相对引用的行为，故正确。"),
        ],
        mistakes=["把相对引用与绝对引用混淆，以为 A1 复制后仍指向 A1。",
                  "忽视“复制”这一前提，误以为剪切移动也会自动调整引用（剪切通常是移动公式，引用不变）。"],
        tags=_base_tags(CH5, "Excel 2016 相对引用", ["判断题", "引用"]),
        advice="复制时相对引用跟着走，绝对引用不动；剪切是移动公式本身，引用的地址通常不变。",
    )
    tf(
        CH5, "Excel 2016 ROUND 函数", 2,
        "在 Excel 2016 中，公式 =ROUND(2.5,0) 的结果是 2。",
        False,
        steps=[
            _step("明确四舍五入规则", "Excel 2016 的 ROUND 采用四舍五入，遇到恰好 5 时远离零进位。"),
            _step("计算", "2.5 保留 0 位小数，结果为 3，而不是 2；故题干错误。"),
        ],
        mistakes=["用“四舍六入五成双”的规则得到 2，误把 Excel 的 ROUND 当成银行家舍入。",
                  "把 ROUND 与 ROUNDDOWN/TRUNC 混淆，后两者才会把 2.5 变成 2。"],
        tags=_base_tags(CH5, "Excel 2016 ROUND 函数", ["判断题", "数学函数"]),
        advice="Excel 的 ROUND 是四舍五入、5 远离零进位；ROUNDDOWN 和 TRUNC 才是直接截断。",
    )
    tf(
        CH5, "Excel 2016 AVERAGE 函数", 2,
        "在 Excel 2016 中，AVERAGE 函数计算平均值时会自动忽略区域中的文本和空白单元格。",
        True,
        steps=[
            _step("明确 AVERAGE 的统计对象", "AVERAGE 只对数值求平均；文本、逻辑值和空白通常不参与（逻辑值在单元格区域与直接参数中处理不同，文本不会被当作 0）。"),
            _step("对照题干", "题干说忽略文本和空白，符合 AVERAGE 在区域引用中的行为（空单元格不计入分母），故正确。"),
        ],
        mistakes=["把文本按 0 参与平均，导致分母变大、结果偏小。",
                  "把 AVERAGE 对空白的处理与直接参数中的空单元格混淆；本题限定为区域引用。"],
        tags=_base_tags(CH5, "Excel 2016 AVERAGE 函数", ["判断题", "统计函数"]),
        advice="AVERAGE 的分母是数值单元格的个数，不是区域总单元格数；要统计非空个数可用 COUNTA。",
    )
    tf(
        CH5, "Excel 2016 COUNTIF 条件", 2,
        "在 Excel 2016 中，公式 =COUNTIF(A1:A5,\">=60\") 会把区域中的文本字符串也当作满足条件的数值统计。",
        False,
        steps=[
            _step("理解 COUNTIF", "COUNTIF 按条件统计单元格个数；条件 \">=60\" 是按数值大小比较的条件。"),
            _step("确定文本的处理", "区域中的文本不满足数值比较条件，不会被计入；因此题干错误。"),
        ],
        mistakes=["以为所有非空单元格都会被 COUNTIF 统计，忽略了条件中的数值比较。",
                  "把包含数字的文本（如“60分”）当作数值 60 来计数，混淆了文本与数值类型。"],
        tags=_base_tags(CH5, "Excel 2016 COUNTIF 条件", ["判断题", "条件计数"]),
        advice="COUNTIF 的数值条件与文本条件要用不同的写法；文本“缺考”“60分”不是数值，不会按数值大小参与比较。",
    )
    tf(
        CH5, "Excel 2016 Delete 清除内容", 1,
        "在 Excel 2016 中，选中单元格后按 Delete 键会清除单元格的内容，但不会清除该单元格的格式。",
        True,
        steps=[
            _step("区分清除与删除", "按 Delete 键一般只清除内容，不清除格式；要同时清除格式需使用“清除→全部清除”。"),
            _step("对照题干", "题干说清除内容但保留格式，符合 Excel 2016 的默认行为，故正确。"),
        ],
        mistakes=["以为按 Delete 键会把单元格的边框、填充色等格式一起删掉。",
                  "把“清除内容”与“删除单元格/删除行”混淆，后者会移动相邻单元格。"],
        tags=_base_tags(CH5, "Excel 2016 Delete 清除内容", ["判断题", "基本操作"]),
        advice="Delete=清除内容（格式还在）；右键“删除”=删除单元格并移动周围单元格；清除格式要走“清除”菜单。",
    )
    tf(
        CH5, "Excel 2016 饼图适用场景", 1,
        "在 Excel 2016 中，饼图最适合展示多个数据系列随时间连续变化的趋势。",
        False,
        steps=[
            _step("回忆图表用途", "饼图用于展示一个数据系列中各部分占整体的比例；连续变化的趋势更适合折线图。"),
            _step("对照题干", "题干把饼图用于多系列时间趋势，这与饼图的适用场景不符，故错误。"),
        ],
        mistakes=["把饼图与折线图混用，看到“趋势”仍选饼图。",
                  "以为饼图可以同时容纳任意多个数据系列，忽略了其各扇区相加应为整体的含义。"],
        tags=_base_tags(CH5, "Excel 2016 饼图适用场景", ["判断题", "图表"]),
        advice="饼图看“部分占整体”，折线图看“随时间趋势”，柱形图看“类别比较”，散点图看“两个变量的关系”。",
    )

    # 12 道填空
    fill(
        CH5, "Excel 2016 条件计数函数", 1,
        "在 Excel 2016 中，要统计区域中满足指定条件的单元格个数，通常应使用的函数是 ______。",
        "COUNTIF",
        aliases=["COUNTIF函数", "countif"],
        steps=[
            _step("确定功能", "按一个条件统计单元格个数，是 COUNTIF 的用途。"),
            _step("区分相近函数", "COUNT 统计数值个数，COUNTA 统计非空个数，COUNTIFS 可处理多个条件。"),
        ],
        mistakes=["填写 COUNT，误把“按条件计数”与“统计数值个数”混为一谈。",
                  "填写 SUMIF，混淆了求和与计数。"],
        tags=_base_tags(CH5, "Excel 2016 条件计数函数", ["填空题", "统计函数"]),
        advice="单条件计数用 COUNTIF，多条件计数用 COUNTIFS；记得条件和区域都要放在括号内。",
        checks=[{"kind": "expr", "expr": "'COUNTIF'", "expected": "COUNTIF", "desc": "条件计数函数名称"}],
    )
    fill(
        CH5, "Excel 2016 LARGE 函数", 1,
        "在 Excel 2016 中，要返回区域中第 k 大的数值，应使用的函数是 ______。",
        "LARGE",
        aliases=["LARGE函数", "large"],
        steps=[
            _step("回忆统计函数", "LARGE(区域, k) 返回区域中第 k 大的值；SMALL(区域, k) 返回第 k 小的值。"),
            _step("确认术语", "题干问“第 k 大”，对应函数名 LARGE。"),
        ],
        mistakes=["填写 SMALL，混淆了第 k 大与第 k 小。",
                  "填写 MAX，MAX 只能返回最大值（第 1 大），不能指定 k。"],
        tags=_base_tags(CH5, "Excel 2016 LARGE 函数", ["填空题", "统计函数"]),
        advice="LARGE 求第 k 大、SMALL 求第 k 小，第二个参数 k 从 1 开始；最大/最小用 MAX/MIN。",
    )
    fill(
        CH5, "Excel 2016 公式起始符", 1,
        "在 Excel 2016 中，要在单元格中输入公式，输入内容通常应以 ______ 符号开头。",
        "=",
        aliases=["＝", "等号"],
        steps=[
            _step("回忆公式约定", "Excel 2016 用等号作为公式的起始标志。"),
            _step("对比普通输入", "直接输入 3+5 会当作文本；输入 =3+5 才会计算并显示 8。"),
        ],
        mistakes=["填写 +，误以为加号开头也能被识别为公式。",
                  "填写 # 或 @，把符号的用途混淆。"],
        tags=_base_tags(CH5, "Excel 2016 公式起始符", ["填空题", "公式"]),
        advice="公式必须以“=”开头；函数名后要有英文括号，文本参数和条件要放在英文双引号内。",
    )
    fill(
        CH5, "Excel 2016 绝对引用", 1,
        "在 Excel 2016 中，单元格引用 $A$1 属于 ______ 引用。",
        "绝对",
        aliases=["绝对引用"],
        steps=[
            _step("看 $ 的位置", "$A$1 的列标 A 前和行号 1 前都有 $，列与行都被锁定。"),
            _step("对应术语", "行列都被锁定的引用称为绝对引用，复制公式时地址不变。"),
        ],
        mistakes=["填写“相对”，忽略了 $ 已经锁定行列。",
                  "填写“混合”，误以为只要出现 $ 就是混合引用。"],
        tags=_base_tags(CH5, "Excel 2016 绝对引用", ["填空题", "引用"]),
        advice="两个 $ 是绝对引用，一个 $ 是混合引用，没有 $ 是相对引用；$ 锁定的部分在复制时不变。",
    )
    fill(
        CH5, "Excel 2016 混合引用", 1,
        "在 Excel 2016 中，单元格引用 A$1 属于混合引用，其中 $ 锁定的是 ______（填“行”或“列”）。",
        "行",
        aliases=["行号", "第1行", "第 1 行"],
        steps=[
            _step("看 $ 的位置", "A$1 中 $ 在行号 1 前，列标 A 前没有 $。"),
            _step("判断锁定对象", "所以行号 1 被锁定，列标 A 仍为相对引用，复制时列会改变而行不变。"),
        ],
        mistakes=["填写“列”，把 $ 所在的位置看反了。",
                  "以为 A$1 是绝对引用，忽略了列标前没有 $。"],
        tags=_base_tags(CH5, "Excel 2016 混合引用", ["填空题", "引用"]),
        advice="口诀：$ 紧挨着谁就锁定谁——字母前锁列、数字前锁行；A$1 锁行、$A1 锁列。",
    )
    fill(
        CH5, "Excel 2016 公式复制（相对与绝对）", 2,
        "在 Excel 2016 中，C1 单元格的公式为 `=A1*$B$1`。将该公式复制到 C2 单元格后，C2 中的公式是 ______。",
        "=A2*$B$1",
        aliases=["A2*$B$1"],
        steps=[
            _step("判断复制方向", "从 C1 到 C2 只向下移动 1 行、列不变。"),
            _step("区分引用类型", "A1 是相对引用，行号变为 2；$B$1 是绝对引用，行号和列标都不变。因此公式变为 =A2*$B$1。"),
        ],
        mistakes=["把 $B$1 也随复制改成 $B$2，忽略了绝对引用不随位置改变。",
                  "误以为列也从 C 变成 D，写出错误的列标。"],
        tags=_base_tags(CH5, "Excel 2016 公式复制（相对与绝对）", ["填空题", "公式复制"]),
        advice="复制公式先看移动方向和步长，再分别处理每个引用：相对引用跟着偏移，$ 锁定的部分保持不变。",
        checks=[{"kind": "excel_ref", "formula": "=A1*$B$1", "row_shift": 1, "col_shift": 0,
                 "expected": "=A2*$B$1", "desc": "C1→C2 复制公式"}],
    )
    fill(
        CH5, "Excel 2016 公式复制（混合引用）", 2,
        "在 Excel 2016 中，D2 单元格的公式为 `=A2+B$1`。将该公式复制到 E3 单元格后，E3 中的公式是 ______。",
        "=B3+C$1",
        aliases=["B3+C$1"],
        steps=[
            _step("判断复制方向", "从 D2 到 E3 向右移动 1 列、向下移动 1 行。"),
            _step("逐个调整引用", "A2 是相对引用，向右变 B、向下变 3，得到 B3；B$1 锁定了行 1，向右变为 C$1。因此公式为 =B3+C$1。"),
        ],
        mistakes=["把 B$1 的列标也保持不变，写成 B$1，忽略了列标没有 $ 锁定。",
                  "把 A2 的行号保持不变，写出 =A3+C$1，混淆了相对引用的行号调整。"],
        tags=_base_tags(CH5, "Excel 2016 公式复制（混合引用）", ["填空题", "公式复制"]),
        advice="从 D2 复制到 E3 是“右 1、下 1”：相对列标向后移一列、相对行号向下加一；用 $ 锁定的部分不动。",
        checks=[{"kind": "excel_ref", "formula": "=A2+B$1", "row_shift": 1, "col_shift": 1,
                 "expected": "=B3+C$1", "desc": "D2→E3 复制公式"}],
    )
    fill(
        CH5, "Excel 2016 #N/A 错误", 2,
        "在 Excel 2016 中，公式 =VLOOKUP(\"A999\",A2:B5,2,FALSE) 找不到匹配的查找值时，会返回的错误值是 ______。",
        "#N/A",
        aliases=["#n/a", "N/A", "＃N/A"],
        steps=[
            _step("识别查找函数的错误", "VLOOKUP 使用 FALSE（精确匹配）时，如果在第一列中找不到查找值，就返回“无法使用”错误。"),
            _step("写出错误值", "该错误值的标准写法是 #N/A。"),
        ],
        mistakes=["填写 #VALUE!，误把查找不到与参数类型错误混淆。",
                  "填写 #REF!，误把查找不到与引用失效混淆。"],
        tags=_base_tags(CH5, "Excel 2016 #N/A 错误", ["填空题", "错误值"]),
        advice="查找不到匹配项返回 #N/A；可配合 IFNA 或 IFERROR 给出友好提示，或用 COUNTIF 先检查是否存在。",
    )
    fill(
        CH5, "Excel 2016 #DIV/0! 错误", 1,
        "在 Excel 2016 中，如果 B1 为空白，A1 中有数值，公式 =A1/B1 会返回的错误值是 ______。",
        "#DIV/0!",
        aliases=["#div/0!", "DIV/0!", "＃DIV/0!"],
        steps=[
            _step("理解空白单元格在算术中的处理", "参与算术运算时，空白单元格通常被当作 0；此题的 B1 空白相当于除数 0。"),
            _step("写出错误值", "除数为零时 Excel 返回 #DIV/0!。"),
        ],
        mistakes=["以为空白单元格会让公式返回空文本，忽略了它作为除数时相当于 0。",
                  "填写 #VALUE!，混淆了除零与参数类型错误。"],
        tags=_base_tags(CH5, "Excel 2016 #DIV/0! 错误", ["填空题", "错误值"]),
        advice="除零或除以空单元格都会返回 #DIV/0!；可以用 IFERROR(A1/B1, 0) 或先判断 B1 是否为空来避免。",
    )
    fill(
        CH5, "Excel 2016 IFERROR 函数", 2,
        "在 Excel 2016 中，要给可能出错的公式指定一个备用结果，例如出错时显示 0，通常应使用 ______ 函数。",
        "IFERROR",
        aliases=["IFERROR函数", "iferror"],
        steps=[
            _step("回忆函数用途", "IFERROR(原公式, 出错时的备用值) 在原公式产生任何错误值时返回备用值。"),
            _step("匹配题干", "题干要求为可能出错的公式提供备用结果，对应的函数是 IFERROR。"),
        ],
        mistakes=["填写 IF，IF 只能根据条件返回两个值，不能专门捕获错误。",
                  "填写 IFNA，IFNA 只处理 #N/A，不能处理其他错误值。"],
        tags=_base_tags(CH5, "Excel 2016 IFERROR 函数", ["填空题", "容错函数"]),
        advice="IFERROR 能处理 #N/A、#VALUE!、#DIV/0! 等所有错误；只想处理找不到匹配项时可用 IFNA。",
    )
    fill(
        CH5, "Excel 2016 COUNTA 函数", 1,
        "在 Excel 2016 中，要统计区域中非空单元格的个数（包括文本和数字），应使用 ______ 函数。",
        "COUNTA",
        aliases=["COUNTA函数", "counta"],
        steps=[
            _step("区分计数函数", "COUNT 只统计数值；COUNTA 统计所有非空单元格。"),
            _step("匹配题干", "题干强调包括文本和数字的非空单元格，因此是 COUNTA。"),
        ],
        mistakes=["填写 COUNT，忽略了题干中“包括文本”的要求。",
                  "填写 COUNTBLANK，它的功能恰好相反，是统计空白单元格。"],
        tags=_base_tags(CH5, "Excel 2016 COUNTA 函数", ["填空题", "统计函数"]),
        advice="COUNT 数数字、COUNTA 数非空；文本“缺考”会计入 COUNTA 但不计入 COUNT。",
    )
    fill(
        CH5, "Excel 2016 相对引用应用", 2,
        "在 Excel 2016 中，若希望公式 `=B2*C2` 复制到下一行时自动变成 `=B3*C3`，则 B2、C2 应使用 ______ 引用（填“相对”或“绝对”）。",
        "相对",
        aliases=["相对引用"],
        steps=[
            _step("观察复制后的变化", "从第 2 行复制到第 3 行，B2、C2 的行号都变成了 3，说明引用随位置调整。"),
            _step("对应术语", "会随复制位置自动调整行号和列号的引用是相对引用（无 $ 锁定）。"),
        ],
        mistakes=["填写“绝对”，绝对引用复制后仍是 $B$2、$C$2，不会变成第 3 行。",
                  "填写“混合”，但题中两个引用既没有锁行也没有锁列。"],
        tags=_base_tags(CH5, "Excel 2016 相对引用应用", ["填空题", "引用"]),
        advice="想让公式随行号自动递增，就不要加 $；要固定某个区域或某个单元格，才在相应行列前加 $。",
    )


def build_ch5():
    build_ch5_calc()
    build_ch5_features()
    assert len([q for q in questions if q["chapter"] == CH5]) == CHAPTER_COUNT[CH5], (
        len([q for q in questions if q["chapter"] == CH5]), CHAPTER_COUNT[CH5]
    )


# ===========================================================================
# 六、演示文稿（PowerPoint 2016）（30）
# ===========================================================================

CH6 = "演示文稿（PowerPoint 2016）"

C6_TABLE = [
    ("幻灯片母版", "用于统一控制演示文稿中幻灯片标题、正文占位符的字体、位置、背景等格式的模板"),
    ("幻灯片版式", "定义幻灯片上标题、正文、图片等占位符种类和排列方式的布局方案"),
    ("主题", "统一设置幻灯片颜色、字体和效果的一整套设计风格"),
    ("普通视图", "同时显示幻灯片缩略图窗格、幻灯片编辑区和备注区，用于逐张编辑幻灯片的主视图"),
    ("幻灯片浏览视图", "以缩略图网格显示所有幻灯片，便于调整顺序、添加切换效果和组织多张幻灯片"),
    ("备注页视图", "显示幻灯片缩略图和对应备注文本、便于编写演讲者备注的视图"),
    ("阅读视图", "以窗口方式放映幻灯片、保留标题栏等控件的查看方式"),
    ("幻灯片放映视图", "全屏逐张展示幻灯片、模拟实际放映效果的视图"),
    ("大纲视图", "以文本大纲形式显示和编辑幻灯片标题与正文层次的视图"),
    ("切换", "设置一张幻灯片进入下一张幻灯片时的视觉效果，作用在两张幻灯片之间"),
    ("动画", "为幻灯片内的文字、图片、形状等单个对象设置的进入、强调、退出或路径效果"),
    ("动画窗格", "用于查看和调整当前幻灯片中动画效果的顺序、开始方式和持续时间的任务窗格"),
    ("触发器", "通过单击某个对象等操作来启动指定动画的交互机制"),
    ("排练计时", "通过模拟放映记录每张幻灯片停留时间、以便后续自动播放的功能"),
    ("演讲者备注", "附在每张幻灯片下方、供演讲者自己查看而不在放映画面中显示的提示文字"),
    ("讲义", "打印给听众的多张幻灯片缩略图排列页面，可选择每页 2、4、6、9 张等版式"),
    ("超链接", "在幻灯片中指向网页、文件、其他幻灯片或电子邮件地址的跳转链接"),
    ("动作按钮", "带预设动作的按钮形状，可设置单击时跳转、运行程序或播放声音"),
    ("幻灯片编号", "可按页自动变化、显示当前幻灯片序号的动态字段"),
    ("占位符", "幻灯片版式中预先留出的标题、正文、图片等内容的虚线框，可提示输入位置"),
    ("模板", "保存了版式、主题、母版和示例内容的演示文稿文件，可用于新建样式一致的演示文稿"),
    ("节", "将多张幻灯片分组管理、可折叠显示的区段"),
    ("隐藏幻灯片", "在放映时跳过、但编辑时仍保留的幻灯片"),
    ("自定义幻灯片放映", "把若干幻灯片组合成一套命名放映方案、可按需选择播放的功能"),
    ("批注", "附加在幻灯片旁供审阅者讨论、不会直接修改幻灯片内容的注释"),
    ("参考线", "用于对齐幻灯片中对象的辅助虚线，可在拖动对象时提供位置参考"),
    ("SmartArt", "用图形和连线直观表示层次、流程、循环等关系的信息图"),
    ("图表", "以柱形、折线、饼图等形式展示数据关系的对象"),
    ("音频", "可插入幻灯片、设置自动播放或单击播放的声音媒体对象"),
    ("页脚", "显示在幻灯片底部、可包含日期、作者或页码等固定文字的区域"),
]


def _c6_index(term):
    for i, (t, _) in enumerate(C6_TABLE):
        if t == term:
            return i
    raise KeyError(term)


def build_ch6():
    # 定义题 6
    for term in ["幻灯片母版", "幻灯片浏览视图", "切换", "动画窗格", "讲义", "占位符"]:
        concept_desc_sc(CH6, C6_TABLE, _c6_index(term), "PowerPoint 2016 基础操作",
                        prefix="在 PowerPoint 2016 中，")
    # 配对 2
    for g in [
        ["普通视图", "备注页视图", "阅读视图", "幻灯片放映视图"],
        ["排练计时", "演讲者备注", "超链接", "动作按钮"],
    ]:
        concept_pair_sc(CH6, C6_TABLE, [_c6_index(t) for t in g], "PowerPoint 2016 视图与放映",
                        prefix="在 PowerPoint 2016 中，")

    # 显式单选 4
    sc(
        CH6, "PowerPoint 2016 默认文件格式", 1,
        "在 PowerPoint 2016 中，新建并保存普通演示文稿时默认使用的文件扩展名是（　）。",
        ".pptx", [".ppt", ".ppsx", ".potx"],
        steps=[
            _step("回忆默认保存格式", "PowerPoint 2016 默认以 Office Open XML 格式保存演示文稿，扩展名为 .pptx。"),
            _step("区分相近扩展名", ".ppt 是旧版格式，.ppsx 是直接放映的幻灯片放映文件，.potx 是模板文件。"),
        ],
        tags=_base_tags(CH6, "PowerPoint 2016 默认文件格式", ["PowerPoint 2016", "文件格式"]),
        advice="PowerPoint 2016 默认保存为 .pptx；要双击直接进入放映可另存为 .ppsx，要反复套用版式可保存为 .potx 模板。",
    )
    sc(
        CH6, "PowerPoint 2016 放映快捷键", 1,
        "在 PowerPoint 2016 中，要从当前编辑的幻灯片开始放映，应使用（　）。",
        "Shift+F5", ["F5", "Ctrl+F5", "Alt+F5"],
        steps=[
            _step("区分放映起点", "F5 从第一张幻灯片开始放映；Shift+F5 从当前幻灯片开始放映。"),
            _step("确定正确答案", "题干要求“从当前幻灯片开始”，因此应使用 Shift+F5。"),
        ],
        tags=_base_tags(CH6, "PowerPoint 2016 放映快捷键", ["PowerPoint 2016", "快捷键", "放映"]),
        advice="记住 F5=从头放映，Shift+F5=从当前放映；Esc 结束放映。其余 Ctrl、Alt 与 F5 组合不是这两个命令。",
    )
    sc(
        CH6, "PowerPoint 2016 放映中的黑屏", 2,
        "在 PowerPoint 2016 的幻灯片放映过程中，按下 B 键会产生的效果是（　）。",
        "黑屏", ["白屏", "结束放映", "返回上一张幻灯片"],
        steps=[
            _step("回忆放映控制键", "放映时按 B 键或句号键可使屏幕变黑，再按一次恢复；按 W 键或逗号键则变白。"),
            _step("对应题干", "B 键对应 black（黑屏），因此选“黑屏”；Esc 才是结束放映。"),
        ],
        tags=_base_tags(CH6, "PowerPoint 2016 放映中的黑屏", ["PowerPoint 2016", "放映控制"]),
        advice="放映控制键：B 黑屏、W 白屏（再按恢复）；Esc 结束；方向键或 Page Down 切换幻灯片；Ctrl+P 可调出画笔。",
    )
    sc(
        CH6, "PowerPoint 2016 隐藏幻灯片", 2,
        "在 PowerPoint 2016 中，要让某张准备保留的幻灯片在放映时被跳过，应使用（　）功能。",
        "隐藏幻灯片", ["删除幻灯片", "设置该幻灯片切换效果为无", "把该幻灯片版式设为空白"],
        steps=[
            _step("明确需求", "题干要求“保留但放映时跳过”，即需要一种只影响放映、不删除内容的设置。"),
            _step("对应功能", "右键幻灯片选择“隐藏幻灯片”后，放映会跳过该页；编辑视图中它仍然存在，可以取消隐藏。"),
        ],
        tags=_base_tags(CH6, "PowerPoint 2016 隐藏幻灯片", ["PowerPoint 2016", "幻灯片管理"]),
        advice="隐藏幻灯片只是放映时不显示，内容仍在；想恢复放映，右键该幻灯片取消“隐藏幻灯片”即可。",
    )

    # 多选 5：2 个自动配对多选 + 3 个显式
    concept_multi(
        CH6, C6_TABLE,
        [_c6_index(t) for t in ["幻灯片母版", "幻灯片版式", "主题", "模板", "占位符"]],
        {_c6_index(t) for t in ["幻灯片母版", "幻灯片版式", "主题"]},
        "PowerPoint 2016 母版与版式",
        prefix="在 PowerPoint 2016 中，",
    )
    concept_multi(
        CH6, C6_TABLE,
        [_c6_index(t) for t in ["切换", "动画", "动画窗格", "触发器", "排练计时"]],
        {_c6_index(t) for t in ["切换", "动画", "触发器"]},
        "PowerPoint 2016 动画与切换",
        prefix="在 PowerPoint 2016 中，",
    )
    mc(
        CH6, "PowerPoint 2016 母版、版式和主题", 2,
        "关于 PowerPoint 2016 中的母版、版式和主题，下列说法正确的有（　）。",
        ["修改幻灯片母版可以统一调整使用该母版的幻灯片的占位符格式和背景",
         "幻灯片版式决定幻灯片上可用的占位符种类及位置",
         "主题可以统一改变演示文稿的颜色、字体和效果",
         "同一个演示文稿中可以对不同幻灯片使用不同的版式"],
        ["一个演示文稿只能使用一种主题，不能再更改主题颜色或字体"],
        steps=[
            _step("区分母版、版式、主题", "母版管统一格式，版式管占位符布局，主题管颜色/字体/效果；同一演示文稿可给不同幻灯片应用不同版式。"),
            _step("排除错误项", "在 PowerPoint 2016 中可以更换主题，也可以自定义主题的颜色、字体和效果，因此最后一项错误。"),
        ],
        tags=_base_tags(CH6, "PowerPoint 2016 母版、版式和主题", ["多选题", "母版"]),
        advice="母版=统一格式的“总模板”，版式=占位符的不同布局，主题=颜色字体效果；一个演示文稿可混用多种版式并可更换主题。",
    )
    mc(
        CH6, "PowerPoint 2016 动画与切换", 2,
        "关于 PowerPoint 2016 中的动画和切换，下列说法正确的有（　）。",
        ["切换效果作用于幻灯片之间，动画效果作用于幻灯片内的对象",
         "可以设置动画在单击时、与上一动画同时或上一动画之后开始",
         "动画窗格可以调整动画效果的顺序和持续时间",
         "可以为同一个对象添加多个动画效果"],
        ["切换效果只作用于幻灯片中的一个文本框，不影响整张幻灯片"],
        steps=[
            _step("区分切换与动画", "切换作用在两张幻灯片之间，是整张幻灯片的过渡；动画作用在幻灯片内的单个对象上。"),
            _step("核对动画设置", "动画可设置开始方式、顺序、持续时间，并可为一个对象叠加多个效果。"
                                "“切换只作用于一个文本框”错误。"),
        ],
        tags=_base_tags(CH6, "PowerPoint 2016 动画与切换", ["多选题", "动画"]),
        advice="看作用范围：切换=幻灯片与幻灯片之间，动画=幻灯片内对象；动画窗格可调整顺序、开始方式和持续时间。",
    )
    mc(
        CH6, "PowerPoint 2016 放映与打印", 2,
        "关于 PowerPoint 2016 的放映与打印，下列说法正确的有（　）。",
        ["按 F5 可以从第一张幻灯片开始放映",
         "按 Shift+F5 可以从当前幻灯片开始放映",
         "设置排练计时后，可以让幻灯片按记录的计时自动换片",
         "打印时可以选择讲义，在一页纸上打印多张幻灯片缩略图"],
        ["幻灯片放映时不能用画笔在屏幕上圈画重点"],
        steps=[
            _step("核对放映操作", "F5 从头放映，Shift+F5 从当前放映；排练计时记录每页停留时间，可用于自动播放。"),
            _step("核对打印与批注", "打印时可选择“讲义”，一页打印多张幻灯片；放映时可用 Ctrl+P（或放映快捷工具栏的笔）调出画笔作标记。"
                                  "所以最后一项错误。"),
        ],
        tags=_base_tags(CH6, "PowerPoint 2016 放映与打印", ["多选题", "放映"]),
        advice="F5/Shift+F5 的差别要记牢；讲义是发给听众的缩略图版式；放映时按 Ctrl+P 可切换成画笔标注。",
    )

    # 判断 7：3 个概念 + 4 个显式
    concept_tf(CH6, C6_TABLE, _c6_index("切换"), _c6_index("切换"), True,
               "PowerPoint 2016 动画与切换", prefix="在 PowerPoint 2016 中，")
    concept_tf(CH6, C6_TABLE, _c6_index("动画"), _c6_index("切换"), False,
               "PowerPoint 2016 动画与切换", prefix="在 PowerPoint 2016 中，")
    concept_tf(CH6, C6_TABLE, _c6_index("幻灯片母版"), _c6_index("幻灯片版式"), False,
               "PowerPoint 2016 母版与版式", prefix="在 PowerPoint 2016 中，")
    tf(
        CH6, "PowerPoint 2016 从头放映", 1,
        "在 PowerPoint 2016 中，按 F5 可以从第一张幻灯片开始放映。",
        True,
        steps=[
            _step("回忆快捷键", "PowerPoint 2016 中，F5 是“从头开始”放映的快捷键。"),
            _step("与当前页放映区分", "Shift+F5 才是从当前幻灯片开始；题干说的是 F5，故正确。"),
        ],
        mistakes=["把 F5 与 Shift+F5 混淆，误以为 F5 从当前页开始。",
                  "把 F5 当成刷新键，忽略了在 PowerPoint 中的放映含义。"],
        tags=_base_tags(CH6, "PowerPoint 2016 从头放映", ["PowerPoint 2016", "快捷键", "判断题"]),
        advice="F5=从头放映，Shift+F5=从当前放映，Esc=结束；新建演示文稿后按 F5 可以先看整体效果。",
    )
    tf(
        CH6, "PowerPoint 2016 动画种类", 1,
        "在 PowerPoint 2016 中，动画效果只能设置为进入动画，不能设置退出动画或强调动画。",
        False,
        steps=[
            _step("回忆动画类型", "PowerPoint 2016 的动画包括进入、强调、退出和动作路径等类型。"),
            _step("对照题干", "题干说“只能设置进入动画”，与实际的多种动画类型不符，故错误。"),
        ],
        mistakes=["只知道“飞入”等进入动画，忽略了强调、退出和路径动画。",
                  "把切换效果与动画效果混淆，以为“只能设置一种”的是动画。"],
        tags=_base_tags(CH6, "PowerPoint 2016 动画种类", ["PowerPoint 2016", "动画", "判断题"]),
        advice="动画按作用分为进入、强调、退出、动作路径；给对象添加动画时在“动画”选项卡中选择，也可以打开动画窗格精细设置。",
    )
    tf(
        CH6, "PowerPoint 2016 讲义打印", 1,
        "在 PowerPoint 2016 中，打印讲义时可以选择在一页纸上打印多张幻灯片缩略图，例如每页 2 张或 6 张。",
        True,
        steps=[
            _step("回忆打印设置", "在“打印”设置中可选择“讲义”，并选择每页打印的幻灯片张数（如 2、4、6 张等）。"),
            _step("对照题干", "题干说可以选择每页多张幻灯片缩略图，符合讲义打印的特点，故正确。"),
        ],
        mistakes=["把“讲义”打印与“备注页”打印混淆；备注页是带备注文本的页面。",
                  "以为讲义每页只能打印一整张幻灯片，不知道可以选择缩略图张数。"],
        tags=_base_tags(CH6, "PowerPoint 2016 讲义打印", ["PowerPoint 2016", "打印", "判断题"]),
        advice="打印版式分为“幻灯片”“讲义”“备注页”“大纲”：给听众用讲义，给自己用备注页。",
    )
    tf(
        CH6, "PowerPoint 2016 隐藏幻灯片", 2,
        "在 PowerPoint 2016 中，把幻灯片隐藏后，它在幻灯片放映时会被跳过，但在普通视图中仍能看见并继续编辑。",
        True,
        steps=[
            _step("理解隐藏的含义", "隐藏幻灯片只是设置“放映时跳过”，并没有删除该幻灯片。"),
            _step("核对视图中的表现", "在普通视图的缩略图窗格中，隐藏幻灯片仍然显示（通常有隐藏标记），可以取消隐藏或继续编辑，故正确。"),
        ],
        mistakes=["把隐藏幻灯片当成删除，以为被隐藏后无法恢复。",
                  "误以为隐藏只对当前视图有效，放映时仍会出现。"],
        tags=_base_tags(CH6, "PowerPoint 2016 隐藏幻灯片", ["PowerPoint 2016", "幻灯片管理", "判断题"]),
        advice="隐藏=保留但不放映；删除=真正移除。要跳过某张但保留内容，用右键“隐藏幻灯片”。",
    )

    # 填空 6：3 个概念 + 3 个显式
    concept_fill(CH6, C6_TABLE, _c6_index("主题"), "PowerPoint 2016 设计",
                 prefix="在 PowerPoint 2016 中，")
    concept_fill(CH6, C6_TABLE, _c6_index("触发器"), "PowerPoint 2016 动画",
                 prefix="在 PowerPoint 2016 中，")
    concept_fill(CH6, C6_TABLE, _c6_index("节"), "PowerPoint 2016 幻灯片管理",
                 prefix="在 PowerPoint 2016 中，")
    fill(
        CH6, "PowerPoint 2016 当前页放映", 1,
        "在 PowerPoint 2016 中，要从当前正在编辑的幻灯片开始放映，应按 ______ 键。",
        "Shift+F5",
        aliases=["Shift＋F5", "shift+f5"],
        steps=[
            _step("区分两种放映快捷键", "F5 从第一张开始，Shift+F5 从当前幻灯片开始。"),
            _step("匹配题干", "题干要求从当前页开始，所以应填 Shift+F5。"),
        ],
        mistakes=["填写 F5，会从第一张开始放映，不符合题干。",
                  "漏写 Shift+，只写 F5。"],
        tags=_base_tags(CH6, "PowerPoint 2016 当前页放映", ["PowerPoint 2016", "快捷键", "填空题"]),
        advice="记住“从头 F5，当前 Shift+F5”；结束放映用 Esc，放映中按 B 可黑屏。",
    )
    fill(
        CH6, "PowerPoint 2016 结束放映", 1,
        "在 PowerPoint 2016 的幻灯片放映过程中，要退出放映并回到编辑界面，通常按 ______ 键。",
        "Esc",
        aliases=["ESC", "esc"],
        steps=[
            _step("回忆放映结束键", "Esc 键可以立即结束全屏放映，回到 PowerPoint 编辑窗口。"),
            _step("匹配题干", "题干要求退出放映，因此填 Esc。"),
        ],
        mistakes=["填写 Enter，Enter 通常用于切换到下一张或执行对象动画。",
                  "填写 Windows 徽标键，它会打开开始菜单而不是退出放映。"],
        tags=_base_tags(CH6, "PowerPoint 2016 结束放映", ["PowerPoint 2016", "快捷键", "填空题"]),
        advice="放映中 Esc 退出；F5 从头放映、Shift+F5 从当前放映；Black/White 的 B/W 键只临时改变屏幕颜色，不退出放映。",
    )
    fill(
        CH6, "PowerPoint 2016 模板格式", 1,
        "在 PowerPoint 2016 中，若把包含主题、母版和示例内容的演示文稿保存为可反复套用的模板，应使用的扩展名是 ______。",
        ".potx",
        aliases=["potx"],
        steps=[
            _step("区分演示文稿与模板", "普通演示文稿的默认扩展名是 .pptx；模板的扩展名是 .potx。"),
            _step("匹配题干", "要保存为模板，应使用 .potx；.ppsx 是直接放映的格式。"),
        ],
        mistakes=["填写 .pptx，把普通演示文稿当成模板。",
                  "填写 .ppsx，混淆了模板与幻灯片放映文件。"],
        tags=_base_tags(CH6, "PowerPoint 2016 模板格式", ["PowerPoint 2016", "文件格式", "填空题"]),
        advice=".pptx=普通演示文稿，.ppsx=放映文件，.potx=模板；要保存宏演示文稿用 .pptm 等格式。",
    )

    assert len([q for q in questions if q["chapter"] == CH6]) == CHAPTER_COUNT[CH6], (
        len([q for q in questions if q["chapter"] == CH6]), CHAPTER_COUNT[CH6]
    )


# ===========================================================================
# 七、数据库技术（60）：25 道 SQLite 实际执行 + 35 道概念/语法题
# ===========================================================================

CH7 = "数据库技术"

SQL_S1 = """CREATE TABLE students (
  sno TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sex TEXT,
  age INTEGER,
  major TEXT
);
INSERT INTO students VALUES
  ('S01','张宁','女',19,'计算机'),
  ('S02','李洁','女',20,'会计'),
  ('S03','王强','男',19,'计算机'),
  ('S04','赵敏','女',18,'英语'),
  ('S05','陈晨','男',21,'计算机'),
  ('S06','周雨','女',20,NULL);"""

SQL_S2 = """CREATE TABLE sc (
  sno TEXT,
  cno TEXT,
  score INTEGER
);
INSERT INTO sc VALUES
  ('S01','C01',88),
  ('S02','C01',72),
  ('S03','C01',59),
  ('S01','C02',91),
  ('S02','C02',85),
  ('S03','C02',NULL),
  ('S01','C03',64),
  ('S04','C03',78);"""

SQL_S3 = """CREATE TABLE dept (
  did TEXT PRIMARY KEY,
  dname TEXT NOT NULL
);
INSERT INTO dept VALUES
  ('D01','人事部'),
  ('D02','技术部'),
  ('D03','市场部');
CREATE TABLE emp (
  eid TEXT PRIMARY KEY,
  ename TEXT NOT NULL,
  did TEXT,
  salary INTEGER,
  FOREIGN KEY (did) REFERENCES dept(did)
);
INSERT INTO emp VALUES
  ('E01','张宁','D01',5200),
  ('E02','李洁','D02',8800),
  ('E03','王强','D02',9600),
  ('E04','赵敏',NULL,7000),
  ('E05','陈晨','D03',7000),
  ('E06','周雨','D01',5600);"""

SQL_SETUP = {"S1": SQL_S1, "S2": SQL_S2, "S3": SQL_S3}


def _sql_cell(v):
    if v is None:
        return "NULL"
    if isinstance(v, float):
        if v.is_integer():
            return str(int(v))
        return str(round(v, 2)).rstrip("0").rstrip(".")
    return str(v)


def fmt_sql_rows(rows):
    if not rows:
        return "（无结果）"
    if len(rows) == 1 and len(rows[0]) == 1:
        return _sql_cell(rows[0][0])
    if all(len(r) == 1 for r in rows):
        return "、".join(_sql_cell(r[0]) for r in rows)
    return "；".join("，".join(_sql_cell(v) for v in row) for row in rows)


def run_sql_item(setup, mutation, query):
    con = sqlite3.connect(":memory:")
    con.executescript(setup)
    if mutation:
        con.executescript(mutation)
    rows = [list(r) for r in con.execute(query).fetchall()]
    con.close()
    return rows


# (键, 知识点, 难度, setup, mutation, query, 三个干扰项, [步骤1, 步骤2])
SQL_ITEMS = [
    ("A1", "WHERE 多条件计数", 1, "S1", None,
     "SELECT COUNT(*) FROM students WHERE major='计算机' AND age>=19;",
     ["2", "4", "5"],
     ["同时满足“专业为计算机”和“年龄不小于 19”的学生是张宁、王强、陈晨。",
      "COUNT(*) 统计满足条件的行数，结果为 3。"]),
    ("A2", "AVG 与 WHERE 条件", 2, "S1", None,
     "SELECT AVG(age) FROM students WHERE sex='女';",
     ["19.5", "19", "20"],
     ["性别为女的记录有张宁(19)、李洁(20)、赵敏(18)、周雨(20)。",
      "AVG(age)=(19+20+18+20)/4=19.25。"]),
    ("A3", "GROUP BY 与 ORDER BY", 3, "S1", None,
     "SELECT major, COUNT(*) AS num FROM students WHERE major IS NOT NULL GROUP BY major ORDER BY COUNT(*) DESC, major ASC;",
     ["计算机，3；会计，1；英语，1；NULL，1", "计算机，3；英语，1；会计，1", "会计，1；英语，1；计算机，3"],
     ["WHERE major IS NOT NULL 先排除专业为 NULL 的周雨；GROUP BY major 后，计算机 3 人、会计 1 人、英语 1 人。",
      "ORDER BY COUNT(*) DESC, major 先按人数降序；人数相同时按专业名升序（SQLite 默认 BINARY 排序），结果为计算机、会计、英语。"]),
    ("A4", "BETWEEN 与 ORDER BY", 1, "S1", None,
     "SELECT name FROM students WHERE age BETWEEN 19 AND 20 ORDER BY sno;",
     ["张宁、李洁、王强、陈晨、周雨", "李洁、王强、周雨、张宁", "张宁、王强、李洁、周雨"],
     ["BETWEEN 19 AND 20 包含 19 和 20，符合的是张宁、李洁、王强、周雨；赵敏 18、陈晨 21 被排除。",
      "ORDER BY sno 按学号升序排列这四个人。"]),
    ("A5", "LIMIT 与 OFFSET", 2, "S1", None,
     "SELECT name FROM students ORDER BY age DESC, sno ASC LIMIT 2 OFFSET 1;",
     ["陈晨、李洁", "李洁、陈晨", "张宁、李洁"],
     ["先按 age 降序、年龄相同时按 sno 升序：陈晨(21)、李洁(20)、周雨(20)、张宁(19)、王强(19)、赵敏(18)。",
      "OFFSET 1 跳过第 1 行的陈晨，LIMIT 2 取随后两行，得到李洁、周雨。"]),
    ("A6", "子查询与 AVG", 2, "S1", None,
     "SELECT name FROM students WHERE age > (SELECT AVG(age) FROM students) ORDER BY sno;",
     ["李洁、周雨", "李洁、王强、陈晨、周雨", "陈晨、李洁、周雨"],
     ["子查询求全体学生平均年龄：(19+20+19+18+21+20)/6=19.5。",
      "age>19.5 的有李洁(20)、陈晨(21)、周雨(20)，再按 sno 升序输出。"]),
    ("A7", "COALESCE 与 NULL 分组", 3, "S1", None,
     "SELECT COALESCE(major,'未填写') AS m, COUNT(*) AS num FROM students GROUP BY major ORDER BY COUNT(*) DESC, m ASC;",
     ["计算机，3；会计，1；英语，1；未填写，1", "计算机，3；NULL，1；会计，1；英语，1", "计算机，3；会计，1；英语，1"],
     ["GROUP BY major 会把 NULL 单独作为一组；COALESCE 只在显示时把 NULL 换成“未填写”，不改变分组。",
      "按人数降序，计算机 3 人居首；其余人数都是 1，再按 m 升序（会计、未填写、英语）排列。"]),
    ("B1", "COUNT(*) 与 COUNT(列)", 2, "S2", None,
     "SELECT cno, COUNT(*) AS all_num, COUNT(score) AS score_num FROM sc GROUP BY cno ORDER BY cno;",
     ["C01，3，2；C02，3，2；C03，2，2", "C01，3，3；C02，3，3；C03，2，2", "C01，3，3；C02，3，2；C03，2，1"],
     ["COUNT(*) 统计每组所有行；COUNT(score) 只统计 score 非 NULL 的行。",
      "C01 的三行成绩都非空→3,3；C02 有一行 NULL→3,2；C03 两行都非空→2,2。"]),
    ("B2", "HAVING 多条件筛选组", 3, "S2", None,
     "SELECT cno FROM sc GROUP BY cno HAVING COUNT(score) >= 2 AND AVG(score) >= 75 ORDER BY cno;",
     ["C01", "C03", "C01、C02"],
     ["分组后：C01 平均 (88+72+59)/3=73；C02 平均 (91+85)/2=88；C03 平均 (64+78)/2=71。",
      "同时满足 COUNT(score)≥2 且平均分≥75 的只有 C02，故结果为 C02。"]),
    ("B3", "COUNT(DISTINCT 列)", 2, "S2", None,
     "SELECT COUNT(DISTINCT sno) FROM sc;",
     ["3", "5", "6"],
     ["DISTINCT sno 先对选课表中的学号去重：S01、S02、S03、S04。",
      "COUNT 统计去重后的学号个数，共 4 个。"]),
    ("B4", "GROUP BY 与 HAVING", 2, "S2", None,
     "SELECT sno, COUNT(*) AS num FROM sc GROUP BY sno HAVING COUNT(*) >= 2 ORDER BY sno;",
     ["S01，3；S02，2；S03，2；S04，1", "S01，3；S02，2", "S01，2；S02，2；S03，2"],
     ["按 sno 分组后：S01 有 3 条记录，S02 和 S03 各有 2 条，S04 只有 1 条。",
      "HAVING COUNT(*)>=2 去掉 S04，再按 sno 升序输出三组。"]),
    ("B5", "HAVING 比较 COUNT(*)/COUNT(列)", 3, "S2", None,
     "SELECT cno FROM sc GROUP BY cno HAVING COUNT(*) > COUNT(score) ORDER BY cno;",
     ["C01", "C03", "C01、C02"],
     ["COUNT(*)>COUNT(score) 说明该组存在 score 为 NULL 的行。",
      "C02 的三条记录中有一条 score 为 NULL（COUNT(*)=3，COUNT(score)=2），所以只有 C02 满足。"]),
    ("B6", "MAX 与 ORDER BY/LIMIT", 2, "S2", None,
     "SELECT cno, MAX(score) AS mx FROM sc GROUP BY cno ORDER BY mx DESC LIMIT 1;",
     ["C01，88", "C03，78", "C02，88"],
     ["MAX(score) 忽略 NULL：C01 最大 88、C02 最大 91、C03 最大 78。",
      "按 mx 降序后第一行是 C02 的 91，LIMIT 1 只保留这一行。"]),
    ("B7", "IS NULL 过滤", 1, "S2", None,
     "SELECT COUNT(*) FROM sc WHERE score IS NULL;",
     ["0", "2", "3"],
     ["WHERE score IS NULL 只筛出成绩字段为空的行。",
      "S03 在 C02 的选课记录 score 为 NULL，其余 7 行的 score 都非空，所以结果为 1。"]),
    ("C1", "INNER JOIN 与排除未匹配行", 2, "S3", None,
     "SELECT e.ename, d.dname FROM emp e JOIN dept d ON e.did=d.did ORDER BY e.eid;",
     ["张宁，人事部；李洁，技术部；王强，技术部；赵敏，NULL；陈晨，市场部；周雨，人事部",
      "张宁，人事部；李洁，技术部；王强，技术部；赵敏，技术部；陈晨，市场部；周雨，人事部",
      "张宁，人事部；李洁，技术部；王强，技术部；陈晨，市场部；周雨，人事部；赵敏，市场部"],
     ["内连接按 e.did=d.did 匹配，只保留能匹配到部门的员工；赵敏的 did 为 NULL，被排除。",
      "按 eid 升序，依次为张宁-人事部、李洁-技术部、王强-技术部、陈晨-市场部、周雨-人事部。"]),
    ("C2", "LEFT JOIN 与 IS NULL", 2, "S3", None,
     "SELECT e.ename FROM emp e LEFT JOIN dept d ON e.did=d.did WHERE d.dname IS NULL ORDER BY e.eid;",
     ["（无结果）", "王强", "赵敏、陈晨"],
     ["LEFT JOIN 保留左表全部员工；赵敏的 did 为 NULL，匹配不到任何部门，dname 为 NULL。",
      "WHERE d.dname IS NULL 只留下赵敏，所以结果为赵敏。"]),
    ("C3", "LEFT JOIN 分组计数", 3, "S3", None,
     "SELECT d.dname, COUNT(e.eid) AS num FROM dept d LEFT JOIN emp e ON d.did=e.did GROUP BY d.did ORDER BY d.did;",
     ["人事部，2；技术部，2；市场部，0", "人事部，2；技术部，2；市场部，1；NULL，1", "人事部，2；技术部，2；市场部，1；赵敏，1"],
     ["以部门表为左表做 LEFT JOIN，保证三个部门都出现在结果中；COUNT(e.eid) 只统计匹配到的员工。",
      "D01 人事部有张宁、周雨 2 人，D02 技术部有李洁、王强 2 人，D03 市场部有陈晨 1 人；按 did 排序。"]),
    ("C4", "相关子查询与 AVG", 2, "S3", None,
     "SELECT e.ename FROM emp e WHERE e.salary > (SELECT AVG(salary) FROM emp) ORDER BY e.eid;",
     ["王强", "李洁", "张宁、李洁、王强"],
     ["全表平均工资=(5200+8800+9600+7000+7000+5600)/6≈7033.33。",
      "大于平均值的是李洁(8800)和王强(9600)，按 eid 升序输出。"]),
    ("C5", "UPDATE 后查询", 2, "S3",
     "UPDATE emp SET salary = salary + 1000 WHERE did='D02';",
     "SELECT ename, salary FROM emp WHERE did='D02' ORDER BY eid;",
     ["李洁，8800；王强，9600", "李洁，9800；王强，9600", "李洁，8800；王强，10600"],
     ["UPDATE 的 WHERE did='D02' 只作用于技术部的两名员工李洁和王强，各加 1000。",
      "8800+1000=9800，9600+1000=10600；按 eid 排序后查询结果即李洁9800、王强10600。"]),
    ("C6", "DELETE 后统计", 2, "S3",
     "DELETE FROM emp WHERE salary < 6000;",
     "SELECT COUNT(*) FROM emp;",
     ["2", "5", "6"],
     ["低于 6000 的有张宁(5200)和周雨(5600)，DELETE 删除这两行。",
      "原表共 6 行，删去 2 行后剩余 4 行，COUNT(*) 返回 4。"]),
    ("C7", "ORDER BY 多键与 LIMIT", 2, "S3", None,
     "SELECT ename, salary FROM emp ORDER BY salary DESC, eid ASC LIMIT 3;",
     ["王强，9600；李洁，8800；陈晨，7000", "王强，9600；李洁，8800；张宁，5200", "李洁，8800；王强，9600；赵敏，7000"],
     ["按工资降序：王强 9600、李洁 8800，后面赵敏 E04 和陈晨 E05 同为 7000。",
      "第二位排序键 eid ASC 让同为 7000 的赵敏排在陈晨前面；LIMIT 3 得到王强9600、李洁8800、赵敏7000。"]),
    ("C8", "JOIN 分组求和", 2, "S3", None,
     "SELECT d.dname, SUM(e.salary) AS total FROM dept d JOIN emp e ON d.did=e.did GROUP BY d.did ORDER BY total DESC;",
     ["技术部，18400；市场部，7000；人事部，10800", "技术部，18400；人事部，10800；市场部，14000", "技术部，18400；人事部，10800"],
     ["内连接只统计能匹配到部门的员工，赵敏不参与分组；按部门求和：技术部 8800+9600=18400，人事部 5200+5600=10800，市场部 7000。",
      "再按 total 降序排列：技术部、人事部、市场部。"]),
    ("C9", "EXISTS 相关子查询", 3, "S3", None,
     "SELECT e.ename FROM emp e WHERE EXISTS (SELECT 1 FROM emp x WHERE x.did=e.did AND x.salary>e.salary) ORDER BY e.eid;",
     ["王强、李洁", "张宁、李洁、王强", "李洁"],
     ["相关子查询 EXISTS 对每个员工检查：同部门中是否存在工资更高的人。",
      "张宁（周雨5600>5200）和李洁（王强9600>8800）满足；王强已经最高，赵敏的 did 为 NULL 无法匹配同部门，陈晨和周雨也不满足，按 eid 得张宁、李洁。"]),
    ("C10", "相关子查询求部门最大值", 3, "S3", None,
     "SELECT e.ename FROM emp e WHERE salary = (SELECT MAX(salary) FROM emp x WHERE x.did=e.did) ORDER BY e.eid;",
     ["王强、赵敏、陈晨", "周雨、王强、陈晨", "王强、李洁、周雨"],
     ["子查询对每个员工求其所在部门的最高工资，再与本人工资比较；赵敏的 did 为 NULL，子查询无匹配。",
      "D01 最高是周雨 5600，D02 最高是王强 9600，D03 最高是陈晨 7000；按 eid 升序得王强、陈晨、周雨。"]),
    ("C11", "HAVING 对聚合结果筛选", 3, "S3", None,
     "SELECT dname, AVG(salary) AS av FROM dept d JOIN emp e ON d.did=e.did GROUP BY d.did HAVING AVG(salary)>7000 ORDER BY av DESC;",
     ["技术部，8800", "技术部，9600", "人事部，5400"],
     ["按部门求平均：人事部 (5200+5600)/2=5400，技术部 (8800+9600)/2=9200，市场部 7000。",
      "HAVING AVG(salary)>7000 只保留技术部，输出技术部、9200。"]),
]


def build_ch7_sql():
    assert len(SQL_ITEMS) == 25, len(SQL_ITEMS)
    for i, (key, kp, diff, setup_name, mutation, query, wrongs, explain) in enumerate(SQL_ITEMS):
        setup = SQL_SETUP[setup_name]
        rows = run_sql_item(setup, mutation, query)
        correct = fmt_sql_rows(rows)
        wrongs = list(wrongs)
        assert correct not in wrongs, (key, correct, wrongs)
        assert len(set(wrongs)) == 3, (key, wrongs)
        script = setup + ("\n" + mutation if mutation else "") + "\n" + query
        material = f"```sql\n{script}\n```"
        if i % 3 == 0:
            stem = f"（{kp}）已知某 SQLite 数据库的建表语句和初始数据如下。执行下面的脚本后，最后一条查询的结果是（　）。"
        elif i % 3 == 1:
            stem = f"（{kp}）阅读下面的 SQLite 脚本（含建表、插入与查询语句），最后一条 SELECT 语句的输出结果是（　）。"
        else:
            stem = f"（{kp}）某 SQLite 数据库中有下列表和初始数据。执行下列 SQL 脚本后，最后的查询结果为（　）。"
        sc(
            CH7, kp, diff, stem, correct, wrongs, material=material,
            steps=[_step("分析 SQL 逻辑", explain[0]), _step("得到结果", explain[1])],
            mistakes=[f"忽略 WHERE 或 ON 的过滤条件，误选“{wrongs[0]}”。",
                      "混淆 COUNT(*) 与 COUNT(列)、WHERE 与 HAVING，或在连接时漏掉未匹配行。"],
            tags=_base_tags(CH7, kp, ["SQLite", "SQL 查询", "实际执行"]),
            advice="做 SQL 题先在草稿上写出各组/各连接的行，再套用聚合与排序规则；注意 NULL 在聚合、比较和连接中的特殊表现。",
            checks=[{"kind": "sql", "setup": setup, "mutation": mutation, "query": query,
                     "expected_rows": rows, "expected_text": correct,
                     "desc": f"SQLite 实际执行 {key}"}],
        )


def build_ch7_concept():
    # 5 道概念单选
    sc(
        CH7, "关系模型的基本术语", 1,
        "在关系模型中，一张二维表在术语上称为（　）。",
        "关系", ["元组", "属性", "域"],
        steps=[
            _step("回忆关系模型术语", "关系模型用二维表表示数据：一张表称为一个关系，表中的一行称为元组。"),
            _step("对应题干", "题干问“一张二维表”，因此是关系；列对应属性，列的取值范围对应域。"),
        ],
        tags=_base_tags(CH7, "关系模型的基本术语", ["关系模型", "概念"]),
        advice="对应记忆：表=关系、行=元组、列=属性、列的取值范围=域；一个关系中的属性个数称为度，元组个数称为基数。",
    )
    sc(
        CH7, "主键与候选键", 1,
        "在关系数据库中，从关系的多个候选键中选定一个用于唯一标识元组，这个键称为（　）。",
        "主键", ["候选键", "外键", "超键"],
        steps=[
            _step("区分候选键与主键", "候选键是能唯一标识元组且不含多余属性的属性集；一个关系可有多个候选键。"),
            _step("确定被选定的键", "数据库设计者从候选键中选定的那一个称为主键（主码），其余候选键称为候选键/备用键。"),
        ],
        tags=_base_tags(CH7, "主键与候选键", ["键", "概念"]),
        advice="候选键是“有资格当主键”的键，主键是“被选中的那个”；主键非空且唯一，一个关系只能有一个主键（但可由多列组成）。",
    )
    sc(
        CH7, "索引的作用与代价", 2,
        "在关系数据库中，若要加快按某列值查找记录的速度，同时接受一定的额外存储和维护开销，通常应采取的措施是（　）。",
        "在该列上建立索引", ["删除该列上的所有约束", "为该列创建一个视图", "把该表的所有列设为主键"],
        steps=[
            _step("明确索引的作用", "索引按某种数据结构（如 B 树）组织关键字与行位置的对应关系，可加快等值查询、范围查询和连接。"),
            _step("权衡代价", "索引会占用额外存储，并在插入、删除、更新时增加维护开销；因此“建立索引”是符合题意的措施。"),
        ],
        tags=_base_tags(CH7, "索引的作用与代价", ["索引", "概念"]),
        advice="索引是用空间和维护代价换取查询速度，不是越多越好；经常作为查询条件、连接键或排序键的列适合考虑建索引。",
    )
    sc(
        CH7, "视图的概念", 1,
        "在关系数据库中，由一个或多个基本表（或其他视图）导出、只保存查询定义而不保存数据的虚表称为（　）。",
        "视图", ["基本表", "索引", "游标"],
        steps=[
            _step("理解虚表", "视图是从已有表导出的查询结果，数据库中保存的是它的 SELECT 定义，而不是一份独立的数据副本。"),
            _step("区分对象", "基本表实际存储数据；索引用于加速访问；游标是逐行处理查询结果的机制，因此答案为视图。"),
        ],
        tags=_base_tags(CH7, "视图的概念", ["视图", "概念"]),
        advice="视图是虚表：只存定义、不存数据，基表数据变化会影响视图查询结果；视图可用于简化查询和控制访问范围。",
    )
    sc(
        CH7, "第三范式（3NF）", 2,
        "若关系 R 属于 2NF，且不存在非主属性对候选键的传递函数依赖，则 R 至少属于（　）。",
        "3NF", ["1NF", "2NF", "BCNF"],
        steps=[
            _step("回忆范式递进", "1NF 要求属性原子；2NF 在此基础上消除非主属性对候选键的部分依赖；3NF 再消除非主属性对候选键的传递依赖。"),
            _step("匹配条件", "题干已经给出“2NF 且无传递依赖”，正是第三范式（3NF）的条件；BCNF 还更严格，不能仅凭这些条件断定。"),
        ],
        tags=_base_tags(CH7, "第三范式（3NF）", ["规范化", "范式"]),
        advice="按递进关系记：1NF 原子；2NF 去部分依赖；3NF 去传递依赖；BCNF 要求每个决定因素都包含候选键。判断时先看条件是在哪一步。",
    )

    # 8 道多选
    mc(
        CH7, "关系数据库的键", 2,
        "关于关系数据库中的键，下列说法正确的有（　）。",
        ["候选键是能唯一标识元组且不含多余属性的属性集",
         "一个关系可以有多个候选键，但通常只选其中一个作为主键",
         "主键的值不能为空，也不能重复",
         "外键的值可以为空，也可以等于被参照表中某个候选键（通常是主键）的值"],
        ["一个关系只能有一个候选键"],
        steps=[
            _step("核对候选键与主键", "候选键可以有多个；主键从候选键中选定，非空且唯一。"),
            _step("核对键的完整性", "外键用于建立表间联系，其值允许为空（表示尚未关联），非空时必须匹配被参照表的键；"
                                  "“只能有一个候选键”错误，实际上可以有多个。"),
        ],
        tags=_base_tags(CH7, "关系数据库的键", ["多选题", "键"]),
        advice="候选键可以多个、主键只能一个；主键非空唯一；外键可为空，非空时必须匹配被参照表的候选键/主键。",
    )
    mc(
        CH7, "关系的三类完整性", 2,
        "关于关系数据库的完整性约束，下列说法正确的有（　）。",
        ["实体完整性要求主键非空且唯一",
         "参照完整性约束外键的取值必须为空或与被参照表中的键值匹配",
         "用户定义的完整性可以规定年龄必须在某一范围内",
         "CREATE TABLE 时可以同时定义主键、外键和 CHECK 等约束"],
        ["参照完整性要求外键在任何情况下都不能为空"],
        steps=[
            _step("回忆三类完整性", "实体完整性管主键；参照完整性管外键；用户定义的完整性管具体业务范围。"),
            _step("核对细节", "外键允许为空（表示尚未关联），所以“任何情况下都不能为空”错误；"
                              "CREATE TABLE 中可同时声明主键、外键、CHECK、UNIQUE 等约束。"),
        ],
        tags=_base_tags(CH7, "关系的三类完整性", ["多选题", "完整性"]),
        advice="实体完整性=主键非空唯一；参照完整性=外键为空或匹配；用户定义完整性=CHECK、UNIQUE、NOT NULL 等业务规则。",
    )
    mc(
        CH7, "SQL 语言分类", 2,
        "关于 SQL 语言的分类，下列说法正确的有（　）。",
        ["CREATE、ALTER、DROP 属于数据定义语言（DDL）",
         "SELECT 属于数据查询语言（DQL）",
         "INSERT、UPDATE、DELETE 属于数据操纵语言（DML）",
         "GRANT、REVOKE 属于数据控制语言（DCL）"],
        ["SELECT 属于数据操纵语言，因为它可以查询数据"],
        steps=[
            _step("按功能分四类", "SQL 通常分为 DDL（定义）、DQL（查询）、DML（操纵）和 DCL（控制）。"),
            _step("逐项归类", "CREATE/ALTER/DROP 属 DDL；SELECT 属 DQL；INSERT/UPDATE/DELETE 属 DML；GRANT/REVOKE 属 DCL。"
                            "故把 SELECT 归入 DML 的说法错误。"),
        ],
        tags=_base_tags(CH7, "SQL 语言分类", ["多选题", "SQL"]),
        advice="DDL 动结构（CREATE/ALTER/DROP），DML 动数据（INSERT/UPDATE/DELETE），DQL 查数据（SELECT），DCL 管权限（GRANT/REVOKE）。",
    )
    mc(
        CH7, "范式与函数依赖", 3,
        "关于关系模式的范式和函数依赖，下列说法正确的有（　）。",
        ["第一范式要求每个属性都是不可再分的原子值",
         "第二范式消除了非主属性对候选键的部分函数依赖",
         "第三范式消除了非主属性对候选键的传递函数依赖",
         "BCNF 要求每个决定因素都包含候选键"],
        ["满足第三范式的关系一定满足 BCNF"],
        steps=[
            _step("按范式递进核对", "1NF 原子、2NF 去部分依赖、3NF 去传递依赖、BCNF 每个决定因素都包含候选键。"),
            _step("判断包含关系", "3NF 的范围大于 BCNF：满足 BCNF 一定满足 3NF，但满足 3NF 未必满足 BCNF，因此最后一项错误。"),
        ],
        tags=_base_tags(CH7, "范式与函数依赖", ["多选题", "规范化"]),
        advice="记清递进：1NF→2NF 消除部分依赖→3NF 消除传递依赖→BCNF 要求决定因素含候选键；BCNF 比 3NF 更严格，不能反向推出。",
    )
    mc(
        CH7, "事务与 ACID", 2,
        "关于数据库事务，下列说法正确的有（　）。",
        ["事务具有原子性、一致性、隔离性和持续性",
         "COMMIT 使事务的修改永久生效",
         "ROLLBACK 撤销事务中尚未提交的修改",
         "并发事务之间可能因相互等待资源而产生死锁"],
        ["事务一旦开始执行，其中间的修改就立即永久生效"],
        steps=[
            _step("回忆 ACID 与提交", "ACID 指原子性、一致性、隔离性、持续性；提交前事务的修改可以被撤销。"),
            _step("核对并发", "并发事务可能因竞争同一资源而互相等待，形成死锁；中间修改未提交前一般不永久生效，故最后一项错误。"),
        ],
        tags=_base_tags(CH7, "事务与 ACID", ["多选题", "事务"]),
        advice="事务是“要么全做、要么全不做”的逻辑工作单位；COMMIT 提交后持久，ROLLBACK 回滚未提交修改，并发需要隔离与封锁。",
    )
    mc(
        CH7, "视图与索引", 2,
        "关于数据库中的视图和索引，下列说法正确的有（　）。",
        ["视图是从一个或多个基本表导出的虚表",
         "视图只存储定义，不存储对应的数据",
         "索引可以加快查询速度，但会增加存储和维护开销",
         "使用 DROP VIEW 可以删除视图，不会删除其依赖的基本表"],
        ["视图一旦创建，基表中数据的变化不会反映到视图中"],
        steps=[
            _step("回忆视图性质", "视图是虚表，只存定义、不存数据，查询视图时访问基表；删除视图只删除定义。"),
            _step("回忆索引代价并排除错误项", "索引加快查询但占空间、增加增删改维护成本；基表变化会反映到视图查询结果中，所以最后一项错误。"),
        ],
        tags=_base_tags(CH7, "视图与索引", ["多选题", "视图"]),
        advice="视图不存数据但会随基表变化，删除视图 ≠ 删除基本表；索引提高查速但有维护代价，且不能保证一定被使用。",
    )
    mc(
        CH7, "关系代数与 SQL 子句", 3,
        "关于关系代数运算和 SQL 查询子句，下列说法正确的有（　）。",
        ["选择运算从关系中挑选满足条件的元组",
         "投影运算从关系中选取若干属性列并去掉重复元组",
         "自然连接要求同名属性取值相等，并去掉重复的同名属性",
         "SQL 的 WHERE 子句在分组之前筛选行，HAVING 在分组之后筛选组"],
        ["投影运算的结果会保留关系中的全部属性列"],
        steps=[
            _step("区选择与投影", "选择（σ）按条件选行，投影（π）选列并去除重复；投影不会保留全部列。"),
            _step("核对连接与筛选顺序", "自然连接按同名属性等值连接并去掉重复列；SQL 中 WHERE 在分组前对行筛选，"
                                     "HAVING 在分组后对组筛选。故最后一项错误。"),
        ],
        tags=_base_tags(CH7, "关系代数与 SQL 子句", ["多选题", "关系代数"]),
        advice="关系代数：σ 选行、π 选列、⋈ 自然连接；SQL 执行顺序大致是 FROM→WHERE→GROUP BY→HAVING→SELECT→ORDER BY。",
    )
    mc(
        CH7, "ER 模型与关系转换", 3,
        "关于 ER 模型及其向关系模式的转换，下列说法正确的有（　）。",
        ["实体型转换为关系模式时，实体的属性成为关系的属性",
         "1:n 联系通常把 1 端的主键加入 n 端关系作为外键",
         "m:n 联系通常要单独转换为一个关系模式，其主键由两端主键组合而成",
         "ER 图中矩形表示实体型，菱形表示联系型，椭圆表示属性"],
        ["m:n 联系只能合并到任意一端的关系中，不需要单独的关系模式"],
        steps=[
            _step("回忆 ER 图符号", "矩形表示实体型，菱形表示联系型，椭圆表示属性，连线表示它们之间的联系。"),
            _step("回忆联系转换", "1:n 在 n 端加外键；m:n 联系需独立成表，主键是两端主键的组合；"
                                "1:1 也需根据情况在一端加外键。最后一项错误。"),
        ],
        tags=_base_tags(CH7, "ER 模型与关系转换", ["多选题", "ER 模型"]),
        advice="ER 转换口诀：实体先成表，1:n 在 n 端加外键，m:n 单独建表并组合主键，1:1 按业务选择一端加外键。",
    )

    # 10 道判断
    tf(
        CH7, "候选键与主键数量", 1,
        "在关系数据库中，一个关系可以有多个候选键，但只能有一个主键。",
        True,
        steps=[
            _step("区分候选键和主键", "候选键是能唯一标识元组且不含多余属性的属性集，可以有多个。"),
            _step("主键的选取", "数据库通常从候选键中选定一个作为主键，因此一个关系只能有一个主键；故题干正确。"),
        ],
        mistakes=["把“候选键可以有多个”误认为主键也可以有多个。",
                  "忽视主键可以由多个属性组成（复合主键），误以为只能是一个属性。"],
        tags=_base_tags(CH7, "候选键与主键数量", ["判断题", "键"]),
        advice="候选键是全部有资格的键，主键是被选定的一个；关系可以有多个候选键、但主键只定义一个（可由多列组成）。",
    )
    tf(
        CH7, "外键与 NULL", 1,
        "在关系数据库中，外键列的值不允许出现 NULL。",
        False,
        steps=[
            _step("回忆参照完整性", "外键的取值有两种情况：为空，或等于被参照表中某个键值。"),
            _step("对照题干", "外键允许为空（表示尚未与父表记录关联），题干说“不允许”错误。"),
        ],
        mistakes=["把主键的“非空”要求错误地套用到外键上。",
                  "认为外键为空就违反了参照完整性；实际上空值是被允许的。"],
        tags=_base_tags(CH7, "外键与 NULL", ["判断题", "完整性"]),
        advice="主键非空且唯一；外键允许为空或匹配被参照键值。若业务上要求外键必填，可额外加 NOT NULL 约束。",
    )
    tf(
        CH7, "视图存储的内容", 1,
        "视图是一个虚表，数据库中只保存它的定义，不保存对应的数据。",
        True,
        steps=[
            _step("理解视图的本质", "视图由 SELECT 查询定义，是一个虚表；数据仍存放在基本表中。"),
            _step("对照题干", "数据库保存的是视图定义，而非数据副本，因此题干正确。"),
        ],
        mistakes=["把视图当成数据副本，误以为基表变化不会影响视图。",
                  "认为删除视图会连带删除基表数据；DROP VIEW 只删除视图定义。"],
        tags=_base_tags(CH7, "视图存储的内容", ["判断题", "视图"]),
        advice="视图只存定义不存数据；查视图相当于执行其定义的 SELECT；删除视图不等于删除基本表。",
    )
    tf(
        CH7, "索引越多越好吗", 1,
        "索引能够提高查询速度，因此一个表上建立的索引越多越好。",
        False,
        steps=[
            _step("认识索引的收益", "索引可以加快等值/范围查询、连接和排序，但并非对所有查询都有用。"),
            _step("认识索引的代价", "每个索引占用额外存储空间，并增加 INSERT、UPDATE、DELETE 的维护成本；所以不是越多越好，题干错误。"),
        ],
        mistakes=["只看到索引提高查询速度，忽略了存储和维护开销。",
                  "认为建立了索引的列，任何查询都会自动使用索引。"],
        tags=_base_tags(CH7, "索引越多越好吗", ["判断题", "索引"]),
        advice="为高频查询条件、连接列、排序/分组列建索引，但不要对很少查询的列或频繁更新的表盲目多建索引。",
    )
    tf(
        CH7, "第三范式的条件", 1,
        "第三范式是在第二范式的基础上，进一步消除非主属性对候选键的传递函数依赖。",
        True,
        steps=[
            _step("回忆范式定义", "2NF 消除了非主属性对候选键的部分函数依赖。"),
            _step("对照 3NF", "3NF 在 2NF 基础上再消除非主属性对候选键的传递函数依赖，题干描述正确。"),
        ],
        mistakes=["把“部分函数依赖”当成第三范式的消除对象（那是第二范式）。",
                  "误以为 3NF 要求消除所有函数依赖，实际上只针对非主属性对候选键的传递依赖。"],
        tags=_base_tags(CH7, "第三范式的条件", ["判断题", "规范化"]),
        advice="2NF 去部分依赖，3NF 去传递依赖；先满足 1NF 和 2NF，才能谈第三范式。",
    )
    tf(
        CH7, "BCNF 与 3NF 的强弱", 1,
        "BCNF 的要求比第三范式更严格，满足 BCNF 的关系一定满足第三范式。",
        True,
        steps=[
            _step("比较条件", "3NF 允许主属性对候选键存在部分/传递依赖，BCNF 要求每个决定因素都包含候选键。"),
            _step("判断包含关系", "BCNF 能排除 3NF 中仍可能存在的某些异常，因此 BCNF 更严格；满足 BCNF 必满足 3NF。"),
        ],
        mistakes=["把包含关系说反，认为满足 3NF 一定满足 BCNF。",
                  "认为 BCNF 和 3NF 完全等价，忽略 BCNF 的更强的决定因素条件。"],
        tags=_base_tags(CH7, "BCNF 与 3NF 的强弱", ["判断题", "规范化"]),
        advice="BCNF 是 3NF 的加强版：满足 BCNF → 满足 3NF，反之不成立；同理满足更高范式可推出满足较低范式。",
    )
    tf(
        CH7, "DELETE 与 DROP TABLE", 1,
        "SQL 语句 DELETE FROM 表名; 会删除表的结构和所有数据。",
        False,
        steps=[
            _step("区分 DELETE 与 DROP", "DELETE FROM 表名 只删除表中的行，表结构（列、约束、索引等）仍保留。"),
            _step("指出正确语句", "删除表结构及数据应使用 DROP TABLE 表名；故题干错误。"),
        ],
        mistakes=["把 DELETE 与 DROP TABLE 混淆，误以为 DELETE 会删除表结构。",
                  "把 DELETE 与 TRUNCATE 混淆；TRUNCATE 也快速删除全部行，但仍保留表结构。"],
        tags=_base_tags(CH7, "DELETE 与 DROP TABLE", ["判断题", "SQL 语法"]),
        advice="DELETE 删行（可用 WHERE）；DROP TABLE 删表结构和数据；TRUNCATE 清空全部行但保留表结构，且通常不可回滚。",
    )
    tf(
        CH7, "事务的原子性", 1,
        "事务的原子性是指事务中的操作要么全部完成，要么全部不做。",
        True,
        steps=[
            _step("回忆 ACID 中的 A", "原子性（Atomicity）把事务视为不可分割的整体，所有操作要么全部成功提交，要么全部回滚。"),
            _step("对照题干", "题干正是“要么全部完成，要么全部不做”，故正确。"),
        ],
        mistakes=["把原子性与一致性、隔离性混淆；一致性关注数据完整性约束，隔离性关注并发事务的相互影响。",
                  "认为原子性是指事务中只能有一条 SQL 语句。"],
        tags=_base_tags(CH7, "事务的原子性", ["判断题", "事务"]),
        advice="ACID：原子性（全做或全不做）、一致性（约束保持）、隔离性（并发互不干扰）、持续性（提交后永久保存）。",
    )
    tf(
        CH7, "UNION 与 UNION ALL", 2,
        "SQL 中的 UNION 会自动去除重复行，而 UNION ALL 会保留重复行。",
        True,
        steps=[
            _step("区分两个集合运算", "UNION 把两个查询结果合并后做去重；UNION ALL 直接合并所有行，不进行去重。"),
            _step("对照题干", "题干对两者的描述正确。"),
        ],
        mistakes=["把 UNION 与 UNION ALL 的去重行为记反。",
                  "认为 UNION 会对每一列分别去重，忽略了它是对整行元组去重。"],
        tags=_base_tags(CH7, "UNION 与 UNION ALL", ["判断题", "SQL 语法"]),
        advice="UNION = 合并 + 去重（通常需要排序开销）；UNION ALL = 直接追加，保留重复但更快。使用 UNION 时两边列的个数和类型要匹配。",
    )
    tf(
        CH7, "NoSQL 数据库类型", 2,
        "文档数据库适合存储字段灵活的半结构化数据，图数据库适合处理实体之间的多跳关系查询。",
        True,
        steps=[
            _step("回忆文档数据库", "文档数据库以 JSON/BSON 等文档形式存储数据，字段可以灵活变化，适合内容管理、日志等半结构化场景。"),
            _step("回忆图数据库", "图数据库以节点和边组织数据，便于做共同好友、路径推荐等多跳关系遍历，题干正确。"),
        ],
        mistakes=["把图数据库当成适合存放大规模结构不一的文档，忽略了它擅长关系遍历。",
                  "认为 NoSQL 都只适合键值缓存，不了解文档、列族、图等不同类型。"],
        tags=_base_tags(CH7, "NoSQL 数据库类型", ["判断题", "NoSQL"]),
        advice="NoSQL 主要类型：键值（按键高速存取）、文档（半结构化文档）、列族（稀疏宽表）、图（节点和边的多跳关系）。按场景选类型。",
    )

    # 12 道填空
    fill(
        CH7, "DISTINCT 去重", 1,
        "在 SQL 中，使用 ______ 关键字可以删除查询结果中的重复行。",
        "DISTINCT",
        aliases=["distinct", "DISTINCT 关键字"],
        steps=[
            _step("回忆去重子句", "SELECT DISTINCT 列名 FROM 表名 会对结果行去重。"),
            _step("区分其他关键字", "UNION 合并结果时也会去重，但题干问的是 SELECT 结果内去重，应为 DISTINCT。"),
        ],
        mistakes=["填写 UNIQUE，UNIQUE 是约束而不是 SELECT 的去重关键字。",
                  "填写 GROUP BY，它按列分组但不等同于对投影结果去重。"],
        tags=_base_tags(CH7, "DISTINCT 去重", ["填空题", "SQL 语法"]),
        advice="SELECT DISTINCT 去掉整行重复；若只想按某列去重，要明确列的选择与分组，DISTINCT 作用于整个选择列表。",
    )
    fill(
        CH7, "HAVING 子句", 1,
        "在 SQL 中，对 GROUP BY 分组后的结果进行筛选，应使用 ______ 子句。",
        "HAVING",
        aliases=["having"],
        steps=[
            _step("区分 WHERE 与 HAVING", "WHERE 在分组前对行进行筛选；分组后对组进行筛选要使用 HAVING。"),
            _step("匹配题干", "题干明确说“分组后的结果进行筛选”，因此是 HAVING。"),
        ],
        mistakes=["填写 WHERE，WHERE 不能直接对 COUNT、AVG 等聚合结果进行筛选。",
                  "填写 ORDER BY，它用于排序而不是筛选。"],
        tags=_base_tags(CH7, "HAVING 子句", ["填空题", "SQL 语法"]),
        advice="WHERE 筛行（分组前）、HAVING 筛组（分组后）；HAVING 常与 COUNT、SUM、AVG 等聚合函数条件一起使用。",
    )
    fill(
        CH7, "ORDER BY 降序", 1,
        "在 SQL 中，若要按成绩从高到低排列查询结果，可使用 ORDER BY 成绩 ______。",
        "DESC",
        aliases=["desc", "DESCENDING", "降序"],
        steps=[
            _step("回忆排序关键字", "ORDER BY 列名 ASC 表示升序，DESC 表示降序；默认是 ASC。"),
            _step("匹配方向", "从高到低是降序，因此填 DESC。"),
        ],
        mistakes=["填写 ASC，ASC 是从低到高的升序。",
                  "漏写关键字或拼成 DES，导致语法错误。"],
        tags=_base_tags(CH7, "ORDER BY 降序", ["填空题", "SQL 语法"]),
        advice="排序：ORDER BY 列 [ASC|DESC]，省略时默认 ASC；可以同时指定多个排序键，先按第一个排序键，再按后面的依次处理并列。",
    )
    fill(
        CH7, "关系的度", 2,
        "在关系模型中，一个关系所包含的属性（列）的个数称为该关系的 ______。",
        "度",
        aliases=["元数", "目数", "degree"],
        steps=[
            _step("回忆关系术语", "关系的属性个数称为关系的度（degree）；元组的个数称为基数。"),
            _step("区分度与基数", "题干说的是属性（列）的个数，不是元组（行）的个数，因此填“度”。"),
        ],
        mistakes=["填写“基数”，把属性的个数与元组的个数混淆。",
                  "填写“域”，域是某个属性的取值范围，不是属性的个数。"],
        tags=_base_tags(CH7, "关系的度", ["填空题", "关系模型"]),
        advice="属性个数=度（元数），元组个数=基数；这两个术语容易成对考，做题时先看问的是列还是行。",
    )
    fill(
        CH7, "关系的基数", 2,
        "在关系模型中，一个关系所包含的元组（行）的个数称为该关系的 ______。",
        "基数",
        aliases=["cardinality", "元组数"],
        steps=[
            _step("回忆关系术语", "关系的元组个数称为基数（cardinality）。"),
            _step("区别属性数", "题干说的是元组（行）的个数，不是属性（列）的个数，因此填“基数”。"),
        ],
        mistakes=["填写“度”，把元组数与属性数弄反。",
                  "填写“键”，键用于唯一标识元组，不是元组的数量。"],
        tags=_base_tags(CH7, "关系的基数", ["填空题", "关系模型"]),
        advice="度数“列”，基数数“行”；关系数据库中的“基数”不是数学集合论里的势，但两者都表示元素的个数。",
    )
    fill(
        CH7, "实体完整性", 1,
        "关系中主键的值不能为空且不能重复，这种完整性约束称为 ______ 完整性。",
        "实体",
        aliases=["实体完整性"],
        steps=[
            _step("回忆三类完整性", "实体完整性针对主键：主键值非空且唯一，用于唯一标识元组。"),
            _step("对应题干", "题干描述的正是主键的非空唯一约束，所以填“实体”。"),
        ],
        mistakes=["填写“参照”，参照完整性约束的是外键而不是主键。",
                  "填写“用户定义”，它指业务规则，如年龄范围等 CHECK 约束。"],
        tags=_base_tags(CH7, "实体完整性", ["填空题", "完整性"]),
        advice="实体完整性=主键非空唯一；参照完整性=外键为空或匹配；用户定义完整性=具体业务规则（CHECK、UNIQUE、NOT NULL 等）。",
    )
    fill(
        CH7, "参照完整性", 1,
        "外键的取值必须为空，或者等于被参照表中某个候选键的值，这种完整性约束称为 ______ 完整性。",
        "参照",
        aliases=["参照完整性"],
        steps=[
            _step("回忆外键的约束", "外键用于维护两个关系之间的联系，其值只能为空或匹配被参照表中的键值。"),
            _step("对应术语", "这种约束称为参照完整性（也常说引用完整性）。"),
        ],
        mistakes=["填写“实体”，实体完整性针对主键的非空唯一。",
                  "填写“用户定义”，它不能概括外键与父表之间的引用约束。"],
        tags=_base_tags(CH7, "参照完整性", ["填空题", "完整性"]),
        advice="外键的参照完整性允许 NULL；非空的外键值必须在被参照表中存在，否则就会产生悬挂引用。",
    )
    fill(
        CH7, "BCNF 的判定", 2,
        "若关系模式 R 中每个决定因素都包含候选键，则 R 属于 ______ 范式（填缩写）。",
        "BCNF",
        aliases=["BC范式", "Boyce-Codd范式", "Boyce-Codd 范式"],
        steps=[
            _step("回忆 BCNF 定义", "BCNF 要求在 1NF 基础上，每一个非平凡函数依赖的决定因素都是超键（包含候选键）。"),
            _step("匹配描述", "题干的“每个决定因素都包含候选键”正是 BCNF 的条件。"),
        ],
        mistakes=["填写 3NF，3NF 只要求非主属性对候选键没有部分和传递依赖，条件比 BCNF 宽。",
                  "填写 2NF，2NF 不涉及所有决定因素的判断。"],
        tags=_base_tags(CH7, "BCNF 的判定", ["填空题", "规范化"]),
        advice="BCNF：每一个决定因素都包含候选键（即为超键）；它比 3NF 更严格，满足 BCNF 一定满足 3NF。",
    )
    fill(
        CH7, "CREATE VIEW 语句", 1,
        "在 SQL 中，要创建一个名为 v_score 的视图，应使用 CREATE ______ v_score AS SELECT ... 语句。",
        "VIEW",
        aliases=["view"],
        steps=[
            _step("回忆创建视图的语法", "CREATE VIEW 视图名 AS SELECT 语句; 用于创建视图。"),
            _step("匹配题干", "题干是创建视图的语句，因此填 VIEW。"),
        ],
        mistakes=["填写 TABLE，CREATE TABLE 创建的是基本表。",
                  "填写 INDEX，CREATE INDEX 创建的是索引。"],
        tags=_base_tags(CH7, "CREATE VIEW 语句", ["填空题", "SQL 语法"]),
        advice="CREATE VIEW 视图名 AS SELECT ...；视图只保存 SELECT 定义，查询视图时才从基表取数据。",
    )
    fill(
        CH7, "COMMIT 提交事务", 1,
        "在 SQL 事务处理中，要使事务对数据库的修改永久生效，应使用 ______ 语句。",
        "COMMIT",
        aliases=["commit", "提交"],
        steps=[
            _step("回忆事务结束语句", "COMMIT 提交当前事务，使修改持久化；ROLLBACK 回滚未提交的修改。"),
            _step("匹配题干", "题干要求“永久生效”，所以填 COMMIT。"),
        ],
        mistakes=["填写 ROLLBACK，ROLLBACK 是撤销而不是永久生效。",
                  "填写 UPDATE，UPDATE 只是事务中的一条 DML 语句，不负责提交。"],
        tags=_base_tags(CH7, "COMMIT 提交事务", ["填空题", "事务"]),
        advice="事务结束：COMMIT 提交、ROLLBACK 回滚；提交后修改持久化，回滚只能撤销尚未提交的修改。",
    )
    fill(
        CH7, "DDL 数据定义语言", 2,
        "SQL 中 CREATE、ALTER、DROP 等用于创建、修改和删除数据库对象的语句属于 ______ 语言（填英文缩写）。",
        "DDL",
        aliases=["数据定义语言", "Data Definition Language"],
        steps=[
            _step("按功能分类", "CREATE、ALTER、DROP 操作的是数据库对象的结构（表、视图、索引等），属于数据定义语言。"),
            _step("写出缩写", "数据定义语言的英文缩写是 DDL（Data Definition Language）。"),
        ],
        mistakes=["填写 DML，DML 是数据操纵语言，针对 INSERT/UPDATE/DELETE 等数据操作。",
                  "填写 DQL，DQL 主要指 SELECT 查询。"],
        tags=_base_tags(CH7, "DDL 数据定义语言", ["填空题", "SQL"]),
        advice="DDL 定义结构（CREATE/ALTER/DROP）、DML 操纵数据（INSERT/UPDATE/DELETE）、DQL 查询（SELECT）、DCL 控制权限（GRANT/REVOKE）。",
    )
    fill(
        CH7, "关系代数的选择运算", 1,
        "在关系代数中，从关系 R 中选出满足给定条件的元组所进行的运算称为 ______ 运算。",
        "选择",
        aliases=["选取", "selection", "σ运算"],
        steps=[
            _step("回忆关系代数基本运算", "选择运算（σ）按条件筛选行；投影运算（π）选取指定的属性列。"),
            _step("匹配题干", "题干说“选出满足条件的元组”即按行筛选，对应选择运算。"),
        ],
        mistakes=["填写“投影”，投影针对的是列而不是满足条件的行。",
                  "填写“连接”，连接是把两个关系按条件组合，不是单个关系的行筛选。"],
        tags=_base_tags(CH7, "关系代数的选择运算", ["填空题", "关系代数"]),
        advice="关系代数：σ 选择（选行）、π 投影（选列）、⋈ 连接（组合关系）；SQL 中的 WHERE 对应选择运算，SELECT 列表对应投影。",
    )


def build_ch7():
    build_ch7_sql()
    build_ch7_concept()
    assert len([q for q in questions if q["chapter"] == CH7]) == CHAPTER_COUNT[CH7], (
        len([q for q in questions if q["chapter"] == CH7]), CHAPTER_COUNT[CH7]
    )


# ===========================================================================
# 八、计算机网络与信息检索（55）
# ===========================================================================

CH8 = "计算机网络与信息检索"

C8_TABLE = [
    ("星型拓扑", "所有结点都连接到中心设备、由中心设备集中转发数据的网络拓扑"),
    ("总线型拓扑", "所有结点共享一条主干通信线路、沿总线广播数据的网络拓扑"),
    ("环型拓扑", "结点首尾相连形成闭合环路、数据沿环单向或双向传输的网络拓扑"),
    ("树型拓扑", "结点按层次连接成分层结构、适合分级管理的网络拓扑"),
    ("网状拓扑", "结点之间存在多条链路、任一链路故障时可通过其他路径通信的网络拓扑"),
    ("路由器", "工作在网络层、根据 IP 地址在不同网络之间转发分组并选择路径的设备"),
    ("交换机", "工作在数据链路层、根据 MAC 地址在局域网内转发数据帧的设备"),
    ("集线器", "工作在物理层、对信号进行放大并向所有端口广播的共享介质设备"),
    ("网卡", "计算机接入网络的接口设备，具有唯一的 MAC 地址，负责数据的封装与发送"),
    ("调制解调器", "实现数字信号与模拟信号相互转换的设备"),
    ("MAC 地址", "烧录在网卡上、长度为 48 位的物理地址，用于数据链路层的寻址"),
    ("IP 地址", "在 TCP/IP 网络中唯一标识一台主机网络接口的逻辑地址"),
    ("子网掩码", "与 IP 地址按位与运算后得到网络地址、用于区分网络位和主机位的 32 位二进制数"),
    ("默认网关", "本网络中的主机访问其他网络时，数据包首先发送到的路由器接口地址"),
    ("DNS", "把域名解析为对应的 IP 地址的分布式命名系统"),
    ("DHCP", "为主机自动分配 IP 地址、子网掩码、默认网关和 DNS 等配置的协议"),
    ("NAT", "把私有 IP 地址转换为公网 IP 地址、实现内网主机访问互联网的技术"),
    ("TCP", "面向连接、可靠传输的传输层协议，提供流量控制和拥塞控制"),
    ("UDP", "无连接、不保证可靠到达但开销较小的传输层协议"),
    ("HTTP", "用于浏览器和 Web 服务器之间传输超文本的应用层协议"),
    ("HTTPS", "在 HTTP 基础上加入 TLS/SSL 加密、提供加密传输与身份验证的协议"),
    ("FTP", "用于在客户机与服务器之间上传、下载文件的应用层协议"),
    ("SMTP", "用于发送和转发电子邮件的应用层协议"),
    ("POP3", "用于从邮件服务器下载邮件的应用层协议"),
    ("IMAP", "用于在邮件服务器上管理和读取邮件的应用层协议"),
    ("URL", "表示网络中资源位置和访问方式的字符串，如协议://主机:端口/路径"),
    ("带宽", "通信信道在单位时间内能传输的最大数据量，常用 bps 表示"),
    ("分组交换", "把数据划分为若干分组、以存储转发方式在网络上传输的交换技术"),
    ("CSMA/CD", "以太网中用于检测碰撞并重传的共享信道介质访问控制方法"),
    ("Wi-Fi", "基于 IEEE 802.11 标准的无线局域网技术"),
    ("对等网络", "各主机地位平等、既能请求服务也能提供服务的工作模式"),
    ("客户机/服务器", "由客户机请求服务、服务器集中提供资源或服务的网络工作模式"),
    ("网络协议", "网络通信双方必须遵守的数据格式、传输顺序和动作规则的集合"),
    ("局域网", "覆盖一个房间、一栋楼或一个校园等较小地理范围的计算机网络"),
    ("广域网", "覆盖城市、国家或全球等较大地理范围的计算机网络"),
    ("城域网", "覆盖一个城市范围、介于局域网与广域网之间的计算机网络"),
]


def _c8_index(term):
    for i, (t, _) in enumerate(C8_TABLE):
        if t == term:
            return i
    raise KeyError(term)


def _ipv4_check(ip, prefix, field, expected, desc):
    return {"kind": "ipv4", "ip": ip, "prefix": prefix, "field": field,
            "expected": expected, "desc": desc}


def build_ch8_calc():
    sc(
        CH8, "子网可用主机数（/26）", 2,
        "一个 IPv4 子网使用 192.168.10.0/26 的地址块，最多可以分配给主机使用的地址数是（　）。",
        "62", ["64", "30", "126"],
        steps=[
            _step("确定主机位数", "IPv4 共 32 位，前缀 /26 表示网络位占 26 位，主机位有 32−26=6 位。"),
            _step("扣除网络地址和广播地址", "地址总数 2⁶=64；全 0 是网络地址、全 1 是广播地址，可用主机地址为 64−2=62。"),
        ],
        tags=_base_tags(CH8, "子网可用主机数（/26）", ["子网划分", "计算"]),
        advice="可用主机数=2^(32−前缀长度)−2；/26 有 64 个地址但只有 62 个能分配给主机，网络地址和广播地址要扣掉。",
        checks=[_ipv4_check("192.168.10.0", 26, "host_count", 62, "/26 可用主机数")],
    )
    sc(
        CH8, "根据 IP 与掩码求网络地址", 2,
        "主机 192.168.10.77 的子网掩码为 255.255.255.192，它所在子网的网络地址是（　）。",
        "192.168.10.64", ["192.168.10.0", "192.168.10.128", "192.168.10.77"],
        steps=[
            _step("确定前缀与块大小", "255.255.255.192 的前缀是 /26，主机位 6 位，每个子网有 64 个地址。"),
            _step("按 64 分块取整", "0–63、64–127、128–191、192–255；77 落在 64–127 子网内，网络地址为 192.168.10.64。"),
        ],
        tags=_base_tags(CH8, "根据 IP 与掩码求网络地址", ["IPv4", "子网划分"]),
        advice="网络地址=IP 地址与子网掩码按位与；/26 时可用 64 的倍数找所在块：77 所在块从 64 开始，所以网络地址以 .64 结尾。",
        checks=[_ipv4_check("192.168.10.77", 26, "network", "192.168.10.64",
                            "192.168.10.77/26 网络地址")],
    )
    sc(
        CH8, "求广播地址（/23）", 3,
        "IPv4 地址块 10.10.10.0/23 的广播地址是（　）。",
        "10.10.11.255", ["10.10.10.255", "10.10.11.0", "10.11.255.255"],
        steps=[
            _step("求地址总数", "前缀 /23 表示主机位 9 位，地址数 2⁹=512，覆盖两个连续的 /24 网段。"),
            _step("找最后一个地址", "从 10.10.10.0 开始的 512 个地址是 10.10.10.0～10.10.11.255，最后一个就是广播地址。"),
        ],
        tags=_base_tags(CH8, "求广播地址（/23）", ["IPv4", "广播地址"]),
        advice="广播地址是地址块最后一个地址；/23 的块大小是 512=2×256，会跨两个第三段的值，不要把 10.10.10.255 当广播地址。",
        checks=[_ipv4_check("10.10.10.0", 23, "broadcast", "10.10.11.255",
                            "10.10.10.0/23 广播地址")],
    )
    sc(
        CH8, "子网可用主机数（/30）", 2,
        "点对点链路常使用 /30 的 IPv4 子网。一个 /30 子网可分配给两端主机的地址数是（　）。",
        "2", ["4", "6", "1"],
        steps=[
            _step("算地址总数", "/30 的主机位是 32−30=2 位，共有 2²=4 个地址。"),
            _step("扣除特殊地址", "4 个地址中第一个是网络地址、最后一个是广播地址，可分配给主机的是中间 2 个。"),
        ],
        tags=_base_tags(CH8, "子网可用主机数（/30）", ["子网划分", "计算"]),
        advice="/30 只有 4 个地址、2 个可用主机地址，常用于点对点链路；/31 和 /32 是特例，常规计算题按 2^(32−前缀)−2 处理。",
        checks=[_ipv4_check("192.168.1.0", 30, "host_count", 2, "/30 可用主机数")],
    )
    sc(
        CH8, "等长子网数量", 2,
        "把 192.168.1.0/24 划分为 4 个等长的子网，每个子网的前缀长度应是（　）。",
        "/26", ["/25", "/27", "/28"],
        steps=[
            _step("借用主机位", "原来的主机位有 32−24=8 位；要分成 4=2² 个子网，需要从主机位借 2 位作为子网位。"),
            _step("计算新前缀", "新前缀长度=24+2=26，所以每个子网是 /26（可用主机地址 62 个）。"),
        ],
        tags=_base_tags(CH8, "等长子网数量", ["子网划分", "CIDR"]),
        advice="分成 2^k 个等长子网，就从前缀中借 k 位：新前缀=原前缀+k，每个子网主机位相应减少 k 位。",
        checks=[{"kind": "expr", "expr": "24+2", "expected": 26,
                 "desc": "192.168.1.0/24 等分 4 个子网的新前缀"}],
    )
    sc(
        CH8, "子网掩码与前缀长度", 2,
        "IPv4 子网掩码 255.255.255.240 对应的 CIDR 前缀长度是（　）。",
        "/28", ["/26", "/27", "/30"],
        steps=[
            _step("把掩码写成二进制", "255.255.255.240 = 11111111.11111111.11111111.11110000。"),
            _step("数连续的 1", "前 24 位加上最后一段的 4 个 1，共 24+4=28 个连续的 1，所以前缀长度为 /28。"),
        ],
        tags=_base_tags(CH8, "子网掩码与前缀长度", ["子网掩码", "CIDR"]),
        advice="把每段掩码换成 8 位二进制，数连续的 1 的个数就是前缀长度；240=11110000₂，对应 /28。",
        checks=[{"kind": "expr",
                 "expr": "sum(bin(int(x)).count('1') for x in '255.255.255.240'.split('.'))",
                 "expected": 28, "desc": "255.255.255.240 的前缀长度"}],
    )
    sc(
        CH8, "根据 IP 与掩码求广播地址", 3,
        "主机 172.16.5.200 的子网掩码为 255.255.255.240，它所在子网的广播地址是（　）。",
        "172.16.5.207", ["172.16.5.255", "172.16.5.192", "172.16.5.199"],
        steps=[
            _step("确定块大小", "255.255.255.240 是 /28，主机位 4 位，每个子网有 16 个地址。"),
            _step("找到所在子网", "16 的倍数分段：…192–207、208–223…；200 落在 192–207 中，广播地址是最后一个 207。"),
        ],
        tags=_base_tags(CH8, "根据 IP 与掩码求广播地址", ["IPv4", "广播地址"]),
        advice="先由掩码求块大小（2^主机位），再找包含该 IP 的地址块；网络地址是块首、广播地址是块尾。",
        checks=[_ipv4_check("172.16.5.200", 28, "broadcast", "172.16.5.207",
                            "172.16.5.200/28 广播地址")],
    )
    sc(
        CH8, "可用主机地址数（/23）", 3,
        "IPv4 子网 10.10.10.0/23 可分配给主机的地址总数是（　）。",
        "510", ["512", "254", "1022"],
        steps=[
            _step("算主机位数", "32−23=9 位主机位，地址总数 2⁹=512。"),
            _step("扣除首尾地址", "减去网络地址和广播地址，可用主机地址=512−2=510。"),
        ],
        tags=_base_tags(CH8, "可用主机地址数（/23）", ["IPv4", "主机数"]),
        advice="/23 的地址数是 512 而不是 256；可用主机数=地址总数−2，别把 /23 与 /24 的 254 混淆。",
        checks=[_ipv4_check("10.10.10.0", 23, "host_count", 510, "/23 可用主机数")],
    )
    sc(
        CH8, "等长子网划分的前缀", 2,
        "把 192.168.1.0/24 等分为 4 个子网后，每个子网的网络前缀长度是（　）。",
        "/26", ["/25", "/27", "/28"],
        steps=[
            _step("写出子网数与位数", "4=2²，需要借用 2 位主机位作为子网位。"),
            _step("得到新前缀", "24+2=26，新子网掩码为 255.255.255.192，每个子网有 64 个地址、62 个可用主机地址。"),
        ],
        tags=_base_tags(CH8, "等长子网划分的前缀", ["子网划分", "CIDR"]),
        advice="子网数量翻倍就多借 1 位主机位；分 4 个子网借 2 位，/24 变成 /26。",
        checks=[{"kind": "expr", "expr": "24+2", "expected": 26,
                 "desc": "等分 4 个子网后的前缀"}],
    )
    sc(
        CH8, "传输时间计算", 2,
        "某链路带宽为 20 Mbps，忽略协议开销，传输 5×10⁶ 字节的数据最少需要多少秒？"
        "（1 字节=8 位，1 Mbps=10⁶ bit/s）",
        "2 秒", ["0.8 秒", "0.4 秒", "4 秒"],
        steps=[
            _step("统一单位", "数据量 5×10⁶ B × 8 = 4×10⁷ bit；带宽 20 Mbps=2×10⁷ bit/s。"),
            _step("时间=数据量÷速率", "4×10⁷ ÷ 2×10⁷ = 2 秒。"),
        ],
        tags=_base_tags(CH8, "传输时间计算", ["带宽", "计算"]),
        advice="传输时间=数据量（bit）÷带宽（bit/s）；字节先乘 8，Mbps 中的 M 是 10⁶ 而不是 2²⁰。",
        checks=[{"kind": "expr", "expr": "5_000_000*8/20_000_000", "expected": 2,
                 "desc": "20Mbps 传输 5MB 的时间"}],
    )
    sc(
        CH8, "下载时间估算", 2,
        "某文件大小为 1.5 GB，网络平均下载速度为 10 MB/s，按 1 GB=1024 MB 计算，忽略其他开销，"
        "下载该文件约需多少秒（　）。",
        "153.6 秒", ["150 秒", "15.36 秒", "102.4 秒"],
        steps=[
            _step("换算文件大小", "1.5 GB=1.5×1024 MB=1536 MB。"),
            _step("用大小除以速度", "1536 MB ÷ 10 MB/s=153.6 秒，约 2.56 分钟。"),
        ],
        tags=_base_tags(CH8, "下载时间估算", ["带宽", "计算"]),
        advice="下载时间=文件大小÷下载速度，单位要一致；若用 1.5 GB 直接除以 10 MB/s，要先换成 1536 MB 才不会错成 150 秒。",
        checks=[{"kind": "expr", "expr": "1.5*1024/10", "expected": 153.6,
                 "desc": "1.5GB 以 10MB/s 下载的时间"}],
    )
    sc(
        CH8, "根据掩码求所在子网", 2,
        "主机 192.168.1.130 的子网掩码为 255.255.255.128，它所在子网的网络地址是（　）。",
        "192.168.1.128", ["192.168.1.0", "192.168.1.130", "192.168.1.255"],
        steps=[
            _step("确定块大小", "255.255.255.128 是 /25，主机位 7 位，子网大小为 128 个地址。"),
            _step("定位 130 所在块", "192.168.1.0/25 是 0–127，192.168.1.128/25 是 128–255；130 在第二块，网络地址是 192.168.1.128。"),
        ],
        tags=_base_tags(CH8, "根据掩码求所在子网", ["IPv4", "子网划分"]),
        advice="把 IP 与掩码按位与得到网络地址；也可按块大小分段：掩码 255.255.255.128 时，0–127 和 128–255 是两个子网。",
        checks=[_ipv4_check("192.168.1.130", 25, "network", "192.168.1.128",
                            "192.168.1.130/25 网络地址")],
    )


def build_ch8_concept():
    for term in ["路由器", "交换机", "DNS", "DHCP", "TCP", "分组交换"]:
        concept_desc_sc(CH8, C8_TABLE, _c8_index(term), "计算机网络基础",
                        prefix="计算机网络中，")
    for g in [
        ["星型拓扑", "总线型拓扑", "环型拓扑", "网状拓扑"],
        ["HTTP", "HTTPS", "FTP", "SMTP"],
    ]:
        concept_pair_sc(CH8, C8_TABLE, [_c8_index(t) for t in g], "计算机网络基础",
                        prefix="计算机网络中，")
    # 3 道信息检索单选
    sc(
        CH8, "短语检索", 1,
        "在支持高级检索的文献数据库中，用英文双引号把“人工智能”括起来检索，其主要作用是（　）。",
        "把引号内的内容作为一个完整短语进行匹配",
        ["把“人工”和“智能”作为两个独立主题词分别检索",
         "把检索范围限定在标题字段",
         "检索所有包含“人工”的文献并排除“智能”"],
        steps=[
            _step("认识短语检索", "英文双引号用于精确短语检索，要求引号内的词按给定顺序相邻出现。"),
            _step("对比字段限定与布尔检索", "字段限定用 author: 等语法，布尔运算用 AND/OR/NOT；引号不是把词拆开，也不是排除。"),
        ],
        tags=_base_tags(CH8, "短语检索", ["信息检索", "短语检索"]),
        advice="双引号=短语精确匹配（顺序与相邻关系固定）；若不加引号，检索系统可能把词拆开或做同义词扩展，结果更宽泛。",
    )
    sc(
        CH8, "字段限定检索", 2,
        "在学术数据库的检索式中，`author:王伟` 里的 `author:` 所起的作用是（　）。",
        "把检索词限定在作者字段内",
        ["把王伟的所有论文按发表年份排序",
         "在全文任意位置查找“王伟”这个字符串",
         "只检索指定刊名中的论文"],
        steps=[
            _step("识别字段前缀", "author: 是字段限定符，表示只在作者字段中匹配后面的词。"),
            _step("判断作用", "字段限定可以缩小检索范围、减少同名或全文误匹配；排序用 sort 等语法，刊名也有对应字段。"),
        ],
        tags=_base_tags(CH8, "字段限定检索", ["信息检索", "字段检索"]),
        advice="常见字段前缀：title（篇名）、author（作者）、abstract（摘要）、keyword（关键词）、source（来源）；字段限定能提高查准率。",
    )
    sc(
        CH8, "布尔检索式的构造", 2,
        "在支持布尔逻辑检索的系统中，要查找主题包含“新能源汽车”或“电动汽车”之一，且必须包含“电池”，"
        "同时排除含“二手车”的文献。下列检索式最恰当的是（　）。",
        "(新能源汽车 OR 电动汽车) AND 电池 AND NOT 二手车",
        ["(新能源汽车 AND 电动汽车) OR 电池 OR 二手车",
         "新能源汽车 OR 电动汽车 OR 电池 AND NOT 二手车",
         "(新能源汽车 OR 电动汽车) AND (电池 OR 二手车)"],
        steps=[
            _step("拆解逻辑需求", "“新能源汽车”或“电动汽车”至少一个出现，用 OR 并加括号；必须含电池用 AND；排除二手车用 NOT。"),
            _step("核对检索式", "因此应写成 (新能源汽车 OR 电动汽车) AND 电池 AND NOT 二手车；"
                             "B 把主题词缩成 AND、把排除变 OR，C 缺括号且逻辑错误，D 把排除误写成 OR。"),
        ],
        tags=_base_tags(CH8, "布尔检索式的构造", ["信息检索", "布尔检索"]),
        advice="先括同义主题词组（OR），再用 AND 连接不同概念，最后用 NOT 排除；括号决定优先级，不能省略。",
    )


def build_ch8_other():
    # 多选 8
    mc(
        CH8, "OSI 与 TCP/IP 参考模型", 2,
        "关于 OSI 参考模型和 TCP/IP 参考模型，下列说法正确的有（　）。",
        ["TCP/IP 的应用层大致对应 OSI 的应用层、表示层和会话层",
         "TCP 位于传输层，IP 位于网络层",
         "HTTP、FTP、SMTP 都属于应用层协议",
         "IP 地址用于网络层寻址，MAC 地址用于数据链路层寻址"],
        ["MAC 地址的长度为 32 位，IP 地址的长度为 48 位"],
        steps=[
            _step("对应分层", "TCP/IP 应用层合并了 OSI 上三层；TCP/UDP 在传输层，IP 在网络层。"),
            _step("核对协议与地址", "HTTP、FTP、SMTP 是应用层协议；IP 地址是网络层逻辑地址（IPv4 32 位），"
                                  "MAC 地址是数据链路层物理地址（48 位），故最后一项把长度写反了。"),
        ],
        tags=_base_tags(CH8, "OSI 与 TCP/IP 参考模型", ["多选题", "网络分层"]),
        advice="按层记协议：应用层 HTTP/FTP/SMTP/DNS，传输层 TCP/UDP，网络层 IP/ICMP，数据链路层 Ethernet/PPP；IPv4 32 位、IPv6 128 位、MAC 48 位。",
    )
    mc(
        CH8, "TCP 与 UDP", 2,
        "关于 TCP 和 UDP 协议，下列说法正确的有（　）。",
        ["TCP 面向连接、提供可靠传输，UDP 无连接、不保证可靠交付",
         "TCP 具有流量控制和拥塞控制，UDP 首部开销较小",
         "DNS 查询通常使用 UDP 的 53 端口，也可使用 TCP 的 53 端口",
         "UDP 适合实时音视频等对时延敏感的应用"],
        ["UDP 在发送数据前需要通过三次握手建立连接"],
        steps=[
            _step("对比两者特性", "TCP 面向连接、可靠、有序，有流量/拥塞控制；UDP 无连接、尽力交付、首部仅 8 字节。"),
            _step("核对应用与错误项", "DNS 通常使用 UDP 53（区域传送等场景用 TCP 53），实时音视频常用 UDP；"
                                    "三次握手是 TCP 的行为，UDP 不建立连接。"),
        ],
        tags=_base_tags(CH8, "TCP 与 UDP", ["多选题", "传输层"]),
        advice="TCP=可靠、面向连接、三握四挥；UDP=无连接、低开销、适合实时；DNS 主用 UDP 53，TCP 53 用于较大响应/区域传送。",
    )
    mc(
        CH8, "常见网络设备", 2,
        "关于常见网络设备，下列说法正确的有（　）。",
        ["路由器工作在网络层，能够根据 IP 地址在不同网络之间选择路径并转发分组",
         "交换机工作在数据链路层，主要根据 MAC 地址转发数据帧",
         "集线器工作在物理层，会把收到的信号向其他端口广播",
         "网卡具有 MAC 地址，是计算机接入网络的接口设备"],
        ["交换机主要根据 IP 地址进行路由选择，因此属于网络层设备"],
        steps=[
            _step("按层记设备", "物理层：集线器、中继器；数据链路层：交换机、网桥；网络层：路由器。"),
            _step("核对地址", "交换机按 MAC 地址转发帧，不负责跨网段路由；路由器才依据 IP 地址选择路径。"
                            "网卡有 MAC 地址。最后一项把交换机说成网络层设备，错误。"),
        ],
        tags=_base_tags(CH8, "常见网络设备", ["多选题", "网络设备"]),
        advice="集线器（物理层、广播）、交换机（数据链路层、按 MAC）、路由器（网络层、按 IP 选路）；集线器共享带宽，交换机可隔离冲突域。",
    )
    mc(
        CH8, "IPv4 地址与私有地址", 2,
        "关于 IPv4 地址和相关概念，下列说法正确的有（　）。",
        ["IPv4 地址长度为 32 位，IPv6 地址长度为 128 位",
         "私有地址包括 10.0.0.0/8、172.16.0.0/12 和 192.168.0.0/16",
         "127.0.0.1 是本机回环地址",
         "子网掩码用于区分 IP 地址中的网络位和主机位"],
        ["192.168.1.1 是公网地址，可以直接在互联网上被路由"],
        steps=[
            _step("回忆地址长度与私有地址", "IPv4 32 位、IPv6 128 位；私有地址三段是 10/8、172.16/12、192.168/16。"),
            _step("核对特殊地址与掩码", "127.0.0.1 是回环地址；子网掩码区分网络位与主机位。"
                                     "192.168.1.1 属于 192.168.0.0/16 私有地址，不能在公网上直接路由。"),
        ],
        tags=_base_tags(CH8, "IPv4 地址与私有地址", ["多选题", "IP 地址"]),
        advice="私有地址：10.0.0.0/8、172.16.0.0/12、192.168.0.0/16，不能在公网直接路由，需 NAT；127.0.0.0/8 为回环。",
    )
    mc(
        CH8, "网络拓扑结构", 2,
        "关于常见网络拓扑结构的特点，下列说法正确的有（　）。",
        ["星型拓扑中所有结点连接到中心设备，中心设备故障会影响整个网络",
         "总线型拓扑中所有结点共享一条公共传输介质，可能发生冲突",
         "环型拓扑的结点首尾相连形成闭合环路",
         "网状拓扑中结点之间存在多条链路，具有较高的冗余性"],
        ["星型拓扑中任意一个终端结点故障都会导致整个网络瘫痪"],
        steps=[
            _step("回忆拓扑特征", "星型以中心设备为核心；总线型共享主干；环型闭合；网状多路径冗余。"),
            _step("核对故障影响", "星型中单一终端故障只影响该终端，只有中心设备故障才可能影响全网；"
                                "因此最后一项“任意终端故障都瘫痪全网”错误。"),
        ],
        tags=_base_tags(CH8, "网络拓扑结构", ["多选题", "拓扑"]),
        advice="星型易管理但依赖中心；总线型介质共享易冲突；环型链路闭合；网状冗余高但成本高。",
    )
    mc(
        CH8, "常用网络命令", 2,
        "在 Windows 10 的命令提示符中，关于下列网络命令的作用，说法正确的有（　）。",
        ["ping 命令可用于测试到目标主机的网络连通性",
         "ipconfig 命令可用于查看本机的 IP 地址、子网掩码和默认网关",
         "tracert 命令可用于跟踪数据包到达目标主机所经过的路由",
         "nslookup 命令可用于查询域名对应的 IP 地址"],
        ["ipconfig 命令用于测试本机到目标主机的连通性"],
        steps=[
            _step("逐项对应命令", "ping 测试连通性；ipconfig 查 IP 配置；tracert 跟踪路由；nslookup 查 DNS 解析。"),
            _step("排除错误项", "测试连通性的是 ping 而不是 ipconfig，故最后一项错误。"),
        ],
        tags=_base_tags(CH8, "常用网络命令", ["多选题", "网络命令"]),
        advice="ipconfig 看自己，ping 测对方，tracert 看路径，nslookup 查域名；可加 /all 等参数查看更详细的信息。",
    )
    mc(
        CH8, "搜索引擎与布尔检索", 2,
        "关于搜索引擎与布尔逻辑检索，下列说法正确的有（　）。",
        ["搜索引擎通常由爬虫（蜘蛛）、索引器和查询处理器等部分组成",
         "AND 用于要求两个检索词同时出现，通常会缩小检索范围",
         "OR 用于要求两个检索词至少出现一个，通常会扩大检索范围",
         "NOT 用于排除含有某个检索词的结果"],
        ["OR 运算符通常会缩小检索范围，AND 运算符则会扩大检索范围"],
        steps=[
            _step("认识搜索引擎组成", "爬虫抓取网页，索引器建立倒排索引，查询处理器解析检索式并排序返回结果。"),
            _step("比较布尔运算符", "AND 要求同时出现、缩小范围；OR 至少一个出现、扩大范围；NOT 排除。最后一项把两者作用说反，错误。"),
        ],
        tags=_base_tags(CH8, "搜索引擎与布尔检索", ["多选题", "信息检索"]),
        advice="布尔运算：AND 变窄、OR 变宽、NOT 排除；同义词用 OR，不同概念用 AND，注意括号决定运算顺序。",
    )
    mc(
        CH8, "检索方法与查全率/查准率", 2,
        "关于文献检索的方法与检索效果，下列说法正确的有（　）。",
        ["使用英文双引号可以进行短语检索，减少词语被拆开造成的无关结果",
         "截词检索（如 comput*）可以匹配相同词干的不同词形，通常有助于提高查全率",
         "使用同义词并以 OR 连接，可以扩大检索范围",
         "引文检索可以通过文献的参考文献或引用关系找到相关文献"],
        ["查准率越高，查全率就一定越高，两者总是同时增大"],
        steps=[
            _step("回忆检索方法", "短语检索用引号；截词用 * 等符号匹配词形；同义词用 OR 扩大范围；引文检索通过参考文献/被引关系找文献。"),
            _step("看查全率与查准率", "查全率是检出相关文献占全部相关文献的比例，查准率是检出文献中相关文献的比例；"
                                    "两者常相互制约，通常不会总是同时增大，故最后一项错误。"),
        ],
        tags=_base_tags(CH8, "检索方法与查全率/查准率", ["多选题", "信息检索"]),
        advice="查全率（召回率）=检出相关/全部相关；查准率（准确率）=检出相关/检出总数。扩大检索（OR、截词）常提高查全率但可能降低查准率。",
    )

    # 判断 10
    tf(
        CH8, "IPv4 与 IPv6 地址长度", 1,
        "IPv4 地址长度为 32 位，IPv6 地址长度为 128 位。",
        True,
        steps=[
            _step("回忆地址长度", "IPv4 使用 32 位二进制地址，通常写成点分十进制；IPv6 使用 128 位地址，通常写成冒号分隔的十六进制。"),
            _step("对照题干", "题干给出的两个长度都正确。"),
        ],
        mistakes=["把 IPv4 与 IPv6 的长度写反，或认为 IPv6 只是加长的十六进制 IPv4。",
                  "把 IPv4 地址长度记成 48 位，与 MAC 地址混淆。"],
        tags=_base_tags(CH8, "IPv4 与 IPv6 地址长度", ["判断题", "IP 地址"]),
        advice="记住 IPv4=32 位、IPv6=128 位、MAC=48 位；IPv4 约 43 亿个地址，地址耗尽推动了 IPv6 的发展。",
    )
    tf(
        CH8, "私有 IP 地址", 1,
        "192.168.1.1 属于私有 IP 地址，不能直接作为互联网上的公网地址被路由。",
        True,
        steps=[
            _step("识别私有地址段", "192.168.0.0/16 是 RFC 1918 规定的私有地址段之一，192.168.1.1 在其中。"),
            _step("理解路由限制", "私有地址不能在公网被直接路由，内网主机访问互联网通常需要 NAT 转换；故题干正确。"),
        ],
        mistakes=["以为 192.168.1.1 是公网地址，可以放到互联网上被任意主机访问。",
                  "把私有地址理解为“完全不能使用”，忽略了它在局域网内可以正常使用。"],
        tags=_base_tags(CH8, "私有 IP 地址", ["判断题", "IP 地址"]),
        advice="私有地址不是“坏地址”，它们广泛用于局域网；只在公网路由时需要 NAT 或代理。三大私有段：10/8、172.16/12、192.168/16。",
    )
    tf(
        CH8, "MAC 地址的长度与表示", 1,
        "MAC 地址的长度为 48 位，通常用 12 个十六进制数字（分成 6 组）表示。",
        True,
        steps=[
            _step("回忆 MAC 地址结构", "MAC 地址由 48 个二进制位组成，通常写成 6 组两位十六进制数，如 00-1A-2B-3C-4D-5E。"),
            _step("核对换算", "48 位=6 字节=12 个十六进制数字，题干正确。"),
        ],
        mistakes=["把 MAC 地址长度记成 32 位，与 IPv4 地址混淆。",
                  "认为 MAC 地址由网络管理员任意修改后即可在公网路由。"],
        tags=_base_tags(CH8, "MAC 地址的长度与表示", ["判断题", "MAC 地址"]),
        advice="MAC=48 位=12 个十六进制数字；前 24 位是厂商代码，后 24 位由厂商分配；MAC 用于数据链路层本地寻址，不跨网段路由。",
    )
    tf(
        CH8, "UDP 的连接特性", 1,
        "UDP 是面向连接的可靠传输协议，在发送数据前需要通过三次握手建立连接。",
        False,
        steps=[
            _step("回忆 UDP 特性", "UDP 是无连接、不保证可靠交付的传输层协议，首部只有 8 字节，没有三次握手。"),
            _step("指出三种握手归属", "三次握手是 TCP 建立连接的过程，题干把 TCP 的特性安到了 UDP 上，故错误。"),
        ],
        mistakes=["把 TCP 的三次握手当成 UDP 的机制。",
                  "认为 UDP 不可靠就不能用于实际传输；实时音视频常用 UDP，由应用层处理丢包。"],
        tags=_base_tags(CH8, "UDP 的连接特性", ["判断题", "传输层"]),
        advice="TCP 面向连接、可靠、有握手和确认；UDP 无连接、尽力交付、首部 8 字节，适合实时音视频、DNS 等场景。",
    )
    tf(
        CH8, "DNS 的作用", 1,
        "DNS 的主要作用是把域名解析为对应的 IP 地址。",
        True,
        steps=[
            _step("回忆 DNS 功能", "DNS（域名系统）是分布式数据库，负责在域名与 IP 地址等资源记录之间进行解析。"),
            _step("对照题干", "用户输入域名后，主机通过 DNS 查询得到 IP 地址，题干正确。"),
        ],
        mistakes=["认为 DNS 是给主机自动分配 IP 地址的协议；自动分配是 DHCP。",
                  "把 DNS 只理解为“域名注册”，忽略了解析功能。"],
        tags=_base_tags(CH8, "DNS 的作用", ["判断题", "DNS"]),
        advice="DNS 做域名→IP 解析，DHCP 做自动分配 IP 配置，NAT 做私有/公网地址转换，三者不要混淆。",
    )
    tf(
        CH8, "HTTPS 的安全边界", 2,
        "HTTPS 使用 TLS/SSL 对 HTTP 通信进行加密，因此可以保证网站内容一定真实可信。",
        False,
        steps=[
            _step("理解 HTTPS 提供的保护", "HTTPS 加密传输数据并验证服务器证书，可降低窃听和篡改风险。"),
            _step("指出其不能保证的内容", "HTTPS 不能保证网站内容真实、合法或无害；钓鱼网站也可能使用有效的 HTTPS 证书，因此题干错误。"),
        ],
        mistakes=["把 HTTPS 当成“网站一定可信”的证明，忽略内容本身可能虚假。",
                  "认为使用 HTTPS 后就不需要验证域名和证书是否有效。"],
        tags=_base_tags(CH8, "HTTPS 的安全边界", ["判断题", "HTTPS"]),
        advice="HTTPS 保护传输过程的机密性与完整性并验证服务器身份，但不担保网站内容的真实合法性；仍要核对域名和证书。",
    )
    tf(
        CH8, "布尔运算符的作用", 1,
        "在布尔逻辑检索中，AND 通常能缩小检索范围，OR 通常能扩大检索范围。",
        True,
        steps=[
            _step("理解 AND", "AND 要求两个检索词同时出现，满足条件的文献更少，检索范围更窄。"),
            _step("理解 OR", "OR 要求至少一个检索词出现，命中文献更多，检索范围更宽；题干正确。"),
        ],
        mistakes=["把 AND 与 OR 的作用记反。",
                  "认为 NOT 会扩大检索范围；NOT 是排除，通常缩小范围。"],
        tags=_base_tags(CH8, "布尔运算符的作用", ["判断题", "信息检索"]),
        advice="AND 缩小（同时）、OR 扩大（至少之一）、NOT 排除；实际检索常用括号组合，并注意运算符优先级。",
    )
    tf(
        CH8, "短语检索的作用", 1,
        "使用英文双引号进行短语检索，可以减少词语被拆分后产生的无关结果。",
        True,
        steps=[
            _step("理解短语检索", "引号要求检索词按给定顺序作为一个短语出现，而不是被拆成多个词分别匹配。"),
            _step("判断结果", "限制更强后，词序不符的无关结果会减少，题干的说法正确。"),
        ],
        mistakes=["认为双引号会扩大检索范围；它通常使匹配更严格、结果更少。",
                  "把中文引号“”当作英文双引号的检索语法，忽略了数据库要求的英文引号。"],
        tags=_base_tags(CH8, "短语检索的作用", ["判断题", "信息检索"]),
        advice="英文双引号做精确短语匹配，常与 AND/OR、字段限定组合使用；找不到结果时可去掉引号放宽检索。",
    )
    tf(
        CH8, "搜索引擎的工作过程", 2,
        "用户输入关键词后，搜索引擎的爬虫会实时抓取互联网上的所有网页再直接返回结果。",
        False,
        steps=[
            _step("回忆搜索引擎组成", "搜索引擎先用爬虫抓取网页并建立索引，用户查询时主要由查询处理器检索已建立的索引。"),
            _step("指出错误", "查询时并不会让爬虫实时抓取所有网页，否则速度无法保证；“所有网页”也不现实。"),
        ],
        mistakes=["把搜索引擎的查询过程与爬虫抓取过程混为一谈。",
                  "认为搜索引擎每次查询都重新抓取全网页面。"],
        tags=_base_tags(CH8, "搜索引擎的工作过程", ["判断题", "信息检索"]),
        advice="搜索引擎工作大致分为：爬虫抓取网页→建立索引→查询处理与结果排序；索引让检索无需实时遍历全网。",
    )
    tf(
        CH8, "字段限定检索", 1,
        "在文献数据库中使用 author:王伟 这样的字段限定检索，可以把检索词限定在作者字段内。",
        True,
        steps=[
            _step("识别字段语法", "author: 是作者字段的限定前缀，表示只在该字段中匹配后面的检索词。"),
            _step("判断作用", "这样可减少正文中出现“王伟”造成的误检，题干的说法正确。"),
        ],
        mistakes=["认为 author: 是排序命令，或以为它只在题名字段查找。",
                  "把字段限定检索与布尔检索混为一谈；两者可以组合使用。"],
        tags=_base_tags(CH8, "字段限定检索", ["判断题", "信息检索"]),
        advice="字段限定提高查准率，常见字段有 title、author、abstract、keyword、source；可与布尔检索式组合使用。",
    )

    # 填空 14
    for stem, ans, al, kp, steps, mistakes, advice in [
        ("IPv6 地址的长度是 ______ 位。", "128", ["一百二十八"],
         "IPv6 地址长度",
         ["IPv6 把地址长度从 IPv4 的 32 位扩展到 128 位。",
          "128 位可提供约 2¹²⁸ 个地址，因此填 128。"],
         ["填写 64，把 IPv6 的长度与 IPv4 混淆或误记成 64 位。",
          "填写 32，这是 IPv4 的地址长度。"],
         "IPv4=32 位，IPv6=128 位；IPv6 通常写成 8 组 4 位十六进制数，用冒号分隔。"),
        ("HTTPS 服务默认使用的 TCP 端口号是 ______。", "443", ["443端口"],
         "HTTPS 默认端口",
         ["HTTPS 在 HTTP 基础上加入 TLS/SSL，默认使用 TCP 443 端口。",
          "HTTP 的默认端口是 80，二者不要混淆。"],
         ["填写 80，把 HTTP 的端口当成 HTTPS 的端口。",
          "填写 8080，8080 常作为 HTTP 代理或备用端口，并非浏览器访问 HTTPS 的默认端口。"],
         "HTTP=80，HTTPS=443；URL 中省略端口时浏览器按协议使用默认端口。"),
        ("HTTP 服务默认使用的 TCP 端口号是 ______。", "80", ["80端口"],
         "HTTP 默认端口",
         ["HTTP 是应用层协议，默认使用 TCP 的 80 端口。",
          "浏览器访问以 http:// 开头的 URL 且未写端口时，默认连接 80 端口。"],
         ["填写 443，把 HTTPS 的默认端口当成 HTTP 的。",
          "填写 21，21 是 FTP 控制连接的默认端口。"],
         "HTTP=80、HTTPS=443、FTP 控制=21、SSH=22；端口是传输层用于区分应用进程的编号。"),
        ("DNS 查询默认使用的 UDP 端口号是 ______。", "53", ["53端口"],
         "DNS 默认端口",
         ["DNS 查询通常使用 UDP 的 53 端口；当响应较大或进行区域传送时会使用 TCP 53。",
          "因此题干的默认端口应填 53。"],
         ["填写 67，67 是 DHCP 服务器使用的端口。",
          "填写 123，123 是 NTP 网络时间协议的端口。"],
         "DNS=53（UDP/TCP 都用 53，常规查询用 UDP），DHCP 服务器=67、客户端=68；记清常用端口。"),
        ("SMTP 默认使用的 TCP 端口号是 ______。", "25", ["25端口"],
         "SMTP 默认端口",
         ["SMTP 是发送和转发电子邮件的应用层协议，默认使用 TCP 25 端口。",
          "POP3=110、IMAP=143，用于收信，与 SMTP 不同。"],
         ["填写 110，110 是 POP3 的端口，用于接收邮件。",
          "填写 143，143 是 IMAP 的端口。"],
         "SMTP=25（发信），POP3=110、IMAP=143（收信）；考试中常把这三个端口放在一起考。"),
        ("FTP 控制连接默认使用的 TCP 端口号是 ______。", "21", ["21端口"],
         "FTP 默认端口",
         ["FTP 使用两条连接：控制连接默认端口 21，数据连接默认端口 20。",
          "题干问控制连接，因此填 21。"],
         ["填写 20，20 是 FTP 数据连接的默认端口。",
          "填写 23，23 是 Telnet 的默认端口。"],
         "FTP 控制连接=21，数据连接=20（主动模式）；SSH=22，Telnet=23。注意 FTP 的两条连接。"),
        ("SSH 远程登录默认使用的 TCP 端口号是 ______。", "22", ["22端口"],
         "SSH 默认端口",
         ["SSH 提供加密的远程登录和文件传输，默认使用 TCP 22 端口。",
          "Telnet 使用 23 端口且不加密，二者常作对比。"],
         ["填写 23，这是 Telnet 的端口且 Telnet 不提供加密。",
          "填写 21，这是 FTP 控制连接的端口。"],
         "SSH=22（加密远程登录），Telnet=23（明文），FTP=21/20；运维中推荐 SSH 而不是 Telnet。"),
        ("把域名解析为 IP 地址的系统称为 ______（填英文缩写）。", "DNS", ["域名系统", "Domain Name System"],
         "DNS 的名称",
         ["DNS 是 Domain Name System 的缩写，即域名系统。",
          "它负责把便于记忆的域名解析为网络通信使用的 IP 地址。"],
         ["填写 DHCP，DHCP 用于自动分配 IP 地址，不负责域名解析。",
          "填写 NAT，NAT 是地址转换技术。"],
         "DNS=域名系统（解析域名）；DHCP=动态主机配置协议（分配地址）；NAT=网络地址转换；三者功能不同。"),
        ("为主机自动分配 IP 地址、子网掩码和默认网关等配置的协议是 ______（填英文缩写）。", "DHCP",
         ["动态主机配置协议", "Dynamic Host Configuration Protocol"],
         "DHCP 协议",
         ["DHCP 可以在主机接入网络时自动下发 IP 地址、子网掩码、默认网关和 DNS 等配置。",
          "因此应填 DHCP。"],
         ["填写 DNS，DNS 只负责域名解析，不会自动给主机分配 IP 配置。",
          "填写 NAT，NAT 负责地址转换。"],
         "DHCP=自动配置 IP；DNS=域名解析；NAT=地址转换。DHCP 基于 UDP，服务器端口 67、客户端端口 68。"),
        ("把私有 IP 地址转换为公网 IP 地址、使内网主机可以访问互联网的技术是 ______（填英文缩写）。", "NAT",
         ["网络地址转换", "Network Address Translation"],
         "NAT 技术",
         ["NAT 在路由器等设备上把私有地址转换为公网地址，并维护对应关系，使多个内网主机共享公网地址访问互联网。",
          "因此填 NAT。"],
         ["填写 DNS，DNS 是域名解析而不是地址转换。",
          "填写 DHCP，DHCP 负责自动分配地址，不负责私有到公网的转换。"],
         "NAT=网络地址转换（私有↔公网）；它缓解了 IPv4 地址不足，但会破坏端到端透明性，增加追踪难度。"),
        ("在 OSI 参考模型中，数据链路层的协议数据单元（PDU）称为 ______。", "帧",
         ["数据帧", "frame"],
         "数据链路层 PDU",
         ["OSI 各层 PDU：物理层是比特，数据链路层是帧，网络层是分组（IP 数据报），传输层是报文段（TCP）或用户数据报（UDP）。",
          "题干问数据链路层，因此填“帧”。"],
         ["填写“分组”或“数据包”，那是网络层的 PDU。",
          "填写“比特”，那是物理层的传输单位。"],
         "记各层 PDU：物理层比特、数据链路层帧、网络层分组、传输层段、应用层报文；封装时逐层加首部。"),
        ("在 TCP/IP 参考模型中，IP 协议位于 ______ 层。", "网际层",
         ["网络层", "IP 层", "网际层（网络层）"],
         "IP 所在层次",
         ["TCP/IP 参考模型从下到上为网络接口层、网际层、传输层、应用层。",
          "IP 协议负责分组寻址与转发，处于网际层；在 OSI 中对应网络层。"],
         ["填写“传输层”，传输层是 TCP/UDP 所在层。",
          "填写“应用层”，HTTP/DNS 等才在应用层。"],
         "TCP/IP 的网际层（网络层）包含 IP、ICMP 等协议；传输层是 TCP/UDP，应用层是 HTTP/FTP/DNS 等。"),
        ("在布尔逻辑检索中，要求两个检索词必须同时出现的运算符是 ______。", "AND",
         ["and", "逻辑与"],
         "AND 运算符",
         ["AND 连接的检索词必须同时出现在同一文献中，起到缩小检索范围的作用。",
          "因此应填 AND。"],
         ["填写 OR，OR 只要求至少一个检索词出现。",
          "填写 NOT，NOT 用于排除检索词。"],
         "AND=同时出现（缩小范围），OR=至少一个出现（扩大范围），NOT=排除；三者可组合并需用括号明确优先级。"),
        ("使用英文双引号括起一个词组进行检索，这种方法称为 ______ 检索。", "短语",
         ["词组", "短语检索", "精确短语"],
         "短语检索",
         ["英文双引号用于精确短语检索，要求词组内的词按给定顺序相邻出现。",
          "题干描述的正是短语检索（词组检索）。"],
         ["填写“字段”，字段检索用 author:、title: 等前缀，不用双引号。",
          "填写“截词”，截词检索使用 *、? 等通配符。"],
         "双引号=短语检索，* 或 ?=截词/通配检索，字段前缀=字段限定检索，AND/OR/NOT=布尔检索。"),
    ]:
        fill(
            CH8, kp, 1, stem, ans, aliases=al,
            steps=[_step("回忆知识点", steps[0]), _step("匹配答案", steps[1])],
            mistakes=mistakes, tags=_base_tags(CH8, kp, ["填空题", "计算机网络"]),
            advice=advice,
        )


def build_ch8():
    build_ch8_calc()
    build_ch8_concept()
    build_ch8_other()
    assert len([q for q in questions if q["chapter"] == CH8]) == CHAPTER_COUNT[CH8], (
        len([q for q in questions if q["chapter"] == CH8]), CHAPTER_COUNT[CH8]
    )


# ===========================================================================
# 九、信息安全与社会责任（40）
# ===========================================================================

CH9 = "信息安全与社会责任"

C9_TABLE = [
    ("信息安全", "保护信息的机密性、完整性、可用性，并兼顾真实性、不可否认性等属性"),
    ("机密性", "保证信息只被授权用户访问、不被未授权泄露的安全属性"),
    ("完整性", "保证信息在存储和传输过程中未被未授权地篡改、删除或破坏"),
    ("可用性", "保证授权用户在需要时能够及时访问信息或使用相关服务"),
    ("不可否认性", "通过数字签名等机制使发送方不能否认已经发送的信息"),
    ("计算机病毒", "寄生于文件或程序、可自我复制并通过运行传播的恶意代码"),
    ("蠕虫", "利用网络漏洞自动复制和传播、不需要宿主文件即可扩散的恶意程序"),
    ("木马", "伪装成正常软件、在用户不知情时窃取信息或开放后门的恶意程序"),
    ("勒索软件", "加密用户文件或锁定系统并要求支付赎金以恢复访问的恶意程序"),
    ("钓鱼邮件", "伪装成可信来源、诱导收件人点击链接、下载附件或提供账号信息的诈骗邮件"),
    ("社会工程学", "利用人的信任、恐惧或好奇等心理弱点诱骗其泄露信息或执行操作的攻击方式"),
    ("暴力破解", "穷举所有可能的口令组合来尝试登录的攻击方式"),
    ("SQL 注入", "把恶意 SQL 片段插入输入参数、诱使应用执行非预期数据库操作的攻击"),
    ("分布式拒绝服务", "控制大量被感染的终端同时向目标发送海量请求，使其无法正常提供服务"),
    ("对称加密", "加密和解密使用相同密钥的密码体制"),
    ("非对称加密", "加密和解密使用不同的一对公钥和私钥的密码体制"),
    ("公钥", "非对称密码中可公开分发、用于加密或验证签名的密钥"),
    ("私钥", "非对称密码中由持有者保密、用于解密或生成签名的密钥"),
    ("数字签名", "用发送方私钥对消息摘要进行密码运算、供接收方用公钥验证的机制"),
    ("数字证书", "由证书颁发机构签发、把公钥与持有者身份绑定起来的电子文件"),
    ("证书颁发机构 CA", "负责签发、管理和吊销数字证书、为公钥与身份绑定提供信任背书的机构"),
    ("哈希函数", "把任意长度数据映射为固定长度摘要、且难以由摘要反推原数据的算法"),
    ("防火墙", "置于内网与外部网络之间、按安全策略过滤进出网络流量的设备或软件"),
    ("入侵检测系统", "监测网络或主机行为、发现可疑活动并发出警报的安全系统"),
    ("VPN", "在公共网络上建立加密隧道、实现远程安全接入的技术"),
    ("多因素认证", "结合密码、手机验证码、指纹等两种或以上不同类型的身份凭证进行认证"),
    ("最小权限原则", "只授予用户完成工作所必需的最小访问权限"),
    ("数据备份", "把数据复制到其他介质或位置，以便在原数据损坏或丢失后恢复"),
    ("个人隐私", "自然人享有的私人生活安宁与私人信息依法受到保护、不被非法侵扰或泄露的权益"),
    ("著作权", "作者对其创作的文学、艺术和科学作品依法享有的权利"),
    ("开源许可证", "规定开源软件允许使用、修改和再分发条件及义务的法律许可协议"),
]


def _c9_index(term):
    for i, (t, _) in enumerate(C9_TABLE):
        if t == term:
            return i
    raise KeyError(term)


def build_ch9():
    # 3 道计算单选
    sc(
        CH9, "凯撒密码加密", 2,
        "在简单凯撒密码中，每个英文字母按字母表顺序向后移动 3 位（A→D，…，X→A，Y→B，Z→C）。"
        "明文 NET 加密后的结果是（　）。",
        "QHW", ["PHW", "QGV", "ODU"],
        steps=[
            _step("逐字母平移", "N 向后 3 位是 Q，E 向后 3 位是 H，T 向后 3 位是 W。"),
            _step("合并结果", "按原顺序拼接，密文为 QHW。"),
        ],
        tags=_base_tags(CH9, "凯撒密码加密", ["密码学", "计算"]),
        advice="凯撒密码就是字母表上的循环平移；做这类题逐个字母数 3 位，超过 Z 就回到 A 继续数。",
        checks=[{"kind": "expr",
                 "expr": "''.join(chr((ord(c)-65+3)%26+65) for c in 'NET')",
                 "expected": "QHW", "desc": "NET 经凯撒 +3 加密"}],
    )
    sc(
        CH9, "对称密钥数量", 2,
        "有 10 个用户需要两两进行保密通信，采用对称加密体制，且每一对用户使用不同的密钥。"
        "共需要多少把密钥（　）。",
        "45", ["90", "100", "10"],
        steps=[
            _step("把用户两两配对", "每对用户需要一把共享密钥，密钥数等于从 10 人中任选 2 人的组合数。"),
            _step("计算组合数", "C(10,2)=10×9÷2=45，所以需要 45 把密钥。"),
        ],
        tags=_base_tags(CH9, "对称密钥数量", ["密码学", "组合计数"]),
        advice="n 个用户两两使用不同对称密钥时，密钥数为 n(n−1)/2；用户越多密钥管理越困难，这也是非对称密码的优势所在。",
        checks=[{"kind": "expr", "expr": "10*9//2", "expected": 45,
                 "desc": "10 用户两两共享的对称密钥数"}],
    )
    sc(
        CH9, "口令穷举时间估算", 3,
        "某系统使用 6 位数字口令，每位可取 0～9 且允许重复。若攻击者每秒可尝试 1000 个不同口令，"
        "不考虑账户锁定，则穷举全部可能口令最坏需要多少秒（　）。",
        "1000 秒", ["100 秒", "10000 秒", "600 秒"],
        steps=[
            _step("计算口令总数", "每位 10 种可能，6 位共有 10⁶=1,000,000 种口令。"),
            _step("用总数除以尝试速度", "1,000,000 ÷ 1000=1000 秒。"),
        ],
        tags=_base_tags(CH9, "口令穷举时间估算", ["口令安全", "计算"]),
        advice="口令空间大小=每位取值数^位数；穷举最坏时间=口令空间÷尝试速度。增加长度或增加字符种类都能显著扩大口令空间。",
        checks=[{"kind": "expr", "expr": "10**6/1000", "expected": 1000,
                 "desc": "6 位数字口令穷举时间"}],
    )
    # 7 道定义单选
    for term in ["机密性", "木马", "钓鱼邮件", "哈希函数", "多因素认证", "入侵检测系统", "最小权限原则"]:
        concept_desc_sc(CH9, C9_TABLE, _c9_index(term), "信息安全概念",
                        prefix="关于信息安全，")
    # 5 道显式单选
    sc(
        CH9, "非对称加密的加解密密钥", 2,
        "在非对称密码体制中，甲要向乙发送保密消息，甲使用乙的公钥加密，乙收到后应使用（　）解密。",
        "乙的私钥", ["乙的公钥", "甲的公钥", "甲的私钥"],
        steps=[
            _step("明确公钥加密的方向", "用乙的公钥加密后，只有掌握对应私钥的乙才能解密。"),
            _step("排除其他组合", "甲的公钥与甲有关，对解密乙收到的密文没有帮助；乙的公钥不能解密它自己加密的数据。"),
        ],
        tags=_base_tags(CH9, "非对称加密的加解密密钥", ["非对称加密", "密钥用途"]),
        advice="公钥加密实现保密通信：用接收方公钥加密，接收方用私钥解密；私钥签名实现身份认证：用发送方私钥签名，接收方用其公钥验证。",
    )
    sc(
        CH9, "发现漏洞的正确处理", 2,
        "某同学发现一个网站存在 SQL 注入漏洞，并且能够看到其他用户的信息。按照法律与安全规范，"
        "最恰当的做法是（　）。",
        "停止进一步访问相关数据，并通过官方渠道向网站或漏洞平台报告",
        ["把漏洞和用户数据发布到网上炫耀", "继续读取更多用户数据做实验", "私下联系网站索要高额报酬"],
        steps=[
            _step("判断行为边界", "发现漏洞后继续读取或公开用户数据，可能侵犯他人个人信息，不能以“测试”为借口。"),
            _step("选择负责任披露", "应停止访问、保护数据，通过官方渠道报告漏洞，配合修复；不得非法牟利或公开隐私。"),
        ],
        tags=_base_tags(CH9, "发现漏洞的正确处理", ["社会责任", "漏洞披露"]),
        advice="网络安全测试要获得授权并限定范围；发现漏洞应负责任地报告，不能非法获取、泄露或买卖数据。",
    )
    sc(
        CH9, "可疑短信的应对", 1,
        "收到自称银行客服的短信，称账户异常并附有链接，要求填写密码和短信验证码。正确的做法是（　）。",
        "不点击链接，通过银行官方客服电话或官方 App 核实",
        ["点击链接并填写信息以免账户被冻结", "把验证码发给短信中的“客服”", "转发给同学并让他们也填写"],
        steps=[
            _step("识别可疑点", "正规机构不会通过短信链接索要密码或短信验证码，这种短信具有典型的钓鱼特征。"),
            _step("选择安全做法", "应通过银行官方客服电话或官方 App 核实，不点陌生链接，不泄露密码与验证码。"),
        ],
        tags=_base_tags(CH9, "可疑短信的应对", ["防诈骗", "社会责任"]),
        advice="凡是要求提供密码、验证码或转账到“安全账户”的短信/电话都要警惕；通过官方渠道主动核实，不点击不明链接。",
    )
    sc(
        CH9, "软件正版与许可", 1,
        "某同学需要使用一款付费软件完成课程作业。下列做法符合法律和学术诚信要求的是（　）。",
        "使用学校提供的正版授权或选择免费开源替代软件，并遵守其许可协议",
        ["从不明网站下载破解版软件", "购买一个账号后分享给全班同学", "把别人的序列号发到班级群"],
        steps=[
            _step("判断行为的合法性", "破解、共享账号或序列号通常违反著作权法与软件许可协议，也带来恶意软件风险。"),
            _step("选择合规方案", "使用学校正版授权或合法的免费/开源替代品，并按许可协议使用，是符合要求的做法。"),
        ],
        tags=_base_tags(CH9, "软件正版与许可", ["社会责任", "知识产权"]),
        advice="使用软件要看授权范围：正版、免费、开源各有许可条件；不下载破解版、不传播他人序列号，尊重著作权。",
    )
    sc(
        CH9, "口令设置的安全性", 1,
        "下列口令设置方式中，安全性相对较高的是（　）。",
        "由大小写字母、数字和符号组成且不含个人信息的长口令",
        ["12345678", "自己的出生日期", "姓名拼音加 123"],
        steps=[
            _step("比较口令空间", "长度更长、字符种类更多的口令空间更大，攻击者更难以猜解或穷举。"),
            _step("排除弱口令", "12345678、生日、姓名拼音加数字都是常见弱口令，容易被字典或针对性猜测攻破。"),
        ],
        tags=_base_tags(CH9, "口令设置的安全性", ["口令安全", "社会责任"]),
        advice="强口令应足够长，混合多种字符且不含姓名、生日、手机号等个人信息；不同网站应使用不同口令，可借助密码管理器。",
    )

    # 6 道多选
    mc(
        CH9, "信息安全的基本属性", 2,
        "关于信息安全的基本属性，下列说法正确的有（　）。",
        ["机密性要求信息不被未授权的用户获取",
         "完整性要求信息不被未授权地篡改或破坏",
         "可用性要求授权用户在需要时能访问信息或服务",
         "不可否认性可由数字签名等机制支持"],
        ["可用性是指信息不能被任何用户访问"],
        steps=[
            _step("回忆信息安全属性", "信息安全通常包括机密性、完整性、可用性，还包括真实性、不可否认性、可控性等。"),
            _step("排除错误项", "可用性是“授权用户能及时使用”，不是“任何人不能访问”；故最后一项错误。"),
        ],
        tags=_base_tags(CH9, "信息安全的基本属性", ["多选题", "信息安全"]),
        advice="CIA：机密性（不泄露）、完整性（不被改）、可用性（能用）；此外还有真实性、不可否认性、可控性等。",
    )
    mc(
        CH9, "恶意软件的类型与特征", 2,
        "关于计算机病毒、蠕虫、木马和勒索软件，下列说法正确的有（　）。",
        ["计算机病毒具有传染性、潜伏性和破坏性等特征",
         "蠕虫通常利用网络漏洞自动复制和传播，不一定需要宿主文件",
         "木马常伪装成正常程序，在用户不知情时窃取信息或开放后门",
         "勒索软件通常加密文件或锁定系统，并以恢复访问为条件索要赎金"],
        ["计算机病毒只能通过 U 盘传播，不能通过网络传播"],
        steps=[
            _step("区分恶意软件的类型", "病毒需要宿主并自我复制；蠕虫利用漏洞网络传播；木马伪装并隐藏；勒索软件以勒索为目的。"),
            _step("核对传播途径", "计算机病毒可通过网络下载、邮件附件、共享文件等多种途径传播，并非只能靠 U 盘，故最后一项错误。"),
        ],
        tags=_base_tags(CH9, "恶意软件的类型与特征", ["多选题", "恶意软件"]),
        advice="病毒（需宿主、传染）、蠕虫（网络自动传播）、木马（伪装后门）、勒索软件（加密索赎）；恶意软件可通过多种途径传播。",
    )
    mc(
        CH9, "常见网络攻击方式", 2,
        "关于常见的网络攻击方式，下列说法正确的有（　）。",
        ["钓鱼邮件常伪装成可信来源，诱导用户点击链接或提供账号信息",
         "社会工程学攻击利用人的心理弱点骗取信息或权限",
         "暴力破解通过穷举口令组合尝试登录",
         "DDoS 攻击通过大量受控主机同时向目标发送请求，使其无法正常服务"],
        ["SQL 注入只能通过物理接触服务器来实施"],
        steps=[
            _step("逐项核对攻击方式", "钓鱼利用伪装；社会工程学利用心理；暴力破解靠穷举；DDoS 靠大量流量/请求耗尽资源。"),
            _step("排除错误项", "SQL 注入通过应用层的输入漏洞远程实施，不需要物理接触服务器，故最后一项错误。"),
        ],
        tags=_base_tags(CH9, "常见网络攻击方式", ["多选题", "网络攻击"]),
        advice="技术攻击（暴力破解、SQL 注入、DDoS）与心理攻击（钓鱼、社会工程学）要区分；防范需技术措施与安全意识并重。",
    )
    mc(
        CH9, "密码学基础概念", 2,
        "关于对称加密、非对称加密、哈希函数和数字签名，下列说法正确的有（　）。",
        ["对称加密的加密密钥和解密密钥相同",
         "非对称加密使用一对公钥和私钥，公钥可以公开分发",
         "哈希函数把任意长度输入映射为固定长度摘要，且通常难以由摘要反推原文",
         "数字签名可用发送方私钥生成，接收方用发送方公钥验证"],
        ["任何人都可以用接收方公钥解密用该公钥加密的数据"],
        steps=[
            _step("回忆密码学基础", "对称加密用同一密钥；非对称加密用公/私钥对；哈希得到固定长度摘要且不可逆；数字签名用发送方私钥生成、公钥验证。"),
            _step("排除错误项", "用接收方公钥加密的数据只有接收方私钥能解密，公钥本身不能解密；故最后一项错误。"),
        ],
        tags=_base_tags(CH9, "密码学基础概念", ["多选题", "密码学"]),
        advice="公钥加密→私钥解密（保密）；私钥签名→公钥验证（身份与完整性）；哈希用于完整性校验和口令存储（加盐）。",
    )
    mc(
        CH9, "常用安全防护措施", 2,
        "关于网络安全防护措施，下列说法正确的有（　）。",
        ["防火墙可以根据安全策略过滤进出的网络流量",
         "入侵检测系统可以监测可疑活动并发出警报",
         "VPN 可在公共网络上建立加密通道，实现安全远程接入",
         "多因素认证要求结合两种或以上不同类型的身份凭证"],
        ["安装杀毒软件后就不需要再更新操作系统补丁"],
        steps=[
            _step("核对安全措施", "防火墙过滤流量；IDS 监测与告警；VPN 加密隧道；多因素认证提高登录安全性。"),
            _step("排除错误项", "杀毒软件无法替代系统补丁，漏洞补丁修复的是系统自身缺陷；不更新补丁会留下被利用的风险。"),
        ],
        tags=_base_tags(CH9, "常用安全防护措施", ["多选题", "安全防护"]),
        advice="安全是纵深防御：补丁更新、杀毒、防火墙、IDS、VPN、多因素认证、备份与安全意识要配合使用，没有单一“银弹”。",
    )
    mc(
        CH9, "网络行为的法律与道德责任", 2,
        "关于网络环境中的法律与道德责任，下列说法正确的有（　）。",
        ["不得非法收集、使用、加工、传输他人个人信息",
         "未经授权不得复制、传播他人的软件、影视等作品",
         "不得编造、传播虚假信息扰乱公共秩序",
         "发现网络漏洞应向平台或主管部门报告，不得非法利用"],
        ["只要是为了学习技术，就可以未经授权入侵他人的计算机系统查看数据"],
        steps=[
            _step("核对法律要求", "个人信息受法律保护；著作权人的作品受著作权法保护；编造传播虚假信息扰乱秩序可能违法；漏洞不得非法利用。"),
            _step("排除错误项", "“为了学习技术”不是未经授权入侵他人系统的合法理由，仍可能构成违法犯罪。"),
        ],
        tags=_base_tags(CH9, "网络行为的法律与道德责任", ["多选题", "社会责任"]),
        advice="网络不是法外之地：不侵犯隐私、不侵犯著作权、不造谣传谣、不非法入侵；学习和研究应遵守授权与法律边界。",
    )

    # 9 道判断
    tf(
        CH9, "机密性的含义", 1,
        "信息安全的机密性要求信息不被未授权的用户获取或泄露。",
        True,
        steps=[
            _step("回忆机密性", "机密性防止未授权用户读取信息，可通过加密、访问控制等措施实现。"),
            _step("对照题干", "题干描述与机密性的含义一致，故正确。"),
        ],
        mistakes=["把机密性与完整性混淆，认为机密性就是防止篡改。",
                  "认为只要加密就完全满足机密性，忽略了密钥管理和访问控制。"],
        tags=_base_tags(CH9, "机密性的含义", ["判断题", "信息安全属性"]),
        advice="机密性=不泄露；完整性=不被改；可用性=能使用。三者合称 CIA，缺一不可。",
    )
    tf(
        CH9, "对称加密的密钥", 1,
        "在对称加密体制中，加密和解密使用同一个密钥。",
        True,
        steps=[
            _step("回忆对称加密的定义", "对称加密又称共享密钥加密，加密方和解密方使用相同的密钥。"),
            _step("判断", "题干描述正确；其难点在于如何安全分发和保管共享密钥。"),
        ],
        mistakes=["把对称加密的“同一密钥”理解为“任何人都有同一密钥”。",
                  "把对称加密与非对称加密混淆，认为加密用公钥、解密用私钥。"],
        tags=_base_tags(CH9, "对称加密的密钥", ["判断题", "密码学"]),
        advice="对称加密加密、解密同密钥（如 AES、DES）；非对称加密用公钥加密、私钥解密，或私钥签名、公钥验证。",
    )
    tf(
        CH9, "哈希函数的特点", 1,
        "哈希函数可以把任意长度的输入映射为固定长度的摘要，并且通常难以由摘要反推出原始输入。",
        True,
        steps=[
            _step("理解哈希的性质", "哈希函数将任意长度输入压缩成固定长度摘要，具有单向性、确定性、抗碰撞性等要求。"),
            _step("对照题干", "题干准确描述了哈希的定长输出与难逆性，故正确。"),
        ],
        mistakes=["认为哈希函数可逆，可以把摘要还原成原明文。",
                  "把哈希摘要当作加密密文，认为使用密钥就能解密。"],
        tags=_base_tags(CH9, "哈希函数的特点", ["判断题", "哈希"]),
        advice="哈希用于完整性校验、数字签名、口令存储等；口令存储应使用加盐的慢哈希，不能直接用普通 MD5/SHA 存口令。",
    )
    tf(
        CH9, "数字签名的密钥方向", 2,
        "数字签名由发送方使用接收方的私钥生成，接收方使用自己的公钥验证。",
        False,
        steps=[
            _step("明确签名密钥归属", "数字签名由发送方使用自己的私钥对消息摘要运算生成；接收方用发送方的公钥验证。"),
            _step("指出错误", "题干把私钥说成接收方的、公钥说成接收方自己的，方向错误。实际是“发送方私钥签，发送方公钥验”。"),
        ],
        mistakes=["把数字签名与公钥加密的密钥方向混淆；加密用接收方公钥，签名用发送方私钥。",
                  "误以为接收方用自己的私钥验证签名。"],
        tags=_base_tags(CH9, "数字签名的密钥方向", ["判断题", "数字签名"]),
        advice="数字签名：发送方私钥签，接收方用发送方公钥验；保密通信：接收方公钥加密，接收方私钥解密。把两套方向分开记。",
    )
    tf(
        CH9, "安全软件的作用边界", 1,
        "只要安装了防火墙和杀毒软件，就能完全避免网络安全事故。",
        False,
        steps=[
            _step("认识安全软件的局限", "防火墙、杀毒软件只能降低风险，无法覆盖所有攻击（如钓鱼、社会工程学、零日漏洞）。"),
            _step("判断", "“完全避免”过于绝对，安全还需要补丁、备份、安全意识、访问控制等共同配合，故错误。"),
        ],
        mistakes=["把安全软件当成绝对保障，放松对陌生链接、弱口令的警惕。",
                  "认为装了软件就不需要更新病毒库和系统补丁。"],
        tags=_base_tags(CH9, "安全软件的作用边界", ["判断题", "安全意识"]),
        advice="安全是“技术+管理+意识”的组合：防火墙、杀毒软件、补丁更新、强口令、多因素认证、备份缺一不可，没有绝对安全。",
    )
    tf(
        CH9, "强口令的构造与使用", 1,
        "强口令应避免使用生日、手机号等容易猜测的信息，并且不同重要账户应尽量使用不同的口令。",
        True,
        steps=[
            _step("明确弱口令风险", "生日、手机号、姓名拼音等容易被社工或字典攻击猜到，不应作为口令主体。"),
            _step("认识口令复用风险", "一个网站泄露口令后，如果其他账户复用同一口令，攻击者可直接撞库登录，所以重要账户要使用不同口令。"),
        ],
        mistakes=["认为一个强口令可以在所有网站通用。",
                  "为了好记，把生日等人人可查的信息作为口令。"],
        tags=_base_tags(CH9, "强口令的构造与使用", ["判断题", "口令安全"]),
        advice="强口令：足够长、字符多样、不含个人信息、各站不同；可以使用密码管理器生成和保存，并开启多因素认证。",
    )
    tf(
        CH9, "公共 Wi-Fi 与网银安全", 2,
        "在咖啡厅的公共 Wi-Fi 下直接登录网银，不仅比使用手机移动数据更安全，还能避免账号被盗。",
        False,
        steps=[
            _step("认识公共 Wi-Fi 风险", "公共 Wi-Fi 可能被搭建为恶意热点，攻击者可进行中间人攻击、劫持页面或窃听未加密流量。"),
            _step("判断", "用移动数据通常比进入不可信的公共 Wi-Fi 更安全；直接登录网银还有钓鱼风险。题干说法错误。"),
        ],
        mistakes=["认为连上公共 Wi-Fi 就能安全上网，忽略网络可能被控制。",
                  "只关注 Wi-Fi 是否要密码，不核对热点名称和网站域名。"],
        tags=_base_tags(CH9, "公共 Wi-Fi 与网银安全", ["判断题", "安全意识"]),
        advice="公共 Wi-Fi 上谨慎处理敏感信息；优先使用移动数据或可信 VPN，核对网站域名与 HTTPS 证书，有条件时开启多因素认证。",
    )
    tf(
        CH9, "网络隐私与尊重他人", 1,
        "出于取乐，未经同学同意就把其照片发到网上并配上侮辱性文字，属于侵犯他人隐私和人格权益的不当行为。",
        True,
        steps=[
            _step("识别行为性质", "未经同意公开他人照片，可能侵犯肖像权、隐私权；配侮辱性文字还可能损害名誉权。"),
            _step("判断", "网络不是法外之地，这种行为侵犯他人合法权益，也可能违反学校纪律和法律规定，故正确。"),
        ],
        mistakes=["认为“只是开玩笑”就不构成侵权，忽略对他人权益的伤害。",
                  "认为只要照片已经公开，任何人都可以随意使用和配文。"],
        tags=_base_tags(CH9, "网络隐私与尊重他人", ["判断题", "社会责任"]),
        advice="发布涉及他人的照片、聊天记录、个人信息前应征得同意；不辱骂、不造谣、不人肉搜索，对自己的网络言行负责。",
    )
    tf(
        CH9, "引用与著作权", 2,
        "在网络上转载他人文章时，只要注明作者和出处，就一定可以不经授权任意使用。",
        False,
        steps=[
            _step("区分注明出处与获得许可", "注明作者和出处是学术规范和尊重著作权的表现，但并不等于获得了复制、传播的授权。"),
            _step("判断", "是否可以使用还需看是否属于合理使用、是否取得许可或作品是否采用允许再用的开放许可；“一定可以”错误。"),
        ],
        mistakes=["以为写上“来源：网络”就可以随意转载全文。",
                  "把合理使用理解为“只要不是商业用途就可以随意使用”。"],
        tags=_base_tags(CH9, "引用与著作权", ["判断题", "知识产权"]),
        advice="引用应控制必要范围、注明出处并不得影响原作者正常使用；转载全文、用于商业用途等通常需要取得授权或确认许可。",
    )

    # 10 道填空
    fill(
        CH9, "信息安全三属性", 1,
        "信息安全保护的三项基本属性是机密性、完整性和 ______。",
        "可用性",
        aliases=["Availability", "可用"],
        steps=[
            _step("回忆 CIA 三属性", "机密性防止泄露、完整性防止篡改、可用性保证授权用户能使用信息或服务。"),
            _step("对应题干", "题干已给出机密性、完整性，缺少的是可用性。"),
        ],
        mistakes=["填写“不可否认性”，它也是信息安全属性但不属于 CIA 三项基本属性组合中的第三项。",
                  "填写“真实性”，同样不是 CIA 的第三项。"],
        tags=_base_tags(CH9, "信息安全三属性", ["填空题", "信息安全"]),
        advice="CIA=机密性、完整性、可用性；不要因为其他属性也常见就忽略题干“三项基本属性”的限定。",
    )
    fill(
        CH9, "数字签名", 2,
        "用发送方私钥对消息摘要进行密码运算、接收方用发送方公钥验证的机制称为 ______。",
        "数字签名",
        aliases=["电子签名", "Digital Signature"],
        steps=[
            _step("回忆签名流程", "发送方先对消息计算摘要，再用自己的私钥对摘要进行密码运算；接收方用发送方公钥验证。"),
            _step("对应概念", "这种机制称为数字签名，可提供完整性、身份认证和不可否认性。"),
        ],
        mistakes=["填写“数字证书”，数字证书主要由 CA 签发，用于把公钥与身份绑定。",
                  "填写“哈希函数”，哈希只生成摘要，不能单独提供身份认证。"],
        tags=_base_tags(CH9, "数字签名", ["填空题", "密码学"]),
        advice="数字签名用发送方私钥签、发送方公钥验；数字证书由 CA 签发，用来证明公钥属于谁。",
    )
    fill(
        CH9, "哈希函数", 1,
        "把任意长度的数据映射为固定长度摘要、且难以由摘要反推原数据的算法称为 ______ 函数。",
        "哈希",
        aliases=["散列", "Hash", "hash", "杂凑"],
        steps=[
            _step("回忆功能", "哈希函数把任意长度输入变为固定长度摘要，具有确定性、单向性、抗碰撞性等要求。"),
            _step("区分加密", "哈希不需要密钥、不可逆，通常用于完整性校验、数字签名和口令存储；所以填“哈希”。"),
        ],
        mistakes=["填写“加密”，加密可逆且用密钥解密，哈希是单向的。",
                  "填写“压缩”，压缩通常可还原，哈希是信息摘要且不可逆。"],
        tags=_base_tags(CH9, "哈希函数", ["填空题", "密码学"]),
        advice="哈希函数=定长摘要、难逆、抗碰撞；用于校验完整性、签名摘要和口令存储（应加盐并使用慢哈希）。",
    )
    fill(
        CH9, "非对称密码的公钥", 1,
        "在非对称密码体制中，可以公开分发、用于加密或验证签名的密钥称为 ______。",
        "公钥",
        aliases=["公开密钥", "public key", "Public Key"],
        steps=[
            _step("区分密钥用途", "非对称密码有一对密钥：公钥可公开，私钥由持有者保密。"),
            _step("匹配题干", "用于加密或验证签名、可公开分发的就是公钥。"),
        ],
        mistakes=["填写“私钥”，私钥不能公开分发。",
                  "填写“对称密钥”，对称加密双方使用同一把密钥，不存在公钥私钥之分。"],
        tags=_base_tags(CH9, "非对称密码的公钥", ["填空题", "密码学"]),
        advice="公钥公开、私钥保密；公钥加密→私钥解密；私钥签名→公钥验证。",
    )
    fill(
        CH9, "数字证书", 1,
        "由证书颁发机构（CA）签发、把公钥与持有者身份绑定起来的电子文件称为 ______。",
        "数字证书",
        aliases=["电子证书", "Digital Certificate"],
        steps=[
            _step("回忆证书的作用", "数字证书把公钥和证书持有者的身份信息绑定，并由 CA 用数字签名保证其可信。"),
            _step("匹配题干", "由 CA 签发、绑定公钥与身份的电子文件就是数字证书。"),
        ],
        mistakes=["填写“数字签名”，数字签名是对消息的认证机制，不是绑定身份的电子文件。",
                  "填写“公钥”，公钥本身不能证明它属于谁，需要证书来绑定。"],
        tags=_base_tags(CH9, "数字证书", ["填空题", "PKI"]),
        advice="数字证书=CA 签发的“公钥身份证”；浏览器访问 HTTPS 时会校验证书链、域名和有效期。",
    )
    fill(
        CH9, "网络钓鱼", 1,
        "攻击者伪装成银行或快递客服，发送短信诱导用户点击链接并填写账号、密码，这类攻击属于 ______ 攻击。",
        "钓鱼",
        aliases=["网络钓鱼", "phishing", "Phishing"],
        steps=[
            _step("识别攻击特征", "伪装成可信机构，用短信或邮件诱导用户点击链接、提供账号密码，是典型的钓鱼攻击。"),
            _step("对应术语", "这种利用虚假信息骗取凭据的行为称为钓鱼（网络钓鱼）。"),
        ],
        mistakes=["填写“暴力破解”，暴力破解是穷举口令，不靠欺骗。",
                  "填写“DDoS”，DDoS 是拒绝服务攻击，不是骗取凭据。"],
        tags=_base_tags(CH9, "网络钓鱼", ["填空题", "网络攻击"]),
        advice="钓鱼利用人的信任与紧迫感；不点陌生链接、不轻易提供密码验证码、从官方入口进入网站并核对域名。",
    )
    fill(
        CH9, "分布式拒绝服务攻击", 1,
        "攻击者控制大量被感染的终端，同时向目标服务器发送海量请求，使其无法正常提供服务，这种攻击称为 ______（填英文缩写）。",
        "DDoS",
        aliases=["分布式拒绝服务", "分布式拒绝服务攻击", "Distributed Denial of Service"],
        steps=[
            _step("理解攻击方式", "大量主机同时向目标发送请求，耗尽目标带宽、连接或计算资源，导致正常用户无法访问。"),
            _step("写出缩写", "这种攻击叫分布式拒绝服务攻击，缩写为 DDoS；只由一台主机发起的叫 DoS。"),
        ],
        mistakes=["填写 DoS，DoS 是单台主机发起的拒绝服务攻击，题干强调“大量终端”。",
                  "填写 SQL 注入，SQL 注入是应用层漏洞利用，不是流量型拒绝服务。"],
        tags=_base_tags(CH9, "分布式拒绝服务攻击", ["填空题", "网络攻击"]),
        advice="DoS=单源拒绝服务，DDoS=分布式拒绝服务；防御需要流量清洗、限流、CDN 和应急响应等。",
    )
    fill(
        CH9, "最小权限原则", 1,
        "只授予用户完成当前工作所必需的最小访问权限，这一安全原则称为 ______ 原则。",
        "最小权限",
        aliases=["最小特权", "Least Privilege"],
        steps=[
            _step("理解原则", "最小权限原则要求用户、程序或进程只拥有完成其任务所必需的最少权限，并尽量缩短授权时间。"),
            _step("对应术语", "题干描述的就是最小权限原则。"),
        ],
        mistakes=["填写“权限隔离”，它不是题干所述原则的标准名称。",
                  "填写“访问控制”，访问控制是更广义的机制，题干描述的是其最小权限原则。"],
        tags=_base_tags(CH9, "最小权限原则", ["填空题", "安全原则"]),
        advice="最小权限可限制账号被盗或程序被利用后的影响范围；配合职责分离、定期审计、及时回收权限效果更好。",
    )
    fill(
        CH9, "VPN 技术", 1,
        "在公共网络上建立加密通道、实现远程安全接入的技术称为 ______（填英文缩写）。",
        "VPN",
        aliases=["虚拟专用网", "虚拟专用网络", "Virtual Private Network"],
        steps=[
            _step("理解功能", "VPN 在公共网络上通过加密隧道把远程用户或分支机构接入内部网络。"),
            _step("写出缩写", "虚拟专用网的英文缩写是 VPN。"),
        ],
        mistakes=["填写 VLAN，VLAN 是虚拟局域网，用于二层网络隔离，不是远程加密接入。",
                  "填写 HTTPS，HTTPS 是 Web 应用层安全协议，不是通用的远程接入技术。"],
        tags=_base_tags(CH9, "VPN 技术", ["填空题", "网络安全"]),
        advice="VPN=在公网上建加密隧道；它提供机密性与接入通道，但不等于信任内网的一切，仍需访问控制和多因素认证。",
    )
    fill(
        CH9, "个人信息保护法原则", 2,
        "《中华人民共和国个人信息保护法》规定，处理个人信息应当遵循合法、正当、必要和 ______ 原则。",
        "诚信",
        aliases=["诚实信用"],
        steps=[
            _step("回忆法条", "《个人信息保护法》第五条要求处理个人信息遵循合法、正当、必要和诚信原则，不得通过误导、欺诈、胁迫等方式处理。"),
            _step("匹配空格", "题干给出的前三个原则是合法、正当、必要，缺少的是诚信。"),
        ],
        mistakes=["填写“公开”，虽然公开透明是个人信息处理的重要要求，但法条这里的四原则表述是“合法、正当、必要和诚信”。",
                  "填写“自愿”，自愿是同意规则的基础，但不是该条列举的第四项原则。"],
        tags=_base_tags(CH9, "个人信息保护法原则", ["填空题", "社会责任"]),
        advice="《个人信息保护法》第五条：合法、正当、必要和诚信；第六条的“最小范围”与之配套。学习法律条款时注意准确原文。",
    )

    assert len([q for q in questions if q["chapter"] == CH9]) == CHAPTER_COUNT[CH9], (
        len([q for q in questions if q["chapter"] == CH9]), CHAPTER_COUNT[CH9]
    )


# ===========================================================================
# 十、新一代信息技术（60）
# ===========================================================================

CH10 = "新一代信息技术"

C10_TABLE = [
    ("物联网", "通过感知设备、网络和软件把人、机、物连接起来，实现信息采集、传输和处理的应用体系"),
    ("感知层", "物联网中负责采集物理世界信息的部分，包含传感器、RFID、二维码等"),
    ("网络层", "物联网中负责把感知层采集的数据可靠传输到应用层的部分，依托互联网、移动通信网等"),
    ("应用层", "物联网中面向具体行业和用户需求、对数据进行分析处理并提供服务的部分"),
    ("传感器", "把温度、光照、压力等物理量转换成电信号或数字信号的器件"),
    ("RFID", "利用射频信号非接触地识别标签并读写数据的自动识别技术"),
    ("NB-IoT", "面向低功耗、广覆盖、大连接物联网业务的窄带蜂窝通信技术"),
    ("边缘计算", "把计算和数据存储放在靠近数据源或用户的网络边缘，以降低时延和带宽消耗的计算模式"),
    ("数字孪生", "在信息空间中建立物理实体的实时映射模型，并通过数据同步进行分析和优化的技术"),
    ("云计算", "通过网络把计算、存储等资源以服务方式按需提供给用户的计算模式"),
    ("IaaS", "云计算服务商提供虚拟机、存储、网络等基础设施资源，用户自行管理操作系统和应用的服务模式"),
    ("PaaS", "服务商提供操作系统、运行时、数据库和开发工具等平台，用户主要开发和部署应用的服务模式"),
    ("SaaS", "服务商直接通过互联网向用户提供可使用的应用软件的服务模式"),
    ("公有云", "由云服务商建设运营，通过互联网向公众提供共享资源的云部署模式"),
    ("私有云", "为单一组织内部使用而建设、资源专享的云部署模式"),
    ("混合云", "同时使用公有云和私有云两种部署模式，使数据和应用在两者之间协作"),
    ("虚拟化", "把物理计算资源抽象为多个可独立分配和使用的虚拟资源的技术"),
    ("容器", "把应用及其依赖打包成轻量、可移植、相互隔离的运行环境的技术"),
    ("无服务器计算", "由平台自动管理服务器资源，开发者只需上传和运行函数代码的云计算方式"),
    ("CDN", "把内容缓存到离用户较近的边缘节点，从而加快内容访问速度的服务"),
    ("大数据", "具有数据量大、类型多、产生和处理速度快、价值密度低等特征的数据集合及处理技术"),
    ("数据挖掘", "从大量数据中自动发现隐含的、有价值的模式和知识的过程"),
    ("数据仓库", "面向主题、集成、相对稳定、反映历史变化，用于支持管理决策的数据集合"),
    ("Hadoop", "由 HDFS 和 MapReduce 等组成的开源分布式大数据处理平台"),
    ("HDFS", "适合一次写入、多次读取的大文件分布式存储系统，将文件分块多副本存储"),
    ("MapReduce", "先把计算任务分解为 Map 和 Reduce 两个阶段、在集群中并行处理大数据的编程模型"),
    ("Spark", "基于内存计算的分布式大数据处理框架，适合迭代计算和实时数据处理"),
    ("数据湖", "以原始格式集中存储大量结构化和非结构化数据、供后续分析使用的存储系统"),
    ("流计算", "对持续到达的数据流进行实时处理和分析的计算方式"),
    ("人工智能", "让计算机系统模拟人类的感知、认知、学习和决策等智能行为的技术"),
    ("机器学习", "让计算机从数据中学习规律、并对新数据给出预测或决策的技术"),
    ("深度学习", "使用多层神经网络自动从数据中学习特征表示的一类机器学习方法"),
    ("神经网络", "由许多带权连接的人工神经元组成、通过训练调整参数的计算模型"),
    ("监督学习", "使用带标签的训练数据学习输入到输出映射的机器学习方式"),
    ("无监督学习", "使用没有标签的数据发现内在结构或模式的机器学习方式"),
    ("强化学习", "通过与环境交互、根据奖励信号不断调整策略的机器学习方式"),
    ("过拟合", "模型在训练数据上表现很好，但在新数据上泛化能力差的现象"),
    ("训练集", "用于训练和调整模型参数的数据集合"),
    ("测试集", "不参与训练、用于评估模型泛化能力的数据集合"),
    ("自然语言处理", "让计算机理解、生成和处理人类自然语言的技术"),
    ("计算机视觉", "让计算机从图像和视频中获取、分析和理解信息的技术"),
    ("知识图谱", "用节点和边表示实体及其关系的大规模语义知识网络"),
    ("生成式人工智能", "能够根据训练学到的规律生成文本、图像、音频等内容的人工智能技术"),
    ("大语言模型", "在海量文本上训练、具有大量参数并能理解和生成自然语言的人工智能模型"),
    ("图灵测试", "通过对话判断机器是否表现出与人类不可区分智能行为的测试方法"),
    ("区块链", "按时间顺序把数据区块用哈希链接起来、由分布式节点共同维护的账本技术"),
    ("区块", "区块链中存储交易数据、时间戳和前一个区块哈希值的数据单位"),
    ("共识机制", "分布式节点在没有中心权威的情况下对账本状态达成一致的规则，如 PoW、PoS"),
    ("工作量证明", "要求节点完成一定计算难题来竞争记账权、从而保障区块链安全的共识机制"),
    ("智能合约", "部署在区块链上、在满足预设条件时自动执行的程序代码"),
    ("公有链", "任何人都可以参与读写和记账、去中心化程度高的区块链类型"),
    ("联盟链", "由多个机构共同管理和维护、参与节点需经授权的区块链类型"),
    ("量子比特", "量子计算的基本信息单位，可以处于 0 和 1 的叠加态"),
    ("量子纠缠", "多个量子比特之间形成非经典的关联，测量结果相互影响的量子现象"),
    ("量子计算", "利用量子叠加、纠缠等特性进行信息处理的计算方式"),
    ("量子通信", "利用量子态进行密钥分发或信息传输的通信方式，如量子密钥分发"),
    ("5G", "第五代移动通信技术，面向增强移动宽带、超可靠低时延和大规模机器通信等场景"),
    ("eMBB", "5G 中面向大带宽、高速率应用（如高清视频）的增强移动宽带应用场景"),
    ("URLLC", "5G 中面向低时延、高可靠应用（如车联网、工业控制）的场景"),
    ("mMTC", "5G 中面向海量机器类设备连接、低功耗低成本的场景"),
    ("网络切片", "在同一个 5G 物理网络上划分出多个逻辑网络、为不同业务提供差异化服务质量的技术"),
    ("MIMO", "在收发两端使用多根天线同时收发多个数据流、提高频谱效率的技术"),
    ("Wi-Fi 6", "基于 IEEE 802.11ax 的新一代无线局域网技术，提升并发和能效"),
    ("虚拟现实", "通过计算机生成沉浸式虚拟环境、让用户借助头显等设备与之交互的技术"),
    ("增强现实", "把计算机生成的虚拟信息叠加到真实场景中、使用户可以同时感知虚拟与真实世界的技术"),
    ("混合现实", "把虚拟对象与真实环境融合、并支持用户实时交互的技术"),
    ("元宇宙", "由多种数字技术构建、与现实世界映射交互的虚拟空间"),
    ("沉浸感", "用户在虚拟环境中产生身临其境感受的程度，是 VR 的重要特征"),
    ("数据要素", "能参与社会生产经营活动并带来经济效益的数据资源"),
    ("数字化转型", "利用数字技术重塑业务流程、组织结构与商业模式的系统性变革"),
    ("东数西算", "把东部地区的算力需求有序引导到西部地区、优化全国算力资源布局的工程"),
]


def _c10_index(term):
    for i, (t, _) in enumerate(C10_TABLE):
        if t == term:
            return i
    raise KeyError(term)


def build_ch10():
    # 12 道定义单选
    for term in ["物联网", "边缘计算", "IaaS", "虚拟化", "大数据", "MapReduce",
                 "深度学习", "过拟合", "区块链", "智能合约", "量子比特", "5G"]:
        concept_desc_sc(CH10, C10_TABLE, _c10_index(term), "新一代信息技术概念",
                        prefix="在新一代信息技术中，")
    # 3 道配对单选
    for g in [
        ["感知层", "网络层", "应用层", "RFID"],
        ["公有云", "私有云", "混合云", "容器"],
        ["eMBB", "URLLC", "mMTC", "网络切片"],
    ]:
        concept_pair_sc(CH10, C10_TABLE, [_c10_index(t) for t in g], "新一代信息技术概念",
                        prefix="在新一代信息技术中，")

    # 12 道显式单选
    sc(
        CH10, "云计算服务模式辨析（IaaS）", 2,
        "某企业向云服务商租用虚拟机、云硬盘和虚拟网络，并自行在这些资源上安装操作系统、数据库和应用软件。"
        "按云计算服务模式划分，这属于（　）。",
        "IaaS", ["PaaS", "SaaS", "CDN"],
        steps=[
            _step("看用户自管的范围", "该企业自行安装和管理操作系统、数据库与应用，说明它租用的是基础设施层资源。"),
            _step("对应服务模式", "提供计算、存储、网络等基础设施资源的是 IaaS；PaaS 还提供运行平台，SaaS 直接提供软件。"),
        ],
        tags=_base_tags(CH10, "云计算服务模式辨析（IaaS）", ["云计算", "IaaS"]),
        advice="IaaS 租基础设施（虚拟机、存储、网络），PaaS 租开发运行平台，SaaS 直接用软件；看“谁管理操作系统和应用”来区分。",
    )
    sc(
        CH10, "云计算服务模式辨析（SaaS）", 1,
        "某公司不安装任何客户端软件，员工直接用浏览器登录在线办公平台编辑文档、收发邮件。"
        "按云计算服务模式划分，这属于（　）。",
        "SaaS", ["IaaS", "PaaS", "VPN"],
        steps=[
            _step("看用户获得的是什么", "用户直接使用服务商提供的应用软件，无需自己安装、维护服务器或开发平台。"),
            _step("对应服务模式", "直接通过互联网提供应用软件的是 SaaS（软件即服务）。"),
        ],
        tags=_base_tags(CH10, "云计算服务模式辨析（SaaS）", ["云计算", "SaaS"]),
        advice="SaaS 的典型特征是“打开就能用”：在线办公、在线邮箱、在线网盘等；底层服务器和平台由服务商管理。",
    )
    sc(
        CH10, "云计算服务模式辨析（PaaS）", 2,
        "某开发团队把应用代码部署到云平台，服务器、运行环境和数据库由平台管理，团队主要专注于编写和部署应用。"
        "这属于（　）。",
        "PaaS", ["IaaS", "SaaS", "局域网"],
        steps=[
            _step("分析管理边界", "服务商提供操作系统、运行时和数据库等平台，开发者只需管理自己的应用代码。"),
            _step("对应服务模式", "提供平台供用户开发部署应用的是 PaaS（平台即服务）。"),
        ],
        tags=_base_tags(CH10, "云计算服务模式辨析（PaaS）", ["云计算", "PaaS"]),
        advice="区分三模式：IaaS 管到操作系统，PaaS 管到应用代码（平台给运行时），SaaS 直接用成品软件。",
    )
    sc(
        CH10, "大数据的 4V 特征", 1,
        "大数据通常用 4V 特征来概括。下列不属于其通常概括的特征的是（　）。",
        "价值密度高", ["数据量大", "类型多样", "处理速度快"],
        steps=[
            _step("回忆 4V", "大数据的 4V 通常指 Volume（数据量大）、Variety（类型多样）、Velocity（速度快）和 Value（价值）。"),
            _step("理解价值特征", "大数据整体价值大但价值密度低，需要通过分析挖掘才能提炼价值。因此“价值密度高”不是通常概括的特征。"),
        ],
        tags=_base_tags(CH10, "大数据的 4V 特征", ["大数据", "4V"]),
        advice="4V：Volume 量大、Variety 类型多、Velocity 速度快、Value 价值大但价值密度低。看到“价值密度高”要警惕。",
    )
    sc(
        CH10, "物联网的感知层", 1,
        "在物联网体系结构中，负责利用传感器、RFID 等设备采集物理世界数据的层次是（　）。",
        "感知层", ["网络层", "应用层", "会话层"],
        steps=[
            _step("回忆物联网层次", "物联网通常分为感知层、网络层和应用层。"),
            _step("匹配功能", "感知层负责用传感器、RFID、二维码等采集信息；网络层负责传输，应用层负责处理和服务。"),
        ],
        tags=_base_tags(CH10, "物联网的感知层", ["物联网", "感知层"]),
        advice="物联网三层：感知层（采集）、网络层（传输）、应用层（处理与服务）；传感器、RFID 属于感知层技术。",
    )
    sc(
        CH10, "区块链的哈希链", 2,
        "区块链中每个区块都保存前一个区块的哈希值。这样做最主要的目的是（　）。",
        "把历史区块串成哈希链，使任何历史篡改都会导致后续哈希校验失败",
        ["把区块数据压缩成更小的文件", "让每个节点不再需要保存账本副本", "使用公钥给交易金额加密"],
        steps=[
            _step("理解哈希链的结构", "每个区块包含前区块哈希值，修改历史区块内容会改变其哈希值，导致后续区块中记录的前哈希对不上。"),
            _step("结合分布式共识", "再配合多节点共同维护与共识机制，单方篡改历史记录的成本很高，因此哈希链用于保障数据难以篡改。"),
        ],
        tags=_base_tags(CH10, "区块链的哈希链", ["区块链", "哈希"]),
        advice="区块=数据+时间戳+前区块哈希值；前区块哈希把区块串成链，改一处会导致后面的哈希校验失败，这是区块链防篡改的关键。",
    )
    sc(
        CH10, "量子比特的叠加态", 2,
        "与经典比特只能表示 0 或 1 不同，量子比特还可以处于（　）。",
        "0 和 1 的叠加态", ["只能表示 2 的状态", "确定不变的中间值 0.5", "只能表示空值"],
        steps=[
            _step("回忆量子比特特点", "经典比特只能处于 0 或 1 中的一个状态；量子比特除了 |0⟩、|1⟩，还可以处于两者的叠加态。"),
            _step("理解含义", "叠加态意味着测量前可以同时具有 0 和 1 的概率幅，测量后会坍缩到某个确定结果，因此选“0 和 1 的叠加态”。"),
        ],
        tags=_base_tags(CH10, "量子比特的叠加态", ["量子信息", "量子比特"]),
        advice="量子比特：叠加态（0 和 1 的线性组合）、测量坍缩；多个量子比特还可产生量子纠缠，两者是量子计算的重要资源。",
    )
    sc(
        CH10, "增强现实的应用场景", 2,
        "在真实教室画面的基础上叠加虚拟实验器材，学生既能看到真实环境，又能与虚拟器材互动。"
        "这种应用主要体现的技术是（　）。",
        "增强现实（AR）", ["虚拟现实（VR）", "区块链", "数据仓库"],
        steps=[
            _step("观察虚拟与真实的关系", "虚拟器材叠加在真实教室画面上，用户同时感知真实环境和虚拟信息。"),
            _step("对应技术", "把虚拟信息叠加到真实场景的是增强现实（AR）；完全沉浸于计算机生成环境的是虚拟现实（VR）。"),
        ],
        tags=_base_tags(CH10, "增强现实的应用场景", ["AR", "虚拟现实"]),
        advice="VR 是完全生成的沉浸式虚拟环境，AR 是在真实场景上叠加虚拟信息，MR 则是虚实融合并支持交互；看“是否保留真实世界”来区分。",
    )
    sc(
        CH10, "5G 网络切片", 2,
        "5G 网络切片技术的主要作用是（　）。",
        "在同一物理网络上划分多个逻辑网络，为不同业务提供差异化的服务质量",
        ["让所有业务独占全部网络带宽", "用一个物理网络取代所有 Wi-Fi", "把数据只保存在手机本地"],
        steps=[
            _step("理解切片思路", "网络切片在一个共享的 5G 物理网络上，按业务需求创建多个端到端逻辑网络。"),
            _step("理解其目的", "不同切片可配置不同的带宽、时延、可靠性等，使高清视频、工业控制、海量物联网等业务各得其所，因此选第一项。"),
        ],
        tags=_base_tags(CH10, "5G 网络切片", ["5G", "网络切片"]),
        advice="网络切片=一套物理网络、多个逻辑专网；按业务差异化配置带宽、时延和可靠性。它不是把网络切碎成互相不通信的碎片。",
    )
    sc(
        CH10, "生成式人工智能的应用", 2,
        "下列应用中，最直接体现生成式人工智能能力的是（　）。",
        "根据文字提示自动生成一段新闻稿和一张配图",
        ["用计算器计算 128×256", "在数据库中按主键查询一条记录", "用交换机转发一个数据帧"],
        steps=[
            _step("明确生成式人工智能的含义", "生成式人工智能能根据输入的提示生成文本、图像、音频等新内容。"),
            _step("匹配应用", "由文字提示生成新闻稿和配图属于内容生成；计算、按主键查询、交换机转发都不具备生成内容的特点。"),
        ],
        tags=_base_tags(CH10, "生成式人工智能的应用", ["人工智能", "生成式人工智能"]),
        advice="生成式 AI 的核心是“生成新内容”（文本、图像、音视频、代码等）；传统计算、检索和转发不是生成式 AI。",
    )
    sc(
        CH10, "存储单位换算（TB 到 GB）", 1,
        "按 1 TB=1024 GB 换算，2 TB 的存储容量等于多少 GB（　）。",
        "2048", ["2000", "1024", "4096"],
        steps=[
            _step("确定进率", "TB 到 GB 的进率为 1024。"),
            _step("计算", "2×1024=2048 GB。"),
        ],
        tags=_base_tags(CH10, "存储单位换算（TB 到 GB）", ["大数据", "存储单位"]),
        advice="存储单位按 1024 进率：1 TB=1024 GB，1 GB=1024 MB；不要与十进制 1000 混用。",
        checks=[{"kind": "expr", "expr": "2*1024", "expected": 2048,
                 "desc": "2 TB → GB"}],
    )
    sc(
        CH10, "数据仓库的用途", 2,
        "与面向日常业务处理的数据库不同，数据仓库主要用于（　）。",
        "面向主题集成长时间的历史数据，为管理决策和分析提供支持",
        ["高并发的在线交易录入", "替代所有数据库并取消备份", "只保存当天未提交的事务用于回滚"],
        steps=[
            _step("回忆数据仓库特征", "数据仓库面向主题、集成、相对稳定并反映历史变化，适合分析型处理（OLAP）。"),
            _step("区分业务数据库", "在线交易处理数据库（OLTP）侧重高并发增删改查和事务；数据仓库侧重历史数据的分析与决策支持。"),
        ],
        tags=_base_tags(CH10, "数据仓库的用途", ["数据仓库", "大数据"]),
        advice="数据仓库=面向分析决策、存历史集成数据（OLAP）；业务数据库=面向在线事务处理（OLTP）。两者定位不同，数据仓库通常从多个业务库抽取、清洗、集成而来。",
    )

    # 3 个自动多选 + 6 个显式多选 = 9 多选
    concept_multi(
        CH10, C10_TABLE,
        [_c10_index(t) for t in ["大数据", "人工智能", "云计算", "物联网", "区块链"]],
        {_c10_index(t) for t in ["大数据", "人工智能", "区块链"]},
        "新一代信息技术概念",
        prefix="在新一代信息技术中，",
    )
    concept_multi(
        CH10, C10_TABLE,
        [_c10_index(t) for t in ["深度学习", "监督学习", "无监督学习", "强化学习", "过拟合"]],
        {_c10_index(t) for t in ["深度学习", "监督学习", "无监督学习", "强化学习"]},
        "人工智能的学习方式",
        prefix="在新一代信息技术中，",
    )
    concept_multi(
        CH10, C10_TABLE,
        [_c10_index(t) for t in ["虚拟现实", "增强现实", "混合现实", "元宇宙", "沉浸感"]],
        {_c10_index(t) for t in ["虚拟现实", "增强现实", "混合现实", "元宇宙"]},
        "虚拟现实与增强现实",
        prefix="在新一代信息技术中，",
    )
    mc(
        CH10, "大数据的特征", 1,
        "关于大数据的特征，下列说法正确的有（　）。",
        ["数据规模大，通常达到 PB、EB 甚至更大的量级",
         "数据类型多样，包括结构化、半结构化和非结构化数据",
         "数据产生和处理的速度快，对实时性要求高",
         "整体价值大，但价值密度通常较低"],
        ["大数据的价值密度很高，不需要分析挖掘就能直接使用"],
        steps=[
            _step("回忆 4V 特征", "Volume（量大）、Variety（多样）、Velocity（速度快）、Value（价值大但密度低）。"),
            _step("排除错误项", "价值密度低意味着需要从海量数据中挖掘有价值的信息，而非不需要分析；故最后一项错误。"),
        ],
        tags=_base_tags(CH10, "大数据的特征", ["多选题", "大数据"]),
        advice="4V：Volume、Variety、Velocity、Value；价值高不等于密度高，大数据分析的目的正是从低价值密度的数据中提炼价值。",
    )
    mc(
        CH10, "机器学习的分类", 2,
        "关于监督学习、无监督学习和强化学习，下列说法正确的有（　）。",
        ["监督学习使用带标签的训练数据学习输入到输出的映射",
         "无监督学习使用没有标签的数据发现内在结构或模式",
         "强化学习通过与环境交互、依据奖励信号调整策略",
         "分类和回归是监督学习中常见的任务类型"],
        ["无监督学习必须使用人工标注好的标签才能训练"],
        steps=[
            _step("比较三类学习", "监督学习需要标签，常见任务有分类与回归；无监督学习没有标签，如聚类；强化学习靠环境奖励。"),
            _step("排除错误项", "无监督学习的定义就是使用无标签数据，故“必须使用人工标签”错误。"),
        ],
        tags=_base_tags(CH10, "机器学习的分类", ["多选题", "机器学习"]),
        advice="监督学习=有标签（分类、回归）；无监督学习=无标签（聚类、降维）；强化学习=与环境交互、追求长期奖励。",
    )
    mc(
        CH10, "云计算的基本特征", 2,
        "关于云计算的基本特征，下列说法正确的有（　）。",
        ["用户可以按需自助申请计算资源，无需每次都与服务商人工交互",
         "用户可以通过网络从多种终端访问云服务",
         "计算资源以资源池形式共享，并按需动态分配给多个用户",
         "资源可以快速弹性伸缩，且使用量可以被计量"],
        ["用户必须自己购买并维护全部服务器、存储和网络设备"],
        steps=[
            _step("回忆云计算特征", "云计算通常具有按需自助服务、广泛网络访问、资源池化、快速弹性、可计量服务等特征。"),
            _step("排除错误项", "云用户通常是租用资源，不需要自己购买和维护全部服务器；最后一项描述的是传统自建机房模式。"),
        ],
        tags=_base_tags(CH10, "云计算的基本特征", ["多选题", "云计算"]),
        advice="云计算五大特征：按需自助、广泛网络访问、资源池化、快速弹性、可计量服务；核心是资源共享、按需付费。",
    )
    mc(
        CH10, "物联网的体系结构", 2,
        "关于物联网的体系结构和相关技术，下列说法正确的有（　）。",
        ["感知层可以使用传感器、RFID、二维码等采集信息",
         "网络层负责把感知层采集的数据传输到应用层",
         "应用层面向具体行业和用户需求提供处理与服务",
         "物联网可以实现物与物、人与物之间的信息交换与协同"],
        ["应用层主要负责用温度传感器直接采集物理量"],
        steps=[
            _step("回忆三层结构", "感知层负责采集，网络层负责传输，应用层负责处理与服务。"),
            _step("排除错误项", "温度传感器采集物理量属于感知层的功能，不是应用层；故最后一项错误。"),
        ],
        tags=_base_tags(CH10, "物联网的体系结构", ["多选题", "物联网"]),
        advice="物联网三层：感知层（传感器、RFID、二维码）→网络层（互联网、移动通信网）→应用层（智能家居、智慧农业等）。",
    )
    mc(
        CH10, "区块链的特点与机制", 2,
        "关于区块链，下列说法正确的有（　）。",
        ["区块通常包含前一个区块的哈希值，从而形成哈希链",
         "账本由多个分布式节点共同维护，不依赖单一中心机构",
         "共识机制用于让分布式节点对账本状态达成一致",
         "智能合约可以在满足预设条件时自动执行"],
        ["区块链只能由一家中心机构独自维护账本，其他节点不能保存副本"],
        steps=[
            _step("回忆区块链关键机制", "哈希链防篡改，分布式节点共同记账，共识机制协调一致，智能合约自动执行。"),
            _step("排除错误项", "区块链的特点之一就是去中心化/多节点共同维护，并非只能由一家机构独自维护，故最后一项错误。"),
        ],
        tags=_base_tags(CH10, "区块链的特点与机制", ["多选题", "区块链"]),
        advice="区块链=分布式账本（多节点维护）+哈希链（防篡改）+共识机制（节点一致）+智能合约（自动执行）；它不是单一中心数据库。",
    )
    mc(
        CH10, "虚拟现实、增强现实与混合现实", 2,
        "关于虚拟现实（VR）、增强现实（AR）和混合现实（MR），下列说法正确的有（　）。",
        ["虚拟现实通过计算机生成虚拟环境，让用户沉浸其中",
         "增强现实把虚拟信息叠加到真实场景中",
         "混合现实把虚拟对象与真实环境融合，并支持实时交互",
         "沉浸感、交互性和想象性常被用来描述虚拟现实系统的特征"],
        ["增强现实会让用户完全看不到真实环境，只能看到计算机生成的画面"],
        steps=[
            _step("区分三种技术", "VR 是纯虚拟环境；AR 是在真实场景上叠加虚拟信息；MR 是虚实融合并可交互。"),
            _step("排除错误项", "AR 的关键是保留对真实环境的感知，并非完全看不到真实环境；完全隔绝真实环境的是典型的 VR 体验。"),
        ],
        tags=_base_tags(CH10, "虚拟现实、增强现实与混合现实", ["多选题", "VR/AR"]),
        advice="VR=全是虚拟；AR=真实底图+虚拟叠加；MR=虚实融合、可交互。VR 的 3I 特征：Immersion 沉浸、Interaction 交互、Imagination 想象。",
    )

    # 5 个概念判断 + 7 个显式判断 = 12
    concept_tf(CH10, C10_TABLE, _c10_index("监督学习"), _c10_index("无监督学习"), False,
               "人工智能的学习方式", prefix="在新一代信息技术中，")
    concept_tf(CH10, C10_TABLE, _c10_index("增强现实"), _c10_index("增强现实"), True,
               "虚拟现实与增强现实", prefix="在新一代信息技术中，")
    concept_tf(CH10, C10_TABLE, _c10_index("eMBB"), _c10_index("URLLC"), False,
               "5G 应用场景", prefix="在新一代信息技术中，")
    concept_tf(CH10, C10_TABLE, _c10_index("量子纠缠"), _c10_index("量子纠缠"), True,
               "量子信息", prefix="在新一代信息技术中，")
    concept_tf(CH10, C10_TABLE, _c10_index("智能合约"), _c10_index("智能合约"), True,
               "区块链", prefix="在新一代信息技术中，")
    tf(
        CH10, "云计算的特征", 1,
        "云计算通常具有按需自助服务、广泛网络接入、资源池化、快速弹性和可计量服务等特征。",
        True,
        steps=[
            _step("回忆云计算特征", "云计算通过网络按需提供共享的计算资源，具备按需自助、广泛接入、资源池化、快速弹性、可计量等特征。"),
            _step("对照题干", "题干列出的特征与云计算的基本特征一致，故正确。"),
        ],
        mistakes=["把云计算简单等同于“把电脑放到别人的机房”，忽略其按需自助、弹性伸缩等核心特征。",
                  "认为云计算一定就是公有云，忽略了私有云、混合云等部署模式。"],
        tags=_base_tags(CH10, "云计算的特征", ["判断题", "云计算"]),
        advice="云计算五大特征：按需自助、广泛网络接入、资源池化、快速弹性、可计量服务；部署模式有公有云、私有云、混合云。",
    )
    tf(
        CH10, "边缘计算的位置与作用", 2,
        "边缘计算把计算和数据存储放在远离数据源的云数据中心，以增大传输距离、集中处理全部数据。",
        False,
        steps=[
            _step("回忆边缘计算定义", "边缘计算把计算和数据存储放在靠近数据源或用户的网络边缘（如网关、基站、终端侧）。"),
            _step("判断", "其目的是减少传输距离和时延、降低带宽消耗，而不是“远离数据源、增大传输距离”；题干错误。"),
        ],
        mistakes=["把边缘计算与集中式云计算混淆，认为数据必须全部传回中心机房。",
                  "只记住“边缘”二字，忽略它在靠近数据源一侧处理数据的目的。"],
        tags=_base_tags(CH10, "边缘计算的位置与作用", ["判断题", "边缘计算"]),
        advice="边缘计算=在数据源附近做计算，降低时延与带宽压力；它常与云计算协同（云边协同），不是取代云计算。",
    )
    tf(
        CH10, "物联网感知层技术", 1,
        "物联网的感知层可以使用传感器、RFID、二维码等技术来采集或标识物体的信息。",
        True,
        steps=[
            _step("回忆感知层功能", "感知层负责采集物理世界的信息，常用传感器、RFID、二维码、摄像头等。"),
            _step("对照题干", "题干列出的技术都属于感知层常见的采集或标识手段，故正确。"),
        ],
        mistakes=["把 RFID、传感器误归为应用层技术。",
                  "认为物联网只需要软件，不需要感知设备。"],
        tags=_base_tags(CH10, "物联网感知层技术", ["判断题", "物联网"]),
        advice="感知层：传感器、RFID、二维码、摄像头等；“感知”就是让物能“说话”，是物联网的数据源头。",
    )
    tf(
        CH10, "深度学习与机器学习的关系", 1,
        "深度学习是机器学习的一个分支，通常使用多层神经网络自动学习数据的特征表示。",
        True,
        steps=[
            _step("理解包含关系", "机器学习包括传统机器学习方法和深度学习等；深度学习以多层神经网络为核心。"),
            _step("对照题干", "题干说深度学习是机器学习的分支并使用多层神经网络，表述正确。"),
        ],
        mistakes=["把深度学习与机器学习对立起来，认为深度学习不属于机器学习。",
                  "认为深度学习不需要数据和训练，规则由人工逐条编写。"],
        tags=_base_tags(CH10, "深度学习与机器学习的关系", ["判断题", "人工智能"]),
        advice="人工智能 ⊃ 机器学习 ⊃ 深度学习 ⊃ 多层神经网络；深度学习的关键是自动学习特征表示，减少人工特征工程。",
    )
    tf(
        CH10, "人工智能的伦理与局限", 2,
        "人工智能可以完全取代人类的判断，因此在应用时不必考虑算法偏见、隐私保护和责任归属问题。",
        False,
        steps=[
            _step("认识 AI 的局限", "当前人工智能多为特定任务上的数据驱动系统，可能受训练数据偏差影响，也会犯错。"),
            _step("认识伦理责任", "使用 AI 时要考虑算法偏见、隐私、版权、可解释性和责任归属，不能以“技术中立”为由忽视，故题干错误。"),
        ],
        mistakes=["把“人工智能”神化为无所不能，忽略其适用边界和错误风险。",
                  "认为算法结果天然客观公正，不考虑训练数据中的偏见。"],
        tags=_base_tags(CH10, "人工智能的伦理与局限", ["判断题", "人工智能伦理"]),
        advice="AI 是工具不是万能；应用要关注数据质量、算法偏见、隐私与版权、可解释性、人工复核和责任承担。",
    )
    tf(
        CH10, "区块链防篡改的原理", 2,
        "在区块链中，修改历史区块的内容会导致该区块的哈希值改变，进而使后续区块的前哈希记录对不上，因此篡改成本很高。",
        True,
        steps=[
            _step("理解哈希链", "每个区块包含前一区块的哈希值；改变历史区块内容会改变其哈希，之后所有引用它的区块都对不上。"),
            _step("结合分布式维护", "修改还要获得多数节点认可，成本极高；因此区块链具有难以篡改的特点，题干正确。"),
        ],
        mistakes=["把“难以篡改”绝对化为“绝对不能修改”，忽略了多数节点合谋等极端情况。",
                  "认为区块链只靠加密算法防篡改，忽略了共识机制和分布式节点共同维护的作用。"],
        tags=_base_tags(CH10, "区块链防篡改的原理", ["判断题", "区块链"]),
        advice="防篡改靠哈希链+分布式共识+非对称密码签名共同支撑；通常说“难以篡改”而不是“绝对不可能修改”。",
    )
    tf(
        CH10, "量子通信与窃听检测", 2,
        "量子通信可以利用量子态被测量后状态会改变的等特性来检测窃听，从而实现安全密钥分发。",
        True,
        steps=[
            _step("理解量子密钥分发的原理", "量子态不可克隆、测量会扰动；窃听者的测量会引入异常，使通信双方发现。"),
            _step("判断", "因此量子密钥分发可以检测窃听，提升密钥分发的安全性；题干正确。"),
        ],
        mistakes=["认为量子通信可以超光速传递信息；量子纠缠并不能用于超光速通信。",
                  "把量子通信等同于量子计算，忽略前者侧重安全通信、后者侧重计算能力。"],
        tags=_base_tags(CH10, "量子通信与窃听检测", ["判断题", "量子通信"]),
        advice="量子通信（量子密钥分发）利用测量扰动/不可克隆检测窃听；量子计算利用叠加与纠缠加速计算；两者不是一回事。",
    )

    # 5 个概念填空 + 7 个显式填空 = 12
    for term in ["数字孪生", "容器", "生成式人工智能", "虚拟现实", "共识机制"]:
        concept_fill(CH10, C10_TABLE, _c10_index(term), "新一代信息技术概念",
                     prefix="在新一代信息技术中，")
    fill(
        CH10, "5G URLLC 场景", 2,
        "5G 的三大应用场景中，面向超可靠低时延通信（如工业控制、车联网）的场景缩写是 ______。",
        "URLLC",
        aliases=["urllc", "超可靠低时延通信"],
        steps=[
            _step("区分 5G 三大场景", "eMBB 是增强移动宽带，URLLC 是超可靠低时延通信，mMTC 是海量机器类通信。"),
            _step("匹配题干", "题干强调超可靠低时延，因此填 URLLC。"),
        ],
        mistakes=["填写 eMBB，它面向大带宽高速率应用。",
                  "填写 mMTC，它面向海量低功耗设备连接。"],
        tags=_base_tags(CH10, "5G URLLC 场景", ["5G", "填空题"]),
        advice="5G 三场景：eMBB（快）、URLLC（稳而低时延）、mMTC（多连接）；记法可以是“快、稳、多”。",
    )
    fill(
        CH10, "存储单位换算（TB 到 GB）", 1,
        "按 1 TB=1024 GB 计算，1 TB 等于 ______ GB。",
        "1024",
        aliases=["一千零二十四"],
        steps=[
            _step("明确进率", "1 TB=1024 GB，存储容量单位按 2¹⁰ 进率换算。"),
            _step("写出数值", "因此 1 TB 等于 1024 GB。"),
        ],
        mistakes=["填写 1000，把二进制进率当成十进制进率。",
                  "填写 512，把 TB 到 GB 的进率记错。"],
        tags=_base_tags(CH10, "存储单位换算（TB 到 GB）", ["大数据", "存储单位", "填空题"]),
        advice="1 TB=1024 GB，1 GB=1024 MB，1 MB=1024 KB；数据量很大时还会用 PB、EB（每级仍为 1024 倍）。",
    )
    fill(
        CH10, "大数据的价值密度", 1,
        "大数据具有数据量大、类型多样、处理速度快和 ______ 低等特征。",
        "价值密度",
        aliases=["价值密度低"],
        steps=[
            _step("回忆大数据的 4V", "Volume 数据量大、Variety 类型多样、Velocity 速度快、Value 价值大但价值密度低。"),
            _step("匹配空格", "题干说的是“______ 低”，这里应填“价值密度”。"),
        ],
        mistakes=["填写“数据质量”，数据质量并不一定低，也不是 4V 中的特征。",
                  "填写“成本”，成本不是此处描述的大数据典型特征。"],
        tags=_base_tags(CH10, "大数据的价值密度", ["大数据", "填空题"]),
        advice="大数据价值密度低：海量数据中有价值的信息比例不高，需要通过数据挖掘、机器学习等方法提炼价值。",
    )
    fill(
        CH10, "SaaS 服务模式", 1,
        "云计算服务模式中，服务商直接向用户提供可使用的应用软件、用户无需安装和维护的服务模式缩写是 ______。",
        "SaaS",
        aliases=["saas", "软件即服务"],
        steps=[
            _step("看模式特征", "服务商直接提供应用软件，用户通过浏览器或客户端使用，这就是软件即服务。"),
            _step("写出缩写", "软件即服务的英文缩写是 SaaS（Software as a Service）。"),
        ],
        mistakes=["填写 PaaS，PaaS 提供的是开发运行平台而不是成品应用软件。",
                  "填写 IaaS，IaaS 提供的是基础设施资源。"],
        tags=_base_tags(CH10, "SaaS 服务模式", ["云计算", "填空题"]),
        advice="IaaS=基础设施（虚拟机/存储/网络），PaaS=平台（运行时/数据库/开发工具），SaaS=软件（在线办公等成品应用）。",
    )
    fill(
        CH10, "区块链的区块结构", 1,
        "区块链的每个区块通常都保存前一个区块的 ______ 值，从而把区块按顺序连接起来。",
        "哈希",
        aliases=["散列", "hash", "Hash", "哈希值"],
        steps=[
            _step("回忆区块链结构", "区块一般包含交易数据、时间戳、前一区块哈希值和本区块哈希值。"),
            _step("匹配题干", "前一个区块的哈希值把当前区块与前一区块连接，形成防篡改的哈希链。"),
        ],
        mistakes=["填写“加密密钥”，区块保存的是哈希值，不是前区块的密钥。",
                  "填写“IP 地址”，IP 地址与区块链接结构无关。"],
        tags=_base_tags(CH10, "区块链的区块结构", ["区块链", "填空题"]),
        advice="区块=数据+时间戳+前区块哈希值+自身哈希值；修改旧区块会改变哈希，后续区块对不上，因此难以篡改。",
    )
    fill(
        CH10, "过拟合", 1,
        "在机器学习中，模型在训练数据上表现很好、但在新数据上表现较差的现象称为 ______。",
        "过拟合",
        aliases=["过拟合现象", "Overfitting", "overfitting"],
        steps=[
            _step("理解现象", "模型把训练数据中的噪声和细节也“记住”了，导致泛化能力下降，这种现象叫过拟合。"),
            _step("区分欠拟合", "欠拟合是模型太简单，连训练数据都学不好；题干是训练好、新数据差，属于过拟合。"),
        ],
        mistakes=["填写“欠拟合”，欠拟合是训练数据上也表现不好。",
                  "填写“梯度消失”，梯度消失是训练困难问题，不等于训练好而泛化差。"],
        tags=_base_tags(CH10, "过拟合", ["人工智能", "填空题"]),
        advice="过拟合：训练好、测试差、泛化弱；可通过更多数据、正则化、早停、交叉验证、简化模型等方式缓解。",
    )
    fill(
        CH10, "物联网网络层", 1,
        "物联网体系结构中，负责把感知层采集到的数据传输到应用层的层次是 ______ 层。",
        "网络",
        aliases=["网络层"],
        steps=[
            _step("回忆物联网三层", "感知层负责采集，网络层负责传输，应用层负责处理和服务。"),
            _step("匹配题干", "题干问负责传输数据的层次，所以填“网络”。"),
        ],
        mistakes=["填写“应用”，应用层负责数据处理与服务而不是传输。",
                  "填写“感知”，感知层负责采集而不是传输。"],
        tags=_base_tags(CH10, "物联网网络层", ["物联网", "填空题"]),
        advice="物联网三层：感知层（传感器/RFID 采集）→网络层（互联网/移动通信网传输）→应用层（行业应用与服务）。",
    )

    assert len([q for q in questions if q["chapter"] == CH10]) == CHAPTER_COUNT[CH10], (
        len([q for q in questions if q["chapter"] == CH10]), CHAPTER_COUNT[CH10]
    )


# ===========================================================================
# 编号、自检、落盘
# ===========================================================================

EXPECTED_TOTAL = 480
FIRST_ID = 26
LAST_ID = 505
FIELDS = [
    "id", "subject", "chapter", "knowledgePoint", "type", "difficulty", "stem",
    "material", "options", "answer", "answerAliases", "explanationSteps",
    "commonMistakes", "errorTags", "correctionAdvice",
]


def normalize_text(s):
    return re.sub(r"[\s\W_]+", "", s or "", flags=re.UNICODE).lower()


def assign_ids():
    assert len(questions) == EXPECTED_TOTAL, len(questions)
    for i, q in enumerate(questions):
        q["id"] = f"computer-{FIRST_ID + i}"
    for rec in CHECKS:
        q = rec.pop("_q")
        rec["qid"] = q["id"]
    ids = [q["id"] for q in questions]
    assert ids == [f"computer-{n}" for n in range(FIRST_ID, LAST_ID + 1)]


def validate_content():
    errors = []
    if len(questions) != EXPECTED_TOTAL:
        errors.append(f"题量 {len(questions)} != {EXPECTED_TOTAL}")
    if [q["id"] for q in questions] != [f"computer-{n}" for n in range(FIRST_ID, LAST_ID + 1)]:
        errors.append("ID 不连续或不匹配")

    chapter_counts = {}
    for ch, _ in CHAPTERS:
        chapter_counts[ch] = sum(1 for q in questions if q["chapter"] == ch)
        if chapter_counts[ch] != CHAPTER_COUNT[ch]:
            errors.append(f"章节题量不符：{ch} {chapter_counts[ch]} != {CHAPTER_COUNT[ch]}")
        if chapter_counts[ch] < 25:
            errors.append(f"章节少于 25：{ch}")

    seen_stems = {}
    for q in questions:
        if list(q.keys()) != FIELDS:
            errors.append(f"字段不匹配：{q.get('id')} {list(q.keys())}")
        if q["subject"] != "computer":
            errors.append(f"subject 非 computer：{q['id']}")
        if q["type"] not in TYPE_LABELS:
            errors.append(f"非法题型：{q['id']}")
        if not (1 <= q["difficulty"] <= 5):
            errors.append(f"难度越界：{q['id']}")
        if not isinstance(q["stem"], str) or not q["stem"].strip():
            errors.append(f"空题干：{q['id']}")
        if not isinstance(q["knowledgePoint"], str) or not q["knowledgePoint"].strip():
            errors.append(f"空知识点：{q['id']}")
        if not isinstance(q["explanationSteps"], list) or len(q["explanationSteps"]) < 2:
            errors.append(f"解析少于 2 步：{q['id']}")
        if not isinstance(q["commonMistakes"], list) or len(q["commonMistakes"]) < 2:
            errors.append(f"commonMistakes 少于 2：{q['id']}")
        if not isinstance(q["errorTags"], list) or len(q["errorTags"]) < 2:
            errors.append(f"errorTags 少于 2：{q['id']}")
        if not isinstance(q["correctionAdvice"], str) or not q["correctionAdvice"].strip():
            errors.append(f"空 correctionAdvice：{q['id']}")
        if len(set(q["commonMistakes"])) != len(q["commonMistakes"]):
            errors.append(f"commonMistakes 有重复：{q['id']}")
        if len(set(q["errorTags"])) != len(q["errorTags"]):
            errors.append(f"errorTags 有重复：{q['id']}")
        for tag in q["errorTags"]:
            if len(tag) > 40:
                errors.append(f"errorTag 过长：{q['id']} {tag}")
        opts = q["options"]
        texts = [o["text"] for o in opts]
        if len(set(texts)) != len(texts):
            errors.append(f"选项文本重复：{q['id']}")
        for i, o in enumerate(opts):
            if o["key"] != chr(65 + i):
                errors.append(f"选项字母不连续：{q['id']}")
        t = q["type"]
        if t == "single_choice":
            if len(opts) < 4 or len(opts) > 6:
                errors.append(f"单选选项数异常：{q['id']} {len(opts)}")
            if not isinstance(q["answer"], str) or q["answer"] not in [o["key"] for o in opts]:
                errors.append(f"单选答案不在选项：{q['id']}")
            if q["answerAliases"]:
                errors.append(f"单选 aliases 非空：{q['id']}")
        elif t == "multiple_choice":
            if len(opts) < 4 or len(opts) > 6:
                errors.append(f"多选选项数异常：{q['id']}")
            if not isinstance(q["answer"], list) or len(q["answer"]) < 2:
                errors.append(f"多选答案少于 2：{q['id']}")
            elif q["answer"] != sorted(q["answer"]) or any(a not in [o["key"] for o in opts] for a in q["answer"]):
                errors.append(f"多选答案异常：{q['id']} {q['answer']}")
            if q["answerAliases"]:
                errors.append(f"多选 aliases 非空：{q['id']}")
        elif t == "true_false":
            if opts:
                errors.append(f"判断题 options 非空：{q['id']}")
            if not isinstance(q["answer"], bool):
                errors.append(f"判断题 answer 非布尔：{q['id']}")
            if q["answerAliases"]:
                errors.append(f"判断题 aliases 非空：{q['id']}")
        elif t == "fill_blank":
            if opts:
                errors.append(f"填空题 options 非空：{q['id']}")
            if not isinstance(q["answer"], str) or not q["answer"].strip():
                errors.append(f"填空题 answer 非字符串：{q['id']}")
        n = normalize_text(q["stem"])
        if n in seen_stems:
            errors.append(f"组内题干重复：{q['id']} 与 {seen_stems[n]}")
        seen_stems[n] = q["id"]
        for phrase in ["官方真题", "官方答案", "官方押题"]:
            if phrase in q["stem"] or phrase in (q["material"] or ""):
                errors.append(f"出现禁用表述 {phrase}：{q['id']}")

    seed = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    seed_stems = {normalize_text(x["stem"]): x["id"] for x in seed}
    for q in questions:
        n = normalize_text(q["stem"])
        if n in seed_stems:
            errors.append(f"与现有 seed 题干重复：{q['id']} 与 {seed_stems[n]}")
    return errors


def build_report():
    kinds = {}
    for rec in CHECKS:
        kinds[rec["kind"]] = kinds.get(rec["kind"], 0) + 1
    checked_ids = sorted({rec["qid"] for rec in CHECKS})
    report = {
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "generator": "scripts/generate-computer-bulk.py",
        "total": len(questions),
        "idRange": ["computer-26", "computer-505"],
        "subject": "computer",
        "chapterCounts": {ch: sum(1 for q in questions if q["chapter"] == ch) for ch, _ in CHAPTERS},
        "typeCounts": {t: sum(1 for q in questions if q["type"] == t) for t in TYPE_LABELS},
        "difficultyCounts": {str(d): sum(1 for q in questions if q["difficulty"] == d) for d in range(1, 6)},
        "verification": {
            "note": "以下为生成阶段实际执行记录；verify_computer_bulk.py 会重新独立执行并核对。",
            "uniqueCheckedQuestions": len(checked_ids),
            "checkedQuestionIds": checked_ids,
            "checkKinds": kinds,
            "sqlChecks": kinds.get("sql", 0),
            "codeChecks": kinds.get("code", 0),
            "checks": CHECKS,
        },
        "selfCheck": {"errors": validate_content()},
    }
    return report


def main():
    for fn in [build_ch1, build_ch2, build_ch3, build_ch4, build_ch5,
               build_ch6, build_ch7, build_ch8, build_ch9, build_ch10]:
        fn()
    assign_ids()
    errors = validate_content()
    if errors:
        print("\n".join(errors[:80]), file=sys.stderr)
        raise SystemExit(f"自检失败 {len(errors)} 项")
    bank = questions
    OUT_PATH.write_text(json.dumps(bank, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    report = build_report()
    REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "total": len(bank), "chapters": report["chapterCounts"], "types": report["typeCounts"],
        "checks": report["verification"]["checkKinds"],
        "uniqueCheckedQuestions": report["verification"]["uniqueCheckedQuestions"],
        "out": str(OUT_PATH), "report": str(REPORT_PATH),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
