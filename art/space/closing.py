"""Dựng ảnh và bản đồ cho các cảnh lời cảm ơn (js/closing.js).

    python art/space/closing.py <thư-mục-mô-hình> <thư-mục-ảnh-gốc> <thư-mục-xem-thử> [số cảnh …]

Thư mục mô hình có ba tệp onnx: depth (Depth Anything V2 Small, như art/space/build.py), matte (BiRefNet bb_swin_v1_tiny, tách người)
và lama (Carve/LaMa-ONNX, vá phần nền bị che). Ảnh gốc là ảnh cỡ lớn, tên tệp bắt đầu bằng số của ảnh trong album: 28_….JPG là
bo-anh/pre-28.webp. Với mỗi cảnh, tệp này ghi:
- canh-NN.webp: ảnh cho màn hình rộng. Điện thoại dùng luôn bo-anh/pre-NN.webp.
- canh-NN-sau.webp: phông nền khi đã nhấc hai bạn ra. Đỏ là chiều sâu (sáng là gần), lục là chỗ gió lay được, lam là mặt nước.
- canh-NN-nguoi.webp: hai bạn. Nửa trái là viền tách, nửa phải là chiều sâu, kéo dài ra ngoài viền để người không bị xé ở mép.
- canh-NN-nen.webp: phông nền có phần sau lưng hai bạn đã được vá, chỉ dùng ở sát viền người khi góc nhìn dời đi.
"""
import sys
from pathlib import Path

import cv2
import numpy as np
import onnxruntime
from PIL import Image

from build import PHOTOS, grow, measure

TALL, WIDE = 900, 1800

# leaf: quãng dọc [từ, tới] có lá cây lay được.
# solid: mọi thứ gần hơn mức này đi cùng lớp với hai bạn (ghế sofa liền với váy). cloth: các vùng vải mỏng lay theo gió. pool: các góc của mặt nước. canopy: phía trên mốc này là tán lá sát ống kính, cần làm mềm.
SCENES = {
    26: dict(leaf=[0, .72], canopy=.42),
    28: dict(leaf=[0, .97]),
    17: dict(cloth=[[.02, 0, .13, .9], [.36, .05, .46, .62], [.62, .2, .76, .4]]),
    23: dict(leaf=[.28, .66]),
    7: dict(leaf=[0, .84]),
    22: dict(leaf=[.24, .56], cloth=[[0, .22, .2, .78], [.63, .23, .97, .72]]),
    27: dict(leaf=[.1, 1], pool=[[-.05, .625], [.31, .562], [.87, .60], [.50, .765], [-.05, .925]]),
    29: dict(leaf=[0, .8]),
    9: dict(leaf=[0, .44], cloth=[[.8, .22, 1, .75]], canopy=.34),
    5: dict(solid=.3, leaf=[0, .42], cloth=[[0, 0, .4, .56]]),
    15: dict(leaf=[0, .66]),
    3: dict(),
}


def soft(mask, by):
    return cv2.GaussianBlur(mask.astype(np.float32), (0, 0), by)


def boxes(size, areas, edge):
    """Các ô chữ nhật mép mềm. Cạnh nằm sát mép ảnh thì không làm mềm vào trong."""
    width, height = size
    mask = np.zeros((height, width), np.float32)
    for left, top, right, bottom in areas:
        mask[round(top * height):round(bottom * height), round(left * width):round(right * width)] = 1
    return cv2.GaussianBlur(mask, (0, 0), edge, borderType=cv2.BORDER_REPLICATE)


