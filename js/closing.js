/*
 * Lời cảm ơn: cứ năm giây đổi sang một cảnh ảnh cưới khác, cảnh nào cũng là một không gian ba chiều.
 * - Mỗi cảnh là một ảnh đôi trong album pre-wedding, tách thành hai lớp bằng art/space/closing.py: hai bạn (canh-NN-nguoi.webp) đứng trước
 *   phông nền đã vá phần sau lưng (canh-NN-nen.webp). Nhờ vậy góc nhìn dời đi mà cây, cột, rèm sau lưng không bị kéo méo quanh viền người.
 *   Bản đồ canh-NN-sau.webp của phông nền: đỏ là gần xa, lục là chỗ gió lay được (lá, hoa, rèm), lam là mặt nước.
 * - Mỗi cảnh có đường máy quay riêng (move), nắng riêng (sun) và những hạt riêng (air): đom đóm, cánh hoa, bụi nắng, đốm sáng, giọt nước.
 *   Hạt nào cũng có chỗ đứng gần hay xa thật sự, nên bay ra sau lưng hai bạn thì bị che, bay sát ống kính thì to và mờ.
 *   Lớp hai bạn di chuyển như một mặt phẳng để giữ nguyên tỉ lệ gương mặt khi máy quay thay đổi góc nhìn.
 * - Cảnh mới tới theo một làn gió quét chéo từ phải sang trái, mép mềm. Ảnh luôn đúng màu của nó: không phủ trắng, không để tối.
 * - Chỉ giữ cảnh đang xem và cảnh kế tiếp trong máy. Phần này ra khỏi màn hình, thẻ trình duyệt bị ẩn hay đang mở hộp thoại thì đồng hồ dừng.
 * - Chủ thiệp đổi ảnh cuối trong trình soạn, máy không có WebGL2, khách bật tiết kiệm dữ liệu hay ?calm=1 thì chỉ có tấm ảnh đứng yên.
 */
