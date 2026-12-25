# -*- coding: utf-8 -*-
"""Merge the user-provided 高职高专英语3000词 single words into the vocabulary.

Adds only non-duplicate single-word entries (OCR-derived phrases are kept in the
source report, not merged), splits a curated primary-school basic layer from the
core layer, and enriches new entries with ECDICT phonetics/definitions and Tatoeba
sentences when available.
"""
from __future__ import annotations

import json
import re
from collections import defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VOCAB = ROOT / "data" / "english-vocabulary.json"
SOURCE = ROOT / "artifacts" / "english-3000-source" / "parsed.json"
ECDICT = ROOT / "artifacts" / "ecdict-core-full.json"
SENTENCES = ROOT / "artifacts" / "tatoeba" / "sentences.json"
REPORT = ROOT / "artifacts" / "english-vocabulary-merge-report.json"

POS_MAP = {
    "n": "名词", "v": "动词", "vt": "动词", "vi": "动词", "adj": "形容词", "a": "形容词",
    "adv": "副词", "ad": "副词", "prep": "介词", "conj": "连词", "pron": "代词", "art": "冠词",
    "num": "数词", "int": "感叹词", "interj": "感叹词", "aux": "助动词", "modal": "情态动词",
    "pl": "复数", "abbr": "缩写"
}

# OCR 把这些短语并成了无空格的一串；它们不能作为“单词”加入（例如 standupto → stand up to）。
# 已修正为带空格的短语在本版本中不并入单词卡；这里仅排除仍无法自动拆开的残余。
PHRASE_ARTIFACTS = {
    "cutin", "atallevents", "fixup", "gofor", "gooff", "goout", "takeforgranted",
    "loseone'shead", "letgo", "letin", "liein", "makeupone'smind", "bymeansof",
    "bynomeans", "oweto", "ofone'sown", "popup", "putin", "seeto", "sumup",
    "takesides", "onsecondthoughts", "tieup", "noway", "makeone'sway",
    "keepone'sword", "atworst",
}

# ECDICT core 20k 没有列 these inflected forms; without them a basic layer would lack
# “are / is / was / were”, which the user explicitly expects to see moved to basic.
BASIC_SUPPLEMENT = [
    ("is", "ɪz", ["动词"], "v.", ["v. 是（be 的第三人称单数现在式）"], "third person singular present of be"),
    ("are", "ɑː", ["动词"], "v.", ["v. 是（be 的第二人称单数/复数、第一人称复数现在式）"], "present plural of be; second person singular present of be"),
    ("was", "wɒz", ["动词"], "v.", ["v. 是（be 的过去式，单数）"], "first and third person singular past of be"),
    ("were", "wɜː", ["动词"], "v.", ["v. 是（be 的过去式，复数/第二人称）"], "second person singular past of be; plural past of be"),
    ("has", "hæz", ["动词"], "v.", ["v. 有（have 的第三人称单数现在式）"], "third person singular present of have"),
    ("had", "hæd", ["动词"], "v.", ["v. 有（have 的过去式/过去分词）"], "past and past participle of have"),
    ("does", "dʌz", ["动词"], "v.", ["v. 做（do 的第三人称单数现在式）"], "third person singular present of do"),
    ("did", "dɪd", ["动词"], "v.", ["v. 做（do 的过去式）"], "past of do"),
    ("been", "biːn", ["动词"], "v.", ["v. 是（be 的过去分词）"], "past participle of be"),
    ("having", "ˈhævɪŋ", ["动词"], "v.", ["v. 有（have 的现在分词）"], "present participle of have"),
    ("doing", "ˈduːɪŋ", ["动词"], "v.", ["v. 做（do 的现在分词）"], "present participle of do"),
    ("done", "dʌn", ["动词"], "v.", ["v. 做（do 的过去分词）"], "past participle of do"),
]

