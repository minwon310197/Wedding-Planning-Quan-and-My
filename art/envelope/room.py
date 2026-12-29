"""Dựng gian phòng phía sau phong bì bằng Blender (Cycles): vòm cửa đón nắng, sàn đá bóng và hai lớp rèm voan.

    blender -b -P art/envelope/room.py -- <thư-mục-xuất> <tall|wide> [lớp,lớp] [phần-trăm-cỡ] [số-mẫu]

Mỗi lớp là một ảnh EXR riêng có độ trong suốt và chiều sâu thật (tính bằng mét), để js/envelope-space.js dời từng lớp theo góc nhìn
mà phần bị che phía sau vẫn có hình. art/envelope/space.py ghép và nén các lớp này thành ảnh cho web.
Lớp room: phòng và cảnh ngoài vòm cửa. Lớp far: đôi rèm sâu trong phòng. Lớp near: đôi rèm sát ống kính.
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
import OpenImageIO as oiio
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
OUT, SHAPE = Path(args[0]).resolve(), args[1]
LAYERS = args[2].split(',') if len(args) > 2 else ['room', 'far', 'near']
PERCENT = int(args[3]) if len(args) > 3 else 100
SAMPLES = int(args[4]) if len(args) > 4 else 256
ROOT = Path(__file__).resolve().parents[2]

TALL = SHAPE == 'tall'
SIZE = (1080, 2160) if TALL else (1920, 1200)
EYE, HIGH, WALL = -6.0, 2.3, 6.0          # ống kính ở y = EYE, cao HIGH mét; bức tường vòm cửa ở y = WALL
FIELD = math.radians(50 if TALL else 38)  # góc nhìn theo bề dọc
half = lambda y: math.tan(FIELD / 2) * (y - EYE) * SIZE[0] / SIZE[1]   # nửa bề ngang khung nhìn ở chiều sâu y

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
RNG = np.random.default_rng(7)


# ---------- Vật liệu ----------
def material(name, build):
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    tree = made.node_tree
    tree.nodes.clear()
    out = tree.nodes.new('ShaderNodeOutputMaterial')
    tree.links.new(build(tree), out.inputs['Surface'])
    return made


def principled(color, rough=.6, **more):
    def build(tree):
        node = tree.nodes.new('ShaderNodeBsdfPrincipled')
        node.inputs['Base Color'].default_value = (*color, 1)
        node.inputs['Roughness'].default_value = rough
        for key, value in more.items():
            node.inputs[key.replace('_', ' ')].default_value = value
        return node.outputs['BSDF']
    return build


def voile(color, clear):
    """Voan mỏng: vừa cho nhìn xuyên, vừa ửng sáng khi nắng ở phía sau. Chỗ vải gấp nghiêng thì dày hơn."""
    def build(tree):
        add, link = tree.nodes.new, tree.links.new
        through, front, glass, body, whole, facing, ramp = (add('ShaderNode' + kind) for kind in
            ('BsdfTranslucent', 'BsdfDiffuse', 'BsdfTransparent', 'MixShader', 'MixShader', 'LayerWeight', 'MapRange'))
        for node in (through, front):
            node.inputs['Color'].default_value = (*color, 1)
        body.inputs['Fac'].default_value = .34
        link(through.outputs[0], body.inputs[1])
        link(front.outputs[0], body.inputs[2])
        facing.inputs['Blend'].default_value = .5
        link(facing.outputs['Facing'], ramp.inputs['Value'])
        ramp.inputs['To Min'].default_value = 1 - clear
        ramp.inputs['To Max'].default_value = 1
        link(ramp.outputs[0], whole.inputs['Fac'])
        link(glass.outputs[0], whole.inputs[1])
        link(body.outputs[0], whole.inputs[2])
        return whole.outputs[0]
    return build


def glow(image, power, white=0):
    def build(tree):
        picture, light = tree.nodes.new('ShaderNodeTexImage'), tree.nodes.new('ShaderNodeEmission')
        picture.image = image
        light.inputs['Strength'].default_value = power
        tree.links.new(picture.outputs['Color'], light.inputs['Color'])
        return light.outputs[0]
    return build


def marble(tree):
    add, link = tree.nodes.new, tree.links.new
    node, noise, ramp, place, wave = add('ShaderNodeBsdfPrincipled'), add('ShaderNodeTexNoise'), add('ShaderNodeValToRGB'), add('ShaderNodeTexCoord'), add('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = .55
    noise.inputs['Detail'].default_value = 9
    noise.inputs['Distortion'].default_value = 2.4
    link(place.outputs['Object'], noise.inputs['Vector'])
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = .47, .53
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (.83, .80, .78, 1), (.90, .88, .865, 1)
    link(noise.outputs['Fac'], ramp.inputs['Fac'])
    link(ramp.outputs['Color'], node.inputs['Base Color'])
    node.inputs['Roughness'].default_value = .13
    return node.outputs['BSDF']


PLASTER = material('plaster', principled((.875, .845, .815), .75))
TRIM = material('trim', principled((.90, .875, .85), .5))
GOLD = material('gold', principled((.83, .66, .40), .28, Metallic=1))
FLOOR = material('floor', marble)


# ---------- Hình khối ----------
def mesh(name, points, faces, stuff, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(map(float, p)) for p in points], [], faces)
    data.materials.append(stuff)
    if smooth:
        data.polygons.foreach_set('use_smooth', [True] * len(data.polygons))
    made = bpy.data.objects.new(name, data)
    scene.collection.objects.link(made)
    return made


def sheet(name, grid, stuff):
    """grid: mảng hàng x cột x 3."""
    rows, columns = grid.shape[:2]
    index = np.arange(rows * columns).reshape(rows, columns)
    faces = np.stack([index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]], -1).reshape(-1, 4).tolist()
    return mesh(name, grid.reshape(-1, 3), faces, stuff, True)


def box(name, low, high, stuff):
    x0, y0, z0 = low
    x1, y1, z1 = high
    points = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    made = mesh(name, points, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], stuff)
    bevel = made.modifiers.new('bevel', 'BEVEL')
    bevel.width, bevel.segments = .012, 3
    return made


def arch(middle, width, spring, depth0, depth1, profile, stuff, steps=72):
    """Viền chạy quanh ô cửa vòm: profile là các điểm (nới ra ngoài, nhô ra trước) của mặt cắt."""
    path = [(middle - width / 2, 0, -1, 0)] + [
        (middle - math.cos(a) * width / 2, spring + math.sin(a) * width / 2, -math.cos(a), math.sin(a)) for a in np.linspace(0, math.pi, steps)
    ] + [(middle + width / 2, 0, 1, 0)]
    grid = np.array([[(x + out * nx, depth0 - fore, z + out * nz) for out, fore in profile] for x, z, nx, nz in path])
    return sheet('arch', grid, stuff)


def wall(openings, width, spring, top, reach):
    """Bức tường có các ô cửa vòm: dựng từng dải dọc, đáy của dải là mép vòm."""
    xs = sorted({-reach, reach, *(m + s * width / 2 * math.cos(a) for m in openings for s in (1,) for a in np.linspace(0, math.pi, 97))})
    points, faces = [], []
    def base(x):
        for middle in openings:
            away = abs(x - middle)
            if away <= width / 2 + 1e-9:
                return spring + math.sqrt(max(0, (width / 2) ** 2 - away ** 2))
        return 0
    for a, b in zip(xs, xs[1:]):
        inside = any(abs((a + b) / 2 - m) < width / 2 for m in openings)
        low = (base(a), base(b)) if inside else (0, 0)
        start = len(points)
        points += [(a, WALL, low[0]), (b, WALL, low[1]), (b, WALL, top), (a, WALL, top)]
        faces.append((start, start + 1, start + 2, start + 3))
    return mesh('wall', points, faces, PLASTER)


def curtain(name, side, y, outer, inner, tie, tied, foot, top, stuff, folds=11, deep=.09, seed=0):
    """
    Một cánh rèm vén: phía trên xòe từ outer tới inner, thắt lại ở độ cao tie còn quãng tied rồi buông xuống xòe ra foot.
    Nếp vải dồn về chỗ thắt; giữa đỉnh và chỗ thắt vải trĩu xuống thành những vòng cung.
    """
    rng = np.random.default_rng(seed)
    tied, foot = -tied, -foot   # inner nằm phía trong outer nên bề rộng tính về phía giữa phòng là số âm
    U, V = 520, 640
    u = np.linspace(0, 1, U)[None, :].repeat(V, 0)
    z = np.linspace(top, -.02, V)[:, None].repeat(U, 1)
    drop = np.clip((top - z) / (top - tie), 0, 1)
    after = np.clip((tie - z) / tie, 0, 1)
    # Mép trong đi từ inner về outer theo một đường cong trĩu, sau chỗ thắt thì xòe nhẹ.
    sag = 1 - np.clip(1 - drop, 0, 1) ** .62
    spread = np.where(z < tie, tied + (foot - tied) * (1 - (1 - after) ** 1.8), (inner - outer) * (1 - sag) + tied * sag)
    waves = [(folds, 1, rng.uniform(0, 6.28)), (folds * 1.73, .42, rng.uniform(0, 6.28)), (folds * .47, .6, rng.uniform(0, 6.28)), (folds * 3.3, .13, rng.uniform(0, 6.28))]
    drift = .5 * np.sin(z * .9 + rng.uniform(0, 6)) + .3 * np.sin(z * 2.1 + rng.uniform(0, 6))
    warp = u + .012 * np.sin(u * 23 + z * 1.3) + .02 * drift * u * (1 - u)
    pinch = np.exp(-((z - tie) / .5) ** 2)
    size = deep * (.55 + .45 * np.clip(spread / (inner - outer), 0, 1.2)) * (1 - .55 * pinch)
    phase = sum(power * np.sin(warp * freq * 2 * math.pi + start + .25 * drift) for freq, power, start in waves)
    lean = sum(power * np.cos(warp * freq * 2 * math.pi + start + .25 * drift) for freq, power, start in waves)
    x = outer + warp * spread + lean * size * .28 * np.clip(u * (1 - u) * 8, 0, 1)
    depth = y - phase * size - .1 * pinch * np.sin(u * math.pi)
    # Vải vén sang bên thì mép dưới của mỗi vòng cung trĩu thấp hơn.
    height = z - .34 * (1 - drop) * drop * 4 * u ** 1.5 * (z > tie)
    made = sheet(name, np.stack([side * x, depth, height], -1), stuff)
    # Dây vén: một vòng lụa vàng nhạt ôm quanh chỗ thắt.
    a = np.linspace(0, 2 * math.pi, 90)
    ring = [[(side * (outer + tied / 2 + math.cos(t) * (-tied / 2 + .035 + .018 * math.cos(b))), y - math.sin(t) * (deep * 1.3 + .02 * math.cos(b)),
              tie + .05 * math.sin(b) - .05 * math.cos(t)) for b in np.linspace(0, 2 * math.pi, 14)] for t in a]
    knot = sheet(name + '-tie', np.array(ring), GOLD)
    return [made, knot]


# ---------- Dựng phòng ----------
WIDTH, SPRING = (4.4, 4.7) if TALL else (3.5, 3.3)
STEP = 5.7 if TALL else 5.0
centers = [i * STEP for i in ([-1, 0, 1] if TALL else [-2, -1, 0, 1, 2])]
TOP = 13.0
room = [wall(centers, WIDTH, SPRING, TOP, 16)]
for c in centers:
    room.append(arch(c, WIDTH, SPRING, WALL, WALL, [(0, -.75), (0, .05), (.05, .11), (.16, .11), (.19, .07), (.27, .07), (.31, .035), (.36, .035), (.36, 0)], TRIM))
    room.append(arch(c, WIDTH, SPRING, WALL, WALL, [(.202, .07), (.214, .082), (.236, .082), (.248, .07)], GOLD))
for c in [(a + b) / 2 for a, b in zip(centers, centers[1:])]:
    # Trụ áp tường giữa hai vòm, có chân và đầu cột.
    room += [box('pilaster', (c - .3, WALL - .16, .42), (c + .3, WALL, TOP), TRIM), box('foot', (c - .37, WALL - .23, 0), (c + .37, WALL, .42), TRIM)]
    room += [box('panel', (c - .2, WALL - .175, .8), (c + .2, WALL - .15, SPRING + WIDTH / 2 - .4), PLASTER)]
room.append(mesh('floor', [(-16, EYE - 4, 0), (16, EYE - 4, 0), (16, WALL + 9, 0), (-16, WALL + 9, 0)], [(0, 1, 2, 3)], FLOOR))
room.append(mesh('ceiling', [(-16, EYE - 4, TOP), (16, EYE - 4, TOP), (16, WALL, TOP), (-16, WALL, TOP)], [(3, 2, 1, 0)], PLASTER))

# Ngoài vòm cửa là khu vườn nơi hai bạn chụp ảnh cưới (phông của cảnh 27), ngả sáng và mờ xa như nhìn qua ống kính mở lớn.
view = bpy.data.images.load(str(ROOT / 'assets/photos/thiep-cuoi/canh-27-nen.webp'))
pixels = np.empty(len(view.pixels), np.float32)
view.pixels.foreach_get(pixels)
pixels = pixels.reshape(view.size[1], view.size[0], 4)
# Hàng điểm ảnh trên cùng sẽ được kéo dài lên thành trời cao, nên san phẳng dần về một màu để không có sọc.
blend = np.clip((np.arange(len(pixels)) / len(pixels) - .86) / .13, 0, 1)[:, None, None]
pixels += (pixels[-40:].mean((0, 1)) - pixels) * blend
view.pixels.foreach_set(pixels.ravel())
view.update()
view.pack()
garden = material('outside', glow(view, 1.12))
tree = garden.node_tree
picture, light = (next(n for n in tree.nodes if n.type == kind) for kind in ('TEX_IMAGE', 'EMISSION'))
haze = tree.nodes.new('ShaderNodeMix')
haze.data_type, haze.inputs[0].default_value = 'RGBA', .42
haze.inputs[7].default_value = (1.0, .955, .92, 1)
tree.links.new(picture.outputs['Color'], haze.inputs[6])
tree.links.new(haze.outputs[2], light.inputs['Color'])
TILE, LOW, UNDER = 7.4, .40, -.6    # bề ngang một tấm, mép dưới lấy trong ảnh, độ cao của mép ấy
FULL = 16.0                          # tấm cao tới đây, phần trên ảnh kéo dài màu trời
picture.extension = 'EXTEND'
for i in range(-3, 4):
    x0, x1 = (i - .5) * TILE, (i + .5) * TILE
    pane = mesh('outside', [(x0, WALL + 9, UNDER), (x1, WALL + 9, UNDER), (x1, WALL + 9, FULL), (x0, WALL + 9, FULL)], [(0, 1, 2, 3)], garden)
    uv = pane.data.uv_layers.new()
    # Bỏ phần hồ nước ở nửa dưới tấm ảnh; các ô kề nhau soi gương nên không lộ đường nối.
    for loop, at in zip(uv.data, [(0, LOW), (1, LOW), (1, LOW + (FULL - UNDER) / (TILE * 1.5)), (0, LOW + (FULL - UNDER) / (TILE * 1.5))]):
        loop.uv = at if i % 2 == 0 else (1 - at[0], at[1])
    pane.visible_shadow = False
    room.append(pane)

# Rèm. Lụa ngà, bên trái thoáng ửng hồng, bên phải thoáng ngả xanh, hợp với hai màu của cả tấm thiệp.
BLUSH, SKY = (.95, .885, .855), (.90, .915, .93)
drapes = {'far': [], 'near': []}
for side, color, seed in ((-1, BLUSH, 11), (1, SKY, 29)):
    thin, thick = material('voile', voile(color, .5)), material('silk', voile(color, .2))
    y = 1.6
    edge = half(y)
    drapes['far'] += curtain('far', side, y, edge * (1.02 if TALL else .74), edge * (.40 if TALL else .30), 2.5, .40, .72, 8.4 if TALL else 6.6, thin, 10, .11, seed)
    y = -2.2
    edge = half(y)
    drapes['near'] += curtain('near', side, y, edge * (1.16 if TALL else 1.08), edge * (.42 if TALL else .52), 1.62, .30 if TALL else .42, .46 if TALL else .66, 4.7 if TALL else 4.0, thick, 8, .06, seed + 3)


# ---------- Ánh sáng ----------
def lamp(name, at, look, size, power, color):
    light = bpy.data.lights.new(name, 'AREA')
    light.shape, light.size, light.size_y, light.energy, light.color = 'RECTANGLE', *size, power, color
    made = bpy.data.objects.new(name, light)
    made.location = at
    made.rotation_euler = Vector(np.subtract(look, at)).to_track_quat('-Z', 'Y').to_euler()
    made.visible_camera = False
    scene.collection.objects.link(made)


sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy, sun.data.angle, sun.data.color = 5.4, math.radians(3.2), (1, .89, .76)
sun.rotation_euler = (math.radians(-56), math.radians(0), math.radians(9))
scene.collection.objects.link(sun)
lamp('front', (-3.5, EYE - 1.5, 6.5), (0, 2, 2.4), (6, 5), 520, (1, .945, .90))
lamp('fill', (5, EYE + 1, 4), (0, 3, 2), (4, 5), 200, (.95, .97, 1))
lamp('top', (0, 1, 11.5), (0, 1.5, 0), (9, 9), 260, (1, .965, .93))
world = bpy.data.worlds.new('world')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (.93, .92, .95, 1)
world.node_tree.nodes['Background'].inputs[1].default_value = .4
scene.world = world

# ---------- Máy ảnh và kết xuất ----------
camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
camera.location, camera.rotation_euler = (0, EYE, HIGH), (math.radians(90), 0, 0)
camera.data.sensor_fit, camera.data.angle = 'VERTICAL', FIELD
camera.data.dof.use_dof, camera.data.dof.focus_distance, camera.data.dof.aperture_fstop = True, 4.0, .9
scene.collection.objects.link(camera)
scene.camera = camera

devices = bpy.context.preferences.addons['cycles'].preferences
devices.compute_device_type = 'OPTIX'
devices.get_devices()
for device in devices.devices:
    device.use = device.type == 'OPTIX'
render = scene.render
render.engine = 'CYCLES'
scene.cycles.device = 'GPU'
scene.cycles.samples, scene.cycles.use_denoising, scene.cycles.denoiser = SAMPLES, True, 'OPENIMAGEDENOISE'
scene.cycles.transparent_max_bounces, scene.cycles.transmission_bounces = 24, 10
render.resolution_x, render.resolution_y, render.resolution_percentage = *SIZE, PERCENT
render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
layer = scene.view_layers[0]
layer.use_pass_z = True
layer.cycles.denoising_store_passes = False
settings = render.image_settings
if hasattr(settings, 'media_type'):
    settings.media_type = 'MULTI_LAYER_IMAGE'
settings.file_format, settings.color_depth = 'OPEN_EXR_MULTILAYER', '16'

for name in LAYERS:
    for part, things in (('room', room), ('far', drapes['far']), ('near', drapes['near'])):
        for thing in things:
            thing.visible_camera = part == name
    render.filepath = str(OUT / f'{SHAPE}-{name}.exr')
    bpy.ops.render.render(write_still=True)
    # Bản .npy: đỏ, lục, lam (nhân sẵn độ đục), độ đục, chiều sâu tính bằng mét.
    parts = {}
    for i in range(oiio.ImageBuf(render.filepath).nsubimages):
        part = oiio.ImageBuf(render.filepath, i, 0)
        parts[part.spec().channelnames[0].split('.')[-2]] = part.get_pixels(oiio.FLOAT)
    pixels = np.dstack([parts['Combined'][..., :4], parts['Depth'][..., :1]])
    np.save(OUT / f'{SHAPE}-{name}.npy', pixels.astype(np.float32))
    print('XONG', render.filepath, pixels.shape, flush=True)
