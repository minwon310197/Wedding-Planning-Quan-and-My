/*
 * Ảnh có chiều sâu: sảnh tiệc và ảnh bìa các chương album thành những không gian ba chiều.
 * Hai chiếc nhẫn (js/rings.js), khung cảnh sau thiệp (js/landscape.js) và lời cảm ơn (js/closing.js) dùng chung cách dò chiều sâu ở đây (kit).
 * - Mỗi ảnh có một bản đồ sâu đi kèm (đuôi -sau.webp, dựng bằng art/space/build.py). WebGL2 dò từng điểm từ lớp gần tới lớp xa,
 *   nên vật ở trước che đúng vật ở sau khi góc nhìn dời đi. Chủ thiệp đổi ảnh khác thì ảnh đó không có bản đồ và đứng yên như thường.
 * - Góc nhìn dời theo vị trí của ảnh trên màn hình, theo con trỏ chuột, và tự trôi rất chậm. Khách cuộn tới đâu, ống kính tiến vào tới đó.
 * - Ảnh luôn hiện đúng màu của nó. Lúc đầu canvas trùng khít với tấm ảnh phẳng, tới khi khung đã vào chỗ (js/effects.js gọi open)
 *   chiều sâu mới lớn dần lên, nên không có chỗ nào giật.
 * - Canvas nằm chồng lên đúng tấm ảnh. Không có WebGL2, máy quá chậm, mất ngữ cảnh đồ họa hay ?calm=1 thì khách thấy tấm ảnh gốc.
 */
