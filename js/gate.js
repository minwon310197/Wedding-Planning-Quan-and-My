/*
 * Ảnh cổng sống động trên bìa: hai bạn nổi khối trước khu vườn, tấm voan bay trong gió, tán hoa đung đưa, nắng lọc qua lá.
 * - Vẽ bằng WebGL2 trên một canvas chồng khít lên ảnh bìa, theo hai bản đồ dựng bằng art/gate/build.py:
 *   anh-cong-gio.webp cho biết chỗ nào lay động được, anh-cong-sau.webp cho biết chỗ nào ở gần, chỗ nào ở xa.
 *   Gương mặt và dáng hai bạn nằm trên một mặt phẳng của bản đồ sâu nên chỉ dời đi nguyên vẹn, không bị kéo méo.
 * - Góc nhìn tự trôi rất chậm, thêm theo tay cuộn, con trỏ chuột và độ nghiêng của máy. Vuốt tay ngang qua ảnh thì có gió: voan bay theo rồi lắng lại.
 * - Máy yếu thì bỏ chiều sâu, chỉ còn vẽ voan và lá trên nền ảnh gốc; vẫn chậm hoặc không có WebGL2 thì canvas tan đi, khách thấy trọn tấm ảnh.
 * - Tự nghỉ khi bìa khuất màn hình, khi tab ẩn, khi đang xem ảnh hay phim. Liên kết có ?calm=1 thì không chạy.
 */
