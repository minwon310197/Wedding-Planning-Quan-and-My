(function () {
  'use strict'

  const labels = {
    image: { filter: 'Ảnh', group: 'album', upload: 'ảnh', symbol: '▧' },
    music: { filter: 'Nhạc', group: 'danh sách nhạc', upload: 'nhạc', symbol: '♫' },
    video: { filter: 'Video', group: 'danh sách video', upload: 'video', symbol: '▷' }
  }
  const allowed = {
    image: /\.(avif|gif|jpe?g|png|webp)$/i,
    music: /\.(aac|flac|m4a|mp3|oga|ogg|opus|wav|webm)$/i,
    video: /\.(m4v|mov|mp4|webm)$/i
  }
  const mimeByExtension = {
    avif: 'image/avif', gif: 'image/gif', jpeg: 'image/jpeg', jpg: 'image/jpeg',
    png: 'image/png', webp: 'image/webp', aac: 'audio/aac', flac: 'audio/flac',
    m4a: 'audio/mp4', mp3: 'audio/mpeg', oga: 'audio/ogg', ogg: 'audio/ogg',
    opus: 'audio/ogg', wav: 'audio/wav', m4v: 'video/mp4', mov: 'video/quicktime',
    mp4: 'video/mp4', webm: 'video/webm'
  }
  const fileLimit = 50 * 1024 * 1024

  function element(tag, className, value) {
    const result = document.createElement(tag)
    if (className) result.className = className
    if (value != null) result.textContent = value
    return result
  }

  function button(label, run, className = 'rl-button') {
    const result = element('button', className, label)
    result.type = 'button'
    result.addEventListener('click', run)
    return result
  }

  function fileType(file) {
    const byMime = { image: 'image', audio: 'music', video: 'video' }[file.type.split('/')[0]]
    return byMime && allowed[byMime].test(file.name) ? byMime : null
  }

  function toBlob(canvas, type, quality) {
    return new Promise(resolve => canvas.toBlob(resolve, type, quality))
  }

  // Draw at most `longest` pixels on the long side. WebP where the browser can write it, JPEG elsewhere.
  async function draw(source, width, height, longest, quality) {
    const scale = Math.min(1, longest / Math.max(width, height))
    const canvas = element('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const context = canvas.getContext('2d')
    context.imageSmoothingQuality = 'high'
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    const webp = await toBlob(canvas, 'image/webp', quality)
    const blob = webp?.type === 'image/webp' ? webp : await toBlob(canvas, 'image/jpeg', quality)
    canvas.width = canvas.height = 0
    if (!blob) throw new Error('Không thu nhỏ được ảnh.')
    return blob
  }

  window.remoteShrink = async function (blob, longest, quality = 0.8) {
    const bitmap = await createImageBitmap(blob)
    try {
      return await draw(bitmap, bitmap.width, bitmap.height, longest, quality)
    } finally {
      bitmap.close()
    }
  }

  // Cameras save far more pixels than a screen shows. 4K is the most any display can use, and it opens many times faster.
  const screenEdge = 3840
  async function forScreen(file) {
    if (!/^image\/(jpeg|png)$/.test(file.type)) return file
    const bitmap = await createImageBitmap(file)
    try {
      if (Math.max(bitmap.width, bitmap.height) <= screenEdge && file.size < 4 * 1048576) return file
      const blob = await draw(bitmap, bitmap.width, bitmap.height, screenEdge, 0.92)
      if (blob.size >= file.size) return file
      const extension = blob.type === 'image/webp' ? '.webp' : '.jpg'
      return new File([blob], file.name.replace(/\.[^.]+$/, '') + extension, { type: blob.type })
    } finally {
      bitmap.close()
    }
  }

  // A frame a little way in, because many films open on black.
  async function poster(file, duration) {
    const url = URL.createObjectURL(file)
    const video = element('video')
    try {
      video.muted = true
      video.preload = 'auto'
      await new Promise((resolve, reject) => {
        setTimeout(reject, 8000)
        video.onerror = reject
        video.onseeked = resolve
        video.onloadeddata = () => { video.currentTime = Math.min(5, duration * 0.1) }
        video.src = url
      })
      return await draw(video, video.videoWidth, video.videoHeight, 480, 0.8)
    } finally {
      video.onerror = video.onseeked = video.onloadeddata = null
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
    }
  }

  function readDuration(file, type) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file)
      const media = element(type === 'image' ? 'img' : type === 'music' ? 'audio' : 'video')
      function finish(duration, error) {
        clearTimeout(timer)
        media.onload = media.onloadedmetadata = media.onerror = null
        media.removeAttribute('src')
        if (type !== 'image') media.load()
        URL.revokeObjectURL(url)
        if (error) reject(new Error(error))
        else resolve(duration)
      }
      const timer = setTimeout(() => finish(0, 'Không đọc được thông tin tệp.'), 10000)
      media.onerror = () => finish(0, 'Trình duyệt không mở được tệp này.')
      if (type === 'image') {
        media.onload = () => finish(0)
      } else {
        media.preload = 'metadata'
        media.onloadedmetadata = () => {
          if (!Number.isFinite(media.duration) || media.duration <= 0) {
            finish(0, 'Không xác định được thời lượng.')
          } else {
            finish(media.duration)
          }
        }
      }
      media.src = url
    })
  }

  function durationText(seconds) {
    const whole = Math.max(1, Math.round(seconds))
    return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0')
  }

  function sizeText(bytes) {
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1048576) return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(bytes / 1024) + ' KB'
    return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(bytes / 1048576) + ' MB'
  }

  function searchKey(str) {
    return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').trim()
  }

  window.remoteSeedLibrary = function () {
    const assets = new Map()
    const lists = (window.WEDDING_DATA?.collections || []).map((collection, index) => ({
      id: 'site-album:' + (index + 1),
      name: collection.title,
      type: 'image',
      ids: (collection.photos || []).filter(photo => photo.src).map(photo => {
        const filename = photo.src.split('/').pop()
        const id = 'site:' + filename
        if (!assets.has(id)) {
          assets.set(id, {
            id, name: photo.caption || filename, path: '', url: photo.src,
            thumb: photo.thumb || photo.src, duration: 0, type: 'image', favorite: false, size: 0
          })
        }
        return id
      })
    }))
    return { assets: Array.from(assets.values()), lists, background: assets.keys().next().value || '' }
  }

  window.createRemoteLibrary = function (host, { getLibrary, save, upload, resolveFile, resolveThumb, notify, listDrive, drivePreview }) {
    const root = element('section', 'rl')
    const filters = element('div', 'rl-filters')
    const toolbar = element('div', 'rl-toolbar')
    const search = element('input', 'rl-input')
    const listPicker = element('select', 'rl-input')
    const filePicker = element('input')
    const listActions = element('div', 'rl-actions')
    const bulk = element('div', 'rl-bulk')
    const summary = element('p', 'rl-summary')
    const cards = element('div', 'rl-cards')
    const dialog = element('dialog', 'rl-dialog')
    const form = element('form', 'rl-dialog-body')
    const thumbnails = new WeakMap()
    const thumbnailObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        thumbnailObserver.unobserve(entry.target)
        thumbnails.get(entry.target)?.()
      }
    }, { rootMargin: '200px' })
    const selected = new Set()
    let type = 'image'
    let listId = ''
    let favoritesOnly = false
    let busy = false
    let destroyed = false
    let dragId = ''
    let menu = null

    search.type = 'search'
    search.placeholder = 'Tìm theo tên…'
    search.setAttribute('aria-label', 'Tìm trong thư viện')
    search.addEventListener('input', renderCards)
    listPicker.setAttribute('aria-label', 'Chọn album hoặc danh sách')
    listPicker.addEventListener('change', () => {
      listId = listPicker.value
      selected.clear()
      render()
    })
    filePicker.type = 'file'
    filePicker.multiple = true
    filePicker.accept = Object.keys(mimeByExtension).map(extension => '.' + extension).join(',')
    filePicker.hidden = true
    filePicker.addEventListener('change', () => {
      const files = Array.from(filePicker.files)
      filePicker.value = ''
      uploadFiles(files)
    })
    const addFiles = button('Tải lên', () => filePicker.click(), 'rl-button rl-primary')
    toolbar.append(search, listPicker, addFiles, filePicker)
    if (listDrive) toolbar.append(button('Google Drive', pickDrive, 'rl-button'))
    summary.setAttribute('role', 'status')
    form.method = 'dialog'
    dialog.append(form)
    dialog.addEventListener('close', () => {
      if (!dialog.open) form.replaceChildren()
    })
    const head = element('div', 'rl-head')
    head.append(filters, toolbar, bulk)
    root.append(head, listActions, summary, cards, dialog)
    host.append(root)

    function library() {
      return getLibrary() || { assets: [], lists: [], background: '' }
    }

    async function change(edit) {
      if (busy || destroyed) return false
      const next = structuredClone(library())
      if (edit(next) === false) return false
      busy = true
      render()
      try {
        await save(next)
        return true
      } catch (error) {
        notify(error.message || 'Không lưu được thay đổi trong thư viện.')
        return false
      } finally {
        busy = false
        render()
      }
    }

    async function uploadFiles(files) {
      if (!files.length || busy || destroyed) return
      const destination = library().lists.find(list => list.id === listId)
      busy = true
      render()
      const added = []
      const problems = []
      try {
        const waiting = Array.from(files.entries())
        const results = []
        let done = 0
        const report = () => { summary.textContent = 'Đang tải lên ' + done + '/' + files.length }
        report()
        await Promise.all(Array.from({ length: 3 }, async () => {
          while (waiting.length && !destroyed) {
            const [index, incoming] = waiting.shift()
            const guessed = mimeByExtension[incoming.name.split('.').pop().toLowerCase()]
            const file = (!incoming.type || incoming.type === 'application/octet-stream') && guessed
              ? new File([incoming], incoming.name, { type: guessed, lastModified: incoming.lastModified })
              : incoming
            const category = fileType(file)
            try {
              if (!category) throw new Error('Định dạng không được hỗ trợ.')
              if (!file.size) throw new Error('Tệp trống.')
              const ready = category === 'image' ? await forScreen(file).catch(() => file) : file
              if (ready.size > fileLimit) throw new Error('Dung lượng vượt quá 50 MB mỗi tệp. Với phim lớn, hãy chọn từ Google Drive.')
              const duration = await readDuration(ready, category)
              const small = category === 'music' ? null
                : await (category === 'image' ? window.remoteShrink(ready, 480) : poster(ready, duration)).catch(() => null)
              const path = await upload(ready)
              // The picture for lists is a convenience. Losing it must not lose the file.
              const thumbPath = small && await upload(new File([small], 'thumb.' + (small.type === 'image/webp' ? 'webp' : 'jpg'), { type: small.type })).catch(() => '')
              results[index] = {
                id: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, ''),
                path, url: '', duration, type: category, favorite: false, size: ready.size, ...(thumbPath ? { thumbPath } : {})
              }
            } catch (error) {
              problems.push(file.name + ' — ' + (error.message || 'Không tải được tệp.'))
            }
            done++
            report()
          }
        }))
        added.push(...results.filter(Boolean))
        if (destroyed) return
        if (added.length) {
          const next = structuredClone(library())
          next.assets.push(...added)
          const target = next.lists.find(list => list.id === destination?.id)
          if (target) target.ids.push(...added.filter(asset => asset.type === target.type).map(asset => asset.id))
          try {
            await save(next)
            notify('Đã thêm ' + added.length + ' tệp vào thư viện.')
            if (!target && !added.some(asset => asset.type === type)) {
              type = added[0].type
              listId = ''
              favoritesOnly = false
              selected.clear()
            }
          } catch (error) {
            problems.push(error.message || 'Không lưu được các tệp đã tải lên.')
          }
        }
      } finally {
        busy = false
        render()
      }
      if (problems.length && !destroyed) openProblems(problems)
    }

    function openDialog(title) {
      form.onsubmit = null
      form.replaceChildren(element('h3', '', title))
      dialog.setAttribute('aria-label', title)
      return form
    }

    function openProblems(problems) {
      const body = openDialog('Một số tệp chưa được thêm')
      const results = element('ul', 'rl-errors')
      for (const problem of problems) results.append(element('li', '', problem))
      body.append(results, button('Đóng', () => dialog.close()))
      if (!dialog.open) dialog.showModal()
    }

    // Only folder listings live here. Playback and downloads still require fresh server checks.
    const drivePages = new Map()
    function readDrivePage(folder, page) {
      const key = JSON.stringify([folder, page])
      const cached = drivePages.get(key)
      if (cached && cached.expires > Date.now()) return cached.request
      const entry = { expires: Infinity }
      entry.request = listDrive({folder, page}).then(data => {
        entry.expires = Date.now() + 60000
        return data
      }).catch(error => {
        if (drivePages.get(key) === entry) drivePages.delete(key)
        throw error
      })
      drivePages.set(key, entry)
      if (drivePages.size > 24) drivePages.delete(drivePages.keys().next().value)
      return entry.request
    }

    function pickDrive() {
      if (busy) return
      const body = openDialog('Chọn ảnh và video từ Google Drive')
      const note = element('p', '', 'Đang tải thư mục…')
      const files = element('div', 'rl-drive-picker')
      const pending = new Set()
      let loading = 0
      function drawPreviews() {
        while (loading < 4 && pending.size && dialog.open && !destroyed) {
          const image = pending.values().next().value
          pending.delete(image)
          if (!files.contains(image)) continue
          previews.unobserve(image)
          loading++
          image.onload = image.onerror = () => {
            if (image.naturalWidth) image.classList.add('ready')
            image.onload = image.onerror = null
            loading--
            drawPreviews()
          }
          image.src = image.dataset.preview
          delete image.dataset.preview
        }
      }
      const previews = new IntersectionObserver(entries => {
        for (const {target, isIntersecting} of entries) {
          if (isIntersecting && target.dataset.preview) pending.add(target)
          else pending.delete(target)
        }
        drawPreviews()
      }, {root:files, rootMargin:'90px 0px'})
      function stopPreviews() {
        previews.disconnect()
        pending.clear()
      }
      dialog.addEventListener('close', stopPreviews, {once:true})
      const choices = new Map()
      const trail = [{id:null,name:'Thư mục Drive'}]
      let generation = 0
      const back = button('Quay lại thư mục trước', () => {
        trail.pop()
        openFolder(true)
      })
      const reload = button('Làm mới', () => {
        drivePages.clear()
        for (const item of trail) item.previous = null
        openFolder()
      })
      const next = button('Xem thêm', () => loadPage(page))
      const add = button('Thêm vào thư viện', async () => {
        const assets = [...choices.values()]
        if(!assets.length) return
        add.disabled = true
        const ok = await change(data => {
          const existing = new Set(data.assets.map(item => item.id))
          for(const asset of assets) if(!existing.has(asset.id)) data.assets.push(asset)
        })
        if(ok) {
          type = assets[0].type
          listId = ''
          favoritesOnly = false
          search.value = ''
          render()
          dialog.close()
        } else add.disabled = false
      }, 'rl-button rl-primary')
      let page
      add.disabled = true
      const actions = element('div', 'rl-actions')
      actions.append(back, reload)
      body.append(actions, note, files, next, add, button('Đóng', () => dialog.close()))
      dialog.showModal()
      openFolder()

      function current(run) {
        return run === generation && dialog.open && files.isConnected && !destroyed
      }
      function describe() {
        note.textContent = trail.map(item => item.name).join(' / ') + ' · Đã chọn ' + choices.size + ' tệp'
      }
      function openFolder(restore = false) {
        generation++
        stopPreviews()
        page = undefined
        files.replaceChildren()
        files.scrollTop = 0
        back.hidden = trail.length < 2
        next.hidden = true
        const folder = trail.at(-1)
        const previous = restore && folder.previous
        if (previous && previous.expires > Date.now()) {
          files.append(previous.rows)
          files.scrollTop = previous.scroll
          files.querySelectorAll('[data-preview]').forEach(image => previews.observe(image))
          page = previous.page
          next.hidden = next.disabled = !page
          folder.previous = null
          describe()
          return
        }
        folder.previous = null
        note.textContent = 'Đang tải thư mục…'
        loadPage()
      }

      // Read only one page ahead. Each active folder has at most two background readers.
      async function warm(run, queue) {
        while (queue.length && current(run)) {
          const [folder, cursor] = queue.shift()
          try { await readDrivePage(folder, cursor) } catch { return }
        }
      }
      async function loadPage(cursor) {
        const run = ++generation
        const folder = trail.at(-1)
        next.disabled = true
        try {
          const data = await readDrivePage(folder.id, cursor)
          if (!current(run)) return
          page = data.page
          const rows = document.createDocumentFragment()
          for (const entry of data.folders || []) rows.append(button('Mở thư mục: ' + entry.name, () => {
            const previous = { scroll: files.scrollTop, rows: document.createDocumentFragment(), page,
              expires: folder.expires }
            while (files.firstChild) previous.rows.append(files.firstChild)
            folder.previous = previous
            trail.push({id:entry.id, name:entry.name})
            openFolder()
          }, 'rl-button rl-drive-folder'))
          const existing = new Set(library().assets.map(item => item.id))
          for (const asset of data.assets) {
            const row = element('label', 'rl-drive-file')
            const check = element('input')
            const exists = existing.has(asset.id)
            check.type = 'checkbox'
            check.checked = exists || choices.has(asset.id)
            check.disabled = exists
            check.onchange = () => {
              if (check.checked) choices.set(asset.id, asset)
              else choices.delete(asset.id)
              add.disabled = !choices.size
              describe()
            }
            const video = asset.type === 'video'
            const frame = element('span', 'rl-drive-frame', video ? 'Video' : 'Ảnh')
            const ticket = data.previews?.[asset.id]
            if (drivePreview && ticket) {
              const image = element('img')
              image.alt = ''
              image.decoding = 'async'
              image.dataset.preview = drivePreview(ticket)
              frame.append(image)
              previews.observe(image)
            }
            if (video) frame.append(element('span','rl-drive-duration', asset.duration ? '▶ ' + durationText(asset.duration) : '▶ Video'))
            const caption = element('span', 'rl-drive-caption', asset.name)
            caption.title = asset.name
            row.append(check, frame, caption)
            if (exists) row.append(element('span','rl-drive-added','Đã thêm'))
            rows.append(row)
          }
          if (!cursor) folder.expires = drivePages.get(JSON.stringify([folder.id, cursor]))?.expires || 0
          files.append(rows)
          describe()
          if (!files.childElementCount) note.textContent += page ? ' · Xem thêm để tìm tệp.' : ' · Thư mục trống hoặc không có tệp hỗ trợ.'
          next.hidden = next.disabled = !page
          if (!navigator.connection?.saveData) {
            const queue = page ? [[folder.id, page]] : []
            if (!cursor && !data.assets.length) {
              for (const child of (data.folders || []).slice(0, folder.id ? 2 : 4)) queue.push([child.id])
            }
            warm(run, queue)
            warm(run, queue)
          }
        } catch (error) {
          if (!current(run)) return
          note.textContent = error.message + ' Bấm Làm mới để thử lại.'
          next.disabled = !page
        }
      }
    }

    function promptName(title, existing, onSave) {
      const body = openDialog(title)
      const name = element('input', 'rl-input')
      name.required = true
      name.maxLength = 120
      name.value = existing
      name.setAttribute('aria-label', 'Tên')
      const actions = element('div', 'rl-actions')
      const submit = element('button', 'rl-button rl-primary', 'Lưu')
      submit.type = 'submit'
      actions.append(button('Hủy', () => dialog.close()), submit)
      body.append(name, actions)
      body.onsubmit = async event => {
        event.preventDefault()
        const value = name.value.trim()
        if (!value || submit.disabled) return
        submit.disabled = true
        if (await onSave(value)) {
          if (dialog.open && form.contains(submit)) dialog.close()
        } else {
          submit.disabled = false
        }
      }
      dialog.showModal()
      name.select()
    }

    function confirmAction(title, description, onConfirm) {
      const body = openDialog(title)
      const actions = element('div', 'rl-actions')
      const confirm = button('Xóa', async () => {
        confirm.disabled = true
        if (await onConfirm()) {
          if (dialog.open && form.contains(confirm)) dialog.close()
        } else {
          confirm.disabled = false
        }
      }, 'rl-button rl-danger')
      actions.append(button('Hủy', () => dialog.close()), confirm)
      body.append(element('p', '', description), actions)
      dialog.showModal()
    }

    async function preview(asset) {
      const body = openDialog(asset.name)
      const content = element('div', 'rl-preview', 'Đang mở tệp…')
      const details = []
      if (asset.duration) details.push(durationText(asset.duration))
      if (asset.size) details.push(sizeText(asset.size))
      body.append(content)
      if (details.length) body.append(element('p', 'rl-meta', details.join(' · ')))
      body.append(button('Đóng', () => dialog.close()))
      dialog.showModal()
      try {
        const url = await resolveFile(asset)
        if (!url) throw new Error('Tệp chưa có địa chỉ phát.')
        if (!dialog.open || !form.contains(content)) return
        const media = element(asset.type === 'image' ? 'img' : asset.type === 'music' ? 'audio' : 'video')
        if (asset.type === 'image') media.alt = asset.name
        else {
          media.controls = true
          media.preload = 'metadata'
          if (asset.type === 'video') media.playsInline = true
        }
        media.addEventListener('error', () => {
          content.textContent = 'Không mở được tệp này.'
        })
        media.src = url
        content.replaceChildren(media)
      } catch (error) {
        content.textContent = error.message || 'Không mở được tệp này.'
      }
    }

    function currentList() {
      return library().lists.find(list => list.id === listId && list.type === type)
    }

    function newList() {
      const id = crypto.randomUUID()
      return promptName('Tạo ' + labels[type].group, '', async name => {
        const ok = await change(next => next.lists.push({ id, name, type, ids: [] }))
        if (ok) {
          listId = id
          selected.clear()
          render()
        }
        return ok
      })
    }

    function updateList(id, edit) {
      return change(next => {
        const list = next.lists.find(item => item.id === id)
        if (!list) return false
        return edit(list)
      })
    }

    function reorder(id, targetId, insertAfter) {
      const list = currentList()
      if (!list || id === targetId) return
      return updateList(list.id, item => {
        if (!item.ids.includes(id) || !item.ids.includes(targetId)) return false
        item.ids = item.ids.filter(value => value !== id)
        item.ids.splice(item.ids.indexOf(targetId) + Number(insertAfter), 0, id)
      })
    }

    function renderBulk() {
      const data = library()
      for (const id of selected) if (!data.assets.some(asset => asset.id === id)) selected.delete(id)
      bulk.replaceChildren()
      bulk.hidden = selected.size === 0
      if (!selected.size) return
      const compatible = data.lists.filter(list => list.type === type)
      const picker = element('select', 'rl-input')
      picker.setAttribute('aria-label', 'Chọn nơi thêm tệp đã chọn')
      const placeholder = element('option', '', 'Chọn ' + labels[type].group)
      placeholder.value = ''
      picker.append(placeholder)
      for (const list of compatible) {
        const option = element('option', '', list.name)
        option.value = list.id
        picker.append(option)
      }
      const add = button('Thêm vào', async () => {
        if (!picker.value) return
        const ok = await updateList(picker.value, list => {
          const validIds = new Set(library().assets.filter(asset => asset.type === list.type).map(asset => asset.id))
          list.ids = Array.from(new Set([...list.ids, ...Array.from(selected).filter(id => validIds.has(id))]))
        })
        if (ok) {
          notify('Đã thêm tệp đã chọn.')
          selected.clear()
          renderCards()
        }
      })
      add.disabled = true
      picker.disabled = busy || !compatible.length
      picker.addEventListener('change', () => { add.disabled = busy || !picker.value })
      bulk.append(element('strong', '', 'Đã chọn ' + selected.size + ' tệp'), picker, add)
      const list = currentList()
      if (list) {
        const remove = button('Bỏ khỏi danh sách', async () => {
          const ok = await updateList(list.id, item => { item.ids = item.ids.filter(id => !selected.has(id)) })
          if (ok) {
            selected.clear()
            renderCards()
          }
        })
        remove.disabled = busy
        bulk.append(remove)
      }
      bulk.append(button('Bỏ chọn', () => {
        selected.clear()
        renderCards()
      }))
    }

    function closeMenu(event) {
      if (!menu || event && menu.contains(event.target)) return
      menu.remove()
      menu = null
    }

    function openMenu(anchor, entries) {
      const same = menu?.parentElement === anchor.parentElement
      closeMenu()
      if (same) return
      menu = element('div', 'rl-menu')
      for (const [label, run, danger] of entries) {
        menu.append(button(label, () => { closeMenu(); run() }, 'rl-button' + (danger ? ' rl-delete' : '')))
      }
      menu.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return
        closeMenu()
        anchor.focus()
      })
      anchor.parentElement.append(menu)
      // A menu on the first mobile column can be wider than its card.
      const left = menu.getBoundingClientRect().left
      if (left < 12) menu.style.right = (left - 12) + 'px'
      menu.firstChild.focus()
    }

    function renderCards() {
      if (destroyed) return
      const data = library()
      const list = currentList()
      const all = data.assets.filter(asset => asset.type === type)
      const byId = new Map(all.map(asset => [asset.id, asset]))
      const group = list ? list.ids.map(id => byId.get(id)).filter(Boolean) : all
      const query = searchKey(search.value)
      const matches = group.filter(asset => (!favoritesOnly || asset.favorite) && searchKey(asset.name).includes(query))
      const bytes = matches.reduce((sum, asset) => sum + Number(asset.size || 0), 0)
      summary.textContent = matches.length + ' ' + labels[type].upload +
        (matches.length !== group.length ? ' trên ' + group.length : '') + (bytes ? ' · ' + sizeText(bytes) : '')
      thumbnailObserver.disconnect()
      closeMenu()
      cards.replaceChildren()
      renderBulk()
      if (!matches.length) {
        const message = group.length ? 'Không tìm thấy tệp phù hợp.' : list ? 'Danh sách này chưa có tệp.' : 'Thư viện chưa có ' + labels[type].upload + '.'
        cards.append(element('p', 'rl-empty', message))
        return
      }

      for (const asset of matches) {
        const card = element('article', 'rl-card')
        const thumb = button('', () => preview(asset), 'rl-thumb')
        const selection = element('label', 'rl-selection')
        const select = element('input', 'rl-check')
        const details = element('div', 'rl-details')
        const actions = element('div', 'rl-card-actions')
        thumb.setAttribute('aria-label', 'Xem trước ' + asset.name)
        thumb.append(element('span', 'rl-symbol', labels[type].symbol))
        if (type !== 'music') {
          thumbnails.set(thumb, () => resolveThumb(asset).then(url => {
            const image = element('img')
            image.alt = ''
            image.decoding = 'async'
            image.src = url
            return image.decode().then(() => { if (thumb.isConnected) thumb.replaceChildren(image) })
          }).catch(() => {}))
          thumbnailObserver.observe(thumb)
        }
        select.type = 'checkbox'
        select.checked = selected.has(asset.id)
        select.disabled = busy
        select.setAttribute('aria-label', 'Chọn ' + asset.name)
        select.addEventListener('change', () => {
          if (select.checked) selected.add(asset.id)
          else selected.delete(asset.id)
          renderBulk()
        })
        const caption = element('h3', '', asset.name)
        caption.title = asset.name
        const meta = []
        if (asset.duration) meta.push(durationText(asset.duration))
        if (asset.size) meta.push(sizeText(asset.size))
        if (data.background === asset.id) meta.push('Ảnh chờ')
        details.append(caption)
        if (meta.length) details.append(element('p', 'rl-meta', meta.join(' · ')))
        const favorite = button(asset.favorite ? '★' : '☆', () => change(next => {
          const current = next.assets.find(item => item.id === asset.id)
          if (!current) return false
          current.favorite = !current.favorite
        }))
        favorite.setAttribute('aria-label', 'Yêu thích ' + asset.name)
        favorite.setAttribute('aria-pressed', String(Boolean(asset.favorite)))
        actions.append(favorite)
        const index = list ? list.ids.indexOf(asset.id) : -1
        if (list) {
          const up = button('↑', () => reorder(asset.id, list.ids[index - 1], false))
          const down = button('↓', () => reorder(asset.id, list.ids[index + 1], true))
          up.disabled = index === 0
          down.disabled = index === list.ids.length - 1
          up.setAttribute('aria-label', 'Đưa lên ' + asset.name)
          down.setAttribute('aria-label', 'Đưa xuống ' + asset.name)
          actions.append(up, down)
          if (!busy) {
            card.draggable = true
            card.addEventListener('dragstart', event => {
              dragId = asset.id
              event.dataTransfer.effectAllowed = 'move'
              event.dataTransfer.setData('text/plain', asset.id)
            })
            card.addEventListener('dragover', event => {
              if (dragId && dragId !== asset.id) {
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                card.classList.add('rl-drop')
              }
            })
            card.addEventListener('dragleave', () => card.classList.remove('rl-drop'))
            card.addEventListener('dragend', () => { dragId = '' })
            card.addEventListener('drop', event => {
              if (!dragId) return
              event.preventDefault()
              card.classList.remove('rl-drop')
              reorder(dragId, asset.id, list.ids.indexOf(dragId) < index)
              dragId = ''
            })
          }
        }
        const more = button('⋯', () => openMenu(more, [
          ['Đổi tên', () => promptName('Đổi tên tệp', asset.name, name => change(next => {
            const current = next.assets.find(item => item.id === asset.id)
            if (!current) return false
            current.name = name
          }))],
          type === 'image' && [data.background === asset.id ? 'Bỏ ảnh chờ' : 'Đặt làm ảnh chờ', () => change(next => {
            next.background = next.background === asset.id ? '' : asset.id
          })],
          list && ['Bỏ khỏi ' + labels[type].group, () => updateList(list.id, item => {
            item.ids = item.ids.filter(id => id !== asset.id)
          })],
          ['Xóa tệp', () => confirmAction(
            'Xóa tệp khỏi thư viện?',
            '“' + asset.name + '” sẽ bị gỡ khỏi mọi danh sách.' + (/\.drive$/.test(asset.path) ? ' Tệp trên Google Drive vẫn được giữ nguyên.' : asset.path ? ' Tệp tải lên cũng sẽ bị xóa khỏi kho lưu trữ.' : ' Ảnh trong thiệp vẫn được giữ nguyên.'),
            () => change(next => {
              next.assets = next.assets.filter(item => item.id !== asset.id)
              for (const item of next.lists) item.ids = item.ids.filter(id => id !== asset.id)
              if (next.background === asset.id) next.background = ''
            })
          ), true]
        ].filter(Boolean)))
        more.setAttribute('aria-label', 'Thêm thao tác với ' + asset.name)
        more.setAttribute('aria-haspopup', 'true')
        actions.append(more)
        if (busy) for (const action of actions.children) action.disabled = true
        selection.append(select)
        card.append(thumb, selection, details, actions)
        cards.append(card)
      }
    }

    function render() {
      if (destroyed) return
      const data = library()
      const lists = data.lists.filter(list => list.type === type)
      const active = currentList()
      listId = active?.id || ''
      filters.replaceChildren()
      for (const category of Object.keys(labels)) {
        const option = button(labels[category].filter, () => {
          if (category === type) return
          type = category
          listId = ''
          favoritesOnly = false
          selected.clear()
          render()
        })
        option.setAttribute('aria-pressed', String(type === category))
        filters.append(option)
      }
      const favorites = button('Yêu thích', () => {
        favoritesOnly = !favoritesOnly
        selected.clear()
        render()
      })
      favorites.setAttribute('aria-pressed', String(favoritesOnly))
      filters.append(favorites)
      const all = element('option', '', 'Tất cả ' + labels[type].upload)
      all.value = ''
      listPicker.replaceChildren(all)
      for (const list of lists) {
        const option = element('option', '', list.name + ' (' + list.ids.length + ')')
        option.value = list.id
        listPicker.append(option)
      }
      listPicker.value = listId
      addFiles.disabled = busy
      listActions.replaceChildren(button('Tạo ' + labels[type].group, newList))
      if (active) {
        listActions.append(
          button('Đổi tên', () => promptName('Đổi tên ' + labels[type].group, active.name, name => updateList(active.id, list => { list.name = name }))),
          button('Xóa ' + labels[type].group, () => confirmAction(
            'Xóa ' + labels[type].group + '?',
            'Các tệp trong “' + active.name + '” vẫn có trong thư viện.',
            () => change(next => { next.lists = next.lists.filter(list => list.id !== active.id) })
          ), 'rl-button rl-delete')
        )
      }
      if (busy) for (const action of listActions.children) action.disabled = true
      renderCards()
    }

    // Files dropped anywhere on the page go to the album that is open.
    const carriesFiles = event => !dragId && Array.from(event.dataTransfer?.types || []).includes('Files')
    root.addEventListener('dragover', event => {
      if (!carriesFiles(event)) return
      event.preventDefault()
      root.classList.add('rl-dropping')
    })
    root.addEventListener('dragleave', event => {
      if (!root.contains(event.relatedTarget)) root.classList.remove('rl-dropping')
    })
    root.addEventListener('drop', event => {
      root.classList.remove('rl-dropping')
      if (!carriesFiles(event)) return
      event.preventDefault()
      uploadFiles(Array.from(event.dataTransfer.files))
    })
    const dismissMenu = event => {
      if (!event.target.closest?.('[aria-haspopup]')) closeMenu(event)
    }
    document.addEventListener('pointerdown', dismissMenu)

    render()
    return {
      refresh: render,
      destroy() {
        destroyed = true
        drivePages.clear()
        if (dialog.open) dialog.close()
        thumbnailObserver.disconnect()
        document.removeEventListener('pointerdown', dismissMenu)
        root.remove()
      }
    }
  }
}())
