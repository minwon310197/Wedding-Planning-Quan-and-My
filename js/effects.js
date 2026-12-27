/*
 * Hiệu ứng riêng của từng phần thiệp: gió đưa cánh hoa sang phần mới, đôi bướm giấy bay theo khách, tiêu đề
 * hiện từng chữ, khung vòm mở ra, vườn đêm lên đèn, rèm sảnh tiệc kéo lên, ảnh thả xuống dải lụa, lời cảm ơn được viết ra.
 * - Mỗi hiệu ứng chạy một lần khi khách cuộn tới, giống nhau trên mọi thiết bị. Không giữ màn hình, không lái tay cuộn.
 * - Chỉ dùng transform, opacity và clip-path. Hoạt cảnh được dựng khi phần tử sắp vào màn hình, chạy xong thì trả lại
 *   phần tử như cũ, nên lúc đọc máy gần như không phải làm gì.
 * - Liên kết có ?calm=1 (js/motion-choice.js) thì mọi thứ đứng yên và hiện đủ.
 */
'use strict';
window.InvitationEffects = (() => {
  const $ = (selector, root = document) => root.querySelector(selector)
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector))
  const calm = window.MotionChoice
  const phone = window.matchMedia('(max-width: 720px)')
  const OUT = 'cubic-bezier(.19,.84,.24,1)'
  const SPRING = 'cubic-bezier(.34,1.56,.64,1)'
  const SOFT = 'cubic-bezier(.45,.05,.2,1)'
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
  const play = (node, frames, duration, delay = 0, easing = OUT) => node.animate(frames, { duration, delay, easing, fill: 'backwards' })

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
  // Lời cảm ơn chờ tới khi khách thật sự đến nơi mới viết ra.
  const later = watcher(42)
  function drop(node) {
    acts.delete(node)
    for (const observer of [near, soon, later]) observer.unobserve(node)
  }
  function stage(node, build, start) {
    if (!node) return
    if (acts.has(node)) return acts.get(node).push({ build, start })
    acts.set(node, [{ build, start }])
    near.observe(node)
    const eye = node.matches('.finale-content') ? later : soon
    eye.observe(node)
  }

  // ---------- Cánh hoa ----------
  let air
  function petal(size, frames, options) {
    if (air.childElementCount > (phone.matches ? 70 : 110)) return
    const node = make('i', 'fx-petal', air)
    node.style.cssText = 'width:' + size + 'px;height:' + size + 'px;--row:' + Math.floor(random(0, 8)) / 11 * 100 + '%'
    const motion = node.animate(frames, { fill: 'both', ...options })
    motion.onfinish = motion.oncancel = () => node.remove()
  }
  const at = (x, y, turn, scale = 1) => 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + turn.toFixed(0) + 'deg) scale(' + scale + ')'
  const still = () => calm.matches || document.hidden || Boolean($('dialog[open]'))

  /*
   * Một dải nhỏ bay chéo qua rồi mất. veil: lọn voan, gold: vụn vàng lá, drift: luồng cánh hoa hồng.
   * grand: tấm voan phủ kín màn hình, chỉ dùng một lần khi mở thư. Lúc cuộn, dải bay ngang tầm tiêu đề và nhỏ hơn nửa màn hình
   * để không che chữ khách đang đọc. way: 1 từ trái sang, -1 từ phải sang. Chỉ một ảnh trượt bằng transform nên điện thoại chạy nhẹ.
   */
  const sheetUrl = kind => new URL('./assets/generated/scene-' + kind + '.webp', document.baseURI).href
  const VEIL = sheetUrl('veil')
  function sweep(kind, way = 1, delay = 0, grand = false) {
    release()
    const sheet = make('i', 'fx-sweep is-' + kind + (grand ? ' is-grand' : ''), air)
    const side = grand ? innerWidth * 1.15 + sheet.offsetWidth / 2 : innerWidth / 2 + Math.max(sheet.offsetWidth, sheet.offsetHeight) * .6
    const lift = innerHeight * (grand ? .42 : .14), full = kind === 'veil' && !grand ? .8 : 1
    const pose = (x, y, turn, size) => 'translate3d(' + (way * x).toFixed(0) + 'px,' + y.toFixed(0) + 'px,0) rotate(' + way * turn + 'deg) scale(' + way * size + ',' + size + ')'
    const motion = sheet.animate([
      { transform: pose(-side, lift, 14, .86), opacity: .9 * full },
      { transform: pose(0, 0, -2, 1), opacity: full, offset: .5 },
      { transform: pose(side, -lift, -16, 1.18), opacity: .9 * full }
    ], { duration: grand ? 1900 : 2400, delay, easing: 'cubic-bezier(.42,.12,.5,.92)', fill: 'both' })
    motion.onfinish = motion.oncancel = () => sheet.remove()
  }

  /*
   * Sang chương mới: mỗi chương một kiểu (lọn voan, vụn vàng lá, luồng cánh hoa) và một tiếng rất khẽ của riêng nó khi khách đang bật nhạc.
   * Dải bay và tiếng chỉ có ở lần đầu tới chương đó. Cuộn lại thì chỉ còn vài cánh hoa, không có tiếng.
   */
  let lastPass = 0, passing
  function passage(kind, down, fresh) {
    if (still() || performance.now() - lastPass < 1500) return false
    lastPass = performance.now()
    const way = down ? 1 : -1
    // Trong lúc chuyển cảnh, hoa và vụn vàng bay trước nội dung; xong thì lùi lại sau chữ.
    document.body.classList.add('is-passing')
    clearTimeout(passing)
    passing = setTimeout(() => document.body.classList.remove('is-passing'), 2300)
    window.PetalsCanvas?.stream(way, phone.matches ? 12 : 22, kind === 'gold' ? .8 : .4)
    if (!fresh) return false
    window.WeddingMusic?.cue(kind)
    sweep(kind, way)
    return true
  }
  /* Vừa nhảy xa bằng thanh điều hướng thì tấm lụa đã là màn chuyển cảnh, không thêm một lượt nữa. */
  function settled() { lastPass = performance.now() }
  /* Hoa nở bung từ một điểm rồi rơi. */
  function burst(node, amount, reach = 120) {
    if (still() || !node) return
    const box = node.getBoundingClientRect()
    const x = box.left + box.width / 2, y = box.top + box.height / 2
    for (let i = amount; i > 0; i--) {
      const angle = random(0, Math.PI * 2), far = random(.45, 1) * reach, turn = random(0, 360)
      const dx = Math.cos(angle) * far, dy = Math.sin(angle) * far - 30
      petal(random(11, 21), [
        { transform: at(x, y, turn, .2), opacity: 0, easing: 'cubic-bezier(.1,.7,.3,1)' },
        { opacity: 1, offset: .08 },
        { transform: at(x + dx, y + dy, turn + 150), opacity: 1, offset: .42, easing: 'cubic-bezier(.4,0,.8,.7)' },
        { transform: at(x + dx * 1.3 + random(-20, 20), y + dy + random(90, 190), turn + 340, .7), opacity: 0 }
      ], { duration: random(1500, 2500) })
    }
  }
  const burstAfter = (ms, node, amount, reach) => wait(ms).then(() => burst(node, phone.matches ? amount : Math.round(amount * 1.5), reach))

  // ---------- Đôi bướm giấy ----------
  let pair
  const pose = (x, y, turn) => 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + turn.toFixed(1) + 'deg)'
  function release() {
    if (pair) return
    air = layer('fx-air', document.body)
    const sky = layer('fx-sky', document.body)
    pair = ['blue', 'pink'].map((kind, i) => {
      const node = make('div', 'fx-fly is-' + kind, sky)
      const wings = make('div', 'fx-wings', node)
      make('i', '', wings)
      make('i', '', wings)
      return { node, side: i ? 1 : -1, rest: i ? 24 : -26, y: 0, motion: null }
    })
  }
  /* Bay theo một đường cong tới chỗ đậu. Đầu bướm luôn hướng theo đường bay, đậu xuống mới xoay về tư thế nghỉ. */
  function flyTo(bug, x, y, duration, delay = 0) {
    const box = bug.node.getBoundingClientRect()
    const base = bug.node.parentNode.getBoundingClientRect()
    let sx = box.left + box.width / 2 - base.left, sy = box.top + box.height / 2 - base.top
    const top = -base.top, bottom = top + innerHeight, { side } = bug
    // Chỗ đậu cũ đã khuất thì bay vào từ mép màn hình, để khách luôn nhìn thấy cả chuyến bay.
    if (sy < top - 30) { sy = top - 24; sx = innerWidth * (.5 + side * .29) }
    else if (sy > bottom + 30) { sy = bottom + 24; sx = innerWidth * (.5 + side * .28) }
    const bend = Math.min(150, innerWidth * .34)
    // Hai con lượn chéo qua nhau rồi vòng ra ngoài, đáp xuống từ phía ngoài dòng chữ.
    const path = [[sx, sy], [sx - side * bend * 1.5, sy + (y - sy) * .25 - 40], [x + side * bend * .45, y - 90 - 25 * side], [x, y]]
    const point = t => [0, 1].map(k => (1 - t) ** 3 * path[0][k] + 3 * (1 - t) ** 2 * t * path[1][k] + 3 * (1 - t) * t * t * path[2][k] + t ** 3 * path[3][k])
    const facing = (angle, other) => { while (Math.abs(angle - other) > 180) angle += angle < other ? 360 : -360; return angle }
    const frames = []
    let turn = null
    for (let n = 0; n <= 30; n++) {
      const t = n / 30, [a, b] = point(t), [c, d] = point(Math.min(1, t + .02)), [e, f] = point(Math.max(0, t - .02))
      const heading = Math.atan2(d - f, c - e) * 180 / Math.PI + 90
      turn = turn === null ? heading : facing(heading, turn)
      const settle = Math.max(0, (t - .78) / .22)
      const flutter = Math.sin(n * 1.15 + (side + 1) / 2) * 6 * (1 - settle)
      frames.push({ transform: pose(a, b + flutter, turn + (facing(bug.rest, turn) - turn) * settle) })
    }
    bug.motion?.cancel()
    bug.y = y
    // Góc cuối của đường bay và tư thế nghỉ là cùng một hướng, nên khi hoạt cảnh trả lại phần tử thì bướm không giật.
    bug.node.style.transform = pose(x, y, bug.rest)
    bug.node.classList.add('is-out', 'is-flying')
    const motion = bug.motion = bug.node.animate(frames, { duration, delay, easing: 'cubic-bezier(.4,.1,.35,1)', fill: 'backwards' })
    return motion.finished.then(() => bug.node.classList.remove('is-flying')).catch(() => {})
  }
  /* Khung chữ ở vị trí cuối cùng, không tính phần chữ đang chuyển động. */
  function seatBox(node) {
    const words = $$('.fx-word', node)
    if (!words.length) {
      const range = document.createRange()
      range.selectNodeContents(node)
      return range.getBoundingClientRect()
    }
    // Cộng dồn vị trí trong bố cục, nên không bị lệch khi cả khối đang trượt lên.
    const main = $('#main'), host = main.getBoundingClientRect()
    let { left, top } = host
    for (let up = words[0].offsetParent; up && up !== main; up = up.offsetParent) { left += up.offsetLeft; top += up.offsetTop }
    const edge = (pick, value) => pick(...words.map(value))
    const x = edge(Math.min, word => word.offsetLeft), y = edge(Math.min, word => word.offsetTop)
    return new DOMRect(left + x, top + y, edge(Math.max, word => word.offsetLeft + word.offsetWidth) - x, edge(Math.max, word => word.offsetTop + word.offsetHeight) - y)
  }

  // Mỗi chỗ đậu là một phần tử và cách tính vị trí hai con từ khung chữ của nó.
  // Đậu hai bên đầu dòng chữ, không che chữ. Hết chỗ hai bên thì đậu cao hơn, ngay trên góc chữ.
  const beside = box => Math.min(box.left, innerWidth - box.right) > 46
    ? [[box.left - 24, box.top + 8], [box.right + 24, box.top + 2]]
    : [[box.left + 2, box.top - 20], [box.right - 2, box.top - 26]]
  const around = box => {
    const x = box.left + box.width / 2, y = box.top + box.height / 2, gap = phone.matches ? 104 : 150
    return [[x - gap, y], [x + gap, y]]
  }
  const above = box => [[box.left + 14, box.top - 12], [box.right - 12, box.top - 18]]
  const onWord = box => [[box.left + 6, box.top - 4], [box.right + 4, box.bottom - 24]]
  let seat
  function perch(next, duration = 1900) {
    seat = next
    if (calm.matches || !pair) return
    const box = seatBox(seat.node)
    if (!box.width) return
    const base = pair[0].node.parentNode.getBoundingClientRect(), spots = seat.spots(box)
    Promise.all(pair.map((bug, i) => {
      const [x, y] = spots[i]
      return flyTo(bug, Math.max(20, Math.min(innerWidth - 20, x)) - base.left, y - base.top, duration + i * 260, i * 120)
    })).then(settle)
  }
  /* Ảnh tải muộn, biểu mẫu đổi bước hay xoay máy có thể đẩy dòng chữ đi, nên bướm đậu xong thì xem lại chỗ. */
  function settle() {
    if (!seat || calm.matches || pair.some(({ node }) => node.classList.contains('is-flying'))) return
    const box = seatBox(seat.node)
    if (!box.width) return
    const drift = seat.spots(box)[0][1] - pair[0].node.parentNode.getBoundingClientRect().top - pair[0].y
    if (Math.abs(drift) > 6) perch(seat, 700)
  }

  /* Đôi bướm chui ra từ phong bì ngay khi thiệp trượt lên. */
  function hatch(envelope) {
    if (calm.matches) return
    release()
    const box = envelope.getBoundingClientRect()
    for (const bug of pair) {
      bug.node.style.transform = pose(box.left + box.width / 2, box.top + box.height * .32, 0)
      flyTo(bug, box.left + box.width * (.5 + bug.side * .43), box.top - box.height * (.88 + bug.side * .06), 1500 + bug.side * 100)
    }
  }

  // ---------- Tiêu đề ----------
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
    for (const title of $$('.section-title', main)) {
      if (title.closest('.hero') || !title.offsetHeight) continue
      const words = splitWords(title)
      stage(title, () => [
        ...words.map((word, i) => play(word, [{ opacity: 0, transform: 'translateY(46px) rotate(9deg) scale(.86)', filter: 'blur(7px)' },
          { opacity: 1, filter: 'blur(0)', offset: .55 }, { transform: 'none' }], 1150, 80 + i * 130)),
        title.animate([{ transform: 'scaleX(0)', opacity: 0 }, { transform: 'none', opacity: 1 }],
          { pseudoElement: '::after', duration: 1100, delay: 480, easing: OUT, fill: 'backwards' })
      ])
    }
  }

  // ---------- Từng phần ----------
  function cover(main) {
    const hero = $('#hero', main)
    if (hero.hidden) return
    $('#heroImage').animate([{ scale: '1.13' }, { scale: '1' }], { duration: 7000, easing: 'cubic-bezier(.2,.6,.3,1)' })
    // Ánh nhũ lướt qua tên hai bạn, lặp lại thưa khi bìa còn trong khung nhìn.
    const names = $$('.hero-title .name-text', hero)
    function shine() {
      for (const [i, name] of names.entries()) {
        name.classList.add('is-shining')
        name.animate([{ backgroundPosition: '100% 0' }, { backgroundPosition: '0% 0' }], { duration: 1700, delay: i * 280, easing: 'ease-in-out', fill: 'backwards' })
          .finished.catch(() => {}).then(() => name.classList.remove('is-shining'))
      }
    }
    const again = () => { if (scrollY < innerHeight * .5 && !still()) shine() }
    setTimeout(again, 2600)
    setInterval(again, 7500)
  }
  function portraits(main) {
    for (const [i, card] of $$('.portrait', main).entries()) {
      const photo = $('.portrait-photo', card), blooms = $$('.portrait-bloom', card), lag = i * 260
      stage($('.portrait-frame', card), () => [
        // Cửa vòm mở từ dưới lên. -14px chừa chỗ cho viền giấy quanh ảnh.
        play(photo, [{ clipPath: 'inset(100% -14px -14px -14px)' }, { clipPath: 'inset(-14px -14px -70px -14px)' }], 1500, lag, SOFT),
        play($('.portrait-back', card), [{ transform: 'translateY(16%) scaleY(.2)', transformOrigin: '50% 100%', opacity: 0 },
          { transform: 'none', transformOrigin: '50% 100%', opacity: 1 }], 1300, lag + 180),
        ...blooms.map((bloom, n) => play(bloom, [{ transform: 'scale(0) rotate(-170deg)' }, { transform: 'none' }], 1200, lag + 850 + n * 200, SPRING))
      ], () => burstAfter(lag + 1050, blooms[0], 16, 130))
    }
    const amp = $('.portraits-amp', main)
    stage(amp, () => [play(amp, [{ opacity: 0, transform: 'scale(2.2) rotate(-24deg)' }, { opacity: 1, transform: 'none' }], 1000, 1150, SPRING)])
  }
  function sparks(scene, amount, height) {
    for (let i = phone.matches ? amount : Math.round(amount * 1.7); i > 0; i--) {
      const spark = make('i', 'fx-spark', scene)
      spark.setAttribute('aria-hidden', 'true')
      spark.style.cssText = 'left:' + random(4, 95) + '%;bottom:' + random(3, height) + '%;--d:' + random(3.6, 6.4) + 's;--w:' + random(0, 3) + 's;--x:' + random(-30, 30) + 'px'
    }
  }
  function date(main) {
    const scene = $('.date-scene', main)
    // Vườn chưa lên đèn cho tới khi khách đọc tới phần đếm ngược (hoặc tờ lịch, nếu không có đếm ngược).
    const count = $('.countdown', scene), calendar = $('.calendar', scene)
    const counting = !count.hidden && !count.closest('[hidden]')
    scene.classList.add('is-dusk')
    sparks(scene, 13, phone.matches ? 26 : 40)
    const light = () => setTimeout(() => {
      window.WeddingMusic?.cue('lights')
      scene.classList.replace('is-dusk', 'is-lit')
      setTimeout(() => { $('.date-garden.is-unlit', scene).hidden = true }, 2600)
    }, 900)
    if (counting) {
      stage(count, () => $$('.count-card', count).map((card, i) =>
        play(card, [{ transform: 'translateY(34px) rotateX(-50deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 900, i * 110, SPRING)), () => {
        // js/invitation.js ngừng đổi số trong lúc số đang chạy vọt lên.
        const values = $$('.count-value:not(.count-flap)', count), goal = values.map(node => Number(node.textContent) || 0), start = performance.now()
        count.dataset.rolling = ''
        const step = now => {
          const t = Math.min(1, Math.max(0, now - start) / 1500), share = 1 - (1 - t) ** 3
          values.forEach((node, i) => { node.textContent = String(Math.round(goal[i] * share)).padStart(2, '0') })
          if (t < 1) requestAnimationFrame(step)
          else delete count.dataset.rolling
        }
        requestAnimationFrame(step)
        light()
      })
    }
    if (!calendar || calendar.closest('[hidden]')) return
    const cells = $$('td:not(.is-day)', calendar).filter(cell => cell.textContent)
    const heart = $('.heart-day', calendar), rings = heart ? [0, 1].map(() => make('i', 'fx-ring', heart)) : []
    stage(calendar, () => cells.map((cell, i) => play(cell, [{ opacity: 0, transform: 'translateY(14px) scale(.5)' }, { opacity: 1, transform: 'none' }], 520, 150 + i * 26, SPRING)),
      counting ? null : light)
    // Dấu tim đóng xuống đúng ngày cưới.
    if (heart) {
      stage(heart, () => [
        play(heart, [{ opacity: 0, transform: 'scale(4.2) rotate(-26deg)' }, { opacity: 1, transform: 'scale(.82)', offset: .62 }, { transform: 'scale(1.16)', offset: .8 }, { transform: 'none' }], 950, 950, 'ease-in'),
        ...rings.map((ring, i) => ring.animate([{ opacity: .9, transform: 'scale(.6)' }, { opacity: 0, transform: 'scale(3.4)' }], { duration: 1100, delay: 1500 + i * 220, easing: 'ease-out' }))
      ], () => burstAfter(1700, heart, 18, 110))
    }
  }
  function venue(main) {
    const swag = $('.theatre-swag', main), view = $('.theatre-view', main), photo = $('.venue-photo', main)
    if (!$('#dia-diem', main).hidden) {
      stage(view, () => [play(swag, [{ clipPath: 'inset(-10% 50% -20% 50%)', scale: '.8' }, { clipPath: 'inset(-10% -4% -20% -4%)', scale: '1' }], 1500, 150)],
        () => burstAfter(700, swag, 18, 150))
    }
    if (!photo.hidden) {
      stage(photo, () => {
        const drapes = ['is-left', 'is-right'].map(side => make('i', 'fx-drape ' + side, photo))
        return drapes.map((drape, i) => {
          const motion = drape.animate([{ transform: 'none' }, { transform: 'scaleX(1.02)', offset: .12 }, { transform: 'translateX(' + (i ? 100 : -100) + '%) scaleX(.5)' }],
            { duration: 2000, delay: 350, easing: 'cubic-bezier(.55,.05,.2,1)', fill: 'both' })
          motion.onfinish = motion.oncancel = () => drape.remove()
          return motion
        })
      })
    }
    for (const [i, item] of $$('.schedule-item', main).entries()) {
      const art = $('.schedule-art', item)
      if (art) stage(item, () => [play(art, [{ opacity: 0, transform: 'scale(.1) rotate(-60deg)' }, { opacity: 1, transform: 'scale(1.18) rotate(8deg)', offset: .6 }, { transform: 'none' }], 1050, 150 + i * 240)])
    }
    const swatches = $('.swatches', main)
    stage(swatches, () => $$('.swatch-dot', swatches).map((dot, i) => play(dot,
      [{ opacity: 0, transform: 'perspective(400px) rotateY(100deg) translateY(-20px)' }, { opacity: 1, transform: 'perspective(400px) rotateY(0) translateY(0)' }], 900, i * 150, SPRING)))
  }
  function forms(main) {
    for (const form of $$('#rsvpForm, #wishForm', main)) {
      stage(form, () => Array.from(form.children).filter(node => !node.hidden).map((node, i) =>
        play(node, [{ opacity: 0, transform: 'translateX(' + (i % 2 ? 34 : -34) + 'px)' }, { opacity: 1, transform: 'none' }], 850, 120 + i * 95)))
    }
    const book = $('.guestbook-spread', main)
    stage(book, () => [play(book, [{ rotate: 'x 38deg', scale: '.86' }, { rotate: 'x 0deg', scale: '1' }], 1300)])
  }
  function story(main) {
    const strip = $('.story', main), ribbon = $('.story-ribbon', main)
    // Ảnh thả xuống dải lụa, đung đưa vài nhịp rồi yên.
    const swing = [[-90, 16, 0], [6, -11, .4], [0, 7, .6], [0, -4, .78], [0, 1.6, .9], [0, 0, 1]]
    // Chỉ các mốc đang trong khung nhìn mới thả xuống. Mốc còn khuất bên phải đứng sẵn đủ hình, để khách
    // kéo ngang tới đâu thấy ảnh ngay tới đó, không phải chờ hiệu ứng.
    stage(strip, () => [
      play(ribbon, [{ clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% 0 -20% 0)' }], 1300, 0, SOFT),
      ...$$('.milestone', strip).filter(item => item.getBoundingClientRect().left < innerWidth).flatMap((item, i) => {
        const photo = $('.milestone-photo', item), node = $('.milestone-node', item), sway = i % 2 ? 1 : -1
        return [
          photo && play(photo, swing.map(([y, turn, offset]) => ({ transformOrigin: '50% -20%', opacity: offset ? 1 : 0, transform: 'translateY(' + y + 'px) rotate(' + turn * sway + 'deg)', offset })), 1500, 120 + i * 130, 'ease-in-out'),
          node && play(node, [{ transform: 'scale(0) rotate(-200deg)' }, { transform: 'none' }], 750, 380 + i * 130, SPRING)
        ]
      })
    ])
  }
  function album(main) {
    // Ảnh album mở ra như kéo màn, so le từ dưới, trái, phải.
    const openings = ['inset(100% 0 0 0)', 'inset(0 100% 0 0)', 'inset(0 0 100% 0)', 'inset(0 0 0 100%)']
    for (const [i, tile] of $$('#gallery .gallery-item', main).entries()) {
      const sheet = $('.gallery-sheet', tile), image = $('img', tile), lag = 90 + i % 3 * 170
      if (sheet && image) {
        stage(tile, () => [play(sheet, [{ clipPath: openings[i % 4] }, { clipPath: 'inset(0 0 0 0)' }], 1300, lag, SOFT),
          play(image, [{ transform: 'scale(1.45) rotate(' + (i % 2 ? 3 : -3) + 'deg)' }, { transform: 'none' }], 1900, lag)])
      }
    }
    const details = $('.photo-details-film', main)
    stage(details, () => $$('img', details).map((image, i) => play(image, [{ opacity: 0, translate: '0 60px', scale: '.7' }, {}], 1000, i * 150, SPRING)))
  }
  function thanks(main) {
    const scene = $('#loi-cam-on', main), content = $('.finale-content', scene), word = $('.eyebrow', scene)
    // Ảnh vẫn chìm mờ vào nền. Chỉ thêm chữ viết dần và đốm sáng; mưa hoa do js/scenes.js rắc.
    sparks(scene, 12, 60)
    stage(content, () => [play(word, [{ clipPath: 'inset(-30% 104% -30% -6%)' }, { clipPath: 'inset(-30% -8% -30% -6%)' }], 2200, 150, SOFT)],
      () => scene.classList.add('is-lit'))
  }

  // ---------- Nối vào thiệp ----------
  /* Tới tiêu đề mới thì chuyển cảnh và đôi bướm bay sang đậu cạnh. */
  function follow(main) {
    const home = layer('fx-sky', main)
    const hero = $('#hero', main), farewell = $('.finale-content', main)
    const stops = $$('.section-title', main).filter(title => !title.closest('.hero') && title.offsetHeight)
    const met = new Set()
    let current = null
    let lastY = scrollY
    const go = (next, duration) => {
      for (const { node } of pair) if (current && node.parentNode !== home) home.append(node)
      perch(next, duration)
    }
    // Hai tên cùng một hàng (điện thoại) thì bướm đậu trên hai đầu dòng chữ, không chen vào giữa tên.
    const inRow = getComputedStyle($('.hero-title', hero)).display === 'flex'
    const coverSeat = !hero.hidden && (inRow ? { node: $('.hero-title', hero), spots: above } : { node: $('.hero-title .amp', hero), spots: around })
    const arrive = new IntersectionObserver(entries => {
      const entry = entries.filter(item => item.isIntersecting).at(-1)
      if (!entry || entry.target === current) return
      current = entry.target
      const kind = current === farewell ? 'drift' : ['veil', 'gold', 'drift'][stops.indexOf(current) % 3]
      if (passage(kind, scrollY >= lastY, !met.has(current))) met.add(current)
      lastY = scrollY
      // Chữ "Thank you" được viết ra cùng ba nốt chuông thủy tinh.
      if (current === farewell) window.WeddingMusic?.cue('shimmer', 600)
      go(current === farewell ? { node: $('.eyebrow', farewell), spots: onWord } : { node: current, spots: beside })
    }, { rootMargin: '-4% 0px -48% 0px' })
    // Để khách ngắm bìa một nhịp rồi mới bắt đầu dõi theo.
    setTimeout(() => {
      // Gọi sẵn hai dải còn lại để lần chuyển cảnh đầu tiên không phải chờ ảnh.
      for (const kind of ['gold', 'drift']) new Image().src = sheetUrl(kind)
      for (const stop of [...stops, farewell]) arrive.observe(stop)
    }, 2600)
    if (coverSeat) {
      new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting || !current) return
        lastY = scrollY
        go(coverSeat)
        current = null
      }, { threshold: .9 }).observe($('.hero-title', hero))
      perch(coverSeat, 2600)
    }
    let timer
    new ResizeObserver(() => {
      clearTimeout(timer)
      timer = setTimeout(settle, 260)
    }).observe(main)
  }

  let dressed = false
  function dress(main) {
    if (dressed || calm.matches) return
    dressed = true
    release()
    // Hiệu ứng lặp chỉ chạy khi đang được nhìn thấy.
    const loops = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) target.classList.toggle('is-live', isIntersecting)
    })
    for (const node of $$('.hero, .date-scene, .gift-art, .finale', main)) loops.observe(node)
    for (const act of [titles, cover, portraits, date, venue, forms, story, album, thanks, follow]) act(main)
  }

  return Object.freeze({ enter: dress, hatch, sweep, settled, VEIL })
})()
