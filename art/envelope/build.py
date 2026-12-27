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


def flap_front():
    return tone(trim(cut('flap-front')).resize((WIDE, FLAP), Image.LANCZOS), (205, 223, 236))


def pocket_front():
    return tone(trim(cut('pocket-front')).resize((WIDE, HIGH), Image.LANCZOS), (190, 211, 229))


def gold(image):
    """Phần nét nhũ: chỗ ngả vàng hẳn so với giấy xanh. Dùng làm mặt nạ cho vệt sáng."""
    pixels = np.asarray(image).astype(np.float32)
    warm = pixels[..., 0] - pixels[..., 2]
    return np.clip((warm + 14) / 34, 0, 1) * (pixels[..., 3] / 255)


def paper():
    flap, pocket = flap_front(), pocket_front()
    save(flap, 'envelope-flap', 84)
    save(pocket, 'envelope-pocket', 82)
    # Mặt nạ nhũ của phong bì đang đóng: nắp che phần trên của thân thư.
    mask = gold(pocket)
    cover = np.asarray(flap)[..., 3] / 255
    mask[:FLAP] = mask[:FLAP] * (1 - cover) + gold(flap)
    # Viền giấy ám màu ở mép ngoài không phải nhũ.
    mask[:, :3] = mask[:, -3:] = mask[:3] = mask[-3:] = 0
    white = np.full((HIGH, WIDE, 4), 255, np.uint8)
    white[..., 3] = (np.clip(mask * 1.25, 0, 1) * 255).round()
    save(Image.fromarray(white, 'RGBA'), 'envelope-foilmask', 30, 62)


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
    hidden = np.asarray(pocket_front())[..., 3] > 250
    hidden = ndimage.binary_erosion(hidden, iterations=6)
    inside[hidden] = (226, 226, 226)
    back = Image.fromarray(np.clip(inside, 0, 255).astype(np.uint8)).convert('RGBA')
    back.putalpha(mask.resize((WIDE, HIGH), Image.LANCZOS))
    save(back, 'envelope-back', 70)

    # Mặt trong nắp: hình bóng của nắp lật dọc, để khi mở lên thì đúng chiều.
    front = flap_front().transpose(Image.FLIP_TOP_BOTTOM)
    alpha = np.asarray(front)[..., 3].astype(np.float32) / 255
    # Mép gập (hàng dưới) không có viền giấy, nên coi như giấy còn kéo dài xuống dưới.
    grown = np.vstack([alpha > .5, np.repeat((alpha > .5)[-1:], 60, axis=0)])
    grown = np.hstack([np.zeros((grown.shape[0], 4), bool), grown, np.zeros((grown.shape[0], 4), bool)])
    deep = ndimage.distance_transform_edt(grown)[:FLAP, 4:-4]
    pattern = np.asarray(size.crop((0, 200, WIDE, 200 + FLAP))).astype(np.float32)
    fibre = np.asarray(tone(front, (222, 234, 243))).astype(np.float32)[..., :3]
    fibre = np.full_like(pattern, (221, 233, 243)) * .75 + ndimage.gaussian_filter(fibre, (3, 3, 0)) * .25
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
    save(image.resize((440, 440), Image.LANCZOS), 'wax-seal', 86)

    back = trim(cut('seal-back')).resize((800, 800), Image.LANCZOS)
    save(back.resize((260, 260), Image.LANCZOS), 'envelope-sealback', 78)


CENTER = (400, 402)


def bow():
    save(fit(trim(cut('bow-loop'), 2), 560), 'envelope-loop', 82)
    save(fit(trim(cut('bow-tail'), 2), 330), 'envelope-tail', 82)
    band = trim(cut('ribbon-band'))
    save(band.crop((0, 0, round(band.width * .5), band.height)).resize((700, 72), Image.LANCZOS), 'envelope-ribbon', 82)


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
