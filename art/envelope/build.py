"""Dựng các lớp phong bì và mặt bàn lụa của màn mở thiệp.

Ảnh gốc do ImageGen của ChatGPT (Codex, gpt-6.3-astra) tạo theo art/envelope/prompts.md, nằm ở assets/generated/_raw/envelope/ (không đưa vào Git).
Chạy từ thư mục gốc:  python art/envelope/build.py [tên ...]      (cần numpy, pillow, scipy)
Bóng nắp và bóng lá vẽ bằng vector:  node art/envelope/render.cjs
Kết quả nằm trong assets/generated/ và được khai báo trong package-pages.cjs.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

sys.path.insert(0, 'art')
from cutout import lift

RAW = Path('assets/generated/_raw/envelope')
OUT = Path('assets/generated')
WIDE, HIGH, FLAP = 1000, 645, 430   # khung phong bì và nắp thư, trùng tỉ lệ trong css/envelope.css


def load(name):
    return np.asarray(Image.open(RAW / f'{name}.png').convert('RGB')).astype(np.float32)


def cut(name):
    return lift(RAW / f'{name}.png')


def box(image, level=24):
    return image.getchannel('A').point(lambda a: 255 if a > level else 0).getbbox()


def trim(image, pad=0):
    left, top, right, bottom = box(image)
    return image.crop((left - pad, top - pad, right + pad, bottom + pad))


def fit(image, width):
    return image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)


def save(image, name, quality=82, alpha=88):
    path = OUT / f'{name}.webp'
    image.save(path, 'WEBP', quality=quality, method=6, alpha_quality=alpha)
    print(f'{path} {image.size} {path.stat().st_size // 1024} KB')


def tone(image, target):
    """Đưa giấy của các lớp về cùng một sắc xanh: nhân từng kênh theo màu trung vị của mặt giấy."""
    pixels = np.asarray(image).astype(np.float32)
    inside = pixels[..., 3] > 250
    middle = np.median(pixels[inside][:, :3], axis=0)
    pixels[..., :3] = np.clip(pixels[..., :3] * (np.array(target, np.float32) / middle), 0, 255)
    return Image.fromarray(pixels.round().astype(np.uint8), 'RGBA')


# ---------- Dập nổi và ép nhũ ----------
PAPER = (162, 184, 207)                      # xanh khói của giấy phong bì
SUNS = {'': (-.62, -.70, .62), '-kia': (.66, -.42, .62)}   # nắng từ góc trái và từ góc phải; js/invitation-motion.js hòa hai bản theo góc nhìn


def slope(height, strength):
    """Pháp tuyến của mặt giấy từ độ cao."""
    dy, dx = np.gradient(height)
    n = np.dstack([-dx * strength, -dy * strength, np.ones_like(dx)])
    return n / np.linalg.norm(n, axis=2, keepdims=True)


def shine(normal, light):
    """Giấy cotton: chỉ có sáng tối theo độ nghiêng, cộng một thoáng ánh ngọc ở sườn đón nắng."""
    toward = np.array(light) / np.linalg.norm(light)
    flat = toward[2]
    lit = np.clip(normal @ toward, 0, None) / flat
    middle = toward + (0, 0, 1)
    gloss = np.clip(normal @ (middle / np.linalg.norm(middle)), 0, 1)
    return lit, np.clip(gloss ** 60 - (middle[2] / np.linalg.norm(middle)) ** 60, 0, 1)


def metal(normal, light, rng):
    """Nhũ vàng sâm panh: phản chiếu một căn phòng có cửa sổ sáng, nên mỗi sườn nét bắt sáng một kiểu."""
    toward = np.array(light) / np.linalg.norm(light)
    grain = ndimage.gaussian_filter(rng.normal(0, 1, normal.shape[:2]), 1.1) * .16
    broad = ndimage.gaussian_filter(rng.normal(0, 1, normal.shape[:2]), 60)
    broad *= .30 / broad.std()
    x, y = 2 * normal[..., 0] + grain + broad, 2 * normal[..., 1] + grain
    window = np.exp(-(((x - toward[0] * .9) / .55) ** 2 + ((y - toward[1] * .9) / .6) ** 2))
    glow = np.clip(.40 + .30 * (x * toward[0] + y * toward[1]) + .30 * broad + window * .85, 0, 1.15)[..., None]
    dark, mid, high = np.array([150, 104, 46.]), np.array([224, 181, 104.]), np.array([255, 243, 206.])
    return np.where(glow < .5, dark + (mid - dark) * glow * 2, mid + (high - mid) * np.clip(glow * 2 - 1, 0, 1))


def grain(size):
    """Thớ giấy cotton thật, lấy ở khoảng trống giữa nắp thư gốc rồi lát gương cho kín."""
    patch = np.asarray(trim(cut('flap-front'))).astype(np.float32)[90:330, 560:980, :3].mean(2)
    patch -= ndimage.gaussian_filter(patch, 14)
    patch = np.block([[patch, patch[:, ::-1]], [patch[::-1], patch[::-1, ::-1]]])
    return np.tile(patch, (size[0] // patch.shape[0] + 1, size[1] // patch.shape[1] + 1))[:size[0], :size[1]]


def beads(deep, at, step, radius):
    """Hàng hạt ngọc chạy đều quanh mép, cách mép một quãng at."""
    import cv2
    path = max(cv2.findContours((deep > at).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[:, 0].astype(np.float32)
    path = ndimage.gaussian_filter1d(path, 6, axis=0, mode='wrap')
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0, append=path[:1]), axis=1))]
    count = round(along[-1] / step)
    closed = np.vstack([path, path[:1]])
    marks = np.arange(count) * along[-1] / count
    spots = np.stack([np.interp(marks, along, closed[:, i]) for i in (0, 1)], 1)
    drawn = np.zeros(deep.shape, np.float32)
    reach = int(radius + 3)
    for x, y in spots:
        cx, cy = int(round(x)), int(round(y))
        yy, xx = np.mgrid[max(0, cy - reach):min(deep.shape[0], cy + reach + 1), max(0, cx - reach):min(deep.shape[1], cx + reach + 1)]
        ball = np.sqrt(np.clip(radius ** 2 - (xx - x) ** 2 - (yy - y) ** 2, 0, None))
        area = drawn[yy.min():yy.max() + 1, xx.min():xx.max() + 1]
        np.maximum(area, ball, out=area)
    return drawn


def motif(size, zoom, shift):
    """Hoa hồng, phi yến và dây leo của tấm lót, thu lại và đặt cân giữa nắp. Trả về độ sẫm của hoa lá, nét dây vàng và chi tiết khắc."""
    sheet = Image.fromarray(load('liner').astype(np.uint8))
    sheet = np.asarray(sheet.resize((round(sheet.width * zoom), round(sheet.height * zoom)), Image.LANCZOS)).astype(np.float32)
    sheet = np.pad(sheet, ((0, 0), (400, 400), (0, 0)), 'symmetric')
    left, top = (sheet.shape[1] - size[1]) // 2, shift
    sheet = sheet[top:top + size[0], left:left + size[1]]
    light = sheet @ (.3, .59, .11)
    ground = ndimage.percentile_filter(light[::4, ::4], 88, 31)
    ground = np.asarray(Image.fromarray(ndimage.gaussian_filter(ground, 6)).resize((size[1], size[0]), Image.BICUBIC))
    warm = sheet[..., 0] - sheet[..., 2]
    calm = np.median(warm)
    ink = np.clip((ground - light) / 60, 0, 1)
    bloom = np.clip((calm - 10 - warm) / 26, 0, 1)
    vine = np.clip((warm - calm - 14) / 26, 0, 1) * np.clip(ink * 5, 0, 1)
    return bloom, vine, light - ndimage.gaussian_filter(light, 7)


FINE = 1600   # dựng ở cỡ này rồi mới thu về cỡ xuất
WIDE_OUT, HIGH_OUT, FLAP_OUT = 1200, 774, 516


def flap_front(sun=''):
    tall = round(FINE * FLAP / WIDE)
    shape = trim(cut('flap-front')).resize((FINE, tall), Image.LANCZOS)
    alpha = np.asarray(shape)[..., 3].astype(np.float32) / 255
    # Mép gập trên cùng là nếp giấy liền với thân thư, nhưng chỉ vàng vẫn chạy đủ một vòng.
    deep = ndimage.distance_transform_edt(np.pad(alpha > .5, 4))[4:-4, 4:-4].astype(np.float32)
    rng = np.random.default_rng(3)
    line = lambda at, thick: np.clip(thick / 2 + .8 - np.abs(deep - at), 0, 1)
    band = np.maximum(line(17, 4.6), line(37, 2))
    pearls = beads(deep, 27, 13.5, 3.7)
    bloom, vine, detail = motif((tall, FINE), .86, 92)
    # Hoa lá lùi dần khi tới sát viền và khi xuống tới chóp nắp, nơi có nơ và dấu sáp.
    room = np.clip((deep - 48) / 16, 0, 1)
    y = np.arange(tall)[:, None] / tall
    room = room * np.clip((.86 - y) / .16, 0, 1)
    bloom, vine = bloom * room, vine * room
    petals = ndimage.gaussian_filter(bloom, 1.6) * 2.2 + ndimage.gaussian_filter(bloom, 5) * 4.6 + bloom * np.clip(detail, -40, 40) * .055
    height = petals + ndimage.gaussian_filter(vine, 1.0) * 2.6 + np.minimum(deep, 7) * .42
    paper_n = slope(ndimage.gaussian_filter(height, .7) + grain((tall, FINE)) * .016, .55)
    lit, gloss = shine(paper_n, SUNS[sun])
    # Chân nét dập lõm hơn mặt giấy nên hứng ít sáng.
    pit = np.clip(ndimage.gaussian_filter(petals, 9) - petals, 0, 3) / 3
    color = np.array(PAPER, np.float32) * (.36 + .64 * lit)[..., None] * (1 - .30 * pit)[..., None]
    color += (bloom * 13)[..., None] * (1, 1, .9) + (gloss * (.35 + bloom) * 105)[..., None]
    # Dây leo và viền ép nhũ; cánh hoa chỉ điểm nhũ ở gờ cao nhất.
    foil_h = ndimage.gaussian_filter(np.maximum(band, vine), 1.1) * 3.4 + pearls * 1.0
    foil_n = slope(foil_h, .62)
    crest = bloom * np.clip((detail - 7) / 20, 0, 1) * .5
    foil = np.clip(np.maximum.reduce([band, np.clip(vine * 1.7, 0, 1), np.clip(pearls * 1.3, 0, 1), crest]), 0, 1)
    halo = np.clip(ndimage.gaussian_filter(foil, 2.2) * 1.3 - foil, 0, 1)[..., None]
    color = color * (1 - .26 * halo)
    color = color * (1 - foil[..., None]) + metal(foil_n, SUNS[sun], rng) * foil[..., None]
    # Bề dày của tờ giấy ở mép nắp.
    rim = np.clip(1 - deep / 3.2, 0, 1)[..., None]
    color = color * (1 - rim * .5) + np.array([222, 234, 245.]) * rim * .5
    made = Image.fromarray(np.dstack([np.clip(color, 0, 255), alpha * 255]).round().astype(np.uint8), 'RGBA').resize((WIDE_OUT, FLAP_OUT), Image.LANCZOS)
    mask = Image.fromarray((foil * alpha * 255).round().astype(np.uint8)).resize((WIDE_OUT, FLAP_OUT), Image.LANCZOS)
    return made, mask


def pocket_front():
    """Thân thư giữ nguyên nếp gấp và bóng đổ của tấm ảnh thật, chỉ đổi sắc giấy và ép lại nhũ cho đậm ánh kim."""
    base = trim(cut('pocket-front')).resize((FINE, round(FINE * HIGH / WIDE)), Image.LANCZOS)
    foil = np.clip(gold(base) * 1.5, 0, 1)
    foil[:, :5] = foil[:, -5:] = foil[:5] = foil[-5:] = 0
    paper_only = tone(base, tuple(c * .955 for c in PAPER))
    pixels = np.asarray(paper_only).astype(np.float32)
    light = np.asarray(base).astype(np.float32)[..., :3] @ (.3, .59, .11)
    normal = slope(ndimage.gaussian_filter(foil, 1.4) * 4 + (light - ndimage.gaussian_filter(light, 5)) * .02, .6)
    shade = np.clip(ndimage.gaussian_filter(light, 20) / np.median(light), .7, 1.1)[..., None]
    # Tăng tương phản của bóng gấp để hai cánh giấy nổi khỏi nhau.
    calm = np.median(pixels[pixels[..., 3] > 250][:, :3], axis=0)
    pixels[..., :3] = calm + (pixels[..., :3] - calm) * 1.28
    pixels[..., :3] = pixels[..., :3] * (1 - foil[..., None]) + metal(normal, SUNS[''], np.random.default_rng(5)) * shade * foil[..., None]
    size = (WIDE_OUT, HIGH_OUT)
    made = Image.fromarray(np.clip(pixels, 0, 255).round().astype(np.uint8), 'RGBA').resize(size, Image.LANCZOS)
    return made, Image.fromarray((foil * 255).round().astype(np.uint8)).resize(size, Image.LANCZOS)


def gold(image):
    """Phần nét nhũ của ảnh gốc: chỗ ngả vàng hẳn so với giấy xanh."""
    pixels = np.asarray(image).astype(np.float32)
    warm = pixels[..., 0] - pixels[..., 2]
    return np.clip((warm + 14) / 34, 0, 1) * (pixels[..., 3] / 255)


def paper():
    flap, foil = flap_front()
    pocket, below = pocket_front()
    save(flap, 'envelope-flap', 86)
    save(flap_front('-kia')[0], 'envelope-flap-kia', 84)
    save(pocket, 'envelope-pocket', 84)
    # Mặt nạ nhũ của phong bì đang đóng: nắp che phần trên của thân thư.
    mask = np.asarray(below).astype(np.float32) / 255
    cover = np.asarray(flap)[..., 3] / 255
    mask[:FLAP_OUT] = mask[:FLAP_OUT] * (1 - cover) + np.asarray(foil).astype(np.float32) / 255
    white = np.full((HIGH_OUT, WIDE_OUT, 4), 255, np.uint8)
    white[..., 3] = (np.clip(mask, 0, 1) * 255).round()
    save(Image.fromarray(white, 'RGBA'), 'envelope-foilmask', 30, 66)


def lining():
    """Lòng thư và mặt trong của nắp: cùng một tấm lót in hoa, viền giấy và chỉ vàng quanh nắp."""
    sheet = Image.fromarray(load('liner').astype(np.uint8))
    size = fit(sheet, WIDE)
    inside = np.asarray(size.crop((0, 0, WIDE, HIGH))).astype(np.float32)
    # Sâu trong lòng thư thì tối hơn, mép trên hắt bóng của nếp gấp.
    y, x = np.mgrid[0:HIGH, 0:WIDE]
    side = np.minimum(x, WIDE - 1 - x) / 90
    shade = 1 - .26 * np.exp(-y / 46) - .2 * np.exp(-side * 2.2) - .2 * np.clip(y / HIGH, 0, 1)
    inside *= (np.clip(shade, .4, 1)[..., None] * np.array([.97, .985, 1.0]))
    mask = Image.new('L', (WIDE * 2, HIGH * 2), 0)
    ImageDraw.Draw(mask).rounded_rectangle((4, 4, WIDE * 2 - 5, HIGH * 2 - 5), 30, fill=255)
    # Phần nằm khuất sau thân thư chỉ cần một màu phẳng, tệp nhẹ đi nhiều.
    hidden = np.asarray(pocket_front()[0].resize((WIDE, HIGH), Image.LANCZOS))[..., 3] > 250
    hidden = ndimage.binary_erosion(hidden, iterations=6)
    inside[hidden] = (226, 226, 226)
    back = Image.fromarray(np.clip(inside, 0, 255).astype(np.uint8)).convert('RGBA')
    back.putalpha(mask.resize((WIDE, HIGH), Image.LANCZOS))
    save(back, 'envelope-back', 70)

    # Mặt trong nắp: hình bóng của nắp lật dọc, để khi mở lên thì đúng chiều.
    front = tone(trim(cut('flap-front')).resize((WIDE, FLAP), Image.LANCZOS), PAPER).transpose(Image.FLIP_TOP_BOTTOM)
    alpha = np.asarray(front)[..., 3].astype(np.float32) / 255
    # Mép gập (hàng dưới) không có viền giấy, nên coi như giấy còn kéo dài xuống dưới.
    grown = np.vstack([alpha > .5, np.repeat((alpha > .5)[-1:], 60, axis=0)])
    grown = np.hstack([np.zeros((grown.shape[0], 4), bool), grown, np.zeros((grown.shape[0], 4), bool)])
    deep = ndimage.distance_transform_edt(grown)[:FLAP, 4:-4]
    pattern = np.asarray(size.crop((0, 200, WIDE, 200 + FLAP))).astype(np.float32)
    fibre = np.asarray(tone(front, (204, 219, 234))).astype(np.float32)[..., :3]
    fibre = np.full_like(pattern, (203, 218, 233)) * .75 + ndimage.gaussian_filter(fibre, (3, 3, 0)) * .25
    lay = np.clip(deep - 17, 0, 1)[..., None]
    color = fibre * (1 - lay) + pattern * lay
    foil = np.clip(1.9 - np.abs(deep - 17.5), 0, 1)[..., None]
    wave = .5 + .5 * np.sin(np.arange(WIDE) / 71.)[None, :, None]
    color = color * (1 - foil) + (np.array([190, 158, 108.]) * (1 - wave) + np.array([246, 232, 202.]) * wave) * foil
    # Bóng rất nhẹ ở chân nắp, nơi giấy gập vào thân thư.
    color *= (1 - .2 * np.exp(-(FLAP - 1 - np.arange(FLAP)) / 26))[:, None, None]
    save(Image.fromarray(np.dstack([np.clip(color, 0, 255), alpha * 255]).round().astype(np.uint8), 'RGBA'), 'envelope-flapback', 78)


def serif(size, weight=600):
    """Cormorant Garamond đúng như tên hai bạn trên thiệp."""
    font = ImageFont.truetype('invitation/fonts/cormorant-garamond-latin-wght-normal.woff2', size)
    font.set_variation_by_axes([weight])
    return font


def seal():
    """Con dấu: khắc "Q & M" nổi lên giữa vòng nguyệt quế, đỉnh nét chữ quét nhũ như vành hoa."""
    wax = trim(cut('seal'))
    canvas = wax.resize((800, 800), Image.LANCZOS)
    text = Image.new('L', (800, 800), 0)
    pen = ImageDraw.Draw(text)
    big, small = serif(198, 700), serif(108, 600)
    parts = [('Q', big), ('&', small), ('M', big)]
    widths = [pen.textlength(t, f) for t, f in parts]
    gap = 4
    x = CENTER[0] - (sum(widths) + 2 * gap) / 2
    for (letter, font), width in zip(parts, widths):
        pen.text((x, CENTER[1] + (57 if font is big else 35)), letter, 255, font, anchor='ls')
        x += width + gap
    ink = np.asarray(text).astype(np.float32) / 255
    # Nét chữ phồng tròn: chiếu sáng từ phía trên bên trái giống phần còn lại của ảnh.
    height = ndimage.gaussian_filter(ink, 2.6) * 1.0 + ndimage.gaussian_filter(ink, 6) * .8
    dy, dx = np.gradient(height)
    light = np.clip((-dx * .62 - dy * .8) * 9, -1, 1)
    pixels = np.asarray(canvas).astype(np.float32)
    color = pixels[..., :3]
    body = np.clip(ndimage.gaussian_filter(ink, 1.1), 0, 1)[..., None]
    foil = np.array([232, 205, 162.])
    color = color * (1 - body * .62) + foil * body * .62
    lit, dark = np.clip(light, 0, 1)[..., None], np.clip(-light, 0, 1)[..., None]
    color = color + (np.array([255, 246, 228.]) - color) * lit * .85
    color = color * (1 - dark * np.array([.46, .58, .54]))
    pixels[..., :3] = np.clip(color, 0, 255)
    image = Image.fromarray(pixels.round().astype(np.uint8), 'RGBA')
    save(gild(image, '', ink).resize((480, 480), Image.LANCZOS), 'wax-seal', 88)
    save(gild(image, '-kia', ink).resize((480, 480), Image.LANCZOS), 'wax-seal-kia', 86)

    back = trim(cut('seal-back')).resize((800, 800), Image.LANCZOS)
    save(gild(back).resize((260, 260), Image.LANCZOS), 'envelope-sealback', 78)


CENTER = (400, 402)


def gild(image, sun='', ink=None):
    """Sáp hồng rượu, vòng nguyệt quế và chữ lồng thếp nhũ. sun chọn góc nắng, như với nắp thư."""
    pixels = np.asarray(image).astype(np.float32)
    light = pixels[..., :3] @ (.3, .59, .11)
    y, x = np.mgrid[0:800, 0:800]
    far = np.hypot(x - CENTER[0], y - CENTER[1])
    ring = np.clip((far - 218) / 6, 0, 1) * np.clip((282 - far) / 6, 0, 1)
    raised = np.clip((light - ndimage.gaussian_filter(light, 16)) / 20, 0, 1) * ring * (ink is not None)
    letters = np.zeros_like(light) if ink is None else np.clip(ink * 1.1, 0, 1)
    hoops = np.clip(np.maximum(2.1 - np.abs(far - 212), 1.5 - np.abs(far - 289)), 0, 1) * (ink is not None)
    foil = np.clip(ndimage.gaussian_filter(np.maximum.reduce([raised, letters, hoops * .9]), .8) * 1.15, 0, 1)
    height = ndimage.gaussian_filter(light, 1.6) * .09 + ndimage.gaussian_filter(foil, 1.6) * 2.4
    wax = np.array([139, 70, 84.]) * (light / 118)[..., None] ** 1.12
    wax += np.clip(light - 150, 0, None)[..., None] * np.array([1.0, .95, .9])
    broad = slope(ndimage.gaussian_filter(light, 9) * .5, .5)
    lit, gloss = shine(broad, SUNS[sun])
    wax = wax * (.62 + .38 * np.clip(lit, .3, 1.6))[..., None] + gloss[..., None] * np.array([120, 96, 96.])
    halo = np.clip(ndimage.gaussian_filter(foil, 3) - foil, 0, 1)[..., None]
    wax *= 1 - .34 * halo
    color = wax * (1 - foil[..., None]) + metal(slope(height, .9), SUNS[sun], np.random.default_rng(8)) * foil[..., None]
    return Image.fromarray(np.dstack([np.clip(color, 0, 255), pixels[..., 3]]).round().astype(np.uint8), 'RGBA')


def satin(image, base=0):
    """Nhuộm lại lụa satin hồng thành lụa ngà ánh sâm panh: giữ nguyên nếp và độ bóng, chỉ đổi thang màu. base nâng chỗ tối nhất lên cho mảnh lụa phẳng."""
    pixels = np.asarray(image).astype(np.float32)
    light = pixels[..., :3] @ (.3, .59, .11)
    inside = pixels[..., 3] > 200
    low, high = np.percentile(light[inside], [1, 99.4])
    t = base + (1 - base) * np.clip((light - low) / (high - low), 0, 1)
    stops = [0, .22, .5, .78, 1]
    ramp = np.array([[136, 108, 88], [186, 160, 136], [226, 208, 186], [246, 235, 219], [255, 253, 247.]])
    color = np.dstack([np.interp(t, stops, ramp[:, i]) for i in range(3)])
    return Image.fromarray(np.dstack([np.clip(color, 0, 255), pixels[..., 3]]).round().astype(np.uint8), 'RGBA')


def bow():
    save(satin(fit(trim(cut('bow-loop'), 2), 560)), 'envelope-loop', 84)
    save(satin(fit(trim(cut('bow-tail'), 2), 330)), 'envelope-tail', 84)
    band = trim(cut('ribbon-band'))
    band = satin(band.crop((0, 0, round(band.width * .5), band.height)).resize((700, 52), Image.LANCZOS), .42)
    # Hai mép băng lụa dệt chỉ vàng.
    pixels = np.asarray(band).astype(np.float32)
    rows = np.arange(52)
    thread = np.clip(1.6 - np.minimum(np.abs(rows - 4), np.abs(rows - 47)), 0, 1)[:, None, None]
    wave = (.78 + .22 * np.sin(np.arange(700) / 41))[None, :, None]
    pixels[..., :3] = pixels[..., :3] * (1 - thread) + np.array([222, 190, 134.]) * wave * thread
    save(Image.fromarray(pixels.round().astype(np.uint8), 'RGBA'), 'envelope-ribbon', 84)


def extras():
    save(fit(trim(cut('sprig'), 2), 480), 'envelope-sprig', 78)
    save(trim(cut('card')).resize((1000, 645), Image.LANCZOS), 'envelope-card', 82)


def scene():
    for name, size in [('tall', (900, 1350)), ('wide', (1500, 1000))]:
        image = Image.fromarray(load(f'scene-{name}').astype(np.uint8)).resize(size, Image.LANCZOS)
        save(image, f'envelope-silk-{name}', 74)
    for name, place in [('top', 'top-left'), ('bottom', 'bottom-right')]:
        image = cut(f'flowers-{place}')
        left, top, right, bottom = box(image)
        # Giữ nguyên hai mép chạm góc màn hình, chỉ cắt phần trống phía trong.
        image = image.crop((0, 0, right, bottom) if name == 'top' else (left, top, image.width, image.height))
        side = max(image.size)
        square = Image.new('RGBA', (side, side))
        square.paste(image, (0, 0) if name == 'top' else (side - image.width, side - image.height))
        save(square.resize((780, 780), Image.LANCZOS), f'envelope-bouquet-{name}', 74)


JOBS = {'paper': paper, 'lining': lining, 'seal': seal, 'bow': bow, 'extras': extras, 'scene': scene}
if __name__ == '__main__':
    for job in sys.argv[1:] or JOBS:
        JOBS[job]()
