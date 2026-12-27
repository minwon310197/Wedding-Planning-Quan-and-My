"""Tách nền và thu nhỏ vật liệu giấy, lụa, cánh hoa cho các cảnh trong thiệp.

Ảnh gốc do ImageGen của Codex tạo theo art/scenes/prompts.md, nằm ở assets/generated/_raw/scenes/ và _raw/luxe/ (không đưa vào Git).
Bộ luxe là hoa thật, lụa, nhũ vàng và chim câu; bộ scenes là các món giấy còn dùng trong phần chuyện tình và sổ lời chúc.
Chạy từ thư mục gốc:  python art/scenes/build.py [tên ...]
Kết quả nằm trong assets/generated/scene-*.webp và được khai báo trong package-pages.cjs.
"""
import sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

sys.path.insert(0, 'art')
from cutout import lift

RAW = Path('assets/generated/_raw/scenes')
LUXE = Path('assets/generated/_raw/luxe')
OUT = Path('assets/generated')


def cut(name):
    """Bỏ nền xanh lá: độ trong suốt lấy từ phần xanh lá dư, rồi trả lại màu thật cho mép giấy."""
    rgb = np.asarray(Image.open(RAW / f'{name}.png').convert('RGB')).astype(np.float32)
    excess = rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])
    back = np.median(rgb[excess > 200], axis=0)
    full = back[1] - max(back[0], back[2])
    alpha = 1 - np.clip((excess - 7) / (full - 26), 0, 1)
    solid = np.clip(alpha, .02, 1)[..., None]
    color = np.clip((rgb - (1 - solid) * back) / solid, 0, 255)
    # Phản chiếu của nền làm lá xanh ngả ngọc, ngà ngả vàng chanh: kéo xanh lá về đúng tông xanh khói.
    color[..., 1] = np.minimum(color[..., 1], (color[..., 0] + color[..., 2]) / 2 + 4)
    return Image.fromarray(np.dstack([color, alpha * 255]).round().astype(np.uint8), 'RGBA')


def trim(image, pad=2):
    box = image.getchannel('A').point(lambda a: 255 if a > 10 else 0).getbbox()
    return image.crop((max(0, box[0] - pad), max(0, box[1] - pad), min(image.width, box[2] + pad), min(image.height, box[3] + pad)))


def fit(image, width):
    return image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)


def save(image, name, quality=80):
    path = OUT / f'scene-{name}.webp'
    image.save(path, 'WEBP', quality=quality, method=6, alpha_quality=90)
    print(f'{path} {image.size} {path.stat().st_size // 1024} KB')


def pieces(image, count):
    """Tách từng vật rời nhau, xếp theo thứ tự đọc: trên xuống, trái sang."""
    alpha = np.asarray(image.getchannel('A')) > 40
    labels, _ = ndimage.label(ndimage.binary_dilation(alpha, iterations=3))
    boxes = sorted(ndimage.find_objects(labels), key=lambda b: -(b[0].stop - b[0].start) * (b[1].stop - b[1].start))[:count]
    row = max(b[0].stop - b[0].start for b in boxes) * .8
    boxes.sort(key=lambda b: (round((b[0].start + b[0].stop) / 2 / row / 1.25), b[1].start))
    out = []
    for box in boxes:
        part = np.asarray(image)[box].copy()
        part[..., 3][labels[box] != np.bincount(labels[box][labels[box] > 0]).argmax()] = 0
        out.append(Image.fromarray(part, 'RGBA'))
    return out


