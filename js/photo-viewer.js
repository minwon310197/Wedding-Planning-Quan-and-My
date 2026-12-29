/*
 * Xem ảnh và phim ở cỡ lớn (#lightbox). Dùng chung cho mọi bộ ảnh của thiệp.
 * - Ảnh bay từ đúng ô khách vừa bấm ra giữa màn hình, đóng lại thì bay về ô của tấm đang xem.
 * - Bấm nút hoặc phím mũi tên: ảnh cũ tan, ảnh mới hiện ngay giữa màn hình. Vuốt ngang: hai ảnh trượt theo tay. Vuốt xuống: đóng.
 * - Chụm hai ngón hoặc chạm hai lần thì chỉ tấm ảnh phóng to. Không để trình duyệt phóng cả trang: iPhone sẽ vẽ lại mọi lớp của trang ở độ nét
 *   gấp nhiều lần, hết bộ nhớ và tự tải lại thiệp.
 * - Mục có video thì ảnh bìa của phim đi qua đúng các chuyển cảnh trên, tới nơi rồi phim mới chạy đè khít lên.
 *   Phim có tiếng (sound) có thanh điều khiển và nhạc nền tạm dừng; đoạn phim ngắn không tiếng thì tự lặp.
 * - Nút Quay lại của điện thoại đóng lớp trên cùng trước (layers).
 */
