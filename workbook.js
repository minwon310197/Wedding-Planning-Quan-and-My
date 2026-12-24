function workbookColumn(index) {
  let label = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    label = String.fromCharCode(65 + (n - 1) % 26) + label
  }
  return label
}

function workbookDate(value) {
  const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!match) return false
  const [, day, month, year] = match.map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function previewTaskDeadline(sheets, rule, milestone) {
  const calendar=sheets[3]
  const read=(sheet,number,column)=>planCalendarDate(sheet?.rows[sheet.rowNumbers?.indexOf(number) ?? number-1]?.[column]?.v)
  const bride=read(calendar,5,2)
  const groom=read(calendar,6,2)
  const shoot=calendar?.rows[calendar.rowNumbers?.indexOf(7) ?? 6]?.[0]?.autoShoot!==false && bride
    ? offsetPlanDate(bride,-3) : read(calendar,7,2)
  const first=bride && groom ? (bride<=groom?bride:groom) : bride||groom
  const last=bride && groom ? (bride>=groom?bride:groom) : bride||groom
  const anchor={engagement:read(sheets[0],1,1),bride,groom,shoot,shared:first,after:last}[milestone]
  return anchor && Number.isInteger(rule.months) && Number.isInteger(rule.days)
    ? formatPlanDate(offsetPlanDate(anchor,rule.months,rule.days)) : ''
}

function workbookDatePicker(field, title, {year = '', preserveText = false} = {}) {
  const label = dashboardElement('label', 'ww-picker', title)
  const picker = dashboardElement('input')
  picker.type = 'date'
  picker.setAttribute('aria-label',title)
  const spelled=dashboardElement('small','ww-date-spelled')
  label.replaceChildren(dashboardElement('span','',title),picker,spelled)
  // A plain date needs one control. Text such as "Trước 20/12" keeps its box.
  let typing = false
  const freeText = dashboardButton('Ghi bằng chữ','ww-date-text',()=>{typing=true;refresh();field.focus()})
  label.append(freeText)
  field.alternate = picker
  const datePattern = /\b(\d{1,2})\/([0-9]{1,2})(?:\/(\d{4}))?\b/
  function refresh() {
    label.hidden = field.readOnly
    const plain = !field.value.trim() || field.value.trim().replace(datePattern,'') === ''
    if (!plain) typing = true
    field.hidden = !field.readOnly && !typing
    label.classList.toggle('is-only',field.hidden)
    freeText.hidden = !preserveText || !field.hidden
    const parts = field.value.match(datePattern)
    picker.value = parts && (parts[3] || year)
      ? [parts[3] || year, parts[2].padStart(2,'0'), parts[1].padStart(2,'0')].join('-') : ''
    // Browsers show the picker in their own locale, so spell out day/month/year.
    spelled.textContent = picker.value ? new Date(picker.value+'T00:00Z').toLocaleDateString('vi-VN',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}) : ''
  }
  picker.addEventListener('change', () => {
    const value = picker.value.split('-').reverse().join('/')
    if(!preserveText)field.value=value
    else if(datePattern.test(field.value))field.value=field.value.replace(datePattern,value).trim()
    else if(value)field.value=[value,field.value.trim()].filter(Boolean).join(' · ')
    field.dispatchEvent(new Event('input', {bubbles:true}))
  })
  field.parentElement.after(label)
  field.addEventListener('input',refresh)
  refresh()
  return refresh
}

function workbookTimePicker(field, withEnd) {
  const panel = dashboardElement('div','ww-picker')
  const range = /^((?:[01]?\d|2[0-3]):[0-5]\d)\b(?:\s*[–—-]\s*((?:[01]?\d|2[0-3]):[0-5]\d)\b)?/
  function update(value, end) {
    const original = field.value.trim()
    const times = original.match(range)
    const first = end ? times?.[1] : value
    const last = end ? value : times?.[2]
    const detail = (times ? original.slice(times[0].length).replace(/^\s*•\s*/, '') : original).trim()
    field.value = [first ? first + (last ? '–' + last : '') : '', detail].filter(Boolean).join(' • ')
    field.dispatchEvent(new Event('input', {bubbles:true}))
  }
  const start = timeFields('',value=>update(value,false))
  const end = withEnd ? timeFields('',value=>update(value,true)) : null
  for (const [picker,title] of [[start,withEnd?'Giờ bắt đầu':'Chọn giờ'],[end,'Giờ kết thúc']]) {
    if(!picker)continue
    picker.group.setAttribute('role','group')
    picker.group.setAttribute('aria-label',title)
    panel.append(dashboardElement('span','',title),picker.group)
  }
  function refresh() {
    const times = field.value.trim().match(range)
    start.setTime(times?.[1] || '')
    end?.setTime(times?.[2] || '')
    end?.group.querySelectorAll('select').forEach(select=>{select.disabled=!times?.[1]})
  }
  field.parentElement.after(panel)
  field.addEventListener('input',refresh)
  refresh()
  return refresh
}

