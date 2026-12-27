# Prompt cho vật liệu các cảnh trong thiệp

Tạo bằng ImageGen của Codex, mỗi mục một ảnh. Lưu ảnh gốc vào `assets/generated/_raw/scenes/<tên>.png` (không đưa vào Git), rồi chạy `python art/scenes/build.py` để tách nền và thu nhỏ thành `assets/generated/scene-*.webp`.

Prompt chỉ mô tả giấy, lụa và hoa. Không đưa tên, ngày, địa điểm hay ảnh của hai bạn vào prompt.

Mép giấy xé (`scene-tear-sky`, `scene-tear-cream`) do `build.py` tự dựng, không cần ảnh gốc.

## Phong cách chung

Ghép vào đầu mọi prompt bên dưới.

```text
Shared style: luxury paper-craft / paper sculpture studio photograph for couture wedding stationery. Matte fine-art cotton paper, crisp die-cut edges, several stacked layers with soft realistic contact shadows between the layers, gentle diffused daylight from the upper left, elegant, airy, minimal, modern. Palette strictly limited to warm ivory #FFFDFB, powder blue #CFE0EC to dusty blue #A6C3DA, pale blush #F2D8D9 and a few dusty rose #E2B4BA accents; at most a hairline of champagne gold foil. No text, no letters, no logos, no people, no glitter, no saturated colours, not childish, not vintage, not watercolor.
Chroma rule (when asked for "flat green"): everything that is not the subject is ONE perfectly flat uniform solid pure green #00FF00, with no shadow, no gradient, no texture and no green reflections on the subject; edges stay crisp.
```

## arch

Dùng cho: `scene-arch`

```text
portrait 1024x1536. A symmetrical paper-cut archway portal seen perfectly straight on, made of four nested stacked paper layers stepping inwards: the outermost sheet is plain flat powder blue #CFE0EC paper and fills the picture completely out to all four edges, then a dusty blue layer, a pale blush layer and an ivory innermost layer with a hairline gold edge. Delicate die-cut leaves, tendrils and small sweet-pea blossoms grow out of the layers along both sides and over the top of the arch, asymmetrical and refined. The doorway opening itself is large (about 60% of the width, from the bottom edge up to 80% of the height, rounded arch top) and completely empty: fill it with flat green.
```

## arch2

Dùng cho: `scene-gate`

```text
portrait 1024x1536. Same idea and same framing but a different sheet: a single thick ivory paper wall that fills the picture to all four edges, with a large round (moon-gate) circular opening about 72% of the width centered slightly above the middle, rim made of three stacked paper rings (blush, powder blue, ivory), a sweeping spray of paper-cut blossoms and long leaves on the lower left and a smaller one on the upper right crossing the rim. The circular opening is empty: fill it with flat green.
```

## swallows

Dùng cho: `scene-swallow-blue, scene-swallow-ivory`

```text
landscape 1536x1024. Two separate paper-sculpture swallows in elegant gliding flight, seen from slightly above, long forked tails, layered cut-paper feathers, one dusty blue with ivory belly flying to the right, one ivory with pale blue wing tips flying to the left. Well separated from each other, nothing touching the image edges, on flat green.
```

## bough

Dùng cho: `scene-bough`

```text
landscape 1536x1024. One long graceful branch of paper-sculpture blossoms that enters from the left edge and reaches to the right and slightly downwards, tapering to fine tendrils; large layered paper magnolias and garden roses in ivory and pale blush near the left, small buds and slim dusty-blue leaves toward the tip. Very three-dimensional, curled petals. On flat green.
```

## foliage

Dùng cho: `scene-foliage`

```text
portrait 1024x1536. Paper-sculpture foliage growing upward from the bottom left corner: tall slim eucalyptus and fern leaves in powder blue and dusty blue, a few ivory ones, two half-open blush paper peonies low down. Leaves the upper right half empty. On flat green.
```

## blooms

Dùng cho: `scene-bloom-peony, -anemone, -rose, -hydrangea`

```text
square 1024x1024. A 2 x 2 arrangement of four separate paper-sculpture flowers seen from directly above, equal size, well separated, none touching: top left a many-petalled blush peony, top right a powder-blue anemone with an ivory centre, bottom left an ivory garden rose, bottom right a dusty-blue hydrangea-like cluster. On flat green.
```

## petals

Dùng cho: `scene-petals`

```text
landscape 1536x1024. A 4 x 2 arrangement of eight separate single flower petals, photorealistic soft velvety rose, magnolia and sweet-pea petals (not paper), each a different curl and viewing angle including edge-on and curled ones, delicate translucent veins, five in pale blush to dusty rose, two in ivory, one in very pale blue; equal size, well separated, none touching each other or the edges. On flat green.
```

## ribbon

Dùng cho: `scene-ribbon`

