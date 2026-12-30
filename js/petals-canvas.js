/*
 * Cánh hoa và bụi vàng khắp trang, vẽ bằng WebGL2 trên một canvas duy nhất.
 * - scene-petals.webp có 12 ô 160 × 160 xếp dọc: 8 cánh hoa rồi 4 vụn lá vàng. Mỗi mảnh là một tấm lưới cong, xoay ba chiều, có sáng tối.
 *   Bốn ô nữa được vẽ ngay tại đây: hạt sáng vàng, hạt sáng hồng, tia lấp lánh bốn cánh và đốm sáng mờ như đèn ở xa.
 * - Cánh hoa thưa, chao từng nhịp như chiếc lá rời cành. Bụi vàng lơ lửng, tự sáng rồi tắt, ấm lên theo đoạn cao của bản nhạc.
 * - draw(): một đầu bút sáng đi theo đường cong, kéo theo ba sợi tơ vàng xoắn nhẹ vào nhau rồi tan. Mọi sợi sáng của thiệp đều vẽ bằng hàm này:
 *   hai sợi gặp nhau dưới tiêu đề, nét viết tên hai bạn, lời chúc bay vào sổ (js/effects.js, js/scenes.js).
 * - spare(): giữ thoáng các gương mặt trong ảnh, hoa và bụi vàng bay tới gần thì mờ đi.
 * - Tự giảm độ nét rồi số cánh khi máy không giữ được nhịp khung hình. Dừng khi tab ẩn, khi đang xem ảnh/phim;
 *   tắt hẳn khi liên kết có ?calm=1.
 * - Máy không có WebGL2 thì dùng vài cánh hoa CSS thay cho canvas.
 */
