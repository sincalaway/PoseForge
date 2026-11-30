# -*- coding: utf-8 -*-
"""证件照排版节点：把一张证件照按规格裁好，再平铺排到相纸上，供冲印。

PoseForge 自有实现（MIT）。只依赖 Pillow / numpy / torch，ComfyUI 自带。
"""

from __future__ import annotations

from PIL import Image, ImageDraw, ImageOps

# 规格（宽 × 高，厘米）
PHOTO_SIZES: dict[str, tuple[float, float]] = {
    "一寸 2.5×3.5cm": (2.5, 3.5),
    "小一寸 2.2×3.2cm": (2.2, 3.2),
    "大一寸 3.3×4.8cm": (3.3, 4.8),
    "二寸 3.5×4.9cm": (3.5, 4.9),
    "小二寸 3.5×4.5cm": (3.5, 4.5),
    "大二寸 3.5×5.3cm": (3.5, 5.3),
    "护照 / 签证 3.3×4.8cm": (3.3, 4.8),
    "美国签证 5.1×5.1cm": (5.1, 5.1),
    "自定义": (0.0, 0.0),
}

PAPER_SIZES: dict[str, tuple[float, float]] = {
    "5寸 8.9×12.7cm": (8.9, 12.7),
    "6寸 10.2×15.2cm": (10.2, 15.2),
    "7寸 12.7×17.8cm": (12.7, 17.8),
    "A5 14.8×21cm": (14.8, 21.0),
    "A4 21×29.7cm": (21.0, 29.7),
    "自定义": (0.0, 0.0),
}

FIT_MODES = ["裁剪填满（居中）", "完整显示（留白）"]

BACKGROUNDS = {"白色": (255, 255, 255), "浅灰": (240, 240, 240)}


def cm_to_px(cm: float, dpi: int) -> int:
    return max(1, round(cm * dpi / 2.54))


def fit_photo(img: Image.Image, size: tuple[int, int], mode: str, vertical_shift: float, fill=(255, 255, 255)) -> Image.Image:
    """按目标像素尺寸裁剪或留白。vertical_shift ∈ [-1, 1]：负值保留更多上方（头顶），正值保留更多下方。"""
    w, h = size
    if mode == FIT_MODES[1]:
        return ImageOps.pad(img, size, method=Image.Resampling.LANCZOS, color=fill)
    centering_y = min(1.0, max(0.0, 0.5 + vertical_shift / 2))
    return ImageOps.fit(img, (w, h), method=Image.Resampling.LANCZOS, centering=(0.5, centering_y))


