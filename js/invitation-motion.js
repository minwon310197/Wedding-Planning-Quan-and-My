/*
 * Màn phong bì, lúc giao cảnh sang ảnh bìa, và thanh điều hướng của thiệp cưới.
 * Kiểu xuất hiện của từng phần khi cuộn nằm trong js/scenes.js. File này chỉ thêm lớp trình bày,
 * nội dung và thứ tự mục do js/invitation.js quyết định.
 */
'use strict';
window.InvitationMotion = (() => {
  const $ = (selector, root = document) => root.querySelector(selector)
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector))
  const reduced = window.MotionChoice
  const Scenes = window.InvitationScenes
  const Effects = window.InvitationEffects
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
  const OUT = 'cubic-bezier(.19,.84,.24,1)'
  const SOFT = 'cubic-bezier(.45,.05,.2,1)'
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  // Bản đồ gió của ảnh cổng cho js/gate.js.
  const WIND = './assets/photos/thiep-cuoi/anh-cong-gio.webp'
  const DEPTH = './assets/photos/thiep-cuoi/anh-cong-sau.webp'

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
      let width = texts.length ? Math.max(...texts.map(measure)) : measure(title)
      // Ảnh cổng, và bìa thường trên điện thoại, đặt hai tên cùng một hàng quanh dấu &.
      const style = getComputedStyle(title)
      if (style.display === 'flex') width = texts.reduce((sum, node) => sum + measure(node), $('.amp', title).offsetWidth + 2 * parseFloat(style.columnGap))
      const room = title.clientWidth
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
    if (reduced.matches || !img || img.complete && img.naturalWidth) return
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
        document.body.classList.toggle('is-past', past)
      })
    }
    new ResizeObserver(() => { heroHeight = hero.offsetHeight }).observe(hero)
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    toTop.addEventListener('click', () => Scenes.travel($('#main')))

    // Đánh dấu mục đang xem trên thanh điều hướng nhanh.
    const links = $$('a[href^="#"]', nav).filter(link => !link.hidden)
    const inside = new Set()
    // Trên màn hình rộng, hai biểu mẫu đứng cạnh nhau nên chỉ sáng mục chung là Tham dự.
    const wide = window.matchMedia('(min-width: 861px)')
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
  /*
   * Phần màn hình khách thật sự nhìn thấy lúc vừa mở thiệp. Trình duyệt trong Messenger, Facebook, Zalo trên iPhone
   * đặt thanh nút đè lên đáy trang mà vẫn báo trang cao như không có gì, nên phải tự trừ thanh trên và thanh dưới.
   */
  function visibleHeight() {
    const { userAgent } = navigator
    const inApp = /iPhone|iPod/.test(userAgent) && (/FBAN|FBAV|FB_IAB|Instagram|Zalo/i.test(userAgent) || !/Safari\//.test(userAgent))
    if (!inApp || window.innerHeight < window.innerWidth) return window.innerHeight
    return Math.min(window.innerHeight, window.screen.height - (window.screen.height > 780 ? 166 : 110))
  }
  // Khi thanh trình duyệt co giãn, giữ nguyên chiều cao bìa và vị trí các mục bên dưới.
  function sizeScreen() {
    const { style } = document.documentElement
    if (Scenes.compact.matches) style.setProperty('--svh', (visibleHeight() / 100).toFixed(3) + 'px')
    else style.removeProperty('--svh')
  }
  sizeScreen()

  /* Dựng sẵn khi phong bì còn đóng, để lúc thiệp mở ra không còn việc nặng nào. */
  function prepare(main) {
    dressNames(main)
    // Đánh dấu sẵn những phần tử sẽ sáng dần lên lúc thư mở (.is-arriving trong css/invitation.css).
    $$('.hero-content > *', main).forEach((node, i) => {
      if (node.matches('.hero-title')) return
      node.style.setProperty('--n', i)
      node.classList.add('hero-rise')
    })
    for (const node of $$('.hero-invite > *', main)) node.classList.add('hero-rise')
    const below = $('#hero', main).nextElementSibling
    for (const node of [below, below?.nextElementSibling]) node?.classList.add('after-hero')
    Scenes.prepare(main)
    for (const img of $$('img', main)) if (!img.closest('.hero, [aria-hidden="true"]')) soften(img)
  }

  /* Đo đạc cần bố cục thật, nên chạy một lần sau khi các cảnh đã được bày. */
  let measured = false
  function measure(main) {
    if (measured) return
    measured = true
    fitNames(main)
    followScroll()
  }
  let fittedWidth = window.innerWidth
  let fitTimer = 0
  window.addEventListener('resize', () => {
    // Thiệp đã mở thì thanh địa chỉ và bàn phím chỉ thay đổi chiều cao, không dàn lại. Phong bì thì luôn dàn theo chỗ đang có.
    if ($('#envelopeScreen').hidden && fittedWidth === window.innerWidth) return
    fittedWidth = window.innerWidth
    sizeScreen()
    clearTimeout(fitTimer)
    fitTimer = setTimeout(() => { for (const root of $$('#envelopeScreen, #main')) if (!root.hidden) fitNames(root) }, 160)
  }, { passive: true })

  function enter(main, arriving) {
    if (arriving && !reduced.matches) {
      document.body.classList.add('is-arriving')
      setTimeout(() => document.body.classList.remove('is-arriving'), 4600)
    }
    Scenes.enter(main, arriving && !reduced.matches)
    floatHero(main)
    // Đang mở thư thì playOpening() gọi sau, khi tấm ảnh đã bay về tới bìa.
    if (!arriving || reduced.matches) window.GateCanvas?.start()
    Effects.enter(main, arriving && !reduced.matches)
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
      document.fonts?.load('500 40px "Cormorant Garamond"', words).catch(() => {})
    ])
  }

  /*
   * Bản sao của ảnh bìa để bay từ tấm thiệp ra màn hình. Đây là canvas đã vẽ sẵn, mép mờ cũng vẽ sẵn vào trong.
   * Trước đây chính khung ảnh thật bay ra; Safari trên iPhone giải mã lại ảnh mỗi khi khung lớn thêm nên có lúc
   * không kịp vẽ, khách chỉ thấy lớp nền mờ phía sau. Canvas thì luôn giữ sẵn hình, bay cỡ nào cũng có.
   */
  let flyer = null
  function fadeStops(mask) {
    // Đọc các dải mờ thẳng đứng hoặc nằm ngang trong mask-image đã tính: mỗi mốc là [vị trí, độ đục].
    // Dải mờ từ trên xuống thì trình duyệt bỏ luôn phần hướng.
    return Array.from(mask.matchAll(/linear-gradient\((?:(\d+)deg, |to (right), )?((?:rgba?\([^)]*\)[^,)]*,? ?)+)\)/g), ([, angle, right, list]) => {
      const marks = Array.from(list.matchAll(/rgba?\(([^)]*)\)(?: ([\d.]+)%)?/g), ([, color, at], i, all) => [at === undefined ? null : at / 100, Number(color.split(',')[3] ?? 1)])
      marks.forEach((mark, i) => { mark[0] ??= i ? 1 : 0 })
      return { across: angle === '90' || Boolean(right), marks }
    })
  }
  function paintFlyer(frame, cover) {
    const area = frame.getBoundingClientRect(), box = cover.getBoundingClientRect()
    if (!area.width || !cover.naturalWidth) return
    const canvas = make('canvas', 'hero-flyer'), scale = Math.min(window.devicePixelRatio || 1, 2.5, Math.max(1, cover.naturalWidth / box.width))
    canvas.width = Math.round(area.width * scale)
    canvas.height = Math.round(area.height * scale)
    const pen = canvas.getContext('2d')
    pen.scale(canvas.width / area.width, canvas.height / area.height)
    // Cùng cách cắt với object-fit: cover.
    const zoom = Math.max(box.width / cover.naturalWidth, box.height / cover.naturalHeight), wide = cover.naturalWidth * zoom, high = cover.naturalHeight * zoom
    const [px, py] = getComputedStyle(cover).objectPosition.split(' ').map(value => parseFloat(value) / 100)
    pen.beginPath()
    pen.rect(box.left - area.left, box.top - area.top, box.width, box.height)
    pen.clip()
    pen.drawImage(cover, box.left - area.left + (box.width - wide) * px, box.top - area.top + (box.height - high) * py, wide, high)
    pen.globalCompositeOperation = 'destination-in'
    const look = getComputedStyle(frame)
    for (const { across, marks } of fadeStops(look.maskImage || look.webkitMaskImage || '')) {
      const shade = pen.createLinearGradient(0, 0, across ? area.width : 0, across ? 0 : area.height)
      for (const [at, value] of marks) shade.addColorStop(at, 'rgba(0,0,0,' + value + ')')
      pen.fillStyle = shade
      pen.fillRect(0, 0, area.width, area.height)
    }
    canvas.setAttribute('aria-hidden', 'true')
    canvas.style.opacity = 0
    frame.after(canvas)
    flyer = canvas
  }

  /* Các lớp chỉ lộ ra khi mở thư, cùng tấm ảnh bìa in trên thiệp. */
  async function loadLetter(screen) {
    const cover = $('#heroImage')
    const photo = $('#cardPhoto')
    const layers = $$('[data-late], [data-late] *', screen)
    await Promise.all([decode(layers.flatMap(paperUrls)), cover.decode().catch(() => {})])
    const frame = $('.hero-frame')
    if (!cover.currentSrc || !frame.offsetHeight) return
    const gate = Boolean(cover.closest('.is-gate')), print = $('.card-photo', screen)
    if (gate) window.GateCanvas?.prepare($('.hero-photo'), cover, WIND, DEPTH)
    print.classList.toggle('is-gate', gate)
    print.style.setProperty('--photo-ratio', (frame.offsetWidth / frame.offsetHeight).toFixed(4))
    photo.style.objectPosition = getComputedStyle(cover).objectPosition
    photo.src = cover.currentSrc
    await photo.decode().catch(() => {})
    paintFlyer(frame, cover)
  }

  // ---------- Ảnh bìa ----------
  /*
   * Chiều sâu của ảnh bìa: ảnh, cành hoa và đôi chim câu dịch nhẹ theo con trỏ.
   */
  function floatHero(main) {
    const scene = $('#hero', main)
    if (!finePointer.matches || scene.hidden || reduced.matches) return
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

  /* Trong lúc khách ngắm phong bì, nạp trước các ảnh có chiều sâu để lúc mở thư và lúc cuộn không phải dựng gì nặng. */
  async function rehearse() {
    const cover = $('#heroImage')
    if (reduced.matches || $('#envelopeScreen').classList.contains('is-opening')) return
    if (cover.closest('.is-gate')) await window.GateCanvas?.prepare($('.hero-photo'), cover, WIND, DEPTH)
    Effects.rehearse($('#main'))
  }

  // ---------- Phong bì ----------
  function tiltEnvelope(screen) {
    const body = $('.envelope-body', screen)
    const flowers = $$('.envelope-bouquet', screen)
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
        for (const node of flowers) node.style.translate = (-x * 26).toFixed(1) + 'px ' + (-y * 20).toFixed(1) + 'px'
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
    decode([Effects.VEIL])
    setTimeout(rehearse, 2600)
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
    // Lụa dâng lên từ nền màn chờ, hai cụm hoa vươn vào từ hai góc, khung chỉ vàng khép lại.
    show('.envelope-silk', { opacity: 0 }, 1500, 60, 'ease-out')
    for (const node of $$('.leaf-shadow, .sunbeam', screen)) node.animate([{ opacity: 0 }, {}], { duration: 1600, delay: 300, easing: 'ease-out', fill: 'backwards' })
    show('.envelope-frame', { opacity: 0, scale: '1.05' }, 1500, 420)
    for (const [selector, x] of [['.is-top', -1], ['.is-bottom', 1]]) {
      show('.envelope-bouquet' + selector, { opacity: 0, translate: x * 34 + '% ' + x * 22 + '%', rotate: x * -9 + 'deg' }, 1900, 260)
    }
    show('.envelope-sprig', { opacity: 0, scale: '.4', rotate: '-24deg' }, 1000, 640, 'cubic-bezier(.3,1.35,.5,1)')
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
   * Màn mở thư, khoảng 5 giây, mọi nhịp gối lên nhau và khớp với assets/audio/sfx-opening.mp3:
   * dấu sáp nhận cú chạm, tỏa hai vòng nhũ và vụn vàng → ống kính tiến vào giữa hai cụm hoa → nơ lụa tuột, nhành hoa rời ra
   * → nắp thư nâng lên cùng dấu sáp nguyên vẹn, lộ lớp lót hoa văn, tia sáng tỏa ra → tấm thiệp viền vàng trượt lên giữa cánh hoa
   * → tấm ảnh trên thiệp lớn dần thành ảnh bìa trong lúc dải voan bay chéo qua màn hình, hai sợi sáng theo ra và viết tên hai bạn.
   * Mốc giờ nằm trong BEAT. Cả chuỗi được hẹn một lần rồi giao cho trình duyệt chạy, không có đoạn nào chờ JavaScript.
   * Chạm lần nữa để xem ngay nội dung.
   */
  const BEAT = { loosen: 340, ribbon: 760, flap: 1450, card: 2300, bloom: 3700 }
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
    const opened = performance.now()
    // Hẹn theo giờ của màn mở, nên các nhịp không cộng dồn sai số.
    const at = ms => hurried ? Promise.resolve() : Promise.race([wait(ms - (performance.now() - opened)), rush])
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
    // Thiệp nhô lên nửa bề rộng phong bì; canh để cả cụm thư và thiệp nằm giữa phần màn hình khách nhìn thấy.
    const middle = visibleHeight() / 2
    const rise = -.5 * width
    const drop = middle - .0875 * width - top
    const mouth = top + drop + width * .06
    const pose = (y, turn, size) => 'perspective(1300px) translateY(' + y.toFixed(1) + 'px) rotateX(' + turn + 'deg) scale(' + size + ')'
    const tilt = getComputedStyle(body).transform
    const now = node => { const { transform } = getComputedStyle(node); return transform === 'none' ? 'scale(1)' : transform }
    screen.classList.add('is-opening')
    navigator.vibrate?.(12)

    // Dấu sáp nhận cú chạm: lún xuống, bật lên, tỏa hai vòng nhũ.
    running.push(part('.wax-seal').animate([{ transform: 'none' }, { transform: 'scale(.92)', offset: .28 }, { transform: 'scale(1.09)', offset: .62 }, { transform: 'none' }],
      { duration: 900, easing: 'ease-in-out', pseudoElement: '::after' }))
    play('.seal-ring', 60, 1050, 'cubic-bezier(.2,.6,.3,1)', { opacity: 1, transform: 'scale(.98)' }, { opacity: 0, transform: 'scale(3.1)' })
    play('.seal-glow', 0, 1200, 'ease-out', { opacity: .9, transform: 'scale(1.1)' }, { opacity: 1, transform: 'scale(1.9)', offset: .4 }, { opacity: 0, transform: 'scale(3.2)' })
    // Chữ lùi đi, ống kính tiến vào: lụa lớn dần, hoa lướt qua hai bên, phong bì ngả nhẹ rồi về giữa màn hình.
    play('.envelope-heading', 120, 680, 'ease-in-out', { opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 -34px' })
    play('.envelope-actions', 0, 460, 'ease-in-out', { opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 22px' })
    play('.envelope-silk', 150, 4300, 'cubic-bezier(.4,0,.3,1)', { transform: now(part('.envelope-silk')) }, { transform: 'scale(1.22)' })
    play('.envelope-frame', 150, 1500, 'ease-in', { opacity: 1, scale: '1' }, { opacity: 0, scale: '1.16' })
    for (const [selector, x, y] of [['.is-top', -52, -40], ['.is-bottom', 54, 46]]) {
      const flowers = part('.envelope-bouquet' + selector)
      play(flowers, 200, 3300, 'cubic-bezier(.5,0,.35,1)', { transform: now(flowers) }, { transform: 'translate(' + x + '%,' + y + '%) scale(1.75) rotate(' + (x > 0 ? 10 : -10) + 'deg)' })
    }
    play(body, 240, 2100, SOFT, { transform: tilt === 'none' ? pose(0, 0, 1) : tilt }, { transform: pose(drop * .7, 9, 1.05), offset: .5 }, { transform: pose(drop, 0, 1.06) })
    // Nơ lụa tuột khỏi nút, nhành hoa rời ra, dải lụa rút về hai mép.
    const { ribbon, flap: lift } = BEAT
    play('.envelope-sprig', ribbon - 120, 1050, 'cubic-bezier(.5,0,.7,.5)', { transform: 'none', opacity: 1 }, { transform: 'translate(7%, -9%) rotate(7deg) scale(1.08)', opacity: 1, offset: .4 }, { transform: 'translate(46%, 64%) rotate(48deg) scale(1.02)', opacity: 0 })
    play('.bow-loop', ribbon, 820, 'cubic-bezier(.5,0,.3,1)', { transform: 'none' }, { transform: 'scale(1.06,.94)', offset: .22 }, { transform: 'scale(.06,.34)' })
    play('.bow-tail', ribbon, 980, 'cubic-bezier(.45,0,.4,1)', { transform: 'none', opacity: 1 }, { transform: 'rotate(-11deg) scale(.88,1.16)', opacity: 1, offset: .5 }, { transform: 'translateY(34%) rotate(8deg) scale(.7,1.12)', opacity: 0 })
    play('.bow-loop', ribbon + 640, 180, 'linear', { opacity: 1 }, { opacity: 0 })
    play('.ribbon-band', ribbon + 300, 980, 'cubic-bezier(.6,0,.25,1)', { transform: 'none' }, { transform: 'translateX(-102%)' })
    // Nắp thư nâng lên cùng dấu sáp.
    const lifting = 1400
    const hinge = 'cubic-bezier(.48,.02,.2,1)'
    // Đổi mặt giấy đúng lúc nắp dựng thẳng đứng (giữa nhịp), khi cả hai mặt chỉ còn là một đường mảnh.
    // Không dùng backface-visibility vì Safari không ẩn mặt sau trong lúc đang chuyển động.
    play('.flap-outside, .wax-seal', lift, lifting, hinge, { transform: 'rotateX(0deg)', opacity: 1 },
      { transform: 'rotateX(90deg)', opacity: 1, offset: .5 }, { transform: 'rotateX(90deg)', opacity: 0, offset: .5 }, { transform: 'rotateX(180deg)', opacity: 0 })
    play('.flap-inside', lift, lifting, hinge, { transform: 'rotateX(-180deg)', opacity: 0 },
      { transform: 'rotateX(-90deg)', opacity: 0, offset: .5 }, { transform: 'rotateX(-90deg)', opacity: 1, offset: .5 }, { transform: 'rotateX(0deg)', opacity: 1 })
    play('.envelope-shade', lift, 660, 'ease-out', { opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(5%) scale(1.04)' })
    play('.flap-sheen i', lift + 760, 1300, 'ease-in-out', { transform: 'translateX(-140%) skewX(-16deg)' }, { transform: 'translateX(330%) skewX(-16deg)' })
    // Ánh sáng ấm dâng lên từ miệng thư.
    part('.envelope-rays').style.top = mouth.toFixed(0) + 'px'
    const reach = Math.max(window.innerWidth, window.innerHeight) / 360
    play('.envelope-rays', lift + 420, 3000, 'ease-in-out', { opacity: 0, transform: 'scale(' + (reach * .6).toFixed(2) + ') rotate(-10deg)' },
      { opacity: .85, offset: .38 }, { opacity: 0, transform: 'scale(' + (reach * 2).toFixed(2) + ') rotate(22deg)' })
    play('.envelope-glow', lift + 420, 1000, 'ease-in-out', { opacity: 0 }, { opacity: 1 })
    // Thiệp trượt ra, viền vàng bắt sáng.
    const slide = play(card, BEAT.card, 1350, 'cubic-bezier(.4,0,.1,1)', { transform: 'translateY(0)' }, { transform: 'translateY(' + rise.toFixed(1) + 'px)' })
    play('.card-sheen i', BEAT.card + 520, 1100, 'ease-in-out', { transform: 'translateX(-140%) skewX(-16deg)' }, { transform: 'translateX(330%) skewX(-16deg)' })

    // Vụn vàng bật ra khỏi dấu sáp, rồi hoa và vàng dâng lên từ miệng thư theo tấm thiệp.
    const seal = part('.wax-seal').getBoundingClientRect()
    at(BEAT.loosen).then(() => { if (!hurried) petals?.burst(seal.left + seal.width / 2, seal.top + seal.height / 2, 20, { power: .5, spread: 1, reach: seal.width * .3, gold: 1 }) })
    // Bật chạm-để-lướt sau nhịp đầu, để cú chạm đúp không bỏ qua cả màn mở.
    await at(420)
    screen.addEventListener('pointerdown', hurry)
    await at(lift + 200)
    // Màn phong bì còn che kín, nên bỏ khóa trang nội dung ngay từ đây: việc này bắt trình duyệt tính lại kiểu cho cả trang.
    document.body.classList.add('is-primed')
    $('#main').inert = false
    for (const [ms, amount] of [[lift + 520, 12], [BEAT.card + 180, 15], [BEAT.card + 620, 15], [BEAT.card + 1000, 10]]) {
      await at(ms)
      if (!hurried) petals?.burst(window.innerWidth / 2, mouth, amount, { power: .84, spread: .34, reach: width * .32, gold: .6 })
    }
    // Hai sợi sáng rời miệng thư, tìm tới chỗ tên hai bạn đúng lúc chữ bắt đầu được viết.
    if (!hurried) Effects.kindle(window.innerWidth / 2, mouth, width, BEAT.bloom + 230 - (performance.now() - opened))
    await Promise.race([slide.finished.catch(() => {}), rush])
    // Để khách đọc trọn hai bên lề thiệp rồi mới phóng tấm ảnh qua vùng chữ.
    const captions = '.card-monogram, .card-copy'
    if (hurried) {
      for (const node of $$(captions, screen)) node.style.opacity = 0
    } else {
      await at(BEAT.bloom + 60)
      const fade = play(captions, 0, 170, 'ease-in', { opacity: 1 }, { opacity: 0 })
      await Promise.race([fade.finished.catch(() => {}), rush])
    }
    screen.removeEventListener('pointerdown', hurry)

    // Tấm ảnh trong thư lớn dần thành ảnh bìa, dải voan bay chéo qua che đường nối giữa hai cảnh.
    const picture = part('.card-photo')
    const from = picture.getBoundingClientRect()
    const flies = handOver()
    const leaving = hurried ? 380 : 820
    if (!hurried) Effects.unveil(260)
    play('.envelope', 0, leaving, 'ease-in-out', { opacity: 1, translate: '0 0', scale: '1' }, { opacity: 0, translate: '0 ' + (width * .16).toFixed(0) + 'px', scale: '1.12' })
    if (!flies) {
      await screen.animate([{ opacity: 1 }, { opacity: 0 }], { duration: leaving, easing: 'ease-in-out', fill: 'both' }).finished.catch(() => {})
      return
    }
    const frame = $('.hero-frame'), plane = flyer ?? frame
    const to = plane.getBoundingClientRect(), long = hurried ? 620 : 1350
    const flight = plane.animate([
      { transform: 'translate(' + (from.left + from.width / 2 - to.left - to.width / 2).toFixed(2) + 'px,' +
        (from.top + from.height / 2 - to.top - to.height / 2).toFixed(2) + 'px) scale(' + (from.width / to.width).toFixed(4) + ')' },
      { transform: 'none' }
    ], { duration: long, easing: 'cubic-bezier(.5,.02,.14,1)', fill: 'backwards' })
    if (!flyer) {
      picture.style.opacity = 0
      await flight.finished.catch(() => {})
      window.GateCanvas?.start()
      return
    }
    // Khung ảnh thật nằm yên tại chỗ, chỉ hiện ra bên dưới khi bản sao đã khớp vào chỗ nên không thấy ảnh đôi. Bản sao tan sau khi ảnh thật đã được vẽ.
    flyer.style.opacity = 1
    picture.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, fill: 'forwards' })
    frame.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 340, delay: long * .84, easing: 'ease-in-out', fill: 'backwards' })
    await flight.finished.catch(() => {})
    await $('#heroImage').decode().catch(() => {})
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const copy = flyer
    flyer = null
    copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, delay: 250, easing: 'ease-in-out', fill: 'both' }).finished.catch(() => {}).then(() => {
      // Trả lại bộ nhớ của canvas ngay, không đợi trình duyệt dọn.
      copy.width = copy.height = 0
      copy.remove()
      window.GateCanvas?.start()
    })
  }

  return Object.freeze({ prepare, measure, enter, soften, dressNames, loadEnvelope, loadLetter, paperUrls,
    tiltEnvelope, presentEnvelope, playOpening, slideTo, reduced })
})()
