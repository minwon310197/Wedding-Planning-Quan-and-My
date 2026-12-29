/*
 * Album Love story: bốn chương, mỗi chương một ảnh bìa, bấm vào thì mở cả bộ ảnh và phim của chương đó.
 * - Trong trang (#album): bốn ảnh bìa là bốn cánh của một tấm bình phong. Khách cuộn tới thì bình phong từ từ mở ra (js/effects.js gọi unfold).
 * - Phòng ảnh (#room): ảnh bìa bay từ cánh bình phong lên đầu phòng, đáp xuống thì mép ảnh tan vào nền lụa và chiều sâu của ảnh lớn dần lên.
 *   Hai bên bình phong dạt ra như cửa lùa. Đóng phòng thì ảnh bay về đúng cánh của nó.
 * - Lưới ảnh giữ đúng tỉ lệ thật của từng tấm, không cắt. Các hàng tự chia sao cho cao gần bằng nhau và khít hai mép (split).
 *   Chương Pre-wedding giữ ba cột theo ba concept, cột ngắn trôi chậm hơn nên ba cột cùng kết thúc.
 * - Đoạn phim ngắn tự chạy không tiếng trong ô khi nằm trong màn hình. Bấm vào ảnh hay phim nào thì xem lớn ở js/photo-viewer.js.
 * - Cuối mỗi chương là ảnh bìa của chương kế; bấm vào thì chính tấm ảnh đó lớn lên thành đầu chương mới.
 */
