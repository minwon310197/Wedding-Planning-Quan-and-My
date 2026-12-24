// Interaction helpers shared by the seating map, planner and guest list.
// View choices belong to one browser and never change the wedding data.
const ViewPrefs = (() => {
  const key = 'wedding-view'
  let data = {}
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) data = saved
  } catch {}
  return {
    get(name, choices, fallback = choices[0]) {
      return choices.includes(data[name]) ? data[name] : fallback
    },
    set(name, value) {
      data[name] = value
      try { localStorage.setItem(key, JSON.stringify(data)) } catch {}
    }
  }
})()

const narrowView = matchMedia('(max-width: 759px)')

function appMenu(label, glyph, items, className = '') {
  const menu = dashboardElement('details', 'app-menu' + (className ? ' ' + className : ''))
  const summary = dashboardElement('summary')
  summary.innerHTML = icon(glyph)
  summary.append(dashboardElement('span', '', label))
  summary.setAttribute('aria-label', label)
  summary.title = label
  const body = dashboardElement('div', 'app-menu-body')
  body.append(...items)
  menu.append(summary, body)
  return menu
}
document.addEventListener('click', event => {
  for (const menu of document.querySelectorAll('.app-menu[open]')) {
    if (!menu.contains(event.target) || event.target.closest('.app-menu-body :is(button,a)')) menu.open = false
  }
})
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return
  for (const menu of document.querySelectorAll('.app-menu[open]')) {
    menu.open = false
    menu.querySelector('summary').focus()
  }
})

function viewSelect(label, choices, value, change) {
  const wrapper = dashboardElement('label', 'view-select')
  const select = dashboardElement('select')
  select.setAttribute('aria-label', label)
  select.append(...choices.map(([key, text]) => fieldOption(key, text)))
  select.value = value
  select.onchange = () => change(select.value)
  wrapper.append(dashboardElement('span', '', label), select)
  return wrapper
}

function filterChips(label, chips, active, choose) {
  const row = dashboardElement('div', 'view-chips')
  row.dataset.scrollPosition = 'chips-' + label
  row.setAttribute('role', 'group')
  row.setAttribute('aria-label', label)
  for (const [key, text, count, tone] of chips) {
    const chip = dashboardButton(text, 'view-chip' + (tone ? ' tone-' + tone : ''), () => {
      choose(key)
      document.querySelector('.view-chip[data-chip="' + key + '"]')?.focus({preventScroll:true})
    })
    chip.dataset.chip = key
    chip.append(dashboardElement('b', '', String(count)))
    chip.setAttribute('aria-pressed', String(key === active))
    row.append(chip)
  }
  return row
}

// Collapsible sections. A section keeps the state the user picked. Before that,
// sections open in order until `limit` rows are visible.
const sectionState = new Map()
function groupedSections(scope, groups, {limit = 14, force = false, render, lead}) {
  const root = dashboardElement('div', 'view-groups')
  let shown = 0
  for (const group of groups) {
    const id = scope + '|' + group.key
    const section = dashboardElement('details', 'view-group' + (group.tone ? ' tone-' + group.tone : ''))
    const first = shown === 0
    const automatic = !group.closed && (first || shown + group.items.length <= limit)
    section.open = force || (sectionState.get(id) ?? automatic)
    if (section.open) shown += group.items.length
    const summary = dashboardElement('summary')
    const title = dashboardElement('span', 'view-group-title', group.label)
    summary.append(title, dashboardElement('b', 'view-group-count', String(group.items.length)))
    if (group.meta) summary.append(dashboardElement('span', 'view-group-meta', group.meta))
    // Record clicks only. Setting `open` also fires a toggle event.
    summary.addEventListener('click', () => sectionState.set(id, !section.open))
    const body = dashboardElement('div', 'view-group-body')
    if (lead) body.append(lead(group))
    body.append(...group.items.map(render))
    section.dataset.section = id
    section.append(summary, body)
    root.append(section)
  }
  return root
}
function toggleSections(root) {
  const sections = [...root.querySelectorAll('.view-group')]
  const open = sections.some(section => !section.open)
  for (const section of sections) {
    section.open = open
    sectionState.set(section.dataset.section, open)
  }
}
function collectGroups(items, keyOf, labelOf = key => key) {
  const groups = new Map()
  for (const item of items) {
    const key = keyOf(item)
    if (!groups.has(key)) groups.set(key, {key, label:labelOf(key), items:[]})
    groups.get(key).items.push(item)
  }
  return [...groups.values()]
}

