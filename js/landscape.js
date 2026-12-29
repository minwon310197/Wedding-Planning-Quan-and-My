/*
 * Khung cảnh sau thiệp: một ngày một đêm ở cùng một khu vườn. Khách cuộn tới đâu, trời đất đổi tới đó.
 * - Cả trang chỉ có một canvas đứng yên sau nội dung. Mỗi mục của thiệp có một cảnh, cảnh này tan sang cảnh kia theo đúng tay cuộn
 *   nên không mục nào có đường ranh: bầu trời đổi màu trước, mặt đất theo sau, ống kính vẫn tiến tới một mạch.
 * - Mỗi cảnh gồm một tấm ảnh và một bản đồ xám bốn ô (đuôi -ban-do, dựng bằng art/landscape/build.py):
 *   gần xa | gió lay | mặt nước | nguồn sáng. Nhờ vậy cỏ, rèm, hoa đung đưa, nước gợn, đèn nến lung linh, còn mây và sương thì trôi.
 * - Khách nhảy xa bằng thanh điều hướng thì khung hình đang có tan thẳng sang cảnh mới, không chạy qua các cảnh ở giữa.
 * - Chỉ giữ ảnh của cảnh đang xem và hai cảnh kề. Đứng yên thì vẽ ba mươi hình mỗi giây, máy chậm thì vẽ thưa điểm ảnh hơn.
 * - Không có WebGL2 hoặc ?calm=1 thì js/scenes.js đặt chính các tấm ảnh này làm nền tĩnh, đổi cảnh bằng cách mờ dần.
 */
