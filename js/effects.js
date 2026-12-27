/*
 * Hiệu ứng riêng của từng phần thiệp. Mỗi phần là một cảnh:
 * - Bìa: tên hai bạn được viết ra bằng ánh sáng trên ảnh cổng có chiều sâu (js/gate.js).
 * - Cô dâu & Chú rể: hai ô cửa vòm mở ra, ánh sáng tràn qua khe cửa. Ngày cưới: khu vườn lên đèn, đèn trời bay lên.
 * - Địa điểm: đèn chùm hạ xuống rồi thắp sáng, màn lụa mở ra sảnh tiệc. Sổ lời chúc: cuốn sổ đang khép tự mở bìa.
 * - Album: một tấm ảnh lớn lật thành sáu tấm. Lời cảm ơn: vườn ngả hoàng hôn, dây đèn sáng dần, đôi chim câu bay về.
 * - Sang chương mới, hai sợi sáng lượn vào từ hai phía rồi gặp nhau dưới tiêu đề, nhành hồng vàng nở ra từ điểm gặp ấy.
 * - Vật nào chuyển động theo sức nặng của vật ấy, chậm và êm. Không nảy, không bung mạnh.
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
  // Cùng mốc với bố cục một cột của lời cảm ơn trong css.
  const narrow = window.matchMedia('(max-width: 820px)')
  // SILK: trôi về chỗ rồi lắng xuống. FLOW: vén lên, kéo ngang.
  const SILK = 'cubic-bezier(.22,.7,.2,1)'
  const FLOW = 'cubic-bezier(.5,.05,.2,1)'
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
  const watcher = bottom => new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) if (isIntersecting) begin(target)
  }, { rootMargin: '0px 0px -' + bottom + '% 0px' })
  const soon = watcher(11)
  // Tiêu đề chờ lên cao hơn một chút để khách thấy trọn hai sợi sáng gặp nhau.
  const titled = watcher(17)
  // Cảnh lớn chờ tới khi gần trọn cảnh nằm trong màn hình. Trên màn hình rộng các khung đều cao hơn nên chờ lâu hơn.
  const staged = watcher(phone.matches ? 32 : 46)
  const wide = watcher(phone.matches ? 42 : 60)
  function drop(node) {
    acts.delete(node)
    for (const observer of [near, soon, titled, staged, wide]) observer.unobserve(node)
  }
  /* eye là null khi hoạt cảnh được gọi bằng begin() từ nơi khác. */
  function stage(node, build, start, eye = soon) {
    if (!node) return
    if (acts.has(node)) return acts.get(node).push({ build, start })
    acts.set(node, [{ build, start }])
    near.observe(node)
    eye?.observe(node)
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

  /* Một vệt sáng lướt chậm qua khung ảnh. */
  function sheen(host, duration, delay) {
    const pane = layer('fx-sheen', host)
    const motion = make('i', '', pane).animate([{ transform: 'translateX(-110%)' }, { transform: 'translateX(250%)' }], { duration, delay, easing: 'cubic-bezier(.45,.1,.45,.95)', fill: 'both' })
    motion.onfinish = motion.oncancel = () => pane.remove()
    return motion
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

  /* Tâm và nửa bề rộng của nhành hồng vàng, tính từ góc trên bên trái của tiêu đề. Tiêu đề không có nhành thì trả về null. */
  function sprig(title) {
    const trim = getComputedStyle(title, '::after')
    if (!trim.content || trim.content === 'none' || trim.content === 'normal') return null
    const { width, height } = title.getBoundingClientRect()
    return { x: width / 2, y: height - parseFloat(getComputedStyle(title).paddingBottom) - parseFloat(trim.height) / 2, half: parseFloat(trim.width) / 2 }
  }

  // ---------- Tiêu đề ----------
  const MEET = 1250
  // Mỗi chương một tiếng rất khẽ, chỉ ở lần đầu khách tới và khi đang bật nhạc.
  const CUES = ['veil', 'gold', 'drift']
  let chapters = 0
  let lastPass = -Infinity
  /* Vừa nhảy xa bằng thanh điều hướng thì tấm lụa đã là màn chuyển cảnh, không thêm một lượt nữa. */
  function settled() { lastPass = performance.now() }
  async function greet(title) {
    if (still() || performance.now() - lastPass < 1500) return
    await wait(90)
    const { top, bottom } = title.getBoundingClientRect(), spot = sprig(title)
    // Khách đang lướt qua thật nhanh thì thôi.
    if (!spot || bottom < 0 || top > innerHeight) return
    settled()
    window.WeddingMusic?.cue(CUES[chapters++ % CUES.length])
    window.PetalsCanvas?.weave(title, spot.x, spot.y, MEET)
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
    // Đo hết rồi mới tách chữ, để trình duyệt không phải dàn lại trang sau mỗi tiêu đề.
    for (const title of $$('.section-title, #filmTitle', main).filter(node => !node.closest('.hero') && node.offsetHeight)) {
      const words = splitWords(title)
      stage(title, () => [
        ...words.map((word, i) => play(word, [{ opacity: 0, transform: 'translateY(14px)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], 1500, 40 + i * 110)),
        title.animate([{ opacity: 0, clipPath: 'inset(0 50%)', filter: 'brightness(1.6)' }, { opacity: 1, offset: .3 }, { opacity: 1, clipPath: 'inset(0 0)', filter: 'brightness(1)' }],
          { pseudoElement: '::after', duration: 1700, delay: MEET - 60, easing: SILK, fill: 'backwards' })
      ], () => greet(title), titled)
    }
  }

  // ---------- Bìa ----------
  /*
   * Lúc thư mở, hai sợi sáng rời miệng phong bì, lượn chéo qua nhau rồi mỗi sợi tìm tới tên một người.
   * Tới nơi thì chúng thành hai đầu bút trong cover(). (x, y) là miệng thư, spread là bề ngang phong bì, lead là thời gian còn lại tới lúc viết.
   */
  const WRITE = { lead: 950, first: 1400, next: 560, span: 1350 }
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
    // Tấm ảnh lùi rất chậm về đúng cỡ, sau đó thở nhẹ (CSS .hero.is-live .hero-photo).
    $('.hero-photo', hero).animate([{ scale: '1.09' }, {}], { duration: 6500, easing: 'cubic-bezier(.2,.6,.25,1)' })
    if (arriving) {
      const { lead, first, next, span } = WRITE
      for (const rule of $$('.gate-save .gate-rule', hero)) play(rule, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 1500, lead, FLOW)
      const save = $('.gate-save .gate-ink', hero), mark = $('.gate-mark', hero), amp = $('.hero-title .amp', hero)
      if (save) float(save, 1500, lead + 200, 5)
      names.forEach((name, i) => {
        ink(name, span, first + i * next)
        scribe(texts[i], span, first + i * next, { rose: Boolean(i), dust: 1.6 })
      })
      if (amp) play(amp, [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], 1300, first + next * 1.4)
      if (mark) {
        play(mark, [{ opacity: 0, transform: 'scale(.88)' }, { opacity: 1, transform: 'none' }], 1600, first + next + span * .7)
        for (const rule of $$('.gate-rule', mark)) play(rule, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 1500, first + next + span * .8, FLOW)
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
    }, arriving ? 5200 : 2600)
  }

  // ---------- Từng phần ----------
  /* Giữa phần tử, tính theo trang. */
  function middle(node, share = .5) {
    const { left, top, width, height } = node.getBoundingClientRect()
    return { x: left + scrollX + width / 2, y: top + scrollY + height * share, width, height }
  }
  /* Tan đi rồi tự gỡ khỏi trang. */
  function vanish(motion, node) {
    motion.onfinish = motion.oncancel = () => node.remove()
    return motion
  }

  /* Hai cánh cửa khép kín ô vòm: khe cửa sáng lên, hai cánh mở vào trong, ánh sáng tràn ra rồi dịu lại thành tấm ảnh. */
  const SWING = 'cubic-bezier(.5,.03,.22,1)'
  function doors(photo, delay) {
    const room = layer('fx-doors', photo), dawn = make('i', 'fx-doors-dawn', room)
    const leaves = ['is-left', 'is-right'].map(side => make('i', 'fx-door ' + side, room)), seam = make('i', 'fx-doors-seam', room)
    const time = { duration: 2700, delay: delay + 700, easing: SWING, fill: 'both' }
    return [
      seam.animate([{ opacity: 0, transform: 'scaleX(.3)' }, { opacity: 1, transform: 'scaleX(1)', offset: .5 }, { opacity: 0, transform: 'scaleX(9)' }], { duration: 1700, delay, easing: 'ease-in-out', fill: 'both' }),
      ...leaves.flatMap((leaf, i) => [
        leaf.animate([{ transform: 'rotateY(0deg)', opacity: 1 }, { opacity: 1, offset: .88 }, { transform: 'rotateY(' + (i ? -87 : 87) + 'deg)', opacity: 0 }], time),
        leaf.animate([{ opacity: 0 }, { opacity: .5 }], { ...time, pseudoElement: '::after' })
      ]),
      vanish(dawn.animate([{ opacity: 1 }, { opacity: 1, offset: .3 }, { opacity: 0 }], { duration: 3600, delay: delay + 700, easing: 'ease-in-out', fill: 'both' }), room)
    ]
  }

  /*
   * Đèn trời bay lên. Chiếc ở xa thì nhỏ, chậm, cất cánh từ phía chân trời; chiếc ở gần thì lớn và nhanh hơn.
   * Một nửa đang ở lưng trời sẵn và sáng dần lên, nửa còn lại cất cánh từ khu vườn, nên khách đứng ở đoạn nào cũng thấy.
   */
  function lanterns(host, amount, { far = 1.2, close = 4.6, low = 5, high = 32, top = 97, from = 0 } = {}) {
    const sky = layer('fx-lanterns', host)
    for (let i = 0; i < amount; i++) {
      const near = ((i + .5) / amount) ** 1.5, ground = high + (low - high) * near, long = 34 - near * 13
      const lamp = make('i', 'fx-lantern', sky)
      make('b', '', lamp).style.cssText = 'background-position:' + i % 3 * 50 + '% 0;--t:' + random(4.5, 7).toFixed(1) + 's'
      lamp.style.cssText = 'left:' + (from + (i * 61.8 + 9) % 100 * (1 - from / 100)).toFixed(1) + '%;bottom:' + ground.toFixed(1) + '%;--size:' + (far + (close - far) * near).toFixed(2) + 'rem;--rise:' + (top - ground).toFixed(1) +
        ';--x:' + random(-46, 46).toFixed(0) + 'px;--d:' + long.toFixed(1) + 's;--w:' + (i % 2 ? random(.2, 4) : -long * random(.1, .6)).toFixed(1) + 's;--o:' + (.72 + near * .28).toFixed(2)
    }
    return sky
  }

  /* Nét vàng chạy dọc viền cửa vòm, từ chân lên hai bên, gặp nhau ở đỉnh rồi dịu đi. */
  function traceArch(frame, photo, delay) {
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
      return play(path, [{ strokeDashoffset: 1.06 }, { strokeDashoffset: 0 }], 2300, delay, FLOW)
    })
    frame.append(svg)
    const fade = svg.animate([{ opacity: 1 }, { opacity: 1, offset: .68 }, { opacity: 0 }], { duration: 3800, delay, easing: 'linear', fill: 'both' })
    fade.onfinish = fade.oncancel = () => svg.remove()
    return [...strokes, fade]
  }
  function portraits(main) {
    for (const [i, card] of $$('.portrait', main).entries()) {
      const frame = $('.portrait-frame', card), photo = $('.portrait-photo', card), lag = i * 380
      stage(frame, () => {
        const spill = layer('fx-spill')
        frame.prepend(spill)
        return [...doors(photo, lag), ...traceArch(frame, photo, lag),
          vanish(spill.animate([{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none', offset: .4 }, { opacity: 0, transform: 'scale(1.12)' }], { duration: 4200, delay: lag + 700, easing: 'ease-in-out', fill: 'both' }), spill),
          ...$$('.portrait-bloom', card).map((bloom, n) => play(bloom, [{ opacity: 0, transform: 'scale(.9) rotate(' + (n ? 6 : -6) + 'deg)' }, { opacity: 1, transform: 'none' }], 1900, lag + 1500 + n * 260))]
      }, () => setTimeout(() => {
        if (still()) return
        const { x, y, width } = middle(photo, .62)
        window.PetalsCanvas?.shimmer(x, y, 16, { reach: width * .5, rise: 46 })
      }, lag + 1500), staged)
    }
    const amp = $('.portraits-amp', main)
    stage(amp, () => [play(amp, [{ opacity: 0, transform: 'scale(1.14)', filter: 'blur(5px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], 1700, 1000)])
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
    scene.classList.add('is-dusk')
    $('.date-garden.is-unlit', scene).after(layer('fx-night'))
    lanterns(scene, phone.matches ? 17 : 20, phone.matches ? { high: 27 } : { far: 1.5, close: 6.4 })
    sparks(scene, 13, phone.matches ? 28 : 42)
    const light = () => setTimeout(() => {
      window.WeddingMusic?.cue('lights')
      scene.classList.replace('is-dusk', 'is-lit')
      setTimeout(() => { $('.date-garden.is-unlit', scene).hidden = true }, 3800)
    }, 800)
    if (counting) stage(count, () => $$('.count-card', count).map((card, i) => float(card, 1400, i * 150, 14)), light)
    if (!calendar || calendar.closest('[hidden]')) return
    // Các ngày sáng lên thành một làn sóng chéo, từ góc trên bên trái xuống.
    const cells = $$('td:not(.is-day)', calendar).filter(cell => cell.textContent)
    stage(calendar, () => cells.map(cell => float(cell, 1000, 100 + (cell.cellIndex + cell.parentNode.rowIndex * 1.5) * 64, 7)), counting ? null : light)
    // Ngày cưới hiện ra sau cùng, hai quầng sáng lan chậm quanh dấu tim.
    const heart = $('.heart-day', calendar)
    if (!heart) return
    const rings = [0, 1].map(() => make('i', 'fx-ring', heart))
    stage(heart, () => [
      play(heart, [{ opacity: 0, transform: 'scale(1.45)', filter: 'blur(4px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], 1700, 900),
      ...rings.map((ring, i) => ring.animate([{ opacity: 0, transform: 'scale(.8)' }, { opacity: .85, offset: .22 }, { opacity: 0, transform: 'scale(2.7)' }], { duration: 2800, delay: 1500 + i * 800, easing: 'cubic-bezier(.2,.5,.3,1)' }))
    ])
  }
  function venue(main) {
    const swag = $('.theatre-swag', main), photo = $('.venue-photo', main)
    chandelier(main)
    if (!$('#dia-diem', main).hidden) {
      stage($('.theatre-view', main), () => [play(swag, [{ opacity: 0, transform: 'translateY(-10px) scale(.97)' }, { opacity: 1, transform: 'none' }], 1900, 80)])
    }
    if (!photo.hidden) {
      // Màn lụa gom nếp về hai bên, đèn sảnh sáng dần lên phía sau.
      stage(photo, () => {
        const hall = make('i', 'fx-hall', photo)
        return [
          vanish(hall.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 2600, delay: 1200, easing: 'ease-in-out', fill: 'both' }), hall),
          ...['is-left', 'is-right'].map((side, i) => {
            const drape = make('i', 'fx-drape ' + side, photo)
            return vanish(drape.animate([{ transform: 'none' }, { transform: 'scaleX(.3)', offset: .72 }, { transform: 'translateX(' + (i ? 32 : -32) + '%) scaleX(.2)' }],
              { duration: 3400, delay: 450, easing: SWING, fill: 'both' }), drape)
          })
        ]
      }, null, staged)
    }
    for (const [i, item] of $$('.schedule-item', main).entries()) {
      const art = $('.schedule-art', item)
      if (art) stage(item, () => [play(art, [{ opacity: 0, transform: 'translateY(9px) scale(.95)' }, { opacity: 1, transform: 'none' }], 1500, 140 + i * 190)])
    }
    const swatches = $('.swatches', main)
    stage(swatches, () => $$('.swatch-dot', swatches).map((dot, i) => float(dot, 1400, i * 180, 13)))
  }
  /* Đèn chùm hạ xuống khi còn tối, đung đưa nhẹ một nhịp rồi các ngọn nến cùng sáng. */
  const CANDLES = [[.05, .565], [.12, .6], [.18, .555], [.24, .29], [.33, .57], [.34, .28], [.65, .27], [.66, .57], [.75, .29], [.82, .555], [.88, .6], [.94, .565]]
  function chandelier(main) {
    const host = $('.chandelier', main), lamp = $('img', host)
    const spark = ([x, y], size) => {
      const box = lamp.getBoundingClientRect()
      window.PetalsCanvas?.glint(box.left + scrollX + box.width * x, box.top + scrollY + box.height * y, size)
    }
    const LIT = 2300
    stage(host, () => {
      const unlit = lamp.cloneNode()
      unlit.className = 'is-unlit'
      host.append(unlit)
      return [
        play(host, [{ opacity: 0, transform: 'translateY(-48%)' }, { opacity: 1, offset: .3 }, { opacity: 1, transform: 'none' }], 2900),
        host.animate([{ rotate: '0deg' }, { rotate: '1.7deg', offset: .22 }, { rotate: '-1.1deg', offset: .48 }, { rotate: '.5deg', offset: .74 }, { rotate: '0deg' }], { duration: 6200, delay: 1200, easing: 'ease-in-out' }),
        host.animate([{ opacity: 0, transform: 'scale(.55)' }, { opacity: 1, transform: 'none' }], { pseudoElement: '::before', duration: 2400, delay: LIT, easing: SILK, fill: 'backwards' }),
        vanish(unlit.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1500, delay: LIT, easing: 'ease-in-out', fill: 'both' }), unlit)
      ]
    }, () => {
      window.WeddingMusic?.cue('lights', LIT)
      CANDLES.forEach((candle, i) => setTimeout(() => { if (!still()) spark(candle, 22) }, LIT + 120 + i * 90))
      setInterval(() => {
        const { top, bottom } = lamp.getBoundingClientRect()
        if (bottom > 0 && top < innerHeight && !still()) spark(CANDLES[Math.floor(Math.random() * CANDLES.length)], random(13, 20))
      }, 900)
    }, staged)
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
        back.animate([{ opacity: 0 }, { opacity: 0, offset: upright }, { opacity: 1, offset: upright }, { opacity: 1, offset: .88 }, { opacity: single ? 0 : 1 }], time)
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
      stage(form, () => Array.from(form.children).filter(node => !node.hidden).map((node, i) => float(node, 1100, 80 + i * 80, 11)))
    }
    openBook(main)
  }
  function story(main) {
    const strip = $('.story', main), ribbon = $('.story-ribbon', main)
    // Chỉ các mốc đang trong khung nhìn mới có hiệu ứng. Mốc còn khuất bên phải đứng sẵn đủ hình, để khách
    // kéo ngang tới đâu thấy ảnh ngay tới đó, không phải chờ.
    stage(strip, () => [
      play(ribbon, [{ clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% 0 -20% 0)' }], 2100, 0, FLOW),
      ...$$('.milestone', strip).filter(item => item.getBoundingClientRect().left < innerWidth).flatMap((item, i) => {
        const photo = $('.milestone-photo', item), node = $('.milestone-node', item), way = i % 2 ? 1 : -1
        // Ảnh hiện dần từ giấy trắng, như tấm ảnh lấy liền từ chiếc máy My đang cầm.
        const blank = photo && !photo.matches('.is-drawn') && make('i', 'fx-develop', photo)
        return [
          blank && vanish(blank.animate([{ opacity: 1 }, { opacity: .8, offset: .35 }, { opacity: 0 }], { duration: 3600, delay: 700 + i * 260, easing: 'ease-in-out', fill: 'both' }), blank),
          // Ảnh hạ xuống dải lụa, đưa nhẹ một nhịp rồi yên.
          photo && play(photo, [{ transformOrigin: '50% 0', opacity: 0, transform: 'translateY(-16px) rotate(' + 2.2 * way + 'deg)' }, { opacity: 1, offset: .35 },
            { transformOrigin: '50% 0', transform: 'translateY(0) rotate(' + -.8 * way + 'deg)', offset: .64 }, { transformOrigin: '50% 0', transform: 'none' }], 2400, 160 + i * 180, 'ease-in-out'),
          node && play(node, [{ opacity: 0, transform: 'scale(.86) rotate(' + -7 * way + 'deg)' }, { opacity: 1, transform: 'none' }], 1600, 620 + i * 180)
        ]
      })
    ])
  }
  /*
   * Sáu ô ảnh đầu tiên ghép thành một tấm ảnh lớn, rồi lần lượt lật sang ảnh của mình thành một làn sóng chéo.
   * js/invitation.js ghi tấm ảnh lớn vào data-spread. Khách bấm vào ô nào lúc nào cũng mở đúng ảnh của ô đó.
   */
  function mosaic(gallery) {
    const tiles = $$('.gallery-item', gallery), { spread, spreadAt } = gallery.dataset
    if (!spread || tiles.length !== 6) return []
    const boxes = tiles.map(tile => tile.getBoundingClientRect())
    const left = Math.min(...boxes.map(box => box.left)), top = Math.min(...boxes.map(box => box.top))
    const width = Math.max(...boxes.map(box => box.right)) - left, height = Math.max(...boxes.map(box => box.bottom)) - top
    const turn = degrees => 'perspective(900px) rotateY(' + degrees + 'deg)'
    return tiles.flatMap((tile, i) => {
      const box = boxes[i], sheet = $('.gallery-sheet', tile), slice = make('i', 'fx-slice', sheet)
      slice.style.cssText = 'background-image:url("' + new URL(spread, document.baseURI).href + '");background-size:' + width + 'px auto;background-position:' + (left - box.left) + 'px ' + (top - box.top - (width * 1.5 - height) * spreadAt) + 'px'
      const time = { duration: 1500, delay: 1500 + Math.round((box.left - left) / box.width + (box.top - top) / box.height * 1.3) * 230, easing: 'cubic-bezier(.5,.05,.3,1)' }
      return [
        sheet.animate([{ transform: turn(0) }, { transform: turn(90), offset: .5 }, { transform: turn(-90), offset: .5 }, { transform: turn(0) }], time),
        vanish(slice.animate([{ opacity: 1 }, { opacity: 1, offset: .5 }, { opacity: 0, offset: .5 }, { opacity: 0 }], { ...time, fill: 'both' }), slice)
      ]
    })
  }
  function album(main) {
    const gallery = $('#gallery', main), film = $('.film-frame', main), details = $('.photo-details-film', main)
    stage(gallery, () => mosaic(gallery), null, wide)
    stage(gallery, () => [sheen(gallery, 2600, gallery.dataset.spread ? 200 : 700)])
    // Màn ảnh mở ra từ một dải sáng ngang, như lúc rạp bắt đầu chiếu.
    stage(film, () => film ? ['is-top', 'is-bottom'].map((side, i) => {
      const bar = make('i', 'fx-reel ' + side, film)
      return vanish(bar.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(' + (i ? 3 : -3) + '%)', offset: .25 }, { transform: 'translateY(' + (i ? 101 : -101) + '%)' }], { duration: 2800, delay: 350, easing: SWING, fill: 'both' }), bar)
    }) : [], null, staged)
    stage(details, () => $$('img', details).map((image, i) => float(image, 1500, i * 170, 14)))
  }
  function thanks(main) {
    const scene = $('#loi-cam-on', main), content = $('.finale-content', scene), word = $('.eyebrow', scene)
    // Ảnh vẫn chìm mờ vào nền. Cánh hoa rơi do js/scenes.js rắc.
    const scenery = $('.finale-scenery', scene), strings = new Image(1400, 460), doves = $$('.finale-dove', scenery)
    for (const light of ['fx-dusk', 'fx-glow']) layer(light, $('.finale-media', scene))
    strings.className = 'fx-strings'
    strings.alt = ''
    strings.loading = 'lazy'
    strings.src = './assets/generated/scene-strings.webp'
    scenery.prepend(strings)
    // Đèn trời chỉ bay trên phần ảnh, không bay qua chữ.
    lanterns(scenery, phone.matches ? 7 : 9, narrow.matches ? { far: 1, close: 2.7, low: 20, high: 36, top: 60 } : { far: 1, close: 3.4, low: 24, high: 46, from: 46 })
    sparks(scene, 12, 60)
    // Đôi chim câu lượn về từ hai phía, vỗ cánh chậm dần rồi đậu lại giữa không trung.
    const flights = doves.map((dove, i) => {
      const side = i ? 1 : -1, path = [[72, 15, .5], [44, -4, .66], [20, -9, .84], [5, -3, .96], [0, 0, 1]]
      return dove.animate(path.map(([x, y, size], n) => ({ translate: side * x + 'vw ' + y + 'vh', scale: String(size), opacity: n ? 1 : 0 })), { duration: 4600, delay: 1500 + i * 700, easing: 'cubic-bezier(.2,.5,.25,1)', fill: 'both' })
    })
    for (const flight of flights) flight.pause()
    stage(content, () => [ink(word, 2700, 200), ...flights], () => {
      scene.classList.add('is-lit')
      if (still()) return
      settled()
      window.WeddingMusic?.cue('shimmer', 600)
      scribe(word, 2700, 200, { on: content, weight: 1.3, dust: 2 })
    }, null)
    // js/scenes.js báo lúc khách đọc tới, để chữ, câu cảm ơn, chiếc nơ và tên hai bạn đi chung một nhịp.
    if (scene.classList.contains('is-signed')) begin(content)
    else scene.addEventListener('signed', () => begin(content), { once: true })
  }

  // ---------- Nối vào thiệp ----------
  /* Trong lúc khách đọc, thỉnh thoảng một tia lấp lánh hiện lên ở tên hai bạn hay nhành vàng đang nằm trong khung nhìn. */
  function twinkle(main) {
    const spots = new Set()
    const eye = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) spots[isIntersecting ? 'add' : 'delete'](target)
    }, { threshold: .6 })
    for (const node of $$('.section-title, #filmTitle, .hero-title .name-text, .finale .eyebrow', main)) eye.observe(node)
    setInterval(() => {
      const node = Array.from(spots)[Math.floor(Math.random() * spots.size)]
      if (!node || still()) return
      const branch = node.matches('.section-title, #filmTitle')
      const spot = branch ? sprig(node) : null, box = node.getBoundingClientRect()
      if (branch && !spot) return
      const x = spot ? spot.x + random(-.9, .9) * spot.half : box.width * random(.04, .96)
      const y = spot ? spot.y + random(-4, 4) : box.height * random(.3, .7)
      window.PetalsCanvas?.glint(box.left + scrollX + x, box.top + scrollY + y, random(11, 17))
    }, 1500)
  }

  /* Tải trước tranh của các cảnh khi khách còn đang xem bìa, để tới nơi là có ngay. */
  function fetchArt() {
    for (const name of ['doors', 'lanterns', 'chandelier', 'curtain', 'strings', 'guestbook-cover-tall']) {
      const image = new Image()
      image.fetchPriority = 'low'
      image.src = './assets/generated/scene-' + name + '.webp'
    }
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
    cover(main, arriving)
    setTimeout(fetchArt, arriving ? 3500 : 300)
    const rest = [titles, portraits, date, venue, forms, story, album, thanks, twinkle]
    // Vào thẳng một mục thì dựng ngay. Vừa mở thư thì mỗi khung hình dựng một phần, để tấm ảnh bay về bìa không bị khựng.
    if (!arriving) return rest.forEach(act => act(main))
    requestAnimationFrame(function next() {
      rest.shift()(main)
      if (rest.length) requestAnimationFrame(next)
    })
  }

  return Object.freeze({ enter, kindle, unveil, settled, VEIL })
})()
