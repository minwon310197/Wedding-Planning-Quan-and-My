const dashboardPages = {
  overview: { title: 'Tổng quan Khách & Bàn', description: 'Theo dõi lời mời, phản hồi và số ghế còn trống.' },
  guests: { title: 'Danh sách khách mời', description: 'Xem danh sách khách, tình trạng mời và phản hồi.' },
  seating: { title: 'Sơ đồ bàn tiệc', description: 'Xem vị trí bàn và chỗ ngồi trong sảnh tiệc.' },
  tables: { title: 'Danh sách bàn tiệc', description: 'Xem sức chứa, số chỗ và ghi chú của từng bàn.' }
}

const dashboardRoles = {
  viewer: 'Khách mời',
  maintainer: 'Người chỉnh sửa',
  admin: 'Quản trị viên'
}

const dashboardExtraPermissions = {
  details: 'Xem tên thật, thông tin khách mời và ghi chú bàn tiệc',
  'edit-guests': 'Thêm, sửa và xóa khách trong danh sách',
  'edit-seating': 'Xếp và đổi chỗ ngồi',
  'edit-tables': 'Thêm, sửa và xóa bàn tiệc',
  full: 'Toàn quyền kế hoạch, nhập dữ liệu và sao lưu',
  workbook: 'Xem và chỉnh sửa sổ kế hoạch, chi phí, lịch và việc cần làm',
  'invitation-editor': 'Soạn, phát hành và bật/tắt thiệp cưới online',
  'invitation-responses': 'Quản lý RSVP và duyệt lời chúc',
  admin: 'Quản lý tài khoản và thay đổi phân quyền'
}

function dashboardCan(access, key) {
  return access.configured && access.active &&
    (access.capabilities?.includes(key) ?? access.role === 'admin')
}

const invitationPage = {
  title: 'Thiệp cưới online',
  description: 'Mở thiệp cưới của Quân & My.',
  href: './thiep-cuoi.html'
}
const guestRsvpShortcut = {
  title: 'Trạng thái thiệp và RSVP',
  description: 'Mở bộ lọc thiệp và phản hồi trong danh sách khách mời.'
}
const dataShortcut = {
  title: 'Dữ liệu & Sao lưu',
  description: 'Nhập CSV, khôi phục JSON hoặc tải bản sao kế hoạch.'
}

function dashboardElement(tag, className, content) {
  const element = document.createElement(tag)
  if (className) element.className = className
  if (content) element.textContent = content
  return element
}

function dashboardButton(label, className, onClick) {
  const button = dashboardElement('button', className, label)
  button.type = 'button'
  if (onClick) button.addEventListener('click', onClick)
  return button
}

function fieldOption(value, label = value) {
  const option = dashboardElement('option', '', label)
  option.value = value
  return option
}

function fieldSuggestions(field, title, choices) {
  const select = dashboardElement('select', 'field-choices')
  select.setAttribute('aria-label', title)
  select.append(fieldOption('', title))
  const values = [...new Set(choices.map(value => String(value ?? '').trim()).filter(Boolean))]
  values.sort((a,b) => a.localeCompare(b,'vi',{numeric:true}))
  select.append(...values.map(value => fieldOption(value)))
  select.addEventListener('change', () => {
    if (!select.value || field.readOnly) return
    field.value = select.value
    select.value = ''
    field.dispatchEvent(new Event('input', {bubbles:true}))
  })
  return select
}

function timeFields(value, change) {
  const group = dashboardElement('span', 'field-time')
  const hour = dashboardElement('select')
  const minute = dashboardElement('select')
  const padTime = number => String(number).padStart(2,'0')
  for (const [select,label,length] of [[hour,'Giờ',24],[minute,'Phút',60]]) {
    select.setAttribute('aria-label',label)
    select.append(fieldOption('',label), ...Array.from({length},(_,i) => fieldOption(padTime(i))))
  }
  group.append(hour,minute)
  function setTime(text) {
    const parts = text.match(/^([01]?\d|2[0-3]):([0-5]\d)$/)
    hour.value = parts ? padTime(parts[1]) : ''
    minute.value = parts?.[2] ?? ''
  }
  group.addEventListener('change', event => {
    const value = event.target.value ? (hour.value || '00') + ':' + (minute.value || '00') : ''
    setTime(value)
    change(value)
  })
  setTime(value)
  return {group,setTime}
}

