"""Dựng ảnh cổng cho bìa thiệp web từ tấm nền in 60 x 90 cm chưa có chữ.

    python art/gate/build.py <nền-không-chữ.png|tif> [thư-mục-xuất] [mô-hình-chiều-sâu.onnx]

Xuất ra assets/photos/thiep-cuoi/:
- anh-cong-1080.webp, anh-cong-1440.webp: ảnh bìa cho điện thoại và máy tính, giữ nguyên bố cục 2:3 của bản in.
- anh-cong-quang.webp: phần nối dài hai bên cho màn hình rộng hơn ảnh. Ảnh được phản chiếu qua mép rồi mờ dần ra ngoài,
  nên tán hoa và mảng tường nối liền, không thấy mép ảnh. Khung này rộng 1.5 lần, cao 4/3 lần tấm ảnh.
- anh-cong-gio.webp: bản đồ cho js/gate.js. Đỏ: phần voan bay. Lục: tán hoa đung đưa. Lam: nơi nắng được phép lay động.
  Gương mặt, dáng người và bó hoa đều bằng 0 nên không bao giờ bị kéo lệch.
- anh-cong-sau.webp: bản đồ thứ hai cho js/gate.js. Đỏ: chiều sâu, sáng là gần. Lục: vùng tấm voan được bay tới, rộng hơn chính
  tấm voan một quãng để viền voan cũng gợn theo gió. Cần tệp mô hình Depth Anything V2 Small (onnx) làm tham số thứ ba;
  không có thì bỏ qua và giữ tệp cũ. Mỗi người được san về gần một mặt phẳng, nên khi ảnh chuyển góc thì gương mặt không đổi nét.
Mọi tọa độ dưới đây theo khung 1200 x 1800 của bản in.
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
W, H = 1200, 1800

GROOM = [(735, 62), (760, 55), (800, 68), (815, 95), (850, 135), (885, 150), (890, 180), (922, 190), (940, 290), (965, 380), (966, 430), (905, 470), (902, 540), (890, 620), (900, 760), (905, 860), (675, 860), (672, 700), (640, 500), (660, 470), (690, 440), (660, 380), (632, 330), (632, 290), (660, 245), (740, 232), (778, 290), (780, 350), (770, 390), (850, 370), (868, 330), (840, 215), (820, 165), (780, 110), (740, 85)]
BRIDE = [(480, 520), (500, 440), (545, 405), (600, 410), (635, 450), (640, 500), (675, 560), (680, 700), (680, 860), (430, 860), (437, 700), (385, 660), (378, 620), (400, 600), (480, 590), (500, 580)]
ARM = [(222, 540), (250, 530), (290, 575), (300, 640), (370, 700), (440, 660), (440, 720), (420, 770), (380, 790), (345, 770), (290, 690), (262, 620), (225, 600)]
BOUQUET = [(195, 425), (225, 405), (262, 418), (296, 445), (296, 500), (280, 540), (270, 650), (215, 650), (226, 560), (200, 510)]
DANCING = [
    [(480, 1190), (505, 1165), (545, 1170), (548, 1200), (556, 1140), (575, 1140), (570, 1190), (550, 1245), (555, 1290), (560, 1330), (600, 1440), (638, 1568), (418, 1568), (440, 1440), (490, 1320), (465, 1290), (465, 1240)],
    [(560, 1130), (570, 1120), (610, 1135), (680, 1175), (665, 1130), (680, 1105), (725, 1108), (735, 1170), (770, 1205), (778, 1300), (755, 1370), (755, 1568), (665, 1568), (655, 1340), (665, 1220), (600, 1165), (575, 1155)],
]
VEIL = [(182, 345), (330, 335), (430, 318), (600, 178), (735, 50), (765, 28), (805, 32), (850, 68), (930, 185), (955, 300), (982, 360), (982, 445), (925, 505), (962, 700), (985, 800), (985, 850), (150, 850), (108, 720), (132, 600), (152, 480), (160, 420)]
LEAVES = [
    [(0, 830), (250, 790), (450, 880), (600, 1000), (580, 1080), (440, 1120), (420, 1260), (380, 1320), (250, 1350), (0, 1480)],
    [(0, 1340), (120, 1380), (150, 1500), (345, 1540), (345, 1660), (400, 1720), (400, 1800), (0, 1800)],
    [(1000, 640), (1200, 600), (1200, 1420), (1110, 1420), (1050, 1000), (980, 900)],
    [(940, 1430), (1200, 1380), (1200, 1560), (960, 1560)],
    [(265, 1395), (380, 1440), (375, 1505), (300, 1505)],
]
GRASS = [(0, 1420), (1200, 1440), (1200, 1800), (0, 1800)]


def area(*shapes):
    sheet = np.zeros((H, W), np.uint8)
    for shape in shapes:
        cv2.fillPoly(sheet, [np.array(shape, np.int32)], 255, cv2.LINE_AA)
    return sheet.astype(np.float32) / 255


def blur(sheet, sigma):
    return cv2.GaussianBlur(sheet, (0, 0), sigma)


def rise(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def away_from_people():
    return cv2.distanceTransform((area(GROOM, BRIDE, ARM, BOUQUET, *DANCING) < .5).astype(np.uint8), cv2.DIST_L2, 5)


def loose(shape, away):
    """Voan được giữ ở bàn tay nâng và ở bó hoa, càng xa hai điểm đó càng bay. Sát người thì đứng yên."""
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    held = np.minimum(rise(30, 330, np.hypot(x - 775, y - 60)), rise(40, 190, np.hypot(x - 245, (y - 470) * .8)) * .75 + .25)
    return shape * rise(5, 46, away) * (.3 + .7 * held) * (1 - rise(760, 850, y))


def flutter_map():
    wide = cv2.dilate(area(VEIL), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (81, 81)))
    return loose(blur(wide, 30), away_from_people())


def wind_map():
    away = away_from_people()
    y = np.mgrid[0:H, 0:W][0].astype(np.float32)
    veil = loose(blur(area(VEIL), 9), away)
    leaves = blur(area(*LEAVES), 26) * rise(6, 60, away)
    light = np.maximum(blur(area(GRASS), 40), leaves) * rise(4, 40, away)
    light = np.maximum(light, (1 - rise(560, 760, y)) * rise(8, 80, away) * .55)
    return np.dstack([veil, leaves, light])


def depth_map(plate, model):
    """Nửa trên và nửa dưới là hai cảnh chụp khác nhau nên đo riêng, rồi nối ở dải hoa mờ giữa ảnh."""
    import onnxruntime
    session = onnxruntime.InferenceSession(model, providers=['CPUExecutionProvider'])
    photo = plate.resize((W, H), Image.LANCZOS)

    def measure(top, bottom):
        crop = photo.crop((0, top, W, bottom))
        scale = 770 / max(crop.size)
        size = [round(side * scale / 14) * 14 for side in crop.size]
        pixels = (np.asarray(crop.resize(size, Image.LANCZOS)).astype(np.float32) / 255 - [.485, .456, .406]) / [.229, .224, .225]
        found = session.run(None, {'pixel_values': pixels.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
        low, high = np.percentile(found, [1, 99])
        return cv2.resize(np.clip((found - low) / (high - low), 0, 1), (W, bottom - top), interpolation=cv2.INTER_CUBIC)

    upper, lower = np.zeros((H, W), np.float32), np.zeros((H, W), np.float32)
    upper[:884], upper[884:] = measure(0, 884), .5
    lower[816:], lower[:816] = measure(816, H), .1
    couple = upper > .3
    upper = np.where(couple, .62 + (upper - .55) * .16, upper * .5)
    # Hai bạn đang khiêu vũ đứng ở khoảng giữa, tán hoa và bụi cây sát ống kính là lớp gần nhất.
    lower = np.where(area(*DANCING) > .5, .46, lower * .92)
    share = rise(790, 960, np.mgrid[0:H, 0:W][0].astype(np.float32))
    depth = upper * (1 - share) + lower * share
    # Nới lớp gần ra một chút rồi làm mềm mép, để viền tóc và voan đi cùng người chứ không dính lại nền.
    # Mép mềm càng rộng thì lối đi và bãi cỏ sau lưng hai bạn càng bị uốn cong khi ống kính tiến vào.
    return blur(cv2.dilate(depth.astype(np.float32), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))), 2.4)


def side_glow(plate):
    width, height, pad = 480, 720, 120
    photo = np.asarray(plate.resize((width, height), Image.LANCZOS)).astype(np.float32)
    # Khu vườn: cành lá soi gương ra ngoài mép. Mảng tường phía trên: kéo dài cột màu sát mép, vì soi gương sẽ tạo ra hình thoi.
    garden = cv2.copyMakeBorder(photo, pad, pad, pad, pad, cv2.BORDER_REFLECT)
    edge = photo.copy()
    edge[:, :10], edge[:, -10:] = photo[:, :10].mean(1, keepdims=True), photo[:, -10:].mean(1, keepdims=True)
    wall = cv2.copyMakeBorder(edge, pad, pad, pad, pad, cv2.BORDER_REPLICATE)
    wall = cv2.GaussianBlur(wall, (0, 0), sigmaX=1, sigmaY=7)
    rows = np.arange(height + 2 * pad, dtype=np.float32)
    share = np.clip((rows - pad - height * .4) / (height * .12), 0, 1)[:, None, None]
    wide = wall * (1 - share) + garden * share
    sigmas = [1.2, 3.5, 8, 16, 26]
    layers = [blur(wide, sigma) for sigma in sigmas]
    away = np.abs(np.arange(wide.shape[1]) - wide.shape[1] / 2 + .5) / (width / 2)
    # Sát mép ảnh thì nét gần như ảnh thật, ra tới mép màn hình thì chỉ còn màu. Phần nằm sau tấm ảnh không ai thấy nên để mờ hẳn.
    level = np.where(away < .8, 4, np.interp(away, [.8, 1, 1.07, 1.18, 1.5], [0, .6, 2, 3, 4]))
    level = np.broadcast_to(cv2.GaussianBlur(level.astype(np.float32)[None], (0, 0), 3), wide.shape[:2])
    out = np.zeros_like(wide)
    for i, layer in enumerate(layers):
        out += layer * np.clip(1 - np.abs(level - i), 0, 1)[..., None]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def main():
    plate = Image.open(sys.argv[1]).convert('RGB')
    out = Path(sys.argv[2] if len(sys.argv) > 2 else Path(__file__).resolve().parents[2] / 'assets/photos/thiep-cuoi')
    for width, quality in ((1080, 82), (1440, 84)):
        plate.resize((width, width * 3 // 2), Image.LANCZOS).save(out / f'anh-cong-{width}.webp', quality=quality, method=6)
    side_glow(plate).save(out / 'anh-cong-quang.webp', quality=72, method=6)
    wind = cv2.resize(np.clip(wind_map(), 0, 1), (240, 360), interpolation=cv2.INTER_AREA)
    Image.fromarray((wind * 255).round().astype(np.uint8)).save(out / 'anh-cong-gio.webp', quality=92, method=6)
    if len(sys.argv) > 3:
        depth = depth_map(plate, sys.argv[3])
        sheet = cv2.resize(np.clip(np.dstack([depth, flutter_map(), depth]), 0, 1), (600, 900), interpolation=cv2.INTER_AREA)
        Image.fromarray((sheet * 255).round().astype(np.uint8)).save(out / 'anh-cong-sau.webp', quality=90, method=6)
    for path in sorted(out.glob('anh-cong-*.webp')):
        print(path.name, Image.open(path).size, path.stat().st_size)


if __name__ == '__main__':
    main()