'use strict';
window.LandscapeCanvas = (() => {
  const calm = window.MotionChoice
  const tall = window.matchMedia('(max-aspect-ratio: 1/1)')
  const ART = './assets/generated/'
  /*
   * horizon: đường chân trời trong ảnh. squeeze: màn hình hẹp được ép ngang ảnh lại chừng này, để hai mép ảnh không bị cắt mất.
   * air: [gió, gợn nước, mây, sương]. wash: phủ giấy ngà ở nửa trên và ở chân cảnh, để chữ luôn dễ đọc. glow: đom đóm và bụi sáng.
   * dim: cùng khung cảnh lúc chưa lên đèn; có ảnh này thì đèn sáng dần dọc lối đi khi khách tới.
   */
  const SCENES = {
    may: { file: 'canh-bien-may', horizon: .7, squeeze: 1.2, air: [.007, 0, .5, .75], wash: [.24, .3], glow: .3 },
    ho: { file: 'canh-ho-sang', horizon: .7, squeeze: 1.2, air: [.006, .0065, .5, .5], wash: [.1, .2], glow: .35 },
    vuon: { file: 'garden-dusk', dim: true, horizon: .77, squeeze: 1, air: [.0022, 0, .34, .2], wash: [.04, 0], glow: 1 },
    kinh: { file: 'canh-nha-kinh', horizon: .7, squeeze: 1, air: [.002, 0, .34, .3], wash: [.1, .06], glow: .9 },
    nen: { file: 'canh-ho-nen', horizon: .7, squeeze: 1.1, air: [.003, .0048, .4, .35], wash: [.1, .1], glow: .7 },
    voan: { file: 'canh-hien-voan', horizon: .7, squeeze: 1.4, air: [.016, 0, .45, .4], wash: [.06, .26], glow: .35 },
    doi: { file: 'canh-doi-co', horizon: .7, squeeze: 1.15, air: [.008, 0, .5, .4], wash: [.08, .16], glow: .55 }
  }
  const picture = name => ART + SCENES[name].file + (tall.matches ? '-tall' : '-wide') + '.webp'

  const VERTEX = `#version 300 es
in vec2 corner;
out vec2 spot;
void main() {
  spot = vec2(corner.x * .5 + .5, .5 - corner.y * .5);
  gl_Position = vec4(corner, 0., 1.);
}`
  const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D photoA, mapA, photoB, mapB, unlit, fog, past;
uniform vec4 cropA, cropB, poseA, poseB, airA, airB;
uniform vec2 groundA, groundB, washA, washB;
uniform float blend, time, keep;
in vec2 spot;
out vec4 color;
const vec3 PEARL = vec3(1., .984, .968);

// Bốn ô xám của bản đồ: 0 gần xa, 1 gió, 2 nước, 3 nguồn sáng. Chừa nửa điểm ảnh ở mép ô để không lem sang ô bên.
float trait(sampler2D map, vec2 p, vec2 cell) {
  vec2 edge = 1. / vec2(textureSize(map, 0));
  return textureLod(map, clamp(p * .5, edge, .5 - edge) + cell * .5, 0.).r;
}
float drift(vec2 p) { return texture(fog, p).r; }

/* pose: góc nhìn ngang, dọc, quãng tiến vào, đèn đã sáng tới đâu. ground: đường chân trời, có ảnh lúc chưa lên đèn hay không. */
vec3 view(sampler2D photo, sampler2D map, vec4 crop, vec4 pose, vec4 air, vec2 ground) {
  vec2 uv = crop.xy + spot * crop.zw, core = vec2(.5, ground.x), p = uv;
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  float depth = 0.;
  for (int i = 0; i < 4; i++) {
    depth = trait(map, p, vec2(0.));
    p = core + (uv - core) * (1. - pose.z * (.3 + depth)) - pose.xy * depth;
  }
  // Gió đi thành từng luồng ngang qua cảnh, nên cỏ và rèm không lay cùng một nhịp.
  float loose = trait(map, p, vec2(1., 0.));
  if (loose > .01) {
    float gust = drift(vec2(p.x * .42 - time * .032, p.y * .3 + time * .006)) - .5, phase = p.x * 7. + p.y * 3.;
    p += loose * air.x * vec2(sin(time * .83 + phase) * .5 + sin(time * 1.47 + phase * 1.8) * .22 + gust * 2.6, sin(time * .71 + phase * 1.3) * .22 + gust * .5);
  }
  float wet = trait(map, p, vec2(0., 1.)), near = clamp((p.y - ground.x) / (1. - ground.x), 0., 1.), swell = 0.;
  if (wet > .01) {
    float wide = mix(2.2, .8, near), high = mix(24., 6., near);
    float one = drift(vec2(p.x * wide + time * .011, p.y * high - time * .034)) - .5, two = drift(vec2(p.x * wide * 1.7 - time * .016, p.y * high * 1.6 + time * .027) + .37) - .5;
    swell = one + two;
    p += wet * air.y * mix(.2, 1., near) * vec2((one - two) * .5, swell);
  }
  // Trời trong đọc từ bản ảnh thu nhỏ, để các dải màu rất êm không lộ ô vuông do nén ảnh.
  float bare = 1. - smoothstep(.006, .05, depth);
  vec3 tone = mix(textureGrad(photo, p, dx, dy).rgb, textureLod(photo, p, 4.).rgb, bare);
  float lamp = trait(map, p, vec2(1., 1.)), flicker = .84 + .16 * sin(time * 2.1 + p.x * 41.) * sin(time * 3.1 + p.y * 33. + p.x * 9.);
  if (ground.y > .5) {
    // Đèn sáng dần dọc lối đi, từ chỗ khách đứng tới cổng hoa.
    vec3 before = textureGrad(unlit, p, dx, dy).rgb;
    float soft = trait(map, uv, vec2(0.)), reach = pose.w * 1.9 - .3;
    tone = mix(before, tone, smoothstep(1. - soft - .25, 1. - soft + .25, reach));
  } else tone *= mix(1., mix(.74, 1., pose.w), lamp);
  tone += vec3(1., .7, .38) * lamp * pose.w * .26 * flicker;
  tone += vec3(1., .96, .9) * wet * smoothstep(-.05, .6, swell) * .11;
  // Mây mỏng và sương trôi, chỉ nằm trên trời và quanh chân đồi, không phủ lên vật ở gần.
  float far = 1. - smoothstep(.01, .09, depth);
  float cloud = drift(uv * vec2(.5, 1.25) + vec2(time * .0032, 0.)) * .62 + drift(uv * vec2(1.15, 3.1) + vec2(time * .0054, .4)) * .38;
  tone = mix(tone, mix(tone, vec3(1., .975, .955), .82), far * air.z * smoothstep(.44, .78, cloud));
  float band = (uv.y - ground.x - .015) / .075, low = drift(uv * vec2(.9, 2.2) + vec2(-time * .0068, time * .0012));
  tone = mix(tone, mix(tone, vec3(1., .972, .95), .85), exp(-band * band) * air.w * smoothstep(.3, .75, low) * (1. - smoothstep(.25, .6, depth)));
  return tone;
}
vec3 paper(vec3 tone, vec2 wash) { return mix(tone, PEARL, mix(wash.x, wash.y, smoothstep(.45, .92, spot.y))); }

void main() {
  vec3 tone;
  if (blend <= 0.) tone = paper(view(photoA, mapA, cropA, poseA, airA, groundA), washA);
  else if (blend >= 1.) tone = paper(view(photoB, mapB, cropB, poseB, airB, groundB), washB);
  else {
    // Trời đổi trước, đất đổi sau, mép tan theo mây chứ không thành một đường.
    float turn = drift(spot * vec2(.45, .6) + .13) * .45 + smoothstep(.5, 1., spot.y) * .5;
    float part = smoothstep(0., 1., (blend * 1.75 - turn) / .75);
    vec3 from = paper(view(photoA, mapA, cropA, poseA, airA, groundA), washA), to = paper(view(photoB, mapB, cropB, poseB, airB, groundB), washB);
    tone = mix(mix(from, to, part), PEARL, .3 * part * (1. - part));
  }
  if (keep > 0.) tone = mix(tone, textureLod(past, vec2(spot.x, 1. - spot.y), 0.).rgb, keep);
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(127.1, 311.7))) * 43758.5453) - .5;
  color = vec4(tone + grain / 160., 1.);
}`
  /* Đom đóm và bụi sáng: mỗi hạt lơ lửng một nhịp riêng, sáng lên rồi tắt, hạt gần dời nhiều hơn hạt xa. */
  const SPARK_VERTEX = `#version 300 es