function dashboardTile(key, page, openPage) {
  const tile = page.href
    ? dashboardElement('a', 'wd-link')
    : dashboardButton('', 'wd-link', () => openPage(key))
  tile.dataset.feature = key
  if (page.href) tile.href = page.href

  const image = dashboardElement('span','wd-feature-icon')
  const glyphs={prewedding:'camera',overview:'grid',guests:'users',seating:'map',tables:'table',workbook:'check',costs:'wallet',expenses:'chart',
    rsvp:'check','invitation-responses':'message','invitation-editor':'mail',invitation:'heart',data:'data',admin:'shield'}
  image.innerHTML=icon(glyphs[key])
  const label = dashboardElement('span', 'wd-link-label')
  label.append(dashboardElement('strong', '', page.title),dashboardElement('span', '', page.description))
  tile.append(image,label,dashboardElement('span','wd-arrow','→'))
  return tile
}

function renderLaunch(host, access, openPage, mountHome, invitationStatus = () => InvitationAPI.status()) {
  const launch = dashboardElement('div', 'wd-shell')
  const hero = dashboardElement('div', 'wd-hero')
  const intro = dashboardElement('div', 'wd-intro')
  intro.append(
    dashboardElement('p', '', 'Kế hoạch tiệc cưới'),
    dashboardElement('h1', '', 'Quân & My')
  )
  hero.append(intro)
  launch.append(hero)

  const available=access.configured&&access.active
  if(!available||(!access.pages.length&&!access.capabilities?.length)){
    launch.append(dashboardElement('p','wd-empty',!access.configured
      ?'Đang chờ thiết lập chủ kế hoạch trên máy chủ.'
      :!access.active?'Quyền truy cập đã bị tạm khóa.':'Bạn chưa được cấp quyền xem dữ liệu tiệc cưới.'))
  }
  const can=key=>available&&access.pages.includes(key)
  const has=key=>dashboardCan(access,key)
  function group(title,items){
    const section=dashboardElement('section')
    section.append(dashboardElement('h2','wd-section',title))
    const links=dashboardElement('div','wd-links')
    for(const [key,page] of items)links.append(dashboardTile(key,page,openPage))
    section.append(links)
    section.hidden=!items.length
    launch.append(section)
    return {section,links}
  }
  const planning=Object.entries(dashboardPages).filter(([key])=>can(key))
  if(has('workbook'))planning.push(['workbook',{
    title:'Việc cần làm & Lịch',
    description:'Quản lý chi phí, chuyến bay, việc cần làm, ngày cưới và ghi chú.',
    art:'data'
  }])
  if(has('workbook'))planning.push(['costs',{
    title:'Danh sách chi phí',description:'Xem và cập nhật từng khoản chi.'
  }])
  if(has('workbook'))planning.push(['expenses',{
    title:'Biểu đồ chi phí',
    description:'Xem ngân sách, thanh toán và biểu đồ theo nhóm, giai đoạn.',
    art:'overview'
  },true])
  group('Kế hoạch',planning)
  const invitation=group('Thiệp và phản hồi',[
    ...(access.role==='admin'&&has('admin') ? [['prewedding',{
      title:'Đánh giá ảnh Album Prewedding',description:'So sánh ảnh gốc với từng đợt chỉnh sửa và tổng hợp góp ý cho studio.'
    }]] : []),
    ...(can('guests') ? [['rsvp',guestRsvpShortcut]] : []),
    ...(has('invitation-responses') ? [
      ['invitation-responses', {
        title:'RSVP & Lời chúc',
        description:'Xem khách xác nhận tham dự và duyệt lời chúc hiển thị lên thiệp.',
        art:'rsvp'
      }]
    ] : []),
    ...(has('invitation-editor') ? [
      ['invitation-editor', {
        title:'Trung tâm Thiệp cưới',description:'Sửa nội dung, ảnh và xem trước thiệp.'
      }]
    ] : [])
  ])
  group('Cài đặt và quản lý',[
    ...(has('full') ? [['data',dataShortcut]] : []),
    ...(has('admin') ? [['admin',{title:'Quản trị quyền truy cập',description:'Quản lý tài khoản, vai trò và các trang được phép.'}]] : [])
  ])
  host.replaceChildren(launch)
  if(has('workbook') && mountHome){
    hero.append(dashboardElement('div','app-banner-summary'))
    mountHome(hero)
  }
  invitationStatus().then(enabled=>{
    if(!enabled)return
    invitation.links.prepend(dashboardTile('invitation',invitationPage,openPage))
    invitation.section.hidden=false
  },()=>{})
  if(has('invitation-responses') && typeof InvitationAPI.adminListWishes==='function'){
    InvitationAPI.adminListWishes().then(rows=>{
      if(launch.isConnected===false||!Array.isArray(rows))return
      const pending=rows.filter(r=>r&&r.is_approved!==true).length
      setWishCount(pending)
      if(!pending)return
      const findTile=node=>{
        if(node.dataset?.feature==='invitation-responses')return node
        for(const child of node.children||[]){
          const match=findTile(child)
          if(match)return match
        }
      }
      const tile=findTile(invitation.links)
      const heading=tile?.children?.[1]?.children?.[0]
      if(heading)heading.append(dashboardElement('span','wd-pending-pill',pending+' chờ duyệt'))
    },()=>{})
  }
}

