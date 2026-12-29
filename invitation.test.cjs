const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const context = { window:{} }
vm.runInNewContext(fs.readFileSync('invitation/model.js','utf8'),context)
const model=context.window.InvitationModel

test('default sample has every photo, a valid schedule and no payment data',async()=>{
  const data=model.sample()
  assert.equal(model.validate(data).length,0)
  assert.equal(data.sample,true)
  for(const key of ['groomQR','brideQR','groomBank','brideBank']) assert.equal(data[key],'')
  for(const id of [data.cover,data.groomPhoto,data.bridePhoto,data.endPhoto,data.venuePhoto,
    ...data.story.map(s=>s.image),...data.album]){
    assert.ok(fs.statSync(await model.image(id)).size>0)
  }
})

test('publication catches invalid dates, backwards schedules and misleading map links',()=>{
  const data=model.sample()
  data.date='2027-02-29'
  data.timeline.reverse()
  data.map='https://maps.google.com.invalid/maps'
  assert.equal(model.validate(data).length,3)
  assert.ok(model.validMap('https://maps.app.goo.gl/example'))
  assert.equal(model.validate(model.sample()).length,0)
})

test('untouched former sample sentences are refreshed while edited ones stay',()=>{
  const scope={window:{},structuredClone}
  for(const file of ['js/wedding-data.js','invitation/model.js']) vm.runInNewContext(fs.readFileSync(file,'utf8'),scope)
  const site=scope.window.WEDDING_DATA
  const model=scope.window.InvitationModel
  const published={...model.sample(),sample:false,website:model.useWebsite(model.sample()).website}
  const part=(data,id)=>data.website.find(item=>item.id===id)
  part(published,'rsvp').title='Bạn sẽ đến chứ?'
  part(published,'cover').fields.eyebrow='Tựa do chủ thiệp viết'
  published.story[0].title='Ngày đầu gặp nhau'
  published.story[1].text='Lời kể do chủ thiệp viết.'
  const fresh=model.refresh(published)
  assert.equal(part(fresh,'rsvp').title,model.siteSections.rsvp[1])
  assert.equal(part(fresh,'cover').fields.eyebrow,'Tựa do chủ thiệp viết')
  assert.equal(fresh.story[0].title,site.story[0].title)
  assert.equal(fresh.story[1].text,'Lời kể do chủ thiệp viết.')
  assert.equal(published.story[0].title,'Ngày đầu gặp nhau')
  const draft=model.sample()
  assert.equal(model.refresh(draft),draft)
})

test('opening a published invitation in the editor matches what guests see',()=>{
  const scope={window:{},structuredClone}
  for(const file of ['js/wedding-data.js','invitation/model.js']) vm.runInNewContext(fs.readFileSync(file,'utf8'),scope)
  const site=scope.window.WEDDING_DATA
  const model=scope.window.InvitationModel
  const part=(data,id)=>data.website.find(item=>item.id===id)

  const published=model.useWebsite(model.sample())
  assert.equal(part(published,'gift').visible,false)
  assert.ok(published.website.every(item=>item.visible===(item.id!=='gift')))
  Object.assign(published,{groomFamily:model.sample().groomFamily,brideFamily:'Ông Nam và bà Hoa'})
  part(published,'cover').fields.eyebrow='We’re getting married'
  part(published,'cover').fields.envelopeTitle='Thiệp mời cưới'
  part(published,'date').fields.eyebrow='Save the date'
  part(published,'rsvp').fields.eyebrow='RSVP'
  published.story[0].title='Lần đầu gặp nhau'
  const fresh=model.refresh(published)
  for(const id of ['cover','date','rsvp']) assert.equal(part(fresh,id).fields.eyebrow,'')
  assert.equal(part(fresh,'cover').fields.envelopeTitle,'Thiệp mời cưới')
  assert.equal(fresh.groomFamily,'')
  assert.equal(fresh.brideFamily,'Ông Nam và bà Hoa')
  assert.equal(fresh.story[0].title,site.story[0].title)
  assert.equal(part(fresh,'gift').visible,false)

  // Mốc xếp lại thì ảnh đi theo tên, mốc đổi tên thì giữ ảnh của vị trí đó.
  const [first,second,...rest]=site.story
  assert.equal(model.storyDefault([second,first,...rest],0),second)
  assert.equal(model.storyDefault([{title:'Tên khác'},second,...rest],0),first)
  assert.equal(model.storyDefault([...site.story,{title:'Mốc mới'}],site.story.length),undefined)
})

