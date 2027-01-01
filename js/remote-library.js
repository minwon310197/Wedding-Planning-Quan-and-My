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

  window.createRemoteLibrary = function (host, { getLibrary, save, upload, resolveFile, notify, listDrive }) {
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
    const mediaUrls = new Map()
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
    const addFiles = button('Tải tệp lên', () => filePicker.click(), 'rl-button rl-primary')
    toolbar.append(search, listPicker, addFiles, filePicker)
    if (listDrive) toolbar.append(button('Chọn từ Google Drive', pickDrive, 'rl-button'))
    summary.setAttribute('role', 'status')
    form.method = 'dialog'
    dialog.append(form)
    dialog.addEventListener('close', () => {
      if (!dialog.open) form.replaceChildren()
    })
    root.append(filters, toolbar, listActions, bulk, summary, cards, dialog)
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
        for (const [index, incoming] of files.entries()) {
          if (destroyed) break
          const guessed = mimeByExtension[incoming.name.split('.').pop().toLowerCase()]
          const file = (!incoming.type || incoming.type === 'application/octet-stream') && guessed
            ? new File([incoming], incoming.name, { type: guessed, lastModified: incoming.lastModified })
            : incoming
          summary.textContent = 'Đang xử lý ' + (index + 1) + '/' + files.length + ' · ' + file.name
          const category = fileType(file)
          try {
            if (!category) throw new Error('Định dạng không được hỗ trợ.')
            if (!file.size) throw new Error('Tệp trống.')
            if (file.size > fileLimit) throw new Error('Dung lượng vượt quá 50 MB mỗi tệp.')
            const duration = await readDuration(file, category)
            const path = await upload(file)
            added.push({
              id: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, ''),
              path, url: '', duration, type: category, favorite: false, size: file.size
            })
          } catch (error) {
            problems.push(file.name + ' — ' + (error.message || 'Không tải được tệp.'))
          }
        }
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

    function pickDrive() {
      if (busy) return
      const body = openDialog('Chọn ảnh và video từ Google Drive')
      const note = element('p', '', 'Đang tải thư mục…')
      const files = element('div', 'rl-drive-picker')
      const choices = new Map()
      const trail = [{id:null,name:'Thư mục Drive'}]
      const back = button('Quay lại thư mục trước', () => { trail.pop(); openFolder() })
      const next = button('Xem thêm', () => loadPage(page))
      const add = button('Thêm vào thư viện', async () => {
        const assets = [...choices.values()]
        if(!assets.length) return
        add.disabled = true
        const ok = await change(data => {
          for(const asset of assets) if(!data.assets.some(existing => existing.id === asset.id)) data.assets.push(asset)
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
      add.disabled = next.disabled = true
      body.append(back, note, files, next, add, button('Đóng', () => dialog.close()))
      dialog.showModal()
      openFolder()
      function openFolder() {
        page = undefined
        files.replaceChildren()
        back.hidden = trail.length < 2
        loadPage()
      }
      async function loadPage(cursor) {
        const folder = trail[trail.length-1]
        back.disabled = true
        next.disabled = true
        try {
          const data = await listDrive({page:cursor,folder:folder.id})
          if(!dialog.open || !files.isConnected) return
          page = data.page
          for(const entry of data.folders || []) files.append(button('Mở thư mục: '+entry.name, () => {
            if(back.disabled) return
            trail.push(entry)
            openFolder()
          }, 'rl-button rl-drive-folder'))
          for(const asset of data.assets) {
            const row = element('label', 'rl-drive-file')
            const check = element('input')
            const exists = library().assets.some(existing => existing.id === asset.id)
            check.type = 'checkbox'
            check.checked = exists || choices.has(asset.id)
            check.disabled = exists
            check.onchange = () => {
              if(check.checked) choices.set(asset.id, asset)
              else choices.delete(asset.id)
              add.disabled = !choices.size
            }
            row.append(check, element('span', '', asset.name + (exists ? ' · Đã thêm' : '')))
            files.append(row)
          }
          note.textContent = files.childElementCount ? trail.map(item=>item.name).join(' / ')+' · Đã chọn '+choices.size+' tệp' :
            (page ? 'Trang này chưa có ảnh hoặc video hỗ trợ.' : 'Chưa tìm thấy ảnh hoặc video trong thư mục.')
          next.hidden = !page
          next.disabled = !page
        } catch (error) {
          if(files.isConnected) note.textContent = error.message
          next.disabled = !page
        } finally { back.disabled = false }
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

    function sourceFor(asset) {
      if (!asset.path && siteMedia(asset.url)) return Promise.resolve(asset.url)
      if (/\.drive$/.test(asset.path)) return resolveFile(asset)
      if (!mediaUrls.has(asset.id)) {
        const url = Promise.resolve().then(() => resolveFile(asset)).catch(error => {
          mediaUrls.delete(asset.id)
          throw error
        })
        mediaUrls.set(asset.id, url)
      }
      return mediaUrls.get(asset.id)
    }

    function siteMedia(url) {
      if (!url) return false
      try {
        return new URL(url, document.baseURI).href.startsWith(new URL('./assets/', document.baseURI).href)
      } catch {
        return false
      }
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
        const url = await sourceFor(asset)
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
          mediaUrls.delete(asset.id)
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
        if (type === 'image') {
          const image = element('img')
          image.alt = ''
          image.loading = 'lazy'
          image.addEventListener('load', () => thumb.replaceChildren(image), { once: true })
          image.addEventListener('error', () => mediaUrls.delete(asset.id), { once: true })
          const loadThumbnail = () => {
            const imageUrl = !asset.path && siteMedia(asset.thumb) ? Promise.resolve(asset.thumb) : sourceFor(asset)
            imageUrl.then(url => {
              if (url && thumb.isConnected) {
                image.src = url
                thumb.append(image)
              }
            }).catch(() => {})
          }
          if (asset.path) {
            thumbnails.set(thumb, loadThumbnail)
            thumbnailObserver.observe(thumb)
          } else {
            loadThumbnail()
          }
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
        if (data.background === asset.id) meta.push('Ảnh nền')
        details.append(caption)
        if (meta.length) details.append(element('p', 'rl-meta', meta.join(' · ')))
        const favorite = button(asset.favorite ? '★' : '☆', () => change(next => {
          const current = next.assets.find(item => item.id === asset.id)
          if (!current) return false
          current.favorite = !current.favorite
        }))
        favorite.setAttribute('aria-label', 'Yêu thích ' + asset.name)
        favorite.setAttribute('aria-pressed', String(Boolean(asset.favorite)))
        actions.append(
          favorite,
          button('Đổi tên', () => promptName('Đổi tên tệp', asset.name, name => change(next => {
            const current = next.assets.find(item => item.id === asset.id)
            if (!current) return false
            current.name = name
          })))
        )
        if (type === 'image') {
          actions.append(button(data.background === asset.id ? 'Bỏ ảnh nền' : 'Đặt nền', () => change(next => {
            next.background = next.background === asset.id ? '' : asset.id
          })))
        }
        if (list) {
          const index = list.ids.indexOf(asset.id)
          const up = button('↑', () => reorder(asset.id, list.ids[index - 1], false))
          const down = button('↓', () => reorder(asset.id, list.ids[index + 1], true))
          up.disabled = index === 0
          down.disabled = index === list.ids.length - 1
          up.setAttribute('aria-label', 'Đưa lên ' + asset.name)
          down.setAttribute('aria-label', 'Đưa xuống ' + asset.name)
          actions.append(up, down, button('Bỏ khỏi', () => updateList(list.id, item => {
            item.ids = item.ids.filter(id => id !== asset.id)
          })))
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
              event.preventDefault()
              card.classList.remove('rl-drop')
              if (dragId) reorder(dragId, asset.id, list.ids.indexOf(dragId) < index)
              dragId = ''
            })
          }
        }
        actions.append(button('Xóa tệp', () => confirmAction(
          'Xóa tệp khỏi thư viện?',
          '“' + asset.name + '” sẽ bị gỡ khỏi mọi danh sách.' + (/\.drive$/.test(asset.path) ? ' Tệp trên Google Drive vẫn được giữ nguyên.' : asset.path ? ' Tệp tải lên cũng sẽ bị xóa khỏi kho lưu trữ.' : ' Ảnh trong thiệp vẫn được giữ nguyên.'),
          () => change(next => {
            next.assets = next.assets.filter(item => item.id !== asset.id)
            for (const item of next.lists) item.ids = item.ids.filter(id => id !== asset.id)
            if (next.background === asset.id) next.background = ''
          })
        ), 'rl-button rl-delete'))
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

    render()
    return {
      refresh: render,
      destroy() {
        destroyed = true
        if (dialog.open) dialog.close()
        thumbnailObserver.disconnect()
        mediaUrls.clear()
        root.remove()
      }
    }
  }
}())