def square(image, size, pad):
    room = size - 2 * pad
    scale = room / max(image.size)
    small = image.resize((max(1, round(image.width * scale)), max(1, round(image.height * scale))), Image.LANCZOS)
    canvas = Image.new('RGBA', (size, size))
    canvas.paste(small, ((size - small.width) // 2, (size - small.height) // 2))
    return canvas


def real(name):
    return lift(LUXE / f'{name}.png')


def petals():
    # Mười hai ô 160 × 160 xếp dọc: tám cánh hoa rồi bốn vảy vàng lá. js/petals-canvas.js nạp mỗi ô thành một lớp của texture array.
    # Lề rộng để cánh ở gần ống kính có thể nhòe đi mà không bị xén.
    flakes = pieces(real('gold-leaf'), 8)
    cells = [square(soften(p), 160, 18) for p in pieces(real('petals'), 8)] + [square(flakes[i], 160, 26) for i in FLAKES]
    sheet = Image.new('RGBA', (160, 160 * len(cells)))
    for i, cell in enumerate(cells):
        sheet.paste(cell, (0, 160 * i))
    save(sheet, 'petals', 84)


FLAKES = (0, 2, 5, 7)


def soften(image):
    """Cánh hoa bay trên nền lụa sáng nên cần nhạt và trong hơn ảnh chụp cận."""
    pixels = np.asarray(image).astype(np.float32)
    gray = pixels[..., :3].mean(2, keepdims=True)
    pixels[..., :3] = 255 - (255 - (gray + (pixels[..., :3] - gray) * .84)) * .78
    return Image.fromarray(np.clip(pixels, 0, 255).round().astype(np.uint8), 'RGBA')


def doves():
    # Chim đầu bay sang phải, chim sau bay sang trái: đặt đối nhau thì hai con hướng về nhau.
    for bird, name in zip(pieces(real('doves'), 2), ['dove', 'dove-mate']):
        save(fit(bird, 400), name, 84)


def blooms():
    for piece, name in zip(pieces(real('blooms'), 4), ['peony', 'anemone', 'rose', 'hydrangea']):
        save(square(piece, 300, 2), f'bloom-{name}')


def butterflies():
    # Hai cánh gập quanh trục giữa ảnh, nên thân bướm phải nằm đúng giữa.
    for name, source in [('blue', 'butterfly-blue'), ('pink', 'butterfly-blush')]:
        image = trim(real(source))
        body = np.asarray(image.getchannel('A')).astype(np.float32)[round(image.height * .82):]
        middle = round(float((body.sum(0) * np.arange(image.width)).sum() / body.sum()))
        half = max(middle, image.width - middle)
        even = Image.new('RGBA', (half * 2, image.height))
        even.paste(image, (half - middle, 0))
        save(square(even, 288, 2), f'butterfly-{name}', 82)


def gardens():
    # Hai ảnh cùng khung hình, chỉ khác đèn: css cho ảnh chưa thắp mờ dần để lộ ảnh đã thắp.
    for name, size in [('tall', (900, 1350)), ('wide', (1672, 941))]:
        for state in ('', '-unlit'):
            path = OUT / f'garden-dusk-{name}{state}.webp'
            Image.open(LUXE / f'garden-{name}{state}.png').convert('RGB').resize(size, Image.LANCZOS).save(path, 'WEBP', quality=76, method=6)
            print(f'{path} {size} {path.stat().st_size // 1024} KB')


def drift():
    """Luồng cánh hoa: bỏ những cánh to sát ống kính, chỉ giữ cánh nhỏ để dải bay mảnh và nhẹ."""
    image = trim(real('petal-drift'))
    pixels = np.asarray(image).copy()
    labels, count = ndimage.label(ndimage.binary_dilation(pixels[..., 3] > 24, iterations=2))
    limit = image.width * .14
    big = [n for n, box in enumerate(ndimage.find_objects(labels), 1) if max(side.stop - side.start for side in box) > limit]
    pixels[..., 3][np.isin(labels, big)] = 0
    save(fit(trim(Image.fromarray(pixels, 'RGBA')), 620), 'drift', 80)


def veil():
    """Dải voan chụp trên nền đen: độ sáng chính là độ trong của voan."""
    # Lọc sạch hạt của ảnh chụp rồi làm mềm rất nhẹ: voan mịn hơn và lớp độ trong nén được nhỏ hơn hẳn.
    glow = np.asarray(Image.open(LUXE / 'veil.png').convert('RGB')).astype(np.float32).max(2)
    glow = ndimage.gaussian_filter(cv2.bilateralFilter(glow, 0, 10, 3), 1.4)
    floor = np.percentile(glow, 5)
    alpha = np.clip((glow - floor - 4) / (np.percentile(glow, 99.7) - floor - 4), 0, 1)
    # Hai mép bên bị khung ảnh cắt thẳng: cho tan dần để dải voan không lộ cạnh khi bay ngang màn hình.
    across = np.linspace(0, 1, alpha.shape[1])
    down = np.linspace(0, 1, alpha.shape[0])[:, None]
    ease = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1))
    alpha = alpha ** .8 * ease(np.minimum(across, 1 - across) / .2) * ease(np.minimum(down, 1 - down) / .1)
    # Trên nền sáng, voan trắng chỉ hiện ra nhờ bóng của nếp gấp: tách phần nếp khỏi ảnh rồi nhuộm xanh hồng rất nhạt.
    light = glow / 255
    fold = light - ndimage.gaussian_filter(light, 46)
    shade = np.clip(.5 + fold * 3.4, 0, 1)[..., None]
    tint = np.array([206, 214, 232.]) * (1 - shade) + np.array([255, 253, 250.]) * shade
    alpha = np.clip(alpha * .94 + np.abs(fold) * .5 * np.clip(alpha / .05, 0, 1), 0, .96)
    image = Image.fromarray(np.dstack([tint, alpha * 255]).round().astype(np.uint8), 'RGBA').resize((480, 720), Image.LANCZOS)
    path = OUT / 'scene-veil.webp'
    # alpha_quality phải là 100. Thấp hơn thì độ trong bị chia bậc, voan lộ từng mảng loang lổ khi bay qua ảnh tối.
    image.save(path, 'WEBP', quality=44, method=6, alpha_quality=100)
    print(f'{path} {image.size} {path.stat().st_size // 1024} KB')