function dashboardSave(updateState, prompt, save) {
  let busy = false
  const refresh = () => {
    if (busy) button.disabled = true
    else updateState(button)
  }
  const button = dashboardButton('Lưu thay đổi', 'wd-save', async () => {
    if (!window.confirm(prompt())) return
    busy = true
    refresh()
    status.textContent = ''
    try {
      await save()
    } catch {
      status.textContent = 'Chưa lưu được thay đổi. Hãy thử lại.'
    } finally {
      busy = false
      refresh()
    }
  })
  const status = dashboardElement('span', 'wd-save-status')
  status.setAttribute('role', 'status')
  const actions = dashboardElement('div', 'wd-actions')
  actions.append(button, status)
  refresh()
  return { actions, refresh }
}

function dashboardMember(user, access, changeMember) {
  const row = dashboardElement('div', 'wd-member')
  const identity = dashboardElement('div', 'wd-identity')
  const ownAccount = user.id === access.id
  const fixed = user.root || ownAccount
  const roleName = dashboardRoles[user.role] || 'Chưa có vai trò'
  const email = user.email || 'Tài khoản chưa có email'
  identity.append(dashboardElement('strong', '', email))
  let state = user.active ? 'Đang hoạt động' : 'Đã khóa'
  if (user.root) state += ' · Quản trị gốc'
  if (ownAccount) state += ' · Tài khoản của bạn'
  identity.append(dashboardElement('small', '', state))
  row.append(identity)
  if (fixed) {
    row.append(dashboardElement('span', 'wd-role', roleName))
    return row
  }

  const controls = dashboardElement('div', 'wd-member-controls')
  const role = dashboardElement('select', 'wd-select')
  role.setAttribute('aria-label', 'Vai trò của ' + email)
  if (!Object.hasOwn(dashboardRoles, user.role)) {
    const unset = dashboardElement('option', '', roleName)
    unset.value = ''
    unset.disabled = true
    role.append(unset)
  }
  for (const [value, label] of Object.entries(dashboardRoles)) {
    const option = dashboardElement('option', '', label)
    option.value = value
    role.append(option)
  }
  role.value = Object.hasOwn(dashboardRoles, user.role) ? user.role : ''
  const active = dashboardElement('input')
  active.type = 'checkbox'
  active.checked = Boolean(user.active)
  active.setAttribute('aria-label', 'Cho phép ' + email + ' truy cập')
  const activation = dashboardElement('label', 'wd-check')
  activation.append(active, dashboardElement('span', '', 'Cho phép truy cập'))
  const updateState = button => {
    button.disabled = !role.value || (role.value === user.role && active.checked === Boolean(user.active))
  }
  const { actions, refresh } = dashboardSave(
    updateState,
    () => `Lưu quyền cho ${email} với vai trò ${dashboardRoles[role.value]}? ${active.checked ? 'Tài khoản sẽ được phép truy cập.' : 'Tài khoản sẽ bị khóa.'}`,
    async () => {
      const roleValue=role.value, enabled=active.checked
      await changeMember(user.id,roleValue,enabled)
      user.role=roleValue
      user.active=enabled
    }
  )
  controls.append(role, activation, actions)
  controls.addEventListener('change', refresh)
  row.append(controls)
  return row
}

