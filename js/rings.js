/*
 * Cô dâu & Chú rể: từ một tấm ảnh lớn thành hai chiếc nhẫn lồng vào nhau.
 * - Lúc đầu khách thấy trọn tấm ảnh hai bạn ngồi cạnh nhau. Ống kính tiến dần vào, khung ảnh mềm ra, thắt lại ở giữa rồi thành hai vòng tròn;
 *   viền ảnh dày lên thành vàng, và hai nét vàng còn thiếu tự vẽ tiếp qua lòng nhau cho đủ hai chiếc nhẫn.
 * - Từ đầu tới cuối chỉ là một tấm ảnh, một ống kính, nên không có chỗ nào cắt cảnh, đổi màu hay nhảy hình.
 * - Ảnh có chiều sâu thật (bản đồ gần xa dựng bằng art/space/build.py): diễn xong thì góc nhìn vẫn dời nhẹ theo tay cuộn, con trỏ và tự trôi.
 * - Bố cục cuối trùng với hai khung .portrait-frame trong css/invitation.css. Máy không có WebGL2 hoặc ?calm=1 thì khách thấy hai khung ấy.
 */
'use strict';
window.RingsCanvas = (() => {
  const calm = window.MotionChoice
  /*
   * Mọi số đo tính theo bề rộng của khung chứa. Đổi ở đây thì đổi theo trong css/invitation.css (.portraits).
   * RADII: bán trục của nhẫn. BRIDE, GROOM: tâm nhẫn. TALL: chiều cao phần nhẫn. PAD: lề quanh khung cho bóng đổ.
   */
  const RADII = [.2688, .3279], BRIDE = [.2688, .4019], GROOM = [.7312, .3279], TALL = .7298, PAD = .09
  // Ống kính: tâm nhìn và bề rộng nhìn thấy, theo tỉ lệ của tấm ảnh. Lúc cuối hai gương mặt nằm giữa hai nhẫn.
  const WIDE = [.49, .47, .925], CLOSE = [.495, .484, .675]
  const RATIO = 1.446
  const LONG = 5600

  const FRAGMENT = march => `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D photo, depth;
uniform vec4 lens;
uniform vec2 look, sun;
uniform float dolly, morph, arcs, dot1, gleam, time;
in vec2 spot;
out vec4 color;
const vec2 AB = vec2(${RADII}), B = vec2(${BRIDE}), G = vec2(${GROOM});
const float TALL = ${TALL}, PAD = ${PAD};
${march}
float oval(vec2 p) { vec2 q = p / AB; float k = length(q); return k * (k - 1.) / max(length(q / AB), 1e-4); }
float box(vec2 p, vec2 half_, float round_) { vec2 q = abs(p) - half_ + round_; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - round_; }
float melt(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
/* Mép của cả tấm ảnh: từ khung chữ nhật bo góc, thắt dần ở giữa, tới hai vòng nhẫn. */
float outline(vec2 p, float d1, float d2) {
  return mix(box(p - vec2(.5, TALL * .5), vec2(.5, .5 / ${RATIO}), mix(.022, .2, morph)), melt(d1, d2, mix(.3, .004, morph)), morph);
}
/* Vàng sâm panh: thân nhẫn tròn, phản chiếu một ô cửa sáng và một vệt nắng đi vòng theo góc nhìn. side từ -1 (mép trong) tới 1 (mép ngoài). */
vec3 gold(vec2 out_, float side) {
  vec3 n = vec3(out_ * side, sqrt(max(0., 1. - side * side)));
  float sky = dot(n, normalize(vec3(-.45, -.68, .58))), pane = exp(-pow((n.x * .9 + n.y * 1.1 + .62 + sun.x * .5) / .34, 2.));
  float round_ = atan(out_.y, out_.x), streak = pow(.5 + .5 * cos(round_ * 2. + 1.1 + sun.x * 5. + time * .22), 14.);
  float light = clamp(.4 + .42 * sky + pane * .5 + streak * n.z * .55, 0., 1.25);
  vec3 dark = vec3(.56, .42, .24), mid = vec3(.87, .74, .52), high = vec3(1., .965, .87);
  return light < .55 ? mix(dark, mid, light / .55) : mix(mid, high, (light - .55) / .7);
}
void main() {
  vec2 p = vec2(spot.x * (1. + 2. * PAD), spot.y * (TALL + 2. * PAD)) - PAD;
  float d1 = oval(p - B), d2 = oval(p - G), d = outline(p, d1, d2), soft = fwidth(p.x) * .75;

  vec4 tone = vec4(0.);
  // Bóng đổ mềm phía dưới, để cả khối nổi trên khung cảnh.
  vec2 low = p - vec2(0., .026);
  float under = outline(low, oval(low - B), oval(low - G));
  tone.a = .34 * (1. - smoothstep(-.03, .062, under));
  tone.rgb = vec3(.13, .15, .25) * tone.a;

  float inside = 1. - smoothstep(-soft, soft, d);
  if (inside > 0.) {
    vec2 at = lens.xy + (p - vec2(.5, TALL * .5)) * lens.z * vec2(1., ${RATIO});
    vec3 seen = textureGrad(photo, march(depth, at, vec2(.495, .52), look, dolly, .5, 22.).xy, dFdx(at), dFdy(at)).rgb;
    // Mép nhẫn hắt một thoáng bóng vào ảnh.
    seen *= 1. - .3 * morph * exp(min(d, 0.) / .011);
    tone = mix(tone, vec4(seen, 1.), inside);
  }

  // Viền ngoài: lúc đầu chỉ là một nét chỉ, về cuối thành thân nhẫn.
  float body = mix(.0016, dot1, smoothstep(.25, .95, morph));
  vec2 slope = vec2(dFdx(d), dFdy(d)), out_ = slope / max(length(slope), 1e-6);
  float rim = 1. - smoothstep(body - soft, body + soft, abs(d));
  tone = mix(tone, vec4(gold(out_, clamp(d / body, -1., 1.)), 1.), rim);

  // Hai cung nằm trong lòng nhau. Mỗi cung vẽ từ chỗ giao này tới chỗ giao kia, một cung đi xuống, một cung đi lên.
  if (arcs > 0.) {
    float upper = step(p.y, (B.y + G.y) * .5);
    float s1 = clamp((p.y - .135) / .46, 0., 1.), s2 = 1. - s1;
    float a1 = (1. - smoothstep(body - soft, body + soft, abs(d1))) * step(d2, body) * (1. - smoothstep(arcs * 1.08 - .05, arcs * 1.08, s1));
    float a2 = (1. - smoothstep(body - soft, body + soft, abs(d2))) * step(d1, body) * (1. - smoothstep(arcs * 1.08 - .05, arcs * 1.08, s2));
    vec3 g1 = gold(normalize((p - B) / (AB * AB)), clamp(d1 / body, -1., 1.)), g2 = gold(normalize((p - G) / (AB * AB)), clamp(d2 / body, -1., 1.));
    // Phía trên nhẫn cô dâu đè lên nhẫn chú rể, phía dưới thì ngược lại: hai chiếc nhẫn thật sự lồng vào nhau.
    float full1 = (1. - smoothstep(body - soft, body + soft, abs(d1))) * max(a1, step(0., d2)), full2 = (1. - smoothstep(body - soft, body + soft, abs(d2))) * max(a2, step(0., d1));
    float shade1 = exp(-pow(max(0., abs(d1) - body) / (body * 1.3), 2.)) * step(d2, body * 2.), shade2 = exp(-pow(max(0., abs(d2) - body) / (body * 1.3), 2.)) * step(d1, body * 2.);
    vec3 base = tone.rgb;
    if (upper > .5) {
      tone = mix(tone, vec4(g2, 1.), full2);
      tone.rgb *= 1. - .3 * shade1 * full2 * arcs;
      tone = mix(tone, vec4(g1, 1.), full1);
    } else {
      tone = mix(tone, vec4(g1, 1.), full1);
      tone.rgb *= 1. - .3 * shade2 * full1 * arcs;
      tone = mix(tone, vec4(g2, 1.), full2);
    }
    tone.rgb = mix(base, tone.rgb, smoothstep(0., .1, arcs));
    // Đầu nét đang vẽ sáng lên như đầu bút.
    float pen = (1. - smoothstep(.0, .05, abs(s1 - arcs * 1.03))) * exp(-pow(d1 / .012, 2.)) * step(d2, 0.) + (1. - smoothstep(.0, .05, abs(s2 - arcs * 1.03))) * exp(-pow(d2 / .012, 2.)) * step(d1, 0.);
    tone.rgb += vec3(1., .9, .66) * pen * gleam;
  }
  color = tone;
}`

  const clamp = value => Math.max(0, Math.min(1, value))
  const ease = t => t * t * t * (t * (t * 6 - 15) + 10)
  const span = (now, from, to) => ease(clamp((now - from) / (to - from)))

  /* host: khung .portraits. Trả về { ready, open }: ready là false khi máy không dựng được, open() bắt đầu diễn. */
  function mount(host, photoUrl, mapUrl) {
    const kit = window.SpaceCanvas?.kit
    let gl, canvas, at, gauge, frame = 0, seen = false, began = false, elapsed = 0, last = 0, clock = 0, middle = 0, look = [0, 0], dead = false, asleep = false, stale = false, sheets = [], late = 0, counted = 0, sharp = 2
    async function build() {
      if (calm.matches || navigator.connection?.saveData || !kit) return false
      const bitmaps = await Promise.all([photoUrl, mapUrl].map(url => kit.sheet(url)))
      // Nếu khách đã thấy ảnh tĩnh, giữ nguyên hai nhẫn thay vì đổi ngược về ảnh rộng.
      if (dead) {
        for (const bitmap of bitmaps) bitmap.close?.()
        return false
      }
      canvas = document.createElement('canvas')
      canvas.className = 'rings-canvas'
      canvas.setAttribute('aria-hidden', 'true')
      gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true })
      if (!gl) return false
      gauge = kit.meter(gl)
      const made = kit.program(gl, kit.VERTEX, FRAGMENT(kit.MARCH))
      if (!await kit.linked(gl, made) || dead) {
        for (const bitmap of bitmaps) bitmap.close?.()
        gl.deleteProgram(made)
        return false
      }
      gl.useProgram(made)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
      const corner = gl.getAttribLocation(made, 'corner')
      gl.enableVertexAttribArray(corner)
      gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
      at = Object.fromEntries(['photo', 'depth', 'lens', 'look', 'sun', 'dolly', 'morph', 'arcs', 'dot1', 'gleam', 'time'].map(name => [name, gl.getUniformLocation(made, name)]))
      lay(bitmaps)
      gl.uniform1i(at.photo, 0)
      gl.uniform1i(at.depth, 1)
      canvas.addEventListener('webglcontextlost', () => {
        gl = null
        cancelAnimationFrame(frame)
        host.classList.remove('is-rings')
        canvas.remove()
      })
      host.append(canvas)
      new ResizeObserver(fit).observe(host)
      new IntersectionObserver(([entry]) => {
        seen = entry.isIntersecting
        wake()
      }, { rootMargin: '10% 0px' }).observe(canvas)
      document.addEventListener('visibilitychange', wake)
      fit()
      host.classList.add('is-rings')
      kit.doze(canvas, {
        drop() {
          asleep = true
          for (const made of sheets.splice(0)) gl?.deleteTexture(made)
        },
        async fill(valid) {
          const again = await Promise.all([photoUrl, mapUrl].map(url => kit.sheet(url)))
          if (!valid() || !gl) return true
          lay(again)
          asleep = false
          if (stale) fit()
          stale = false
          return true
        }
      })
      return true
    }
    function lay([photo, depth]) {
      sheets = [kit.texture(gl, 0, photo), kit.texture(gl, 1, depth, { grey: true, flat: true })]
      for (const bitmap of [photo, depth]) bitmap.close?.()
    }
    function fit() {
      const width = canvas.clientWidth, height = canvas.clientHeight
      if (!gl || !width || !height) return
      if (asleep) return void (stale = true)
      const scale = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), sharp)
      canvas.width = Math.round(width * scale)
      canvas.height = Math.round(height * scale)
      gl.viewport(0, 0, canvas.width, canvas.height)
      middle = canvas.getBoundingClientRect().top + scrollY + height / 2
      draw()
    }
    function draw() {
      if (!gl) return
      const t = elapsed / LONG
      const close = span(t, 0, .8), morph = span(t, .12, .74), arcs = span(t, .66, 1), depth = span(t, 0, .5)
      const lens = WIDE.map((from, i) => from + (CLOSE[i] - from) * close)
      const offset = Math.max(-1, Math.min(1, (middle - scrollY - innerHeight / 2) / innerHeight)), { pointer } = kit
      const goal = [Math.sin(clock * .47) * .008 - pointer.x * .012, Math.sin(clock * .36 + 1) * .005 + offset * .018 - pointer.y * .006]
      look = look.map((value, i) => value + (goal[i] * depth - value) * .09)
      gl.uniform4f(at.lens, ...lens, 0)
      gl.uniform2f(at.look, ...look)
      gl.uniform2f(at.sun, pointer.x * .6 + offset * 1.1, 0)
      // Lùi nhẹ rồi tiến vào suốt cảnh, xong thì thở rất chậm.
      gl.uniform1f(at.dolly, depth * (.03 + .035 * close + .012 * Math.sin(clock * .3)))
      gl.uniform1f(at.morph, morph)
      gl.uniform1f(at.arcs, arcs)
      // Thân nhẫn dày chừng 5 điểm ảnh trên điện thoại, 7 trên máy tính.
      gl.uniform1f(at.dot1, Math.min(3.4, 1.4 + host.clientWidth * .0032) / host.clientWidth)
      gl.uniform1f(at.gleam, arcs > 0 && arcs < 1 ? Math.sin(Math.PI * arcs) : 0)
      gl.uniform1f(at.time, clock)
      gauge.begin()
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gauge.end()
    }
    function tick(now) {
      frame = requestAnimationFrame(tick)
      const playing = elapsed < LONG
      if (!kit.due(now, last, playing, 1, gauge)) return
      const gap = now - last
      if (asleep) return
      clock += Math.min(.05, gap / 1000)
      last = now
      // Không nhảy cóc qua đoạn biến hình khi trình duyệt bận hoặc vừa trở lại tab.
      elapsed = Math.min(LONG, elapsed + Math.min(50, Math.max(0, gap)))
      draw()
      if (gap > 400 || sharp <= 1) return
      counted += 1
      if (gap > 52) late += 1
      if (counted < 60) return
      if (late > 24) {
        sharp = Math.max(1, sharp * .7)
        fit()
      }
      counted = late = 0
    }
    function wake() {
      cancelAnimationFrame(frame)
      if (!gl || !began || !seen || document.hidden) return
      middle = canvas.getBoundingClientRect().top + scrollY + canvas.clientHeight / 2
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
    const ready = build().catch(() => false)
    return {
      ready,
      open() {
        if (!gl || !canvas.isConnected) { dead = true; return false }
        if (!began) {
          began = true
          wake()
        }
        return true
      }
    }
  }

  return Object.freeze({ mount, LONG })
})()