def gold():
    """Dải vàng lá uốn lượn: các vảy vàng thật rải dọc một đường cong, càng gần ống kính càng lớn và nhòe, kèm bụi vàng và đốm sáng."""
    random = np.random.default_rng(711)
    width, height = 760, 1150
    flakes = pieces(real('gold-leaf'), 8)
    sheet = Image.new('RGBA', (width, height))

    def spot(t, spread):
        x = .5 - .34 * np.cos(t * 5.2) * (1 - .25 * t) + .1 * (t - .5)
        return x * width + random.normal(0, spread), (1.0 - .97 * t) * height + random.normal(0, spread)

    glow = np.zeros((height, width), np.float32)
    y, x = np.mgrid[0:height, 0:width]
    for _ in range(34):
        t = random.uniform(.02, .95)
        cx, cy = spot(t, 78)
        size = random.uniform(5, 26) * (1.25 - t * .8)
        glow = np.maximum(glow, np.clip((size - np.hypot(x - cx, y - cy)) / 2.4, 0, 1) * random.uniform(.12, .4))
    dust = np.zeros((height, width), np.float32)
    for _ in range(4200):
        cx, cy = spot(random.uniform(0, 1), random.choice([20, 44, 84]))
        if 1 < cx < width - 2 and 1 < cy < height - 2:
            dust[int(cy), int(cx)] = random.uniform(.4, 1)
    dust = np.clip(ndimage.gaussian_filter(dust, .8) * 5.5, 0, 1)
    light = np.clip(np.maximum(glow, dust), 0, 1)
    warm = np.array([255, 226, 168.]) * (1 - dust[..., None]) + np.array([226, 180, 104.]) * dust[..., None]
    sheet.alpha_composite(Image.fromarray(np.dstack([warm, light * 235]).round().astype(np.uint8), 'RGBA'))
    for t in np.sort(random.beta(1.15, 1.0, 210))[::-1]:
        cx, cy = spot(t, 30 + 46 * (1 - t))
        size = max(5, (6 + 34 * (1 - t) ** 2.4) * random.uniform(.45, 1.25))
        flake = flakes[random.integers(8)]
        scale = size / max(flake.size)
        flake = flake.resize((max(3, round(flake.width * scale)), max(3, round(flake.height * scale * random.uniform(.35, 1)))), Image.LANCZOS)
        flake = flake.rotate(random.uniform(0, 360), Image.BICUBIC, expand=True)
        pixels = np.asarray(flake).astype(np.float32)
        pixels[..., :3] = np.clip(pixels[..., :3] * random.uniform(.92, 1.34) + 8, 0, 255)
        flake = Image.fromarray(pixels.round().astype(np.uint8), 'RGBA')
        if size > 32:
            soft = Image.new('RGBA', (flake.width + 24, flake.height + 24))
            soft.paste(flake, (12, 12))
            soft = np.asarray(soft).astype(np.float32)
            soft[..., :3] *= soft[..., 3:] / 255
            soft = ndimage.gaussian_filter(soft, (float(size - 28) / 7,) * 2 + (0,))
            soft[..., :3] /= np.maximum(soft[..., 3:], 1) / 255
            flake = Image.fromarray(np.clip(soft, 0, 255).round().astype(np.uint8), 'RGBA')
        layer = Image.new('RGBA', (width, height))
        layer.paste(flake, (round(cx - flake.width / 2), round(cy - flake.height / 2)))
        sheet.alpha_composite(layer)
    # Mép khung tan dần để vảy vàng không bị xén.
    pixels = np.asarray(sheet).astype(np.float32)
    edge = lambda n: np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / 26, 0, 1)
    pixels[..., 3] *= edge(height)[:, None] * edge(width)[None]
    path = OUT / 'scene-gold.webp'
    Image.fromarray(pixels.round().astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=56, method=6, alpha_quality=58)
    print(f'{path} {sheet.size} {path.stat().st_size // 1024} KB')