def grid_count(paper: tuple[int, int], photo: tuple[int, int], margin: int, gap: int) -> tuple[int, int]:
    pw, ph = paper
    w, h = photo
    cols = max(0, (pw - 2 * margin + gap) // (w + gap))
    rows = max(0, (ph - 2 * margin + gap) // (h + gap))
    return int(cols), int(rows)


def layout(photo: Image.Image, paper_px: tuple[int, int], margin: int, gap: int, max_count: int,
           cut_lines: bool, border: int, auto_orient: bool, background=(255, 255, 255)) -> tuple[Image.Image, int]:
    """在相纸上居中平铺照片，返回 (排版图, 张数)。auto_orient 时比较横竖两种相纸方向取张数多者。"""
    pw, ph = paper_px
    cols, rows = grid_count((pw, ph), photo.size, margin, gap)
    if auto_orient:
        c2, r2 = grid_count((ph, pw), photo.size, margin, gap)
        if c2 * r2 > cols * rows:
            pw, ph, cols, rows = ph, pw, c2, r2
    total = cols * rows
    if max_count > 0:
        total = min(total, max_count)
    canvas = Image.new("RGB", (pw, ph), background)
    if total == 0:
        return canvas, 0
    w, h = photo.size
    used_rows = -(-total // cols)
    grid_w = cols * w + (cols - 1) * gap
    grid_h = used_rows * h + (used_rows - 1) * gap
    x0, y0 = (pw - grid_w) // 2, (ph - grid_h) // 2
    draw = ImageDraw.Draw(canvas)
    for i in range(total):
        r, c = divmod(i, cols)
        x, y = x0 + c * (w + gap), y0 + r * (h + gap)
        canvas.paste(photo, (x, y))
        if border > 0:
            draw.rectangle([x, y, x + w - 1, y + h - 1], outline=(0, 0, 0), width=border)
    if cut_lines:
        line = (190, 190, 190)
        xs = sorted({x0 + c * (w + gap) for c in range(cols)} | {x0 + c * (w + gap) + w for c in range(cols)})
        ys = sorted({y0 + r * (h + gap) for r in range(used_rows)} | {y0 + r * (h + gap) + h for r in range(used_rows)})
        tick = max(6, gap // 2) if gap else 10
        for x in xs:  # 仅在网格外侧画裁切短线，不压到照片
            draw.line([(x, max(0, y0 - tick * 2)), (x, y0 - 2)], fill=line)
            draw.line([(x, y0 + grid_h + 2), (x, min(ph - 1, y0 + grid_h + tick * 2))], fill=line)
        for y in ys:
            draw.line([(max(0, x0 - tick * 2), y), (x0 - 2, y)], fill=line)
            draw.line([(x0 + grid_w + 2, y), (min(pw - 1, x0 + grid_w + tick * 2), y)], fill=line)
    return canvas, total


class IdPhotoLayoutNode:
    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "image": ("IMAGE",),
                "photo_size": (list(PHOTO_SIZES), {"default": "一寸 2.5×3.5cm"}),
                "paper_size": (list(PAPER_SIZES), {"default": "6寸 10.2×15.2cm"}),
                "dpi": ("INT", {"default": 300, "min": 72, "max": 1200, "step": 1}),
                "fit_mode": (FIT_MODES, {"default": FIT_MODES[0]}),
                "vertical_shift": ("FLOAT", {"default": 0.0, "min": -1.0, "max": 1.0, "step": 0.05}),
                "gap_cm": ("FLOAT", {"default": 0.2, "min": 0.0, "max": 2.0, "step": 0.05}),
                "margin_cm": ("FLOAT", {"default": 0.3, "min": 0.0, "max": 5.0, "step": 0.05}),
                "max_count": ("INT", {"default": 0, "min": 0, "max": 200, "step": 1}),
                "auto_orientation": ("BOOLEAN", {"default": True}),
                "cut_lines": ("BOOLEAN", {"default": True}),
                "border_px": ("INT", {"default": 0, "min": 0, "max": 20, "step": 1}),
                "background": (list(BACKGROUNDS), {"default": "白色"}),
            },
            "optional": {
                "custom_photo_w_cm": ("FLOAT", {"default": 2.5, "min": 0.5, "max": 30.0, "step": 0.1}),
                "custom_photo_h_cm": ("FLOAT", {"default": 3.5, "min": 0.5, "max": 30.0, "step": 0.1}),
                "custom_paper_w_cm": ("FLOAT", {"default": 10.2, "min": 1.0, "max": 100.0, "step": 0.1}),
                "custom_paper_h_cm": ("FLOAT", {"default": 15.2, "min": 1.0, "max": 100.0, "step": 0.1}),
            },
        }

    RETURN_TYPES = ("IMAGE", "IMAGE", "INT")
    RETURN_NAMES = ("排版图像", "单张证件照", "张数")
    FUNCTION = "run"
    CATEGORY = "AI角色三合一参考图集/证件照"
    DESCRIPTION = "把证件照裁成标准规格，并平铺排版到 5 寸 / 6 寸 / A4 等相纸上，可直接冲印。"

    def run(self, image, photo_size, paper_size, dpi, fit_mode, vertical_shift, gap_cm, margin_cm, max_count,
            auto_orientation, cut_lines, border_px, background, custom_photo_w_cm=2.5, custom_photo_h_cm=3.5,
            custom_paper_w_cm=10.2, custom_paper_h_cm=15.2):
        import numpy as np
        import torch

        pw_cm, ph_cm = PHOTO_SIZES[photo_size] if photo_size != "自定义" else (custom_photo_w_cm, custom_photo_h_cm)
        sw_cm, sh_cm = PAPER_SIZES[paper_size] if paper_size != "自定义" else (custom_paper_w_cm, custom_paper_h_cm)
        bg = BACKGROUNDS.get(background, (255, 255, 255))
        photo_px = (cm_to_px(pw_cm, dpi), cm_to_px(ph_cm, dpi))
        paper_px = (cm_to_px(sw_cm, dpi), cm_to_px(sh_cm, dpi))

        sheets, singles, count = [], [], 0
        for frame in image:
            arr = (frame.cpu().numpy().clip(0, 1) * 255).astype(np.uint8)
            src = Image.fromarray(arr).convert("RGB")
            photo = fit_photo(src, photo_px, fit_mode, vertical_shift, bg)
            sheet, count = layout(photo, paper_px, cm_to_px(margin_cm, dpi), cm_to_px(gap_cm, dpi) if gap_cm > 0 else 0,
                                  max_count, cut_lines, border_px, auto_orientation, bg)
            sheets.append(sheet)
            singles.append(photo)

        def stack(images):
            size = images[0].size
            return torch.from_numpy(np.stack([np.asarray(im.resize(size) if im.size != size else im, dtype=np.float32) / 255.0 for im in images]))

        return (stack(sheets), stack(singles), count)
