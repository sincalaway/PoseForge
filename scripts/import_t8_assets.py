# -*- coding: utf-8 -*-
"""Import non-duplicate first-party T8 poses, depth maps, portraits and costumes.

Source: https://github.com/T8mars/AI-Pose-Workbench-T8 (public/assets + src/api/*).
Usage:  python scripts/import_t8_assets.py /path/to/AI-Pose-Workbench-T8 [revision]

Images are copied (byte-identical) into PoseForge's own directory layout so the
existing depth/thumbnail path rules keep working:
  poses      img/poses/t8/<id>.png      thumbs/poses/t8/<id>.jpg
  depth      img/depth/poses/t8/<id>.webp  thumbs/depth/poses/t8/<id>.webp
  portraits  img/portraits/t8/<id>.webp thumbs/portraits/t8/<id>.webp
  costumes   img/costumes/t8/<id>.webp  thumbs/costumes/t8/<id>.webp
Entries whose image SHA-256 or 256-bit dHash (Hamming <= 10) matches an existing
PoseForge image, or whose id already exists, are skipped.
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
T8 = Path(sys.argv[1]).resolve()
REVISION = sys.argv[2] if len(sys.argv) > 2 else None
ASSETS = T8 / "public"
NEAR = 10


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


def ts_array(path: Path) -> list[dict]:
    """Read the JSON-ish object array exported by a T8 src/api/system*.ts file."""
    text = path.read_text(encoding="utf-8")
    body = text[text.index("= [") + 2 : text.rindex("]") + 1]
    if "=>" in body or "map(" in body:
        return []
    body = re.sub(r"(?m)^(\s*)([\w\u4e00-\u9fff]+):", r'\1"\2":', body)
    body = body.replace("'", '"')
    body = re.sub(r",(\s*[\]}])", r"\1", body)
    return json.loads(body)


def system_poses() -> list[dict]:
    angles = [("front", "正面"), ("high", "俯视"), ("low", "仰视"), ("side", "侧面"), ("diag", "斜侧")]
    rows = []
    for view, angle in angles:
        pid = f"t8_step_turn_P080_{view}"
        rows.append({
            "id": pid, "catalogAddedOn": "2026-11-26", "体系": "全身单人・标准系", "姿势编号": "P080",
            "分类": "站姿", "姿势名称": "踏台回望", "角度": angle,
            "缩略图": f"assets/system-poses/thumbs/{pid}.jpg", "原图": f"assets/system-poses/img/{pid}.png",
            "检索": f"{pid} 全身单人・标准系 站姿 踏台回望 上台阶 踏步 回头 {angle}",
        })
    return rows


def existing(kind: str):
    ids, shas, hashes = set(), set(), []
    files = {
        "pose": ["data/pose-zh.json"],
        "portrait": ["data/portrait-zh.json"],
        "costume": ["data/costume-zh.json", "data/costume-shisei-zh.json", "data/costume-poseforge-zh.json",
                    "data/costume-anime-zh.json", "data/costume-gia-anime-zh.json"],
    }[kind]
    for f in files:
        for row in json.loads((ROOT / f).read_text(encoding="utf-8")):
            ids.add(row["id"])
            for key in ("缩略图",):
                p = ROOT / row.get(key, "")
                if row.get(key) and not row[key].startswith("http") and p.is_file():
                    shas.add(sha(p))
                    hashes.append(dhash(p))
            for view in row.get("views", []) or []:
                p = ROOT / view.get("缩略图", "")
                if p.is_file():
                    shas.add(sha(p))
                    hashes.append(dhash(p))
    return ids, shas, hashes


def is_dup(thumb: Path, ids, shas, hashes, item_id) -> str | None:
    if item_id in ids:
        return "id"
    if sha(thumb) in shas:
        return "sha256"
    h = dhash(thumb)
    if any(bin(h ^ q).count("1") <= NEAR for q in hashes):
        return "dhash"
    return None


def copy(src: str, dst: str) -> None:
    target = ROOT / dst
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(ASSETS / src, target)


def main() -> None:
    maintained = json.loads((T8 / "src/api/maintainedAssets.json").read_text(encoding="utf-8"))
    poses = system_poses() + maintained["pose"]
    portraits = ts_array(T8 / "src/api/systemPortraits.ts") + maintained["portrait"]
    costumes = ts_array(T8 / "src/api/systemCostumes.ts") + maintained["costume"]
    report = {"imported": {}, "skipped": {}}

    ids, shas, hashes = existing("pose")
    out = []
    for row in poses:
        pid = row["id"]
        thumb = ASSETS / row["缩略图"]
        why = is_dup(thumb, ids, shas, hashes, pid)
        if why:
            report["skipped"].setdefault("pose", []).append([pid, why]); continue
        copy(row["原图"], f"img/poses/t8/{pid}.png")
        copy(row["缩略图"], f"thumbs/poses/t8/{pid}.jpg")
        copy(f"assets/system-poses/img/depth/{pid}.webp", f"img/depth/poses/t8/{pid}.webp")
        copy(f"assets/system-poses/thumbs/depth/{pid}.webp", f"thumbs/depth/poses/t8/{pid}.webp")
        row = dict(row, source="t8", 原图=f"img/poses/t8/{pid}.png", 缩略图=f"thumbs/poses/t8/{pid}.jpg",
                   检索=row["检索"] + " T8")
        out.append(row)
    report["imported"]["pose"] = len(out)
    (ROOT / "data/pose-t8-zh.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    ids, shas, hashes = existing("portrait")
    out = []
    for row in portraits:
        pid = row["id"]
        why = is_dup(ASSETS / row["缩略图"], ids, shas, hashes, pid)
        if why:
            report["skipped"].setdefault("portrait", []).append([pid, why]); continue
        copy(row["原图"], f"img/portraits/t8/{pid}.webp")
        copy(row["缩略图"], f"thumbs/portraits/t8/{pid}.webp")
        out.append(dict(row, source="t8", 原图=f"img/portraits/t8/{pid}.webp", 缩略图=f"thumbs/portraits/t8/{pid}.webp"))
    report["imported"]["portrait"] = len(out)
    (ROOT / "data/portrait-t8-zh.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    ids, shas, hashes = existing("costume")
    out = []
    for row in costumes:
        pid = row["id"]
        why = is_dup(ASSETS / row["缩略图"], ids, shas, hashes, pid)
        if why:
            report["skipped"].setdefault("costume", []).append([pid, why]); continue
        copy(row["原图"], f"img/costumes/t8/{pid}.webp")
        copy(row["缩略图"], f"thumbs/costumes/t8/{pid}.webp")
        out.append(dict(row, source="t8", 一级分类=row.get("一级分类", "现实"), 来源="T8 系统原创",
                        原图=f"img/costumes/t8/{pid}.webp", 预览图=f"img/costumes/t8/{pid}.webp",
                        缩略图=f"thumbs/costumes/t8/{pid}.webp"))
    report["imported"]["costume"] = len(out)
    (ROOT / "data/costume-t8-zh.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    report["revision"] = REVISION
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
