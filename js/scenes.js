/*
 * Chuyển cảnh của thiệp cưới: nền lụa đổi sắc theo từng mục, nội dung nhẹ nhàng hiện lên, nhảy giữa các mục.
 * Hiệu ứng riêng của từng phần (tiêu đề, bướm, cánh hoa, rèm, đèn lồng) nằm trong js/effects.js.
 * - Mỗi phần chạy một lần. Không cảnh nào giữ màn hình hay chạy theo tay cuộn.
 * - Chỉ dùng transform và opacity nên trình duyệt tự chạy trên GPU; xong thì trả lại phần tử như chưa có gì.
 * - Khách vuốt thật nhanh hoặc liên kết có ?calm=1 thì nội dung hiện ngay, không phải chờ.
 * - File này chỉ thêm lớp trình bày. Nội dung và thứ tự mục do js/invitation.js quyết định.
 */
'use strict';
window.InvitationScenes = (() => {
  const $ = (selector, root = document) => root.querySelector(selector)
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector))
  const reduced = window.MotionChoice
  const phone = window.matchMedia('(max-width: 720px)')
  const tall = window.matchMedia('(max-width: 720px), (max-width: 1024px) and (orientation: portrait)')
  // Chỉ dùng cho bố cục. Hiệu ứng giống nhau trên mọi thiết bị.
  const compact = window.matchMedia('(max-width: 1024px), (pointer: coarse)')
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  const OUT = 'cubic-bezier(.19,.84,.24,1)'
  const SOFT = 'cubic-bezier(.45,.05,.2,1)'

  function make(tag, className) {
    const node = document.createElement(tag)
    if (className) node.className = className
    return node
  }

  // ---------- Nền lụa ----------
  /* Mỗi sắc là một góc, một quầng sáng và năm mốc màu. CSS và WebGL cùng đọc bảng này nên luôn khớp nhau. */
  const TONES = {
    dawn: { angle: 118, glow: [.5, .46, .46, .9], stops: [['#f6dfde', 0], ['#fcf0ed', .3], ['#fffaf6', .48], ['#dfebf6', .8], ['#c6dced', 1]] },
    dawnTall: { angle: 180, glow: [.5, .74, .6, 1], stops: [['#d7e6f3', 0], ['#eef4f9', .3], ['#fffbf8', .58], ['#fbeeec', .8], ['#f5dcdd', 1]] },
    letter: { angle: 152, glow: [.5, .5, .6, .7], stops: [['#f5dadb', 0], ['#fbebe8', .26], ['#fffaf6', .5], ['#e6eff8', .76], ['#cbdfef', 1]] },
    blush: { angle: 164, glow: [.7, .24, .5, .6], stops: [['#fcf0ec', 0], ['#f8e0e0', .34], ['#f5d9db', .55], ['#efe0ea', .78], ['#d4e2f1', 1]] },
    sky: { angle: 196, glow: [.32, .3, .5, .6], stops: [['#c5dbec', 0], ['#d6e6f3', .3], ['#e6f0f8', .55], ['#f7ecec', .8], ['#f4dadc', 1]] },
    pearl: { angle: 138, glow: [.5, .42, .6, .8], stops: [['#d9e7f3', 0], ['#f2f6fa', .28], ['#fffbf7', .5], ['#fbeeeb', .76], ['#f3d8da', 1]] }
  }
  const SECTIONS = {
    hero: ['dawn', 1], 'loi-moi': ['letter', .7], couple: ['blush', .75], 'ngay-cuoi': ['sky', .55], 'lich-trinh': ['pearl', .4],
    rsvp: ['blush', .5], gift: ['blush', .6], 'so-loi-chuc': ['letter', .5], story: ['sky', .6], 'chuyen-chung-minh': ['sky', .6], album: ['pearl', .35],
    film: ['blush', .5], 'loi-cam-on': ['dawn', 1]
  }
  const look = name => TONES[name === 'dawn' && tall.matches ? 'dawnTall' : name]
  function gradient({ angle, glow: [x, y, reach, strength], stops }) {
    return 'radial-gradient(ellipse ' + reach * 100 + '% ' + reach * 80 + '% at ' + x * 100 + '% ' + y * 100 + '%, rgba(255,255,255,' + strength * .8 + '), rgba(255,255,255,0)),' +
      'linear-gradient(' + angle + 'deg,' + stops.map(([color, mark]) => color + ' ' + mark * 100 + '%').join(',') + ')'
  }

  let backdrop, veil, tone
  function dressBackdrop(main) {
    backdrop = $('#backdrop')
    veil = $('#pageVeil')
    for (const name of new Set(Object.values(SECTIONS).map(([value]) => value))) {
      const layer = make('i')
      layer.dataset.tone = name
      layer.style.background = gradient(look(name))
      backdrop.prepend(layer)
    }
    $('#hero', main).style.setProperty('--dawn', gradient(look('dawn')))
    setTone('dawn')
  }
  function setTone(name) {
    if (tone === name) return
    tone = name
    for (const layer of $$('i', backdrop)) layer.classList.toggle('is-on', layer.dataset.tone === name)
    if (silky) window.SilkCanvas?.tint(look(name), 1.7)
  }
  function followTones(main) {
    const middle = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue
        const [name, density] = SECTIONS[target.id] ?? SECTIONS[target.dataset.invitationSection] ?? SECTIONS['loi-moi']
        setTone(name)
        window.PetalsCanvas?.setDensity(density)
      }
    }, { rootMargin: '-50% 0px -50% 0px' })
    for (const scene of main.children) if (!scene.hidden) middle.observe(scene)
  }

  // ---------- Hiện lên khi cuộn tới ----------
  const RISING = '.letter, .section .eyebrow, .portrait, .big-date, .countdown-wrap, .calendar-card, .venue-card, ' +
    '.event-agenda > .card-title, .schedule-item, .dress-code .card-title, .swatches, .dress-note, .rsvp-heading .lead, .rsvp-grid, ' +
    '.guestbook-spread, .wish-desk, .gifting, .milestone, .media-collections, .gallery-item, .media-more, #filmTitle, .film-card, ' +
    '.photo-details-film, .finale .lead'
  // Ảnh nằm trong khung cắt mép thì lùi nhẹ về đúng cỡ trong lúc khung hiện lên.
  const FRAMED = '.portrait-photo img, .venue-photo img, .gallery-sheet img, .film-frame img'
  const waiting = new Map()
  const done = new WeakSet()
  let near, inside
  let speed = 0
  let lastY = 0
  let lastTime = 0

  /* Dựng sẵn khung hình đầu khi phần tử còn ở dưới màn hình, để lúc lọt vào không phải vẽ gấp. */
  function arm(node) {
    if (done.has(node) || waiting.has(node)) return
    const motions = [node.animate([{ opacity: 0, transform: 'translateY(24px)' }, {}], { duration: 1050, easing: OUT, fill: 'backwards' })]
    for (const photo of $$(FRAMED, node)) {
      const size = parseFloat(getComputedStyle(photo).scale) || 1
      motions.push(photo.animate([{ scale: String(size * 1.08) }, { scale: String(size) }], { duration: 1900, easing: OUT, fill: 'backwards' }))
    }
    for (const motion of motions) motion.pause()
    waiting.set(node, motions)
  }
  function settle(node) {
    near?.unobserve(node)
    inside?.unobserve(node)
    done.add(node)
    const motions = waiting.get(node) ?? []
    waiting.delete(node)
    return motions
  }
  function show(node, delay) {
    arm(node)
    for (const motion of settle(node)) {
      motion.effect.updateTiming({ delay })
      motion.play()
    }
  }
  function skip(node) {
    for (const motion of settle(node)) motion.cancel()
  }
  function watch(nodes) {
    near ??= new IntersectionObserver(entries => {
      for (const { target, isIntersecting, boundingClientRect } of entries) {
        if (!isIntersecting) continue
        // Phần đã ở phía trên thì khách đang cuộn ngược lên, không diễn lại.
        if (boundingClientRect.top < 0) skip(target)
        else arm(target)
      }
    }, { rootMargin: '0px 0px 80% 0px' })
    inside ??= new IntersectionObserver(entries => {
      const hurried = speed > 4.5 && performance.now() - lastTime < 120
      let turn = 0
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting || done.has(target)) continue
        if (hurried) skip(target)
        else show(target, Math.min(turn++, 5) * 110)
      }
    }, { rootMargin: '0px 0px -8% 0px' })
    // Đo hết rồi mới dựng, để trình duyệt chỉ tính bố cục một lần.
    const spots = nodes.map(node => [node, node.getBoundingClientRect()])
    for (const [node, box] of spots) {
      // Thẻ còn khuất bên phải dải ảnh vuốt ngang thì để yên.
      if (!box.width || box.left >= window.innerWidth) continue
      if (box.top >= 0 && box.top < window.innerHeight * 1.8) arm(node)
      near.observe(node)
      inside.observe(node)
    }
  }
  function trackSpeed() {
    const now = performance.now()
    const y = window.scrollY
    if (now > lastTime) speed = Math.abs(y - lastY) / (now - lastTime)
    lastY = y
    lastTime = now
  }
  /* Ảnh vừa được khách gọi ra (đổi bộ ảnh, xem tất cả) thì hiện lên ngay. */
  function restack(gallery) {
    if (!on) return
    $$('.gallery-item', gallery).forEach((tile, i) => { if (i < 9) show(tile, Math.min(i, 5) * 60) })
  }

  /* Lời cảm ơn: tên hai bạn được viết ra khi khách đọc tới. */
  function sign(scene) {
    const content = $('.finale-content', scene)
    if (!content || scene.closest('[hidden]')) return
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      observer.disconnect()
      scene.classList.add('is-signed')
      window.PetalsCanvas?.shower(phone.matches ? 54 : 90)
    }, { threshold: .4 })
    observer.observe(content)
  }

  // ---------- Dựng ----------
  let on = false
  let silky = false
  function dress(main) {
    on = !reduced.matches
    main.classList.toggle('is-animated', on)
    if (!on) for (const node of [...waiting.keys()]) skip(node)
  }
  function enter(main, arriving) {
    if (!arriving) setTone('dawn')
    followTones(main)
    setTimeout(() => {
      silky = true
      window.SilkCanvas?.lay($('.backdrop-silk', backdrop), look(tone), 2400)
    }, arriving ? 3200 : 0)
    sign($('#loi-cam-on', main))
    if (!on) return
    // Hiệu ứng lặp chỉ chạy khi đang được nhìn thấy, để máy nghỉ trong lúc khách đọc phần khác.
    const loops = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) target.classList.toggle('is-live', isIntersecting)
    })
    for (const node of $$('.hero-cue, .calendar-card, .film-card', main)) loops.observe(node)
    window.addEventListener('scroll', trackSpeed, { passive: true })
    // Phần tử nằm trong một phần tử khác cũng hiện lên thì đi cùng phần tử ngoài.
    watch($$(RISING, main).filter(node => !node.parentElement.closest(RISING)))
  }

  // ---------- Nhảy tới một mục ----------
  function landing(target) {
    // Chừa chỗ cho thanh điều hướng và nút nhạc ở mép trên, để tiêu đề mục không bị che.
    const room = target.id === 'main' ? 0 : Math.max(0, 76 - parseFloat(getComputedStyle(target).paddingTop))
    return Math.max(0, target.getBoundingClientRect().top + window.scrollY - room)
  }
  let travelling = false
  /* Gần thì trượt tới; xa thì một tấm lụa kéo ngang màn hình rồi mở ra ở mục mới, không bắt khách nhìn cả trang chạy qua. */
  async function travel(target) {
    const top = landing(target)
    const distance = Math.abs(top - window.scrollY)
    if (!on || distance < window.innerHeight * 1.4) {
      window.scrollTo({ top, behavior: on ? 'smooth' : 'instant' })
      return
    }
    if (travelling) return
    travelling = true
    const silk = $('i', veil), way = top > window.scrollY ? 1 : -1
    const pull = (from, to, duration, easing) => silk.animate([{ transform: 'translateY(' + from * way + '%)' }, { transform: 'translateY(' + to * way + '%)' }], { duration, easing, fill: 'both' })
    veil.style.visibility = 'visible'
    window.WeddingMusic?.cue('veil')
    const cover = pull(112, 0, 420, 'cubic-bezier(.5,.05,.3,1)')
    await cover.finished.catch(() => {})
    window.InvitationEffects?.settled()
    window.scrollTo({ top, behavior: 'instant' })
    // Đợi hai khung hình cho mục mới kịp bày ra dưới tấm lụa.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const open = pull(0, -112, 640, 'cubic-bezier(.6,0,.3,1)')
    cover.cancel()
    await open.finished.catch(() => {})
    open.cancel()
    veil.style.visibility = ''
    travelling = false
  }

  // ---------- Xem tiếp ----------
  /* Mỗi chạm đưa khách tới đúng phần kế tiếp, để không phải kéo dò. */
  const STOPS = '#main > section, #main > footer, .couple-intro, .event-agenda, .wish-desk, .media-films'
  function next(main) {
    const line = window.scrollY + window.innerHeight * .3
    const stop = $$(STOPS).filter(node => node.offsetParent && landing(node) > line)
      .sort((a, b) => landing(a) - landing(b))[0]
    travel(stop ?? main)
  }
  function leadOn(main) {
    const button = $('#nextScene')
    for (const node of [button, $('#heroCue')]) node.addEventListener('click', () => next(main))
    const closing = $('#loi-cam-on', main)
    new IntersectionObserver(([entry]) => {
      button.classList.toggle('is-last', entry.isIntersecting)
      button.setAttribute('aria-label', entry.isIntersecting ? 'Về đầu thiệp' : 'Xem phần tiếp theo')
      // Cùng mốc 30% màn hình với next(): qua mốc này là hết phần để xem tiếp.
    }, { rootMargin: '0px 0px -70% 0px' }).observe(closing)
  }
  function guide(main) {
    document.addEventListener('click', event => {
      const anchor = event.target.closest?.('a[href^="#"]')
      if (!anchor || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return
      const id = anchor.getAttribute('href').slice(1)
      const target = id && document.getElementById(id)
      if (!target || target !== main && !main.contains(target)) return
      event.preventDefault()
      // Khung xem trước trong trang quản lý không cho đổi địa chỉ, bỏ qua là đủ.
      try { window.history.replaceState(window.history.state, '', '#' + id) } catch {}
      travel(target)
      if (!target.hasAttribute('tabindex')) target.tabIndex = -1
      target.focus({ preventScroll: true })
    })
  }

  // ---------- Gửi thư ----------
  let festive
  function celebrate() {
    document.body.classList.add('is-festive')
    clearTimeout(festive)
    festive = setTimeout(() => document.body.classList.remove('is-festive'), 6500)
  }
  /* Thẻ hồi đáp chui vào phong bì, nắp gập xuống, dấu sáp đóng lên rồi thư bay đi cùng cánh hoa. */
  async function mailReply(card, cheer) {
    if (!on) return
    const flight = make('div', 'reply-flight')
    flight.setAttribute('aria-hidden', 'true')
    for (const name of ['back', 'lining', 'card', 'pocket', 'shade', 'flap', 'seal']) flight.append(make('i', 'reply-' + name))
    card.append(flight)
    const part = name => $('.reply-' + name, flight)
    const play = (node, frames, duration, delay = 0, easing = SOFT) => node.animate(frames, { duration, delay, easing, fill: 'both' })
    const hinge = { duration: 620, delay: 980, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'both' }
    card.classList.add('is-mailing')
    if (cheer) celebrate()
    play(flight, [{ opacity: 0, transform: 'translateY(40px) scale(.92)' }, { opacity: 1, transform: 'none' }], 460, 0, OUT)
    play(part('card'), [{ transform: 'translateY(-84%)' }, { transform: 'translateY(-90%)', offset: .25 }, { transform: 'none' }], 940, 160)
    // Đổi mặt nắp thư lúc nắp dựng thẳng đứng, giống lúc mở phong bì.
    part('lining').animate([{ transform: 'none', opacity: 1 }, { transform: 'rotateX(-90deg)', opacity: 1, offset: .5 },
      { transform: 'rotateX(-90deg)', opacity: 0, offset: .5 }, { transform: 'rotateX(-180deg)', opacity: 0 }], hinge)
    part('flap').animate([{ transform: 'rotateX(180deg)', opacity: 0 }, { transform: 'rotateX(90deg)', opacity: 0, offset: .5 },
      { transform: 'rotateX(90deg)', opacity: 1, offset: .5 }, { transform: 'rotateX(0deg)', opacity: 1 }], hinge)
    play(part('shade'), [{ opacity: 0 }, { opacity: 1 }], 400, 1240)
    play(part('seal'), [{ opacity: 0, transform: 'scale(2.4) rotate(-20deg)' }, { opacity: 1, transform: 'none' }], 340, 1540, 'cubic-bezier(.5,0,.8,.6)')
    play(flight, [{ rotate: '0deg', scale: '1' }, { rotate: '-1.4deg', scale: '.97' }, { rotate: '0deg', scale: '1' }], 300, 1860, 'ease-out')
    await wait(2080)
    if (cheer) window.PetalsCanvas?.burstFrom(flight, 44, { power: .95, spread: .8 })
    const away = play(flight, [
      { transform: 'none', opacity: 1 },
      { transform: 'translate(-3vw, 26px) rotate(-5deg) scale(.96)', opacity: 1, offset: .24 },
      { transform: 'translate(46vw, -78vh) rotate(16deg) scale(.34)', opacity: 0 }
    ], 1050, 0, 'cubic-bezier(.5,.02,.6,.9)')
    await wait(560)
    card.classList.remove('is-mailing')
    away.finished.catch(() => {}).then(() => flight.remove())
  }

  /* Lời chúc gấp thành máy bay giấy, lượn một vòng rồi đáp vào sổ. */
  async function mailWish(from, to) {
    if (!on) return
    const start = from.getBoundingClientRect()
    const end = to.getBoundingClientRect()
    const plane = make('i', 'wish-plane')
    plane.style.left = start.left + start.width / 2 + 'px'
    plane.style.top = start.top + 'px'
    document.body.append(plane)
    celebrate()
    const x = end.left + end.width * .5 - start.left - start.width / 2
    const y = Math.max(-window.innerHeight * .8, end.top + end.height * .5 - start.top)
    const at = (share, side, angle, size, extra) => ({
      transform: 'translate(' + (x * share + side * window.innerWidth) + 'px,' + y * (extra ?? share) + 'px) rotate(' + angle + 'deg) scale(' + size + ')'
    })
    const motion = plane.animate([
      { ...at(0, 0, 8, .3), opacity: 0 },
      { ...at(.1, .06, -14, 1), opacity: 1, offset: .18 },
      { ...at(.4, .24, -34, 1.1), opacity: 1, offset: .46 },
      { ...at(.8, .08, -96, .95, .98), opacity: 1, offset: .72 },
      { ...at(1, 0, -160, .4), opacity: 0 }
    ], { duration: 1700, easing: 'ease-in-out', fill: 'both' })
    await motion.finished.catch(() => {})
    plane.remove()
  }

  function prepare(main) {
    dressBackdrop(main)
    guide(main)
    leadOn(main)
    dress(main)
  }

  return Object.freeze({ compact, prepare, enter, travel, restack, landing, mailReply, mailWish })
})()