'use strict';
window.SpaceCanvas = (() => {
  const calm = window.MotionChoice
  const PHOTOS = './assets/photos/thiep-cuoi/'
  const MAPS = {
    'sanh-topaz-pavillon.webp': PHOTOS + 'sanh-topaz-pavillon-sau.webp',
    'sanh-topaz-pavillon-800.webp': PHOTOS + 'sanh-topaz-pavillon-sau.webp',
    'pavillon-30.jpg': PHOTOS + 'pavillon-30-sau.webp',
    ...Object.fromEntries(['quen-01', 'hon-01', 'eng-01', 'pre-25'].map(name => [name + '.webp', PHOTOS + 'bo-anh/' + name + '-sau.webp']))
  }

  const VERTEX = `#version 300 es
in vec2 corner;
out vec2 spot;
void main() {
  spot = vec2(corner.x * .5 + .5, .5 - corner.y * .5);
  gl_Position = vec4(corner, 0., 1.);
}`
  /*
   * Đi từ lớp gần nhất ra xa, dừng ở lớp đầu tiên chạm mặt ảnh, rồi chia đôi bước cuối bốn lần cho mịn.
   * Lớp xa nhất đứng yên khi ống kính tiến vào, còn khi góc nhìn dời ngang thì lớp ở mức focus đứng yên.
   * Trả về điểm ảnh gốc (xy) và độ gần của nó (z).
   */
  const MARCH = `
/* seek: tia nhìn chạm mặt ảnh ở lớp nào. land: điểm ảnh gốc và độ gần của lớp ấy. march làm cả hai. */
float seek(sampler2D depth, vec2 at, vec2 core, vec2 look, float dolly, float focus, float steps) {
  // Mỗi bước đi chừng một điểm rưỡi của bản đồ sâu: quãng dò ngắn thì cần ít bước, dò dày hơn cũng ra đúng chỗ ấy.
  vec2 near1 = (at - core) * dolly, way = near1 + look, here = at - near1 - look * (1. - focus);
  float count = clamp(ceil(length(way * vec2(textureSize(depth, 0))) / 1.5), min(4., steps), steps);
  vec2 stride = way / count;
  float layer = 1., gap = 1. / count, found = textureLod(depth, here, 0.).r;
  for (float i = 0.; i < count; i++) {
    if (found >= layer) break;
    // Mặt ảnh còn ở xa phía dưới thì bước dài hơn, nhưng không quá nửa quãng còn lại để không vượt qua vật mảnh.
    float hop = max(1., floor((layer - found) * count * .5));
    layer -= gap * hop;
    here += stride * hop;
    found = textureLod(depth, here, 0.).r;
  }
  for (int i = 0; i < 7; i++) {
    stride *= .5;
    gap *= .5;
    float side = found >= layer ? 1. : -1.;
    here -= stride * side;
    layer += gap * side;
    found = textureLod(depth, here, 0.).r;
  }
  return layer;
}
vec3 land(sampler2D depth, vec2 at, vec2 core, vec2 look, float dolly, float focus, float layer) {
  vec2 near1 = (at - core) * dolly, here = at - near1 - look * (1. - focus) + (near1 + look) * (1. - layer);
  return vec3(here, textureLod(depth, here, 0.).r);
}
vec3 march(sampler2D depth, vec2 at, vec2 core, vec2 look, float dolly, float focus, float steps) {
  return land(depth, at, core, look, dolly, focus, seek(depth, at, core, look, dolly, focus, steps));
}`
  const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D photo, depth;
uniform vec4 crop;
uniform vec2 look, core;
uniform float dolly, focus;
in vec2 spot;
out vec4 color;
${MARCH}
void main() {
  vec2 at = crop.xy + spot * crop.zw, here = march(depth, at, core, look, dolly, focus, 22.).xy;
  // Mức nét tính theo khung hình, không theo chỗ gấp khúc của bản đồ sâu, nên viền vật không bị nhòe.
  color = vec4(textureGrad(photo, here, dFdx(at), dFdy(at)).rgb, 1.);
}`

  const spaces = new Set()
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
  let frame = 0, last = 0, lastY = 0, moving = 0, clock = 0
  // Phòng ảnh (js/love-story.js) đang phủ kín trang: các không gian nằm trên trang nghỉ, chỉ vẽ không gian trong phòng.
  let covered = false
  const shown = space => space.seen && !space.asleep && (!covered || space.scroller)

  // ---------- Nhịp chung ----------
  /*
   * Mọi cảnh hỏi due() trước khi vẽ, để không cảnh nào làm trang mất nhịp.
   * - beat là khoảng cách giữa hai khung hình của màn hình. most: trên màn hình nhanh (100 Hz trở lên), cứ chừng ấy khung hình vẽ một lần thì vẫn còn khoảng 50 tới 70 hình mỗi giây.
   * - Đang cuộn hay đang diễn (busy): card đồ họa khỏe thì vẽ từng khung hình; cảnh nào nặng với card ấy thì vẽ theo most, và hai cảnh khác lane thay phiên nhau.
   * - Đứng yên: máy tính vẽ theo most, điện thoại và máy yếu vẽ ba mươi hình mỗi giây.
   * - tired là mức hụt nhịp của cả trang: từ 1 thì cảnh đứng yên về ba mươi hình mỗi giây, từ 2 thì lúc cuộn cũng vậy.
   *   Trang chạy êm trở lại một lúc thì bớt đi một mức; lần sau hụt nữa thì phải êm lâu gấp đôi mới bớt, để nhịp vẽ không đổi qua đổi lại.
   */
  const steady = window.matchMedia('(hover: hover) and (pointer: fine)'), gaps = []
  let beat = 1000 / 60, tick0 = 0, count = 0, tired = 0, calmFor = 0, trust = 3
  function listen(now) {
    const gap = now - tick0
    if (!gap) return
    tick0 = now
    count += 1
    if (gap < 0 || gap > 400) return
    gaps.push(gap)
    if (gaps.length < 90) return
    const shortest = gaps.slice().sort((a, b) => a - b)[9]
    // Máy đang đuối thì không có khung hình nào ngắn, nên chỉ nới dần chứ không tin ngay là màn hình chậm đi.
    beat = Math.max(4, Math.min(shortest, beat * 1.15))
    const missed = gaps.filter(value => value > beat * 1.6).length
    calmFor = missed < 8 ? calmFor + 1 : 0
    if (missed > 32) tired = Math.min(2, tired + 1)
    else if (tired && calmFor >= trust) {
      tired -= 1
      calmFor = 0
      trust *= 2
    }
    gaps.length = 0
  }
  function due(now, last, busy, lane = 0, gauge = null) {
    listen(now)
    const most = Math.max(1, Math.floor(20.8 / beat))
    if (busy ? tired > 1 : tired || !steady.matches || most === 1 && !(gauge?.ms <= beat * .25)) return now - last >= 1000 / 30 - 4
    return (count + lane) % (!busy || tired || gauge?.heavy ? most : 1) === 0
  }
  /*
   * Đồng hồ của một canvas: cứ mười hai lần vẽ thì hỏi card đồ họa một lần xem lần vẽ ấy tốn bao nhiêu mili giây. Kết quả về sau vài khung hình nên không phải chờ.
   * Trình duyệt không cho đo (Safari, Firefox) thì ms là NaN, lúc đó chỉ dựa vào tired.
   */
  function meter(gl) {
    const side = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    let query = null, open = false, turn = 0
    const gauge = {
      ms: NaN, heavy: false,
      begin() {
        if (!side || query || turn++ % 12) return
        query = gl.createQuery()
        if (!query) return
        gl.beginQuery(side.TIME_ELAPSED_EXT, query)
        open = true
      },
      end() {
        if (open) {
          gl.endQuery(side.TIME_ELAPSED_EXT)
          open = false
          return
        }
        if (!query || !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return
        if (!gl.getParameter(side.GPU_DISJOINT_EXT)) {
          const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6
          gauge.ms = gauge.ms >= 0 ? gauge.ms + (ms - gauge.ms) * .3 : ms
          gauge.heavy = gauge.ms > beat * (gauge.heavy ? .13 : .2)
        }
        gl.deleteQuery(query)
        query = null
      }
    }
    return gauge
  }

  // ---------- Dựng ----------
  /*
   * grey: bản đồ xám chỉ dùng một kênh, nên chỉ giữ một kênh trong card đồ họa thay vì bốn.
   * flat: ảnh chỉ được đọc ở cỡ gốc, không cần các bản thu nhỏ. Cả hai không đổi điểm ảnh nào trên màn hình.
   */
  function texture(gl, unit, image, { grey = false, flat = false } = {}) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    const made = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, made)
    gl.texImage2D(gl.TEXTURE_2D, 0, grey ? gl.R8 : gl.RGBA, grey ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    if (flat) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      return made
    }
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    return made
  }
  function program(gl, vertex, fragment) {
    const made = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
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
  const nextFrame = () => new Promise(requestAnimationFrame)
  /* Tệp ảnh còn nén (mỗi tệp vài trăm KB): giữ ba mươi tệp dùng gần nhất, để nạp lần sau không phải hỏi mạng. */
  const files = new Map()
  function file(url) {
    const kept = files.get(url) ?? fetch(url).then(answer => answer.ok ? answer.blob() : Promise.reject(new Error(url))).catch(error => { files.delete(url); throw error })
    files.delete(url)
    files.set(url, kept)
    if (files.size > 30) files.delete(files.keys().next().value)
    return kept
  }
  /* js/image-worker.js giải mã và thu nhỏ ảnh ở luồng riêng. Trả về undefined khi trình duyệt không làm được cách này. */
  const asked = new Map()
  let helper
  function askHelper(blob, most) {
    if (helper === undefined) {
      try {
        helper = new Worker('./js/image-worker.js')
        helper.onmessage = ({ data: { id, bitmap } }) => {
          asked.get(id)?.(bitmap)
          asked.delete(id)
        }
        // Không chạy được thì trả lời hết những lượt đang chờ và từ đây làm ở luồng chính.
        helper.onerror = helper.onmessageerror = () => {
          helper = null
          for (const answer of asked.values()) answer()
          asked.clear()
        }
      } catch { helper = null }
    }
    if (!helper) return undefined
    return new Promise(resolve => {
      const id = asked.size ? Math.max(...asked.keys()) + 1 : 1
      asked.set(id, resolve)
      helper.postMessage({ id, blob, most })
    })
  }
  /* Ảnh đã giải mã, sẵn sàng nạp vào card đồ họa. Nạp thẳng thẻ ảnh thì trình duyệt giải mã lại ngay giữa lúc khách đang cuộn. most: bề ngang lớn nhất cần dùng. */
  async function sheet(url, most = Infinity) {
    try {
      const blob = await file(url), made = await askHelper(blob, most)
      if (made) return made
      const full = await createImageBitmap(blob)
      if (full.width <= most) return full
      const small = await createImageBitmap(full, { resizeWidth: most, resizeQuality: 'high' })
      full.close()
      return small
    } catch { return load(url) }
  }
  /*
   * Khách đã xem cảnh ở node rồi đi xa hơn hai màn hình thì gọi drop() để trả ảnh lại cho máy; khung hình cuối vẫn nằm nguyên trên canvas.
   * Khách quay lại còn cách hai màn hình thì gọi fill(valid) để nạp lại, xong trước khi cảnh vào tầm mắt. valid() là false khi khách lại đi mất.
   * fill trả về false thì thử lại sau. Cảnh chưa tới lần nào thì để yên, trừ khi waiting: lúc đó fill cũng lo luôn lần nạp đầu tiên.
   */
  function doze(node, { drop, fill, root = null, waiting = false }) {
    let away = waiting ? true : null, turn = 0
    const watch = new IntersectionObserver(async entries => {
      const far = !entries[entries.length - 1].isIntersecting
      if (far === away || away === null && far) return
      const settled = away === null
      away = far
      const ticket = ++turn, valid = () => ticket === turn
      if (far) return drop()
      if (settled) return
      for (let i = 0; i < 4 && valid(); i++) {
        if (await fill(valid).catch(() => false)) return
        await new Promise(resolve => setTimeout(resolve, 1200))
      }
    }, { root, rootMargin: '200% 0px' })
    watch.observe(node)
    return () => { turn += 1; watch.disconnect() }
  }

  /*
   * Phần của tấm ảnh nằm trong khung, theo tọa độ 0..1 của ảnh: giống object-fit: cover và object-position của CSS.
   * margin là phần chừa quanh mép để góc nhìn dời đi mà không chạm mép ảnh. Trả về hai khung: khung trùng khít với ảnh phẳng, rồi khung đã chừa mép.
   */
  function crop(space) {
    const { image, host, margin } = space
    let left = 0, top = 0
    for (let node = image; node && node !== host; node = node.offsetParent) { left += node.offsetLeft; top += node.offsetTop }
    const width = image.offsetWidth, height = image.offsetHeight, ratio = space.ratio
    const [px, py] = getComputedStyle(image).objectPosition.split(' ').map(value => parseFloat(value) / 100)
    const full = width / height > ratio ? [width, width / ratio] : [height * ratio, height]
    const x = left + (width - full[0]) * (Number.isFinite(px) ? px : .5), y = top + (height - full[1]) * (Number.isFinite(py) ? py : .5)
    const flat = [-x / full[0], -y / full[1], host.clientWidth / full[0], host.clientHeight / full[1]]
    const shrink = Math.min(1, (1 - 2 * margin) / Math.max(flat[2], flat[3]))
    const box = [flat[0] + flat[2] * (1 - shrink) / 2, flat[1] + flat[3] * (1 - shrink) / 2, flat[2] * shrink, flat[3] * shrink]
    for (const i of [0, 1]) box[i] = Math.min(1 - margin - box[i + 2], Math.max(margin, box[i]))
    return [flat, box]
  }
  function fit(space) {
    const { gl, canvas, host } = space
    const width = host.clientWidth, height = host.clientHeight
    if (!gl || !width || !height) return
    // Đang ngủ mà đổi cỡ thì mất khung hình cuối: đợi thức dậy hãy đổi.
    if (space.asleep) return void (space.stale = true)
    const [flat, box] = crop(space)
    // Vẽ nét hơn tấm ảnh gốc thì chỉ tốn sức máy. Khung nhỏ trên màn hình thường được vẽ dày hơn một chút để không mềm hơn ảnh phẳng.
    const scale = Math.min(Math.max(window.devicePixelRatio || 1, width < 480 ? 1.6 : 1), space.sharp, Math.max(1, space.size * 1.15 * box[2] / width))
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    gl.viewport(0, 0, canvas.width, canvas.height)
    Object.assign(space, { flat, box })
    const { top } = host.getBoundingClientRect()
    space.middle = top + space.scrolled() + height / 2
    draw(space, !space.placed)
    space.placed = true
  }

  /*
   * image: tấm ảnh thật đang nằm trong trang. host: khung chứa nó, canvas phủ kín khung này.
   * open() là lúc chiều sâu lớn dần.
   * Trả về { ready, open }. ready là false khi máy không dựng được, lúc đó nơi gọi tự cho ảnh hiện theo cách thường.
   */
  function mount(image, host, { sway = [.03, .022], rest = 0, glide = .16, focus = .45, core = [.5, .5], margin = .035, sharp = 2.5, roam = null, scroller = null } = {}) {
    const space = { image, host, sway, rest, glide, roam, focus, core, margin, sharp, progress: 0, from: 0, long: 0, wait: 0, clock: 0, seen: false, x: 0, y: 0, dolly: 0, late: 0, counted: 0, dead: false,
      scroller, scrolled: () => scroller ? scroller.scrollTop : scrollY }
    const api = { ready: Promise.resolve(false), open: () => {}, close: () => {} }
    if (calm.matches || navigator.connection?.saveData) return api
    async function build() {
      image.loading = 'eager'
      await image.decode()
      const map = MAPS[(image.currentSrc || image.src).split('/').pop().split('?')[0]]
      if (!map || space.gone) return false
      const canvas = document.createElement('canvas')
      const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true })
      if (!gl) return false
      const url = image.currentSrc || image.src
      const made = program(gl, VERTEX, FRAGMENT)
      const [ok, photo, depth] = await Promise.all([
        linked(gl, made).catch(() => false), sheet(url, 2048).catch(() => null), sheet(map).catch(() => null)
      ])
      if (!ok || !photo || !depth || space.gone || gl.isContextLost()) {
        photo?.close?.()
        depth?.close?.()
        gl.getExtension('WEBGL_lose_context')?.loseContext()
        return false
      }
      gl.useProgram(made)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
      const corner = gl.getAttribLocation(made, 'corner')
      gl.enableVertexAttribArray(corner)
      gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
      const uniforms = Object.fromEntries(['photo', 'depth', 'crop', 'look', 'core', 'dolly', 'focus'].map(name => [name, gl.getUniformLocation(made, name)]))
      const lay = (photo, depth) => {
        space.sheets = [texture(gl, 0, photo), texture(gl, 1, depth, { grey: true, flat: true })]
        for (const bitmap of [photo, depth]) bitmap.close?.()
      }
      lay(photo, depth)
      for (const [unit, name] of ['photo', 'depth'].entries()) gl.uniform1i(uniforms[name], unit)
      gl.uniform1f(uniforms.focus, focus)
      canvas.className = 'space-canvas'
      canvas.setAttribute('aria-hidden', 'true')
      canvas.addEventListener('webglcontextlost', () => {
        space.gl = null
        spaces.delete(space)
        canvas.remove()
      })
      Object.assign(space, { canvas, gl, uniforms, gauge: meter(gl), size: image.naturalWidth, ratio: image.naturalWidth / image.naturalHeight })
      // Khách tới trước khi dựng xong thì chiều sâu bắt đầu lớn dần từ lúc này.
      if (space.dead) Object.assign(space, { long: 4200, began: performance.now() })
      image.after(canvas)
      fit(space)
      if (space.dead) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, easing: 'ease-in-out' })
      const size = new ResizeObserver(() => fit(space)), sight = new IntersectionObserver(([entry]) => {
        space.seen = entry.isIntersecting
        if (space.seen) space.middle = entry.boundingClientRect.top + space.scrolled() + entry.boundingClientRect.height / 2
        wake()
      }, { rootMargin: '12% 0px' })
      size.observe(host)
      sight.observe(host)
      spaces.add(space)
      const rouse = doze(host, {
        root: scroller,
        drop() {
          space.asleep = true
          for (const made of space.sheets.splice(0)) space.gl?.deleteTexture(made)
        },
        async fill(valid) {
          const bitmaps = await Promise.all([sheet(url, 2048), sheet(map)])
          if (!valid() || !space.gl) {
            for (const bitmap of bitmaps) bitmap.close?.()
            return true
          }
          lay(...bitmaps)
          space.asleep = false
          if (space.stale) fit(space)
          space.stale = false
          wake()
          return true
        }
      })
      space.free = () => {
        rouse()
        size.disconnect()
        sight.disconnect()
        spaces.delete(space)
        gl.getExtension('WEBGL_lose_context')?.loseContext()
      }
      if (space.gone) space.free()
      return true
    }
    api.ready = build().catch(() => false)
    /* Trả lại card đồ họa. Tấm ảnh phẳng nằm dưới hiện ra. */
    api.close = () => {
      space.gone = true
      space.free?.()
    }
    /* Bắt đầu. Trả về false khi không gian chưa dựng xong. */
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
  const swell = t => t * t * (3 - 2 * t)
  function draw(space, force) {
    const { gl, uniforms, progress } = space
    if (!gl) return
    const span = innerHeight, offset = Math.max(-1.1, Math.min(1.1, (space.middle - space.scrolled() - span / 2) / span))
    const drift = space.clock * .5
    // Chiều sâu và phần chừa quanh mép cùng lớn dần từ không tới đủ, nên khung hình đầu tiên trùng khít với tấm ảnh phẳng nằm dưới.
    const depth = swell(progress), box = space.flat.map((from, i) => from + (space.box[i] - from) * depth)
    gl.uniform4f(uniforms.crop, ...box)
    gl.uniform2f(uniforms.core, box[0] + box[2] * space.core[0], box[1] + box[3] * space.core[1])
    // Tọa độ ảnh không vuông, nên biên độ dọc nhân theo tỉ lệ ảnh.
    // roam: ống kính tự lướt không nghỉ, [sang ngang, lên xuống, tiến vào]; ba nhịp lệch nhau nên đường đi không lặp lại đều đặn.
    const [side, lift, push] = space.roam ?? [0, 0, 0], turn = space.clock
    const x = Math.sin(turn * .46) * side * box[2] * depth + (Math.sin(drift) * .75 - pointer.x * .9) * space.sway[0] * box[2] * depth
    const y = Math.sin(turn * .33 + .8) * lift * box[3] * depth + (offset * 1.35 + Math.sin(drift * .73 + 1) * .3 - pointer.y * .5) * space.sway[1] * box[3] * depth
    // glide là quãng ống kính tiến thêm theo tay cuộn.
    const dolly = Math.max(0, space.rest + space.glide * (.5 - offset * .5) + push * (.5 - .5 * Math.cos(turn * .38))) * depth
    if (force) Object.assign(space, { x, y, dolly })
    gl.uniform2f(uniforms.look, space.x, space.y)
    gl.uniform1f(uniforms.dolly, space.dolly)
    space.gauge.begin()
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    space.gauge.end()
    return [x, y, dolly]
  }
  function tick(now) {
    frame = requestAnimationFrame(tick)
    let y = scrollY, busy = false, heavy = null
    for (const space of spaces) {
      if (!shown(space)) continue
      if (space.scroller) y += space.scrolled()
      if (space.roam || space.long && space.progress < 1) busy = true
      if (!heavy && space.gauge.heavy) heavy = space.gauge
    }
    if (y !== lastY) moving = now
    lastY = y
    if (!due(now, last, busy || now - moving <= 260, 1, heavy)) return
    const gap = now - last, dt = Math.min(.05, gap / 1000)
    last = now
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3)
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3)
    clock += dt
    let live = 0
    for (const space of spaces) {
      if (!shown(space) || !space.gl) continue
      live += 1
      space.clock = clock
      if (space.long && space.progress < 1) {
        space.progress = Math.max(space.progress, Math.min(1, (now - space.began - space.wait) / space.long))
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
    if (document.hidden || !Array.from(spaces).some(shown)) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  document.addEventListener('visibilitychange', wake)
  addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return
    pointer.tx = event.clientX / innerWidth * 2 - 1
    pointer.ty = event.clientY / innerHeight * 2 - 1
  }, { passive: true })

  function cover(value) {
    covered = value
    wake()
  }

  return Object.freeze({ mount, cover, kit: { VERTEX, MARCH, program, linked, texture, load, file, sheet, doze, nextFrame, due, meter, crop, pointer } })
})()
