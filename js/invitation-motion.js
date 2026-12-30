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
  const Space = window.EnvelopeSpace
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
  const quietText = window.matchMedia('(prefers-reduced-motion: reduce)')
  const OUT = 'cubic-bezier(.19,.84,.24,1)'
  const SOFT = 'cubic-bezier(.45,.05,.2,1)'
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  const { waitForMotions } = reduced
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

    // Lời cảm ơn đã có nút "Lên đầu trang" của nó: thấy nút ấy thì hai mũi tên tròn lui đi, chỉ còn một chỗ để bấm.
    const lift = $('#loi-cam-on a.btn')
    if (lift) new IntersectionObserver(([entry]) => {
      for (const round of [toTop, $('#nextScene')]) round.classList.toggle('is-spare', entry.isIntersecting)
    }).observe(lift)

    // Đánh dấu mục đang xem trên thanh điều hướng nhanh.
    const links = $$('a[href^="#"]', nav).filter(link => !link.hidden)
    const inside = new Set()
    const spy = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) inside[isIntersecting ? 'add' : 'delete'](target)
      // Đứng giữa hai mục, hoặc mục nằm trong một mục khác, thì chỉ sáng mục tới sau.
      const current = [...inside].reduce((first, other) => first.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING ? other : first, [...inside][0])
      for (const link of links) {
        const on = Boolean(current) && link.getAttribute('href') === '#' + current.id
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
    for (const img of $$('img', main)) if (!img.closest('.hero, .portrait-photo, [aria-hidden="true"]')) soften(img)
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
    fitTimer = setTimeout(() => {
      for (const root of $$('#envelopeScreen, #main')) if (!root.hidden) fitNames(root)
      const screen = $('#envelopeScreen')
      if (flyer && !screen.hidden && !screen.classList.contains('is-opening') && Number(flyer.dataset.viewport) !== innerWidth) {
        releaseFlyer(flyer)
        flyer = null
        loadLetter(screen)
      }
    }, 160)
  }, { passive: true })

  function enter(main, arriving) {
    if (arriving && !reduced.matches) {
      document.body.classList.add('is-arriving')
      setTimeout(() => document.body.classList.remove('is-arriving'), 1950)
    }
    Scenes.enter(main, arriving && !reduced.matches)
    floatHero(main)
    Effects.enter(main, arriving && !reduced.matches)
  }

  // ---------- Tải cảnh đầu ----------
  const decoded = new Map()
  function decode(urls) {
    return Promise.all(urls.map(url => {
      if (decoded.has(url)) return decoded.get(url).ready
      const image = new Image()
      image.src = url
      // Giữ tham chiếu để trình duyệt không bỏ ảnh đã giải mã trước khi vẽ.
      const ready = image.decode().catch(() => {})
      decoded.set(url, { image, ready })
      return ready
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
    const papers = decode(layers.flatMap(paperUrls))
    return Promise.all([
      papers,
      // Không gian ba chiều được chờ thêm tối đa hơn một giây sau khi đủ ảnh; chưa kịp thì các lớp ảnh phẳng hiện trước.
      Promise.race([Space?.prepare(screen), papers.then(() => wait(1400))]),
      document.fonts?.load('500 40px "Cormorant Garamond"', words).catch(() => {})
    ])
  }

  /*
   * Bản sao của ảnh bìa để bay từ tấm thiệp ra màn hình. Đây là canvas đã vẽ sẵn, mép mờ cũng vẽ sẵn vào trong.
   * Trước đây chính khung ảnh thật bay ra; Safari trên iPhone giải mã lại ảnh mỗi khi khung lớn thêm nên có lúc
   * không kịp vẽ, khách chỉ thấy lớp nền mờ phía sau. Canvas thì luôn giữ sẵn hình, bay cỡ nào cũng có.
   */
  let flyer = null
  function releaseFlyer(canvas) {
    canvas.width = canvas.height = 0
    canvas.remove()
  }
  function releaseEnvelope() {
    decoded.clear()
    if (flyer) releaseFlyer(flyer)
    flyer = null
  }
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
    if (!area.width || !area.height || !box.width || !box.height || !cover.naturalWidth) return
    const canvas = make('canvas', 'hero-flyer'), scale = Math.min(window.devicePixelRatio || 1, 2.5, Math.max(1, cover.naturalWidth / box.width))
    canvas.width = Math.round(area.width * scale)
    canvas.height = Math.round(area.height * scale)
    const pen = canvas.getContext('2d')
    if (!pen) return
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
    // Khung giấy trên máy tính đi cùng ảnh, tránh bật viền khi chuyển sang ảnh thật.
    canvas.style.boxShadow = look.boxShadow
    canvas.style.borderRadius = look.borderRadius
    canvas.dataset.viewport = String(innerWidth)
    for (const { across, marks } of fadeStops(look.maskImage || look.webkitMaskImage || '')) {
      const shade = pen.createLinearGradient(0, 0, across ? area.width : 0, across ? 0 : area.height)
      for (const [at, value] of marks) shade.addColorStop(at, 'rgba(0,0,0,' + value + ')')
      pen.fillStyle = shade
      pen.fillRect(0, 0, area.width, area.height)
    }
    canvas.setAttribute('aria-hidden', 'true')
    flyer = canvas
  }

  /* Các lớp chỉ lộ ra khi mở thư, cùng tấm ảnh bìa in trên thiệp. */
  async function loadLetter(screen) {
    const cover = $('#heroImage')
    const photo = $('#cardPhoto')
    const layers = $$('[data-late], [data-late] *', screen)
    await Promise.all([decode(layers.flatMap(paperUrls)), cover.decode().catch(() => {})])
    const frame = $('.hero-frame')
    if (!cover.naturalWidth || !frame.offsetHeight || screen.classList.contains('is-leaving')) return
    const gate = Boolean(cover.closest('.is-gate')), print = $('.card-photo', screen)
    if (gate) window.GateCanvas?.prepare($('.hero-photo'), cover, WIND, DEPTH)
    print.classList.toggle('is-gate', gate)
    print.style.setProperty('--photo-ratio', (frame.offsetWidth / frame.offsetHeight).toFixed(4))
    photo.style.objectPosition = getComputedStyle(cover).objectPosition
    photo.src = cover.currentSrc
    await photo.decode().catch(() => {})
    if (!screen.classList.contains('is-leaving')) paintFlyer(frame, cover)
  }

  // ---------- Ảnh bìa ----------
  /*
   * Chiều sâu của ảnh bìa: ảnh, cành hoa và đôi chim câu dịch nhẹ theo con trỏ.
   */
  function floatHero(main) {
    const scene = $('#hero', main)
    if (!finePointer.matches || scene.hidden || reduced.matches) return
    let aimX = 0, aimY = 0, x = 0, y = 0
    let frame = 0, last = 0
    let inView = false
    function reset() {
      cancelAnimationFrame(frame)
      frame = 0
      aimX = aimY = x = y = 0
      scene.style.removeProperty('--px')
      scene.style.removeProperty('--py')
    }
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      if (!inView) reset()
    }).observe(scene)
    function follow(now) {
      const ease = 1 - Math.exp(-Math.min(50, now - last) / 215)
      last = now
      x += (aimX - x) * ease
      y += (aimY - y) * ease
      const moving = Math.abs(x - aimX) > .003 || Math.abs(y - aimY) > .003
      scene.style.setProperty('--px', (moving ? x : aimX).toFixed(4))
      scene.style.setProperty('--py', (moving ? y : aimY).toFixed(4))
      frame = moving ? requestAnimationFrame(follow) : 0
    }
    function lean(x, y) {
      aimX = x
      aimY = y
      if (frame) return
      last = performance.now()
      frame = requestAnimationFrame(follow)
    }
    window.addEventListener('pointermove', event => {
      if (!inView || main.inert || event.pointerType === 'touch') return
      lean(event.clientX / window.innerWidth * 2 - 1, event.clientY / window.innerHeight * 2 - 1)
    }, { passive: true })
    document.documentElement.addEventListener('pointerleave', () => {
      if (inView && (aimX || aimY)) lean(0, 0)
    })
  }

  /* Trong lúc khách ngắm phong bì, nạp trước các ảnh có chiều sâu để lúc mở thư và lúc cuộn không phải dựng gì nặng. */
  async function rehearse() {
    const cover = $('#heroImage')
    if (reduced.matches || $('#envelopeScreen').classList.contains('is-opening')) return
    if (cover.closest('.is-gate')) await window.GateCanvas?.prepare($('.hero-photo'), cover, WIND, DEPTH)
    Effects.rehearse($('#main'))
  }

  // ---------- Phong bì ----------
  /*
   * Màn chờ giao cảnh: vòng nhũ "Q & M" bay xuống và hóa thành dấu sáp, trong lúc phong bì
   * và tên hai bạn cùng hiện ra. Nút mở thiệp bấm được ngay từ đầu nhịp này.
   */
  async function presentEnvelope(splash, screen) {
    screen.classList.add('is-ready')
    fitNames(screen)
    // Gọi sẵn phần ruột thư trong lúc phong bì đang hiện ra.
    if (!reduced.matches) {
      decode($$('[data-late], [data-late] *', screen).flatMap(paperUrls))
      setTimeout(rehearse, 2600)
    }
    Space?.enter()
    if (splash.hidden) return
    splash.classList.add('is-done')
    splash.style.background = 'none'
    splash.style.pointerEvents = 'none'
    const mark = $('.splash-mark', splash)
    const text = $('.splash-text', splash)
    const leave = (node, time, delay = 0) => node.animate([{ opacity: getComputedStyle(node).opacity }, { opacity: 0 }],
      { duration: time, delay, easing: 'ease-in', fill: 'both' })
    if (reduced.matches) {
      await waitForMotions([leave(mark, 180), leave(text, 180)])
      splash.hidden = true
      return
    }
    const entrance = []
    const show = (selector, frame, duration, delay = 0, easing = OUT) => $$(selector, screen).map((node, i) => {
      const motion = node.animate([frame, {}], { duration, delay: delay + i * 240, easing, fill: 'backwards' })
      entrance.push(motion)
      return motion
    })
    const from = mark.getBoundingClientRect()
    const to = $('.wax-seal', screen).getBoundingClientRect()
    const title = $('.envelope-title', screen)

    leave(text, 160)
    mark.animate([
      { transform: 'none' },
      { transform: 'translate(' + (to.left + to.width / 2 - from.left - from.width / 2) + 'px,' +
        (to.top + to.height / 2 - from.top - from.height / 2) + 'px) scale(' + to.width / (from.width * .88) + ')' }
    ], { duration: 780, easing: SOFT, fill: 'both' })
    const landed = waitForMotions([leave(mark, 300, 560)])

    show('.envelope', { opacity: 0 }, 460, 220, 'ease-out')
    show('.envelope', { translate: '0 40px', scale: '.94' }, 1050, 140)
    show('.bow-loop', { transform: 'scale(.24, .5)' }, 900, 560, 'cubic-bezier(.3,1.35,.5,1)').forEach(motion => motion.effect.updateTiming({ delay: 560 }))
    show('.bow-tail', { transform: 'rotate(16deg) scale(.5)' }, 950, 600, 'cubic-bezier(.3,1.35,.5,1)').forEach(motion => motion.effect.updateTiming({ delay: 600 }))
    // Gian phòng sáng lên từ nền màn chờ trong lúc rèm vén ra và hai cụm hoa vươn vào từ hai góc.
    show('.envelope-space', { opacity: 0 }, 1100, 40, 'ease-out')
    if (!Space?.live) for (const [selector, x] of [['.is-top', -1], ['.is-bottom', 1]]) {
      show('.envelope-bouquet' + selector, { opacity: 0, translate: x * 34 + '% ' + x * 22 + '%', rotate: x * -9 + 'deg' }, 1900, 260)
    }
    show('.envelope-sprig', { opacity: 0, scale: '.4', rotate: '-24deg' }, 1000, 640, 'cubic-bezier(.3,1.35,.5,1)')
    if (!quietText.matches) {
      show('.guest-line, .eyebrow', { opacity: 0, translate: '0 14px' }, 800, 220)
      title.classList.add('is-writing')
      show('.envelope-title .name', { transform: 'translateX(-100%)' }, 1050, 320, SOFT)
      show('.envelope-title .name-text', { transform: 'translateX(calc(100% + .6em))' }, 1050, 320, SOFT)
      show('.envelope-title .amp', { opacity: 0, scale: '.7' }, 800, 640)
      show('.envelope-date, .envelope-lunar', { opacity: 0, translate: '0 12px' }, 800, 860)
        .forEach((motion, i) => motion.effect.updateTiming({ delay: 860 + i * 90 }))
      show('.envelope-actions', { opacity: 0, translate: '0 18px' }, 800, 760)
    }
    const entered = waitForMotions(entrance)
    await landed
    splash.hidden = true
    await entered
    for (const motion of entrance) motion.cancel()
    title.classList.remove('is-writing')
  }

  // Giữ nhịp chạm, rút lụa và mở nắp theo tiếng giấy của sfx-opening.mp3.
  // Ảnh nối trực tiếp từ tấm thiệp sang bìa, không cần lớp phủ che điểm giao.
  const BEAT = { ribbon: 760, flap: 1450, card: 2300 }
  async function playOpening(screen, handOver) {
    const motions = []
    const animate = (node, frames, timing) => {
      const motion = node.animate(frames, timing)
      motions.push(motion)
      return motion
    }
    try {
      await animateOpening(screen, handOver, animate)
    } finally {
      for (const motion of motions) motion.cancel()
      releaseEnvelope()
    }
  }

  async function animateOpening(screen, handOver, animate) {
    const part = selector => $(selector, screen)
    const body = part('.envelope-body')
    const envelope = part('.envelope')
    const card = part('.envelope-card')
    const play = (target, start, duration, easing, ...frames) => {
      const nodes = typeof target === 'string' ? $$(target, screen) : [target]
      return nodes.map(node => animate(node, frames, { duration, delay: start, easing, fill: 'both' }))[0]
    }
    const width = body.offsetWidth
    // Tính cả độ trôi tại lúc dừng phong bì, rồi đưa thiệp về giữa từ đúng vị trí ấy.
    let top = -screen.scrollTop
    for (let node = body; node && node !== screen; node = node.offsetParent) top += node.offsetTop
    const drift = getComputedStyle(envelope).transform
    if (drift !== 'none') top += new DOMMatrixReadOnly(drift).m42
    // Dịch phong bì xuống vừa đủ để tấm thiệp nhô ra mà cả cụm vẫn cân giữa màn hình.
    const rise = -.56 * width
    const drop = visibleHeight() / 2 - .06 * width - top
    const pose = (y, pitch, yaw, size) => 'perspective(1300px) translateY(' + y.toFixed(1) + 'px) rotateX(' + pitch + 'deg) rotateY(' + yaw + 'deg) scale(' + size + ')'
    const tilt = getComputedStyle(envelope)
    const pitch = Number(tilt.getPropertyValue('--ey')) * 5
    const yaw = Number(tilt.getPropertyValue('--ex')) * -8
    screen.classList.add('is-opening')
    // Dấu sáp chỉ lún nhẹ dưới ngón tay. Nhả chậm về đúng kích thước ban đầu.
    for (const [node, pseudo] of [[part('.wax-seal'), '::after'], [part('.seal-light'), null]]) {
      animate(node, [{ transform: 'scale(1)' }, { transform: 'scale(.958)', offset: .35 }, { transform: 'scale(1)' }],
        { duration: 440, easing: 'ease-in-out', ...pseudo && { pseudoElement: pseudo } })
    }
    play('.seal-glow', 0, 360, 'ease-out', {}, { opacity: 0 })
    play('.envelope-heading', 60, 490, 'ease-in-out', { opacity: 1, translate: '0 0' }, { opacity: 0, translate: quietText.matches ? '0 0' : '0 -10px' })
    play('.envelope-actions', 0, 350, 'ease-in-out', { opacity: 1 }, { opacity: 0 })

    // Máy không vẽ được chiều sâu dùng cùng một chuyển động tiến nhẹ qua ba lớp rèm.
    Space?.fly()
    if (!Space?.live) {
      for (const [selector, size] of [['.space-room', 1.055], ['.space-drape.is-far', 1.12], ['.space-drape.is-near', 1.26]]) {
        play(selector, 0, 3200, SOFT, { transform: 'none' }, { transform: 'scale(' + size + ')' })
      }
      play('.envelope-bouquet', 0, 3200, SOFT, { transform: 'none' }, { transform: 'scale(1.28)' })
    }
    play(body, 120, 1560, SOFT, { transform: pose(0, pitch, yaw, 1) }, { transform: pose(drop, 0, 0, 1.035) })
    play('.envelope-shadow', 120, 1560, SOFT, { transform: 'none' }, { transform: 'translateY(' + drop.toFixed(1) + 'px) scale(1.035)' })
    // Nơ lụa tuột khỏi nút, nhành hoa rời ra, dải lụa rút về hai mép.
    const { ribbon, flap: lift } = BEAT
    play('.envelope-sprig', ribbon - 120, 1050, 'cubic-bezier(.5,0,.7,.5)', { transform: 'none', opacity: 1 }, { transform: 'translate(4%, 3%) rotate(4deg)', opacity: 1, offset: .4 }, { transform: 'translate(23%, 37%) rotate(22deg)', opacity: 0 })
    play('.bow-loop', ribbon, 820, 'cubic-bezier(.5,0,.3,1)', { transform: 'none' }, { transform: 'scale(1.015,.98)', offset: .22 }, { transform: 'scale(.06,.34)' })
    play('.bow-tail', ribbon, 980, 'cubic-bezier(.45,0,.4,1)', { transform: 'none', opacity: 1 }, { transform: 'rotate(-5deg) scale(.94,1.05)', opacity: 1, offset: .5 }, { transform: 'translateY(24%) rotate(4deg) scale(.78,1.04)', opacity: 0 })
    play('.bow-loop', ribbon + 640, 180, 'linear', { opacity: 1 }, { opacity: 0 })
    play('.ribbon-band', ribbon + 300, 980, 'cubic-bezier(.6,0,.25,1)', { transform: 'none' }, { transform: 'translateX(-102%)' })
    // Nắp thư nâng lên cùng dấu sáp.
    const lifting = 1110
    const hinge = 'cubic-bezier(.48,.02,.2,1)'
    // Đổi mặt giấy đúng lúc nắp dựng thẳng đứng (giữa nhịp), khi cả hai mặt chỉ còn là một đường mảnh.
    // Không dùng backface-visibility vì Safari không ẩn mặt sau trong lúc đang chuyển động.
    play('.flap-outside, .wax-seal', lift, lifting, hinge, { transform: 'rotateX(0deg)', opacity: 1 },
      { transform: 'rotateX(90deg)', opacity: 1, offset: .5 }, { transform: 'rotateX(90deg)', opacity: 0, offset: .5 }, { transform: 'rotateX(180deg)', opacity: 0 })
    play('.flap-inside', lift, lifting, hinge, { transform: 'rotateX(-180deg)', opacity: 0 },
      { transform: 'rotateX(-90deg)', opacity: 0, offset: .5 }, { transform: 'rotateX(-90deg)', opacity: 1, offset: .5 }, { transform: 'rotateX(0deg)', opacity: 1 })
    play('.envelope-shade', lift, 480, 'ease-out', { opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(5%) scale(1.04)' })
    play('.flap-sheen i', lift + 520, 980, 'ease-in-out', { transform: 'translateX(-140%) skewX(-16deg)' }, { transform: 'translateX(330%) skewX(-16deg)' })
    play('.envelope-glow', lift + 400, 900, 'ease-in-out', { opacity: 0 }, { opacity: .28, offset: .55 }, { opacity: 0 })

    // Vừa qua mép nắp, tấm thiệp tăng tốc rồi chậm dần để người xem kịp nhận ra ảnh.
    const slide = play(card, BEAT.card, 900, 'cubic-bezier(.33,.02,.19,1)',
      { transform: 'translateY(0)' }, { transform: 'translateY(' + rise.toFixed(1) + 'px)' })
    play('.card-sheen i', BEAT.card + 190, 730, 'ease-in-out', { transform: 'translateX(-140%) skewX(-16deg)' }, { transform: 'translateX(330%) skewX(-16deg)' })
    await waitForMotions([slide])

    // Bản sao bay trên phong bì. Ảnh thật giữ nguyên vị trí và luôn sẵn để lộ ra khi phong bì tan.
    const picture = part('.card-photo')
    const from = picture.getBoundingClientRect()
    const copy = flyer
    flyer = null
    // Nếu khách xoay máy trong lúc rút thiệp, bản sao có thể còn khung cắt cũ.
    const canFly = Boolean(copy && Number(copy.dataset.viewport) === innerWidth && from.width && from.height && slide.playState === 'finished')
    const fadeOut = (node, duration, delay = 0) => animate(node, [{ opacity: 1 }, { opacity: 0 }],
      { duration, delay, easing: 'ease-in-out', fill: 'both' })
    try {
      const atCover = handOver(canFly)
      const heroFrame = $('.hero-frame')
      const to = heroFrame.getBoundingClientRect()
      if (!canFly || !atCover || !to.width || !to.height) {
        await waitForMotions([fadeOut(screen, 480)])
        return
      }
      const long = 1000
      Object.assign(copy.style, { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: to.height + 'px' })
      document.body.append(copy)
      const flight = animate(copy, [
        { transform: 'translate(' + (from.left + from.width / 2 - to.left - to.width / 2).toFixed(2) + 'px,' +
          (from.top + from.height / 2 - to.top - to.height / 2).toFixed(2) + 'px) scale(' +
          (from.width / to.width).toFixed(4) + ',' + (from.height / to.height).toFixed(4) + ')' },
        { transform: 'none' }
      ], { duration: long, easing: 'cubic-bezier(.38,.06,.18,1)', fill: 'backwards' })
      picture.style.visibility = 'hidden'
      // Khi ảnh tiến lên, phong bì lùi xuống. Chỉ lộ ảnh thật khi hai khung đã gần trùng khít.
      play('.envelope', 0, 640, SOFT, { translate: '0 0' }, { translate: '0 8%' })
      const paper = fadeOut(envelope, 460, 60)
      const room = fadeOut(screen, 610, 190)
      const frame = play(heroFrame, 820, 160, 'ease-in-out', { opacity: 0 }, { opacity: 1 })
      const landing = [flight, paper, room, frame, fadeOut(copy, 170, long - 40)]
      const widthAtLaunch = innerWidth
      const interrupted = () => {
        if (innerWidth !== widthAtLaunch || Math.abs(scrollY) > 2) for (const motion of landing) motion.cancel()
      }
      window.addEventListener('resize', interrupted)
      window.addEventListener('scroll', interrupted, { passive: true })
      try {
        await waitForMotions(landing)
      } finally {
        window.removeEventListener('resize', interrupted)
        window.removeEventListener('scroll', interrupted)
      }
    } finally {
      if (copy) releaseFlyer(copy)
    }
  }

  return Object.freeze({ prepare, measure, enter, soften, dressNames, loadEnvelope, loadLetter, paperUrls,
    presentEnvelope, playOpening, releaseEnvelope, slideTo, reduced })
})()
