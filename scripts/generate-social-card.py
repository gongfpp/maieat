import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1200, 630
img = Image.new("RGBA", (W, H), (11, 18, 25, 255))
draw = ImageDraw.Draw(img)

for y in range(H):
    t = y / H
    r = int(11 + 8 * t)
    g = int(18 + 6 * t)
    b = int(25 + 14 * t)
    draw.line([(0, y), (W, y)], fill=(r, g, b, 255))


def add_glow(base, cx, cy, radius, color):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=color)
    layer = layer.filter(ImageFilter.GaussianBlur(radius * 0.55))
    return Image.alpha_composite(base, layer)


img = add_glow(img, 160, 120, 260, (45, 212, 168, 52))
img = add_glow(img, 1020, 160, 280, (168, 85, 247, 68))
img = add_glow(img, 900, 560, 240, (244, 63, 94, 48))

grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
gd = ImageDraw.Draw(grid)
for x in range(0, W, 40):
    gd.line([(x, 0), (x, H)], fill=(255, 255, 255, 7))
for y in range(0, H, 40):
    gd.line([(0, y), (W, y)], fill=(255, 255, 255, 7))
img = Image.alpha_composite(img, grid).convert("RGB")
draw = ImageDraw.Draw(img, "RGBA")

font_candidates = [
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/Hiragino Sans GB.ttc",
    "/System/Library/Fonts/STHeiti Medium.ttc",
    "/Library/Fonts/Arial Unicode.ttf",
]
font_path = next((p for p in font_candidates if os.path.exists(p)), None)


def get_font(size, bold=False):
    if font_path and font_path.endswith(".ttc"):
        for idx in ([2, 1, 0] if bold else [0]):
            try:
                return ImageFont.truetype(font_path, size, index=idx)
            except Exception:
                pass
    if font_path:
        return ImageFont.truetype(font_path, size)
    return ImageFont.load_default()


f_brand = get_font(56, True)
f_tag = get_font(15, True)
f_h1 = get_font(48, True)
f_sub = get_font(22, False)
f_pill = get_font(16, True)
f_domain = get_font(23, True)
f_ptitle = get_font(20, True)
f_pstat = get_font(13, True)
f_song = get_font(17, True)
f_badge = get_font(12, True)
f_comment = get_font(13, False)

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
icon = Image.open(os.path.join(root, "public/icon.png")).convert("RGBA").resize((66, 66), Image.Resampling.LANCZOS)
mask = Image.new("L", (66, 66), 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, 65, 65), radius=16, fill=255)
img.paste(icon, (60, 56), mask)

draw = ImageDraw.Draw(img, "RGBA")
draw.text((142, 54), "maieat", font=f_brand, fill=(255, 255, 255, 255))

draw.rounded_rectangle((345, 72, 466, 104), radius=16, fill=(16, 185, 129, 42), outline=(110, 231, 199, 95), width=1)
draw.text((363, 78), "MAIMAI DX", font=f_tag, fill=(110, 231, 199, 255))

draw.text((60, 174), "maimai 吃分图制作", font=f_h1, fill=(240, 253, 248, 255))
draw.text((60, 240), "告诉朋友今天吃什么", font=f_h1, fill=(253, 230, 138, 255))

draw.text((60, 322), "勾选谱面 · 写推荐理由与标签", font=f_sub, fill=(183, 201, 216, 255))
draw.text((60, 356), "一键导出暗色推荐长图与只读分享", font=f_sub, fill=(183, 201, 216, 255))

pills = ["国服 / 日服曲库", "落雪 / 水鱼成绩导入", "全服查曲"]
px = 60
for text in pills:
    bbox = draw.textbbox((0, 0), text, font=f_pill)
    tw = bbox[2] - bbox[0]
    pw = tw + 30
    draw.rounded_rectangle((px, 424, px + pw, 464), radius=10, fill=(255, 255, 255, 20), outline=(255, 255, 255, 36), width=1)
    draw.text((px + 15, 433), text, font=f_pill, fill=(228, 242, 238, 255))
    px += pw + 12

draw.ellipse((60, 547, 72, 559), fill=(52, 211, 153, 255))
draw.text((84, 538), "maieat.gongfpp.com", font=f_domain, fill=(110, 231, 199, 255))

panel_box = (682, 48, 1142, 582)
draw.rounded_rectangle(panel_box, radius=22, fill=(16, 23, 34, 242), outline=(255, 255, 255, 42), width=1)

draw.text((706, 70), "推荐你吃这些歌！", font=f_ptitle, fill=(248, 250, 252, 255))
draw.rounded_rectangle((972, 68, 1118, 96), radius=14, fill=(16, 185, 129, 38), outline=(110, 231, 199, 75), width=1)
draw.text((985, 74), "SSS+ · 暗色长图", font=f_pstat, fill=(110, 231, 199, 255))
draw.line([(706, 112), (1118, 112)], fill=(255, 255, 255, 28), width=1)