test('website publication requires explicitly selected visible official text',()=>{
  const data={...model.sample(),sample:false,hidden:['gift'],websiteFields:['greeting']}
  assert.deepEqual([...model.validate(data)],[])
  assert.equal(model.validate({...data,sample:true}).length,1)
  assert.equal(model.validate({...data,greeting:'   '}).length,1)
  assert.equal(model.validate({...data,hidden:['gift','greeting']}).length,1)
  assert.equal(model.validate({...data,websiteFields:['date']}).length,1)
  assert.equal(model.validate({...data,websiteFields:['greeting','greeting']}).length,1)
  assert.deepEqual([...model.validate({...data,websiteFields:[]})],[])
})

class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase()
    this.children = []
    this.events = {}
    this.dataset = {}
    this.classList = { toggle() {} }
  }
  append(...children) { this.children.push(...children) }
  replaceChildren(...children) { this.children = children }
  setAttribute() {}
  addEventListener(name, handler) { this.events[name] = handler }
  querySelector() { return null }
  focus() {}
  remove() {}
  find(predicate) {
    if (predicate(this)) return this
    for (const child of this.children) {
      const match = child.find(predicate)
      if (match) return match
    }
  }
}

test('invitation edits survive remount and an intervening cloud update blocks saving', async () => {
  const container = new Element('div')
  let version = 2
  let cached
  let saves = 0
  const window = {
    InvitationAPI: {
      async draft() { return { data: null, enabled: false, version } },
      async save(data, baseVersion) {
        assert.equal(baseVersion, version)
        saves++
        return { data, enabled: false, version: ++version }
      }
    },
    InvitationRender: { mount() {} },
    WeddingDrafts: {
      bind({ read, restore }) {
        if (cached) restore(structuredClone(cached))
        return {
          capture() { cached = structuredClone(read()); return true },
          discard() { cached = null; return true },
          dispose() {}
        }
      }
    },
    setTimeout() {},
    clearTimeout() {},
    addEventListener() {},
    removeEventListener() {},
    confirm() { return true }
  }
  const editorContext = vm.createContext({
    window, structuredClone, document: { createElement: tag => new Element(tag) }
  })
  for (const file of ['dashboard.js', 'invitation/model.js', 'invitation/editor.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), editorContext)
  }
  const mount = async () => {
    window.InvitationEditor.mount(container)
    await new Promise(resolve => setImmediate(resolve))
  }
  const field = () => container.find(el => el.tagName === 'INPUT' && el.type === 'text')
  const action = text => container.find(el => el.tagName === 'BUTTON' && el.textContent === text)

  await mount()
  field().value = 'Tên đang sửa'
  field().events.input()
  assert.equal(cached.data.groom, 'Tên đang sửa')
  await mount()
  assert.equal(field().value, 'Tên đang sửa')
  assert.equal(action('Lưu nháp').disabled, false)
  assert.equal(action('Xuất bản thiệp').disabled, true)
  await action('Lưu nháp').events.click()
  assert.equal(saves, 1)
  assert.equal(cached, null)

  field().value = 'Thay đổi tiếp theo'
  field().events.input()
  version++
  await mount()
  assert.equal(field().value, 'Thay đổi tiếp theo')
  assert.equal(action('Lưu nháp').disabled, true)
  assert.equal(action('Xuất bản thiệp').disabled, true)
  assert.equal(saves, 1)
  action('Bỏ thay đổi trên thiết bị').events.click()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(cached, null)
  assert.equal(field().value, 'Quân')
})

test('WeddingMusic calls audio.play synchronously and pauses immediately when volume is read-only or hidden', () => {
  const listeners = {}
  let plays = 0
  let pauses = 0
  let rafCalls = 0
  let fixedVolume = 1
  class FakeAudio {
    constructor() { this.loop = false; this.preload = '' }
    get volume() { return fixedVolume }
    set volume(_) { /* iOS Safari: volume is read-only */ }
    addEventListener() {}
    removeAttribute() {}
    load() {}
    play() { plays++; return Promise.resolve() }
    pause() { pauses++ }
  }
  const doc = {
    hidden: false,
    addEventListener(name, fn) { listeners[name] = fn }
  }
  const win = {
    Audio: FakeAudio,
    AudioContext: undefined,
    webkitAudioContext: undefined
  }
  const musicCtx = vm.createContext({
    window: win,
    document: doc,
    Audio: FakeAudio,
    requestAnimationFrame() { rafCalls++; return rafCalls },
    cancelAnimationFrame() {},
    performance: { now: () => 0 }
  })
  for (const file of ['js/wedding-data.js', 'js/music.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), musicCtx)
  }
  win.WeddingMusic.init(win.WEDDING_DATA.integrations.musicUrl)
  win.WeddingMusic.toggle()
  assert.equal(plays, 1)
  assert.equal(win.WeddingMusic.playing, true)
  win.WeddingMusic.toggle()
  assert.equal(pauses, 1)
  assert.equal(rafCalls, 0)
  assert.equal(win.WeddingMusic.playing, false)
  win.WeddingMusic.play()
  assert.equal(plays, 2)
  doc.hidden = true
  listeners.visibilitychange()
  assert.equal(pauses, 2)
  assert.equal(win.WeddingMusic.playing, false)
})

test('InvitationAPI handles Supabase RSVP, unapproved wishes, approved list and admin moderation', async () => {
  const calls = []
  const token = 'admin-jwt-token'
  const idA = '11111111-1111-4111-8111-111111111111'
  const idB = '22222222-2222-4222-8222-222222222222'
  const config = { url: 'https://proj.supabase.co', publishableKey: 'sb_publishable_test' }
  const fetchMock = async (url, opts) => {
    calls.push({ url, method: opts.method, headers: opts.headers, body: opts.body })
    if (opts.method === 'POST' && url.endsWith('/rpc/wedding_invitation_submit_rsvp')) {
      const { submission } = JSON.parse(opts.body)
      return { ok: true, status: 200, text: async () => JSON.stringify({ revision: 1, conflict: false, record: submission }) }
    }
    if (opts.method === 'POST' && url.includes('/wedding_wishes')) return { ok: true, status: 201, text: async () => '' }
    if (opts.method === 'GET' && url.includes('/wedding_wishes?select=id,sender_name,message,approved_at')) {
      return { ok: true, status: 200, text: async () => JSON.stringify([{ id: idA, sender_name: 'Lan', message: 'Chúc mừng!', approved_at: '2026-12-21T00:00:00Z', created_at: '2026-12-21T00:00:00Z' }]) }
    }
    if (opts.method === 'GET' && url.includes('/wedding_rsvps?')) {
      return { ok: true, status: 200, text: async () => JSON.stringify([{ id: idB, guest_name: 'Minh', attending: true, guest_count: 2, side: 'groom', note: '', invited_as: '', created_at: '2026-12-21T00:00:00Z' }]) }
    }
    if (opts.method === 'GET' && url.includes('/wedding_wishes?select=id,sender_name,message,is_approved')) {
      return { ok: true, status: 200, text: async () => JSON.stringify([{ id: idA, sender_name: 'Lan', message: 'Chúc mừng!', is_approved: false, approved_at: null, created_at: '2026-12-21T00:00:00Z' }]) }
    }
    if (opts.method === 'PATCH' && url.includes('/wedding_wishes?id=eq.' + idA)) {
      const parsed = JSON.parse(opts.body)
      return { ok: true, status: 200, text: async () => JSON.stringify([{ id: idA, is_approved: parsed.is_approved }]) }
    }
    if (opts.method === 'DELETE') return { ok: true, status: 204, text: async () => '' }
    return { ok: false, status: 500, json: async () => ({}) }
  }
  const apiCtx = vm.createContext({
    window: {
      weddingConfig: config,
      sessionStorage: { getItem: key => key === 'wedding-auth:' + config.url ? token : null }
    },
    fetch: fetchMock,
    AbortController,
    setTimeout,
    clearTimeout,
    Blob,
    crypto: { randomUUID: () => idA },
    URL
  })
  vm.runInContext(fs.readFileSync('invitation/api.js', 'utf8'), apiCtx)
  const api = apiCtx.window.InvitationAPI
  assert.equal(api.configured, true)

  const receipt = { responseId: idA, editSecret: idB, revision: 0 }
  const created = await api.submitRsvp(
    { guest_name: '  Anh Minh ', attending: true, guest_count: 3, side: 'Nhà Gái', note: '1 chay', invited_as: 'Anh Minh' },
    receipt
  )
  assert.equal(created.revision, 1)
  assert.equal(created.record.guest_count, 3)
  assert.equal(calls[0].method, 'POST')
  assert.equal(calls[0].headers.Authorization, undefined)
  assert.deepEqual(JSON.parse(calls[0].body), {
    response_id: idA,
    edit_secret: idB,
    expected_revision: 0,
    submission: {
      guest_name: 'Anh Minh',
      attending: true,
      guest_count: 3,
      side: 'bride',
      note: '1 chay',
      invited_as: 'Anh Minh'
    }
  })

  await api.submitWish({ sender_name: 'Chị Lan', message: 'Trăm năm hạnh phúc' })
  assert.equal(calls[1].headers.Prefer, 'return=minimal')
  assert.deepEqual(JSON.parse(calls[1].body), {
    sender_name: 'Chị Lan',
    message: 'Trăm năm hạnh phúc',
    is_approved: false
  })

  const approved = await api.listApprovedWishes()
  assert(calls[2].url.includes('is_approved=eq.true'))
  assert.equal(approved.length, 1)
  assert.equal(approved[0].name, 'Lan')

  const rsvps = await api.adminListRsvps()
  assert.equal(calls[3].headers.Authorization, 'Bearer ' + token)
  assert.equal(rsvps.length, 1)

  const wishes = await api.adminListWishes()
  assert.equal(calls[4].headers.Authorization, 'Bearer ' + token)
  assert.equal(wishes[0].is_approved, false)

  const patched = await api.adminSetWishApproved(idA, true)
  assert.equal(calls[5].method, 'PATCH')
  assert.equal(calls[5].headers.Prefer, 'return=representation')
  assert.equal(patched.is_approved, true)

  await api.adminDeleteRsvp(idB)
  await api.adminDeleteWish(idA)
  assert.equal(calls[6].method, 'DELETE')
  assert.equal(calls[7].method, 'DELETE')

  await assert.rejects(api.adminDeleteRsvp('not-a-uuid'), /không hợp lệ/)
  await assert.rejects(api.adminSetWishApproved(idA, 'yes'), /không hợp lệ/)

  // Same name and timestamp across a page boundary must not hide a response.
  const time = '2026-12-27T22:04:05.123456+00:00'
  const batch = Array.from({ length: 501 }, (_, i) => ({
    id: '00000000-0000-4000-8000-' + String(501 - i).padStart(12, '0'),
    created_at: time, guest_name: 'Anh Minh'
  }))
  let pages = 0
  apiCtx.fetch = async (url, opts) => {
    const params = new URL(url).searchParams
    assert.equal(opts.headers.Authorization, 'Bearer ' + token)
    assert.equal(params.get('order'), 'created_at.desc,id.desc')
    assert.equal(params.get('or'), pages === 0 ? null :
      `(created_at.lt.${time},and(created_at.eq.${time},id.lt.${batch[499].id}))`)
    const rows = pages++ === 0 ? batch.slice(0, 500) : batch.slice(500)
    return { ok: true, status: 200, text: async () => JSON.stringify(rows) }
  }
  const all = await api.adminListRsvps()
  assert.deepEqual(Array.from(all, row => row.id), batch.map(row => row.id))
})

test('InvitationResponses computes stats and filters RSVPs and wishes accurately', () => {
  const ctx = vm.createContext({ window: {} })
  vm.runInContext(fs.readFileSync('invitation/responses.js', 'utf8'), ctx)
  const mod = ctx.window.InvitationResponses
  const rsvps = [
    { id: '1', guest_name: 'An', attending: true, guest_count: 2, side: 'groom', note: 'ăn chay' },
    { id: '2', guest_name: 'Bình', attending: true, guest_count: 4, side: 'bride', linked_guest_id: 'K02' },
    { id: '3', guest_name: 'Chi', attending: false, guest_count: 0, side: 'bride', note: 'bận công tác' },
    { id: '4', guest_name: 'Bình', attending: true, guest_count: 1, side: 'bride', linked_guest_id: 'K02' }
  ]
  const stats = mod._computeRsvpStats(rsvps)
  assert.deepEqual({ ...stats }, {
    totalResponses: 4,
    attendingCount: 3,
    declinedCount: 1,
    totalGuests: 7,
    groomGuests: 2,
    brideGuests: 5
  })
  function ids(filters) {
    return Array.from(mod._filterRsvps(rsvps, filters), row => row.id)
  }
  assert.deepEqual(ids({ attendance: 'yes', side: 'bride', linkage: 'linked', search: 'k02' }), ['2', '4'])
  assert.deepEqual(ids({ attendance: 'no', side: 'bride', linkage: 'unlinked' }), ['3'])
  assert.deepEqual(ids({ side: 'groom', search: 'chay' }), ['1'])
  assert.deepEqual(ids({ side: 'bride', search: 'chay' }), [])

  const wishes = [
    { id: 'w1', is_approved: false },
    { id: 'w2', is_approved: true },
    { id: 'w3', is_approved: false }
  ]
  assert.equal(mod._filterWishes(wishes, 'pending').length, 2)
  assert.equal(mod._filterWishes(wishes, 'approved').length, 1)
  assert.equal(mod._filterWishes(wishes, 'all').length, 3)
})

test('RSVP admin shows every matching submission newest first in Vietnam time and deletes by request ID', async () => {
  const container = new Element('div')
  const ctx = vm.createContext({ window: {}, document: { createElement: tag => new Element(tag) } })
  vm.runInContext(fs.readFileSync('invitation/responses.js', 'utf8'), ctx)
  const older = { id: 'previous', guest_name: 'Đặng Mỹ', attending: false, side: 'bride', created_at: '2026-12-28T22:00:00+07:00' }
  const newer = { id: 'recent', guest_name: 'Đặng Mỹ', attending: true, side: 'bride', linked_guest_id: 'K02', linked_guest_name: 'Đặng Mỹ', guest_count: 2, created_at: '2026-12-28T17:01:09Z' }
  const another = { id: 'different', guest_name: 'Bình', attending: true, side: 'groom', guest_count: 1, created_at: '2026-12-28T16:00:00Z' }
  let removed
  let undo
  const located = []
  ctx.window.InvitationResponses.mount(container, {
    api: {
      async adminListRsvps() { return [older, another, newer] },
      async adminListWishes() { return [] }
    },
    queue: {
      entries() { return [] },
      enqueue(key, payload) {
        removed = { key, ...payload }
        return 4
      },
      cancel(id) { return id === 4 }
    },
    undoToast(message, callback) { undo = callback },
    locateGuest(row) { located.push(row.id) }
  })
  await new Promise(resolve => setImmediate(resolve))

  const findTag = tag => node => node.tagName === tag
  const time = row => row.find(findTag('TIME'))
  const action = label => node => node.tagName === 'BUTTON' && node.textContent === label
  const results = () => container.find(node => node.className === 'wr-rsvp-results').textContent
  function select(name, value) {
    const field = container.find(node => node.tagName === 'SELECT' && node.name === name)
    field.value = value
    field.events.change()
  }
  const mobileRows = () => container.find(node => node.className === 'wr-mobile-list').children
  const desktopRows = () => container.find(findTag('TBODY')).children
  assert.equal(mobileRows().length, 3)
  assert.equal(results(), '3 lượt gửi · 3 người xác nhận tham dự')
  const search = container.find(findTag('INPUT'))
  search.value = '  dang   my  '
  search.events.input()

  for (const rows of [mobileRows(), desktopRows()]) {
    assert.equal(rows.length, 2)
    assert.deepEqual(rows.map(row => time(row).dateTime), [newer.created_at, older.created_at])
    assert.match(time(rows[0]).textContent, /00:01:09/)
    assert.match(time(rows[0]).textContent, /29\/12\/2026/)
    rows[0].find(action('Xem chỗ')).events.click()
    assert.equal(rows[1].find(action('Xem chỗ')), undefined)
  }
  assert.deepEqual(located, [newer.id, newer.id])
  assert.equal(results(), '2 lượt gửi · 2 người xác nhận tham dự')
  select('attendance', 'yes')
  select('side', 'bride')
  select('linkage', 'linked')
  assert.deepEqual(mobileRows().map(row => time(row).dateTime), [newer.created_at])
  assert.equal(results(), '1 lượt gửi · 2 người xác nhận tham dự')
  select('linkage', 'unlinked')
  assert.equal(results(), '0 lượt gửi · 0 người xác nhận tham dự')
  container.find(action('Xóa bộ lọc')).events.click()
  assert.equal(search.value, '')
  assert.equal(results(), '3 lượt gửi · 3 người xác nhận tham dự')
  search.value = 'dang my'
  search.events.input()
  mobileRows()[0].find(action('Xóa')).events.click()
  assert.deepEqual(removed, { key: 'rsvp:recent', id: newer.id, remove: true })
  assert.deepEqual(mobileRows().map(row => time(row).dateTime), [older.created_at])
  assert.equal(results(), '1 lượt gửi · 0 người xác nhận tham dự')
  assert.equal(undo(), true)
  assert.deepEqual(mobileRows().map(row => time(row).dateTime), [newer.created_at, older.created_at])
  assert.equal(results(), '2 lượt gửi · 2 người xác nhận tham dự')
})

test('RSVP and wishes migration enforces RLS policies and default unapproved wishes', () => {
  const sql = fs.readFileSync('supabase/migrations/20261221143000_rsvp_wishes.sql', 'utf8')
  assert.match(sql, /create table public\.wedding_rsvps/i)
  assert.match(sql, /create table public\.wedding_wishes/i)
  assert.match(sql, /alter table public\.wedding_rsvps enable row level security/i)
  assert.match(sql, /alter table public\.wedding_wishes enable row level security/i)
  assert.match(sql, /grant insert \(guest_name, attending, guest_count, side, note, invited_as\) on table public\.wedding_rsvps to anon, authenticated/i)
  assert.doesNotMatch(sql, /grant select[^;]*wedding_rsvps[^;]*anon/i)
  assert.match(sql, /is_approved = false[\s\S]*approved_at is null/i)
  assert.match(sql, /using \(is_approved = true\)/i)
  assert.match(sql, /wedding_private\.is_active_admin\(\)/i)
  assert.match(sql, /notify pgrst, 'reload schema'/i)
})

test('refresh clears untouched legacy story heading while keeping custom edits', () => {
  const scope = { window: {}, structuredClone }
  for (const file of ['js/wedding-data.js', 'invitation/model.js']) {
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), scope)
  }
  const m = scope.window.InvitationModel
  const part = (data, id) => data.website.find(item => item.id === id)
  const published = { ...m.sample(), sample: false, website: m.useWebsite(m.sample()).website }
  part(published, 'story').title = 'Chuyện chúng mình'
  part(published, 'story').fields.eyebrow = 'Love story'
  const cleared = m.refresh(published)
  assert.equal(part(cleared, 'story').title, 'Love story')
  assert.equal(part(cleared, 'story').fields.eyebrow, '')

  part(published, 'story').fields.eyebrow = 'Hành trình'
  const clearedAlt = m.refresh(published)
  assert.equal(part(clearedAlt, 'story').fields.eyebrow, '')

  part(published, 'story').title = 'Kỷ niệm của Quân và My'
  part(published, 'story').fields.eyebrow = 'Tự đặt'
  const kept = m.refresh(published)
  assert.equal(part(kept, 'story').title, 'Kỷ niệm của Quân và My')
  assert.equal(part(kept, 'story').fields.eyebrow, 'Tự đặt')
})

