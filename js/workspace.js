const workspaceGroups = [
  ['Tổng quan', [['', 'Trang chủ', 'home'], ['overview', 'Tổng quan Khách & Bàn', 'grid']]],
  ['Khách mời & Sảnh tiệc', [['guests', 'Danh sách khách mời', 'users'], ['seating', 'Sơ đồ bàn tiệc', 'map'], ['tables', 'Danh sách bàn tiệc', 'table']]],
  ['Kế hoạch & Tài chính', [['planner', 'Việc cần làm & Lịch', 'check'], ['costs', 'Danh sách chi phí', 'wallet'], ['budget', 'Biểu đồ chi phí', 'chart']]],
  ['Thiệp và phản hồi', [['rsvp', 'RSVP & Lời chúc', 'message'], ['invitation', 'Trung tâm Thiệp cưới', 'mail'], ['prewedding','Đánh giá ảnh Album Prewedding','camera']]],
  ['Cài đặt và quản lý', [['admin', 'Quản trị quyền truy cập', 'shield']]]
]
const workspaceRoute = new Map(workspaceGroups.flatMap(([,items]) => items.map(([key,label,glyph]) => [key,{label,glyph}])))
const routePermission = {planner:'workbook',costs:'workbook',budget:'workbook',invitation:'invitation-editor',rsvp:'invitation-responses'}
let currentRoute = '', requestedRoute, routing = false, workspaceStarted = false, pendingWishCount = 0
let planVersion, planSnapshot
let rsvpMatchSaving = false
let workbookSnapshot, workbookCloudVersion, invitationDraftCloudVersion
let calendarReconciliation
let savedPillTimer
let workspaceInvitationOpen, invitationStatusRequest

// Lists can replace their DOM after every save. Restore both axes of the
// viewport and of each named scroll container before the browser paints.
function preserveWorkspacePosition(host, update) {
  const x = window.scrollX, y = window.scrollY
  const offsets = new Map([...host.querySelectorAll('[data-scroll-position]')].map(node =>
    [node.dataset.scrollPosition, {left:node.scrollLeft,top:node.scrollTop}]))
  try { return update() }
  finally {
    for(const node of host.querySelectorAll('[data-scroll-position]')){
      const position=offsets.get(node.dataset.scrollPosition)
      if(position){node.scrollLeft=position.left;node.scrollTop=position.top}
    }
    if(window.scrollX!==x||window.scrollY!==y)window.scrollTo({left:x,top:y,behavior:'instant'})
  }
}
let queue
const queuePlanKey = scope => 'plan:' + scope