'use strict';
window.ClosingScenes = (() => {
  const calm = window.MotionChoice
  const PHOTOS = './assets/photos/thiep-cuoi/', PETALS = './assets/generated/scene-petals.webp'
  // HOLD: từ lúc một cảnh bắt đầu hiện tới lúc cảnh kế tiếp bắt đầu hiện. FADE: quãng cảnh mới lướt qua tới khi phủ kín cảnh cũ.
  const HOLD = 5, FADE = 1.8, LIFE = HOLD + FADE
  // Bốn ảnh của một cảnh nằm ở ô 0..3, của cảnh kế tiếp ở ô 4..7.
  const SHEETS = ['photo', 'map', 'pair', 'plate'], PETAL = 8, SPARE = 9, SOUGHT = 10
  const LEVELS = [{ sharp: 2, steps: 22 }, { sharp: 1.5, steps: 18 }, { sharp: 1.1, steps: 14 }, { sharp: .8, steps: 9 }]

  /*
   * Tọa độ trong ảnh đi từ 0 tới 1, gốc ở góc trên bên trái.
   * pair: khung bao quanh hai bạn. faces: các vòng tròn [x, y, bán kính] quanh gương mặt, để hoa của trang không bay ngang.
   * far: ảnh được phóng tối đa bao nhiêu lần so với mức vừa kín khung, để cảnh rộng vẫn rộng. Chỉ tính trên màn hình lớn; điện thoại luôn vào gần để thấy rõ mặt.
   * focus: độ gần của hai bạn; góc nhìn xoay quanh lớp này nên hai bạn gần như đứng yên.
   * move: [đầu, cuối] của máy quay. x, y là quãng dời theo bề ngang và bề dọc khung nhìn, into là quãng tiến vào, zoom là phóng cả khung.
   * sun: [x, y, độ mạnh, tầm với] của chùm nắng. dapple: nắng lay trên lá.
   * air: các lớp hạt. zone là vùng [trái, trên, phải, dưới], deep là [xa nhất, gần nhất], trên 1 là ở trước cả vật gần nhất.
   */
  const SCENES = [
    {
      name: '26', pair: [.44, .59, .68, .87], faces: [[.465, .635, .06], [.612, .606, .06]], focus: .27, dapple: .3,
      move: { x: [.022, -.028], y: [.012, -.008], into: [.13, .3], zoom: [1, 1] },
      air: [
        { kind: 'firefly', count: 22, zone: [.5, .56, 1, .76], deep: [.12, .62] },
        { kind: 'firefly', count: 7, zone: [.16, .62, .56, .8], deep: [.3, .8] },
        { kind: 'petal', count: 12, zone: [.1, .4, .95, .96], deep: [.35, 1.15], tint: 0 }
      ]
    },
    {
      name: '28', pair: [.30, .39, .76, .90], faces: [[.39, .445, .07], [.61, .43, .07]], focus: .29, dapple: .34,
      move: { x: [-.05, .045], y: [-.012, .012], into: [.05, .16], zoom: [1, 1] }, sun: [.05, .02, .16, 1.1],
      air: [
        { kind: 'petal', count: 26, zone: [-.1, .1, 1.1, 1], deep: [.12, 1.3], tint: .85 },
        { kind: 'bokeh', count: 7, zone: [0, .3, 1, .95], deep: [1.05, 1.5], glow: .13 }
      ]
    },
    {
      name: '17', pair: [.16, .38, .92, .95], faces: [[.5, .445, .07], [.61, .44, .07]], focus: .67,
      move: { x: [.05, -.035], y: [.01, -.01], into: [.17, .05], zoom: [1, 1] }, sun: [.05, .18, .3, 1.5],
      air: [
        { kind: 'dust', count: 60, zone: [.05, .2, .95, .95], deep: [.15, 1.2] },
        { kind: 'bokeh', count: 6, zone: [.0, .25, .6, .9], deep: [.95, 1.45], glow: .1 }
      ]
    },
    {
      name: '23', pair: [.30, .46, .79, .95], faces: [[.45, .55, .07], [.65, .51, .07]], focus: .71, dapple: .2,
      move: { x: [-.035, .035], y: [.05, -.03], into: [.04, .17], zoom: [1, 1] }, sun: [1.02, .12, .14, 1.2],
      air: [
        { kind: 'petal', count: 22, zone: [-.1, .3, 1.1, 1], deep: [.2, 1.35], tint: .1 },
        { kind: 'bokeh', count: 6, zone: [.1, .5, 1, 1], deep: [1.05, 1.5], glow: .15 }
      ]
    },
    {
      name: '07', pair: [.20, .40, .84, .95], faces: [[.34, .51, .07], [.7, .44, .07]], focus: .49, dapple: .22,
      move: { x: [.03, -.03], y: [-.02, .02], into: [0, .2], zoom: [1, 1] },
      air: [
        { kind: 'firefly', count: 40, zone: [0, .3, 1, .98], deep: [.16, 1.1] },
        { kind: 'bokeh', count: 7, zone: [0, .4, 1, 1], deep: [1.1, 1.5], glow: .11 }
      ]
    },
    {
      name: '22', pair: [.10, .25, .82, .92], faces: [[.4, .37, .07], [.71, .35, .07]], focus: .5, dapple: .2,
      move: { x: [-.04, .04], y: [.015, -.015], into: [.16, .04], zoom: [1, 1] }, sun: [.38, .16, .1, .9],
      air: [
        { kind: 'petal', count: 20, zone: [-.1, .15, 1.1, 1], deep: [.15, 1.3], tint: 0 },
        { kind: 'dust', count: 26, zone: [.05, .2, .95, .9], deep: [.2, 1.2] }
      ]
    },
    {
      name: '27', far: 1.2, pair: [.53, .53, .77, .77], faces: [[.57, .575, .04], [.69, .56, .04]], focus: .24, dapple: .3,
      move: { x: [.045, -.04], y: [-.02, .015], into: [.24, .08], zoom: [1, 1] },
      air: [
        { kind: 'drop', count: 46, zone: [.16, .4, .28, .68], deep: [.24, .26] },
        { kind: 'glint', count: 34, zone: [.02, .575, .56, .8], deep: [.2, .3] },
        { kind: 'petal', count: 14, zone: [0, .3, 1.1, 1], deep: [.15, 1.25], tint: .7 }
      ]
    },
    {
      name: '29', pair: [.15, .24, .85, 1], faces: [[.47, .39, .08], [.6, .32, .08]], focus: .65, dapple: .36,
      move: { x: [-.045, .04], y: [.02, -.012], into: [.03, .15], zoom: [1, 1] }, sun: [.98, .04, .16, 1.1],
      air: [
        { kind: 'dust', count: 36, zone: [0, .15, 1, .95], deep: [.1, 1.15] },
        { kind: 'petal', count: 14, zone: [-.1, .1, 1.1, 1], deep: [.15, 1.3], tint: .35 }
      ]
    },
    {
      name: '09', pair: [0, .32, .87, .97], faces: [[.54, .365, .07], [.52, .57, .07]], focus: .65, dapple: .36,
      move: { x: [.045, -.04], y: [-.02, .02], into: [.03, .16], zoom: [1, 1] }, sun: [.9, .1, .13, 1],
      air: [
        { kind: 'petal', count: 20, zone: [-.1, .15, 1.1, 1], deep: [.25, 1.3], tint: .55 },
        { kind: 'bokeh', count: 8, zone: [0, .2, 1, .8], deep: [1.05, 1.5], glow: .13 }
      ]
    },
    {
      name: '05', pair: [0, .32, .84, .97], faces: [[.59, .44, .07], [.66, .38, .07]], focus: .74, dapple: .26,
      move: { x: [-.04, .045], y: [.012, -.018], into: [.14, .03], zoom: [1, 1] }, sun: [.62, .1, .13, 1],
      air: [
        { kind: 'dust', count: 34, zone: [0, .15, 1, .9], deep: [.15, 1.2] },
        { kind: 'petal', count: 15, zone: [-.1, .1, 1.1, 1], deep: [.2, 1.3], tint: 0 }
      ]
    },
    {
      name: '15', pair: [0, .34, .87, .91], faces: [[.43, .46, .07], [.59, .4, .07]], focus: .67, dapple: .34,
      move: { x: [.04, -.04], y: [.03, -.02], into: [.04, .17], zoom: [1, 1] }, sun: [.2, .02, .13, 1.1],
      air: [
        { kind: 'firefly', count: 13, zone: [0, .4, 1, .95], deep: [.2, 1.1] },
        { kind: 'petal', count: 18, zone: [-.1, .2, 1.1, 1], deep: [.25, 1.3], tint: .3 }
      ]
    },
    {
      name: '03', pair: [.03, .31, .91, .97], faces: [[.44, .39, .07], [.53, .355, .07]], focus: .71,
      move: { x: [-.035, .035], y: [-.02, .02], into: [.02, .16], zoom: [1, 1] },
      air: [
        { kind: 'petal', count: 24, zone: [-.1, .1, 1.1, 1], deep: [.15, 1.35], tint: 0 },
        { kind: 'dust', count: 20, zone: [0, .55, 1, .95], deep: [.3, 1.2] }
      ]
    }
  ]

  const NOISE = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}`
  // Lớp hai bạn là một ảnh đen trắng gồm hai nửa: nửa trái là viền tách, nửa phải là chiều sâu.
  const PAIR = `
vec2 matteAt(vec2 at) { return vec2(clamp(at.x, .008, .992) * .5, at.y); }
vec2 bodyAt(vec2 at) { return vec2(clamp(at.x, .004, .996) * .5 + .5, at.y); }`
  const SUBJECT = `
vec2 subjectAt(vec2 at, vec2 core, vec4 eye) {
  return core + (at - core) * (1. - eye.w * eye.z);
}`
  /* Dải màu theo năm mốc, như linear-gradient của CSS: màu đã nhân sẵn độ đậm. */
  const VEIL = `
uniform vec4 wash[5];
uniform float washAt[5], shade[5], shadeAt[5], veiled, across;
float climb(float at, float from, float to) { return clamp((at - from) / max(1e-5, to - from), 0., 1.); }
vec4 washOn(vec2 p) {
  float t = mix(p.y, p.x, across);
  vec4 tone = wash[0];
  for (int i = 1; i < 5; i++) tone = mix(tone, wash[i], climb(t, washAt[i - 1], washAt[i]));
  return tone * veiled;
}
float shadeOn(vec2 p) {
  float seen = shade[0];
  for (int i = 1; i < 5; i++) seen = mix(seen, shade[i], climb(p.y, shadeAt[i - 1], shadeAt[i]));
  return mix(1., seen, veiled);
}`
  /*
   * Lượt vẽ đầu: chỉ dò xem mỗi tia nhìn chạm lớp nào, ghi vào một tấm nhỏ bằng hai số 8 bit (cảnh đang xem ở rg, cảnh kế tiếp ở ba).
   * Bản đồ sâu chỉ rộng 600 điểm, nên dò theo từng điểm ảnh của màn hình lớn thì tốn gấp nhiều lần mà hình không khác.
   */
  const seeker = kit => `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D map0, map1;
uniform vec4 view0, view1, eye0, eye1;
uniform vec2 core0, core1;
uniform float mixing, steps;
in vec2 spot;
out vec4 color;
${kit.MARCH}
vec2 depthOf(sampler2D map, vec4 view, vec4 eye, vec2 core) {
  vec2 at = view.xy + spot * view.zw;
  // Ngoài mép ảnh thì không có gì để dò.
  if (at.x < -.01 || at.y < -.01) return vec2(0.);
  float layer = seek(map, at, core, eye.xy, eye.z, eye.w, steps);
  float whole = floor(clamp(layer, 0., 1.) * 65535. + .5), high = floor(whole / 256.);
  return vec2(high, whole - high * 256.) / 255.;
}
void main() {
  color = vec4(depthOf(map0, view0, eye0, core0), mixing > 0. ? depthOf(map1, view1, eye1, core1) : vec2(0.));
}`
  const picture = kit => `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D photo0, map0, pair0, plate0, photo1, map1, pair1, plate1, sought;
uniform vec4 view0, view1, eye0, eye1, sun0, sun1;
uniform vec3 more0, more1;
uniform vec2 core0, core1;
uniform float mixing, time;
in vec2 spot;
out vec4 color;
${NOISE}
${kit.MARCH}
${VEIL}
${PAIR}
${SUBJECT}
float edge(vec4 view, vec2 soft) {
  vec2 at = view.xy + spot * view.zw;
  return smoothstep(0., soft.x, at.x) * smoothstep(0., soft.y, at.y);
}
/* view: ô nhìn trên ảnh. eye: dời ngang, dời dọc, tiến vào, lớp đứng yên. more: mép mờ bên trái, mép mờ phía trên, nắng lay trên lá. */
/* Lớp mà tia nhìn chạm tới, đọc từ lượt vẽ đầu và pha mềm giữa bốn điểm kề nhau. */
float layerOf(vec4 part) {
  ivec2 size = textureSize(sought, 0), most = size - 1;
  vec2 p = vec2(spot.x, 1. - spot.y) * vec2(size) - .5, f = fract(p);
  ivec2 a = ivec2(floor(p)), b = min(a + 1, most);
  a = max(a, ivec2(0));
  return mix(mix(dot(texelFetch(sought, a, 0), part), dot(texelFetch(sought, ivec2(b.x, a.y), 0), part), f.x),
    mix(dot(texelFetch(sought, ivec2(a.x, b.y), 0), part), dot(texelFetch(sought, b, 0), part), f.x), f.y);
}
const vec2 WHOLE = vec2(256., 1.) * 255. / 65535.;
struct Layers { vec3 ground, pair; float shown, cover; };
Layers scene(sampler2D photo, sampler2D map, sampler2D pair, sampler2D plate, vec4 view, vec4 eye, vec2 core, vec4 sun, vec3 more, mat2 grain, vec4 part) {
  float cover = edge(view, more.xy);
  // Chỗ ảnh đã tan hẳn vào nền chữ thì không có gì để vẽ.
  if (cover <= 0.) return Layers(vec3(0.), vec3(0.), 0., 0.);
  vec2 at = view.xy + spot * view.zw, dx = grain[0] * view.zw, dy = grain[1] * view.zw;
  // Tọa độ của cả lớp người dùng chung một phép phóng. Bản đồ chỉ quyết định che khuất ở mép tóc, áo và phong cảnh.
  vec2 stand = subjectAt(at, core, eye);
  float zoom = 1. - eye.w * eye.z, matte = textureLod(pair, matteAt(stand), 0.).r;
  vec3 people = textureGrad(photo, stand, dx * zoom, dy * zoom).rgb;
  // Hai bạn che kín phông nền ở đây thì khỏi dựng phần phông phía sau.
  if (matte > .997) return Layers(people, people, 1., cover);
  vec3 hit = land(map, at, core, eye.xy, eye.z, eye.w, layerOf(part));
  vec2 here = hit.xy, p = vec2(here.x, here.y * 1.5);
  vec2 live = textureLod(map, here, 0.).gb;
  if (live.x > .02) {
    // Gió đi qua thành từng đợt chậm. Chỗ sắp lấy màu mà không phải lá thì độ lệch thu về 0, nên tường, cột và người đứng yên.
    float gust = .65 + .35 * sin(time * .5 + p.x * 2.6 - p.y * 1.7);
    vec2 sway = vec2(sin(p.y * 9. + time * 1.05 + sin(p.x * 5.)) + .45 * sin(p.x * 19. - time * 1.7 + p.y * 7.), .55 * cos(p.x * 11. + time * 1.25)) * .0027 * gust * live.x;
    here += sway * smoothstep(.1, .8, textureLod(map, here + sway * 2., 0.).g);
  }
  if (live.y > .02) here += vec2(sin(p.y * 210. - time * 2.4 + 3. * sin(p.x * 21. + time * .7)), .4 * sin(p.x * 60. + p.y * 90. - time * 1.8)) * .0019 * live.y;
  // Phông nền. Chỗ vốn bị hai bạn che thì lấy từ bản đã vá.
  vec3 tone = mix(textureGrad(photo, here, dx, dy).rgb, textureGrad(plate, here, dx, dy).rgb, smoothstep(.015, .16, textureLod(pair, matteAt(here), 3.).r));
  if (live.x * more.z > .002) tone *= 1. + live.x * more.z * (cloud(p * 6.5 + vec2(time * .18, -time * .1)) * .62 + cloud(p * 15. - time * .17) * .38 - .46);
  if (sun.z > 0.) {
    // Chùm nắng nằm giữa ống kính và phông nền: vật ở xa bị nắng phủ nhiều, vật ở gần đứng trước chùm nắng.
    vec2 ray = (at - sun.xy) * vec2(1., 1.5);
    float turn = atan(ray.y, ray.x), far = length(ray);
    float beam = smoothstep(.38, .92, cloud(vec2(turn * 6.5 + time * .06, time * .09)) * .64 + cloud(vec2(turn * 15. - time * .08, 4.)) * .36);
    tone += vec3(1., .87, .64) * beam * sun.z * smoothstep(sun.w, .05, far) * (1. - .8 * hit.z) * (1. - .55 * dot(tone, vec3(.3, .59, .11)));
  }
  float body = textureLod(pair, bodyAt(stand), 0.).r;
  float occluded = smoothstep(.16, .26, hit.z - body) * (1. - smoothstep(.55, .9, matte));
  return Layers(min(tone, 1.), people, matte * (1. - occluded), cover);
}
/* Màu và độ phủ của trọn một cảnh. */
vec4 whole(Layers made) {
  return vec4(mix(made.ground, made.pair, made.shown) * made.cover, made.cover);
}
const vec4 FIRST = vec4(WHOLE, 0., 0.), SECOND = vec4(0., 0., WHOLE);
void main() {
  // Hai cảnh chỉ được vẽ ở nơi thấy chúng, nên độ mịn của ảnh phải tính trước khi rẽ nhánh.
  mat2 grain = mat2(dFdx(spot), dFdy(spot));
  float open = -1.;
  const float SOFT = .26, WAVE = .07;
  if (mixing > 0.) {
    // Một làn gió quét chéo từ góc trên bên phải, mép mềm ở phong cảnh.
    float left = max(0., -view1.x / view1.z), pass = mix(mixing, smoothstep(0., 1., mixing), .6);
    open = pass * (1. + SOFT + 2. * WAVE) - WAVE - (1. - spot.x) / (1. - left) * .84 - spot.y * .16;
  }
  float turn = open > -WAVE ? smoothstep(0., SOFT, open + WAVE * (cloud(spot * vec2(7., 5.)) * 2. - 1.)) : 0.;
  vec4 tint;
  if (turn <= 0.) {
    tint = whole(scene(photo0, map0, pair0, plate0, view0, eye0, core0, sun0, more0, grain, FIRST));
  } else if (turn >= 1.) {
    tint = whole(scene(photo1, map1, pair1, plate1, view1, eye1, core1, sun1, more1, grain, SECOND));
  } else {
    Layers before = scene(photo0, map0, pair0, plate0, view0, eye0, core0, sun0, more0, grain, FIRST);
    Layers after = scene(photo1, map1, pair1, plate1, view1, eye1, core1, sun1, more1, grain, SECOND);
    // Quét qua vùng có người nhanh hơn để hai ảnh ít chồng gương mặt lên nhau.
    float people = max(before.shown, after.shown);
    turn = mix(turn, smoothstep(.41, .59, turn), people);
    tint = mix(whole(before), whole(after), turn);
  }
  // Nền kem dưới chữ nằm trên ảnh, rồi cả hai mờ dần ở mép trên.
  vec4 paper = washOn(spot);
  tint = (paper + tint * (1. - paper.a)) * shadeOn(spot);
  vec3 tone = tint.rgb;
  float cover = tint.a;
  color = vec4(tone + (hash(gl_FragCoord.xy) - .5) / 255. * cover, cover);
}`

  // Mỗi hạt là một ô vuông nhỏ. seed là bốn số ngẫu nhiên cố định của hạt đó.
  const KINDS = { firefly: 0, petal: 1, dust: 2, bokeh: 3, glint: 4, drop: 5 }
  const DOTS = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 corner;
in vec4 seed;
uniform vec4 view, eye, zone;
uniform vec2 core, deep, size;
uniform float time, unit;
uniform highp int kind;
out vec2 face, here, subject;
out float layer, blur, light;
flat out float leaf;
const float TAU = 6.2832;
${SUBJECT}
${VEIL}
void main() {
  layer = mix(deep.x, deep.y, seed.z);
  vec2 p = mix(zone.xy, zone.zw, seed.xy);
  float beat = time * (.6 + seed.w * .8) + seed.x * 40., px = 1., turn = 0., thin = 1.;
  // Hạt ở càng gần ống kính càng to.
  float near = 1. / max(.35, 1.45 - layer);
  blur = 0.;
  light = 1.;
  // Chỉ lấy bốn cánh kem và hồng phấn: ô 0, 1, 6, 7.
  leaf = floor(seed.w * 3.99);
  leaf += 4. * step(2., leaf);
  if (kind == 0) {
    p += vec2(sin(beat * .5) + .5 * sin(beat * 1.1), cos(beat * .4) * .8) * .022;
    px = 13. + 10. * near;
    light = pow(.5 + .5 * sin(beat * 1.15), 1.2);
  } else if (kind == 1) {
    float fall = fract(seed.y + time * (.028 + .022 * seed.w) * (.6 + .6 * near));
    p = vec2(p.x + sin(beat * .8) * .03 - fall * .1, mix(zone.y, zone.w, fall));
    px = 6. + 9. * near;
    turn = beat * .7 + sin(beat);
    thin = .35 + .65 * abs(cos(beat * .9));
    blur = max(0., layer - .85) * 6. + max(0., .3 - layer) * 2.5;
    light = smoothstep(0., .12, fall) * smoothstep(1., .85, fall) * (layer > 1. ? .72 : .95);
  } else if (kind == 2) {
    p += vec2(sin(beat * .33) * .03, -fract(seed.y + time * .008) * .06 + cos(beat * .27) * .012);
    px = 1.6 + 1.7 * near;
    light = .35 + .65 * pow(.5 + .5 * sin(beat * .9), 2.);
  } else if (kind == 3) {
    p += vec2(sin(beat * .19), cos(beat * .16)) * .035;
    px = 16. + 26. * seed.w * near;
    light = .55 + .45 * sin(beat * .5);
  } else if (kind == 4) {
    px = 5. + 6. * seed.w;
    light = pow(max(0., sin(beat * 1.9)), 10.);
  } else {
    // Giọt nước: bắn lên rồi rơi xuống quanh cột nước, vùng zone là bề ngang tia nước và quãng từ đỉnh tới mặt hồ.
    float go = fract(seed.y + time * (.5 + .25 * seed.w)), lift = 4. * go * (1. - go);
    p = vec2(mix(zone.x, zone.z, .5 + (seed.x - .5) * go), mix(zone.w, zone.y, lift * (.55 + .45 * seed.w)));
    px = 1.3 + 1.4 * seed.w;
    light = smoothstep(0., .1, go) * smoothstep(1., .8, go) * .9;
  }
  px *= unit;
  float c = cos(turn), s = sin(turn);
  vec2 off = mat2(c, s, -s, c) * (corner * vec2(1., thin));
  // Chỗ hạt hiện ra trên khung nhìn khi nó đứng ở lớp layer (ngược với phép dò trong march).
  vec2 at = (p - layer * core * eye.z - eye.xy * (eye.w - layer)) / (1. - min(.9, layer * eye.z));
  vec2 pos = (at - view.xy) / view.zw + off * px / size;
  here = p + off * px / size * view.zw;
  subject = subjectAt(view.xy + pos * view.zw, core, eye);
  light *= shadeOn(clamp(pos, 0., 1.)) * (1. - washOn(clamp(pos, 0., 1.)).a);
  face = corner;
  gl_Position = vec4(pos.x * 2. - 1., 1. - pos.y * 2., 0., 1.);
}`
  const GLOW = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D map, pair, petals;
uniform vec2 soft;
uniform vec3 face0, face1;
uniform float fade, tint, glow;
uniform highp int kind;
in vec2 face, here, subject;
in float layer, blur, light;
flat in float leaf;
out vec4 color;
${PAIR}
float clearFace(vec3 head) {
  return smoothstep(.75, 1.5, length((subject - head.xy) * vec2(1., 1.5)) / head.z);
}
void main() {
  // Vật nào trong ảnh ở gần hơn hạt này thì che hạt lại.
  vec2 at0 = clamp(here, 0., 1.);
  float body = textureLod(pair, bodyAt(subject), 0.).r * textureLod(pair, matteAt(subject), 0.).r;
  float wall = max(textureLod(map, at0, 0.).r, body);
  float seen = layer > 1. ? 1. : 1. - smoothstep(layer - .03, layer + .04, wall);
  float power = fade * light * seen * clearFace(face0) * clearFace(face1) * smoothstep(0., soft.x, here.x) * smoothstep(0., soft.y, here.y), r = length(face);
  if (power < .004) discard;
  if (kind == 1) {
    vec2 at = face * .5 + .5;
    vec4 leafy = textureLod(petals, vec2(at.x, (leaf + clamp(at.y, .02, .98)) / 12.), blur);
    float grey = dot(leafy.rgb, vec3(.3, .59, .11));
    color = vec4(mix(leafy.rgb, vec3(1., .985, .96) * min(leafy.a, grey * 1.12 + .08 * leafy.a), tint), leafy.a) * power;
    return;
  }
  if (r > 1.) discard;
  if (kind == 0) {
    float halo = pow(1. - r, 2.4), heart = smoothstep(.26, .06, r);
    color = vec4(mix(vec3(1., .8, .45), vec3(1., .99, .88), heart), mix(.3, .9, heart)) * max(halo, heart) * power;
  } else if (kind == 3) {
    // Đốm nắng nhòe ở sát ống kính: chỉ cộng thêm ánh vàng, không phủ xám lên ảnh.
    color = vec4(vec3(1., .82, .5) * pow(1. - r, 1.3), 0.) * glow * 2.2 * power;
  } else if (kind == 4) {
    float star = exp(-r * r * 22.) + exp(-abs(face.x) * 22. - face.y * face.y * 9.) * .8 + exp(-abs(face.y) * 22. - face.x * face.x * 9.) * .8;
    color = vec4(vec3(1., .98, .9), .4) * min(1., star) * (1. - r) * 1.5 * power;
  } else {
    float dot1 = smoothstep(1., .2, r);
    color = vec4(kind == 5 ? vec3(1.) : vec3(1., .93, .76), .6) * dot1 * .85 * power;
  }
}`

  /*
   * Nền kem dưới chữ và chỗ ảnh mờ dần ở mép trên, theo bề rộng màn hình: [mốc, đỏ, lục, lam, độ đậm] và [mốc, độ rõ].
   * Lúc canvas chưa thay tấm ảnh có sẵn thì hai lớp này do css/invitation.css lo (.finale-media). Để canvas tự vẽ thì trình duyệt khỏi ghép thêm một lượt cả màn hình ở mỗi khung hình.
   */
  const VEILS = [
    { media: '(min-width: 1200px)', across: 1, shade: [[0, 0], [.1, .55], [.28, 1]] },
    { media: '(min-width: 821px)', across: 1, shade: [[.02, 0], [.12, .16], [.24, .55], [.42, 1]] },
    { media: 'all', across: 0, shade: [[.09, 0], [.34, .7], [.48, 1]], wash: [[0, 255, 250, 247, .55], [.3, 255, 250, 247, .74], [.42, 255, 250, 247, .56], [.54, 255, 250, 247, 0]] }
  ]
  const WASH = [[.34, 255, 251, 248, .98], [.42, 255, 250, 247, .92], [.5, 255, 249, 246, .5], [.58, 255, 249, 246, .16], [.66, 255, 249, 246, 0]]
  const five = list => Array.from({ length: 5 }, (_, i) => list[Math.min(i, list.length - 1)])

  const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
  const lerp = (from, to, t) => from + (to - from) * t
  const swell = t => t * t * (3 - 2 * t)

  /*
   * image: tấm ảnh có sẵn trong trang, cũng là cảnh đầu tiên. host: khung chứa, canvas phủ kín khung này.
   * onScene(cảnh, chỗ) được gọi mỗi khi một cảnh bắt đầu hiện; chỗ() trả về khung của ảnh theo màn hình.
   */
  function mount(image, host, { onScene = () => {} } = {}) {
    const kit = window.SpaceCanvas?.kit, api = { ready: Promise.resolve(false), open: () => {} }
    if (!kit || calm.matches || navigator.connection?.saveData || !/\/closing[^/]*$/.test(image.currentSrc || image.src)) return api
    const wide = window.matchMedia('(min-width: 821px)'), words = host.parentElement.querySelector('.finale-content')
    let canvas, gl, art, dots, probe, gauge, risen = false, veiled = false, level = 0, W = 0, H = 0, middle = 0, under = 0
    let now = null, next = null, turn = 0, busy = false, failed = 0
    let clock = 0, opened = -1, begun = false, seen = false, asleep = true, stale = false, frame = 0, last = 0, lastY = 0, drawnY = 0, moving = 0, counted = 0, late = 0
    const hand = { x: 0, y: 0 }

    // ---------- Dựng ----------
    const places = (made, names) => Object.fromEntries(names.map(name => [name, gl.getUniformLocation(made, name)]))
    /* Bốn tệp ảnh của một cảnh. */
    function papers({ scene, index }) {
      const url = index === 0 ? image.currentSrc : wide.matches ? PHOTOS + 'canh-' + scene.name + '.webp' : PHOTOS + 'bo-anh/pre-' + scene.name + '.webp'
      const part = name => PHOTOS + 'canh-' + scene.name + '-' + name + '.webp'
      return { photo: url, map: part('sau'), pair: part('nguoi'), plate: part('nen') }
    }
    /* Đưa ảnh và bản đồ của một cảnh vào máy. Trả về null khi máy không còn vẽ được, hoặc khi khách đã đi xa (valid). */
    async function load(made, valid = () => true) {
      const list = Object.entries(papers(made))
      release(made)
      await Promise.all(list.map(([, url]) => kit.file(url)))
      for (const [name, url] of list) {
        // Tệp thô được giải nén ngoài luồng chính (thẻ img thì không), rồi nạp mỗi ảnh ở một khung hình, để không khựng.
        const bitmap = await kit.sheet(url, 2048)
        if (!gl || !valid()) return bitmap.close?.(), release(made), null
        // Ô SPARE chỉ dùng để nạp, nên không đụng tới ảnh của cảnh đang vẽ. Lớp hai bạn là ảnh xám, bản đồ sâu luôn được đọc ở cỡ gốc.
        made[name] = kit.texture(gl, SPARE, bitmap, { grey: name === 'pair', flat: name === 'map' })
        bitmap.close?.()
        await new Promise(resolve => setTimeout(resolve, 34))
        if (!gl || !valid()) return release(made), null
      }
      place(made)
      return made
    }
    const fetchScene = index => load({ scene: SCENES[index], index, born: 0 })
    /* Trả về null để nơi gọi bỏ luôn cảnh ấy. */
    function release(made) {
      for (const name of SHEETS) {
        if (made[name]) gl?.deleteTexture(made[name])
        made[name] = null
      }
      return null
    }

    /*
     * Chỗ đặt ảnh trong khung. Màn hình rộng: hai bạn nằm ở nửa bên phải, mép trái của ảnh tan vào nền chữ. Màn hình dọc: hai bạn nằm dưới phần chữ.
     * Cảnh đầu nằm đúng chỗ của tấm ảnh có sẵn trong trang.
     */
    function place(made) {
      const { scene } = made, pad = .035
      if (made.index === 0) {
        const [, box] = kit.crop({ image, host, margin: pad, ratio: 2 / 3 })
        // Màn hình ngang: hai bạn lùi sang nửa phải, không bị nền kem dưới chữ phủ lên.
        if (wide.matches) box[0] = Math.min(box[0], scene.pair[0] - box[2] * .5)
        return Object.assign(made, { view: box, soft: [wide.matches ? .16 : .0001, .0001] })
      }
      const [x0, y0, x1, y1] = scene.pair, across = x1 - x0, down = (y1 - y0) * 1.5
      const left = wide.matches ? W * .4 : 0, top = wide.matches ? H * .13 : Math.min(H * .56, under), room = W - left, tall = H - top
      const least = Math.max(room / (1 - pad), tall / (1.5 * (1 - pad)))
      const size = clamp(Math.min(tall * .94 / down, room * (wide.matches ? .84 : 1.04) / across), least, least * (wide.matches ? scene.far ?? 1.9 : 1.9))
      let x = left + room * (wide.matches ? .53 : .5) - (x0 + x1) / 2 * size
      let y = down * size > tall ? top + tall * .05 - y0 * 1.5 * size : top + tall * .985 - y1 * 1.5 * size
      x = clamp(x, W - size * (1 - pad), wide.matches ? left : -size * pad)
      y = clamp(y, H - size * 1.5 * (1 - pad), wide.matches ? -size * pad : top)
      made.view = [-x / size, -y / (size * 1.5), W / size, H / (size * 1.5)]
      made.soft = [x > -size * pad * .5 ? .2 : .0001, y > -size * pad * .5 ? .16 : .0001]
    }
    /* under là chân của phần chữ; trên màn hình dọc hai bạn đứng bên dưới mốc này. */
    function measure() {
      W = host.clientWidth
      H = host.clientHeight
      under = words.getBoundingClientRect().bottom - host.getBoundingClientRect().top + 8
    }
    function fit() {
      measure()
      if (!gl || !W || !H) return
      // Đang ngủ mà đổi cỡ thì mất khung hình cuối: đợi thức dậy hãy đổi.
      if (asleep) return void (stale = true)
      const scale = Math.min(window.devicePixelRatio || 1, LEVELS[level].sharp)
      canvas.width = Math.round(W * scale)
      canvas.height = Math.round(H * scale)
      for (const made of [now, next]) if (made) place(made)
      // Tấm dò mịn hơn bản đồ sâu một chút là đủ.
      const dense = clamp(Math.max(W, H / 1.5) * scale / 960, 1, 3)
      probe.width = Math.ceil(canvas.width / dense)
      probe.height = Math.ceil(canvas.height / dense)
      gl.activeTexture(gl.TEXTURE0 + SOUGHT)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, probe.width, probe.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      const { across, shade, wash = WASH } = VEILS.find(({ media }) => matchMedia(media).matches)
      for (const { made, at } of [art, dots]) {
        gl.useProgram(made)
        gl.uniform1f(at.across, across)
        gl.uniform1fv(at.washAt, five(wash).map(([stop]) => stop))
        gl.uniform4fv(at.wash, five(wash).flatMap(([, r, g, b, a]) => [r / 255 * a, g / 255 * a, b / 255 * a, a]))
        gl.uniform1fv(at.shadeAt, five(shade).map(([stop]) => stop))
        gl.uniform1fv(at.shade, five(shade).map(([, seen]) => seen))
      }
      middle = host.getBoundingClientRect().top + scrollY + H / 2
      if (now) draw(!seen)
    }

    async function build() {
      image.loading = 'eager'
      await image.decode()
      canvas = document.createElement('canvas')
      canvas.className = 'space-canvas'
      canvas.setAttribute('aria-hidden', 'true')
      gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true })
      if (!gl) return false
      gauge = kit.meter(gl)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
      const programs = [kit.program(gl, kit.VERTEX, picture(kit)), kit.program(gl, DOTS, GLOW), kit.program(gl, kit.VERTEX, seeker(kit))]
      for (const made of programs) if (!await kit.linked(gl, made)) return gl = null, false
      const [first, second, third] = programs, veil = ['wash', 'washAt', 'shade', 'shadeAt', 'veiled', 'across']
      art = { made: first, at: places(first, [...SHEETS.flatMap(name => [name + 0, name + 1]), 'view0', 'view1', 'eye0', 'eye1', 'sun0', 'sun1', 'more0', 'more1', 'core0', 'core1', 'mixing', 'time', 'sought', ...veil]), array: gl.createVertexArray() }
      dots = { made: second, at: places(second, ['map', 'pair', 'petals', 'view', 'eye', 'zone', 'face0', 'face1', 'core', 'deep', 'size', 'time', 'unit', 'kind', 'soft', 'fade', 'tint', 'glow', ...veil]), array: gl.createVertexArray() }
      probe = { made: third, at: places(third, ['map0', 'map1', 'view0', 'view1', 'eye0', 'eye1', 'core0', 'core1', 'mixing', 'steps']), array: gl.createVertexArray(), target: gl.createFramebuffer(), width: 0, height: 0 }
      const feed = (made, name, width, values, each = 0) => {
        const spot = gl.getAttribLocation(made, name)
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW)
        gl.enableVertexAttribArray(spot)
        gl.vertexAttribPointer(spot, width, gl.FLOAT, false, 0, 0)
        gl.vertexAttribDivisor(spot, each)
      }
      gl.bindVertexArray(art.array)
      feed(first, 'corner', 2, [-1, -1, 3, -1, -1, 3])
      gl.bindVertexArray(probe.array)
      feed(third, 'corner', 2, [-1, -1, 3, -1, -1, 3])
      gl.bindVertexArray(dots.array)
      feed(second, 'corner', 2, [-1, -1, 1, -1, -1, 1, 1, 1])
      feed(second, 'seed', 4, Array.from({ length: 64 * 4 }, Math.random), 1)
      gl.useProgram(first)
      for (const i of [0, 1]) SHEETS.forEach((name, unit) => gl.uniform1i(art.at[name + i], unit + i * 4))
      gl.uniform1i(art.at.sought, SOUGHT)
      gl.useProgram(third)
      gl.uniform1i(probe.at.map0, 1)
      gl.uniform1i(probe.at.map1, 5)
      const sought = gl.createTexture()
      gl.activeTexture(gl.TEXTURE0 + SOUGHT)
      gl.bindTexture(gl.TEXTURE_2D, sought)
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, probe.target)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sought, 0)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.useProgram(second)
      gl.uniform1i(dots.at.map, 1)
      gl.uniform1i(dots.at.pair, 2)
      gl.uniform1i(dots.at.petals, PETAL)
      kit.texture(gl, PETAL, await kit.load(PETALS))
      measure()
      const opening = { scene: SCENES[0], index: 0, born: 0 }
      // Tệp ảnh về sẵn từ sớm; chỉ khi khách còn cách hai màn hình thì ảnh mới được giải nén vào card đồ họa.
      await Promise.all(Object.values(papers(opening)).map(kit.file))
      kit.doze(host, {
        waiting: true,
        drop() {
          if (gl && now && !asleep) draw(true)
          asleep = true
          if (next && !turn) next = release(next)
          for (const made of [now, next]) if (made) release(made)
        },
        async fill(valid) {
          if (!gl) return true
          if (!now) {
            const made = await load(opening, valid)
            if (made) show(made)
            return true
          }
          for (const made of [now, next]) if (made && !await load(made, valid)) return true
          asleep = false
          if (stale) fit()
          stale = false
          takeOver()
          return true
        }
      })
      return true
    }
    /* Ảnh của cảnh đầu đã nằm trong máy: canvas vào trang thay cho tấm ảnh phẳng. */
    function show(made) {
      now = made
      asleep = false
      canvas.addEventListener('webglcontextlost', quit)
      image.closest('picture').after(canvas)
      fit()
      new ResizeObserver(fit).observe(host)
      new IntersectionObserver(([entry]) => {
        seen = entry.isIntersecting
        if (seen) middle = entry.boundingClientRect.top + scrollY + entry.boundingClientRect.height / 2
        else if (gl && now && !asleep) draw(true)
        wake()
      }, { rootMargin: '10% 0px' }).observe(host)
      // Từ đây canvas lo toàn bộ phần hình. Tấm ảnh có sẵn ẩn đi để không lộ ra ở chỗ mép ảnh tan vào nền.
      const rise = canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: opened < 0 ? 1 : 900, easing: 'ease-in-out' })
      rise.finished.catch(() => {}).then(() => {
        risen = true
        takeOver()
      })
      if (opened >= 0) start()
    }
    /*
     * CSS thôi phủ nền kem và làm mờ mép, canvas vẽ hai lớp ấy ngay trong cùng khung hình.
     * Cảnh đang ngủ thì chưa vẽ lại được, nên đợi thức dậy; nếu không khách sẽ thấy ảnh trần đè lên chữ.
     */
    function takeOver() {
      if (!gl || !risen || asleep || veiled) return
      host.classList.add('is-scenic')
      veiled = true
      draw(!seen)
    }
    /* Mất ngữ cảnh đồ họa: trả lại tấm ảnh có sẵn. */
    function quit() {
      gl = null
      cancelAnimationFrame(frame)
      host.classList.remove('is-scenic')
      canvas.remove()
    }

    // ---------- Vẽ ----------
    /* Máy quay của một cảnh ở tuổi này. Đi đều suốt cảnh, chỉ hơi chậm lại ở hai đầu, nên lúc chuyển cảnh không bị khựng. */
    function camera(made) {
      const { scene: { move, pair, focus }, view, index } = made, age = clock - made.born
      const t = clamp(age / LIFE, 0, 1), along = t - Math.sin(t * Math.PI * 2) / (Math.PI * 2) * .4
      // Lần đầu tới nơi, chiều sâu lớn dần từ không, để ảnh không giật khi canvas thay tấm ảnh phẳng.
      const grow = index === 0 && made.opening ? swell(clamp((clock - opened) / 3.4, 0, 1)) : 1
      const offset = clamp((middle - scrollY - innerHeight / 2) / innerHeight, -1.1, 1.1)
      const at = name => lerp(...move[name], along)
      const zoom = lerp(1, at('zoom'), grow), core = [(pair[0] + pair[2]) / 2, lerp(pair[1], pair[3], .45)]
      const box = [core[0] - (core[0] - view[0]) / zoom, core[1] - (core[1] - view[1]) / zoom, view[2] / zoom, view[3] / zoom]
      return {
        box, core,
        eye: [(at('x') - hand.x * .022) * Math.min(1, box[2]) * grow, (at('y') + offset * .022 - hand.y * .01) * box[3] * grow, Math.max(0, at('into') - offset * .05) * grow, focus]
      }
    }
    /*
     * Cảnh cao hơn màn hình nhiều, nên chỉ vẽ khúc đang nhìn thấy, chừa thêm gần nửa màn hình ở mỗi đầu và thêm nữa khi khách đang cuộn nhanh.
     * whole: vẽ trọn cảnh, để khung hình cuối còn nguyên khi khách đi khỏi đây.
     */
    function draw(whole = false) {
      const spare = innerHeight * .45 + Math.abs(scrollY - drawnY) * 6, top = scrollY - middle + H / 2
      const from = whole ? 0 : clamp((top - spare) / H, 0, 1), to = whole ? 1 : clamp((top + innerHeight + spare) / H, 0, 1)
      const strip = height => gl.scissor(0, Math.floor((1 - to) * height), 1e5, Math.ceil((to - from) * height) + 1)
      drawnY = scrollY
      const { at } = art, pair = [now, next && turn > 0 ? next : now], poses = pair.map(camera)
      gauge.begin()
      pair.forEach((made, i) => lay(made, i * 4))
      gl.disable(gl.BLEND)
      gl.enable(gl.SCISSOR_TEST)
      gl.bindFramebuffer(gl.FRAMEBUFFER, probe.target)
      gl.viewport(0, 0, probe.width, probe.height)
      gl.useProgram(probe.made)
      gl.bindVertexArray(probe.array)
      poses.forEach(({ box, core, eye }, i) => {
        gl.uniform4f(probe.at['view' + i], ...box)
        gl.uniform4f(probe.at['eye' + i], ...eye)
        gl.uniform2f(probe.at['core' + i], ...core)
      })
      gl.uniform1f(probe.at.mixing, pair[1] === now ? 0 : turn)
      gl.uniform1f(probe.at.steps, LEVELS[level].steps)
      strip(probe.height)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, canvas.width, canvas.height)
      strip(canvas.height)
      gl.useProgram(art.made)
      gl.bindVertexArray(art.array)
      pair.forEach((made, i) => {
        const { box, core, eye } = poses[i], { scene, soft } = made
        gl.uniform4f(at['view' + i], ...box)
        gl.uniform4f(at['eye' + i], ...eye)
        gl.uniform2f(at['core' + i], ...core)
        gl.uniform4f(at['sun' + i], ...(scene.sun ?? [0, 0, 0, 1]))
        gl.uniform3f(at['more' + i], ...soft, scene.dapple ?? 0)
      })
      gl.uniform1f(at.mixing, pair[1] === now ? 0 : turn)
      gl.uniform1f(at.time, clock)
      gl.uniform1f(at.veiled, veiled ? 1 : 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      sprinkle(now, poses[0], turn > 0 ? 1 - swell(clamp(turn * 1.5, 0, 1)) : now.opening ? swell(clamp((clock - opened) / 2.4, 0, 1)) : 1)
      if (pair[1] !== now) sprinkle(next, poses[1], swell(clamp(turn * 1.7 - .7, 0, 1)))
      gauge.end()
    }
    const lay = (made, from) => SHEETS.forEach((name, i) => {
      gl.activeTexture(gl.TEXTURE0 + from + i)
      gl.bindTexture(gl.TEXTURE_2D, made[name])
    })
    function sprinkle(made, { box, core, eye }, fade) {
      if (fade <= 0) return
      const { at } = dots, { scene, soft } = made
      gl.useProgram(dots.made)
      gl.bindVertexArray(dots.array)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      lay(made, 0)
      gl.uniform4f(at.view, ...box)
      gl.uniform4f(at.eye, ...eye)
      gl.uniform2f(at.core, ...core)
      gl.uniform2f(at.size, W, H)
      scene.faces.forEach((face, i) => gl.uniform3f(at['face' + i], ...face))
      gl.uniform2f(at.soft, ...soft)
      gl.uniform1f(at.time, clock)
      gl.uniform1f(at.fade, fade)
      gl.uniform1f(at.veiled, veiled ? 1 : 0)
      // Hạt lớn theo cỡ màn hình, để trên màn hình lớn không thành bụi li ti.
      gl.uniform1f(at.unit, clamp(Math.sqrt(W * H) / 900, .72, 1.5))
      for (const { kind, count, zone, deep, tint = 0, glow = 0 } of scene.air) {
        gl.uniform1i(at.kind, KINDS[kind])
        gl.uniform4f(at.zone, ...zone)
        gl.uniform2f(at.deep, ...deep)
        gl.uniform1f(at.tint, tint)
        gl.uniform1f(at.glow, glow)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
      }
    }

    // ---------- Chạy ----------
    /* Gọi trước cảnh kế tiếp. Ảnh nào không tải được thì bỏ qua, thử ảnh sau nó. */
    async function prepare() {
      if (busy || next || failed > 3) return
      busy = true
      const index = (now.index + 1 + failed) % SCENES.length
      next = await fetchScene(index).catch(() => null)
      failed = next ? 0 : failed + 1
      busy = false
      // Khách đã đi xa trong lúc ảnh đang về.
      if (next && asleep) next = release(next)
    }
    function start() {
      begun = true
      opened = now.born = clock
      now.opening = true
      announce(now)
      wake()
    }
    const announce = made => onScene(made.scene, () => {
      const { left, top } = host.getBoundingClientRect(), [x, y, w, h] = made.view
      return { left: left - x / w * W, top: top - y / h * H, width: W / w, height: H / h }
    })
    function advance() {
      if (!begun) return
      const age = clock - now.born
      if (age > .8) prepare()
      if (next && !turn && age >= HOLD) {
        next.born = clock
        announce(next)
      }
      if (next && (turn || age >= HOLD)) {
        turn = clamp((clock - next.born) / FADE, .0001, 1)
        if (turn < 1) return
        release(now)
        now = next
        next = null
        turn = 0
      }
    }
    function tick(time) {
      frame = requestAnimationFrame(tick)
      if (scrollY !== lastY) moving = time
      lastY = scrollY
      if (!kit.due(time, last, turn > 0 || time - moving <= 260, 1, gauge)) return
      // Khách còn ở mục trên, mới thấy mép trên đang mờ của cảnh: vẽ thưa đi một nửa.
      if (gauge.heavy && !turn && scrollY + innerHeight - middle + H / 2 < innerHeight * .45 && time - last < 36) return
      const gap = time - last, dt = Math.min(.12, gap / 1000)
      last = time
      if (asleep) return
      if (document.querySelector('dialog[open]')) return spare()
      hand.x += (kit.pointer.tx - hand.x) * Math.min(1, dt * 3)
      hand.y += (kit.pointer.ty - hand.y) * Math.min(1, dt * 3)
      clock += dt
      advance()
      draw()
      pace(gap)
    }
    /* Máy không theo kịp thì vẽ thưa điểm ảnh và dò ít bước hơn. */
    function pace(gap) {
      if (gap > 400) return
      counted += 1
      if (gap > 50) late += 1
      if (counted < 60) return
      if (late > 20 && level < LEVELS.length - 1) {
        level += 1
        fit()
      }
      counted = late = 0
    }
    /* Cảnh dựng sẵn cho lần đổi kế tiếp chỉ đáng giữ khi khách đang xem. */
    function spare() {
      if (next && !turn) next = release(next)
    }
    function wake() {
      cancelAnimationFrame(frame)
      if (!seen) spare()
      if (!gl || !seen || document.hidden) return
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
    document.addEventListener('visibilitychange', wake)

    api.ready = build().catch(() => false)
    /* Khách đã tới nơi: chiều sâu lớn dần và đồng hồ đổi cảnh bắt đầu chạy. */
    api.open = () => {
      if (opened >= 0) return
      opened = clock
      if (canvas?.isConnected) start()
    }
    return api
  }

  return Object.freeze({ mount, SCENES })
})()