def ornament():
    save(fit(trim(real('gold-ornament')), 520), 'ornament', 84)


def swag():
    path = OUT / 'floral-swag.webp'
    image = fit(trim(real('swag')), 1100)
    image.save(path, 'WEBP', quality=80, method=6, alpha_quality=90)
    print(f'{path} {image.size} {path.stat().st_size // 1024} KB')


def icons():
    for name in ('welcome', 'rings', 'toast'):
        save(square(trim(real(f'icon-{name}')), 264, 2), f'icon-{name}', 84)


def satin():
    image = Image.open(RAW / 'satin.png').convert('L').resize((360, 360), Image.LANCZOS)
    low, high = np.percentile(np.asarray(image), [2, 99])
    save(image.point(lambda v: round(np.clip((v - low) / (high - low), 0, 1) * 72 + 183)).convert('RGB'), 'satin', 72)


def letter():
    # Tờ thư gấp ba: mỗi phần là một tấm riêng để còn mở ra được.
    sheet = fit(trim(cut('deckle')), 900)
    third = sheet.height // 3
    for i, name in enumerate(['top', 'mid', 'end']):
        save(sheet.crop((0, i * third, 900, (i + 1) * third)), f'letter-{name}', 74)


def feather(image, size=24, bottom=True):
    """Mép ảnh tan dần để nối vào mảng giấy trơn cùng màu mà không lộ đường ghép."""
    def ramp(length, end=True):
        line = np.minimum(np.arange(length) / size, 1)
        return np.minimum(line, line[::-1]) if end else line
    pixels = np.asarray(image).astype(np.float32)
    pixels[..., 3] *= ramp(image.height, bottom)[:, None] * ramp(image.width)[None]
    return Image.fromarray(pixels.round().astype(np.uint8), 'RGBA')


def loop(image, overlap=100):
    """Hòa đuôi ảnh vào đầu ảnh để dải lụa lặp lại mà không thấy chỗ nối."""
    pixels = np.asarray(image).astype(np.float32)
    pixels[..., :3] *= pixels[..., 3:] / 255
    share = np.linspace(0, 1, overlap)[None, :, None]
    share = share * share * (3 - 2 * share)
    pixels[:, :overlap] = pixels[:, :overlap] * share + pixels[:, -overlap:] * (1 - share)
    pixels = pixels[:, :-overlap]
    pixels[..., :3] /= np.maximum(pixels[..., 3:], 1) / 255
    return Image.fromarray(np.clip(pixels, 0, 255).round().astype(np.uint8), 'RGBA')