```text
landscape 1536x1024. One continuous wide satin ribbon in pale blush with soft pearly highlights that flows across the picture from the exact middle of the left edge to the exact middle of the right edge in one relaxed S wave with one gentle twist in the middle; at both edges the ribbon is horizontal, flat and the same width (about 11% of the picture height). On flat green.
```

## satin

Dùng cho: `scene-satin`

```text
square 1024x1024. No green here: a full-bleed close-up photograph of heavy duchess satin fabric in completely neutral light grey (no colour cast), soft diagonal folds with luminous highlights and smooth mid-grey shadows, even exposure, edge to edge.
```

## deckle

Dùng cho: `scene-letter-top, -mid, -end`

```text
portrait 1024x1536. One single sheet of thick handmade ivory cotton paper with natural soft deckled edges on all four sides, seen perfectly straight on, very subtle fibre texture, evenly lit, completely blank, filling about 92% of the picture. On flat green.
```

## cover

Dùng cho: `scene-cover`

```text
portrait 1024x1536. The front cover of a closed luxury guest book seen perfectly straight on: powder blue woven silk cloth, slightly rounded corners, a visible spine hinge groove along the left side, a hairline blind-embossed champagne gold frame, and in the middle an empty oval ivory paper plaque with a thin gold rim; a small spray of embossed tone-on-tone leaves under the plaque. The cover fills about 94% of the picture. On flat green.
```

## story-cafe

Dùng cho: `scene-cafe`

```text
square 1024x1024. A small elegant paper-sculpture still life seen from a gentle three-quarter front view: two paper coffee cups with saucers leaning towards each other, two thin curls of paper steam that meet and cross, one blush paper rose and two dusty-blue leaves at the base. Compact composition, centred, nothing touching the edges. On flat green.
```

## story-trip

Dùng cho: `scene-trip`

```text
square 1024x1024. A small elegant paper-sculpture still life: a stack of two little powder-blue and blush paper suitcases with ivory straps, a folded paper map unrolling beside them, one white paper aeroplane taking off above with a dashed curved paper-thread trail, two dusty-blue leaves at the base. Compact, centred, nothing touching the edges. On flat green.
```

## story-ring

Dùng cho: `scene-ring`

```text
square 1024x1024. A small elegant paper-sculpture still life: an open blush paper ring box lined with ivory paper, a slim champagne-gold ring with one clear stone standing in it, a loosened ribbon in dusty blue, one ivory paper magnolia and two leaves at the base. Compact, centred, nothing touching the edges. On flat green.
```

## garden

Dùng cho: `scene-garden`

```text
landscape 1536x1024. The bottom layer of a paper theatre: gentle overlapping paper hills in powder blue, dusty blue, pale blush and ivory stacked in five layers across the full width, with slim paper cypress trees, round topiary, a few tiny paper blossoms bushes and a small ivory garden pavilion with columns right of centre; everything sits in the lower 45% of the picture and runs off the left, right and bottom edges; the upper part is empty sky: flat green.
```

## buom-xanh

Dùng cho: `scene-butterfly-blue`. Nền trong suốt.

```text
One isolated paper butterfly on a genuinely transparent square canvas with alpha. Seen EXACTLY from above, perfectly left-right symmetrical, body straight on the vertical centre line, wings fully open and flat, both antennae pointing up. The complete silhouette fills about 88% of the width. Wings in powder blue #CFE0EC to dusty blue #A6C3DA, with ivory inner layers. Luxury paper-craft / paper sculpture, matte cotton paper, crisp die-cut edges, 3 stacked layers per wing with delicate die-cut lace veins, soft contact shadows between layers only, hairline champagne gold edge, elegant, no glitter, no text, no ground shadow. Preserve clean alpha around the silhouette and through open cutouts.
```

## buom-hong

Dùng cho: `scene-butterfly-pink`. Nền trong suốt.

```text
One isolated paper butterfly on a genuinely transparent square canvas with alpha. Seen EXACTLY from above, perfectly left-right symmetrical, body straight on the vertical centre line, wings fully open and flat, both antennae pointing up. The complete silhouette fills about 88% of the width. Wings in pale blush #F2D8D9 to dusty rose #D99BA8, with ivory inner layers. Luxury paper-craft / paper sculpture, matte cotton paper, crisp die-cut edges, 3 stacked layers per wing with delicate die-cut lace veins, soft contact shadows between layers only, hairline champagne gold edge, elegant, no glitter, no text, no ground shadow. Preserve clean alpha around the silhouette and through open cutouts.
```

## vuon-cao-tat-den

Dùng cho: `garden-dusk-tall-unlit`. Sửa từ `garden-dusk-tall`, giữ nguyên khung hình vì hai ảnh chồng khít lên nhau rồi mờ dần.

```text
Keep every object, position, size, framing, sky gradient and pastel colour exactly the same. Only change: every lantern and every string-light bulb is switched OFF (unlit paper/glass, no glow, no warm light spilled on nearby paper). Use the provided image as the edit target. This frame cross-fades into the source, so preserve the exact geometry, canvas aspect ratio, paper texture, silhouettes, and ambient light.
```

