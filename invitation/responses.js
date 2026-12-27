/*
 * Quản lý RSVP & Duyệt lời chúc từ thiệp cưới online (chỉ dành cho Quản trị viên).
 * Mọi chuỗi do khách nhập đều được gán bằng textContent để chống XSS.
 */
(function () {
  'use strict'

  let current = null

  function el(tag, className, text) {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text != null) node.textContent = text
    return node
  }

  function button(label, className, onClick) {
    const node = el('button', className, label)
    node.type = 'button'
    if (onClick) node.addEventListener('click', onClick)
    return node
  }

  function formatTime(iso) {
    if (!iso) return '—'
    const ms = Date.parse(iso)
    if (!Number.isFinite(ms)) return '—'
    try {
      return new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        dateStyle: 'short',
        timeStyle: 'short'
      }).format(new Date(ms))
    } catch {
      return new Date(ms).toLocaleString('vi-VN')
    }
  }

  const rsvpTimeFormat = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23'
  })

  function rsvpTimeElement(iso) {
    const ms = Date.parse(iso)
    if (!Number.isFinite(ms)) return el('span', '', '—')
    const time = el('time', '', rsvpTimeFormat.format(ms))
    time.dateTime = iso
    return time
  }

  function rsvpNewestFirst(a, b) {
    const aTime = Date.parse(a.created_at)
    const bTime = Date.parse(b.created_at)
    if (!Number.isFinite(aTime)) return Number.isFinite(bTime) ? 1 : 0
    if (!Number.isFinite(bTime)) return -1
    if (aTime !== bTime) return bTime - aTime
    // Postgres can return more fractional second digits than Date.parse preserves.
    const aFraction = Number('0' + (a.created_at.match(/\.\d+/)?.[0] || ''))
    const bFraction = Number('0' + (b.created_at.match(/\.\d+/)?.[0] || ''))
    return bFraction - aFraction || String(b.id).localeCompare(String(a.id))
  }

  function computeRsvpStats(rsvps) {
    let attendingCount = 0
    let declinedCount = 0
    let totalGuests = 0
    let groomGuests = 0
    let brideGuests = 0
    for (const row of rsvps) {
      if (row.attending) {
        const count = Math.max(0, Number(row.guest_count) || 0)
        attendingCount++
        totalGuests += count
        if (row.side === 'bride') brideGuests += count
        else groomGuests += count
      } else {
        declinedCount++
      }
    }
    return {
      totalResponses: rsvps.length,
      attendingCount,
      declinedCount,
      totalGuests,
      groomGuests,
      brideGuests
    }
  }

  function normalizeRsvpSearch(text) {
    return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').trim().replace(/\s+/g, ' ')
  }

  function filterRsvps(rsvps, { attendance, side, linkage, search: searchText } = {}) {
    const query = normalizeRsvpSearch(searchText)
    return rsvps.filter(row => {
      if (attendance === 'yes' && !row.attending) return false
      if (attendance === 'no' && row.attending) return false
      if (side && side !== 'all' && row.side !== side) return false
      if (linkage === 'linked' && !row.linked_guest_id) return false
      if (linkage === 'unlinked' && row.linked_guest_id) return false
      if (query) {
        const fields = [row.guest_name, row.note, row.invited_as, row.linked_guest_name, row.linked_guest_id]
        if (!fields.some(field => normalizeRsvpSearch(field).includes(query))) return false
      }
      return true
    })
  }

  function filterWishes(wishes, filterKey) {
    if (filterKey === 'pending') return wishes.filter(w => !w.is_approved)
    if (filterKey === 'approved') return wishes.filter(w => w.is_approved === true)
    return wishes
  }

  function mount(container, options = {}) {
    dispose()
    const api = options.api || window.InvitationAPI
    const pending = options.queue
    const confirmFn = options.confirm || (msg => window.confirm(msg))
    const root = el('div', 'wr-shell')
    container.replaceChildren(root)

    let active = true
    let loading = false
    let tab = 'rsvp'
    const rsvpFilters = { attendance: 'all', side: 'all', linkage: 'all', search: '' }
    let wishFilter = 'pending'
    let initializedWishFilter = false
    let rsvps = []
    let wishes = []
    let notice = ''
    let errorMessage = ''

    const heading = el('div', 'wr-heading')
    const titleWrap = el('div', 'wr-title-wrap')
    titleWrap.append(el('h1', '', 'RSVP & Lời chúc'))
    const refreshBtn = button('Làm mới', 'wr-refresh', () => load())
    heading.append(titleWrap, refreshBtn)

    const statusBar = el('p', 'wr-status')
    statusBar.setAttribute('role', 'status')
    statusBar.setAttribute('aria-live', 'polite')
    statusBar.tabIndex = -1

    const tabs = el('div', 'wr-tabs')
    tabs.setAttribute('role', 'tablist')
    tabs.setAttribute('aria-label', 'Chuyên mục quản lý thiệp')
    const rsvpTabBtn = button('', 'wr-tab', () => { tab = 'rsvp'; render() })
    rsvpTabBtn.setAttribute('role', 'tab')
    const wishTabBtn = button('', 'wr-tab', () => { tab = 'wishes'; render() })
    wishTabBtn.setAttribute('role', 'tab')
    tabs.append(rsvpTabBtn, wishTabBtn)

    const body = el('div', 'wr-body')
    root.append(heading, tabs, statusBar, body)

    function setStatus(text, isError = false) {
      notice = isError ? '' : text
      errorMessage = isError ? text : ''
      statusBar.textContent = text || ''
      statusBar.classList.toggle('is-error', isError)
    }

    function updateTabLabels() {
      const pendingWishes = wishes.filter(w => !w.is_approved).length
      rsvpTabBtn.replaceChildren(
        el('span', '', 'Phản hồi'),
        el('b', 'wr-pill', String(rsvps.length))
      )
      rsvpTabBtn.setAttribute('aria-selected', String(tab === 'rsvp'))

      wishTabBtn.replaceChildren(el('span', '', 'Duyệt lời chúc'))
      if (pendingWishes > 0) {
        wishTabBtn.append(el('b', 'wr-pill is-pending', pendingWishes + ' chờ duyệt'))
      } else {
        wishTabBtn.append(el('b', 'wr-pill', String(wishes.length)))
      }
      wishTabBtn.setAttribute('aria-selected', String(tab === 'wishes'))
    }

    function removeQueued(row, kind, name) {
      const id = pending.enqueue(kind+':'+row.id,{id:row.id,remove:true},{delay:5000,undo:true})
      if(kind==='wish')wishes=wishes.filter(item=>item.id!==row.id)
      else rsvps=rsvps.filter(item=>item.id!==row.id)
      render()
      options.undoToast('Đã xóa '+name,()=>{
        if(!pending.cancel(id))return false
        const restore=(items, compare)=>items.some(item=>item.id===row.id)?items:
          [...items,row].sort(compare)
        if(kind==='wish')wishes=restore(wishes,(a,b)=>String(b.created_at).localeCompare(String(a.created_at)))
        else rsvps=restore(rsvps,rsvpNewestFirst)
        if(active)render()
        else if(current?.reload)current.reload()
        return true
      })
    }

    function renderRsvpPanel() {
      const panel = el('section', 'wr-panel')
      const stats = computeRsvpStats(rsvps)

      const metrics = el('div', 'wr-metrics')
      const cards = [
        ['Tổng lượt gửi', String(stats.totalResponses), ''],
        ['Lượt đồng ý', String(stats.attendingCount), ''],
        ['Số người dự', String(stats.totalGuests), `Nhà trai ${stats.groomGuests} · Nhà gái ${stats.brideGuests}`],
        ['Lượt cáo lỗi', String(stats.declinedCount), '']
      ]
      for (const [label, value, sub] of cards) {
        const card = el('div', 'wr-stat')
        card.append(el('span', 'wr-stat-label', label), el('strong', 'wr-stat-value', value))
        card.append(el('small', 'wr-stat-sub', sub))
        metrics.append(card)
      }

      const toolbar = el('div', 'wr-toolbar')
      const filterGroup = el('div', 'wr-rsvp-filters')
      filterGroup.setAttribute('role', 'group')
      filterGroup.setAttribute('aria-label', 'Lọc phản hồi RSVP')
      const filters = [
        ['attendance', 'Trạng thái tham dự', [['all', 'Tất cả'], ['yes', 'Tham dự'], ['no', 'Không tham dự']]],
        ['side', 'Phía khách mời', [['all', 'Cả hai nhà'], ['groom', 'Nhà Trai'], ['bride', 'Nhà Gái']]],
        ['linkage', 'Liên kết khách mời', [['all', 'Tất cả'], ['linked', 'Đã liên kết'], ['unlinked', 'Chưa liên kết']]]
      ]
      const selects = []
      for (const [key, label, choices] of filters) {
        const field = el('label', 'wr-filter-field')
        const select = el('select')
        select.name = key
        select.setAttribute('aria-label', label)
        for (const [value, name] of choices) {
          const option = el('option', '', name)
          option.value = value
          select.append(option)
        }
        select.value = rsvpFilters[key]
        select.addEventListener('change', () => {
          rsvpFilters[key] = select.value
          renderList()
        })
        selects.push(select)
        field.append(el('span', '', label), select)
        filterGroup.append(field)
      }

      const search = el('input', 'wr-search')
      search.type = 'search'
      search.placeholder = 'Tìm theo tên, mã khách hoặc ghi chú…'
      search.setAttribute('aria-label', 'Tìm RSVP theo tên, mã khách hoặc ghi chú')
      search.value = rsvpFilters.search
      search.addEventListener('input', () => {
        rsvpFilters.search = search.value
        renderList()
      })
      const clear = button('Xóa bộ lọc', 'wr-btn-outline wr-filter-clear', () => {
        for (const select of selects) {
          rsvpFilters[select.name] = select.value = 'all'
        }
        rsvpFilters.search = search.value = ''
        search.focus({ preventScroll: true })
        renderList()
      })
      const searchGroup = el('div', 'wr-search-group')
      searchGroup.append(search, clear)
      toolbar.append(filterGroup, searchGroup)

      const listHost = el('div', 'wr-rsvp-host')
      const results = el('p', 'wr-rsvp-results')
      results.setAttribute('role', 'status')
      const listInfo = el('p', 'wr-rsvp-info', 'Tính riêng từng lượt gửi, kể cả khách gửi lại. Mới nhất trước, giờ Việt Nam.')
      panel.append(metrics, toolbar, results, listInfo, listHost)

      function sideLabel(side) {
        return side === 'bride' ? 'Nhà Gái' : 'Nhà Trai'
      }

      function removeRsvp(row, btn) {
        if(pending)return removeQueued(row,'rsvp',row.guest_name)
        if (!confirmFn(`Xóa phản hồi RSVP của "${row.guest_name}"?`)) return
        btn.disabled = true
        btn.textContent = 'Đang xóa…'
        api.adminDeleteRsvp(row.id).then(() => {
          if (!active) return
          rsvps = rsvps.filter(item => item.id !== row.id)
          setStatus('Đã xóa phản hồi RSVP của ' + row.guest_name + '.')
          render()
        }, error => {
          if (!active) return
          btn.disabled = false
          btn.textContent = 'Xóa'
          setStatus(error.message || 'Chưa xóa được phản hồi RSVP.', true)
        })
      }

      function guestLink(row) {
        return el('small', 'wr-linked-guest', 'Đã liên kết · ' + row.linked_guest_name + ' · ' + row.linked_guest_id)
      }

      function matchButton(row) {
        return button('Khớp khách mời', 'wr-btn-outline wr-match', () => {
          options.match(row, linked => {
            if (!active) return
            rsvps = rsvps.map(item => item.id === row.id ? {...item, ...linked} : item)
            setStatus('Đã liên kết RSVP với ' + linked.linked_guest_name + '.')
            render()
            statusBar.focus({preventScroll: true})
          })
        })
      }

      function locateButton(row) {
        return button('Xem chỗ', 'wr-btn-outline wr-locate', () => options.locateGuest(row))
      }

      function renderList() {
        const items = filterRsvps(rsvps, rsvpFilters)
        const filteredStats = computeRsvpStats(items)
        const summary = `${filteredStats.totalResponses} lượt gửi · ${filteredStats.totalGuests} người xác nhận tham dự`
        if (results.textContent !== summary) results.textContent = summary
        clear.disabled = rsvpFilters.attendance === 'all' && rsvpFilters.side === 'all' &&
          rsvpFilters.linkage === 'all' && !rsvpFilters.search
        if (!items.length) {
          listHost.replaceChildren(el('p', 'wr-empty', rsvps.length ? 'Không có phản hồi phù hợp bộ lọc.' : 'Chưa có phản hồi RSVP nào từ thiệp cưới.'))
          return
        }

        const tableWrap = el('div', 'wr-table-wrap')
        const table = el('table', 'wr-table')
        const thead = el('thead')
        const headRow = el('tr')
        for (const col of ['Họ tên', 'Ngày giờ gửi', 'Trạng thái', 'Số người', 'Khách phía', 'Ghi chú', '']) {
          const th = el('th', '', col)
          th.scope = 'col'
          if (col === 'Ngày giờ gửi') th.setAttribute('aria-sort', 'descending')
          headRow.append(th)
        }
        thead.append(headRow)

        const tbody = el('tbody')
        const mobileList = el('div', 'wr-mobile-list')

        for (const row of items) {
          const tr = el('tr')
          const nameCell = el('td', 'wr-name-cell')
          nameCell.append(el('strong', '', row.guest_name))
          if (row.invited_as && row.invited_as !== row.guest_name) {
            nameCell.append(el('small', '', 'Link mời: ' + row.invited_as))
          }
          if (row.linked_guest_id) nameCell.append(guestLink(row))
          const statusBadge = el('span', 'wr-badge ' + (row.attending ? 'is-yes' : 'is-no'), row.attending ? 'Tham dự' : 'Không tham dự')
          const statusCell = el('td')
          statusCell.append(statusBadge)
          const countText = row.attending ? String(row.guest_count) + ' người' : '0 người'
          const noteText = row.note || '—'
          const timeCell = el('td', 'wr-time-cell')
          timeCell.append(rsvpTimeElement(row.created_at))
          const actionCell = el('td', 'wr-action-cell')
          const delBtn = button('Xóa', 'wr-btn-danger', () => removeRsvp(row, delBtn))
          if (options.match && !loading && !row.linked_guest_id) actionCell.append(matchButton(row))
          if (typeof options.locateGuest === 'function' && row.linked_guest_id) actionCell.append(locateButton(row))
          actionCell.append(delBtn)

          tr.append(
            nameCell,
            timeCell,
            statusCell,
            el('td', '', countText),
            el('td', '', sideLabel(row.side)),
            el('td', 'wr-note-cell', noteText),
            actionCell
          )
          tbody.append(tr)

          const mCard = el('article', 'wr-card')
          const mHead = el('div', 'wr-card-head')
          mHead.append(el('strong', '', row.guest_name), el('span', 'wr-badge ' + (row.attending ? 'is-yes' : 'is-no'), row.attending ? 'Tham dự' : 'Không tham dự'))
          const mMeta = el('p', 'wr-card-meta', [sideLabel(row.side), countText].join(' · '))
          const mTime = el('p', 'wr-card-meta', 'Gửi lúc ')
          mTime.append(rsvpTimeElement(row.created_at))
          mCard.append(mHead, mMeta, mTime)
          if (row.note) mCard.append(el('p', 'wr-card-note', row.note))
          if (row.invited_as && row.invited_as !== row.guest_name) {
            mCard.append(el('small', 'wr-card-invited', 'Link mời: ' + row.invited_as))
          }
          if (row.linked_guest_id) mCard.append(guestLink(row))
          const mDel = button('Xóa', 'wr-btn-danger', () => removeRsvp(row, mDel))
          const mActions = el('div', 'wr-card-actions')
          if (options.match && !loading && !row.linked_guest_id) mActions.append(matchButton(row))
          if (typeof options.locateGuest === 'function' && row.linked_guest_id) mActions.append(locateButton(row))
          mActions.append(mDel)
          mCard.append(mActions)
          mobileList.append(mCard)
        }

        table.append(thead, tbody)
        tableWrap.append(table)
        listHost.replaceChildren(tableWrap, mobileList)
      }

      renderList()
      return panel
    }

    function renderWishesPanel() {
      const panel = el('section', 'wr-panel')
      const pendingCount = wishes.filter(w => !w.is_approved).length
      const approvedCount = wishes.filter(w => w.is_approved === true).length

      const filterGroup = el('div', 'wr-filters')
      filterGroup.setAttribute('role', 'group')
      filterGroup.setAttribute('aria-label', 'Lọc lời chúc theo trạng thái')
      for (const [key, label] of [
        ['pending', `Chờ duyệt (${pendingCount})`],
        ['approved', `Đã duyệt (${approvedCount})`],
        ['all', `Tất cả (${wishes.length})`]
      ]) {
        const pill = button(label, 'wr-filter', () => { wishFilter = key; render() })
        pill.setAttribute('aria-pressed', String(wishFilter === key))
        filterGroup.append(pill)
      }
      panel.append(filterGroup)

      const items = filterWishes(wishes, wishFilter)
      if (!items.length) {
        const emptyText = wishFilter === 'pending'
          ? 'Không có lời chúc nào đang chờ duyệt.'
          : wishFilter === 'approved'
            ? 'Chưa có lời chúc nào được duyệt hiển thị trên thiệp.'
            : 'Chưa có lời chúc nào từ thiệp cưới.'
        panel.append(el('p', 'wr-empty', emptyText))
        return panel
      }

      const list = el('div', 'wr-wish-list')
      for (const wish of items) {
        const card = el('article', 'wr-card wr-wish-card' + (wish.is_approved ? ' is-approved' : ' is-pending'))
        const head = el('div', 'wr-card-head')
        head.append(
          el('strong', '', wish.sender_name),
          el('span', 'wr-badge ' + (wish.is_approved ? 'is-yes' : 'is-wait'), wish.is_approved ? 'Đã duyệt · Hiện trên thiệp' : 'Chờ duyệt')
        )
        const metaText = 'Gửi lúc ' + formatTime(wish.created_at) + (wish.is_approved && wish.approved_at ? ' · Duyệt lúc ' + formatTime(wish.approved_at) : '')
        const actions = el('div', 'wr-card-actions')

        const toggleApproved = approved => {
          if(pending){
            pending.enqueue('wish:'+wish.id,{id:wish.id,approved})
            wishes=wishes.map(item=>item.id===wish.id?{...item,is_approved:approved,approved_at:approved?new Date().toISOString():null}:item)
            if(approved)options.celebrate?.(toggleBtn)
            return render()
          }
          toggleBtn.disabled = true
          delBtn.disabled = true
          toggleBtn.textContent = 'Đang lưu…'
          api.adminSetWishApproved(wish.id, approved).then(updated => {
            if (!active) return
            wishes = wishes.map(item => item.id === wish.id ? { ...item, ...updated } : item)
            setStatus(approved ? 'Đã duyệt hiển thị lời chúc của ' + wish.sender_name + ' lên thiệp.' : 'Đã ẩn lời chúc của ' + wish.sender_name + ' khỏi thiệp.')
            render()
          }, error => {
            if (!active) return
            toggleBtn.disabled = false
            delBtn.disabled = false
            toggleBtn.textContent = approved ? 'Duyệt hiển thị' : 'Ẩn khỏi thiệp'
            setStatus(error.message || 'Chưa cập nhật được trạng thái lời chúc.', true)
          })
        }

        const toggleBtn = wish.is_approved
          ? button('Ẩn khỏi thiệp', 'wr-btn-outline', () => toggleApproved(false))
          : button('Duyệt hiển thị', 'wr-btn-primary', () => toggleApproved(true))

        const delBtn = button('Xóa', 'wr-btn-danger', () => {
          if(pending)return removeQueued(wish,'wish',wish.sender_name)
          if (!confirmFn(`Xóa lời chúc của "${wish.sender_name}"?`)) return
          toggleBtn.disabled = true
          delBtn.disabled = true
          delBtn.textContent = 'Đang xóa…'
          api.adminDeleteWish(wish.id).then(() => {
            if (!active) return
            wishes = wishes.filter(item => item.id !== wish.id)
            setStatus('Đã xóa lời chúc của ' + wish.sender_name + '.')
            render()
          }, error => {
            if (!active) return
            toggleBtn.disabled = false
            delBtn.disabled = false
            delBtn.textContent = 'Xóa'
            setStatus(error.message || 'Chưa xóa được lời chúc.', true)
          })
        })

        actions.append(toggleBtn, delBtn)
        card.append(head, el('p', 'wr-wish-message', wish.message), el('small', 'wr-card-meta', metaText), actions)
        list.append(card)
      }
      panel.append(list)
      return panel
    }

    function render() {
      refreshBtn.disabled = loading
      updateTabLabels()
      if(!loading)options.setWishCount?.(wishes.filter(w=>!w.is_approved).length)
      if (loading && !rsvps.length && !wishes.length) {
        body.replaceChildren(el('p', 'wr-empty', 'Đang tải danh sách RSVP và lời chúc…'))
        return
      }
      if (errorMessage && !rsvps.length && !wishes.length) {
        const retryWrap = el('div', 'wr-panel wr-error-panel')
        retryWrap.append(
          el('p', 'wr-empty', errorMessage),
          button('Thử lại', 'wr-btn-primary', () => load())
        )
        body.replaceChildren(retryWrap)
        return
      }
      body.replaceChildren(tab === 'rsvp' ? renderRsvpPanel() : renderWishesPanel())
    }

    async function load() {
      if (loading) return
      loading = true
      setStatus('')
      render()
      try {
        const [nextRsvps, nextWishes] = await Promise.all([
          api.adminListRsvps(),
          api.adminListWishes()
        ])
        if (!active) return
        rsvps = Array.isArray(nextRsvps) ? [...nextRsvps].sort(rsvpNewestFirst) : []
        wishes = Array.isArray(nextWishes) ? nextWishes : []
        if(pending){
          for(const {key,payload} of pending.entries()){
            if(key.startsWith('wish:')){
              if(payload.remove)wishes=wishes.filter(item=>item.id!==payload.id)
              else wishes=wishes.map(item=>item.id===payload.id?{...item,is_approved:payload.approved}:item)
            }
            if(key.startsWith('rsvp:')&&payload.remove)rsvps=rsvps.filter(item=>item.id!==payload.id)
          }
        }
        if (!initializedWishFilter) {
          initializedWishFilter = true
          wishFilter = wishes.some(w => !w.is_approved) ? 'pending' : 'all'
        }
        setStatus(`Đã tải ${rsvps.length} phản hồi RSVP và ${wishes.length} lời chúc.`)
      } catch (error) {
        if (!active) return
        setStatus((error && error.message) || 'Chưa tải được dữ liệu RSVP & Lời chúc.', true)
      } finally {
        loading = false
        if (active) render()
      }
    }

    current = {
      reload:load,
      dispose() {
        active = false
        root.remove()
      }
    }

    load()
    return current
  }

  function dispose() {
    current?.dispose()
    current = null
  }

  window.InvitationResponses = Object.freeze({
    mount,
    dispose,
    _computeRsvpStats: computeRsvpStats,
    _filterRsvps: filterRsvps,
    _filterWishes: filterWishes
  })
})()