# 人工按小学常见教材主题整理的基础词汇，不是官方词表。可在本集合中增删后重跑。
BASIC_WORDS = set("""
a an the i me my mine myself you your yours yourself yourselves he him his himself she her hers herself
it its itself we us our ours ourselves they them their theirs themselves this that these those who whom
whose which what whatever whoever there here where when why how yes no not nor so and or but if because
although though while until unless since as than then too also only just very really quite rather maybe
perhaps well already still yet ever never always usually often sometimes seldom rarely almost nearly
enough even else otherwise instead anyway anyhow be am is are was were been being have has had having
do does did done doing can could may might must shall should will would let get got make made go went
gone going come came coming take took taken give gave given see saw seen look looked hear heard listen
listened speak spoke spoken say said tell told talk talked read write wrote written draw drew drawn sing
sang sung dance danced play played run ran jump jumped swim swam swum walk walked sit sat stand stood open
opened close closed put buy bought sell sold like liked love loved want wanted need needed help helped
work worked study studied learn learned teach taught live lived eat ate eaten drink drank drunk sleep
slept wake woke wash washed clean cleaned cook cooked use used find found think thought know knew known
remember forgot forgotten forget feel felt become became begin began begun start started stop stopped
finish finished wait waited meet met call called ask asked answer answered watch watched show showed try
tried bring brought carry carried hold held keep kept build built break broke broken choose chose chosen
cut hit hurt set spend spent send sent pay paid understand understood agree agreed believe believed
in on at to from of for with without by about under over behind beside between near next up down out into
around before after during through across along past off back front left right middle top bottom inside
outside above below among zero one two three four five six seven eight nine ten eleven twelve thirteen
fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety
hundred thousand first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth
twentieth red blue green yellow black white orange pink purple brown grey gray gold silver father mother
dad mom mum parent parents brother sister grandfather grandmother grandpa grandma uncle aunt cousin son
daughter baby family friend boy girl man woman child children people person husband wife school class
classroom teacher student pupil lesson book pen pencil ruler eraser rubber bag desk chair blackboard
whiteboard homework test exam library playground subject english chinese math maths music art science
computer pe classmate textbook notebook dictionary paper board head face eye ear nose mouth hand arm leg
foot feet hair tooth teeth neck finger body heart back knee shoulder stomach cheek chin lip tongue cat dog
bird fish duck pig cow horse sheep chicken rabbit monkey tiger lion elephant mouse snake bear panda fox
wolf goat giraffe zebra deer frog turtle spider bee butterfly apple banana orange pear grape watermelon
strawberry peach rice bread egg milk water juice tea coffee meat chicken fish vegetable fruit food
breakfast lunch dinner cake candy sweet chocolate soup noodle noodles sandwich hamburger salad potato
tomato carrot onion cabbage bean nut cheese butter sugar salt morning afternoon evening night day days
week weekend month year today tomorrow yesterday now time hour minute second moment o'clock monday
tuesday wednesday thursday friday saturday sunday january february march april may june july august
september october november december spring summer autumn fall winter birthday holiday date home house
room bedroom kitchen bathroom garden park zoo farm shop store supermarket hospital bank hotel restaurant
cinema museum station airport street road city town village country china america england bus car bike
bicycle train plane ship boat taxi subway underground sun moon star sky cloud rain snow wind weather sunny
cloudy rainy snowy windy tree flower grass leaf leaves river lake sea mountain hill forest stone rock fire
earth world air light dark clothes shirt t-shirt coat jacket sweater dress skirt trousers pants shorts
shoes shoe hat cap sock socks gloves scarf glasses watch bag sport football basketball volleyball tennis
badminton ping-pong swimming running game match team win lose player ball club table sofa bed chair desk
door window phone television tv radio clock lamp picture photo mirror box cup bowl plate spoon fork knife
bottle key map newspaper magazine letter card gift present money doctor nurse driver farmer worker
teacher student police policeman cook singer dancer artist writer scientist engineer big small little
long short tall high low old new young good bad nice fine happy sad angry tired hungry thirsty hot cold
warm cool clean dirty fast slow easy hard difficult busy free right wrong same different beautiful pretty
cute funny kind friendly brave strong weak healthy ill sick important wonderful favorite favourite
interesting boring exciting lovely quiet noisy safe dangerous bright heavy thick thin wide narrow deep
soft wet dry cheap expensive hello hi goodbye bye ok okay please thank thanks sorry welcome maybe again
together
""".split())

# 高频基础通识词（仍属日常/小学到初中常见范围；不要把 government / congress 等新闻高频词放进来）。
BASIC_WORDS |= set("""
all some other more way thing many any life last something most another much own leave mean great
group seem turn problem every part place such few case each number move point happen large story fact
lot job word side both away power line end however member name once least real change best several
idea kid nothing ago lead whether follow anything create public level allow add office health sure war
history within grow result reason early force offer education toward able age everything process consider
appear actually probably human serve market die expect sense stay oh plan college interest death course
someone experience reach local kill remain effect yeah suggest control raise care late field pass former
major require development report role better effort decide rate possible drug leader voice whole mind
finally pull return price less according decision explain hope develop view relationship drive true
difference receive value building action full model join season society tax director position especially
record pick wear special space ground form support event official matter everyone center couple site
project base activity court produce oil half situation cost industry figure image either data cover clear
practice piece land recent describe product wall patient news movie certain north personal simply
technology catch step type attention film organization source cause century soon culture billion chance
energy realize period available plant likely opportunity term condition choice single rule floor material
medical risk current future involve behavior anyone increase certainly west seek per officer private rest
deal performance fight throw quickly
""".split())


