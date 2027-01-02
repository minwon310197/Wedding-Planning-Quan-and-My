const $=s=>document.querySelector(s)
const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>'&#'+ch.charCodeAt(0)+';')
const pad=n=>n==null?'—':String(n).padStart(2,'0')
const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d').trim()
const paths={
 home:'M3 10.5 12 3l9 7.5M5 9v12h14V9M10 21v-7h4v7',
 heart:'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8Z',
 book:'M4 19V4a2 2 0 0 1 2-2h14v20H6a2 2 0 1 1 0-4h14M8 6h8M8 10h5',
 wallet:'M20 8V5H5a2 2 0 0 0 0 4h16v11H5a2 2 0 0 1-2-2V7M21 12h-5a2 2 0 0 0 0 4h5M16 14h.01',
 mail:'M3 5h18v14H3zM3 6l9 7 9-7',
 message:'M21 11a8 8 0 0 1-8 8H6l-3 2v-7a8 8 0 0 1 8-11h2a8 8 0 0 1 8 8Z M8 11h8',
 shield:'M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10Z M9 12l2 2 4-4',
 send:'M22 2 9 15M22 2l-7 20-6-7-7-6Z',
 sparkle:'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 camera:'M3 6h4l2-3h6l2 3h4v15H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 users:'M15 21v-2a5 5 0 00-5-5H7a5 5 0 00-5 5v2M12.5 7a4 4 0 11-8 0 4 4 0 018 0M16 3a4 4 0 010 8M17 14q5 1 5 7',
 map:'M3 4h18v16H3zM12 4v16M9.5 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm9 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-9 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm9 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
 table:'M19 12a7 7 0 11-14 0 7 7 0 0114 0M10 1h4M10 23h4M1 10v4M23 10v4M3 5l2-2M19 3l2 2M3 19l2 2M19 21l2-2',
 data:'M3 6a9 3.5 0 1018 0 9 3.5 0 10-18 0M3 6v12a9 3.5 0 0018 0V6M3 12a9 3.5 0 0018 0',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',down:'M6 9l6 6 6-6',
 search:'M18 10a7.5 7.5 0 11-15 0 7.5 7.5 0 0115 0M16 16l5 5',
 turn:'M3 11a9 9 0 119 10M3 4v7h7',reset:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
 close:'M6 6l12 12M18 6L6 18',more:'M5 12h.1M12 12h.1M19 12h.1',
 move:'M3 7h17l-4-4M21 17H4l4 4',check:'M4 12l5 5L20 6',
 edit:'M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4',save:'M12 3v12M7 10l5 5 5-5M3 16v5h18v-5',
 seat:'M5 13V6a3 3 0 013-3h8a3 3 0 013 3v7M3 13h18v5H3zM6 18v3M18 18v3',
 list:'M8 5h13M8 12h13M8 19h13M3 5h.2M3 12h.2M3 19h.2',
 chart:'M4 20V10M10 20V4M16 20v-7M22 20H2',
 sliders:'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
 print:'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11h1',
 panel:'M3 4h18v16H3zM15 4v16'
}
const icon=name=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="${name==='more'?4:1.75}"><path d="${paths[name]}"/></svg>`
const control=(id,img,label)=>`<button id="${id}" title="${label}" aria-label="${label}">${icon(img)}</button>`
const pages=['Tổng quan','Khách mời','Sơ đồ bàn tiệc','Bàn tiệc']
const dialog=$('#editorDialog')
let state={guests:[],tables:Model.tables,demo:false}
function validate(obj){
  let tables=Model.validateTables(obj.tables)
  if(tables.some(table=>table.position))tables=Model.roomOrder(tables,Model.roomPositions(tables))
  return {guests:Model.validate(obj.guests,tables),tables,demo:obj.demo===true}
}
let authStore
try{authStore=window.sessionStorage}catch{}
const sync=createWeddingSync(window.weddingConfig||{},pagePlan,fetch,authStore)
let invitationEditing=false
let responsesOpen=false
let workbookOpen=false,workbookAccessTimer,homePanel=null
let planScope, viewGeneration=0
const draftPages={guest:'guests',table:'tables',move:'seating',group:'seating',book:'workbook',invitation:'invitation-editor'}
const localDrafts=window.WeddingDrafts=createWeddingDrafts(()=>{
  const {access,owner}=sync.status()
  if(!owner||owner!==access?.id||!access.active||!access.configured)return null
  return {id:owner,project:window.weddingConfig.url,
    can:kind=>Object.hasOwn(draftPages,kind)&&sync.allowed(draftPages[kind],true)}
},message=>toast(message),undefined,owner=>{
  // A workbook access refresh temporarily clears the policy. Only an already
  // bound editor may finish a local keystroke under the same signed-in UID.
  const status=sync.status()
  return status.pending && !status.access && status.owner===owner
})

let formDraft, disposeBook
function draftPanel(){
  const hero=$('.wd-hero')
  const rows=localDrafts.list()
  if(!rows.length||!hero)return
  const box=dashboardElement('section','local-drafts')
  box.append(dashboardElement('h2','','Bản nháp trên thiết bị'),
    dashboardElement('p','','Chỉ lưu trong trình duyệt này. Chọn Tiếp tục để xem lại trước khi lưu lên máy chủ.'))
  for(const row of rows){
    const line=dashboardElement('div','draft-line')
    const resume=dashboardButton('Tiếp tục','primary',()=>resumeDraft(row))
    const remove=dashboardButton('Xóa nháp','',()=>{
      if(!confirm('Xóa bản nháp này khỏi thiết bị?'))return
      if(!localDrafts.remove(row))return toast('Nháp đã thay đổi. Hãy mở lại trang chủ.')
      line.remove()
      if(!box.querySelector('.draft-line'))box.remove()
    })
    const when=new Date(row.time).toLocaleString('vi-VN')
    line.append(dashboardElement('strong','',row.label+' · '+when),resume,remove)
    box.append(line)
  }
  hero.after(box)
}
function reviewDraft(row){
  modal('Bản trên máy chủ đã thay đổi','<p>Nháp vẫn được giữ riêng trên thiết bị. Hãy đối chiếu nội dung bên dưới với bản mới trước khi nhập lại.</p><pre class="draft-review"></pre><button data-act="home">Về trang chủ</button>')
  const value=row.value
  const names={...Object.fromEntries(keys.map((key,i)=>[key,guestHeaders[i]])),
    type:'Loại bàn',side:'Phía',note:'Ghi chú',capacity:'Sức chứa',seat:'Ghế',
    destination:'Bàn đến',destinationSeat:'Ghế đến',query:'Tìm kiếm'}
  const lines=Object.entries(value?.fields||{}).filter(([,v])=>v).map(([k,v])=>(names[k]||k)+' · '+v)
  if(Array.isArray(value?.ids))lines.push('Mã khách · '+value.ids.join(', '))
  if(Array.isArray(value?.cells))value.cells.forEach((cell,i)=>{
    if(!Array.isArray(cell))return
    const [v,n,h]=cell
    if(v||n||h)lines.push('Cột '+workbookColumn(i)+' · '+[v,n,h].filter(Boolean).join(' · '))
  })
  $('.draft-review').textContent=lines.join('\n')||'Không có nội dung nhập.'
}
async function resumeDraft(row){
  if(!ready()||!localDrafts.list().some(r=>JSON.stringify(r)===JSON.stringify(row)))return toast('Nháp đã thay đổi. Hãy mở lại trang chủ.')
  const {kind,meta}=row
  if(kind==='book')return openWorkbook(false,meta.sheet,undefined,undefined,row)
  if(kind==='invitation'){
    return editInvitation(row.id)
  }
  await openPage(draftPages[kind])
  if(!ready()||!editable()||sync.status().owner!==row.owner||page!==routes.indexOf(draftPages[kind])||dialog.open)return
  if(planVersion!==row.version)return reviewDraft(row)
  const index=state.guests.findIndex(g=>g.id===meta.id)
  if((kind==='move'||kind==='guest'&&meta.id!=null)&&index<0)return reviewDraft(row)
  if(kind==='table'&&!stats.some(t=>t.id===meta.id))return reviewDraft(row)
  localDrafts.select(row.id)
  if(kind==='guest')edit(index<0?undefined:index)
  if(kind==='table')editTable(meta.id)
  if(kind==='move')moveGuest(state.guests[index])
  if(kind==='group')moveGroup()
}

function trackForm(form,kind,id,label,group){
  const read=()=>({
    fields:Object.fromEntries(new FormData(form)),
    ...(group?{ids:[...group.chosen]}:{})
  })
  const initial=JSON.stringify(read())
  const status=dashboardElement('small','draft-status')
  form.prepend(status)
  const binding=localDrafts.bind({
    kind,key:JSON.stringify([kind,id]),label,meta:{id},version:planVersion,
    read:()=>{const value=read();return JSON.stringify(value)===initial?null:value},
    restore:({fields,ids})=>{
      for(const field of form.elements){
        if(!field.name||typeof fields[field.name]!=='string')continue
        if(field.options&&![...field.options].some(o=>!o.disabled&&o.value===fields[field.name]))continue
        field.value=fields[field.name]
        if(field.tagName==='SELECT')field.onchange?.()
      }
      syncPresets(form)
      if(group){
        group.chosen.clear()
        for(const g of state.guests)if(ids.includes(g.id))group.chosen.add(g.id)
        group.updateChoices()
        group.updateAction()
      }
    }
  })
  formDraft=binding
  if(binding.restored)status.textContent='Đã mở lại bản nháp trên thiết bị'
  function capture(){
    const ok=binding.capture()
    status.textContent=!ok?'Chưa lưu được nháp. Giữ trang này mở.':binding.saved?'Đã lưu nháp trên thiết bị':''
  }
  form.addEventListener('input',e=>{if(e.target.type!=='checkbox')capture()})
  form.addEventListener('change',capture)
}
function leaveForm(discard=false){
  if(discard)formDraft?.discard()
  formDraft?.dispose()
  formDraft=null
}

function ready(){return !!sync.status().access}
function cloudStatus(){
  const {access,email}=sync.status()
  $('#cloudStatus').textContent=email?'Tài khoản':'Đăng nhập'
  $('#cloudStatus').title=email&&access?.active?dashboardRoles[access.role]:$('#cloudStatus').textContent
  $('#saveStatus').hidden=!email
  kickRequestedRoute()
}
function clearView(){
  viewGeneration++
  leaveForm()
  disposeBook?.()
  disposeBook=null
  localDrafts.select(null)
  homePanel=null
  workbookOpen=false
  if(workbookAccessTimer)clearInterval(workbookAccessTimer)
  if(invitationEditing){
    InvitationEditor.dispose()
    invitationEditing=false
  }
  if(responsesOpen){
    if(dialog.open&&$('#rsvpMatchInfo'))dialog.close()
    InvitationResponses.dispose()
    responsesOpen=false
  }
  state={guests:[],tables:Model.tables,demo:false}
  filters={};seatStatus='';matched=[];stats=[];statsById.clear();selected=undefined;tab=0
  selectedGuests.clear()
  room?.dispose();room=null
  hideSeatInfo()
  document.getElementById('seatingPrint')?.remove()
  dialog.replaceChildren()
  $('.heading').hidden=true
  $('#add').hidden=true
  $('.heading h1').textContent='Quân & My'
  for(const id of ['#content','#filters','#summary','#demo'])$(id).replaceChildren()
}
async function requestCloud(action,input){
  const job=sync.run(action,input)
  cloudStatus()
  if(dialog.open)dialog.close()
  try{await job;return true}
  catch{ return false }
  finally{
    if(!sync.status().access&&workspaceStarted){clearView();renderShell()}
    cloudStatus()
  }
}
const routes=['overview','guests','seating','tables']
function admin(){return sync.allowed('admin')}
function fullPlan(){return sync.allowed('full')}
function editable(){
  return planVersion!==undefined&&sync.allowed(planScope,true)&&(planVersion>0||planScope==='full')
}
function pagePlan(obj,scope){
  if(scope==='full')return validate(obj)
  if(scope==='overview')return obj
  if(scope==='tables'){
    const tables=Model.validateTables(obj.tables)
    const occupancy=new Map(obj.tables.map(t=>[t.id,t.used]))
    return {guests:[],tables:tables.map(t=>({...t,used:occupancy.get(t.id)??0})),demo:false}
  }
  // Missing contact fields are never requested from the seating endpoint.
  return validate({tables:obj.tables.map(t=>({note:'',type:'',...t})),
    guests:obj.guests.map(g=>({age:null,invite:'',notes:'',...g}))})
}
async function launch(key = ''){
  if(sync.status().pending||!canLeaveInvitation())return
  if(!await requestCloud('access')){
    markWorkspace('',true)
    return renderHome(sync.status().message)
  }
  const owner=sync.status().owner
  if(workspaceOwner!==owner){
    planSnapshot=workbookSnapshot=undefined
    workbookCloudVersion=invitationDraftCloudVersion=undefined
    workspaceOwner=owner
  }
  queue.bind(owner)
  queue.retry()
  workspaceStarted=true
  return goWorkspace(key,true)
}
let workspaceOwner
function showConnectionError(message=sync.status().message){
  const box=dashboardElement('div','card app-connection')
  box.append(dashboardElement('h1','','Kế hoạch cưới Quân & My'),
    dashboardElement('p','',message),
    dashboardButton(sync.status().email?'Tài khoản':'Đăng nhập','primary',cloudMenu))
  $('#content').replaceChildren(box)
}
async function renderHome(accessError){
  clearView()
  page=-1
  const {access}=sync.status()
  if(!usesManagementMenu())return renderGuestHome()
  if(accessError)return showConnectionError(accessError)
  renderLaunch($('#content'),access,openPage,hero=>{
    const panel=dashboardElement('section','wh-home')
    panel.setAttribute('aria-label','Tổng quan kế hoạch cưới')
    hero.after(panel)
    homePanel=panel
    workbookOpen=true
    workbookAccessTimer=setInterval(checkWorkbookAccess,60000)
    refreshHome(panel)
  },loadWorkspaceInvitationStatus)
  draftPanel()
  if(fullPlan())getPlanForWorkspace('full').then(plan=>{
    if(currentRoute!==''||!plan)return
    setDashboardMetric('guests',plan.guests.length+' khách')
    setDashboardMetric('tables',plan.tables.length+' bàn')
    setDashboardMetric('seating',plan.guests.filter(g=>g.table).length+' đã xếp')
  }).catch(()=>{})
}
function renderGuestHome(){
  const landing=dashboardElement('section','guest-landing')
  const status=dashboardElement('p','guest-landing-status','Đang tải thiệp cưới…')
  status.setAttribute('role','status')
  landing.append(status)
  const pages=[...workspaceRoute.entries()].filter(([key])=>key&&canRoute(key))
  if(pages.length||fullPlan()){
    const links=dashboardElement('div','guest-landing-links')
    for(const [key,{label}] of pages){
      links.append(dashboardButton(label,'btn-secondary',()=>goWorkspace(key)))
    }
    if(fullPlan())links.append(dashboardButton('Dữ liệu & Sao lưu','btn-secondary',openDataMenu))
    landing.append(links)
  }
  $('#content').replaceChildren(landing)
  populateGuestInvitation(status)
}
async function populateGuestInvitation(status){
  try {
    if(!await InvitationAPI.status()){
      status.textContent='Thiệp cưới hiện chưa mở.'
      return
    }
    const destination=new URL(invitationPage.href,location.href)
    const guest=new URLSearchParams(location.search).get('guest')
    if(guest!==null)destination.searchParams.set('guest',guest)
    const tile=dashboardElement('a','guest-invitation')
    tile.href=destination.href
    const artwork=dashboardElement('img')
    artwork.src='./assets/app-art/guest-invitation-envelope.webp'
    artwork.alt=''
    artwork.width=960
    artwork.height=640
    const label=dashboardElement('div','guest-invitation-label')
    const arrow=dashboardElement('span','','→')
    arrow.setAttribute('aria-hidden','true')
    label.append(dashboardElement('h1','',invitationPage.title),arrow)
    tile.append(artwork,label)
    status.replaceWith(tile)
  }catch{
    status.textContent='Chưa tải được thiệp cưới.'
    status.after(dashboardButton('Thử lại','btn-secondary',renderHome))
  }
}
function setDashboardMetric(key,text){
  const tile=document.querySelector('.wd-link[data-feature="'+key+'"] .wd-link-label')
  if(tile)tile.lastElementChild.textContent=text
}
async function refreshHome(panel,force=false){
  if(panel!==homePanel||!sync.allowed('workbook')||sync.status().pending)return
  const retry=()=>refreshHome(panel,true)
  if(!panel.childElementCount)panel.append(dashboardElement('p','wh-message','Đang tải kế hoạch…'))
  const job=loadWorkspaceBook(force)
  cloudStatus()
  try{
    const {sheets,version}=await job
    if(homePanel!==panel||!sync.allowed('workbook'))return
    const banner=$('.wd-hero .app-banner-summary')
    renderAdminHome(panel,banner,sheets,(sheet,number,plan)=>openWorkbook(false,sheet,number,plan),()=>openWorkbook(true),retry,(number,target)=>{
      const next=structuredClone(sheets)
      const task=next[2]
      const index=task.rowNumbers?.indexOf(number) ?? number-1
      if(index<0||!task.rows[index])return
      WeddingTasks.toggle(task.rows[index],true)
      if(saveWorkspaceBook({sheets:next,version})!==null){celebrate(target);refreshHome(panel)}
    })
    const progress=WeddingTasks.summary(sheets[2])
    if(progress.total)setDashboardMetric('workbook',Math.round(progress.completed*100/progress.total)+'% hoàn thành')
  }catch{
    if(homePanel!==panel)return
    if(!sync.allowed('workbook')){clearView();cloudMenu();return}
    panel.replaceChildren(dashboardElement('p','wh-message','Chưa tải được tổng quan kế hoạch.'),
      dashboardButton('Thử lại','wh-action',retry))
  }finally{cloudStatus()}
}
async function adminView(){
  if(!admin()||!canLeaveInvitation())return
  clearView()
  markWorkspace('admin')
  page=-2
  $('#content').append(dashboardElement('p','app-skeleton','Đang tải quyền truy cập…'))
  try{
    const data=await sync.run('admin')
    if(page!==-2||!admin())return
    const queued=queue.entries()
    for(const {key,payload} of queued){
      if(key.startsWith('member:')){
        const member=data.users?.find(item=>item.id===payload.target_id)
        if(member){member.role=payload.new_role;member.active=payload.enabled}
      }
      if(key.startsWith('pages:')&&data.permissions)data.permissions[payload.target_role]=payload.allowed_pages
    }
    renderAdmin($('#content'),sync.status().access,data,{
      member:(target_id,new_role,enabled)=>queue.enqueue('member:'+target_id,{target_id,new_role,enabled}),
      pages:saveRolePages,
      back:()=>goWorkspace(''),responses:()=>goWorkspace('rsvp')
    })
  }catch(error){$('#content').replaceChildren(dashboardElement('p','card',error.message))}
  finally{cloudStatus()}
}
function saveRolePages(target_role,allowed_pages){
  queue.enqueue('pages:'+target_role,{target_role,allowed_pages})
  return allowed_pages
}
function canLeaveInvitation(){
  return !invitationEditing||InvitationEditor.canLeave()
}
function editInvitation(resumeId){
  if(!sync.allowed('invitation-editor'))return
  clearView()
  markWorkspace('invitation')
  page=-3
  invitationEditing=true
  localDrafts.select(resumeId)
  mountInvitationCenter($('#content'),resumeId)
}
function openResponses(){
  if(!sync.allowed('invitation-responses')||!canLeaveInvitation())return
  clearView()
  markWorkspace('rsvp')
  page=-5
  responsesOpen=true
  InvitationResponses.mount($('#content'),{
    queue,setWishCount,celebrate,undoToast,match:canLinkRsvp()?showRsvpMatch:undefined,
    locateGuest:sync.allowed('seating')&&sync.status().access.role!=='viewer'?locateResponseGuest:undefined
  })
}
async function locateResponseGuest(row){
  if(!responsesOpen||!sync.allowed('seating')||!sync.allowed('invitation-responses')||
    sync.status().access.role==='viewer'||!row.linked_guest_id||rsvpMatchSaving)return
  // A link can outlive the corresponding guest. Never match by name or put an ID in the URL.
  const owner=sync.status().owner
  const generation=viewGeneration+1
  planSnapshot=undefined
  await openPage('seating')
  if(viewGeneration!==generation||!room||guestSeating()||sync.status().owner!==owner)return
  const guest=state.guests.find(item=>item.id===row.linked_guest_id)
  if(!guest)return toast('Không tìm thấy mã khách đã liên kết trong danh sách hiện tại.')
  revealGuest(guest)
}
async function openPage(key,tableId,guestFilter){
  if(!ready())return
  if(key==='prewedding'){
    if(!sync.allowed(key)||!canLeaveInvitation()||!canLeaveSeating())return
    clearView()
    markWorkspace(key)
    page=-6
    const panel=dashboardElement('section')
    $('#content').append(panel)
    renderPrewedding(panel,sync.readPrewedding)
    return
  }
  if(key==='data')return openDataMenu()
  if(key==='invitation-responses')return openResponses()
  if(key==='invitation-editor')return editInvitation()
  if(key==='costs')return openWorkbook(false,0)
  if(key==='workbook'||key==='expenses')return openWorkbook(key==='expenses')
  const shortcut=key
  if(key==='rsvp')key='guests'
  if(!sync.allowed(key)||!['admin',...routes].includes(key))return
  if(key==='admin')return adminView()
  clearView()
  markWorkspace(key)
  page=routes.indexOf(key)
  if(key==='guests'&&guestFilter)filters.quick=guestFilter
  selected=tableId
  const generation=viewGeneration
  await loadPlan(fullPlan()?'full':key)
  if(generation===viewGeneration&&key==='seating'&&tableId&&statsById.has(tableId))revealTable(tableId)
  if(generation===viewGeneration&&key==='guests'&&guestFilter){
    $('#content .view-chip[aria-pressed="true"]')?.focus()
  }
  if(shortcut==='rsvp'&&$('#filterToggle')){
    if($('#filterToggle').getAttribute('aria-expanded')==='false')$('#filterToggle').click()
    document.querySelector('[data-filter="rsvp"]')?.focus()
  }
}
async function openWorkbook(expenses=false,initialSheet=2,focusNumber,plan,resumeRow,force=false){
  if(!sync.allowed('workbook'))return
  clearView()
  markWorkspace(expenses?'budget':initialSheet===0?'costs':'planner')
  page=-4
  workbookOpen=true
  const host=$('#content'), generation=viewGeneration
  renderWorkbookFrame(host,()=>goWorkspace(''),'Đang tải sổ kế hoạch…')
  const job=loadWorkspaceBook(force)
  cloudStatus()
  try{
    const book=await job
    if(generation!==viewGeneration||!workbookOpen||!sync.allowed('workbook'))return
    if(resumeRow){
      if(sync.status().owner!==resumeRow.owner)return
      if(resumeRow.version!==book.version){
        renderWorkbookFrame(host,()=>goWorkspace(''),'Hãy quay về trang chủ để mở sổ mới nhất.')
        return reviewDraft(resumeRow)
      }
      localDrafts.select(resumeRow.id)
    }
    if(expenses) renderExpenseDashboard(host,book,()=>goWorkspace(''),()=>openWorkbook(false,0),()=>openWorkbook(true,0,undefined,undefined,undefined,true))
    else disposeBook=renderWorkbook(host,book,{
      resume:resumeRow && {...resumeRow.meta,version:resumeRow.version},
      initialSheet,focusNumber,plan,
      back:()=>goWorkspace(''),
      opened:sheet=>{
        const key=sheet===0?'costs':'planner'
        if(currentRoute!==key)markWorkspace(key,true)
      },
      expenses:()=>openWorkbook(true),
      load:()=>runWorkbookAction('workbook'),
      save:input=>runWorkbookAction('workbook-save',input)
    })
    workbookAccessTimer=setInterval(checkWorkbookAccess,60000)
  }catch{
    if(generation!==viewGeneration)return
    if(workbookOpen&&sync.allowed('workbook')){
      renderWorkbookFrame(host,()=>goWorkspace(''),'Không tải được sổ kế hoạch.',()=>openWorkbook(expenses,initialSheet,focusNumber,plan,resumeRow))
    }else{
      clearView()
      cloudMenu()
    }
  }finally{cloudStatus()}
}
function runWorkbookAction(action,input){
  if(!workbookOpen||!sync.allowed('workbook'))throw Error('Bạn chưa được cấp quyền sửa sổ kế hoạch.')
  if(action==='workbook')return loadWorkspaceBook(true)
  return saveWorkspaceBook(input)
}
async function checkWorkbookAccess(event){
  if(!workbookOpen||document.hidden||sync.status().pending||queue.status().count)return
  try{await sync.run('access')}
  catch{
    clearView()
    cloudMenu()
    cloudStatus()
    return
  }
  if(workbookOpen&&!sync.allowed('workbook'))await launch()
  else if(homePanel && (event?.type==='visibilitychange'||homePanel.dataset.day!==homeDay()))await refreshHome(homePanel)
  else cloudStatus()
}
document.addEventListener('visibilitychange',checkWorkbookAccess)
window.addEventListener('pagehide',()=>{
  if(workbookOpen)clearView()
})
window.addEventListener('pageshow',event=>{
  if(event.persisted&&(page===-4||page===-1))launch()
})
async function getPlanForWorkspace(scope){
  if(!sync.allowed(scope))return null
  const pending=queue.latest(queuePlanKey(scope))
  if(pending)return pending.payload
  if(planSnapshot?.scope===scope)return planSnapshot.payload
  const owner=sync.status().owner
  const snapshot=await sync.readSnapshot(scope)
  if(owner!==sync.status().owner||!sync.allowed(scope))return null
  planSnapshot=snapshot
  return queue.latest(queuePlanKey(scope))?.payload ?? snapshot.payload
}
async function loadPlan(scope){
  const generation=viewGeneration
  try{
    $('#content').append(dashboardElement('p','app-skeleton','Đang tải kế hoạch…'))
    const payload=await getPlanForWorkspace(scope)
    if(generation!==viewGeneration||!sync.allowed(scope))return
    const pending=queue.latest(queuePlanKey(scope))
    planScope=scope
    planVersion=planSnapshot?.scope===scope ? planSnapshot.version : pending?.expected
    if(!payload&&!fullPlan()){
      $('#content').replaceChildren(dashboardElement('p','empty','Chưa có kế hoạch. Hãy liên hệ quản trị viên.'))
      return
    }
    state=payload||{guests:[],tables:Model.tables,demo:false}
    render()
    if(!payload)cloudMenu()
  }catch(error){
    if(generation!==viewGeneration)return
    $('#content').replaceChildren(dashboardElement('p','card',error.message),
      dashboardButton('Làm mới','btn-secondary',()=>loadPlan(scope)))
  }
}
function tableManagementAvailable(){
  return editable()&&['full','tables'].includes(planScope)&&sync.status().access?.additional_tables===true
}

function tableRemovalAvailable(id){
  return tableManagementAvailable()&&(id>Model.tables.length||sync.status().access?.flexible_tables===true)
}

function verifyTableLayout(tables){
  const access=sync.status().access
  if(access?.flexible_tables===true)return
  const ids=new Set(tables.map(table=>table.id))
  if(Model.tables.some(table=>!ids.has(table.id))||
    (tables.length>Model.tables.length&&access?.additional_tables!==true)){
    throw Error('Cần cập nhật hệ thống để lưu số lượng bàn này.')
  }
}

function editTable(id){
  const adding=id==null
  if(planScope==='seating'){
    // The seating endpoint accepts seat assignments only.
    if(!adding&&sync.allowed('tables',true))openPage('tables').then(()=>{
      if(page===3&&planScope==='tables'&&editable())editTable(id)
    })
    return
  }
  if(!editable()||!['full','tables'].includes(planScope)||adding&&!tableManagementAvailable())return
  const table=adding?{type:'Bàn tròn',side:'Dự phòng',note:''}:statsById.get(id)
  if(!table)return
  const removable=!adding&&!$('#room.editing-layout')&&tableRemovalAvailable(id)
  const canRemove=removable&&!table.used
  const message=removable&&table.used?'Chuyển khách sang bàn khác hoặc bỏ xếp chỗ trước khi xóa bàn này.':''
  modal(adding?'Thêm bàn tiệc':'Chỉnh sửa bàn '+tableLabel(id),`<form id="editTable">
    <div class="field-with-choices"><label>Loại bàn<input name="type" value="${esc(table.type)}"></label></div>
    <div class="field-with-choices"><label>Khu vực<input name="side" value="${esc(table.side)}"></label></div>
    <label>Nhóm khách hoặc ghi chú<textarea name="note" rows="3" placeholder="Nhập nhóm khách hoặc ghi chú">${esc(table.note)}</textarea></label>
    <button class="type-note" type="button">${icon('edit')}Nhập trực tiếp</button>
    <p>${adding?'Mỗi bàn có 10 ghế.':`Đã xếp <strong>${table.used}/${table.capacity}</strong> ghế. Sửa thông tin bàn sẽ giữ nguyên chỗ của từng khách.`}</p>
    ${message?'<p>'+message+'</p>':''}
    <div class="buttons">
      ${canRemove?'<button class="btn-danger" type="button" data-act="deleteTable" data-i="'+id+'" data-confirm>Xóa bàn</button>':''}
      ${page!==2&&!adding&&sync.allowed('seating')?'<button type="button" data-act="table" data-i="'+id+'">Mở sơ đồ</button>':''}
      <button type="button" data-act="close" data-discard>Hủy</button>
      <button class="primary">${adding?'Thêm bàn':'Lưu thay đổi'}</button>
    </div>
  </form>`)
  const used=key=>state.tables.map(t=>t[key])
  presetField($('#editTable [name=type]'),'Chọn loại bàn',[...weddingPresets.tableType,...used('type')])
  presetField($('#editTable [name=side]'),'Chọn khu vực',[...weddingPresets.tableSide,...used('side')])
  const note=$('#editTable [name=note]')
  const choices=presetField(note,'Chọn nhóm khách của bàn',[...weddingPresets.tableNote,...used('note')])
  $('#editTable .type-note').onclick=()=>{
    choices.selectedIndex=choices.options.length-1
    choices.dispatchEvent(new Event('change'))
  }
  if(!adding)trackForm($('#editTable'),'table',id,'Bàn '+tableLabel(id))
  $('#editTable').onsubmit=event=>{
    event.preventDefault()
    if(adding&&!tableManagementAvailable())return
    const values=Object.fromEntries(new FormData(event.target))
    try{
      if(adding){
        const newId=state.tables.reduce((maximum,item)=>Math.max(maximum,item.id),lastNewTableId)+1
        if(newId>Model.maxTableId)throw Error('Đã hết mã bàn khả dụng.')
        if(!save({...state,tables:[...state.tables,{id:newId,capacity:10,...values}]},'Đã thêm bàn tiệc'))return
        lastNewTableId=newId
        if(page===2)revealTable(newId)
      }else{
        const tables=state.tables.map(item=>item.id===id?{...item,...values}:item)
        save({...state,tables},'Đã lưu bàn tiệc')
      }
    }catch(error){$('#error').textContent=error.message}
  }
}

function deleteTable(id,confirmDeletion=false){
  if(!tableRemovalAvailable(id))return
  const table=state.tables.find(item=>item.id===id)
  if(!table)return
  if(statsById.get(id)?.used||state.guests.some(guest=>guest.table===id)){
    toast('Chuyển khách sang bàn khác trước khi xóa bàn này.')
    return
  }
  if(confirmDeletion&&!confirm('Xóa bàn '+tableLabel(id)+' khỏi sơ đồ?'))return
  const scope=planScope
  const position=state.tables.indexOf(table)
  const nextId=state.tables[position+1]?.id
  const previousId=state.tables[position-1]?.id
  lastNewTableId=Math.max(lastNewTableId,id)
  commitPlan(pagePlan({...state,tables:state.tables.filter(item=>item.id!==id)},scope),'Đã xóa bàn '+tableLabel(id),plan=>{
    if(plan.tables.some(item=>item.id===id))throw Error('Mã bàn đã được dùng lại.')
    const tables=plan.tables.slice()
    const after=tables.findIndex(item=>item.id===nextId)
    const before=tables.findIndex(item=>item.id===previousId)
    tables.splice(after>=0?after:before>=0?before+1:Math.min(position,tables.length),0,table)
    return pagePlan({...plan,tables},scope)
  })
}
function aggregateView(data){
  const {total,assigned,capacity}=data
  const metrics={'Khách mời':total,'Đã xếp':assigned,'Chưa xếp bàn':total-assigned,'Sức chứa':capacity,'Ghế còn trống':capacity-assigned}
  $('#content').innerHTML='<div class="metrics">'+Object.entries(metrics).map(([label,n])=>'<div class="card">'+label+'<h2>'+esc(n)+'</h2></div>').join('')+'</div><div class="breakdowns">'+
    ['side','group','invite','rsvp'].map(k=>'<div class="card"><h3>'+guestHeaders[keys.indexOf(k)]+'</h3>'+Object.entries(data[k]||{}).map(([v,n])=>'<div class="between">'+esc(v)+'<b>'+esc(n)+'</b></div>').join('')+'</div>').join('')+'</div>'
}
async function startWedding(){
  cloudStatus()
  const initialRoute=routeFromLocation()
  const remoteLogin=location.search==='?login=remote'
  let callback
  try{callback=takeGoogleCallback(window.location,window.history)}catch(error){toast(error.message)}
  if(callback){
    const channelName=sessionStorage.getItem('remote-drive-return')
    if(channelName?.startsWith('drive-')){
      sessionStorage.removeItem('remote-drive-return')
      const channel=new BroadcastChannel(channelName)
      channel.postMessage(callback)
      channel.close()
      return
    }
  }
  if(remoteLogin)history.replaceState(null,'',location.pathname+location.hash)
  clearView()
  if(!sync.status().configured)return renderHome()
  const restored=await requestCloud(callback?'callback':'resume',callback)
  const error=sync.status().message
  await launch(initialRoute)
  if(remoteLogin&&!sync.status().email)cloudMenu()
  if(!restored)toast(error)
}
let page=2,selected=undefined,tab=0,room,filters={},seatStatus='',pickSeat=null,stats,matched,timer
let statsById=new Map(),lastNewTableId=Model.tables.length
const tableLabel=id=>pad(statsById.get(Number(id))?.number)
function toast(msg){
  clearTimeout(timer);$('#toast').textContent=msg
  timer=setTimeout(()=>$('#toast').textContent='',3500)
}
function save(next,msg,confirmed=false){
  if(!ready()||!editable())return
  const candidate=pagePlan(next,planScope)
  if(candidate.tables)verifyTableLayout(candidate.tables)
  if(!confirmed&&planVersion===0&&!queue.latest(queuePlanKey(planScope))&&!confirm('Tạo kế hoạch đầu tiên cho '+sync.status().email+'?'))return
  return commitPlan(candidate,msg)
}
function commitPlan(candidate,msg,undo,paint=refresh){
  const scope=planScope
  const key=queuePlanKey(scope)
  const old=state
  const id=queue.enqueue(key,candidate,{expected:planVersion,undo:!!undo,delay:undo?5000:undefined})
  leaveForm(true)
  if(dialog.open)dialog.close()
  state=candidate
  paint()
  if(!undo)toast(msg)
  else undoToast(msg,()=>{
    const latest=queue.latest(key)?.payload ?? (planScope===scope&&page>=0?state:old)
    const restored=undo(latest)
    if(!queue.cancel(id,undo))return false
    if(planScope===scope&&page>=0){state=restored;refresh()}
    return true
  })
  return id
}
const values=(k,defaults=[])=>[...new Set([...defaults,...state.guests.map(g=>g[k])])]
const options=(items,val)=>items.map(v=>`<option ${v===val?'selected':''} value="${esc(v)}">${esc(v||'Chưa ghi')}</option>`).join('')
function seatFamily(side){
  const s=norm(side)
  return s.includes('gai')||s.includes('dau')?'Nhà gái':s.includes('trai')||s.includes('re')?'Nhà trai':''
}
function color(side){
  const s=norm(side)
  return s.includes('gai')||s.includes('dau')?'#ffcde5':s.includes('trai')||s.includes('re')?'#bddaff':'#d6b373'
}
function guestSeating(){
  return page===2&&sync.status().access?.role==='viewer'
}
const tableStatuses=['Trống','Đã xếp một phần','Đã đầy']
function tableStatus(used,capacity){
  return tableStatuses[!used?0:used>=capacity?2:1]
}
function filtersBar(){
  if(page===0||guestSeating())return $('#filters').replaceChildren()
  const sets=page===3?{zone:['Khu vực',[...new Set(state.tables.map(t=>t.side))]],status:['Sức chứa',tableStatuses]}:
    {side:['Phía',values('side')],group:['Nhóm',values('group')],rsvp:['RSVP',values('rsvp')]}
  if(page===1)sets.invite=['Thiệp',inviteStates]
  const open=$('#filters').classList.contains('filters-open')
  $('#filters').innerHTML=`<label class="search">${icon('search')}<input type="search" aria-label="Tìm kiếm" placeholder="${page===3?'Tìm số bàn, khu vực, nhóm khách…':page===2?'Tìm khách, mã nhóm…':'Tìm tên, mã khách, mã nhóm...'}" value="${esc(filters.q)}"></label>`+
    '<button id="filterToggle" type="button" aria-controls="filterMore" aria-expanded="'+open+'">'+icon('sliders')+'<span>Lọc</span></button><div id="filterMore">'+
    Object.entries(sets).map(([k,[title,items]])=>`<label class="select"><select aria-label="${title}" data-filter="${k}"><option value="">${title==='Phía'?'Cả hai phía':title==='Nhóm'?'Tất cả nhóm':title}</option>${items.map((v,i)=>`<option ${filters[k]===v?'selected':''} value="${i+1}">${esc(v||'Chưa ghi')}</option>`).join('')}</select>${icon('down')}</label>`).join('')+
    '</div><button id="clear" data-act="clear">Xóa lọc</button>'
  if(page===2||page===3&&canPrintSeating()){
    const actions=dashboardElement('div','hall-actions')
    actions.innerHTML=(page===2?`<select id="findTable" aria-label="Đến bàn"></select>${tableManagementAvailable()?'<button id="newTable" type="button">'+icon('plus')+'Thêm bàn</button>':''}`:'')+`<button id="printRoom" type="button">${icon('print')}In sơ đồ</button>`
    $('#filters').append(actions)
    if(page===2)$('#findTable').onchange=event=>revealTable(Number(event.target.value))
    $('#printRoom').onclick=previewSeating
    if($('#newTable'))$('#newTable').onclick=()=>editTable()
  }
  $('#filterToggle').onclick=event=>{
    event.currentTarget.setAttribute('aria-expanded',String($('#filters').classList.toggle('filters-open')))
  }
  $('#filters input')?.addEventListener('input',e=>{filters.q=e.target.value;showMatches()})
  document.querySelectorAll('[data-filter]').forEach(el=>el.onchange=()=>{
    const k=el.dataset.filter
    if(el.value)filters[k]=sets[k][1][+el.value-1];else delete filters[k]
    showMatches()
  })
}
function showMatches(){
  if(page===2){
    tab=0
    resultsFirst=true
    if($('.layout.panel-hidden'))$('#togglePanel').click()
  }
  refresh()
  if(page===2)$('#seatingDetails .sheet-body')?.scrollTo(0,0)
}
function render(){
  $('.heading').className='heading heading-'+routes[page]
  $('.heading').hidden=false
  cloudStatus()
  $('#data').hidden=!fullPlan()
  const add=$('#add')
  $('#saveStatus').before(add)
  add.hidden=page===3?!tableManagementAvailable():
    !editable()||(!fullPlan()&&page!==1)
  add.innerHTML=icon('plus')+'<span>Thêm<span class="add-noun"> '+(page===3?'bàn':'khách')+'</span></span>'
  add.setAttribute('aria-label',page===3?'Thêm bàn':'Thêm khách')
  $('.heading h1').textContent=pages[page]
  $('#demo').textContent=state.demo?'Mẫu giả lập':''
  filtersBar()
  if(page===2&&!room){
    const showNames=!guestSeating()
    const editableLayout=showNames&&fullPlan()&&editable()
    $('#content').innerHTML=`<div class="layout"><div class="mapcard">
    <div class="nameTools">
      <div class="segmented" role="group" aria-label="Cách xem"><button id="hallView" type="button" aria-label="Sơ đồ">${icon('map')}<span>Sơ đồ</span></button><button id="listView" type="button" aria-label="Danh sách">${icon('list')}<span>Danh sách</span></button></div>
      <div id="roomOptions"></div>
      ${editableLayout?'<button id="editLayout" type="button" aria-label="Đổi vị trí bàn" title="Đổi vị trí bàn">'+icon('move')+'<span>Đổi vị trí</span></button>':''}
      ${showNames&&editable()?'<button id="groupMove" type="button" data-act="moveGroup">'+icon('users')+'<span>Chuyển nhóm</span></button>':''}
      <button id="showGuests" type="button"></button>
      <button id="togglePanel" type="button" aria-label="Ẩn chi tiết" aria-expanded="true" aria-controls="seatingDetails">${icon('panel')}<span>Ẩn chi tiết</span></button>
    </div>
    <div class="hall-filters"><div id="seatChips"></div>${showNames?`
      <div id="hallCount"></div>
      <button type="button" id="reviewSeats">Rà soát ghế <b></b></button>`:''}</div>
    ${editableLayout?`<div class="room-edit-tools" hidden>
      <div class="layout-message"><strong id="layoutNumber"></strong><p id="layoutStatus" role="status"></p></div>
      <div class="room-direction" role="group" aria-label="Di chuyển bàn đang chọn">
        <button type="button" data-direction="ArrowLeft" aria-label="Sang trái">←</button><button type="button" data-direction="ArrowUp" aria-label="Lên trên">↑</button><button type="button" data-direction="ArrowDown" aria-label="Xuống dưới">↓</button><button type="button" data-direction="ArrowRight" aria-label="Sang phải">→</button>
      </div>
      <select id="swapTable" aria-label="Đổi chỗ bàn đang chọn với bàn khác"></select>
      <div class="room-edit-actions"><button id="undoLayout" type="button">Hoàn tác</button><button id="cancelLayout" type="button">Hủy</button><button id="saveLayout" type="button" class="primary">Lưu bố trí</button></div>
    </div>`:''}
    <div class="room-scroll" data-scroll-position="room" tabindex="0" role="region" aria-label="Sơ đồ bàn tiệc"><div id="room"></div></div>
    <div id="roomLegend" class="legend"></div></div>
    <aside id="seatingDetails" class="card" tabindex="-1" aria-label="Chi tiết bàn"></aside></div>`
    if(showNames)$('#reviewSeats').onclick=reviewSeats
    $('#showGuests').onclick=()=>{
      tab=showNames&&!$('#showGuests').classList.contains('matches')?1:0
      resultsFirst=!tab
      refresh()
      openSeatPanel(true)
    }
    room=createRoom($('#room'),(id,reveal=true)=>{
      const changed=id!==selected||tab!==0||resultsFirst
      selected=id
      tab=0
      resultsFirst=false
      refresh()
      if(changed)$('#seatingDetails .sheet-body').scrollTop=0
      if(reveal){
        if($('.layout').classList.contains('panel-hidden'))$('#togglePanel').click()
        openSeatPanel()
      }
    },{showNames,savePositions:editableLayout?saveRoomPositions:null})
  }else if(page!==2){room?.dispose();room=null}
  refresh()
}
function canPrintSeating(){
  return ready()&&sync.allowed('seating')&&sync.status().access.role!=='viewer'&&
    (page===2||page===3&&planScope==='full')
}
function previewSeating(){
  if(!canPrintSeating()||!state.tables.length)return
  if($('#room.editing-layout'))return toast('Lưu hoặc hủy bố trí trước khi in.')
  const {unseated,declined}=seatReviewGroups()
  modal('In sơ đồ bàn tiệc',`<div class="print-options">
    <p>In toàn sảnh theo vị trí đã lưu trên giấy A4 dọc. Danh sách chỉ gồm khách đã có ghế.</p>
    ${unseated.length||declined.length?`<p class="seat-warning">${[
      unseated.length&&unseated.length+' khách nhận lời chưa có ghế',
      declined.length&&declined.length+' khách từ chối vẫn giữ ghế'
    ].filter(Boolean).join(' · ')}.</p>`:''}
    <label><input id="printNotes" type="checkbox">Hiện nhóm khách và ghi chú bàn</label>
    <label><input id="printNames" type="checkbox">Kèm danh sách tên và số ghế (nội bộ)</label>
    <label><input id="printIndex" type="checkbox">Kèm bảng tra cứu theo tên A–Z cho lễ tân (nội bộ)</label>
    <div class="buttons"><span id="pageCount" role="status"></span><button class="primary" id="printNow">${icon('print')}In / Lưu PDF</button></div>
  </div><div id="printPreview" tabindex="0" aria-label="Xem trước bản in"></div>`,true)
  const preview=$('#printPreview')
  function draw(){
    const pages=buildSeatingPrint(state.tables,state.guests,{
      includeNames:$('#printNames').checked,includeNotes:$('#printNotes').checked,includeIndex:$('#printIndex').checked
    })
    preview.replaceChildren(pages)
    $('#pageCount').textContent=pages.childElementCount+' trang'
  }
  $('.print-options').onchange=draw
  draw()
  $('#printNow').onclick=()=>window.print()
  dialog.addEventListener('close',()=>preview.replaceChildren(),{once:true})
}
// Ctrl+P uses the same anonymized map unless a preview is open.
window.addEventListener('beforeprint',()=>{
  const preview=$('dialog[open] #printPreview #seatingPrint')
  if(!canPrintSeating()||(!preview&&!room)||$('body > #seatingPrint'))return
  document.body.append(preview||buildSeatingPrint(state.tables,state.guests))
})
window.addEventListener('afterprint',()=>{
  const pages=$('body > #seatingPrint')
  if(!pages)return
  const preview=$('dialog[open] #printPreview')
  if(preview)preview.append(pages)
  else pages.remove()
})
function revealTable(id){
  if(!statsById.has(id))return
  const card=$('#room .banquet[data-id="'+id+'"]')
  card.querySelector('.seat').click()
  card.scrollIntoView({block:'center',inline:'nearest'})
}
function revealGuest(guest){
  if(guestSeating()||!guest||!room)return
  if(!stats.length)return toast('Chưa có bàn tiệc để xếp khách.')
  if(guest.table)revealTable(guest.table)
  else{
    tab=1
    if($('.layout.panel-hidden'))$('#togglePanel').click()
    refresh()
    openSeatPanel()
  }
  const index=state.guests.indexOf(guest)
  const person=$('#seatingDetails [data-person="'+index+'"]')
  if(!person)return
  person.classList.add('located')
  const chair=$('#seatingDetails .chair[data-seat="'+guest.seat+'"]')
  if(chair){
    chair.classList.add('located')
    $('.seat-preview-hint').textContent=guest.name+' · '+seatLocation(guest)
    chair.focus({preventScroll:true})
  }else{
    person.tabIndex=-1
    person.focus({preventScroll:true})
    person.scrollIntoView({block:'nearest'})
  }
}
function canLeaveSeating(){
  return !room||room.canLeave()
}
function saveRoomPositions(positions){
  if(!editable()||!fullPlan())throw Error('Cần quyền sửa toàn bộ kế hoạch để lưu bố trí.')
  const tables=Model.roomOrder(state.tables,positions).map(table=>({...table,position:positions.get(table.id)}))
  if(!save({...state,tables},'Đang đồng bộ bố trí bàn'))throw Error('Bố trí chưa được lưu.')
}
function refresh(){
  return preserveWorkspacePosition($('#content'),refreshPlanContents)
}
function refreshPlanContents(){
  hideSeatInfo()
  if(planScope==='overview')return aggregateView(state)
  const {guests,tables}=state
  const free=guests.filter(g=>!g.table).length
  const capacity=tables.reduce((a,t)=>a+t.capacity,0)
  const q=norm(filters.q||'')
  const hasFilters=Object.keys(filters).some(k=>k!=='q')
  const active=!!q||hasFilters
  const quick=page===1&&quickGuests.find(([key])=>key===filters.quick)?.[2]
  if($('#clear'))$('#clear').hidden=!active&&!(page===2&&seatStatus)
  if($('#filterToggle')){
    const used=Object.keys(filters).filter(k=>!['q','quick'].includes(k)).length
    $('#filterToggle span').textContent=used?'Lọc · '+used:'Lọc'
  }
  matched=guests.filter(g=>(!quick||quick(g))&&['side','group','rsvp','invite'].every(k=>filters[k]===undefined||filters[k]===(k==='invite'?currentInvite(g[k]):g[k]))&&
    norm([g.id,g.name,g.party,g.needs,g.notes].join(' ')).includes(q))
  const occupancy=new Map()
  for(const guest of guests)if(guest.table)occupancy.set(guest.table,(occupancy.get(guest.table)??0)+1)
  const matchedTables=new Set(matched.map(guest=>guest.table))
  stats=tables.map((t,index)=>{
    const number=index+1
    const used=t.used??occupancy.get(t.id)??0
    const match=!active||matchedTables.has(t.id)
    const status=tableStatus(used,t.capacity)
    return {...t,number,used,status,match:match&&(page!==2||!seatStatus||seatStatus===status)}
  })
  statsById=new Map(stats.map(table=>[table.id,table]))
  if(!statsById.has(selected))selected=stats[0]?.id
  $('#summary').innerHTML=`<span>${icon('table')}${tables.length} bàn</span><span>${icon('users')}${guests.length} khách</span><span>${icon('seat')}${guests.length-free}/${capacity} ghế đã xếp</span>`
  if($('#printRoom'))$('#printRoom').disabled=!stats.length
  if(planScope==='tables')$('#summary').textContent=tables.length+' bàn · '+stats.reduce((n,t)=>n+t.used,0)+'/'+capacity+' ghế đã xếp'
  if(page===2){
    room.update(stats,selected,active?new Set(matched.map(g=>g.id)):null)
    drawSeatChips(free,active,capacity)
    panel(active,free)
  }else if(page===1){
    const onlyUnseated=filters.quick==='unseated'&&!q&&Object.keys(filters).every(key=>key==='quick'||key==='q')
    $('#content').innerHTML=matched.length?grid(matched,false,editable()):guestEmptyState(guests.length,onlyUnseated)
    drawGuestCards(matched)
    if(editable()) guestOrderControls(matched)
    drawBulkBar()
  }
  else if(page===3){
    const number=q.match(/^(?:ban\s+)?(\d+)$/)?.[1]
    const shown=stats.filter(t=>(filters.zone===undefined||t.side===filters.zone)&&(!filters.status||filters.status===t.status)&&
      (number===undefined?norm([t.type,t.side,t.note].join(' ')).includes(q):t.number===Number(number)))
    $('#content').innerHTML=stats.length?grid(shown,true,editable()||sync.allowed('seating')):
      '<p class="empty card">Chưa có bàn tiệc.</p>'
    if(!tableManagementAvailable()){
      const {email}=sync.status()
      $('#content').insertAdjacentHTML('afterbegin',email
        ? '<p class="table-access-note">Cần quyền thêm, sửa và xóa bàn tiệc để thay đổi danh sách.</p>'
        : '<p class="table-access-note"><button data-act="cloud" type="button" class="btn-secondary">Đăng nhập</button> để thêm hoặc xóa bàn tiệc.</p>')
    }
    if(editable()) tableOrderControls(shown)
  }
  else overview(guests,capacity,free)
}
// On phones and tablets the details slide over the page. Keep the chosen table
// visible above them.
function openSeatPanel(focus=false){
  const layout=$('.layout')
  if(!layout)return
  layout.classList.add('sheet-open')
  if(focus)$('#seatingDetails').focus({preventScroll:true})
  if(!matchMedia('(max-width:1040px)').matches)return
  requestAnimationFrame(()=>{
    const card=$('#room .banquet.chosen')?.getBoundingClientRect()
    const sheet=$('#seatingDetails')
    if(!card||!sheet)return
    const top=$('.app-topbar').getBoundingClientRect().bottom+8
    // offset* ignores the opening animation. In landscape the panel sits beside the map.
    const bottom=(sheet.offsetLeft>0?innerHeight:innerHeight-sheet.offsetHeight)-8
    if(card.bottom>bottom)window.scrollBy({top:card.bottom-bottom})
    else if(card.top<top)window.scrollBy({top:card.top-top})
  })
}
function closeSeatPanel(){
  $('.layout')?.classList.remove('sheet-open')
  $('#room .banquet.chosen .seat')?.focus({preventScroll:true})
}
// Search results lead the details panel until a table is chosen.
let resultsFirst=false
const initials=name=>name.trim().split(/\s+/).slice(-2).map(word=>word[0]).join('')
function roundTable(t,showNames){
  return '<div class="big-table">'+Array.from({length:t.capacity},(_,index)=>{
    const seat=index+1
    const guest=occupant(t.id,seat)
    const angle=2*Math.PI*index/t.capacity-Math.PI/2
    const label='Bàn '+pad(t.number)+' · Ghế '+seat+' · '+(guest?(showNames?[guest.name,guest.side,Model.hasSpecialNeeds(guest.needs)?guest.needs:''].filter(Boolean).join(' · '):seatFamily(guest.side)||'Đã xếp'):'Trống')
    return `<button type="button" class="chair${guest?' taken':''}${showNames&&guest&&Model.hasSpecialNeeds(guest.needs)?' special':''}" data-table="${t.id}" data-seat="${seat}" data-label="${esc(label)}" aria-label="${esc(label)}" style="--x:${(Math.cos(angle)*40.5).toFixed(2)}%;--y:${(Math.sin(angle)*40.5).toFixed(2)}%;--seat:${guest?room.tone(guest):'transparent'}">${guest&&showNames?esc(initials(guest.name)):seat}</button>`
  }).join('')+`<div class="big-table-center"><strong>${pad(t.number)}</strong><span>${t.used}/${t.capacity}</span></div></div>`
}
function panel(active,free){
  const t=statsById.get(selected)
  const close=`<button class="sheet-close" type="button" data-act="showMap" aria-label="Đóng chi tiết bàn">${icon('close')}</button>`
  if(!t){
    $('#seatingDetails').innerHTML=close+'<p class="empty">Chưa có bàn tiệc.</p>'
    return
  }
  const showNames=!guestSeating()
  const results=active&&resultsFirst&&!tab
  const list=results?matched:tab?matched.filter(g=>!g.table):
    state.guests.filter(g=>g.table===selected).sort((a,b)=>a.seat-b.seat)
  const canMove=showNames&&editable()
  const full=t.used>=t.capacity
  const assignReason=full?'Bàn đã đầy.':state.guests.length===t.used?'Chưa có khách ở ngoài bàn này.':''
  const editButton=showNames&&(fullPlan()?canMove&&sync.allowed('tables'):sync.allowed('tables',true))?`<button class="edit-current-table" data-act="editTable" data-i="${t.id}">${icon('edit')}Sửa bàn</button>`:''
  const person=g=>{
    const i=state.guests.indexOf(g)
    const place=tab?[g.side,g.group].filter(Boolean).join(' · '):
      [results&&(g.table?'Bàn '+tableLabel(g.table):'Chưa xếp'),g.seat&&'Ghế '+g.seat,g.group].filter(Boolean).join(' · ')
    const identity=`<span class="avatar" style="background:${color(g.side)};color:#142e52">${esc(initials(g.name))}</span>
    <span class="identity"><strong>${esc(g.name)}</strong><small>${esc(place)}</small>${declinedRsvp(g)?'<small class="need">'+(g.table?'Từ chối · vẫn giữ ghế':'Đã từ chối')+'</small>':!g.table?'<small>'+esc(g.rsvp||'Chưa phản hồi')+'</small>':''}${Model.hasSpecialNeeds(g.needs)?'<small class="need">'+esc(g.needs)+'</small>':''}</span>`
    const locate=results&&g.table?`<button class="action seat-here" data-act="locate" data-i="${i}" aria-label="Xem bàn ${tableLabel(g.table)} của ${esc(g.name)}">${icon('map')}${tableLabel(g.table)}</button>`:''
    const seatHere=tab&&!full?`<button class="action seat-here" data-act="assign" data-i="${i}" aria-label="Xếp ${esc(g.name)} vào bàn ${tableLabel(selected)}">Xếp bàn ${tableLabel(selected)}</button>`:''
    return `<div class="person" data-person="${i}" ${canMove?'data-guest="'+i+'"':''}>${canMove
      ?`<button class="person-identity" data-act="${fullPlan()?'edit':'move'}" data-i="${i}">${identity}</button>${locate}${seatHere}
        <button class="action" data-act="move" data-i="${i}" aria-label="Chuyển ghế cho ${esc(g.name)}" title="Chuyển hoặc đổi ghế">${icon('move')}</button>`
      :'<div class="person-identity">'+identity+'</div>'+locate}</div>`
  }
  $('#seatingDetails').innerHTML=close+(showNames?`<div class="tabs">
    <button data-act="tab" data-i="0" aria-pressed="${!tab&&!results}">Bàn ${tableLabel(selected)}</button>
    <button data-act="tab" data-i="1" aria-pressed="${!!tab}">Chưa xếp <b>${free}</b></button>
    ${active?`<button data-act="tab" data-i="2" aria-pressed="${results}">Kết quả <b>${matched.length}</b></button>`:''}</div>`:'')+
  `<div class="sheet-body" data-scroll-position="seating-guests">${tab||results?'':`<div class="detail">
    <div class="detail-copy"><div class="between"><h2>Bàn ${tableLabel(selected)}</h2>${editButton}</div>
    ${t.note?'<p class="table-note">'+esc(t.note)+'</p>':''}
    <p>${esc([t.side,t.type].filter(Boolean).join(' · '))}</p>
    <p><strong>${t.used}/${t.capacity}</strong> ghế · ${full?'Đã đầy':'còn '+(t.capacity-t.used)+' ghế'}</p></div>
    ${roundTable(t,showNames)}
    <div class="seat-preview"><span class="seat-preview-hint hint">${canMove?'Chọn ghế trống để xếp khách, ghế có khách để đổi chỗ.':'Chọn ghế để xem thông tin.'}</span><span id="seatInfo" role="tooltip" hidden></span></div></div>`}
  ${!showNames?`<ul class="seat-summary">${Array.from({length:t.capacity},(_,index)=>{
    const guest=occupant(t.id,index+1)
    return `<li><i style="--family:${guest?color(guest.side):'transparent'}"></i>Ghế ${index+1}<span>${guest?seatFamily(guest.side)||'Đã xếp':'Trống'}</span></li>`
  }).join('')}</ul>`:
  `${results?'<div class="result">Kết quả tìm khách trong toàn sảnh</div>':tab?`<div class="result">Bàn ${tableLabel(selected)} · ${full?'Đã đầy':'còn '+(t.capacity-t.used)+' ghế'}${active?' · '+list.length+' khách phù hợp':''}</div>`:''}
  <div class="people">${list.map(person).join('')||'<p class="empty">'+(!tab&&!results?'Bàn này chưa có khách.':tab&&!active?'Mọi khách đã có chỗ.':'Không có khách phù hợp.')+'</p>'}</div>`}</div>
  ${canMove?`<div class="bottom seating-actions"><button data-act="pick" ${assignReason?'disabled title="'+assignReason+'"':''}>${icon('plus')}Xếp khách</button><button data-act="moveGroup">${icon('users')}Chuyển nhóm</button></div>`:''}`
}
const guestHeaders=['Mã khách','Họ và tên','Phía','Nhóm / Quan hệ','Độ tuổi','Mã nhóm (Party Key)','Trạng thái thiệp','Trạng thái RSVP','Bàn số','Nhu cầu đặc biệt','Ghi chú']
const tableHeaders=['Bàn số','Loại bàn','Khu vực / Phía','Sức chứa','Số ghế đã xếp','Ghế còn trống','Tình trạng sức chứa','Gần lối đi / Hỗ trợ đặc biệt']
const keys=['id','name','side','group','age','party','invite','rsvp','table','needs','notes']
function tableRemoveAction(table,used){
  if(!tableRemovalAvailable(table.id))return ''
  const label='Xóa bàn '+pad(table.number)+(used?' · Chuyển khách ra trước khi xóa':'')
  return `<button type="button" class="btn-danger table-remove" data-act="deleteTable" data-i="${table.id}" data-confirm aria-label="${label}" ${used?'disabled title="Chuyển khách ra khỏi bàn trước khi xóa"':''}>${used?'Còn khách':'Xóa'}</button>`
}
const columnTitles={'Mã khách':'Mã','Nhóm / Quan hệ':'Nhóm','Độ tuổi':'Tuổi','Mã nhóm (Party Key)':'Đi cùng','Trạng thái thiệp':'Thiệp','Trạng thái RSVP':'Phản hồi','Bàn số':'Bàn','Nhu cầu đặc biệt':'Nhu cầu',
  'Khu vực / Phía':'Khu vực','Số ghế đã xếp':'Đã xếp','Ghế còn trống':'Còn trống','Tình trạng sức chứa':'Tình trạng','Gần lối đi / Hỗ trợ đặc biệt':'Ghi chú bàn'}
const noListResults='<div class="empty card list-empty"><strong>Không tìm thấy kết quả</strong><p>Thử từ khóa khác hoặc xóa bộ lọc để xem lại danh sách.</p><button data-act="clear">Xóa bộ lọc</button></div>'
function guestEmptyState(total,onlyUnseated){
  if(!total)return '<div class="empty card list-empty"><strong>Chưa có khách mời</strong></div>'
  if(onlyUnseated)return '<div class="empty card list-empty"><strong>Tất cả khách đã được xếp bàn</strong><p><button data-act="clear">Xem tất cả khách</button></p></div>'
  return noListResults
}
function grid(rows,isTable,interactive,plan=state){
  if(!rows.length)return noListResults
  const tableNumbers=new Map(plan.tables.map((table,index)=>[table.id,index+1]))
  const headers=isTable?['Bàn số','Nhóm khách / Ghi chú','Khu vực','Loại bàn','Đã xếp','Còn trống']:guestHeaders
  const intro=`<div class="list-toolbar"><span role="status">${rows.length} ${isTable?'bàn':'khách'}</span></div>`
  const mobile=`<div class="mobile-records ${isTable?'table-records':'guest-records'}" aria-label="${isTable?'Danh sách bàn':'Danh sách khách mời'}">${rows.map(r=>{
    const used=isTable?r.used??plan.guests.filter(g=>g.table===r.id).length:0
    const index=isTable?r.id:state.guests.indexOf(r)
    const ordinal=isTable?tableNumbers.get(r.id):plan.guests.indexOf(r)+1
    const title=isTable?'Bàn '+pad(ordinal):r.name
    const action=isTable?(editable()?'editTable':'table'):'edit'
    const verb=isTable&&!editable()?'Xem':'Sửa'
    const subtitle=isTable?[r.note,r.side,r.type==='Bàn tròn'?'':r.type]:[r.side,r.group,r.party]
    const copy=`<strong>${esc(title)}</strong><small>${esc(subtitle.filter(Boolean).join(' · '))}</small>`+
      (!isTable&&(Model.hasSpecialNeeds(r.needs)||r.notes)?`<small class="need">${esc([Model.hasSpecialNeeds(r.needs)?r.needs:'',r.notes].filter(Boolean).join(' · '))}</small>`:'')
    const open=interactive?`<button class="record-open" data-act="${action}" data-i="${index}" aria-label="${verb} ${esc(title)}">${copy}</button>`:`<div class="record-open">${copy}</div>`
    const facts=isTable?`<span class="record-seats"><b>${used}/${r.capacity}</b><progress max="${r.capacity}" value="${used}" aria-label="Số ghế đã xếp"></progress></span>`:
      interactive?guestAction(r,'table',index)+guestAction(r,'rsvp',index)+guestAction(r,'invite',index):
      `<span>${esc([r.table?'Bàn '+pad(tableNumbers.get(r.table)):'Chưa xếp',r.rsvp].filter(Boolean).join(' · '))}</span>`
    const actions=isTable&&interactive&&sync.allowed('seating')&&editable()?`<button class="record-map" data-act="table" data-i="${r.id}" aria-label="Mở ${esc(title)} trên sơ đồ">${icon('map')}</button>`:''
    return `<article class="mobile-record"><div class="mobile-record-order"></div>${!isTable&&interactive?guestSelection(index,r):''}${open}<div class="record-facts">${facts}</div>${actions}${isTable&&interactive?tableRemoveAction(r,used):''}</article>`
  }).join('')}</div>`
  const table=`<div class="card scroll desktop-records" data-scroll-position="records" tabindex="0" role="region" aria-label="${isTable?'Bảng bàn tiệc':'Bảng khách mời'}"><table><thead><tr>${!isTable&&interactive?'<th class="selection-cell" scope="col"><input id="guestSelectAll" type="checkbox" aria-label="Chọn tất cả khách đang hiển thị"> </th>':''}<th scope="col">STT</th>${headers.map((h,i)=>'<th scope="col"'+(!isTable&&i===0?' class="guest-code"':'')+'>'+(columnTitles[h]??h)+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>{
    const used=isTable?r.used??plan.guests.filter(g=>g.table===r.id).length:0
    const data=isTable?[pad(tableNumbers.get(r.id)),r.note||'—',r.side,r.type,used,r.capacity-used]:keys.map(k=>k==='table'&&r.table?pad(tableNumbers.get(r.table)):k==='invite'?currentInvite(r.invite):r[k])
    return '<tr>' + (!isTable&&interactive?'<td class="selection-cell">'+guestSelection(state.guests.indexOf(r),r)+'</td>':'') + '<td class="guest-order">'+(isTable?tableNumbers.get(r.id):plan.guests.indexOf(r)+1)+'</td>'+data.map((v,i)=>{
      if(isTable&&i===0&&interactive){
        const action=editable()?'editTable':'table'
        const label=editable()?'Sửa':'Xem'
        return `<td><div class="table-row-actions"><button class="table-number" data-act="${action}" data-i="${r.id}" aria-label="${label} bàn ${esc(v)}">${esc(v)}${editable()?icon('edit'):''}</button>${editable()&&sync.allowed('seating')?`<button class="record-map" data-act="table" data-i="${r.id}" aria-label="Mở bàn ${esc(v)} trên sơ đồ">${icon('map')}</button>`:''}${tableRemoveAction(r,used)}</div></td>`
      }
      if(isTable&&i===4)return `<td><span class="record-seats"><b>${used}/${r.capacity}</b><progress max="${r.capacity}" value="${used}" aria-label="Số ghế đã xếp"></progress></span></td>`
      if(isTable&&i===5)return `<td><span class="seat-balance" data-status="${used===0?'empty':v?'open':'full'}">${v===0?'Đã đầy':used===0?'Trống cả bàn':v+' ghế'}</span></td>`
      const content=!isTable&&interactive&&i===1?`<button data-act="edit" data-i="${state.guests.indexOf(r)}">${esc(v)}</button>`:
        !isTable&&interactive&&[6,7,8].includes(i)?guestAction(r,keys[i],state.guests.indexOf(r)):esc(v??'—')
      return (!isTable&&i===0?'<td class="guest-code">':'<td>')+content+'</td>'
    }).join('')+'</tr>'
  }).join('')}</tbody></table></div>`
  return intro+mobile+table
}
function guestOrderControls(rows){
  const root=$('#content tbody')
  if(!root)return
  const entries=rows.map(g=>({number:state.guests.indexOf(g)+1,ordinal:state.guests.indexOf(g)+1}))
  const reorder=(from,to,after)=>{
    if(!to || from===to)return
    const guests=state.guests.slice(), source=from-1, target=to-1
    if(!guests[source] || !guests[target])return
    const targetGuest=guests[target], [guest]=guests.splice(source,1)
    guests.splice(guests.indexOf(targetGuest)+(after?1:0),0,guest)
    Promise.resolve(save({...state,guests},'Đã lưu thứ tự khách mời')).then(()=>{
      const position=state.guests.findIndex(item=>item.id===guest.id)
      if(position>=0)focusOrderControl(position+1)
    })
  }
  ;[...root.rows].forEach((row,i)=>{
    row.querySelector('.guest-order').replaceChildren(WeddingTasks.orderControl(root,row,entries,entries[i],rows[i].name,reorder))
  })
  const mobile=$('#content .mobile-records')
  if(mobile&&!mobile.dataset.grouped)[...mobile.children].forEach((row,i)=>row.querySelector('.mobile-record-order').replaceChildren(WeddingTasks.orderControl(mobile,row,entries,entries[i],rows[i].name,reorder)))
}
function reorderTables(from,to,after){
  if(!editable()||!['full','tables'].includes(planScope)||!to||from===to)return
  const tables=state.tables.slice()
  const source=tables.findIndex(table=>table.id===from)
  const target=tables.find(table=>table.id===to)
  if(source<0||!target)return
  const [table]=tables.splice(source,1)
  tables.splice(tables.indexOf(target)+(after?1:0),0,table)
  // Move the tables through the existing slots so the list and map share the same numbering.
  const positions=state.tables.some(item=>item.position)?Model.roomPositions(state.tables):null
  const ordered=positions?tables.map((item,index)=>({...item,position:positions.get(state.tables[index].id)})):tables
  save({...state,tables:ordered},'Đã lưu thứ tự bàn tiệc')
  focusOrderControl(from)
}
function tableOrderControls(rows){
  const root=$('#content tbody')
  if(!root)return
  const entries=rows.map(t=>({number:t.id,ordinal:t.number}))
  ;[...root.rows].forEach((row,i)=>{
    row.querySelector('.guest-order').replaceChildren(WeddingTasks.orderControl(root,row,entries,entries[i],'bàn '+pad(rows[i].number),reorderTables))
  })
  const mobile=$('#content .mobile-records')
  if(mobile)[...mobile.children].forEach((row,i)=>row.querySelector('.mobile-record-order').replaceChildren(WeddingTasks.orderControl(mobile,row,entries,entries[i],'bàn '+pad(rows[i].number),reorderTables)))
}
function focusOrderControl(number){
  const handles=document.querySelectorAll('[data-reorder-number="'+number+'"] .wt-drag')
  const mobile=Array.from(handles).find(handle=>handle.closest('.mobile-record')?.getClientRects().length)
  const details=mobile?.closest('details')
  if(details)details.open=true
  ;[...handles].find(handle=>handle.getClientRects().length)?.focus({preventScroll:true})
}
function drawSeatChips(free,active,capacity){
  if(!guestSeating()){
    const {unseated,declined}=seatReviewGroups()
    $('#reviewSeats b').textContent=unseated.length+declined.length
    const seated=state.guests.length-free
    $('#hallCount').innerHTML=`<strong>${seated}/${capacity}</strong> ghế đã xếp <span>· Còn ${capacity-seated} ghế</span>`
    const find=$('#findTable')
    find.replaceChildren(new Option('Đến bàn…',''),...stats.map(t=>new Option(
      ['Bàn '+pad(t.number),t.note,t.side,t.used+'/'+t.capacity].filter(Boolean).join(' · '),t.id)))
    find.disabled=!stats.length
  }
  $('#seatChips').hidden=guestSeating()
  const chips=[['','Tất cả bàn',stats.length],...tableStatuses.map((key,i)=>[key,['Trống','Xếp một phần','Đầy'][i],stats.filter(t=>t.status===key).length])]
  const compact=viewSelect('Lọc bàn',chips.map(([key,label,total])=>[key,label+' ('+total+')']),seatStatus,key=>{
    seatStatus=key
    refresh()
    $('#seatChips select').focus({preventScroll:true})
  })
  $('#seatChips').replaceChildren(filterChips('Lọc bàn',chips,seatStatus,key=>{seatStatus=key;refresh()}),compact)
  const button=$('#showGuests')
  button.classList.toggle('matches',active)
  button.innerHTML=icon(active?'search':guestSeating()?'seat':'users')+'<span>'+(active?'Kết quả <b>'+matched.length+'</b>':!guestSeating()?'Chưa xếp <b>'+free+'</b>':'Ghế theo bàn')+'</span>'
}
const attendingRsvp=/^(tham du|se tham du|co tham du|xac nhan tham du|da xac nhan tham du|xac nhan|da xac nhan|co|dong y|di)$/
const declinedRsvp=guest=>/^(tu choi|khong|khong tham du|khong di|cao loi)$/.test(norm(guest.rsvp))
function seatReviewGroups(){
  return {
    unseated:state.guests.filter(g=>!g.table&&attendingRsvp.test(norm(g.rsvp))),
    declined:state.guests.filter(g=>g.table&&declinedRsvp(g))
  }
}
function reviewSeats(){
  if(page!==2||guestSeating()||!ready())return
  const {unseated,declined}=seatReviewGroups()
  const remaining=stats.reduce((n,t)=>n+t.capacity-t.used,0)
  const section=(title,guests)=>`<section><h3>${title} <b>${guests.length}</b></h3>
    ${guests.map(g=>`<div class="review-person">
      <span><strong>${esc(g.name)}</strong><small>${esc([g.id,g.side,g.party||g.group].filter(Boolean).join(' · '))}</small></span>
      ${g.table?`<button type="button" data-view="${esc(g.id)}">${seatLocation(g)}</button>`:''}
      ${editable()?`<button type="button" data-change="${esc(g.id)}" ${!g.table&&!remaining?'disabled':''}>${g.table?'Bỏ xếp ghế':'Xếp ghế'}</button>`:''}
    </div>`).join('')||'<p>Không có khách trong nhóm này.</p>'}
  </section>`
  modal('Rà soát ghế',`<div id="seatReview">
    <p>Toàn sảnh còn <strong>${remaining} ghế trống</strong>. Kiểm tra theo trạng thái của từng khách trong danh sách mời.</p>
    ${unseated.length>remaining?`<p class="seat-warning">Cần thêm ${unseated.length-remaining} ghế cho khách đã nhận lời.</p>`:''}
    ${section('Đã nhận lời, chưa có ghế',unseated)}
    ${section('Đã từ chối, vẫn giữ ghế',declined)}
  </div>`)
  $('#seatReview').onclick=event=>{
    const button=event.target.closest('button')
    if(!button||!ready()||page!==2||guestSeating())return
    const guest=state.guests.find(g=>g.id===(button.dataset.view??button.dataset.change))
    if(!guest)return
    if(button.dataset.view){
      dialog.close()
      revealGuest(guest)
    }else if(editable()){
      const available=stats.filter(t=>t.used<t.capacity)
      const suggested=available.find(t=>seatFamily(guest.side)&&seatFamily(t.side)===seatFamily(guest.side))||available[0]
      if(guest.table||suggested)moveGuest(guest,guest.table?null:suggested.id)
    }
  }
}
const noGuestResponse=guest=>/^(cho|chua|dang cho|$)/.test(norm(guest.rsvp))
const sentAndWaiting=guest=>noGuestResponse(guest)&&currentInvite(guest.invite)!=='Chưa mời'
const quickGuests=[
  ['','Tất cả',()=>true],
  ['unseated','Chưa xếp bàn',g=>!g.table],
  ['waiting','Chưa có phản hồi',noGuestResponse],
  ['sent-waiting','Đã gửi, đang chờ',sentAndWaiting],
  ['invite','Chưa gửi thiệp',g=>currentInvite(g.invite)==='Chưa mời'],
  ['needs','Cần lưu ý',g=>Model.hasSpecialNeeds(g.needs)]
]
const guestArrangements=[['family','Theo phía và nhóm'],['table','Theo bàn'],['rsvp','Theo phản hồi'],['manual','Thứ tự tự sắp xếp']]
// The compact cards can be grouped. The desktop table keeps the saved order.
function drawGuestCards(rows){
  const toolbar=$('#content .list-toolbar')
  if(state.guests.length)$('#content').prepend(filterChips('Lọc khách',quickGuests.map(([key,label,test])=>[key,label,state.guests.filter(test).length]),
    filters.quick??'',key=>{if(key)filters.quick=key;else delete filters.quick;refresh()}))
  const mobile=$('#content .mobile-records')
  if(!mobile)return
  const arrange=ViewPrefs.get('guests.arrange',guestArrangements.map(([key])=>key))
  toolbar.append(viewSelect('Xếp',guestArrangements,arrange,value=>{ViewPrefs.set('guests.arrange',value);refresh()}))
  if(arrange==='manual')return
  const collapse=dashboardButton('Mở / thu gọn','view-collapse',()=>toggleSections(mobile))
  toolbar.append(collapse)
  const cards=[...mobile.children]
  const key={family:g=>[g.side,g.group].filter(Boolean).join(' · ')||'Chưa phân nhóm',table:g=>g.table,rsvp:g=>g.rsvp||'Chờ phản hồi'}[arrange]
  const groups=collectGroups(rows,key,value=>arrange==='table'?value?'Bàn '+tableLabel(value):'Chưa xếp bàn':value)
  if(arrange==='table')groups.sort((a,b)=>(statsById.get(a.key)?.number??0)-(statsById.get(b.key)?.number??0))
  for(const group of groups)group.meta=arrange==='table'&&group.key?statsById.get(group.key).used+'/'+statsById.get(group.key).capacity+' ghế':group.items.filter(g=>!g.table).length?group.items.filter(g=>!g.table).length+' chưa xếp':''
  const active=Object.keys(filters).some(k=>filters[k])
  // The section title already names the side and group.
  if(arrange==='family')cards.forEach((card,i)=>{card.querySelector('small:not(.need)').textContent=rows[i].party})
  mobile.dataset.grouped='true'
  mobile.replaceChildren(groupedSections('guests-'+arrange,groups,{limit:12,force:active&&rows.length<=40,render:guest=>cards[rows.indexOf(guest)]}))
}
function overview(guests,capacity,free){
  const count=(key,re)=>guests.filter(g=>re.test(norm(g[key]))).length
  const canOpenGuests=sync.allowed('guests')
  const waitingMetrics=quickGuests.filter(([key])=>key==='waiting'||key==='sent-waiting').map(([key,label,test])=>{
    const total=guests.filter(test).length
    return canOpenGuests?`<button type="button" data-act="guest-filter" data-i="${key}">${label} <b>${total}</b></button>`:
      `<div>${label} <b>${total}</b></div>`
  }).join('')
  const card=(label,total)=>`<div class="card">${label}<h2>${total}</h2></div>`
  const metrics=[
    card('Khách mời',guests.length),
    card('Đã mời',count('invite',/^(da moi|da gui|da gui thiep|da trao|da phat|da phat thiep|da trao thiep|da moi truc tiep)$/)),
    card('Tham dự',count('rsvp',attendingRsvp)),
    `<div class="card guest-response-metrics">${waitingMetrics}</div>`,
    card('Chưa xếp bàn',free),
    card('Ghế còn trống',capacity-guests.length+free)
  ]
  $('#content').innerHTML='<div class="metrics">'+metrics.join('')+'</div><div class="breakdowns">'+
  ['side','group','invite','rsvp'].map(k=>`<div class="card"><h3>${guestHeaders[keys.indexOf(k)]}</h3>${values(k).map(v=>{
    const n=guests.filter(g=>g[k]===v).length
    return `<div class="between">${esc(v||'Chưa ghi')}<b>${n}</b></div><div class="track"><div style="width:${100*n/guests.length}%"></div></div>`
  }).join('')||'Chưa có khách'}</div>`).join('')+'</div><p>Chỉ số thiệp và RSVP dùng các trạng thái quen thuộc. Kiểm tra nhãn khác trong bảng phân loại bên trên.</p>'
}
function modal(title,html,wide=false){
  leaveForm()
  dialog.classList.toggle('wide',wide)
  dialog.classList.toggle('slide-editor',/^(Sửa khách|Chỉnh sửa bàn|Thêm khách|Thêm bàn)/.test(title))
  dialog.innerHTML=`<div class="between"><h2 id="modalTitle">${esc(title)}</h2><button aria-label="Đóng" data-act="close">${icon('close')}</button></div>${html}<div id="error" role="alert"></div>`
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
function fields(g,canAssign,canChangeId){
  const fieldsFor=list=>list.map(k=>{
    const i=keys.indexOf(k)
    if(k==='table'&&!canAssign)return ''
    const label={party:'Nhóm đi cùng',group:'Nhóm / Quan hệ',invite:'Thiệp mời',rsvp:'Phản hồi',table:'Bàn'}[k]??guestHeaders[i]
    if(k==='id'&&!canChangeId)return `<div><strong>${label}</strong><div>${esc(g.id)}</div></div>`
    const choices={side:Model.sides,group:Model.groups,rsvp:Model.rsvps,invite:inviteStates}[k]
    let field=`<input name="${k}" ${i<2?'required':''} value="${esc(g[k])}">`
    if(choices)field=`<select name="${k}">${options(k==='invite'?choices:values(k,choices),k==='invite'?currentInvite(g.invite):g[k]||choices[0])}</select>`
    if(k==='needs'||k==='notes')field=`<textarea name="${k}">${esc(g[k])}</textarea>`
    if(k==='table')field=tableSelect(g)
    const markup=`<label class="guest-${k}">${label}${field}</label>`
    return k==='age'||k==='party'?`<div class="field-with-choices">${markup}</div>`:markup
  }).join('')
  return `<div class="guest-form-fields">${fieldsFor(['name','side','group','invite','rsvp','table'])}</div>
    <details class="guest-advanced"><summary>Thông tin bổ sung</summary>
      <div class="guest-form-fields">${fieldsFor(['id','party','age','needs','notes'])}</div>
    </details>`
}
function tableSelect(g){
  return '<select name="table"><option value="">Chưa xếp</option>'+stats.map(t=>`<option value="${t.id}" ${t.id===g.table?'selected':t.used>=t.capacity?'disabled':''}>Bàn ${pad(t.number)} · ${esc(t.side)} (${t.used}/${t.capacity})</option>`).join('')+'</select>'
}
function edit(i,move=false){
  const old=state.guests[i]
  const isAdmin=fullPlan()
  const canAssign=isAdmin||move
  const canDelete=old&&!move&&(isAdmin||!old.table)
  let n=state.guests.length+1
  while(state.guests.some(g=>g.id.trim()==='K'+String(n).padStart(3,'0')))n++
  const g=old||{id:'K'+String(n).padStart(3,'0'),invite:'Chưa mời',rsvp:'Chờ phản hồi'}
  modal(move?'Chuyển bàn':old?'Sửa khách mời':'Thêm khách mời',`<form id="edit" autocomplete="off">
  ${!isAdmin&&!move&&old?.table&&sync.allowed('seating',true)?'<p>Để xóa khách này, hãy bỏ xếp ghế ở Sơ đồ bàn tiệc trước.</p>':''}
  ${move?`<p>${esc(g.name)} · ${esc(g.party)}</p><label>Bàn tiệc${tableSelect(g)}</label>`:fields(g,canAssign,isAdmin||!old)}
  <div class="buttons guest-buttons">${canDelete?'<button class="danger" type="button" data-act="delete" data-i="'+i+'">Xóa khách</button>':''}<button type="button" data-act="close" data-discard>Hủy</button><button class="primary">Lưu thay đổi</button></div></form>`)
  if(!move){
    const field=key=>$('#edit [name='+key+']')
    presetField(field('age'),'Chọn độ tuổi',[...weddingPresets.age,...values('age')])
    presetField(field('party'),'Chọn nhóm đi cùng',values('party'))
    presetAppend(field('needs'),'Thêm nhu cầu thường gặp',weddingPresets.needs)
    presetAppend(field('notes'),'Thêm ghi chú nhanh',weddingPresets.guestNote)
  }
  const tableField=$('#edit [name=table]')
  if(canAssign){
    const seatLabel=document.createElement('label')
    seatLabel.innerHTML='Ghế số<select name="seat"></select>'
    tableField.parentElement.after(seatLabel)
    function seatOptions(){
      const id=+tableField.value
      const seats=seatLabel.querySelector('select')
      seatLabel.hidden=!id
      seats.innerHTML='<option value="">Tự chọn ghế trống</option>'
      if(!id)return
      const taken=new Set(state.guests.filter(x=>x!==old&&x.table===id).map(x=>x.seat))
      for(let n=1;n<=Math.min(1000,statsById.get(id).capacity);n++){
        if(!taken.has(n))seats.add(new Option('Ghế '+n,n,false,g.table===id&&g.seat===n))
      }
    }
    tableField.onchange=seatOptions
    seatOptions()
  }
  const form=$('#edit')
  const initial=Object.fromEntries(new FormData(form))
  form.addEventListener('invalid',event=>{
    const advanced=event.target.closest('details')
    if(advanced)advanced.open=true
  },true)
  trackForm(form,'guest',old?.id??null,old?'Sửa khách mời':'Thêm khách mời')
  form.onsubmit=e=>{
    e.preventDefault()
    const data=Object.fromEntries(new FormData(e.target))
    data.table=canAssign?+data.table||null:old?.table??null
    const guests=state.guests.slice()
    // Keep untouched source strings exactly, including CRLF in CSV notes.
    if(old)for(const k of Object.keys(data))if(k!=='table'&&k!=='seat'&&data[k]===initial[k])data[k]=old[k]
    const next={...g,...data}
    next.seat=canAssign?+data.seat||null:old?.seat??null
    if(old)guests[i]=next;else guests.push(next)
    try{save({...state,guests},'Đã lưu thông tin khách')}catch(err){$('#error').textContent=err.message}
  }
}
function pick(seat=null){
  pickSeat=seat
  modal('Xếp khách vào bàn '+tableLabel(selected)+(seat?' · Ghế '+seat:''),`
    <label class="search">${icon('search')}<input type="search" placeholder="Tìm tên, mã khách, nhóm hoặc bàn" aria-label="Tìm khách để chuyển bàn"></label>
    <div class="pick-filter"><select id="pickFilter" aria-label="Lọc khách để xếp ghế">
      <option value="all">Tất cả khách</option><option value="yes">Đã nhận lời, chưa xếp</option>
      <option value="free">Tất cả khách chưa xếp</option><option value="seated">Khách đã có ghế</option>
    </select><small id="pickCount" role="status"></small></div><div id="pick"></div>`)
  const input=$('dialog input')
  const filter=$('#pickFilter')
  const rank=g=>declinedRsvp(g)?3:g.table?2:attendingRsvp.test(norm(g.rsvp))?0:1
  const candidates=state.guests.map((g,i)=>({g,i})).filter(({g})=>
    g.table!==selected||seat!==null&&g.seat!==seat
  ).sort((a,b)=>rank(a.g)-rank(b.g)||(statsById.get(a.g.table)?.number??0)-(statsById.get(b.g.table)?.number??0))
  input.oninput=filter.onchange=()=>{
    const q=norm(input.value)
    const rows=candidates.filter(({g})=>{
      if(filter.value==='yes'&&rank(g)!==0||filter.value==='free'&&g.table||filter.value==='seated'&&!g.table)return false
      return norm([g.name,g.id,g.party,g.group,g.side,seatLocation(g)].join(' ')).includes(q)
    })
    $('#pickCount').textContent=rows.length+' khách'
    $('#pick').innerHTML=rows.map(({g,i})=>`<button class="between" data-act="assign" data-i="${i}">
      <span><strong>${esc(g.name)}</strong><small>${esc([g.id,g.side,g.party||g.group].filter(Boolean).join(' · '))}</small></span>
      <span>${seatLocation(g)}<small class="${declinedRsvp(g)?'need':''}">${esc(g.rsvp||'Chưa phản hồi')}</small></span>
    </button>`).join('')||'<p class="empty">Không tìm thấy khách.</p>'
    $('#pick').scrollTop=0
  }
  input.oninput();input.focus()
}
const seatLocation=g=>g.table?'Bàn '+tableLabel(g.table)+' · Ghế '+g.seat:'Chưa xếp'
const moveTableLabel=t=>['Bàn '+pad(t.number),t.side,t.note].filter(Boolean).join(' · ')
function saveTransfer(ids,table,seat,message){
  if(!ready()||!editable())return
  const guests=Model.transfer(state.guests,ids,table,seat,state.tables)
  resultsFirst=false
  if(table!==null)selected=table
  tab=table===null?1:0
  save({...state,guests},message)
}
function moveGuest(guest,initialTable=guest.table||selected){
  const party=guest.party.trim()
  const group=party?state.guests.filter(g=>g.party.trim()===party):[]
  modal('Chuyển hoặc đổi ghế',`<form id="moveSeat">
  <p><strong>${esc(guest.name)}</strong> · ${seatLocation(guest)}<br>${esc([guest.id,guest.side,guest.rsvp].filter(Boolean).join(' · '))}</p>
  <label>Bàn đến<select name="destination"><option value="">Bỏ xếp ghế</option>${stats.map(t=>
    `<option value="${t.id}" ${t.id===initialTable?'selected':''}>${esc(moveTableLabel(t))} (${t.used}/${t.capacity})</option>`).join('')}</select></label>
  <label id="moveSeatLabel">Ghế đến<select name="destinationSeat"></select></label>
  <p id="moveSeatDetail" role="status"></p>
  ${group.length>1?'<button type="button" id="moveParty">'+icon('users')+'Chuyển nhóm '+esc(party)+' ('+group.length+' khách)</button>':''}
  <div class="buttons"><button type="button" data-act="close" data-discard>Hủy</button><button class="primary">Chuyển ghế</button></div></form>`)
  const form=$('#moveSeat')
  const destination=form.elements.destination
  const seats=form.elements.destinationSeat
  const submit=form.querySelector('.primary')
  function updateAction(){
    const table=+destination.value||null
    const seat=+seats.value||null
    const other=seat&&occupant(table,seat)
    const swap=other&&other!==guest
    submit.disabled=(table===guest.table&&(seat===null||seat===guest.seat))||(!!table&&seats.value==='choose')
    submit.textContent=swap?'Đổi chỗ':table?(guest.table?'Chuyển ghế':'Xếp ghế'):'Bỏ xếp ghế'
    $('#moveSeatDetail').textContent=swap?other.name+' sẽ chuyển về '+seatLocation(guest)+'.':
      table&&seats.value==='choose'?(guest.table?'Chọn khách ở bàn này để đổi chỗ.':'Bàn này đã đầy. Hãy chọn bàn còn ghế trống.'):
      !table&&guest.table?'Ghế sẽ được giải phóng. Khách vẫn có trong danh sách mời.':
      table&&declinedRsvp(guest)?'Khách đã từ chối tham dự. Hãy kiểm tra trước khi giữ ghế.':''
    $('#error').textContent=''
  }
  function updateSeats(){
    const table=+destination.value
    $('#moveSeatLabel').hidden=!table
    seats.replaceChildren()
    if(table){
      const t=statsById.get(table)
      if(t.used<t.capacity)seats.add(new Option('Tự chọn ghế trống',''))
      else if(guest.table!==table)seats.add(new Option('Chọn ghế','choose'))
      for(let n=1;n<=Math.min(1000,t.capacity);n++){
        const existing=occupant(table,n)
        const label='Ghế '+n+' · '+(existing?(existing===guest?'Vị trí hiện tại':existing.name):'Trống')
        const option=new Option(label,n,false,existing===guest)
        option.disabled=!!existing&&!guest.table
        seats.add(option)
      }
    }
    updateAction()
  }
  destination.onchange=updateSeats
  seats.onchange=updateAction
  if($('#moveParty'))$('#moveParty').onclick=()=>moveGroup(group,+destination.value||selected)
  form.onsubmit=e=>{
    e.preventDefault()
    if(submit.disabled)return
    const table=+destination.value||null
    const seat=+seats.value||null
    const other=seat&&occupant(table,seat)
    const message=other?'Đã đổi chỗ '+guest.name+' và '+other.name:
      table?'Đã chuyển '+guest.name+' đến bàn '+tableLabel(table):'Đã bỏ xếp ghế cho '+guest.name
    try{saveTransfer([guest.id],table,seat,message)}catch(err){$('#error').textContent=err.message}
  }
  updateSeats()
  trackForm(form,'move',guest.id,'Chuyển ghế')
  destination.focus()
}
function moveGroup(initial=[],target=page===2&&!tab?selected:null){
  const chosen=new Set(initial.map(g=>typeof g==='string'?g:g.id))
  const source=tab?null:selected
  modal('Chuyển nhóm khách',`<form id="moveGroup">
  <label class="search">${icon('search')}<input name="query" type="search" placeholder="Tìm tên, bàn hoặc mã nhóm" aria-label="Tìm tên, bàn hoặc mã nhóm"></label>
  <div id="groupChoices" role="group" aria-label="Khách cần chuyển"></div>
  <p id="groupCount" role="status"></p>
  <label>Bàn đến<select name="destination"><option value="choose">Chọn bàn đến</option><option value="">Bỏ xếp ghế</option>${stats.map(t=>
    `<option value="${t.id}" ${t.id===target?'selected':''}>${esc(moveTableLabel(t))} · ${t.capacity-t.used} ghế trống</option>`).join('')}</select></label>
  <p id="groupCapacity" role="status"></p>
  <div class="buttons"><button type="button" data-act="close" data-discard>Hủy</button><button class="primary" aria-describedby="groupCapacity">Chuyển nhóm</button></div></form>`)
  const form=$('#moveGroup')
  const {query,destination}=form.elements
  const choices=$('#groupChoices')
  const submit=form.querySelector('.primary')
  function updateChoices(){
    const term=norm(query.value)
    const rank=g=>chosen.has(g.id)?0:g.table===source?1:2
    const guests=state.guests.map((g,i)=>({g,i})).filter(({g})=>
      norm([g.name,g.id,g.party,g.group,seatLocation(g),g.table&&('Bàn '+tableLabel(g.table))].join(' ')).includes(term))
      .sort((a,b)=>rank(a.g)-rank(b.g))
    choices.innerHTML=guests.map(({g,i})=>`<label class="group-choice">
    <input type="checkbox" value="${i}" ${chosen.has(g.id)?'checked':''}>
    <span><strong>${esc(g.name)}</strong><small>${seatLocation(g)}${g.party?' · '+esc(g.party):''}</small></span>
    </label>`).join('')||'<p>Không tìm thấy khách.</p>'
    choices.scrollTop=0
  }
  function updateAction(){
    const table=+destination.value||null
    const count=state.guests.filter(g=>chosen.has(g.id)&&g.table!==table).length
    const t=table&&statsById.get(table)
    const remaining=t?t.capacity-t.used:Infinity
    $('#groupCount').textContent='Đã chọn '+chosen.size+' khách'
    const needsDestination=destination.value==='choose'
    const together=chosen.size-count
    const location=t?'Bàn '+tableLabel(table)+' còn '+remaining+' ghế trống. ':''
    const staying=together&&t?' '+together+' khách đã ở bàn này và sẽ giữ nguyên ghế.':''
    $('#groupCapacity').textContent=location+(!chosen.size?'Chọn ít nhất một khách để chuyển.':
      needsDestination?'Chọn bàn đến hoặc chọn bỏ xếp ghế.':
      !count?(t?'Tất cả khách đã chọn đang ở bàn này.':'Tất cả khách đã chọn đều chưa xếp.'):
      !t?count+' khách sẽ về danh sách chưa xếp.':
      count>remaining?'Cần '+count+' ghế, chưa đủ chỗ.'+staying:
      count+' khách sẽ vào ghế trống.'+staying)
    submit.disabled=needsDestination||!count||count>remaining
    submit.textContent=destination.value===''?'Bỏ xếp ghế':'Chuyển nhóm'
    $('#error').textContent=''
  }
  query.oninput=updateChoices
  choices.onchange=e=>{
    if(e.target.type!=='checkbox')return
    const guest=state.guests[Number(e.target.value)]
    if(e.target.checked)chosen.add(guest.id)
    else chosen.delete(guest.id)
    updateAction()
  }
  destination.onchange=updateAction
  form.onsubmit=e=>{
    e.preventDefault()
    if(submit.disabled)return
    const table=+destination.value||null
    const count=state.guests.filter(g=>chosen.has(g.id)&&g.table!==table).length
    const message=table?'Đã chuyển '+count+' khách đến bàn '+tableLabel(table):'Đã bỏ xếp ghế cho '+count+' khách'
    try{saveTransfer([...chosen],table,null,message)}catch(err){$('#error').textContent=err.message}
  }
  updateChoices()
  updateAction()
  trackForm(form,'group',null,'Chuyển nhóm',{chosen,updateChoices,updateAction})
  query.focus()
}
let dataSnapshot

async function openDataMenu(){
  if(!fullPlan()||!canLeaveInvitation())return
  const owner=sync.status().owner
  dataSnapshot=null
  modal('Dữ liệu & Sao lưu','<p id="dataLoading" role="status">Đang tải bản kế hoạch…</p>')
  const loading=$('#dataLoading')
  try{
    const payload=await getPlanForWorkspace('full')
    if(!dialog.open||loading!==$('#dataLoading')||!fullPlan()||owner!==sync.status().owner)return
    const pending=queue.latest(queuePlanKey('full'))
    const version=planSnapshot?.scope==='full'?planSnapshot.version:pending?.expected
    if(!Number.isSafeInteger(version))throw Error('Chưa đọc được phiên bản kế hoạch.')
    dataSnapshot={owner,version,pending:pending?.id,
      payload:pending?.payload??payload??{guests:[],tables:Model.tables,demo:false}}
    dataMenu()
  }catch(error){
    if(!dialog.open||loading!==$('#dataLoading'))return
    loading.textContent=error.message
    loading.after(dashboardButton('Thử lại','btn-secondary',openDataMenu))
  }
}

function dataMenu(){
  if(!fullPlan()||!dataSnapshot||dataSnapshot.owner!==sync.status().owner)return
  modal('Dữ liệu & Sao lưu',`<p>Kế hoạch · v${dataSnapshot.version}. Hãy tải bản sao trước khi nhập.</p>
  <div class="app-data-actions"><button class="btn-secondary" data-act="cloud">Tài khoản</button><button class="primary" data-act="export">${icon('save')}Tải bản sao JSON</button></div>
  <h3>Nhập từ Google Sheets</h3><p>Ở từng trang tính, chọn Tệp → Tải xuống → Giá trị được phân tách bằng dấu phẩy (.csv). Giữ nguyên hàng tiêu đề, mỗi khách một dòng và mã riêng. Chọn một hoặc cả hai tệp. Phần bỏ trống sẽ giữ dữ liệu hiện tại.</p>
  <label>Khách mời (.csv)<input id="guestsFile" type="file" accept=".csv"></label>
  <label>Bàn tiệc (.csv)<input id="tablesFile" type="file" accept=".csv"></label>
  <p>Số bàn trong CSV khách mời tham chiếu đến số đang hiển thị hoặc cột Bàn số của tệp bàn tiệc tải cùng. Khi nhập tệp bàn tiệc, thứ tự dòng trong tệp sẽ là thứ tự bàn mới.</p>
  <details><summary>Xem tiêu đề và tệp mẫu giả lập</summary>
  <p>${guestHeaders.join(' · ')}</p><a download href="./samples/khach-moi.csv">Mẫu Khách mời</a>
  <p>${tableHeaders.join(' · ')}</p><a download href="./samples/ban-tiec.csv">Mẫu Bàn tiệc</a></details>
  <h3>Hoặc chuyển dữ liệu cũ</h3>
  <label>Bản đã chỉnh sửa trên trình duyệt<select id="legacy"><option value="">Không đọc bản cũ</option>
  <option>qm-public-v1</option><option>qm-private-v1</option><option>qm-wedding-v1</option></select></label>
  <button id="legacyBackup">Tải JSON của khóa đã chọn</button>
  <label>Hoặc bản sao JSON / guests.js gốc<input id="backup" type="file" accept=".json,.js"></label>
  <label>Bản gốc chung để gộp thay đổi với Cloud (tùy chọn)<input id="baseFile" type="file" accept=".json,.js"></label>
  <p>Chỉ chọn bản gốc chung nếu cả hai bản đều xuất phát từ tệp đó. Không chọn khi muốn thay toàn bộ.</p>
  <div class="buttons"><button class="primary" data-act="review">Xem trước</button></div>`)
  for(const input of dialog.querySelectorAll('input[type=file]')){
    const zone=input.parentElement
    zone.classList.add('app-dropzone')
    const caption=dashboardElement('span','','Kéo tệp vào đây hoặc bấm để chọn')
    zone.append(caption)
    input.addEventListener('change',()=>{caption.textContent=input.files[0]?.name||'Kéo tệp vào đây hoặc bấm để chọn'})
    zone.ondragover=event=>{event.preventDefault();zone.classList.add('drag-over')}
    zone.ondragleave=()=>zone.classList.remove('drag-over')
    zone.ondrop=event=>{
      event.preventDefault()
      zone.classList.remove('drag-over')
      if(!event.dataTransfer.files.length)return
      const file=event.dataTransfer.files[0]
      if(!input.accept.split(',').some(ext=>file.name.toLowerCase().endsWith(ext)))return toast('Chọn tệp đúng định dạng '+input.accept)
      const picked=new DataTransfer()
      picked.items.add(file)
      input.files=picked.files
      input.dispatchEvent(new Event('change'))
    }
  }
  if(!sync.status().access.root){
    $('#legacy').parentElement.hidden=true
    $('#legacyBackup').hidden=true
  }
  $('#legacyBackup').onclick=()=>{
    try{downloadBackup(legacyPlan(),'ban-cu')}catch(err){$('#error').textContent=err.message}
  }
}
function legacyPlan(){
  if(!sync.status().access?.root)throw Error("Chỉ chủ kế hoạch được chuyển bản lưu trình duyệt.")
  const key=$('#legacy').value
  if(!['qm-public-v1','qm-private-v1','qm-wedding-v1'].includes(key))throw Error('Chọn một khóa cũ.')
  const saved=localStorage.getItem(key)
  if(!saved)throw Error('Không có bản lưu này trên trang và trình duyệt hiện tại.')
  return validate(parseWeddingBackup(saved))
}
async function review(){
  const source=dataSnapshot
  const [g,t,b]=['guestsFile','tablesFile','backup'].map(k=>$('#'+k).files[0])
  const target=$('#error')
  try{
    const legacy=$('#legacy').value
    const base=$('#baseFile').files[0]
    if(Number(!!legacy)+Number(!!b)+Number(!!(g||t))!==1)throw Error('Chọn đúng một nguồn dữ liệu.')
    const read=async file=>file?new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()):null
    let snapshot=legacy?legacyPlan():b?validate(parseWeddingBackup(await read(b))):null
    if(base){
      if(!snapshot||!source.version)throw Error('Cần bản đã sửa và bản Cloud hiện có để gộp.')
      snapshot=mergeWeddingPlans(validate(parseWeddingBackup(await read(base))),snapshot,source.payload)
    }
    const result=snapshot?{...snapshot,errors:[],warnings:[]}:
      {...CSV.review(await read(g),await read(t),source.payload.guests,source.payload.tables),demo:g?false:source.payload.demo}
    if(!dialog.open||target!==$('#error')||dataSnapshot!==source||source.owner!==sync.status().owner||!fullPlan())return
    const {guests,tables,errors,warnings}=result
    const assigned=guests.filter(g=>g.table!==null).length
    const issues=(title,items)=>items.length?`<div class="issues"><b>${title} (${items.length})</b>${items.map(v=>'<p>'+esc(v)+'</p>').join('')}</div>`:''
    const counts=new Map()
    guests.forEach(g=>counts.set(g.table,(counts.get(g.table)||0)+1))
    modal('Xem trước dữ liệu',`<p>${guests.length} khách · ${assigned} đã xếp · ${guests.filter(g=>g.table===null).length} chưa xếp · ${tables.length} bàn</p>
    <p>Khách mời — ${g||snapshot?'thay mới':'giữ nguyên'} · Bàn tiệc — ${t||snapshot?'thay mới':'giữ nguyên'}. Số ghế và tình trạng tính theo khách đã xếp, kể cả khách từ chối còn giữ chỗ.</p>
    ${issues('Lỗi cần sửa',errors)}${issues('Chênh lệch với CSV bàn tiệc',warnings)}
    <h3>Khách mời</h3>${grid(guests,false,false,{guests,tables})}
    <h3>Bàn tiệc</h3>${grid(tables.map(t=>({...t,used:counts.get(t.id)||0})),true,false,{guests,tables})}
    <div class="buttons"><button data-act="data">Chọn lại</button><button class="primary" id="apply" ${errors.length?'disabled':''}>Thay dữ liệu</button></div>`,true)
    $('#apply').onclick=()=>{
      if(errors.length||!fullPlan()||source.owner!==sync.status().owner)return
      if(queue.latest(queuePlanKey('full'))?.id!==source.pending||
        (planSnapshot?.scope==='full'&&planSnapshot.version!==source.version)){
        $('#error').textContent='Kế hoạch đã thay đổi. Hãy mở lại Dữ liệu & Sao lưu rồi xem trước lần nữa.'
        return
      }
      if(!confirm('Ghi toàn bộ bản xem trước lên Cloud cho '+sync.status().email+' thay phiên bản '+source.version+'?'))return
      try{
        const candidate=validate(result)
        verifyTableLayout(candidate.tables)
        queue.enqueue(queuePlanKey('full'),candidate,{expected:source.version})
        dialog.close()
        if(page>=0&&planScope==='full'){
          state=candidate
          filters={};selected=undefined;tab=0
          render()
        }
        toast('Đã đưa bản kế hoạch vào hàng đợi lưu')
      }catch(error){$('#error').textContent=error.message}
    }
  }catch(err){target.textContent='Không thể nhập. '+err.message}
}
document.addEventListener('close',e=>{
  if(e.target===dialog&&!dialog.open)leaveForm()
},true)
let suppressDragClick=false
document.addEventListener('change',e=>{
  const el=e.target
  if(page!==1||!editable())return
  if(el.matches('[data-quick]')){
    const guest=state.guests[Number(el.dataset.i)]
    if(guest)setGuestFields([guest.id],{[el.dataset.quick]:el.value},Number(el.dataset.i))
  }else if(el.id==='guestSelectAll'){
    for(const guest of matched)el.checked?selectedGuests.add(guest.id):selectedGuests.delete(guest.id)
    refresh()
  }else if(el.matches('[data-guest-select]')){
    const guest=state.guests[Number(el.dataset.guestSelect)]
    if(guest)el.checked?selectedGuests.add(guest.id):selectedGuests.delete(guest.id)
    drawBulkBar()
  }
})
document.addEventListener('click',e=>{
  if(suppressDragClick&&e.detail)return
  const btn=e.target.closest('[data-act]')
  if(!btn||(!ready()&&!['close','cloud'].includes(btn.dataset.act)))return
  const i=+btn.dataset.i,g=state.guests?.[i]
  const action=btn.dataset.act
  if(['data','export','review'].includes(action)&&(!fullPlan()||!dataSnapshot||dataSnapshot.owner!==sync.status().owner))return
  if(['edit','add','delete','pick','assign','move','moveGroup','deleteTable'].includes(action)&&!editable())return
  switch(action){
    case 'home':goWorkspace('');break
    case 'page':openPage(routes[i]);break
    case 'table':dialog.close();openPage('seating',i);break
    case 'guest-filter':openPage('guests',undefined,btn.dataset.i);break
    case 'editTable':editTable(i);break
    case 'deleteTable':deleteTable(i,btn.hasAttribute('data-confirm'));break
    case 'quick-table':
      if(!g||!editable())break
      if(fullPlan())moveGuest(g)
      else if(sync.allowed('seating',true))openPage('seating').then(()=>{
        const guest=state.guests.find(row=>row.id===g.id)
        if(guest)moveGuest(guest)
      })
      break
    case 'clear':filters={};seatStatus='';filtersBar();refresh();break
    case 'showMap':closeSeatPanel();break
    case 'locate':if(page===2)revealGuest(g);break
    case 'tab':
      resultsFirst=i===2
      tab=i===1?1:0
      refresh()
      $('#seatingDetails .sheet-body').scrollTop=0
      $('#seatingDetails .tabs').children[i].focus({preventScroll:true})
      break
    case 'close':{
      const discard=btn.hasAttribute('data-discard')
      if(discard&&formDraft?.saved&&!confirm('Bỏ nội dung đang nhập và xóa nháp trên thiết bị?'))break
      leaveForm(discard)
      dialog.close()
      break
    }
    case 'cloud':cloudMenu();break
    case 'data':dataMenu();break
    case 'export':{
      downloadBackup(dataSnapshot.payload,'tiec-cuoi');break
    }
    case 'review':review();break
    case 'pick':pick();break
    case 'assign':
      try{
        const keepList=!dialog.open&&tab===1
        saveTransfer([g.id],selected,dialog.open?pickSeat:null,'Đã xếp '+g.name+' vào bàn '+tableLabel(selected))
        // Seating several people in a row should not leave the waiting list.
        if(keepList){tab=1;refresh()}
      }catch(err){if(dialog.open)$('#error').textContent=err.message;else toast(err.message)}
      break
    case 'move':if(g)moveGuest(g);break
    case 'moveGroup':moveGroup();break
    case 'edit':edit(i,!fullPlan()&&page===2);break
    case 'add':page===3?editTable():edit();break
    case 'delete':
      if(g&&confirm('Xóa khách '+g.name+' khỏi danh sách?'))deleteGuests([g.id])
  }
})

function hideSeatInfo(){
  const tip=$('#seatInfo')
  if(!tip)return
  tip.hidden=true
  $('.seat-preview-hint').hidden=false
}
function showSeatInfo(chair){
  const tip=$('#seatInfo')
  if(!tip||!chair||document.body.classList.contains('dragging'))return
  tip.textContent=chair.dataset.label
  tip.hidden=false
  $('.seat-preview-hint').hidden=true
}
document.addEventListener('pointerover',e=>{
  if(e.pointerType==='mouse'&&e.target.closest('.chair'))showSeatInfo(e.target.closest('.chair'))
})
document.addEventListener('pointerout',e=>{
  if(e.pointerType==='mouse'&&e.target.closest('.chair')&&!e.target.closest('.chair').contains(e.relatedTarget)){
    if(document.activeElement.matches('.chair'))showSeatInfo(document.activeElement)
    else hideSeatInfo()
  }
})
document.addEventListener('focusin',e=>{if(e.target.matches('.chair'))showSeatInfo(e.target)})
document.addEventListener('focusout',e=>{if(e.target.matches('.chair'))hideSeatInfo()})
document.addEventListener('click',e=>{
  const chair=e.target.closest('.chair')
  if(!chair||suppressDragClick&&e.detail)return
  const guest=ready()&&editable()&&page===2&&!guestSeating()&&occupant(chair.dataset.table,chair.dataset.seat)
  if(guest){hideSeatInfo();moveGuest(guest)}
  else if(!chair.classList.contains('taken')&&ready()&&editable()&&page===2&&!guestSeating()){
    selected=Number(chair.dataset.table)
    pick(Number(chair.dataset.seat))
  }
  else showSeatInfo(chair)
})
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return
  hideSeatInfo()
  if(!dialog.open&&$('.layout.sheet-open')&&matchMedia('(max-width:1040px)').matches)closeSeatPanel()
})
function occupant(table,seat){
  return state.guests.find(g=>g.table===+table&&g.seat===+seat)
}
// Pointer capture keeps touch and mouse movement active outside the guest list.
function placeGuest(g,table,seat){
  if(g.table===table&&g.seat===seat)return
  const other=occupant(table,seat)
  let message=g.name+' · Bàn '+tableLabel(table)+' · Ghế '+seat
  if(other){
    if(!g.table)return toast('Khách chưa có chỗ để đổi. Hãy chọn ghế trống.')
    message='Đã đổi chỗ '+g.name+' và '+other.name
  }
  try{saveTransfer([g.id],table,seat,message)}catch(err){toast(err.message)}
}
document.addEventListener('pointerdown',start=>{
  suppressDragClick=false
  if(!ready()||!editable()||page!==2||$('#room.editing-layout'))return
  hideSeatInfo()
  const chair=start.target.closest('.chair.taken')
  const row=chair||start.target.closest('.person[data-guest]')
  if(!row||start.button!==0||!start.isPrimary||start.target.closest('.action'))return
  if(!chair&&start.pointerType!=='mouse'&&!start.target.closest('.avatar'))return
  const guest=chair?occupant(chair.dataset.table,chair.dataset.seat):state.guests[+row.dataset.guest]
  if(!guest)return
  const ghost=document.createElement('div')
  ghost.id='dragGuest'
  let target,active=false,frame,y,x
  function hover(){
    target?.classList.remove('over')
    target=document.elementFromPoint(x,y)?.closest('.chair,.banquet')
    target?.classList.add('over')
    const other=target&&occupant(target.dataset.table,target.dataset.seat)
    ghost.textContent=other&&other!==guest&&guest.table
      ?guest.name+' ↔ '+other.name
      :guest.name+(target?' · '+(target.dataset.label||'Bàn '+tableLabel(target.dataset.id)):'')
    ghost.style.left=Math.max(4,Math.min(x-65,innerWidth-210))+'px'
    ghost.style.top=(y<65?y+24:y-55)+'px'
  }
  function scroll(){
    if(y<50||y>innerHeight-50){
      window.scrollBy(0,y<50?-10:10)
      hover()
    }
    frame=requestAnimationFrame(scroll)
  }
  function move(e){
    if(e.pointerId!==start.pointerId)return
    x=e.clientX;y=e.clientY
    if(!active){
      if(Math.hypot(x-start.clientX,y-start.clientY)<5)return
      active=true
      hideSeatInfo()
      row.setPointerCapture(e.pointerId)
      document.body.classList.add('dragging')
      document.body.append(ghost)
      scroll()
    }
    hover()
  }
  function end(e){
    if(e.pointerId!=null&&e.pointerId!==start.pointerId)return
    window.removeEventListener('pointermove',move)
    for(const type of ['pointerup','pointercancel','blur'])window.removeEventListener(type,end)
    window.removeEventListener('keydown',escape)
    if(!active)return
    suppressDragClick=true
    cancelAnimationFrame(frame)
    ghost.remove()
    document.body.classList.remove('dragging')
    target?.classList.remove('over')
    if(e.type==='pointerup')target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.chair,.banquet')
    if(e.type==='pointerup'&&target)placeGuest(guest,Number(target.dataset.table||target.dataset.id),Number(target.dataset.seat)||null)
  }
  function escape(e){if(e.key==='Escape')end(e)}
  window.addEventListener('pointermove',move)
  for(const type of ['pointerup','pointercancel','blur'])window.addEventListener(type,end)
  window.addEventListener('keydown',escape)
})

function cloudMenu(){
  const {configured,email,message}=sync.status()
  const version=planVersion, payload=planSnapshot?.payload
  const summary=p=>p.guests.length+' khách · '+p.guests.filter(g=>g.table).length+' đã xếp · '+p.tables.length+' bàn'
  let controls=''
  if(!configured)controls='<p>Chưa thiết lập kết nối Cloud. Hãy liên hệ quản trị viên để mở ứng dụng.</p>'
  else {
    const {access}=sync.status()
    const role=access?.active?dashboardRoles[access.role]:access?'Đã khóa':'Chưa tải quyền'
    const visible=access?.active?access.pages.map(key=>dashboardPages[key]?.title).filter(Boolean):[]
    controls=`<section class="accountDetails"><h3>Tài khoản</h3>
      ${email?'<strong>'+esc(email)+'</strong> · ':''}<strong>${esc(role)}</strong>
      <p>${esc(visible.join(' · ')||'Chưa có trang nào được mở')}</p>
      ${!email?'<p>Bạn có thể xem mà không cần đăng nhập. Dùng Google để nhận quyền chỉnh sửa hoặc quản trị đã được cấp.</p><button id="googleLogin" type="button"><b aria-hidden="true">G</b>Đăng nhập bằng Google</button>':'<button id="logout">Đăng xuất</button>'}
      </section>
      ${admin()?'<button id="manage">Quản trị quyền truy cập</button>':''}
      <button id="read">${email?'Làm mới quyền':access?'Tiếp tục xem':'Thử kết nối lại'}</button>
    ${fullPlan()?'<button id="accountData" type="button">Dữ liệu &amp; Sao lưu</button>':''}
    ${fullPlan()&&version!==undefined?`<p>${payload?'Cloud v'+version+' · '+summary(payload):'Chưa có kế hoạch. Nhập bản cũ hoặc bắt đầu với 25 bàn trống.'}</p>
    ${payload?'<button id="cloudBackup">Tải JSON cloud</button>':''}
`:''}`
  }
  if(queue.status().count&&email)controls+='<button id="queueBackup">Tải thay đổi đang chờ lưu</button>'
  if(queue.status().error&&email)controls+='<button id="queueDiscard" class="btn-danger">Bỏ hàng đợi và làm mới</button>'
  modal(admin()?'Cài đặt':'Tài khoản',`<div id="syncView"><p role="status">${esc(message)}</p>${controls}</div>`)
  if($('#accountData'))$('#accountData').onclick=openDataMenu
  if($('#googleLogin'))$('#googleLogin').onclick=async()=>{
    if(!await requestCloud('google',window.location))cloudMenu()
  }
  if($('#manage'))$('#manage').onclick=()=>adminView()
  if($('#read'))$('#read').onclick=()=>{
    if(!email&&sync.status().access)dialog.close()
    else launch(currentRoute)
  }
  if($('#logout'))$('#logout').onclick=async()=>{
    if(queue.status().count)return toast('Hãy xử lý các thay đổi đang chờ lưu trước khi đăng xuất.')
    if(!canLeaveInvitation())return
    const loggedOut=await requestCloud('logout')
    const warning=sync.status().message
    await launch()
    if(!loggedOut)toast(warning)
  }
  if($('#cloudBackup'))$('#cloudBackup').onclick=()=>downloadBackup(payload,'cloud-v'+version)
  if($('#queueBackup'))$('#queueBackup').onclick=()=>downloadBackup(queue.entries(),'thay-doi-cho-luu')
  if($('#queueDiscard'))$('#queueDiscard').onclick=()=>{
    if(!confirm('Bỏ các thay đổi đang chờ lưu? Hãy tải bản sao hàng đợi trước nếu cần đối chiếu.'))return
    if(!queue.discard())return
    planSnapshot=workbookSnapshot=undefined
    workbookCloudVersion=undefined
    dialog.close()
    goWorkspace(currentRoute,true)
  }
}

function downloadBackup(plan,prefix){
      const a=document.createElement('a')
      a.download=prefix+'-'+new Date().toISOString().slice(0,10)+'.json'
      a.href=URL.createObjectURL(new Blob([JSON.stringify(plan,null,2)],{type:'application/json'}))
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}


window.weddingUpdateBlocked = () => Boolean(
  queue.status().count || sync.status().pending ||
  (invitationEditing && InvitationEditor.blocksUpdate())
)
async function bootWedding(){
  try {
    initWorkspace()
    await startWedding()
    document.title=usesManagementMenu()?'Quân & My · Sắp xếp tiệc cưới':'Quân & My'
    $('#bootStatus').hidden=true
    $('#workspaceShell').inert=false
    document.dispatchEvent(new Event('wedding:boot-ready'))
  }catch(error){
    document.dispatchEvent(new Event('wedding:boot-failed'))
    console.error('Wedding workspace startup failed',error)
  }
}
bootWedding()
