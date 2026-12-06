# -*- coding: utf-8 -*-
"""Import costumes, inner wear, hairstyles, headwear and poses from ban-ge/hanfu-pose (形与衣).

Source: https://github.com/ban-ge/hanfu-pose  (images CC BY 4.0, code MIT)
Usage:  python scripts/import_hanfu_pose.py /path/to/hanfu-pose [revision]

Outputs
  costumes + inner  img/costumes/hanfu/<id>.webp (900x1600), thumbs/costumes/hanfu/<id>.webp (300w) -> data/costume-hanfu-zh.json
  hair + headwear   img/portraits/hanfu/<id>.webp,          thumbs/portraits/hanfu/<id>.webp       -> data/portrait-hanfu-zh.json
  poses (5 angles)  img/poses/hanfu/<id>.jpg (original),    thumbs/poses/hanfu/<id>.jpg (300w)     -> data/pose-hanfu-zh.json
Entries whose image matches an existing PoseForge image by SHA-256 or 256-bit dHash
(Hamming <= 10, same library only) are skipped. Pose example photos are not imported.
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import sys
from datetime import date
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]).resolve()
REVISION = sys.argv[2] if len(sys.argv) > 2 else None
TODAY = date.today().isoformat()
NEAR = 10
SOURCE = "hanfu"
POSE_SYSTEM = "汉服・形与衣"
ANGLE = {"front": "正面", "diag": "斜侧", "side": "侧面", "high": "俯视", "low": "仰视"}
NOTE = re.compile(r"参考|借《|配色|对比|本库|设计延展|通用指|非考证|考证|不用于|未确认|不列入|四视图|无人物|无脸|影视|剧照|待核|创作推定|保留原|不改变|跨朝代|按年龄")


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def dhash(p: Path) -> int:
    im = Image.open(p).convert("L").resize((17, 16), Image.LANCZOS)
    px = list(im.get_flattened_data()) if hasattr(im, "get_flattened_data") else list(im.getdata())
    v = 0
    for r in range(16):
        for c in range(16):
            v = v << 1 | (px[r * 17 + c] > px[r * 17 + c + 1])
    return v


def existing(lib_dirs: list[str], skip: str) -> tuple[set[str], list[int]]:
    shas, hashes = set(), []
    for d in lib_dirs:
        base = ROOT / d
        if not base.exists():
            continue
        for p in base.rglob("*"):
            if p.suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp"} or f"/{skip}/" in p.as_posix():
                continue
            try:
                shas.add(sha(p))
                hashes.append(dhash(p))
            except Exception:  # noqa: BLE001
                pass
    return shas, hashes


def is_dup(p: Path, shas: set[str], hashes: list[int]) -> bool:
    if sha(p) in shas:
        return True
    h = dhash(p)
    return any(bin(h ^ x).count("1") <= NEAR for x in hashes)


def clean_desc(text: str, fallback: str) -> str:
    parts = [s.strip() for s in re.split(r"[。！]", text or "") if s.strip()]
    keep = [s for s in parts if not NOTE.search(s)]
    out = "。".join(keep) or (fallback or "").strip()
    out = re.sub(r"\s+", "", out).strip("，,；; ")
    out = re.sub(r"^无人物[^·・]{0,6}[·・]", "", out)
    return out + ("" if not out or out.endswith("。") else "。")


def plain_name(name: str) -> str:
    return re.sub(r"（[^）]*(参考|纯头饰)[^）]*）", "", name).strip()


def save_webp(src: Path, img_out: Path, thumb_out: Path) -> tuple[int, int, int]:
    img_out.parent.mkdir(parents=True, exist_ok=True)
    thumb_out.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(src).convert("RGB")
    im.save(img_out, "WEBP", quality=88, method=6)
    t = im.copy()
    t.thumbnail((300, 10_000), Image.LANCZOS)
    t.save(thumb_out, "WEBP", quality=82, method=6)
    return im.width, im.height, img_out.stat().st_size


def main() -> None:
    catalog = {x["id"]: x for x in json.loads((SRC / "data/catalog.json").read_text("utf-8"))["items"]}
    garments = json.loads((SRC / "data/garment-images.json").read_text("utf-8"))["items"]
    heads = json.loads((SRC / "data/head-images.json").read_text("utf-8"))["items"]
    poses = json.loads((SRC / "data/pose-images.json").read_text("utf-8"))["items"]
    skipped: dict[str, list[str]] = {"costume": [], "portrait": [], "pose": []}

    # --- costumes + inner
    shas, hashes = existing(["thumbs/costumes", "thumbs/costume", "img/costumes", "img/costume"], SOURCE)
    costumes = []
    for g in garments:
        src = SRC / g["views"]["front"]
        if is_dup(src, shas, hashes):
            skipped["costume"].append(g["id"]); continue
        cat = catalog.get(g["id"], {})
        cid = f"HF-{g['id']}"
        save_webp(src, ROOT / f"img/costumes/hanfu/{cid}.webp", ROOT / f"thumbs/costumes/hanfu/{cid}.webp")
        name = plain_name(g["name"])
        desc = clean_desc(cat.get("description", ""), g.get("summary", ""))
        category = "汉服内搭" if g["kind"] == "inner" else f"汉服・{g['era']}"
        tags = [t for t in [g["era"], g["gender"], g.get("costume_family"), *(g.get("seasons") or [])] if t]
        costumes.append({
            "id": cid, "source": SOURCE, "catalogAddedOn": TODAY, "一级分类": "现实", "分类": category,
            "服装名称": name, "描述": desc, "标签": tags, "关键词": desc,
            "缩略图": f"thumbs/costumes/hanfu/{cid}.webp", "预览图": f"img/costumes/hanfu/{cid}.webp",
            "原图": f"img/costumes/hanfu/{cid}.webp", "来源": "形与衣 · ban-ge（CC BY 4.0）",
            "来源地址": f"https://github.com/ban-ge/hanfu-pose/blob/main/{g['views']['front']}",
            "检索": " ".join([cid, g["id"], g.get("display_code", ""), "汉服", category, name, desc, *tags]),
        })

    # --- hairstyles + headwear
    shas, hashes = existing(["thumbs/portraits", "thumbs/portrait", "img/portraits", "img/portrait"], SOURCE)
    portraits = []
    for h in heads:
        src = SRC / h["views"]["front"]
        if is_dup(src, shas, hashes):
            skipped["portrait"].append(h["id"]); continue
        cat = catalog.get(h["id"], {})
        pid = f"HF-{h['id']}"
        w, hh, size = save_webp(src, ROOT / f"img/portraits/hanfu/{pid}.webp", ROOT / f"thumbs/portraits/hanfu/{pid}.webp")
        headwear = h.get("head_type") == "headwear"
        section = "汉服配饰" if headwear else "汉服发型"
        name = plain_name(h["name"])
        desc = clean_desc(cat.get("description", ""), h.get("summary", ""))
        portraits.append({
            "id": pid, "source": SOURCE, "catalogAddedOn": TODAY, "分区": section,
            "发长": "头饰" if headwear else "古风发髻", "发型名称": name,
            "标题": f"{section}・{name}", "描述": desc,
            "性别": h["gender"], "无脸": True, "宽": w, "高": hh, "字节数": size,
            "精选": False, "热门": False,
            "缩略图": f"thumbs/portraits/hanfu/{pid}.webp", "原图": f"img/portraits/hanfu/{pid}.webp",
            "检索": " ".join([pid, h["id"], h.get("display_code", ""), "汉服", section, h["era"], h["gender"], name, desc]),
        })

    # --- poses
    shas, hashes = existing(["thumbs/poses", "img/poses"], SOURCE)
    pose_items = []
    for p in poses:
        front = SRC / p["files"]["front"]
        if is_dup(front, shas, hashes):
            skipped["pose"].append(p["id"]); continue
        cat = catalog.get(p["id"], {})
        props = cat.get("props")
        desc = (p.get("summary") or "").strip().rstrip("。")
        if props and props != "无":
            desc += f"；道具：{props}"
        for key, angle in ANGLE.items():
            if key not in p["files"]:
                continue
            iid = f"hanfu_{p['id']}_{key}"
            out = ROOT / f"img/poses/hanfu/{iid}.jpg"
            thumb = ROOT / f"thumbs/poses/hanfu/{iid}.jpg"
            out.parent.mkdir(parents=True, exist_ok=True); thumb.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(SRC / p["files"][key], out)
            im = Image.open(out).convert("RGB"); im.thumbnail((300, 10_000), Image.LANCZOS); im.save(thumb, "JPEG", quality=84)
            pose_items.append({
                "id": iid, "source": SOURCE, "catalogAddedOn": TODAY, "体系": POSE_SYSTEM,
                "姿势编号": p.get("display_code") or p["id"], "分类": p.get("pose_category") or "未分类",
                "姿势名称": p["name"], "角度": angle, "描述": desc,
                "缩略图": f"thumbs/poses/hanfu/{iid}.jpg", "原图": f"img/poses/hanfu/{iid}.jpg",
                "检索": " ".join([iid, p["id"], p.get("display_code", ""), POSE_SYSTEM, p.get("pose_category") or "", p["name"], desc, angle, "汉服"]),
            })

    dump = lambda name, data: (ROOT / f"data/{name}").write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", "utf-8")
    dump("costume-hanfu-zh.json", costumes)
    dump("portrait-hanfu-zh.json", portraits)
    dump("pose-hanfu-zh.json", pose_items)
    (ROOT / "data/hanfu").mkdir(exist_ok=True)
    (ROOT / "data/hanfu/source.json").write_text(json.dumps({
        "dataset": "形与衣 · 汉服人物参考图库 (costumes, inner wear, hairstyles, headwear, poses)",
        "repository_url": "https://github.com/ban-ge/hanfu-pose",
        "revision": REVISION,
        "imported_on": TODAY,
        "importer": "scripts/import_hanfu_pose.py",
        "counts": {
            "costumes": sum(1 for c in costumes if c["分类"] != "汉服内搭"),
            "inner": sum(1 for c in costumes if c["分类"] == "汉服内搭"),
            "hairstyles": sum(1 for p in portraits if p["分区"] == "汉服发型"),
            "headwear": sum(1 for p in portraits if p["分区"] == "汉服配饰"),
            "pose_groups": len({x["姿势编号"] for x in pose_items}),
            "pose_entries": len(pose_items),
        },
        "skipped_duplicates": skipped,
        "deduplication": "Each image was checked against existing PoseForge images of the same library by SHA-256 and 256-bit dHash (Hamming distance <= 10).",
        "processing": "Costume and head PNGs converted to WebP (quality 88) at 900x1600; pose JPGs copied unchanged; 300px-wide thumbnails generated. Text notes about film references were removed from descriptions. Pose example photos were not imported.",
        "license": {
            "images": "CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), author ban-ge. Modifications: format conversion, thumbnails, renamed files, shortened descriptions.",
            "code": "MIT (no code copied)",
            "attribution": "《形与衣》汉服人物参考图库，作者 ban-ge，https://github.com/ban-ge/hanfu-pose ，CC BY 4.0。",
        },
    }, ensure_ascii=False, indent=1) + "\n", "utf-8")
    print(len(costumes), len(portraits), len(pose_items), {k: len(v) for k, v in skipped.items()})


if __name__ == "__main__":
    main()
