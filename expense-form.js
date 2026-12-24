function polishExpenseEditor({editor, fields, controls, stagePicker, stage, number, adding, heading, submit, remove, sheet}) {
  const el = dashboardElement
  const labels = [
    'Nhóm chi', 'Hạng mục', 'Dự kiến', 'Thực tế', 'Đã trả', 'Còn lại',
    '', 'Phụ trách', 'Người chi trả', 'Số cũ (tham khảo)', 'Ghi chú'
  ]
  const stageField = stagePicker.parentElement
  const context = editor.querySelector('.ww-editor-context')
  const preview = fields.querySelector('.ww-preview')
  const actions = editor.querySelector('.ww-edit-actions')
  const error = editor.querySelector('.ww-edit-error')
  const identity = el('div', 'we-editor-identity')
  const amounts = el('div', 'we-editor-amounts')
  const money = el('section', 'we-editor-money')
  const advanced = el('details', 'we-editor-advanced')
  const secondary = el('div', 'we-editor-secondary')
  const metadata = el('details', 'we-editor-meta')
  const footer = el('div', 'we-editor-footer')
  const cards = []
  let metadataCount = 0

  editor.classList.add('we-editor')
  heading.textContent = adding ? 'Thêm khoản chi' : 'Sửa khoản chi'
  context.textContent = sheet.title
  submit.textContent = 'Lưu khoản chi'
  remove.textContent = 'Xóa khoản chi'
  footer.append(error, actions)
  editor.querySelector('form').append(footer)

  controls.forEach(({value, note, link, extra}, index) => {
    const wrapper = value.parentElement
    cards.push(wrapper.parentElement)
    const labelText = [...wrapper.childNodes].find(node => node.nodeType === Node.TEXT_NODE)
    const fallback = labelText.textContent.replace(/^[A-Z]+ · /, '')
    const label = labels[index] || fallback
    labelText.textContent = label
    const calculated = wrapper.querySelector('.ww-auto')
    if (calculated) {
      calculated.textContent = 'Tự tính'
      wrapper.append(calculated)
    }
    value.dataset.expenseLabel = label
    extra.querySelector('summary').textContent = label
    note.parentElement.firstChild.textContent = 'Ghi chú ô'
    link.parentElement.firstChild.textContent = 'Liên kết'
    if (note.value || link.value) metadataCount++
    metadata.append(extra)
  })

  const [group, item, ...amountControls] = controls
  group.value.placeholder = 'VD: Trang phục'
  item.value.placeholder = 'VD: Thuê áo cưới'
  controls[10].value.placeholder = 'Thêm thông tin cần nhớ…'
  controls[10].value.rows = 2
  amountControls.slice(0, 3).forEach(({value}) => {
    if (!value.readOnly) value.placeholder = 'VD: 12tr'
  })

  const groups = sheet.rows
    .filter((row, index) => WeddingCosts.phase(sheet.rowNumbers?.[index] ?? index + 1, row) >= 0)
    .map(row => row[0]?.v)
    .filter(name => name?.trim())
  presetField(group.value,'Chọn nhóm chi',[...weddingPresets.costGroup,...groups])

  function updateStage() {
    const label = WeddingCosts.section(stagePicker.value) === 0 ? 'Tình trạng' : 'Hạn thanh toán'
    const field = controls[6].value
    field.parentElement.firstChild.textContent = label
    field.dataset.expenseLabel = label
    controls[6].extra.querySelector('summary').textContent = label
  }
  stagePicker.addEventListener('change', updateStage)
  updateStage()

  cards[1].classList.add('we-editor-item')
  stageField.classList.add('we-editor-stage')
  stagePicker.setAttribute('aria-label', 'Giai đoạn')
  identity.append(cards[1], cards[0], stageField)
  amounts.append(...cards.slice(2, 5))
  money.append(el('h3', '', 'Số tiền (₫)'), amounts, preview)
  metadata.prepend(el('summary', '', `Ghi chú và liên kết từng ô${metadataCount ? ` (${metadataCount})` : ''}`))
  secondary.append(...cards.slice(5, 10), ...cards.slice(11))
  advanced.append(el('summary', '', 'Thông tin bổ sung'), secondary, metadata)
  fields.replaceChildren(identity, money, cards[10], advanced)
}
