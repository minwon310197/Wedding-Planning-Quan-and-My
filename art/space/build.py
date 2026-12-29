"""Dựng bản đồ chiều sâu cho js/space.js, để ảnh trong thiệp thành một không gian có trước có sau.

    python art/space/build.py <mô-hình-chiều-sâu.onnx> [thư-mục-xuất-ảnh-xem-thử] [tên-ảnh ...]

Ghi thêm tên ảnh (ví dụ hon-01) thì chỉ dựng lại những ảnh đó.

Mô hình là Depth Anything V2 Small (onnx), cùng tệp với art/gate/build.py. Mỗi bản đồ nằm cạnh ảnh gốc, thêm đuôi -sau:
sáng là gần, tối là xa. Người được san bớt để gương mặt không bị kéo khi góc nhìn dời đi, và nới ra ngoài vài điểm ảnh
để viền tóc đi cùng người chứ không dính lại nền. Mép giữa gần và xa được làm mềm rộng hơn quãng dời của ảnh, nên không có đường cắt răng cưa. Đổi ảnh thì chạy lại tệp này rồi ghi ảnh mới vào MAPS của js/space.js.
"""
import sys
from pathlib import Path

import cv2
import numpy as np
import onnxruntime
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PHOTOS, ART = ROOT / 'assets/photos/thiep-cuoi', ROOT / 'assets/generated'
SIDE = 640


def measure(session, photo):
    scale = 770 / max(photo.size)
    size = [max(14, round(side * scale / 14) * 14) for side in photo.size]
    pixels = (np.asarray(photo.resize(size, Image.LANCZOS)).astype(np.float32) / 255 - [.485, .456, .406]) / [.229, .224, .225]
    found = session.run(None, {session.get_inputs()[0].name: pixels.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
    low, high = np.percentile(found, [.5, 99.5])
    return np.clip((found - low) / (high - low), 0, 1).astype(np.float32)


def grow(depth, radius, soft):
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (radius * 2 + 1,) * 2)
    return cv2.GaussianBlur(cv2.dilate(depth, kernel), (0, 0), soft)


def portrait(depth):
    """Người ở khoảng .5 tới .72, vật cầm trên tay nhô hẳn ra trước, khu vườn sau kính lùi về dưới .2."""
    share = np.clip((depth - .3) / .16, 0, 1)
    person = .52 + (depth - .5) * .42 + np.clip(depth - .82, 0, 1) * .9
    return grow(depth * .42 * (1 - share) + person * share, 5, 4.5)


def hall(depth):
    return grow(depth ** .62, 1, 1)


def garden(depth):
    """Quãng chuyển từ gần sang xa nằm trọn trong nền trời quanh cổng hoa, nên lá không bị kéo thành viền sẫm. Hoa sát ống kính được kéo lại gần cảnh giữa."""
    near = depth ** .5 * .96
    return grow(near - np.clip(near - .46, 0, 1) * .62, 6, 2.6)


def ballroom(depth):
    """Bỏ các vật mảnh như khăn ăn, cành hoa đèn: chúng đi cùng mặt bàn thì ảnh mới liền."""
    flat = cv2.medianBlur((depth ** .8 * 255).astype(np.uint8), 31).astype(np.float32) / 255
    return grow(flat, 2, 5)


def lawn(depth):
    """Hai bạn đứng giữa bãi cỏ, tán lá sát ống kính là lớp gần nhất. Tán lá được làm mềm vì từng chiếc lá nhỏ sẽ bị kéo thành vệt."""
    height = depth.shape[0]
    canopy = 1 - np.clip((np.arange(height, dtype=np.float32) / height - .42) / .1, 0, 1)[:, None]
    calm = cv2.GaussianBlur(cv2.dilate(depth, np.ones((9, 9))), (0, 0), 13)
    return grow(depth, 4, 3.6) * (1 - canopy) + calm * canopy


def couple(low):
    """Ảnh bìa bốn chương Love story. low là độ gần của phần xa nhất trên người hai bạn: từ đó trở lên gom thành một khối quanh .55, cảnh sau lưng lùi hẳn về sau."""
    def shape(depth):
        share = np.clip((depth - low + .1) / .11, 0, 1)
        return grow(depth / low * .16 * (1 - share) + (.5 + (depth - low) * .4) * share, 5, 5)
    return shape


WORK = [(PHOTOS / 'chan-dung-my.webp', portrait), (PHOTOS / 'chan-dung-quan.webp', portrait), (PHOTOS / 'sanh-topaz-pavillon.webp', hall),
        (PHOTOS / 'pavillon-30.jpg', ballroom), (PHOTOS / 'closing.webp', lawn), (ART / 'garden-dusk-tall.webp', garden), (ART / 'garden-dusk-wide.webp', garden),
        *((PHOTOS / 'bo-anh' / name, couple(low)) for name, low in (('quen-01.webp', .5), ('hon-01.webp', .29), ('eng-01.webp', .26), ('pre-25.webp', .36)))]


def main():
    session = onnxruntime.InferenceSession(sys.argv[1], providers=['CPUExecutionProvider'])
    for path, shape in WORK:
        if sys.argv[3:] and path.stem not in sys.argv[3:]:
            continue
        photo = Image.open(path).convert('RGB')
        depth = np.clip(shape(measure(session, photo)), 0, 1)
        scale = SIDE / max(photo.size)
        size = [round(side * scale) for side in photo.size]
        sheet = Image.fromarray((cv2.resize(depth, size, interpolation=cv2.INTER_AREA) * 255).round().astype(np.uint8))
        out = path.with_name(path.stem + '-sau.webp')
        sheet.convert('RGB').save(out, quality=94, method=6)
        if len(sys.argv) > 2:
            sheet.save(Path(sys.argv[2]) / (path.stem + '-sau.png'))
        print(out.name, size, out.stat().st_size)


if __name__ == '__main__':
    main()
