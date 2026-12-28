/*
 * Lời cảm ơn: cứ năm giây chuyển sang một ảnh cưới khác. Máy quay chỉ dịch và thu phóng
 * nguyên tấm ảnh để giữ đúng tỉ lệ khuôn mặt. Bản đồ chiều sâu chỉ để che hạt sau người và cảnh vật.
 * Ảnh cũ tan vào nền rồi ảnh mới hiện lên để gương mặt của hai cảnh không chồng lên nhau.
 */
'use strict';
window.ClosingScenes = (() => {
  const calm = window.MotionChoice
  const PHOTOS = './assets/photos/thiep-cuoi/', PETALS = './assets/generated/scene-petals.webp'
  const HOLD = 5, FADE = 1.1, LIFE = HOLD + FADE
  const SHEETS = ['photo', 'map', 'pair'], PETAL = 3, SPARE = 4
  const LEVELS = [2, 1.5, 1.1, .8]

  /*
   * Tọa độ trong ảnh đi từ 0 tới 1, gốc ở góc trên bên trái.
   * pair: khung bao quanh hai bạn. faces: các vòng tròn [x, y, bán kính] quanh gương mặt, để hoa của trang không bay ngang.
   * far: ảnh được phóng tối đa bao nhiêu lần so với mức vừa kín khung, để cảnh rộng vẫn rộng.
   * move: khoảng dịch ngang, dịch dọc và thu phóng của nguyên tấm ảnh.
   * air: các lớp hạt. zone là vùng [trái, trên, phải, dưới], deep là [xa nhất, gần nhất], trên 1 là ở trước cả vật gần nhất.
   */
  const SCENES = [
    {
      name: '26', pair: [.44, .59, .68, .87], faces: [[.465, .635, .06], [.612, .606, .06]],
      move: { x: [.022, -.028], y: [.012, -.008], into: [.13, .3] },
      air: [
        { kind: 'firefly', count: 22, zone: [.5, .56, 1, .76], deep: [.12, .62] },
        { kind: 'firefly', count: 7, zone: [.16, .62, .56, .8], deep: [.3, .8] },
        { kind: 'petal', count: 12, zone: [.1, .4, .95, .96], deep: [.35, 1.15], tint: 0 }
      ]
    },
    {
      name: '28', pair: [.30, .39, .76, .90], faces: [[.39, .445, .07], [.61, .43, .07]],
      move: { x: [-.05, .045], y: [-.012, .012], into: [.05, .16] },
      air: [
        { kind: 'petal', count: 26, zone: [-.1, .1, 1.1, 1], deep: [.12, 1.3], tint: .85 },
        { kind: 'bokeh', count: 7, zone: [0, .3, 1, .95], deep: [1.05, 1.5], glow: .13 }
      ]
    },
    {
      name: '17', pair: [.16, .38, .92, .95], faces: [[.5, .445, .07], [.61, .44, .07]],
      move: { x: [.05, -.035], y: [.01, -.01], into: [.17, .05] },
      air: [
        { kind: 'dust', count: 60, zone: [.05, .2, .95, .95], deep: [.15, 1.2] },
        { kind: 'bokeh', count: 6, zone: [.0, .25, .6, .9], deep: [.95, 1.45], glow: .1 }
      ]
    },
    {
      name: '23', pair: [.30, .46, .79, .95], faces: [[.45, .55, .07], [.65, .51, .07]],
      move: { x: [-.035, .035], y: [.05, -.03], into: [.04, .17] },
      air: [
        { kind: 'petal', count: 22, zone: [-.1, .3, 1.1, 1], deep: [.2, 1.35], tint: .1 },
        { kind: 'bokeh', count: 6, zone: [.1, .5, 1, 1], deep: [1.05, 1.5], glow: .15 }
      ]
    },
    {
      name: '07', pair: [.20, .40, .84, .95], faces: [[.34, .51, .07], [.7, .44, .07]],
      move: { x: [.03, -.03], y: [-.02, .02], into: [0, .2] },
      air: [
        { kind: 'firefly', count: 40, zone: [0, .3, 1, .98], deep: [.16, 1.1] },
        { kind: 'bokeh', count: 7, zone: [0, .4, 1, 1], deep: [1.1, 1.5], glow: .11 }
      ]
    },
    {
      name: '22', pair: [.10, .25, .82, .92], faces: [[.4, .37, .07], [.71, .35, .07]],
      move: { x: [-.04, .04], y: [.015, -.015], into: [.16, .04] },
      air: [
        { kind: 'petal', count: 20, zone: [-.1, .15, 1.1, 1], deep: [.15, 1.3], tint: 0 },
        { kind: 'dust', count: 26, zone: [.05, .2, .95, .9], deep: [.2, 1.2] }
      ]
    },
    {
      name: '27', far: 1.2, pair: [.53, .53, .77, .77], faces: [[.57, .575, .04], [.69, .56, .04]],
      move: { x: [.045, -.04], y: [-.02, .015], into: [.24, .08] },
      air: [
        { kind: 'drop', count: 46, zone: [.16, .4, .28, .68], deep: [.24, .26] },
        { kind: 'glint', count: 34, zone: [.02, .575, .56, .8], deep: [.2, .3] },
        { kind: 'petal', count: 14, zone: [0, .3, 1.1, 1], deep: [.15, 1.25], tint: .7 }
      ]
    },
    {
      name: '29', pair: [.15, .24, .85, 1], faces: [[.47, .39, .08], [.6, .32, .08]],
      move: { x: [-.045, .04], y: [.02, -.012], into: [.03, .15] },
      air: [
        { kind: 'dust', count: 36, zone: [0, .15, 1, .95], deep: [.1, 1.15] },
        { kind: 'petal', count: 14, zone: [-.1, .1, 1.1, 1], deep: [.15, 1.3], tint: .35 }
      ]
    },
    {
      name: '09', pair: [0, .32, .87, .97], faces: [[.54, .365, .07], [.52, .57, .07]],
      move: { x: [.045, -.04], y: [-.02, .02], into: [.03, .16] },
      air: [
        { kind: 'petal', count: 20, zone: [-.1, .15, 1.1, 1], deep: [.25, 1.3], tint: .55 },
        { kind: 'bokeh', count: 8, zone: [0, .2, 1, .8], deep: [1.05, 1.5], glow: .13 }
      ]
    },
    {
      name: '05', pair: [0, .32, .84, .97], faces: [[.59, .44, .07], [.66, .38, .07]],
      move: { x: [-.04, .045], y: [.012, -.018], into: [.14, .03] },
      air: [
        { kind: 'dust', count: 34, zone: [0, .15, 1, .9], deep: [.15, 1.2] },
        { kind: 'petal', count: 15, zone: [-.1, .1, 1.1, 1], deep: [.2, 1.3], tint: 0 }
      ]
    },
    {
      name: '15', pair: [0, .34, .87, .91], faces: [[.43, .46, .07], [.59, .4, .07]],
      move: { x: [.04, -.04], y: [.03, -.02], into: [.04, .17] },
      air: [
        { kind: 'firefly', count: 13, zone: [0, .4, 1, .95], deep: [.2, 1.1] },
        { kind: 'petal', count: 18, zone: [-.1, .2, 1.1, 1], deep: [.25, 1.3], tint: .3 }
      ]
    },
    {
      name: '03', pair: [.03, .31, .91, .97], faces: [[.44, .39, .07], [.53, .355, .07]],
      move: { x: [-.035, .035], y: [-.02, .02], into: [.02, .16] },
      air: [
        { kind: 'petal', count: 24, zone: [-.1, .1, 1.1, 1], deep: [.15, 1.35], tint: 0 },
        { kind: 'dust', count: 20, zone: [0, .55, 1, .95], deep: [.3, 1.2] }
      ]
    }
  ]

  const PICTURE = `#version 300 es
precision highp float;
uniform sampler2D photo;
uniform vec4 view;
uniform vec2 soft;
uniform float fade;
in vec2 spot;
out vec4 color;
void main() {
  vec2 at = view.xy + spot * view.zw;
  float cover = fade * smoothstep(0., soft.x, at.x) * smoothstep(0., soft.y, at.y);
  color = vec4(texture(photo, at).rgb * cover, cover);
}`

  const PAIR = `
vec2 matteAt(vec2 at) { return vec2(clamp(at.x, .008, .992) * .5, at.y); }
vec2 bodyAt(vec2 at) { return vec2(clamp(at.x, .004, .996) * .5 + .5, at.y); }`

  const KINDS = { firefly: 0, petal: 1, dust: 2, bokeh: 3, glint: 4, drop: 5 }
  const DOTS = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 corner;
in vec4 seed;
uniform vec4 view, zone;
uniform vec2 deep, size;
uniform vec3 face0, face1;
uniform float time, unit;
uniform highp int kind;
out vec2 face, here;
out float layer, blur, light;
flat out float leaf;
const float TAU = 6.2832;
void main() {
  layer = mix(deep.x, deep.y, seed.z);
  vec2 p = mix(zone.xy, zone.zw, seed.xy);
  float beat = time * (.6 + seed.w * .8) + seed.x * 40., px = 1., turn = 0., thin = 1.;
  // Hạt ở càng gần ống kính càng to.
  float near = 1. / max(.35, 1.45 - layer);
  blur = 0.;
  light = 1.;
  // Chỉ lấy cánh hoa hồng và trắng (ô 0, 1, 3, 4, 6, 7), không lấy cánh xanh.
  leaf = floor(seed.w * 5.99);
  leaf += step(2., leaf) + step(4., leaf);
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
  // Không hạt nào bay ngang gương mặt.
  light *= smoothstep(.75, 1.5, distance(vec2(p.x, p.y * 1.5), vec2(face0.x, face0.y * 1.5)) / face0.z) * smoothstep(.75, 1.5, distance(vec2(p.x, p.y * 1.5), vec2(face1.x, face1.y * 1.5)) / face1.z);
  px *= unit;
  float c = cos(turn), s = sin(turn);
  vec2 off = mat2(c, s, -s, c) * (corner * vec2(1., thin));
  vec2 pos = (p - view.xy) / view.zw + off * px / size;
  here = p + off * px / size * view.zw;
  face = corner;
  gl_Position = vec4(pos.x * 2. - 1., 1. - pos.y * 2., 0., 1.);
}`
  const GLOW = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D map, pair, petals;
uniform vec2 soft;
uniform float fade, tint, glow;
uniform highp int kind;
in vec2 face, here;
in float layer, blur, light;
flat in float leaf;
out vec4 color;
${PAIR}
void main() {
  // Vật nào trong ảnh ở gần hơn hạt này thì che hạt lại.
  vec2 at0 = clamp(here, 0., 1.);
  float wall = max(textureLod(map, at0, 0.).r, textureLod(pair, bodyAt(at0), 0.).r * textureLod(pair, matteAt(at0), 0.).r);
  float seen = layer > 1. ? 1. : 1. - smoothstep(layer - .03, layer + .04, wall);
  float power = fade * light * seen * smoothstep(0., soft.x, here.x) * smoothstep(0., soft.y, here.y), r = length(face);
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

  const file = url => fetch(url).then(answer => answer.ok ? answer.blob() : Promise.reject(new Error(url)))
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
    let canvas, gl, art, dots, level = 0, W = 0, H = 0, under = 0
    let now = null, next = null, turn = 0, busy = false, failed = 0
    let clock = 0, opened = -1, begun = false, seen = false, frame = 0, last = 0, lastY = 0, moving = 0, counted = 0, late = 0

    // ---------- Dựng ----------
    const places = (made, names) => Object.fromEntries(names.map(name => [name, gl.getUniformLocation(made, name)]))
    /* Một cảnh trong máy: ảnh và bản đồ của nó. */
    async function fetchScene(index) {
      const scene = SCENES[index], first = index === 0
      const url = first ? image.currentSrc : wide.matches ? PHOTOS + 'canh-' + scene.name + '.webp' : PHOTOS + 'bo-anh/pre-' + scene.name + '.webp'
      const part = name => file(PHOTOS + 'canh-' + scene.name + '-' + name + '.webp')
      const [photo, map, pair] = await Promise.all([file(url), part('sau'), part('nguoi')])
      const made = { scene, index, born: 0 }
      for (const [name, source] of Object.entries({ photo, map, pair })) {
        // Tệp thô được giải nén ngoài luồng chính (thẻ img thì không), rồi nạp mỗi ảnh ở một khung hình, để không khựng.
        let bitmap = await createImageBitmap(source)
        if (bitmap.width > 2048) {
          const full = bitmap
          bitmap = await createImageBitmap(full, { resizeWidth: 2048, resizeQuality: 'high' })
          full.close()
        }
        if (!gl) return null
        // Ô SPARE chỉ dùng để nạp, nên không đụng tới ảnh của cảnh đang vẽ.
        made[name] = kit.texture(gl, SPARE, bitmap)
        bitmap.close()
        await new Promise(resolve => setTimeout(resolve, 34))
        if (!gl) return null
      }
      place(made)
      return made
    }
    function release(made) {
      for (const name of SHEETS) gl?.deleteTexture(made[name])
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
      const size = clamp(Math.min(tall * .94 / down, room * (wide.matches ? .84 : 1.04) / across), least, least * (scene.far ?? 1.9))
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
      const scale = Math.min(Math.max(1, window.devicePixelRatio || 1), LEVELS[level])
      canvas.width = Math.round(W * scale)
      canvas.height = Math.round(H * scale)
      for (const made of [now, next]) if (made) place(made)
      if (now) draw()
    }

    async function build() {
      image.loading = 'eager'
      await image.decode()
      canvas = document.createElement('canvas')
      canvas.className = 'space-canvas'
      canvas.setAttribute('aria-hidden', 'true')
      gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true })
      if (!gl) return false
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
      const programs = [kit.program(gl, kit.VERTEX, PICTURE), kit.program(gl, DOTS, GLOW)]
      for (const made of programs) if (!await kit.linked(gl, made)) return gl = null, false
      const [first, second] = programs
      art = { made: first, at: places(first, ['photo', 'view', 'soft', 'fade']), array: gl.createVertexArray() }
      dots = { made: second, at: places(second, ['map', 'pair', 'petals', 'view', 'zone', 'face0', 'face1', 'deep', 'size', 'time', 'unit', 'kind', 'soft', 'fade', 'tint', 'glow']), array: gl.createVertexArray() }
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
      gl.bindVertexArray(dots.array)
      feed(second, 'corner', 2, [-1, -1, 1, -1, -1, 1, 1, 1])
      feed(second, 'seed', 4, Array.from({ length: 64 * 4 }, Math.random), 1)
      gl.useProgram(first)
      gl.uniform1i(art.at.photo, 0)
      gl.useProgram(second)
      gl.uniform1i(dots.at.map, 1)
      gl.uniform1i(dots.at.pair, 2)
      gl.uniform1i(dots.at.petals, PETAL)
      kit.texture(gl, PETAL, await kit.load(PETALS))
      measure()
      now = await fetchScene(0)
      if (!now) return false
      canvas.addEventListener('webglcontextlost', quit)
      image.closest('picture').after(canvas)
      fit()
      new ResizeObserver(fit).observe(host)
      new IntersectionObserver(([entry]) => {
        seen = entry.isIntersecting
        wake()
      }, { rootMargin: '10% 0px' }).observe(host)
      // Từ đây canvas lo toàn bộ phần hình. Tấm ảnh có sẵn ẩn đi để không lộ ra ở chỗ mép ảnh tan vào nền.
      const rise = canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: opened < 0 ? 1 : 900, easing: 'ease-in-out' })
      rise.finished.catch(() => {}).then(() => { if (gl) host.classList.add('is-scenic') })
      if (opened >= 0) start()
      return true
    }
    /* Mất ngữ cảnh đồ họa: trả lại tấm ảnh có sẵn. */
    function quit() {
      gl = null
      cancelAnimationFrame(frame)
      host.classList.remove('is-scenic')
      canvas.remove()
    }

    // ---------- Vẽ ----------
    function camera(made) {
      const { scene: { move, pair }, view } = made
      const along = swell(clamp((clock - made.born) / LIFE, 0, 1))
      const grow = made.opening ? swell(clamp((clock - opened) / 2.4, 0, 1)) : 1
      const at = name => lerp(...move[name], along)
      const zoom = 1 + at('into') * .18 * grow
      const anchor = [(pair[0] + pair[2]) / 2, lerp(pair[1], pair[3], .45)]
      const [width, height] = [view[2] / zoom, view[3] / zoom]
      const x = anchor[0] + (view[0] - anchor[0]) / zoom + at('x') * .32 * grow
      const y = anchor[1] + (view[1] - anchor[1]) / zoom + at('y') * .32 * grow
      return [
        clamp(x, Math.min(0, view[0]), Math.max(view[0], 1 - width)),
        clamp(y, Math.min(0, view[1]), Math.max(view[1], 1 - height)),
        width, height
      ]
    }
    function draw() {
      const { at } = art, made = next && turn >= .5 ? next : now
      const box = camera(made), fade = turn > 0 ? swell(Math.abs(1 - 2 * turn)) : 1
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.useProgram(art.made)
      gl.bindVertexArray(art.array)
      gl.disable(gl.BLEND)
      for (const [unit, name] of SHEETS.entries()) {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, made[name])
      }
      gl.uniform4f(at.view, ...box)
      gl.uniform2f(at.soft, ...made.soft)
      gl.uniform1f(at.fade, fade)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      const opening = made.opening ? swell(clamp((clock - opened) / 2.4, 0, 1)) : 1
      sprinkle(made, box, fade * opening)
    }
    function sprinkle(made, box, fade) {
      if (fade <= 0) return
      const { at } = dots, { scene, soft } = made
      gl.useProgram(dots.made)
      gl.bindVertexArray(dots.array)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.uniform4f(at.view, ...box)
      gl.uniform2f(at.size, W, H)
      scene.faces.forEach((face, i) => gl.uniform3f(at['face' + i], ...face))
      gl.uniform2f(at.soft, ...soft)
      gl.uniform1f(at.time, clock)
      gl.uniform1f(at.fade, fade)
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
    }
    function start() {
      begun = true
      opened = now.born = clock
      now.opening = true
      announce(now)
      wake()
    }
    const announce = made => onScene(made.scene, () => {
      const { left, top } = host.getBoundingClientRect(), [x, y, w, h] = camera(made)
      return { left: left - x / w * W, top: top - y / h * H, width: W / w, height: H / h }
    })
    function advance() {
      if (!begun) return
      const age = clock - now.born
      if (age > .8) prepare()
      if (next && !turn && age >= HOLD) {
        next.born = clock
      }
      if (next && (turn || age >= HOLD)) {
        const progress = clamp((clock - next.born) / FADE, .0001, 1)
        if (turn < .5 && progress >= .5) announce(next)
        turn = progress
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
      // Đang cuộn hay đang đổi cảnh thì vẽ từng khung hình, còn lại ba mươi hình mỗi giây là đủ mượt.
      if (!turn && time - moving > 260 && time - last < 1000 / 30 - 4) return
      const gap = time - last, dt = Math.min(.12, gap / 1000)
      last = time
      if (document.querySelector('dialog[open]')) return
      clock += dt
      advance()
      draw()
      pace(gap)
    }
    /* Máy không theo kịp thì giảm độ phân giải của canvas. */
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
    function wake() {
      cancelAnimationFrame(frame)
      if (!gl || !seen || document.hidden) return
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
    document.addEventListener('visibilitychange', wake)

    api.ready = build().catch(() => false)
    /* Khách đã tới nơi: bắt đầu chuyển động và chạy đồng hồ đổi cảnh. */
    api.open = () => {
      if (opened >= 0) return
      opened = clock
      if (canvas?.isConnected) start()
    }
    return api
  }

  return Object.freeze({ mount, SCENES })
})()