function showSyncStatus({count,error,storageError}) {
  const pill = $('#saveStatus')
  clearTimeout(savedPillTimer)
  pill.dataset.state = error ? 'error' : count ? 'saving' : 'saved'
  pill.textContent = error ? 'Lỗi lưu · Thử lại' : count ? 'Đang lưu (' + count + ')…' : 'Đã lưu'
  if(!error&&!count)pill.insertAdjacentHTML('beforeend',icon('check'))
  pill.title = error || (storageError ? 'Trình duyệt chỉ giữ hàng đợi trong tab này.' : '')
  pill.setAttribute('aria-disabled', String(!error))
  if (!count) savedPillTimer = setTimeout(() => { pill.dataset.state = 'idle' }, 2000)
}
function canRoute(key) {
  return key === '' || workspaceRoute.has(key) && sync.allowed(routePermission[key] || key)
}
function usesManagementMenu() {
  const {owner,access} = sync.status()
  return Boolean(owner && access?.configured && access.active &&
    ['admin','maintainer'].includes(access.role))
}
function shellLink(key, label, glyph) {
  const link = dashboardElement('a','app-link')
  link.href = '#/' + key
  link.title = label
  link.innerHTML = icon(glyph)
  link.append(dashboardElement('span','app-link-text',label))
  if (key === 'rsvp' && pendingWishCount)link.append(dashboardElement('b','app-badge',String(pendingWishCount)))
  if (key === currentRoute)link.setAttribute('aria-current','page')
  link.addEventListener('click', event => {
    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
    event.preventDefault()
    goWorkspace(key)
  })
  return link
}
function shellAction(label,glyph,action) {
  const button=dashboardButton('','app-link',action)
  button.title=label
  button.innerHTML=icon(glyph)
  button.append(dashboardElement('span','app-link-text',label))
  return button
}
function setWorkspaceInvitationOpen(enabled) {
  if(workspaceInvitationOpen===enabled)return
  workspaceInvitationOpen=enabled
  renderShell()
}
function loadWorkspaceInvitationStatus() {
  if(!invitationStatusRequest)invitationStatusRequest=InvitationAPI.status().catch(()=>false).then(enabled=>{
    setWorkspaceInvitationOpen(enabled)
    return enabled
  }).finally(()=>{invitationStatusRequest=null})
  return invitationStatusRequest
}
function shellShortcuts(title) {
  const shortcuts=[]
  if(title==='Thiệp và phản hồi'){
    if(workspaceInvitationOpen){
      const link=dashboardElement('a','app-link app-invitation-link')
      link.href=invitationPage.href
      link.title=invitationPage.title
      link.innerHTML=icon('heart')
      link.append(dashboardElement('span','app-link-text',invitationPage.title))
      link.onclick=event=>{
        if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
        if(!canLeaveInvitation()||!canLeaveSeating())event.preventDefault()
      }
      shortcuts.push(link)
    }
    if(canRoute('guests'))shortcuts.push(shellAction(guestRsvpShortcut.title,'check',()=>goWorkspace('guests',false,true)))
  }else if(title==='Cài đặt và quản lý'&&fullPlan()){
    if(sync.allowed('admin')){
      const remote=dashboardElement('a','app-link')
      remote.href='./remote.html'
      remote.title='Điều khiển trình chiếu'
      remote.innerHTML=icon('camera')
      remote.append(dashboardElement('span','app-link-text',remote.title))
      remote.onclick=event=>{
        if(!canLeaveInvitation()||!canLeaveSeating())event.preventDefault()
      }
      shortcuts.push(remote)
    }
    shortcuts.push(shellAction(dataShortcut.title,'data',()=>{
      if(document.body.classList.contains('drawer-open'))$('#drawerScrim').click()
      openDataMenu()
    }))
  }
  return shortcuts
}
const shortLabels = {'':'Trang chủ',guests:'Khách mời',seating:'Sơ đồ',planner:'Việc cần làm',costs:'Chi phí',rsvp:'RSVP',overview:'Tổng quan',tables:'Bàn tiệc'}
function renderShell() {
  const management = usesManagementMenu()
  document.body.classList.toggle('guest-menu', !management)
  $('#guestHome').hidden = management
  $('#breadcrumb').hidden = !management && !currentRoute
  const nav = $('#workspaceNav')
  nav.replaceChildren()
  $('#mobileNav').replaceChildren()
  if(management&&workspaceInvitationOpen===undefined)loadWorkspaceInvitationStatus()
  if (management) for (const [title, items] of workspaceGroups) {
    const links = [...shellShortcuts(title),...items.filter(([key]) => canRoute(key)).map(item => shellLink(...item))]
    if (!links.length) continue
    const group = dashboardElement('section','app-nav-group')
    group.append(dashboardElement('h2','',title),...links)
    nav.append(group)
  }
  const mobileKeys = ['', 'guests', 'seating', 'planner', 'costs', 'rsvp', 'overview', 'tables']
  if (management) $('#mobileNav').replaceChildren(...mobileKeys.filter(canRoute).slice(0,5).map(key =>
    shellLink(key,shortLabels[key],workspaceRoute.get(key).glyph)))
  $('#breadcrumb').textContent = narrowView.matches && shortLabels[currentRoute] || workspaceRoute.get(currentRoute)?.label || 'Trang chủ'
  $('#data').hidden = !fullPlan()
  $('#data').innerHTML = icon('data')+'<span>Dữ liệu &amp; Sao lưu</span>'
  $('#data').setAttribute('aria-label','Dữ liệu & Sao lưu')
}
function setWishCount(count) {
  if(count===pendingWishCount)return
  pendingWishCount = count
  renderShell()
}
function updateDrawer(open) {
  const mobile = matchMedia('(max-width: 1040px)').matches
  document.body.classList.toggle('drawer-open',open)
  for(const selector of ['.app-topbar','#mobileNav','#workspaceMain','#undoToasts']) {
    $(selector).inert = open
  }
  $('#menuToggle').setAttribute('aria-expanded',String(mobile ? open : !document.body.classList.contains('rail-collapsed')))
  if(open) ($('#workspaceNav a[aria-current]') || $('#workspaceNav a') || $('.app-brand')).focus()
}
function markWorkspace(key, replace = false) {
  currentRoute = key
  const hash = '#/' + key
  if (location.hash !== hash) history[replace ? 'replaceState' : 'pushState'](null,'',hash)
  document.body.dataset.route = key || 'home'
  updateDrawer(false)
  renderShell()
}
function routeFromLocation() {
  return location.hash.startsWith('#/') ? location.hash.slice(2) : ''
}
async function goWorkspace(key, fromHistory = false, guestFilters = false) {
  if (!workspaceStarted) return
  if (!canRoute(key)) key = ''
  requestedRoute = {key, fromHistory, guestFilters}
  if (routing || rsvpMatchSaving || sync.status().pending) return
  routing = true
  try {
    while (requestedRoute) {
      const next = requestedRoute
      requestedRoute = null
      if (!canLeaveInvitation() || (typeof canLeaveSeating==='function' && !canLeaveSeating())) {
        if (next.fromHistory) markWorkspace(currentRoute,true)
        continue
      }
      const fromDrawer = document.body.classList.contains('drawer-open')
      markWorkspace(next.key,next.fromHistory)
      if (!next.key) await renderHome()
      else if (['planner','costs','budget'].includes(next.key)) await openWorkbook(next.key === 'budget', next.key === 'costs' ? 0 : 2)
      else await openPage(next.key==='guests'&&next.guestFilters?'rsvp':routePermission[next.key] || next.key)
      if(!requestedRoute && fromDrawer && !next.guestFilters) {
        const target = Array.from(document.querySelectorAll('#workspaceMain h1,#workspaceMain h2')).find(el=>el.getClientRects().length) || $('#workspaceMain')
        target.tabIndex = -1
        target.focus({preventScroll:true})
      }
      if(!requestedRoute)window.scrollTo({top:0,behavior:'instant'})
    }
  } finally { routing = false }
}
function kickRequestedRoute() {
  if (requestedRoute && !routing && !sync.status().pending) queueMicrotask(() => {
    if(requestedRoute && !routing) goWorkspace(requestedRoute.key,requestedRoute.fromHistory,requestedRoute.guestFilters)
  })
}

