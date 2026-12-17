"""Mockups for the new mushaf tab: page, ayah menu, playing state.

Pure images for review, not app code. Same identity as the app: dark navy chrome,
teal accent, gold highlights, Cairo for UI and KFGQPC Hafs for the Quran text.
"""
import json
import math
from PIL import Image, ImageDraw, ImageFont

W, H = 1080, 2400
BG_TOP, BG_BOTTOM = (8, 24, 43), (5, 15, 28)
CARD, PANEL = (13, 32, 51), (10, 29, 50)
ACCENT, GOLD, INK, MUTED = (45, 212, 191), (242, 193, 78), (234, 247, 248), (126, 150, 168)
PAPER, PAPER_INK = (251, 246, 236), (20, 32, 43)
GOLD_INK = (184, 134, 43)

import os
DARK = os.environ.get("MUSHAF_DARK") == "1"
HILITE_FILL, SEL_FILL, SAVED_FILL = (250, 236, 196), (255, 244, 214), (255, 244, 214)
if DARK:
    PAPER = (17, 38, 55)
    PAPER_INK = (245, 250, 252)
    GOLD_INK = GOLD
    HILITE_FILL = (26, 62, 66)
    SEL_FILL = (22, 54, 70)
    SAVED_FILL = (18, 58, 52)
OUT = "/downloads/mushaf-mock-dark" if DARK else "/downloads/mushaf-mock"

F = "/home/sandbox/MoniLife/assets/fonts/"
def font(name, size):
    return ImageFont.truetype(F + name, size)

CAIRO = "Cairo_400Regular.ttf"
CAIRO_B = "Cairo_700Bold.ttf"
CAIRO_SB = "Cairo_600SemiBold.ttf"
HAFS = "KFGQPC_Hafs_V30.ttf"

AR = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")

def num(value):
    """Arabic-Indic digits isolated left-to-right, so a number inside Arabic text never flips."""
    return str(value).translate(AR)

def rtl(draw, xy, text, f, fill, anchor="ra"):
    draw.text(xy, text, font=f, fill=fill, anchor=anchor, direction="rtl", language="ar")

def background():
    img = Image.new("RGB", (W, H), BG_BOTTOM)
    d = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)], fill=tuple(int(BG_TOP[i] + (BG_BOTTOM[i] - BG_TOP[i]) * t) for i in range(3)))
    return img

def chrome(img, subtitle="رجوع للصلاة"):
    d = ImageDraw.Draw(img)
    d.text((40, 44), "4:38", font=font(CAIRO_SB, 26), fill=MUTED)
    rtl(d, (W - 40, 44), "OMNI LIFE", font(CAIRO_B, 30), INK)
    # back row
    d.line([(W - 60, 150), (W - 40, 128)], fill=ACCENT, width=3)
    d.line([(W - 60, 150), (W - 40, 172)], fill=ACCENT, width=3)
    rtl(d, (W - 80, 138), subtitle, font(CAIRO_B, 28), ACCENT)
    d.line([(0, 200), (W, 200)], fill=(20, 45, 68), width=2)

