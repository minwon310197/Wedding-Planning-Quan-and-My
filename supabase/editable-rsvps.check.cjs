'use strict'

// WEDDING_PGLITE can point to an existing PGlite package in the workspace.
// Set WEDDING_PLAYWRIGHT to its package name or path to include the browser.
// The migration chain runs in memory and the browser only uses local fixtures.
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { createServer } = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { PGlite } = require(process.env.WEDDING_PGLITE || '@electric-sql/pglite')

const repo = path.join(__dirname, '..')
const migrations = path.join(__dirname, 'migrations')
const owner = randomUUID()
const rsvpId = randomUUID()
const secret = randomUUID()
const otherId = randomUUID()
const otherSecret = randomUUID()
const yes = { guest_name: 'Khách thử', attending: true, guest_count: 3, side: 'groom', note: '', invited_as: 'Thiệp thử' }
const no = { ...yes, attending: false, guest_count: 0 }
const model = vm.runInNewContext(fs.readFileSync(path.join(repo, 'model.js'), 'utf8') + '\nModel')
const ui = vm.createContext({ window: {} })
vm.runInContext(fs.readFileSync(path.join(repo, 'invitation/responses.js'), 'utf8'), ui)

async function browserCheck(send, db) {
  const { chromium } = require(process.env.WEDDING_PLAYWRIGHT)
  const cloud = 'https://fixture.supabase.co'
  const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' }
  const server = createServer((req, res) => {
    const file = path.resolve(repo, '.' + new URL(req.url, 'http://localhost').pathname)
    if (file === path.join(repo, 'supabase-config.js')) {
      res.setHeader('Content-Type', 'text/javascript')
      return res.end('window.weddingConfig=' + JSON.stringify({ url: cloud, publishableKey: 'sb_publishable_fixture' }))
    }
    const relative = path.relative(repo, file).replaceAll(path.sep, '/')
    if (!/^(?:thiep-cuoi\.html$|(?:js|invitation|css|art|assets)\/)/.test(relative)
      || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
      return res.writeHead(404).end()
    }
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' })
    fs.createReadStream(file).pipe(res)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const base = 'http://127.0.0.1:' + server.address().port
  let browser
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.WEDDING_BROWSER_EXECUTABLE })
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    // Thiệp mở đủ hiệu ứng trên mọi máy, nên chọn sẵn mức ít chuyển động để kiểm tra chạy nhanh.
    await context.addInitScript(() => localStorage.setItem('wedding-qm:motion:v1', 'calm'))
    const requests = []
    let loseReply = true
    let rejectSubmission = false
    await context.route('**/*', route => route.request().url().startsWith(base + '/') ? route.continue() : route.abort())
    await context.route(cloud + '/**', async route => {
      const req = route.request()
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
      const action = new URL(req.url()).pathname.split('/').at(-1)
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      if (action === 'wedding_invitation_read') return route.fulfill({ headers, json: { version: 0, enabled: true, payload: null } })
      if (action === 'wedding_wishes') return route.fulfill({ headers, json: [] })
      assert.equal(action, 'wedding_invitation_submit_rsvp')
      const body = req.postDataJSON()
      requests.push(body)
      if (rejectSubmission) {
        rejectSubmission = false
        const invalid = { ...body.submission, note: 'x'.repeat(301) }
        await assert.rejects(send(body.expected_revision, invalid, body.response_id, body.edit_secret), { code: '22023' })
        return route.fulfill({ status: 400, headers, json: { code: '22023' } })
      }
      let result
      try {
        result = await send(body.expected_revision, body.submission, body.response_id, body.edit_secret)
      } catch (error) {
        if (error.code !== 'PT404') throw error
        return route.fulfill({ status: 404, headers, json: { code: error.code } })
      }
      if (loseReply) {
        loseReply = false
        return route.abort('timedout')
      }
      return route.fulfill({ headers, json: result })
    })

    const page = await context.newPage()
    page.setDefaultTimeout(6000)
    const open = () => page.locator('#openInvitation').click()
    const visit = async guest => {
      await page.goto(base + '/thiep-cuoi.html?guest=' + encodeURIComponent(guest) + '#rsvp')
      await open()
    }
    const choose = async (name, attending) => {
      await page.locator('#rsvpName').fill(name)
      const pick = (field, value) => page.locator(`#rsvpForm label:has(input[name="${field}"][value="${value}"])`).click()
      await pick('attending', attending)
      if (attending === 'yes') await pick('guests', '3')
      await pick('side', 'Nhà Trai')
      await page.locator('#rsvpForm button[type=submit]').click()
    }
    await visit('Liên kết thử A')
    await choose('Khách trùng tên', 'yes')
    await page.locator('#rsvpSend').click()
    await page.locator('#rsvpSendError').waitFor()
    assert.equal(requests.length, 1)
    await page.reload()
    await open()
    assert(await page.locator('#rsvpBack').isEnabled())
    await page.locator('#rsvpSend').click()
    await page.locator('#rsvpDone').waitFor()
    assert.deepEqual(requests[0], requests[1])
    assert.match(await page.locator('#rsvpDoneText').innerText(), /3 người/)

    await page.reload()
    await open()
    await page.locator('#rsvpEdit').click()
    await choose('Khách trùng tên', 'no')
    await page.locator('#rsvpSend').click()
    await page.locator('#rsvpDone').waitFor()
    assert.notEqual(requests[2].response_id, requests[0].response_id)
    assert.notEqual(requests[2].edit_secret, requests[0].edit_secret)
    assert.equal(requests[2].expected_revision, 0)
    await page.reload()
    await open()
    assert.match(await page.locator('#rsvpDoneText').innerText(), /Tiếc quá/)
    assert.equal(requests.length, 3)
    await db.exec('reset role')
    const { rows } = await db.query('select attending, guest_count from public.wedding_rsvps where invited_as = $1 order by created_at', ['Liên kết thử A'])
    assert.deepEqual(rows, [{ attending: true, guest_count: 3 }, { attending: false, guest_count: 0 }])
    await db.exec('set role anon')

    await visit('Liên kết thử B')
    await page.locator('#rsvpForm').waitFor()
    await choose('Khách trùng tên', 'yes')
    await page.locator('#rsvpSend').click()
    await page.locator('#rsvpDone').waitFor()
    assert.notEqual(requests[3].response_id, requests[0].response_id)
    assert.notEqual(requests[3].edit_secret, requests[0].edit_secret)
    assert.equal(requests[3].expected_revision, 0)
    await visit('Liên kết thử A')
    assert.match(await page.locator('#rsvpDoneText').innerText(), /Tiếc quá/)

    await page.evaluate(() => localStorage.setItem('wedding-qm:rsvp:v1', JSON.stringify({
      invitedAs: 'Liên kết cũ', name: 'Khách cũ', attending: 'yes', guests: 2, side: 'Nhà Trai'
    })))
    await visit('Liên kết cũ')
    await page.locator('#rsvpDone').waitFor()
    assert(await page.locator('#rsvpEdit').isVisible())
    assert.equal(requests.length, 4)

    await visit('Liên kết nhập sai')
    rejectSubmission = true
    await choose('Khách kiểm tra lỗi', 'yes')
    await page.locator('#rsvpSend').click()
    await page.getByText(/thông tin chưa hợp lệ/i).waitFor()
    await page.locator('#rsvpBack').click()
    await choose('Khách kiểm tra lỗi', 'no')
    await page.locator('#rsvpSend').click()
    await page.locator('#rsvpDone').waitFor()
    assert.notEqual(requests[4].response_id, requests[5].response_id)
    assert.equal(requests[5].expected_revision, 0)
    const otherTab = await context.newPage()
    await otherTab.goto(page.url())
    await otherTab.locator('#openInvitation').click()
    await otherTab.locator('#rsvpEdit').click()
    await otherTab.locator('#rsvpForm button[type=submit]').click()
    await page.locator('#rsvpEdit').click()
    await choose('Khách kiểm tra lỗi', 'yes')
    await page.locator('#rsvpSend').click()
    await page.locator('#rsvpDone').waitFor()
    await otherTab.locator('#rsvpSend').click()
    await otherTab.locator('#rsvpDone').waitFor()
    assert.match(await otherTab.locator('#rsvpDoneText').innerText(), /Tiếc quá/)
    assert.equal(requests.length, 8)
    assert.notEqual(requests[6].response_id, requests[7].response_id)
    await otherTab.close()

    // Previously a lost reply followed by moderator deletion left the guest stuck on PT404.
    await visit('Đã gỡ')
    loseReply = true
    await choose('Khách đã gỡ', 'no')
    await page.locator('#rsvpSend').click()
    await page.locator('#rsvpSendError').waitFor()
    const deleted = requests.at(-1).response_id
    await db.exec('reset role')
    await db.query('delete from public.wedding_rsvps where id = $1', [deleted])
    await db.exec('set role anon')
    await page.reload()
    await open()
    await page.locator('#rsvpSend').click()
    await page.locator('#rsvpDone').waitFor()
    assert.equal(requests.at(-2).response_id, deleted)
    assert.notEqual(requests.at(-1).response_id, deleted)
    await db.exec('reset role')
    assert.deepEqual((await db.query('select id from public.wedding_rsvps where invited_as = $1', ['Đã gỡ'])).rows,
      [{ id: requests.at(-1).response_id }])
    await db.exec('set role anon')

    // Older clients saved failed edits with a positive revision and locked Back.
    const oldDraft = { name: 'Khách đã gỡ', attending: 'no', guests: 0, side: 'Nhà Trai', note: '', invitedAs: 'Đã gỡ' }
    await page.evaluate(({ cloud, receipt }) => localStorage.setItem(
      'wedding-qm:rsvp:v1:receipt:' + cloud + ':Đã gỡ', JSON.stringify(receipt)
    ), { cloud, receipt: { responseId: deleted, editSecret: requests.at(-2).edit_secret, revision: 1, pending: oldDraft } })
    await page.reload()
    await open()
    await page.locator('#rsvpBack').click()
    assert.equal(await page.locator('#rsvpName').inputValue(), oldDraft.name)
    assert(await page.locator('input[name=attending][value=no]').isChecked())
    await choose(oldDraft.name, 'yes')
    await page.locator('#rsvpSend').click()
    await page.locator('#rsvpDone').waitFor()
    assert.notEqual(requests.at(-1).response_id, deleted)
    assert.equal(requests.at(-1).expected_revision, 0)
    assert.equal(requests.at(-1).submission.guest_count, 3)
    console.log('Mobile RSVP: retry after lost reply, separate confirmations, two tabs, validation recovery and deleted response passed.')
  } finally {
    if (browser) await browser.close()
    server.close()
  }
}

