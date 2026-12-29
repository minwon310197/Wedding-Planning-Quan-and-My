"""Ghép các lớp của gian phòng (art/envelope/room.py) và dựng chiều sâu cho hai cụm hoa, để js/envelope-space.js vẽ.

    python art/envelope/space.py <thư-mục-npy-của-room.py> <mô-hình-chiều-sâu.onnx>

Mô hình là Depth Anything V2 Small (onnx), cùng tệp với art/space/build.py, chỉ dùng cho hai cụm hoa vì hoa là ảnh thật.
Kết quả trong assets/generated/:
- envelope-room-<khổ>.webp: phòng và khu vườn ngoài vòm cửa. Đuôi -sau là bản đồ sâu: độ sáng là nghịch đảo khoảng cách,
  0 ứng với FAR mét, 1 ứng với NEAR mét (hai số này chép sang js/envelope-space.js).
- envelope-drape-far-<khổ>.webp, envelope-drape-near-<khổ>.webp: hai đôi rèm, nền trong suốt.
- envelope-bouquet-top-sau.webp, envelope-bouquet-bottom-sau.webp: độ nhô của từng bông hoa.
"""
import sys
from pathlib import Path

import cv2
import numpy as np
import onnxruntime
from PIL import Image

sys.path.insert(0, 'art/space')
from build import grow, measure

OUT = Path('assets/generated')
NEAR, FAR = 4.4, 22.0
SIZES = {'tall': (1000, 2000), 'wide': (1680, 1050)}


def tone(light):
    """Ánh sáng tuyến tính sang màu màn hình. Chỗ sáng được ghìm dần nên nắng ấm chứ không cháy trắng."""
    light = np.clip(light, 0, None) * .80
    knee = .58
    light = np.where(light < knee, light, knee + (1 - knee) * (1 - np.exp(-(light - knee) / (1 - knee))))
    color = np.where(light <= .0031308, light * 12.92, 1.055 * light ** (1 / 2.4) - .055)
    grey = color @ np.array([.3, .59, .11])[..., None]
    return np.clip(grey + (color - grey) * 1.12, 0, 1)


def save(pixels, name, quality, alpha=90):
    path = OUT / f'{name}.webp'
    Image.fromarray((np.clip(pixels, 0, 1) * 255).round().astype(np.uint8)).save(path, 'WEBP', quality=quality, method=6, alpha_quality=alpha)
    print(path.name, pixels.shape[1::-1], path.stat().st_size // 1024, 'KB')


def rooms(folder):
    for shape, size in SIZES.items():
        room = np.load(folder / f'{shape}-room.npy')
        deep = 1 / np.clip(room[..., 4], NEAR, FAR)
        deep = (deep - 1 / FAR) / (1 / NEAR - 1 / FAR)
        color = tone(room[..., :3]).astype(np.float32)
        # Trời ngoài vòm cửa là nền của tên hai bạn: cho nhạt và ấm dần xuống chân trời, để chữ rõ và không lẫn với màu xanh của phong bì.
        y = np.linspace(0, 1, len(color))[:, None, None]
        blue = np.clip((color[..., 2:] - color[..., :1] + .01) / .10, 0, 1)
        dawn = np.array([.800, .880, .965]) * (1 - np.clip(y / .44, 0, 1)) + np.array([1.0, .945, .905]) * np.clip(y / .44, 0, 1)
        color = color * (1 - .55 * blue) + dawn * .55 * blue
        # Vườn cây giữ sắc lá tươi, không ngả xám vì lớp sương đã pha lúc kết xuất.
        green = np.clip((color[..., 1:2] - np.maximum(color[..., :1], color[..., 2:])) / .035, 0, 1)
        grey = color @ np.array([.3, .59, .11])[..., None]
        color = color * (1 - green) + np.clip((grey + (color - grey) * 1.55) * 1.03 - .015, 0, 1) * green
        save(cv2.resize(color.astype(np.float32), size, interpolation=cv2.INTER_AREA), f'envelope-room-{shape}', 84)
        small = cv2.resize(deep.astype(np.float32), (size[0] // 3, size[1] // 3), interpolation=cv2.INTER_AREA)
        save(np.repeat(grow(small, 2, 1.6)[..., None], 3, 2), f'envelope-room-{shape}-sau', 92)
        for name in ('far', 'near'):
            layer = np.load(folder / f'{shape}-{name}.npy')
            alpha = np.clip(layer[..., 3:4], 0, 1).astype(np.float32)
            color = tone(layer[..., :3] / np.maximum(alpha, .02))
            # Cycles chỉ khử nhiễu màu, không khử độ đục, nên voan mỏng còn lấm tấm: làm phẳng theo nếp vải trước khi nén.
            alpha = cv2.bilateralFilter(cv2.medianBlur(alpha, 5), 9, .22, 4)[..., None]
            color = color * alpha
            sheet = cv2.resize(np.dstack([color, alpha]).astype(np.float32), size, interpolation=cv2.INTER_AREA)
            sheet[..., :3] /= np.maximum(sheet[..., 3:], .004)
            save(sheet, f'envelope-drape-{name}-{shape}', 78, 60)


def flowers(session):
    for place in ('top', 'bottom'):
        sheet = np.asarray(Image.open(OUT / f'envelope-bouquet-{place}.webp').convert('RGBA')).astype(np.float32) / 255
        alpha = sheet[..., 3:]
        photo = Image.fromarray(((sheet[..., :3] * alpha + .9 * (1 - alpha)) * 255).round().astype(np.uint8))
        deep = cv2.resize(measure(session, photo), photo.size)
        inside = alpha[..., 0] > .6
        low, high = np.percentile(deep[inside], [2, 99])
        deep = np.clip((deep - low) / (high - low), 0, 1)
        # Nền trong suốt nằm thấp hơn hoa; cành lá mảnh nằm giữa. Làm mềm để từng cánh hoa không bị xé ở mép.
        deep = np.where(inside, .22 + .78 * deep, 0).astype(np.float32)
        save(np.repeat(cv2.resize(grow(deep, 5, 5), (390, 390), interpolation=cv2.INTER_AREA)[..., None], 3, 2), f'envelope-bouquet-{place}-sau', 92)


if __name__ == '__main__':
    rooms(Path(sys.argv[1]))
    flowers(onnxruntime.InferenceSession(sys.argv[2], providers=['CPUExecutionProvider']))
