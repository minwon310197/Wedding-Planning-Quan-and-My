"""Dựng dấu sáp của thiệp từ tranh có sẵn.

Chạy từ thư mục gốc:  python art/envelope/build.py
Sau đó:               node art/envelope/render.cjs   (chụp các lớp phong bì từ studio.html)
Kết quả nằm trong assets/generated/ và được khai báo trong package-pages.cjs.
"""
from pathlib import Path
from PIL import Image, ImageFilter

GEN = Path('assets/generated')


def webp(image, name, quality=82):
    path = GEN / name
    image.save(path, 'WEBP', quality=quality, method=6, alpha_quality=88)
    print(f'{path} {image.size} {path.stat().st_size // 1024} KB')


def fit(path, width):
    image = Image.open(path).convert('RGBA')
    return image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)


# Dấu sáp: giữ nguyên vân chạm, tô lại theo độ sáng bằng ba mốc màu hồng khói để hợp với lụa và giấy xanh.
seal = fit(GEN / 'wax-seal-qm.png', 400)
SHADES = [(138, 82, 94), (205, 148, 155), (250, 231, 228)]
light = seal.convert('L').filter(ImageFilter.GaussianBlur(.7))
alpha = seal.getchannel('A')
levels = sorted(v for v, a in zip(light.tobytes(), alpha.tobytes()) if a > 200)
low, high = levels[len(levels) // 200], levels[-len(levels) // 400]


def shade(value, channel):
    t = max(0, min(1, (value - low) / (high - low))) * 2
    first, second = SHADES[int(t >= 1)][channel], SHADES[int(t >= 1) + 1][channel]
    return round(first + (second - first) * (t - int(t >= 1)))


webp(Image.merge('RGBA', (*(light.point([shade(v, c) for v in range(256)]) for c in range(3)), alpha)), 'wax-seal.webp', 82)
