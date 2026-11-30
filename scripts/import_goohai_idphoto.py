# -*- coding: utf-8 -*-
"""Import the ID-photo outfit and hairstyle references from goohai/Goohaitools-comfyui.

Source: https://github.com/goohai/Goohaitools-comfyui (image/ID_Photo, GPL-3.0).
Usage:  python scripts/import_goohai_idphoto.py /path/to/Goohaitools-comfyui [revision]

Outputs (images converted to lossless WebP at their original 128x180 size):
  costumes   img|thumbs/costumes/goohai/<id>.webp   -> data/costume-goohai-zh.json
  hairstyles img|thumbs/portraits/goohai/<id>.webp  -> data/portrait-goohai-zh.json
Text-only placeholder cards ("蓬松通用") are skipped. Entries whose SHA-256 or
256-bit dHash (Hamming <= 10) matches an existing image are skipped.
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
from datetime import date
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]).resolve() / "image" / "ID_Photo"
REVISION = sys.argv[2] if len(sys.argv) > 2 else None
TODAY = date.today().isoformat()
NEAR = 10

COSTUME_GROUPS = {"1. 服装_女士": ("女士", "W"), "2. 服装_男士": ("男士", "M"), "3. 服装_女童": ("女童", "G"),
                  "4. 服装_男童": ("男童", "B"), "5. 服装_老年": ("老年", "E")}
HAIR_GROUPS = {"6. 发型_女士": ("女士", "W"), "7. 发型_男士": ("男士", "M")}
SKIP_HAIR = {("6. 发型_女士", "01"), ("7. 发型_男士", "01")}  # 文字占位卡「蓬松通用」

# 发型短名与发长（按图片人工归类）
HAIR_META = {
    ("W", "02"): ("侧编麻花辫・空气刘海", "长发"), ("W", "03"): ("高盘发・空气刘海", "长发"),
    ("W", "04"): ("中分长直发・双蝴蝶结", "长发"), ("W", "05"): ("中分长直发・蝴蝶结前后错落", "长发"),
    ("W", "06"): ("深棕中长发・空气刘海内扣", "中长发"), ("W", "07"): ("偏分大波浪长卷发", "长发"),
    ("W", "08"): ("高马尾丸子头", "长发"), ("W", "09"): ("深棕长发・空气齐刘海", "长发"),
    ("W", "10"): ("经典中分黑长直", "长发"), ("W", "11"): ("空乘高盘发", "长发"),
    ("W", "12"): ("中分大波浪长卷发", "长发"), ("W", "13"): ("四六分高盘发", "长发"),
    ("W", "14"): ("四六分低盘发", "长发"), ("W", "15"): ("侧编麻花辫・白发箍", "长发"),
    ("W", "16"): ("双麻花辫・空气齐刘海", "长发"), ("W", "17"): ("及肩中长发・半边刘海", "中发"),
    ("W", "18"): ("偏分齐耳波波头", "短发"), ("W", "19"): ("侧高马尾", "中长发"),
    ("W", "20"): ("半扎长卷发・侧分刘海", "长发"), ("W", "21"): ("半扎长直发・对称细辫", "长发"),
    ("W", "22"): ("高颅顶半扎发", "长发"), ("W", "23"): ("奶奶灰编发盘发・齐刘海", "长发"),
    ("W", "24"): ("齐耳波波头・空气刘海", "短发"), ("W", "25"): ("长发・厚重齐刘海", "长发"),
    ("W", "26"): ("偏分大波浪・白蝴蝶结发饰", "长发"), ("W", "27"): ("空乘中分盘发", "长发"),
    ("W", "28"): ("中分双马尾・编发刘海", "中长发"),
    ("M", "02"): ("军人寸头", "短发"), ("M", "03"): ("碎盖短发・四六分刘海", "短发"),
    ("M", "04"): ("韩式齐刘海碎盖", "短发"),
}

BODY_CLAUSE = re.compile(r"[^，,；;。]*(乳房|胸部)[^，,；;。]*[，,；;。]?")


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def dhash(p: Path) -> int:
    im = Image.open(p).convert("L").resize((17, 16), Image.LANCZOS)
    px = list(im.getdata())
    v = 0
    for r in range(16):
        for c in range(16):
            v = v << 1 | (px[r * 17 + c] > px[r * 17 + c + 1])
    return v


def clean(text: str) -> str:
    text = BODY_CLAUSE.sub("", text.strip())
    text = re.sub(r"\s+", " ", text).strip(" ，,；;")
    return text + ("" if text.endswith(("。", "！")) else "。")


def short_name(desc: str) -> str:
    parts = [p.strip() for p in re.split(r"[，,；;。]", desc) if p.strip()]
    name = parts[0]
    if len(name) < 8 and len(parts) > 1:
        name = f"{name}・{parts[1]}"
    return name[:28]


def existing_hashes() -> tuple[set[str], list[int]]:
    shas, dh = set(), []
    for d in ("img/costumes", "img/portraits", "img/portrait", "img/costume"):
        base = ROOT / d
        if not base.exists():
            continue
        for p in base.rglob("*"):
            if p.suffix.lower() in {".webp", ".jpg", ".png"} and "goohai" not in p.parts:
                shas.add(sha(p))
    return shas, dh


def save(src: Path, rel: str) -> None:
    for root in ("img", "thumbs"):
        out = ROOT / root / rel
        out.parent.mkdir(parents=True, exist_ok=True)
        Image.open(src).convert("RGB").save(out, "WEBP", lossless=True)


def main() -> None:
    prompts = json.loads((SRC / "id_photo_data.json").read_text(encoding="utf-8"))["prompts"]
    shas, _ = existing_hashes()
    seen: list[int] = []
    costumes, portraits, skipped = [], [], []

    for folder, (group, code) in COSTUME_GROUPS.items():
        for img in sorted((SRC / folder).glob("*.jpg")):
            key = img.stem
            desc = prompts[folder].get(key) or ""
            if not desc:  # 源数据里个别条目把描述写进了键名，例如 "24藏蓝色…"
                desc = next((k[len(key):] for k in prompts[folder] if k.startswith(key) and k != key), "")
            num = key.split(".")[0]
            label = key.split(".", 1)[1] if "." in key else ""
            h = dhash(img)
            if sha(img) in shas or any(bin(h ^ o).count("1") <= NEAR for o in seen):
                skipped.append(f"{folder}/{img.name}")
                continue
            seen.append(h)
            cid = f"GH-ID-{code}{num}"
            rel = f"costumes/goohai/{cid}.webp"
            save(img, rel)
            d = clean(desc)
            tags = ["证件照", group] + ([label] if label else [])
            costumes.append({
                "id": cid, "source": "goohai", "catalogAddedOn": TODAY, "一级分类": "现实",
                "分类": f"证件照・{group}", "服装名称": short_name(d), "描述": d, "标签": tags,
                "关键词": d, "缩略图": f"thumbs/{rel}", "预览图": f"img/{rel}", "原图": f"img/{rel}",
                "来源": "goohai", "检索": " ".join([cid, f"证件照・{group}", *tags, d]),
            })

    for folder, (group, code) in HAIR_GROUPS.items():
        for img in sorted((SRC / folder).glob("*.jpg")):
            num = img.stem
            if (folder, num) in SKIP_HAIR:
                continue
            name, length = HAIR_META[(code, num)]
            d = clean(prompts[folder][num].replace("发型更换成", "").replace("发型更改成：", ""))
            pid = f"GH-HAIR-{code}{num}"
            rel = f"portraits/goohai/{pid}.webp"
            save(img, rel)
            w, hgt = Image.open(img).size
            portraits.append({
                "id": pid, "source": "goohai", "catalogAddedOn": TODAY, "分区": "证件照发型", "发长": length,
                "发型名称": name, "标题": f"证件照・{name}", "描述": d, "宽": w, "高": hgt,
                "字节数": (ROOT / "img" / rel).stat().st_size, "精选": False, "热门": False,
                "缩略图": f"thumbs/{rel}", "原图": f"img/{rel}",
                "检索": " ".join([pid, "证件照", group, length, name, d]),
            })

    (ROOT / "data/costume-goohai-zh.json").write_text(json.dumps(costumes, ensure_ascii=False, indent=1), encoding="utf-8")
    (ROOT / "data/portrait-goohai-zh.json").write_text(json.dumps(portraits, ensure_ascii=False, indent=1), encoding="utf-8")
    meta = {
        "dataset": "Goohaitools-comfyui ID_Photo outfits and hairstyles",
        "repository_url": "https://github.com/goohai/Goohaitools-comfyui",
        "path": "image/ID_Photo",
        "revision": REVISION,
        "license": "GPL-3.0 (repository license; applies to these images as distributed there)",
        "costume_count": len(costumes), "hairstyle_count": len(portraits),
        "dimensions": "128x180 (original size, converted losslessly to WebP)",
        "skipped": skipped + [f"{f}/{n}.jpg (text placeholder)" for f, n in sorted(SKIP_HAIR)],
        "notes": "Descriptions come from id_photo_data.json; body-shape phrases were removed.",
    }
    (ROOT / "data/goohai").mkdir(exist_ok=True)
    (ROOT / "data/goohai/source.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(len(costumes), "costumes,", len(portraits), "hairstyles, skipped", skipped)


if __name__ == "__main__":
    main()