'use strict';
window.LoveStory = (() => {
  const $ = (selector, root = document) => root.querySelector(selector)
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector))
  const calm = window.MotionChoice
  const quiet = window.matchMedia('(prefers-reduced-motion: reduce)')
  const Viewer = window.PhotoViewer
  const SILK = 'cubic-bezier(.22,.7,.2,1)'
  const CRISP = 'cubic-bezier(.22,1,.36,1)'
  // Ảnh bay giữa hai chỗ: nhấc lên êm, đáp xuống rất chậm.
  const GLIDE = 'cubic-bezier(.45,.05,.14,1)'
  const done = motion => motion.finished.catch(() => {})

  function el(tag, className, text) {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text != null) node.textContent = text
    return node
  }
  function icon(path) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('aria-hidden', 'true')
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    line.setAttribute('d', path)
    svg.append(line)
    return svg
  }
  const amount = items => {
    const films = items.filter(item => item.video || item.link).length, photos = items.length - films
    return [photos && photos + ' ảnh', films && films + ' video'].filter(Boolean).join(' · ')
  }
  const clock = seconds => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')

  // ---------- Bình phong ----------
  // Góc của cánh lúc đứng yên (css: --fold) và lúc còn gập.
  const FOLDED = 52
  /*
   * Mỗi cánh quay quanh cạnh ngoài của nó: cánh lẻ quanh cạnh trái, cánh chẵn quanh cạnh phải, nên cứ hai cánh gặp nhau ở một nếp gấp lùi vào trong.
   * Cánh nghiêng thì hẹp lại, nên các nếp gấp dồn về giữa đúng bấy nhiêu; tính bằng nhiều mốc để các cánh luôn dính liền nhau.
   */
  function unfold(host) {
    const panels = $$('.chapter', host), width = panels[0]?.offsetWidth
    if (!width) return []
    const across = Math.max(1, Math.round(host.clientWidth / width)), rest = parseFloat(getComputedStyle(host).getPropertyValue('--fold')) || 0
    const radian = degree => degree * Math.PI / 180, steps = Array.from({ length: 13 }, (_, i) => i / 12)
    return panels.flatMap((panel, i) => {
      const column = i % across, odd = i % 2 === 0, hinge = odd ? column : column + 1
      const time = { duration: 2100, delay: Math.floor(i / across) * 180, easing: 'cubic-bezier(.3,.02,.16,1)', fill: 'backwards' }
      const frames = steps.map(step => {
        const angle = FOLDED + (rest - FOLDED) * step
        const shift = (hinge - across / 2) * width * (Math.cos(radian(angle)) - Math.cos(radian(rest)))
        return { transform: 'translateX(' + shift.toFixed(2) + 'px) rotateY(' + (odd ? angle : -angle).toFixed(3) + 'deg)' }
      })
      return [
        panel.animate(frames, time),
        panel.animate([{ opacity: 1 }, { opacity: getComputedStyle(panel, '::after').opacity }], { ...time, pseudoElement: '::after' }),
        $('.chapter-photo', panel)?.animate([{ scale: '1.16' }, { scale: '1' }], { ...time, duration: 2600 })
      ].filter(Boolean)
    })
  }

  function panel(chapter, index, { source, soften, open }) {
    const node = el(open ? 'button' : 'div', 'chapter')
    const face = el('span', 'chapter-window'), image = el('img', 'chapter-photo'), words = el('span', 'chapter-words')
    node.dataset.chapter = index
    if (open) {
      node.type = 'button'
      node.setAttribute('aria-haspopup', 'dialog')
      node.setAttribute('aria-label', chapter.title + ': xem ' + amount(chapter.items).replace(' · ', ' và '))
    }
    image.alt = open ? '' : chapter.title
    image.decoding = 'async'
    image.loading = 'lazy'
    image.style.objectPosition = chapter.position
    soften(image)
    source(chapter.cover, false).then(src => { image.src = src }).catch(() => {})
    face.append(image)
    words.append(el('span', 'chapter-title', chapter.title))
    if (open) {
      const count = el('span', 'chapter-count', amount(chapter.items))
      count.append(icon('M5 12h13m-5-5 5 5-5 5'))
      words.append(count)
      node.addEventListener('click', () => open(index, node))
    }
    node.append(face, words)
    return node
  }

  // ---------- Chia hàng ----------
  /*
   * Chia dãy ảnh thành các hàng khít hai mép mà không cắt ảnh nào. Mỗi cách chia cho ra một chiều cao hàng; chọn cách mà mọi hàng gần chiều cao mong muốn nhất
   * (quy hoạch động, giống cách chia dòng của sách in), nên không có hàng cuối lẻ loi.
   */
  function split(items, width, gap, target, most) {
    const best = [0], from = [0]
    for (let end = 1; end <= items.length; end++) {
      best[end] = Infinity
      for (let start = end - 1, sum = 0; start >= Math.max(0, end - most); start--) {
        sum += items[start].ratio
        const height = (width - gap * (end - start - 1)) / sum, off = height / target - 1
        const cost = best[start] + off * off * (off > 0 ? 1.5 : 1)
        if (cost < best[end]) { best[end] = cost; from[end] = start }
      }
    }
    const rows = []
    for (let end = items.length; end > 0; end = from[end]) rows.unshift(items.slice(from[end], end))
    return rows
  }

  /* Khung thấp chỉ lấy được một phần của ảnh đứng: đặt gương mặt hai bạn (core, tính theo tỉ lệ của ảnh) vào giữa khung. */
  async function aim(image, [x, y] = [.5, .4], above = 0) {
    await image.decode().catch(() => {})
    const { offsetWidth: width, offsetHeight: height, naturalWidth, naturalHeight } = image
    if (!width || !naturalWidth) return
    const scale = Math.max(width / naturalWidth, height / naturalHeight)
    const along = (at, full, room, from = 0) => full - room < 1 ? 50 : Math.min(100, Math.max(0, (at * full - from - (room - from) * .46) / (full - room) * 100))
    image.style.objectPosition = along(x, naturalWidth * scale, width) + '% ' + along(y, naturalHeight * scale, height, above) + '%'
  }

  // ---------- Album ----------
  function mount({ host, chapters, source, soften, cover, music, petals, openable = true }) {
    const dialog = $('#room'), stage = $('.room-stage', dialog), nav = $('.room-nav', dialog)
    let page = null, at = 0, layer = null, busy = false
    const viewer = Viewer.create({
      source, music,
      onToggle(open) {
        page?.rest(open)
        if (!dialog.open) petals?.setPaused(open)
      }
    })
    const panels = chapters.map((chapter, index) => panel(chapter, index, { source, soften, open: openable && enter }))
    host.style.setProperty('--count', chapters.length)
    host.append(...panels)

    // ---------- Một chương ----------
    function tile(chapter, item, index) {
      const node = el(item.link ? 'a' : 'button', 'shot' + (item.video ? ' is-film' : ''))
      const frame = el('span', 'shot-frame'), image = el('img')
      node.style.setProperty('--ratio', item.ratio)
      if (item.link) {
        node.href = item.link
        node.target = '_blank'
        node.rel = 'noopener noreferrer'
        node.setAttribute('aria-label', item.caption)
      } else {
        node.type = 'button'
        node.dataset.photo = index
        node.setAttribute('aria-label', (item.video ? 'Phát video: ' : 'Xem ảnh: ') + item.caption)
        node.addEventListener('click', () => viewer.open(chapter.items.filter(entry => !entry.link), index, { tileAt: page.tileAt }))
      }
      image.alt = ''
      image.decoding = 'async'
      image.loading = 'lazy'
      soften(image)
      frame.dataset.window = ''
      frame.append(image)
      if (item.sound || item.link) {
        const play = el('span', 'shot-play')
        play.append(icon('M9 5.7 19 12 9 18.3Z'))
        frame.append(play)
      } else if (item.video) {
        const mark = el('span', 'shot-mark')
        mark.append(icon('M9 5.7 19 12 9 18.3Z'))
        frame.append(mark)
      }
      if (item.duration) frame.append(el('span', 'shot-time', clock(item.duration)))
      if (item.note) frame.append(el('span', 'shot-note', item.note))
      node.append(frame)
      /* width là bề ngang của ô trên màn hình. Ô nhỏ dùng ảnh nhỏ, ô lớn dùng ảnh nét. */
      node.dress = async width => {
        if (item.cloudId) {
          if (image.src) return
          image.src = await source(item, true).catch(() => '')
          return
        }
        const wide = side => Math.round(item.ratio < 1 ? side * item.ratio : side)
        if (item.thumb !== item.src && !item.sound) {
          image.srcset = item.thumb + ' ' + wide(640) + 'w, ' + item.src + ' ' + wide(1500) + 'w'
          image.sizes = Math.round(width * .8) + 'px'
        }
        image.src ||= item.src
      }
      return node
    }

    function build(index) {
      const chapter = chapters[index], node = el('section', 'room-page')
      const silk = el('div', 'room-silk'), head = el('div', 'room-head'), frame = el('button', 'room-cover'), image = el('img')
      const words = el('div', 'room-words'), title = el('h2', 'room-title', chapter.title), gallery = el('div', 'room-gallery')
      node.dataset.side = index % 2 ? 'right' : 'left'
      silk.setAttribute('aria-hidden', 'true')
      cover.drape(silk, chapter.tone)
      image.alt = ''
      image.src = $('.chapter-photo', panels[index]).currentSrc || $('.chapter-photo', panels[index]).src
      image.style.objectPosition = chapter.position
      frame.type = 'button'
      frame.dataset.photo = 0
      frame.setAttribute('aria-label', 'Xem ảnh: ' + chapter.cover.caption)
      frame.append(image)
      title.id = 'roomTitle'
      title.tabIndex = -1
      words.append(title)
      if (chapter.text) words.append(el('p', 'room-text', chapter.text))
      head.append(frame, words)

      const items = chapter.items, shots = items.map((item, i) => i && tile(chapter, item, i)).filter(Boolean)
      const live = new Set()
      let resting = false
      const made = { node, chapter, index, image, frame, words, gallery, shots }
      made.tileAt = i => $('[data-photo="' + i + '"]', node)
      frame.addEventListener('click', () => viewer.open(items.filter(entry => !entry.link), 0, { tileAt: made.tileAt }))

      // ---------- Xếp ảnh ----------
      const concepts = chapter.layout === 'concepts' && items.every(item => Number.isInteger(item.concept))
      gallery.classList.add(concepts ? 'is-concepts' : 'is-rows')
      if (concepts) {
        const columns = [[], [], []]
        items.forEach((item, i) => { if (i && !Number.isInteger(item.at)) columns[item.concept].push(shots[i - 1]) })
        items.forEach((item, i) => { if (i && Number.isInteger(item.at)) columns[item.concept].splice(item.at, 0, shots[i - 1]) })
        gallery.append(...columns.map(list => {
          const column = el('div', 'room-column')
          column.append(...list)
          return column
        }))
      }
      let laid = 0
      function lay() {
        const width = gallery.clientWidth
        if (!width || Math.abs(width - laid) < 2) return
        laid = width
        made.aim?.()
        // Máy xoay ngang: khung ảnh đầu chương rất thấp, lại bị thanh chương che phần trên.
        if (frame.offsetHeight < 440 && frame.offsetWidth > frame.offsetHeight) aim(image, chapter.core, $('.room-bar', dialog).offsetHeight)
        else image.style.objectPosition = chapter.position
        const gap = parseFloat(getComputedStyle(gallery).columnGap) || 8
        if (concepts) {
          const columns = Array.from(gallery.children), tall = columns.map(column => column.offsetHeight), most = Math.max(...tall)
          columns.forEach((column, i) => column.style.setProperty('--lag', most - tall[i] + 'px'))
          for (const shot of shots) shot.dress((width - gap * 2) / 3)
          return
        }
        const phone = width < 560, target = phone ? width * .62 : Math.min(innerHeight * .56, width * .33, 460)
        const entries = shots.map((shot, i) => ({ shot, ratio: items[i + 1].ratio || .75 }))
        gallery.replaceChildren(...split(entries, width, gap, target, phone ? 2 : width < 900 ? 4 : 5).map(row => {
          const line = el('div', 'room-row'), sum = row.reduce((total, entry) => total + entry.ratio, 0)
          for (const { shot, ratio } of row) {
            shot.dress((width - gap * (row.length - 1)) * ratio / sum)
            line.append(shot)
          }
          return line
        }))
      }
      made.lay = lay
      const size = new ResizeObserver(lay)
      // Ảnh khách tải lên từ trình soạn không ghi sẵn tỉ lệ: đo khi ảnh về rồi chia lại hàng.
      shots.forEach((shot, i) => {
        const item = items[i + 1], picture = $('img', shot)
        if (item.ratio) return
        picture.addEventListener('load', () => {
          item.ratio = picture.naturalWidth / picture.naturalHeight || .75
          shot.style.setProperty('--ratio', item.ratio)
          laid = 0
          lay()
        }, { once: true })
      })

      // ---------- Phim ngắn tự chạy ----------
      const loops = shots.filter((shot, i) => items[i + 1].loop && !calm.matches && !navigator.connection?.saveData)
      const watching = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) live.add(target)
          else live.delete(target)
          run(target)
        }
      }, { root: node, threshold: .3 })
      function run(shot) {
        let film = $('video', shot)
        if (!live.has(shot) || resting) return film?.pause()
        if (!film) {
          film = el('video')
          Object.assign(film, { muted: true, loop: true, playsInline: true, tabIndex: -1, src: items[shot.dataset.photo].loop })
          film.setAttribute('aria-hidden', 'true')
          // Phim chỉ hiện lên khi đã thật sự chạy; máy chặn tự phát thì khách vẫn thấy ảnh bìa và dấu phát.
          film.addEventListener('playing', () => shot.classList.add('is-rolling'), { once: true })
          $('img', shot).after(film)
        }
        film.play().catch(() => {})
      }
      made.rest = value => {
        resting = value
        for (const shot of loops) run(shot)
      }

      // ---------- Hiện dần khi cuộn tới ----------
      const moving = !calm.matches && !quiet.matches
      const seen = new IntersectionObserver(entries => {
        let turn = 0
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue
          seen.unobserve(target)
          target.classList.remove('is-coming')
          const delay = Math.min(turn++, 5) * 70
          target.animate([{ opacity: 0, transform: 'translateY(30px)' }, { opacity: 1, transform: 'none' }], { duration: 760, delay, easing: CRISP, fill: 'backwards' })
          $('.shot-frame', target).animate([{ scale: '.94' }, { scale: '1' }], { duration: 1200, delay, easing: SILK, fill: 'backwards' })
          $('img', target).animate([{ scale: '1.14' }, { scale: '1' }], { duration: 1500, delay, easing: SILK, fill: 'backwards' })
        }
      }, { root: node, rootMargin: '0px 0px -4% 0px' })
      if (moving) for (const shot of shots) shot.classList.add('is-coming')
      made.show = () => {
        lay()
        size.observe(gallery)
        for (const shot of loops) watching.observe(shot)
        if (moving) for (const shot of shots) seen.observe(shot)
      }

      // ---------- Chương kế ----------
      const next = index + 1 < chapters.length ? index + 1 : null, lead = el('div', 'room-foot')
      if (next !== null) {
        const button = el('button', 'room-next'), pane = el('span', 'room-next-window'), preview = el('img'), label = el('span', 'room-next-words')
        button.type = 'button'
        button.dataset.side = next % 2 ? 'right' : 'left'
        button.setAttribute('aria-label', 'Xem tiếp chương ' + chapters[next].title)
        preview.alt = ''
        preview.src = $('.chapter-photo', panels[next]).src
        pane.append(preview)
        made.aim = () => aim(preview, chapters[next].core)
        label.append(el('span', 'room-next-lead', 'Xem tiếp'), el('span', 'room-next-title', chapters[next].title))
        button.append(pane, label)
        button.addEventListener('click', () => turnTo(next, { image: preview, pane }))
        lead.append(button)
      } else {
        const back = el('button', 'btn btn-outline', 'Quay lại thiệp')
        back.type = 'button'
        back.addEventListener('click', leave)
        lead.append(back)
      }
      node.append(silk, head, gallery, lead)

      // ---------- Chiều sâu ----------
      made.deepen = () => {
        if (made.gone) return
        made.space = window.SpaceCanvas?.mount(image, frame, { scroller: node, sway: [.05, .03], rest: .035, glide: .15, focus: .5, core: chapter.core, margin: .02 })
        made.space?.ready.then(ok => { if (ok) made.space.open(3800) })
      }
      made.free = () => {
        made.gone = true
        for (const observer of [size, watching, seen]) observer.disconnect()
        for (const film of $$('video', node)) film.removeAttribute('src')
        made.space?.close()
        node.remove()
      }
      return made
    }

    // ---------- Ảnh bìa bay ----------
    /*
     * Bản sao của ảnh bìa bay từ from tới to rồi tan đi, để lộ tấm ảnh thật nằm đúng chỗ đó với mép đã hòa vào nền lụa.
     * from và to: { frame, picture } đo bằng PhotoViewer.pictureIn.
     */
    async function fly(image, from, to, { duration, corner = [4, 0], melt = 700, lifted, landed }) {
      const copy = el('img', 'room-flyer'), rest = to.picture
      copy.alt = ''
      copy.src = image.currentSrc || image.src
      Object.assign(copy.style, { left: rest.x + 'px', top: rest.y + 'px', width: rest.w + 'px', height: rest.h + 'px' })
      dialog.append(copy)
      const motion = copy.animate([Viewer.poseAt(from, rest, corner[0]), Viewer.poseAt(to, rest, corner[1])], { duration, easing: GLIDE, fill: 'both' })
      // Ảnh rời chỗ rất chậm ở quãng đầu, đủ để bản sao hiện chồng lên rồi chữ và viền của chỗ cũ mới khuất.
      if (lifted) done(copy.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 170, easing: 'ease-out' })).then(lifted)
      await done(motion)
      landed?.()
      if (melt) await done(copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: melt, easing: 'ease-in-out', fill: 'forwards' }))
      copy.remove()
    }

    function mark(index) {
      at = index
      $$('button', nav).forEach((button, i) => {
        if (i === index) button.setAttribute('aria-current', 'true')
        else button.removeAttribute('aria-current')
      })
      const now = $$('button', nav)[index], thread = $('.room-thread', nav)
      if (now) thread.style.setProperty('--at', now.offsetLeft + now.offsetWidth / 2 + 'px')
    }

    /* Dựng chương mới lên trên chương đang mở. from là tấm ảnh khách vừa bấm; không có thì ảnh bìa hiện tại chỗ. */
    async function present(index, from, lifted) {
      const old = page, made = build(index), start = from && Viewer.pictureIn(from.image, from.pane)
      page = made
      stage.append(made.node)
      mark(index)
      made.show()
      if (calm.matches) {
        old?.free()
        return made.words.firstChild.focus({ preventScroll: true })
      }
      await made.image.decode().catch(() => {})
      const silk = $('.room-silk', made.node), side = index > (old?.index ?? -1) ? 1 : -1
      const words = Array.from(made.words.children)
      silk.animate([{ opacity: 0 }, { opacity: 1 }], { duration: start ? 620 : 480, easing: 'ease-in-out', fill: 'backwards' })
      if (!quiet.matches) words.forEach((line, i) => line.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay: 200 + i * 90, easing: CRISP, fill: 'backwards' }))
      $('.room-foot', made.node).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 300, fill: 'backwards' })
      if (old) {
        for (const part of [old.words, old.gallery, old.frame]) part.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-in', fill: 'forwards' })
        // Chữ của lời mời xem tiếp khuất trước khi tên chương mới hiện, để hai dòng cùng chữ không nằm cạnh nhau.
        $('.room-foot', old.node).animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-in', fill: 'forwards' })
      }
      if (start) {
        // Lưới ảnh hiện sau khi ảnh bìa đã bay qua khỏi chỗ của nó.
        made.gallery.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 520, delay: 480, easing: 'ease-out', fill: 'backwards' })
        made.frame.style.visibility = 'hidden'
        await fly(made.image, start, Viewer.pictureIn(made.image, made.frame), { duration: 940, lifted, landed: () => {
          made.frame.style.visibility = ''
          made.deepen()
        } })
      } else {
        await done(made.frame.animate([{ opacity: 0, transform: 'translateX(' + side * 36 + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 760, delay: 80, easing: CRISP, fill: 'backwards' }))
        made.deepen()
      }
      old?.free()
      made.words.firstChild.focus({ preventScroll: true })
    }

    /* Các cánh còn lại dạt sang hai bên như cửa lùa, lúc đóng phòng thì khép về. */
    function part(index, away) {
      if (calm.matches || quiet.matches) return
      const wide = getComputedStyle(host).getPropertyValue('--across').trim() || 4
      panels.forEach((node, i) => {
        if (i === index) return
        const side = Math.sign(i % wide - index % wide) || (i > index ? 1 : -1), rest = getComputedStyle(node).transform
        const far = [{ transform: 'translateX(' + side * innerWidth * .12 + 'px) ' + rest, opacity: 0 }, { transform: 'translateX(0px) ' + rest, opacity: 1 }]
        node.animate(away ? far.reverse() : far, { duration: away ? 620 : 860, easing: away ? 'cubic-bezier(.4,0,.7,.4)' : SILK, fill: 'backwards' })
      })
    }

    async function enter(index, node) {
      if (busy || dialog.open) return
      busy = true
      dialog.showModal()
      layer = Viewer.enterLayer(shut)
      petals?.setPaused(true)
      window.SpaceCanvas?.cover(true)
      music()?.cue('veil')
      part(index, true)
      if (!calm.matches) $('.room-bar', dialog).animate([{ opacity: 0, transform: 'translateY(-16px)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay: 160, easing: CRISP, fill: 'backwards' })
      const from = { image: $('.chapter-photo', node), pane: $('.chapter-window', node) }
      await present(index, from.image.naturalWidth ? from : null, () => { node.style.visibility = 'hidden' })
      node.style.visibility = ''
      busy = false
    }

    async function turnTo(index, from) {
      if (busy || index === at) return
      busy = true
      music()?.cue('page')
      await present(index, from)
      busy = false
    }

    const leave = () => Viewer.leaveLayer(layer)
    async function shut() {
      if (!dialog.open || !page) return
      const made = page, node = panels[at], image = $('.chapter-photo', node), pane = $('.chapter-window', node)
      busy = true
      page = null
      const box = node.getBoundingClientRect()
      if (box.top < 0 || box.bottom > innerHeight) node.scrollIntoView({ block: 'center', behavior: 'instant' })
      cover.undrape()
      if (!calm.matches) {
        const start = Viewer.pictureIn(made.image, made.frame), silk = $('.room-silk', made.node)
        const inView = start.frame.y + start.frame.h > innerHeight * .3 && made.frame.offsetWidth
        const gone = { duration: 380, easing: 'ease-in-out', fill: 'forwards' }
        for (const part of [made.words, made.gallery, $('.room-foot', made.node), $('.room-bar', dialog)]) part.animate([{ opacity: 1 }, { opacity: 0 }], { ...gone, duration: 240 })
        part(at, false)
        const fading = silk.animate([{ opacity: 1 }, { opacity: 0 }], { ...gone, duration: 620 })
        if (inView) {
          made.frame.style.visibility = 'hidden'
          node.style.visibility = 'hidden'
          await fly(made.image, start, Viewer.pictureIn(image, pane), { duration: 780, corner: [0, 4], melt: 340, landed: () => { node.style.visibility = '' } })
        } else {
          made.frame.animate([{ opacity: 1 }, { opacity: 0 }], gone)
          await done(fading)
        }
      }
      dialog.close()
      for (const motion of $('.room-bar', dialog).getAnimations()) motion.cancel()
      made.free()
      busy = false
    }

    // ---------- Thanh chương ----------
    nav.append(...chapters.map((chapter, index) => {
      const button = el('button', '', chapter.title)
      button.type = 'button'
      button.addEventListener('click', () => {
        if (index === at) page?.node.scrollTo({ top: 0, behavior: calm.matches ? 'instant' : 'smooth' })
        else turnTo(index)
      })
      return button
    }))
    $('.room-close', dialog).addEventListener('click', leave)
    dialog.addEventListener('cancel', event => {
      if (event.target !== dialog) return
      event.preventDefault()
      leave()
    })
    dialog.addEventListener('close', event => {
      if (event.target !== dialog) return
      petals?.setPaused(false)
      window.SpaceCanvas?.cover(false)
      panels[at].focus({ preventScroll: true })
    })
    addEventListener('resize', () => { if (dialog.open) mark(at) }, { passive: true })
    return Object.freeze({ viewer })
  }

  return Object.freeze({ mount, unfold, split })
})()