test('a published five-milestone story folds into the four chapters without losing custom edits', () => {
  const scope = { window: {}, structuredClone }
  for (const file of ['js/wedding-data.js', 'invitation/model.js']) {
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), scope)
  }
  const m = scope.window.InvitationModel, site = scope.window.WEDDING_DATA
  const names = ['Làm quen', 'Cầu hôn', 'Đính hôn', 'PreWedding']
  assert.deepEqual([...site.story.map(chapter => chapter.title)], names)
  const old = [
    ['Lần đầu hẹn hò', 'Hẹn một lần, rồi hẹn thêm nhiều lần nữa.', ''],
    ['Những chuyến đi', 'Đi nhiều nơi, ăn nhiều món, chụp rất nhiều ảnh.', ''],
    ['Lời cầu hôn', 'Hôm đó trời mưa nhẹ.', ''],
    ['Lễ đính hôn', 'Cùng gia đình hai bên.', 'site:eng-13'],
    ['Chụp ảnh cưới', 'Ở studio và ngoài vườn.', 'site:pre-01']
  ].map(([title, text, image]) => ({ title, text, image }))
  const published = { ...m.sample(), sample: false, website: m.useWebsite(m.sample()).website, story: old }
  const heading = published.website.find(part => part.id === 'story')
  heading.title = ''
  const fresh = m.refresh(published)
  assert.deepEqual([...fresh.story.map(chapter => chapter.title)], names)
  assert.equal(fresh.story[0].text, site.story[0].text)
  assert.equal(fresh.story[1].text, 'Hôm đó trời mưa nhẹ.')
  assert.ok(fresh.story.every(chapter => chapter.image === ''))
  assert.equal(fresh.website.find(part => part.id === 'story').title, 'Love story')
  assert.equal(JSON.stringify(m.refresh(fresh)), JSON.stringify(fresh))

  // Mốc đã đổi tên vẫn là một chương riêng, và ảnh do chủ thiệp chọn được giữ lại.
  old[1].title = 'Về quê ăn Tết'
  old[2].image = 'site:pre-05'
  const kept = m.refresh({ ...published, story: old })
  assert.deepEqual([...kept.story.map(chapter => chapter.title)], ['Làm quen', 'Về quê ăn Tết', ...names.slice(1)])
  assert.equal(kept.story[2].image, 'site:pre-05')
})

