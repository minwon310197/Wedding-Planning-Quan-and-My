(function () {
  'use strict'

  let current

  function node(tag, className, text) {
    const element = document.createElement(tag)
    if (className) element.className = className
    if (text) element.textContent = text
    return element
  }

  function button(text, click, className) {
    const element = node('button', className, text)
    element.type = 'button'
    element.addEventListener('click', click)
    return element
  }

  function sameData(left, right) {
    const canonical = value => {
      if (Array.isArray(value)) return value.map(canonical)
      if (!value || typeof value !== 'object') return value
      return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]))
    }
    return JSON.stringify(canonical(left)) === JSON.stringify(canonical(right))
  }

  function validLocalDraft(value, model) {
    if (!Number.isSafeInteger(value?.baseVersion) || value.baseVersion < 0) return false
    const data = value.data
    const record = (item, keys) => item && typeof item === 'object' && !Array.isArray(item) &&
      Object.keys(item).every(key => keys.includes(key))
    const image = id => typeof id === 'string' &&
      /^(?:sample:[0-8]|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(?:jpg|png|webp))?$/.test(id)
    const imageKeys = ['cover', 'groomPhoto', 'bridePhoto', 'venuePhoto', 'endPhoto', 'groomQR', 'brideQR']
    const shape = model.sample()
    return record(data, [...Object.keys(shape),'websiteFields','albumSettings','website']) &&
      model.validWebsiteFields(data.websiteFields) && model.validWebsite(data.website) && Object.keys(shape).every(key => {
      if (imageKeys.includes(key)) return image(data[key])
      switch (key) {
        case 'hidden':
          return Array.isArray(data.hidden) && data.hidden.every(section =>
            typeof section === 'string' && Object.hasOwn(model.sections, section))
        case 'album':
          return Array.isArray(data.album) && data.album.every(id => image(id) || model.sitePhoto(id)) &&
            model.validAlbumSettings(data)
        case 'story':
          return Array.isArray(data.story) && data.story.every(item =>
            record(item, ['title', 'text', 'image']) && typeof item.title === 'string' &&
            typeof item.text === 'string' && (image(item.image) || model.sitePhoto(item.image)))
        case 'timeline':
          return Array.isArray(data.timeline) && data.timeline.every(item =>
            record(item, ['time', 'title', 'desc']) && typeof item.time === 'string' && typeof item.title === 'string' &&
            (item.desc === undefined || typeof item.desc === 'string'))
        default:
          return typeof data[key] === typeof shape[key]
      }
    })
  }

  function mount(container, options = {}) {
    dispose()
    const api = window.InvitationAPI
    const model = window.InvitationModel
    const root = node('div', 'ied-shell')
    root.dataset.view = 'edit'
    container.replaceChildren(root)

    const heading = node('header', 'ied-heading')
    heading.append(node('h2', '', 'Chỉnh sửa thiệp cưới'))
    const badges = node('div', 'ied-badges')
    const modeBadge = node('span', 'ied-badge')
    const accessBadge = node('span', 'ied-badge')
    const dirtyBadge = node('span', 'ied-badge')
    badges.append(modeBadge, accessBadge, dirtyBadge)
    heading.append(node('p','ied-field-hint','Chọn nội dung và album muốn cập nhật trên thiệp website.'), badges, button('Sao chép link thiệp công khai', async () => {
      const link = new URL('./thiep-cuoi.html', document.baseURI).href
      try {
        await navigator.clipboard.writeText(link)
        status('Đã sao chép link thiệp công khai. Liên kết mở nội dung của website.')
      } catch {
        window.prompt('Sao chép đường dẫn thiệp', link)
      }
    }))

    const views = node('div', 'ied-views')
    views.setAttribute('role', 'group')
    views.setAttribute('aria-label', 'Chế độ làm việc')
    const editView = button('Chỉnh sửa', () => show('edit'))
    const previewView = button('Xem trước', () => { show('preview'); renderPreview() })
    views.append(editView, previewView)

    const grid = node('div', 'ied-grid')
    const fields = node('section', 'ied-fields')
    fields.setAttribute('aria-label', 'Nội dung thiệp')
    const preview = node('aside', 'ied-preview')
    preview.setAttribute('aria-label', 'Bản xem trước')
    const previewTitle = node('h3', '', 'Xem trước bản nháp')
    const previewFrame = node('iframe', 'ied-preview-frame')
    previewFrame.title = 'Bản xem trước thiệp khách nhận'
    let previewOpened = true
    const previewTools = node('div','ied-photo-actions')
    previewTools.append(button('Xem phong bì', () => { previewOpened=false; renderPreview(false, true) }),
      button('Xem nội dung', () => { previewOpened=true; renderPreview() }))
    preview.append(previewTitle, previewTools, previewFrame)
    grid.append(fields, preview)

    const toolbar = node('footer', 'ied-toolbar')
    const feedback = node('div', 'ied-feedback')
    feedback.setAttribute('role', 'status')
    feedback.setAttribute('aria-live', 'polite')
    const actions = node('div', 'ied-actions')
    const reload = button('Làm mới bản nháp', () => load())
    const discard = button('Bỏ thay đổi trên thiết bị', () => {
      if (!dirty || busy || !window.confirm('Xóa các thay đổi chưa lưu của thiệp trên thiết bị này?')) return
      if (localDraft && !localDraft.discard()) {
        status('Không xóa được bản nháp trên thiết bị. Vui lòng thử lại.')
        return
      }
      acceptDraft(cloudDraft)
      buildFields()
      renderPreview()
      load()
    })
    const save = button('Lưu nháp', () => transact(false))
    const publish = button('Xuất bản thiệp', () => transact(true), 'ied-primary')
    const publishNote=node('p','ied-publish-note')
    publishNote.id='invitation-publish-note'
    publish.setAttribute('aria-describedby',publishNote.id)
    actions.append(reload, discard, save, publish)
    toolbar.append(feedback, actions, publishNote)
    root.append(heading, views, grid, toolbar)

    let data
    let version
    let enabled
    let dirty = false
    let busy = false
    let blocked = false
    let active = true
    let localDraft
    let localSaved = false
    let cloudDraft
    let draftVersion
    let previewTimeout
    let previewRevision = 0
    let albumIndex = 0
    const mediaSources = new Map()
    function previewMedia(id) {
      if (!mediaSources.has(id)) {
        const pending = model.image(id,true).catch(error=>{
          mediaSources.delete(id)
          throw error
        })
        mediaSources.set(id,pending)
      }
      return mediaSources.get(id)
    }
    let selectedSection = 'cover'
    const openGroups = new Set(['Nội dung chính','Cập nhật thiệp website','Album cưới','Nội dung và thứ tự các mục'])

    function beforeUnload(event) {
      if (!dirty || localSaved) return
      event.preventDefault()
      event.returnValue = ''
    }

    function canLeave() {
      if (busy && data) return false
      return !dirty || localSaved ||
        window.confirm('Thiệp có thay đổi chưa lưu được trên thiết bị. Bạn vẫn muốn rời trang?')
    }

    current = {
      blocksUpdate: () => busy || dirty,
      canLeave,
      dispose() {
        active = false
        window.clearTimeout(previewTimeout)
        window.removeEventListener('beforeunload', beforeUnload)
        localDraft?.dispose()
        for (const pending of mediaSources.values()) pending.then(url=>{
          if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
        },()=>{})
        mediaSources.clear()
        root.remove()
      }
    }

    function show(view) {
      root.dataset.view = view
      editView.setAttribute('aria-pressed', String(view === 'edit'))
      previewView.setAttribute('aria-pressed', String(view === 'preview'))
    }

    function status(message, errors = []) {
      feedback.replaceChildren(node('p', '', message))
      if (!errors.length) return
      const list = node('ul')
      list.append(...errors.map(error => node('li', '', error)))
      feedback.append(list)
    }

    function syncControls() {
      modeBadge.textContent = data?.sample === false ? 'Bản nháp chính thức' : 'Bản nháp minh họa'
      modeBadge.dataset.sample=String(data?.sample===true)
      previewTitle.textContent='Thiệp khách nhận'
      const chosen=(data?.websiteFields ?? []).filter(key=>Object.hasOwn(model.websiteFields,key))
        .map(key=>model.websiteFields[key].label.toLowerCase())
      if (data?.albumSettings?.publish) chosen.push('album cưới')
      publishNote.textContent=data?.website?'Xuất bản sẽ cập nhật nội dung và thứ tự các mục trên thiệp khách nhận.'
        :data?.sample?'Bật chỉnh toàn bộ thiệp để tạo bản nháp từ website hiện tại.':chosen.length
        ? 'Sau khi xuất bản, thiệp website cập nhật '+chosen.join(', ')+'.'
        : 'Chưa chọn mục cập nhật. Xuất bản với lựa chọn này sẽ dùng nội dung có sẵn của website.'
      publishNote.hidden=!data
      accessBadge.textContent = enabled ? 'Khách có quyền xem' : 'Đang đóng với khách'
      dirtyBadge.textContent = !dirty ? 'Không có thay đổi chưa lưu' : localSaved
        ? 'Đã giữ thay đổi trên thiết bị' : 'Có thay đổi chưa lưu'
      dirtyBadge.dataset.dirty = String(dirty)
      badges.hidden = !data
      grid.hidden = !data
      views.hidden = !data
      for(const control of fields.querySelectorAll?.('input,select,textarea,button') || [])
        control.disabled = busy || blocked || control.dataset.unavailable === 'true'
      reload.disabled = busy
      discard.hidden = !dirty
      discard.disabled = busy
      save.disabled = busy || !data || blocked || (!dirty && version && !isInitial())
      publish.disabled = busy || !data || blocked || data.sample
    }

    let initialDraft = false

    function isInitial() {
      return initialDraft
    }

    function setDirty(value) {
      dirty = value
      if (dirty && !localSaved) window.addEventListener('beforeunload', beforeUnload)
      else window.removeEventListener('beforeunload', beforeUnload)
      syncControls()
    }

    function edit(rebuild = false) {
      dirty = true
      localSaved = localDraft?.capture() === true
      setDirty(true)
      status('Thay đổi đang hiển thị trong bản xem trước.')
      if (rebuild) buildFields()
      window.clearTimeout(previewTimeout)
      previewTimeout = window.setTimeout(renderPreview, 600)
    }

    function renderPreview(openAlbum = false, close = false) {
      window.clearTimeout(previewTimeout)
      if (!data || !('contentWindow' in previewFrame)) return
      // A same-origin frame reads this snapshot directly. Nothing is stored in the URL or published.
      const view = previewFrame.contentWindow
      const scrollTop = previewFrame.contentDocument ? view.scrollY : 0
      const opened = !close && (openAlbum || previewOpened ||
        Boolean(previewFrame.contentDocument?.querySelector('#main:not([hidden])')))
      const snapshot = {data:structuredClone(data),opened,scrollTop,media:previewMedia}
      previewFrame.readInvitationPreview = () => snapshot
      const url = new URL('./thiep-cuoi.html',document.baseURI)
      url.searchParams.set('preview',String(++previewRevision))
      if (openAlbum) url.hash = 'album'
      previewFrame.src = url.href
    }

    function textField(owner, key, title, type = 'text') {
      if (type === 'time') {
        const wrapper = node('div', 'ied-label', title)
        const {group} = timeFields(owner[key] ?? '', value => {
          owner[key] = value
          edit()
        })
        group.setAttribute('role', 'group')
        group.setAttribute('aria-label', title)
        wrapper.append(group)
        return wrapper
      }
      const label = node('label', 'ied-label', title)
      const input = node(type === 'textarea' ? 'textarea' : 'input')
      if (input.tagName === 'INPUT') input.type = type
      else input.rows = 3
      input.value = owner[key] ?? ''
      input.addEventListener('input', () => {
        owner[key] = input.value
        edit()
      })
      label.append(input)
      return label
    }

    function checkbox(title, checked, change) {
      const label = node('label', 'ied-check')
      const input = node('input')
      input.type = 'checkbox'
      input.checked = checked
      input.addEventListener('change', () => change(input.checked))
      label.append(input, node('span', '', title))
      return label
    }

    // Ảnh có sẵn mà thiệp đang hiện khi một ô ảnh còn để trống.
    function builtInPhoto(key) {
      const site = window.WEDDING_DATA
      if (!site || !data.website) return ''
      return { cover:site.art?.heroMobile, endPhoto:site.art?.footerMobile, venuePhoto:site.venue?.image?.src,
        groomPhoto:site.couple?.groomPhoto?.src, bridePhoto:site.couple?.bridePhoto?.src }[key] ?? ''
    }

    function thumbnail(id, small = false, builtIn = '') {
      const image = node('img')
      image.alt = ''
      const thumb = node('div', 'ied-thumb')
      const fallback = node('span', '', id || builtIn ? 'Đang tải ảnh…' : 'Chưa có ảnh thay thế')
      thumb.append(fallback, image)
      image.hidden = true
      image.addEventListener('load', () => {
        fallback.hidden = true
        image.hidden = false
      })
      const unavailable = () => { fallback.textContent = 'Ảnh không tải được' }
      image.addEventListener('error', unavailable)
      const source = id ? small && model.sitePhoto(id)?.thumb : builtIn
      if (source) image.src = source
      else if (id) previewMedia(id).then(url => {
        if (url && image.isConnected) image.src = url
        if (!url) unavailable()
      }, unavailable)
      return { thumb, image }
    }

    function photo(owner, key, title, builtIn = builtInPhoto(key)) {
      const panel = node('div', 'ied-media')
      const { thumb } = thumbnail(owner[key], false, builtIn)
      const info = node('div', 'ied-media-info')
      info.append(node('strong', '', title))
      const usesBuiltIn = builtIn && (!owner[key] || model.sitePhoto(owner[key])?.src === builtIn)
      if (usesBuiltIn) info.append(node('p', 'ied-field-hint', 'Đang dùng ảnh có sẵn. Chọn tệp để thay.'))
      const input = node('input')
      input.type = 'file'
      input.accept = 'image/jpeg,image/png,image/webp'
      input.setAttribute('aria-label', title)
      input.addEventListener('change', async () => {
        const file = input.files[0]
        if (!file) return
        input.value = ''
        await upload([file], id => { owner[key] = id })
      })
      info.append(input)
      if (owner[key] && !Array.isArray(owner) && !usesBuiltIn) {
        info.append(button(builtIn ? 'Dùng lại ảnh có sẵn' : 'Gỡ ảnh', () => {
          owner[key] = ''
          edit(true)
        }, 'ied-remove'))
      }
      panel.append(thumb, info)
      return panel
    }

    async function upload(files, assign) {
      if (busy || blocked || !files.length) return
      busy = true
      syncControls()
      let uploaded = 0
      const errors = []
      try {
        for (const file of files) {
          status('Đang tải ảnh '+(uploaded + errors.length + 1)+' / '+files.length+'…')
          try {
            const id = await api.upload(file)
            if (!active) return
            assign(id)
            uploaded++
            edit()
          } catch (error) {
            if (!active) return
            errors.push(file.name+' · '+(error.message || 'Không tải được ảnh.'))
          }
        }
        if (uploaded) buildFields()
        status('Đã tải '+uploaded+' / '+files.length+' ảnh.', errors)
      } finally {
        busy = false
        if (active) syncControls()
      }
    }

    function section(title, children) {
      const group = node('details', 'ied-section')
      group.open = openGroups.has(title)
      group.addEventListener('toggle', () => {
        if (!group.isConnected) return
        if (group.open) openGroups.add(title)
        else openGroups.delete(title)
      })
      const body = node('div', 'ied-section-body')
      body.append(...children)
      group.append(node('summary', '', title), body)
      return group
    }

    function card(title, children) {
      const item = node('div', 'ied-item')
      item.append(node('h4', '', title), ...children)
      return item
    }

    function collectionAdd(title, action) {
      return button(title, action, 'ied-add')
    }

    function buildAlbum() {
      const settings = () => data.albumSettings ??= {
        publish:false, layout:'strip', frames:data.album.map(() => ({ ...model.defaultFrame }))
      }
      const label = (title, input) => {
        const wrapper = node('label', 'ied-label', title)
        wrapper.append(input)
        return wrapper
      }
      const input = node('input')
      input.type = 'file'
      input.multiple = true
      input.accept = 'image/jpeg,image/png,image/webp'
      function add(id) {
        settings().frames.push({ ...model.defaultFrame, caption:model.sitePhoto(id)?.caption ?? '' })
        albumIndex = data.album.push(id) - 1
      }
      input.addEventListener('change', async () => {
        const files = Array.from(input.files)
        input.value = ''
        await upload(files, add)
      })
      const importActions = node('div', 'ied-photo-actions')
      for (const collection of window.WEDDING_DATA?.collections ?? []) {
        const ids = collection.photos.map(item => 'site:'+item.src.split('/').pop().replace(/\.webp$/, ''))
        const addCollection = button('Thêm bộ '+collection.title, () => {
          const album = settings()
          for (let i = data.album.length - 1; i >= 0; i--) {
            if (!data.album[i].startsWith('sample:')) continue
            data.album.splice(i, 1)
            album.frames.splice(i, 1)
          }
          for (const id of ids) if (!data.album.includes(id)) add(id)
          edit(true)
        })
        addCollection.dataset.unavailable = String(ids.every(id => data.album.includes(id)))
        importActions.append(addCollection)
      }

      const tiles = node('div', 'ied-album-tiles')
      const panel = node('div', 'ied-album-panel')
      albumIndex = Math.min(albumIndex, Math.max(0, data.album.length - 1))
      let dragging = null
      function move(from, to) {
        if (busy || blocked || from === to || to < 0 || to >= data.album.length) return
        const frames = settings().frames
        frames.splice(to, 0, frames.splice(from, 1)[0])
        data.album.splice(to, 0, data.album.splice(from, 1)[0])
        albumIndex = to
        edit(true)
        fields.querySelector?.('.ied-album-tile[aria-pressed="true"]')?.focus()
        status('Đã chuyển ảnh đến vị trí '+(to + 1)+'.')
      }

      data.album.forEach((id, index) => {
        const tile = button('', () => {
          albumIndex = index
          buildFields()
          fields.querySelector?.('.ied-album-tile[aria-pressed="true"]')?.focus()
        }, 'ied-album-tile')
        const {thumb, image} = thumbnail(id, true)
        image.style?.setProperty('object-position', model.albumPosition(model.albumFrame(data, index)))
        tile.setAttribute('aria-label', 'Chỉnh ảnh '+(index + 1))
        tile.setAttribute('aria-pressed', String(index === albumIndex))
        tile.append(thumb, node('span', 'ied-album-index', String(index + 1)))
        tile.draggable = true
        tile.addEventListener('dragstart', event => {
          if (busy || blocked) return event.preventDefault()
          dragging = index
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', String(index + 1))
        })
        tile.addEventListener('dragend', () => { dragging = null })
        tile.addEventListener('dragover', event => {
          if (dragging === null || dragging === index) return
          event.preventDefault()
          event.dataTransfer.dropEffect = 'move'
        })
        tile.addEventListener('drop', event => {
          if (dragging === null) return
          event.preventDefault()
          move(dragging, index)
          dragging = null
        })
        tiles.append(tile)
      })

      if (data.album.length) {
        const index = albumIndex
        const id = data.album[index]
        const { thumb, image } = thumbnail(id)
        const frame = () => model.albumFrame(data, index)
        const syncCrop = () => image.style?.setProperty('object-position', model.albumPosition(frame()))
        syncCrop()
        const position = node('select')
        data.album.forEach((_, i) => {
          const option = node('option', '', String(i + 1))
          option.value = String(i)
          position.append(option)
        })
        position.value = String(index)
        position.addEventListener('change', () => move(index, Number(position.value)))
        const controls = node('div', 'ied-album-controls')
        const crop = (axis, title) => {
          const slider = node('input')
          slider.type = 'range'
          slider.min = '0'
          slider.max = '100'
          slider.value = String(frame()[axis])
          slider.addEventListener('input', () => {
            settings().frames[index][axis] = Number(slider.value)
            syncCrop()
            const tileImage = tiles.children[index].querySelector('img')
            if (tileImage) tileImage.style.objectPosition = model.albumPosition(frame())
            edit()
          })
          return label(title, slider)
        }
        const caption = node('input')
        caption.type = 'text'
        caption.maxLength = 160
        caption.value = frame().caption
        caption.addEventListener('input', () => {
          settings().frames[index].caption = caption.value
          edit()
        })
        const replace = node('input')
        replace.type = 'file'
        replace.accept = input.accept
        replace.addEventListener('change', () => {
          const files = Array.from(replace.files)
          replace.value = ''
          return upload(files, replacement => {
            settings().frames[index] = { ...model.defaultFrame, caption:frame().caption }
            data.album[index] = replacement
          })
        })
        const actions = node('div', 'ied-photo-actions')
        if (!model.sitePhoto(id)) actions.append(button('Dùng làm bìa', () => {
          data.cover = id
          edit(true)
          status('Đã chọn ảnh '+(index + 1)+' làm bìa.')
        }))
        actions.append(button('Gỡ khỏi album', () => {
          settings().frames.splice(index, 1)
          data.album.splice(index, 1)
          edit(true)
        }, 'ied-remove'))
        controls.append(label('Vị trí trong album', position), crop('x','Căn trái / phải'),
          crop('y','Căn trên / dưới'), button('Đưa khung về giữa', () => {
            Object.assign(settings().frames[index], { x:50, y:50 })
            edit(true)
          }), label('Chú thích ảnh', caption), label('Thay ảnh đang chọn', replace), actions)
        panel.append(thumb, controls)
      } else {
        panel.append(node('p','ied-field-hint','Thêm một bộ ảnh có sẵn hoặc tải ảnh của bạn lên.'))
      }
      const state = node('p', 'ied-field-hint')
      function describe() {
        const bundled = (window.WEDDING_DATA?.story ?? []).map(item => item.title+' ('+item.items.filter(shot => !shot.video).length+' ảnh)').join(', ')
        state.textContent = data.albumSettings?.publish
          ? 'Thiệp đang dùng ảnh bên dưới. Ảnh có sẵn nằm trong chương của nó, ảnh tải lên nằm ở chương cuối. Chương không có ảnh nào được chọn thì giữ bộ ảnh có sẵn. Bỏ chọn ô này để trở lại bộ ảnh có sẵn cho mọi chương.'
          : 'Thiệp đang dùng bộ ảnh có sẵn'+(bundled ? ': '+bundled : '')+'. PreWedding chia 3 cột theo 3 concept.'
      }
      describe()
      return [
        state,
        checkbox('Dùng album này trên thiệp công khai', data.albumSettings?.publish ?? false, checked => {
          settings().publish = checked
          describe()
          edit()
        }),
        node('p','ied-field-hint','Thêm bộ ảnh có sẵn sẽ bỏ ảnh minh họa. Kéo ảnh để đổi thứ tự hoặc chọn số ở mục Vị trí trong album.'),
        importActions, label('Tải nhiều ảnh lên', input), tiles, panel,
        button('Xem trước album', () => {
          if (model.siteHidden(data).includes('album')) {
            status('Bật mục Album ảnh để xem trước.')
            return
          }
          show('preview')
          renderPreview(true)
        }, 'ied-add')
      ]
    }

    function buildWebsite(story, timeline) {
      const order = node('div','ied-section-order')
      let dragging = null
      function select(id) {
        selectedSection = id
        buildFields()
        fields.querySelector('[data-section-edit="'+id+'"]')?.focus()
      }
      function move(from, to) {
        if (busy || blocked || from === to || to < 0 || to >= data.website.length) return
        const [part] = data.website.splice(from,1)
        data.website.splice(to,0,part)
        selectedSection = part.id
        edit(true)
        fields.querySelector('[data-section-edit="'+part.id+'"]')?.focus()
        status('Đã chuyển '+model.siteSections[part.id][0]+' đến vị trí '+(to+1)+'.')
      }
      data.website.forEach((part,index)=>{
        const row = node('div','ied-section-row')
        const name = model.siteSections[part.id][0]
        const selectButton = button((index + 1)+'. '+name,()=>select(part.id),'ied-section-select')
        selectButton.dataset.sectionEdit = part.id
        selectButton.setAttribute('aria-pressed',String(part.id === selectedSection))
        selectButton.draggable = true
        selectButton.addEventListener('dragstart',event=>{
          if (busy || blocked) return event.preventDefault()
          dragging = index
          event.dataTransfer.setData('text/plain',part.id)
          event.dataTransfer.effectAllowed = 'move'
        })
        selectButton.addEventListener('dragend',()=>{ dragging = null })
        row.addEventListener('dragover',event=>{
          if (dragging !== null && dragging !== index) event.preventDefault()
        })
        row.addEventListener('drop',event=>{
          if (dragging === null) return
          event.preventDefault()
          move(dragging,index)
          dragging = null
        })
        row.append(selectButton,checkbox('Hiện '+name,part.visible,visible=>{part.visible=visible; edit()}))
        order.append(row)
      })

      const index = data.website.findIndex(part=>part.id===selectedSection)
      const part = data.website[index]
      const [name,,additional] = model.siteSections[part.id]
      const position = node('select')
      data.website.forEach((_,i)=>{
        const option = node('option','',String(i+1))
        option.value = String(i+1)
        position.append(option)
      })
      position.value = String(index+1)
      position.addEventListener('change',()=>move(index,Number(position.value)-1))
      const positionLabel = node('label','ied-label','Vị trí mục')
      positionLabel.append(position)
      const content = {
        cover:()=>[photo(data,'cover','Ảnh bìa')],
        greeting:()=>[textField(data,'greeting','Lời mời','textarea')],
        couple:()=>['groom','bride'].flatMap((role,i)=>{
          const title = i ? 'cô dâu' : 'chú rể'
          return [textField(data,role+'Bio','Giới thiệu '+title,'textarea'),
            textField(data,role+'Family','Gia đình '+title),photo(data,role+'Photo','Chân dung '+title)]
        }),
        date:()=>[textField(data,'date','Ngày cưới','date')],
        event:()=>[textField(data,'venue','Tên sảnh tiệc'),textField(data,'address','Địa chỉ'),
          textField(data,'map','Liên kết chỉ đường Google Maps','url'),photo(data,'venuePhoto','Ảnh địa điểm'), ...timeline,
          collectionAdd('Thêm mốc giờ',()=>{data.timeline.push({time:'',title:'',desc:''});edit(true)})],
        gift:()=>['groom','bride'].flatMap((role,i)=>{
          const title = i ? 'cô dâu' : 'chú rể'
          return [textField(data,role+'Bank','Ngân hàng '+title),photo(data,role+'QR','Mã QR '+title)]
        }),
        story:()=>story,
        album:buildAlbum,
        thanks:()=>[textField(data,'thanks','Lời cảm ơn','textarea'),photo(data,'endPhoto','Ảnh kết')]
      }
      // Vài điều trên thiệp không nhìn thấy được từ các ô nhập.
      const note = {
        greeting:'Khi đứng ngay sau Ảnh bìa, lời mời nằm trên bìa, dưới tên hai bạn.',
        date:'Giờ bắt đầu hiện trên bìa và dùng để đếm ngược.',
        event:'Hướng dẫn photobooth có sẵn dưới lịch trình, không cần nhập.',
        rsvp:'Khi Sổ lời chúc đứng ngay sau, ô Gửi lời chúc nằm cạnh phiếu xác nhận.',
        gift:'Bỏ chọn Hiện Mừng cưới ở danh sách trên để ẩn cả mục. Khi hiện mà chưa có số tài khoản hay mã QR, khách chỉ thấy lời nhắn.',
        story:'Mỗi chương là một ảnh bìa trên thiệp. Khách bấm vào ảnh bìa để mở bộ ảnh và video của chương. Chương trùng tên với bộ có sẵn thì dùng bộ ảnh đó.',
        album:'Ảnh của album nằm trong các chương Love story, ngay tại vị trí của Love story. Bỏ chọn Hiện Album ảnh thì khách chỉ thấy các ảnh bìa, không mở được bộ ảnh.',
        film:'Video nằm trong chương Đính hôn, không còn là một mục riêng. Để trống liên kết thì thiệp phát video có sẵn. Bỏ chọn Hiện mục này để ẩn video.'
      }[part.id]
      return [
        section('Tên trên phong bì và thiệp',[textField(data,'groom','Tên chú rể'),textField(data,'bride','Tên cô dâu'),
          node('p','ied-field-hint','Phong bì và chân dung ghi đủ họ tên. Bìa và lời cảm ơn ghi hai chữ cuối.')]),
        section('Nội dung và thứ tự các mục',[
          node('p','ied-field-hint','Kéo tên mục để đổi thứ tự. Trên điện thoại, chọn mục rồi dùng Vị trí mục.'),
          order, card('Chỉnh '+name.toLowerCase(),[
            ...(note ? [node('p','ied-field-hint',note)] : []),
            positionLabel, textField(part,'title','Tiêu đề mục'),
            ...(['cover','thanks'].includes(part.id) ? [
              node('p','ied-field-hint','Để trống tiêu đề để dùng tên hoặc chữ ký của hai bạn.')
            ] : []),
            ...Object.entries(additional ?? {}).filter(([,[,,kind]])=>kind!=='unused').map(([key,[label,,kind]])=>kind==='toggle'
              ? checkbox(label,part.fields[key]!=='no',checked=>{part.fields[key]=checked?'yes':'no';edit()})
              : textField(part.fields,key,label,key==='dressColors' || key==='intro' ? 'textarea'
                : key==='startTime' ? 'time' : 'text')),
            ...(content[part.id]?.() ?? [])
          ])
        ])
      ]
    }

    function buildFields() {
      const story = data.story.map((item, index) => card(
        (data.website ? 'Chương ' : 'Mốc ') + (index + 1),
        [
          textField(item, 'title', data.website ? 'Tên chương' : 'Tên cột mốc'),
          textField(item, 'text', data.website ? 'Lời dẫn (một câu ngắn)' : 'Nội dung', 'textarea'),
          photo(item, 'image', (data.website ? 'Ảnh bìa chương ' : 'Ảnh cột mốc ') + (index + 1), data.website && model.storyDefault(data.story, index)?.image || ''),
          button(data.website ? 'Xóa chương' : 'Xóa mốc', () => {
            data.story.splice(index, 1)
            edit(true)
          }, 'ied-remove')
        ]
      ))
      story.push(collectionAdd(data.website ? 'Thêm chương' : 'Thêm mốc', () => {
        data.story.push({ title: '', text: '', image: '' })
        edit(true)
      }))

      const timeline = data.timeline.map((entry, index) => card(
        ['Đón khách', 'Làm lễ', 'Khai tiệc'][index] || 'Mốc giờ ' + (index + 1),
        [textField(entry, 'time', 'Giờ (Việt Nam)', 'time'), textField(entry, 'title', 'Nhãn hiển thị'),
          ...(data.website ? [textField(entry,'desc','Mô tả','textarea'),button('Gỡ mốc giờ',()=>{
            data.timeline.splice(index,1)
            edit(true)
          },'ied-remove')] : [])]
      ))

      if (data.website) {
        fields.replaceChildren(...buildWebsite(story,timeline))
        syncControls()
        return
      }
      fields.replaceChildren(
        ...(window.WEDDING_DATA ? [button('Chỉnh toàn bộ thiệp', () => {
          data = model.useWebsite(data)
          edit(true)
        },'ied-add')] : []),
        section('Nội dung chính', [
          checkbox('Dùng dữ liệu minh họa', data.sample, checked => {
            data.sample = checked
            edit()
            status(checked?'Đang xem thử bằng dữ liệu minh họa.':'Kiểm tra ngày, địa điểm, ảnh và thông tin mừng cưới trước khi xuất bản chính thức.')
          }),
          node('p','ied-field-hint','Có thể lưu bản minh họa để chỉnh tiếp. Chỉ xuất bản sau khi nội dung chính thức đã được kiểm tra.'),
          textField(data, 'groom', 'Tên chú rể'),
          textField(data, 'bride', 'Tên cô dâu'),
          textField(data, 'greeting', 'Lời mời', 'textarea'),
          photo(data, 'cover', 'Ảnh bìa')
        ]),
        section('Cập nhật thiệp website', [
          node('p','ied-field-hint','Chọn các trường lấy từ bản Cloud đã xuất bản. Bỏ chọn một trường và xuất bản lại để dùng nội dung có sẵn của website.'),
          ...Object.entries(model.websiteFields).map(([key,field])=>checkbox('Cập nhật '+field.label.toLowerCase(),
            data.websiteFields?.includes(key) ?? false, checked=>{
              const selected=new Set(data.websiteFields ?? [])
              if(checked)selected.add(key)
              else selected.delete(key)
              data.websiteFields=[...selected]
              edit()
            }))
        ]),
        section('Cô dâu, chú rể và hai họ', [
          textField(data, 'groomBio', 'Giới thiệu chú rể', 'textarea'),
          textField(data, 'groomFamily', 'Nhà trai', 'textarea'),
          photo(data, 'groomPhoto', 'Chân dung chú rể'),
          textField(data, 'brideBio', 'Giới thiệu cô dâu', 'textarea'),
          textField(data, 'brideFamily', 'Nhà gái', 'textarea'),
          photo(data, 'bridePhoto', 'Chân dung cô dâu')
        ]),
        section('Câu chuyện tình yêu', story),
        section('Album cưới', buildAlbum()),
        section('Thời gian và địa điểm', [
          textField(data, 'date', 'Ngày cưới', 'date'),
          textField(data, 'lunar', 'Ngày âm đã xác nhận'),
          ...timeline,
          textField(data, 'venue', 'Tên sảnh tiệc'),
          textField(data, 'address', 'Địa chỉ'),
          textField(data, 'map', 'Liên kết Google Maps', 'url'),
          photo(data, 'venuePhoto', 'Ảnh địa điểm')
        ]),
        section('Mừng cưới', [
          textField(data, 'groomBank', 'Thông tin mừng cưới chú rể', 'textarea'),
          photo(data, 'groomQR', 'Ảnh QR của chú rể'),
          textField(data, 'brideBank', 'Thông tin mừng cưới cô dâu', 'textarea'),
          photo(data, 'brideQR', 'Ảnh QR của cô dâu')
        ]),
        section('Lời cảm ơn', [
          textField(data, 'thanks', 'Lời cảm ơn', 'textarea'),
          photo(data, 'endPhoto', 'Ảnh kết')
        ]),
        section('Các phần hiển thị', Object.entries(model.sections).map(([key, label]) =>
          checkbox(label, !data.hidden.includes(key), visible => {
            data.hidden = visible ? data.hidden.filter(item => item !== key) : [...data.hidden, key]
            edit()
          })
        ))
      )
      syncControls()
    }

    function acceptDraft(draft) {
      cloudDraft = draft
      data = draft.data == null
        ? (window.WEDDING_DATA ? model.useWebsite(model.sample()) : model.sample())
        : model.refresh(structuredClone(draft.data))
      initialDraft = draft.data == null
      version = draftVersion = draft.version
      enabled = draft.enabled
      blocked = false
      localSaved = false
      setDirty(false)
    }

    function bindLocalDraft() {
      localDraft = window.WeddingDrafts?.bind({
        kind: 'invitation',
        key: 'editor',
        version: 1,
        label: 'Thiệp cưới',
        meta: {},
        read: () => dirty ? { baseVersion: draftVersion, data } : null,
        restore(value) {
          if (!validLocalDraft(value, model)) throw Error('Bản nháp thiệp không hợp lệ.')
          data = value.data
          draftVersion = value.baseVersion
          blocked = draftVersion !== version
          dirty = true
          localSaved = true
        }
      })
      setDirty(dirty)
    }

    function draftStatus() {
      if (dirty && blocked) {
        status('Bản nháp trên máy chủ đã thay đổi. Bạn có thể xem lại bản trên thiết bị hoặc bỏ thay đổi trên thiết bị để tải bản mới.')
      } else if (dirty) {
        status('Đã mở lại thay đổi của thiệp trên thiết bị.')
      } else {
        status(initialDraft ? 'Thiệp mẫu đã sẵn sàng để chỉnh sửa.' : 'Đã tải bản nháp.')
      }
    }

    async function load() {
      busy = true
      syncControls()
      status('Đang tải bản nháp…')
      try {
        const draft = await (options.readDraft?.() ?? api.draft())
        if (!active) return
        if (dirty) {
          cloudDraft = draft
          enabled = draft.enabled
          version = draft.version
          blocked = draftVersion !== version
        } else {
          acceptDraft(draft)
          if (!localDraft) bindLocalDraft()
        }
        buildFields()
        renderPreview()
        draftStatus()
      } catch (error) {
        if (active) status(error.message || 'Không tải được bản nháp. Vui lòng thử lại.')
      } finally {
        busy = false
        if (active) syncControls()
      }
    }

    async function recover(error, saving, candidate, previousVersion) {
      try {
        const latest = await api.draft()
        if (!active) return
        enabled = latest.enabled
        if (saving && latest.version !== previousVersion && sameData(latest.data, candidate)) {
          localDraft?.discard()
          acceptDraft(latest)
          buildFields()
          renderPreview()
          status('Bản nháp đã được lưu. Bạn có thể tiếp tục xuất bản.')
        } else if (latest.version !== previousVersion) {
          if (dirty) {
            cloudDraft = latest
            version = latest.version
            blocked = true
            draftStatus()
          } else {
            blocked = true
            status('Bản nháp trên máy chủ đã thay đổi. Hãy tải lại bản nháp để tiếp tục.')
          }
        } else if (saving) {
          status(error.message || 'Không lưu được bản nháp. Vui lòng thử lại.')
        } else {
          status('Chưa xác nhận được kết quả xuất bản. Kiểm tra thiệp qua đường dẫn khách trước khi thử lại.', error.message ? [error.message] : [])
        }
      } catch {
        if (!active) return
        blocked = true
        status('Chưa đọc được trạng thái trên máy chủ. Nội dung đang sửa vẫn ở đây. Hãy kết nối lại rồi tải bản nháp.')
      }
    }

    async function transact(publishing) {
      if (busy || blocked || !data || (publishing && data.sample)) return
      if(publishing&&options.pending?.()){
        status('Bản nháp đang lưu. Có thể xuất bản khi thanh trạng thái báo Đã lưu.')
        return
      }
      if (publishing) {
        const errors = model.validate(data)
        if (errors.length) {
          status('Hãy kiểm tra các mục sau trước khi xuất bản.', errors)
          return
        }
        const fields=(data.websiteFields ?? []).map(key=>model.websiteFields[key].label.toLowerCase())
        if (data.albumSettings?.publish) fields.push('album cưới')
        const impact=data.website?'Thiệp website sẽ dùng nội dung và thứ tự của bản nháp này.':fields.length?'Thiệp website sẽ cập nhật '+fields.join(', ')+'.':
          'Thiệp website sẽ dùng nội dung có sẵn cho tất cả các trường.'
        if (!window.confirm('Xuất bản thiệp chính thức? '+impact)) return
      }
      busy = true
      syncControls()
      let saving = dirty || initialDraft
      const candidate = structuredClone(data)
      try {
        if (saving) {
          status('Đang lưu bản nháp…')
          const expected=options.publishVersion?.(version)??version
          const saved = !publishing&&options.saveDraft ? options.saveDraft(candidate,expected,enabled) : await api.save(candidate,expected)
          if (!active) return
          localDraft?.discard()
          acceptDraft(saved)
          buildFields()
          renderPreview()
          status(!publishing&&options.saveDraft?'Đã đưa bản nháp vào hàng đợi lưu.':'Đã lưu bản nháp.')
        }
        const savedBeforePublish=saving
        saving = false
        if (publishing) {
          status('Đang xuất bản thiệp…')
          const published = await api.publish(savedBeforePublish ? version : options.publishVersion?.(version)??version)
          if (!active) return
          enabled = published.enabled
          version = draftVersion = published.version
          options.published?.(version)
          cloudDraft = { ...cloudDraft, version, enabled }
          status(enabled ? 'Đã xuất bản. Mở bản xem của khách để kiểm tra nội dung trên website.'
            : 'Đã xuất bản. Khách sẽ thấy cập nhật khi thiệp được mở lại.')
        }
      } catch (error) {
        if (active) await recover(error, saving, candidate, version)
      } finally {
        busy = false
        if (active) syncControls()
      }
    }

    show('edit')
    load()
  }

  function canLeave() {
    return current?.canLeave() ?? true
  }

  function dispose() {
    current?.dispose()
    current = null
  }

  window.InvitationEditor = { mount, canLeave, dispose, blocksUpdate: () => current?.blocksUpdate() ?? false }
})()