function equivalentSnapshot(left,right) {
  if(left===right)return true
  if(!left||!right||typeof left!=='object'||typeof right!=='object')return false
  const keys=Object.keys(left)
  return keys.length===Object.keys(right).length && keys.every(key=>Object.hasOwn(right,key)&&equivalentSnapshot(left[key],right[key]))
}
async function sendWorkspaceChange(row, owner, retrying) {
  if (owner !== sync.status().owner || !sync.status().access?.active) throw Error('Đăng nhập lại để tiếp tục lưu.')
  if (row.key.startsWith('plan:')) {
    const scope = row.key.slice(5)
    let version
    if(retrying){
      const remote=await sync.readSnapshot(scope)
      if(remote.version===row.expected+1&&['full','tables'].includes(scope)&&equivalentSnapshot(remote.payload,row.payload))version=remote.version
      else if(remote.version!==row.expected)throw Error('Xung đột phiên bản. Hãy tải thay đổi đang chờ lưu trong Tài khoản để đối chiếu.')
    }
    version ??= await sync.writeSnapshot(scope,row.expected,row.payload)
    if(!planSnapshot || planSnapshot.version<=version)planSnapshot = {scope,payload:row.payload,version}
    if(planScope===scope)planVersion=version
    return version
  }
  if(row.key==='workbook'){
    let version
    if(retrying){
      const remote=await sync.readWorkbook()
      if(remote.version===row.expected+1&&equivalentSnapshot(remote.sheets,row.payload))version=remote.version
      else if(remote.version!==row.expected)throw Error('Xung đột phiên bản sổ. Hãy tải thay đổi đang chờ lưu trong Tài khoản để đối chiếu.')
    }
    version ??= await sync.background('workbook-save',{version:row.expected,sheets:row.payload})
    workbookCloudVersion=version
    if (row.derivedDates) calendarReconciliation = {owner, version}
    reconcileWorkbook(owner,row.revision,row.derivedDates ? row.id : undefined)
    return version
  }
  if(row.key.startsWith('wish:') || row.key.startsWith('rsvp:')){
    if(!sync.allowed('invitation-responses'))throw Error('Bạn chưa được cấp quyền quản lý phản hồi.')
    const {id,remove,approved}=row.payload
    if(row.key.startsWith('rsvp:'))return InvitationAPI.adminDeleteRsvp(id)
    if(remove)return InvitationAPI.adminDeleteWish(id)
    return InvitationAPI.adminSetWishApproved(id,approved)
  }
  if(row.key==='invitation-draft'){
    if(!sync.allowed('invitation-editor'))throw Error('Bạn chưa được cấp quyền chỉnh sửa thiệp.')
    if(retrying){
      const draft=await InvitationAPI.draft()
      if(draft.version===row.expected+1&&equivalentSnapshot(draft.data,row.payload)){
        invitationDraftCloudVersion=draft.version
        return draft.version
      }
      if(draft.version!==row.expected)throw Error('Bản nháp thiệp có phiên bản mới trên Cloud.')
    }
    const saved=await InvitationAPI.save(row.payload,row.expected)
    invitationDraftCloudVersion=saved.version
    return saved.version
  }
  if(row.key==='invitation-enabled'){
    if(!sync.allowed('invitation-editor'))throw Error('Bạn chưa được cấp quyền chỉnh sửa thiệp.')
    const enabled=await InvitationAPI.toggle(row.payload.enabled)
    setWorkspaceInvitationOpen(enabled)
    return enabled
  }
  if(row.key.startsWith('member:') || row.key.startsWith('pages:')){
    const action=row.key.split(':')[0]
    await sync.background(action,row.payload)
    if(action==='pages'&&row.payload.target_role===sync.status().access?.role){
      await sync.run('access')
      if(!canRoute(currentRoute))goWorkspace('',true)
      else renderShell()
    }
    return
  }
  throw Error('Thao tác lưu không hợp lệ.')
}

async function loadWorkspaceBook(force = false) {
  const pending = queue.latest('workbook')
  if(pending){
    workbookCloudVersion ??= pending.expected
    return workbookSnapshot = {version:pending.revision,sheets:pending.payload}
  }
  const owner=sync.status().owner
  const calendarPending = calendarReconciliation?.owner === owner ? calendarReconciliation : null
  if(workbookSnapshot && !force && !calendarPending)return workbookSnapshot
  const snapshot = await sync.readWorkbook()
  if(owner!==sync.status().owner||!sync.allowed('workbook'))throw Error('Quyền truy cập đã thay đổi.')
  if(queue.latest('workbook'))return loadWorkspaceBook()
  if (calendarPending) {
    if (snapshot.version < calendarPending.version) throw Error('Chưa tải được lịch mới. Hãy bấm Làm mới và thử lại.')
    calendarReconciliation = undefined
  }
  workbookCloudVersion = snapshot.version
  return workbookSnapshot = snapshot
}
async function reconcileWorkbook(owner, revision, derivedId){
  try{
    const latest=await sync.readWorkbook()
    const pending=queue.latest('workbook')
    if(sync.status().owner!==owner||pending && pending.id!==derivedId||
      workbookSnapshot?.version!==revision||workbookCloudVersion!==latest.version)return
    const changed=!equivalentSnapshot(workbookSnapshot.sheets,latest.sheets)
    workbookSnapshot={version:revision,sheets:latest.sheets}
    if (derivedId) calendarReconciliation = undefined
    if(changed){
      document.dispatchEvent(new CustomEvent('wedding-workbook-synced',{detail:workbookSnapshot}))
      if(homePanel)refreshHome(homePanel)
    }
  }catch{ /* Keep the optimistic copy until the next successful refresh. */ }
}
function workbookDateGuard() {
  if (queue.latest('workbook')?.derivedDates) {
    return 'Đang lưu ngày lễ và cập nhật hạn công việc. Hãy đợi hoàn tất hoặc dùng Hoàn tác.'
  }
  if (calendarReconciliation && calendarReconciliation.owner === sync.status().owner) {
    return 'Đang tải lịch và hạn mới. Nếu chưa thấy cập nhật, hãy bấm Làm mới.'
  }
  return ''
}

