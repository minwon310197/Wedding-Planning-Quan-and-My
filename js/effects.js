/*
 * Hiệu ứng riêng của từng phần thiệp. Vật liệu chính là ảnh thật có chiều sâu (js/space.js), không dán hình trang trí lên ảnh:
 * - Bìa: tên hai bạn được viết ra bằng ánh sáng trên ảnh cổng có chiều sâu (js/gate.js).
 * - Khung cảnh sau thiệp đổi theo tay cuộn, một ngày một đêm trong khu vườn (js/landscape.js).
 * - Cô dâu & Chú rể: tấm ảnh lớn của hai bạn thu lại thành hai chiếc nhẫn lồng vào nhau (js/rings.js).
 * - Ngày cưới: đèn vườn sáng dần dọc lối đi. Địa điểm: ống kính lướt không nghỉ trong sảnh tiệc.
 * - Sổ lời chúc: cuốn sổ đang khép tự mở bìa, vài trang đầu lật theo.
 * - Album: bốn ảnh bìa Love story là bốn cánh bình phong, từ từ mở ra khi khách cuộn tới (js/love-story.js).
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
  // Khách dừng tay khi cảnh đã lộ quá nửa mà chưa tới vạch thì cảnh cũng diễn, để không có cảnh nào nằm chờ mãi.
  const large = new Set()
  let resting = 0
  window.addEventListener('scroll', () => {
    clearTimeout(resting)
    if (large.size) resting = setTimeout(() => {
      for (const node of large) {
        const box = node.getBoundingClientRect(), seen = Math.min(innerHeight * .92, box.bottom) - Math.max(0, box.top)
        if (seen > Math.min(box.height, innerHeight) * .5) begin(node)
      }
    }, 450)
  }, { passive: true })
  function drop(node) {
    acts.delete(node)
    large.delete(node)
    for (const observer of [near, soon, legible, staged]) observer.unobserve(node)
  }
  /* eye là null khi hoạt cảnh được gọi bằng begin() từ nơi khác. */
  function stage(node, build, start, eye = soon) {
    if (!node) return
    if (acts.has(node)) return acts.get(node).push({ build, start })
    acts.set(node, [{ build, start }])
    near.observe(node)
    eye?.observe(node)
    if (eye === staged) large.add(node)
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
    for (const title of $$('.section-title', main).filter(node => !node.closest('.hero') && node.offsetHeight)) {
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
  /* Chủ thiệp thay ảnh riêng cho từng người thì không có tấm ảnh chung, lúc đó hai nhẫn đứng yên. */
  function rings(host) {
    let made = null, early = false
    const photo = host?.classList.contains('is-pair') && $('img', host)?.src
    if (photo && window.RingsCanvas) jobs.push(() => {
      made = RingsCanvas.mount(host, photo, photo.replace('.webp', '-sau.webp'))
      if (early) made.open()
      return made.ready
    })
    return { open() { if (made) return made.open(); early = true } }
  }
  let spaces = null
  function layOut(main) {
    if (spaces) return spaces
    const hall = $('.venue-photo', main)
    // Khung cảnh sau thiệp phải sẵn sàng đầu tiên, vì nó có mặt ngay khi thiệp mở.
    jobs.push(() => window.InvitationScenes?.rehearse())
    spaces = {
      rings: rings($('.portraits', main)),
      hall: deepen(hall.hidden ? null : $('img', hall), hall, { sway: [.018, .01], rest: .04, glide: .06, roam: [.034, .01, .1], core: [.42, .4], focus: .3, margin: .045 }),
      closing: closing($('.finale-image', main))
    }
    // Bốn ảnh bìa Love story cũng được tải sẵn lần lượt, để khách cuộn nhanh không gặp khung trống.
    if (!navigator.connection?.saveData) {
      for (const image of $$('.chapter-photo', main)) {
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

  const spareFaces = (box, spots) => window.PetalsCanvas?.spare(box, spots)

  function portraits(main) {
    const host = $('.portraits', main)
    if (!host?.offsetHeight) return
    for (const photo of $$('.portrait-photo', host)) spareFaces(() => photo.getBoundingClientRect(), [[.5, .4, .5]])
    // Tiếng ngân đến đúng lúc hai nét vàng khép lại thành hai chiếc nhẫn.
    stage(host, null, () => {
      if (spaces.rings.open()) window.WeddingMusic?.cue('rings', RingsCanvas.LONG * .56)
    }, staged)
  }
  function date(main) {
    const scene = $('.date-scene', main)
    const count = $('.countdown', scene), calendar = $('.calendar', scene)
    const counting = !count.hidden && !count.closest('[hidden]')
    if (counting) stage(count, () => $$('.count-card', count).map((card, i) => read(card, i * 40, 10)), null, legible)
    if (!calendar || calendar.closest('[hidden]')) return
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
    const photo = $('.venue-photo', main)
    const items = $$('.schedule-item', main), rise = (item, delay) => {
      const art = $('.schedule-art', item)
      return art && read(art, delay, 9)
    }
    const card = $('.venue-card', main), info = $('.venue-info', main)
    // Ảnh sảnh luôn ở cỡ lớn. Ống kính 3D bắt đầu lướt từ lúc ảnh vừa vào màn hình và lướt mãi, không có đoạn mở đầu nào.
    if (photo.offsetWidth) stage(photo, null, () => spaces.hall.ready.then(ready => { if (ready) spaces.hall.open(2600) }), legible)
    stage(info, () => $$('.venue-credit, .venue-hall, .venue-name, .venue-address', info).map((line, i) => read(line, i * 40)), null, legible)
    for (const [i, item] of items.entries()) stage(item, () => [rise(item, 60 + i * 50)], null, legible)
    const swatches = $('.swatches', main)
    stage(swatches, () => $$('.swatch-dot', swatches).map((dot, i) => float(dot, 700, i * 90, 13)))
  }
  /*
   * Cuốn sổ đang khép nằm hơi ngả, bìa vải dập chữ nhũ vàng. Bìa cứng mở ra quanh gáy, vài tờ giấy đầu cong mình lật theo,
   * và cả cuốn dựng thẳng dần về đúng chỗ. Tờ giấy cuối mang chính nội dung trang bên trái, nên khi lớp diễn được gỡ đi thì không thấy đổi gì.
   */
  function openBook(main) {
    const book = $('.guestbook-spread', main), host = $('.guestbook-leaf', book), left = $('#wishLeft', book)
    const single = matchMedia('(max-width: 620px)').matches
    // Trên điện thoại, mở bìa trực tiếp lên lời chúc đầu tiên.
    const OPEN = single ? 1650 : 2100, WAIT = single ? 180 : 420, LEAF = 1650, leaves = single ? 0 : 3
    let first = null, take = null
    // Bề rộng theo bố cục, vì cuốn sổ đang nghiêng và nhỏ lại một chút khi còn khép.
    const measure = () => parseFloat(getComputedStyle(left).width) || left.offsetWidth
    stage(book, () => {
      const cover = layer('fx-cover', host), front = make('div', 'fx-cover-front', cover), back = make('div', 'fx-cover-back', cover)
      make('i', 'fx-cover-edge', cover)
      make('b', '', front).textContent = window.WEDDING_DATA?.couple?.monogram ?? ''
      make('span', '', front).textContent = $('[data-bind="event.displayDate"]', main)?.textContent.trim() ?? ''
      const angle = single ? 128 : 180, time = { duration: OPEN, delay: WAIT, easing: single ? 'cubic-bezier(.38,0,.32,1)' : SWING, fill: 'both' }
      const motions = [
        cover.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-' + angle + 'deg)' }], time),
        front.animate([{ opacity: 0 }, { opacity: .5 }], { ...time, pseudoElement: '::after' }),
        back.animate([{ opacity: 1 }, { opacity: 1, offset: .42 }, { opacity: 0 }], { ...time, pseudoElement: '::after' })
      ]
      // Sổ một trang: bìa tan đi khi đã qua khỏi gáy.
      if (single) for (const side of cover.children) motions.push(side.animate([{ opacity: 1 }, { opacity: 1, offset: .56 }, { opacity: 0, offset: .8 }, { opacity: 0 }], time))
      // Các tờ giấy nối nhau lật theo bìa. Tờ trên cùng nằm cao nhất ở bên phải và thấp nhất ở bên trái.
      const blank = side => make('ul', 'guestbook-paper is-' + side), width = measure()
      first = { width }
      const turns = Array.from({ length: leaves }, (_, i) => {
        const under = i === leaves - 1 && !single ? Object.assign(left.cloneNode(true), { id: '', className: 'guestbook-paper is-left' }) : blank('left')
        return window.PageTurn.turn(host, { front: blank('right'), back: under, width, single, duration: LEAF, delay: WAIT + 430 + i * 270, lift: [(leaves - i) * .7, i * .7], quiet: i > 0 })
      })
      if (!single) first.pages = $$('.is-back .guestbook-paper', turns[leaves - 1].leaf)
      motions.push(...turns.flatMap(turn => turn.motions))
      const long = WAIT + 430 + (leaves - 1) * 270 + LEAF
      // Nửa bên trái chưa có gì cho tới khi bìa và các tờ giấy hạ xuống che kín nó.
      const half = { clipPath: 'inset(-90px -90px -90px 50%)' }
      const hidden = single ? [] : $$('.guestbook-cover, .wishes, .guestbook-mark', book).slice(0, 2).map(node => node.animate([half, half], { duration: long, fill: 'both' }))
      // Bóng của cuốn sổ khép hẹp bằng một nửa, và loang ra khi bìa đã ngả qua gáy.
      if (!single) hidden.push($('.guestbook-shadow', book).animate([{ transform: 'scaleX(.5)' }, { transform: 'scaleX(.5)', offset: .4 }, { transform: 'none' }], time))
      const settle = book.animate([{ translate: single ? '0 0' : '-25% 0', rotate: single ? 'x 6deg' : 'x 15deg', scale: single ? '.98' : '.95' }, { translate: '0 0', rotate: 'x 0deg', scale: '1' }],
        { duration: single ? OPEN : OPEN + 300, delay: single ? WAIT : WAIT - 120, easing: 'cubic-bezier(.5,.02,.18,1)', fill: 'both' })
      take = () => {
        cover.remove()
        for (const turn of turns) turn.remove()
        for (const motion of [...hidden, settle]) motion.cancel()
      }
      Promise.allSettled(motions.map(motion => motion.finished)).then(take)
      return [...motions, ...hidden, settle]
    }, () => {
      // Khách vừa xoay máy thì các tờ giấy đã đo sai cỡ: bỏ màn mở, để cuốn sổ mở sẵn.
      if (Math.abs(first.width - measure()) > 1) return take()
      // Lời chúc có thể vừa tải về sau lúc dựng.
      for (const page of first.pages ?? []) page.replaceChildren(...left.cloneNode(true).children)
      window.WeddingMusic?.cue('book', WAIT - 60)
    }, staged)
    // Các tờ giấy được dựng sẵn khi tay cuộn đang nghỉ, để không chen vào lúc khách kéo tới gần.
    const early = async () => {
      await wait(1600)
      while (performance.now() - scrolled < 350) await wait(200)
      arm(book)
    }
    early()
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
  function album(main) {
    const screen = $('#chapters', main)
    if (screen?.offsetHeight) stage(screen, () => window.LoveStory.unfold(screen), null, staged)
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
    for (const node of $$('.hero, .gift-art, .finale', main)) loops.observe(node)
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
    const rest = [titles, portraits, date, venue, forms, album, thanks, twinkle]
    // Vào thẳng một mục thì dựng ngay. Vừa mở thư thì đợi tấm ảnh bay về tới bìa rồi mỗi khung hình dựng một phần, để không khựng.
    if (!arriving) return rest.forEach(act => act(main))
    setTimeout(() => requestAnimationFrame(function next() {
      rest.shift()(main)
      if (rest.length) requestAnimationFrame(next)
    }), 1500)
  }

  return Object.freeze({ enter, rehearse, kindle, unveil, settled, VEIL })
})()
