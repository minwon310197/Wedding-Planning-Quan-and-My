/*
 * Hiệu ứng riêng của từng phần thiệp. Vật liệu chính là ảnh thật có chiều sâu (js/space.js), không dán hình trang trí lên ảnh:
 * - Bìa: tên hai bạn được viết ra bằng ánh sáng trên ảnh cổng có chiều sâu (js/gate.js).
 * - Cô dâu & Chú rể: một tấm ảnh lớn của hai bạn, cả ảnh lẫn nẹp giấy và chỉ vàng tách đôi rồi thu về hai khung vòm (gather).
 * - Ngày cưới: đèn vườn sáng dần dọc lối đi, trời sẫm lại. Địa điểm: ảnh sảnh tiệc phủ kín tấm thẻ rồi thu về khung, lộ phần chữ bên dưới.
 * - Sổ lời chúc: cuốn sổ đang khép tự mở bìa.
 * - Album: một tấm ảnh lớn chia thành sáu mảnh, mỗi mảnh về một khung rồi hóa thành ảnh của khung đó (unfold).
 * - Lời cảm ơn: cứ năm giây đổi sang một cảnh ảnh cưới khác (js/closing.js).
 * - Ảnh luôn hiện đúng màu thật từ đầu tới cuối: không phủ trắng, không để tối rồi sáng lên.
 * - Chữ hiện đủ nét gần như ngay khi vào màn hình: chưa tới nửa giây, không nhòe (read). Chỉ cảnh ảnh mới diễn thong thả.
 *   Máy bật "giảm chuyển động" thì chữ đứng sẵn tại chỗ, các cảnh ảnh vẫn diễn.
 * - Mọi vật chuyển động chậm và êm. Không nảy, không bung mạnh, không giật về chỗ lúc kết thúc: khung hình cuối của mỗi hoạt cảnh
 *   phải trùng với dáng nghỉ trong CSS, nên không đổi transform-origin và không ghi đè rotate hay scale đang có.
 * - Mỗi hiệu ứng chạy một lần khi khách cuộn tới, giống nhau trên mọi thiết bị. Không giữ màn hình, không lái tay cuộn.
 * - Hoạt cảnh được dựng khi phần tử sắp vào màn hình, chạy xong thì trả lại phần tử như cũ, nên lúc đọc máy gần như không phải làm gì.
 * - Liên kết có ?calm=1 (js/motion-choice.js) thì mọi thứ đứng yên và hiện đủ.
 */
