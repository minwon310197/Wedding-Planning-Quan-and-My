"""Tách vật thể khỏi nền xanh lá, dùng chung cho art/envelope/build.py và art/scenes/build.py."""
import numpy as np
from PIL import Image
from scipy import ndimage


def lift(path):
    """Bỏ nền rồi trả lại màu thật cho mép. Lá và cuống thật bên trong giữ nguyên màu xanh của chúng."""
    rgb = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    excess = rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])
    back = np.median(rgb[excess > 190], axis=0)
    full = back[1] - max(back[0], back[2])
    alpha = 1 - np.clip((excess - 12) / (full - 40), 0, 1)
    solid = np.clip(alpha, .03, 1)[..., None]
    color = np.clip((rgb - (1 - solid) * back) / solid, 0, 255)
    # Ánh xanh của nền chỉ hắt lên phần sát mép: kéo xanh lá xuống ở đó thôi.
    rim = np.clip(ndimage.gaussian_filter((alpha < .98).astype(np.float32), 2.2) * 3, 0, 1)
    calm = np.minimum(color[..., 1], (color[..., 0] + color[..., 2]) / 2 + 5)
    color[..., 1] = color[..., 1] * (1 - rim) + calm * rim
    return Image.fromarray(np.dstack([color, alpha * 255]).round().astype(np.uint8), 'RGBA')