// One dropdown replaces the text box for category fields. The text box returns
// when the user picks "Nhập mục khác".
function presetField(field, title, choices) {
  const values = [...new Set(choices.map(value => String(value ?? '').trim()).filter(Boolean))]
  const select = dashboardElement('select', 'preset-select')
  const other = '\u0001'
  let typing = false
  select.setAttribute('aria-label', title)
  function sync() {
    const current = field.value.trim()
    const extra = current && !values.includes(current) ? [current] : []
    select.replaceChildren(fieldOption('', 'Chưa chọn'), ...[...extra, ...values].map(value => fieldOption(value)),
      fieldOption(other, '＋ Nhập mục khác…'))
    select.value = typing ? other : current
    select.hidden = field.readOnly
    field.hidden = !typing && !field.readOnly
  }
  select.addEventListener('change', event => {
    event.stopPropagation()
    typing = select.value === other
    if (!typing) field.value = select.value
    sync()
    if (typing) {
      field.focus()
      field.select() // Typing replaces the old choice.
    }
    field.dispatchEvent(new Event('input', {bubbles:true}))
  })
  field.syncPreset = sync
  field.alternate = select
  field.before(select)
  sync()
  return select
}
// Notes stay free text. The dropdown appends a common phrase.
function presetAppend(field, title, choices) {
  const select = dashboardElement('select', 'preset-append')
  select.setAttribute('aria-label', title)
  select.append(fieldOption('', '＋ ' + title), ...choices.map(value => fieldOption(value)))
  select.addEventListener('change', event => {
    event.stopPropagation()
    const value = select.value
    select.value = ''
    if (!value || field.readOnly || field.value.includes(value)) return
    field.value = [field.value.trim(), value].filter(Boolean).join(', ')
    field.dispatchEvent(new Event('input', {bubbles:true}))
  })
  field.after(select)
  return select
}
function syncPresets(root) {
  for (const field of root.querySelectorAll('input,textarea')) field.syncPreset?.()
}
function focusField(field) {
  (field.hidden && field.alternate ? field.alternate : field).focus()
}

const weddingPresets = {
  owner: ['Quân', 'My', 'Quân & My', 'Nhà trai', 'Nhà gái'],
  taskGroup: ['Lễ vật', 'Trang phục', 'Địa điểm & tiệc', 'Trang trí', 'Chụp ảnh', 'Thiệp & khách mời', 'Di chuyển', 'Chương trình', 'Giấy tờ', 'Tài chính'],
  taskStatus: ['Cần chuẩn bị', 'Đang thực hiện', 'Chờ phản hồi', 'Hoàn thành'],
  taskNote: ['Cần gọi xác nhận', 'Chờ báo giá', 'Đã đặt cọc', 'Cần hai bên gia đình duyệt', 'Kiểm tra lại trước 1 tuần'],
  costGroup: ['Nhà trai', 'Nhà gái', 'Lễ vật', 'Trang phục', 'Trang trí', 'Ăn uống', 'Chụp ảnh', 'Thiệp cưới', 'Di chuyển', 'Chương trình'],
  costNote: ['Đã đặt cọc', 'Chờ báo giá', 'Có hợp đồng', 'Thanh toán khi nhận', 'Giữ hóa đơn'],
  weddingStatus: ['Dự kiến', 'Đã chốt'],
  needs: ['Suất chay', 'Ghế trẻ em', 'Xe lăn', 'Dị ứng hải sản', 'Ngồi gần lối đi', 'Không uống rượu bia'],
  guestNote: ['Đi cùng người thân', 'Cần gọi xác nhận', 'Ở xa, cần chỗ nghỉ', 'Cần xe đưa đón', 'Đến trễ'],
  age: ['Trẻ em', 'Người lớn', 'Người lớn tuổi'],
  tableType: ['Bàn tròn', 'Bàn dài', 'Bàn VIP', 'Bàn trẻ em'],
  tableSide: ['Nhà trai', 'Nhà gái', 'Dự phòng'],
  tableNote: ['Gia đình chú rể', 'Gia đình cô dâu', 'Họ nội', 'Họ ngoại', 'Bạn thời phổ thông', 'Bạn đại học', 'Bạn thân', 'Đồng nghiệp', 'Hàng xóm', 'Khách phát sinh', 'Gần lối đi']
}