def ripple(random, width, waves, reach):
    """Đường gợn khép kín theo bề ngang, để dải giấy lặp lại không lộ chỗ nối."""
    turn = np.arange(width) / width * 2 * np.pi
    line = sum(np.sin(turn * k + random.uniform(0, 7)) * random.uniform(.5, 1) / k ** .6 for k in waves)
    return line / np.abs(line).max() * reach


def tears():
    """Mép giấy xé dùng làm ranh giới giữa hai cảnh: thân giấy, lõi giấy trắng tưa ra, rồi bóng đổ."""
    random = np.random.default_rng(1107)
    width, height = 1600, 150
    y = np.arange(height)[:, None]

    def edge(base):
        return base + ripple(random, width, range(2, 9), 7) + ripple(random, width, range(14, 60), 4) + ripple(random, width, range(120, 420, 3), 2.2)

    def layer(line):
        return np.clip(y - line[None] + .5, 0, 1)

    def finish(name, color, inside, outside):
        grain = ndimage.gaussian_filter(random.normal(0, 1, (height, width)), .8, mode='wrap') * 5
        fiber = np.array([255, 253, 249.])
        paint = fiber + (np.array(color, float) - fiber) * inside[..., None] + grain[..., None]
        cover = layer(outer) * np.clip(low[None] - y + .5, 0, 1) if name == 'tear-cream' else layer(outer)
        shade = ndimage.gaussian_filter(cover, 7, mode=('constant', 'wrap')) * .34 * (1 - cover)
        alpha = outside + shade
        paint = (paint * outside[..., None] + np.array([62, 92, 136.]) * shade[..., None]) / np.maximum(alpha, .001)[..., None]
        save(Image.fromarray(np.dstack([np.clip(paint, 0, 255), alpha * 255]).round().astype(np.uint8), 'RGBA'), name, 78)

    outer = edge(44)
    low = height - edge(44)
    core = outer + 7 + ripple(random, width, range(5, 40), 4)
    # Phần gốc tan dần để hòa vào bức tường giấy bên dưới.
    finish('tear-sky', (194, 216, 230), layer(core), layer(outer) * np.clip((height - 26 - y) / 44, 0, 1))
    band = layer(outer) * np.clip(low[None] - y + .5, 0, 1)
    finish('tear-cream', (252, 246, 241), layer(core) * np.clip(low[None] - 8 - y + .5, 0, 1), band)


def stretch(image, size, margin):
    """Đổi tỉ lệ mà không làm méo góc: giữ nguyên lề mỗi bên, chỉ kéo phần giữa."""
    for axis in (0, 1):
        old, new = image.size[axis], size[axis]
        ends = [0, margin, old - margin, old]
        goal = [margin, new - 2 * margin, margin]
        parts = []
        for a, b, length in zip(ends, ends[1:], goal):
            box = (a, 0, b, image.height) if axis == 0 else (0, a, image.width, b)
            parts.append(image.crop(box).resize((length, image.height) if axis == 0 else (image.width, length), Image.LANCZOS))
        image = Image.new(image.mode, (new, image.height) if axis == 0 else (image.width, new))
        at = 0
        for part in parts:
            image.paste(part, (at, 0) if axis == 0 else (0, at))
            at += part.size[axis]
    return image