'use strict';
window.GateCanvas = (() => {
  const reduced = window.MotionChoice
  const FRAME = 1000 / 30
  const DEPTH = .052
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
uniform sampler2D photo, wind, depth;
uniform float time, power, wide, deep, dolly;
uniform vec2 look, hand, push;
in vec2 spot;
out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
const float STEPS = 18.;
void main() {
  // Tìm ngược điểm ảnh gốc của chỗ này khi góc nhìn dời đi: vật ở gần dời nhiều, vật ở xa dời ít, mép ảnh đứng yên.
  vec2 edge = smoothstep(vec2(0.), vec2(.07, .045), min(spot, 1. - spot));
  // dolly là quãng ống kính tiến vào khi khách bắt đầu kéo xuống. Hai nửa ảnh là hai cảnh chụp khác nhau nên mỗi cảnh có tâm riêng;
  // tâm cảnh dưới nằm ngang lối đi, để lối đi sau lưng hai bạn vẫn thẳng.
  vec2 heart = vec2(.5, mix(.26, .775, smoothstep(.4, .56, spot.y)));
  vec2 view = look * edge.x * edge.y, into = (spot - heart) * dolly * edge.x * edge.y;
  // Đi từ lớp gần nhất ra xa và dừng ở lớp đầu tiên chạm mặt ảnh, như js/space.js, nên quanh đầu và tay hai bạn không có mảnh ảnh thừa.
  vec2 at = spot;
  if (deep > .01) {
    vec2 stride = (view + into) / STEPS;
    float layer = 1., gap = 1. / STEPS;
    at = spot - view * .42 - into;
    float found = textureLod(depth, at, 0.).r;
    for (float i = 0.; i < STEPS; i++) {
      if (found >= layer) break;
      layer -= gap;
      at += stride;
      found = textureLod(depth, at, 0.).r;
    }
    for (int i = 0; i < 4; i++) {
      stride *= .5;
      gap *= .5;
      float side = found >= layer ? 1. : -1.;
      at -= stride * side;
      layer += gap * side;
      found = textureLod(depth, at, 0.).r;
    }
  }
  float cloth = texture(depth, at).g;

  // map: đỏ là voan, lục là tán hoa, lam là nơi nắng được lay động.
  vec3 map = texture(wind, at).rgb;
  float busy = max(map.r, max(map.g, map.b));
  if (deep < .01 && busy < .012) { color = vec4(0.); return; }
  vec2 p = vec2(at.x, at.y * 1.5);
  vec2 q = p + .05 * vec2(sin(p.y * 4.1 + time * .31), cos(p.x * 3.7 - time * .27));

  // Cứ chín giây một cơn gió đi chéo qua tấm voan. Tay khách vuốt tới đâu thì gió nổi thêm ở đó.
  float gale = exp(-pow((dot(p, vec2(.8, .6)) - fract(time / 9.) * 2.6 + .7) / .3, 2.));
  vec2 far = p - vec2(hand.x, hand.y * 1.5);
  float near = exp(-dot(far, far) * 9.);
  float gust = min(1.6, length(push) * near * 1.5);

  // Nếp voan là ba lớp sóng dài. Độ dốc của nếp vừa đẩy ảnh lệch đi vừa quyết định chỗ bắt sáng, nên trông như vải thật.
  vec2 k1 = vec2(9., 6.5), k2 = vec2(-7.5, 11.), k3 = vec2(19., 8.);
  vec2 slope = .5 * cos(dot(q, k1) - time * 1.05) * k1 + .36 * cos(dot(q, k2) - time * .74 + 1.9) * k2 + .13 * cos(dot(q, k3) - time * 1.6 + .7) * k3;
  vec2 sway = vec2(sin(q.y * 6. + time * .8) + .5 * sin(q.x * 9. - time * 1.25), .5 * cos(q.x * 7. + time * .9));
  slope *= 1. + gale * .75 + gust * 1.3;
  vec2 shift = slope * cloth * .00135 + sway * map.g * (.0026 + gale * .0012) - push * near * (cloth * .042 + map.g * .012);
  // Không lấy điểm ảnh từ người sang voan: càng gần tóc, tay hay bó hoa thì độ lệch càng thu về 0.
  if (cloth > .01) shift *= smoothstep(.04, .5, texture(depth, at + shift).g) * smoothstep(.04, .5, texture(depth, at + shift * .5).g);
  shift.y /= 1.5;
  vec3 tone = texture(photo, at + shift).rgb;
  float grain = dot(tone - textureLod(photo, at + shift, 4.5).rgb, vec3(.3, .59, .11));
  float lit = dot(slope, vec2(-.5, -.86)) / 9.;
  float crest = smoothstep(.15, 1., lit);
  tone *= 1. + map.r * lit * .045;
  tone += map.r * vec3(1., .96, .88) * crest * (.06 + (gale + gust) * .045 + clamp(grain, 0., .3) * 1.2);

  // Nắng xuyên tán lá chuyển rất chậm trên cỏ và hoa.
  float dapple = cloud(p * 6.5 + vec2(time * .16, -time * .09)) * .62 + cloud(p * 14. - time * .15) * .38;
  tone *= 1. + map.b * (dapple - .46) * .34;

  // Vạt nắng xiên từ góc trên bên phải.
  float across = dot(p, vec2(.84, .54));
  float beam = smoothstep(.42, .95, cloud(vec2(across * 7. + time * .05, time * .06)) * .68 + cloud(vec2(across * 17. - time * .07, 3.)) * .32);
  tone += vec3(1., .9, .68) * beam * map.b * .24 * smoothstep(1.55, .15, distance(p, vec2(1.05, .05)));

  // Hạt sáng li ti trên voan, mỗi hạt tự sáng rồi tắt theo nhịp riêng.
  vec2 cell = p * 34., home = floor(cell);
  float seed = hash(home);
  if (seed > .7 && map.r > .1) {
    vec2 off = (fract(cell) - .25 - .5 * vec2(hash(home + 7.), hash(home + 13.))) / 34. * wide;
    float shine = pow(max(0., sin(time * (.45 + seed * .5) + seed * 90.)), 18.);
    float star = exp(-dot(off, off) * .75) + .55 * exp(-abs(off.x) * .8 - off.y * off.y * 7.) + .55 * exp(-abs(off.y) * .8 - off.x * off.x * 7.);
    tone += vec3(1., .97, .88) * star * shine * smoothstep(.1, .4, map.r);
  }
  float cover = mix(smoothstep(.012, .11, busy), 1., deep) * power;
  color = vec4(min(tone, 1.) * cover, cover);
}`

  // Mỗi bậc là một mức nét. Hai bậc đầu vẽ cả tấm ảnh nên cần nét, bậc cuối chỉ vẽ voan và lá.
  const LEVELS = [{ sharp: 2.5, deep: 1 }, { sharp: 1.75, deep: 1 }, { sharp: 1.25, deep: 0 }]
  let canvas, gl, uniforms, frame = 0, last = 0, clock = 0, seen = false, level = 0, deep = 1, rise = 0, late = 0, counted = 0

  // ---------- Góc nhìn và gió theo tay khách ----------
  // look trôi chậm về aim. push là lò xo mềm: vuốt thì voan bay theo tay, buông ra thì đưa lại một nhịp rồi yên.
  const look = { x: 0, y: 0 }, aim = { x: 0, y: 0 }, hand = { x: .5, y: .3 }, push = { x: 0, y: 0, vx: 0, vy: 0 }
  let box = null, touch = null, level0 = null, into = 0, began = 0
  function brush(x, y) {
    const now = performance.now()
    // Chỉ đo khung ảnh lúc bắt đầu một cú vuốt.
    if (!touch || now - touch.time > 160) box = canvas.getBoundingClientRect()
    else {
      const spotX = (x - box.left) / box.width, spotY = (y - box.top) / box.height
      if (spotX > -.2 && spotX < 1.2 && spotY > -.1 && spotY < 1.1) {
        hand.x += (spotX - hand.x) * .5
        hand.y += (spotY - hand.y) * .5
        push.vx += Math.max(-2.6, Math.min(2.6, (x - touch.x) / box.width * 26))
        push.vy += Math.max(-1.6, Math.min(1.6, (y - touch.y) / box.height * 20))
      }
    }
    touch = { x, y, time: now }
  }
  function listen() {
    addEventListener('touchmove', event => { if (seen) brush(event.touches[0].clientX, event.touches[0].clientY) }, { passive: true })
    addEventListener('pointermove', event => {
      if (!seen || event.pointerType !== 'mouse') return
      aim.x = event.clientX / innerWidth * 2 - 1
      aim.y = event.clientY / innerHeight * 2 - 1
      brush(event.clientX, event.clientY)
    }, { passive: true })
    // iPhone bắt hỏi xin phép mới cho đọc độ nghiêng, nên ở đó góc nhìn chỉ tự trôi và theo tay cuộn.
    if (window.DeviceOrientationEvent && !DeviceOrientationEvent.requestPermission && matchMedia('(pointer: coarse)').matches) {
      addEventListener('deviceorientation', ({ beta, gamma }) => {
        if (!seen || beta === null || gamma === null) return
        // Mốc cân bằng trôi theo tư thế cầm máy, nên khách nằm hay ngồi đều thấy như nhau.
        level0 ??= { beta, gamma }
        level0.beta += (beta - level0.beta) * .02
        level0.gamma += (gamma - level0.gamma) * .02
        aim.x = Math.max(-1, Math.min(1, (gamma - level0.gamma) / 16))
        aim.y = Math.max(-1, Math.min(1, (beta - level0.beta) / 16))
      }, { passive: true })
    }
  }
  function steer(dt) {
    // Vừa về chỗ thì góc nhìn đúng như tấm ảnh tĩnh, rồi chiều sâu mới dâng lên, nên không có lúc nào hai hình chồng lệch nhau.
    rise = Math.min(1, rise + dt / 2.6)
    const ease = 1 - Math.exp(-dt * 3.2), passed = Math.min(1, scrollY / innerHeight)
    look.x += (aim.x * .7 + Math.sin(clock * .6) * .8 - look.x) * ease
    look.y += (aim.y * .5 + Math.sin(clock * .37 + 1) * .3 + passed * 1.5 - look.y) * ease
    push.vx += (-push.x * 26 - push.vx * 4.6) * dt
    push.vy += (-push.y * 26 - push.vy * 4.6) * dt
    push.x += push.vx * dt
    push.y += push.vy * dt
    deep += (LEVELS[level].deep - deep) * ease
  }

  function build(images) {
    gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true })
    if (!gl) return false
    const program = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const corner = gl.getAttribLocation(program, 'corner')
    gl.enableVertexAttribArray(corner)
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
    uniforms = Object.fromEntries(['photo', 'wind', 'depth', 'time', 'power', 'wide', 'deep', 'dolly', 'look', 'hand', 'push'].map(name => [name, gl.getUniformLocation(program, name)]))
    for (const [unit, image] of images.entries()) {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    }
    gl.uniform1i(uniforms.photo, 0)
    gl.uniform1i(uniforms.wind, 1)
    gl.uniform1i(uniforms.depth, 2)
    return true
  }
  function fit() {
    if (!gl || !canvas.clientWidth) return
    const scale = Math.min(window.devicePixelRatio || 1, LEVELS[level].sharp)
    canvas.width = Math.round(canvas.clientWidth * scale)
    canvas.height = Math.round(canvas.clientHeight * scale)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform1f(uniforms.wide, canvas.clientWidth)
  }
  function tick(now) {
    frame = requestAnimationFrame(tick)
    if (now - last < FRAME - 4) return
    const gap = now - last
    last = now
    const dt = Math.min(.05, gap / 1000)
    clock += Math.min(.1, gap / 1000)
    steer(dt)
    pace(gap)
    if (!gl) return
    gl.uniform1f(uniforms.time, clock)
    gl.uniform1f(uniforms.deep, deep)
    // Biên độ: vật gần nhất và xa nhất lệch nhau chừng 5% bề ngang ảnh khi góc nhìn dời hết cỡ.
    const amount = DEPTH * deep * rise * rise * (3 - 2 * rise)
    gl.uniform2f(uniforms.look, look.x * amount, look.y * amount * .6)
    into += (Math.min(1, scrollY / innerHeight) * .16 - into) * (1 - Math.exp(-dt * 7))
    gl.uniform1f(uniforms.dolly, into * deep)
    gl.uniform2f(uniforms.hand, hand.x, hand.y)
    gl.uniform2f(uniforms.push, Math.max(-1.6, Math.min(1.6, push.x)), Math.max(-1, Math.min(1, push.y)))
    gl.uniform1f(uniforms.power, Math.min(1, (clock - began) / .6))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  /* Máy chậm thì xuống từng bậc, vẫn chậm thì thôi hẳn để dành sức cho việc cuộn trang. */
  function pace(gap) {
    if (gap > 400) return
    counted += 1
    if (gap > 52) late += 1
    if (counted < 60) return
    if (late > 24) {
      if (level === LEVELS.length - 1) return retire()
      level += 1
      fit()
    }
    counted = late = 0
  }
  function retire() {
    cancelAnimationFrame(frame)
    gl = null
    const leave = canvas.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, fill: 'both' })
    leave.finished.catch(() => {}).then(() => { canvas.hidden = true })
  }
  function wake() {
    cancelAnimationFrame(frame)
    if (!gl || !seen || document.hidden) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }

  /* Dựng sẵn khi phong bì còn đóng, để lúc thiệp mở ra không phải nạp gì. host là khung chứa ảnh, image là ảnh bìa. */
  async function prepare(host, image, windUrl, depthUrl) {
    if (canvas || reduced.matches || navigator.connection?.saveData) return
    canvas = document.createElement('canvas')
    canvas.className = 'gate-wind'
    canvas.setAttribute('aria-hidden', 'true')
    const maps = [windUrl, depthUrl].map(url => Object.assign(new Image(), { src: url }))
    try {
      await Promise.all([image, ...maps].map(picture => picture.decode()))
      // Giải mã ngoài luồng chính để không khựng nhịp nào của màn mở thư.
      const photo = await createImageBitmap(image)
      if (!build([photo, ...maps])) return
      photo.close()
    } catch { return }
    host.append(canvas)
    canvas.addEventListener('webglcontextlost', () => {
      cancelAnimationFrame(frame)
      gl = null
      canvas.hidden = true
    })
    // Vẽ thử một khung trong suốt ngay lúc phong bì còn đóng: lần vẽ đầu bắt card đồ họa dịch mã nên hay khựng.
    fit()
    gl.uniform1f(uniforms.power, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    new ResizeObserver(fit).observe(canvas)
    document.addEventListener('visibilitychange', wake)
    if (called) start()
  }
  /* Gọi khi tấm ảnh đã về đúng chỗ trên bìa. Chưa dựng xong thì prepare() tự gọi lại. */
  let called = false, running = false
  function start() {
    called = true
    if (!gl || !canvas.isConnected || running) return
    running = true
    began = clock
    listen()
    // Ảnh vừa về chỗ thì một cơn gió đầu tiên lướt qua khăn voan.
    setTimeout(() => {
      hand.x = .38
      hand.y = .24
      push.vx += 5
    }, 1500)
    new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting
      wake()
    }).observe(canvas)
  }

  return Object.freeze({ prepare, start })
})()
