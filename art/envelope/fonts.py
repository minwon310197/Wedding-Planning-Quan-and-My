"""Cắt phông cho màn mở thiệp để tên hai bạn hiện ngay, không chờ tải cả bộ chữ.

Chạy từ thư mục gốc:  python art/envelope/fonts.py   (cần fonttools và brotli)
Đổi tên cô dâu chú rể thì sửa NAMES rồi chạy lại. Chữ không có trong bản cắt
tự lấy từ bộ Pinyon Script đầy đủ, nên quên chạy lại cũng không hỏng chữ.
Đường nét "Q & M" in ra màn hình là phần <g class="mono"> của màn chờ trong thiep-cuoi.html.
"""
from pathlib import Path
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

FONTS = Path('assets/fonts')
NAMES = 'Nguyễn Minh Quân Nguyễn Châu Trà My Q M'


def cut(source, target, text):
    font = TTFont(FONTS / source)
    wanted = sorted({ord(c) for c in text} & set(font.getBestCmap()))
    options = Options()
    options.flavor = 'woff2'
    options.hinting = False
    options.layout_features = ['kern', 'liga', 'calt', 'mark', 'ccmp']
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=wanted)
    subsetter.subset(font)
    font.flavor = 'woff2'
    font.save(FONTS / target)
    print(target, (FONTS / target).stat().st_size, 'byte', ','.join(f'U+{c:04X}' for c in wanted))


def outline(font, char, scale, x, y):
    pen = SVGPathPen(font.getGlyphSet(), ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
    glyph = font.getGlyphSet()[font.getBestCmap()[ord(char)]]
    glyph.draw(TransformPen(pen, (scale, 0, 0, -scale, x, y)))
    return pen.getCommands(), glyph.width * scale


cut('pinyon-script-latin-400-normal.woff2', 'pinyon-names-latin.woff2', NAMES)
cut('pinyon-script-vietnamese-400-normal.woff2', 'pinyon-names-vietnamese.woff2', NAMES)
cut('cormorant-garamond-latin-wght-italic.woff2', 'cormorant-ampersand.woff2', '&')

script = TTFont(FONTS / 'pinyon-script-latin-400-normal.woff2')
serif = TTFont(FONTS / 'cormorant-garamond-latin-wght-italic.woff2')
x = 0
for font, char, size, gap in ((script, 'Q', 74, 3), (serif, '&', 40, 5), (script, 'M', 74, 0)):
    path, advance = outline(font, char, size / font['head'].unitsPerEm, x, 0)
    print(char, round(x, 1), round(advance, 1), path)
    x += advance + gap