def tab_pill(img, active="المصحف", page_label="صفحة ١ من ٦٠٤", saved_page=False, show_chip=True):
    d = ImageDraw.Draw(img)
    y = 216
    d.rounded_rectangle([W - 300, y, W - 40, y + 70], radius=18, fill=PANEL, outline=ACCENT, width=2)
    rtl(d, (W - 60, y + 20), active, font(CAIRO_B, 28), ACCENT)
    d.rounded_rectangle([40, y, 330, y + 70], radius=18, fill=PANEL)
    rtl(d, (310, y + 22), "صورة الصفحة", font(CAIRO_SB, 22), MUTED)
    if show_chip:
        save_chip(d, 610, y + 4, active=saved_page)
    y2 = y + 88
    d.rounded_rectangle([W // 2 - 160, y2, W // 2 + 160, y2 + 60], radius=16, fill=PANEL)
    rtl(d, (W // 2, y2 + 14), page_label, font(CAIRO_SB, 24), INK, anchor="ma")
    return y2 + 60

def load_page(page_no):
    with open("/home/sandbox/MoniLife/assets/quran/pages.json", encoding="utf-8") as handle:
        pages = json.load(handle)
    refs = pages[str(page_no)]
    cache = {}
    entries = []
    for surah_no, ayah_no in refs:
        if surah_no not in cache:
            with open(f"/home/sandbox/MoniLife/assets/quran/surahs/{surah_no:03d}.json", encoding="utf-8") as handle:
                data = json.load(handle)
            cache[surah_no] = data
        surah = cache[surah_no]
        ayah = next(a for a in surah["ayahs"] if int(a["n"]) == ayah_no)
        entries.append((ayah_no, ayah["t"], surah["name"]))
    return entries

MARKS = dict.fromkeys(
    list(range(0x0610, 0x061B)) + list(range(0x064B, 0x0660)) + [0x0670] + list(range(0x06D6, 0x06EE))
)

def plain(text):
    """Drop Quranic marks so a Cairo label spells the name the way people read it."""
    return "".join(ch for ch in text if ord(ch) not in MARKS)

def compute_layout(d, entries, usable, available):
    stream = []
    for index, (number, text, _surah) in enumerate(entries):
        for word in text.split():
            stream.append({"word": word, "index": index, "number": False})
        stream.append({"word": "", "digits": str(number).translate(AR), "index": index, "number": True})
    orn_f = font(CAIRO_B, 22)
    for size in (46, 44, 42, 40, 38, 36, 34, 32, 30):
        body_f = font(HAFS, size)
        line_h = int(size * 2.3)
        def measure(tok):
            if tok["number"]:
                return 46
            return d.textlength(tok["word"] + " ", font=body_f, direction="rtl", language="ar")
        lines, current, width = [], [], 0.0
        for tok in stream:
            w = measure(tok)
            if current and width + w > usable:
                if tok["number"]:
                    current.append(tok)
                    lines.append(current)
                    current, width = [], 0.0
                    continue
                lines.append(current)
                current, width = [], 0.0
            current.append(tok)
            width += w
        if current:
            lines.append(current)
        if len(lines) * line_h <= available:
            break
    return body_f, line_h, lines, measure, orn_f

def single_line_ayah(d, entries, usable, available, prefer=None):
    _body, _lh, lines, _measure, _orn = compute_layout(d, entries, usable, available)
    seen = {}
    for line_no, line in enumerate(lines):
        for tok in line:
            seen.setdefault(tok["index"], set()).add(line_no)
    singles = [
        index for index, (number, text, _s) in enumerate(entries)
        if len(seen.get(index, ())) == 1 and len(text.split()) >= 3
    ]
    if not singles:
        return min(3, len(entries) - 1)
    if prefer is None:
        return singles[len(singles) // 2]
    return min(singles, key=lambda index: abs(index - prefer))

def rosette(d, cx, cy, digits, radius=18):
    """The gold ayah rosette of a printed mushaf: a ring with petals and the number inside."""
    for step in range(8):
        angle = math.radians(step * 45)
        px = cx + math.cos(angle) * radius
        py = cy + math.sin(angle) * radius
        d.ellipse([px - 2.4, py - 2.4, px + 2.4, py + 2.4], outline=GOLD_INK, width=1)
    d.ellipse([cx - radius + 4, cy - radius + 4, cx + radius - 4, cy + radius - 4], outline=GOLD_INK, width=2)
    rtl(d, (cx, cy - 10), digits, font(CAIRO_B, 15), GOLD_INK, anchor="ma")

def bookmark(d, x, y, size=20, colour=GOLD_INK, filled=False):
    """Ribbon bookmark: top-left origin."""
    points = [(x, y), (x + size, y), (x + size, y + size * 1.4), (x + size / 2, y + size), (x, y + size * 1.4)]
    if filled:
        d.polygon(points, fill=colour)
    else:
        d.line(points + [points[0]], fill=colour, width=2)

def save_chip(d, right_x, y, label="احفظ الصفحة", active=False):
    width = 250
    left = right_x - width
    d.rounded_rectangle([left, y, right_x, y + 62], radius=16, fill=PANEL, outline=GOLD if active else (32, 58, 82), width=2)
    bookmark(d, right_x - 44, y + 18, 18, GOLD, filled=active)
    rtl(d, (right_x - 56, y + 16), label, font(CAIRO_SB, 22), GOLD if active else MUTED)

def paper_page(img, entries, page_no, top=330, selected=None, highlight=None, page_bottom=None, saved=False):
    d = ImageDraw.Draw(img)
    left, right = 40, W - 40
    band_y = top + 22
    margin = 46
    usable = (right - margin) - (left + margin)
    bottom = page_bottom if page_bottom else H - 400
    text_top = band_y + 92
    text_bottom = bottom - 76
    available = text_bottom - text_top
    body_f, line_h, lines, measure, orn_f = compute_layout(d, entries, usable, available)

    surah_name = entries[0][2]
    d.rounded_rectangle([left, top, right, bottom], radius=10, fill=PAPER, outline=GOLD_INK, width=4)
    d.rounded_rectangle([left + 110, band_y, right - 110, band_y + 66], radius=8, outline=GOLD_INK, width=2)
    rtl(d, ((left + right) // 2, band_y + 10), surah_name, font(HAFS, 36), PAPER_INK, anchor="ma")

    count = len(lines)
    lead = line_h
    if count > 1:
        lead = min(line_h * 1.5, (available - line_h) / (count - 1))
    y = text_top + max(0, (available - (lead * (count - 1) + line_h)) / 2)

    for line_index, tokens in enumerate(lines):
        natural = sum(measure(tok) for tok in tokens)
        extra = 0.0
        if line_index < count - 1 and len(tokens) > 1:
            extra = max(0.0, (usable - natural) / (len(tokens) - 1))
        x = right - margin
        placed = []
        for tok in tokens:
            w = measure(tok)
            placed.append((tok, x, x - w))
            x -= w + extra
        for target, fill, outline in ((highlight, HILITE_FILL, None), (selected, SEL_FILL, GOLD_INK)):
            if target is None:
                continue
            run = [item for item in placed if item[0]["index"] == target]
            if not run:
                continue
            box = [min(i[2] for i in run) - 8, y - 8, max(i[1] for i in run) + 6, y + line_h - 22]
            d.rounded_rectangle(box, radius=9, fill=fill, outline=outline, width=2 if outline else 0)
        for tok, start_x, end_x in placed:
            if tok["number"]:
                cx = (start_x + end_x) / 2
                cy = y + line_h / 2 - 4
                rosette(d, cx, cy, tok["digits"])
            else:
                rtl(d, (start_x, y), tok["word"], body_f, PAPER_INK)
        y += lead

    if saved:
        chip_w, chip_h = 150, 44
        chip_y = bottom - 108
        d.rounded_rectangle([left + 18, chip_y, left + 18 + chip_w, chip_y + chip_h], radius=12, fill=SAVED_FILL, outline=GOLD_INK, width=2)
        bookmark(d, left + 32, chip_y + 10, 14, GOLD_INK, filled=True)
        rtl(d, (left + 18 + chip_w - 22, chip_y + 8), "محفوظة", font(CAIRO_B, 20), GOLD_INK)

    cx = (left + right) // 2
    d.ellipse([cx - 34, bottom - 74, cx + 34, bottom - 12], outline=GOLD_INK, width=2)
    rtl(d, (cx, bottom - 60), num(page_no), font(CAIRO_B, 24), GOLD_INK, anchor="ma")

def bottom_bar(img, label="اسحب زي المصحف", playing=False):
    d = ImageDraw.Draw(img)
    y = H - 300
    d.line([(0, y - 10), (W, y - 10)], fill=(20, 45, 68), width=2)
    rtl(d, (W - 60, y + 18), "التالية", font(CAIRO_B, 26), ACCENT)
    d.line([(60, y + 34), (80, y + 14)], fill=MUTED, width=3)
    d.line([(60, y + 34), (80, y + 54)], fill=MUTED, width=3)
    rtl(d, (110, y + 18), "السابقة", font(CAIRO_B, 26), MUTED)
    rtl(d, (W // 2, y + 20), label, font(CAIRO, 26), MUTED, anchor="ma")
    if playing:
        d.ellipse([W // 2 - 44, y + 66, W // 2 + 44, y + 154], fill=ACCENT)
        d.rectangle([W // 2 - 13, y + 94, W // 2 - 3, y + 126], fill=(4, 33, 29))
        d.rectangle([W // 2 + 3, y + 94, W // 2 + 13, y + 126], fill=(4, 33, 29))

def tabbar(img, active="العبادة"):
    d = ImageDraw.Draw(img)
    y = H - 130
    d.rectangle([0, y, W, H], fill=(6, 20, 36))
    labels = ["المهام", "العادات", "اليوم", "المال", "العبادة", "مجتمع", "إعدادات"]
    step = W // len(labels)
    for i, label in enumerate(labels):
        cx = W - step * i - step // 2
        colour = ACCENT if label == active else MUTED
        d.ellipse([cx - 7, y + 30, cx + 7, y + 44], fill=colour)
        rtl(d, (cx, y + 58), label, font(CAIRO_SB, 22), colour, anchor="ma")

PAGE = 533
entries = load_page(PAGE)
page_no = str(PAGE)
label = f"صفحة {num(page_no)} من {num(604)}"
surah_title = plain(entries[0][2])
usable_estimate = (W - 40 - 46) - (40 + 46)
PAGE_TOP = 388
def page_available(page_bottom):
    return (page_bottom - 76) - (PAGE_TOP + 22 + 92)

# --- 1. page
img = background()
chrome(img)
page_top = tab_pill(img, page_label=label, saved_page=True) + 24
paper_page(img, entries, page_no, top=page_top, saved=True)
bottom_bar(img)
tabbar(img)
img.save(f"{OUT}-1-page.png")

# --- 2. ayah selected + menu (an ayah that sits on one line, so the sheet text stays short)
probe = ImageDraw.Draw(Image.new("RGB", (W, H)))
sheet_top = H - 660
selected_index = single_line_ayah(probe, entries, usable_estimate, page_available(sheet_top - 30), prefer=len(entries) // 2)
img = background()
chrome(img)
page_top = tab_pill(img, page_label=label) + 24
paper_page(img, entries, page_no, top=page_top, selected=selected_index, page_bottom=sheet_top - 30)
d = ImageDraw.Draw(img)
d.rounded_rectangle([0, sheet_top, W, H - 130], radius=34, fill=PANEL)
d.rectangle([0, sheet_top, W, sheet_top + 34], fill=PANEL)
d.rounded_rectangle([W // 2 - 40, sheet_top + 18, W // 2 + 40, sheet_top + 26], radius=6, fill=(60, 90, 110))
rtl(d, (W - 50, sheet_top + 56), f"{surah_title} · آية {str(entries[selected_index][0]).translate(AR)}", font(CAIRO_B, 28), GOLD)

ayah_text = entries[selected_index][1]
ayah_font = font(HAFS, 36)
limit = (W - 100)
while d.textlength(ayah_text, font=ayah_font, direction="rtl", language="ar") > limit and len(ayah_text) > 20:
    ayah_text = ayah_text[:-2]
if ayah_text != entries[selected_index][1]:
    ayah_text = ayah_text.rstrip() + "…"
rtl(d, (W - 50, sheet_top + 112), ayah_text, ayah_font, INK, anchor="ra")

actions = ["علّم الآية", "تفسير الآية", "اسمع الآية"]
bw, gap = 300, 30
x = W - 50
for action in actions:
    box_left = x - bw
    d.rounded_rectangle([box_left, sheet_top + 300, x, sheet_top + 420], radius=22, outline=GOLD, width=2)
    rtl(d, ((box_left + x) // 2, sheet_top + 340), action, font(CAIRO_B, 26), INK, anchor="ma")
    x = box_left - gap
tabbar(img)
img.save(f"{OUT}-2-menu.png")

# --- 3. playing, exactly one ayah lit
play_index = single_line_ayah(probe, entries, usable_estimate, page_available(H - 400), prefer=len(entries) // 2)
if play_index == selected_index:
    play_index = single_line_ayah(probe, entries, usable_estimate, page_available(H - 400), prefer=len(entries) // 2 + 3)
img = background()
chrome(img)
page_top = tab_pill(img, page_label=label, saved_page=True, show_chip=False) + 24
paper_page(img, entries, page_no, top=page_top, highlight=play_index, saved=True)
bottom_bar(img, label=f"بتتلا: {surah_title} · العفاسي", playing=True)
tabbar(img)
img.save(f"{OUT}-3-playing.png")
# --- 4. المحفوظات: the saved page sits beside the saved ayahs
img = background()
chrome(img)
d = ImageDraw.Draw(img)
y = 232
d.rounded_rectangle([40, y, W - 40, y + 74], radius=18, fill=PANEL, outline=ACCENT, width=2)
rtl(d, (W - 66, y + 20), "المحفوظات", font(CAIRO_B, 28), ACCENT)
rtl(d, (70, y + 26), f"{num(3)} صفحات · {num(4)} آيات", font(CAIRO_SB, 21), MUTED, anchor="la")
y += 116

rtl(d, (W - 40, y), "الصفحات المحفوظة", font(CAIRO_B, 24), GOLD)
y += 56
saved_pages = []
for saved_no in (533, 1, 604):
    page_entries = load_page(saved_no)
    surah_names = []
    for entry in page_entries:
        name = plain(entry[2])
        if name not in surah_names:
            surah_names.append(name)
    if len(surah_names) == 1:
        detail = f"الآيات {num(page_entries[0][0])}–{num(page_entries[-1][0])}"
    else:
        detail = f"{num(len(surah_names))} سور · {num(len(page_entries))} آية"
    saved_pages.append((saved_no, " · ".join(surah_names), detail))

for page_entry in saved_pages:
    d.rounded_rectangle([40, y, W - 40, y + 172], radius=20, fill=CARD, outline=(38, 70, 96), width=1)
    bookmark(d, 96, y + 18, 24, GOLD, filled=True)
    badge_right = W - 130
    badge_left = badge_right - 128
    d.rounded_rectangle([badge_left, y + 16, badge_right, y + 76], radius=14, fill=(30, 52, 74), outline=GOLD, width=2)
    rtl(d, ((badge_left + badge_right) // 2, y + 24), num(page_entry[0]), font(CAIRO_B, 32), GOLD, anchor="ma")
    rtl(d, (badge_left - 18, y + 34), "صفحة", font(CAIRO_SB, 22), MUTED)
    rtl(d, (W - 82, y + 96), page_entry[1], font(CAIRO_SB, 22), INK)
    rtl(d, (W - 82, y + 132), page_entry[2], font(CAIRO, 20), MUTED)
    d.rounded_rectangle([70, y + 60, 200, y + 120], radius=14, fill=PANEL, outline=ACCENT, width=2)
    rtl(d, (135, y + 76), "افتح", font(CAIRO_B, 22), ACCENT, anchor="ma")
    y += 184

y += 16
rtl(d, (W - 40, y), "الآيات المحفوظة", font(CAIRO_B, 24), GOLD)
y += 56
for offset in (0, 1, 2, 3):
    index = (len(entries) // 2) + offset * 4
    number, text, _s = entries[index]
    d.rounded_rectangle([40, y, W - 40, y + 168], radius=20, fill=CARD, outline=(38, 70, 96), width=1)
    bookmark(d, W - 96, y + 26, 24, GOLD, filled=True)
    rtl(d, (W - 140, y + 20), f"{surah_title} · آية {num(number)}", font(CAIRO_B, 24), INK)
    rtl(d, (W - 140, y + 66), text[:40] + ("…" if len(text) > 40 else ""), font(HAFS, 32), INK)
    rtl(d, (W - 140, y + 118), "اسمع · تفسير", font(CAIRO_SB, 20), ACCENT)
    y += 178

y += 12
d.rounded_rectangle([40, y, W - 40, y + 150], radius=20, fill=PANEL, outline=(38, 70, 96), width=1)
bookmark(d, W - 92, y + 30, 24, ACCENT)
rtl(d, (W - 130, y + 26), "إزاي تحفظ", font(CAIRO_B, 23), INK)
rtl(d, (W - 130, y + 70), "اضغط مطوّل على أي آية أو على الصفحة،", font(CAIRO, 21), MUTED)
rtl(d, (W - 130, y + 104), "وكل المحفوظ بيظهر هنا وبيشتغل أوفلاين.", font(CAIRO, 21), MUTED)

y += 150 + 18
available = (H - 130 - 20) - y
if available >= 170:
    card_h = available
    d.rounded_rectangle([40, y, W - 40, y + card_h], radius=20, fill=CARD, outline=ACCENT, width=2)
    rtl(d, (W - 90, y + 26), "متابعة القراءة", font(CAIRO_B, 24), GOLD)
    rtl(d, (W - 90, y + int(card_h * 0.26)), f"{surah_title} · الآية {num(67)}", font(CAIRO_SB, 22), INK)
    bar_y = y + int(card_h * 0.40)
    d.rounded_rectangle([90, bar_y, W - 90, bar_y + 12], radius=6, fill=(26, 50, 72))
    fill_w = int((W - 180) * 0.86)
    d.rounded_rectangle([W - 90 - fill_w, bar_y, W - 90, bar_y + 12], radius=6, fill=ACCENT)
    rtl(d, (W - 90, bar_y + 26), f"{num(67)} من {num(78)} آية", font(CAIRO, 20), MUTED)
    info_y = y + int(card_h * 0.60)
    rtl(d, (W - 90, info_y), "آخر فتح: امبارح ١١:٤٠ م", font(CAIRO, 20), MUTED)
    rtl(d, (W - 90, info_y + 36), "قراءة النهاردة: ١٨ دقيقة", font(CAIRO, 20), MUTED)
    btn_top = y + card_h - 76
    d.rounded_rectangle([90, btn_top, 340, btn_top + 56], radius=16, fill=ACCENT)
    rtl(d, (215, btn_top + 14), "كمّل القراءة", font(CAIRO_B, 21), (4, 33, 29), anchor="ma")
tabbar(img)
img.save(f"{OUT}-4-saved.png")

print("mockups written")
