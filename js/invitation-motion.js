/*
 * Màn phong bì, lúc giao cảnh sang ảnh bìa, và thanh điều hướng của thiệp cưới.
 * Kiểu xuất hiện của từng phần khi cuộn nằm trong js/scenes.js. File này chỉ thêm lớp trình bày,
 * nội dung và thứ tự mục do js/invitation.js quyết định.
 */
'use strict';
window.InvitationMotion = (() => {
  const $ = (selector, root = document) => root.querySelector(selector)
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector))
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const Scenes = window.InvitationScenes
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
  const OUT = 'cubic-bezier(.19,.84,.24,1)'
  const SOFT = 'cubic-bezier(.45,.05,.2,1)'
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

  function make(tag, className) {
    const node = document.createElement(tag)
    if (className) node.className = className
    return node
  }

  // ---------- Chữ ----------
  /* Họ tên luôn đủ chữ, cùng cỡ, cùng phông. Lớp trong giúp tên lộ dần như đang được viết ra. */
  function dressName(node) {
    if (node.firstElementChild) return
    const inner = make('span', 'name-text')
    inner.textContent = node.textContent.trim().replace(/\s+/g, ' ')
    node.replaceChildren(inner)
  }

  /* Tên dài hơn khung thì thu cả cụm vừa đủ, nên hai bạn luôn cùng một cỡ chữ. */
  function fitNames(root) {
    const range = document.createRange()
    const portraits = $$('.portrait-name', root)
    for (const title of [...$$('.couple-names', root), ...portraits]) {
      title.style.removeProperty('font-size')
      const measure = node => {
        range.selectNodeContents(node)
        return range.getBoundingClientRect().width
      }
      // Đo riêng từng tên: lúc chờ hiện, khung và chữ trượt ngược chiều nhau nên đo cả cụm sẽ ra số quá lớn.
      const texts = $$('.name-text', title)
      const width = texts.length ? Math.max(...texts.map(measure)) : measure(title)
      let room = title.clientWidth
      // Ảnh bìa trên máy tính đặt hai tên ở hai bên ảnh, mỗi tên có bề rộng riêng.
      if (title.matches('.hero-title') && $('.name', title) && getComputedStyle(title).position === 'absolute') {
        room = $('.name', title).clientWidth
      }
      if (room && width > room) {
        title.style.fontSize = Math.floor(parseFloat(getComputedStyle(title).fontSize) * room / width * 9.8) / 10 + 'px'
      }
    }
    if (!portraits.length) return
    const shared = Math.min(...portraits.map(title => parseFloat(getComputedStyle(title).fontSize))) + 'px'
    for (const title of portraits) title.style.fontSize = shared
  }

  // ---------- Ảnh tải chậm ----------
  /* Ảnh chưa tải xong thì chờ đủ rồi mới hiện dần, không để khách thấy ảnh rơi xuống từng dải. */
  function soften(img) {
    if (Scenes.compact.matches || reduced.matches || !img || img.complete && img.naturalWidth) return
    const settle = async event => {
      if (event.type === 'load') await img.decode().catch(() => {})
      img.style.opacity = ''
      if (event.type === 'load') img.animate([{ opacity: 0 }, {}], { duration: 800, easing: 'ease-out' })
    }
    img.style.opacity = 0
    img.addEventListener('load', settle, { once: true })
    img.addEventListener('error', settle, { once: true })
  }

  // ---------- Thanh điều hướng ----------
  function slideTo(indicator, target) {
    if (!indicator) return
    indicator.style.opacity = target ? 1 : 0
    if (!target) return
    indicator.style.width = target.offsetWidth + 'px'
    indicator.style.transform = 'translateX(' + target.offsetLeft + 'px)'
  }

  function followScroll() {
    const hero = $('#hero')
    const toTop = $('#toTop')
    const nav = $('#quickNav')
    let heroHeight = hero.offsetHeight
    let shown
    let ticking = false
    function onScroll() {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        ticking = false
        const past = window.scrollY > heroHeight * (shown ? .48 : .6)
        if (shown === past) return
        shown = past
        toTop.classList.toggle('is-shown', past)
        nav.classList.toggle('is-shown', past)
      })
    }
    new ResizeObserver(() => { heroHeight = hero.offsetHeight }).observe(hero)
    window.addEventListener('scroll', onScroll, { passive: true })
    reduced.addEventListener('change', onScroll)
    onScroll()
    toTop.addEventListener('click', () => Scenes.travel($('#main')))

    // Đánh dấu mục đang xem trên thanh điều hướng nhanh.
    const links = $$('a[href^="#"]', nav).filter(link => !link.hidden)
    const inside = new Set()
    // Trên màn hình rộng, hai biểu mẫu đứng cạnh nhau nên chỉ sáng mục chung là Tham dự.
    const wide = window.matchMedia('(min-width: 960px)')
    const beside = id => wide.matches && Boolean($(id).closest('.paired'))
    const spy = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) inside.add('#' + target.id)
        else inside.delete('#' + target.id)
      }
      for (const link of links) {
        // Mục nằm trong một mục khác thì chỉ sáng mục bên trong.
        const id = link.getAttribute('href')
        const on = inside.has(id) && !beside(id) && !Array.from(inside).some(other => other !== id && !beside(other) && $(id).contains($(other)))
        link.classList.toggle('is-active', on)
        if (on) link.setAttribute('aria-current', 'location')
        else link.removeAttribute('aria-current')
      }
    }, { rootMargin: '-12% 0px -86% 0px' })
    for (const link of links) {
      const section = $(link.getAttribute('href'))
      if (section) spy.observe(section)
    }
  }

  function dressNames(root) {
    for (const node of $$('.name', root)) dressName(node)
    fitNames(root)
    document.fonts?.ready.then(() => fitNames(root))
  }

  // ---------- Phần nội dung ----------
  /* Dựng sẵn khi phong bì còn đóng, để lúc thiệp mở ra không còn việc nặng nào. */
  // Khi thanh trình duyệt co giãn, giữ nguyên chiều cao bìa và vị trí các mục bên dưới.
  function sizeCover(main) {
    const hero = $('#hero', main)
    if (Scenes.compact.matches) hero.style.setProperty('--svh', window.innerHeight / 100 + 'px')
    else hero.style.removeProperty('--svh')
  }

  function prepare(main) {
    sizeCover(main)
    dressNames(main)
    $$('.hero-title .name', main).forEach((node, i) => node.style.setProperty('--n', i))
    $$('.hero-content > *', main).forEach((node, i) => { if (!node.matches('.hero-title')) node.style.setProperty('--n', i) })
    Scenes.prepare(main)
    for (const img of $$('img', main)) if (!img.closest('.hero, [aria-hidden="true"]')) soften(img)
  }

  /* Đo đạc cần bố cục thật, nên chạy một lần sau khi các cảnh đã được bày. */
  let measured = false
  function measure(main) {
    if (measured) return
    measured = true
    fitNames(main)
    let fittedWidth = window.innerWidth
    let fitTimer = 0
    window.addEventListener('resize', () => {
      // Thanh địa chỉ và bàn phím chỉ thay đổi chiều cao.
      if (fittedWidth === window.innerWidth) return
      fittedWidth = window.innerWidth
      sizeCover(main)
      clearTimeout(fitTimer)
      fitTimer = setTimeout(() => fitNames(main), 160)
    }, { passive: true })
    followScroll()
  }

  function enter(main, arriving) {
    if (arriving && !reduced.matches) {
      document.body.classList.add('is-arriving')
      setTimeout(() => document.body.classList.remove('is-arriving'), 4600)
    }
    Scenes.enter(main, arriving && !reduced.matches)
    floatHero(main)
  }

  // ---------- Tải cảnh đầu ----------
  const kept = []
  function decode(urls) {
    return Promise.all(Array.from(new Set(urls), url => {
      const image = new Image()
      image.src = url
      // Giữ tham chiếu để trình duyệt không bỏ ảnh đã giải mã trước khi vẽ.
      kept.push(image)
      return image.decode().catch(() => {})
    }))
  }
  function paperUrls(node) {
    return [null, '::before', '::after'].flatMap(pseudo => {
      const { backgroundImage } = getComputedStyle(node, pseudo)
      return Array.from(backgroundImage.matchAll(/url\("((?!data:)[^"]+)"\)/g), match => match[1])
    })
  }

  /* Xong khi chữ và mọi lớp tranh của màn phong bì đã sẵn sàng để vẽ cùng một lúc. */
  function loadEnvelope(screen) {
    const words = $('.envelope-stage', screen).textContent
    const layers = $$('.envelope-scenery *, .envelope-body *', screen).filter(node => !node.closest('[data-late]'))
    return Promise.all([
      decode(layers.flatMap(paperUrls)),
      ...['400 40px "Pinyon Names"', '500 20px "Cormorant Garamond"'].map(font =>
        document.fonts?.load(font, words).catch(() => {}))
    ])
  }

  /* Các lớp chỉ lộ ra khi mở thư, cùng tấm ảnh bìa in trên thiệp. */
  async function loadLetter(screen) {
    const cover = $('#heroImage')
    const photo = $('#cardPhoto')
    const layers = $$('[data-late], [data-late] *', screen)
    await Promise.all([decode(layers.flatMap(paperUrls)), cover.decode().catch(() => {})])
    const media = $('#heroMedia')
    if (!cover.currentSrc || !media.offsetHeight) return
    $('.card-photo', screen).style.setProperty('--photo-ratio',(media.offsetWidth / media.offsetHeight).toFixed(4))
    photo.style.objectPosition = getComputedStyle(cover).objectPosition
    photo.src = cover.currentSrc
    await photo.decode().catch(() => {})
  }

  // ---------- Nền lụa ----------
  /* Góc, mốc màu và quầng sáng chép từ nền CSS cùng chỗ trong css/envelope.css. */
  const SILK = { angle: 152, glow: [.5, .6, .5, 1], stops: [['#f6e0e0', 0], ['#fcf1ee', .3], ['#fffbf8', .5], ['#e6eff8', .72], ['#cadeee', 1]] }

  /*
   * Chiều sâu của ảnh bìa: ảnh, cành hoa và đôi én dịch nhẹ theo con trỏ, hoặc theo độ nghiêng của
   * điện thoại nếu máy cho đọc mà không phải hỏi khách (iPhone hỏi quyền nên bỏ qua).
   */
  function floatHero(main) {
    const scene = $('#hero', main)
    if (Scenes.compact.matches || !finePointer.matches || scene.hidden || reduced.matches) return
    let aim = [0, 0]
    let now = [0, 0]
    let moving = false
    let inView = true
    new IntersectionObserver(([entry]) => { inView = entry.isIntersecting }).observe(scene)
    function follow() {
      now = now.map((value, i) => value + (aim[i] - value) * .075)
      scene.style.setProperty('--px', now[0].toFixed(4))
      scene.style.setProperty('--py', now[1].toFixed(4))
      moving = inView && now.some((value, i) => Math.abs(aim[i] - value) > .003)
      if (moving) requestAnimationFrame(follow)
    }
    function lean(x, y) {
      aim = [x, y].map(value => Math.max(-1, Math.min(1, value)))
      if (moving || !inView) return
      moving = true
      requestAnimationFrame(follow)
    }
    window.addEventListener('pointermove', event => lean(event.clientX / window.innerWidth * 2 - 1, event.clientY / window.innerHeight * 2 - 1), { passive: true })
  }

  // ---------- Phong bì ----------
  function tiltEnvelope(screen) {
    const body = $('.envelope-body', screen)
    if (!finePointer.matches || reduced.matches) return
    // Phong bì nghiêng theo con trỏ; điện thoại giữ nhịp trôi nhẹ của CSS.
    let queued = false
    let x = 0
    let y = 0
    screen.addEventListener('pointermove', event => {
      x = event.clientX / window.innerWidth - .5
      y = event.clientY / window.innerHeight - .5
      if (queued || screen.classList.contains('is-opening')) return
      queued = true
      requestAnimationFrame(() => {
        queued = false
        if (screen.classList.contains('is-opening')) return
        body.style.transform = 'perspective(1300px) rotateX(' + (-y * 8).toFixed(2) + 'deg) rotateY(' + (x * 10).toFixed(2) + 'deg)'
      })
    }, { passive: true })
  }

  /*
   * Màn chờ giao cảnh: vòng nhũ "Q & M" bay xuống và hóa thành dấu sáp, trong lúc phong bì
   * và tên hai bạn cùng hiện ra. Nút mở thiệp bấm được ngay từ đầu nhịp này.
   */
  async function presentEnvelope(splash, screen) {
    screen.classList.add('is-ready')
    fitNames(screen)
    // Gọi sẵn phần ruột thư trong lúc phong bì đang hiện ra.
    decode($$('[data-late], [data-late] *', screen).flatMap(paperUrls))
    if (!Scenes.compact.matches) window.SilkCanvas?.lay($('.envelope-scenery', screen), SILK)
    if (splash.hidden) return
    splash.classList.add('is-done')
    splash.style.background = 'none'
    splash.style.pointerEvents = 'none'
    const mark = $('.splash-mark', splash)
    const text = $('.splash-text', splash)
    const leave = (node, time, delay = 0) => node.animate([{ opacity: getComputedStyle(node).opacity }, { opacity: 0 }],
      { duration: time, delay, easing: 'ease-in', fill: 'both' }).finished.catch(() => {})
    if (reduced.matches) {
      await Promise.all([leave(mark, 180), leave(text, 180)])
      splash.hidden = true
      return
    }
    const show = (selector, frame, duration, delay = 0, easing = OUT) => $$(selector, screen).map((node, i) =>
      node.animate([frame, {}], { duration, delay: delay + i * 240, easing, fill: 'backwards' }))
    const from = mark.getBoundingClientRect()
    const to = $('.wax-seal', screen).getBoundingClientRect()
    const title = $('.envelope-title', screen)

    leave(text, 160)
    mark.animate([
      { transform: 'none' },
      { transform: 'translate(' + (to.left + to.width / 2 - from.left - from.width / 2) + 'px,' +
        (to.top + to.height / 2 - from.top - from.height / 2) + 'px) scale(' + to.width / (from.width * .88) + ')' }
    ], { duration: 780, easing: SOFT, fill: 'both' })
    const landed = leave(mark, 300, 560)

    show('.envelope', { opacity: 0 }, 460, 220, 'ease-out')
    show('.envelope', { translate: '0 40px', scale: '.94' }, 1050, 140)
    show('.bow-loop', { transform: 'scale(.24, .5)' }, 900, 560, 'cubic-bezier(.3,1.35,.5,1)').forEach(motion => motion.effect.updateTiming({ delay: 560 }))
    show('.bow-tail', { transform: 'rotate(16deg) scale(.5)' }, 950, 600, 'cubic-bezier(.3,1.35,.5,1)').forEach(motion => motion.effect.updateTiming({ delay: 600 }))
    show('.leaf-shadow, .sunbeam', { opacity: 0 }, 1500, 200, 'ease-out')
    show('.guest-line, .eyebrow', { opacity: 0, translate: '0 14px' }, 800, 220)
    title.classList.add('is-writing')
    show('.envelope-title .name', { transform: 'translateX(-100%)' }, 1050, 320, SOFT)
    show('.envelope-title .name-text', { transform: 'translateX(calc(100% + .6em))' }, 1050, 320, SOFT)
    show('.envelope-title .amp', { opacity: 0, scale: '.7' }, 800, 640)
    show('.envelope-date, .envelope-lunar', { opacity: 0, translate: '0 12px' }, 800, 860)
      .forEach((motion, i) => motion.effect.updateTiming({ delay: 860 + i * 90 }))
    show('.envelope-actions', { opacity: 0, translate: '0 18px' }, 800, 760)
    await landed
    splash.hidden = true
    await wait(800)
    title.classList.remove('is-writing')
  }

  /*
   * Màn mở thư, khoảng 4 giây, mọi nhịp gối lên nhau:
   * dấu sáp ấn nhẹ, tỏa vòng nhũ → nơ lụa tuột → nắp thư nâng lên, dấu sáp còn nguyên trên chóp nắp
   * → thiệp trượt ra trong ánh sáng → tấm ảnh trên thiệp bay về đúng chỗ ảnh bìa.
   * Cả chuỗi được hẹn giờ một lần rồi giao cho trình duyệt chạy, không có đoạn nào chờ JavaScript.
   * Chạm lần nữa để xem ngay nội dung.
   */
  async function playOpening(screen, handOver) {
    const part = selector => $(selector, screen)
    const body = part('.envelope-body')
    const card = part('.envelope-card')
    const petals = window.PetalsCanvas
    const running = []
    let hurried = false
    let rushNow
    const rush = new Promise(resolve => { rushNow = resolve })
    const play = (target, start, duration, easing, ...frames) => {
      const nodes = typeof target === 'string' ? $$(target, screen) : [target]
      const motions = nodes.map(node => node.animate(frames, { duration, delay: start, easing, fill: 'both' }))
      running.push(...motions)
      return motions[0]
    }
    const until = ms => hurried ? Promise.resolve() : Promise.race([wait(ms), rush])
    function hurry() {
      hurried = true
      window.WeddingMusic?.silence()
      for (const motion of running) motion.finish()
      rushNow()
    }

    const width = body.offsetWidth
    // Vị trí theo bố cục, không tính nhịp trôi, để khách chạm sớm thì phong bì vẫn về đúng giữa.
    let top = -screen.scrollTop
    for (let node = body; node && node !== screen; node = node.offsetParent) top += node.offsetTop
    // Thiệp nhô lên nửa bề rộng phong bì; canh để cả cụm thư và thiệp nằm giữa màn hình.
    const rise = -.5 * width
    const drop = window.innerHeight / 2 - .0875 * width - top
    const tilt = getComputedStyle(body).transform
    screen.classList.add('is-opening')
    navigator.vibrate?.(12)

    // Dấu sáp nhận cú chạm
    play('.seal-ring', 60, 900, 'cubic-bezier(.2,.6,.3,1)', { opacity: 1, transform: 'scale(.98)' }, { opacity: 0, transform: 'scale(2.5)' })
    play('.seal-glow', 0, 820, 'ease-out', { opacity: .9, transform: 'scale(1.2)' }, { opacity: 0, transform: 'scale(2.7)' })
    // Chữ lùi đi, phong bì hạ xuống giữa màn hình
    play('.envelope-heading', 80, 620, 'ease-in-out', { opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 -26px' })
    play('.envelope-actions', 0, 460, 'ease-in-out', { opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 22px' })
    play(body, 220, 1500, SOFT, { transform: tilt === 'none' ? 'translateY(0)' : tilt }, { transform: 'translateY(' + drop.toFixed(1) + 'px)' })
    // Nơ lụa tuột khỏi nút, dải lụa rút về hai mép
    play('.bow-loop', 200, 640, 'cubic-bezier(.5,0,.3,1)', { transform: 'none' }, { transform: 'scale(.06,.34)' })
    play('.bow-tail', 200, 760, 'cubic-bezier(.45,0,.4,1)', { transform: 'none', opacity: 1 }, { transform: 'rotate(-9deg) scale(.86,1.12)', opacity: 1, offset: .5 }, { transform: 'translateY(26%) rotate(6deg) scale(.7,1.1)', opacity: 0 })
    play('.bow-loop', 700, 160, 'linear', { opacity: 1 }, { opacity: 0 })
    play('.ribbon-band', 520, 860, 'cubic-bezier(.6,0,.25,1)', { transform: 'none' }, { transform: 'translateX(-102%)' })
    // Nắp thư nâng lên cùng dấu sáp
    const lift = 1000
    const lifting = 1300
    const hinge = 'cubic-bezier(.48,.02,.2,1)'
    // Đổi mặt giấy đúng lúc nắp dựng thẳng đứng (giữa nhịp), khi cả hai mặt chỉ còn là một đường mảnh.
    // Không dùng backface-visibility vì Safari không ẩn mặt sau trong lúc đang chuyển động.
    play('.flap-outside, .wax-seal', lift, lifting, hinge, { transform: 'rotateX(0deg)', opacity: 1 },
      { transform: 'rotateX(90deg)', opacity: 1, offset: .5 }, { transform: 'rotateX(90deg)', opacity: 0, offset: .5 }, { transform: 'rotateX(180deg)', opacity: 0 })
    play('.flap-inside', lift, lifting, hinge, { transform: 'rotateX(-180deg)', opacity: 0 },
      { transform: 'rotateX(-90deg)', opacity: 0, offset: .5 }, { transform: 'rotateX(-90deg)', opacity: 1, offset: .5 }, { transform: 'rotateX(0deg)', opacity: 1 })
    play('.envelope-shade', lift, 620, 'ease-out', { opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(5%) scale(1.04)' })
    play('.envelope-glow', lift + 380, 1000, 'ease-in-out', { opacity: 0 }, { opacity: 1 })
    // Thiệp trượt ra
    const slide = play(card, lift + 720, 1300, 'cubic-bezier(.4,0,.1,1)', { transform: 'translateY(0)' }, { transform: 'translateY(' + rise.toFixed(1) + 'px)' })

    // Bật chạm-để-lướt sau nhịp đầu, để cú chạm đúp không bỏ qua cả màn mở.
    await until(420)
    screen.addEventListener('pointerdown', hurry)
    await until(860)
    document.body.classList.add('is-primed')
    const mouth = top + drop + width * .1
    for (const [amount, gap] of [[8, 420], [10, 420], [8, 0]]) {
      petals?.burst(window.innerWidth / 2, mouth, amount, { power: .62, spread: .36, reach: width * .3 })
      await until(gap)
    }
    await Promise.race([slide.finished.catch(() => {}), rush])
    // ?? kh?ch ??c tr?n hai l? r?i m?i ph?ng ?nh b?a qua v?ng ch?.
    const captions = '.card-monogram, .card-copy'
    if (hurried) {
      for (const node of $$(captions, screen)) node.style.opacity = 0
    } else {
      const fade = play(captions, 120, 170, 'ease-in', { opacity: 1 }, { opacity: 0 })
      await Promise.race([fade.finished.catch(() => {}), rush])
    }
    screen.removeEventListener('pointerdown', hurry)

    // Tấm ảnh trong thư bay về chỗ ảnh bìa
    const picture = part('.card-photo')
    const from = picture.getBoundingClientRect()
    const flies = handOver()
    const leaving = hurried ? 380 : 760
    play('.envelope', 0, leaving, 'ease-in-out', { opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 ' + (width * .12).toFixed(0) + 'px' })
    if (!flies) {
      await screen.animate([{ opacity: 1 }, { opacity: 0 }], { duration: leaving, easing: 'ease-in-out', fill: 'both' }).finished.catch(() => {})
      return
    }
    const media = $('#heroMedia')
    const to = media.getBoundingClientRect()
    picture.style.opacity = 0
    await media.animate([
      { transform: 'translate(' + (from.left + from.width / 2 - to.left - to.width / 2).toFixed(2) + 'px,' +
        (from.top + from.height / 2 - to.top - to.height / 2).toFixed(2) + 'px) scale(' + (from.width / to.width).toFixed(4) + ')' },
      { transform: 'none' }
    ], { duration: hurried ? 620 : 1250, easing: 'cubic-bezier(.5,.02,.14,1)', fill: 'backwards' }).finished.catch(() => {})
  }

  return Object.freeze({ prepare, measure, enter, soften, dressNames, loadEnvelope, loadLetter, paperUrls,
    tiltEnvelope, presentEnvelope, playOpening, slideTo, reduced })
})()
