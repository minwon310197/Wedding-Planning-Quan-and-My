/*
 * Thiệp cưới Quân & My · dựng nội dung từ ./js/wedding-data.js và gắn tương tác.
 * Mọi chuỗi đến từ cấu hình hoặc URL đều được gán bằng textContent.
 */
'use strict';
(async () => {
  const $ = (selector, root = document) => root.querySelector(selector)
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector))
  const reducedMotion = window.MotionChoice
  const quiet = window.matchMedia('(prefers-reduced-motion: reduce)')
  const Motion = window.InvitationMotion
  const Petals = window.PetalsCanvas
  const Scenes = window.InvitationScenes
  const STORE_RSVP = 'wedding-qm:rsvp:v1'
  const STORE_WISHES = 'wedding-qm:wishes:v1'
  const SVG_NS = 'http://www.w3.org/2000/svg'
  const notice = $('#notice')

  const splash = $('#splash')

  // Viền quanh nút đang chọn chỉ hiện khi khách đi bằng bàn phím (css: .has-keys). Gõ chữ vào ô nhập không tính.
  const byKeys = on => document.documentElement.classList.toggle('has-keys', on)
  addEventListener('keydown', event => {
    if (event.key === 'Tab' || (/^(Arrow|Enter| )/.test(event.key) && !event.target.closest?.('input, textarea, select'))) byKeys(true)
  }, true)
  addEventListener('pointerdown', () => byKeys(false), true)

  function showNotice(message, retry) {
    splash.hidden = true
    notice.hidden = false
    $('.notice-text', notice).textContent = message
    const button = $('button', notice)
    button.hidden = !retry
    button.onclick = retry || null
  }

  const bundled = window.WEDDING_DATA
  if (!bundled || typeof bundled !== 'object') {
    showNotice('Chưa tải được thiệp. Bạn tải lại trang nhé.',() => location.reload())
    $('#envelopeScreen').hidden = true
    return
  }
  document.documentElement.classList.add('js')
  const preview = window.frameElement?.readInvitationPreview?.()
  const model = window.InvitationModel
  const useCloud = Boolean(window.InvitationAPI?.configured)
  for (const node of $$('#envelopeScreen [data-bind]')) {
    node.textContent = node.dataset.bind.split('.').reduce((value,key)=>value?.[key],bundled) ?? ''
  }
  const screen = $('#envelopeScreen')
  Motion.dressNames(screen)
  if (preview?.opened) splash.hidden = true
  const envelopeLoaded = Motion.loadEnvelope(screen)
  let contentReady
  const contentBound = new Promise(resolve => { contentReady = resolve })
  const pause = ms => new Promise(resolve => window.setTimeout(resolve, ms))
  /* Màn chờ chỉ nhường chỗ khi cả cảnh phong bì đã sẵn sàng. Nội dung về chậm thì phong bì hiện trước,
     nút mở thiệp đợi thêm; mạng quá yếu thì sau 15 giây vẫn hiện để khách không phải chờ mãi. */
  const envelopeShown = (async () => {
    await Promise.all([
      Promise.race([envelopeLoaded, pause(15000)]),
      Promise.race([contentBound, pause(2600)])
    ])
    window.WeddingMusic?.gather()
    await Motion.presentEnvelope(splash, screen)
    Petals.init($('#petalsCanvas'), bundled.art.petals)
  })()
  async function readPublication() {
    if (preview) return preview.data
    if (!useCloud || bundled.integrations?.cloudGate === false) return null
    const button = $('#openInvitation')
    const label = button.lastChild
    const original = label.textContent
    button.disabled = true
    $('#waxSeal').disabled = true
    return new Promise(resolve => {
      async function check() {
        notice.hidden = true
        label.textContent = ' Đang mở thiệp…'
        try {
          const {enabled,data} = await window.InvitationAPI.read()
          if (!enabled) return showNotice('Thiệp cưới hiện đang tạm đóng.', check)
          label.textContent = original
          resolve(data)
        } catch {
          showNotice('Chưa tải được thiệp. Bạn thử lại nhé.', check)
        }
      }
      check()
    })
  }
  const publication = model.refresh(await readPublication())
  const custom = publication?.sample === false && publication.website && model.validWebsite(publication.website)
  const D = custom ? structuredClone(bundled) : bundled
  const mediaUrls = new Set()

  async function resolveMedia(id, fallback = '') {
    if (!id) return fallback
    try {
      const src = await (preview ? preview.media(id) : model.image(id))
      if (src?.startsWith('blob:')) mediaUrls.add(src)
      return src || fallback
    } catch { return fallback }
  }
  if (custom) {
    const p = publication
    const hidden = model.siteHidden(p)
    const date = model.websiteFieldsFor(p,'date')
    const event = model.websiteFieldsFor(p,'event')
    const film = model.websiteFieldsFor(p,'film')
    const gift = model.websiteFieldsFor(p,'gift')
    const baseStart = date.startTime || p.timeline[0]?.time || bundled.event.dateISO.slice(11,16)
    Object.assign(D.couple, { groom:p.groom, bride:p.bride, groomBio:p.groomBio, brideBio:p.brideBio,
      groomShort:p.groom.split(' ').pop(), brideShort:p.bride.split(' ').pop(),
      monogram:p.groom.trim().split(/\s+/).pop().charAt(0)+' & '+p.bride.trim().split(/\s+/).pop().charAt(0) })
    D.greeting = p.greeting
    D.thanks = p.thanks
    Object.assign(D.event, {
      dateISO:p.date+'T'+baseStart+':00+07:00',
      displayDate:p.date.split('-').reverse().join('.'), lunarDate:date.lunar ?? p.lunar,
      weekday:new Date(p.date+'T12:00:00+07:00').toLocaleDateString('vi-VN',{weekday:'long',timeZone:'Asia/Ho_Chi_Minh'}),
      timeline:p.timeline
    })
    Object.assign(D.venue, {hall:p.venue,name:event.venueName,address:p.address,mapsUrl:p.map,
      mapsQuery:p.address,embedUrl:event.mapEmbed,floor:event.floor})
    D.dressCode.note = event.dressNote
    D.dressCode.colors = (event.dressColors ?? '').split('\n').flatMap(line=>{
      const match = /^(#[0-9a-f]{6})\s+(.+)$/i.exec(line.trim())
      return match ? [{hex:match[1],name:match[2]}] : []
    })
    D.film = { title:film.name, external:film.url }
    for (const role of ['groom','bride']) {
      D.gifts[role] = { bankName:p[role+'Bank'], accountNumber:gift[role+'Account'],
        accountName:gift[role+'Holder'], qrImage:'', qrFile:p[role+'QR'] }
    }
    const jobs = []
    function apply(id, assign, fallback) {
      if (id) jobs.push(resolveMedia(id,fallback).then(assign))
    }
    if (!hidden.includes('cover')) apply(p.cover,src=>{D.art.heroDesktop = D.art.heroMobile = src},D.art.heroDesktop)
    if (!hidden.includes('thanks')) apply(p.endPhoto,src=>{D.art.footer = D.art.footerMobile = src},D.art.footer)
    if (!hidden.includes('venue')) apply(p.venuePhoto,src=>{D.venue.image = {src}},D.venue.image.src)
    for (const role of ['groom','bride']) {
      if (!hidden.includes('couple')) apply(p[role+'Photo'],src=>{D.couple[role+'Photo'] = {src}},D.couple[role+'Photo'].src)
      if (!hidden.includes('gift')) apply(p[role+'QR'],src=>{D.gifts[role].qrImage = src})
    }
    // Chương nào cũng dùng bộ ảnh có sẵn của chương cùng tên; ảnh bìa và lời dẫn thì theo bản đã đăng.
    D.story = p.story.map(({title,text}, index)=>{
      const original = model.storyDefault(p.story, index)
      return {...original, title, text, image:original?.image || ''}
    })
    p.story.forEach(({image},i)=>apply(image,src=>{
      if (src !== D.story[i].image) Object.assign(D.story[i],{image:src,objectPosition:''})
    }))
    await Promise.all(jobs)
    document.title = 'Thiệp cưới '+D.couple.groomShort+' & '+D.couple.brideShort
  }

  // ---------- Tiện ích ----------
  const get = path => path.split('.').reduce((obj, key) => (obj == null ? undefined : obj[key]), D)
  const text = value => (typeof value === 'string' ? value.trim() : '')

  function el(tag, className, content) {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (content != null) node.textContent = content
    return node
  }

  // Giữ các từ ghép tiếng Việt và cụm ngắn trên cùng một hàng ở mọi kích thước màn hình.
  const COMPOUND_TERMS = [
    'Số \\d+ Hoàng Văn Thụ', 'Phường Đức Nhuận', 'Tân Sơn Nhất Pavillon', 'TP\\.\\s+Hồ Chí Minh', 'Hồ Chí Minh', 'Hoàng Văn Thụ', 'Đức Nhuận', 'Tân Sơn Nhất', 'Sảnh Topaz',
    'Google Maps', 'Quân\\s*&\\s*My', 'Save the date', 'Thank you', 'Đinh Mùi', 'Họ và tên',
    'Số \\d+', 'Tầng \\d+', 'Tháng \\d+', 'Mùng \\d+', '\\d+ người',
    'chúng mình', 'đám cưới', 'tiệc cưới', 'ngày cưới', 'thiệp cưới', 'thiệp mời', 'thiệp mẫu',
    'ảnh cưới', 'phim cưới', 'mừng cưới', 'quà mừng', 'lời chúc', 'lời mời', 'xác nhận', 'tham dự',
    'cô dâu', 'chú rể', 'nhà trai', 'nhà gái', 'gia đình', 'hai bên', 'chung vui', 'trân trọng',
    'kính mời', 'tân hôn', 'đính hôn', 'cầu hôn', 'nghi thức', 'đón khách', 'khai tiệc', 'nâng ly',
    'dùng tiệc', 'chụp ảnh', 'chương trình', 'thời gian', 'địa điểm', 'trang phục', 'tông màu',
    'trắng kem', 'be sữa', 'hồng phấn', 'da trời', 'đếm ngược', 'âm lịch', 'chủ nhật', 'hôm nay',
    'chỉ đường', 'bản đồ', 'phong bì', 'mã QR', 'ngân hàng', 'tài khoản', 'sao chép', 'minh họa',
    'thông tin', 'phản hồi', 'cảm ơn', 'hẹn gặp', 'tiếc quá', 'dịp khác', 'đổi ý', 'mới nhất',
    'đầu tiên', 'đầu trang', 'thoải mái', 'trên đây', 'xếp chỗ', 'cập nhật', 'chờ duyệt', 'chờ chút',
    'tạm đóng', 'mở thiệp', 'nghe nhạc', 'xem tiếp', 'xem lại', 'sửa lại', 'gửi lại', 'viết lại',
    'thử lại', 'mở lại', 'tải lại', 'cất lại', 'tiếp tục', 'thu gọn', 'tất cả', 'tải ảnh',
    'hợp lệ', 'trình duyệt', 'dữ liệu', 'ẩn danh', 'kiểm tra', 'chuyến đi', 'ngoài vườn', 'câu hỏi',
    'một lần', 'nhiều lần', 'nhiều nơi', 'nhiều món', 'nhiều ảnh', 'số người', 'của bạn', 'cùng nhau',
    'bên nhau', 'hạnh phúc', 'tiếng cười', 'bình yên', 'bình thường', 'trọng đại', 'ấm áp', 'hẹn hò',
    'tổ ấm', 'hai bạn', 'ngày vui', 'mỗi ngày', 'mỗi năm', 'về sau', 'khởi đầu', 'nho nhỏ',
    'nhỏ nhất', 'tinh nghịch', 'kiên nhẫn', 'dự định', 'hiện thực', 'lần lượt', 'tận hưởng',
    'chậm rãi', 'chuyện vui', 'căn nhà', 'nhìn lại', 'lý do', 'nắm tay', 'bữa cơm', 'háo hức',
    'trở về', 'buổi sáng', 'ngày đầu', 'về nhà', 'cắm hoa', 'để dành', 'cuối cùng', 'quý khách',
    'tháng năm', 'sau này', 'cà phê', 'gật đầu', 'vừa vặn', 'giản dị', 'lên đường', 'lưu niệm',
    'thưởng thức', 'bữa tối', 'chu đáo', 'chỗ ngồi', 'món ăn'
  ].sort((a, b) => b.length - a.length)
  const COMPOUND_RE = new RegExp('(^|[^\\p{L}\\p{N}])(' + COMPOUND_TERMS.join('|') + ')(?=[^\\p{L}\\p{N}]|$)', 'giu')
  const SKIP_COMPOUNDS = 'script, style, svg, input, textarea, select, option, time, code, .nw, .couple-names, .portrait-name, .card-monogram, .card-date, .big-date, .account, #openInvitation'

  function keepCompounds(root) {
    if (!root) return
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    const nodes = []
    while (walker.nextNode()) {
      const node = walker.currentNode
      const parent = node.parentElement
      if (!parent || !node.nodeValue || !/\s/.test(node.nodeValue)) continue
      if (parent.closest(SKIP_COMPOUNDS)) continue
      nodes.push(node)
    }
    for (const node of nodes) {
      const parent = node.parentElement
      if (!parent) continue
      const textValue = node.nodeValue
      COMPOUND_RE.lastIndex = 0
      if (!COMPOUND_RE.test(textValue)) continue
      COMPOUND_RE.lastIndex = 0
      const inlineTextOnly = Boolean(parent.closest('button, a.btn')) || /flex|grid/.test(getComputedStyle(parent).display)
      if (inlineTextOnly) {
        node.nodeValue = textValue.replace(COMPOUND_RE, (_, lead, term) => lead + term.replace(/\s+/g, '\u00A0'))
        continue
      }
      const frag = document.createDocumentFragment()
      let cursor = 0
      let match
      while ((match = COMPOUND_RE.exec(textValue)) !== null) {
        const start = match.index + match[1].length
        if (start > cursor) frag.append(textValue.slice(cursor, start))
        frag.append(el('span', 'nw', match[2]))
        cursor = start + match[2].length
      }
      if (cursor < textValue.length) frag.append(textValue.slice(cursor))
      node.replaceWith(frag)
    }
  }

  /* Địa chỉ chỉ xuống hàng giữa hai phần, không bao giờ gãy giữa "Phường Đức Nhuận", dù chủ thiệp ghi nơi nào. */
  function keepParts(node) {
    const parts = node.textContent.match(/[^,·]+[,·]*/g) ?? []
    node.replaceChildren(...parts.flatMap((part, i) => [i ? ' ' : '', el('span', 'nw-part', part.trim())]))
  }

  function svgIcon(paths, className) {
    const svg = document.createElementNS(SVG_NS, 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('aria-hidden', 'true')
    if (className) svg.setAttribute('class', className)
    for (const d of paths) {
      const path = document.createElementNS(SVG_NS, 'path')
      path.setAttribute('d', d)
      svg.append(path)
    }
    return svg
  }

  // Chỉ chấp nhận đường dẫn tương đối trong site (./...), không có ".." hay giao thức lạ.
  function asset(url) {
    if (mediaUrls.has(url)) return url
    // Bản đăng web có số phiên bản ở cuối địa chỉ: ./assets/…webp?v=123
    return typeof url === 'string' && /^\.\/[\w\-./%]+(?:\?v=\d+)?$/.test(url) && !url.includes('..') ? url : ''
  }

  function httpsUrl(url, hosts) {
    try {
      const parsed = new URL(url)
      return parsed.protocol === 'https:' && hosts.includes(parsed.hostname) ? parsed.href : ''
    } catch {
      return ''
    }
  }

  function setImage(img, src, alt, position, small) {
    const safe = asset(src)
    if (!img || !safe) return false
    if (alt != null) img.alt = alt
    if (position) img.style.objectPosition = position
    if (asset(small)) {
      img.sizes = '(max-width: 720px) 60vw, 1200px'
      img.srcset = asset(small) + ' 800w, ' + safe + ' 1440w'
    }
    img.src = safe
    return true
  }

  const storage = {
    read(key, fallback) {
      if (preview) return fallback
      try {
        const raw = window.localStorage.getItem(key)
        return raw ? JSON.parse(raw) : fallback
      } catch {
        return fallback
      }
    },
    write(key, value) {
      if (preview) return false
      try {
        window.localStorage.setItem(key, JSON.stringify(value))
        return true
      } catch {
        return false
      }
    }
  }

  // ---------- Tên khách từ URL (?guest=) ----------
  function guestFromUrl() {
    let raw = ''
    try {
      raw = new URLSearchParams(window.location.search).get('guest') || ''
    } catch {
      raw = ''
    }
    return raw.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60)
  }
  const guestName = guestFromUrl()

  // ---------- Gắn chữ & ảnh tĩnh ----------
  for (const node of $$('[data-bind]')) {
    const value = get(node.dataset.bind)
    node.textContent = typeof value === 'string' ? value : ''
  }
  // Họ tên đầy đủ nằm trên phong bì và dưới ảnh chân dung. Bìa và chữ ký dùng tên gọi cho gọn.
  for (const name of $$('.hero-title .name, .signature .name')) name.textContent = name.textContent.trim().split(/\s+/).slice(-2).join(' ')
  // Chỉ chia dòng trên tấm thiệp nhỏ, giữ nguyên ngày và tên ở các mục khác.
  const initials = $('.card-monogram', screen)
  const pair = initials.textContent.split('&').map(value => value.trim())
  if (pair.length === 2) initials.replaceChildren(el('span', '', pair[0]), el('span', 'amp', '&'), el('span', '', pair[1]))
  const cardDate = $('.card-date', screen)
  const parts = cardDate.textContent.split('.').map(value => value.trim())
  if (parts.length === 3) cardDate.replaceChildren(el('span', '', parts[0] + ' · ' + parts[1]), el('span', '', parts[2]))
  // Bìa mặc định là ảnh cổng kèm lớp chữ của bản in. Chủ thiệp chọn ảnh khác thì tên hai bạn trở về phần chữ bên cạnh ảnh.
  const gate = D.art?.heroDesktop === window.WEDDING_DATA.art.heroDesktop
  $('#hero').classList.toggle('is-gate', gate)
  $('.gate-mark').toggleAttribute('hidden', get('couple.monogram') !== 'Q & M')
  if (!gate) {
    $('#hero .eyebrow').after($('#heroTitle'))
    $('.hero-lettering').hidden = $('.hero-halo').hidden = true
    $('#heroImage').alt = 'Ảnh cưới của ' + $$('.hero-title .name').map(node => node.textContent).join(' và ')
  }
  // WebKit bắt đầu tải ngay khi gán src. Chọn nguồn cho màn hình nhỏ trước ảnh dự phòng.
  for (const source of $$('source[data-art-srcset]')) {
    const src = asset(D.art && D.art[source.dataset.artSrcset])
    if (src) source.srcset = src
    else source.remove()
  }
  for (const img of $$('img[data-art]')) setImage(img, D.art && D.art[img.dataset.art])
  Motion.dressNames(screen)
  keepCompounds(screen)
  $('.envelope-lunar').hidden = !text(D.event.lunarDate)

  if (guestName) {
    for (const node of $$('[data-guest]')) node.textContent = guestName
    $('#guestLine').hidden = false
    $('#guestInvite').hidden = false
  }
  $('#demoBadge').hidden = D.showDemoBadge !== true

  // ---------- Chân dung ----------
  ;(function renderPortraits() {
    const host = $('#portraits')
    const couple = D.couple || {}
    /*
     * Hai chân dung có sẵn được cắt ra từ cùng một tấm ảnh hai bạn ngồi cạnh nhau. Chủ thiệp giữ cả hai thì hai chiếc nhẫn
     * cùng nhìn vào tấm ảnh gốc ấy, và js/rings.js diễn cảnh tấm ảnh lớn thu lại thành hai nhẫn.
     * Tên ảnh ở đây không ghi đuôi, vì lúc đăng web package-pages.cjs gắn số phiên bản vào sau mọi đuôi ảnh.
     */
    const PAIR = { bride: 'chan-dung-my', groom: 'chan-dung-quan', src: './assets/photos/thiep-cuoi/chan-dung-doi.webp' }
    const pair = ['bride', 'groom'].every(role => {
      const photo = couple[role + 'Photo']
      return photo && !photo.zoom && text(photo.src).split('/').pop().split('.')[0] === PAIR[role]
    })
    host.classList.toggle('is-pair', pair)
    for (const [role, label] of [['bride', 'Cô dâu'], ['groom', 'Chú rể']]) {
      const card = el('article', 'portrait')
      card.dataset.portrait = role
      const frame = el('div', 'portrait-photo')
      const ring = el('div', 'portrait-frame')
      ring.append(frame, el('i', 'portrait-ring'))
      const img = el('img')
      img.loading = 'lazy'
      img.decoding = 'sync'
      img.width = pair ? 2300 : 900
      img.height = pair ? 1591 : 1200
      const photo = pair ? { src: PAIR.src } : couple[role + 'Photo'] || {}
      if (photo.zoom) img.style.scale = photo.zoom
      if (photo.zoomOrigin) img.style.transformOrigin = photo.zoomOrigin
      if (setImage(img, photo.src, label + ' ' + text(couple[role]), photo.objectPosition, photo.small)) frame.append(img)
      // Tên dài xuống dòng thì tên gọi luôn đi liền nhau: Nguyễn Châu / Trà My.
      const name = text(couple[role]).replace(/\s+/g, ' ').replace(/ (\S+)$/, '\u00a0$1')
      card.append(ring, el('p', 'portrait-role', label), el('h3', 'portrait-name', name))
      if (text(couple[role + 'Bio'])) card.append(el('p', 'portrait-bio', text(couple[role + 'Bio'])))
      host.append(card)
    }
  })()

  // ---------- Album: bốn chương Love story ----------
  const cloudImages = new Map()
  /* Đường dẫn dùng được của một ảnh: tệp có sẵn trong thiệp, ảnh vừa lấy về, hoặc ảnh tải từ Cloud khi cần tới. */
  function albumImage(item, thumbnail) {
    if (!item.cloudId) {
      const src = asset(thumbnail ? item.thumb : item.src)
      return src ? Promise.resolve(src) : Promise.reject(new Error('Ảnh không hợp lệ'))
    }
    if (!cloudImages.has(item.cloudId)) {
      const source = preview ? preview.media(item.cloudId) : window.InvitationAPI.media(item.cloudId)
      cloudImages.set(item.cloudId, source.catch(error => {
        cloudImages.delete(item.cloudId)
        throw error
      }))
    }
    return cloudImages.get(item.cloudId)
  }
  /* Album do chủ thiệp tự chọn trong trình soạn. Trả về null khi thiệp dùng bộ ảnh có sẵn. */
  function chosenPhotos(data) {
    if (data?.sample !== false || !data.albumSettings?.publish || model.siteHidden(data).includes('album') ||
        !Array.isArray(data.album) || !model.validAlbumSettings(data)) return null
    const chosen = data.album.flatMap((id, index) => {
      const photo = model.sitePhoto(id)
      const cloudId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(?:jpg|png|webp)$/.test(id) ? id : null
      if (!photo && !cloudId) return []
      const note = model.albumFrame(data, index).caption.trim()
      return [{ ...photo, cloudId, note: note === photo?.caption ? '' : note, caption: note || photo?.caption || 'Ảnh cưới ' + (index + 1) }]
    })
    return chosen.length ? chosen : null
  }
  /* Phim lễ đính hôn, hoặc liên kết phim do chủ thiệp đặt. null khi chủ thiệp tắt phim. */
  function officialFilm() {
    if (custom && !publication.website.find(part => part.id === 'film').visible) return null
    const film = bundled.story.flatMap(chapter => chapter.items).find(item => item.sound)
    if (!film) return null
    const caption = text(D.film?.title) || film.caption
    try {
      const url = new URL(D.film?.external)
      if (url.protocol === 'https:' && !url.username && !url.password) {
        const { src, thumb, ratio } = film
        return { src, thumb, ratio, caption, link: url.href }
      }
    } catch { /* Không đặt liên kết thì dùng phim có sẵn. */ }
    return { ...film, caption }
  }
  function loveStory() {
    const chosen = chosenPhotos(publication), film = officialFilm()
    const has = (chapter, item) => chapter.items.some(photo => photo.src === item.src)
    const list = (D.story ?? []).map(entry => ({
      ...entry, items: (entry.items ?? []).flatMap(item => item.sound ? film ?? [] : [item])
    }))
    if (chosen) {
      for (const chapter of list) {
        // Chương có ảnh được chọn thì chỉ hiện những ảnh đó, đúng thứ tự chủ thiệp xếp; phim của chương giữ nguyên.
        const mine = chosen.filter(item => item.src && has(chapter, item))
        if (mine.length) Object.assign(chapter, { layout: '', picked: true, items: [...chapter.items.filter(item => item.video || item.link), ...mine] })
      }
      // Ảnh tải lên không thuộc chương nào có sẵn, nên nằm ở chương cuối.
      const own = chosen.filter(item => item.cloudId), last = list.at(-1)
      if (own.length && last) Object.assign(last, { layout: '', items: last.picked ? [...last.items, ...own] : own })
    }
    if (film && list.length && !list.some(chapter => chapter.items.includes(film))) list.at(-1).items.push(film)
    return list.flatMap((chapter, index) => {
      const image = asset(chapter.image)
      const photo = chapter.items.find(item => image ? item.src === image : !item.video && !item.link)
      const cover = photo ?? (image ? { src: image, thumb: image, caption: text(chapter.title), ratio: 3 / 4 } : null)
      if (!cover) return []
      return [{
        title: text(chapter.title), text: text(chapter.text), cover, layout: chapter.layout, core: chapter.core,
        tone: chapter.tone ?? ['sky', 'letter', 'blush', 'pearl'][index % 4], position: chapter.objectPosition || '50% 40%',
        // Ảnh bìa đứng đầu bộ, nên lưới bên dưới không lặp lại nó.
        items: [cover, ...chapter.items.filter(item => item !== cover)]
      }]
    })
  }
  ;(function renderAlbum() {
    const chapters = loveStory()
    if (!chapters.length) {
      $('#album').hidden = true
      return
    }
    window.LoveStory.mount({
      host: $('#chapters'), chapters, source: albumImage, soften: Motion.soften, petals: Petals, music: () => window.WeddingMusic,
      cover: { wash: Scenes.wash, drape: Scenes.drape, undrape: Scenes.undrape },
      // Mục Album đang tắt thì khách chỉ thấy bốn ảnh bìa, không mở được bộ ảnh.
      openable: !custom || !model.siteHidden(publication).includes('album')
    })
  })()

  // ---------- Lịch tháng ----------
  const eventDate = (() => {
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(text(get('event.dateISO')))
    return match ? { year: +match[1], month: +match[2], day: +match[3], hour: match[4], minute: match[5] } : null
  })()
  const eventStart = Date.parse(text(get('event.dateISO')))

  ;(function renderCalendar() {
    const host = $('#calendar')
    if (!eventDate) {
      host.hidden = true
      return
    }
    const { year, month, day } = eventDate
    $('#bigDate').append(...[day, month, year].map(figure => el('span', null, String(figure).padStart(2, '0'))))
    host.append(el('h3', 'calendar-head', 'Tháng ' + month + ', ' + year))
    const table = el('table')
    table.setAttribute('aria-label', 'Lịch tháng ' + month + ' năm ' + year)
    const headRow = el('tr')
    for (const name of ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']) {
      const th = el('th', null, name)
      th.scope = 'col'
      headRow.append(th)
    }
    const thead = el('thead')
    thead.append(headRow)
    const tbody = el('tbody')
    const offset = (new Date(year, month - 1, 1).getDay() + 6) % 7
    const last = new Date(year, month, 0).getDate()
    for (let start = 1 - offset; start <= last; start += 7) {
      const row = el('tr')
      for (let d = start; d < start + 7; d++) {
        const td = el('td')
        if (d === day) {
          td.className = 'is-day'
          const mark = el('span', 'heart-day')
          mark.append(svgIcon(['M12 21.2 10.6 20C5.4 15.4 2 12.4 2 8.6 2 5.5 4.4 3.2 7.4 3.2c1.7 0 3.4.8 4.6 2.1 1.2-1.3 2.9-2.1 4.6-2.1 3 0 5.4 2.3 5.4 5.4 0 3.8-3.4 6.8-8.6 11.4L12 21.2Z']), el('span', null, String(d)))
          td.append(mark)
          td.setAttribute('aria-label', 'Ngày cưới ' + d)
        } else if (d > 0 && d <= last) {
          td.textContent = String(d)
        }
        row.append(td)
      }
      tbody.append(row)
    }
    table.append(thead, tbody)
    const wrap = el('div', 'calendar')
    wrap.append(table)
    host.append(wrap)
    if (text(get('event.lunarDate'))) host.append(el('p', 'calendar-lunar', 'Âm lịch: ' + text(get('event.lunarDate'))))
  })()

  // ---------- Đếm ngược ----------
  ;(function renderCountdown() {
    const host = $('#countdown')
    if (!Number.isFinite(eventStart)) {
      host.closest('.countdown-wrap').hidden = true
      return
    }
    const units = ['Ngày', 'Giờ', 'Phút', 'Giây']
    const values = units.map(unit => {
      const card = el('div', 'count-card')
      const flip = el('div', 'count-flip')
      const value = el('span', 'count-value', '--')
      flip.append(value)
      card.append(flip, el('span', 'count-unit', unit))
      host.append(card)
      return value
    })
    /* Số cũ mờ dần và trôi lên, số mới hiện ra từ phía dưới. */
    function melt(value, before) {
      const old = el('span', 'count-value', before)
      old.setAttribute('aria-hidden', 'true')
      value.after(old)
      value.animate([{ opacity: 0, transform: 'translateY(16%)' }, { opacity: 1, transform: 'none' }], { duration: 640, delay: 90, easing: 'cubic-bezier(.22,.7,.2,1)', fill: 'backwards' })
      old.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-16%)' }], { duration: 420, easing: 'ease-in-out', fill: 'both' })
        .finished.catch(() => {}).then(() => old.remove())
    }
    let inView = false
    let timer = 0
    function tick(animate = true) {
      const remaining = Math.max(0, Math.ceil((eventStart - Date.now()) / 1000))
      if (remaining <= 0) {
        window.clearInterval(timer)
        observer.disconnect()
        document.removeEventListener('visibilitychange', syncClock)
        host.hidden = true
        $('#countdownDone').hidden = false
        return
      }
      const parts = [Math.floor(remaining / 86400), Math.floor(remaining / 3600) % 24, Math.floor(remaining / 60) % 60, remaining % 60]
      parts.forEach((part, i) => {
        const next = String(part).padStart(2, '0')
        const node = values[i]
        const before = node.textContent
        if (before === next) return
        node.textContent = next
        if (animate && !reducedMotion.matches && !quiet.matches) melt(node, before)
      })
      host.setAttribute('aria-label', 'Còn ' + parts[0] + ' ngày ' + parts[1] + ' giờ ' + parts[2] + ' phút')
    }
    function syncClock() {
      window.clearInterval(timer)
      if (!inView || document.hidden) return
      tick(false)
      if (!host.hidden) timer = window.setInterval(tick, 1000)
    }
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      syncClock()
    })
    observer.observe(host)
    document.addEventListener('visibilitychange', syncClock)
    tick(false)
  })()

  // ---------- Lịch trình ----------
  ;(function renderSchedule() {
    const host = $('#schedule')
    const timeline = Array.isArray(get('event.timeline')) ? get('event.timeline') : []
    // Hình nét mảnh màu vàng sâm panh: cổng vòm đón khách, hai ly rượu, đôi nhẫn.
    const LINES = {
      welcome: ['M10 41V22a14 14 0 0 1 28 0v19', 'M15 41V23a9 9 0 0 1 18 0v18', 'M6 41h36', 'M24 14v27', 'M21.4 29v2.6M26.6 29v2.6', 'M24 3.4 25.6 5 24 6.6 22.4 5Z'],
      toast: ['M12.6 9.6 21 7.3l1.5 11.2a5.3 5.3 0 0 1-10 2.7Z', 'M18.9 24.4 22 36.6M17.4 38.2l9.4-2.5', 'M12.7 15.6l9.2-2.5', 'M35.4 12.6 27 10.3', 'M35.4 12.6l.1 11.6a5.3 5.3 0 0 1-10 0', 'M24.8 18.4 27 10.3M35.5 18.6l-9.2-2.5', 'M29 27.6 25.9 39.8M21.2 38.8l9.4 2.5', 'M24 2.6v3M18.6 4l1 2M29.4 4l-1 2'],
      rings: ['M17.6 17.4a11.6 11.6 0 1 0 6.9 11.1', 'M17.6 19.9a9.2 9.2 0 1 0 4.5 8', 'M23.6 24.4a11.6 11.6 0 1 1 .8 10.6', 'M26 26a9.2 9.2 0 1 1 .1 7.2', 'M17.6 17.4c4 .3 6.6 3 6.9 7', 'M31.2 17.2 27.6 12l2-3h5.6l2 3-3.6 5.2', 'M27.6 12h9.6M30.8 12l1.6 5.1L34 12'],
    }
    // Tên mốc do chủ thiệp đặt nên hình được chọn theo chữ; một mốc không khớp thì cả hàng không dùng hình.
    const drawings = [['welcome', /đón khách|check/i], ['toast', /khai tiệc|nâng ly|dùng tiệc/i], ['rings', /lễ|tân hôn|nhẫn/i]]
    const art = timeline.map(item => drawings.find(([, words]) => words.test(text(item.title)))?.[0])
    const drawn = art.length > 0 && art.every(Boolean)
    host.classList.toggle('is-drawn', drawn)
    for (const [i, item] of timeline.entries()) {
      const li = el('li', 'schedule-item')
      if (drawn) {
        const drawing = svgIcon(LINES[art[i]], 'schedule-art')
        drawing.setAttribute('viewBox', '0 0 48 48')
        li.append(drawing)
      }
      const time = el('time', 'schedule-time', text(item.time))
      if (eventDate && /^\d{2}:\d{2}$/.test(text(item.time))) {
        time.dateTime = text(get('event.dateISO')).slice(0, 10) + 'T' + text(item.time)
      }
      li.append(time, el('p', 'schedule-title', text(item.title)))
      if (text(item.desc)) li.append(el('p', 'schedule-desc', text(item.desc)))
      host.append(li)
    }
    if (!timeline.length) host.hidden = true
  })()

  // ---------- Dress code ----------
  ;(function renderDressCode() {
    const host = $('#swatches')
    const colors = (get('dressCode.colors') || []).filter(c => /^#[0-9a-f]{6}$/i.test(text(c.hex)))
    if (!colors.length) {
      $('#dressCode').hidden = true
      return
    }
    for (const color of colors) {
      const li = el('li', 'swatch')
      li.tabIndex = 0
      li.title = text(color.name) + ' · ' + text(color.hex).toUpperCase()
      // Lớp ngoài giữ đường viền và bóng, lớp trong là miếng vải: bóng đặt ngay trên miếng vải thì bị chính mặt nạ răng cưa cắt mất.
      const dot = el('span', 'swatch-dot')
      const cloth = el('i')
      cloth.style.backgroundColor = text(color.hex)
      dot.append(cloth)
      li.append(dot, el('span', 'swatch-name', text(color.name)))
      host.append(li)
    }
  })()

  // ---------- Địa điểm ----------
  const GOOGLE_HOSTS = ['www.google.com', 'google.com', 'maps.google.com', 'www.google.com.vn', 'maps.app.goo.gl', 'goo.gl']
  ;(function renderVenue() {
    const venue = D.venue || {}
    const image = $('#venueImage')
    if (custom) {
      if (publication.venuePhoto) $('.venue-credit').hidden = true
    }
    if (!setImage(image, venue.image && venue.image.src, 'Không gian tiệc tại ' + text(venue.hall), venue.image && venue.image.objectPosition, venue.image && venue.image.small)) {
      $('.venue-photo').hidden = $('.venue-credit').hidden = true
    }
    const firstTime = (custom ? '' : text(get('event.timeline.0.time'))) ||
      (eventDate ? String(eventDate.hour).padStart(2,'0') + ':' + String(eventDate.minute).padStart(2,'0') : '')
    $('#venueTime').textContent = $('#heroTime').textContent = firstTime
    // Tên sảnh viết hoa toàn bộ và cụm "Trung tâm hội nghị & tiệc cưới" đọc rất nặng, nên thiệp ghi theo tên thường gọi.
    const hall = text(venue.hall)
    if (hall && hall === hall.toLocaleUpperCase('vi')) {
      const calm = hall.toLocaleLowerCase('vi').replace(/(^|\s)(\S)/g, (_, gap, letter) => gap + letter.toLocaleUpperCase('vi'))
      for (const node of $$('[data-bind="venue.hall"]')) node.textContent = calm
    }
    const place = text(venue.name).replace(/^Trung tâm hội nghị & tiệc cưới\s+/i, '')
    $('.venue-name').textContent = [text(venue.floor), place].filter(Boolean).join(', ')
    $('#heroPlace').textContent = [$('#venueTitle').textContent, place].filter(Boolean).join(' · ')
    for (const node of $$('.venue-name, .venue-address, #heroPlace')) keepParts(node)
    // Tên bản đồ gồm hai dòng rõ ràng, mỗi dòng không bị ngắt giữa chừng.
    const spot = [$('#venueTitle').textContent, text(venue.floor)].filter(Boolean).join(' · ')
    $('#mapTitle').replaceChildren(...[place, spot].filter(Boolean).flatMap((line, i) => [i ? ' ' : '', el('span', i ? 'map-spot' : 'map-place', line)]))
    const directions = $('#directionsLink')
    directions.href = httpsUrl(venue.mapsUrl, GOOGLE_HOSTS) ||
      'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(text(venue.mapsQuery) || text(venue.address))

    $('#mapFallback').href = directions.href
    const mapHost = $('#venueMap')
    const mapStatus = $('#mapStatus')
    const mapFrameHost = $('#mapFrameHost')
    const mapControl = $('#mapLoader')
    const embed = httpsUrl(venue.embedUrl, ['www.google.com', 'maps.google.com'])
    const embedSrc = embed && (/\/maps\/embed\?pb=/.test(embed) || /[?&]output=embed\b/.test(embed)) ? embed
      : 'https://www.google.com/maps?q=' + encodeURIComponent(text(venue.mapsQuery) || text(venue.address)) + '&z=16&hl=vi&output=embed'
    let loadTimer
    // Chỉ khung bản đồ có nút đóng. Đang mở mà bấm "Xem bản đồ" lần nữa thì trang đưa khách tới khung đó.
    function openMap() {
      mapHost.hidden = false
      mapControl.setAttribute('aria-expanded', 'true')
      $('#mapTitle').focus({ preventScroll: true })
      mapHost.scrollIntoView({ block: 'start', behavior: Scenes.compact.matches || reducedMotion.matches ? 'instant' : 'smooth' })
      if (mapFrameHost.firstElementChild) return
      mapStatus.textContent = 'Đang tải bản đồ…'
      keepCompounds(mapStatus)
      mapStatus.hidden = false
      const frame = el('iframe')
      frame.title = 'Bản đồ '+$('#mapTitle').textContent
      frame.referrerPolicy = 'strict-origin-when-cross-origin'
      frame.allowFullscreen = true
      frame.addEventListener('load', () => {
        if (frame.parentNode !== mapFrameHost) return
        window.clearTimeout(loadTimer)
        mapStatus.hidden = true
      }, { once: true })
      frame.src = embedSrc
      mapFrameHost.append(frame)
      loadTimer = window.setTimeout(() => {
        mapStatus.textContent = 'Bản đồ tải hơi lâu. Bạn mở thẳng trong Google Maps nhé.'
        keepCompounds(mapStatus)
      }, 8000)
    }
    function closeMap() {
      window.clearTimeout(loadTimer)
      mapFrameHost.replaceChildren()
      mapHost.hidden = true
      mapControl.setAttribute('aria-expanded', 'false')
      mapControl.focus({ preventScroll: true })
      mapControl.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
    mapControl.addEventListener('click', openMap)
    $('#mapClose').addEventListener('click', closeMap)
  })()

  // ---------- Toast ----------
  let toastTimer = 0
  function toast(message) {
    const node = $('#toast')
    node.textContent = message
    keepCompounds(node)
    node.classList.add('is-shown')
    window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => node.classList.remove('is-shown'), 2800)
  }

  // ---------- Gửi dữ liệu về Supabase (ưu tiên) hoặc Google Apps Script ----------
  const ENDPOINT = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/
  const endpoint = key => (ENDPOINT.test(text(get('integrations.' + key))) ? text(get('integrations.' + key)) : '')

  async function postJson(url, payload) {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 15000)
    try {
      // text/plain tránh preflight CORS với Apps Script.
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
        credentials: 'omit',
        redirect: 'follow',
        referrerPolicy: 'no-referrer',
        signal: controller.signal
      })
      if (!response.ok) throw Error('HTTP ' + response.status)
      const result = await response.json().catch(() => ({ ok: true }))
      if (result && result.ok === false) throw Error(result.error || 'Rejected')
      return result
    } finally {
      window.clearTimeout(timer)
    }
  }

  // ---------- RSVP ----------
  ;(function setupRsvp() {
    const form = $('#rsvpForm')
    const done = $('#rsvpDone')
    const error = $('#rsvpError')
    const nameInput = $('#rsvpName')
    const guestsField = $('#guestCountField')
    const guests = form.elements.guests
    const send = $('button[type="submit"]', form)
    const edit = $('#rsvpEdit')
    const url = endpoint('rsvpEndpoint')
    // Keep the most recent confirmation and any unfinished send for this link.
    const receiptKey = STORE_RSVP + ':receipt:' + window.weddingConfig?.url + ':' + guestName
    let receipt = useCloud ? storage.read(receiptKey, null) : null
    // Biểu mẫu không còn ô lời nhắn; khách đã ghi từ trước thì giữ lại khi sửa phản hồi.
    let earlierNote = ''
    if (guestName) {
      nameInput.value = guestName
      $('#rsvpPersonalized').hidden = false
      nameInput.setAttribute('aria-describedby', 'rsvpPersonalized')
    }

    // Khách báo không đến được thì không hỏi số người nữa.
    function syncAttending() {
      guestsField.hidden = guests.disabled = form.elements.attending.value === 'no'
    }
    const steps = $$('[data-step]', guestsField)
    function syncSteps() {
      const count = Number(guests.value) || 0
      for (const step of steps) step.setAttribute('aria-disabled', String(step.dataset.step > 0 ? count >= 5 : count <= 1))
    }
    for (const step of steps) step.addEventListener('click', () => {
      if (step.getAttribute('aria-disabled') === 'true') return
      const count = Math.min(5, Math.max(1, (Number(guests.value) || 0) + Number(step.dataset.step)))
      if (String(count) === guests.value) return
      guests.value = count
      guests.dispatchEvent(new Event('input', { bubbles: true }))
    })
    form.addEventListener('change', event => {
      if (event.target.name === 'attending') syncAttending()
    })
    function complain(message) {
      error.textContent = message
      keepCompounds(error)
      error.hidden = false
    }
    function label(words) {
      send.textContent = words
      keepCompounds(send)
    }

    function showDone(record, fresh) {
      const yes = record.attending === 'yes'
      $('#rsvpDoneTitle').textContent = yes ? 'Hẹn gặp bạn ở tiệc cưới!' : 'Cảm ơn bạn đã phản hồi'
      $('#rsvpDoneText').textContent = yes
        ? record.name + ' · ' + record.guests + ' người · khách ' + record.side
        : 'Tiếc quá, hẹn gặp bạn dịp khác nhé!'
      edit.hidden = false
      form.hidden = true
      done.hidden = false
      keepCompounds(done)
      if (fresh) {
        present(done)
        Scenes.mailReply($('#rsvpCard'), yes)
        // Chuông ngân đúng lúc dấu sáp đóng lên thư.
        window.WeddingMusic?.cue('chime', reducedMotion.matches ? 0 : 1800)
      }
    }

    /* Lời cảm ơn thấp hơn biểu mẫu nhiều, nên kéo khung về đầu nếu nó đã trôi khỏi tầm mắt. */
    function present(panel) {
      const card = $('#rsvpCard')
      const top = card.getBoundingClientRect().top
      panel.focus({ preventScroll: true })
      if (top < 0 || top > window.innerHeight * .6) {
        card.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'instant' : 'smooth' })
      }
    }

    function fillForm(record) {
      nameInput.value = record.name
      form.elements.attending.value = record.attending === 'no' ? 'no' : 'yes'
      guests.value = Number(record.guests) ? Math.min(5, Math.max(1, Number(record.guests))) : ''
      form.elements.side.value = record.side === 'Nhà Gái' ? 'Nhà Gái' : 'Nhà Trai'
      earlierNote = typeof record.note === 'string' ? record.note : ''
      syncAttending()
      syncSteps()
    }

    const legacy = storage.read(STORE_RSVP, null)
    const saved = receipt?.record || (legacy && (legacy.invitedAs || '') === guestName ? legacy : null)
    if (saved && typeof saved.name === 'string') {
      fillForm(saved)
      showDone(saved, false)
    }
    if (receipt?.pending) {
      // Lần trước gửi mà chưa nhận được hồi âm: điền lại đúng như cũ, khách chỉ cần bấm gửi lại.
      fillForm(receipt.pending)
      done.hidden = true
      form.hidden = false
      complain('Chưa nhận được xác nhận từ hệ thống. Bạn thử gửi lại nhé.')
      label('Gửi lại')
    }
    syncAttending()
    syncSteps()

    edit.addEventListener('click', () => {
      done.hidden = true
      form.hidden = false
      nameInput.focus()
    })

    form.addEventListener('input', event => {
      event.target.closest('[aria-invalid]')?.removeAttribute('aria-invalid')
      error.hidden = true
      if (event.target === guests) syncSteps()
      if (!send.disabled) label('Gửi xác nhận')
    })
    form.addEventListener('submit', event => {
      event.preventDefault()
      if (send.disabled) return
      for (const field of form.querySelectorAll('[aria-invalid]')) field.removeAttribute('aria-invalid')
      error.hidden = true
      const name = nameInput.value.replace(/\s+/g, ' ').trim().slice(0, 80)
      const { attending, side } = form.elements
      const missing = [
        [nameInput, !name, 'Bạn điền tên giúp chúng mình nhé.'],
        [$('#attendingField'), !['yes', 'no'].includes(attending.value), 'Bạn chọn có tham dự hay không nhé.'],
        [guestsField, attending.value === 'yes' && !/^[1-5]$/.test(guests.value), 'Bạn điền số người tham dự, từ 1 đến 5 nhé.'],
        [$('#sideField'), !['Nhà Trai', 'Nhà Gái'].includes(side.value), 'Bạn chọn khách Nhà Trai hay Nhà Gái nhé.']
      ].find(([, invalid]) => invalid)
      if (missing) {
        const [field, , message] = missing
        field.setAttribute('aria-invalid', 'true')
        complain(message)
        ;($('input', field) ?? field).focus()
        return
      }
      if (preview) return toast('Bản xem trước không gửi xác nhận.')
      submit({
        type: 'rsvp',
        name,
        attending: attending.value,
        guests: attending.value === 'yes' ? Number(guests.value) : 0,
        side: side.value,
        note: earlierNote,
        invitedAs: guestName,
        submittedAt: new Date().toISOString()
      })
    })

    function retrying(record) {
      return receipt?.pending && receipt.revision === 0 &&
        ['name', 'attending', 'guests', 'side', 'note', 'invitedAs'].every(key => receipt.pending[key] === record[key])
    }

    function saveReceipt(next) {
      // If storage is blocked, retries still work within the current tab.
      receipt = next
      storage.write(receiptKey, next)
    }

    function startSubmission(record) {
      saveReceipt({
        responseId: crypto.randomUUID(), editSecret: crypto.randomUUID(), revision: 0,
        record: receipt?.record || null, pending: record
      })
    }

    async function sendCloud(record) {
      // A deliberate resubmission gets its own row. Only retry an unfinished
      // insert with the same ID. Old pending edits must never overwrite a row.
      if (!retrying(record)) startSubmission(record)
      const submission = {
        guest_name: record.name,
        attending: record.attending === 'yes',
        guest_count: record.guests,
        side: record.side === 'Nhà Gái' ? 'bride' : 'groom',
        note: record.note,
        invited_as: record.invitedAs
      }
      let result
      try {
        result = await window.InvitationAPI.submitRsvp(submission, receipt)
      } catch (err) {
        if (err?.code === 'PT404') {
          // The first insert succeeded but its reply was lost, then the
          // organizer removed it. Leave the deleted ID retired.
          startSubmission(record)
          result = await window.InvitationAPI.submitRsvp(submission, receipt)
        } else if (['22023', '22P02', '23502', '23514'].includes(err?.code)) {
          saveReceipt({ record: receipt.record, pending: null })
          throw Error('Thông tin chưa hợp lệ. Bạn kiểm tra lại giúp nhé.')
        } else throw err
      }
      const current = result.record
      const confirmed = {
        name: current.guest_name,
        attending: current.attending ? 'yes' : 'no',
        guests: current.guest_count,
        side: current.side === 'bride' ? 'Nhà Gái' : 'Nhà Trai',
        note: current.note,
        invitedAs: current.invited_as
      }
      saveReceipt({ record: confirmed, pending: null })
      fillForm(confirmed)
      showDone(confirmed, !result.conflict)
      if (result.conflict) edit.focus()
      toast(result.conflict
        ? 'Phản hồi này vừa được sửa ở nơi khác. Bạn xem lại giúp nhé.'
        : 'Đã gửi xác nhận!')
    }

    async function submit(record) {
      send.disabled = true
      label('Đang gửi…')
      try {
        if (useCloud) {
          if (navigator.locks) await navigator.locks.request(receiptKey, () => sendCloud(record))
          else await sendCloud(record)
        } else {
          if (url) await postJson(url, record)
          storage.write(STORE_RSVP, record)
          fillForm(record)
          showDone(record, true)
          toast(url ? 'Đã gửi xác nhận!' : 'Đã lưu xác nhận')
        }
      } catch (err) {
        complain(err?.message || 'Chưa gửi được. Bạn kiểm tra mạng rồi thử lại nhé.')
      } finally {
        send.disabled = false
        label(receipt?.pending ? 'Gửi lại' : 'Gửi xác nhận')
      }
    }
  })()

  // ---------- Sổ lời chúc ----------
  ;(function setupWishes() {
    const list = $('#wishes')
    const form = $('#wishForm')
    const error = $('#wishError')
    const status = $('#wishStatus')
    const spread = $('#wishSpread')
    const sampleNotice = $('#wishSample')
    const empty = $('#wishEmpty')
    const pagination = $('#wishPagination')
    const pageStatus = $('#wishPageStatus')
    const previous = $('#wishPrev')
    const next = $('#wishNext')
    const leaf = $('#wishLeaf')
    const left = $('#wishLeft')
    const right = $('#wishRight')
    const singlePage = window.matchMedia('(max-width: 620px)')
    const url = useCloud ? '' : endpoint('wishesEndpoint')
    const turnInterval = () => singlePage.matches ? 4200 : 5800
    const turnDuration = () => singlePage.matches ? 960 : 1700
    let pageIndex = 0
    let items = []
    // Tờ giấy đang lật (js/page-turn.js).
    let turning = null, queuedTurn = 0
    let autoplayTimer = 0
    let refreshTimer = 0
    let refreshing = false
    let inView = false
    let swipe = null
    let remote = []
    let sourceState = useCloud || url ? 'loading' : 'ready'
    const emptyText = custom && model.websiteFieldsFor(publication, 'wishes').empty || empty.textContent
    const message = form.elements.message
    message.addEventListener('input', () => { status.hidden = true })

    const clean = (value, max) => (typeof value === 'string' ? value.replace(/[ \t]+/g, ' ').trim().slice(0, max) : '')

    // Tên ghi ở phần xác nhận tự điền sang đây. Khách đã tự sửa ô này thì giữ nguyên ý khách, xóa trống thì lại điền theo.
    const rsvpName = $('#rsvpName')
    const wishName = form.elements.name
    let borrowed = guestName
    function borrowName() {
      if (wishName.value && wishName.value !== borrowed) return
      wishName.value = borrowed = clean(rsvpName.value, 60)
    }
    rsvpName.addEventListener('input', borrowName)
    borrowName()

    const wishKey = w => clean(w && w.name, 60) + '\n' + clean(w && w.message, 500)
    function card(wish, fresh) {
      const li = el('li', 'wish' + (fresh ? ' is-new' : ''))
      const head = el('div', 'wish-head')
      head.append(el('p', 'wish-name', clean(wish.name, 60)))
      if (wish.pending === true) head.append(el('span', 'wish-badge', 'Chờ duyệt'))
      li.append(el('blockquote', 'wish-message', clean(wish.message, 500)))
      li.append(head)
      keepCompounds(li)
      return li
    }
    const samples = (get('wishes.samples') || []).filter(w => clean(w.name, 60) && clean(w.message, 500))
    const showSamplesWhenEmpty = D.showDemoBadge === true && get('wishes.showSamplesWhenEmpty') !== false
    let own = storage.read(STORE_WISHES, [])
    if (!Array.isArray(own)) own = []
    // Mỗi trang giấy có tối đa hai lời chúc. Lời dài thì được một trang riêng.
    let sheets = []
    let reading
    const perSpread = () => singlePage.matches ? 1 : 2
    const spreadCount = () => Math.ceil(sheets.length / perSpread())
    function paginate() {
      sheets = []
      if (!items.length || !left.clientWidth) return
      // Các cặp cùng nằm trong ô giấy trái. Dựng xong mới đo để trình duyệt chỉ dàn trang một lượt.
      const probes = items.slice(1).map((wish, i) => {
        const probe = sheet([items[i], wish], 'left')
        probe.style.cssText = 'position:absolute;grid-area:1/1/2/2;inset:0;visibility:hidden'
        probe.setAttribute('aria-hidden', 'true')
        return probe
      })
      list.append(...probes)
      for (let i = 0; i < items.length;) {
        const probe = probes[i]
        const size = probe && probe.scrollHeight <= probe.clientHeight ? 2 : 1
        sheets.push(items.slice(i, i + size))
        i += size
      }
      for (const probe of probes) probe.remove()
    }

    // Trang phải cuối cùng còn trống thì thành trang khép sổ, có lời cảm ơn và đường quay lại chỗ viết.
    const END = [null]
    function pagesAt(index) {
      const first = index * perSpread()
      return [sheets[first] ?? [], singlePage.matches ? [] : sheets[first + 1] ?? (items.length ? END : [])]
    }

    function farewell() {
      const li = el('li', 'guestbook-end')
      const back = el('button', 'btn btn-outline', 'Viết lời chúc')
      back.type = 'button'
      li.append(el('p', '', 'Cảm ơn những lời chúc yêu thương của bạn'), back)
      return li
    }

    function paintPage(page, wishes, fresh) {
      page.replaceChildren(...wishes.map(wish => wish ? card(wish, wish === fresh) : farewell()))
      page.scrollTop = 0
    }

    function paintSpread(pages = pagesAt(pageIndex), fresh) {
      paintPage(left, pages[0], fresh)
      paintPage(right, pages[1], fresh)
      right.hidden = singlePage.matches
      // Sổ còn trống thì trang trái là trang đề tên hai bạn, lời nhắn nằm bên trang phải.
      if (!items.length && !singlePage.matches) {
        const plate = el('li', 'guestbook-plate')
        plate.append(el('b', '', D.couple.groomShort + ' & ' + D.couple.brideShort), el('span', '', D.event.displayDate))
        left.replaceChildren(plate)
      }
      left.setAttribute('aria-label', singlePage.matches ? 'Trang lời chúc' : 'Trang bên trái')
    }

    function showSpread(automatic = false, fresh) {
      const spreads = Math.max(1, spreadCount())
      pageIndex = Math.max(0, Math.min(pageIndex, spreads - 1))
      const pages = pagesAt(pageIndex)
      reading = pages[0][0]
      paintSpread(pages, fresh)
      empty.hidden = items.length > 0
      previous.setAttribute('aria-disabled', String(pageIndex === 0))
      next.setAttribute('aria-disabled', String(pageIndex === spreads - 1))
      pageStatus.setAttribute('aria-live', automatic ? 'off' : 'polite')
      pageStatus.textContent = 'Trang ' + (pageIndex + 1) + ' / ' + spreads
      pagination.hidden = spreads < 2
    }

    function scheduleTurn() {
      window.clearTimeout(autoplayTimer)
      const count = spreadCount()
      if (!reducedMotion.matches && inView && !swipe && !document.hidden && count > 1) {
        autoplayTimer = window.setTimeout(() => turnPage(1, true), turnInterval())
      }
    }

    function stopAnimation() {
      queuedTurn = 0
      swipe = null
      turning?.remove()
      turning = null
    }

    /* Một tờ giấy rời mang nội dung của trang, để js/page-turn.js chia thành nhiều dải. */
    function sheet(wishes, side) {
      const page = el('ul', 'guestbook-paper is-' + side)
      paintPage(page, wishes)
      return page
    }

    function turnPage(direction, automatic = false, held = false) {
      // Cuốn sổ còn đang mở bìa (js/effects.js) thì chưa lật.
      if ($('.fx-cover', leaf)) return scheduleTurn()
      const count = spreadCount()
      const index = automatic && count ? (pageIndex + direction) % count : pageIndex + direction
      if (!count || index < 0 || index >= count) {
        scheduleTurn()
        return
      }

      // Giữ tối đa một lần bấm tiếp theo, không cắt ngang tờ đang lật.
      if (turning) {
        if (!automatic && !held && !swipe?.turning) queuedTurn = direction
        return
      }
      const before = pagesAt(pageIndex)
      const after = pagesAt(index)
      pageIndex = index

      if (reducedMotion.matches) {
        showSpread(automatic)
      } else {
        const forward = direction > 0, single = singlePage.matches
        // Tờ giấy có hai mặt: mặt trước là trang phải, mặt sau là trang trái của lượt kế tiếp. Lật lui là đúng tờ ấy đi ngược lại.
        const [near, far] = forward ? [before, after] : [after, before]
        const front = sheet(single ? near[0] : near[1], single ? 'only' : 'right'), back = sheet(single ? [] : far[0], 'left')
        const scrolls = single ? [forward ? left.scrollTop : 0, 0] : [forward ? right.scrollTop : 0, forward ? 0 : left.scrollTop]
        // Trang nằm dưới tờ giấy đã sẵn nội dung mới trước khi tờ giấy nhấc lên.
        if (forward) paintPage(single ? left : right, single ? after[0] : after[1])
        else if (!single) paintPage(left, after[0])
        if (!automatic) window.WeddingMusic?.cue('page')
        turning = window.PageTurn.turn(leaf, { front, back, forward, single, scrolls, width: left.getBoundingClientRect().width, duration: turnDuration() })
        if (held) turning.pause()
        else watchTurn(automatic)
      }
      scheduleTurn()
    }

    // Chỉ tính hạn chờ sau khi thả tay. Xoay máy có thể thay tờ giấy giữa chừng.
    async function watchTurn(automatic) {
      const current = turning
      await reducedMotion.waitForMotions([current.motions[0]])
      if (turning !== current) return
      const nextTurn = queuedTurn
      showSpread(automatic)
      stopAnimation()
      if (nextTurn) turnPage(nextTurn)
      else scheduleTurn()
    }

    /* Ngón tay kéo tới đâu, trang giấy lật tới đó. */
    function followFinger(event) {
      if (swipe?.pointer !== event.pointerId) return
      const dx = event.clientX - swipe.x
      const dy = event.clientY - swipe.y
      if (!swipe.turning) {
        if (reducedMotion.matches || Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2) return
        const direction = dx < 0 ? 1 : -1
        const target = pageIndex + direction
        if (target < 0 || target >= spreadCount()) return
        swipe.turning = direction
        swipe.home = pageIndex
        swipe.origin = event.clientX
        spread.setPointerCapture(event.pointerId)
        turnPage(direction, false, true)
      }
      const reach = singlePage.matches ? spread.clientWidth * .9 : spread.clientWidth * .62
      swipe.progress = Math.max(0, Math.min(.96, (swipe.origin - event.clientX) * swipe.turning / reach))
      turning?.seek(swipe.progress)
    }

    function letGo(finish) {
      const { home, progress } = swipe
      swipe = null
      if (!turning) return
      const forward = finish && progress > .16
      if (!forward) pageIndex = home
      turning.play(forward ? 1.35 : -1.6)
      watchTurn(false)
    }

    previous.addEventListener('click', () => turnPage(-1))
    next.addEventListener('click', () => turnPage(1))
    list.addEventListener('click', event => {
      if (!event.target.closest('.guestbook-end button')) return
      event.stopPropagation()
      const desk = form.closest('.wish-desk')
      Scenes.travel(window.matchMedia('(min-width: 1180px)').matches && desk.closest('.paired') || desk)
      // Trên điện thoại không tự mở bàn phím che mất biểu mẫu.
      if (!Scenes.compact.matches && message.offsetParent) message.focus({ preventScroll: true })
    })
    spread.addEventListener('pointerdown', event => {
      if (turning || $('.fx-cover', leaf) || event.pointerType !== 'touch' || !event.isPrimary || spreadCount() < 2) return
      swipe = { pointer: event.pointerId, x: event.clientX, y: event.clientY }
      scheduleTurn()
    })
    spread.addEventListener('pointerup', event => {
      if (swipe?.pointer !== event.pointerId) return
      const dx = event.clientX - swipe.x
      const dy = event.clientY - swipe.y
      if (swipe.turning) letGo(true)
      else {
        swipe = null
        if (Math.abs(dx) > Math.max(48, Math.abs(dy) * 1.3)) turnPage(dx < 0 ? 1 : -1)
      }
      scheduleTurn()
    })
    spread.addEventListener('pointermove', followFinger)
    spread.addEventListener('pointercancel', event => {
      if (swipe?.pointer !== event.pointerId) return
      if (swipe.turning) letGo(false)
      swipe = null
      scheduleTurn()
    })
    document.addEventListener('visibilitychange', () => {
      scheduleTurn()
      scheduleRefresh()
    })
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= .28
      scheduleTurn()
      scheduleRefresh()
    }, { threshold: .28 }).observe(spread)
    // Đổi cỡ màn hình hay xoay máy thì chia lại trang, vẫn mở đúng trang có lời chúc đang xem.
    let paperSize = ''
    new ResizeObserver(() => {
      const size = left.offsetWidth + 'x' + left.offsetHeight
      if (size === paperSize) return
      paperSize = size
      stopAnimation()
      paginate()
      pageIndex = Math.max(0, Math.floor(sheets.findIndex(page => page.includes(reading)) / perSpread()))
      showSpread()
      scheduleTurn()
    }).observe(left)

    function scheduleRefresh() {
      window.clearTimeout(refreshTimer)
      if ((useCloud || url) && inView && !document.hidden && !refreshing &&
          (!sampleNotice.hidden || sourceState === 'error')) {
        refreshTimer = window.setTimeout(refreshWishes, 20000)
      }
    }

    function render(fresh) {
      const real = [...own, ...remote].filter(w => w && clean(w.name, 60) && clean(w.message, 500))
      const showSamples = !real.length && sourceState === 'ready' && showSamplesWhenEmpty && samples.length > 0
      items = (showSamples ? samples : real).slice(0, 80)
      stopAnimation()
      paginate()
      sampleNotice.hidden = !showSamples
      empty.textContent = sourceState === 'loading'
        ? 'Đang tải…'
        : sourceState === 'error'
          ? 'Chưa tải được lời chúc. Bạn tải lại trang nhé.'
          : emptyText
      keepCompounds(empty)
      showSpread(false, fresh)
      scheduleTurn()
      scheduleRefresh()
    }
    function reconcileApproved(approvedList) {
      const approvedKeys = new Set(approvedList.map(wishKey))
      let changed = false
      const nextOwn = []
      for (const o of own) {
        if (!o) continue
        if (approvedKeys.has(wishKey(o))) {
          changed = true
          // Khi đã có trên Supabase (đã duyệt), bỏ bản tạm để không nhân đôi hoặc giữ nhãn chờ duyệt.
          continue
        }
        nextOwn.push(o)
      }
      if (changed) {
        own = nextOwn
        storage.write(STORE_WISHES, own)
      }
      return approvedList
    }
    async function fetchWishes() {
      if (useCloud) return window.InvitationAPI.listApprovedWishes(60)
      const controller = new AbortController()
      const timer = window.setTimeout(() => controller.abort(), 12000)
      try {
        const response = await fetch(url + '?action=wishes', {
          credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal
        })
        const data = response.ok ? await response.json() : null
        if (!Array.isArray(data?.wishes)) throw Error('Chưa tải được lời chúc.')
        return data.wishes.slice(0, 60)
      } finally {
        window.clearTimeout(timer)
      }
    }

    async function refreshWishes() {
      refreshing = true
      try {
        const items = await fetchWishes()
        if (sourceState === 'ready' && !items.length && !remote.length) return
        remote = reconcileApproved(items)
        sourceState = 'ready'
        render()
      } catch {
        sourceState = 'error'
        render()
      } finally {
        refreshing = false
        scheduleRefresh()
      }
    }

    render()
    if (useCloud || url) refreshWishes()

    // Gửi rồi vẫn sửa được ý: đưa lời chúc cũ trở lại ô viết, khách chỉnh rồi gửi thêm bản mới.
    const again = $('#wishAgain')
    let lastSent = null
    let rewriting = null
    $('#wishRewrite').addEventListener('click', () => {
      rewriting = lastSent
      form.elements.name.value = lastSent.name
      form.elements.message.value = lastSent.message
      again.hidden = true
      status.hidden = true
      form.elements.message.focus()
    })

    form.addEventListener('submit', async event => {
      event.preventDefault()
      if (preview) return toast('Bản xem trước không gửi lời chúc.')
      error.hidden = true
      status.hidden = true
      again.hidden = true
      const name = clean(form.elements.name.value, 60)
      const message = form.elements.message.value.trim().slice(0, 500)
      if (!name || !message) {
        error.textContent = 'Bạn điền tên và lời chúc giúp chúng mình nhé.'
        keepCompounds(error)
        error.hidden = false
        ;(message ? form.elements.name : form.elements.message).focus()
        return
      }
      const wish = { type: 'wish', name, message, submittedAt: new Date().toISOString() }
      const submit = $('button[type=submit]', form)
      submit.disabled = true
      submit.textContent = 'Đang gửi…'
      try {
        let pending = false
        if (useCloud) {
          await window.InvitationAPI.submitWish({ sender_name: name, message })
          pending = true
        } else if (url) {
          const result = await postJson(url, wish)
          pending = !(result && result.published === true)
        }
        const storedWish = pending ? { ...wish, pending: true } : wish
        // Khách viết lại thì trên máy của khách chỉ còn thấy bản mới.
        const replaced = [wishKey(storedWish), rewriting && wishKey(rewriting)]
        rewriting = null
        lastSent = storedWish
        own = [storedWish, ...own.filter(o => o && !replaced.includes(wishKey(o)))].slice(0, 50)
        storage.write(STORE_WISHES, own)
        pageIndex = 0
        render(storedWish)
        form.elements.message.value = ''
        status.textContent = 'Cảm ơn bạn!' + (pending ? ' Lời chúc sẽ hiện trên thiệp sau khi được duyệt.' : '')
        keepCompounds(status)
        // Cánh hoa và hai sợi sáng rời đi từ nút gửi, nên phải gọi trước khi biểu mẫu thu gọn thành lời cảm ơn.
        Petals.burstFrom(submit, 16, { power: .6, gold: .75 })
        Scenes.mailWish(submit, spread)
        status.hidden = false
        again.hidden = false
        again.focus({ preventScroll: true })
        again.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' })
        window.WeddingMusic?.cue('chime', reducedMotion.matches ? 0 : 1300)
      } catch (err) {
        error.textContent = (err && err.message) || 'Chưa gửi được. Bạn kiểm tra mạng rồi thử lại nhé.'
        keepCompounds(error)
        error.hidden = false
      } finally {
        submit.disabled = false
        submit.textContent = 'Gửi lời chúc'
        keepCompounds(submit)
      }
    })
  })()

  // ---------- Mừng cưới ----------
  ;(function setupGifts() {
    const host = $('#giftCards')
    const couple = D.couple || {}
    const gifts = D.gifts || {}

    async function copy(value) {
      try {
        await navigator.clipboard.writeText(value)
        return true
      } catch {
        const area = el('textarea')
        area.value = value
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.append(area)
        area.select()
        let ok = false
        try { ok = document.execCommand('copy') } catch { ok = false }
        area.remove()
        return ok
      }
    }

    for (const [role, label] of [['groom', 'Chú rể'], ['bride', 'Cô dâu']]) {
      const info = gifts[role] || {}
      const account = text(info.accountNumber).replace(/\s+/g, '')
      const qrSrc = asset(info.qrImage)
      if (!account && !qrSrc) continue
      const card = el('article', 'gift-card')
      const recipient = el('div', 'gift-recipient')
      recipient.append(el('p', 'gift-role', label), el('h3', 'gift-name', text(couple[role])))
      const qrWrap = el('div', 'gift-qr')
      if (qrSrc) {
        const img = el('img')
        img.alt = 'Mã QR chuyển khoản ' + label.toLowerCase()
        img.loading = 'lazy'
        img.decoding = 'async'
        img.src = qrSrc
        qrWrap.append(img)
      }
      const actions = el('div', 'gift-actions')
      if (account) {
        const details = el('dl', 'gift-details')
        details.append(el('dt', null, 'Ngân hàng'), el('dd', null, text(info.bankName) || '—'))
        details.append(el('dt', null, 'Chủ tài khoản'), el('dd', null, text(info.accountName) || text(couple[role])))
        details.append(el('dt', null, 'Số tài khoản'), el('dd', 'account', account))
        recipient.append(details)
        const copyButton = el('button', 'btn btn-primary', 'Sao chép STK')
        copyButton.type = 'button'
        copyButton.addEventListener('click', async () => {
          toast((await copy(account)) ? 'Đã sao chép số tài khoản' : 'Chưa sao chép được, bạn hãy chép tay: ' + account)
        })
        actions.append(copyButton)
      }
      if (qrSrc) {
        const save = el('a', 'btn btn-outline', 'Tải mã QR')
        save.href = qrSrc
        // Ảnh tải từ Cloud có địa chỉ blob không kèm đuôi, nên lấy đuôi theo tên tệp đã lưu.
        const [, type = 'png'] = /\.(png|jpe?g|webp)(?:\?|$)/i.exec(info.qrFile || qrSrc) ?? []
        save.download = 'QR-mung-cuoi-' + (role === 'groom' ? 'chu-re' : 'co-dau') + '.' + type.toLowerCase()
        save.addEventListener('click', () => toast('Đang tải mã QR…'))
        actions.append(save)
      }
      card.append(recipient)
      if (qrSrc) card.append(qrWrap)
      if (actions.children.length) card.append(actions)
      host.append(card)
    }
    // Mã QR và số tài khoản nằm trong phong bì, khách chạm vào thì hai tấm thẻ được rút ra.
    const ready = host.childElementCount > 0
    const cover = $('#giftOpen')
    $('#giftPending').hidden = ready
    $('#giftIntro').hidden = !ready
    host.hidden = true
    cover.hidden = !ready
    $('#giftArt').hidden = ready
    cover.addEventListener('click', () => {
      const open = host.hidden
      host.hidden = !open
      cover.setAttribute('aria-expanded', String(open))
      $('span', cover).textContent = open ? 'Cất lại' : 'Mở phong bì'
      if (!open || reducedMotion.matches) return
      Petals.burstFrom(cover, 14, { power: .6, gold: .75 })
      Array.from(host.children).forEach((card, i) => card.animate([
        { transform: 'translateY(-22%) scale(.92)', opacity: 0 },
        { opacity: 1, offset: .5 },
        { transform: 'none', opacity: 1 }
      ], { duration: 1200, delay: 220 + i * 170, easing: 'cubic-bezier(.22,.7,.2,1)', fill: 'backwards' }))
    })
  })()

  // ---------- Nhạc nền ----------
  const musicButton = $('#musicToggle')
  if (window.WeddingMusic) {
    const cues = get('integrations.musicLight') || []
    let level = 0
    // Độ dày của từng đoạn nhạc: cánh hoa và đom đóm trong khung cảnh cùng sáng lên theo.
    const shine = value => {
      level = value
      Petals.setLight(value)
      window.LandscapeCanvas?.glow(value)
    }
    WeddingMusic.init(text(get('integrations.musicUrl')), seconds => {
      let next = .45
      for (const [time, intensity] of cues) {
        if (time > seconds) break
        next = intensity
      }
      if (level !== next) shine(next)
    }, get('integrations.sounds') || {}, get('integrations.ambience') || {})
    WeddingMusic.onChange(playing => {
      if (!playing) shine(0)
      musicButton.classList.toggle('is-playing', playing)
      musicButton.setAttribute('aria-pressed', String(playing))
      musicButton.setAttribute('aria-label', playing ? 'Tắt nhạc nền' : 'Bật nhạc nền')
    })
    musicButton.addEventListener('click', () => WeddingMusic.toggle())
  }

  // ---------- Mở phong bì ----------
  const main = $('#main')
  const openButtons = [$('#openInvitation'), $('#waxSeal')]
  let opened = false
  let letterLoaded
  const waiting = []

  /*
   * Trong lúc khách ngắm phong bì, trang nội dung được bày sẵn bên dưới lớp phong bì,
   * mỗi khung hình một cảnh. Đến khi mở thư thì gần như không còn việc gì chen vào chuyển động.
   */
  function layOutNext() {
    const scene = waiting.shift()
    if (scene) {
      scene.classList.remove('is-waiting')
      requestAnimationFrame(() => window.setTimeout(layOutNext))
    } else if (!main.hidden) Motion.measure(main)
  }
  function stageContent() {
    if (!main.hidden) return
    main.inert = true
    waiting.push(...Array.from(main.children).slice(1))
    for (const scene of waiting) scene.classList.add('is-waiting')
    main.hidden = false
    if (!reducedMotion.matches) letterLoaded = Motion.loadLetter(screen)
    requestAnimationFrame(() => window.setTimeout(layOutNext))
  }

  function activateContent() {
    screen.inert = true
    screen.hidden = true
    Motion.releaseEnvelope()
    main.inert = false
    if (window.WeddingMusic) {
      musicButton.hidden = false
      if (!reducedMotion.matches) musicButton.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 })
    }
    $('#quickNav').hidden = !$('#quickNav a:not([hidden])')
    $('#toTop').hidden = false
    if (!preview) main.focus({ preventScroll: true })
    window.GateCanvas?.start()
  }

  /* Trả về true khi ảnh bìa nằm ngay đầu trang, tức là có chỗ cho tấm ảnh trong thư bay về. */
  function reveal(arriving = false, hasFlight = false) {
    for (const scene of waiting.splice(0)) scene.classList.remove('is-waiting')
    screen.classList.add('is-leaving')
    splash.hidden = true
    main.hidden = false
    main.inert = arriving
    const hash = window.location.hash
    const target = hash && /^#[\w-]+$/.test(hash) ? $(hash) : null
    const deepLink = Boolean(target && main.contains(target) && !target.closest('[hidden]'))
    const atCover = !deepLink && Array.from(main.children).find(scene => !scene.hidden) === $('#hero')
    document.body.classList.remove('is-sealed')
    document.body.classList.add('is-revealed')
    Motion.measure(main)
    Motion.enter(main, hasFlight && atCover)
    if (!arriving) activateContent()
    if (deepLink) {
      // WebKit chốt vị trí liên kết sau khi bỏ khóa cuộn của phong bì.
      const jump = () => window.scrollTo({ top: Scenes.landing(target), behavior: 'instant' })
      jump()
      requestAnimationFrame(jump)
    } else window.scrollTo(0, preview?.scrollTop ?? 0)
    return atCover
  }

  async function openInvitation() {
    if (opened) return
    opened = true
    if (window.WeddingMusic) {
      WeddingMusic.play()
    }
    if (reducedMotion.matches) {
      reveal()
      return
    }
    stageContent()
    // Trên mạng chậm, tấm thiệp bên trong có thể chưa về kịp: dấu sáp sáng nhịp nhanh báo thư sắp mở.
    screen.classList.add('is-calling')
    try {
      // Nhận yêu cầu mở ngay, rồi nối tiếp khi các lớp của phong bì đã vào vị trí.
      await Promise.all([envelopeShown, Promise.race([letterLoaded, pause(3000)])])
      screen.classList.remove('is-calling')
      window.WeddingMusic?.cue('opening')
      await Motion.playOpening(screen, hasFlight => reveal(true, hasFlight))
    } catch (error) {
      console.error('Không chạy được hiệu ứng mở thiệp', error)
      if (!screen.classList.contains('is-leaving')) {
        reveal()
        return
      }
    }
    activateContent()
  }
  for (const button of openButtons) button.addEventListener('click', openInvitation)
  $('#envelope').addEventListener('click', event => {
    if (!event.target.closest('button')) openInvitation()
  })

  function applyWebsiteFields(data) {
    if (data?.sample !== false || !Array.isArray(data.websiteFields)) return
    const hidden = Array.isArray(data.hidden) ? data.hidden : []
    for (const key of ['greeting', 'thanks']) {
      const value = text(data[key])
      if (!data.websiteFields.includes(key) || hidden.includes(key) || !value) continue
      for (const node of $$('[data-bind="' + key + '"]')) node.textContent = value
    }
    if (hidden.includes('couple')) return
    for (const role of ['groom', 'bride']) {
      const key = role + 'Bio'
      const value = text(data[key])
      if (!data.websiteFields.includes(key) || !value) continue
      const card = $('[data-portrait="' + role + '"]')
      const bio = $('.portrait-bio', card)
      if (bio) bio.textContent = value
      else card.append(el('p', 'portrait-bio', value))
    }
  }

  function separate(content, sectionClass) {
    const wrapper = el('section','section '+sectionClass)
    wrapper.setAttribute('aria-labelledby',content.getAttribute('aria-labelledby'))
    const container = el('div','container')
    container.append(content)
    wrapper.append(container)
    return wrapper
  }

  function applySectionLayout(parts) {
    const order = id => parts.findIndex(part => part.id === id)
    const joined = Math.abs(order('gift') - order('wishes')) === 1 && parts[order('gift')].visible && parts[order('wishes')].visible
    // Love story và Album là một mục, đứng ở chỗ của Album; tắt Album thì đứng ở chỗ của Love story.
    const album = parts[order('album')], story = parts[order('story')], love = album.visible ? album : story
    const blocks = {
      cover:$('#hero'), greeting:$('#loi-moi'), couple:separate($('#chung-minh'),'section-blush'),
      date:$('#ngay-cuoi'), event:$('#lich-trinh'), rsvp:$('#rsvp'),
      gift:joined ? $('#mung-cuoi') : separate($('#mung-cuoi'),'section-blush section-gifts'), wishes:$('#so-loi-chuc'),
      [love.id]:$('#album'), thanks:$('#loi-cam-on')
    }
    const selectors = {
      cover:{eyebrow:'.eyebrow'}, greeting:{eyebrow:'.eyebrow'}, date:{eyebrow:'.eyebrow',countdown:'.countdown-label'},
      event:{agendaTitle:'.event-agenda > .card-title',dressTitle:'#dressCode .card-title'},
      rsvp:{eyebrow:'.eyebrow',intro:'.lead'}, gift:{pending:'#giftPending'}, wishes:{empty:'#wishEmpty'},
      thanks:{eyebrow:'.eyebrow'}
    }
    for (const {id,title,visible,fields} of parts) {
      const block = blocks[id]
      if (!block) continue
      block.dataset.invitationSection = id
      const heading = $('#'+block.getAttribute('aria-labelledby'),block)
      if (title.trim()) {
        heading.textContent = title
        heading.hidden = false
        heading.classList.remove('sr-only')
      }
      else if (id !== 'cover' && id !== 'thanks') heading.hidden = true
      for (const [key,selector] of Object.entries(selectors[id] ?? {})) {
        if (!Object.hasOwn(fields,key)) continue
        const node = $(selector,block)
        node.textContent = fields[key]
      }
      block.hidden ||= !visible
      if (id !== 'gift' || !joined) main.append(block)
    }
    const loveTitle = (story.title.trim() || album.title.trim()), above = (story.fields.eyebrow ?? '').trim()
    $('#albumTitle').textContent = loveTitle
    $('#albumTitle').hidden = !loveTitle
    $('#album .eyebrow').textContent = above
    $('#album .eyebrow').hidden = !above
    for (const [role,label] of [['groom','Nhà trai'],['bride','Nhà gái']]) {
      const family = text(publication[role+'Family'])
      if (family) {
        $('[data-portrait="'+role+'"]').append(el('p','portrait-bio',label+' · '+family))
      }
    }
    const envelopeCopy = model.websiteFieldsFor(publication,'cover')
    for (const [key,selector] of Object.entries({envelopeTitle:'.eyebrow',envelopeLine:'.card-line',envelopeHint:'.envelope-hint'})) {
      if (Object.hasOwn(envelopeCopy,key)) $(selector,$('#envelopeScreen')).textContent = envelopeCopy[key]
    }
    const hidden = model.siteHidden(publication)
    for (const [id,selector] of Object.entries({calendar:'#calendar',countdown:'.countdown-wrap',
      venue:'#dia-diem',timeline:'.event-agenda'})) {
      if (hidden.includes(id)) $(selector).hidden = true
    }
    if (hidden.includes('calendar') && hidden.includes('countdown')) blocks.date.hidden = true
    if (hidden.includes('venue') && hidden.includes('timeline')) blocks.event.hidden = true
    for (const link of $$('a[href^="#"]')) {
      const href = link.getAttribute('href')
      if (href === '#hero') link.hash = '#main'
      else if (/^#[\w-]+$/.test(href) && $(href)?.closest('[hidden]') !== main) link.hidden = true
    }
  }

  if (custom) {
    applySectionLayout(publication.website)
    keepCompounds(screen)
  }
  else {
    applyWebsiteFields(publication)
    $('#loi-moi').after(separate($('#chung-minh'), 'section-blush'))
    $('#mung-cuoi').hidden = $('#quickNav [href="#mung-cuoi"]').hidden = D.gifts?.visible === false
  }

  // Combine adjacent sections without overriding the editor's visibility or ordering.
  const visibleSections = Array.from(main.children).filter(node => !node.hidden)
  const follows = (first, second) => !first.hidden && visibleSections[visibleSections.indexOf(first) + 1] === second
  const greeting = $('#loi-moi')
  if (follows($('#hero'), greeting)) {
    greeting.className = 'hero-invite'
    greeting.replaceChildren($('.eyebrow', greeting), $('#inviteTitle'), $('#guestInvite'), $('.lead', greeting))
    $('.hero-date').before(greeting)
    // Trên điện thoại, ảnh cổng chiếm gần trọn màn hình đầu nên câu mời đứng riêng ngay bên dưới (css: .hero-note).
    const words = $('.lead', greeting).textContent.trim()
    if (gate && words) {
      const note = el('div', 'hero-note')
      note.append(el('p', '', words))
      $('#hero').after(note)
    }
  }

  const book = $('#so-loi-chuc')
  const desk = $('.wish-desk')
  if (follows($('#rsvp'), book)) {
    $('.rsvp-stage').classList.add('paired')
    $('#rsvpCard').prepend($('.rsvp-heading'))
    $('.rsvp-stage').append(desk)
    book.classList.add('after-forms')
  }
  keepCompounds(main)
  if ($('#lich-trinh').hidden) $('#heroTime').hidden = $('#heroPlace').hidden = true
  if ($('#rsvp').hidden) $('.hero-actions [href="#rsvp"]').hidden = true
  if ($('#lich-trinh').hidden) $('.hero-actions [href="#lich-trinh"]').hidden = true
  // Tờ lịch ở mục Ngày cưới đã ghi ngày âm, ảnh bìa không cần nhắc lại.
  if (!$('#ngay-cuoi').hidden && !$('#calendar').hidden) $('.hero-lunar').hidden = true
  Motion.prepare(main)
  for (const button of openButtons) button.disabled = false
  contentReady()
  if (preview?.opened) {
    opened = true
    reveal()
    return
  }
  await envelopeShown
  if (!opened) stageContent()
})()