def guestbook():
    # Bìa sổ: phần giữa bị trang giấy che nên làm mờ hẳn cho nhẹ tệp, chỉ giữ vân lụa và chỉ vàng ở lề.
    def light(image, box):
        soft = image.filter(ImageFilter.GaussianBlur(24))
        image.paste(soft.crop(box), box[:2])
        return image

    raw = lambda name: Image.open(RAW / f'guestbook-{name}.png')
    save(light(raw('cover-wide').convert('RGBA'), (90, 84, 1510, 716)), 'guestbook-cover-wide', 82)
    tall = raw('cover-tall').convert('RGBA')
    # Trên điện thoại trang giấy che mất nửa hoa văn góc, nên vá bằng lụa cùng hàng cho gọn.
    for top in (38, 856):
        patch = Image.new('L', (90, 78), 0)
        patch.paste(255, (5, 0 if top < 100 else 5, 90, 73 if top < 100 else 78))
        tall.paste(tall.crop((760, top, 850, top + 78)), (878, top), patch.filter(ImageFilter.GaussianBlur(1.5)))
    save(fit(light(stretch(tall, (1000, 1053), 150), (120, 90, 930, 963)), 860), 'guestbook-cover-tall', 80)
    page = raw('page').convert('RGB')
    save(fit(page, 780), 'guestbook-page-tall', 84)
    save(stretch(page, (1070, 1000), 130), 'guestbook-page-wide', 84)
    save(raw('ribbon').convert('RGBA'), 'guestbook-ribbon', 84)
    save(raw('ornament').convert('RGBA'), 'guestbook-ornament', 84)


def doors():
    """Hai cánh cửa vòm cho ảnh cô dâu, chú rể. Khung ảnh tự cắt theo vòm, nên phần nền ngoài vòm chỉ cần cùng màu cửa."""
    image = trim(real('doors'), 0).resize((720, 960), Image.LANCZOS)
    pixels = np.asarray(image).astype(np.float32)
    solid = pixels[..., 3:] / 255
    paint = pixels[..., :3] * solid + np.array([241, 236, 229.]) * (1 - solid)
    path = OUT / 'scene-doors.webp'
    Image.fromarray(paint.round().astype(np.uint8)).save(path, 'WEBP', quality=82, method=6)
    print(f'{path} {image.size} {path.stat().st_size // 1024} KB')