def clean_lines(text: str, limit=6) -> list[str]:
    text = str(text or "").replace("\r\n", "\n").replace("\\r\\n", "\n").replace("\\n", "\n")
    out = []
    for raw in text.split("\n"):
        line = re.sub(r"\[[^\]]+\]\s*", "", raw).strip()
        if line and line not in out:
            out.append(line)
    return out[:limit]


def pos_for(lines: list[str]) -> tuple[list[str], str]:
    found: list[str] = []
    raw: list[str] = []
    for line in lines:
        match = re.match(r"^([a-zA-Z]+)\.", line)
        if not match:
            continue
        code = match.group(1).lower()
        if code in POS_MAP:
            raw.append(code + ".")
            label = POS_MAP[code]
            if label not in found:
                found.append(label)
    return (found or ["其他"]), " ".join(dict.fromkeys(raw))


def main():
    vocabulary = json.loads(VOCAB.read_text(encoding="utf-8"))
    old_words = vocabulary["words"]
    source_rows = json.loads(SOURCE.read_text(encoding="utf-8"))
    ecdict_rows = json.loads(ECDICT.read_text(encoding="utf-8"))
    ecdict = {}
    for row in ecdict_rows:
        if len(row) >= 4 and isinstance(row[0], str):
            ecdict.setdefault(row[0].lower(), row)

    existing = {item["word"].lower(): item for item in old_words}
    raw_singletons = [row for row in source_rows if " " not in row["word"]]
    singletons = [row for row in raw_singletons if row["word"] not in PHRASE_ARTIFACTS]
    duplicates = [row for row in singletons if row["word"].lower() in existing]
    additions = [row for row in singletons if row["word"].lower() not in existing]
    base_basic = {word for word in existing if word in BASIC_WORDS}
    new_basic = [row for row in additions if row["word"].lower() in BASIC_WORDS]
    new_core = [row for row in additions if row["word"].lower() not in BASIC_WORDS]

    # Enrich only the new words with Tatoeba sentence pairs (same prefer-exact rule as the original build).
    target = {row["word"].lower() for row in additions} | {row[0] for row in BASIC_SUPPLEMENT}
    pairs = json.loads(SENTENCES.read_text(encoding="utf-8"))
    candidates: dict[str, list[tuple]] = defaultdict(list)
    seen = defaultdict(set)
    suffixes = ("s", "es", "ed", "d", "ing", "ly", "er", "est", "ers", "ings", "ies", "ied", "ation", "ations", "ally", "ment", "ments", "ness", "ful", "less")
    for rec in pairs:
        if not isinstance(rec, list) or len(rec) < 4:
            continue
        zh_id, zh, en_id, en = rec[0], rec[1], rec[2], rec[3]
        if not isinstance(en, str) or not (15 <= len(en) <= 120):
            continue
        if "http" in en.lower() or "@" in en:
            continue
        tokens = set(re.findall(r"[a-z]+(?:-[a-z]+)*", en.lower()))
        for token in tokens:
            if token in target and en not in seen[token]:
                seen[token].add(en)
                candidates[token].append((0, len(en), en, str(zh), str(en_id), str(zh_id), token))
        if len(candidates) < len(target):
            missing = target - set(candidates)
            for token in tokens:
                for word in list(missing):
                    if token == word:
                        continue
                    base = word[:-1] if word.endswith("e") else word
                    if len(token) > len(base) and token.startswith(base) and token[len(base):] in suffixes and en not in seen[word]:
                        seen[word].add(en)
                        candidates[word].append((1, len(en), en, str(zh), str(en_id), str(zh_id), token))
                        missing.discard(word)

    next_number = 1 + max(int(item["id"].split("-")[-1]) for item in old_words)
    new_entries = []
    missing_defs = []
    missing_phonetic = []
    for row in additions:
        word = row["word"].lower()
        ec = ecdict.get(word)
        phonetic = str(ec[1] or "").replace("ә", "ə").split(";")[0].strip() if ec else ""
        if not phonetic:
            missing_phonetic.append(word)
        translation = clean_lines(row.get("definition", ""))
        if not translation and ec:
            translation = clean_lines(ec[3])
        if not translation:
            missing_defs.append(word)
        if not translation:
            translation = ["（原词表 OCR 未能识别出中文释义）"]
        pos_labels = row.get("partOfSpeech") or ["其他"]
        pos_raw = row.get("posRaw") or ""
        if pos_labels == ["其他"] and ec:
            labels2, raw2 = pos_for(clean_lines(ec[3]))
            if labels2 != ["其他"]:
                pos_labels, pos_raw = labels2, raw2
        definition = re.sub(r"\s+", " ", str(ec[2] if ec else "").replace("\\r\\n", " ").replace("\\n", " ")).strip()[:360]
        examples = sorted(candidates.get(word, []), key=lambda item: (item[0], item[1]))[:2]
        new_entries.append({
            "id": f"w-{next_number:04d}",
            "word": word,
            "phonetic": phonetic,
            "partOfSpeech": pos_labels,
            "posRaw": pos_raw,
            "translation": translation[:6],
            "definition": definition,
            "examples": [{"en": ex[2], "zh": ex[3], "enId": ex[4], "zhId": ex[5], "form": ex[6]} for ex in examples],
            "level": "basic" if word in BASIC_WORDS else "core",
            "source": "vocational-3000",
        })
        next_number += 1

    for word, phonetic, part_of_speech, pos_raw, translation, definition in BASIC_SUPPLEMENT:
        examples = sorted(candidates.get(word, []), key=lambda item: (item[0], item[1]))[:2]
        new_entries.append({
            "id": f"w-{next_number:04d}",
            "word": word,
            "phonetic": phonetic,
            "partOfSpeech": part_of_speech,
            "posRaw": pos_raw,
            "translation": translation,
            "definition": definition,
            "examples": [{"en": ex[2], "zh": ex[3], "enId": ex[4], "zhId": ex[5], "form": ex[6]} for ex in examples],
            "level": "basic",
            "source": "basic-supplement",
        })
        next_number += 1

    # Existing entries keep IDs/definitions/examples; only their level and source are set.
    for item in old_words:
        item["level"] = "basic" if item["word"].lower() in BASIC_WORDS else "core"
        item.setdefault("source", "ecdict-core")

    merged_words = [*old_words, *new_entries]
    core_count = sum(1 for item in merged_words if item["level"] == "core")
    basic_count = sum(1 for item in merged_words if item["level"] == "basic")
    with_examples = sum(1 for item in merged_words if item.get("examples"))
    with_phonetic = sum(1 for item in merged_words if item.get("phonetic"))
    vocabulary["words"] = merged_words
    meta = vocabulary["meta"]
    meta.update({
        "id": "zhisheng-english-words-core-basic",
        "title": "专升本核心词汇 + 小学基础词汇",
        "count": len(merged_words),
        "coreCount": core_count,
        "basicCount": basic_count,
        "generatedAt": date.today().isoformat(),
        "levels": {
            "core": {"label": "核心词汇", "count": core_count, "note": "专升本/高职高专扩展词汇；已移出人工整理的小学基础词。"},
            "basic": {"label": "小学基础词汇", "count": basic_count, "note": "人工按小学常见教材主题整理的基础词，非官方词表。"},
        },
        "note": "核心词来自 ECDICT core 20k 的高频部分，并并入用户提供的《高职高专英语3000词》中不重复的单词（OCR 识别，部分音标缺失）；小学基础词汇单独分层。不是山东省 2027 官方词表。",
        "vocationalSource": {
            "name": "高职高专英语3000词.pdf（用户提供）",
            "originalPath": r"C:\Users\<用户>\Documents\xwechat_files\<微信ID>\business\favorite\temp\高职高专英语3000词.pdf",
            "pages": 23,
            "note": "用户提供的扫描 PDF，经 OCR 识别+人工规则清洗后并入；仅限个人学习。",
            "rawEntries": len(source_rows),
            "singleWords": len(singletons),
            "phraseArtifactsDropped": len(raw_singletons) - len(singletons),
            "duplicateSingles": len(duplicates),
            "added": len(additions),
            "addedCore": len(new_core),
            "addedBasic": len(new_basic),
            "phrasesSkipped": len(source_rows) - len(singletons),
        },
    })
    meta["examples"] = {
        "withExamples": with_examples,
        "withoutExamples": len(merged_words) - with_examples,
        "missingSample": [item["word"] for item in merged_words if not item.get("examples")][:30],
        "note": "每个词最多 2 句；例句来自 Tatoeba 中英句对；新增词只有部分有例句。",
    }
    vocabulary["meta"] = meta
    VOCAB.write_text(json.dumps(vocabulary, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    REPORT.write_text(json.dumps({
        "total": len(merged_words), "core": core_count, "basic": basic_count,
        "old": len(old_words), "added": len(additions), "duplicates": len(duplicates),
        "newCore": len(new_core), "newBasic": len(new_basic), "oldBasic": len(base_basic),
        "withExamples": with_examples, "withoutExamples": len(merged_words) - with_examples,
        "withPhonetic": with_phonetic, "missingPhonetic": missing_phonetic,
        "basicSupplementAdded": len(BASIC_SUPPLEMENT),
        "missingDefinitions": missing_defs, "newWords": [row["word"] for row in new_entries],
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"total": len(merged_words), "core": core_count, "basic": basic_count, "added": len(additions), "duplicates": len(duplicates), "newCore": len(new_core), "newBasic": len(new_basic), "oldBasic": len(base_basic), "withExamples": with_examples, "withPhonetic": with_phonetic, "missingPhonetic": len(missing_phonetic), "missingDefinitions": missing_defs}, ensure_ascii=False))


if __name__ == "__main__":
    main()