test('every chapter has a cover, real files and tidy gallery rows', () => {
  const scope = { addEventListener() {}, window: { matchMedia: () => ({ matches: false, addEventListener() {} }) }, document: { querySelector: () => null, querySelectorAll: () => [] } }
  for (const file of ['js/wedding-data.js', 'js/photo-viewer.js', 'js/love-story.js']) {
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), scope)
  }
  const { story } = scope.window.WEDDING_DATA, { split } = scope.window.LoveStory
  const seen = new Set()
  for (const chapter of story) {
    assert.ok(chapter.items.some(item => item.src === chapter.image), chapter.title)
    assert.ok(fs.existsSync(chapter.image.replace(/\.webp$/, '-sau.webp')), 'Bản đồ gần xa của ảnh bìa ' + chapter.title)
    for (const item of chapter.items) {
      assert.ok(!seen.has(item.src), item.src)
      seen.add(item.src)
      assert.ok(item.ratio > .3 && item.ratio < 3, item.src)
      for (const file of [item.src, item.thumb, item.loop].filter(Boolean)) assert.ok(fs.existsSync(file), file)
    }
    for (const [width, gap, target, most] of [[352, 7, 210, 3], [1240, 16, 380, 6]]) {
      const rows = split(chapter.items, width, gap, target, most)
      assert.deepEqual([...rows.flat()], [...chapter.items])
      assert.ok(rows.every(row => row.length <= most))
    }
  }
  assert.equal(story.flatMap(chapter => chapter.items).filter(item => item.sound).length, 1)
})

