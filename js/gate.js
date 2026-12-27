/*
 * Ảnh cổng sống động trên bìa: tấm voan gợn nhẹ như có gió, tán hoa đung đưa, nắng lọc qua lá, vài hạt sáng nhấp nháy trên voan.
 * - Vẽ bằng WebGL2 trên một canvas chồng khít lên ảnh bìa, chỉ ở những nơi bản đồ gió cho phép (anh-cong-gio.webp, dựng bằng
 *   art/gate/build.py). Gương mặt, dáng hai bạn và bó hoa luôn là tấm ảnh gốc, không bị kéo lệch hay làm mềm.
 * - Máy không có WebGL2 hoặc không giữ được nhịp khung hình thì canvas tan đi, khách vẫn thấy trọn tấm ảnh.
 * - Tự nghỉ khi bìa khuất màn hình, khi tab ẩn, khi đang xem ảnh hay phim. Liên kết có ?calm=1 thì không chạy.
 */
'use strict';
window.GateCanvas = (() => {
  const reduced = window.MotionChoice
  const FRAME = 1000 / 30
  const VERTEX = `#version 300 es
in vec2 corner;
out vec2 spot;
void main() {
  spot = vec2(corner.x * .5 + .5, .5 - corner.y * .5);
  gl_Position = vec4(corner, 0., 1.);
}`
  const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D photo, wind;
uniform float time, power, wide;
in vec2 spot;
out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
void main() {
  // map: đỏ là voan, lục là tán hoa, lam là nơi nắng được lay động.
  vec3 map = texture(wind, spot).rgb;
  float busy = max(map.r, max(map.g, map.b));
  if (busy < .012) { color = vec4(0.); return; }
  vec2 p = vec2(spot.x, spot.y * 1.5);
  vec2 q = p + .05 * vec2(sin(p.y * 4.1 + time * .31), cos(p.x * 3.7 - time * .27));

  // Nếp voan là ba lớp sóng dài. Độ dốc của nếp vừa đẩy ảnh lệch đi vừa quyết định chỗ bắt sáng, nên trông như vải thật.
  vec2 k1 = vec2(9., 6.5), k2 = vec2(-7.5, 11.), k3 = vec2(19., 8.);
  vec2 slope = .5 * cos(dot(q, k1) - time * 1.05) * k1 + .36 * cos(dot(q, k2) - time * .74 + 1.9) * k2 + .13 * cos(dot(q, k3) - time * 1.6 + .7) * k3;
  vec2 sway = vec2(sin(q.y * 6. + time * .8) + .5 * sin(q.x * 9. - time * 1.25), .5 * cos(q.x * 7. + time * .9));
  vec2 shift = slope * map.r * .00062 + sway * map.g * .0021;
  shift.y /= 1.5;
  vec3 tone = texture(photo, spot + shift).rgb;
  float grain = dot(tone - textureLod(photo, spot + shift, 4.5).rgb, vec3(.3, .59, .11));
  float lit = dot(slope, vec2(-.5, -.86)) / 9.;
  float crest = smoothstep(.15, 1., lit);
  tone *= 1. + map.r * lit * .045;
  tone += map.r * vec3(1., .96, .88) * crest * (.05 + clamp(grain, 0., .3) * 1.15);

  // Nắng xuyên tán lá chuyển rất chậm trên cỏ và hoa.
  float dapple = cloud(p * 6.5 + vec2(time * .16, -time * .09)) * .62 + cloud(p * 14. - time * .15) * .38;
  tone *= 1. + map.b * (dapple - .46) * .34;

  // Vạt nắng xiên từ góc trên bên phải.
  float across = dot(p, vec2(.84, .54));
  float beam = smoothstep(.42, .95, cloud(vec2(across * 7. + time * .05, time * .06)) * .68 + cloud(vec2(across * 17. - time * .07, 3.)) * .32);
  tone += vec3(1., .9, .68) * beam * map.b * .17 * smoothstep(1.55, .15, distance(p, vec2(1.05, .05)));

  // Hạt sáng li ti trên voan, mỗi hạt tự sáng rồi tắt theo nhịp riêng.
  vec2 cell = p * 34., home = floor(cell);
  float seed = hash(home);
  if (seed > .7 && map.r > .1) {
    vec2 at = (fract(cell) - .25 - .5 * vec2(hash(home + 7.), hash(home + 13.))) / 34. * wide;
    float shine = pow(max(0., sin(time * (.45 + seed * .5) + seed * 90.)), 18.);
    float star = exp(-dot(at, at) * .75) + .55 * exp(-abs(at.x) * .8 - at.y * at.y * 7.) + .55 * exp(-abs(at.y) * .8 - at.x * at.x * 7.);
    tone += vec3(1., .97, .88) * star * shine * smoothstep(.1, .4, map.r);
  }
  float cover = smoothstep(.012, .11, busy) * power;
  color = vec4(min(tone, 1.) * cover, cover);
}`

  let canvas, gl, uniforms, frame = 0, last = 0, clock = 0, seen = false, sharp = 2, late = 0, counted = 0

  function build(photo, wind) {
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
    uniforms = Object.fromEntries(['photo', 'wind', 'time', 'power', 'wide'].map(name => [name, gl.getUniformLocation(program, name)]))
    for (const [unit, image] of [photo, wind].entries()) {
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
    return true
  }
  function fit() {
    if (!gl || !canvas.clientWidth) return
    const scale = Math.min(window.devicePixelRatio || 1, sharp)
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
    clock += Math.min(.1, gap / 1000)
    pace(gap)
    gl.uniform1f(uniforms.time, clock)
    // Gió nổi lên dần, không giật từ ảnh tĩnh sang ảnh động.
    gl.uniform1f(uniforms.power, Math.min(1, clock / 2.4))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  /* Máy chậm thì giảm độ nét của phần voan và lá, vẫn chậm thì thôi hẳn để dành sức cho việc cuộn trang. */
  function pace(gap) {
    if (gap > 400) return
    counted += 1
    if (gap > 52) late += 1
    if (counted < 60) return
    if (late > 24) {
      if (sharp <= 1) return retire()
      sharp = sharp > 1.4 ? 1.4 : 1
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
  async function prepare(host, image, mapUrl) {
    if (canvas || reduced.matches || navigator.connection?.saveData) return
    canvas = document.createElement('canvas')
    canvas.className = 'gate-wind'
    canvas.setAttribute('aria-hidden', 'true')
    const map = new Image()
    map.src = mapUrl
    try {
      await Promise.all([image.decode(), map.decode()])
      // Giải mã ngoài luồng chính để không khựng nhịp nào của màn mở thư.
      const photo = await createImageBitmap(image)
      if (!build(photo, map)) return
      photo.close()
    } catch { return }
    host.append(canvas)
    canvas.addEventListener('webglcontextlost', () => {
      cancelAnimationFrame(frame)
      gl = null
      canvas.hidden = true
    })
    new ResizeObserver(fit).observe(canvas)
    document.addEventListener('visibilitychange', wake)
    if (called) start()
  }
  /* Gọi khi thiệp đã mở. Chưa dựng xong thì prepare() tự gọi lại. */
  let called = false
  function start() {
    called = true
    if (!gl || !canvas.isConnected) return
    new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting
      wake()
    }).observe(canvas)
  }

  return Object.freeze({ prepare, start })
})()
