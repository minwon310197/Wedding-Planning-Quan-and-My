/*
 * Chuyển cảnh của thiệp cưới: khung cảnh sau thiệp đổi theo từng mục, nội dung nhẹ nhàng hiện lên, nhảy giữa các mục.
 * Hiệu ứng riêng của từng phần (tiêu đề, tên hai bạn, voan, khu vườn lên đèn) nằm trong js/effects.js.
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
  const quiet = window.matchMedia('(prefers-reduced-motion: reduce)')
  const phone = window.matchMedia('(max-width: 720px)')
  const tall = window.matchMedia('(max-width: 720px), (max-width: 1024px) and (orientation: portrait)')
  // Chỉ dùng cho bố cục. Hiệu ứng giống nhau trên mọi thiết bị.
  const compact = window.matchMedia('(max-width: 1024px), (pointer: coarse)')
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  const SILK = 'cubic-bezier(.22,.7,.2,1)'
  const SOFT = 'cubic-bezier(.45,.05,.2,1)'

  function make(tag, className) {
    const node = document.createElement(tag)
    if (className) node.className = className
    return node
  }

  // ---------- Sắc lụa ----------
  /*
   * Mỗi sắc là một góc, một quầng sáng và năm mốc màu. CSS và WebGL cùng đọc bảng này nên luôn khớp nhau.
   * Lụa là nền của phòng ảnh, và là màu chờ của trang lúc khung cảnh chưa về.
   */
  const TONES = {
    dawn: { angle: 118, glow: [.5, .46, .46, .9], stops: [['#f6dfde', 0], ['#fcf0ed', .3], ['#fffaf6', .48], ['#dfebf6', .8], ['#c6dced', 1]] },
    dawnTall: { angle: 180, glow: [.5, .74, .6, 1], stops: [['#d7e6f3', 0], ['#eef4f9', .3], ['#fffbf8', .58], ['#fbeeec', .8], ['#f5dcdd', 1]] },
    letter: { angle: 152, glow: [.5, .5, .6, .7], stops: [['#f5dadb', 0], ['#fbebe8', .26], ['#fffaf6', .5], ['#e6eff8', .76], ['#cbdfef', 1]] },
    blush: { angle: 164, glow: [.7, .24, .5, .6], stops: [['#fcf0ec', 0], ['#f8e0e0', .34], ['#f5d9db', .55], ['#efe0ea', .78], ['#d4e2f1', 1]] },
    sky: { angle: 196, glow: [.32, .3, .5, .6], stops: [['#c5dbec', 0], ['#d6e6f3', .3], ['#e6f0f8', .55], ['#f7ecec', .8], ['#f4dadc', 1]] },
    pearl: { angle: 138, glow: [.5, .42, .6, .8], stops: [['#d9e7f3', 0], ['#f2f6fa', .28], ['#fffbf7', .5], ['#fbeeeb', .76], ['#f3d8da', 1]] }
  }
  /* Khung cảnh sau thiệp (js/landscape.js): một ngày một đêm trong khu vườn. Mỗi cảnh có sắc lụa chờ và tiếng nền riêng. */
  const PLACES = {
    may: ['dawn', 'morning'], ho: ['letter', 'water'], vuon: ['sky', 'evening'], kinh: ['pearl', 'evening'],
    nen: ['blush', 'water'], voan: ['letter', 'morning'], doi: ['pearl', 'evening']
  }
  /* Mỗi mục đứng trong một cảnh, và một mức cánh hoa rơi. */
  const SECTIONS = {
    hero: ['may', .8], 'loi-moi': ['ho', .5], couple: ['ho', .5], 'ngay-cuoi': ['vuon', .3], 'lich-trinh': ['kinh', .25],
    rsvp: ['nen', .3], gift: ['voan', .4], 'so-loi-chuc': ['voan', .35], album: ['doi', .3],
    'loi-cam-on': ['may', .8]
  }
  const look = name => TONES[name === 'dawn' && tall.matches ? 'dawnTall' : name]
  function gradient({ angle, glow: [x, y, reach, strength], stops }) {
    return 'radial-gradient(ellipse ' + reach * 100 + '% ' + reach * 80 + '% at ' + x * 100 + '% ' + y * 100 + '%, rgba(255,255,255,' + strength * .8 + '), rgba(255,255,255,0)),' +
      'linear-gradient(' + angle + 'deg,' + stops.map(([color, mark]) => color + ' ' + mark * 100 + '%').join(',') + ')'
  }

  let backdrop, veil, place, flat = false
  function dressBackdrop() {
    backdrop = $('#backdrop')
    veil = $('#pageVeil')
    for (const [name, [tone]] of Object.entries(PLACES)) {
      const layer = make('i')
      layer.dataset.place = name
      layer.style.background = gradient(look(tone))
      backdrop.append(layer)
    }
    tall.addEventListener('change', () => {
      for (const layer of $$('i[data-place]', backdrop)) layer.style.background = gradient(look(PLACES[layer.dataset.place][0]))
    })
    window.matchMedia('(max-aspect-ratio: 1/1)').addEventListener('change', () => {
      if (flat) hang(place)
    })
    stand('may')
  }
  /* Khách đọc tới đâu thì đứng ở cảnh đó. Khi js/landscape.js đang vẽ thì các lớp ở đây nằm yên, chỉ tiếng nền đổi theo. */
  function stand(name) {
    if (place === name) return
    place = name
    for (const layer of $$('i', backdrop)) layer.classList.toggle('is-on', layer.dataset.place === name)
    if (flat) hang(name)
    window.WeddingMusic?.ambience?.(PLACES[name][1])
  }
  /* Máy không vẽ được cảnh động, hoặc liên kết có ?calm=1: treo chính tấm ảnh của cảnh, hai cảnh mờ dần vào nhau. */
  function hang(name) {
    const layer = $('[data-place="' + name + '"]', backdrop), src = window.LandscapeCanvas?.picture(name)
    if (!src || layer.dataset.hung === src) return
    layer.dataset.hung = src
    const image = new Image()
    image.src = src
    image.decode().then(() => {
      if (layer.dataset.hung !== src) return
      const photo = make('b')
      photo.style.backgroundImage = 'url("' + src + '")'
      layer.replaceChildren(photo)
    }).catch(() => {
      if (layer.dataset.hung === src) delete layer.dataset.hung
    })
  }
  /* Dựng trước khung cảnh trong lúc khách còn ngắm phong bì (js/effects.js gọi). */
  let ready = null
  function rehearse() {
    return ready ??= Promise.resolve(window.LandscapeCanvas?.prepare(backdrop) ?? false).then(ok => {
      if (ok) window.LandscapeCanvas.warm('may')
      return ok
    })
  }
  function openView(main) {
    const path = []
    for (const node of stopsOf(main)) {
      const [scene] = sectionOf(node)
      // Hai mục liền nhau cùng một cảnh thì khung cảnh đứng nguyên, không tan vào chính nó.
      if (path[path.length - 1]?.scene !== scene) path.push({ node, scene })
    }
    rehearse().then(ok => ok && window.LandscapeCanvas.enter(main, path)).catch(() => false).then(ok => {
      if (ok || navigator.connection?.saveData) return
      flat = true
      hang(place)
    })
  }
  /*
   * Phòng ảnh (js/love-story.js) phủ kín trang bằng một dải lụa đang gợn. Trong lúc ấy khung cảnh sau thiệp nghỉ.
   */
  function wash(host, name) {
    host.style.background = gradient(look(name))
  }
  function drape(host, name) {
    wash(host, name)
    window.LandscapeCanvas?.cover(true)
    window.SilkCanvas?.lay(host, look(name), 900)
  }
  function undrape() {
    window.LandscapeCanvas?.cover(false)
  }
  // Câu mời đứng riêng dưới bìa trên điện thoại (.hero-note) vẫn thuộc cảnh của bìa.
  const stopsOf = main => Array.from(main.children).filter(node => node.offsetHeight)
  const sectionOf = node => node.matches('.hero-note') ? SECTIONS.hero
    : SECTIONS[node.id] ?? SECTIONS[node.dataset.invitationSection] ?? SECTIONS['loi-moi']
  let lit = false
  function followPlaces(main) {
    let low = false, active = null
    const atCenter = new Set()
    const title = $('.theatre-title', main), shade = () => title?.classList.toggle('is-dusk', low && place === 'vuon')
    const middle = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) atCenter.add(target)
        else atCenter.delete(target)
      }
      const [first, second] = atCenter
      const target = second && second.getBoundingClientRect().top <= innerHeight / 2 ? second : first
      if (!target || target === active) return
      active = target
      const [name, density] = sectionOf(target)
      stand(name)
      shade()
      window.PetalsCanvas?.setDensity(density)
      // Đèn vườn sáng dần dọc lối đi ở lần đầu khách tới, kèm một tiếng ngân rất khẽ.
      if (name !== 'vuon' || lit) return
      lit = true
      setTimeout(() => { if (place === 'vuon' && !document.hidden) window.WeddingMusic?.cue('lights') }, 1500)
    }, { rootMargin: '-50% 0px -50% 0px' })
    for (const scene of stopsOf(main)) middle.observe(scene)
    // Tiêu đề tiếp theo ló lên giữa lùm cây tối của khu vườn: mang màu ngà ở đó, rồi trở về màu mực khi lên tới bầu trời.
    if (title) new IntersectionObserver(entries => {
      low = entries.pop().isIntersecting
      shade()
    }, { rootMargin: '-73% 0px 0px 0px', threshold: .5 }).observe(title)
  }

  // ---------- Hiện lên khi cuộn tới ----------
  // Hai chân dung và tấm thẻ địa điểm có màn mở riêng (js/effects.js).
  const RISING = '.hero-note p, .letter, .section .eyebrow, .big-date, .countdown-wrap, .calendar-card, ' +
    '.event-agenda > .card-title, .schedule-item, .dress-code .card-title, .swatches, .dress-note, .rsvp-grid, ' +
    '.guestbook-spread, .wish-desk, .gifting'
  const waiting = new Map()
  const done = new WeakSet()
  let near, inside
  let speed = 0
  let lastY = 0
  let lastTime = 0

  /* Dựng sẵn khung hình đầu khi phần tử còn ở dưới màn hình, để lúc lọt vào không phải vẽ gấp. */
  function arm(node) {
    if (done.has(node) || waiting.has(node)) return
    const motion = node.animate([{ opacity: 0, transform: 'translateY(12px)' }, {}], { duration: 460, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' })
    motion.pause()
    waiting.set(node, [motion])
  }
  function settle(node) {
    near?.unobserve(node)
    inside?.unobserve(node)
    done.add(node)
    const motions = waiting.get(node) ?? []
    waiting.delete(node)
    return motions
  }
  /* Khách kéo qua rất nhanh thì phần tử hiện nhanh gấp 4,5 lần: không phải chờ, mà cũng không bật ra đột ngột. */
  function show(node, delay, rate = 1) {
    arm(node)
    for (const motion of settle(node)) {
      motion.effect.updateTiming({ delay })
      motion.playbackRate = rate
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
        if (hurried) show(target, 0, 4.5)
        else show(target, Math.min(turn++, 5) * 40)
      }
      // Bắt đầu từ lúc còn cách mép dưới màn hình 80px, để khi khách nhìn tới thì nội dung đã đủ nét.
    }, { rootMargin: '0px 0px 80px 0px', threshold: .05 })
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

  /* Lời cảm ơn: chữ "Thank you" (js/effects.js), câu cảm ơn, chiếc nơ rồi tên hai bạn lần lượt hiện ra khi khách đọc tới. */
  function sign(scene) {
    const content = $('.finale-content', scene), word = $('.eyebrow', scene)
    if (!content || scene.closest('[hidden]')) return
    let resting = 0
    const start = () => {
      clearTimeout(resting)
      arrived.disconnect()
      paused.disconnect()
      // Safari có thể báo thêm một lần sau khi đã ngắt.
      if (scene.classList.contains('is-signed')) return
      scene.classList.add('is-signed')
      // js/effects.js viết chữ "Thank you" đúng lúc này, để tên hai bạn được viết sau lời cảm ơn.
      scene.dispatchEvent(new Event('signed'))
      window.PetalsCanvas?.shower(phone.matches ? 9 : 16)
    }
    // Viết khi khách kéo tới nơi, hoặc khi khách dừng tay mà chữ đã nằm trọn trong màn hình.
    const arrived = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) start()
    }, { rootMargin: '0px 0px -42% 0px' })
    const paused = new IntersectionObserver(entries => {
      clearTimeout(resting)
      if (entries[entries.length - 1].intersectionRatio >= .8) resting = setTimeout(start, 700)
      // Phần còn lại là lề của mặt nạ chữ (.fx-ink). Trên điện thoại chừa thêm chỗ cho thanh menu ở đáy.
    }, { rootMargin: '0px 0px -' + (phone.matches ? 12 : 4) + '% 0px', threshold: .8 })
    arrived.observe(content)
    if (word) paused.observe(word)
  }

  // ---------- Dựng ----------
  let on = false
  function dress(main) {
    on = !reduced.matches
    main.classList.toggle('is-animated', on)
    if (!on) for (const node of [...waiting.keys()]) skip(node)
  }
  function enter(main, arriving) {
    followPlaces(main)
    openView(main)
    sign($('#loi-cam-on', main))
    if (!on) return
    // Hiệu ứng lặp chỉ chạy khi đang được nhìn thấy, để máy nghỉ trong lúc khách đọc phần khác.
    const loops = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) target.classList.toggle('is-live', isIntersecting)
    })
    for (const node of $$('.hero-cue, .calendar-card', main)) loops.observe(node)
    window.addEventListener('scroll', trackSpeed, { passive: true })
    // Máy bật "giảm chuyển động" thì chữ và thẻ đứng sẵn tại chỗ.
    if (quiet.matches) return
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
  let wanted = null
  /* Gần thì trượt tới; xa thì một tấm lụa kéo ngang màn hình rồi mở ra ở mục mới, không bắt khách nhìn cả trang chạy qua. */
  async function travel(target) {
    // Bấm mục khác trong lúc tấm lụa còn bay thì nhớ lấy mục bấm sau cùng, bay xong đi tiếp tới đó.
    if (travelling) {
      wanted = target
      return
    }
    const top = landing(target)
    const distance = Math.abs(top - window.scrollY)
    const animate = on && !document.hidden
    if (!animate || distance < window.innerHeight * 1.4) {
      window.scrollTo({ top, behavior: animate ? 'smooth' : 'instant' })
      return
    }
    travelling = true
    let cover, open
    try {
      const silk = $('i', veil), way = top > window.scrollY ? 1 : -1
      const pull = (from, to, duration, easing) => silk.animate([{ transform: 'translateY(' + from * way + '%)' }, { transform: 'translateY(' + to * way + '%)' }], { duration, easing, fill: 'both' })
      veil.style.visibility = 'visible'
      window.WeddingMusic?.cue('veil')
      cover = pull(112, 0, 480, 'cubic-bezier(.45,.05,.3,1)')
      await reduced.waitForMotions([cover], 160)
      window.InvitationEffects?.settled()
      window.scrollTo({ top: landing(target), behavior: 'instant' })
      // Đợi mục mới kịp bày ra dưới tấm lụa khi trình duyệt còn vẽ khung hình.
      if (document.hidden) return
      await Promise.race([new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))), wait(120)])
      open = pull(0, -112, 820, 'cubic-bezier(.5,0,.25,1)')
      cover.cancel()
      await reduced.waitForMotions([open], 160)
    } catch {
      window.scrollTo({ top: landing(target), behavior: 'instant' })
    } finally {
      cover?.cancel()
      open?.cancel()
      veil.style.visibility = ''
      travelling = false
      const nextTarget = wanted
      wanted = null
      if (nextTarget && nextTarget !== target) travel(nextTarget)
    }
  }

  // ---------- Xem tiếp ----------
  /* Mỗi chạm đưa khách tới đúng phần kế tiếp, để không phải kéo dò. */
  const STOPS = '#main > section, #main > footer, .couple-intro, .event-agenda, .wish-desk'
  function next(main) {
    const line = window.scrollY + window.innerHeight * .3
    let stop = main, nearest = Infinity
    for (const node of $$(STOPS, main)) {
      if (!node.offsetParent) continue
      const top = landing(node)
      if (top <= line || top >= nearest) continue
      stop = node
      nearest = top
    }
    travel(stop)
  }
  function leadOn(main) {
    const button = $('#nextScene')
    for (const node of [button, $('#heroCue')]) node.addEventListener('click', () => next(main))
    const last = $$(STOPS, main).filter(node => {
      const hidden = node.closest('[hidden]')
      return !hidden || hidden === main
    }).at(-1)
    if (!last) return
    new IntersectionObserver(([entry]) => {
      const end = entry.isIntersecting || entry.boundingClientRect.bottom < 0
      button.classList.toggle('is-last', end)
      button.setAttribute('aria-label', end ? 'Về đầu thiệp' : 'Xem phần tiếp theo')
      // Cùng mốc 30% màn hình với next(): qua mốc này là hết phần để xem tiếp.
    }, { rootMargin: '0px 0px -70% 0px' }).observe(last)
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
  /* Thẻ hồi đáp trượt vào phong bì, nắp gập xuống, dấu sáp đóng lên rồi thư nhẹ nhàng bay đi trong bụi vàng. */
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
    play(flight, [{ opacity: 0, transform: 'translateY(24px) scale(.96)' }, { opacity: 1, transform: 'none' }], 620, 0, SILK)
    play(part('card'), [{ transform: 'translateY(-84%)' }, { transform: 'translateY(-90%)', offset: .25 }, { transform: 'none' }], 940, 160)
    // Đổi mặt nắp thư lúc nắp dựng thẳng đứng, giống lúc mở phong bì.
    part('lining').animate([{ transform: 'none', opacity: 1 }, { transform: 'rotateX(-90deg)', opacity: 1, offset: .5 },
      { transform: 'rotateX(-90deg)', opacity: 0, offset: .5 }, { transform: 'rotateX(-180deg)', opacity: 0 }], hinge)
    part('flap').animate([{ transform: 'rotateX(180deg)', opacity: 0 }, { transform: 'rotateX(90deg)', opacity: 0, offset: .5 },
      { transform: 'rotateX(90deg)', opacity: 1, offset: .5 }, { transform: 'rotateX(0deg)', opacity: 1 }], hinge)
    play(part('shade'), [{ opacity: 0 }, { opacity: 1 }], 400, 1240)
    play(part('seal'), [{ opacity: 0, transform: 'scale(1.5)' }, { opacity: 1, transform: 'none' }], 460, 1500, 'cubic-bezier(.4,0,.5,1)')
    play(flight, [{ scale: '1' }, { scale: '.985' }, { scale: '1' }], 420, 1900, 'ease-in-out')
    await wait(2180)
    if (cheer) window.PetalsCanvas?.burstFrom(flight, 26, { power: .7, spread: .8, reach: flight.offsetWidth * .3, gold: .7 })
    const away = play(flight, [
      { transform: 'none', opacity: 1 },
      { transform: 'translate(2vw, -14vh) rotate(2deg) scale(.9)', opacity: 1, offset: .42 },
      { transform: 'translate(12vw, -52vh) rotate(6deg) scale(.6)', opacity: 0 }
    ], 1700, 0, 'cubic-bezier(.45,.02,.5,1)')
    await wait(900)
    card.classList.remove('is-mailing')
    away.finished.catch(() => {}).then(() => flight.remove())
  }

  /* Lời chúc hóa thành hai sợi sáng, lượn chéo qua nhau rồi hội lại trên trang sổ. */
  function mailWish(from, to) {
    if (!on) return
    celebrate()
    const middle = (node, share) => {
      const box = node.getBoundingClientRect()
      return [box.left + box.width / 2 + window.scrollX, box.top + box.height * share + window.scrollY]
    }
    const [x, y] = middle(from, .3), end = middle(to, .5)
    const bend = Math.min(190, window.innerWidth * .4)
    for (const side of [-1, 1]) {
      window.PetalsCanvas?.draw([[x, y], [x + side * bend, y - 130], [end[0] - side * bend, end[1] - 150], end], 2100,
        { rose: side > 0, weight: 1.15, dust: 1.5, done: side > 0 && ((px, py) => window.PetalsCanvas.shimmer(px, py, 20, { reach: 70, rise: 26 })) })
    }
  }

  function prepare(main) {
    dressBackdrop()
    guide(main)
    leadOn(main)
    dress(main)
  }

  return Object.freeze({ compact, prepare, rehearse, enter, travel, wash, drape, undrape, landing, mailReply, mailWish })
})()