def fill(values, known):
    """Lấp chỗ chưa biết bằng cách loang dần từ xung quanh: thu nhỏ tới khi hết chỗ trống rồi phóng to trở lại."""
    known = known.astype(np.float32)
    if min(values.shape[:2]) <= 2 or known.min() > .999:
        return values
    height, width = values.shape[:2]
    small = ((width + 1) // 2, (height + 1) // 2)
    weight = cv2.resize(known, small, interpolation=cv2.INTER_AREA)
    lower = cv2.resize(values * known, small, interpolation=cv2.INTER_AREA) / np.maximum(weight, 1e-6)
    lower = fill(np.where(weight > 1e-4, lower, 0), np.clip(weight * 4, 0, 1) * (weight > 1e-4))
    return values * known + cv2.resize(lower, (width, height), interpolation=cv2.INTER_LINEAR) * (1 - known)


def cut_out(session, photo):
    """Viền tách hai bạn, 0 tới 1, đúng cỡ ảnh đưa vào."""
    pixels = (np.asarray(photo.resize((1024, 1024), Image.LANCZOS)).astype(np.float32) / 255 - [.485, .456, .406]) / [.229, .224, .225]
    found = session.run(None, {session.get_inputs()[0].name: pixels.transpose(2, 0, 1)[None].astype(np.float32)})[-1][0, 0]
    if found.min() < 0 or found.max() > 1:
        found = 1 / (1 + np.exp(-found))
    return np.clip(cv2.resize(found, photo.size, interpolation=cv2.INTER_CUBIC), 0, 1)


def backdrop(session, photo, matte):
    """Vá phần nền sau lưng hai bạn. Mô hình nhận ô 512 x 512 nên chỉ đưa vào vùng quanh hai bạn."""
    pixels = np.asarray(photo).astype(np.float32) / 255
    hole = cv2.dilate((matte > .04).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (19, 19)))
    ys, xs = np.nonzero(hole)
    height, width = hole.shape
    grow_x, grow_y = round((xs.max() - xs.min()) * .28), round((ys.max() - ys.min()) * .18)
    left, right = max(0, xs.min() - grow_x), min(width, xs.max() + grow_x)
    top, bottom = max(0, ys.min() - grow_y), min(height, ys.max() + grow_y)
    view, mask = pixels[top:bottom, left:right], hole[top:bottom, left:right].astype(np.float32)
    square = lambda image: cv2.resize(image, (512, 512), interpolation=cv2.INTER_AREA)
    made = session.run(None, {'image': square(view).transpose(2, 0, 1)[None], 'mask': (square(mask) > .02).astype(np.float32)[None, None]})[0][0].transpose(1, 2, 0)
    made = cv2.resize(made / (255 if made.max() > 2 else 1), (right - left, bottom - top), interpolation=cv2.INTER_CUBIC)
    blend = np.clip(cv2.GaussianBlur(mask, (0, 0), 2.5) * 1.6, 0, 1)[..., None]
    pixels = pixels.copy()
    pixels[top:bottom, left:right] = view * (1 - blend) + made * blend
    return Image.fromarray((np.clip(pixels, 0, 1) * 255).round().astype(np.uint8))


def masks(photo, matte, plan):
    height, width = matte.shape
    hue, strength, light = cv2.split(cv2.cvtColor(np.asarray(photo.resize((width, height), Image.LANCZOS)), cv2.COLOR_RGB2HSV))
    calm = 1 - np.clip(soft(cv2.dilate(matte, np.ones((7, 7))), 3) * 1.4, 0, 1)
    wind = np.zeros_like(matte)
    if 'leaf' in plan:
        # Lá xanh cùng những bông hoa trắng, hoa đỏ nằm lẫn trong lá.
        green = ((hue > 24) & (hue < 92) & (strength > 45) & (light > 18)).astype(np.float32)
        green = np.clip((soft(green, 9) - .28) / .3, 0, 1)
        rows = np.arange(height, dtype=np.float32)[:, None] / height
        first, last = plan['leaf']
        wind = green * np.clip((last - rows) / .06, 0, 1) * (1 if first == 0 else np.clip((rows - first) / .05, 0, 1))
    if 'cloth' in plan:
        wind = np.maximum(wind, boxes((width, height), plan['cloth'], 11) * .8)
    water = np.zeros_like(matte)
    if 'pool' in plan:
        cv2.fillPoly(water, [np.round(np.array(plan['pool']) * (width, height)).astype(np.int32)], 1)
        water = soft(water, 4)
        wind *= 1 - water
    # Người là một lớp riêng, nên lá và nước ngay sau lưng hai bạn vẫn lay động; chỉ phần đã vá mới dùng lại màu của lá quanh đó.
    return soft(fill(wind, calm > .5), 4), water


def shape(depth, plan):
    """Viền của vật trong nền được nới ra và làm mềm như art/space/build.py."""
    height = depth.shape[0]
    done = grow(depth, 5, 4.4)
    if 'canopy' in plan:
        rows = np.arange(height, dtype=np.float32) / height
        above = 1 - np.clip((rows - plan['canopy']) / .1, 0, 1)[:, None]
        done = done * (1 - above) + soft(cv2.dilate(depth, np.ones((11, 11))), 17) * above
    return done


# BiRefNet cắt vào mặt ở vài góc nghiêng, nhất là dưới gọng kính.
# Các mốc (hàng, cột) trên nửa trái 900 × 1350 bám theo mép ngoài
# của ảnh màu. Giữ cả điểm ảnh khử răng cưa rồi mới mờ dần ra nền.
PROFILE_EDGES = {
    26: [(828, 534.5), (833, 535), (837, 534.3), (838, 534.4), (840, 536), (842, 537.5), (846, 539.5), (848, 542)],
    27: [(752, 611), (755, 610.6), (759, 608.7), (760, 608.5), (762, 610.3), (765, 610.7), (769, 611.5), (771, 614)],
    23: [(684, 540), (688, 541), (690, 540.6), (695, 537.4), (697, 536.7), (699, 537.4), (701, 540.2), (704, 542.5)],
    28: [(601, 510), (605, 509), (608, 507.4), (610, 506.55), (612, 506),
         (613, 505.95), (614, 506.05), (615, 506.4), (616, 507.05),
         (617, 508), (619, 510.5), (622, 511.5), (625, 513)],
}


