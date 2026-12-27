"""Tách nền và thu nhỏ vật liệu giấy, lụa, cánh hoa cho các cảnh trong thiệp.

Ảnh gốc do ImageGen của Codex tạo theo art/scenes/prompts.md, nằm ở assets/generated/_raw/scenes/ (không đưa vào Git).
Chạy từ thư mục gốc:  python art/scenes/build.py [tên ...]
Kết quả nằm trong assets/generated/scene-*.webp và được khai báo trong package-pages.cjs.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

RAW = Path('assets/generated/_raw/scenes')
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


def petals():
    # Tám cánh hoa 160 × 160 xếp dọc: js/petals-canvas.js nạp mỗi ô thành một lớp của texture array.
    # Lề rộng để cánh ở gần ống kính có thể nhòe đi mà không bị xén.
    cells = [square(p, 160, 18) for p in pieces(cut('petals'), 8)]
    sheet = Image.new('RGBA', (160, 160 * len(cells)))
    for i, cell in enumerate(cells):
        sheet.paste(cell, (0, 160 * i))
    save(sheet, 'petals', 84)


def swallows():
    blue, ivory = pieces(cut('swallows'), 2)
    save(fit(blue, 460), 'swallow-blue')
    save(fit(ivory, 460), 'swallow-ivory')


def blooms():
    for piece, name in zip(pieces(cut('blooms'), 4), ['peony', 'anemone', 'rose', 'hydrangea']):
        save(square(piece, 300, 2), f'bloom-{name}')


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


JOBS = {
    'petals': petals, 'swallows': swallows, 'blooms': blooms, 'satin': satin,
    'arch': lambda: save(feather(fit(cut('arch'), 900), bottom=False), 'arch'),
    'gate': lambda: save(feather(fit(cut('arch2'), 900)), 'gate'),
    'bough': lambda: save(fit(trim(cut('bough')), 1000), 'bough'),
    'foliage': lambda: save(fit(trim(cut('foliage')), 440), 'foliage', 74),
    'ribbon': lambda: save(loop(fit(cut('ribbon'), 1300)).crop((0, 260, 1200, 600)), 'ribbon'),
    'deckle': letter,
    'guestbook': guestbook,
    'cover': lambda: save(fit(trim(cut('cover')), 760), 'cover', 80),
    'garden': lambda: save(fit(trim(cut('garden')), 1400), 'garden'),
    'tear': tears,
    'cafe': lambda: save(square(trim(cut('story-cafe')), 520, 2), 'cafe'),
    'trip': lambda: save(square(trim(cut('story-trip')), 520, 2), 'trip'),
    'ring': lambda: save(square(trim(cut('story-ring')), 520, 2), 'ring'),
}
for job in sys.argv[1:] or JOBS:
    JOBS[job]()
