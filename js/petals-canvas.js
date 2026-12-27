/*
 * Cánh hoa bay khắp trang, vẽ bằng WebGL2 trên một canvas duy nhất.
 * - scene-petals.webp có 12 ô 160 × 160 xếp dọc: 8 cánh hoa rồi 4 vụn lá vàng. Mỗi mảnh là một tấm lưới cong, xoay ba chiều, có sáng tối.
 *   Vụn lá vàng lóe lên khi mặt giấy quay về phía ánh sáng.
 * - Cánh gần thì to và mờ, chỉ bay hai bên mép; cánh xa thì nhỏ. Cuộn trang làm chúng trôi theo như có gió.
 * - Tự giảm độ nét rồi số cánh khi máy không giữ được nhịp khung hình. Dừng khi tab ẩn, khi đang xem ảnh/phim;
 *   tắt hẳn khi liên kết có ?calm=1.
 * - Máy không có WebGL2 thì dùng vài cánh hoa CSS thay cho canvas.
 */
'use strict';
window.PetalsCanvas = (() => {
  const CELL = 160
  const LAYERS = 12
  const PETALS = 8
  const FIELDS = 12
  const LIMIT = 260
  const reduced = window.MotionChoice
  const phone = window.matchMedia('(max-width: 720px)')
  const VERTEX = `#version 300 es
layout(location = 0) in vec2 corner;
layout(location = 1) in vec4 place;
layout(location = 2) in vec4 turn;
layout(location = 3) in vec4 look;
uniform vec2 view;
out vec3 spot;
out vec3 tone;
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
  tone = vec3(look.x, look.y, mix(mix(.86, 1.1, light), .86 + 1.35 * light * light * light, look.z));
}`
  const FRAGMENT = `#version 300 es
precision mediump float;
precision mediump sampler2DArray;
uniform sampler2DArray sheet;
in vec3 spot;
in vec3 tone;
out vec4 color;
void main() {
  vec4 petal = texture(sheet, spot, tone.y);
  petal.rgb = min(petal.rgb * tone.z, petal.aaa);
  color = petal * tone.x;
}`

  let canvas, gl, uniforms
  const data = new Float32Array(LIMIT * FIELDS)
  let count = 0
  let drifting = []
  let flying = []
  let frame = 0, running = false, paused = false, ready = false, last = 0, clock = 0
  let width = 0, height = 0
  let quality = 1, slowFrames = 0, sampled = 0
  let density = 1, thickness = 0, wind = 0, scrollY = 0
  let pointer = null

  const random = (from, to) => from + Math.random() * (to - from)
  const clamp = value => Math.max(0, Math.min(1, value))
  // Cánh nhìn nghiêng (ô 6) và cánh xanh (ô 7) chỉ điểm xuyết.
  const LEAVES = [0, 0, 1, 2, 2, 3, 3, 4, 5, 5, 6, 7]
  const leaf = () => LEAVES[Math.floor(Math.random() * LEAVES.length)]
  const flake = () => PETALS + Math.floor(Math.random() * (LAYERS - PETALS))
  const crowd = () => phone.matches ? 15 : 28

  /* Cánh ở gần chỉ bay sát hai mép để không che chữ. */
  function across(petal) {
    petal.x = petal.depth > 1.3 ? (Math.random() < .5 ? random(-.06, .1) : random(.9, 1.06)) * width : random(-.04, 1.04) * width
  }
  function drift(i) {
    const depth = i % 7 === 3 ? random(1.6, 2.5) : random(.42, 1.12)
    // Cứ mười mảnh thì một mảnh là vụn vàng, nhỏ và thưa.
    const gold = i % 10 === 6
    const petal = {
      depth, layer: gold ? flake() : leaf(), size: random(11, 17) * depth * (gold ? .42 : 1), alpha: depth > 1.3 ? .62 : .5 + depth * .42,
      blur: depth > 1.3 ? depth + .7 : 0, fall: random(15, 30) * depth, sway: random(14, 38), phase: random(0, 6.3), pace: random(.35, .9),
      a: random(0, 6.3), b: random(0, 6.3), c: random(0, 6.3), da: random(-1, 1), db: random(.4, 1.3), dc: random(-.5, .5),
      curl: random(.5, 1.1), x: 0, y: random(-.1, 1.1) * height, vx: 0
    }
    across(petal)
    return petal
  }

  function put(x, y, size, layer, a, b, c, curl, alpha, blur) {
    if (count >= LIMIT || alpha <= .004) return
    data.set([x, y, size, layer, a, b, c, curl, alpha, blur, layer >= PETALS ? 1 : 0, 0], count * FIELDS)
    count += 1
  }

  function resize() {
    if (!ready) return
    const dpr = Math.min(window.devicePixelRatio || 1, quality < 1 ? 1 : phone.matches ? 2 : 1.5)
    const wide = canvas.clientWidth || window.innerWidth
    const tall = canvas.clientHeight || window.innerHeight
    for (const petal of drifting) {
      petal.x *= wide / width
      petal.y *= tall / height
    }
    width = wide
    height = tall
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(uniforms.view, width, height)
    const total = Math.round(crowd() * quality)
    while (drifting.length < total) drifting.push(drift(drifting.length))
    drifting.length = total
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
    if (light) light.style.opacity = String(.68 + value * .32)
  }

  function stepDrift(dt, scrolled) {
    swell += (lightTarget - swell) * dt * .65
    thickness += (density - thickness) * Math.min(1, dt * 1.6)
    const breeze = Math.sin(clock / 4.2) * (7 + swell * 12)
    const seen = thickness * drifting.length
    const margin = 90
    drifting.forEach((petal, i) => {
      const near = petal.depth
      petal.phase += petal.pace * dt
      petal.vx *= Math.pow(.12, dt)
      petal.x += (Math.sin(petal.phase) * petal.sway + breeze * near + petal.vx) * dt
      // Cánh hoa neo theo trang giấy: cánh gần trôi nhanh hơn cánh xa khi cuộn.
      petal.y += (petal.fall * (.88 - .22 * swell) + wind * near * .5) * dt - scrolled * near * .34
      const stir = 1 + Math.min(3, Math.abs(wind) / 260)
      petal.a += petal.da * dt * stir
      petal.b += petal.db * dt * stir
      petal.c += petal.dc * dt * stir
      if (pointer && near < 1.3) {
        const dx = petal.x - pointer.x
        const close = 1 - Math.hypot(dx, petal.y - pointer.y) / 150
        if (close > 0) petal.vx += Math.sign(dx || 1) * close * pointer.speed * dt * 9
      }
      if (petal.y > height + margin || petal.y < -margin) {
        petal.y = petal.y > 0 ? 4 - margin : height + margin - 4
        across(petal)
      }
      if (petal.x < -margin) petal.x = width + margin - 4
      else if (petal.x > width + margin) petal.x = 4 - margin
      put(petal.x, petal.y, petal.size, petal.layer, petal.a, petal.b, petal.c, petal.curl, petal.alpha * clamp(seen - i), petal.blur)
    })
  }

  function stepFlying(dt) {
    let kept = 0
    for (const petal of flying) {
      petal.wait -= dt
      if (petal.wait <= 0) {
        petal.life -= dt
        if (petal.life <= 0) continue
        const drag = Math.pow(petal.drag, dt)
        petal.vx *= drag
        petal.vy = petal.vy * drag + petal.weight * dt
        petal.x += (petal.vx + Math.sin(petal.a) * 18) * dt
        petal.y += petal.vy * dt
        petal.a += petal.da * dt
        petal.b += petal.db * dt
        petal.c += petal.dc * dt
        put(petal.x, petal.y, petal.size, petal.layer, petal.a, petal.b, petal.c, petal.curl, clamp(petal.life / .8) * .96, petal.blur)
      }
      flying[kept++] = petal
    }
    flying.length = kept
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
    wind += Math.max(-90, Math.min(90, -scrolled * 1.1))
    wind *= Math.pow(.05, dt)
    if (pointer) pointer.speed *= Math.pow(.02, dt)
    count = 0
    stepDrift(dt, scrolled)
    if (flying.length) stepFlying(dt)
    gl.clear(gl.COLOR_BUFFER_BIT)
    if (!count) return
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * FIELDS)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 150, count)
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
    petal.style.setProperty('--row', (leaf() * 100 / (LAYERS - 1)) + '%')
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
      const period = random(13, 19)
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

  // Một vòng sáng mỏng, rồi từng cánh hoa tỏa ra và chao xuống.
  function bloom(x, y) {
    if (light.hidden || light.childElementCount > 18) return
    const halo = document.createElement('span')
    halo.className = 'tap-halo'
    halo.style.left = x + 'px'
    halo.style.top = y + 'px'
    light.append(halo)
    const ripple = halo.animate([
      { transform: 'scale(.15)', opacity: 0 },
      { opacity: .75, offset: .22 },
      { transform: 'scale(1.55)', opacity: 0 }
    ], { duration: 1150, easing: 'ease-out' })
    ripple.onfinish = ripple.oncancel = () => halo.remove()
    for (let i = 0; i < 5; i++) {
      const size = random(13, 21)
      const petal = lightPetal(size)
      petal.style.left = x - size / 2 + 'px'
      petal.style.top = y - size / 2 + 'px'
      const side = i % 2 ? -1 : 1
      const dx = [0, -43, 43, -72, 72][i] + random(-8, 8)
      const dy = -[72, 52, 52, 24, 24][i] + random(-6, 6)
      const pose = (left, top, angle, scale) =>
        'translate(' + left + 'px,' + top + 'px) rotate(' + side * angle + 'deg) scale(' + scale + ')'
      const motion = petal.animate([
        { transform: pose(0, 0, 0, .25), opacity: 0, easing: 'cubic-bezier(.2,.6,.4,1)' },
        { transform: pose(dx * .8, dy, 65, 1), opacity: .96, offset: .38, easing: 'ease-in-out' },
        { transform: pose(dx, dy + 24, 110, .92), opacity: .78, offset: .65 },
        { transform: pose(dx - side * 14, dy + 75, 170, .56), opacity: 0 }
      ], { duration: random(1550, 1950), delay: i * 48, fill: 'both' })
      motion.onfinish = motion.oncancel = () => petal.remove()
    }
  }

  function scatter(x, y, count, reach, rain = false) {
    if (light.hidden) return
    // Giới hạn cả khi chạm liên tiếp hay hiệu ứng mở phong bì đang chạy.
    const total = Math.min(count, 24 - light.childElementCount)
    for (let i = 0; i < total; i++) {
      const petal = lightPetal(random(12, 20))
      petal.style.left = x + random(-reach, reach) - 8 + 'px'
      petal.style.top = y - 8 + 'px'
      const dx = random(26, 62) * (i % 2 ? -1 : 1)
      const lift = rain ? 100 : -random(16, 64)
      const fall = rain ? window.innerHeight + 60 : random(32, 96)
      const motion = petal.animate([
        { transform: 'scale(.4)', opacity: 0 },
        { opacity: 1, offset: .12 },
        { transform: 'translate(' + dx * .7 + 'px,' + lift + 'px) rotate(100deg)', offset: .38 },
        { transform: 'translate(' + dx + 'px,' + fall + 'px) rotate(255deg) scale(.65)', opacity: 0 }
      ], { duration: rain ? random(2200, 3400) : random(680, 960), easing: 'ease-out' })
      motion.onfinish = motion.oncancel = () => petal.remove()
    }
  }

  function toss(petal) {
    if (flying.length < 220) {
      flying.push({ layer: leaf(), a: random(0, 6.3), b: random(0, 6.3), c: random(0, 6.3), da: random(-6, 6), db: random(-5, 5), dc: random(-3, 3),
        curl: random(.5, 1.1), size: random(8, 17), wait: 0, drag: .2, weight: 150, blur: 0, ...petal })
    }
  }

  /* Tung hoa từ một điểm. spread: độ mở của chùm hoa, 1 = tỏa đều mọi hướng. reach: bề ngang của nơi hoa bay ra. gold: phần vụn vàng. */
  function burst(x, y, amount = 40, { power = 1, spread = .6, reach = 0, gold = .2 } = {}) {
    if (plain) return scatter(x, y, Math.min(amount, 8), reach)
    if (!running) return
    for (let i = Math.round(amount * quality); i > 0; i--) {
      const angle = -Math.PI / 2 + (Math.random() - .5) * Math.PI * 2 * spread
      const speed = random(170, 730) * power
      const shard = Math.random() < gold && { layer: flake(), size: random(3.2, 7), da: random(-9, 9), db: random(-8, 8), weight: 110 }
      toss({ x: x + (Math.random() - .5) * reach * 2, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: random(1.6, 3.5), ...shard })
    }
  }
  function burstFrom(node, amount, options) {
    const rect = node.getBoundingClientRect()
    burst(rect.left + rect.width / 2, rect.top + rect.height / 2, amount, options)
  }

  /* Rắc hoa từ mép trên xuống, dùng cho lời cảm ơn. */
  function shower(amount = 60) {
    if (plain) return scatter(window.innerWidth / 2, -10, Math.min(amount, 12), window.innerWidth / 2, true)
    if (!running) return
    for (let i = Math.round(amount * quality); i > 0; i--) {
      toss({ x: random(-.05, 1.05) * width, y: random(-.25, -.03) * height, vx: random(-30, 60), vy: random(90, 240), wait: random(0, 2.4),
        life: random(4, 7), drag: .7, weight: 46, da: random(-2.6, 2.6), db: random(-2, 2) })
    }
  }

  /* Dải vụn vàng và cánh hoa bị gió cuốn chéo qua màn hình, dùng khi sang chương mới. way: 1 từ trái, -1 từ phải. */
  function stream(way = 1, amount = 34, gold = .6) {
    if (plain || !running) return
    for (let i = Math.round(amount * quality); i > 0; i--) {
      const shard = Math.random() < gold
      toss({ x: way > 0 ? -30 : width + 30, y: random(.34, 1.02) * height, vx: way * random(.75, 1.45) * width, vy: -random(.12, .5) * height, wait: random(0, .75),
        life: random(1.5, 2.6), drag: .62, weight: 60, size: shard ? random(3, 6.4) : random(8, 15), layer: shard ? flake() : leaf(), da: random(-7, 7), db: random(-6, 6) })
    }
  }

  function program() {
    const shader = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const part = gl.createShader(type)
      gl.shaderSource(part, source)
      gl.compileShader(part)
      gl.attachShader(shader, part)
    }
    gl.linkProgram(shader)
    return gl.getProgramParameter(shader, gl.LINK_STATUS) ? shader : null
  }
  function setup() {
    const shader = program()
    if (!shader) return false
    gl.useProgram(shader)
    uniforms = { view: gl.getUniformLocation(shader, 'view') }
    // Lưới 5 × 5 ô vuông, mỗi ô hai tam giác.
    const grid = []
    for (let row = 0; row < 5; row++) {
      for (let column = 0; column < 5; column++) {
        for (const [x, y] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) grid.push((column + x) / 2.5 - 1, (row + y) / 2.5 - 1)
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(grid), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i + 1)
      gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, FIELDS * 4, i * 16)
      gl.vertexAttribDivisor(i + 1, 1)
    }
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.clearColor(0, 0, 0, 0)
    return true
  }
  function upload(image) {
    const cell = document.createElement('canvas')
    cell.width = cell.height = CELL
    const pen = cell.getContext('2d')
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture())
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 7, gl.RGBA8, CELL, CELL, LAYERS)
    for (let i = 0; i < LAYERS; i++) {
      pen.clearRect(0, 0, CELL, CELL)
      pen.drawImage(image, 0, i * CELL, CELL, CELL, 0, 0, CELL, CELL)
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, CELL, CELL, 1, gl.RGBA, gl.UNSIGNED_BYTE, cell)
    }
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }

  function init(node, sheetUrl) {
    if (!node || canvas) return
    canvas = node
    // Máy phải giả lập WebGL bằng CPU thì thôi, để dành sức cho việc cuộn trang.
    gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true })
    if (!gl || !setup()) return fallBack()
    if (window.matchMedia('(pointer: coarse)').matches) initTouch()
    const image = new Image()
    image.onload = async () => {
      await image.decode().catch(() => {})
      upload(image)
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

  return Object.freeze({ init, burst, burstFrom, shower, stream, setDensity, setPaused, setLight })
})()