## vuon-ngang-tat-den

Dùng cho: `garden-dusk-wide-unlit`. Sửa từ `garden-dusk-wide`, giữ nguyên khung hình vì hai ảnh chồng khít lên nhau rồi mờ dần.

```text
Keep every object, position, size, framing, sky gradient and pastel colour exactly the same. Only change: every lantern and every string-light bulb is switched OFF (unlit paper/glass, no glow, no warm light spilled on nearby paper). Use the provided image as the edit target. This frame cross-fades into the source, so preserve the exact geometry, canvas aspect ratio, paper texture, silhouettes, and ambient light.
```

## Sổ lời chúc

Ảnh gốc là `guestbook-cover-wide`, `guestbook-cover-tall`, `guestbook-page`, `guestbook-ribbon`, `guestbook-ornament`; `python art/scenes/build.py guestbook` đổi tỉ lệ, làm nhẹ phần bị trang giấy che và xuất thành `scene-guestbook-*`. Ghép đoạn này vào đầu mỗi prompt của sổ, thay cho phong cách chung:

```text
Photorealistic luxury bookbinding, couture wedding stationery studio photograph seen EXACTLY from above, orthographic, no perspective, straight edges parallel to the image border, soft diffuse daylight from the upper left. Restrained, formal, symmetrical, quiet, timeless. Fine silk or linen bookcloth, thin champagne-gold foil lines, thick cotton paper. No text, no letters, no monogram, no logos, no people, no flowers lying around, no glitter, no stripes, no gingham, no cartoon, no bright saturated colours.
```

### cover-wide-b

Dùng cho: `scene-guestbook-cover-wide` (máy tính, máy tính bảng).

```text
Transparent product cutout placed horizontally, entire silhouette visible, 2:1 open bookbinding CASE laid perfectly flat. Exactly four square-looking outer corners with very small radii; thin smooth rounded board bevel. Both boards and exact center narrow recessed spine made of matching fine dusty-blue #A6C3DA to #7E9BB8 silk bookcloth. One continuous double rectangular champagne gold #D8C29D / #BFA374 fine foil frame runs around all four outside edges, very close to the outside, x=2% and y=2%, no additional frames, a minute engraved corner leaf at each outer corner. Especially straight horizontal and vertical foil rules. No leaves elsewhere, no pages, no ribbon, no mat, no hardware, no shadow; true alpha outside.
```

### cover-tall

Dùng cho: `scene-guestbook-cover-tall` (điện thoại).

```text
Isolated mobile right half of a couture open book case, silhouette exactly 4:3.9, true transparent outside. Precisely straight, tiny rounded outer corners. Dusty blue #A6C3DA to #7E9BB8 fine woven silk bookcloth, gentle soft bevel on top, right and bottom edges. On LEFT 7% only a slightly darker rounded vertical spine band and slim hinge groove. Delicate continuous double champagne gold #D8C29D / #BFA374 foil hairlines run near the top, right and bottom borders, ending along the spine in a quiet three-sided bracket. Tiny classical engraved flourishes near top-right and bottom-right only. A blank interior board, no paper, no ribbon, no cast shadow.
```

### page-a

Dùng cho: `scene-guestbook-page-wide`, `scene-guestbook-page-tall`.

```text
A single flat untouched warm white ivory #FFFDF9 cotton stationery sheet, aspect 0.92:1, straight square edges, full bleed edge to edge; no tabletop visible. Tiny pale-copper-champagne #D8C29D / #BFA374 single rule rectangular frame 4.5% in from each edge. Each corner has a miniature refined engraved botanical sprig with extremely fine sparse curves. Hairline only, perfectly straight frame. Huge completely blank nearly-white center with very faint natural cotton fibres. Luxurious pale paper, nearly uniform. No gutter, shadow, curl, lighting gradient, crease or edge shading.
```

### ribbon

Dùng cho: `scene-guestbook-ribbon`.

```text
Isolated single short straight narrow champagne-ivory-gold #D8C29D satin bookmark tail hanging vertically, a crisp clean V-cut swallowtail at the lower end, square-cut flat upper end, approximately 1:3.6 overall, gently luminous silk sheen, clean straight edges, only the faintest natural texture. Fill most of the height with room to crop. Nothing attached. True transparent background with no cast shadow.
```

### ornament

Dùng cho: `scene-guestbook-ornament`.

```text
Isolated elegant extra-thin horizontal classical champagne-gold #D8C29D / #BFA374 hot-foil divider on true transparent background, about 7:1 wide-to-high bounding box. A tiny center lozenge joins one mirrored fine-line leaf sprig on each side, extended with simple thin horizontal hairlines tapered at each tip. Center the axis and preserve clean symmetrical readable forms at 120px display width, with sparse strokes, a subtle foil glint and no cast shadow.
```