function saveWorkspaceBook({version,sheets,undo,derivedDates}) {
  if(!sync.allowed('workbook'))throw Error('Bạn chưa được cấp quyền sửa sổ kế hoạch.')
  if(version !== workbookSnapshot?.version)return null
  const guard = workbookDateGuard()
  if (guard) throw Error(guard)
  if (derivedDates && queue.latest('workbook')) throw Error('Hãy đợi các thay đổi trong sổ lưu xong trước khi đổi ngày lễ hoặc hạn hàng loạt.')
  if (sheets[2]?.scheduleRevision !== workbookSnapshot.sheets[2]?.scheduleRevision) return null
  const revision = version + 1
  const id = queue.enqueue('workbook',sheets,{expected:workbookCloudVersion,revision,undo:!!undo,
    delay:undo?5000:undefined,derivedDates})
  const previous = workbookSnapshot
  workbookSnapshot = {version:revision,sheets}
  if(undo)undoToast(undo.label,() => {
    const restored = undo.restore(workbookSnapshot.sheets)
    if(!queue.cancel(id,undo.restore))return false
    workbookSnapshot = {version:queue.latest('workbook')?.revision ?? previous.version,sheets:restored}
    undo.refresh?.(workbookSnapshot)
    return true
  })
  return revision
}

function undoToast(label, undo) {
  const row = dashboardElement('div','app-undo')
  const button = dashboardButton('Hoàn tác (5s)','btn-secondary',() => {
    try {
      if (!undo()) return
      row.remove()
      clearInterval(timer)
      toast('Đã hoàn tác')
    } catch(error) { toast(error.message) }
  })
  row.append(dashboardElement('span','',label),button)
  $('#undoToasts').append(row)
  const until = Date.now() + 5000
  const timer = setInterval(() => {
    const remaining = Math.ceil((until-Date.now())/1000)
    if(remaining<=0){clearInterval(timer);row.remove()}
    else button.textContent = 'Hoàn tác (' + remaining + 's)'
  },200)
}