'use strict';
window.InvitationEffects = (() => {
  const $ = (selector, root = document) => root.querySelector(selector)
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector))
  const calm = window.MotionChoice
  const phone = window.matchMedia('(max-width: 720px)')
  // SILK: trôi về chỗ rồi lắng xuống. FLOW: vén lên, kéo ngang. SWING: vật nặng xoay quanh bản lề.
  const SILK = 'cubic-bezier(.22,.7,.2,1)'
  const FLOW = 'cubic-bezier(.5,.05,.2,1)'
  const SWING = 'cubic-bezier(.5,.03,.22,1)'
  // READ: chữ và thẻ thông tin.
  const READ = 460
  const CRISP = 'cubic-bezier(.22,1,.36,1)'
  const quiet = window.matchMedia('(prefers-reduced-motion: reduce)')
  const random = (from, to) => from + Math.random() * (to - from)
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  function make(tag, className, host) {
    const node = document.createElement(tag)
    node.className = className
    host?.append(node)
    return node
  }
  function layer(className, host) {
    const node = make('div', className, host)
    node.setAttribute('aria-hidden', 'true')
    return node
  }
  const play = (node, frames, duration, delay = 0, easing = SILK) => node.animate(frames, { duration, delay, easing, fill: 'backwards' })
  /* Kiểu hiện chung: sáng dần và nổi lên vài pixel. */
  const float = (node, duration, delay, rise = 12) => play(node, [{ opacity: 0, transform: 'translateY(' + rise + 'px)' }, { opacity: 1, transform: 'none' }], duration, delay)
  const read = (node, delay, rise = 8) => quiet.matches ? null
    : play(node, [{ opacity: 0, transform: 'translateY(' + rise + 'px)' }, { opacity: 1, transform: 'none' }], READ, delay, CRISP)
  const still = () => calm.matches || document.hidden || Boolean($('dialog[open]'))

  // ---------- Hẹn giờ theo khung nhìn ----------
  /*
   * act.build dựng hoạt cảnh và trả về danh sách Animation, act.start chạy lúc phần tử vào khung nhìn.
   * Phần tử đang bị cắt hết thì trình duyệt coi như không nhìn thấy, nên lúc đó phải canh khung chứa nó.
   */
  const acts = new Map()
  function arm(node) {
    for (const act of acts.get(node) ?? []) {
      if (act.motions) continue
      act.motions = act.build?.().filter(Boolean) ?? []
      for (const motion of act.motions) motion.pause()
    }
  }
  function begin(node) {
    arm(node)
    const list = acts.get(node) ?? []
    drop(node)
    for (const act of list) {
      for (const motion of act.motions) motion.play()
      act.start?.()
    }
  }
  const near = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) if (isIntersecting) arm(target)
  }, { rootMargin: '70% 0px 90% 0px' })
  const watcher = (bottom, threshold = 0) => new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) if (isIntersecting) begin(target)
  }, { rootMargin: '0px 0px ' + bottom + ' 0px', threshold })
  const soon = watcher('-11%')
  // Chữ bắt đầu hiện từ lúc còn cách mép dưới màn hình 80px, nên khi khách nhìn tới thì đã đủ.
  const legible = watcher('80px', .05)
  // Cảnh lớn chờ tới khi gần trọn cảnh nằm trong màn hình. Trên màn hình rộng các khung đều cao hơn nên chờ lâu hơn.
  const staged = watcher(phone.matches ? '-26%' : '-40%')
  // Ảnh lớn chờ tới khi khung của nó nằm gần giữa màn hình. Trong lúc chờ khách đã thấy trọn tấm ảnh, nên không có khoảng trống nào.
  const framed = watcher(innerHeight < 560 ? '-26%' : phone.matches ? '-44%' : '-48%')
  const splitVisible = watcher('-30%', .08)
  // Khách dừng tay khi cảnh đã lộ quá nửa mà chưa tới vạch thì cảnh cũng diễn, để không có cảnh nào nằm chờ mãi.
  const large = new Set()
  let resting = 0
  window.addEventListener('scroll', () => {
    clearTimeout(resting)
    if (large.size) resting = setTimeout(() => {
      for (const node of large) {
        // Ảnh lớn thì tính theo chính tấm ảnh lớn (gather), không theo cái khung nhỏ mà nó sẽ thu về.
        const box = (node.closest('.portraits, .theatre, .gallery')?.querySelector('.fx-sheet') ?? node).getBoundingClientRect(), seen = Math.min(innerHeight * .92, box.bottom) - Math.max(0, box.top)
        if (seen > Math.min(box.height, innerHeight) * .5) begin(node)
      }
    }, 450)
  }, { passive: true })
  function drop(node) {
    acts.delete(node)
    large.delete(node)
    for (const observer of [near, soon, legible, staged, framed, splitVisible]) observer.unobserve(node)
  }
  /* eye là null khi hoạt cảnh được gọi bằng begin() từ nơi khác. */
  function stage(node, build, start, eye = soon) {
    if (!node) return
    if (acts.has(node)) return acts.get(node).push({ build, start })
    acts.set(node, [{ build, start }])
    near.observe(node)
    eye?.observe(node)
    if (eye === staged || eye === framed || eye === splitVisible) large.add(node)
  }

  // ---------- Voan, ánh sáng, nét chữ ----------
  const VEIL = new URL('./assets/generated/scene-veil.webp', document.baseURI).href
  /* Tấm voan lớn bay chéo qua màn hình, chỉ dùng một lần khi mở thư. Một ảnh trượt bằng transform nên điện thoại chạy nhẹ. */
  function unveil(delay) {
    const air = layer('fx-air', document.body), sheet = make('i', '', air)
    const side = innerWidth * 1.15 + sheet.offsetWidth / 2, lift = innerHeight * .42
    const pose = (x, y, turn, size) => 'translate3d(' + x.toFixed(0) + 'px,' + y.toFixed(0) + 'px,0) rotate(' + turn + 'deg) scale(' + size + ')'
    const motion = sheet.animate([
      { transform: pose(-side, lift, 12, .9), opacity: .9 },
      { transform: pose(0, 0, -2, 1), opacity: 1, offset: .5 },
      { transform: pose(side, -lift, -14, 1.14), opacity: .9 }
    ], { duration: 2100, delay, easing: 'cubic-bezier(.42,.12,.5,.92)', fill: 'both' })
    motion.onfinish = motion.oncancel = () => air.remove()
  }

  /*
   * Chữ lộ dần từ trái sang với mép mềm, như đang được viết. Mặt nạ rộng 2,6 lần chữ,
   * nên mép sáng chỉ nằm trong chữ ở quãng 19% tới 81% của nhịp; đầu bút sáng trong scribe() đi đúng quãng ấy.
   */
  function ink(node, duration, delay) {
    node.classList.add('fx-ink')
    const at = x => ({ maskPosition: x + '% 0', webkitMaskPosition: x + '% 0' })
    const motion = node.animate([at(100), at(0)], { duration, delay, fill: 'both' })
    motion.finished.catch(() => {}).then(() => {
      node.classList.remove('fx-ink')
      motion.cancel()
    })
    return motion
  }
  /* Chân chữ của một dòng, tính theo màn hình. */
  function footing(node) {
    const range = document.createRange(), size = parseFloat(getComputedStyle(node).fontSize)
    range.selectNodeContents(node)
    const box = range.getBoundingClientRect()
    return { left: box.left, width: box.width, y: box.top + box.height / 2 + size * .2, size }
  }
  /* Đầu bút sáng lượn dọc chân chữ, đúng nhịp với mép mặt nạ của ink(). on: phần tử mà nét sáng bám theo. */
  function scribe(node, duration, delay, { on = node, ...look } = {}) {
    const { left, width, y, size } = footing(node), base = on.getBoundingClientRect()
    const waves = Math.max(1, Math.round(width / size / 1.1)) * 2 * Math.PI
    window.PetalsCanvas?.draw(t => [left - base.left + width * t, y - base.top - size * .085 * Math.sin(t * waves)],
      duration * .62, { on, delay: delay + duration * .19, ease: t => t, tail: .55, ...look })
  }

  // ---------- Tiêu đề ----------
  // Mỗi chương một tiếng rất khẽ, chỉ ở lần đầu khách tới và khi đang bật nhạc.
  const CUES = ['veil', 'gold', 'drift']
  let chapters = 0
  let lastPass = -Infinity
  /* Vừa nhảy xa bằng thanh điều hướng thì tấm lụa đã có tiếng của nó, không thêm tiếng nữa. */
  function settled() { lastPass = performance.now() }
  async function greet(title) {
    if (still() || performance.now() - lastPass < 1500) return
    await wait(90)
    const { top, bottom } = title.getBoundingClientRect()
    // Khách đang lướt qua thật nhanh thì thôi.
    if (bottom < 0 || top > innerHeight) return
    settled()
    window.WeddingMusic?.cue(CUES[chapters++ % CUES.length])
  }
  function splitWords(title) {
    const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT), texts = []
    while (walker.nextNode()) texts.push(walker.currentNode)
    return texts.flatMap(node => {
      const words = []
      node.replaceWith(...node.textContent.split(/(\s+)/).filter(Boolean).map(part => {
        if (!part.trim()) return part
        const word = make('span', 'fx-word')
        word.textContent = part
        words.push(word)
        return word
      }))
      return words
    })
  }
  function titles(main) {
    // Chữ hiện ngay, còn nhành hồng vàng bên dưới đợi tiêu đề nằm hẳn trong màn hình rồi mới nở từ giữa ra hai bên.
    const rules = new Map()
    const seen = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue
        seen.unobserve(target)
        rules.get(target)?.play()
        greet(target)
      }
    }, { rootMargin: '0px 0px -9% 0px' })
    // Đo hết rồi mới tách chữ, để trình duyệt không phải dàn lại trang sau mỗi tiêu đề.
    for (const title of $$('.section-title, #filmTitle', main).filter(node => !node.closest('.hero') && node.offsetHeight)) {
      seen.observe(title)
      if (quiet.matches) continue
      const words = splitWords(title)
      stage(title, () => words.map((word, i) => read(word, i * 32, 10)), null, legible)
      const rule = title.animate([{ opacity: 0, clipPath: 'inset(0 50%)', filter: 'brightness(1.6)' }, { opacity: 1, offset: .3 }, { opacity: 1, clipPath: 'inset(0 0)', filter: 'brightness(1)' }],
        { pseudoElement: '::after', duration: 1100, easing: SILK, fill: 'backwards' })
      rule.pause()
      rules.set(title, rule)
    }
  }

  // ---------- Bìa ----------
  /*
   * Lúc thư mở, hai sợi sáng rời miệng phong bì, lượn chéo qua nhau rồi mỗi sợi tìm tới tên một người.
   * Tới nơi thì chúng thành hai đầu bút trong cover(). (x, y) là miệng thư, spread là bề ngang phong bì, lead là thời gian còn lại tới lúc viết.
   */
  // Tấm ảnh bay về tới bìa lúc 1350 ms, bản sao tan hết lúc 1700 ms: hai tên viết xong ngay sau đó, không để khách chờ.
  const WRITE = { lead: 1000, first: 1240, next: 100, span: 520 }
  function kindle(x, y, spread, lead) {
    if (still()) return
    for (const [i, name] of $$('#heroTitle .name-text').entries()) {
      const { left, width, y: foot } = footing(name), side = i ? 1 : -1
      if (!width) continue
      window.PetalsCanvas?.draw([[x + side * spread * .05, y], [x - side * spread * .74, y - spread * .42], [x + side * spread * .8, foot - spread * .62], [left, foot]],
        lead + WRITE.first + i * WRITE.next + WRITE.span * .19, { rose: Boolean(i), weight: 1.2, dust: 1.5, tail: 1.15 })
    }
  }
  function cover(main, arriving) {
    const hero = $('#hero', main)
    if (hero.hidden) return
    const names = $$('.hero-title .name', hero), texts = names.map(name => $('.name-text', name) ?? name)
    // Khi ảnh bay ra từ thư, giữ đúng khung cắt của bản sao cho tới khi giao cảnh xong.
    if (!arriving) $('.hero-photo', hero).animate([{ scale: '1.09' }, {}], { duration: 6500, easing: 'cubic-bezier(.2,.6,.25,1)' })
    if (arriving) {
      const { lead, first, next, span } = WRITE
      for (const rule of $$('.gate-save .gate-rule', hero)) play(rule, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 700, lead, FLOW)
      const save = $('.gate-save .gate-ink', hero), mark = $('.gate-mark', hero), amp = $('.hero-title .amp', hero)
      if (save) read(save, lead + 100, 5)
      if (!quiet.matches) names.forEach((name, i) => {
        ink(name, span, first + i * next)
        scribe(texts[i], span, first + i * next, { rose: Boolean(i), dust: 1.6 })
      })
      if (amp) read(amp, first + next, 0)
      if (mark) {
        read(mark, first + next + span * .4, 0)
        for (const rule of $$('.gate-rule', mark)) play(rule, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 800, first + next + span * .5, FLOW)
      }
    }
    // Ánh vàng lướt qua tên hai bạn, lặp lại thưa khi bìa còn trong khung nhìn.
    for (const text of texts) text.dataset.text = text.textContent
    const gleam = () => {
      if (scrollY > innerHeight * .5 || still()) return
      texts.forEach((text, i) => text.animate([{ opacity: 1, backgroundPosition: '100% 0' }, { opacity: 1, backgroundPosition: '0% 0' }],
        { pseudoElement: '::after', duration: 2400, delay: i * 420, easing: 'ease-in-out', fill: 'backwards' }))
    }
    setTimeout(() => {
      gleam()
      setInterval(gleam, 8500)
    }, arriving ? 2700 : 2600)
  }

  // ---------- Từng phần ----------
  /* Tan đi rồi tự gỡ khỏi trang. */
  function vanish(motion, node) {
    motion.onfinish = motion.oncancel = () => node.remove()
    return motion
  }

  // ---------- Ảnh có chiều sâu ----------
  /* open() mở ảnh ra; chưa dựng kịp thì ảnh hiện như thường và chiều sâu tới sau. ready cho biết máy có dựng được không. */
  const jobs = []
  function deepen(image, host, options) {
    let made = null, early = false, tell
    const ready = new Promise(resolve => { tell = resolve })
    if (!image || !window.SpaceCanvas) tell(false)
    else jobs.push(async () => {
      made = SpaceCanvas.mount(image, host, options)
      if (early) made.open()
      tell(await made.ready)
    })
    return { ready, open(long, delay) { if (made) made.open(long, delay); else early = true } }
  }
  /* Các cảnh ở lời cảm ơn (js/closing.js). Mỗi cảnh có chỗ đứng khác nhau của hai bạn nên vùng giữ thoáng quanh gương mặt đổi theo cảnh. */
  function closing(photo) {
    let made = null, early = false
    const gone = { left: 0, top: 0, width: 0, height: 0 }, faces = [gone, gone]
    for (const i of [0, 1]) spareFaces(() => typeof faces[i] === 'function' ? faces[i]() : gone, [[0, 0, 1]])
    const onScene = (scene, box) => scene.faces.forEach(([x, y, r], i) => {
      faces[i] = () => { const { left, top, width, height } = box(); return { left: left + width * x, top: top + height * y, width: width * r, height: 0 } }
    })
    jobs.push(async () => {
      made = window.ClosingScenes?.mount(photo, photo.closest('.finale-media'), { onScene })
      if (early) made?.open()
      await made?.ready
    })
    return { open() { if (made) made.open(); else early = true } }
  }
  let spaces = null
  function layOut(main) {
    if (spaces) return spaces
    const face = role => {
      const photo = $('.portrait[data-portrait="' + role + '"] .portrait-photo', main)
      return deepen(photo && $('img', photo), photo, { sway: [.06, .04], rest: .03, glide: .13, core: [.5, .4], margin: .01 })
    }
    const garden = $('.date-garden:not(.is-unlit)', main), hall = $('.venue-photo', main)
    if (together(main)) jobs.push(() => pair().decode().catch(() => {}))
    if ($('#gallery', main).dataset.opening) jobs.push(() => opener().decode().catch(() => {}))
    spaces = {
      bride: face('bride'),
      groom: face('groom'),
      garden: deepen($('img', garden), garden, { before: $('.date-garden.is-unlit img', main), sway: [.05, .02], glide: .26, core: [.62, .8], focus: .2, sharp: 2 }),
      hall: deepen(hall.hidden ? null : $('img', hall), hall, { sway: [.026, .012], rest: .09, glide: .1, core: [.42, .4], focus: .3 }),
      closing: closing($('.finale-image', main))
    }
    // Ảnh "Chuyện chúng mình" và chín ảnh album đầu cũng được tải sẵn lần lượt, để khách cuộn nhanh không gặp khung trống.
    if (!navigator.connection?.saveData) {
      for (const image of [...$$('.milestone-photo img', main), ...$$('.gallery-item img', main).slice(0, 9)]) {
        jobs.push(() => {
          image.loading = 'eager'
          return Promise.race([image.decode().catch(() => {}), wait(2500)])
        })
      }
    }
    return spaces
  }
  /*
   * Dựng lần lượt từng không gian: bắt đầu từ lúc khách còn ngắm phong bì, nhường chỗ cho màn mở thư, và chỉ làm khi tay cuộn đang nghỉ.
   * Gọi lại nhiều lần cũng chỉ chạy một lượt.
   */
  let rehearsing = false, scrolled = 0
  async function rehearse(main) {
    if (rehearsing || calm.matches) return
    rehearsing = true
    layOut(main)
    const letter = $('#envelopeScreen')
    for (const job of jobs) {
      while (!letter.hidden && letter.classList.contains('is-opening')) await wait(200)
      for (let i = 0; i < 12 && performance.now() - scrolled < 180; i++) await wait(120)
      await job()
      await wait(60)
    }
  }

  /* Nét vàng chạy dọc viền cửa vòm, từ chân lên hai bên, gặp nhau ở đỉnh rồi dịu đi. */
  function traceArch(frame, photo, delay, duration = 2300) {
    const pad = Math.min(11, Math.max(6, innerWidth * .008)) + .5
    const w = photo.offsetWidth + pad * 2, h = photo.offsetHeight + pad * 2, half = w / 2, rise = photo.offsetHeight * .375 + pad, corner = 18 + pad
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('class', 'fx-arch')
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h)
    svg.style.cssText = 'left:' + -pad + 'px;top:' + -pad + 'px;width:' + w + 'px;height:' + h + 'px'
    const strokes = [1, -1].map(side => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'), turn = side > 0 ? 0 : 1, x = value => half + side * value
      path.setAttribute('pathLength', 1)
      path.setAttribute('d', 'M' + half + ' ' + h + 'H' + x(half - corner) + 'A' + corner + ' ' + corner + ' 0 0 ' + turn + ' ' + x(half) + ' ' + (h - corner) +
        'V' + rise + 'A' + half + ' ' + rise + ' 0 0 ' + turn + ' ' + half + ' 0')
      svg.append(path)
      return play(path, [{ strokeDashoffset: 1.06 }, { strokeDashoffset: 0 }], duration, delay, FLOW)
    })
    frame.append(svg)
    const fade = svg.animate([{ opacity: 1 }, { opacity: 1, offset: .68 }, { opacity: 0 }], { duration: Math.round(duration * 1.65), delay, easing: 'linear', fill: 'both' })
    fade.onfinish = fade.oncancel = () => svg.remove()
    return [...strokes, fade]
  }

  // ---------- Từ một tấm ảnh lớn thu về khung ----------
  /*
   * Một khung gồm ba lớp chồng khít: chỉ vàng, nẹp giấy trắng, ảnh. Lúc đầu cả ba nằm ở cỡ lớn; tới nhịp thì cả ba cùng thu về đúng chỗ của
   * khung thật (node), khung thật hiện ra trùng khít lên trên rồi lớp tạm được gỡ. Chỉ đổi clip-path và transform nên điện thoại chạy nhẹ.
   * parts: [{ node, src, from: { frame, picture, grow }, to: { frame, picture } }], tọa độ tính từ góc host. frame là ô cửa, picture là chỗ
   * tấm ảnh nằm, corner là bán kính [ngang, dọc] của bốn góc, grow = 0 ở cạnh nào thì cạnh đó lúc đầu chưa có nẹp.
   * late là quãng khung đó hiện ra trễ hơn các khung khác. landed(delay) được gọi một lần, delay là quãng chờ tới lúc khung thật đã vào chỗ.
   * Tham số cuối để đổi nhịp cho ảnh nhỏ. trim = 0 khi khung thật không có nẹp: nẹp hiện đủ bốn cạnh ở giữa đường rồi khép lại.
   * reveal là cách khung thật hiện ra; shade = 1 khi bóng của khung tạm phải ở lại tới lúc trao chỗ.
   */
  const GATHER = { hold: 600, long: 2500, ease: 'cubic-bezier(.6,.02,.17,1)', fade: 520 }
  const matting = () => Math.min(11, Math.max(6, innerWidth * .008))
  const spot = (node, host) => {
    const { left, top, width, height } = node.getBoundingClientRect(), base = host.getBoundingClientRect()
    return { x: left - base.left, y: top - base.top, w: width, h: height }
  }
  const zoomed = ({ x, y, w, h }, by, cx = x + w / 2, cy = y + h / 2) => ({ x: cx + (x - cx) * by, y: cy + (y - cy) * by, w: w * by, h: h * by })
  function cutting(field, { x, y, w, h, corner }, [top, right, bottom, left]) {
    const px = value => value.toFixed(2) + 'px', sides = [[left, top], [right, top], [right, bottom], [left, bottom]]
    const round = i => corner.map((radius, n) => px(radius[i] && radius[i] + sides[n][i])).join(' ')
    return 'inset(' + [y - top - field.y, field.x + field.w - x - w - right, field.y + field.h - y - h - bottom, x - left - field.x].map(px).join(' ') + ' round ' + round(0) + ' / ' + round(1) + ')'
  }
  const between = (a, b) => ({
    ...Object.fromEntries(['x', 'y', 'w', 'h'].map(side => [side, (a[side] + b[side]) / 2])),
    corner: a.corner.map((radius, i) => radius.map((value, n) => (value + b.corner[i][n]) / 2))
  })
  function gather(host, trigger, parts, landed, { hold, long, ease, fade, trim = 1, shade = 0, reveal = [{ opacity: 0 }, { opacity: 1 }] } = GATHER) {
    const mat = matting(), line = mat + 1
    const xs = parts.flatMap(({ from: { frame } }) => [frame.x, frame.x + frame.w]), ys = parts.flatMap(({ from: { frame } }) => [frame.y, frame.y + frame.h])
    const field = { x: Math.min(...xs) - line, y: Math.min(...ys) - line }
    field.w = Math.max(...xs) + line - field.x
    field.h = Math.max(...ys) + line - field.y
    const sheet = layer('fx-sheet', host), time = { delay: hold, duration: long, easing: ease, fill: 'both' }
    sheet.style.cssText = 'left:' + field.x + 'px;top:' + field.y + 'px;width:' + field.w + 'px;height:' + field.h + 'px'
    const motions = []
    const cut = (className, width) => parts.map(({ from, to }) => {
      const node = make('i', className, sheet), sides = by => [0, 1, 2, 3].map(side => by * (from.grow?.[side] ?? 1))
      const steps = [cutting(field, from.frame, sides(width)), cutting(field, to.frame, Array(4).fill(width * trim))]
      if (!trim && width) steps.splice(1, 0, cutting(field, between(from.frame, to.frame), Array(4).fill(width)))
      motions.push(node.animate(steps.map(clipPath => ({ clipPath })), time))
      return node
    })
    // Bóng chung của tấm ảnh lớn nhường cho bóng riêng của từng khung; bóng riêng đi theo khung suốt đường về rồi trao lại cho bóng của khung thật.
    const whole = parts.length > 1 && Boolean(parts[0].from.grow)
    if (whole) motions.push(make('i', 'fx-sheet-shade', sheet).animate([{ opacity: 1 }, { opacity: 0 }], { delay: hold - 150, duration: 560, easing: 'ease-in-out', fill: 'both' }))
    for (const { from: { frame: big }, to: { frame: small }, late = 0 } of parts) {
      const change = long + 150 + late + fade
      const cast = make('i', 'fx-sheet-cast', sheet), round = n => small.corner.map(radius => radius[n] + 'px').join(' ')
      cast.style.cssText = 'left:' + (small.x - field.x) + 'px;top:' + (small.y - field.y) + 'px;width:' + small.w + 'px;height:' + small.h + 'px;border-radius:' + round(0) + ' / ' + round(1)
      motions.push(
        cast.animate([{ transform: 'translate(' + (big.x - small.x) + 'px,' + (big.y - small.y) + 'px) scale(' + big.w / small.w + ',' + big.h / small.h + ')' }, { transform: 'translate(0px,0px) scale(1,1)' }], time),
        cast.animate([{ opacity: whole ? 0 : 1 }, { opacity: 1, offset: 560 / change }, { opacity: 1, offset: 1 - fade / change }, { opacity: shade }], { delay: hold - 150, duration: change, fill: 'both' })
      )
    }
    cut('fx-sheet-line', line)
    cut('fx-sheet-mat', mat)
    for (const [i, view] of cut('fx-sheet-photo', 0).entries()) {
      const { src, position = '', from: { picture: big }, to: { picture: small } } = parts[i], image = make('img', '', view)
      image.alt = ''
      image.decoding = 'sync'
      image.src = src
      image.style.cssText = 'left:' + (small.x - field.x) + 'px;top:' + (small.y - field.y) + 'px;width:' + small.w + 'px;height:' + small.h + 'px'
      image.style.objectPosition = position
      motions.push(image.animate([{ transform: 'translate(' + (big.x - small.x) + 'px,' + (big.y - small.y) + 'px) scale(' + big.w / small.w + ')' }, { transform: 'translate(0px,0px) scale(1)' }], time))
    }
    const real = parts.map(({ node, late = 0 }) => node.animate(reveal, { delay: hold + long + late, duration: fade, easing: 'ease-in-out', fill: 'both' }))
    // Đứng yên ở cỡ lớn cho tới lúc tới lượt. Để chạy ngay thì khách lướt qua rồi cuộn ngược lên sẽ không còn gì để xem.
    for (const motion of [...motions, ...real]) motion.pause()
    const wide = innerWidth, seat = spot(parts[0].node, host)
    // Khách mở một phần khác trong cùng thẻ làm khung thật dời chỗ thì bỏ lớp tạm, để ảnh không nhảy lúc vào khung.
    const moved = new ResizeObserver(() => {
      const now = spot(parts[0].node, host)
      if (Math.abs(now.x - seat.x) + Math.abs(now.y - seat.y) > 2) close()
    })
    const close = () => {
      moved.disconnect()
      removeEventListener('resize', turned)
      // Chưa tới lượt mà đã phải bỏ thì mọi thứ đang chờ cùng màn này (tên, hoa, nét vàng) cũng hiện ra ngay.
      if (acts.has(trigger)) {
        for (const act of acts.get(trigger)) for (const motion of act.motions ?? []) motion.cancel()
        landed(0)
      }
      drop(trigger)
      sheet.remove()
      for (const motion of [...motions, ...real]) motion.cancel()
    }
    // Xoay máy hay đổi cỡ cửa sổ giữa chừng thì khung thật hiện ra luôn, vì lớp tạm đã lệch chỗ.
    const turned = () => {
      if (innerWidth === wide) return
      close()
      for (const trace of $$('.fx-arch', host)) trace.remove()
    }
    addEventListener('resize', turned)
    moved.observe(host)
    Promise.all(real.map(motion => motion.finished)).then(close, () => {})
    /* Bắt đầu thu về. Ảnh chưa tải kịp trong lúc còn đứng yên thì khung thật hiện ra luôn, không để khách nhìn một khung trống. */
    const go = () => {
      setTimeout(() => {
        if (!sheet.isConnected) return
        if (!$$('img', sheet).every(image => image.complete && image.naturalWidth)) return close()
        window.WeddingMusic?.cue('page', 240)
      }, hold - 40)
      landed(hold + long)
    }
    return { sheet, go, motions: [...motions, ...real] }
  }
  const once = build => { let made; return () => made ??= build() }

  // Khi mảnh ảnh giảm tốc gần khung thật, lớp ảnh thật đã bắt đầu hiện lên trên đó.
  const SPLIT_HOLD = 85
  const SPLIT_EASE = 'cubic-bezier(.42,0,.32,1)'
  const FRAME_FADE = 'cubic-bezier(.38,0,.4,1)'

  function splitPhoto(host, trigger, nodes, source, layout, { travel, overlap, fade, stagger = 0, arrived, buildDetails }) {
    const handoff = SPLIT_HOLD + travel - overlap
    let sheet, parts, observer, started = false, settled = false
    const motions = [], details = []

    function finish() {
      if (!sheet) return
      observer?.disconnect()
      removeEventListener('resize', finish)
      document.removeEventListener('visibilitychange', finishWhenHidden)
      for (const motion of motions) motion.cancel()
      host.classList.remove('fx-splitting')
      sheet.remove()
      sheet = null
      for (const motion of details) {
        if (!settled || motion.playState === 'finished') motion.cancel()
        else motion.finished.then(() => motion.cancel(), () => {})
      }
      if (started) arrived?.()
    }

    function prepare() {
      const targets = nodes.map(node => $('img', node))
      for (const image of targets) image.loading = 'eager'
      const pieces = nodes.map(() => Object.assign(new Image(), { alt: '', decoding: 'async', src: source.src }))
      Promise.all([source, ...targets, ...pieces].map(image => image.decode())).then(() => {
        if (started || still() || nodes.some(node => !node.isConnected)) return
        parts = layout()
        const boxes = parts.flatMap(({ from, to }) => [from.frame, to.frame])
        const x = Math.floor(Math.min(...boxes.map(box => box.x))), y = Math.floor(Math.min(...boxes.map(box => box.y)))
        const w = Math.ceil(Math.max(...boxes.map(box => box.x + box.w)) - x), h = Math.ceil(Math.max(...boxes.map(box => box.y + box.h)) - y)
        if (w <= 0 || h <= 0) return
        const field = { x, y, w, h }
        sheet = layer('fx-sheet', host)
        sheet.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px'
        const time = { delay: SPLIT_HOLD, duration: travel, easing: SPLIT_EASE, fill: 'both' }
        for (const [i, { from, to }] of parts.entries()) {
          const view = make('i', 'fx-sheet-photo', sheet), image = pieces[i]
          const [big, small] = [from.picture, to.picture]
          image.style.cssText = 'left:' + (small.x - x) + 'px;top:' + (small.y - y) + 'px;width:' + small.w + 'px;height:' + small.h + 'px'
          view.append(image)
          const cut = [from.frame, to.frame].map(frame => ({ clipPath: cutting(field, frame, [0, 0, 0, 0]) }))
          motions.push(
            view.animate(cut, time),
            image.animate([
              { transform: 'translate(' + (big.x - small.x) + 'px,' + (big.y - small.y) + 'px) scale(' + big.w / small.w + ')' },
              { transform: 'translate(0,0) scale(1)' }
            ], time)
          )
        }
        for (const motion of motions) {
          motion.pause()
          motion.currentTime = 0
        }
        host.classList.add('fx-splitting')
        observer = new ResizeObserver(() => {
          if (parts.some(({ node, to }) => {
            const frame = spot(node, host)
            return !node.isConnected || ['x', 'y', 'w', 'h'].some(key => Math.abs(frame[key] - to.frame[key]) > 2)
          })) finish()
        })
        observer.observe(host)
        for (const node of nodes) observer.observe(node)
        addEventListener('resize', finish)
      }).catch(finish)
      return []
    }

    stage(trigger, prepare, () => {
      started = true
      if (!sheet) return arrived?.()
      document.addEventListener('visibilitychange', finishWhenHidden, { once: true })
      window.WeddingMusic?.cue('page', 240)
      for (const motion of motions) motion.play()
      for (const { node, order = 0 } of parts) {
        motions.push(node.animate([{ opacity: 0 }, { opacity: 1 }], {
          delay: handoff + order * stagger, duration: fade, easing: FRAME_FADE, fill: 'both'
        }))
      }
      if (buildDetails) details.push(...buildDetails(handoff))
      Promise.all(motions.map(motion => motion.finished)).then(() => {
        settled = true
        finish()
      }, () => {})
    }, splitVisible)

    function finishWhenHidden() {
      if (document.hidden) finish()
    }
  }

  // Hai ảnh chân dung mặc định là hai ô cửa nhìn vào cùng tấm ảnh này. Số đo theo khung 1000 x 1500 của ảnh gốc:
  // x, y, w, h là phần có trong tệp; left, top là góc khung cô dâu; unit là bề rộng một khung;
  // middle là đường giữa hai người; half và show là nửa bề ngang và quãng trên dưới được thấy lúc ảnh còn lớn.
  const PAIR = { faces: ['chan-dung-my.webp', 'chan-dung-quan.webp'], src: './assets/photos/thiep-cuoi/chan-dung-doi.webp', x: 60, y: 236, w: 940, h: 650, left: 181.625, top: 360.25, unit: 325, middle: 531, half: 454, show: [262, 858] }
  const pair = once(() => Object.assign(new Image(), { src: PAIR.src }))
  const faces = main => ['bride', 'groom'].map(role => $('.portrait[data-portrait="' + role + '"] .portrait-photo img', main))
  const together = main => faces(main).every((image, i) => image && !image.style.scale && (image.currentSrc || image.src).endsWith('/' + PAIR.faces[i]))
  /* Cánh hoa và bụi vàng không bay ngang gương mặt trong ảnh. */
  const spareFaces = (box, spots) => window.PetalsCanvas?.spare(box, spots)
  function portraits(main) {
    const host = $('.portraits', main), cards = $$('.portrait', main), photos = cards.map(card => $('.portrait-photo', card)).filter(photo => $('img', photo))
    if (!host?.offsetHeight || photos.length < 2) return
    const joined = together(main)
    photos.forEach((photo, i) => spareFaces(() => photo.getBoundingClientRect(), joined ? [i ? [.36, .38, .32] : [.66, .4, .3]] : [[.5, .4, .4]]))
    const arch = ({ w, h }) => [[w / 2, h * .375], [w / 2, h * .375], [18, 18], [18, 18]]
    const landed = delay => { for (const face of [spaces.bride, spaces.groom]) face.open(4600, delay) }
    const frames = () => photos.map(photo => { const frame = spot(photo, host); return { ...frame, corner: arch(frame) } })
    if (!joined) {
      const build = once(() => {
        const windows = frames()
        return gather(host, photos[0], photos.map((node, i) => {
          const image = $('img', node), picture = spot(image, host), frame = { ...windows[i], corner: [[4, 4], [4, 4], [4, 4], [4, 4]] }
          return { node, src: image.currentSrc || image.src, position: getComputedStyle(image).objectPosition, from: { frame, picture: zoomed(picture, 1.08) }, to: { frame: windows[i], picture } }
        }), landed)
      })
      stage(host, () => [play(build().sheet, [{ transform: 'translateY(28px)' }, { transform: 'none' }], 1350)])
      stage(photos[0], () => [
        ...build().motions,
        ...cards.flatMap((card, i) => [
          ...traceArch($('.portrait-frame', card), photos[i], 1850 + i * 200),
          play($('.portrait-back', card), [{ opacity: 0, transform: 'translate(' + (i ? 7 : -7) + '%,-3%) scale(.93)' }, { opacity: 1, transform: 'none' }], 2000, 1800 + i * 160),
          ...$$('.portrait-bloom', card).map((bloom, n) => play(bloom, [{ opacity: 0, transform: 'scale(.9) rotate(' + (n ? 6 : -6) + 'deg)' }, { opacity: 1, transform: 'none' }], 1900, 2300 + i * 200 + n * 240)),
          ...$$('.portrait-role, .portrait-name, .portrait-bio', card).map((line, n) => read(line, 1650 + i * 80 + n * 50))
        ]),
        play($('.portraits-amp', host), [{ opacity: 0, transform: 'scale(1.14)' }, { opacity: 1, transform: 'none' }], 900, 1850)
      ], () => build().go(), framed)
      return
    }
    splitPhoto(host, photos[0], photos, pair(), layout, {
      travel: 1450, overlap: 275, fade: 650, arrived: () => landed(0), buildDetails
    })

    function buildDetails(handoff) {
      const settle = (node, from, end, delay, duration) => node.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: end }], {
        delay, duration, easing: FRAME_FADE, fill: 'both'
      })
      return [
        ...cards.flatMap((card, i) => {
          const delay = handoff + i * 45
          return [
            settle($('.portrait-back', card), 'translateY(9px)', 'translateY(0)', delay - 40, 585),
            ...$$('.portrait-bloom', card).map((bloom, n) => settle(bloom, 'translateY(8px) scale(.97)', 'translateY(0) scale(1)', delay + n * 50, 545)),
            ...traceArch($('.portrait-frame', card), photos[i], delay + 145, 1100)
          ]
        }),
        settle($('.portraits-amp', host), 'scale(.97)', 'scale(1)', handoff, 560)
      ]
    }

    function layout() {
      const windows = frames()
      const [bride] = windows, per = bride.w / PAIR.unit, x = value => bride.x + (value - PAIR.left) * per, y = value => bride.y + (value - PAIR.top) * per
      const picture = { x: x(PAIR.x), y: y(PAIR.y), w: PAIR.w * per, h: PAIR.h * per }
      // Tấm ảnh lớn rộng hết mức màn hình cho phép, hai mép luôn cách đều đường giữa hai người và vẫn nằm trọn dưới tiêu đề.
      const middle = host.offsetWidth / 2, room = innerWidth / 2 - matting() - 2, [head, foot] = PAIR.show, top = -Math.min(24, innerWidth * .03)
      const size = per * Math.max(1.04, Math.min(1.16, room / PAIR.half / per, (innerHeight - 230) / (foot - head) / per)), half = Math.min(PAIR.half * size, room)
      const big = { x: middle + (PAIR.x - PAIR.middle) * size, y: top + (PAIR.y - head) * size, w: PAIR.w * size, h: PAIR.h * size }
      const from = [-half, 0].map((left, i) => ({
        frame: { x: middle + left - i * .5, y: top, w: half + .5, h: (foot - head) * size, corner: [[0, 0], [0, 0], [0, 0], [0, 0]] }, picture: big
      }))
      return photos.map((node, i) => ({ node, from: from[i], to: { frame: windows[i], picture } }))
    }
  }
  function sparks(scene, amount, height) {
    for (let i = phone.matches ? amount : Math.round(amount * 1.7); i > 0; i--) {
      const spark = make('i', 'fx-spark', scene)
      spark.setAttribute('aria-hidden', 'true')
      spark.style.cssText = 'left:' + random(4, 95) + '%;bottom:' + random(3, height) + '%;--d:' + random(5, 9) + 's;--w:' + random(0, 4) + 's;--x:' + random(-26, 26) + 'px;--s:' + random(.55, 1.1).toFixed(2)
    }
  }
  function date(main) {
    const scene = $('.date-scene', main)
    // Vườn chưa lên đèn cho tới khi khách đọc tới phần đếm ngược (hoặc tờ lịch, nếu không có đếm ngược).
    const count = $('.countdown', scene), calendar = $('.calendar', scene)
    const counting = !count.hidden && !count.closest('[hidden]')
    const unlit = $('.date-garden.is-unlit', scene)
    scene.classList.add('is-dusk')
    spaces.garden.ready.then(ok => { if (ok) unlit.hidden = true })
    sparks(scene, 9, phone.matches ? 24 : 34)
    const light = () => setTimeout(() => {
      window.WeddingMusic?.cue('lights')
      spaces.garden.open(5200)
      scene.classList.replace('is-dusk', 'is-lit')
      setTimeout(() => { unlit.hidden = true }, 3800)
    }, 500)
    // Số đếm ngược hiện ngay; đèn trong vườn thì đợi khách thấy phần này rồi mới sáng dần.
    if (counting) {
      stage(count, () => $$('.count-card', count).map((card, i) => read(card, i * 40, 10)), null, legible)
      stage(count.closest('.countdown-wrap'), null, light)
    }
    if (!calendar || calendar.closest('[hidden]')) return
    if (!counting) stage(calendar.closest('.calendar-card'), null, light)
    // Các ngày hiện thành một làn sóng chéo rất nhanh, từ góc trên bên trái xuống, ngày cưới cùng một nhịp.
    const cells = $$('td', calendar).filter(cell => cell.textContent.trim())
    stage(calendar, () => cells.map(cell => read(cell, (cell.cellIndex + cell.parentNode.rowIndex * 1.5) * 13, 5)), null, legible)
    // Hai quầng sáng lan chậm quanh dấu tim khi khách nhìn tới.
    const heart = $('.heart-day', calendar)
    if (!heart) return
    const rings = [0, 1].map(() => make('i', 'fx-ring', heart))
    stage(heart, () => rings.map((ring, i) => ring.animate([{ opacity: 0, transform: 'scale(.8)' }, { opacity: .85, offset: .22 }, { opacity: 0, transform: 'scale(2.7)' }], { duration: 2800, delay: 350 + i * 800, easing: 'cubic-bezier(.2,.5,.3,1)' })))
  }
  function venue(main) {
    const theatre = $('.theatre', main), swag = $('.theatre-swag', main), photo = $('.venue-photo', main), image = $('img', photo)
    const items = $$('.schedule-item', main), rise = (item, delay) => {
      const art = $('.schedule-art', item)
      return art && read(art, delay, 9)
    }
    const card = $('.venue-card', main), info = $('.venue-info', main)
    stage(theatre, () => [play(swag, [{ opacity: 0, transform: 'translateY(-10px) scale(.97)' }, { opacity: 1, transform: 'none' }], 900, 40)])
    if (photo.offsetWidth) {
      const build = once(() => {
        const frame = { ...spot(photo, theatre), corner: [[3, 3], [3, 3], [3, 3], [3, 3]] }, ratio = image.naturalWidth / image.naturalHeight || 1.5
        // Chỗ tấm ảnh nằm khi phủ kín một ô, giống object-fit: cover với object-position mà chủ thiệp đã chọn.
        const [px, py] = getComputedStyle(image).objectPosition.split(' ').map(value => parseFloat(value) / 100)
        const cover = ({ x, y, w, h }) => { const wide = Math.max(w, h * ratio), tall = wide / ratio; return { x: x + (w - wide) * px, y: y + (h - tall) * py, w: wide, h: tall } }
        // Ảnh sảnh nhỏ gọn nên chỉ khép lại từ hai bên: lúc đầu là một dải ngang rộng gần bằng cột, cao đúng bằng khung thật, không che chữ bên dưới.
        const column = spot(card, theatre), w = Math.min(column.w - matting() * 2 - 2, frame.w * 1.6), strip = { ...frame, x: frame.x + (frame.w - w) / 2, w }
        return gather(theatre, photo, [{ node: photo, src: image.currentSrc || image.src, from: { frame: strip, picture: cover(strip) }, to: { frame, picture: cover(frame) } }],
          delay => spaces.hall.open(4600, delay), { ...GATHER, hold: 350, long: 1900 })
      })
      stage(photo, () => build().motions, () => build().go(), framed)
    }
    stage(info, () => $$('.venue-credit, .venue-hall, .venue-name, .venue-address', info).map((line, i) => read(line, i * 40)), null, legible)
    for (const [i, item] of items.entries()) stage(item, () => [rise(item, 60 + i * 50)], null, legible)
    const swatches = $('.swatches', main)
    stage(swatches, () => $$('.swatch-dot', swatches).map((dot, i) => float(dot, 700, i * 90, 13)))
  }
  /*
   * Cuốn sổ đang khép, bìa vải in chữ nhũ vàng. Bìa mở ra quanh gáy sổ; trên màn hình rộng, sổ đang khép nằm giữa trang rồi dịch về chỗ khi mở,
   * mặt trong của bìa chính là trang bên trái.
   */
  function openBook(main) {
    const book = $('.guestbook-spread', main), left = $('#wishLeft', book)
    let page = null
    stage(book, () => {
      const single = matchMedia('(max-width: 620px)').matches
      const cover = layer('fx-cover', book), front = make('div', 'fx-cover-front', cover)
      make('b', '', front).textContent = window.WEDDING_DATA?.couple?.monogram ?? ''
      const back = make('div', 'fx-cover-back', cover), time = { duration: 3000, delay: 550, easing: SWING, fill: 'both' }
      // Đổi mặt bìa đúng lúc bìa dựng thẳng đứng, giống nắp phong bì. Lớp ngoài chỉ xoay, vì đổi cả độ mờ ở đó thì khối bị ép phẳng.
      const angle = single ? 128 : 180, upright = 90 / angle
      const motions = [
        vanish(cover.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-' + angle + 'deg)' }], time), cover),
        front.animate([{ opacity: 0 }, { opacity: .45 }], { ...time, pseudoElement: '::after' }),
        front.animate([{ opacity: 1 }, { opacity: 1, offset: upright }, { opacity: 0, offset: upright }, { opacity: 0 }], time),
        // Trên điện thoại bìa tan đi lúc còn là một nẹp mỏng, trước khi kịp che gáy sổ.
        back.animate([{ opacity: 0 }, { opacity: 0, offset: upright }, { opacity: 1, offset: upright },
          ...(single ? [{ opacity: 1, offset: .74 }, { opacity: 0, offset: .88 }, { opacity: 0 }] : [{ opacity: 1 }])], time)
      ]
      if (single) return motions
      page = back.appendChild(make('ul', 'guestbook-paper'))
      const half = { clipPath: 'inset(-90px -90px -90px 50%)' }
      const hidden = $$('.guestbook-cover, .wishes', book).map(node => node.animate([half, half], { ...time, delay: 0, duration: time.delay + time.duration }))
      motions[0].finished.catch(() => {}).then(() => hidden.forEach(motion => motion.cancel()))
      return [...motions, ...hidden, book.animate([{ translate: '-25% 0' }, { translate: '0 0' }], { ...time, fill: 'backwards' })]
    }, () => page?.replaceChildren(...left.cloneNode(true).children), staged)
  }
  function forms(main) {
    for (const form of $$('#rsvpForm, #wishForm', main)) {
      stage(form, () => Array.from(form.children).filter(node => !node.hidden).map((node, i) => read(node, i * 30)), null, legible)
    }
    // Câu nhắc đi sau tiêu đề của chính nó.
    const lead = $('.rsvp-heading .lead', main)
    if (lead?.offsetHeight) stage($('#rsvpTitle', main), () => [read(lead, 80)], null, legible)
    openBook(main)
  }
  function story(main) {
    const strip = $('.story', main), ribbon = $('.story-ribbon', main)
    // Dải lụa trải ra từ trái sang, đi tới đâu ảnh hiện ra tới đó. Ảnh chỉ được mở khung, không xoay hay dời, nên không giật về chỗ.
    // Mốc còn khuất bên phải đứng sẵn đủ hình, để khách kéo ngang tới đâu thấy ảnh ngay tới đó.
    stage(strip, () => [
      play(ribbon, [{ clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% 0 -20% 0)' }], 1300, 0, FLOW),
      ...$$('.milestone', strip).filter(item => item.getBoundingClientRect().left < innerWidth).flatMap((item, i) => {
        const photo = $('.milestone-photo', item), node = $('.milestone-node', item)
        return [
          photo && play(photo, [{ clipPath: 'inset(-6% 106% -30% -6%)' }, { clipPath: 'inset(-6% -12% -30% -6%)' }], 900, 40 + i * 90, FLOW),
          node && play(node, [{ opacity: 0, transform: 'scale(.86)' }, { opacity: 1, transform: 'none' }], 700, 180 + i * 90)
        ]
      })
    ])
  }
  /* Album không có ảnh mở đầu: mỗi ảnh nở đều từ giữa ra tới mép khung của mình, nối nhau thành một làn sóng chéo. Không quét ngang mặt người. */
  function blossom(gallery) {
    const sheets = $$('.gallery-sheet', gallery).slice(0, 9), boxes = sheets.map(sheet => sheet.getBoundingClientRect())
    return sheets.map((sheet, i) => {
      const across = (boxes[i].left - boxes[0].left) / (boxes[i].width || 1), down = (boxes[i].top - boxes[0].top) / (boxes[i].height || 1)
      return play(sheet, [{ clipPath: 'inset(13% 13% 13% 13% round 10px)', transform: 'scale(.97)' }, { clipPath: 'inset(-3% -8% -16% -8% round 10px)', transform: 'none' }], 1600, 120 + Math.round((across + down * 1.2) * 150), FLOW)
    })
  }
  /*
   * Ảnh mở đầu chia thành sáu mảnh. Ảnh album hiện theo đường chéo khi các mảnh đang lắng vào khung.
   */
  const opener = once(() => Object.assign(new Image(), { src: $('#gallery').dataset.opening }))
  // Hai gương mặt nằm ở khoảng này trên bề cao tấm ảnh.
  const FACES_AT = .43
  function unfold(gallery) {
    const tiles = $$('.gallery-col .gallery-item', gallery), album = gallery.closest('.media-album'), films = $('.media-films')
    if (!gallery.dataset.opening || tiles.length !== 6 || !gallery.offsetHeight) return false
    splitPhoto(gallery, tiles[2], tiles, opener(), layout, { travel: 1630, overlap: 290, fade: 690, stagger: 57 })
    stage(gallery, null, () => { if (!tiles[3].isConnected) blossom(gallery) })
    return true

    function layout() {
      const { width, height, top } = gallery.getBoundingClientRect(), mat = matting()
      // Trên điện thoại sáu khung khá nhỏ, nên tấm ảnh lớn được trùm qua cả nút bên dưới, tới sát phần kế tiếp.
      const floor = (films?.offsetHeight ? films.getBoundingClientRect().top : album.getBoundingClientRect().bottom) - top - 14
      const tall = Math.min(innerHeight * .8, Math.max(height, floor)), w = Math.min(innerWidth - mat * 2 - 4, tall * .84), h = Math.min(tall, w * 1.5)
      const big = { x: (width - w) / 2, y: Math.max(0, (height - h) * .15), w, h }
      // Ảnh 2:3 phủ kín một ô, hai gương mặt luôn nằm giữa ô.
      const cover = box => {
        const wide = Math.max(box.w, box.h / 1.5), high = wide * 1.5
        return { x: box.x + (box.w - wide) / 2, y: Math.min(box.y, Math.max(box.y + box.h - high, box.y + box.h / 2 - high * FACES_AT)), w: wide, h: high }
      }
      const whole = cover(big), spread = cover({ x: 0, y: 0, w: width, h: height }), square = [[0, 0], [0, 0], [0, 0], [0, 0]]
      return tiles.map((node, i) => {
        // Các khung nằm theo cột: hai khung của cột một, rồi cột hai, cột ba. Hai mảnh cạnh nhau chờm nửa pixel để không hở đường chỉ.
        const col = i >> 1, row = i & 1, round = parseFloat(getComputedStyle($('.gallery-sheet', node)).borderTopLeftRadius) || 0
        return {
          node, order: col + row,
          from: {
            frame: { x: big.x + w / 3 * col - (col ? .5 : 0), y: big.y + h / 2 * row - row * .5, w: w / 3 + (col ? .5 : 0), h: h / 2 + row * .5, corner: square },
            picture: whole
          },
          to: { frame: { ...spot(node, gallery), corner: square.map(() => [round, round]) }, picture: spread }
        }
      })
    }
  }
  function album(main) {
    const gallery = $('#gallery', main), film = $('.film-frame', main), details = $('.photo-details-film', main)
    if (!unfold(gallery)) stage(gallery, () => blossom(gallery))
    // Khung phim và ảnh bên trong cùng tiến lại gần thành một khối, đủ màu từ đầu; bốn ảnh nhỏ tới sau.
    if (film) stage(film.closest('.film-card'), () => [play(film.closest('.film-card'), [{ transform: 'translateY(44px) scale(.94)' }, { transform: 'none' }], 1800, 0)])
    stage(details, () => $$('img', details).map((image, i) => float(image, 1500, 420 + i * 150, 14)))
  }
  function thanks(main) {
    const scene = $('#loi-cam-on', main), content = $('.finale-content', scene), word = $('.eyebrow', scene), photo = $('.finale-image', scene)
    // Ảnh vẫn chìm mờ vào nền. Đồng hồ đổi cảnh bắt đầu chạy khi khách tới nơi. Trận mưa cánh hoa lúc mới tới do js/scenes.js rắc.
    stage(photo, null, () => spaces.closing.open(), staged)
    stage(content, () => quiet.matches ? [] : [ink(word, 1300, 80)], () => {
      if (still()) return
      settled()
      window.WeddingMusic?.cue('shimmer', 300)
      if (!quiet.matches) scribe(word, 1300, 80, { on: content, weight: 1.3, dust: 1.2 })
    }, null)
    // js/scenes.js báo lúc khách đọc tới, để chữ, câu cảm ơn và tên hai bạn đi chung một nhịp.
    if (scene.classList.contains('is-signed')) begin(content)
    else scene.addEventListener('signed', () => begin(content), { once: true })
  }

  // ---------- Nối vào thiệp ----------
  /* Trên bìa, thỉnh thoảng một tia lấp lánh hiện lên ở tên hai bạn. Ra khỏi bìa thì để yên cho khách đọc. */
  function twinkle(main) {
    const names = $$('.hero-title .name-text', main)
    setInterval(() => {
      if (scrollY > innerHeight * .5 || still() || !names.length) return
      const box = names[Math.floor(Math.random() * names.length)].getBoundingClientRect()
      if (box.width) window.PetalsCanvas?.glint(box.left + scrollX + box.width * random(.04, .96), box.top + scrollY + box.height * random(.3, .7), random(11, 17))
    }, 1500)
  }

  let dressed = false
  function enter(main, arriving) {
    if (dressed || calm.matches) return
    dressed = true
    // Hiệu ứng lặp chỉ chạy khi đang được nhìn thấy.
    const loops = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) target.classList.toggle('is-live', isIntersecting)
    })
    for (const node of $$('.hero, .date-scene, .gift-art, .finale', main)) loops.observe(node)
    addEventListener('scroll', () => { scrolled = performance.now() }, { passive: true })
    cover(main, arriving)
    layOut(main)
    // Tranh hoa lá trang trí tải ngay sau khi thư mở, nhường đường cho ảnh cưới, để khách cuộn tới là đã có sẵn.
    setTimeout(() => {
      for (const image of $$('img[loading="lazy"][src*="/generated/"]', main)) {
        if (!image.getClientRects().length) continue
        image.fetchPriority = 'low'
        image.loading = 'eager'
      }
    }, arriving ? 1800 : 0)
    setTimeout(() => rehearse(main), arriving ? 1200 : 300)
    const rest = [titles, portraits, date, venue, forms, story, album, thanks, twinkle]
    // Vào thẳng một mục thì dựng ngay. Vừa mở thư thì đợi tấm ảnh bay về tới bìa rồi mỗi khung hình dựng một phần, để không khựng.
    if (!arriving) return rest.forEach(act => act(main))
    setTimeout(() => requestAnimationFrame(function next() {
      rest.shift()(main)
      if (rest.length) requestAnimationFrame(next)
    }), 1500)
  }

  return Object.freeze({ enter, rehearse, kindle, unveil, settled, VEIL })
})()
