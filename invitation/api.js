(function () {
  'use strict'

  const { url, publishableKey } = window.weddingConfig || {}
  const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) &&
    /^sb_publishable_[a-zA-Z0-9_-]+$/.test(publishableKey)
  const sample = { schemaVersion: 1, mode: 'sample', sample: 'default' }
  const imageExtensions = new Map([
    ['image/jpeg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp']
  ])
  const mediaId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  const bucket = 'wedding-invitation'
  const maxImageBytes = 6 * 1024 * 1024

  function adminToken() {
    let token
    try {
      token = window.sessionStorage.getItem('wedding-auth:' + url)
    } catch { /* Storage can be unavailable in private browsing. */ }
    return token
  }

  async function request(path, { method, body, contentType, prefer, admin = false, image = false, expectEmpty = false, conflictMessage } = {}) {
    if (!configured) throw Error('Chưa cấu hình Cloud cho thiệp cưới.')
    const headers = { apikey: publishableKey }
    const token = admin ? adminToken() : null
    if (token) headers.Authorization = 'Bearer ' + token
    if (contentType) headers['Content-Type'] = contentType
    if (prefer) headers.Prefer = prefer
    if (body instanceof Blob) {
      headers['x-upsert'] = 'false'
      headers['cache-control'] = 'no-store'
    }
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), body instanceof Blob ? 45000 : 15000)
    try {
      const response = await fetch(url + path, {
        method: method || (body === undefined ? 'GET' : 'POST'), headers, body,
        credentials: 'omit', cache: 'no-store', redirect: 'error',
        referrerPolicy: 'no-referrer', signal: controller.signal
      })
      if (!response.ok) {
        if (response.status === 401 && token) throw Error('Phiên đã hết hạn. Hãy đăng nhập lại.')
        if (response.status === 403) throw Error('Bạn không có quyền thực hiện thao tác này.')
        if (response.status === 429) throw Error('Quá nhiều yêu cầu. Hãy đợi rồi thử lại.')
        const details = await response.json().catch(() => null)
        if (details?.code === 'PT404') {
          const error = Error('Phản hồi cũ đã được gỡ. Bạn có thể gửi xác nhận mới.')
          error.code = details.code
          throw error
        }
        if (response.status === 404) throw Error('Chưa khởi tạo bảng RSVP/Lời chúc trên Supabase hoặc bản ghi không tồn tại.')
        if (details?.code === '40001') throw Error(conflictMessage || 'Thiệp đã thay đổi ở nơi khác. Hãy tải lại bản nháp trước khi tiếp tục.')
        const error = Error(image ? 'Không tải được ảnh thiệp.' : 'Cloud trả về lỗi ' + response.status + '.')
        error.code = details?.code
        throw error
      }
      if (image) return await response.blob()
      if (expectEmpty || response.status === 204) return null
      const raw = await response.text()
      return raw ? JSON.parse(raw) : null
    } catch (error) {
      if (error.name === 'AbortError' || error instanceof TypeError) {
        throw Error('Mất kết nối hoặc hết thời gian chờ.')
      }
      if (error instanceof SyntaxError) throw Error('Phản hồi thiệp cưới không hợp lệ.')
      throw error
    } finally {
      clearTimeout(timeout)
    }
  }

  function rpc(name, body = {}, admin = false, conflictMessage) {
    return request('/rest/v1/rpc/wedding_invitation_' + name, {
      body: JSON.stringify(body), contentType: 'application/json', admin, conflictMessage
    })
  }

  function invitation(row) {
    if (typeof row?.enabled !== 'boolean' ||
      !(row.version === null || Number.isSafeInteger(row.version) && row.version >= 0) ||
      !(row.payload === null || row.payload && typeof row.payload === 'object' && !Array.isArray(row.payload))) {
      throw Error('Phản hồi thiệp cưới không hợp lệ.')
    }
    const { version, enabled, payload } = row
    const data = payload?.schemaVersion === sample.schemaVersion &&
      payload.mode === sample.mode && payload.sample === sample.sample ? null : payload
    return { data, version: version ?? 0, enabled }
  }

  async function read() {
    if (!configured) return { data: null, version: 0, enabled: false }
    return invitation(await rpc('read'))
  }

  function cleanText(value, max) {
    return typeof value === 'string' ? value.replace(/[ \t]+/g, ' ').trim().slice(0, max) : ''
  }

  function cleanMessage(value, max) {
    return typeof value === 'string' ? value.trim().slice(0, max) : ''
  }

  function normalizeSide(value) {
    if (value === 'bride' || value === 'Nhà Gái' || value === 'Nhà gái') return 'bride'
    return 'groom'
  }

  function requireUuid(id) {
    if (typeof id !== 'string' || !uuidPattern.test(id)) throw Error('Mã bản ghi không hợp lệ.')
    return id
  }

  window.InvitationAPI = Object.freeze({
    configured,
    read,
    async status() {
      return (await read()).enabled
    },
    async draft() {
      return invitation(await rpc('draft', {}, true))
    },
    async save(data, version) {
      return invitation(await rpc('save', { expected_version: version, payload: data ?? sample }, true))
    },
    async publish(version) {
      return invitation(await rpc('publish', { expected_version: version }, true))
    },
    async toggle(enabled) {
      if (typeof enabled !== 'boolean') throw Error('Trạng thái thiệp không hợp lệ.')
      const result = await rpc('set_enabled', { enabled }, true)
      if (typeof result !== 'boolean') throw Error('Phản hồi thiệp cưới không hợp lệ.')
      return result
    },
    async submitRsvp(input, receipt) {
      const guest_name = cleanText(input && input.guest_name, 80)
      if (!guest_name) throw Error('Bạn vui lòng cho chúng mình biết tên nhé.')
      const attending = Boolean(input && input.attending)
      const guest_count = attending ? Math.min(10, Math.max(1, parseInt(input && input.guest_count, 10) || 1)) : 0
      const side = normalizeSide(input && input.side)
      const note = cleanMessage(input && input.note, 300)
      const invited_as = cleanText(input && input.invited_as, 60)
      if (!Number.isSafeInteger(receipt?.revision) || receipt.revision < 0) {
        throw Error('Phiên xác nhận RSVP không hợp lệ.')
      }
      const result = await rpc('submit_rsvp', {
        response_id: requireUuid(receipt.responseId),
        edit_secret: requireUuid(receipt.editSecret),
        expected_revision: receipt.revision,
        submission: { guest_name, attending, guest_count, side, note, invited_as }
      })
      const record = result?.record
      if (!Number.isSafeInteger(result?.revision) || result.revision < 1 ||
        typeof result.conflict !== 'boolean' || typeof record?.guest_name !== 'string' ||
        typeof record.attending !== 'boolean' || typeof record.guest_count !== 'number' ||
        !['groom', 'bride'].includes(record.side) || typeof record.note !== 'string' ||
        typeof record.invited_as !== 'string') {
        throw Error('Phản hồi RSVP không hợp lệ.')
      }
      return result
    },
    async listApprovedWishes(limit = 60) {
      const capped = Math.min(100, Math.max(1, parseInt(limit, 10) || 60))
      const rows = await request(
        '/rest/v1/wedding_wishes?select=id,sender_name,message,approved_at,created_at&is_approved=eq.true&order=created_at.desc&limit=' + capped
      )
      if (!Array.isArray(rows)) throw Error('Phản hồi lời chúc không hợp lệ.')
      return rows.map(row => ({
        id: row.id,
        name: cleanText(row.sender_name, 60),
        message: cleanMessage(row.message, 500),
        approvedAt: row.approved_at || null,
        createdAt: row.created_at || null
      }))
    },
    async submitWish(input) {
      const sender_name = cleanText(input && input.sender_name, 60)
      const message = cleanMessage(input && input.message, 500)
      if (!sender_name || !message) throw Error('Bạn điền tên và lời chúc giúp chúng mình nhé.')
      await request('/rest/v1/wedding_wishes', {
        method: 'POST',
        body: JSON.stringify({ sender_name, message, is_approved: false }),
        contentType: 'application/json',
        prefer: 'return=minimal',
        expectEmpty: true
      })
      return { ok: true, published: false }
    },
    async adminListRsvps() {
      const pageSize = 500
      const path = '/rest/v1/wedding_rsvps?select=id,guest_name,attending,guest_count,side,note,invited_as,created_at,linked_guest_id,linked_guest_name&order=created_at.desc,id.desc&limit=' + pageSize
      const rows = []
      let cursor = ''
      for (;;) {
        const page = await request(path + cursor, { admin: true })
        if (!Array.isArray(page)) throw Error('Phản hồi RSVP không hợp lệ.')
        rows.push(...page)
        if (page.length < pageSize) return rows
        // Page from the last row so new confirmations cannot shift older pages.
        const last = page[page.length - 1]
        const time = encodeURIComponent(last.created_at)
        const next = `&or=(created_at.lt.${time},and(created_at.eq.${time},id.lt.${requireUuid(last.id)}))`
        if (next === cursor) throw Error('Không tải được trang phản hồi RSVP tiếp theo.')
        cursor = next
      }
    },
    async adminLinkRsvp(id, version, { guestId = null, name = null, side = null }) {
      const result = await rpc('link_rsvp', {
        response_id: requireUuid(id), expected_version: version, target_guest_id: guestId,
        new_guest_name: name, new_guest_side: side
      }, true, 'Danh sách khách đã thay đổi. Hãy đóng và mở lại để chọn theo danh sách mới nhất.')
      if (typeof result?.linked_guest_id !== 'string' || typeof result.linked_guest_name !== 'string') {
        throw Error('Phản hồi liên kết khách mời không hợp lệ.')
      }
      return result
    },
    async adminDeleteRsvp(id) {
      const safeId = requireUuid(id)
      await request('/rest/v1/wedding_rsvps?id=eq.' + encodeURIComponent(safeId), {
        method: 'DELETE',
        admin: true,
        prefer: 'return=minimal',
        expectEmpty: true
      })
      return { ok: true }
    },
    async adminListWishes() {
      const rows = await request(
        '/rest/v1/wedding_wishes?select=id,sender_name,message,is_approved,approved_at,created_at&order=created_at.desc&limit=500',
        { admin: true }
      )
      if (!Array.isArray(rows)) throw Error('Phản hồi lời chúc không hợp lệ.')
      return rows
    },
    async adminSetWishApproved(id, approved) {
      const safeId = requireUuid(id)
      if (typeof approved !== 'boolean') throw Error('Trạng thái duyệt không hợp lệ.')
      const rows = await request('/rest/v1/wedding_wishes?id=eq.' + encodeURIComponent(safeId), {
        method: 'PATCH',
        body: JSON.stringify({ is_approved: approved }),
        contentType: 'application/json',
        prefer: 'return=representation',
        admin: true
      })
      if (!Array.isArray(rows) || rows.length !== 1) {
        throw Error('Không tìm thấy lời chúc hoặc không có quyền cập nhật.')
      }
      return rows[0]
    },
    async adminDeleteWish(id) {
      const safeId = requireUuid(id)
      await request('/rest/v1/wedding_wishes?id=eq.' + encodeURIComponent(safeId), {
        method: 'DELETE',
        admin: true,
        prefer: 'return=minimal',
        expectEmpty: true
      })
      return { ok: true }
    },
    async upload(file) {
      const extension = imageExtensions.get(file?.type)
      if (!(file instanceof Blob) || !extension || file.size === 0 || file.size > maxImageBytes) {
        throw Error('Chọn ảnh JPG, PNG hoặc WebP tối đa 6 MiB.')
      }
      const id = crypto.randomUUID() + '.' + extension
      await request('/storage/v1/object/' + bucket + '/' + id, {
        body: file, contentType: file.type, admin: true
      })
      return id
    },
    async media(id, admin = false) {
      if (typeof id !== 'string' || !mediaId.test(id)) throw Error('Mã ảnh thiệp không hợp lệ.')
      const blob = await request('/storage/v1/object/authenticated/' + bucket + '/' + id, { admin, image: true })
      if (!imageExtensions.has(blob.type)) throw Error('Định dạng ảnh thiệp không hợp lệ.')
      return URL.createObjectURL(blob)
    }
  })
})()
