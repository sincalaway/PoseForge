# -*- coding: utf-8 -*-
"""Upscale the goohai ID-photo images (128x180) 4x with Real-ESRGAN x4plus.

Usage: python scripts/upscale_goohai.py /path/to/RealESRGAN_x4plus.pth
Needs torch only (CPU is fine); RRDBNet is defined inline. Re-runs from the 128x180 originals kept in
the source repo are not required: each image is upscaled only while it is still
smaller than 300 px wide. Writes img/ as WebP q92 (512x720) and thumbs/ at 300 px wide.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from torch import nn
from torch.nn import functional as F

ROOT = Path(__file__).resolve().parent.parent

class RDB(nn.Module):
    def __init__(self, nf=64, gc=32):
        super().__init__()
        self.conv1 = nn.Conv2d(nf, gc, 3, 1, 1)
        self.conv2 = nn.Conv2d(nf + gc, gc, 3, 1, 1)
        self.conv3 = nn.Conv2d(nf + 2 * gc, gc, 3, 1, 1)
        self.conv4 = nn.Conv2d(nf + 3 * gc, gc, 3, 1, 1)
        self.conv5 = nn.Conv2d(nf + 4 * gc, nf, 3, 1, 1)
        self.lrelu = nn.LeakyReLU(0.2, True)

    def forward(self, x):
        x1 = self.lrelu(self.conv1(x))
        x2 = self.lrelu(self.conv2(torch.cat((x, x1), 1)))
        x3 = self.lrelu(self.conv3(torch.cat((x, x1, x2), 1)))
        x4 = self.lrelu(self.conv4(torch.cat((x, x1, x2, x3), 1)))
        return self.conv5(torch.cat((x, x1, x2, x3, x4), 1)) * 0.2 + x


class RRDB(nn.Module):
    def __init__(self, nf=64):
        super().__init__()
        self.rdb1, self.rdb2, self.rdb3 = RDB(nf), RDB(nf), RDB(nf)

    def forward(self, x):
        return self.rdb3(self.rdb2(self.rdb1(x))) * 0.2 + x


class RRDBNet(nn.Module):
    """Real-ESRGAN x4plus generator (23 RRDB blocks)."""

    def __init__(self, nf=64, nb=23):
        super().__init__()
        self.conv_first = nn.Conv2d(3, nf, 3, 1, 1)
        self.body = nn.Sequential(*[RRDB(nf) for _ in range(nb)])
        self.conv_body = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_up1 = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_up2 = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_hr = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_last = nn.Conv2d(nf, 3, 3, 1, 1)
        self.lrelu = nn.LeakyReLU(0.2, True)

    def forward(self, x):
        feat = self.conv_first(x)
        feat = feat + self.conv_body(self.body(feat))
        feat = self.lrelu(self.conv_up1(F.interpolate(feat, scale_factor=2, mode="nearest")))
        feat = self.lrelu(self.conv_up2(F.interpolate(feat, scale_factor=2, mode="nearest")))
        return self.conv_last(self.lrelu(self.conv_hr(feat)))


state = torch.load(sys.argv[1], map_location="cpu", weights_only=True)
model = RRDBNet()
model.load_state_dict(state.get("params_ema") or state.get("params") or state)
model.eval()
torch.set_num_threads(max(1, torch.get_num_threads()))


def upscale(img: Image.Image) -> Image.Image:
    x = torch.from_numpy(np.asarray(img.convert("RGB"), dtype=np.float32) / 255.0).permute(2, 0, 1)[None]
    with torch.no_grad():
        y = model(x)[0].clamp(0, 1).permute(1, 2, 0).numpy()
    return Image.fromarray((y * 255).round().astype(np.uint8))


done = 0
for kind in ("costumes", "portraits"):
    for p in sorted((ROOT / "img" / kind / "goohai").glob("*.webp")):
        src = Image.open(p)
        if src.width >= 300:
            continue
        big = upscale(src)
        big.save(p, "WEBP", quality=92, method=6)
        thumb = big.resize((300, round(big.height * 300 / big.width)), Image.Resampling.LANCZOS)
        thumb.save(ROOT / "thumbs" / kind / "goohai" / p.name, "WEBP", quality=85, method=6)
        done += 1
        print(done, p.name, big.size, flush=True)

# 同步人像条目里的宽高与字节数
data = ROOT / "data/portrait-goohai-zh.json"
items = json.loads(data.read_text(encoding="utf-8"))
for it in items:
    f = ROOT / it["原图"]
    with Image.open(f) as im:
        it["宽"], it["高"] = im.size
    it["字节数"] = f.stat().st_size
data.write_text(json.dumps(items, ensure_ascii=False, indent=1), encoding="utf-8")
