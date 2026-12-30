/*
 * Album Love story: bốn chương, mỗi chương một ảnh bìa, bấm vào thì mở cả bộ ảnh và phim của chương đó.
 * - Trong trang (#album): bốn ảnh bìa là bốn cánh của một tấm bình phong. Khách cuộn tới thì bình phong từ từ mở ra (js/effects.js gọi unfold).
 * - Phòng ảnh (#room): ảnh bìa lớn dần từ cánh bình phong lên đầu phòng, mép tan vào nền lụa ngay trên đường đi, rồi chiều sâu của ảnh lớn dần lên.
 *   Hai bên bình phong dạt ra như cửa lùa. Đóng phòng thì ảnh bay về đúng cánh của nó.
 * - Lưới ảnh giữ đúng tỉ lệ thật của từng tấm, không cắt. Các hàng tự chia sao cho cao gần bằng nhau và khít hai mép (split).
 *   Chương Pre-wedding giữ ba cột theo ba concept, cột ngắn trôi chậm hơn nên ba cột cùng kết thúc.
 * - Đoạn phim ngắn tự chạy không tiếng trong ô khi nằm trong màn hình. Bấm vào ảnh hay phim nào thì xem lớn ở js/photo-viewer.js.
 * - Cuối mỗi chương là ảnh bìa của chương kế. Sang chương khác thì một dải lụa mép mềm kéo qua màn hình, chương mới hiện ra sau dải lụa đó (unveil).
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
  const done = motion => calm.waitForMotions([motion])

  // Đường truyền chậm vẫn cho phép chuyển chương và đóng phòng.
  function decodeCover(image) {
    let timer
    return Promise.race([image.decode().catch(() => {}), new Promise(resolve => {
      timer = setTimeout(resolve, 1200)
    })]).finally(() => clearTimeout(timer))
  }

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
  const clock = seconds => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')

  // ---------- Bình phong ----------
  // Góc của cánh lúc đứng yên (css: --fold) và lúc còn gập.
  const FOLDED = 44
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
      const time = { duration: 2000, delay: Math.floor(i / across) * 120, easing: 'cubic-bezier(.36,0,.28,1)', fill: 'backwards' }
      const frames = steps.map(step => {
        const angle = FOLDED + (rest - FOLDED) * step
        const shift = (hinge - across / 2) * width * (Math.cos(radian(angle)) - Math.cos(radian(rest)))
        return { transform: 'translateX(' + shift.toFixed(2) + 'px) rotateY(' + (odd ? angle : -angle).toFixed(3) + 'deg)' }
      })
      return [
        panel.animate(frames, time),
        panel.animate([{ opacity: 1 }, { opacity: getComputedStyle(panel, '::after').opacity }], { ...time, pseudoElement: '::after' }),
        $('.chapter-photo', panel)?.animate([{ scale: '1.075' }, { scale: '1' }], time)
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
      node.setAttribute('aria-label', 'Xem chương ' + chapter.title)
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
      const more = el('span', 'chapter-more')
      more.append(icon('M5 12h13m-5-5 5 5-5 5'))
      words.append(more)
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
    let page = null, at = 0, layer = null, busy = false, pending = null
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
    function tile(item, index, view) {
      const node = el(item.link ? 'a' : 'button', 'shot' + (item.video ? ' is-film' : ''))
      const frame = el('span', 'shot-frame'), image = el('img')
      node.style.setProperty('--ratio', item.ratio || .75)
      if (item.link) {
        node.href = item.link
        node.target = '_blank'
        node.rel = 'noopener noreferrer'
        node.setAttribute('aria-label', item.caption)
      } else {
        node.type = 'button'
        node.dataset.photo = index
        node.setAttribute('aria-label', (item.video ? 'Phát video: ' : 'Xem ảnh: ') + item.caption)
        node.addEventListener('click', () => view(index))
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
      node.dress = width => {
        if (item.cloudId) return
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
      cover.wash(silk, chapter.tone)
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

      // Liên kết phim có ô trong lưới nhưng không có trang trong trình xem ảnh.
      const items = chapter.items, indices = items.flatMap((item, i) => item.link ? [] : [i])
      const photos = indices.map(i => items[i])
      const tileAt = i => $('[data-photo="' + indices[i] + '"]', node)
      function view(i) {
        if (!busy && page === made) viewer.open(photos, indices.indexOf(i), { tileAt })
      }
      const shots = items.map((item, i) => i && tile(item, i, view)).filter(Boolean)
      const live = new Set()
      let resting = false
      const sheet = el('div', 'room-sheet')
      sheet.append(node)
      const made = { node, sheet, silk, chapter, index, image, frame, words, gallery, shots }
      frame.addEventListener('click', () => view(0))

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
      let laid = 0, relayout = 0
      function lay() {
        const width = gallery.clientWidth
        if (made.gone || !width || Math.abs(width - laid) < 2) return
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
          if (made.gone) return
          item.ratio = picture.naturalWidth / picture.naturalHeight || .75
          shot.style.setProperty('--ratio', item.ratio)
          if (!relayout) relayout = requestAnimationFrame(() => {
            relayout = laid = 0
            lay()
          })
        }, { once: true })
      })

      // Ảnh Cloud phải tải bằng API trước khi có URL. Chỉ lấy những ô sắp cuộn tới.
      const nearby = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting || made.gone) continue
          nearby.unobserve(target)
          const picture = $('img', target)
          source(items[target.dataset.photo], true).then(src => {
            if (!made.gone) picture.src = src
          }).catch(() => {})
        }
      }, { root: node, rootMargin: '70% 0px' })

      // ---------- Phim ngắn tự chạy ----------
      const loops = shots.filter((shot, i) => items[i + 1].loop && !calm.matches && !navigator.connection?.saveData)
      const watching = new IntersectionObserver(entries => {
        if (made.gone) return
        for (const { target, intersectionRatio } of entries) {
          if (intersectionRatio >= .3) live.add(target)
          else live.delete(target)
          run(target)
        }
      }, { root: node, threshold: .3 })
      function run(shot) {
        let film = $('video', shot)
        if (!live.has(shot) || resting || document.hidden || made.gone) return film?.pause()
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
      function syncFilms() {
        for (const shot of loops) run(shot)
      }
      made.rest = value => {
        resting = value
        syncFilms()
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
        shots.forEach((shot, i) => { if (items[i + 1].cloudId) nearby.observe(shot) })
        if (loops.length) document.addEventListener('visibilitychange', syncFilms)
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
        button.addEventListener('click', () => turnTo(next, 'up'))
        lead.append(button)
      } else {
        const back = el('button', 'btn btn-outline', 'Quay lại thiệp')
        back.type = 'button'
        back.addEventListener('click', leave)
        lead.append(back)
      }
      node.append(silk, head, gallery, lead)
      // Chặn bấm nhầm khi chuyển cảnh nhưng vẫn để chính trang ảnh nhận cú vuốt.
      made.lockControls = locked => {
        for (const part of [head, gallery, lead]) part.inert = locked
      }

      // ---------- Chiều sâu ----------
      made.deepen = () => {
        if (made.gone) return
        made.space = window.SpaceCanvas?.mount(image, frame, { scroller: node, sway: [.05, .03], rest: .035, glide: .15, focus: .5, core: chapter.core, margin: .02 })
        made.space?.ready.then(ok => { if (ok && !made.gone) made.space.open(3800) })
      }
      made.free = () => {
        if (made.gone) return
        made.gone = true
        cancelAnimationFrame(relayout)
        document.removeEventListener('visibilitychange', syncFilms)
        for (const observer of [size, watching, seen, nearby]) observer.disconnect()
        // Gọi load() thì máy mới thật sự trả lại bộ giải mã phim.
        for (const film of $$('video', node)) { film.pause(); film.removeAttribute('src'); film.load() }
        made.space?.close()
        sheet.remove()
      }
      return made
    }

    // ---------- Từ ảnh bìa vào phòng và ngược lại ----------
    /*
     * Ảnh bìa lớn dần từ from tới to; cả hai là { frame, picture } đo bằng PhotoViewer.pictureIn. Hai bản sao chồng khít cùng đi một đường:
     * bản mép gọn đúng như cánh bình phong, và bản mép tan vào lụa đúng như đầu chương (melted là khung có sẵn mặt nạ đó).
     * Bản này nhường cho bản kia ngay trên đường đi, nên không lúc nào khách thấy một khung chữ nhật cứng nằm trên nền lụa.
     */
    async function fly(image, from, to, { duration, melted, closing, corner = [4, 0], lifted, landed, parent = dialog }) {
      const rest = closing ? from : to, box = rest.picture, look = getComputedStyle(melted)
      const copy = className => {
        const node = el('img', 'room-flyer ' + className)
        node.alt = ''
        node.src = image.currentSrc || image.src
        Object.assign(node.style, { left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px' })
        parent.append(node)
        return node
      }
      const soft = copy('is-soft'), crisp = copy('is-crisp')
      // Mặt nạ của đầu chương, đặt đúng chỗ của khung trên tấm ảnh, thêm hai mép bên cũng tan.
      const { x, y, w, h } = rest.frame, sides = 'linear-gradient(90deg, transparent, #000 9%, #000 91%, transparent)'
      const mask = (look.maskImage && look.maskImage !== 'none' ? look.maskImage : look.webkitMaskImage) + ', ' + sides
      for (const name of ['mask', 'webkitMask']) {
        soft.style[name + 'Image'] = mask
        soft.style[name + 'Size'] = w + 'px ' + h + 'px'
        soft.style[name + 'Position'] = x - box.x + 'px ' + (y - box.y) + 'px'
        soft.style[name + 'Repeat'] = 'no-repeat'
      }
      soft.style.webkitMaskComposite = 'source-in'
      soft.style.maskComposite = 'intersect'
      const poses = [Viewer.poseAt(from, box, corner[0]), Viewer.poseAt(to, box, corner[1])]
      const time = { duration, easing: GLIDE, fill: 'both' }, motion = soft.animate(poses, time)
      crisp.animate(poses, time)
      crisp.animate(closing ? [{ opacity: 0 }, { opacity: 0, offset: .3 }, { opacity: 1, offset: .72 }, { opacity: 1 }]
        : [{ opacity: 1 }, { opacity: 1, offset: .16 }, { opacity: 0, offset: .56 }, { opacity: 0 }], { duration, fill: 'both' })
      if (lifted) requestAnimationFrame(() => requestAnimationFrame(() => { if (soft.isConnected) lifted() }))
      await done(motion)
      if (!soft.isConnected) return
      await landed?.()
      soft.remove()
      if (closing) await done(crisp.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 340, easing: 'ease-in-out', fill: 'forwards' }))
      crisp.remove()
    }

    // ---------- Từ chương này sang chương khác ----------
    /*
     * Hai chương trôi cùng một hướng như một cuộn tranh lụa, chỗ giáp nhau là một dải mềm. way là hướng trôi: 'up' lên trên, 'left' sang trái, 'right' sang phải.
     * Tấm lụa (sheet) mang mặt nạ và đi trọn màn hình theo edge; trang bên trong (node) trượt ngược lại, nên ảnh mới chỉ đi nửa đường (fresh) và về chỗ
     * trước khi mép mềm qua hết: không lúc nào lộ mép thẳng của ảnh. Chương cũ (past) cũng chỉ trôi khi mép của nó đã nằm sau dải lụa.
     * Đi từ khung “Xem tiếp” thì tấm ảnh trong khung ấy nở dần thành ảnh đầu chương: hai lớp ảnh luôn trùng khít nhau.
     * Mọi thứ chỉ đổi transform, mặt nạ không vẽ lại, nên điện thoại chạy nhẹ.
     */
    const SWEEP = 1200, STEPS = 60
    async function unveil(made, old, way) {
      const up = way === 'up', span = up ? stage.clientHeight : stage.clientWidth, sign = way === 'right' ? -1 : 1
      const band = Math.round(span * (up ? .3 : .36))
      const { sheet, node, frame, image } = made, gleam = el('i', 'room-gleam')
      const preview = up && $('.room-next-window img', old.node), shared = preview?.naturalWidth && image.naturalWidth
      const near = shared && Viewer.pictureIn(preview).picture, far = shared && Viewer.pictureIn(image).picture
      const middle = box => [box.x + box.w / 2, box.y + box.h / 2]
      const drift = shared ? Math.min(.8, Math.max(.2, (middle(near)[1] - middle(far)[1]) / span)) * span : span * .5

      const time = { duration: SWEEP, fill: 'both' }, move = by => 'translate' + (up ? 'Y' : 'X') + '(' + (by * sign).toFixed(2) + 'px)'
      const track = Array.from({ length: STEPS + 1 }, (_, i) => {
        const run = 1 - (1 - i / STEPS) ** 1.4, edge = span - (span + band) * run * run * (3 - 2 * run)
        const fresh = drift * Math.max(0, edge / span) ** 1.6
        return { edge, fresh, past: up ? drift - fresh : drift * Math.max(0, (span - edge) / span - .85 * band / span) ** 1.4 }
      })
      const slide = (target, pose) => target.animate(track.map(at => ({ transform: pose(at) })), time)
      // Đưa tấm ảnh nằm trong target từ chỗ của near sang chỗ của far, tính cả quãng trang đang trôi.
      const along = (target, own, shift) => {
        const box = target.getBoundingClientRect(), drawn = box.width / target.offsetWidth, pivot = middle({ x: box.left, y: box.top, w: box.width, h: box.height }), hold = middle(own), from = middle(near), to = middle(far)
        return at => {
          const done = 1 - at.fresh / drift, scale = (near.w + (far.w - near.w) * done) / own.w
          const [x, y] = [0, 1].map(axis => from[axis] + (to[axis] - from[axis]) * done - pivot[axis] - scale * (hold[axis] - pivot[axis]))
          return 'translate(' + x.toFixed(2) + 'px,' + (y + shift(at)).toFixed(2) + 'px) scale(' + scale * drawn + ')'
        }
      }
      const poses = shared && [along(preview, near, at => at.past), along(frame, far, at => -at.fresh)]

      const inset = by => ({ up: by + 'px 0 0 0', left: '0 0 0 ' + by + 'px', right: '0 ' + by + 'px 0 0' })[way]
      const fall = [[0, 0], [.18, .05], [.36, .2], [.54, .48], [.72, .79], [.88, .96], [1, 1]].map(([at, much]) => 'rgba(0,0,0,' + much + ') ' + Math.round(at * band) + 'px').join(', ')
      sheet.style.inset = inset(-band)
      node.style.inset = inset(band)
      sheet.style.webkitMaskImage = sheet.style.maskImage = 'linear-gradient(' + { up: '180deg', left: '90deg', right: '270deg' }[way] + ', ' + fall + ')'
      gleam.dataset.way = way
      gleam.style.setProperty('--band', band + 'px')
      stage.append(gleam)

      // Nền lụa của chương cũ đứng yên tại chỗ, chỉ ảnh và chữ trôi.
      const motions = [slide(sheet, at => move(at.edge + band)), slide(node, at => move(at.fresh - at.edge - band)), slide(gleam, at => move(at.edge + band)), slide(old.sheet, at => move(-at.past)), slide(old.silk, at => move(at.past))]
      if (shared) motions.push(slide(preview, poses[0]), slide(frame, poses[1]))
      else frame.animate([{ transform: 'scale(1.09)' }, { transform: 'none' }], { duration: SWEEP + 750, easing: 'cubic-bezier(.2,.65,.2,1)', fill: 'backwards' })
      gleam.animate([{ opacity: 0 }, { opacity: 1, offset: .25 }, { opacity: 1, offset: .5 }, { opacity: 0, offset: .8 }, { opacity: 0 }], time)
      // Chữ của chương cũ tan trước khi chữ mới tới, để hai dòng không chồng lên nhau.
      for (const part of [old.words, $('.room-next-words', old.node)]) part?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-out', fill: 'forwards' })
      // Màn hình rộng: ảnh hai chương nằm hai bên, ảnh cũ tan vào lụa trước khi trôi ngang qua chỗ của ảnh mới.
      if (!up && old.frame.offsetWidth < span * .8) old.frame.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 430, delay: 90, easing: 'ease-in-out', fill: 'forwards' })

      await done(motions[0])
      gleam.remove()
      for (const target of [sheet, node]) target.style.inset = ''
      sheet.style.webkitMaskImage = sheet.style.maskImage = ''
      for (const motion of motions) motion.cancel()
    }

    function mark(index) {
      at = index
      $$('button', nav).forEach((button, i) => {
        if (i === index) button.setAttribute('aria-current', 'true')
        else button.removeAttribute('aria-current')
      })
      const now = $$('button', nav)[index], thread = $('.room-thread', nav)
      if (now) {
        const center = now.offsetLeft + now.offsetWidth / 2
        thread.style.setProperty('--at', center + 'px')
        if (now.offsetLeft < nav.scrollLeft || now.offsetLeft + now.offsetWidth > nav.scrollLeft + nav.clientWidth) {
          nav.scrollTo({ left: center - nav.clientWidth / 2, behavior: calm.matches ? 'instant' : 'smooth' })
        }
      }
    }

    /* Mở một chương. from là ảnh bìa khách vừa bấm (chưa có chương nào đang mở), way là hướng kéo lụa khi đang ở chương khác. */
    async function present(index, { from, way, lifted } = {}) {
      const old = page, made = build(index), start = from && Viewer.pictureIn(from.image, from.pane)
      page = made
      old?.words.firstChild.removeAttribute('id')
      old?.rest(true)
      if (old) old.sheet.inert = true
      made.previous = old
      made.lockControls(true)
      // Đợi ảnh bìa mà không loại vùng cuộn khỏi thao tác chạm.
      made.sheet.style.opacity = '0'
      stage.append(made.sheet)
      mark(index)
      made.show()
      if (!calm.matches) await decodeCover(made.image)
      if (page !== made) return
      made.sheet.style.opacity = ''
      if (!old || calm.matches) cover.drape(made.silk, made.chapter.tone)
      if (calm.matches) {
        old?.free()
        made.previous = null
        return
      }
      const rise = (delay, by = 14) => {
        if (!quiet.matches) Array.from(made.words.children).forEach((line, i) => line.animate([{ opacity: 0, transform: 'translateY(' + by + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 640, delay: delay + i * 90, easing: CRISP, fill: 'backwards' }))
      }
      if (old) {
        rise(way === 'up' ? 460 : 520)
        await unveil(made, old, way)
        if (page !== made) return
        // Lớp lụa động chỉ có một, chuyển sang chương mới khi chương cũ đã khuất hẳn.
        cover.drape(made.silk, made.chapter.tone)
        old.free()
        made.previous = null
      } else if (!made.node.scrollTop) {
        const appear = (target, duration, delay) => target.animate([{ opacity: 0 }, { opacity: 1 }], { duration, delay, easing: 'ease-in-out', fill: 'backwards' })
        appear(made.silk, 560, 0)
        appear(made.gallery, 560, 520)
        appear($('.room-foot', made.node), 500, 520)
        // Tên chương hiện khi ảnh đã đi qua khỏi chỗ của chữ.
        rise(460)
        if (start && made.image.naturalWidth) {
          made.frame.style.visibility = 'hidden'
          // Hai bản sao đi theo trang ảnh nếu khách cuộn ngay khi mở.
          await fly(made.image, start, Viewer.pictureIn(made.image, made.frame), { parent: made.node, duration: 980, melted: made.frame, lifted, landed: () => {
            made.frame.style.visibility = ''
            return done(made.frame.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-in-out' }))
          } })
        } else await done(appear(made.frame, 700, 80))
      }
      if (page !== made) return
      made.deepen()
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
      await transition(index, { from: from.image.naturalWidth ? from : null, lifted: () => { node.style.visibility = 'hidden' } })
    }

    async function transition(index, options) {
      busy = true
      const current = layer
      try {
        await present(index, options)
        if (current === layer && page) document.documentElement.classList.add('is-in-room')
      } catch (error) {
        if (current === layer) leave()
        console.warn('Không chạy được chuyển cảnh album', error)
      } finally {
        if (current === layer && page) {
          panels[index].style.visibility = ''
          page.lockControls(false)
          busy = false
          page.words.firstChild.focus({ preventScroll: true })
          const next = pending
          pending = null
          if (next != null) turnTo(next)
        }
      }
    }
    function turnTo(index, way = index > at ? 'left' : 'right') {
      if (!page || index === at) return
      if (busy) { pending = index; return }
      music()?.cue('page')
      return transition(index, { way })
    }

    const leave = () => Viewer.leaveLayer(layer)
    async function shut() {
      if (!dialog.open || !layer) return
      const made = page, node = panels[at], image = $('.chapter-photo', node), pane = $('.chapter-window', node)
      const interrupted = busy
      layer = pending = null
      busy = true
      page = null
      if (made) made.sheet.inert = true
      made?.rest(true)
      document.documentElement.classList.remove('is-in-room')
      const box = node.getBoundingClientRect()
      if (box.top < 0 || box.bottom > innerHeight) node.scrollIntoView({ block: 'center', behavior: 'instant' })
      cover.undrape()
      try {
        if (interrupted) {
          // Đóng khi đang đổi chương thì bỏ cả hai lớp, không để cảnh cũ chạy lại.
          for (const animation of dialog.getAnimations({ subtree: true })) animation.cancel()
          for (const copy of $$('.room-flyer, .room-gleam', dialog)) copy.remove()
          node.style.visibility = ''
          if (!calm.matches) await done(dialog.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180 }))
        } else if (!calm.matches && made) {
          const start = Viewer.pictureIn(made.image, made.frame), silk = $('.room-silk', made.node)
          const inView = start.frame.y + start.frame.h > innerHeight * .3 && made.frame.offsetWidth
          const gone = { duration: 380, easing: 'ease-in-out', fill: 'forwards' }
          for (const part of [made.words, made.gallery, $('.room-foot', made.node), $('.room-bar', dialog)]) part.animate([{ opacity: 1 }, { opacity: 0 }], { ...gone, duration: 240 })
          part(at, false)
          const fading = silk.animate([{ opacity: 1 }, { opacity: 0 }], { ...gone, duration: 620 })
          if (inView) {
            node.style.visibility = 'hidden'
            made.frame.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-in', fill: 'forwards' })
            await fly(made.image, start, Viewer.pictureIn(image, pane), { duration: 820, melted: made.frame, closing: true, corner: [0, 4], landed: () => { node.style.visibility = '' } })
          } else {
            made.frame.animate([{ opacity: 1 }, { opacity: 0 }], gone)
            await done(fading)
          }
        }
      } finally {
        node.style.visibility = ''
        dialog.close()
        for (const motion of $('.room-bar', dialog).getAnimations()) motion.cancel()
        made?.previous?.free()
        made?.free()
        busy = false
      }
    }

    // ---------- Thanh chương ----------
    nav.append(...chapters.map((chapter, index) => {
      const button = el('button', '', chapter.title)
      button.type = 'button'
      button.addEventListener('click', () => {
        if (index === at) {
          pending = null
          page?.node.scrollTo({ top: 0, behavior: calm.matches ? 'instant' : 'smooth' })
        }
        else turnTo(index)
      })
      return button
    }))
    $('.room-close', dialog).addEventListener('click', leave)
    Viewer.holdPage(dialog)
    dialog.addEventListener('cancel', event => {
      if (event.target !== dialog) return
      event.preventDefault()
      leave()
    })
    dialog.addEventListener('close', event => {
      if (event.target !== dialog || dialog.open) return
      petals?.setPaused(false)
      window.SpaceCanvas?.cover(false)
      panels[at].focus({ preventScroll: true })
    })
    addEventListener('resize', () => { if (dialog.open) mark(at) }, { passive: true })
    return Object.freeze({ viewer })
  }

  return Object.freeze({ mount, unfold, split })
})()
