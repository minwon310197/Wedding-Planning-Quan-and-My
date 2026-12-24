/*
 * Nền lụa satin gợn sóng rất chậm sau phong bì và sau toàn bộ nội dung thiệp.
 * - Vẽ bằng WebGL ở độ phân giải thấp rồi để trình duyệt phóng mượt, nên gần như không tốn máy.
 * - Màu trung bình trùng với nền CSS cùng chỗ: máy không có WebGL chỉ thấy nền tĩnh, không thiếu gì.
 * - tint() chuyển dần sang sắc nền của cảnh kế tiếp, nên cả trang là một dải lụa liền mạch.
 * - Tự nghỉ khi khuất màn hình, khi tab ẩn, khi khách bật "giảm chuyển động" hoặc tiết kiệm dữ liệu.
 */
'use strict';
window.SilkCanvas = (() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const FRAME = 1000 / 30
  const VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'
  // Ba lớp gợn chồng nhau làm nếp lụa; đạo hàm của nếp cho vệt bóng; hạt nhiễu nhỏ xóa sọc chuyển màu.
  const FRAGMENT = `
precision highp float;
uniform vec2 size, slope;
uniform vec4 glow;
uniform vec3 stops[5];
uniform float marks[5];
uniform float time;
float folds(vec2 q) {
  q += .2 * vec2(sin(q.y * 2.6 + time * .23), cos(q.x * 2.2 - time * .19));
  q += .085 * vec2(sin(q.y * 5.4 - time * .16 + 1.7), cos(q.x * 4.7 + time * .21));
  return sin((q.x * .82 + q.y) * 5.2 + 1.25 * sin(q.x * 2.7 - q.y * 1.3 + time * .12))
    + .34 * sin((q.x - q.y * .46) * 9.4 - time * .14);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x / size.x, 1. - gl_FragCoord.y / size.y);
  vec2 q = vec2(p.x * size.x, p.y * size.y) / max(size.x, size.y) * 1.7;
  float fold = folds(q);
  float lean = folds(q + vec2(.012, .016)) - fold;
  float d = clamp(dot(p - .5, slope) + .5, 0., 1.);
  vec3 color = stops[0];
  for (int i = 1; i < 5; i++) color = mix(color, stops[i], clamp((d - marks[i - 1]) / (marks[i] - marks[i - 1]), 0., 1.));
  float halo = glow.w * (1. - smoothstep(0., 1., length((p - glow.xy) / vec2(glow.z, glow.z * .8))));
  color = mix(color, vec3(1.), halo * .8);
  // Nếp tối nhân màu với chính nó nên chỉ đậm sắc hồng, sắc xanh lên, không ngả xám.
  float shade = smoothstep(-.03, .13, -lean) * (1. - halo * .6);
  color = mix(color, color * color, .52 * shade) - vec3(.012, .03, .018) * shade;
  color = mix(color, vec3(1.), .5 * pow(smoothstep(.0, .14, lean), 1.4));
  color += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 128.;
  gl_FragColor = vec4(color, 1.);
}`
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  let canvas, gl, uniforms, seen = false, frame = 0, last = 0, clock = 0, host
  // Mỗi sắc nền là 24 số: góc, bốn số của quầng sáng, năm mốc và năm màu, nên chuyển sắc chỉ là trộn hai dãy số.
  let shade, goal, morph = 1, pace = 1
  const flat = look => new Float32Array([look.angle, ...look.glow, ...look.stops.map(([, mark]) => mark), ...look.stops.flatMap(([color]) => rgb(color))])

  function compile(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    return shader
  }
  function prepare() {
    if (canvas) return Boolean(gl)
    canvas = document.createElement('canvas')
    canvas.className = 'silk-canvas'
    canvas.setAttribute('aria-hidden', 'true')
    // Máy phải giả lập WebGL bằng CPU thì thôi, dùng nền tĩnh.
    gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true })
    if (!gl) return false
    const program = gl.createProgram()
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl = null
      return false
    }
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const position = gl.getAttribLocation(program, 'a')
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
    uniforms = Object.fromEntries(['size', 'slope', 'glow', 'stops', 'marks', 'time'].map(name => [name, gl.getUniformLocation(program, name)]))
    canvas.addEventListener('webglcontextlost', () => {
      gl = null
      canvas.hidden = true
      cancelAnimationFrame(frame)
    })
    new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting
      wake()
    }).observe(canvas)
    new ResizeObserver(fit).observe(canvas)
    document.addEventListener('visibilitychange', wake)
    reduced.addEventListener('change', wake)
    return true
  }
  function fit() {
    if (!gl || !canvas.clientWidth) return
    const scale = Math.min(.5, 420 / Math.max(canvas.clientWidth, canvas.clientHeight))
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale))
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale))
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(uniforms.size, canvas.width, canvas.height)
    paint()
    draw()
  }
  function paint() {
    const { width, height } = canvas
    // Cùng cách tính với linear-gradient() của CSS: chiều dài dải màu phụ thuộc tỉ lệ khung.
    const angle = shade[0] * Math.PI / 180
    const x = Math.sin(angle), y = -Math.cos(angle)
    const length = Math.abs(width * x) + Math.abs(height * y)
    gl.uniform2f(uniforms.slope, x * width / length, y * height / length)
    gl.uniform4fv(uniforms.glow, shade.subarray(1, 5))
    gl.uniform1fv(uniforms.marks, shade.subarray(5, 10))
    gl.uniform3fv(uniforms.stops, shade.subarray(10))
  }
  function draw() {
    gl.uniform1f(uniforms.time, clock)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  function tick(now) {
    frame = requestAnimationFrame(tick)
    if (now - last < FRAME - 3) return
    const step = Math.min(.1, (now - last) / 1000)
    clock += step
    last = now
    if (morph < 1) {
      morph = Math.min(1, morph + step / pace)
      const near = 1 - Math.exp(-step * 3.4 / pace)
      for (let i = 0; i < shade.length; i++) shade[i] = morph === 1 ? goal[i] : shade[i] + (goal[i] - shade[i]) * near
      paint()
    }
    draw()
  }
  function wake() {
    cancelAnimationFrame(frame)
    if (!gl || !seen || document.hidden || reduced.matches) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }

  /* Trải lụa vào một khung. look: góc và các mốc màu của nền CSS cùng chỗ, để hai nền trùng nhau. */
  function lay(parent, look, fade = 1600) {
    if (reduced.matches || navigator.connection?.saveData || !prepare()) return
    shade = goal = flat(look)
    morph = 1
    host = parent
    parent.prepend(canvas)
    fit()
    canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fade, easing: 'ease-in-out' })
  }

  /* Ngả dần sang sắc nền khác trong chừng ấy giây. */
  function tint(look, seconds = 1.6) {
    if (!gl || !host) return
    goal = flat(look)
    shade = shade.slice()
    pace = seconds
    morph = 0
  }

  return Object.freeze({ lay, tint })
})()