cards = [
    {
        "jacket": os.path.join(root, "src/jacket-assets/cn/337.webp"),
        "title": "千本桜",
        "diff": "MASTER",
        "accent": (168, 85, 247, 255),
        "level": "13+ · 13.7",
        "target": "SSS+ 308",
        "comment": "节奏规整好上手，经典吃分入门曲",
        "tag": "#稳定吃分",
    },
    {
        "jacket": os.path.join(root, "src/jacket-assets/cn/1617.webp"),
        "title": "インターネットやめろ",
        "diff": "MASTER",
        "accent": (147, 51, 234, 255),
        "level": "13+ · 13.8",
        "target": "SSS+ 310",
        "comment": "副歌交互顺手，熟悉后非常好推鸟+",
        "tag": "#顺手交互",
    },
    {
        "jacket": os.path.join(root, "src/jacket-assets/cn/1400.webp"),
        "title": "ヴァンパイア",
        "diff": "EXPERT",
        "accent": (244, 63, 94, 255),
        "level": "12+ · 12.8",
        "target": "SSS+ 288",
        "comment": "物量友好不卡手，带朋友入坑必推",
        "tag": "#快乐热身",
    },
]

cy = 128
cw, ch = 412, 134
for c in cards:
    card_img = Image.new("RGBA", (cw, ch), (20, 28, 39, 255))
    j_raw = Image.open(c["jacket"]).convert("RGBA")
    bg = j_raw.resize((cw, ch), Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(18))
    bg.putalpha(62)
    card_img = Image.alpha_composite(card_img, bg).convert("RGB")

    cd = ImageDraw.Draw(card_img, "RGBA")
    cd.rectangle((0, 0, 6, ch), fill=c["accent"])

    thumb = j_raw.resize((58, 58), Image.Resampling.LANCZOS)
    tmask = Image.new("L", (58, 58), 0)
    ImageDraw.Draw(tmask).rounded_rectangle((0, 0, 57, 57), radius=10, fill=255)
    card_img.paste(thumb, (18, 14), tmask)
    cd = ImageDraw.Draw(card_img, "RGBA")
    cd.rounded_rectangle((18, 14, 75, 71), radius=10, outline=(255, 255, 255, 70), width=1)

    cd.text((88, 14), c["title"], font=f_song, fill=(255, 255, 255, 255))

    bx = 88
    db = cd.textbbox((0, 0), c["diff"], font=f_badge)
    dw = (db[2] - db[0]) + 14
    cd.rounded_rectangle((bx, 46, bx + dw, 68), radius=5, fill=c["accent"])
    cd.text((bx + 7, 50), c["diff"], font=f_badge, fill=(255, 255, 255, 255))
    bx += dw + 7

    lb = cd.textbbox((0, 0), c["level"], font=f_badge)
    lw = (lb[2] - lb[0]) + 14
    cd.rounded_rectangle((bx, 46, bx + lw, 68), radius=5, fill=(255, 255, 255, 34))
    cd.text((bx + 7, 50), c["level"], font=f_badge, fill=(236, 244, 250, 255))
    bx += lw + 7

    tb = cd.textbbox((0, 0), c["target"], font=f_badge)
    tw = (tb[2] - tb[0]) + 14
    cd.rounded_rectangle((bx, 46, bx + tw, 68), radius=5, fill=(245, 158, 11, 52), outline=(253, 230, 138, 90), width=1)
    cd.text((bx + 7, 50), c["target"], font=f_badge, fill=(253, 230, 138, 255))

    cd.rounded_rectangle((18, 84, cw - 14, ch - 12), radius=9, fill=(8, 12, 18, 155), outline=(255, 255, 255, 24), width=1)
    cd.text((28, 94), c["comment"], font=f_comment, fill=(216, 228, 239, 255))

    tagb = cd.textbbox((0, 0), c["tag"], font=f_badge)
    tagw = (tagb[2] - tagb[0]) + 14
    cd.rounded_rectangle((cw - 22 - tagw, 92, cw - 22, 114), radius=11, fill=(20, 184, 166, 52))
    cd.text((cw - 15 - tagw, 96), c["tag"], font=f_badge, fill=(153, 246, 228, 255))

    cmask = Image.new("L", (cw, ch), 0)
    ImageDraw.Draw(cmask).rounded_rectangle((0, 0, cw - 1, ch - 1), radius=14, fill=255)
    img.paste(card_img, (706, cy), cmask)
    draw = ImageDraw.Draw(img, "RGBA")
    draw.rounded_rectangle((706, cy, 706 + cw - 1, cy + ch - 1), radius=14, outline=(255, 255, 255, 38), width=1)
    cy += ch + 14

out_path = os.path.join(root, "public/social/maieat-card.jpg")
img.convert("RGB").save(out_path, "JPEG", quality=92, optimize=True)
print("Saved:", out_path, os.path.getsize(out_path), "bytes")