function dashboardPermissions(role, current, changePages, available = Object.keys(dashboardPages)) {
  const group = dashboardElement('section', 'wd-permission-group')
  group.append(dashboardElement('h3', '', dashboardRoles[role]))
  if (role === 'viewer') {
    group.append(dashboardElement('p', 'wd-muted', 'Khách chỉ xem được nội dung thiệp đã công bố. Đăng nhập không mở quyền xem kế hoạch.'))
    return group
  }
  const bulk = dashboardElement('div', 'wd-actions wd-permission-bulk')
  const count = dashboardElement('span', 'wd-muted')
  count.setAttribute('role', 'status')
  group.append(bulk)
  const options = available.filter(key => Object.hasOwn(dashboardPages, key) ||
    Object.hasOwn(dashboardExtraPermissions, key)).map(key => {
    const title = dashboardPages[key]?.title ?? dashboardExtraPermissions[key]
    const input = dashboardElement('input')
    input.type = 'checkbox'
    input.value = key
    input.checked = current.includes(key)
    const label = dashboardElement('label', 'wd-check')
    label.append(input, dashboardElement('span', '', title))
    group.append(label)
    return input
  })
  const selection = () => options.filter(input => input.checked).map(input => input.value)
  function selectAll(checked) {
    for (const input of options) input.checked = checked
    refresh()
  }
  const select = dashboardButton('Chọn tất cả', 'wd-back', () => selectAll(true))
  const deselect = dashboardButton('Bỏ chọn tất cả', 'wd-back', () => selectAll(false))
  bulk.append(select, deselect, count)
  const updateState = button => {
    const selected = selection().length
    count.textContent = selected + ' / ' + options.length + ' quyền'
    select.disabled = selected === options.length
    deselect.disabled = selected === 0
    button.disabled = !options.some(input => input.checked !== current.includes(input.value))
  }
  const { actions, refresh } = dashboardSave(
    updateState,
    () => 'Lưu quyền cho Người chỉnh sửa?',
    async () => {
      const next = selection()
      current = await changePages(role, next) ?? next
    }
  )
  group.addEventListener('change', refresh)
  group.append(actions)
  return group
}

function dashboardInvitationPermission(enqueue,optimistic) {
  const group = dashboardElement('section', 'wd-permission-group wd-invitation-permission')
  const status = dashboardElement('p', 'wd-muted')
  status.setAttribute('role', 'status')
  const button = dashboardButton('', 'wd-save', async () => {
    if (enabled === undefined) return refresh()
    const next = !enabled
    if(enqueue){enqueue(next);show(next);return}
    if (!window.confirm(next ? 'Mở thiệp cưới cho mọi người có đường dẫn?' : 'Đóng quyền xem thiệp cưới online?')) return
    button.disabled = true
    status.textContent = 'Đang lưu quyền xem thiệp…'
    try {
      show(await InvitationAPI.toggle(next))
    } catch {
      await refresh('Chưa xác nhận được thay đổi. ')
    }
  })
  let enabled
  function show(value, notice = '') {
    enabled = value
    status.textContent = notice + (value ? 'Khách mời có thể mở thiệp cưới.' : 'Thiệp cưới đang đóng với khách mời.')
    button.textContent = value ? 'Ngừng cho khách xem' : 'Mở thiệp cho khách mời'
    button.disabled = false
  }
  async function refresh(notice = '') {
    button.disabled = true
    button.textContent = 'Kiểm tra lại'
    status.textContent = 'Đang kiểm tra quyền xem thiệp…'
    try {
      show(optimistic?.() ?? await InvitationAPI.status(), notice)
    } catch {
      enabled = undefined
      status.textContent = notice + 'Chưa kiểm tra được quyền xem thiệp.'
      button.disabled = false
    }
  }
  group.append(dashboardElement('h3', '', 'Thiệp cưới online'),
    dashboardElement('p', 'wd-muted', 'Quyền này áp dụng riêng cho thiệp. Nếu khách không có trang kế hoạch nào để xem, trang chủ sẽ mở thẳng thiệp khi thiệp đang bật.'),
    status, button)
  refresh()
  return group
}

