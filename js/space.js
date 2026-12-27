/*
 * Ảnh có chiều sâu: chân dung hai bạn, khu vườn ngày cưới, sảnh tiệc và ảnh lời cảm ơn thành những không gian ba chiều.
 * - Mỗi ảnh có một bản đồ sâu đi kèm (đuôi -sau.webp, dựng bằng art/space/build.py). WebGL2 dò từng điểm từ lớp gần tới lớp xa,
 *   nên vật ở trước che đúng vật ở sau khi góc nhìn dời đi. Chủ thiệp đổi ảnh khác thì ảnh đó không có bản đồ và đứng yên như thường.
 * - Góc nhìn dời theo vị trí của ảnh trên màn hình, theo con trỏ chuột, và tự trôi rất chậm. Khách cuộn tới đâu, ống kính tiến vào tới đó.
 * - Lần đầu khách tới, ảnh mở ra theo chiều sâu: sương tan từ người ra nền, hoặc đèn sáng dần từ sân khấu ra tới bàn tiệc.
 * - Canvas nằm chồng lên đúng tấm ảnh. Không có WebGL2, máy quá chậm, mất ngữ cảnh đồ họa hay ?calm=1 thì khách thấy tấm ảnh gốc.
 */
'use strict';
window.SpaceCanvas = (() => {
  const calm = window.MotionChoice
  const PHOTOS = './assets/photos/thiep-cuoi/', ART = './assets/generated/'
  const MAPS = {
    'chan-dung-my.webp': PHOTOS + 'chan-dung-my-sau.webp',
    'chan-dung-quan.webp': PHOTOS + 'chan-dung-quan-sau.webp',
    'sanh-topaz-pavillon.webp': PHOTOS + 'sanh-topaz-pavillon-sau.webp',
    'sanh-topaz-pavillon-800.webp': PHOTOS + 'sanh-topaz-pavillon-sau.webp',
    'pavillon-30.jpg': PHOTOS + 'pavillon-30-sau.webp',
    'closing.webp': PHOTOS + 'closing-sau.webp',
    'closing-wide.webp': PHOTOS + 'closing-sau.webp',
    'closing-mobile.webp': PHOTOS + 'closing-sau.webp',
    'garden-dusk-tall.webp': ART + 'garden-dusk-tall-sau.webp',
    'garden-dusk-wide.webp': ART + 'garden-dusk-wide-sau.webp'
  }
  /* Cách ảnh mở ra. MIST: sương ngà tan dần. LIGHTS: sảnh tối, đèn sáng từ xa lại gần. LAMPS: đèn vườn sáng dọc lối đi (cần ảnh thứ hai). */
  const MIST = 0, LIGHTS = 1, LAMPS = 2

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
uniform sampler2D photo, depth, before;
uniform vec4 crop;
uniform vec2 look, core;
uniform float dolly, focus, open, time, shape;
uniform int mode;
in vec2 spot;
out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
const float STEPS = 22.;
void main() {
  vec2 at = crop.xy + spot * crop.zw;
  // Đi từ lớp gần nhất ra xa, dừng ở lớp đầu tiên chạm mặt ảnh, rồi chia đôi bước cuối bốn lần cho mịn.
  // Lớp xa nhất đứng yên khi ống kính tiến vào, còn khi góc nhìn dời ngang thì lớp ở mức focus đứng yên.
  vec2 near1 = (at - core) * dolly, stride = (near1 + look) / STEPS, here = at - near1 - look * (1. - focus);
  float layer = 1., found = textureLod(depth, here, 0.).r;
  for (float i = 0.; i < STEPS; i++) {
    if (found >= layer) break;
    layer -= 1. / STEPS;
    here += stride;
    found = textureLod(depth, here, 0.).r;
  }
  vec2 half1 = stride;
  float gap = 1. / STEPS;
  for (int i = 0; i < 4; i++) {
    half1 *= .5;
    gap *= .5;
    float side = found >= layer ? 1. : -1.;
    here -= half1 * side;
    layer += gap * side;
    found = textureLod(depth, here, 0.).r;
  }
  // Sương và ánh đèn đọc bản đồ sâu đã làm mềm, ngay tại điểm trên màn hình chứ không tại điểm dò được,
  // nên chúng lướt êm qua viền tóc và vai, người không bị trông như cắt dán.
  float near = textureLod(depth, at, mode == 0 ? 4.4 : 2.6).r;
  // Mức nét tính theo khung hình, không theo chỗ gấp khúc của bản đồ sâu, nên viền vật không bị nhòe.
  vec2 dx = dFdx(at), dy = dFdy(at);
  vec3 tone = textureGrad(photo, here, dx, dy).rgb;
  float alpha = 1.;
  if (open < 1.) {
    vec2 p = vec2(spot.x, spot.y * shape);
    if (mode == ${MIST}) {
      // Sương lùi dần từ người ra phía sau. Lớp sương có vân, trôi ngang rất chậm.
      float wisp = cloud(p * 2.6 + vec2(time * .16, -time * .07)) * .62 + cloud(p * 6.1 + vec2(-time * .11, time * .13)) * .38;
      // Trên người thì sương gần như đều, để gương mặt hiện ra trọn vẹn chứ không loang lổ. Lúc dày nhất vẫn thấy bóng dáng phía sau.
      float reach = open * 1.7 - .02, far = 1. - near;
      float mist = smoothstep(reach - .62, reach + .08, far * .8 + (wisp - .5) * mix(.14, .5, smoothstep(.4, .9, far))) * .93;
      vec3 haze = mix(vec3(1., .972, .945), vec3(1., .996, .985), wisp);
      tone = mix(tone, haze, mist);
      tone += vec3(1., .93, .8) * .16 * mist * (1. - mist) * 4. * wisp;
    } else if (mode == ${LIGHTS}) {
      // Làn sáng đi từ sân khấu ra tới hàng ghế gần nhất. Chỗ đèn rọi vốn đã sáng thì bật lên trước.
      float glow = dot(tone, vec3(.3, .59, .11)), reach = open * 1.5 - .16;
      float lit = smoothstep(near * .92 - .1, near * .92 + .3, reach + glow * .18);
      vec3 dark = tone * vec3(.25, .21, .27) + tone * smoothstep(.5, 1., glow) * .22;
      tone = mix(dark, tone, lit) + tone * vec3(1., .86, .6) * lit * (1. - lit) * 1.3;
    }
  }
  if (mode == ${LAMPS}) {
    // Đèn sáng dần dọc lối đi, từ chỗ khách đứng tới cổng hoa, trời sẫm lại theo.
    vec3 dim = textureGrad(before, here, dx, dy).rgb;
    // Nền trời lấy từ bản ảnh thu nhỏ và rắc nhiễu rất nhẹ, để không lộ các ô vuông do nén ảnh.
    float sky = 1. - smoothstep(.004, .03, textureLod(depth, at, 4.).r);
    tone = mix(tone, textureLod(photo, here, 5.).rgb, sky);
    dim = mix(dim, textureLod(before, here, 5.).rgb, sky);
    float reach = open * 1.9 - .3, lit = smoothstep(1. - near - .25, 1. - near + .25, reach);
    float lamp = max(0., dot(tone - dim, vec3(.5, .4, .1)));
    vec3 dusk = tone * mix(vec3(1.), vec3(.82, .75, .9), smoothstep(.34, .82, here.y) * open);
    float flicker = .9 + .1 * sin(time * 1.7 + here.x * 40.) * sin(time * 2.3 + here.y * 31.);
    tone = mix(dim, dusk + vec3(1., .72, .4) * min(lamp * 1.5, .7) * flicker, lit) + (hash(gl_FragCoord.xy) - .5) / 170.;
  }
  color = vec4(min(tone, 1.) * alpha, alpha);
}`

  const spaces = new Set()
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
  let frame = 0, last = 0, lastY = 0, moving = 0, clock = 0

  // ---------- Dựng ----------
  function texture(gl, unit, image) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  }
  function program(gl) {
    const made = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(made, shader)
    }
    gl.linkProgram(made)
    return made
  }
  /* Chờ card đồ họa dịch xong ở luồng riêng rồi mới hỏi kết quả, để trang không khựng. */
  async function linked(gl, made) {
    const side = gl.getExtension('KHR_parallel_shader_compile')
    if (side) for (let i = 0; i < 120 && !gl.getProgramParameter(made, side.COMPLETION_STATUS_KHR); i++) await new Promise(resolve => setTimeout(resolve, 16))
    return gl.getProgramParameter(made, gl.LINK_STATUS)
  }
  const load = url => { const image = new Image(); image.src = url; return image.decode().then(() => image) }

  /*
   * Phần của tấm ảnh nằm trong khung, theo tọa độ 0..1 của ảnh: giống object-fit: cover và object-position của CSS.
   * margin là phần chừa quanh mép để góc nhìn dời đi mà không chạm mép ảnh.
   */
  function crop(space) {
    const { image, host, margin } = space
    let left = 0, top = 0
    for (let node = image; node && node !== host; node = node.offsetParent) { left += node.offsetLeft; top += node.offsetTop }
    const width = image.offsetWidth, height = image.offsetHeight, ratio = space.ratio
    const [px, py] = getComputedStyle(image).objectPosition.split(' ').map(value => parseFloat(value) / 100)
    const full = width / height > ratio ? [width, width / ratio] : [height * ratio, height]
    const x = left + (width - full[0]) * (Number.isFinite(px) ? px : .5), y = top + (height - full[1]) * (Number.isFinite(py) ? py : .5)
    let box = [-x / full[0], -y / full[1], host.clientWidth / full[0], host.clientHeight / full[1]]
    const shrink = Math.min(1, (1 - 2 * margin) / Math.max(box[2], box[3]))
    box = [box[0] + box[2] * (1 - shrink) / 2, box[1] + box[3] * (1 - shrink) / 2, box[2] * shrink, box[3] * shrink]
    for (const i of [0, 1]) box[i] = Math.min(1 - margin - box[i + 2], Math.max(margin, box[i]))
    return box
  }
  function fit(space) {
    const { gl, canvas, host, uniforms } = space
    const width = host.clientWidth, height = host.clientHeight
    if (!gl || !width || !height) return
    const box = crop(space)
    // Vẽ nét hơn tấm ảnh gốc thì chỉ tốn sức máy.
    const scale = Math.min(window.devicePixelRatio || 1, space.sharp, Math.max(1, space.size * 1.15 * box[2] / width))
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform4f(uniforms.crop, ...box)
    gl.uniform1f(uniforms.shape, height / width)
    gl.uniform2f(uniforms.core, box[0] + box[2] * space.core[0], box[1] + box[3] * space.core[1])
    space.box = box
    const { top } = host.getBoundingClientRect()
    space.middle = top + scrollY + height / 2
    draw(space, !space.placed)
    space.placed = true
  }

  /*
   * image: tấm ảnh thật đang nằm trong trang. host: khung chứa nó, canvas phủ kín khung này.
   * Trả về { ready, open }. ready là false khi máy không dựng được, lúc đó nơi gọi tự cho ảnh hiện theo cách thường.
   */
  function mount(image, host, { mode = MIST, before = null, sway = [.03, .022], rest = 0, glide = .16, arrive = .3, focus = .45, core = [.5, .5], margin = .035, sharp = 2.5 } = {}) {
    const space = { image, host, mode, sway, rest, glide, arrive, focus, core, margin, sharp, progress: 0, from: 0, long: 0, wait: 0, clock: 0, seen: false, x: 0, y: 0, dolly: 0, late: 0, counted: 0, dead: false }
    const api = { ready: Promise.resolve(false), open: () => {} }
    if (calm.matches || navigator.connection?.saveData) return api
    async function build() {
      for (const picture of [image, before]) if (picture) picture.loading = 'eager'
      await image.decode()
      const map = MAPS[(image.currentSrc || image.src).split('/').pop().split('?')[0]]
      if (!map) return false
      const canvas = document.createElement('canvas')
      const [depth, dim] = await Promise.all([load(map), before?.decode().then(() => before)])
      const photo = await createImageBitmap(image, image.naturalWidth > 2048 ? { resizeWidth: 2048, resizeQuality: 'high' } : undefined)
      const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true })
      if (!gl) return false
      const made = program(gl)
      if (!await linked(gl, made)) return false
      gl.useProgram(made)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
      const corner = gl.getAttribLocation(made, 'corner')
      gl.enableVertexAttribArray(corner)
      gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
      const uniforms = Object.fromEntries(['photo', 'depth', 'before', 'crop', 'look', 'core', 'dolly', 'focus', 'open', 'time', 'shape', 'mode'].map(name => [name, gl.getUniformLocation(made, name)]))
      texture(gl, 0, photo)
      texture(gl, 1, depth)
      texture(gl, 2, dim ?? depth)
      photo.close()
      for (const [unit, name] of ['photo', 'depth', 'before'].entries()) gl.uniform1i(uniforms[name], unit)
      gl.uniform1i(uniforms.mode, mode)
      gl.uniform1f(uniforms.focus, focus)
      canvas.className = 'space-canvas'
      canvas.setAttribute('aria-hidden', 'true')
      canvas.addEventListener('webglcontextlost', () => {
        space.gl = null
        image.style.opacity = ''
        spaces.delete(space)
        canvas.remove()
      })
      Object.assign(space, { canvas, gl, uniforms, size: image.naturalWidth, ratio: image.naturalWidth / image.naturalHeight })
      // Khách tới trước khi dựng xong thì ảnh đã hiện theo cách thường: không gian chỉ nhẹ nhàng thay vào, không diễn lại màn mở.
      if (space.dead) space.progress = 1
      image.after(canvas)
      fit(space)
      // Trong lúc còn sương, tấm ảnh thật bên dưới được giấu đi để không lộ một viền tối quanh mép khung bo tròn.
      if (mode === MIST && !space.dead) image.style.opacity = 0
      if (space.dead) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1200, easing: 'ease-in-out' })
      new ResizeObserver(() => fit(space)).observe(host)
      new IntersectionObserver(([entry]) => {
        space.seen = entry.isIntersecting
        if (space.seen) space.middle = entry.boundingClientRect.top + scrollY + entry.boundingClientRect.height / 2
        wake()
      }, { rootMargin: '12% 0px' }).observe(host)
      spaces.add(space)
      return true
    }
    api.ready = build().catch(() => false)
    /* Mở ảnh ra. Trả về false khi không gian chưa dựng xong. */
    api.open = (long, wait = 0) => {
      if (!space.gl) {
        space.dead = true
        return false
      }
      Object.assign(space, { long, wait, began: performance.now() })
      wake()
      return true
    }
    return api
  }

  // ---------- Chạy ----------
  const glideOut = t => 1 - (1 - t) ** 3
  function draw(space, force) {
    const { gl, uniforms, progress } = space
    if (!gl) return
    const span = innerHeight, offset = Math.max(-1.1, Math.min(1.1, (space.middle - scrollY - span / 2) / span))
    const drift = space.clock * .5
    // Tọa độ ảnh không vuông, nên biên độ dọc nhân theo tỉ lệ ảnh.
    const x = (Math.sin(drift) * .75 - pointer.x * .9) * space.sway[0] * space.box[2]
    const y = (offset * 1.35 + Math.sin(drift * .73 + 1) * .3 - pointer.y * .5) * space.sway[1] * space.box[3]
    // arrive là quãng ống kính đi lúc ảnh mở ra (âm là tiến vào, dương là lùi lại), glide là quãng tiến thêm theo tay cuộn.
    const dolly = Math.max(0, space.rest + space.arrive * (1 - glideOut(progress)) + space.glide * (.5 - offset * .5))
    if (force) Object.assign(space, { x, y, dolly })
    gl.uniform2f(uniforms.look, space.x, space.y)
    gl.uniform1f(uniforms.dolly, space.dolly)
    gl.uniform1f(uniforms.open, progress)
    gl.uniform1f(uniforms.time, space.clock)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return [x, y, dolly]
  }
  function tick(now) {
    frame = requestAnimationFrame(tick)
    const y = scrollY
    if (y !== lastY) moving = now
    lastY = y
    const opening = Array.from(spaces).some(space => space.seen && space.long && space.progress < 1)
    // Đang cuộn hay đang mở ảnh thì vẽ từng khung hình, còn lại ba mươi hình mỗi giây là đủ mượt.
    if (!opening && now - moving > 260 && now - last < 1000 / 30 - 4) return
    const gap = now - last, dt = Math.min(.05, gap / 1000)
    last = now
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3)
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3)
    clock += dt
    let live = 0
    for (const space of spaces) {
      if (!space.seen || !space.gl) continue
      live += 1
      space.clock = clock
      if (space.long && space.progress < 1) {
        space.progress = Math.max(space.progress, Math.min(1, (now - space.began - space.wait) / space.long))
        if (space.progress === 1) space.image.style.opacity = ''
      }
      const goal = draw(space), ease = Math.min(1, dt * 9)
      space.x += (goal[0] - space.x) * ease
      space.y += (goal[1] - space.y) * ease
      space.dolly += (goal[2] - space.dolly) * ease
      pace(space, gap)
    }
    if (!live) cancelAnimationFrame(frame)
  }
  /* Máy không theo kịp thì vẽ thưa điểm ảnh hơn, vẫn chậm thì đứng lại ở khung hình đang có. */
  function pace(space, gap) {
    if (gap > 400) return
    space.counted += 1
    if (gap > 52) space.late += 1
    if (space.counted < 70) return
    if (space.late > 28) {
      if (space.sharp <= 1) {
        space.progress = 1
        space.image.style.opacity = ''
        draw(space)
        spaces.delete(space)
      } else {
        space.sharp = Math.max(1, space.sharp * .66)
        fit(space)
      }
    }
    space.counted = space.late = 0
  }
  function wake() {
    cancelAnimationFrame(frame)
    if (document.hidden || !Array.from(spaces).some(space => space.seen)) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  document.addEventListener('visibilitychange', wake)
  addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return
    pointer.tx = event.clientX / innerWidth * 2 - 1
    pointer.ty = event.clientY / innerHeight * 2 - 1
  }, { passive: true })

  return Object.freeze({ mount, MIST, LIGHTS, LAMPS })
})()
