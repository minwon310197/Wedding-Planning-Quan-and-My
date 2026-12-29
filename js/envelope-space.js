/*
 * Không gian ba chiều của màn thư chưa mở: phong bì đứng giữa một sảnh vòm nhìn ra vườn, hai lớp rèm voan, hai cụm hoa sát ống kính.
 * - Phòng, rèm xa, rèm gần là ba lớp ảnh có khoảng cách thật tính bằng mét (art/envelope/room.py, art/envelope/space.py), nên góc nhìn dời đi
 *   thì lớp gần dời nhiều, lớp xa dời ít, và phần khuất sau rèm vẫn có hình. Sàn, tường và từng bông hoa còn có bản đồ sâu riêng (đuôi -sau).
 * - Góc nhìn đi theo cùng nhịp với ảnh bìa (js/gate.js): tự trôi rất chậm, thêm theo con trỏ, ngón tay và độ nghiêng của máy.
 *   Cùng góc nhìn đó ghi vào --ex, --ey của phong bì, để css/envelope.css nghiêng phong bì, tách tầng nơ, hoa, dấu sáp và đổi chỗ bắt sáng của nhũ.
 * - enter(): rèm vén ra, hoa vươn vào. fly(): lúc mở thư, ống kính đi xuyên qua hai lớp rèm về phía khu vườn.
 * - Không có WebGL2, khách bật tiết kiệm dữ liệu thì các lớp ảnh vẫn dời theo góc nhìn bằng CSS. ?calm=1 thì mọi thứ đứng yên.
 */