'use strict';
window.PetalsCanvas = (() => {
  const CELL = 160
  const ROWS = 12
  const PETALS = 8
  const GOLD = 12
  const ROSE = 13
  const GLINT = 14
  const BOKEH = 15
  const LAYERS = 16
  const FIELDS = 12
  const KNOT_FIELDS = 7
  const PENS = 10
  const reduced = window.MotionChoice
  const phone = window.matchMedia('(max-width: 720px)')
  const VERTEX = `#version 300 es
layout(location = 0) in vec2 corner;
layout(location = 1) in vec4 place;
layout(location = 2) in vec4 turn;
layout(location = 3) in vec4 look;
uniform vec2 view;
out vec3 spot;
out vec4 tone;
void main() {
  // Tấm lưới phẳng được uốn cong rồi xoay, nên mép cánh hoa bắt sáng khác nhau.
  float curl = turn.w;
  vec3 p = vec3(corner, curl * (.6 * corner.y * corner.y + .34 * corner.x * corner.x - .3));
  vec3 n = normalize(vec3(-.68 * curl * corner.x, -1.2 * curl * corner.y, 1.));
  vec3 s = sin(turn.xyz), c = cos(turn.xyz);
  mat3 spin = mat3(c.z, s.z, 0., -s.z, c.z, 0., 0., 0., 1.) * mat3(c.y, 0., -s.y, 0., 1., 0., s.y, 0., c.y) * mat3(1., 0., 0., 0., c.x, s.x, 0., -s.x, c.x);
  p = spin * p;
  n = spin * n;
  vec2 at = place.xy + p.xy * place.z / (1. - p.z * .2);
  gl_Position = vec4(at / view * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  spot = vec3(corner * .5 + .5, place.w);
  float light = abs(dot(n, normalize(vec3(-.42, -.62, .66))));
  // look.z = 1 là kim loại: tối hẳn khi quay nghiêng, lóe sáng khi đối diện ánh sáng.
  tone = vec4(look.x, look.y, mix(mix(.98, 1.15, light), .86 + 1.35 * light * light * light, look.z), look.w);
}`
  const FRAGMENT = `#version 300 es
precision mediump float;
precision mediump sampler2DArray;
uniform sampler2DArray sheet;
in vec3 spot;
in vec4 tone;
out vec4 color;
void main() {
  vec4 petal = texture(sheet, spot, tone.y);
  // tone.w nhuộm cánh hoa đậm hơn một chút, để trông như có nắng xuyên qua chứ không ngả xám.
  petal.rgb = max(mix(vec3(dot(petal.rgb, vec3(.3, .59, .11))), petal.rgb, tone.w), 0.);
  petal.rgb = min(petal.rgb * tone.z, petal.aaa);
  color = petal * tone.x;
}`
  /* Sợi tơ: một dải mỏng có lõi sáng và quầng mềm. edge = (khoảng cách tới tim sợi, bán kính lõi), look = (độ rõ, độ nóng, sắc hồng). */
  const THREAD_VERTEX = `#version 300 es
layout(location = 0) in vec4 place;
layout(location = 1) in vec3 look;
uniform vec2 view;
out vec2 edge;
out vec3 tone;
void main() {
  gl_Position = vec4(place.xy / view * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  edge = place.zw;
  tone = look;
}`
  const THREAD_FRAGMENT = `#version 300 es
precision mediump float;
in vec2 edge;
in vec3 tone;
out vec4 color;
void main() {
  float d = edge.x / edge.y;
  float core = exp(-d * d);
  float glow = exp(-d * d * .07);
  // Vừa rời đầu bút thì nóng gần trắng, xa dần thì nguội thành chỉ vàng, nên thấy rõ cả trên ảnh tối lẫn nền giấy.
  vec3 silk = mix(vec3(.875, .67, .41), vec3(.89, .61, .53), tone.z);
  silk = mix(silk, vec3(1., .95, .85), tone.y * core);
  float seen = tone.x * (core + (1. - core) * glow * .22);
  color = vec4(silk * seen, seen);
}`

  let canvas, gl, paint, spin
  // Cánh hoa cần lưới cong nhiều ô, hạt sáng chỉ cần một ô vuông, sợi tơ là dải tam giác, nên mỗi loại một mẻ vẽ riêng.
  let leaves, lights, threads
  let drifting = []
  let motes = []
  const lamps = []
  const flying = []
  const sparks = []
  const pens = []
  let frame = 0, running = false, paused = false, ready = false, last = 0, clock = 0
  let width = 0, height = 0, ratio = 1
  let quality = 1, slowFrames = 0, sampled = 0
  let density = 1, thickness = 0, wind = 0, scrollY = 0
  let pointer = null

  const random = (from, to) => from + Math.random() * (to - from)
  const clamp = value => Math.max(0, Math.min(1, value))
  // Chỉ kem và hồng phấn: cánh xanh (ô 2, 5) và cánh hồng đậm (ô 3) trong tấm ảnh không dùng tới, để trời đất phía sau là màu chính.
  const LEAVES = [0, 0, 1, 1, 1, 4, 6, 6, 7]
  // Độ đậm của từng ô: cánh hồng chỉ hơn cánh kem một chút.
  const RICH = [1.04, 1.06, 1, 1, .96, 1, 1.06, 1.08]
  // Cánh bay sát ống kính chỉ lấy màu hồng nhạt, để lớp nhòe luôn sáng và sạch.
  const CLOSE = [0, 1, 7]
  const pick = list => list[Math.floor(Math.random() * list.length)]
  const leaf = () => pick(LEAVES)
  const flake = () => PETALS + Math.floor(Math.random() * (ROWS - PETALS))
  const tint = () => Math.random() < .26 ? ROSE : GOLD

  function put(batch, x, y, size, layer, a, b, c, curl, alpha, blur, metal) {
    if (batch.count >= batch.limit || alpha <= .004) return
    batch.data.set([x, y, size, layer, a, b, c, curl, alpha, blur, metal, RICH[layer] ?? 1], batch.count * FIELDS)
    batch.count += 1
  }
  /*
   * Gương mặt trong ảnh. box() trả về khung của ảnh theo màn hình, spots là các vòng tròn [x, y, bán kính] theo tỉ lệ bề ngang và bề dọc của khung.
   * Khung chỉ được đo lại vài lần mỗi giây, giữa hai lần đo thì dời theo tay cuộn.
   */
  const faces = []
  let measured = 0
  const spare = (box, spots) => { faces.push(...spots.map(([x, y, r]) => ({ box, at: [x, y, r], x: 0, y: 0, r: 0 }))) }
  function lookAtFaces() {
    if (clock - measured < .3 && clock >= measured) return
    measured = clock
    for (const face of faces) {
      const { left, top, width: wide, height: tall } = face.box()
      Object.assign(face, { x: left + wide * face.at[0], y: top + scrollY + tall * face.at[1], r: wide * face.at[2] })
    }
  }
  /* 1 là bay tự do, 0 là đang ở trước một gương mặt. */
  function clear(x, y) {
    let open = 1
    for (const face of faces) if (face.r) open = Math.min(open, clamp((Math.hypot(x - face.x, y + scrollY - face.y) / face.r - 1) * 2.6))
    return open
  }
  const shine = (x, y, size, layer, alpha, turn = 0) => put(lights, x, y, size, layer, 0, 0, turn, 0, Math.min(1, alpha), 0, 0)

  // ---------- Lơ lửng thường trực ----------
  /* Cánh ở gần chỉ bay sát hai mép để không che chữ. */
  function across(petal) {
    petal.x = petal.depth > 1.3 ? (Math.random() < .5 ? random(-.06, .1) : random(.9, 1.06)) * width : random(-.04, 1.04) * width
  }
  function drift(i) {
    const depth = i % 7 === 3 ? random(1.6, 2.4) : random(.42, 1.12)
    // Cứ chín mảnh thì một mảnh là vụn lá vàng.
    const gold = i % 9 === 6
    const petal = {
      depth, layer: gold ? flake() : depth > 1.3 ? pick(CLOSE) : leaf(), size: random(11, 17) * depth * (gold ? .42 : 1), alpha: depth > 1.3 ? .46 : .5 + depth * .42,
      blur: depth > 1.3 ? depth + .7 : 0, metal: gold ? 1 : 0, fall: random(11, 19) * depth, sway: random(20, 40) * (.6 + depth * .4), phase: random(0, 6.3), pace: random(.5, .85),
      a: random(0, 6.3), b: random(0, 6.3), c: random(0, 6.3), da: random(-.22, .22), db: random(.12, .4), dc: random(-.1, .1),
      curl: random(.5, 1.1), x: 0, y: random(-.1, 1.1) * height, vx: 0
    }
    across(petal)
    return petal
  }
  function mote(i) {
    const depth = random(.55, 1.3)
    return {
      depth, layer: i % 4 === 3 ? ROSE : GOLD, size: random(6, 11) * depth, alpha: random(.62, 1), rise: random(2, 9) * depth, sway: random(5, 14),
      phase: random(0, 6.3), pace: random(.35, .8), pulse: random(0, 6.3), beat: random(.55, 1.15), glint: i % 3 === 0, x: random(0, 1) * width, y: random(0, 1) * height
    }
  }
  /* Đốm sáng lớn, rất mờ, trôi chậm như đèn vườn ngoài tiêu cự. */
  function lamp() {
    const depth = random(.3, .7)
    return {
      depth, layer: BOKEH, size: random(14, 32), alpha: random(.13, .28), rise: random(1, 4), sway: random(4, 10),
      phase: random(0, 6.3), pace: random(.2, .45), pulse: random(0, 6.3), beat: random(.28, .55), glint: false, x: random(0, 1) * width, y: random(0, 1) * height
    }
  }

  function resize() {
    if (!ready) return
    const dpr = Math.min(window.devicePixelRatio || 1, quality < 1 ? 1 : phone.matches ? 2 : 1.5)
    const wide = canvas.clientWidth || window.innerWidth
    const tall = canvas.clientHeight || window.innerHeight
    for (const piece of [...drifting, ...motes, ...lamps]) {
      piece.x *= wide / width
      piece.y *= tall / height
    }
    width = wide
    height = tall
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ratio = canvas.width / width
    gl.viewport(0, 0, canvas.width, canvas.height)
    for (const { shader, view } of [paint, spin]) {
      gl.useProgram(shader)
      gl.uniform2f(view, width, height)
    }
    const [petals, dust, far] = phone.matches ? [10, 16, 5] : [18, 30, 9]
    const fill = (list, total, make) => {
      while (list.length < total) list.push(make(list.length))
      list.length = total
    }
    fill(drifting, Math.round(petals * quality), drift)
    fill(motes, Math.round(dust * quality), mote)
    fill(lamps, Math.round(far * quality), lamp)
  }

  function watchFrameRate(elapsed) {
    if (quality < .5 || elapsed > 250) return
    sampled += 1
    if (elapsed > 24) slowFrames += 1
    if (sampled < 90) return
    if (slowFrames > 36) {
      quality = quality === 1 ? .6 : .4
      resize()
    }
    sampled = slowFrames = 0
  }

  let lightTarget = 0
  let swell = 0
  function setLight(value) {
    lightTarget = value
    if (light) light.style.setProperty('--petal-light', String(.68 + value * .32))
  }

  function stepDrift(dt, scrolled) {
    swell += (lightTarget - swell) * dt * .65
    thickness += (density - thickness) * Math.min(1, dt * 1.6)
    const breeze = Math.sin(clock / 5.6) * (6 + swell * 8)
    const seen = thickness * drifting.length
    const margin = 90
    drifting.forEach((petal, i) => {
      const near = petal.depth
      petal.phase += petal.pace * dt
      petal.vx *= Math.pow(.12, dt)
      // Mỗi nhịp chao: lướt nhanh ở giữa, chậm lại và ngửa lên ở hai đầu.
      const swing = Math.cos(petal.phase), tilt = Math.sin(petal.phase)
      petal.x += (swing * petal.sway + breeze * near + petal.vx) * dt
      // Cánh hoa neo theo trang giấy: cánh gần trôi nhanh hơn cánh xa khi cuộn.
      petal.y += (petal.fall * (1 + .5 * Math.cos(2 * petal.phase)) * (1 - .2 * swell) + wind * near * .5) * dt - scrolled * near * .34
      const stir = 1 + Math.min(2, Math.abs(wind) / 260)
      petal.a += petal.da * dt * stir
      petal.b += petal.db * dt * stir
      petal.c += petal.dc * dt * stir
      if (pointer && near < 1.3) {
        const dx = petal.x - pointer.x
        const close = 1 - Math.hypot(dx, petal.y - pointer.y) / 150
        if (close > 0) petal.vx += Math.sign(dx || 1) * close * pointer.speed * dt * 6
      }
      if (petal.y > height + margin || petal.y < -margin) {
        petal.y = petal.y > 0 ? 4 - margin : height + margin - 4
        across(petal)
      }
      if (petal.x < -margin) petal.x = width + margin - 4
      else if (petal.x > width + margin) petal.x = 4 - margin
      put(leaves, petal.x, petal.y, petal.size, petal.layer, petal.a + swing * .35, petal.b, petal.c + tilt * .5, petal.curl, petal.alpha * clamp(seen - i) * clear(petal.x, petal.y), petal.blur, petal.metal)
    })
    for (const [list, floor] of [[lamps, .6], [motes, .35]]) {
      const lit = (floor + (1 - floor) * thickness) * list.length
      list.forEach((grain, i) => {
        grain.phase += grain.pace * dt
        grain.pulse += grain.beat * dt
        grain.x += (Math.sin(grain.phase) * grain.sway + breeze * .5 * grain.depth) * dt
        grain.y -= grain.rise * dt + scrolled * grain.depth * .34
        const edge = grain.size + 8
        if (grain.y < -edge || grain.y > height + edge) {
          grain.y = grain.y < 0 ? height + edge - 4 : 4 - edge
          grain.x = random(0, 1) * width
        }
        const beat = Math.max(0, Math.sin(grain.pulse))
        const glow = grain.alpha * clamp(lit - i) * (.85 + .5 * swell) * clear(grain.x, grain.y)
        shine(grain.x, grain.y, grain.size, grain.layer, glow * (.14 + .86 * beat * beat))
        if (grain.glint && beat > .9) shine(grain.x, grain.y, grain.size * 2, GLINT, glow * (beat - .9) * 9)
      })
    }
  }

  // ---------- Bay một lượt rồi tan ----------
  function stepFlying(dt) {
    let kept = 0
    for (const petal of flying) {
      petal.wait -= dt
      if (petal.wait <= 0) {
        petal.life -= dt
        if (petal.life <= 0) continue
        const drag = Math.pow(petal.drag, dt)
        petal.phase += dt * 1.7
        petal.vx *= drag
        petal.vy = petal.vy * drag + petal.weight * dt
        petal.x += (petal.vx + Math.cos(petal.phase) * 24) * dt
        petal.y += petal.vy * dt
        petal.a += petal.da * dt
        petal.b += petal.db * dt
        petal.c += petal.dc * dt
        put(leaves, petal.x, petal.y, petal.size, petal.layer, petal.a, petal.b, petal.c + Math.sin(petal.phase) * .4, petal.curl, clamp(petal.life / 1.2) * .94 * clear(petal.x, petal.y), 0, petal.metal)
      }
      flying[kept++] = petal
    }
    flying.length = kept
  }
  function toss(petal) {
    if (flying.length < 170) {
      flying.push({ layer: leaf(), a: random(0, 6.3), b: random(0, 6.3), c: random(0, 6.3), da: random(-2, 2), db: random(-1.7, 1.7), dc: random(-1, 1),
        curl: random(.5, 1.1), size: random(8, 16), wait: 0, drag: .16, weight: 62, metal: 0, phase: random(0, 6.3), ...petal })
    }
  }

  /* Một hạt sáng. page: neo theo trang giấy nên cuộn thì nó đi cùng chữ. bell: sáng dần rồi tắt dần, thay vì sáng ngay rồi tàn. */
  function spark(grain) {
    if (sparks.length < 460) {
      sparks.push({ layer: GOLD, size: 5, vx: 0, vy: 0, drag: .35, lift: 0, wander: 0, alpha: 1, beat: 0, wait: 0, turn: 0, page: true, bell: false, seed: random(0, 6.3), span: grain.life, ...grain })
    }
  }
  function stepSparks(dt) {
    let kept = 0
    for (const grain of sparks) {
      grain.wait -= dt
      if (grain.wait <= 0) {
        grain.life -= dt
        if (grain.life <= 0) continue
        const drag = Math.pow(grain.drag, dt)
        grain.vx *= drag
        grain.vy = grain.vy * drag - grain.lift * dt
        grain.x += (grain.vx + Math.sin(clock * 1.4 + grain.seed) * grain.wander) * dt
        grain.y += grain.vy * dt
        const rest = grain.life / grain.span
        const glow = grain.bell ? Math.sin(Math.PI * rest) : Math.min(1, (1 - rest) * 9) * rest
        const flicker = grain.beat ? .64 + .36 * Math.sin(clock * grain.beat + grain.seed * 3) : 1
        const y = grain.page ? grain.y - scrollY : grain.y
        if (y > -60 && y < height + 60) shine(grain.x, y, grain.size * (.55 + .45 * (grain.bell ? glow : rest)), grain.layer, glow * flicker * grain.alpha, grain.turn)
      }
      sparks[kept++] = grain
    }
    sparks.length = kept
  }

  // ---------- Sợi sáng ----------
  const glide = t => t * t * (3 - 2 * t)
  const bezier = (t, a, b, c, d) => { const r = 1 - t; return r * r * r * a + 3 * r * r * t * b + 3 * r * t * t * c + t * t * t * d }
  const curve = ([a, b, c, d]) => t => [bezier(t, a[0], b[0], c[0], d[0]), bezier(t, a[1], b[1], c[1], d[1])]
  // Ba sợi tơ của một dải: pha xoắn, bề dày, độ rõ. Sợi đầu là sợi chính.
  const STRANDS = [[0, 1, 1], [2.1, .62, .62], [4.2, .5, .46]]
  const KNOTS = 72
  const knots = Array.from({ length: KNOTS + 1 }, () => ({ x: 0, y: 0, share: 0 }))
  /*
   * path là hàm trả về [x, y] khi t đi từ 0 tới 1, hoặc bốn điểm của một đường cong Bézier. Có on thì tọa độ tính từ góc trên bên trái của phần tử ấy
   * và sợi sáng luôn đi cùng nó; không có thì tính theo trang giấy.
   * weight: độ dày. dust: lượng bụi rơi lại. tail: đuôi dài bao nhiêu giây. done(x, y): gọi khi bút tới cuối đường, tọa độ theo trang giấy.
   */
  function draw(path, duration, { on = null, delay = 0, rose = false, weight = 1, dust = 1, tail = .95, ease = glide, done } = {}) {
    if (running && pens.length < PENS) pens.push({ path: Array.isArray(path) ? curve(path) : path, on, duration: duration / 1000, wait: delay / 1000, time: 0, rose, weight, dust, tail, ease, done })
  }
  /* Dựng dải tơ của một bút. Đầu dải chụm và nóng sáng; càng về đuôi ba sợi càng tách ra, mảnh đi rồi tan. */
  function spinThread(pen, left, top) {
    for (let k = 0; k <= KNOTS; k++) {
      const knot = knots[k]
      knot.share = clamp((pen.time - pen.tail * k / KNOTS) / pen.duration)
      const [x, y] = pen.path(pen.ease(knot.share))
      knot.x = left + x
      knot.y = top + y
    }
    // Sợi mảnh hơn một điểm ảnh thì giữ nguyên bề dày tối thiểu và giảm độ rõ, để không bị đứt nét.
    const fine = .62 / ratio
    for (const [phase, thick, clear] of STRANDS) {
      const first = threads.count
      let nx = 0, ny = 1
      for (let k = 0; k <= KNOTS; k++) {
        const { x, y, share } = knots[k], a = knots[Math.max(0, k - 1)], b = knots[Math.min(KNOTS, k + 1)]
        const dx = a.x - b.x, dy = a.y - b.y, long = Math.hypot(dx, dy)
        if (long > .01) {
          nx = -dy / long
          ny = dx / long
        }
        const rest = 1 - k / KNOTS, open = (1 - rest * rest) * 5.5 * pen.weight
        const aside = Math.sin(share * 15 + phase + clock * 1.3) * open
        const want = 1.02 * pen.weight * thick * (.32 + .68 * rest), core = Math.max(fine, want), reach = core * 6
        const seen = clear * Math.pow(rest, 1.35) * clamp(share * 9) * Math.min(1, want / fine)
        for (const side of [1, -1]) {
          threads.data.set([x + nx * (aside + side * reach), y + ny * (aside + side * reach), side * reach, core, seen, rest * rest * rest, pen.rose ? 1 : 0], threads.count * KNOT_FIELDS)
          threads.count += 1
        }
      }
      threads.runs.push(first)
    }
  }
  function stepPens(dt) {
    const finished = []
    let kept = 0
    for (const pen of pens) {
      let step = dt
      if (pen.wait > 0) {
        pen.wait -= dt
        if (pen.wait > 0) {
          pens[kept++] = pen
          continue
        }
        step = -pen.wait
      }
      const from = pen.time, box = pen.on?.getBoundingClientRect(), left = box ? box.left : 0, top = box ? box.top : -scrollY
      pen.time += step
      const at = time => pen.path(pen.ease(clamp(time / pen.duration)))
      const [x, y] = at(pen.time)
      if (from < pen.duration) {
        const [px, py] = at(from)
        // Phần lẻ của số hạt là xác suất có thêm một hạt.
        for (let amount = Math.hypot(x - px, y - py) * .062 * pen.dust * quality; Math.random() < amount; amount--) {
          const share = Math.random()
          spark({ x: left + px + (x - px) * share + random(-3, 3), y: top + scrollY + py + (y - py) * share + random(-3, 3), layer: tint(), size: random(4, 8.5),
            life: random(1.1, 2.4), vx: random(-10, 10), vy: random(-11, 7), lift: random(1, 8), wander: 7, beat: random(5, 11) })
        }
        if (pen.time >= pen.duration && pen.done) finished.push(() => pen.done(left + x, top + y + scrollY))
      }
      spinThread(pen, left, top)
      const glow = clamp(pen.time * 7) * clamp(1 - (pen.time - pen.duration) * 3.4)
      shine(left + x, top + y, 13 * pen.weight, pen.rose ? ROSE : GOLD, .9 * glow)
      shine(left + x, top + y, 16 * pen.weight, GLINT, (.6 + .3 * Math.sin(clock * 7)) * glow)
      if (pen.time < pen.duration + pen.tail) pens[kept++] = pen
    }
    pens.length = kept
    for (const done of finished) done()
  }

  /* Một tia lấp lánh hiện lên rồi tắt trong hơn một giây. */
  function glint(x, y, size = 15) {
    if (running) spark({ x, y, layer: GLINT, size, life: 1.5, bell: true })
  }
  /* Một nhúm bụi sáng bay lên nhè nhẹ quanh một điểm của trang. */
  function shimmer(x, y, amount = 12, { reach = 40, rise = 16 } = {}) {
    if (!running) return
    for (let i = Math.round(amount * quality); i > 0; i--) {
      spark({ x: x + random(-reach, reach), y: y + random(-6, 6), layer: tint(), size: random(5.5, 11), wait: random(0, .5), life: random(1.4, 2.8), vx: random(-12, 12), vy: -random(.3, 1) * rise, wander: 9, beat: random(4, 9), bell: true })
    }
  }
  /*
   * Hai sợi sáng, một vàng một hồng, lượn vào từ hai phía: sợi này lên thì sợi kia xuống, nhỏ dần rồi gặp nhau đúng ở (x, y) của phần tử on.
   * Ánh sáng ở điểm gặp tỏa ngang ra hai bên, để nhành hồng vàng dưới tiêu đề nở theo.
   */
  function weave(on, x, y, duration) {
    const far = Math.min(width * .56, 600), wave = phone.matches ? 34 : 50
    for (const side of [-1, 1]) {
      draw(t => {
        const rest = 1 - t
        return [x + side * far * rest, y + side * wave * Math.pow(rest, .8) * Math.sin(rest * 6.6)]
      }, duration, { on, rose: side > 0, done: side > 0 && ((px, py) => {
        glint(px, py, 34)
        for (let i = Math.round(18 * quality); i > 0; i--) {
          spark({ x: px, y: py + random(-3, 3), layer: tint(), size: random(4.5, 9), life: random(1.2, 2.4), vx: random(26, 190) * (i % 2 ? 1 : -1), vy: random(-16, 5), drag: .2, lift: random(0, 5), wander: 6, beat: random(5, 10) })
        }
      }) })
    }
  }

  function tick(now) {
    if (!running) return
    frame = requestAnimationFrame(tick)
    const elapsed = now - last
    const dt = Math.min(.05, elapsed / 1000 || .016)
    last = now
    clock += dt
    watchFrameRate(elapsed)
    const y = window.scrollY
    // Nhảy xa thì bỏ qua, không kéo cả đàn hoa theo.
    const scrolled = Math.abs(y - scrollY) > height ? 0 : y - scrollY
    scrollY = y
    wind += Math.max(-60, Math.min(60, -scrolled * .8))
    wind *= Math.pow(.05, dt)
    if (pointer) pointer.speed *= Math.pow(.02, dt)
    leaves.count = lights.count = threads.count = threads.runs.length = 0
    if (faces.length) lookAtFaces()
    stepDrift(dt, scrolled)
    if (flying.length) stepFlying(dt)
    // Bút sáng đi theo giờ thật, để máy tụt khung hình thì nét sáng vẫn khớp với chữ đang hiện ra.
    if (pens.length) stepPens(Math.max(0, Math.min(1, elapsed / 1000)))
    if (sparks.length) stepSparks(dt)
    gl.clear(gl.COLOR_BUFFER_BIT)
    stamp(leaves)
    if (threads.count) {
      gl.useProgram(spin.shader)
      gl.bindVertexArray(threads.shape)
      gl.bindBuffer(gl.ARRAY_BUFFER, threads.buffer)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, threads.data, 0, threads.count * KNOT_FIELDS)
      for (const first of threads.runs) gl.drawArrays(gl.TRIANGLE_STRIP, first, KNOTS * 2 + 2)
    }
    stamp(lights)
  }
  function stamp(batch) {
    if (!batch.count) return
    gl.useProgram(paint.shader)
    gl.bindVertexArray(batch.shape)
    gl.bindBuffer(gl.ARRAY_BUFFER, batch.buffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.data, 0, batch.count * FIELDS)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, batch.vertices, batch.count)
  }

  function start() {
    if (running || paused || !ready || reduced.matches || document.hidden) return
    running = true
    last = performance.now()
    scrollY = window.scrollY
    frame = requestAnimationFrame(tick)
  }
  function stop() {
    running = false
    cancelAnimationFrame(frame)
  }

  // light: lớp cánh hoa CSS, luôn có trên màn hình cảm ứng để hoa nở ở chỗ khách chạm.
  // plain: máy không chạy được canvas, nên lớp này lo luôn phần hoa bay.
  let light
  let plain = false
  function lightPetal(size) {
    const petal = document.createElement('i')
    petal.style.setProperty('--size', size + 'px')
    petal.style.setProperty('--row', (leaf() * 100 / (ROWS - 1)) + '%')
    light.append(petal)
    return petal
  }
  function fallBack() {
    if (plain) return
    stop()
    ready = false
    canvas.hidden = true
    plain = true
    initTouch()
    // Bay dọc hai mép để không che chữ.
    const lanes = [2, 9, 18, 80, 88, 95]
    lanes.forEach((x, i) => {
      const petal = lightPetal(i % 3 === 0 ? 19 : 14)
      const period = random(17, 25)
      petal.className = 'drift'
      petal.style.left = x + '%'
      petal.style.setProperty('--sway', (x > 50 ? -1 : 1) * random(16, 35) + 'px')
      petal.style.setProperty('--period', period + 's')
      petal.style.setProperty('--phase', -period * ((i * 3 + .5) / lanes.length % 1) + 's')
    })
  }
  function initTouch() {
    if (light) return
    light = document.createElement('div')
    light.className = 'petal-layer'
    light.setAttribute('aria-hidden', 'true')
    canvas.after(light)
    const sync = () => { light.hidden = paused || reduced.matches || document.hidden }
    document.addEventListener('visibilitychange', sync)
    sync()

    // Trình duyệt hủy pointer khi bắt đầu cuộn. Không chặn vuốt, phóng to hay nhập liệu.
    let tap
    document.addEventListener('pointerdown', event => {
      tap = event.isPrimary && event.button === 0 && !light.hidden &&
        !event.target.closest('input, textarea, select, label, [contenteditable], dialog')
        ? { id: event.pointerId, x: event.clientX, y: event.clientY, start: event.timeStamp } : null
    }, { passive: true })
    document.addEventListener('pointercancel', () => { tap = null }, { passive: true })
    document.addEventListener('pointerup', event => {
      const point = tap
      tap = null
      if (point?.id !== event.pointerId || event.timeStamp - point.start > 450 ||
          Math.hypot(event.clientX - point.x, event.clientY - point.y) > 9) return
      bloom(point.x, point.y)
    }, { passive: true })
  }

  // Một vòng nhũ mỏng loang ra, vài hạt sáng bay lên và ba cánh hoa chao xuống.
  function bloom(x, y) {
    if (light.hidden || light.childElementCount > 14) return
    const halo = document.createElement('span')
    halo.className = 'tap-halo'
    halo.style.left = x + 'px'
    halo.style.top = y + 'px'
    light.append(halo)
    const ripple = halo.animate([
      { transform: 'scale(.12)', opacity: 0 },
      { opacity: .8, offset: .2 },
      { transform: 'scale(1.5)', opacity: 0 }
    ], { duration: 1700, easing: 'cubic-bezier(.2,.6,.3,1)' })
    ripple.onfinish = ripple.oncancel = () => halo.remove()
    shimmer(x, y + window.scrollY, 9, { reach: 20, rise: 34 })
    for (let i = 0; i < 3; i++) {
      const size = random(12, 18)
      const petal = lightPetal(size)
      petal.style.left = x - size / 2 + 'px'
      petal.style.top = y - size / 2 + 'px'
      const side = i % 2 ? -1 : 1
      const dx = [6, -40, 44][i] + random(-8, 8)
      const dy = -[46, 26, 18][i] + random(-6, 6)
      const pose = (left, top, angle, scale) =>
        'translate(' + left + 'px,' + top + 'px) rotate(' + side * angle + 'deg) scale(' + scale + ')'
      const motion = petal.animate([
        { transform: pose(0, 0, 0, .5), opacity: 0, easing: 'cubic-bezier(.2,.6,.4,1)' },
        { transform: pose(dx * .7, dy, 34, 1), opacity: .92, offset: .36, easing: 'ease-in-out' },
        { transform: pose(dx + side * 12, dy + 30, 58, .96), opacity: .74, offset: .68, easing: 'ease-in-out' },
        { transform: pose(dx - side * 10, dy + 84, 96, .8), opacity: 0 }
      ], { duration: random(2500, 3100), delay: i * 90, fill: 'both' })
      motion.onfinish = motion.oncancel = () => petal.remove()
    }
  }

  function scatter(x, y, count, reach, rain = false) {
    if (light.hidden) return
    // Giới hạn cả khi chạm liên tiếp hay hiệu ứng mở phong bì đang chạy.
    const total = Math.min(count, 20 - light.childElementCount)
    for (let i = 0; i < total; i++) {
      const petal = lightPetal(random(12, 19))
      petal.style.left = x + random(-reach, reach) - 8 + 'px'
      petal.style.top = y - 8 + 'px'
      const dx = random(20, 52) * (i % 2 ? -1 : 1)
      const lift = rain ? 100 : -random(16, 54)
      const fall = rain ? window.innerHeight + 60 : random(40, 110)
      const motion = petal.animate([
        { transform: 'scale(.6)', opacity: 0 },
        { opacity: 1, offset: .14 },
        { transform: 'translate(' + dx * .7 + 'px,' + lift + 'px) rotate(52deg)', offset: .38 },
        { transform: 'translate(' + dx + 'px,' + fall + 'px) rotate(130deg) scale(.8)', opacity: 0 }
      ], { duration: rain ? random(5200, 7600) : random(1500, 2200), easing: 'ease-out' })
      motion.onfinish = motion.oncancel = () => petal.remove()
    }
  }

  /*
   * Hoa và bụi vàng dâng lên từ một điểm rồi lả tả rơi. spread: độ mở của chùm hoa, 1 = tỏa đều mọi hướng. reach: bề ngang của nơi hoa bay ra.
   * gold: phần vàng, gồm hạt sáng và một ít vụn lá.
   */
  function burst(x, y, amount = 30, { power = 1, spread = .6, reach = 0, gold = .45 } = {}) {
    if (plain) return scatter(x, y, Math.min(amount, 6), reach)
    if (!running) return
    for (let i = Math.round(amount * quality); i > 0; i--) {
      const angle = -Math.PI / 2 + (Math.random() - .5) * Math.PI * 2 * spread
      const speed = random(120, 560) * power
      const from = { x: x + (Math.random() - .5) * reach * 2, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed }
      if (Math.random() >= gold) toss({ ...from, life: random(2.4, 4.4) })
      else if (Math.random() < .3) toss({ ...from, layer: flake(), metal: 1, size: random(3.2, 6.4), da: random(-4, 4), db: random(-4, 4), life: random(2, 3.8) })
      else spark({ ...from, page: false, layer: tint(), size: random(6, 13), life: random(1.5, 3.2), drag: .15, lift: -24, wander: 12, beat: random(4, 9) })
    }
  }
  function burstFrom(node, amount, options) {
    const rect = node.getBoundingClientRect()
    burst(rect.left + rect.width / 2, rect.top + rect.height / 2, amount, options)
  }

  /* Vài cánh hoa rơi thong thả từ mép trên giữa bụi sáng, dùng cho lời cảm ơn. */
  function shower(amount = 24) {
    if (plain) return scatter(window.innerWidth / 2, -10, Math.min(amount, 8), window.innerWidth / 2, true)
    if (!running) return
    for (let i = Math.round(amount * quality); i > 0; i--) {
      toss({ x: random(-.05, 1.05) * width, y: random(-.12, -.03) * height, vx: random(-12, 22), vy: random(36, 76), wait: random(0, 5.5),
        life: random(8, 12), drag: .94, weight: 5, da: random(-.9, .9), db: random(-.8, .8), dc: random(-.4, .4) })
      spark({ page: false, x: random(.02, .98) * width, y: random(.04, .8) * height, layer: tint(), size: random(7, 13), wait: random(0, 6), life: random(2.4, 4.6), vy: random(-9, 6), wander: 12, beat: random(3, 7), bell: true })
    }
  }

  // ---------- Dựng ----------
  function program(vertex, fragment) {
    const shader = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const part = gl.createShader(type)
      gl.shaderSource(part, source)
      gl.compileShader(part)
      gl.attachShader(shader, part)
    }
    gl.linkProgram(shader)
    return gl.getProgramParameter(shader, gl.LINK_STATUS) ? { shader, view: gl.getUniformLocation(shader, 'view') } : null
  }
  /* cells × cells ô vuông, mỗi ô hai tam giác. */
  function makeBatch(limit, cells) {
    const grid = []
    for (let row = 0; row < cells; row++) {
      for (let column = 0; column < cells; column++) {
        for (const [x, y] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) grid.push((column + x) * 2 / cells - 1, (row + y) * 2 / cells - 1)
      }
    }
    const shape = gl.createVertexArray()
    gl.bindVertexArray(shape)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(grid), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    const buffer = gl.createBuffer(), data = new Float32Array(limit * FIELDS)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i + 1)
      gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, FIELDS * 4, i * 16)
      gl.vertexAttribDivisor(i + 1, 1)
    }
    return { shape, buffer, data, limit, vertices: grid.length / 2, count: 0 }
  }
  function makeThreads() {
    const shape = gl.createVertexArray(), buffer = gl.createBuffer(), data = new Float32Array(PENS * STRANDS.length * (KNOTS + 1) * 2 * KNOT_FIELDS)
    gl.bindVertexArray(shape)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW)
    for (const [slot, size, from] of [[0, 4, 0], [1, 3, 4]]) {
      gl.enableVertexAttribArray(slot)
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, KNOT_FIELDS * 4, from * 4)
    }
    return { shape, buffer, data, count: 0, runs: [] }
  }
  function setup() {
    paint = program(VERTEX, FRAGMENT)
    spin = program(THREAD_VERTEX, THREAD_FRAGMENT)
    if (!paint || !spin) return false
    leaves = makeBatch(200, 5)
    lights = makeBatch(560, 1)
    threads = makeThreads()
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.clearColor(0, 0, 0, 0)
    return true
  }

  /* Hạt sáng là một chấm vàng ấm, đặc ở tim rồi tan ra, nên thấy được cả trên ảnh tối lẫn trên nền giấy sáng. */
  function paintLight(pen, stops) {
    const half = CELL / 2, glow = pen.createRadialGradient(half, half, 0, half, half, half)
    for (const [at, color] of stops) glow.addColorStop(at, 'rgba(' + color + ')')
    pen.fillStyle = glow
    pen.fillRect(0, 0, CELL, CELL)
  }
  function paintGlint(pen) {
    paintLight(pen, [[0, '255,250,232,1'], [.05, '255,246,216,.95'], [.12, '240,200,116,.5'], [.3, '246,216,150,.12'], [.6, '246,216,150,0']])
    const half = CELL / 2
    for (const [turn, reach, thin] of [[0, 1, .036], [Math.PI / 2, 1, .036], [Math.PI / 4, .42, .05], [-Math.PI / 4, .42, .05]]) {
      const ray = pen.createRadialGradient(0, 0, 0, 0, 0, half * reach)
      ray.addColorStop(0, 'rgba(255,251,236,1)')
      ray.addColorStop(.3, 'rgba(246,210,130,.85)')
      ray.addColorStop(1, 'rgba(236,190,100,0)')
      pen.save()
      pen.translate(half, half)
      pen.rotate(turn)
      pen.scale(1, thin / reach)
      pen.fillStyle = ray
      pen.beginPath()
      pen.arc(0, 0, half * reach, 0, 7)
      pen.fill()
      pen.restore()
    }
  }
  function upload(image) {
    const cell = document.createElement('canvas')
    cell.width = cell.height = CELL
    // Vẽ bằng bộ nhớ thường: từng ô được chép ngay sang canvas chính, vẽ bằng card đồ họa thì mỗi lần chép phải chờ nó trả lời.
    const pen = cell.getContext('2d', { willReadFrequently: true })
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture())
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 7, gl.RGBA8, CELL, CELL, LAYERS)
    for (let i = 0; i < LAYERS; i++) {
      pen.clearRect(0, 0, CELL, CELL)
      if (i < ROWS) pen.drawImage(image, 0, i * CELL, CELL, CELL, 0, 0, CELL, CELL)
      else if (i === GOLD) paintLight(pen, [[0, '255,241,208,1'], [.08, '251,222,164,1'], [.17, '231,186,116,.78'], [.29, '236,196,134,.3'], [.54, '244,214,164,.1'], [1, '244,214,164,0']])
      else if (i === ROSE) paintLight(pen, [[0, '255,232,216,1'], [.08, '251,208,188,1'], [.17, '236,170,146,.76'], [.29, '240,186,164,.3'], [.54, '246,206,190,.1'], [1, '246,206,190,0']])
      else if (i === GLINT) paintGlint(pen)
      else paintLight(pen, [[0, '255,234,212,.44'], [.6, '255,228,204,.52'], [.86, '252,216,184,.68'], [.95, '250,210,176,.32'], [1, '250,210,176,0']])
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, CELL, CELL, 1, gl.RGBA, gl.UNSIGNED_BYTE, cell)
    }
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }

  function init(node, sheetUrl) {
    if (!node || canvas || reduced.matches) return
    canvas = node
    // Máy phải giả lập WebGL bằng CPU thì thôi, để dành sức cho việc cuộn trang.
    gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true })
    if (!gl || !setup()) return fallBack()
    if (window.matchMedia('(pointer: coarse)').matches) initTouch()
    const image = new Image()
    image.onload = async () => {
      await image.decode().catch(() => {})
      if (plain || gl.isContextLost()) return fallBack()
      try { upload(image) } catch { return fallBack() }
      ready = true
      width = window.innerWidth
      height = window.innerHeight
      resize()
      start()
      if (!reduced.matches) canvas.animate([{ opacity: 0 }, { opacity: 1 }], 1600)
    }
    image.onerror = fallBack
    image.src = sheetUrl
    canvas.addEventListener('webglcontextlost', fallBack)
    // Thanh địa chỉ trên điện thoại co giãn liên tục khi cuộn, chỉ dựng lại khi đã đứng yên.
    let resizeTimer = 0
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer)
      resizeTimer = setTimeout(resize, 180)
    }, { passive: true })
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      window.addEventListener('pointermove', event => {
        const speed = Math.min(60, Math.hypot(event.movementX, event.movementY))
        pointer = { x: event.clientX, y: event.clientY, speed: Math.max(speed, pointer?.speed ?? 0) }
      }, { passive: true })
    }
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()))
  }

  function setPaused(value) {
    paused = value
    if (light) light.hidden = paused || reduced.matches || document.hidden
    if (paused) stop()
    else start()
  }
  function setDensity(value) { density = value }

  return Object.freeze({ init, burst, burstFrom, shower, draw, weave, glint, shimmer, setDensity, setPaused, setLight, spare })
})()