test('Pre-wedding collection partitions all 30 unique photos into three outfit concepts', () => {
  const scope = { window: {} }
  vm.runInNewContext(fs.readFileSync('js/wedding-data.js', 'utf8'), scope)
  const pre = scope.window.WEDDING_DATA.collections[0]
  assert.equal(pre.title, 'Pre-wedding')
  assert.equal(pre.layout, 'concepts')
  assert.equal(pre.photos.length, 30)
  const ids = pre.photos.map(photo => photo.src.split('/').pop().replace(/\.webp$/, ''))
  assert.equal(new Set(ids).size, 30)
  for (let i = 1; i <= 30; i++) {
    assert.ok(ids.includes('pre-' + String(i).padStart(2, '0')), 'missing pre-' + i)
  }
  const byConcept = [0, 1, 2].map(c => pre.photos.filter(p => p.concept === c).map(p => p.src.split('/').pop().replace(/\.webp$/, '')))
  assert.equal(byConcept[0].length, 11)
  assert.equal(byConcept[1].length, 8)
  assert.equal(byConcept[2].length, 11)
  assert.ok(byConcept[0].includes('pre-12'))
  assert.ok(byConcept[2].includes('pre-13'))
  assert.deepEqual(
    [...byConcept[1].sort()],
    ['pre-02', 'pre-04', 'pre-07', 'pre-08', 'pre-16', 'pre-17', 'pre-29', 'pre-30']
  )
})