in vec4 seed;
uniform float time, glow, unit, ratio;
uniform vec2 look;
out float seen;
void main() {
  float rise = fract(seed.y - time * .0045 * (.5 + seed.z)), near = .4 + seed.z;
  vec2 at = vec2(seed.x + sin(time * .21 * near + seed.w * 6.3) * .028, .5 + rise * .5 + sin(time * .33 + seed.w * 9.) * .012) + look * near * 1.4;
  seen = glow * pow(max(0., sin(time * (.42 + seed.z * .5) + seed.w * 6.28)), 2.5) * smoothstep(0., .16, rise) * smoothstep(1., .9, rise);
  gl_Position = vec4(at.x * 2. - 1., 1. - at.y * 2., 0., 1.);
  gl_PointSize = unit * (13. + 25. * seed.z * seed.z);
}`
  const SPARK_FRAGMENT = `#version 300 es
precision mediump float;
in float seen;
out vec4 color;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float light = exp(-d * d * 60.) + .34 * exp(-d * d * 9.) * (1. - smoothstep(.7, 1., d));
  color = vec4(mix(vec3(1., .74, .4), vec3(1., .95, .82), exp(-d * d * 60.)) * light * seen, 0.);
}`
  const SPARKS = 34

  // Dùng chung cách dựng chương trình và nạp ảnh với js/space.js.
  const { program, linked, load, pointer } = window.SpaceCanvas?.kit ?? {}
  let gl, canvas, host, main, scenic, dots, sky, spray, fog, past
  let stops = [], marks = [], pos = 0, keep = 0, from = 0
  let frame = 0, last = 0, clock = 0, moving = 0, lastY = -1, sharp = 1, counted = 0, late = 0, covered = false, still = false
  let look = [0, 0], shine = .6, music = 0
  const shelf = new Map()

  // ---------- Dựng ----------
  function texture(image, repeat = false) {
    const made = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, made)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    return made
  }
  /* Tấm nhiễu mềm lặp kín bốn phía, dùng cho mây, sương, gió và gợn nước. */
  function noise() {
    const side = 256, sum = new Float32Array(side * side)
    for (const [cells, weight] of [[4, .46], [8, .27], [16, .15], [32, .08], [64, .04]]) {
      const grid = Float32Array.from({ length: cells * cells }, Math.random), at = (x, y) => grid[(y % cells) * cells + x % cells]
      const step = Array.from({ length: side }, (_, i) => { const t = i * cells / side, f = t % 1; return [Math.floor(t), f * f * (3 - 2 * f)] })
      for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
        const [i, u] = step[x], [j, v] = step[y]
        sum[y * side + x] += weight * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v)
      }
    }
    // Kéo giãn cho đủ từ tối tới sáng, vì cộng nhiều lớp thì các giá trị dồn về giữa.
    const low = sum.reduce((a, b) => Math.min(a, b)), high = sum.reduce((a, b) => Math.max(a, b)), sheet = new ImageData(side, side)
    sum.forEach((value, i) => sheet.data.fill(Math.round((value - low) / (high - low) * 255), i * 4, i * 4 + 3))
    for (let i = 3; i < sheet.data.length; i += 4) sheet.data[i] = 255
    return sheet
  }
  function shape(made, data, name, size) {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
    const place = gl.getAttribLocation(made, name)
    gl.enableVertexAttribArray(place)
    gl.vertexAttribPointer(place, size, gl.FLOAT, false, 0, 0)
    return vao
  }
  const slots = made => Object.fromEntries(Array.from({ length: gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS) }, (_, i) => gl.getActiveUniform(made, i).name)
    .map(name => [name, gl.getUniformLocation(made, name)]))

  async function build() {
    canvas = document.createElement('canvas')
    canvas.className = 'landscape'
    canvas.setAttribute('aria-hidden', 'true')
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true })
    if (!gl) return false
    const made = program(gl, VERTEX, FRAGMENT), points = program(gl, SPARK_VERTEX, SPARK_FRAGMENT)
    if (!await linked(gl, made) || !await linked(gl, points)) return false
    scenic = { made, at: slots(made) }
    dots = { made: points, at: slots(points) }
    sky = shape(made, [-1, -1, 3, -1, -1, 3], 'corner', 2)
    spray = shape(points, Array.from({ length: SPARKS * 4 }, Math.random), 'seed', 4)
    fog = texture(noise(), true)
    past = gl.createTexture()
    gl.useProgram(made)
    for (const [unit, name] of ['photoA', 'mapA', 'photoB', 'mapB', 'unlit', 'fog', 'past'].entries()) gl.uniform1i(scenic.at[name], unit)
    canvas.addEventListener('webglcontextlost', () => {
      cancelAnimationFrame(frame)
      gl = null
      canvas.remove()
      host.classList.remove('has-landscape')
    })
    return true
  }

  /* Giải mã ảnh ở luồng phụ, vì nạp thẳng thẻ ảnh thì trình duyệt giải mã lại ngay giữa lúc khách đang cuộn. */
  const sheet = url => fetch(url).then(answer => answer.ok ? answer.blob() : Promise.reject(new Error(url))).then(blob => createImageBitmap(blob)).catch(() => load(url))
  const nextFrame = () => new Promise(requestAnimationFrame)
  /* Ảnh của một cảnh. Trả về cảnh khi đã nằm sẵn trong card đồ họa, không thì bắt đầu tải và trả về null. */
  function fetchScene(name) {
    const url = picture(name)
    let scene = shelf.get(name)
    if (scene?.url === url) return scene.photo ? scene : null
    if (scene) forget(name)
    scene = { url }
    shelf.set(name, scene)
    const files = [url, url.replace('.webp', '-ban-do.webp'), ...(SCENES[name].dim ? [url.replace('.webp', '-unlit.webp')] : [])]
    Promise.all(files.map(sheet)).then(async ([photo, map, unlit]) => {
      const made = { ratio: photo.width / photo.height }
      // Mỗi khung hình chỉ đưa một tấm vào card đồ họa.
      for (const [kind, image] of Object.entries({ map, unlit, photo })) {
        if (!image) continue
        await nextFrame()
        if (!gl) return
        gl.activeTexture(gl.TEXTURE7)
        made[kind] = texture(image)
        image.close?.()
      }
      if (shelf.get(name) !== scene) return drop(made)
      Object.assign(scene, made)
      // Cảnh về trễ thì hiện dần lên từ khung hình đang có, không bật ra.
      hold(1100)
      wake()
    }).catch(() => { if (shelf.get(name) === scene) setTimeout(() => shelf.delete(name), 4000) })
    return null
  }
  function drop(scene) {
    for (const kind of ['photo', 'map', 'unlit']) if (scene[kind]) gl?.deleteTexture(scene[kind])
  }
  function forget(name) {
    drop(shelf.get(name))
    shelf.delete(name)
  }

  function fit() {
    if (!gl) return
    const width = host.clientWidth, height = host.clientHeight
    if (!width || !height) return
    // Cảnh là ảnh mềm nằm sau chữ: vẽ dày hơn 1,5 điểm hoặc quá một triệu rưỡi điểm ảnh thì mắt không thấy khác, chỉ tốn máy.
    const scale = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(1.5e6 / (width * height))) * sharp
    const size = [Math.round(width * scale), Math.round(height * scale)]
    if (canvas.width === size[0] && canvas.height === size[1]) return
    canvas.width = size[0]
    canvas.height = size[1]
    keep = 0
    measure()
    draw()
  }

  // ---------- Đường đi ----------
  /* Mốc của từng mục: cảnh mới bắt đầu tan vào khi mục ló lên ở mép dưới và thay hẳn khi mục lên tới một phần ba màn hình. */
  function measure() {
    if (!main) return
    marks = stops.map(({ node }) => node.getBoundingClientRect().top + scrollY)
  }
  function goal() {
    let sum = 0
    for (let i = 1; i < marks.length; i++) {
      const t = Math.max(0, Math.min(1, (scrollY + innerHeight * .94 - marks[i]) / (innerHeight * .62)))
      sum += t * t * (3 - 2 * t)
    }
    return sum
  }
  /* Chụp lại khung hình đang có rồi cho nó tan dần: mọi chỗ không nối liền được đều đi qua đây nên không bao giờ giật. */
  function hold(long) {
    if (!gl || !canvas.width || !canvas.isConnected || host.classList.contains('is-blank')) return
    draw()
    gl.activeTexture(gl.TEXTURE6)
    gl.bindTexture(gl.TEXTURE_2D, past)
    gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, canvas.width, canvas.height, 0)
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value)
    keep = 1
    from = long
  }

  // ---------- Vẽ ----------
  function crop(scene, { horizon, squeeze }) {
    const wide = canvas.width / canvas.height, room = 1.07
    // Màn hình hẹp hơn ảnh thì ép ngang một chút trước khi cắt, để rèm và lau sậy ở hai mép còn trong khung.
    const pinch = Math.min(squeeze, Math.max(1, scene.ratio / wide)), ratio = scene.ratio / pinch
    const size = wide > ratio ? [1 / room, ratio / wide / room] : [wide / ratio / room, 1 / room]
    // Chân trời luôn nằm ở cùng một độ cao trên màn hình, nên hai cảnh kề nhau tan vào nhau mà đường chân trời không nhảy.
    const top = Math.max(.01, Math.min(.99 - size[1], horizon - size[1] * .7))
    return [(1 - size[0]) / 2, top, ...size]
  }
  function dress(side, stop, scene, away) {
    const { at } = scenic, look_ = SCENES[stop.scene], first = side === 'A' ? 0 : 2
    for (const [unit, kind] of [[first, 'photo'], [first + 1, 'map']]) {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, scene[kind])
    }
    if (scene.unlit) {
      gl.activeTexture(gl.TEXTURE4)
      gl.bindTexture(gl.TEXTURE_2D, scene.unlit)
    }
    gl.uniform4f(at['crop' + side], ...crop(scene, look_))
    // away: -1 lúc vừa tới, 0 khi đang ở cảnh, 1 khi rời đi. Ống kính tiến tới suốt cả quãng.
    gl.uniform4f(at['pose' + side], look[0], look[1] + away * .012, .075 + away * .07 + .012 * Math.sin(clock * .13), stop.lamp)
    gl.uniform4f(at['air' + side], ...look_.air)
    gl.uniform2f(at['ground' + side], look_.horizon, scene.unlit ? 1 : 0)
    gl.uniform2f(at['wash' + side], ...look_.wash)
  }
  function draw() {
    if (!gl || !stops.length) return
    const index = Math.max(0, Math.min(stops.length - 1, Math.floor(pos))), next = Math.min(stops.length - 1, index + 1), share = pos - index
    let a = fetchScene(stops[index].scene), b = share > 0 && next !== index ? fetchScene(stops[next].scene) : null
    let blend = share
    // Ảnh của một bên chưa về thì tạm đứng ở bên đã có.
    if (!a && !b) return blank(true)
    if (!b) blend = 0
    if (!a) blend = 1
    blank(false)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.disable(gl.BLEND)
    gl.useProgram(scenic.made)
    gl.bindVertexArray(sky)
    dress('A', stops[a ? index : next], a ?? b, a ? share : share - 1)
    dress('B', stops[b ? next : index], b ?? a, b ? share - 1 : share)
    for (const [unit, sheet] of [[5, fog], [6, past]]) {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, sheet)
    }
    gl.uniform1f(scenic.at.blend, blend)
    gl.uniform1f(scenic.at.time, clock)
    gl.uniform1f(scenic.at.keep, keep * keep * (3 - 2 * keep))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    const glow = SCENES[stops[index].scene].glow * (1 - share) + SCENES[stops[next].scene].glow * share
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.useProgram(dots.made)
    gl.bindVertexArray(spray)
    gl.uniform1f(dots.at.time, clock)
    gl.uniform1f(dots.at.glow, glow * shine)
    gl.uniform1f(dots.at.unit, canvas.width / host.clientWidth)
    gl.uniform2f(dots.at.look, look[0], look[1])
    gl.drawArrays(gl.POINTS, 0, SPARKS)
  }
  function blank(value) { host.classList.toggle('is-blank', value) }

  function tick(now) {
    frame = requestAnimationFrame(tick)
    if (scrollY !== lastY) moving = now
    lastY = scrollY
    const busy = now - moving < 700 || keep > 0
    if (still ? !busy : !busy && now - last < 1000 / 30 - 4) return
    // Vừa gọi dậy thì mốc giờ của khung hình có thể còn đứng trước last: không cho cảnh trôi ngược.
    const gap = Math.max(0, now - last), dt = Math.min(.05, gap / 1000), wanted = goal()
    last = now
    clock += dt
    // Quãng nhảy dài thì tan thẳng sang cảnh đích.
    if (Math.abs(wanted - pos) > 1.6) {
      hold(900)
      pos = wanted
    } else pos += (wanted - pos) * (1 - Math.exp(-dt * 6))
    if (Math.abs(wanted - pos) < .002) pos = wanted
    keep = Math.max(0, keep - dt * 1000 / from)
    const ease = 1 - Math.exp(-dt * 2.6), x = Math.sin(clock * .11) * .008 - pointer.x * .014, y = Math.sin(clock * .083 + 1) * .004 - pointer.y * .006
    look = [look[0] + (x - look[0]) * ease, look[1] + (y - look[1]) * ease]
    pointer.x += (pointer.tx - pointer.x) * ease
    pointer.y += (pointer.ty - pointer.y) * ease
    shine += (.6 + .55 * music - shine) * (1 - Math.exp(-dt * .8))
    const here = Math.round(pos)
    // Đèn chỉ sáng dần khi khách đã tới cảnh, và giữ sáng khi khách quay lại.
    for (const [i, stop] of stops.entries()) if (stop.lamp < 1 && Math.abs(pos - i) < .45) stop.lamp = Math.min(1, stop.lamp + dt / 4.6)
    draw()
    arrive(here)
    pace(gap)
  }
  let current = -1
  function arrive(here) {
    if (here === current || !stops[here]) return
    current = here
    // Tải trước cảnh kề, trả lại ảnh của các cảnh ở xa.
    const near = new Set([here - 1, here, here + 1].map(i => stops[i]?.scene))
    for (const name of near) if (name) fetchScene(name)
    for (const name of [...shelf.keys()]) if (!near.has(name) && shelf.get(name).photo && !stops.some((stop, i) => stop.scene === name && Math.abs(pos - i) < 1.7)) forget(name)
  }
  /* Máy không theo kịp thì vẽ thưa điểm ảnh hơn; vẫn chậm thì cảnh chỉ đổi khi khách cuộn, lúc đọc thì đứng yên. */
  function pace(gap) {
    if (gap > 400) return
    counted += 1
    if (gap > 54) late += 1
    if (counted < 80) return
    if (late > 34) {
      if (sharp > .5) {
        sharp *= .72
        fit()
      } else still = true
    }
    counted = late = 0
  }
  function wake() {
    cancelAnimationFrame(frame)
    if (!gl || document.hidden || covered || !main || main.hidden) return
    last = performance.now()
    moving = last
    frame = requestAnimationFrame(tick)
  }

  // ---------- Nối vào trang ----------
  /* Dựng sẵn khi khách còn ngắm phong bì. Trả về false khi máy không vẽ được. */
  let making = null
  function prepare(parent) {
    if (calm.matches || navigator.connection?.saveData || !program) return Promise.resolve(false)
    host = parent
    return making ??= build().catch(() => false).then(ready => {
      if (!ready) gl = null
      return Boolean(ready)
    })
  }
  /* path: danh sách { node, scene } theo thứ tự các mục đang hiện. Gọi khi thiệp đã mở. */
  async function enter(content, path) {
    if (!await making || !gl) return false
    main = content
    stops = path.map(stop => ({ ...stop, lamp: 0 }))
    host.append(canvas)
    host.classList.add('has-landscape', 'is-blank')
    measure()
    pos = goal()
    new ResizeObserver(fit).observe(host)
    new ResizeObserver(() => { measure(); wake() }).observe(main)
    tall.addEventListener('change', () => { current = -1; wake() })
    fit()
    wake()
    return true
  }
  document.addEventListener('visibilitychange', wake)

  return Object.freeze({
    prepare, enter, picture,
    /* Tải sẵn cảnh đầu tiên khi khách còn ngắm phong bì. */
    warm(name) { load?.(picture(name)).catch(() => {}) },
    /* Phòng ảnh đang phủ kín trang thì cảnh nghỉ. */
    cover(value) {
      covered = value
      // Chỉ giữ cảnh đang đứng, trả lại bộ nhớ của các cảnh kề. Quay về trang thì arrive() tải lại.
      if (value && gl) for (const name of [...shelf.keys()]) if (name !== stops[Math.round(pos)]?.scene && shelf.get(name).photo) forget(name)
      current = -1
      wake()
    },
    /* Nhạc dày lên thì đom đóm sáng hơn, nhạc lắng thì dịu lại. */
    glow(value) { music = value }
  })
})()