def retain_profile(edge, number):
    if number not in PROFILE_EDGES:
        return
    height, width = edge.shape
    rows, columns = np.asarray(PROFILE_EDGES[number]).T
    y = np.arange(height) * 1350 / height
    x = np.arange(width) * 900 / width
    band = (y >= rows[0]) & (y <= rows[-1])
    distance = x[None, :] - np.interp(y[band], rows, columns)[:, None]
    # Chỉ bổ sung dải hẹp phía trong đường viền, không đụng vào người còn lại.
    keep = np.clip(np.minimum(distance + 1, 12 - distance), 0, 1)
    edge[band] = np.maximum(edge[band], keep)


def main():
    models, source, proof = [Path(value) for value in sys.argv[1:4]]
    chosen = [int(value) for value in sys.argv[4:]] or list(SCENES)
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = 4
    depth_of, matte_of, patch = [onnxruntime.InferenceSession(str(models / (name + '.onnx')), options, providers=['CPUExecutionProvider']) for name in ('depth', 'matte', 'lama')]
    origin = {int(path.name.split('_')[0]): path for path in source.glob('*_*.JPG')}
    for number in chosen:
        plan, small = SCENES[number], Image.open(PHOTOS / f'bo-anh/pre-{number:02d}.webp').convert('RGB')
        size = (round(TALL * small.width / small.height), TALL)
        with Image.open(origin[number]) as full:
            full.draft('RGB', (WIDE * 2, WIDE * 3))
            large = full.convert('RGB').resize((WIDE, round(WIDE * 1.5)), Image.LANCZOS)
        # Cảnh 26 là tấm ảnh nền có sẵn của phần này (closing*.webp).
        if number != 26:
            large.save(PHOTOS / f'canh-{number:02d}.webp', quality=76, method=6)
        raw = cv2.resize(measure(depth_of, small), size, interpolation=cv2.INTER_CUBIC)
        middle = large.resize((size[0] * 3 // 2, TALL * 3 // 2), Image.LANCZOS)
        matte = cut_out(matte_of, middle)
        if 'solid' in plan:
            matte = np.maximum(matte, cv2.resize(np.clip((raw - plan['solid']) / .05, 0, 1), (middle.width, middle.height), interpolation=cv2.INTER_LINEAR))
        thin = cv2.resize(matte, size, interpolation=cv2.INTER_AREA)

        around = 1 - cv2.dilate((thin > .08).astype(np.uint8), np.ones((13, 13)))
        inside = cv2.erode((thin > .85).astype(np.uint8), np.ones((7, 7)))
        body = soft(fill(raw, inside), 5)
        # Chỗ thấy được hai bạn thì không có gì đứng trước họ, nên phần nền được vá ở đó luôn nằm phía sau.
        ground = shape(fill(raw, around), plan)
        ground = np.minimum(ground, 1 - soft(cv2.dilate(thin, np.ones((5, 5))), 2) * (1 - np.clip(body + .04, 0, 1)))
        wind, water = masks(small, thin, plan)
        back = Image.fromarray((np.clip(np.dstack([ground, wind, water]), 0, 1) * 255).round().astype(np.uint8))
        back.save(PHOTOS / f'canh-{number:02d}-sau.webp', quality=94, method=6)

        # Bóp viền vào một chút để không mang theo màu nền cũ quanh tóc.
        edge = np.clip((matte - .12) / .84, 0, 1)
        retain_profile(edge, number)
        pair = np.hstack([edge, cv2.resize(body, (middle.width, middle.height), interpolation=cv2.INTER_CUBIC)])
        pair = Image.fromarray((np.clip(pair, 0, 1) * 255).round().astype(np.uint8))
        pair.convert('RGB').save(PHOTOS / f'canh-{number:02d}-nguoi.webp', quality=86, method=6,
                                 lossless=number in PROFILE_EDGES)

        plate = backdrop(patch, large.resize((800, 1200), Image.LANCZOS), cv2.resize(matte, (800, 1200), interpolation=cv2.INTER_AREA))
        plate.save(PHOTOS / f'canh-{number:02d}-nen.webp', quality=74, method=6)

        view = Image.new('RGB', (size[0] * 5, TALL))
        view.paste(small.resize(size), (0, 0))
        view.paste(pair.resize((size[0] * 2, TALL)).convert('RGB'), (size[0], 0))
        view.paste(plate.resize(size), (size[0] * 3, 0))
        view.paste(back, (size[0] * 4, 0))
        view.resize((size[0] * 5 // 2, TALL // 2)).save(proof / f'canh-{number:02d}.png')
        level = float(np.median(body[inside > 0]))
        sizes = [f'{path.name} {path.stat().st_size // 1024}K' for path in sorted(PHOTOS.glob(f'canh-{number:02d}*.webp'))]
        print(number, 'độ gần của hai bạn', round(level, 2), *sizes, flush=True)


if __name__ == '__main__':
    main()