'use strict';
window.EnvelopeSpace = (() => {
  const calm = window.MotionChoice
  // Khoảng cách tới ống kính, viết theo nghịch đảo mét (1 / mét). REST là chỗ đứng yên khi góc nhìn dời; phong bì coi như nằm ở đó.
  // room: cụm hoa được dời vào trong nhiều nhất chừng này bề rộng của nó, vì phần cành nằm ngoài màn hình chỉ có bấy nhiêu.
  const REST = .15, DRAPE = { far: 1 / 7.6, near: 1 / 3.8 }, FLOWER = { at: .30, tall: .085, room: .075 }
  const RANGE = [1 / 22, 1 / 4.4]   // khớp FAR, NEAR trong art/envelope/space.py
  // field: hai lần tang của nửa góc nhìn dọc. sway: ống kính dời ngang, dọc tối đa bao nhiêu mét. tie: độ cao chỗ thắt của rèm xa, rèm gần trên ảnh.
  const PLATES = {
    tall: { ratio: .5, field: .9326, sway: [.17, .07], tie: [.472, .692] },
    wide: { ratio: 1.6, field: .6887, sway: [.32, .09], tie: [.462, .760] }
  }
  const MARGIN = .05   // ảnh nền phủ rộng hơn màn hình chừng này mỗi bên, giống inset trong css/envelope.css
  const FLIGHT = 3.35, LEVELS = [2, 1.5, 1.1, .8], MOTES = 46

  const NOISE = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}`
  // Điểm trên ảnh (0..1) của một vật cách ống kính 1/d mét, khi nhìn qua điểm at của khung hình. move: dời ngang, dọc; z: quãng tiến vào.
  const SEAT = `
uniform vec4 crop;
uniform vec3 move;
const float REST = ${REST};
vec2 seat(vec2 at, float d) { return .5 + (at - .5) * (1. - move.z * d) + move.xy * (d - REST); }
vec2 view(vec2 at, float d) { return ((.5 + (at - .5 - move.xy * (d - REST)) / (1. - move.z * d)) - crop.xy) / crop.zw; }`
  const SCENE = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D room, deep, far, near;
uniform vec2 tie;
uniform float time, part, wide;
in vec2 spot;
out vec4 color;
${NOISE}
${SEAT}
/* Rèm voan: đỉnh và chỗ thắt đứng yên, phần giữa phồng nhẹ theo gió. part là quãng rèm còn khép lại. */
vec4 cloth(sampler2D sheet, vec2 at, vec2 dx, vec2 dy, float d, float knot, float closed, float phase) {
  vec2 p = seat(at, d);
  float side = p.x < .5 ? 1. : -1., from = side > 0. ? p.x : 1. - p.x;
  from /= 1. + closed;
  float loose = smoothstep(.02, .34, abs(p.y - knot)) * (p.y < knot ? smoothstep(0., .3, p.y) : 1.);
  float gust = .7 + .3 * sin(time * .33 + phase);
  from += (sin(p.y * 6.5 - time * .75 + phase + side) + .45 * sin(p.y * 13. + time * 1.15 + from * 20.)) * .026 * from * loose * gust;
  float fold = sin(from * 74. + 1.3 * sin(p.y * 5. - time * .6 + phase) - time * .42);
  vec4 tone = textureGrad(sheet, vec2(side > 0. ? from : 1. - from, p.y), dx, dy);
  tone.rgb *= 1. + .035 * fold * loose * gust;
  // Lúc bay xuyên qua, tấm rèm sát ống kính tan đi chứ không đập vào mặt.
  return tone * smoothstep(.1, .34, 1. - move.z * d);
}
void main() {
  vec2 at = crop.xy + spot * crop.zw, dx = dFdx(at), dy = dFdy(at);
  // Dò từ sàn gần tới khu vườn xa, dừng ở lớp đầu tiên chạm mặt ảnh.
  float level = 1., gap = .1;
  vec2 here = seat(at, ${RANGE[1]});
  float found = textureLod(deep, here, 0.).r;
  for (int i = 0; i < 10; i++) {
    if (found >= level) break;
    level -= gap;
    here = seat(at, mix(${RANGE[0]}, ${RANGE[1]}, level));
    found = textureLod(deep, here, 0.).r;
  }
  for (int i = 0; i < 4; i++) {
    gap *= .5;
    level += found >= level ? gap : -gap;
    here = seat(at, mix(${RANGE[0]}, ${RANGE[1]}, level));
    found = textureLod(deep, here, 0.).r;
  }
  vec3 tone = textureGrad(room, here, dx, dy).rgb;
  // Lá ngoài vườn và mặt sàn bóng lay ánh nắng.
  float air = cloud(vec2(here.x * 9. + time * .10, here.y * 14. - time * .07)) - .5;
  tone *= 1. + air * .05;
  // Nắng xiên từ vòm cửa vào phòng, chuyển rất chậm.
  vec2 ray = (at - vec2(.72, -.06)) * vec2(wide, 1.);
  float turn = atan(ray.x, ray.y);
  float beam = smoothstep(.40, .92, cloud(vec2(turn * 9. + time * .05, time * .06)) * .66 + cloud(vec2(turn * 21. - time * .06, 4.)) * .34);
  vec3 sun = vec3(1., .93, .80) * beam * smoothstep(1.25, .1, length(ray));
  vec4 back = cloth(far, at, dx, dy, ${DRAPE.far}, tie.x, part * .5, 1.7), front = cloth(near, at, dx, dy, ${DRAPE.near}, tie.y, part, 0.);
  tone = tone * (1. - back.a) + back.rgb;
  tone += sun * .085 * (1.1 - tone);
  tone = tone * (1. - front.a) + front.rgb;
  color = vec4(min(tone, 1.) + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
}`

  // Một cụm hoa. place là khung của nó trên màn hình (trái, trên, rộng, cao, theo phần màn hình); pivot là góc cắm hoa.
  const STEM = `#version 300 es
in vec2 corner;
out vec2 leaf;
uniform vec4 place;
uniform vec2 pivot;
uniform float grown;
${SEAT}
void main() {
  leaf = mix(mix(vec2(-.24), vec2(-.06), pivot), mix(vec2(1.06), vec2(1.24), pivot), corner * .5 + .5);
  vec2 rest = place.xy + leaf * place.zw + (pivot * 2. - 1.) * (1. - grown) * place.zw * .42;
  vec2 pos = view(crop.xy + rest * crop.zw, ${FLOWER.at});
  gl_Position = vec4(pos.x * 2. - 1., 1. - pos.y * 2., 0., 1.);
}`
  const FLOWERS = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D photo, deep;
uniform vec2 pivot, lean, size;
uniform float time, fade;
in vec2 leaf;
out vec4 color;
/* Phía góc cắm, ảnh soi gương qua mép để cụm hoa nối dài ra ngoài màn hình; góc nhìn dời xa tới đâu cũng không lộ mép cắt. */
vec2 mirror(vec2 p) { return mix(abs(p), 1. - abs(1. - p), pivot); }
bool inside(vec2 p) { return p.x > 0. && p.y > 0. && p.x < 1. && p.y < 1.; }
void main() {
  // Cành đung đưa quanh góc cắm: càng xa góc càng lay nhiều.
  vec2 arm = leaf - pivot;
  float reach = dot(arm, arm), sway = (sin(time * .62 + pivot.x * 2.) + .4 * sin(time * 1.13 + leaf.x * 4.)) * .012 * reach;
  vec2 at = leaf + vec2(-arm.y, arm.x) * sway, dx = dFdx(leaf), dy = dFdy(leaf);
  float level = 1., gap = 1. / 14.;
  vec2 here = mirror(at + lean);
  float found = inside(here) ? textureLod(deep, here, 0.).r : 0.;
  for (int i = 0; i < 14; i++) {
    if (found >= level) break;
    level -= gap;
    here = mirror(at + lean * level);
    found = inside(here) ? textureLod(deep, here, 0.).r : 0.;
  }
  for (int i = 0; i < 3; i++) {
    gap *= .5;
    level += found >= level ? gap : -gap;
    here = mirror(at + lean * level);
    found = inside(here) ? textureLod(deep, here, 0.).r : 0.;
  }
  vec4 tone = inside(here) ? textureGrad(photo, here, dx, dy) : vec4(0.);
  // Bóng mềm đổ xuống rèm và sàn phía sau.
  vec2 under = mirror(at + lean * -.6 - vec2(.006, .03));
  float shade = textureLod(photo, clamp(under, 0., 1.), 4.6).a * smoothstep(-.06, .02, min(min(under.x, under.y), min(1. - under.x, 1. - under.y)));
  color = (tone + vec4(vec3(.36, .34, .38), 1.) * shade * .24 * (1. - tone.a)) * fade;
}`

  // Bụi vàng lơ lửng trong nắng, mỗi hạt có chỗ đứng gần xa riêng.
  const DUST = `#version 300 es
in vec4 seed;
out float power, soft;
uniform float time, unit;
${SEAT}
void main() {
  float d = mix(.07, .42, seed.z * seed.z), beat = time * (.3 + seed.w * .5) + seed.x * 40.;
  vec2 p = seed.xy * 1.2 - .1 + vec2(sin(beat * .6) * .03, cos(beat * .45) * .02 - fract(seed.y * 7. + time * .006) * .08);
  vec2 pos = view(p, d);
  soft = smoothstep(.26, .4, d);
  power = (.3 + .7 * pow(.5 + .5 * sin(beat * 1.6), 2.)) * mix(.85, .20, soft) * step(.12, 1. - move.z * d);
  gl_Position = vec4(pos.x * 2. - 1., 1. - pos.y * 2., 0., 1.);
  gl_PointSize = unit * mix(3. + 9. * d, 34. + 30. * seed.w, soft);
}`
  const SPECK = `#version 300 es
precision highp float;
uniform float fade;
in float power, soft;
out vec4 color;
void main() {
  float r = length(gl_PointCoord * 2. - 1.);
  if (r > 1.) discard;
  float body = mix(smoothstep(1., .1, r), smoothstep(1., .72, r) * .7, soft) * power * fade;
  color = vec4(mix(vec3(.86, .69, .42), vec3(1., .97, .88), max(smoothstep(.55, .0, r), soft)) * body, body * mix(.9, .55, soft));
}`

  const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
  const swell = t => t * t * (3 - 2 * t)
  const glide = t => t < .5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2

  let host, letter, screen, canvas, gl, kit, gauge, scene, bloom, dust, plate, box = [0, 0, 1, 1], places = []
  let frame = 0, last = 0, clock = 0, W = 0, H = 0, level = 0, counted = 0, late = 0
  let entered = -1, flown = -1, live = false, ended = false, loaded = ''
  const look = { x: 0, y: 0 }, aim = { x: 0, y: 0 }
  let level0 = null, hold = 1

  // ---------- Dựng ----------
  const address = node => getComputedStyle(node).backgroundImage.match(/url\("([^"]+)"\)/)?.[1]
  const depthOf = url => url.replace('.webp', '-sau.webp')
  /* Các lớp của khổ đang dùng: phòng, chiều sâu của phòng, rèm xa, rèm gần. */
  function sheets() {
    const [room, far, near] = ['.space-room', '.space-drape.is-far', '.space-drape.is-near'].map(name => address(host.querySelector(name)))
    return room && far && near ? [room, depthOf(room), far, near] : null
  }
  const flowers = () => Array.from(host.querySelectorAll('.envelope-bouquet'))
  async function lay(program, urls, from) {
    const images = await Promise.all(urls.map(kit.load))
    // Mỗi tấm nạp ở một nhịp riêng để màn chờ không khựng, rồi cả bộ mới thay bộ cũ cùng một lúc.
    const fresh = []
    for (const [i, image] of images.entries()) {
      if (i) await new Promise(resolve => setTimeout(resolve))
      if (!gl) return
      fresh.push(kit.texture(gl, from + i, image))
    }
    for (const [i, sheet] of fresh.entries()) {
      const old = program.sheets[from + i]
      if (old) gl.deleteTexture(old)
      program.sheets[from + i] = sheet
    }
  }
  function ready(made, names) {
    return { made, at: Object.fromEntries(names.map(name => [name, gl.getUniformLocation(made, name)])), array: gl.createVertexArray(), sheets: {} }
  }
  function feed(program, name, width, values) {
    gl.bindVertexArray(program.array)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW)
    const spot = gl.getAttribLocation(program.made, name)
    gl.enableVertexAttribArray(spot)
    gl.vertexAttribPointer(spot, width, gl.FLOAT, false, 0, 0)
  }
  async function build() {
    kit = window.SpaceCanvas?.kit
    if (!kit || navigator.connection?.saveData) return false
    canvas = document.createElement('canvas')
    canvas.className = 'space-stage'
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true })
    if (!gl) return false
    gauge = kit.meter(gl)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    const urls = sheets()
    const made = [kit.program(gl, kit.VERTEX, SCENE), kit.program(gl, STEM, FLOWERS), kit.program(gl, DUST, SPECK)]
    for (const program of made) if (!await kit.linked(gl, program)) return gl = null, false
    scene = ready(made[0], ['room', 'deep', 'far', 'near', 'crop', 'move', 'tie', 'time', 'part', 'wide'])
    bloom = ready(made[1], ['photo', 'deep', 'crop', 'move', 'place', 'pivot', 'grown', 'lean', 'time', 'fade'])
    dust = ready(made[2], ['crop', 'move', 'time', 'unit', 'fade'])
    feed(scene, 'corner', 2, [-1, -1, 3, -1, -1, 3])
    feed(bloom, 'corner', 2, [-1, -1, 1, -1, -1, 1, 1, 1])
    feed(dust, 'seed', 4, Array.from({ length: MOTES * 4 }, Math.random))
    await Promise.all([lay(scene, urls, 0), lay(bloom, flowers().flatMap(node => [address(node), depthOf(address(node))]), 4)])
    if (!gl) return false
    loaded = urls[0]
    gl.useProgram(scene.made)
    for (const [i, name] of ['room', 'deep', 'far', 'near'].entries()) gl.uniform1i(scene.at[name], i)
    canvas.addEventListener('webglcontextlost', () => { gl = null; settle(false) })
    host.append(canvas)
    fit()
    draw()
    new ResizeObserver(fit).observe(host)
    settle(true)
    return true
  }
  /* Canvas thay cho các lớp ảnh phẳng, hoặc trả lại chỗ cho chúng. */
  function settle(on) {
    live = on
    host.classList.toggle('is-live', on)
    if (!on) canvas?.remove()
  }

  function fit() {
    W = host.clientWidth
    H = host.clientHeight
    if (!gl || !W || !H) return
    const scale = Math.min(window.devicePixelRatio || 1, LEVELS[level])
    canvas.width = Math.round(W * scale)
    canvas.height = Math.round(H * scale)
    const urls = sheets()
    // Xoay máy thì đổi sang bộ ảnh của khổ kia.
    if (urls && urls[0] !== loaded) lay(scene, urls, 0).then(() => { loaded = urls[0]; frameUp() })
    else frameUp()
  }
  /* Phần của tấm ảnh nằm trong màn hình, giống background-size: cover của .space-room. */
  function frameUp() {
    plate = PLATES[/wide/.test(loaded) ? 'wide' : 'tall']
    const wide = W * (1 + 2 * MARGIN), high = H * (1 + 2 * MARGIN), full = wide / high > plate.ratio ? [wide, wide / plate.ratio] : [high * plate.ratio, high]
    box = [.5 - W / full[0] / 2, .5 - H / full[1] / 2, W / full[0], H / full[1]]
    places = flowers().map((node, i) => ({
      place: [node.offsetLeft / W, node.offsetTop / H, node.offsetWidth / W, node.offsetHeight / H],
      pivot: node.classList.contains('is-top') ? [0, 0] : [1, 1], unit: 4 + i * 2
    }))
    if (gl && !last) draw()
  }

  // ---------- Vẽ ----------
  function camera() {
    const [sx, sy] = plate.sway, fly = flown < 0 ? 0 : glide(clamp((clock - flown) / 3.7, 0, 1)) * FLIGHT
    return [look.x * sx / (plate.field * plate.ratio), look.y * sy / plate.field, fly]
  }
  /* Cụm hoa dời ra ngoài thì tự do, dời vào trong thì êm dần tới mức giới hạn. */
  const lean = (shift, outward, most) => shift * outward <= 0 ? shift : outward * most * (1 - Math.exp(-shift * outward / most))
  function draw() {
    if (!gl || !plate) return
    const move = camera(), age = entered < 0 ? 0 : clock - entered
    // Rèm vén ra lúc màn thư hiện lên, hoa vươn vào sau đó một nhịp.
    const part = (1 - glide(clamp(age / 2.6, 0, 1))) * .55, grown = 1 - (1 - clamp((age - .15) / 2.1, 0, 1)) ** 3
    gl.viewport(0, 0, canvas.width, canvas.height)
    const start = program => {
      gl.useProgram(program.made)
      gl.bindVertexArray(program.array)
      for (const [unit, sheet] of Object.entries(program.sheets)) {
        gl.activeTexture(gl.TEXTURE0 + Number(unit))
        gl.bindTexture(gl.TEXTURE_2D, sheet)
      }
      gl.uniform4f(program.at.crop, ...box)
      gl.uniform3f(program.at.move, ...move)
      gl.uniform1f(program.at.time, clock)
    }
    gl.disable(gl.BLEND)
    start(scene)
    gl.uniform2f(scene.at.tie, ...plate.tie)
    gl.uniform1f(scene.at.part, part)
    gl.uniform1f(scene.at.wide, plate.ratio)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    start(dust)
    gl.uniform1f(dust.at.unit, canvas.width / W * clamp(Math.sqrt(W * H) / 760, .8, 1.5))
    gl.uniform1f(dust.at.fade, clamp(age / 2, 0, 1))
    gl.drawArrays(gl.POINTS, 0, MOTES)
    const near = 1 - move[2] * FLOWER.at, fade = clamp((near - .16) / .3, 0, 1)
    if (!fade) return
    start(bloom)
    gl.uniform1f(bloom.at.fade, fade)
    gl.uniform1f(bloom.at.grown, grown)
    for (const { place, pivot, unit } of places) {
      gl.uniform1i(bloom.at.photo, unit)
      gl.uniform1i(bloom.at.deep, unit + 1)
      gl.uniform4f(bloom.at.place, ...place)
      gl.uniform2f(bloom.at.pivot, ...pivot)
      const [x, y] = [0, 1].map(axis => lean(move[axis], pivot[axis] * 2 - 1, place[axis + 2] * box[axis + 2] * FLOWER.room / (FLOWER.at - REST)))
      gl.uniform3f(bloom.at.move, x, y, move[2])
      // Đỉnh cánh hoa gần ống kính hơn cuống, nên dời xa hơn một chút khi góc nhìn đổi.
      gl.uniform2f(bloom.at.lean, x * FLOWER.tall / box[2] / place[2], y * FLOWER.tall / box[3] / place[3])
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
  }

  // ---------- Góc nhìn ----------
  function listen() {
    addEventListener('pointermove', event => {
      if (ended) return
      aim.x = clamp(event.clientX / innerWidth * 2 - 1, -1, 1)
      aim.y = clamp(event.clientY / innerHeight * 2 - 1, -1, 1)
    }, { passive: true })
    addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') aim.x = aim.y = 0 }, { passive: true })
    addEventListener('pointercancel', () => { aim.x = aim.y = 0 }, { passive: true })
    // iPhone bắt hỏi xin phép mới cho đọc độ nghiêng, nên ở đó góc nhìn tự trôi và theo ngón tay.
    if (window.DeviceOrientationEvent && !DeviceOrientationEvent.requestPermission && matchMedia('(pointer: coarse)').matches) {
      addEventListener('deviceorientation', ({ beta, gamma }) => {
        if (ended || beta === null || gamma === null) return
        level0 ??= { beta, gamma }
        level0.beta += (beta - level0.beta) * .02
        level0.gamma += (gamma - level0.gamma) * .02
        aim.x = clamp((gamma - level0.gamma) / 16, -1, 1)
        aim.y = clamp((beta - level0.beta) / 16, -1, 1)
      }, { passive: true })
    }
  }
  function steer(dt) {
    const ease = 1 - Math.exp(-dt * 3.2), still = flown >= 0
    look.x += ((still ? 0 : aim.x * .7) + Math.sin(clock * .55) * .8 - look.x) * ease
    look.y += ((still ? 0 : aim.y * .6) + Math.sin(clock * .37 + 1) * .45 - look.y) * ease
    // Khách chạm mở thì phong bì ngay ngắn trở lại trước khi nắp thư nâng lên; không gian phía sau vẫn trôi.
    hold += ((still ? 0 : 1) - hold) * (1 - Math.exp(-dt * 7))
    if (still && hold < .002) hold = 0
    letter.style.setProperty('--ex', (clamp(look.x, -1.2, 1.2) * hold).toFixed(4))
    letter.style.setProperty('--ey', (clamp(look.y, -1.2, 1.2) * hold).toFixed(4))
    if (!live) for (const [name, value] of [['--ex', look.x], ['--ey', look.y]]) host.style.setProperty(name, value.toFixed(4))
  }
  function tick(now) {
    if (screen.hidden) return finish()
    frame = requestAnimationFrame(tick)
    // Lúc rèm vén và lúc bay vào thì vẽ dày nhất mà máy theo kịp, lúc ngắm thư thì theo nhịp đứng yên của trang.
    const quick = flown >= 0 || clock - entered < 2.8
    if (gauge ? !kit.due(now, last, quick, 0, gauge) : !quick && now - last < 1000 / 30 - 4) return
    const gap = now - last, dt = Math.min(.05, gap / 1000)
    last = now
    clock += dt
    steer(dt)
    gauge?.begin()
    draw()
    gauge?.end()
    pace(gap)
  }
  /* Máy không theo kịp thì vẽ thưa điểm ảnh hơn. */
  function pace(gap) {
    if (gap > 400) return
    counted += 1
    if (gap > 50) late += 1
    if (counted < 45) return
    if (late > 16 && level < LEVELS.length - 1 && gl) {
      level += 1
      fit()
    }
    counted = late = 0
  }
  function wake() {
    cancelAnimationFrame(frame)
    if (ended || document.hidden) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  /* Thư đã mở xong: trả lại bộ nhớ đồ họa cho phần nội dung. */
  function finish() {
    if (ended) return
    ended = true
    cancelAnimationFrame(frame)
    const old = gl
    gl = null
    old?.getExtension('WEBGL_lose_context')?.loseContext()
    canvas?.remove()
  }

  /* Gọi ngay từ màn chờ. Trả về lời hứa xong khi canvas đã sẵn sàng, hoặc khi biết chắc máy này không dùng được. */
  function prepare(root) {
    screen = root
    host = root.querySelector('.envelope-space')
    letter = root.querySelector('.envelope')
    if (!host || calm.matches) return Promise.resolve(false)
    return build().catch(() => false)
  }
  function enter() {
    if (!host || calm.matches || entered >= 0) return
    entered = clock
    listen()
    document.addEventListener('visibilitychange', wake)
    wake()
  }
  function fly() {
    if (entered >= 0 && flown < 0) flown = clock
  }

  return Object.freeze({ prepare, enter, fly, get live() { return live } })
})()