'use strict';
window.PhotoViewer = (() => {
  const $ = (selector, root = document) => root.querySelector(selector)
  const calm = window.MotionChoice
  const quiet = window.matchMedia('(prefers-reduced-motion: reduce)')
  const CRISP = 'cubic-bezier(.22,1,.36,1)'
  const done = motion => motion.finished.catch(() => {})

  // ---------- Chỗ của tấm ảnh trong khung ----------
  /* Khung đang cắt tấm ảnh (frame) và chỗ của trọn tấm ảnh nếu không bị cắt (picture), theo object-fit: cover và object-position. */
  function pictureIn(image, pane = image) {
    const box = image.getBoundingClientRect(), frame = pane.getBoundingClientRect()
    const ratio = image.naturalWidth / image.naturalHeight || box.width / box.height || 1
    const [px, py] = getComputedStyle(image).objectPosition.split(' ').map(value => parseFloat(value) / 100)
    const width = Math.max(box.width, box.height * ratio), height = width / ratio
    return {
      frame: { x: frame.left, y: frame.top, w: frame.width, h: frame.height },
      picture: {
        x: box.left + (box.width - width) * (Number.isFinite(px) ? px : .5),
        y: box.top + (box.height - height) * (Number.isFinite(py) ? py : .5), w: width, h: height
      }
    }
  }
  /* Đưa một phần tử đang phủ đúng trọn tấm ảnh ở chỗ rest về dáng của nó trong spot. Tỉ lệ hai bên bằng nhau nên ảnh không méo. */
  function poseAt({ frame, picture }, rest, corner = 0) {
    const scale = picture.w / rest.w
    const cut = [frame.y - picture.y, picture.x + picture.w - frame.x - frame.w, picture.y + picture.h - frame.y - frame.h, frame.x - picture.x]
    return {
      transformOrigin: '0 0',
      transform: 'translate(' + (picture.x - rest.x) + 'px,' + (picture.y - rest.y) + 'px) scale(' + scale + ')',
      clipPath: 'inset(' + cut.map(value => Math.max(0, value / scale).toFixed(2) + 'px').join(' ') + ' round ' + corner / scale + 'px)'
    }
  }

  // ---------- Phóng to ----------
  /* Khách đã phóng to cả trang từ trước khi mở ảnh thì để trình duyệt giữ thao tác, cho họ thu nhỏ lại được. */
  const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.02
  window.visualViewport?.addEventListener('resize', () => document.documentElement.classList.toggle('is-magnified', zoomed()))
  /* Chặn cú chụm hai ngón phóng to cả trang trong node. Safari chỉ nghe gesturestart, trình duyệt khác theo touch-action trong CSS. */
  function holdPage(node) {
    const stop = event => { if (!zoomed() && event.cancelable && (event.touches?.length ?? 2) > 1) event.preventDefault() }
    for (const type of ['gesturestart', 'gesturechange', 'touchmove']) node.addEventListener(type, stop, { passive: false })
  }

  // ---------- Nút Quay lại ----------
  /* Mỗi lớp mở ra thêm một bước vào lịch sử, nên nút Quay lại đóng lớp trên cùng thay vì rời thiệp. */
  const layers = []
  const inFrame = window.top !== window
  function enterLayer(close) {
    const layer = { close, depth: layers.length + 1 }
    layers.push(layer)
    // Đóng lại thì khách vẫn ở đúng chỗ đang xem, không bị trình duyệt kéo về mục đã bấm trên thanh điều hướng.
    if (!inFrame) try { history.scrollRestoration = 'manual'; history.pushState({ ...history.state, layer: layer.depth }, '') } catch { /* Trình duyệt trong ứng dụng có thể chặn. */ }
    return layer
  }
  function leaveLayer(layer) {
    if (!layers.includes(layer)) return
    // Đóng lớp dưới thì các lớp nằm trên nó cũng đóng theo.
    for (const upper of layers.splice(layers.indexOf(layer)).reverse()) upper.close()
    if (!inFrame && history.state?.layer >= layer.depth) history.go(layer.depth - 1 - history.state.layer)
  }
  addEventListener('popstate', () => {
    const depth = history.state?.layer ?? 0
    for (const layer of layers.splice(depth).reverse()) layer.close()
    if (!layers.length) setTimeout(() => { if (!layers.length) history.scrollRestoration = 'auto' }, 300)
  })

  function create({ source, music, onToggle }) {
    const dialog = $('#lightbox'), stage = $('#lightboxStage'), veil = $('.lightbox-veil', dialog)
    const caption = $('#lightboxCaption'), count = $('#lightboxCount'), status = $('#lightboxStatus'), film = $('#lightboxFilm')
    const arrows = [$('#lightboxPrev'), $('#lightboxNext')]
    // Hai lớp ảnh thay phiên nhau: một ảnh đang xem, một ảnh đang vào.
    let [image, incoming] = dialog.querySelectorAll('img.lightbox-photo')
    let items = [], index = 0, tileAt = () => null, trigger = null, layer = null
    let drag = null, moving = false, closing = false, resume = false

    const GAP = 48, NEAR = 5
    // Phần phóng to của ảnh đang xem: cỡ và quãng dời khỏi giữa màn hình. fingers là các ngón đang chạm.
    let zoom = { size: 1, x: 0, y: 0 }, pinch = null, pan = null, tap = null, pinched = 0, easing = null
    const fingers = new Map()
    const around = at => (at + items.length) % items.length

    // Vừa đổi nguồn thì node có thể chưa có kích thước, nên đo từ ảnh đã tải xong (loaded).
    function fit(node, loaded = node) {
      const ratio = loaded.naturalWidth / loaded.naturalHeight || .8
      const width = Math.min(stage.clientWidth, stage.clientHeight * ratio, 1200)
      node.style.width = width + 'px'
      node.style.height = width / ratio + 'px'
    }

    /* Hiện ảnh nhỏ đã có sẵn ngay lập tức, rồi thay bằng ảnh nét khi giải mã xong. */
    async function load(node, at) {
      const item = items[at], ticket = node.ticket = {}
      const current = () => node.ticket === ticket && dialog.open
      const thumb = $('img', tileAt(at) ?? undefined)
      const instant = tileAt(at) && thumb?.complete && thumb.naturalWidth ? thumb.currentSrc || thumb.src : ''
      node.alt = item.caption
      node.hidden = !instant
      if (instant) {
        node.src = instant
        fit(node, thumb)
      }
      if (node === image) status.hidden = Boolean(instant)
      status.textContent = 'Đang tải ảnh…'
      try {
        const src = await source(item, false), full = new Image()
        full.src = src
        await full.decode()
        if (!current()) return
        node.src = src
        node.hidden = false
        fit(node, full)
        if (node !== image) return
        status.hidden = true
        if (!film.hidden) fitFilm()
      } catch {
        if (!current() || node !== image || instant) return
        status.textContent = 'Chưa tải được ảnh này.'
        status.hidden = false
      }
    }

    /* Chỉ hiện chú thích do cô dâu chú rể tự viết; mô tả có sẵn dành cho trình đọc màn hình. */
    function label(at) {
      caption.textContent = items[at].note ?? ''
      count.textContent = at + 1 + ' / ' + items.length
    }
    function preload() {
      for (const step of [1, -1]) source(items[around(index + step)], false).then(src => { new Image().src = src }).catch(() => {})
    }

    // ---------- Phim ----------
    function fitFilm() {
      film.style.width = image.style.width
      film.style.height = image.style.height
    }
    function roll() {
      const item = items[index]
      if (!item.video || !dialog.open || closing) return
      film.poster = image.src
      film.controls = Boolean(item.sound)
      film.muted = !item.sound
      film.loop = !item.sound
      film.setAttribute('aria-label', item.caption)
      fitFilm()
      film.src = item.video
      film.hidden = false
      if (item.sound && music()?.playing) {
        resume = true
        music().pause(true)
      }
      film.play().catch(() => {})
    }
    function cutFilm() {
      if (film.hidden) return
      film.pause()
      film.hidden = true
      film.removeAttribute('src')
      film.load()
      if (resume) music()?.play()
      resume = false
    }
    film.addEventListener('error', () => {
      if (film.hidden || !film.getAttribute('src')) return
      cutFilm()
      status.textContent = 'Chưa phát được video. Bạn thử lại giúp nhé.'
      status.hidden = false
    })

    // ---------- Mở và đóng ----------
    const full = { transformOrigin: '0 0', transform: 'none', clipPath: 'inset(0px 0px 0px 0px round 0px)' }
    /* Dáng của ảnh lớn khi còn nằm trong ô ảnh nhỏ. */
    function tileFrame(tile) {
      const thumb = $('img', tile), to = image.getBoundingClientRect()
      if (!thumb?.naturalWidth || !to.width) return null
      const spot = pictureIn(thumb, $('[data-window]', tile) ?? thumb)
      if (spot.frame.y + spot.frame.h < 0 || spot.frame.y > innerHeight || !spot.frame.w) return null
      return poseAt(spot, { x: to.left, y: to.top, w: to.width, h: to.height }, 8)
    }

    function open(list, at, options) {
      items = list
      index = at
      tileAt = options.tileAt
      trigger = tileAt(at)
      closing = false
      dialog.showModal()
      layer = enterLayer(shut)
      onToggle?.(true)
      $('#lightboxClose').focus({ preventScroll: true })
      for (const arrow of arrows) arrow.hidden = items.length < 2
      label(at)
      incoming.hidden = true
      load(image, at)
      preload()
      if (calm.matches) return roll()
      const start = !image.hidden && trigger && tileFrame(trigger)
      veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' })
      caption.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: 140, fill: 'backwards' })
      if (!start) return roll()
      const tile = trigger
      tile.classList.add('is-lifted')
      done(image.animate([start, full], { duration: 520, easing: CRISP })).then(() => {
        tile.classList.remove('is-lifted')
        roll()
      })
    }

    async function shut() {
      if (closing || !dialog.open) return
      closing = true
      cutFilm()
      const tile = tileAt(index)
      if (tile) {
        trigger = tile
        const box = tile.getBoundingClientRect()
        // Tấm đang xem có thể nằm ngoài màn hình vì khách đã xem đi xa: đưa ô của nó vào giữa trước khi ảnh bay về.
        if (box.bottom < 80 || box.top > innerHeight - 80) tile.scrollIntoView({ block: 'center', behavior: 'instant' })
      }
      if (!calm.matches && !image.hidden) {
        const current = getComputedStyle(image).transform
        image.style.transform = ''
        const end = tile && tile.offsetParent && tileFrame(tile)
        const fade = { duration: 320, easing: 'ease-in', fill: 'forwards' }
        const box = image.getBoundingClientRect()
        const matrix = new DOMMatrixReadOnly(current === 'none' ? '' : current)
        const held = { ...full, transform: 'translate(' + (matrix.e + box.width * (1 - matrix.a) / 2) + 'px,' +
          (matrix.f + box.height * (1 - matrix.a) / 2) + 'px) scale(' + matrix.a + ')' }
        const motions = [
          veil.animate([{ opacity: getComputedStyle(veil).opacity }, { opacity: 0 }], fade),
          caption.animate([{ opacity: 1 }, { opacity: 0 }], { ...fade, duration: 160 }),
          image.animate(end ? [held, end] : [{ ...held, opacity: 1 }, { ...held, opacity: 0 }],
            { duration: 440, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' })
        ]
        if (end) tile.classList.add('is-lifted')
        await Promise.all(motions.map(done))
        dialog.close()
        for (const motion of motions) motion.cancel()
        tile?.classList.remove('is-lifted')
      } else dialog.close()
    }
    const close = () => leaveLayer(layer)

    function reset() {
      for (const node of [image, incoming]) node.style.transform = ''
      zoom = { size: 1, x: 0, y: 0 }
      pinch = pan = null
      easing?.cancel()
      dialog.classList.remove('is-close-up')
      veil.style.opacity = ''
      incoming.hidden = true
    }

    /*
     * Bấm nút hoặc phím mũi tên: ảnh cũ tan đi, ảnh mới hiện ra ngay giữa màn hình và chỉ nhích vài pixel theo hướng xem.
     * Vuốt: hai ảnh trượt tiếp từ vị trí ngón tay đang giữ, rồi dừng đúng giữa.
     */
    async function show(step, from = 0, speed = 0) {
      if (moving || closing || items.length < 2) return
      if (zoom.size > 1) reset()
      moving = true
      cutFilm()
      const distance = stage.clientWidth + GAP, next = around(index + step)
      if (!from || Number(incoming.dataset.index) !== next) {
        incoming.dataset.index = next
        load(incoming, next)
      }
      const at = (x, opacity = 1) => ({ transform: 'translateX(' + x + 'px)', opacity })
      const swiping = Boolean(from)
      const slide = { duration: Math.max(180, Math.min(320, (distance - Math.abs(from)) / Math.max(Math.abs(speed), 2.2))), easing: CRISP, fill: 'both' }
      const motions = calm.matches || quiet.matches && !swiping ? [
        image.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1, fill: 'both' }),
        incoming.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 1, fill: 'both' })
      ] : swiping ? [
        image.animate([at(from), at(-step * distance)], slide),
        incoming.animate([at(step * distance + from), at(0)], slide)
      ] : [
        image.animate([at(0), at(-step * 14, 0)], { duration: 150, easing: 'ease-in', fill: 'both' }),
        incoming.animate([at(step * 14, 0), at(0)], { duration: 300, delay: 90, easing: CRISP, fill: 'both' })
      ]
      index = next
      label(next)
      if (!calm.matches) caption.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' })
      await Promise.all(motions.map(done))
      ;[image, incoming] = [incoming, image]
      image.id = 'lightboxImage'
      incoming.removeAttribute('id')
      image.removeAttribute('aria-hidden')
      incoming.setAttribute('aria-hidden', 'true')
      reset()
      for (const motion of motions) motion.cancel()
      status.hidden = !image.hidden
      moving = false
      preload()
      roll()
    }

    arrows[0].addEventListener('click', () => show(-1))
    arrows[1].addEventListener('click', () => show(1))
    $('#lightboxClose').addEventListener('click', close)
    dialog.addEventListener('cancel', event => {
      event.preventDefault()
      close()
    })
    dialog.addEventListener('keydown', event => {
      // Phim đang được điều khiển bằng bàn phím thì mũi tên thuộc về thanh tua.
      if (event.target === film || event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      show(event.key === 'ArrowRight' ? 1 : -1)
    })
    dialog.addEventListener('click', event => {
      if (event.target.closest('button, img, video, figcaption') || drag?.moved || zoom.size > 1 || performance.now() - pinched < 400) return
      // Stage đang giữ con trỏ nên cú chạm vào ảnh cũng báo về stage: hỏi lại theo chỗ chạm.
      const { left, right, top, bottom } = image.getBoundingClientRect()
      if (!image.hidden && event.clientX > left && event.clientX < right && event.clientY > top && event.clientY < bottom) return
      close()
    })
    addEventListener('resize', () => {
      if (!dialog.open || image.hidden) return
      if (zoom.size > 1) reset()
      fit(image)
      if (!film.hidden) fitFilm()
    }, { passive: true })
    holdPage(dialog)

    // ---------- Phóng to tấm ảnh ----------
    const pose = ({ size, x, y }) => 'translate(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px) scale(' + size.toFixed(4) + ')'
    /* Giữa tấm ảnh khi chưa phóng, theo màn hình. */
    function heart() {
      const { left, top } = stage.getBoundingClientRect()
      return [left + stage.clientWidth / 2, top + stage.clientHeight / 2]
    }
    /* Ảnh chỉ dời tới khi mép của nó chạm mép màn hình. */
    function within({ size, x, y }) {
      const hold = (value, long, room, off) => { const most = long > room ? (long - room) / 2 + off : 0; return Math.max(-most, Math.min(most, value)) }
      return {
        size, x: hold(x, image.offsetWidth * size, dialog.clientWidth, 0),
        y: hold(y, image.offsetHeight * size, dialog.clientHeight, Math.abs(heart()[1] - dialog.clientHeight / 2))
      }
    }
    /* Phóng tới cỡ size mà điểm của ảnh đang nằm ở start vẫn nằm dưới ngón tay ở now. */
    function under(from, size, start, now) {
      const middle = heart(), at = axis => now[axis] - middle[axis] - (start[axis] - middle[axis] - (axis ? from.y : from.x)) * size / from.size
      return { size, x: at(0), y: at(1) }
    }
    function place(next) {
      zoom = next
      image.style.transform = pose(zoom)
      dialog.classList.toggle('is-close-up', zoom.size > 1)
    }
    function glideTo(next) {
      const start = pose(zoom)
      place(next)
      easing = image.animate([{ transform: start }, { transform: pose(next) }], { duration: calm.matches ? 1 : 280, easing: CRISP })
      if (next.size > 1) return
      image.style.transform = ''
      roll()
    }
    function settle() {
      glideTo(zoom.size < 1.08 ? { size: 1, x: 0, y: 0 } : within(zoom))
    }
    function grip() {
      const [a, b] = fingers.values()
      return { middle: [(a.x + b.x) / 2, (a.y + b.y) / 2], wide: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }
    }
    function pinchStart() {
      // Ngón đầu có thể đã kéo ảnh đi một chút: bỏ cú kéo ấy.
      if (drag) drag.done = true
      drag = pan = tap = null
      stage.classList.remove('is-dragging')
      incoming.ticket = null
      delete incoming.dataset.index
      incoming.hidden = true
      incoming.style.transform = veil.style.opacity = ''
      cutFilm()
      easing?.cancel()
      pinch = { ...grip(), from: zoom }
    }
    const usable = event => !(moving || closing || image.hidden || zoomed() || event.target === film && film.controls)
    stage.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse' && event.button !== 0 || !usable(event)) return
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (fingers.size === 2) {
        stage.setPointerCapture(event.pointerId)
        pinchStart()
      } else if (fingers.size === 1 && zoom.size > 1) {
        stage.setPointerCapture(event.pointerId)
        easing?.cancel()
        pan = { x: event.clientX, y: event.clientY, from: zoom }
      }
    })
    stage.addEventListener('pointermove', event => {
      const finger = fingers.get(event.pointerId)
      if (!finger) return
      finger.x = event.clientX
      finger.y = event.clientY
      if (tap && Math.hypot(finger.x - tap.x, finger.y - tap.y) > 30) tap = null
      if (pinch && fingers.size > 1) {
        const now = grip(), size = Math.max(.8, Math.min(NEAR, pinch.from.size * now.wide / pinch.wide))
        place(under(pinch.from, size, pinch.middle, now.middle))
      } else if (pan) place(within({ size: zoom.size, x: pan.from.x + finger.x - pan.x, y: pan.from.y + finger.y - pan.y }))
    })
    function lift(event) {
      if (!fingers.delete(event.pointerId)) return
      if (pinch && fingers.size < 2) {
        pinch = null
        pinched = performance.now()
        settle()
        // Ngón còn lại kéo tiếp tấm ảnh đang phóng to.
        const [rest] = fingers.values()
        if (rest && zoom.size > 1) pan = { ...rest, from: zoom }
        return
      }
      const still = !pan || Math.hypot(event.clientX - pan.x, event.clientY - pan.y) < 8
      if (!fingers.size) pan = null
      if (event.type !== 'pointerup' || !still || drag?.moved || performance.now() - pinched < 400) return
      // Chạm hai lần liền nhau: phóng to vào đúng chỗ chạm, chạm hai lần nữa thì thu về.
      const at = [event.clientX, event.clientY]
      if (tap && event.timeStamp - tap.time < 320 && Math.hypot(at[0] - tap.x, at[1] - tap.y) < 30) {
        tap = null
        if (moving || closing) return
        cutFilm()
        glideTo(zoom.size > 1 ? { size: 1, x: 0, y: 0 } : within(under(zoom, 2.5, at, at)))
      } else tap = { x: at[0], y: at[1], time: event.timeStamp }
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(type, lift)

    // ---------- Vuốt ----------
    stage.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || moving || closing || zoomed() || zoom.size > 1 || pinch) return
      // Phim có thanh điều khiển thì chạm vào phim là để tua, dừng hoặc chỉnh tiếng.
      if (event.target === film && film.controls) return
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, axis: '', dx: 0, dy: 0, moved: false, trail: [] }
      stage.setPointerCapture(event.pointerId)
    })
    stage.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId || drag.done) return
      drag.dx = event.clientX - drag.x
      drag.dy = event.clientY - drag.y
      drag.trail.push([event.timeStamp, drag.dx, drag.dy])
      if (drag.trail.length > 6) drag.trail.shift()
      if (!drag.axis) {
        if (Math.hypot(drag.dx, drag.dy) < 8) return
        drag.axis = Math.abs(drag.dx) > Math.abs(drag.dy) ? 'x' : 'y'
        drag.moved = true
        stage.classList.add('is-dragging')
        // Tay kéo tấm ảnh bìa của phim, nên phim tạm rời chỗ.
        cutFilm()
      }
      if (calm.matches) return
      if (drag.axis === 'x') {
        if (items.length < 2) return
        const step = drag.dx < 0 ? 1 : -1, next = around(index + step)
        if (drag.step !== step) {
          drag.step = step
          incoming.dataset.index = next
          load(incoming, next)
        }
        image.style.transform = 'translateX(' + drag.dx + 'px)'
        incoming.style.transform = 'translateX(' + (step * (stage.clientWidth + GAP) + drag.dx) + 'px)'
      } else {
        const pull = Math.max(0, drag.dy)
        image.style.transform = 'translate(' + drag.dx * .5 + 'px,' + (drag.dy > 0 ? pull : drag.dy * .25) + 'px) scale(' + (1 - Math.min(.28, pull / 1400)) + ')'
        veil.style.opacity = 1 - Math.min(.7, pull / 520)
      }
    })
    function release(event) {
      const held = drag
      if (held?.id !== event.pointerId || held.done) return
      held.done = true
      stage.classList.remove('is-dragging')
      // Giữ lại cờ moved tới hết sự kiện click ngay sau đó.
      setTimeout(() => { if (drag === held) drag = null })
      if (!held.axis) return
      const [first, final] = [held.trail[0], held.trail.at(-1)]
      // Kéo nhanh rồi giữ yên không phải là một cú hất khi nhấc tay.
      const time = event.timeStamp - final[0] > 80 ? Infinity : Math.max(1, event.timeStamp - first[0])
      const cancelled = event.type !== 'pointerup'
      if (held.axis === 'x') {
        const speed = (final[1] - first[1]) / time
        const far = Math.abs(held.dx) > stage.clientWidth * .24
        const flick = Math.abs(speed) > .4 && Math.sign(speed) === Math.sign(held.dx) && Math.abs(held.dx) > 24
        if (!cancelled && (far || flick) && items.length > 1) return show(held.dx < 0 ? 1 : -1, calm.matches ? 0 : held.dx, speed)
      } else if (!cancelled && (held.dy > 120 || held.dy > 40 && (final[2] - first[2]) / time > .55)) return close()
      const back = { duration: 320, easing: CRISP }
      for (const node of [image, incoming]) {
        if (!node.style.transform) continue
        const start = node.style.transform
        const rest = node === image ? 'none' : 'translateX(' + (held.step ?? 1) * (stage.clientWidth + GAP) + 'px)'
        node.animate([{ transform: start }, { transform: rest }], back)
        node.style.transform = node === image ? '' : rest
      }
      veil.style.opacity = ''
      roll()
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(type, release)

    dialog.addEventListener('close', () => {
      drag = tap = null
      fingers.clear()
      moving = false
      image.ticket = incoming.ticket = null
      cutFilm()
      reset()
      onToggle?.(false)
      trigger?.focus({ preventScroll: true })
    })

    return Object.freeze({ open, close })
  }

  return Object.freeze({ create, pictureIn, poseAt, enterLayer, leaveLayer, holdPage })
})()