def lanterns():
    """Ba chiếc đèn trời xếp ngang thành ba ô. Giấy đèn được nhuộm ấm từ miệng đèn lên, vì ảnh chụp ban ngày chưa đủ sáng cho nền hoàng hôn."""
    sheet = Image.new('RGBA', (660, 320))
    for i, lamp in enumerate(pieces(real('sky-lanterns'), 3)):
        scale = min(200 / lamp.width, 306 / lamp.height)
        lamp = lamp.resize((round(lamp.width * scale), round(lamp.height * scale)), Image.LANCZOS)
        pixels = np.asarray(lamp).astype(np.float32)
        fire = np.linspace(0, 1, lamp.height)[:, None, None] ** 1.5
        warm = np.array([1.1, .93, .72]) * (1 - fire) + np.array([1.12, .98, .7]) * fire
        pixels[..., :3] = np.clip(pixels[..., :3] * warm + np.array([38, 22, 4.]) * fire, 0, 255)
        sheet.paste(Image.fromarray(pixels.round().astype(np.uint8), 'RGBA'), (i * 220 + (220 - lamp.width) // 2, (320 - lamp.height) // 2))
    save(sheet, 'lanterns', 84)


def curtain():
    """Một cánh màn lụa. Cắt ngay dưới tua vàng để mép dưới là mép màn thật."""
    image = Image.open(LUXE / 'curtain.png').convert('RGB')
    image = image.crop((0, 0, image.width, round(image.height * .985)))
    path = OUT / 'scene-curtain.webp'
    image.resize((720, 720), Image.LANCZOS).save(path, 'WEBP', quality=78, method=6)
    print(f'{path} {path.stat().st_size // 1024} KB')


def deepen(image, power=1.45, rich=1.3):
    """Pha lê và vàng đậm hơn một chút để đèn chùm nổi trên nền giấy sáng, ngọn nến vẫn sáng nguyên."""
    rgba = np.asarray(image.convert('RGBA')).astype(np.float32) / 255
    color = rgba[..., :3] ** power
    grey = color.mean(-1, keepdims=True)
    return Image.fromarray((np.dstack([np.clip(grey + (color - grey) * rich, 0, 1), rgba[..., 3:]]) * 255).round().astype(np.uint8))


def strings():
    """Ba dây đèn vàng mắc võng qua khu vườn ở phần lời cảm ơn, vẽ bằng công thức dây xích."""
    random = np.random.default_rng(1107)
    width, height, zoom = 1400, 460, 2
    y, x = np.mgrid[0:height, 0:width].astype(np.float32)
    wire, glow, core = (np.zeros((height, width), np.float32) for _ in range(3))
    for (x0, y0), (x1, y1), sag, bulbs, size in [((-30, 60), (820, 26), 150, 15, 1.), ((560, 20), (1430, 96), 170, 15, 1.12), ((-30, 200), (1430, 170), 190, 25, .8)]:
        t = np.linspace(0, 1, 1600)
        line = np.stack([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + sag * 4 * t * (1 - t)], 1)
        canvas = np.zeros((height * zoom, width * zoom), np.uint8)
        cv2.polylines(canvas, [np.round(line * zoom * 16).astype(np.int32)], False, 255, 2, cv2.LINE_AA, 4)
        wire = np.maximum(wire, cv2.resize(canvas, (width, height), interpolation=cv2.INTER_AREA) / 255 * size)
        for k in range(bulbs):
            cx, cy = line[int((k + .5) / bulbs * 1599)]
            cy += 7 * size
            away = np.hypot(x - cx, (y - cy) * .92)
            shine = random.uniform(.82, 1.1) * size
            glow += np.exp(-(away / (17 * size)) ** 1.25) * .72 * shine
            core = np.maximum(core, np.clip((5.4 * size - away) / 1.6 + .5, 0, 1))
    glow = np.clip(glow, 0, 1)
    alpha = np.clip(np.maximum(core, glow * .9) + wire * .55 * (1 - glow), 0, 1)
    lamp = np.array([255, 205, 122.]) * (1 - core[..., None]) + np.array([255, 249, 226.]) * core[..., None]
    share = (np.maximum(core, glow) / np.maximum(alpha, .001))[..., None].clip(0, 1)
    paint = lamp * share + np.array([72, 58, 46.]) * (1 - share)
    save(Image.fromarray(np.dstack([paint, alpha * 255]).round().astype(np.uint8), 'RGBA'), 'strings', 70)


JOBS = {
    'petals': petals, 'doves': doves, 'blooms': blooms, 'butterflies': butterflies, 'gardens': gardens, 'veil': veil, 'gold': gold, 'drift': drift,
    'doors': doors, 'lanterns': lanterns, 'curtain': curtain, 'strings': strings,
    'chandelier': lambda: save(deepen(fit(trim(real('chandelier')), 640)), 'chandelier', 82),
    'ornament': ornament, 'swag': swag, 'icons': icons, 'satin': satin,
    'arch': lambda: save(feather(fit(cut('arch'), 900), bottom=False), 'arch'),
    'gate': lambda: save(feather(fit(cut('arch2'), 900)), 'gate'),
    'bough': lambda: save(fit(trim(real('bough')), 1000), 'bough', 78),
    'foliage': lambda: save(fit(trim(real('foliage')), 440), 'foliage', 76),
    'ribbon': lambda: save(loop(fit(real('ribbon'), 1300)).crop((0, 14, 1200, 354)), 'ribbon'),
    'deckle': letter,
    'guestbook': guestbook,
    'cover': lambda: save(fit(trim(cut('cover')), 760), 'cover', 80),
    'tear': tears,
    'cafe': lambda: save(square(trim(cut('story-cafe')), 520, 2), 'cafe'),
    'trip': lambda: save(square(trim(cut('story-trip')), 520, 2), 'trip'),
    'ring': lambda: save(square(trim(cut('story-ring')), 520, 2), 'ring'),
}
for job in sys.argv[1:] or JOBS:
    JOBS[job]()
