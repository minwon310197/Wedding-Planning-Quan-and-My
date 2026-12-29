"""Nén các cảnh sau thiệp và dựng bản đồ chuyển động cho js/landscape.js.

    python art/landscape/build.py <mô-hình-chiều-sâu.onnx> [tên-cảnh ...]        (cần numpy, pillow, opencv, onnxruntime)

Ảnh gốc do ImageGen của ChatGPT (Codex) tạo theo art/landscape/prompts.md, nằm ở assets/generated/_raw/landscape/ (không đưa vào Git):
<cảnh>-wide.png, <cảnh>-tall.png và <cảnh>-wide-mask.png, <cảnh>-tall-mask.png (đỏ: mặt nước, lục: gió lay, lam: nguồn sáng).
Mô hình là Depth Anything V2 Small, cùng tệp với art/space/build.py.

Mỗi cảnh xuất một ảnh và một bản đồ xám bốn ô, đuôi -ban-do:
    gần xa   | gió lay
    mặt nước | nguồn sáng
Bản đồ là ảnh xám vì nén màu làm các kênh lem vào nhau.
"""
import sys
from pathlib import Path

import cv2
import numpy as np
import onnxruntime
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'art/space'))
from build import measure  # noqa: E402

RAW, OUT = ROOT / 'assets/generated/_raw/landscape', ROOT / 'assets/generated'
SCENES = {'bien-may': 'canh-bien-may', 'ho-sang': 'canh-ho-sang', 'garden': 'garden-dusk', 'nha-kinh': 'canh-nha-kinh',
          'ho-nen': 'canh-ho-nen', 'hien-voan': 'canh-hien-voan', 'doi-co': 'canh-doi-co'}
CELL = 512   # cạnh dài của mỗi ô bản đồ


def panels(depth, mask, horizon):
    """Vật ở gần được nới ra vài điểm rồi làm mềm, nên viền không bị kéo khi góc nhìn dời đi. Trên chân trời, chỗ không có vật thì xa hẳn."""
    height, width = depth.shape
    y = np.arange(height, dtype=np.float32)[:, None] / height
    ground = np.clip((y - horizon) / (1 - horizon), 0, 1)
    # Mặt đất và mặt nước thoải đều từ chân trời tới chân máy; vật nhô lên thì lấy theo mô hình.
    raised = np.clip(depth - .04, 0, 1) ** .7
    near = np.maximum(raised * .8, ground * .78)
    near = cv2.GaussianBlur(cv2.dilate(near.astype(np.float32), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))), (0, 0), 3.2)
    water, wind, lamp = (cv2.GaussianBlur(mask[..., i], (0, 0), soft) for i, soft in ((0, 2), (1, 3.5), (2, 1.2)))
    return np.block([[near, wind], [water, lamp]])


def main():
    session = onnxruntime.InferenceSession(sys.argv[1], providers=['CPUExecutionProvider'])
    for scene, name in SCENES.items():
        if sys.argv[2:] and scene not in sys.argv[2:]:
            continue
        for way in ('wide', 'tall'):
            source = OUT / f'{name}-{way}.webp' if scene == 'garden' else RAW / f'{scene}-{way}.png'
            if not source.exists():
                print('thiếu', source.name)
                continue
            photo = Image.open(source).convert('RGB')
            if scene != 'garden':
                target = OUT / f'{name}-{way}.webp'
                photo.save(target, 'WEBP', quality=92, method=6)
                print(target.name, photo.size, target.stat().st_size // 1024, 'KB')
            scale = CELL / max(photo.size)
            size = [round(side * scale / 2) * 2 for side in photo.size]
            depth = cv2.resize(measure(session, photo), size, interpolation=cv2.INTER_AREA)
            mask = np.asarray(Image.open(RAW / f'{scene}-{way}-mask.png').convert('RGB').resize(size, Image.LANCZOS)).astype(np.float32) / 255
            sheet = panels(depth, mask, .77 if scene == 'garden' else .7)
            made = OUT / f'{name}-{way}-ban-do.webp'
            Image.fromarray((np.clip(sheet, 0, 1) * 255).round().astype(np.uint8)).convert('RGB').save(made, 'WEBP', quality=88, method=6)
            print(made.name, made.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    main()