async function run() {
  const db = await PGlite.create()
  const result = async (expression, args = []) =>
    (await db.query('select ' + expression + ' as result', args)).rows[0].result
  const send = (revision, submission, id = rsvpId, capability = secret) =>
    result('public.wedding_invitation_submit_rsvp($1, $2, $3, $4)', [id, capability, revision, submission])
  const snapshot = () => result("public.wedding_read('full')")
  async function actor(role, id = '') {
    await db.exec('reset role')
    await result("set_config('request.jwt.claim.sub', $1, false)", [id])
    await result("set_config('request.jwt.claims', $1, false)", [JSON.stringify({ role, is_anonymous: false })])
    await db.exec('set role ' + role)
  }
  async function enabled(value) {
    await db.exec('reset role')
    await db.query('update wedding_private.invitation_state set enabled = $1 where singleton', [value])
  }
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create schema auth;
      create table auth.users (
        id uuid primary key, email text, email_confirmed_at timestamptz,
        is_anonymous boolean, deleted_at timestamptz, banned_until timestamptz
      );
      create table auth.identities (provider_id text, user_id uuid references auth.users, provider text, identity_data jsonb);
      create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable
        as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
      grant usage on schema auth to anon, authenticated, service_role;
      create schema storage;
      create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects (id uuid, bucket_id text, name text);
      alter table storage.objects enable row level security;
      create function storage.allow_only_operation(text) returns boolean language sql as $$ select false $$;
    `)
    for (const file of fs.readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
      if (file.includes('role_permissions')) {
        await db.query("insert into auth.users values ($1, 'owner@example.invalid', now(), false, null, null)", [owner])
        await db.query('insert into wedding_private.settings (owner_id) values ($1)', [owner])
      }
      await db.exec(fs.readFileSync(path.join(migrations, file), 'utf8'))
    }
    await enabled(true)
    await actor('authenticated', owner)
    const table = model.tables[0]
    const guest = {
      id: 'K001', name: 'Khách kế hoạch', side: 'Nhà trai', group: '', party: '', age: null,
      invite: 'Đã mời', rsvp: '', needs: '', notes: 'Ghi chú của quản trị viên', table: table.id, seat: 2
    }
    assert.equal(await result("public.wedding_write('full', 0, $1)", [{ guests: [guest], tables: [table], demo: false }]), 1)
    await actor('anon')
    assert.deepEqual(await send(0, yes), { revision: 1, conflict: false, record: yes })
    assert.deepEqual(await send(0, yes), { revision: 1, conflict: false, record: yes })
    await assert.rejects(send(1, no, rsvpId, otherSecret), { code: '42501' })
    await assert.rejects(db.exec("update public.wedding_rsvps set guest_name = 'Unauthenticated'"), { code: '42501' })
    await assert.rejects(db.exec("insert into public.wedding_rsvps(guest_name, attending, guest_count, side) values ('Fixture', true, 1, 'groom')"), { code: '42501' })
    await assert.rejects(db.exec('select * from wedding_private.rsvp_receipts'), { code: '42501' })

    await actor('authenticated', owner)
    assert.deepEqual(await result("public.wedding_invitation_link_rsvp($1, 1, 'K001', null, null)", [rsvpId]),
      { linked_guest_id: 'K001', linked_guest_name: guest.name })
    const linked = await snapshot()
    assert.equal(linked.version, 2)
    await actor('anon')
    assert.deepEqual(await send(1, no), { revision: 2, conflict: false, record: no })
    assert.deepEqual(await send(1, no), { revision: 2, conflict: false, record: no })
    assert.deepEqual(await send(0, yes), { revision: 2, conflict: false, record: no })
    assert.deepEqual(await send(1, { ...yes, guest_count: 2 }), { revision: 2, conflict: true, record: no })

    await actor('authenticated', owner)
    const after = await snapshot()
    assert.equal(after.version, 3)
    assert.deepEqual(after.payload, {
      ...linked.payload,
      guests: [{ ...guest, rsvp: 'Từ chối', notes: guest.notes + '\nRSVP thiệp · Đi cùng: 0' }]
    })
    const { rows } = await db.query('select * from public.wedding_rsvps')
    assert.equal(rows.length, 1)
    assert.equal(rows[0].linked_guest_id, guest.id)
    assert.equal(rows[0].linked_guest_name, guest.name)
    const stats = ui.window.InvitationResponses._computeRsvpStats(rows)
    assert.equal(stats.totalGuests, 0)
    assert.equal(stats.attendingCount, 0)
    assert.equal(stats.declinedCount, 1)

    await actor('anon')
    assert.deepEqual(await send(0, yes, otherId, otherSecret), { revision: 1, conflict: false, record: yes })
    await assert.rejects(send(1, no, otherId, secret), { code: '42501' })
    await actor('authenticated', owner)
    assert.equal(await result('(select count(*)::int from public.wedding_rsvps where guest_name = $1)', [yes.guest_name]), 2)
    await enabled(false)
    await actor('anon')
    assert.deepEqual(await send(1, no), { revision: 2, conflict: false, record: no })
    await assert.rejects(send(2, yes), { code: '42501' })
    await enabled(true)
    await actor('authenticated', owner)
    await db.query('delete from public.wedding_rsvps where id = $1', [otherId])
    await actor('anon')
    await assert.rejects(send(0, yes, otherId, otherSecret), { code: 'PT404' })
    await db.exec('reset role')
    assert.deepEqual((await db.query(
      'select revision, submission from wedding_private.rsvp_revisions where response_id = $1 order by revision', [rsvpId]
    )).rows, [{ revision: 1, submission: yes }, { revision: 2, submission: no }])
    console.log('Editable RSVP: real PostgreSQL migrations, retry/conflict, role checks, response totals, same-name responses, preserved link and seat, moderation and history passed.')
    if (process.env.WEDDING_PLAYWRIGHT) {
      await actor('anon')
      await browserCheck(send, db)
    }
  } finally {
    await db.close()
  }
}

run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