function celebrate(target) {
  if (!target || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const {x,y,width,height} = target.getBoundingClientRect()
  const burst = dashboardElement('div','app-confetti')
  burst.setAttribute('aria-hidden','true')
  burst.style.left = (x + width/2) + 'px'
  burst.style.top = (y + height/2) + 'px'
  for (let i = 0; i < 12; i++) {
    const particle = burst.appendChild(dashboardElement('i'))
    const angle = (i/12)*Math.PI*2
    particle.style.setProperty('--x', Math.cos(angle)*(28+i*3) + 'px')
    particle.style.setProperty('--y', Math.sin(angle)*(28+i*3) + 'px')
    particle.style.backgroundPosition = (i%4)*100/3+'% '+(Math.floor(i/4)%2)*100+'%'
  }
  document.body.append(burst)
  setTimeout(() => burst.remove(),700)
}

function initWorkspace() {
  queue = createSyncQueue({
    storage: authStore,
    namespace: 'wedding-queue:' + location.pathname.replace(/index\.html$/, '') + ':' + window.weddingConfig.url,
    changed: showSyncStatus,
    send: sendWorkspaceChange
  })
  renderShell()
  const drawerMedia = matchMedia('(max-width: 1040px)')
  drawerMedia.addEventListener('change', () => {
    const focused = $('.app-sidebar').contains(document.activeElement)
    updateDrawer(false)
    if(focused) $('#menuToggle').focus()
  })
  $('#menuToggle').onclick = () => {
    if(!drawerMedia.matches) document.body.classList.toggle('rail-collapsed')
    updateDrawer(drawerMedia.matches)
  }
  $('#drawerScrim').onclick = () => {
    updateDrawer(false)
    $('#menuToggle').focus()
  }
  $('#saveStatus').onclick = () => {
    if (!queue.status().error) return
    const error = queue.status().error
    toast(error)
    if(!sync.status().owner)cloudMenu()
    else queue.retry()
  }
  $('#data').onclick = openDataMenu
  window.addEventListener('hashchange', () => goWorkspace(routeFromLocation(),true))
  narrowView.addEventListener('change', renderShell)
  window.addEventListener('online', () => { if(sync.status().access)queue.retry() })
  const warn = event => { event.preventDefault(); event.returnValue = '' }
  // Register beforeunload only during outstanding mutations.
  const syncObserver = new MutationObserver(() => {
    if (queue.status().count) window.addEventListener('beforeunload',warn)
    else window.removeEventListener('beforeunload',warn)
  })
  syncObserver.observe($('#saveStatus'),{childList:true})
  document.addEventListener('keydown',event => {
    if(!document.body.classList.contains('drawer-open'))return
    if(event.key==='Escape')$('#drawerScrim').click()
    if(event.key==='Tab'){
      const first=$('.app-brand'), last=$('#drawerScrim')
      if(document.activeElement === (event.shiftKey ? first : last)){
        event.preventDefault()
        const next = event.shiftKey ? last : first
        next.focus()
      }
    }
  })
}

function setGuestFields(ids, fields, index) {
  if (!ids.length || !editable() || !['full','guests'].includes(planScope)) return
  const chosen=new Set(ids)
  const next={...state,guests:state.guests.map(guest=>chosen.has(guest.id)?{...guest,...fields}:guest)}
  const key=Object.keys(fields)[0]
  if(Number.isInteger(index)&&!filters[key]){
    const candidate=pagePlan(next,planScope)
    commitPlan(candidate,'Đã cập nhật khách mời',undefined,()=>{
      const guest=state.guests[index]
      const match=matched.findIndex(item=>item.id===guest.id)
      if(match>=0)matched[match]=guest
      const label=key==='invite'?currentInvite(guest.invite):guest.rsvp
      for(const select of document.querySelectorAll('[data-quick="'+key+'"][data-i="'+index+'"]')){
        select.value=label
        select.dataset.tone=guestTone(label)
      }
    })
  }else save(next,'Đã cập nhật khách mời')
}
function deleteGuests(ids) {
  const chosen=new Set(ids)
  const removed=state.guests.map((guest,index)=>({guest,index})).filter(item=>chosen.has(item.guest.id))
  if(!removed.length)return
  const scope=planScope
  const candidate=pagePlan({...state,guests:state.guests.filter(g=>!chosen.has(g.id))},scope)
  for(const id of chosen)selectedGuests.delete(id)
  commitPlan(candidate,removed.length===1?'Đã xóa '+removed[0].guest.name:'Đã xóa '+removed.length+' khách',plan=>{
    const guests=plan.guests.slice()
    for(const {guest,index} of removed){
      if(guests.some(g=>g.id===guest.id))throw Error('Mã khách đã được dùng lại.')
      const occupied=guests.filter(g=>g.table===guest.table)
      const table=plan.tables.find(t=>t.id===guest.table)
      const noRoom=table&&occupied.length>=table.capacity
      const seatTaken=ownSeat=>occupied.some(g=>g.seat===ownSeat)
      guests.splice(index,0,{...guest,table:noRoom?null:guest.table,seat:noRoom||seatTaken(guest.seat)?null:guest.seat})
    }
    return pagePlan({...plan,guests},scope)
  })
}
const selectedGuests = new Set()
const inviteStates = ['Chưa mời','Đã gửi','Đã xem']
const rsvpStates = ['Chờ phản hồi','Tham dự','Từ chối']
const guestTone = value => ({'Tham dự':'done','Đã xem':'done','Đã gửi':'doing','Từ chối':'off'})[value] ?? 'todo'
function currentInvite(value){
  if(value==='Đã xem')return value
  return /^da (moi|gui|trao|phat)/.test(norm(value))?'Đã gửi':'Chưa mời'
}
function guestAction(guest,key,index) {
  const text=key==='table'?(guest.table?'Bàn '+tableLabel(guest.table):'Chưa xếp'):
    key==='invite'?currentInvite(guest.invite):(guest.rsvp||rsvpStates[0])
  if(!editable()||key==='table'&&!fullPlan()&&!sync.allowed('seating',true))return esc(text)
  if(key!=='table'){
    const states=key==='invite'?inviteStates:rsvpStates
    const title=(key==='invite'?'Thiệp của ':'Phản hồi của ')+guest.name
    return '<select class="guest-pill" data-quick="'+key+'" data-tone="'+guestTone(text)+'" data-i="'+index+'" aria-label="'+esc(title)+'">'+
      options(states.includes(text)?states:[text,...states],text)+'</select>'
  }
  return '<button type="button" class="guest-pill" aria-haspopup="dialog" data-act="quick-'+key+'" data-i="'+index+'" aria-label="'+
    esc('Chọn bàn cho '+guest.name+' · '+text)+'">'+esc(text)+'</button>'
}
function drawBulkBar() {
  $('#guestBulk')?.remove()
  if(page!==1||!editable()||!selectedGuests.size)return
  const bar=dashboardElement('div','app-bulk')
  bar.id='guestBulk'
  const ids=[...selectedGuests]
  bar.append(dashboardElement('strong','',ids.length+' khách'),
    dashboardButton('Bỏ chọn','btn-ghost',()=>{selectedGuests.clear();refresh()}))
  if(fullPlan()||sync.allowed('seating',true)){
    bar.append(dashboardButton('Gán bàn','btn-secondary',()=>fullPlan()?moveGroup(ids):openPage('seating').then(()=>moveGroup(ids))))
  }
  const invites=dashboardElement('select')
  invites.setAttribute('aria-label','Đổi trạng thái thiệp hàng loạt')
  invites.add(new Option('Đổi trạng thái thiệp',''))
  for(const value of inviteStates)invites.add(new Option(value,value))
  invites.onchange=()=>{if(invites.value)setGuestFields(ids,{invite:invites.value})}
  bar.append(invites,dashboardButton('Sao chép link mời','btn-secondary',async()=>{
    const guests=state.guests.filter(g=>selectedGuests.has(g.id))
    try{
      await navigator.clipboard.writeText(guests.map(g=>g.name+' — '+invitationLink(g)).join('\n'))
      toast('Đã sao chép '+guests.length+' link mời. Dán vào tin nhắn để gửi.')
    }catch{toast('Trình duyệt chưa cho phép sao chép liên kết.')}
  }),dashboardButton('Xóa','btn-danger',()=>deleteGuests(ids)))
  $('#content').append(bar)
}
function guestSelection(index, guest){
  return '<input type="checkbox" class="guest-select" data-guest-select="'+index+'" aria-label="'+esc('Chọn '+guest.name)+'"'+
    (selectedGuests.has(guest.id)?' checked':'')+'>'
}
function invitationLink(guest) {
  const url=new URL('./thiep-cuoi.html',location.href)
  url.search=new URLSearchParams({guest:guest.name})
  return url.href
}
function guestNameDistance(a,b) {
  let previous=Array.from({length:b.length+1},(_,i)=>i)
  for(let i=1;i<=a.length;i++){
    const next=[i]
    for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,previous[j]+1,previous[j-1]+(a[i-1]!==b[j-1]))
    previous=next
  }
  return previous[b.length]
}
function canLinkRsvp(){
  return !!sync.status().owner&&admin()&&fullPlan()&&sync.allowed('invitation-responses')
}
async function showRsvpMatch(response, onLinked) {
  if(!responsesOpen||!canLinkRsvp()||rsvpMatchSaving)return
  const owner=sync.status().owner
  const planPending=()=>queue.entries().some(row=>row.key.startsWith('plan:'))
  if(planPending())return toast('Đợi danh sách khách lưu xong rồi liên kết RSVP.')
  modal('Khớp khách mời',`<p id="rsvpMatchInfo"></p><p id="rsvpMatchLoading" role="status">Đang tải danh sách khách mời…</p>`)
  const info=$('#rsvpMatchInfo')
  info.textContent=response.guest_name+' · '+(response.attending?'Tham dự, '+response.guest_count+' người':'Không tham dự')
  const isCurrent=()=>dialog.open&&info.isConnected&&responsesOpen&&owner===sync.status().owner
  try {
    const {payload:plan,version}=await sync.readSnapshot('full')
    if(!isCurrent())return
    if(!plan)throw Error('Hãy khởi tạo danh sách khách mời trước khi liên kết RSVP.')
    const names=[response.invited_as,response.guest_name].filter(Boolean).map(norm)
    const ranked=plan.guests.map(guest=>({
      guest, score:Math.min(...names.map(name=>guestNameDistance(name,norm(guest.name))))
    })).sort((a,b)=>a.score-b.score)
    const form=dashboardElement('form')
    form.innerHTML=`
      <div class="buttons rsvp-match-modes" role="group" aria-label="Cách liên kết RSVP">
        <button type="button" data-mode="existing">Chọn khách có sẵn</button>
        <button type="button" data-mode="new">Tạo khách mới</button>
      </div>
      <fieldset class="rsvp-match-fields" data-panel="existing">
        <label>Tìm theo tên hoặc mã khách<input type="search" name="query" autocomplete="off"></label>
        <label>Khách mời tương ứng<select name="guest" required></select></label>
      </fieldset>
      <fieldset class="rsvp-match-fields" data-panel="new">
        <label>Họ và tên<input name="guestName" maxlength="80" required></label>
        <label>Phía<select name="side"><option>Nhà trai</option><option>Nhà gái</option></select></label>
        <p>Khách mới được thêm ở trạng thái chưa xếp bàn.</p>
      </fieldset>
      <div class="buttons"><button type="button" data-act="close">Hủy</button><button class="primary"></button></div>`
    const {query,guest,guestName,side}=form.elements
    const submit=form.querySelector('.primary')
    const modes=[...form.querySelectorAll('[data-mode]')]
    const panels=[...form.querySelectorAll('[data-panel]')]
    let mode
    guestName.value=response.guest_name
    side.value=response.side==='bride'?'Nhà gái':'Nhà trai'
    function setMode(next){
      mode=next
      for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.mode===mode))
      for(const panel of panels)panel.disabled=panel.hidden=panel.dataset.panel!==mode
      submit.textContent=mode==='new'?'Thêm vào danh sách':'Cập nhật danh sách'
      submit.disabled=mode==='existing'&&!guest.value
      $('#error').textContent=''
    }
    function fillGuests(selected){
      const search=norm(query.value)
      const matches=ranked.filter(({guest})=>norm([guest.name,guest.id,guest.side,guest.group].join(' ')).includes(search))
      guest.replaceChildren(new Option(matches.length?'Chọn khách mời':'Không tìm thấy khách mời',''))
      for(const {guest:item,score} of matches){
        guest.add(new Option([item.name,item.id,item.side,item.group,score<=2?'Gợi ý':''].filter(Boolean).join(' · '),item.id))
      }
      if(matches.some(({guest})=>guest.id===selected))guest.value=selected
      submit.disabled=!guest.value
    }
    fillGuests(ranked[0]?.score===0&&ranked[1]?.score!==0?ranked[0].guest.id:null)
    query.oninput=()=>fillGuests(guest.value)
    guest.onchange=()=>{submit.disabled=!guest.value}
    for(const button of modes)button.onclick=()=>setMode(button.dataset.mode)
    modes[0].disabled=!ranked.length
    $('#rsvpMatchLoading').replaceWith(form)
    setMode(ranked.length?'existing':'new')
    form.onsubmit=async event=>{
      event.preventDefault()
      if(!isCurrent()||!canLinkRsvp()||rsvpMatchSaving)return
      const errorBox=$('#error')
      if(planPending()){
        errorBox.textContent='Đợi danh sách khách lưu xong, rồi mở lại phản hồi để chọn khách.'
        return
      }
      const name=guestName.value.trim()
      if(mode==='new'&&!name){
        errorBox.textContent='Hãy nhập họ tên khách mời.'
        guestName.focus()
        return
      }
      const target=mode==='new'?{name,side:side.value}:{guestId:guest.value}
      if(mode==='existing'&&!target.guestId)return
      const closeButtons=[...dialog.querySelectorAll('[data-act="close"]')]
      const preventClose=event=>event.preventDefault()
      dialog.addEventListener('cancel',preventClose)
      rsvpMatchSaving=true
      for(const control of [...modes,...panels,...closeButtons,submit])control.disabled=true
      submit.textContent='Đang liên kết…'
      errorBox.textContent=''
      try{
        const linked=await InvitationAPI.adminLinkRsvp(response.id,version,target)
        if(isCurrent()){
          dialog.close()
          onLinked(linked)
        }
      }catch(error){
        if(isCurrent()){
          for(const control of [...modes,...closeButtons])control.disabled=false
          modes[0].disabled=!ranked.length
          setMode(mode)
          errorBox.textContent=error.message
        }
      }finally{
        // Even when the reply is lost, the server may have committed the update.
        if(owner===sync.status().owner)planSnapshot=undefined
        rsvpMatchSaving=false
        dialog.removeEventListener('cancel',preventClose)
        kickRequestedRoute()
      }
    }
    if(!ranked.length)guestName.focus()
  }catch(error){
    if(isCurrent()){
      $('#rsvpMatchLoading').remove()
      $('#error').textContent=error.message
    }
  }finally{cloudStatus()}
}
function mountInvitationCenter(host, resumeId) {
  const panel=dashboardElement('section','app-invitation')
  const tabs=dashboardElement('div','app-tabs')
  const area=dashboardElement('div','app-invitation-area')
  const heading=dashboardElement('div','app-invitation-head')
  const access=dashboardElement('div','app-invite-access')
  const visibilityStatus=dashboardElement('span','','Đang tải trạng thái thiệp…')
  visibilityStatus.setAttribute('role','status')
  const visibility=dashboardButton('Mở hoặc đóng thiệp','btn-secondary')
  visibility.hidden=true
  access.append(visibilityStatus,visibility)
  heading.append(dashboardElement('h1','','Trung tâm Thiệp cưới'),access)
  panel.append(heading,tabs,area)
  host.replaceChildren(panel)
  function setEnabled(enabled){
    visibility.hidden=false
    visibilityStatus.textContent=enabled?'Khách có thể mở thiệp':'Thiệp đang đóng với khách'
    visibility.textContent=enabled?'Ngừng cho khách xem':'Mở thiệp cho khách'
    visibility.dataset.enabled=String(enabled)
    visibility.onclick=()=>{
      const confirmMessage=enabled?'Đóng thiệp với khách? Các liên kết đã chia sẻ sẽ không mở được thiệp.':'Mở thiệp cho khách? Khách sẽ thấy nội dung đang công khai khi mở liên kết.'
      if(!window.confirm(confirmMessage))return
      queue.enqueue('invitation-enabled',{enabled:!enabled})
      setEnabled(!enabled)
    }
  }
  function loadEnabled(){
    const pending=queue.latest('invitation-enabled')
    if(pending)return setEnabled(pending.payload.enabled)
    InvitationAPI.status().then(setEnabled,()=>{
      visibility.textContent='Thử lại'
      visibilityStatus.textContent='Chưa tải được trạng thái thiệp.'
      visibility.hidden=false
      visibility.onclick=loadEnabled
    })
  }
  loadEnabled()
  let active
  const tabNames={preview:'Xem thiệp của khách',links:'Sao chép link/lời nhắn',editor:'Chỉnh sửa nội dung'}
  const buttons=Object.entries(tabNames).map(([key,label])=>{
    const button=dashboardButton(label,'btn-secondary',()=>select(key))
    tabs.append(button)
    return [key,button]
  })
  function select(key){
    if(active===key||active==='editor'&&!InvitationEditor.canLeave())return
    if(active==='editor')InvitationEditor.dispose()
    active=key
    for(const [id,button] of buttons)button.setAttribute('aria-pressed',String(key===id))
    area.replaceChildren()
    if(key==='editor')return InvitationEditor.mount(area,{
      async readDraft(){
        const current=queue.latest('invitation-draft')
        if(current)return {data:current.payload,version:current.expected,enabled:queue.latest('invitation-enabled')?.payload.enabled??(visibility.dataset.enabled==='true')}
        const draft=await InvitationAPI.draft()
        invitationDraftCloudVersion=draft.version
        return draft
      },
      saveDraft(data,draftVersion,enabled){
        const expected=invitationDraftCloudVersion??queue.latest('invitation-draft')?.expected??draftVersion
        queue.enqueue('invitation-draft',data,{expected})
        return {data,version:expected,enabled}
      },
      pending:()=>Boolean(queue.latest('invitation-draft')),
      publishVersion:version=>invitationDraftCloudVersion??version,
      published:version=>{invitationDraftCloudVersion=version}
    })
    if(key==='links')return mountInviteLinks(area)
    const toolbar=dashboardElement('div','app-preview-tools')
    const iframe=dashboardElement('iframe','app-preview')
    iframe.title='Thiệp cưới ở chế độ khách'
    iframe.src='./thiep-cuoi.html'
    const mobile=dashboardButton('Mobile 390px','btn-secondary',()=>size(true))
    const desktop=dashboardButton('Desktop','btn-secondary',()=>size(false))
    function size(narrow){
      iframe.classList.toggle('phone-preview',narrow)
      mobile.setAttribute('aria-pressed',String(narrow))
      desktop.setAttribute('aria-pressed',String(!narrow))
    }
    toolbar.append(mobile,desktop)
    area.append(dashboardElement('p','app-invite-help','Xem nội dung khách thấy khi mở liên kết.'),toolbar,iframe)
    size(false)
  }
  select(resumeId?'editor':'preview')
}
async function mountInviteLinks(host) {
  const scope=fullPlan()?'full':'guests'
  const allowed=sync.status().access?.capabilities?.includes('details')||fullPlan()||sync.allowed('guests',true)
  if(!allowed){
    host.append(dashboardElement('p','','Cần quyền xem tên khách để sao chép lời mời cá nhân hóa.'))
    return
  }
  const message=dashboardElement('p','app-invite-help','Sau khi sao chép, dán link hoặc lời nhắn vào ứng dụng nhắn tin. Cập nhật trạng thái thiệp ở Danh sách khách mời sau khi gửi.')
  const filters=dashboardElement('div','app-invite-filters')
  const search=dashboardElement('input')
  search.type='search'
  search.placeholder='Tên hoặc mã khách'
  search.setAttribute('aria-label','Tìm theo tên hoặc mã khách')
  const statusFilter=dashboardElement('select')
  statusFilter.setAttribute('aria-label','Lọc theo trạng thái thiệp')
  statusFilter.add(new Option('Tất cả trạng thái',''))
  for(const value of inviteStates)statusFilter.add(new Option(value,value))
  const result=dashboardElement('p','app-invite-result','Đang tải khách mời…')
  result.setAttribute('role','status')
  const content=dashboardElement('div','app-invite-list')
  const clear=dashboardButton('Xóa bộ lọc','btn-ghost',()=>{
    search.value=statusFilter.value=''
    draw()
    search.focus()
  })
  clear.hidden=true
  filters.append(search,statusFilter,clear)
  filters.hidden=true
  host.append(message,filters,result,content)
  let plan
  try{plan=await getPlanForWorkspace(scope)}
  catch(error){
    result.textContent='Chưa tải được danh sách khách. '+error.message
    content.append(dashboardButton('Thử lại','btn-secondary',()=>{host.replaceChildren();mountInviteLinks(host)}))
    return
  }
  if(!result.isConnected)return
  if(!plan?.guests.length){result.textContent='Chưa có khách mời.';return}
  filters.hidden=false
  function draw(){
    const guests=(queue.latest(queuePlanKey(scope))?.payload ?? plan).guests
    const query=norm(search.value)
    const matched=guests.filter(guest=>norm(guest.name+' '+guest.id).includes(query)&&
      (!statusFilter.value||currentInvite(guest.invite)===statusFilter.value))
    clear.hidden=!search.value&&!statusFilter.value
    result.textContent=matched.length?matched.length+' / '+guests.length+' khách mời':'Không tìm thấy khách mời theo bộ lọc.'
    content.replaceChildren(...matched.map(guest=>{
      const row=dashboardElement('article','app-invite-row')
      const name=dashboardElement('strong','',guest.name)
      const status=dashboardElement('small','app-invite-status',currentInvite(guest.invite))
      const copy=async compose=>{
        try{
          await navigator.clipboard.writeText(compose(invitationLink(guest)))
          toast('Đã sao chép. Dán vào tin nhắn để gửi.')
        }catch{toast('Trình duyệt chưa cho phép sao chép. Hãy thử lại.')}
      }
      const copyLink=dashboardButton('Sao chép link','btn-secondary',()=>copy(link=>link))
      const copyMessage=dashboardButton('Sao chép lời nhắn Zalo','btn-ghost',()=>copy(link=>
        'Quân & My thân mời '+guest.name+' đến chung vui trong ngày cưới của chúng mình. Xem thiệp và xác nhận tham dự tại '+link))
      copyLink.setAttribute('aria-label','Sao chép link cho '+guest.name)
      copyMessage.setAttribute('aria-label','Sao chép lời nhắn Zalo cho '+guest.name)
      row.append(name,status,copyLink,copyMessage)
      return row
    }))
  }
  search.oninput=draw
  statusFilter.onchange=draw
  draw()
}

function animateKpi(node, value, format) {
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const start=performance.now()
  const tick=now=>{
    if(!node.isConnected)return
    const progress=Math.min(1,(now-start)/440)
    node.textContent=format(Math.round(value*(1-(1-progress)**3)))
    if(progress<1)requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
