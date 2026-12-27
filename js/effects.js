/*
 * Hiệu ứng riêng của từng phần thiệp, cùng một chất liệu: ánh sáng, voan mỏng và chỉ vàng.
 * - Mọi thứ sáng dần lên và trôi nhẹ về chỗ. Không nảy, không xoay, không bung mạnh.
 * - Sang chương mới, hai sợi sáng lượn vào từ hai phía rồi gặp nhau dưới tiêu đề, nhành hồng vàng nở ra từ điểm gặp ấy.
 *   Tên hai bạn và chữ "Thank you" được viết ra bằng ánh sáng, ảnh chân dung hiện ra khi lớp voan được vén lên.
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
  function drop(node) {
    acts.delete(node)
    for (const observer of [near, soon, titled]) observer.unobserve(node)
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
        // Tấm voan phủ ô cửa rồi được vén lên, như khăn voan của cô dâu.
        const voile = layer('fx-voile', photo)
        const lift = voile.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .5 }, { transform: 'translateY(-102%)', opacity: .7 }], { duration: 2500, delay: lag + 260, easing: FLOW, fill: 'both' })
        lift.onfinish = lift.oncancel = () => voile.remove()
        return [lift, float($('.portrait-back', card), 1700, lag + 200, 16), ...traceArch(frame, photo, lag + 300),
          ...$$('.portrait-bloom', card).map((bloom, n) => play(bloom, [{ opacity: 0, transform: 'scale(.9) rotate(' + (n ? 6 : -6) + 'deg)' }, { opacity: 1, transform: 'none' }], 1900, lag + 1100 + n * 260))]
      })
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
    if (!$('#dia-diem', main).hidden) {
      stage($('.theatre-view', main), () => [play(swag, [{ opacity: 0, transform: 'translateY(-10px) scale(.97)' }, { opacity: 1, transform: 'none' }], 1900, 80)])
    }
    if (!photo.hidden) {
      // Hai rèm voan mở dần sang hai bên.
      stage(photo, () => ['is-left', 'is-right'].map((side, i) => {
        const drape = make('i', 'fx-drape ' + side, photo)
        const motion = drape.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .5 }, { transform: 'translateX(' + (i ? 104 : -104) + '%) scaleX(.82)', opacity: .5 }],
          { duration: 2700, delay: 300, easing: FLOW, fill: 'both' })
        motion.onfinish = motion.oncancel = () => drape.remove()
        return motion
      }))
    }
    for (const [i, item] of $$('.schedule-item', main).entries()) {
      const art = $('.schedule-art', item)
      if (art) stage(item, () => [play(art, [{ opacity: 0, transform: 'translateY(9px) scale(.95)' }, { opacity: 1, transform: 'none' }], 1500, 140 + i * 190)])
    }
    const swatches = $('.swatches', main)
    stage(swatches, () => $$('.swatch-dot', swatches).map((dot, i) => float(dot, 1400, i * 180, 13)))
  }
  function forms(main) {
    for (const form of $$('#rsvpForm, #wishForm', main)) {
      stage(form, () => Array.from(form.children).filter(node => !node.hidden).map((node, i) => float(node, 1100, 80 + i * 80, 11)))
    }
    const book = $('.guestbook-spread', main)
    stage(book, () => [play(book, [{ rotate: 'x 12deg', scale: '.97' }, { rotate: 'x 0deg', scale: '1' }], 1900)])
  }
  function story(main) {
    const strip = $('.story', main), ribbon = $('.story-ribbon', main)
    // Chỉ các mốc đang trong khung nhìn mới có hiệu ứng. Mốc còn khuất bên phải đứng sẵn đủ hình, để khách
    // kéo ngang tới đâu thấy ảnh ngay tới đó, không phải chờ.
    stage(strip, () => [
      play(ribbon, [{ clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% 0 -20% 0)' }], 2100, 0, FLOW),
      ...$$('.milestone', strip).filter(item => item.getBoundingClientRect().left < innerWidth).flatMap((item, i) => {
        const photo = $('.milestone-photo', item), node = $('.milestone-node', item), way = i % 2 ? 1 : -1
        return [
          // Ảnh hạ xuống dải lụa, đưa nhẹ một nhịp rồi yên.
          photo && play(photo, [{ transformOrigin: '50% 0', opacity: 0, transform: 'translateY(-16px) rotate(' + 2.2 * way + 'deg)' }, { opacity: 1, offset: .35 },
            { transformOrigin: '50% 0', transform: 'translateY(0) rotate(' + -.8 * way + 'deg)', offset: .64 }, { transformOrigin: '50% 0', transform: 'none' }], 2400, 160 + i * 180, 'ease-in-out'),
          node && play(node, [{ opacity: 0, transform: 'scale(.86) rotate(' + -7 * way + 'deg)' }, { opacity: 1, transform: 'none' }], 1600, 620 + i * 180)
        ]
      })
    ])
  }
  function album(main) {
    // Từng ảnh hiện lên bằng js/scenes.js. Ở đây chỉ thêm một vệt sáng lướt chung qua cả bộ ảnh, để ba cột trông như một bức.
    const gallery = $('#gallery', main), film = $('.film-frame', main), details = $('.photo-details-film', main)
    stage(gallery, () => [sheen(gallery, 3200, 700)])
    stage(film, () => [sheen(film, 2800, 700)])
    stage(details, () => $$('img', details).map((image, i) => float(image, 1500, i * 170, 14)))
  }
  function thanks(main) {
    const scene = $('#loi-cam-on', main), content = $('.finale-content', scene), word = $('.eyebrow', scene)
    // Ảnh vẫn chìm mờ vào nền. Chỉ thêm chữ được viết ra và đốm sáng; cánh hoa rơi do js/scenes.js rắc.
    sparks(scene, 12, 60)
    stage(content, () => [ink(word, 2700, 200)], () => {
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