function workbookLink(raw) {
  if (!raw || !/^https?:\/\//i.test(raw)) return null
  try {
    const url = new URL(raw)
    if (!url.username && !url.password) return url.href
  } catch {}
  return null
}

function workbookCell(cell, rowHeader) {
  const node = dashboardElement(rowHeader ? 'th' : 'td')
  if (rowHeader) node.scope = 'col'
  if (!cell) return node

  const link = workbookLink(cell.h)
  if (link) {
    const anchor = dashboardElement('a', '', cell.v || 'Mở liên kết')
    anchor.href = link
    anchor.target = '_blank'
    anchor.rel = 'noopener noreferrer'
    node.append(anchor)
  } else {
    node.textContent = cell.v
  }
  if (cell.n) {
    const note = dashboardElement('details', 'ww-note')
    note.append(
      dashboardElement('summary', '', 'Ghi chú'),
      dashboardElement('p', '', cell.n)
    )
    node.append(note)
  }
  return node
}

function renderWorkbookFrame(host, back, message, retry) {
  const frame = dashboardElement('div', 'ww')
  const mast = dashboardElement('div', 'ww-mast')
  const heading = dashboardElement('h1', '', 'Sổ kế hoạch cưới')
  heading.tabIndex = -1
  mast.append(
    dashboardButton('← Trang chủ', 'ww-back', back),
    heading
  )
  frame.append(mast)
  if (message) {
    const status = dashboardElement('div', 'ww-message')
    const text = dashboardElement('p', '', message)
    text.setAttribute('role', 'status')
    status.append(text)
    if (retry) status.append(dashboardButton('Thử lại', 'wd-back', retry))
    frame.append(status)
  }
  host.replaceChildren(frame)
  heading.focus({preventScroll:true})
  return frame
}

function renderWorkbook(host, book, {back, load, save, expenses, opened, initialSheet=0, focusNumber, plan, resume}) {
  let {sheets, version} = book
  const costs = WeddingCosts
  WeddingStages.use(sheets)
  const linked = sheets[0]?.title === 'Bảng chi tiêu' && sheets[1]?.title.startsWith('Lịch trình bay')
  const lastSourceRow = [84,61,45,6,102,55,58,18,39,40,29,11,39,12,51,16,21,23,68]
  const frame = renderWorkbookFrame(host, back, sheets.length ? '' : 'Chưa có bảng kế hoạch.')
  if (linked && expenses) frame.querySelector('.ww-mast').append(dashboardButton('Tổng quan chi phí','wc-open',expenses))
  if (!sheets.length) return

  const layout = dashboardElement('div', 'ww-layout')
  const index = dashboardElement('div', 'ww-index')
  index.setAttribute('aria-label', 'Danh mục bảng')
  const mobile = dashboardElement('label', 'ww-mobile', 'Chọn bảng')
  const picker = dashboardElement('select')
  mobile.append(picker)
  const panel = dashboardElement('section', 'ww-panel')
  panel.setAttribute('aria-labelledby', 'ww-title')
  const toolbar = dashboardElement('div', 'ww-toolbar')
  const title = dashboardElement('h2')
  title.id = 'ww-title'
  title.tabIndex = -1
  const tools = dashboardElement('div', 'ww-tools')
  const add = dashboardButton('+ Thêm dòng', 'ww-primary', () => editRow(-1))
  const reload = dashboardButton('Làm mới', 'wd-back', () => reloadBook())
  const find = dashboardElement('label', 'ww-find', 'Tìm trong bảng')
  const search = dashboardElement('input')
  search.type = 'search'
  search.placeholder = 'Tìm…'
  search.title = 'Tìm nội dung, ghi chú'
  find.append(search)
  tools.append(reload, add)
  toolbar.append(title, find, tools)
  const notice = dashboardElement('p', 'ww-change')
  notice.setAttribute('role', 'status')
  notice.hidden = true
  const totals = dashboardElement('p', 'ww-totals', 'Các ô công thức tự tính khi lưu. Để trống nếu chưa biết số tiền, nhập 0 nếu đã xác nhận bằng 0.')
  const provenance=dashboardElement('p','ww-totals ww-provenance')
  const grid = dashboardElement('div', 'ww-grid')
  const status = dashboardElement('p', 'ww-count')
  status.setAttribute('role', 'status')
  const footer = dashboardElement('div', 'ww-footer')
  const paging = dashboardElement('div', 'ww-paging')
  const previous = dashboardButton('← Trước', 'wd-back', () => changePage(-1))
  const next = dashboardButton('Sau →', 'wd-back', () => changePage(1))
  paging.append(previous, next)
  footer.append(paging)
  panel.append(toolbar, provenance, totals, grid, footer, notice)
  layout.append(mobile, index, panel)
  frame.append(layout)
  const choice={mode:'all',group:'',owner:'',pay:'all'}
  const expandedCosts=new Set()
  const arrange={
    2:ViewPrefs.get('tasks.arrange',WeddingTasks.arrangements.map(([key])=>key)),
    0:ViewPrefs.get('costs.arrange',ExpenseList.arrangements.map(([key])=>key))
  }
  const milestoneFilter=WeddingStages.picker(plan?.key||'all','Mọi giai đoạn')
  milestoneFilter.onchange=()=>{choice.group=choice.owner='';refresh(true)}
  function hasFilters() {
    return Boolean(search.value.trim() || (listView() && (
      active===0 && (stages.value!=='all' || choice.pay!=='all') ||
      active===2 && (choice.mode!=='all' || choice.group || choice.owner || milestoneFilter.value!=='all')
    )))
  }
  function resetFilters() {
    search.value=''
    stages.value='all'
    choice.mode=choice.pay='all'
    choice.group=choice.owner=''
    milestoneFilter.value='all'
    refresh(true)
    search.focus({preventScroll:true})
  }
  const tripCost=dashboardButton('+ Khoản chi','wp-switch',()=>editRow(-1,'cost'))
  let raw = false
  const strip = dashboardElement('div','wp-strip')
  const filters = dashboardElement('div','view-filters')
  const viewbar = dashboardElement('div','view-bar')
  const arrangeHost = dashboardElement('div','view-arrange')
  const collapse = dashboardButton('Mở / thu gọn','view-collapse',()=>toggleSections(grid))
  const stages=WeddingStages.picker('all','Mọi giai đoạn')
  stages.setAttribute('aria-label','Giai đoạn')
  stages.onchange=()=>refresh(true)
  const groupFilter=dashboardElement('select')
  groupFilter.setAttribute('aria-label','Lọc nhóm công việc')
  groupFilter.onchange=()=>{choice.group=groupFilter.value;refresh(true)}
  const ownerFilter=dashboardElement('select')
  ownerFilter.setAttribute('aria-label','Lọc người phụ trách')
  ownerFilter.onchange=()=>{choice.owner=ownerFilter.value;refresh(true)}
  const filterToggle=dashboardButton('Lọc','view-filter-toggle',()=>{
    filterToggle.setAttribute('aria-expanded',String(panel.classList.toggle('filters-open')))
  })
  filterToggle.setAttribute('aria-expanded','false')
  const switchView=dashboardButton('Bảng gốc','wp-switch',()=>{ raw=!raw; refresh(true) })
  const clearFilters=dashboardButton('Xóa bộ lọc','wp-switch view-clear',resetFilters)
  const picked=new Set()
  let picking=false
  const pickToggle=dashboardButton('Chọn nhiều','wp-switch view-pick',()=>setPicking(!picking))
  const pickCount=dashboardElement('strong','batch-count')
  pickCount.setAttribute('role','status')
  const pickAll=dashboardButton('','wp-switch',()=>{
    const all=entries.every(entry=>picked.has(entry.number))
    selection.set(entries.map(entry=>entry.number),!all)
  })
  const pickEdit=dashboardButton('Sửa hàng loạt','ww-primary',editPicked)
  const pickRemove=dashboardButton('Xóa','ww-danger',removePicked)
  const pickBar=dashboardElement('div','app-bulk batch-bar')
  pickBar.setAttribute('role','group')
  pickBar.setAttribute('aria-label','Thao tác với các mục đã chọn')
  pickBar.append(pickCount,pickAll,pickEdit,pickRemove,dashboardButton('Xong','wd-back',()=>setPicking(false)))
  const selection={
    has:number=>picked.has(number),
    set(numbers,on){
      for(const number of numbers)on?picked.add(number):picked.delete(number)
      showPicked()
    }
  }
  viewbar.append(status,pickToggle,arrangeHost,collapse)
  grid.before(filters,viewbar)
  if(linked){
    frame.classList.add('wp-planner')
    find.after(filterToggle)
    reload.className=switchView.className='app-menu-item'
    const manage=dashboardButton('Quản lý giai đoạn','app-menu-item',manageStages)
    tools.replaceChildren(tripCost,add,appMenu('Tùy chọn khác','more',[manage,switchView,reload],'icon-only'))
    panel.append(pickBar)
    panel.before(strip)
  }
  const listView=()=>linked && !raw && (active===0 || active===2)

  grid.before(notice)
  // Sections replace paging in the grouped lists.
  const pageSize = () => listView() && arrange[active]!=='manual' ? Math.max(1,entries.length) : 100
  let active = 0
  let page = 0
  let entries = []
  let rowsBeforeFilter = 0
  let width = 0
  let refreshing = false
  let saving = false
  let requiredVersion = null
  let disposeEditor
  let disposeWorkbook = () => disposeEditor?.()
  const buttons = []

  function notify(text) {
    notice.textContent = text
    notice.hidden = !text
  }

  async function reloadBook() {
    if (refreshing) return false
    refreshing = true
    reload.disabled = true
    notify('Đang tải phiên bản mới nhất…')
    try {
      const snapshot = await load()
      if (!frame.isConnected) return false
      if (requiredVersion !== null && snapshot.version < requiredVersion) {
        throw Error('Máy chủ chưa trả về phiên bản vừa lưu.')
      }
      if (snapshot.sheets.length !== sheets.length ||
        snapshot.sheets.some((sheet, i) => sheet.title !== sheets[i].title)) {
        disposeWorkbook()
        disposeWorkbook = renderWorkbook(host, snapshot, {back, load, save, expenses, opened, initialSheet:active})
        return true
      }
      sheets = snapshot.sheets
      version = snapshot.version
      requiredVersion = null
      refresh()
      notify('Đã tải phiên bản mới nhất.')
      return true
    } catch (error) {
      notify(requiredVersion === null ? error.message :
        'Đã lưu thay đổi. Chưa tải được lịch mới. Bấm Làm mới để tiếp tục chỉnh sửa.')
      return false
    } finally {
      refreshing = false
      reload.disabled = saving
    }
  }

  function canWrite() {
    const calendarGuard = linked && typeof workbookDateGuard === 'function' && workbookDateGuard()
    if (calendarGuard) {
      notify(calendarGuard)
      return false
    }
    if (requiredVersion !== null) {
      notify('Đã lưu thay đổi. Bấm Làm mới để tiếp tục chỉnh sửa.')
      return false
    }
    return !refreshing && !saving
  }

  function applySavedWorkbook(next, savedVersion) {
    sheets = next
    version = savedVersion
    refresh()
    return true
  }

  function setPicking(on) {
    picking=on
    picked.clear()
    refresh()
    if(!on)pickToggle.focus({preventScroll:true})
  }
  function showPicked() {
    const numbers=entries.map(entry=>entry.number)
    const hidden=[...picked].filter(number=>!numbers.includes(number)).length
    pickBar.hidden=!picking || !listView()
    pickToggle.hidden=!listView()
    pickToggle.textContent=picking?'Thoát chọn':'Chọn nhiều'
    pickToggle.setAttribute('aria-pressed',String(picking))
    pickCount.textContent='Đã chọn '+picked.size+(hidden?' ('+hidden+' đang ẩn do bộ lọc)':'')
    pickAll.textContent=numbers.length && numbers.every(selection.has)?'Bỏ chọn tất cả':'Chọn tất cả ('+numbers.length+')'
    pickAll.disabled=!numbers.length
    pickEdit.disabled=pickRemove.disabled=!picked.size
    for(const node of grid.querySelectorAll('.is-pickable,.batch-group'))node.pick()
  }
  function recalculate(book,sheetIndex) {
    if(sheetIndex===2)WeddingTasks.renumber(book[2])
    else renumberSheet(book[sheetIndex])
    costs.calculate(book,sheetIndex)
  }
  async function saveBatch(next,numbers,label,derivedDates=false) {
    if(!canWrite())throw Error(notice.textContent||'Hãy đợi thao tác trước hoàn tất.')
    const before=sheets, sheetIndex=active
    recalculate(next,sheetIndex)
    saving=true
    reload.disabled=true
    try{
      const saved=await save({sheets:next,version,derivedDates,undo:{
        label,
        restore(current){
          const restored=WeddingBatch.restore(before,next,sheetIndex,numbers,current)
          recalculate(restored,sheetIndex)
          return restored
        },
        refresh(snapshot){if(frame.isConnected)applySavedWorkbook(snapshot.sheets,snapshot.version)}
      }})
      if(saved===null)throw Error('Dữ liệu đã đổi. Hãy đóng cửa sổ này và bấm Làm mới.')
      if(!frame.isConnected)return
      sheets=next
      version=saved
      setPicking(false)
    }finally{saving=false;reload.disabled=false}
  }
  function openDialog({dialog,heading}) {
    const release=()=>dialog.remove()
    disposeEditor=release
    dialog.addEventListener('close',()=>{
      if(disposeEditor===release)disposeEditor=undefined
      release()
    },{once:true})
    frame.append(dialog)
    dialog.showModal()
    heading.focus()
  }
  function editPicked() {
    if(!picked.size || !canWrite() || disposeEditor)return
    const numbers=[...picked], unit=active===0?' khoản chi':' việc'
    openDialog(WeddingBatch.open({sheets,active,numbers,async save(changes){
      const result=WeddingBatch.apply(sheets,active,numbers,changes)
      // The server recalculates linked deadlines, so later edits wait for its copy.
      const task=sheets[2]
      const derived=active===2 && task.scheduleRevision!=null && (changes.stage||changes.newStage||changes.due!==undefined) &&
        numbers.some(number=>task.rows[task.rowNumbers.indexOf(number)]?.[0]?.dueRule)
      await saveBatch(result.sheets,numbers,'Đã sửa '+numbers.length+unit,Boolean(derived))
      notify('Đã sửa '+numbers.length+unit+'.'+(result.skipped?' '+result.skipped+' ô số tiền giữ nguyên vì tự tính hoặc chưa có số để lấy theo.':''))
    }}))
  }
  async function removePicked() {
    if(!picked.size || !canWrite() || disposeEditor)return
    const numbers=[...picked], unit=active===0?' khoản chi':' việc'
    if(!confirm('Xóa '+numbers.length+unit+' đã chọn?'))return
    try{
      await saveBatch(WeddingBatch.remove(sheets,active,numbers),numbers,'Đã xóa '+numbers.length+unit)
      notify('Đã xóa '+numbers.length+unit+'.')
    }catch(error){notify(error.message)}
  }
  function manageStages() {
    if(!canWrite() || disposeEditor)return
    openDialog(WeddingBatch.manageStages({current:()=>sheets,async save(next){
      if(!canWrite())throw Error(notice.textContent||'Hãy đợi thao tác trước hoàn tất.')
      costs.calculate(next,0)
      saving=true
      try{
        const saved=await save({sheets:next,version})
        if(saved===null)throw Error('Dữ liệu đã đổi. Hãy đóng cửa sổ này và bấm Làm mới.')
        if(frame.isConnected)applySavedWorkbook(next,saved)
      }finally{saving=false}
    }}))
  }

  async function tickTask(index,check,number) {
    const checked=check.checked
    if(!canWrite()){check.checked=!checked;return}
    const task=sheets[2]
    const rows=task.rows.slice()
    rows[index]=structuredClone(rows[index])
    WeddingTasks.toggle(rows[index],checked)
    const next=sheets.slice()
    next[2]={...task,rows}
    saving=true
    reload.disabled=true
    try{
      const result=save({sheets:next,version})
      const saved=result?.then?await result:result
      if(!frame.isConnected)return
      if(saved===null)throw Error('Dữ liệu đã đổi. Hãy làm mới.')
      if(checked)celebrate(check)
      sheets=next
      version=saved
      refresh()
      const boxes=[grid.querySelector('[data-number="'+number+'"] input'),...grid.querySelectorAll('.wt-check input')]
      boxes.find(box=>box?.getClientRects().length)?.focus({preventScroll:true})
      toast(checked?'Đã hoàn thành công việc.':'Đã khôi phục trạng thái trước đó.')
    }catch(error){
      check.checked=!checked
      notify(error.message)
    } finally { saving=false; reload.disabled=false }
  }

  function focusReorderedTask(number) {
    const index=entries.findIndex(entry=>entry.number===number)
    if(index<0 || active!==2)return
    const targetPage=Math.floor(index/pageSize())
    if(page!==targetPage){
      page=targetPage
      draw()
    }
    grid.querySelector('[data-reorder-number="'+number+'"] .wt-drag')?.focus({preventScroll:true})
  }

  async function setTaskStatus(index,value,number,control) {
    if(!canWrite()){refresh();return}
    const next=sheets.slice()
    const task=next[2]={...sheets[2],rows:sheets[2].rows.slice()}
    const row=task.rows[index]=structuredClone(task.rows[index])
    while(row.length<6)row.push({v:''})
    const finished=WeddingTasks.done([,,,,,{v:value}])
    if(finished)WeddingTasks.toggle(row,true)
    else{
      row[5].v=value
      delete row[5].beforeDone
    }
    saving=true
    reload.disabled=true
    try{
      const saved=await save({sheets:next,version})
      if(!frame.isConnected)return
      if(saved===null)throw Error('Dữ liệu đã đổi. Hãy làm mới.')
      if(finished)celebrate(control)
      sheets=next
      version=saved
      refresh()
      grid.querySelector('[data-number="'+number+'"] .status-select')?.focus({preventScroll:true})
      toast('Đã đổi trạng thái: '+value)
    }catch(error){
      refresh()
      notify(error.message)
    }finally{saving=false;reload.disabled=false}
  }

  function reorderTask(from,to,after) {
    if (!to || !canWrite() || disposeEditor) return
    const task=sheets[2]
    const previous=task.rowNumbers[task.rowNumbers.indexOf(from)-1]
    const following=task.rowNumbers[task.rowNumbers.indexOf(from)+1]
    if((after && previous===to) || (!after && following===to))return
    const next=structuredClone(sheets)
    if (!WeddingTasks.move(next[2],from,to,after))return
    return saveWorkbookOrder(next,from,'Đã lưu thứ tự công việc.',{
      label:'Đã đổi vị trí công việc',
      restore(current) {
        const restored=structuredClone(current)
        const sheet=restored[2]
        const hasNext=following>5 && sheet.rowNumbers.includes(following)
        if(!WeddingTasks.move(sheet,from,hasNext?following:previous,!hasNext))
          throw Error('Không thể khôi phục vị trí trước đó.')
        return restored
      },
      refresh(snapshot) {
        if(!frame.isConnected)return
        applySavedWorkbook(snapshot.sheets,snapshot.version)
        focusReorderedTask(from)
        notify('Đã khôi phục thứ tự công việc.')
      }
    })
  }

  async function saveWorkbookOrder(next, number, message, undo) {
    saving=true
    reload.disabled=true
    try {
      const saved=await save({sheets:next,version,undo})
      if(!frame.isConnected)return
      if(saved===null)throw Error('Đã có phiên bản mới. Hãy làm mới trước khi đổi thứ tự.')
      applySavedWorkbook(next,saved)
      if(undo)focusReorderedTask(number)
      else grid.querySelector('[data-reorder-number="'+number+'"] .wt-drag')?.focus({preventScroll:true})
      notify(message)
    } catch(error) { notify(error.message) }
    finally { saving=false; reload.disabled=false }
  }

  function orderSection(sheet,index) {
    let section=0
    for(let i=0;i<=index;i++) {
      const row=sheet.rows[i]
      if(row.some(cell=>cell.header || cell.total) || row.length<=1) section++
    }
    return section
  }
  function canReorderRow(sheet,index) {
    const row=sheet.rows[index]
    return row && row.length>1 && !row.some(cell=>cell.header || cell.total) &&
      !(linked && active===2 && (sheet.rowNumbers?.[index] ?? index+1)<=5) &&
      !(linked && active===0 && costs.phase(sheet.rowNumbers[index],row)<0) &&
      !(linked && active===1) && !(linked && active===3)
  }
  function ordinalColumn(sheet,index) {
    for(let i=index;i>=0;i--){
      if(!sheet.rows[i].some(cell=>cell.header))continue
      return sheet.rows[i].findIndex(cell=>/^(stt|số thứ tự)$/iu.test(cell.v.trim()))
    }
    return -1
  }
  function renumberSheet(sheet) {
    let column=-1, n=0
    for(const row of sheet.rows){
      if(row.some(cell=>cell.header)){
        column=row.findIndex(cell=>/^(stt|số thứ tự)$/iu.test(cell.v.trim()))
        n=0
      } else if(row.some(cell=>cell.total) || row.length<=1){
        n=0
      } else if(column>=0 && row.length>1 && !row.some(cell=>cell.total)){
        while(row.length<=column)row.push({v:''})
        row[column].v=String(++n)
      }
    }
  }
  function reorderRow(from,to,after) {
    if (!to || !canWrite() || disposeEditor) return
    const sheet=sheets[active]
    const numbers=sheet.rowNumbers || sheet.rows.map((_,i)=>i+1)
    const a=numbers.indexOf(from), b=numbers.indexOf(to)
    if(a<0 || b<0 || a===b || !canReorderRow(sheet,a) || !canReorderRow(sheet,b) || orderSection(sheet,a)!==orderSection(sheet,b))return
    if(linked && active===2) return reorderTask(from,to,after)
    const next=structuredClone(sheets), dest=next[active]
    dest.rowNumbers=numbers.slice()
    WeddingTasks.moveRows(dest,from,to,after)
    renumberSheet(dest)
    return saveWorkbookOrder(next,from,'Đã lưu thứ tự.')
  }

  function reorderTimeline(from,to,after,orderedNumbers) {
    if(!to || !canWrite() || disposeEditor)return
    const next=structuredClone(sheets)
    const sheet=next[active]
    if(!WeddingTasks.moveSlots(sheet,orderedNumbers,from,to,after))return
    renumberSheet(sheet)
    return saveWorkbookOrder(next,from,'Đã lưu thứ tự.')
  }

  function editRow(index,kind='event',suggestion,resuming) {
    if (!canWrite() || disposeEditor) return
    const sheet = sheets[active]
    const baseVersion = version
    const flightBatch = linked && active === 1 && kind === 'flight' ? workbookFlightFields(sheet) : null
    const original = flightBatch?.map(({row, column}) => row[column]) ?? (sheet.rows[index] || [])
    const numbers = sheet.rowNumbers || sheet.rows.map((_, i) => i + 1)
    const adding = index < 0
    if (adding && sheet.rows.length >= 2000) return notify('Bảng đã đạt giới hạn 2.000 dòng.')
    const number = adding ? numbers.reduce((last, n) => Math.max(last, n), linked ? lastSourceRow[active] || 0 : 0) + 1 : numbers[index]
    // `stage` is the block in the source sheet, or -1 for rows that are not costs.
    let stage = -1
    let stageKey
    if (linked && active === 0) {
      stageKey = adding ? 'shared' : WeddingStages.classify(0,original,number)
      if (adding && stages.value !== 'all') stageKey = stages.value
      if (adding && Object.hasOwn(WeddingStages.labels,resuming?.stage)) stageKey = resuming.stage
      stage = adding ? costs.section(stageKey) : costs.phase(number,original)
    }
    const flight = linked && active===1
    const event = flight && ((number>=34 && number<=47) ||
      (number>61 && (adding ? kind==='event' : original[0]?.kind==='event')))
    const isTrip = flight && number>61 && !event
    const task=linked && active===2 && number>5
    const wedding=linked && active===3 && number>4
    const anchor=wedding && [5,6,7].includes(number)
    const shoot=anchor && number===7
    const dueRule=task && original[0]?.dueRule
    const sourceSuggestion=task && original[4]?.v.match(/^gợi ý\s*:\s*(.+)$/iu)?.[1]
    const dueAnchors = {
      engagement:'lễ đính hôn', shoot:'buổi chụp ảnh cưới', bride:'lễ nhà gái',
      groom:'lễ nhà trai', shared:'lễ cưới diễn ra trước', after:'lễ cưới diễn ra sau'
    }
    let resetDue
    let followDate
    let dateConfirmation
    const friendly=event||isTrip||task||wedding||flight
    const initialMilestone=adding && resuming && typeof resuming.milestone==='string' ? resuming.milestone :
      adding && task && milestoneFilter.value!=='all' ? milestoneFilter.value :
      adding?'other':WeddingStages.classify(active,original,number)
    const stageField=task||event||wedding ? WeddingStages.field(initialMilestone) : stage>=0 ? WeddingStages.field(stageKey) : null
    const milestone=stage>=0 ? null : stageField?.select
    const milestoneDefault = milestone?.value
    const plain=task?['STT','Nhóm việc','Việc cần làm','Phụ trách','Hạn','Trạng thái','Ghi chú']:null
    const noun=flightBatch?'chuyến bay':event?'mốc di chuyển':isTrip?'khoản chi':task?'công việc':wedding?'sự kiện':'thông tin'
    const names=flightBatch?.map(({title})=>title) ?? (event?['Ngày','Giờ • Hoạt động','Chi tiết','Ghi chú']:
      isTrip?['Khoản chi chuyến đi','Số tiền','Ghi chú','Thông tin thêm']:
      wedding ? ['Tên sự kiện','Ngày âm lịch','Ngày dương lịch (DD/MM/YYYY)','Thứ','Giờ Việt Nam (HH:MM)','Tình trạng'] :
      flight && (number<15 || number>24)?['Nội dung','Số tiền hoặc thông tin','Chi tiết','Ghi chú']:null)
    // The stage picker decides whether column G of a cost is calculated.
    const formula = c => !flightBatch && linked && !(stage>=0 && c===7) && costs.computed(active,number,c,original)
    const rowTitle = adding ? 'Thêm dòng' : 'Sửa dòng ' + (index+1)
    const editor = dashboardElement('dialog', 'ww-editor')
    editor.setAttribute('aria-labelledby', 'ww-editor-title')
    const heading = dashboardElement('h2', '', rowTitle)
    heading.id = 'ww-editor-title'
    if(friendly) {
      editor.classList.add('ws-form','slide-editor')
      heading.textContent=(adding?'Thêm ':'Sửa ')+noun
    }
    if(stage>=0)editor.classList.add('slide-editor')
    const context = dashboardElement('p', 'ww-editor-context', sheet.title)
    const form = dashboardElement('form', 'ww-edit-form')
    const fields = dashboardElement('fieldset', 'ww-edit-fields')
    const error = dashboardElement('p', 'ww-edit-error')
    error.setAttribute('role', 'alert')
    const actions = dashboardElement('div', 'ww-edit-actions')
    const cancel = dashboardButton('Hủy', 'wd-back', dismiss)
    const submit = dashboardElement('button', 'ww-primary', 'Lưu dòng')
    submit.type = 'submit'
    if(friendly)submit.textContent='Lưu'
    const latest = dashboardButton('Bỏ bản nháp và tải bản mới', 'wd-back', async () => {
      if (!confirm('Bỏ nội dung chỉnh sửa đang mở và tải phiên bản mới nhất?')) return
      setBusy(true)
      const loaded = await reloadBook()
      if (loaded) deleteDraftAndClose()
      else {
        setBusy(false)
        error.textContent = notice.textContent
      }
    })
    latest.hidden = true
    const remove = dashboardButton('Xóa dòng', 'ww-danger', () => persist(null))
    if(friendly)remove.textContent='Xóa '+noun
    remove.hidden = Boolean(flightBatch) || adding || anchor || (linked && (
      (active === 0 && stage < 0) ||
      (active === 1 && formula(2)) ||
      (active > 1 && (original.some((cell,i)=>cell.total && formula(i+1)) ||
        ({4:[100,102],10:[29],11:[8],12:[5,11,22,34,39],15:[10,16],18:[68]})[active]?.includes(number)))))
    actions.append(remove, cancel, latest, submit)
    form.append(fields, error, actions)
    editor.append(heading, context, form)
    frame.append(editor)

    const stagePicker = stageField?.select
    const showsStatus = () => stage >= 0 && number !== 6 && costs.section(stagePicker.value) === 0
    if (stage >= 0) {
      const label = dashboardElement('label', 'ww-stage', 'Giai đoạn')
      label.append(stagePicker,stageField.name)
      fields.append(label)
    }
    const headings = stage >= 0 ? costs.at(sheet,[4,33,39][stage]) : sheet.rows.slice(0, adding ? sheet.rows.length : index + 1)
      .findLast(row => row.some(cell => cell.header === true))
    const controls = []
    let busy = false
    let conflict = false
    let draft
    const heldDeadline = original[6]?.hold || ''
    let paymentDeadline = heldDeadline
    const refreshPickers = []

    function input(label, text, type, details) {
      const wrapper = dashboardElement('label', '', label)
      const control = dashboardElement(type)
      control.value = text || ''
      control.maxLength = 16000
      if (type === 'textarea') control.rows = details ? 2 : 1
      else if (details) control.inputMode = 'url'
      wrapper.append(control)
      return {wrapper, control}
    }

    const editorWidth=flightBatch?.length ?? Math.max(width,stage>=0?11:task?7:names?.length||0)
    for (let i = 0; i < editorWidth; i++) {
      const cell = original[i]
      const card = dashboardElement('div', 'ww-edit-cell')
      const column = workbookColumn(i)
      const label = names?.[i] || headings?.[i]?.v || plain?.[i]
      const isDate = wedding && i === 2 || flightBatch?.[i].number === 5 || flight && number === 5 && i === 2
      const isTime = wedding && i === 4
      const simple = isDate || isTime || wedding && i === 5
      const singleLine = !cell?.v?.includes('\n') &&
        (simple || task && [1,3,4,5].includes(i) || stage>=0 && [0,7,8].includes(i))
      const initialValue = isDate ? editPlanDate(cell?.v) : cell?.v
      const value = input(label ? column + ' · ' + label : 'Cột ' + column, initialValue, singleLine?'input':'textarea')
      if(friendly && label)value.wrapper.firstChild.textContent=label
      if((event||isTrip) && i===3 && !cell?.v && !cell?.n && !cell?.h)card.hidden=true
      if(task && i===0){
        if(adding)value.control.value=''
        value.control.readOnly=true
        card.hidden=true
      }
      if(!flightBatch && !task && i===ordinalColumn(sheet,adding ? sheet.rows.length-1 : index)){
        value.control.readOnly=true
        card.hidden=true
      }
      if(task && adding && i===5)value.control.placeholder='Cần chuẩn bị'
      if(simple)value.control.inputMode='text'
      if(isDate)value.control.placeholder='DD/MM/YYYY'
      if(anchor && i===2){
        value.wrapper.firstChild.textContent='Ngày dương lịch (DD/MM/YYYY)'
        const hint=dashboardElement('small','',shoot ?
          (original[0]?.autoShoot === false ? 'Ngày chụp đang được giữ cố định. ' : 'Lịch tự tính lùi 3 tháng theo ngày cưới nhà gái. ') +
          'Đổi ngày để đặt lịch cố định hoặc xóa ngày và lưu để lịch tự tính. Kiểm tra lại ngày âm lịch nếu đổi ngày.' :
          'Đổi ngày này sẽ cập nhật các hạn công việc theo mốc lễ cưới. Kiểm tra lại ngày âm lịch nếu đổi ngày.')
        hint.id='ww-date-hint'
        value.wrapper.append(hint)
        value.control.setAttribute('aria-describedby',hint.id)
      }
      if(isTime)value.control.placeholder='HH:MM'
      if (formula(i+1)) {
        value.control.readOnly = true
        value.control.placeholder = 'Tự tính khi lưu'
        value.wrapper.prepend(dashboardElement('small','ww-auto','Tự tính · '))
      }
      const note = input('Ghi chú ô ' + column, cell?.n, 'textarea', true)
      const link = input('Liên kết ô ' + column, cell?.h, 'input', true)
      const extra = dashboardElement('details', 'ww-edit-extra')
      extra.open = Boolean(cell?.n || cell?.h)
      extra.append(dashboardElement('summary', '', 'Ghi chú và liên kết'), note.wrapper, link.wrapper)
      card.append(value.wrapper, extra)
      fields.append(card)
      controls.push({value:value.control, note:note.control, link:link.control, extra, column, initialValue:initialValue || ''})
    }

    if (stage >= 0) {
      const preview = dashboardElement('output','ww-preview')
      fields.prepend(preview)
      function updatePreview() {
        const row = controls.map(field=>({v:field.value.value}))
        const actual = costs.parse(row[3].v), paid = costs.parse(row[4].v)
        const balance = Number.isFinite(actual) && Number.isFinite(paid)
          ? Math.max(0,actual-paid).toLocaleString('vi-VN') + ' đ' : ''
        controls[5].value.value = balance
        preview.textContent = costs.status(row) + ' · Còn lại ' + (balance || 'chưa rõ')
        if (showsStatus()) controls[6].value.value = costs.status(row)
      }
      controls[6].value.readOnly = !adding && showsStatus()
      function updateStage() {
        const field = controls[6].value
        const status = showsStatus()
        if (field.readOnly !== status) {
          if (status) paymentDeadline = field.value
          field.readOnly = status
          field.value = status ? '' : paymentDeadline
        }
        updatePreview()
      }
      stagePicker.addEventListener('change',updateStage)
      fields.addEventListener('input',updatePreview)
      updateStage()
    }

    function setBusy(value) {
      busy = value
      fields.disabled = value
      cancel.disabled = value
      remove.disabled = value || conflict
      submit.disabled = value || conflict
      latest.disabled = value
      submit.textContent = value ? 'Đang lưu…' : stage >= 0 ? 'Lưu khoản chi' : friendly ? 'Lưu' : 'Lưu dòng'
    }

    function changed() {
      if(resetDue?.checked || followDate?.checked && !followDate.disabled)return true
      if(milestone && milestone.value!==milestoneDefault)return true
      if (stage >= 0 && stagePicker.value !== stageKey) return true
      if (showsStatus() && paymentDeadline !== heldDeadline) return true
      return controls.some(({value,note,link,initialValue}, i) =>
        (!value.readOnly && value.value !== (i===4 && sourceSuggestion ? '' : initialValue)) || note.value !== (original[i]?.n || '') ||
        link.value !== (original[i]?.h || ''))
    }

    function deleteDraftAndClose() {
      draft?.discard()
      editor.close()
    }

    function dismiss() {
      if (!busy && (!changed() || confirm('Bỏ các thay đổi chưa lưu?'))) deleteDraftAndClose()
    }

    async function persist(row) {
      if (busy || conflict || !canWrite() || (row===null && (anchor || flightBatch))) return
      setBusy(true)
      saving = true
      reload.disabled = true
      error.textContent = ''
      const rows = sheet.rows.slice()
      const rowNumbers = numbers.slice()
      if (flightBatch) {
        flightBatch.forEach(({index, column}, field) => {
          const previous = original[field]
          const updated = row[field]
          if (['v','n','h'].every(key=>(previous?.[key] || '')===(updated[key] || ''))) return
          rows[index] = rows[index].slice()
          while (rows[index].length <= column) rows[index].push({v:''})
          rows[index][column] = row[field]
        })
      } else if (adding) {
        const before = stage >= 0 ? costs.ends[costs.section(stagePicker.value)] : isTrip ? 61 : null
        const target = numbers.indexOf(before)
        const position = target < 0 ? rows.length : target
        rows.splice(position,0,row)
        rowNumbers.splice(position,0,number)
      } else if (row === null) {
        rows.splice(index, 1)
        rowNumbers.splice(index, 1)
      } else rows[index] = row
      const next = structuredClone(sheets.map((item,i)=>i===active ? {...sheet,rows,rowNumbers} : item))
      try {
        if (stageField && row) {
          const key = stageField.resolve(next)
          const cell = next[active].rows[rowNumbers.indexOf(number)][0]
          if (stage >= 0 || !adding || !wedding || key !== 'other') cell.milestone = key
          if (stage >= 0) {
            cell.phase = costs.section(key)
            if (!adding && cell.phase !== stage) costs.relocate(next[0],number)
          }
        }
        if(!flightBatch){
          if(task) WeddingTasks.renumber(next[2])
          else renumberSheet(next[active])
          if (linked) costs.calculate(next,active)
        }
        const sheetIndex=active
        const deletion=row===null ? {
          label:'Đã xóa '+(original[task?2:stage>=0?1:0]?.v||noun||('dòng '+(index+1))),
          restore(current){
            const restored=structuredClone(current)
            const target=restored[sheetIndex]
            if(target.rowNumbers.includes(number))throw Error('Mã dòng đã được dùng lại.')
            const nextIndex=target.rowNumbers.indexOf(numbers[index+1])
            const previousIndex=target.rowNumbers.indexOf(numbers[index-1])
            const position=nextIndex>=0?nextIndex:previousIndex>=0?previousIndex+1:Math.min(index,target.rows.length)
            target.rowNumbers.splice(position,0,number)
            target.rows.splice(position,0,original)
            if(task)WeddingTasks.renumber(target)
            else renumberSheet(target)
            if(linked)costs.calculate(restored,sheetIndex)
            return restored
          },
          refresh(snapshot){
            if(!frame.isConnected)return
            sheets=snapshot.sheets
            version=snapshot.version
            refresh()
          }
        } : undefined
        const dateUndo = anchor && row[2].v !== (original[2]?.v || '') ? {
          label: 'Đã lưu ngày mới · ' + row[0].v,
          restore(current) {
            const restored = structuredClone(current)
            const target = restored[3]
            const position = target.rowNumbers?.indexOf(number) ?? number - 1
            if (position < 0 || JSON.stringify(target.rows[position]) !== JSON.stringify(next[3].rows[index])) {
              throw Error('Lịch này đã có chỉnh sửa mới. Hãy kiểm tra ngày trước khi lưu lại.')
            }
            target.rows[position] = structuredClone(original)
            return restored
          },
          refresh(snapshot) {
            if(frame.isConnected){
              applySavedWorkbook(snapshot.sheets,snapshot.version)
              notify('Đã hoàn tác thay đổi ngày.')
            }
          }
        } : undefined
        const savedVersion = await save({sheets:next, version:baseVersion,undo:deletion ?? dateUndo,
          derivedDates:Boolean(dateUndo && sheets[2]?.scheduleRevision != null)})
        if(savedVersion!==null&&stage>=0&&row&&costs.status(row)==='Đã trả đủ'&&costs.status(original)!=='Đã trả đủ')celebrate(submit)
        if (savedVersion !== null) draft?.discard()
        if (!frame.isConnected) return
        if (savedVersion === null) {
          conflict = true
          latest.hidden = false
          error.textContent = 'Người khác đã lưu thay đổi. Bản nháp vẫn ở đây. Hãy ghi lại nội dung cần giữ trước khi tải phiên bản mới.'
          return
        }
        preserveWorkspacePosition(frame,()=>{
          editor.close()
          applySavedWorkbook(next,savedVersion)
        })
        notify(friendly ? (row===null?'Đã xóa ':'Đã lưu ')+noun+'.' :
          row === null ? 'Đã xóa dòng ' + (index+1) + '.' : 'Đã lưu dòng ' + (adding ? rowNumbers.indexOf(number)+1 : index+1) + '.')
        if (flightBatch) grid.querySelector('.wt-flight-edit')?.focus({preventScroll:true})
        else if (!adding && row !== null) grid.querySelector(`button[data-number="${number}"], [data-number="${number}"] button`)?.focus({preventScroll:true})
        else add.focus({preventScroll:true})
      } catch (failure) {
        error.textContent = failure.message + ' Nội dung đang sửa vẫn được giữ trong cửa sổ này.'
      } finally {
        saving = false
        reload.disabled = false
        if (requiredVersion !== null) reload.focus({preventScroll:true})
        setBusy(false)
      }
    }

    form.addEventListener('submit', submission => {
      submission.preventDefault()
      if (busy || conflict || !canWrite()) return
      if (!changed() && !adding) return deleteDraftAndClose()
      if (stageField?.missing()) {
        error.textContent = 'Nhập tên giai đoạn mới.'
        stageField.name.focus()
        return
      }
      const row = []
      for (const [i, field] of controls.entries()) {
        const money = (stage >= 0 && i >= 2 && i <= 4) ||
          (active === 1 && linked && !flightBatch && i === 1 && (isTrip || [51,52].includes(number)))
        if (money && !field.value.readOnly) field.value.value = costs.shorthand(field.value.value)
        const amount=money?costs.parse(field.value.value):null
        if (money && (Number.isNaN(amount) || field.value.value.trim() && amount === null ||
          stage>=0 && amount<0 && field.value.value!==original[i]?.v)) {
          error.textContent = 'Số tiền ở ô ' + (field.value.dataset.expenseLabel || field.column) + ' không hợp lệ. Ví dụ 1.500.000 đ.'
          focusField(field.value)
          return
        }
        const h = field.link.value.trim()
        const n = field.note.value
        if (h && h !== original[i]?.h && !workbookLink(h)) {
          field.extra.open = true
          const details=field.extra.closest('.we-editor-advanced')
          if(details)details.open=true
          const meta=field.extra.closest(".we-editor-meta")
          if(meta)meta.open=true
          field.link.focus()
          error.textContent = 'Nhập liên kết đầy đủ bắt đầu bằng https:// hoặc http:// ở ô ' + (field.value.dataset.expenseLabel || field.column) + '.'
          return
        }
        const keepSource = field.value.value === field.initialValue || i===4 && sourceSuggestion && !field.value.value.trim()
        const cell = {...original[i], v:keepSource ? original[i]?.v ?? '' : field.value.value}
        if (money && !field.value.readOnly && cell.v !== original[i]?.v && costs.parse(cell.v) !== null) {
          cell.v = costs.parse(cell.v).toLocaleString('vi-VN',{maximumFractionDigits:6}) + ' đ'
        }
        if (n) cell.n = n
        else delete cell.n
        if (h) cell.h = h
        else delete cell.h
        row.push(cell)
      }
      const dateColumn = wedding || flight && !flightBatch && number===5 ? 2 :
        flightBatch?.findIndex(field=>field.number===5) ?? -1
      if(dateColumn >= 0 && row[dateColumn].v !== (original[dateColumn]?.v || '')){
        const value=row[dateColumn].v.trim()
        if((!shoot || value) && !workbookDate(value)){
          error.textContent='Nhập ngày hợp lệ theo mẫu DD/MM/YYYY, ví dụ 20/06/2027.'
          focusField(controls[dateColumn].value)
          return
        }
        if (value === controls[dateColumn].initialValue) {
          row[dateColumn].v = original[dateColumn]?.v || ''
        } else if(dateConfirmation && !dateConfirmation.check.checked){
          error.textContent='Xem các mốc bị ảnh hưởng và xác nhận trước khi lưu.'
          dateConfirmation.check.focus()
          return
        } else row[dateColumn].v=value
      }
      if(wedding && row[4].v !== (original[4]?.v || '') && row[4].v.trim() &&
        !/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(row[4].v.trim())){
        error.textContent='Nhập giờ Việt Nam theo mẫu HH:MM, ví dụ 10:20.'
        focusField(controls[4].value)
        return
      }
      if((adding||!raw) && (event||task||wedding)){
        const required=task?[2]:event?[0,1]:shoot?[0]:[0,2]
        const missing=required.find(i=>!row[i].v.trim())
        if(missing!==undefined){
          error.textContent='Điền thông tin còn thiếu để lưu '+noun+'.'
          focusField(controls[missing].value)
          return
        }
        if(event && number>61)row[0].kind='event'
        if(task && adding && !row[5].v.trim())row[5].v='Cần chuẩn bị'
      }
      if(task && !resetDue?.checked && row[4].v!==original[4]?.v){
        const value=row[4].v.trim()
        if(value && !workbookDate(value)){
          error.textContent='Nhập hạn công việc theo mẫu DD/MM/YYYY.'
          focusField(controls[4].value)
          return
        }
        row[4].v=value
      }
      if(resetDue?.checked){
        row[0].dueRule={...dueRule, reset:true}
        row[4].v=original[4]?.v || ''
      }
      if(followDate?.checked && !followDate.disabled){
        const value=row[4].v.trim()
        if(!workbookDate(value)){
          error.textContent='Nhập hạn công việc theo mẫu DD/MM/YYYY để hạn tự cập nhật theo mốc.'
          focusField(controls[4].value)
          return
        }
        row[4].v=value
        row[0].followDate=true
      }
      if(task && !WeddingTasks.done(row))delete row[5].beforeDone
      if (stage >= 0 && row[6]) {
        // Engagement costs show a status in this column. Keep their deadline beside it.
        if (showsStatus() && paymentDeadline.trim()) row[6].hold = paymentDeadline
        else delete row[6].hold
      }
      while (!flightBatch && row.length > original.length && Object.keys(row.at(-1)).length === 1 && !row.at(-1).v) row.pop()
      if (!row.some((cell,i) => (!controls[i].value.readOnly && cell.v.trim()) || cell.n?.trim() || cell.h)) {
        error.textContent = 'Nhập nội dung cho ít nhất một ô.'
        return
      }
      persist(row)
    })
    editor.addEventListener('cancel', event => {
      event.preventDefault()
      dismiss()
    })
    editor.addEventListener('close', () => {
      if (disposeEditor === releaseEditor) disposeEditor = undefined
      releaseEditor()
    }, {once:true})
    if(friendly){
      const more=dashboardElement('details','we-editor-advanced')
      more.append(dashboardElement('summary','','Liên kết và ghi chú từng mục'))
      controls.forEach(({extra,value})=>{
        const title=value.parentNode.textContent
        extra.querySelector('summary').textContent=title
        more.append(extra)
      })
      fields.append(more)
      if(task){
        const item=controls[2].value
        fields.prepend(item.closest('.ww-edit-cell'))
        item.rows=2
        controls[6].value.rows=3
        const due=controls[4].value
        const dueCard=due.closest('.ww-edit-cell')
        const label=dueRule && dueAnchors[dueRule.anchor]
        due.parentElement.firstChild.textContent='Hạn đã đặt (DD/MM/YYYY)'
        due.placeholder='DD/MM/YYYY'
        due.inputMode='text'
        if(sourceSuggestion){
          due.value=''
          dueCard.append(dashboardElement('small','','Gợi ý từ bảng nguồn: '+sourceSuggestion+' · Chưa đặt hạn.'))
        }
        const duePreview=dashboardElement('output','wt-due-preview')
        dueCard.append(duePreview)
        function updateDuePreview(){
          const value=due.value.trim()
          if(resetDue?.checked){
            const date=previewTaskDeadline(sheets,dueRule,milestone.value)
            duePreview.textContent=date?'Hạn dự kiến sau khi lưu: '+date:'Sau khi lưu: tính lại hạn theo mốc đã chọn.'
          } else if(dueRule && !dueRule.manual && value===original[4]?.v && milestone.value!==milestoneDefault){
            const date=previewTaskDeadline(sheets,dueRule,milestone.value)
            duePreview.textContent=date?'Hạn dự kiến sau khi lưu: '+date:'Giữ hạn hiện tại khi chưa có ngày cho mốc đã chọn.'
          } else if(value && workbookDate(value)){
            duePreview.textContent='Sau khi lưu: '+value+(followDate?.checked&&!followDate.disabled?' · tự cập nhật theo mốc':'')
          } else duePreview.textContent=''
          duePreview.hidden=!duePreview.textContent
        }
        fields.addEventListener('input',updateDuePreview)
        fields.addEventListener('change',updateDuePreview)
        refreshPickers.push(updateDuePreview)
        function dueOption(text){
          const control=dashboardElement('input')
          control.type='checkbox'
          const wrapper=dashboardElement('label','wt-check')
          wrapper.append(control,text)
          dueCard.append(wrapper)
          return {control,wrapper}
        }
        if(label){
          const hint=dashboardElement('small','',dueRule.manual ?
            'Hạn hiện tại được giữ cố định.' :
            'Hạn tự tính theo '+label+'. Sửa hạn tại đây để đặt hạn riêng.')
          hint.id='ww-due-hint'
          dueCard.append(hint)
          due.setAttribute('aria-describedby',hint.id)
          if(dueRule.manual){
            resetDue=dueOption('Dùng lại hạn tự tính theo '+label).control
            resetDue.addEventListener('change',()=>{due.readOnly=resetDue.checked})
          }
        }else if(!dueRule){
          const option=dueOption('Tự dời hạn theo giai đoạn kế hoạch (DD/MM/YYYY)')
          followDate=option.control
          const updateFollow=()=>{
            const hasAnchor=Object.hasOwn(dueAnchors,milestone.value)
            option.wrapper.style.display=hasAnchor ? '' : 'none'
            followDate.disabled=!hasAnchor
          }
          milestone.addEventListener('change',updateFollow)
          updateFollow()
        }
        updateDuePreview()
        if(adding && choice.group) controls[1].value.value=choice.group
        if(suggestion){
          controls[1].value.value=suggestion.group
          controls[2].value.value=suggestion.title
        }
      }
    }
    if(milestone){
      const label=dashboardElement('label','wh-milestone','Giai đoạn kế hoạch')
      label.append(milestone,stageField.name)
      fields.prepend(label)
    }
    if(stage>=0) polishExpenseEditor({editor,fields,controls,stagePicker,stage,number,adding,original,heading,submit,remove,sheet})
    const fieldAt = i => controls[i].value
    const chooseExisting = (i, title, rows, defaults = [], searchable = false) => {
      const choices = [...defaults, ...rows.map(row=>row[i]?.v)].filter(value=>value?.trim())
      if(choices.length)presetField(fieldAt(i),title,choices)
    }
    const addDate = (i,title,settings) => refreshPickers.push(workbookDatePicker(fieldAt(i),title,settings))
    const addTime = (i,withEnd=false) => refreshPickers.push(workbookTimePicker(fieldAt(i),withEnd))
    if(task){
      const entries=sheet.rows.filter((_,i)=>numbers[i]>5)
      chooseExisting(1,'Chọn nhóm công việc',entries,weddingPresets.taskGroup)
      chooseExisting(3,'Chọn người phụ trách',entries,weddingPresets.owner)
      chooseExisting(5,'Chọn trạng thái',entries,weddingPresets.taskStatus)
      presetAppend(fieldAt(6),'Thêm ghi chú nhanh',weddingPresets.taskNote)
      addDate(4,'Chọn hạn công việc')
      resetDue?.addEventListener('change',()=>refreshPickers.forEach(refresh=>refresh()))
    }
    if(wedding){
      addDate(2,'Chọn ngày dương lịch')
      addTime(4)
      chooseExisting(5,'Chọn tình trạng lễ cưới',sheet.rows.filter((_,i)=>numbers[i]>4),weddingPresets.weddingStatus)
    }
    if(anchor){
      dateConfirmation=weddingDateConfirmation(form,fieldAt(2),sheets,number,controls[2].initialValue)
      refreshPickers.push(dateConfirmation.refresh)
    }
    if(event){
      addDate(0,'Chọn ngày di chuyển',{year:sheet.title.match(/\b20\d{2}\b/)?.[0]})
      addTime(1,true)
    }
    const flightDate=flightBatch?.findIndex(field=>field.number===5) ?? -1
    if(flightDate>=0)addDate(flightDate,'Chọn ngày bay')
    if(flight && !flightBatch && [7,8].includes(number))addTime(2)
    if(stage>=0){
      const entries=sheet.rows.filter((row,i)=>costs.phase(numbers[i],row)>=0)
      chooseExisting(7,'Chọn người phụ trách',entries,weddingPresets.owner)
      chooseExisting(8,'Chọn người chi trả',entries,weddingPresets.owner)
      presetAppend(fieldAt(10),'Thêm ghi chú nhanh',weddingPresets.costNote)
      if(number===6){
        chooseExisting(6,'Chọn tình trạng thanh toán',sheet.rows.filter((row,i)=>costs.phase(numbers[i],row)===0))
      }else addDate(6,'Chọn hạn thanh toán',{preserveText:true})
      stagePicker.addEventListener('change',()=>{refreshPickers.forEach(refresh=>refresh());syncPresets(fields)})
    }

    if(task||wedding){
      const half=task?[1,3,4,5]:[1,2,3,4,5]
      half.forEach(i=>fieldAt(i).closest('.ww-edit-cell').classList.add('is-half'))
    }
    function readDraft() {
      if (!changed()) return null
      return {
        cells:controls.map(({value,note,link})=>[value.value,note.value,link.value]),
        stage:stage >= 0 ? stagePicker.value : null,
        stageName:stageField?.name.value ?? '',
        milestone:milestone?.value ?? null,
        resetDue:resetDue?.checked ?? false,
        followDate:followDate?.checked ?? false,
        paymentDeadline:showsStatus() ? paymentDeadline : ''
      }
    }

    function restoreDraft(data) {
      const hasOption = (select, value) => [...select.options].some(option=>option.value===value)
      const isText = value => typeof value==='string' && value.length<=16000
      if (!data || !Array.isArray(data.cells) || data.cells.length!==controls.length ||
        !data.cells.every(cell=>Array.isArray(cell) && cell.length===3 && cell.every(isText)) ||
        !isText(data.paymentDeadline) || !isText(data.stageName ?? '') ||
        typeof data.resetDue !== 'boolean' || typeof data.followDate !== 'boolean' ||
        (stage >= 0 && !hasOption(stagePicker,data.stage)) ||
        (milestone && !hasOption(milestone,data.milestone))) throw Error('Bản nháp của dòng không hợp lệ.')
      if (stageField) stageField.name.value = data.stageName ?? ''
      if (stage >= 0 && stagePicker.value!==data.stage) {
        stagePicker.value = data.stage
        stagePicker.dispatchEvent(new Event('change'))
      }
      if (showsStatus()) paymentDeadline = data.paymentDeadline
      if (milestone) {
        milestone.value = data.milestone
        milestone.dispatchEvent(new Event('change'))
      }
      controls.forEach(({value,note,link,extra},i)=>{
        const [v,n,h] = data.cells[i]
        if (!value.readOnly) value.value = v
        note.value = n
        link.value = h
        if (n !== (original[i]?.n || '') || h !== (original[i]?.h || '')) {
          extra.open = true
          for (let parent=extra.parentElement; parent && parent!==fields; parent=parent.parentElement) {
            if (parent.tagName==='DETAILS') parent.open = true
          }
        }
      })
      if (resetDue) {
        resetDue.checked = data.resetDue
        resetDue.dispatchEvent(new Event('change'))
      }
      if (followDate) followDate.checked = data.followDate
      refreshPickers.forEach(refresh=>refresh())
      syncPresets(fields)
      fields.dispatchEvent(new Event('input'))
    }

    function releaseEditor() {
      draft?.dispose()
      editor.remove()
    }

    const draftNumber = adding ? null : number
    const draftKind = adding || flightBatch ? kind : 'row'
    const draftStatus = dashboardElement('p', 'ww-editor-context')
    draftStatus.hidden = true
    draftStatus.setAttribute('role', 'status')
    error.before(draftStatus)
    function draftMessage(message) {
      if (draftStatus.textContent !== message) draftStatus.textContent = message
      draftStatus.hidden = !message
    }
    function captureDraft() {
      if (!draft) return
      const saved = draft.capture()
      draftMessage(!changed() ? '' : saved ?
        'Đã giữ bản nháp trên trình duyệt này.' : 'Trình duyệt chưa giữ được bản nháp. Hãy lưu thay đổi trước khi đóng.')
    }
    disposeEditor = releaseEditor
    draft = window.WeddingDrafts?.bind({
      kind:'book',
      key:JSON.stringify([sheet.title,draftNumber,draftKind]),
      version:baseVersion,
      label:heading.textContent + ' · ' + sheet.title + (adding ? '' : ' · Dòng ' + (index+1)),
      meta:{sheet:active,title:sheet.title,number:draftNumber,kind:draftKind,raw,stage:stageKey ?? null,milestone:milestoneDefault},
      read:readDraft,
      restore:restoreDraft
    })
    form.addEventListener('input',captureDraft)
    form.addEventListener('change',captureDraft)
    if (draft?.restored) draftMessage('Đã mở lại bản nháp trên trình duyệt này.')
    else if (suggestion) captureDraft()
    editor.showModal()
    // Opening the phone keyboard for an existing row would cover the form.
    if(!adding && matchMedia('(pointer: coarse)').matches){
      heading.tabIndex=-1
      heading.focus()
    }else controls[stage>=0 ? 1 : task ? 2 : 0]?.value.focus()
  }

  const referenceNames=new Map()
  const plannerName = i => linked && i===1 ? 'Lịch trình bay' :
    linked && i===3 ? 'Lịch cưới & Pre-wedding' : sheets[i].title
  const tabNames=linked ? [['Chi phí','wallet'],['Chuyến bay','send'],['Việc cần làm','check'],['Lịch cưới','heart']] : []
  function addGroup(label, indices, reference = false) {
    if(!indices.length)return
    const list = dashboardElement(reference?'details':'div',reference?'app-reference app-menu ww-index-group':'app-workbook-tabs ww-index-group')
    const options=dashboardElement('optgroup')
    options.label=label
    const groups=new Map()
    const seen=new Map()
    const referenceSearch=dashboardElement('input','ww-reference-search')
    referenceSearch.type='search'
    referenceSearch.placeholder='Tìm trong kho tham khảo…'
    referenceSearch.setAttribute('aria-label','Tìm trong kho tham khảo')
    const referenceEmpty=dashboardElement('p','ww-reference-empty','Không tìm thấy bảng tham khảo phù hợp.')
    referenceEmpty.hidden=true
    const library=dashboardElement('div','ww-reference-library')
    if(reference){
      const body=dashboardElement('div','app-menu-body')
      body.append(referenceSearch,library,referenceEmpty)
      list.append(dashboardElement('summary','',label),body)
    }
    for (const i of indices) {
      const source=sheets[i].title
      const key=norm(source)
      const count=(seen.get(key)||0)+1
      seen.set(key,count)
      const info=reference?workbookReference(sheets[i],i,count):{name:tabNames[i]?.[0] ?? plannerName(i)}
      const button=dashboardButton(info.name,'ww-sheet',()=>{
        selectSheet(i)
        if(reference){
          list.open=false
          title.focus({preventScroll:true})
        }
      })
      button.title=source
      if(!reference && tabNames[i])button.insertAdjacentHTML('afterbegin',icon(tabNames[i][1]))
      buttons[i]=button
      if(reference){
        referenceNames.set(i,info.name)
        if(!groups.has(info.section)){
          const section=dashboardElement('section','ww-reference-category')
          section.append(dashboardElement('h3','',info.section))
          groups.set(info.section,section)
          library.append(section)
        }
        button.dataset.search=norm([info.name,source,info.section].join(' '))
        groups.get(info.section).append(button)
      } else list.append(button)
      const option=dashboardElement('option','',info.name)
      option.value=i
      options.append(option)
    }
    referenceSearch.addEventListener('input',()=>{
      const query=norm(referenceSearch.value)
      for(const section of groups.values()){
        const items=[...section.querySelectorAll('button')]
        items.forEach(button=>{button.hidden=!button.dataset.search.includes(query)})
        section.hidden=items.every(button=>button.hidden)
      }
      referenceEmpty.hidden=[...groups.values()].some(section=>!section.hidden)
    })
    index.append(list)
    picker.append(options)
  }

  function selectSheet(i) {
    active = i
    raw = false
    picking = false
    picked.clear()
    stages.value='all'
    choice.pay='all'
    opened?.(i)
    buttons.forEach((button, j) => {
      if (i === j) button.setAttribute('aria-current', 'true')
      else button.removeAttribute('aria-current')
    })
    picker.value = i
    title.textContent = referenceNames.get(i) || tabNames[i]?.[0] || plannerName(i)
    if (requiredVersion === null && !refreshing) notify('')
    search.value = ''
    refresh(true)
  }

  function refresh(resetPage = false) {
    const detailKey=detail=>{
      const row=detail.closest('[data-number],[data-reorder-number]')
      const label=detail.querySelector('summary')?.firstChild?.textContent
      return [row?.dataset.number??row?.dataset.reorderNumber, detail.className, label].join('|')
    }
    const open=new Set(resetPage===true?[]:[...grid.querySelectorAll('details[open]:not(.view-group)')].map(detailKey))
    preserveWorkspacePosition(frame,()=>{
      refreshEntries(resetPage===true)
      for(const detail of grid.querySelectorAll('details'))if(open.has(detailKey(detail)))detail.open=true
    })
  }

  function refreshEntries(resetPage) {
    WeddingStages.use(sheets)
    WeddingStages.fill(stages,stages.value,'Mọi giai đoạn')
    WeddingStages.fill(milestoneFilter,milestoneFilter.value,'Mọi giai đoạn')
    for(const number of picked)if(!sheets[active].rowNumbers?.includes(number))picked.delete(number)
    const term = norm(search.value)
    width = sheets[active].rows.reduce((max, row) => Math.max(max, row.length), 1)
    totals.hidden = !linked || ![0,1,4,10,11,12,15,18].includes(active)
    provenance.hidden=!linked || (active<4 && !(active===2 && raw))
    if(linked && active===2 && raw){
      const sheet=sheets[2]
      const tasks=WeddingTasks.summary(sheet).total
      provenance.textContent=sheet.rows.length+' dòng gồm '+tasks+' việc và '+(sheet.rows.length-tasks)+
        ' dòng tiêu đề hoặc ghi chú. Các ghi chú mô tả đầu bảng là nội dung nguồn lúc nhập. Tiến độ hiện tại được tính từ trạng thái từng việc.'
    } else if(linked && active>=4) provenance.textContent='Tên bảng nguồn: '+sheets[active].title
    const cards = linked && active<4 && !raw
    frame.classList.toggle('is-reference',linked && active>=4)
    const lists = listView()
    const due = lists && active===2 ? WeddingTasks.dues(sheets[2]) : new Map()
    filters.hidden = filterToggle.hidden = strip.hidden = !lists
    collapse.hidden = !lists || arrange[active]==='manual'
    arrangeHost.replaceChildren()
    if(lists){
      const kind=active===2?'tasks':'costs'
      const {arrangements}=active===2?WeddingTasks:ExpenseList
      arrangeHost.append(viewSelect('Xếp',arrangements,arrange[active],value=>{
        arrange[active]=value
        ViewPrefs.set(kind+'.arrange',value)
        refresh(true)
      }))
      if(active===0){
        filters.replaceChildren(stages)
      }else{
        const subset=WeddingStages.subset(sheets[2],2,milestoneFilter.value)
        const {groups,owners}=WeddingTasks.filterOptions(subset)
        for(const [select,key,values,label] of [[groupFilter,'group',groups,'Mọi nhóm việc'],[ownerFilter,'owner',owners,'Mọi người phụ trách']]){
          if(!values.includes(choice[key]))choice[key]=''
          select.replaceChildren(fieldOption('',label),...values.map(value=>fieldOption(value)))
          select.value=choice[key]
        }
        WeddingTasks.overview(subset,strip,choice,()=>refresh(true),due)
        filters.replaceChildren(milestoneFilter,groupFilter,ownerFilter)
      }
      const used=active===0 ? Number(stages.value!=='all') :
        [milestoneFilter.value!=='all',choice.group,choice.owner].filter(Boolean).length
      if(hasFilters())filters.append(clearFilters)
      filterToggle.textContent=used?'Lọc · '+used:'Lọc'
    }
    tripCost.hidden=!linked || active!==1
    if (cards) totals.hidden=true
    switchView.textContent = raw ? 'Danh sách' : 'Bảng gốc'
    switchView.setAttribute('aria-pressed',String(raw))
    const noun = active===0 && linked ? 'khoản chi' : active===2 ? 'việc' : active===1 && linked ? 'mốc' : active===3 && linked ? 'lễ' : 'dòng'
    add.replaceChildren('+ Thêm',dashboardElement('span','add-noun',' '+noun))
    add.setAttribute('aria-label','+ Thêm '+noun)
    entries = []
    rowsBeforeFilter = 0
    let taskOrdinal=0, rowOrdinal=0, section=0, sectionOrdinal=0
    sheets[active].rows.forEach((row, i) => {
      const number=sheets[active].rowNumbers?.[i] ?? i+1
      if(row.some(cell=>cell.header || cell.total) || row.length<=1){section++;sectionOrdinal=0}
      if(active===2 && number>5)taskOrdinal++
      const movable=canReorderRow(sheets[active],i)
      if(movable){rowOrdinal++;sectionOrdinal++}
      if(cards && active===0){
        const stage=costs.phase(number,row)
        if(stage>=0)rowsBeforeFilter++
        if(stage<0 || (stages.value!=='all' && WeddingStages.classify(0,row,number)!==stages.value))return
        if(!ExpenseList.matches(row,choice.pay))return
      }
      if(cards && ((active===2 && number<=5) || (active===3 && number<=4)))return
      if(cards && active===2)rowsBeforeFilter++
      if(cards && active===2 && (milestoneFilter.value!=='all' &&
        WeddingStages.classify(2,row,number)!==milestoneFilter.value || !WeddingTasks.matches(row,choice,due.get(number))))return
      if (!term || row.some(cell => norm(cell.v).includes(term) || (cell.n && norm(cell.n).includes(term)))) {
        entries.push({row, index:i, number:sheets[active].rowNumbers?.[i] ?? i + 1, ordinal:linked && active===2?taskOrdinal:rowOrdinal, section,sectionOrdinal,movable,due:due.get(number)})
      }
    })
    if(lists && active===0)ExpenseList.overview(sheets[0],strip,choice,()=>refresh(true),hasFilters()?entries:null)
    page = resetPage?0:Math.min(page,Math.max(0,Math.ceil(entries.length/pageSize())-1))
    draw()
  }

  function changePage(delta) {
    page += delta
    draw()
    if (delta < 0 && previous.disabled) next.focus({preventScroll:true})
    if (delta > 0 && next.disabled) previous.focus({preventScroll:true})
  }

  async function editCostInline(index,column,value,target){
    const old=sheets[0].rows[index]?.[column]?.v
    if(old===undefined)return
    if(!canWrite()){target.value=old;return}
    value=costs.shorthand(value)
    const parsed=costs.parse(value)
    if(value.trim()&&(!Number.isFinite(parsed)||parsed<0)){
      target.setAttribute('aria-invalid','true')
      toast('Nhập số tiền hợp lệ, ví dụ 12tr, 500k hoặc 1.500.000.')
      return
    }
    saving=true
    reload.disabled=true
    target.removeAttribute('aria-invalid')
    try{
      const next=structuredClone(sheets)
      const row=next[0].rows[index]
      row[column].v=Number.isFinite(parsed)?parsed.toLocaleString('vi-VN',{maximumFractionDigits:6})+' đ':''
      costs.calculate(next,0)
      const saved=await save({sheets:next,version})
      if(!frame.isConnected)return
      if(saved===null)throw Error('Dữ liệu đã đổi. Hãy làm mới.')
      if(costs.status(row)==='Đã trả đủ'&&costs.status(sheets[0].rows[index])!=='Đã trả đủ')celebrate(target)
      applySavedWorkbook(next,saved)
      notify('Đã lưu số tiền.')
    }catch(error){
      target.value=old
      notify(error.message)
    }finally{saving=false;reload.disabled=false}
  }
  function payCost(index,target){
    const actual=sheets[0].rows[index][3]?.v
    const row=sheets[0].rows[index]
    while(row.length<=4)row.push({v:''})
    return editCostInline(index,4,actual,target)
  }
  function draw() {
    drawRows()
    showPicked()
  }
  function drawRows() {
    const perPage = pageSize()
    const offset = page * perPage
    const rows = entries.slice(offset, offset + perPage)
    const total = entries.length
    const taskView=linked && active===2 && !raw
    const unit=taskView?'việc':listView()?'khoản chi':'dòng'
    status.textContent = total > perPage
      ? `${offset + 1}–${offset + rows.length} / ${total} ${unit}`
      : `${total} ${unit}`
    previous.disabled = page === 0
    next.disabled = offset + perPage >= total
    paging.hidden = total <= perPage
    if (!rows.length || !width) {
      const filtered=hasFilters()
      const empty=dashboardElement('div','ww-message ww-empty-state')
      empty.append(dashboardElement('strong','',filtered?'Không tìm thấy mục phù hợp':'Bảng này đang trống'))
      empty.append(dashboardElement('p','',filtered?'Thử từ khóa khác hoặc xóa các bộ lọc.':'Thêm một mục để bắt đầu.'))
      if(filtered)empty.append(dashboardButton('Xóa bộ lọc','wp-switch',resetFilters))
      grid.replaceChildren(empty)
      return
    }

    if(linked && active<4 && !raw){
      const options={edit:editRow,select:picking?selection:null,arrange:arrange[active],allEntries:entries,force:entries.length<rowsBeforeFilter}
      if(active===2)grid.replaceChildren(WeddingTasks.list(rows,{...options,tick:tickTask,setStatus:setTaskStatus,reorder:reorderTask}))
      else if(active===1||active===3)grid.replaceChildren(plannerTimeline(sheets[active],active,rows,editRow,reorderTimeline))
      else grid.replaceChildren(ExpenseList.list(rows,{...options,inline:editCostInline,pay:payCost,reorder:reorderRow,expanded:expandedCosts}))
      return
    }
    if(linked && active>=4 && !raw){
      grid.replaceChildren(workbookReferenceRows(sheets[active],rows,editRow))
      return
    }
    const scroll = dashboardElement('div', 'ww-scroll')
    scroll.dataset.scrollPosition='workbook-grid'
    scroll.tabIndex = 0
    scroll.setAttribute('role', 'region')
    scroll.setAttribute('aria-labelledby', 'ww-title')
    const table = dashboardElement('table')
    const head = dashboardElement('thead')
    const coordinates = dashboardElement('tr')
    for (let i = -1; i < width; i++) {
      const coordinate = dashboardElement('th', '', i < 0 ? '#' : workbookColumn(i))
      coordinate.scope = 'col'
      coordinates.append(coordinate)
      if (i < 0) {
        const edit = dashboardElement('th', 'ww-edit-head', 'Sửa')
        edit.scope = 'col'
        coordinates.append(edit)
      }
    }
    head.append(coordinates)
    const body = dashboardElement('tbody')
    for (const entry of rows) {
      const {row, number, index} = entry
      const rowHeader = row.some(cell => cell.header === true)
      const totalRow = row.some(cell => cell.total === true)
      const single = !rowHeader && row.length === 1 && width > 1
      const line = dashboardElement('tr', rowHeader ? 'ww-header-row' : totalRow ? 'ww-total-row' : single ? 'ww-section-row' : '')
      line.dataset.number = number
      const ordinal = dashboardElement('th', 'ww-ordinal', '')
      ordinal.scope = 'row'
      if(canReorderRow(sheets[active],index)) {
        const group=entries.filter(item=>item.movable && item.section===entry.section)
        if(active>=4)ordinal.append(dashboardElement('small','ww-source-number',String(number)))
        ordinal.append(WeddingTasks.orderControl(body,line,group,entry,'dòng '+entry.ordinal,reorderRow))
      } else ordinal.textContent=String(number)
      line.append(ordinal)
      const edit = dashboardElement('td', 'ww-edit-col')
      const button = dashboardButton('Sửa', 'ww-edit-row', () => editRow(index))
      button.setAttribute('aria-label', 'Sửa dòng ' + (index+1))
      edit.append(button)
      line.append(edit)
      if (single) {
        const cell = workbookCell(row[0], false)
        cell.colSpan = width
        line.append(cell)
      } else {
        for (let i = 0; i < width; i++) {
          let cellData=row[i]
          if(active<4 && !rowHeader && canReorderRow(sheets[active],index) && i===ordinalColumn(sheets[active],index)){
            cellData={...cellData,v:String(entry.sectionOrdinal)}
          }
          const cell = workbookCell(cellData, rowHeader)
          if (linked && active === 0 && i === 5 && (costs.phase(number,row) > 0 || number === 6)) {
            cell.append(dashboardElement('small','ww-payment',costs.status(row)))
          }
          line.append(cell)
        }
      }
      body.append(line)
    }
    table.append(head, body)
    scroll.append(table)
    grid.replaceChildren(scroll)
  }

  addGroup('Kế hoạch của Quân & My',[2,0,3,1].filter(i=>i<sheets.length))
  addGroup('Tham khảo',sheets.slice(4).map((_,i)=>i+4),true)
  picker.addEventListener('change', () => {
    selectSheet(Number(picker.value))
  })
  search.addEventListener('input',()=>refresh(true))
  const resumeSheet = Number.isInteger(resume?.sheet) && sheets[resume.sheet]?.title===resume.title ? resume.sheet : null
  selectSheet(resumeSheet ?? (sheets[initialSheet]?initialSheet:0))
  if (resume) {
    const sheet = sheets[active]
    const row = resume.number===null ? -1 :
      Number.isSafeInteger(resume.number) && resume.number>0 ?
        (sheet.rowNumbers ? sheet.rowNumbers.indexOf(resume.number) : resume.number<=sheet.rows.length ? resume.number-1 : -1) : -1
    if (resume.version===version && resumeSheet!==null &&
      (row>=0 && (resume.kind==='row' || active===1 && resume.kind==='flight') ||
        resume.number===null && ['event','cost'].includes(resume.kind))) {
      raw = resume.raw===true
      refresh()
      editRow(row,resume.kind,undefined,resume)
    } else notify('Không thể mở bản nháp với phiên bản sổ kế hoạch hiện tại.')
  } else if(plan?.title && active===2)editRow(-1,'event',plan)
  if(focusNumber!==undefined){
    const targetIndex=entries.findIndex(entry=>entry.number===focusNumber)
    if(targetIndex>=pageSize()){page=Math.floor(targetIndex/pageSize());draw()}
    const target=grid.querySelector('[data-number="'+focusNumber+'"]')
    if(target){
      const card=target.closest('article,li')||target
      for(const section of [card.closest('details.view-group')])if(section)section.open=true
      card.classList.add('wh-highlight')
      card.scrollIntoView({block:'center'})
    }
  }
  const reconcile=event=>{
    if(!frame.isConnected||disposeEditor||saving||event.detail.version!==version)return
    sheets=event.detail.sheets
    refresh()
  }
  document.addEventListener('wedding-workbook-synced',reconcile)
  return () => {
    document.removeEventListener('wedding-workbook-synced',reconcile)
    disposeWorkbook?.()
  }
}