function renderAdmin(host, access, data, { member, pages, back, section, responses }) {
  const admin = dashboardElement('div', 'wd-shell wd-admin')
  const heading = dashboardElement('div', 'wd-admin-heading')
  heading.append(dashboardElement('h1', '', 'Quản trị quyền truy cập'))
  admin.append(heading)
  if (!dashboardCan(access, 'admin')) {
    admin.append(dashboardElement('p', 'wd-empty', 'Bạn cần quyền quản trị để mở trang này.'))
  } else if (!data) {
    const loading = dashboardElement('p', 'wd-empty', 'Đang tải quyền truy cập…')
    loading.setAttribute('role', 'status')
    admin.append(loading)
  } else {
    const members = dashboardElement('section', 'wd-panel')
    const search = dashboardElement('input', 'wd-search')
    search.type = 'search'
    search.placeholder = 'Tìm theo email'
    search.setAttribute('aria-label', search.placeholder)
    const count = dashboardElement('span', 'wd-muted')
    count.setAttribute('role', 'status')
    members.append(dashboardElement('h2', '', 'Tài khoản'), search, count)
    if (!data.users.length) members.append(dashboardElement('p', 'wd-muted', 'Chưa có tài khoản để hiển thị.'))
    const rows = data.users.map(user => dashboardMember(user, access, member))
    members.append(...rows)
    function filterUsers() {
      const term = search.value.trim().toLowerCase()
      let matches = 0
      rows.forEach((row, i) => {
        row.hidden = !(data.users[i].email || '').toLowerCase().includes(term)
        if (!row.hidden) matches++
      })
      count.textContent = matches + ' / ' + rows.length + ' tài khoản'
    }
    search.addEventListener('input', filterUsers)
    filterUsers()

    const permissions = dashboardElement('section', 'wd-panel')
    const groups = dashboardElement('div', 'wd-permissions')
    for (const role of ['viewer', 'maintainer']) {
      groups.append(dashboardPermissions(role, data.permissions[role] || [], pages, data.available))
    }
    permissions.append(
      dashboardElement('h2', '', 'Quyền theo vai trò'),
      dashboardElement('p', 'wd-muted', 'Quyền sửa danh sách khách, xếp chỗ và sửa bàn cần bật thêm trang tương ứng.'),
      groups
    )
    if (dashboardCan(access, 'invitation-editor')) permissions.append(dashboardInvitationPermission(enabled=>queue.enqueue('invitation-enabled',{enabled}),()=>queue.latest('invitation-enabled')?.payload.enabled))
    if (responses && dashboardCan(access, 'invitation-responses')) {
      const responseGroup = dashboardElement('section', 'wd-permission-group wd-invitation-permission')
      responseGroup.append(
        dashboardElement('h3', '', 'RSVP & Lời chúc từ thiệp cưới'),
        dashboardElement('p', 'wd-muted', 'Xem danh sách khách xác nhận tham dự và duyệt/ẩn lời chúc hiển thị trên thiệp online.'),
        dashboardButton('Mở quản lý RSVP & Lời chúc →', 'wd-save', responses)
      )
      permissions.append(responseGroup)
    }
    const tabs = dashboardElement('div','wd-actions wd-tabs')
    function showUsers(show) {
      members.hidden = !show
      permissions.hidden = show
      usersTab.setAttribute('aria-pressed', String(show))
      pagesTab.setAttribute('aria-pressed', String(!show))
    }
    const usersTab = dashboardButton('Tài khoản', 'wd-back', () => showUsers(true))
    const pagesTab = dashboardButton('Phân quyền', 'wd-back', () => showUsers(false))
    tabs.append(usersTab, pagesTab)
    admin.append(tabs, members, permissions)
    showUsers(section !== 'pages')
  }
  host.replaceChildren(admin)
}
