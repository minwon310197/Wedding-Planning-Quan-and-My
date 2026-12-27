const assert = require('node:assert/strict')
const {createServer} = require('node:http')
const {execFileSync} = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const {chromium} = require(process.env.WEDDING_PLAYWRIGHT || 'playwright')

const root = __dirname
const prefix = '/Wedding-Planning-Quan-and-My/'
const cloud = 'https://sample.supabase.co'
const versions = {plan:4, book:12}
const model = vm.runInNewContext(fs.readFileSync(path.join(root,'model.js'),'utf8')+'\nModel')
let plan = {guests:model.demo().slice(0,94),tables:model.tables,demo:true}
plan.guests[0].notes = 'Ghi chú ban đầu\n\nDòng thứ hai'
const initialGuestCount = plan.guests.length
const initialAssignments=structuredClone(plan.guests.map(({id,table,seat})=>({id,table,seat})))
const cell = (v,extra={}) => ({v,n:'',h:'',header:false,total:false,...extra})
const row = (...values) => values.map(v=>cell(v))
const sheet = (title, rows) => ({title,rows,rowNumbers:rows.map((_,i)=>i+1)})
let sheets = [
  sheet('Bảng chi tiêu',[row('Chi phí'),...Array.from({length:28},(_,i)=>row('Nhà trai','Khoản chi '+(i+1),'100000','100000','0','100000'))]),
  sheet('Lịch trình bay 16.11.2026',[row('Lịch'),row('Chuyến bay','16/11/2026')]),
  sheet('Checklist cần chuẩn bị',[...Array.from({length:5},()=>row('Mốc')), ...Array.from({length:125},(_,i)=>
    row(String(i+1),'Chuẩn bị','Việc số '+(i+1),'Chưa xong','01/04/2027',''))]),
  sheet('Lịch cưới dự kiến 2027',[row('Lịch'),row('Nhà trai'),row('Nhà gái'),row('Mốc'),row('Lễ cưới','','21/04/2027','','08:00')]),
  ...Array.from({length:15},(_,i)=>sheet((i<2?'TO DO LIST':'Bảng tham khảo '+i)+' (tham khảo)',[row('Mục '+i)]))
]
sheets[1].rowNumbers.push(34,35,36)
sheets[1].rows.push(...['Đón khách','Về nhà','Chuẩn bị lễ'].map((title,index)=>
  row('16/11/2026','0'+(7+index)+':00 • '+title)))
sheets[3].rowNumbers.push(8,9)
sheets[3].rows.push(row('Tiệc gia đình','','20/04/2027','','10:00'),row('Tiệc bạn bè','','22/04/2027','','18:00'))
const uuid = n => '00000000-0000-4000-8000-'+String(n).padStart(12,'0')
let responseRows = [{id:uuid(100),guest_name:plan.guests[0].name,attending:true,guest_count:3,side:'groom',note:'',created_at:'2026-12-21T08:00:00Z'}]
let wishes=Array.from({length:6},(_,i)=>({id:uuid(i),sender_name:'Khách thử '+i,message:'Chúc mừng!',is_approved:false,created_at:'2026-12-21T08:00:00Z'}))
let enabled=true, offline=false, inFlight=0, highestConcurrency=0
let invitationVersion=0, invitationDraft=null, publishedInvitation=null
const writes=[]
const controlInventory=[]
const controlLog=process.env.WEDDING_REVIEW_CONTROL_LOG
const artifact = execFileSync(process.execPath,['package-pages.cjs','--release'],{
  cwd:root,encoding:'utf8',env:{...process.env,WEDDING_PUBLIC_URL:cloud,WEDDING_PUBLIC_KEY:'sb_publishable_fixture_only'}
}).trim().split(' at ').at(-1)
const artifactRoot = path.join(root,artifact)
const types={html:'text/html',js:'text/javascript',css:'text/css',webp:'image/webp',png:'image/png',jpg:'image/jpeg',woff2:'font/woff2',mp3:'audio/mpeg'}
const server=createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost')
  if(!url.pathname.startsWith(prefix)){res.writeHead(404).end();return}
  const file=path.resolve(artifactRoot,decodeURIComponent(url.pathname.slice(prefix.length))||'index.html')
  if(!file.startsWith(artifactRoot+path.sep)||!fs.existsSync(file)){res.writeHead(404).end();return}
  res.writeHead(200,{'content-type': types[path.extname(file).slice(1)]||'application/octet-stream'})
  fs.createReadStream(file).pipe(res)
})
async function mockApi(route,{viewer=false}={}) {
  const req=route.request()
  const url=new URL(req.url())
  const action=url.pathname.split('/').at(-1)
  const method=req.method()
  const body=req.postDataJSON()
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}
  const send=(json,status=200)=>route.fulfill({status,headers,json})
  const edit=async fn=>{
    inFlight++
    highestConcurrency=Math.max(highestConcurrency,inFlight)
    writes.push({action,body})
    await new Promise(resolve=>setTimeout(resolve,180))
    inFlight--
    if(offline)return send({error:'offline'},503)
    return fn()
  }
  if(method==='OPTIONS')return route.fulfill({status:204,headers})
  if(action==='user')return send({id:'owner-fixture',email:'owner@example.invalid'})
  if(action==='wedding_access')return send(viewer?
    {role:'viewer',active:true,configured:true,pages:['overview','seating'],capabilities:['overview','seating']}:
    {role:'admin',active:true,configured:true,root:true,pages:['overview','guests','seating','tables'],
      capabilities:['overview','guests','seating','tables','full','details','admin','workbook','invitation-editor','invitation-responses'],additional_tables:true})
  if(action==='wedding_read'){
    if(viewer){
      if(body.page_key==='overview')return send({version:versions.plan,payload:{total:94,assigned:94,capacity:250}})
      assert.equal(body.page_key,'seating')
      return send({version:versions.plan,payload:{
        tables:plan.tables.map(({id,capacity,side})=>({id,capacity,side})),
        guests:plan.guests.map(({table,seat,side,rsvp},index)=>({
          id:'viewer-'+index,name:'Khách '+index,table,seat,side:index===1?'Nhà gái':side,rsvp,group:'Khác',party:'',needs:''
        }))
      }})
    }
    return send({version:versions.plan,payload:plan})
  }
  if(action==='wedding_write')return edit(()=>{
    if(body.expected_version!==versions.plan)return send(0)
    plan=body.new_payload
    return send(++versions.plan)
  })
  if(action==='wedding_workbook_editable')return send({version:versions.book,sheets})
  if(action==='wedding_workbook_save')return edit(()=>{
    if(body.expected_version!==versions.book)return send(null)
    sheets=body.new_sheets
    return send(++versions.book)
  })
  if(action==='wedding_admin')return send({users:[],permissions:{viewer:['overview'],maintainer:[]},
    permission_keys:['overview','guests','seating','tables','workbook','admin']})
  if(action==='wedding_set_pages'||action==='wedding_set_member')return edit(()=>send(null))
  if(action==='wedding_invitation_read')return send({version:invitationVersion,payload:publishedInvitation,enabled})
  if(action==='wedding_invitation_draft')return send({version:invitationVersion,payload:invitationDraft,enabled})
  if(action==='wedding_invitation_save')return edit(()=>{
    if(body.expected_version!==invitationVersion)return send({code:'40001'},409)
    invitationDraft=body.payload
    return send({version:++invitationVersion,payload:invitationDraft,enabled})
  })
  if(action==='wedding_invitation_publish')return edit(()=>{
    if(body.expected_version!==invitationVersion)return send({code:'40001'},409)
    publishedInvitation=structuredClone(invitationDraft)
    return send({version:++invitationVersion,payload:publishedInvitation,enabled})
  })
  if(action==='wedding_invitation_set_enabled')return edit(()=>{enabled=body.enabled;return send(enabled)})
  if(action==='wedding_invitation_link_rsvp')return edit(()=>{
    const response=responseRows.find(item=>item.id===body.response_id)
    if(!response)return send({},404)
    if(response.linked_guest_id)return send(response)
    if(body.expected_version!==versions.plan)return send({code:'40001'},400)
    const guest=body.target_guest_id?plan.guests.find(item=>item.id===body.target_guest_id):{
      id:'K'+(plan.guests.length+1),name:body.new_guest_name,side:body.new_guest_side,
      group:'',age:null,party:'',invite:'Đã mời',table:null,seat:null,needs:'',notes:response.note
    }
    guest.rsvp=response.attending?'Tham dự':'Từ chối'
    guest.notes=[guest.notes,'RSVP thiệp · Đi cùng: '+Math.max(0,response.guest_count-1)].filter(Boolean).join('\n')
    if(!body.target_guest_id)plan.guests.push(guest)
    versions.plan++
    response.linked_guest_id=guest.id
    response.linked_guest_name=guest.name
    return send(response)
  })
  if(action==='wedding_rsvps'){
    if(method==='DELETE')return edit(()=>{
      responseRows=responseRows.filter(item=>'eq.'+item.id!==url.searchParams.get('id'))
      return route.fulfill({status:204,headers})
    })
    return send(responseRows)
  }
  if(action==='wedding_wishes'){
    const id=url.searchParams.get('id')?.slice(3)
    if(method==='DELETE')return edit(()=>{
      wishes=wishes.filter(w=>w.id!==id)
      return route.fulfill({status:204,headers})
    })
    if(method==='PATCH')return edit(()=>{
      wishes=wishes.map(w=>w.id===id?{...w,is_approved:body.is_approved}:w)
      return send(wishes.filter(w=>w.id===id))
    })
    return send(url.searchParams.has('is_approved')?wishes.filter(w=>w.is_approved):wishes)
  }
  throw Error('Unexpected fixture request: '+action)
}
async function captureControls(page, screen, context) {
  if(!controlLog)return
  const controls=await page.evaluate(()=>{
    const counts=new Map()
    for(const node of document.querySelectorAll('button,a[href],select,input,textarea,summary')){
      if(!node.getClientRects().length||node.closest('[hidden]')||getComputedStyle(node).visibility==='hidden')continue
      const label=(node.getAttribute('aria-label')||node.labels?.[0]?.textContent||node.textContent||node.placeholder||node.title||node.name||node.id||'').trim().replace(/\s+/g,' ')
      const key=JSON.stringify({element:node.tagName.toLowerCase(),label,action:node.dataset.act||node.getAttribute('href')||undefined,
        disabled:node.disabled||node.getAttribute('aria-disabled')==='true',pressed:node.getAttribute('aria-pressed')??undefined})
      counts.set(key,(counts.get(key)||0)+1)
    }
    return [...counts].map(([key,count])=>({...JSON.parse(key),count}))
  })
  controlInventory.push({screen,context,viewport:page.viewportSize(),controls})
}
async function verifyLayout(page,label) {
  await page.locator('#content').waitFor()
  await page.waitForFunction(()=>!document.querySelector('#content > .app-skeleton'))
  const issues=await page.evaluate(()=>{
    const broken=[...document.images].filter(img=>img.complete&&img.getAttribute('src')&&!img.naturalWidth).map(img=>img.getAttribute('src'))
    return {overflow:document.documentElement.scrollWidth-innerWidth,broken,squares:document.body.innerText.includes('□□')}
  })
  if(issues.overflow){
    console.error(await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(n=>{
      const rect=n.getBoundingClientRect()
      return rect.width&&rect.right>innerWidth+1&&!n.closest('.room-scroll,.ww-scroll,.wr-table-wrap,.desktop-records')
    }).slice(0,12).map(n=>[n.tagName,n.className,Math.round(n.getBoundingClientRect().right)])))
    await page.screenshot({path:path.join(root,'.local-checks','workspace-overflow.png')})
  }
  assert.deepEqual(issues,{overflow:0,broken:[],squares:false},label)
}
async function hitClick(page,button,label){
  await button.waitFor()
  await button.scrollIntoViewIfNeeded()
  const point=await button.evaluate(el=>{
    const rect=el.getBoundingClientRect()
    const x=rect.x+rect.width/2, y=rect.y+rect.height/2
    const hit=document.elementFromPoint(x,y)
    return {x,y,matches:hit?.closest('button')===el,hit:hit?.tagName+'#'+hit?.id}
  })
  assert(point.matches,label+' blocked by '+point.hit)
  await page.mouse.click(point.x,point.y)
}

// Every seat stays inside its own table, and no two seats overlap.
async function verifySeatFrames(page,label){
  const problems=await page.locator('#room .banquet').evaluateAll(cards=>cards.flatMap(card=>{
    const frame=card.getBoundingClientRect()
    const seats=[...card.querySelectorAll('.chair')].map(chair=>chair.getBoundingClientRect())
    const outside=seats.filter(seat=>seat.left<frame.left||seat.right>frame.right||seat.top<frame.top||seat.bottom>frame.bottom).length
    const touching=seats.filter((seat,i)=>{
      const next=seats[(i+1)%seats.length]
      return Math.hypot(seat.x-next.x,seat.y-next.y)<seat.width
    }).length
    return outside||touching?[card.dataset.id+': '+outside+' outside, '+touching+' overlapping']:[]
  }))
  assert.deepEqual(problems,[],label)
}
// Lists open in smart groups. Dragging needs the saved order instead.
async function chooseOrder(page,value){
  await page.locator('.view-arrange select').selectOption(value)
}
async function verifyRouteControls(page, route) {
  if(route==='seating'){
    await page.locator('#room.fit-view').waitFor()
    await hitClick(page,page.locator('#listView'),'Danh sách')
    await page.locator('#room:not(.fit-view)').waitFor()
    await hitClick(page,page.locator('#hallView'),'Sơ đồ')
    await page.locator('#room.fit-view').waitFor()
    await verifySeatFrames(page,route)
  }
  if(route==='invitation'){
    await hitClick(page,page.getByRole('button',{name:'Mobile 390px'}),'Mobile 390px')
    await page.locator('iframe.phone-preview').waitFor()
    const links=page.getByRole('button',{name:'Sao chép link/lời nhắn'})
    await hitClick(page,links,'Sao chép link/lời nhắn')
    await page.locator('.app-invite-list').waitFor()
    await captureControls(page,'Thiệp — sao chép lời mời','admin')
    assert.equal(await links.getAttribute('aria-pressed'),'true')
  }
  if(route==='rsvp'){
    await page.locator('.wr-rsvp-host').waitFor()
    const kpis=await page.locator('.wr-stat-value').evaluateAll(values=>
      values.map(value=>({top:value.offsetTop,y:value.getBoundingClientRect().top,card:value.parentElement.getBoundingClientRect().top})))
    assert(kpis.every(kpi=>kpis.filter(other=>other.card===kpi.card).every(other=>Math.abs(kpi.y-other.y)<1)))
    const wishTab=page.getByRole('tab',{name:/Duyệt lời chúc/})
    await hitClick(page,wishTab,'Duyệt lời chúc')
    assert.equal(await wishTab.getAttribute('aria-selected'),'true')
    await page.locator('.wr-wish-list').waitFor()
    await captureControls(page,'Duyệt lời chúc','admin')
  }
}
async function saved(page){
  await page.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Đã lưu')
}
async function verifyGreeting(wedding, expected, openFromPreview){
  const envelope=wedding.locator('#envelopeScreen')
  const main=wedding.locator('#main')
  await envelope.waitFor()
  assert(await main.isHidden(),'The letter should be sealed on arrival')
  if(openFromPreview)await openFromPreview.click()
  else await wedding.locator('#openInvitation').click()
  await envelope.waitFor({state:'hidden'})
  await main.waitFor()
  // The greeting can be part of the cover or a standalone letter.
  const greeting=wedding.locator('#loi-moi [data-bind=greeting]')
  await greeting.filter({hasText:expected}).waitFor({state:'visible'})
  await greeting.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}))
  await greeting.evaluate(async node=>{
    if(node.closest('.hero-invite'))return
    const panels=[...node.closest('.letter').querySelectorAll('.letter-ink')]
    const open=()=>panels.every(panel=>getComputedStyle(panel).opacity==='1')
    for(let frame=0;frame<120&&!open();frame++)await new Promise(requestAnimationFrame)
    if(!open())throw Error('The letter stayed folded')
  })
  assert.equal(await greeting.innerText(),expected)
}
async function scrollPosition(page, selector) {
  return page.evaluate(selector=>{
    const box=selector&&document.querySelector(selector)
    return {x:scrollX,y:scrollY,left:box?.scrollLeft??0,top:box?.scrollTop??0}
  },selector)
}
async function drag(page,source,target){
  const from=await source.boundingBox(), to=await target.boundingBox()
  assert(from&&to,'Both drag endpoints must be rendered')
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2)
  await page.mouse.down()
  await page.mouse.move(to.x+to.width*.75,to.y+to.height*.75,{steps:9})
  await page.mouse.up()
}
const displayNumber = index => String(index+1).padStart(2,'0')
async function verifyTableNumbers(list){
  assert.deepEqual(await list.locator('tbody [data-act="editTable"]').evaluateAll(buttons=>buttons.map(b=>[+b.dataset.i,b.textContent])),
    plan.tables.map(({id},index)=>[id,displayNumber(index)]))
}
async function verifyMapNumbers(page){
  const cards=await page.locator('#room .banquet').evaluateAll(nodes=>nodes.map(card=>
    [+card.dataset.id,card.querySelector('.seat strong').textContent]))
  assert.deepEqual(new Map(cards),new Map(plan.tables.map(({id},i)=>[id,displayNumber(i)])))
}
async function main(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port+prefix
  const browser=await chromium.launch({
    headless:true,channel:process.env.WEDDING_BROWSER_CHANNEL,executablePath:process.env.WEDDING_BROWSER_EXECUTABLE
  })
  const fixtureContext=async options=>{
    const context=await browser.newContext(options)
    await context.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort('blockedbyclient'))
    return context
  }
  const report={}
  try{
    const context=await fixtureContext({viewport:{width:1440,height:900},permissions:['clipboard-read','clipboard-write']})
    const errors=[]
    context.on('page',page=>{
      page.on('pageerror',error=>{errors.push(error.message);console.error('Browser:',error.stack)})
      page.on('console',msg=>{if(msg.type()==='error'&&!/503|ERR_BLOCKED_BY_CLIENT/.test(msg.text()))errors.push(msg.text())})
    })
    await context.addInitScript(({cloud})=>{try{sessionStorage.setItem('wedding-auth:'+cloud,'fixture')}catch{}},{cloud})
    await context.route(cloud+'/**',route=>mockApi(route))
    const page=await context.newPage()
    page.setDefaultTimeout(10000)
    await page.goto(base+'index.html')
    await page.locator('.wd-hero').waitFor()
    await page.locator('.app-banner-details').waitFor()
    await page.screenshot({path:path.join(root,'.local-checks','workspace-home.png')})
    await page.locator('#cloudStatus').click()
    await page.locator('#editorDialog[open]').waitFor()
    await captureControls(page,'Hộp thoại Tài khoản','admin')
    await page.keyboard.press('Escape')
    await page.evaluate(()=>window.shellSentinel=document.querySelector('#workspaceNav'))
    const routes=['overview','guests','seating','tables','planner','costs','budget','invitation','rsvp','admin']
    for(const route of routes){
      console.log('Desktop',route)
      await page.locator('#workspaceNav a[href="#/'+route+'"]').click()
      await page.waitForURL(url=>url.hash==='#/'+route)
      await verifyRouteControls(page,route)
      await verifyLayout(page,'desktop '+route)
      await captureControls(page,route,'admin')
      assert(await page.evaluate(()=>window.shellSentinel===document.querySelector('#workspaceNav')))
    }
    await page.evaluate(()=>window.adminSentinel=document.querySelector('#content').firstElementChild)
    const beforeData=page.url()
    await page.locator('#data').click()
    await page.locator('#editorDialog[open] #guestsFile').waitFor()
    await captureControls(page,'Hộp thoại Dữ liệu & Sao lưu','admin')
    assert.equal(page.url(),beforeData)
    assert(await page.evaluate(()=>window.adminSentinel===document.querySelector('#content').firstElementChild))
    const exportReady=page.waitForEvent('download')
    await page.getByRole('button',{name:'Tải bản sao JSON'}).click()
    const backup=await exportReady
    const stream=await backup.createReadStream()
    const chunks=[]
    for await(const chunk of stream)chunks.push(chunk)
    const backupContent=Buffer.concat(chunks)
    assert.equal(JSON.parse(backupContent).guests.length,initialGuestCount)
    await page.locator('#guestsFile').setInputFiles(path.join(root,'samples','khach-moi.csv'))
    await page.getByRole('button',{name:'Xem trước',exact:true}).click()
    await page.getByRole('dialog',{name:'Xem trước dữ liệu'}).waitFor()
    await captureControls(page,'Xem trước dữ liệu nhập','admin')
    assert.equal(page.url(),beforeData)
    await page.keyboard.press('Escape')
    assert(await page.evaluate(()=>window.adminSentinel===document.querySelector('#content').firstElementChild))
    const backupVersion=versions.plan
    const backupJSON=JSON.parse(backupContent)
    const editedCopy=structuredClone(backupJSON)
    editedCopy.guests[0].notes='Ghi chú trên bản sao thử'
    async function restoreBackup(content,accept){
      await page.locator('#data').click()
      await page.locator('#editorDialog #backup').setInputFiles({name:'tiec-cuoi-thu.json',mimeType:'application/json',buffer:content})
      await page.getByRole('button',{name:'Xem trước',exact:true}).click()
      await page.getByRole('dialog',{name:'Xem trước dữ liệu'}).waitFor()
      page.once('dialog',prompt=>accept?prompt.accept():prompt.dismiss())
      await page.getByRole('button',{name:'Thay dữ liệu',exact:true}).click()
      if(accept)await saved(page)
      else await page.keyboard.press('Escape')
    }
    await restoreBackup(Buffer.from(JSON.stringify(editedCopy)),false)
    assert.equal(versions.plan,backupVersion)
    await restoreBackup(Buffer.from(JSON.stringify(editedCopy)),true)
    assert.equal(plan.guests[0].notes,editedCopy.guests[0].notes)
    await restoreBackup(backupContent,true)
    assert.deepEqual(plan,backupJSON)
    assert.equal(versions.plan,backupVersion+2)
    report.backup='exported, preview, dismissed, modified fixture, restored exact JSON'
    await page.goBack()
    await page.waitForURL(url=>url.hash==='#/rsvp')
    await page.locator('.wr-rsvp-host').waitFor()
    await page.reload()
    await page.locator('.wr-rsvp-host').waitFor()
    await page.goto(base+'index.html#/guests')
    await page.locator('.desktop-records tr').nth(8).waitFor()
    const rows=await page.locator('.desktop-records tbody tr').evaluateAll(nodes=>nodes.filter(n=>n.getBoundingClientRect().bottom<innerHeight).length)
    assert(rows>=7,'desktop visible guest rows '+rows)
    const before=writes.length
    const timing=await page.evaluate(()=>{
      const start=performance.now()
      for(let i=0;i<10;i++){
        const select=document.querySelector('.desktop-records [data-quick=invite][data-i="'+i+'"]')
        select.value='Đã xem'
        select.dispatchEvent(new Event('change',{bubbles:true}))
      }
      return {ms:performance.now()-start,text:document.querySelector('#saveStatus').textContent,updated:
        [...document.querySelectorAll('.desktop-records [data-quick=invite]')].slice(0,10).every(select=>select.value==='Đã xem')}
    })
    assert(timing.ms<1000&&timing.updated,timing)
    assert.match(timing.text,/Đang lưu \(1\)/)
    assert.equal(writes.length,before)
    await saved(page)
    assert.equal(plan.guests[0].invite,'Đã xem')
    assert.equal(writes.length,before+1)
    const rowsBefore=plan.guests.length
    await page.locator('.desktop-records .guest-select').first().check()
    await page.locator('#guestBulk .btn-danger').click()
    assert.equal(await page.locator('.desktop-records tbody tr').count(),rowsBefore-1)
    await page.locator('.app-undo button').click()
    assert.equal(await page.locator('.desktop-records tbody tr').count(),rowsBefore)
    assert.equal(plan.guests.length,initialGuestCount)
    await page.locator('#workspaceNav a[href="#/seating"]').click()
    await page.locator('#room .banquet').first().waitFor()
    await verifyMapNumbers(page)
    const hall=await page.locator('#room').evaluate(node=>{
      const tables=[...node.querySelectorAll('.banquet')]
      return {count:tables.length,bottom:Math.max(...tables.map(table=>table.getBoundingClientRect().bottom)),toolbar:node.getBoundingClientRect().top}
    })
    await page.screenshot({path:path.join(root,'.local-checks','workspace-seating.png')})
    assert.equal(hall.count,25);assert(hall.toolbar<=900*.25,JSON.stringify(hall))
    // A guest search spans the hall. Choosing a table returns to its actual occupants.
    await page.fill('#filters input',plan.guests[0].id)
    assert.equal(await page.locator('#seatingDetails .person').count(),1)
    await page.click('#seatingDetails [data-act=locate]')
    assert.equal(Number(await page.locator('#room .chosen').getAttribute('data-id')),plan.guests[0].table)
    assert.equal(Number(await page.locator('#seatingDetails .chair.located').getAttribute('data-seat')),plan.guests[0].seat)
    await page.click('#seatingDetails .tabs [data-i="2"]')
    const destination=plan.tables[3]
    await page.selectOption('#findTable',String(destination.id))
    assert.equal(await page.locator('#seatingDetails .person').count(),plan.guests.filter(g=>g.table===destination.id).length)
    await page.click('#printRoom')
    const print=page.locator('#printPreview #seatingPrint')
    assert.equal(await print.locator('.seating-print-table').count(),plan.tables.length)
    assert(!(await print.textContent()).includes(plan.guests[0].name))
    assert(!(await print.textContent()).includes(plan.tables[0].note))
    await page.check('#printIndex')
    const directory=await print.locator('.seating-print-index-row').evaluateAll(rows=>rows.map(row=>[...row.cells].map(cell=>cell.textContent)))
    const seated=plan.guests.filter(g=>g.table)
    assert.equal(directory.length,seated.length)
    const givenNames=directory.map(([name])=>name.split(/\s+/).at(-1))
    assert.deepEqual(givenNames,[...givenNames].sort(new Intl.Collator('vi').compare))
    for(const guest of seated){
      const number=displayNumber(plan.tables.findIndex(table=>table.id===guest.table))
      assert(directory.some(([name,,table,seat])=>name===guest.name&&table===number&&Number(seat)===guest.seat))
    }
    assert.equal(await print.locator('.seating-print-roster-seat').count(),0)
    await page.uncheck('#printIndex')
    await page.check('#printNames')
    assert.equal(await print.locator('.seating-print-roster-seat').count(),plan.guests.filter(g=>g.table).length)
    assert((await print.textContent()).includes(plan.guests[0].name))
    assert(!(await print.textContent()).includes(plan.guests[0].notes))
    await page.emulateMedia({media:'print'})
    await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')))
    assert(await page.locator('body > #seatingPrint').isVisible())
    assert(await page.locator('#workspaceMain').isHidden())
    await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')))
    await page.emulateMedia({media:'screen'})
    await page.keyboard.press('Escape')
    await page.locator('#seatingPrint').waitFor({state:'detached'})
    await page.click('#clear')
    await page.click('#reviewSeats')
    const held=plan.guests.filter(g=>g.table&&g.rsvp==='Từ chối')
    assert.equal(await page.locator('#seatReview [data-view]').count(),held.length)
    await page.locator('#seatReview [data-change]').first().click()
    assert.equal(await page.inputValue('#moveSeat select[name=destination]'),'')
    await page.keyboard.press('Escape')
    assert.deepEqual(plan.guests.map(({id,table,seat})=>({id,table,seat})),initialAssignments)
    report.desktopVisibleGuestRows=rows
    await page.locator('#workspaceNav a[href="#/tables"]').click()
    const tableList=page.locator('.desktop-records')
    await tableList.locator('tbody tr').nth(24).waitFor()
    await tableList.evaluate(box=>{box.scrollTop=175})
    const tablePosition=await scrollPosition(page,'.desktop-records')
    assert(tablePosition.top>100)
    await drag(page,tableList.locator('tr[data-reorder-number="12"] .wt-drag'),tableList.locator('tr[data-reorder-number="15"]'))
    await saved(page)
    assert(plan.tables.findIndex(table=>table.id===12)>plan.tables.findIndex(table=>table.id===15))
    await verifyTableNumbers(tableList)
    assert.deepEqual(await scrollPosition(page,'.desktop-records'),tablePosition)
    await page.locator('#add').click()
    await page.locator('#editTable .preset-select:has(+ [name=note])').selectOption({label:'＋ Nhập mục khác…'})
    await page.locator('#editTable [name=note]').fill('Bàn bổ sung thử nghiệm')
    await page.getByRole('button',{name:'Thêm bàn',exact:true}).last().click()
    await saved(page)
    assert.equal(plan.tables.length,26)
    assert.equal(plan.tables.at(-1).id,26)
    assert.deepEqual(plan.guests.map(({id,table,seat})=>({id,table,seat})),initialAssignments)
    const extra=tableList.locator('button[data-act="editTable"][data-i="26"]')
    await tableList.locator('[data-reorder-number="26"]').getByRole('button',{name:'Chuyển bàn 26 lên'}).click()
    await saved(page)
    assert.equal(await extra.textContent(),'25')
    await extra.click()
    const removeExtra=page.locator('#editorDialog [data-act="deleteTable"]')
    page.once('dialog',prompt=>prompt.dismiss())
    await removeExtra.click()
    assert.equal(await tableList.locator('tbody tr').count(),26)
    page.once('dialog',prompt=>prompt.accept())
    await removeExtra.click()
    assert.equal(await tableList.locator('tbody tr').count(),25)
    await page.locator('.app-undo button').click()
    assert.equal(await tableList.locator('tbody tr').count(),26)
    await extra.click()
    page.once('dialog',prompt=>prompt.accept())
    await removeExtra.click()
    await saved(page)
    assert.equal(plan.tables.length,25)
    await verifyTableNumbers(tableList)
    assert.deepEqual(plan.guests.map(({id,table,seat})=>({id,table,seat})),initialAssignments)
    await page.locator('#workspaceNav a[href="#/seating"]').click()
    const togglePanel=page.locator('#togglePanel')
    const roomWidth=await page.locator('#room').evaluate(node=>node.clientWidth)
    await togglePanel.click()
    assert.equal(await page.locator('#seatingDetails').isVisible(),false)
    assert((await page.locator('#room').evaluate(node=>node.clientWidth))>roomWidth)
    await togglePanel.click()
    const originalOrder=plan.tables.map(table=>table.id)
    const lastTable=plan.tables.at(-1).id
    const roomTable=page.locator(`#room .board .banquet[data-id="${lastTable}"]`)
    const x=()=>roomTable.evaluate(node=>Number(node.style.getPropertyValue('--px')))
    const baseX=await x()
    await page.locator('#editLayout').click()
    const chosen=Number(await page.locator('#room .chosen').getAttribute('data-id'))
    const other=plan.tables.find(t=>t.id!==chosen).id
    const slot=id=>page.locator('#room [data-id="'+id+'"]').evaluate(el=>['--px','--py'].map(key=>el.style.getPropertyValue(key)))
    const original=await slot(chosen), target=await slot(other)
    await page.selectOption('#swapTable',String(other))
    assert.deepEqual(await slot(chosen),target)
    assert.deepEqual(await slot(other),original)
    await page.click('#undoLayout')
    assert.deepEqual(await slot(chosen),original)
    await roomTable.locator('.seat').press('ArrowRight')
    assert((await x())>baseX)
    await page.locator('#undoLayout').click()
    assert.equal(await x(),baseX)
    await roomTable.locator('.seat').press('ArrowRight')
    await page.locator('#cancelLayout').click()
    assert.equal(await x(),baseX)
    await page.locator('#editLayout').click()
    for(let i=0;i<10;i++)await roomTable.locator('.seat').press('ArrowRight')
    const finalX=await x()
    assert(finalX>=10)
    await page.locator('#saveLayout').click()
    await saved(page)
    assert.equal(plan.tables.find(table=>table.id===lastTable).position.x,finalX)
    assert.deepEqual(plan.tables.map(table=>table.id),originalOrder)
    assert.deepEqual(plan.guests.map(({id,table,seat})=>({id,table,seat})),initialAssignments)
    await page.reload()
    await roomTable.waitFor()
    assert.equal(await x(),finalX)
    await verifyMapNumbers(page)

    const [firstTable, secondTable] = plan.tables
    const mapSeat = id => page.locator(`#room .banquet[data-id="${id}"] .seat`)
    await page.locator('#editLayout').click()
    await drag(page,mapSeat(firstTable.id),mapSeat(secondTable.id))
    await page.locator('#saveLayout').click()
    await saved(page)
    assert.deepEqual(plan.tables.slice(0,2).map(table=>table.id),[secondTable.id,firstTable.id])
    assert.deepEqual(plan.tables[0].position,firstTable.position)
    assert.deepEqual(plan.tables[1].position,secondTable.position)
    assert.deepEqual(plan.guests.map(({id,table,seat})=>({id,table,seat})),initialAssignments)
    await page.reload()
    await mapSeat(secondTable.id).waitFor()
    await verifyMapNumbers(page)
    await page.locator('#workspaceNav a[href="#/tables"]').click()
    await tableList.locator('tbody tr').nth(24).waitFor()
    await verifyTableNumbers(tableList)
    await tableList.locator(`[data-reorder-number="${firstTable.id}"]`).getByRole('button',{name:'Chuyển bàn 02 lên'}).click()
    await saved(page)
    assert.deepEqual(plan.tables.slice(0,2).map(table=>table.id),[firstTable.id,secondTable.id])
    assert.deepEqual(plan.tables[0].position,firstTable.position)
    assert.deepEqual(plan.guests.map(({id,table,seat})=>({id,table,seat})),initialAssignments)
    await verifyTableNumbers(tableList)

    await page.locator('#workspaceNav a[href="#/planner"]').click()
    await page.locator('.wt-task input[type=checkbox], .wt-card input[type=checkbox], .ww-grid input[type=checkbox]').first().waitFor()
    await page.evaluate(()=>{
      for(let i=0;i<6;i++)document.querySelector('.ww-grid .wt-check input:not(:checked)').click()
    })
    await saved(page)
    assert.equal(sheets[2].rows.filter(row=>row[5]?.v==='Hoàn thành').length,6)
    await chooseOrder(page,'manual')
    await page.getByRole('button',{name:'Sau →'}).click()
    const taskSource=page.locator('.wt-task').nth(7)
    const taskTarget=page.locator('.wt-task').nth(9)
    await taskSource.scrollIntoViewIfNeeded()
    const taskPosition=await scrollPosition(page)
    const taskSourceId=Number(await taskSource.getAttribute('data-number'))
    const taskTargetId=Number(await taskTarget.getAttribute('data-number'))
    await drag(page,taskSource.locator('.wt-drag'),taskTarget)
    await saved(page)
    assert(sheets[2].rowNumbers.indexOf(taskSourceId)>sheets[2].rowNumbers.indexOf(taskTargetId))
    const taskNumber=sheets[2].rowNumbers.indexOf(taskSourceId)-4
    assert.equal(sheets[2].rows[taskNumber+4][0].v,String(taskNumber))
    assert.equal(await page.locator(`.wt-task[data-number="${taskSourceId}"] .wt-number span`).textContent(),String(taskNumber))
    assert.deepEqual(await scrollPosition(page),taskPosition)
    assert.match(await page.locator('.ww-count').textContent(),/^101/)

    await page.getByRole('button',{name:'Chuyến bay',exact:true}).click()
    await page.getByRole('button',{name:'Chuyển Về nhà lên'}).click()
    await saved(page)
    assert.deepEqual(await page.locator('.wt-travel-event').evaluateAll(items=>items.map(item=>[
      item.querySelector('.wt-number span').textContent,item.querySelector('h5').textContent
    ])),[['1','Về nhà'],['2','Đón khách'],['3','Chuẩn bị lễ']])
    await page.getByRole('button',{name:'+ Thêm mốc',exact:true}).click()
    const eventEditor=page.locator('.ww-editor[open]')
    await eventEditor.getByLabel('Chọn ngày di chuyển').fill('2026-11-16')
    await eventEditor.getByLabel('Giờ • Hoạt động',{exact:true}).fill('Ra sân bay')
    const eventStart=eventEditor.getByRole('group',{name:'Giờ bắt đầu'})
    await eventStart.getByRole('combobox',{name:'Giờ',exact:true}).selectOption('07')
    await eventStart.getByRole('combobox',{name:'Phút',exact:true}).selectOption('30')
    await eventEditor.getByRole('group',{name:'Giờ kết thúc'}).getByRole('combobox',{name:'Giờ',exact:true}).selectOption('08')
    await eventEditor.getByRole('button',{name:'Lưu',exact:true}).click()
    await saved(page)
    assert(sheets[1].rows.some(row=>row[0]?.v==='16/11/2026'&&row[1]?.v==='07:30–08:00 • Ra sân bay'))

    await page.getByRole('button',{name:'Lịch cưới',exact:true}).click()
    await page.getByRole('button',{name:'Chuyển Tiệc bạn bè lên'}).click()
    await saved(page)
    assert.deepEqual(await page.locator('.wt-ceremony').evaluateAll(items=>items.map(item=>[
      item.querySelector('.wt-number span').textContent,item.querySelector('h3').textContent
    ])),[['1','Tiệc gia đình'],['2','Tiệc bạn bè'],['3','Lễ cưới']])
    await page.getByRole('button',{name:'Chi phí',exact:true}).click()
    await chooseOrder(page,'manual')
    const costInput=page.locator('.app-inline-cost').first()
    await costInput.fill('240000')
    await costInput.press('Enter')
    await saved(page)
    assert(sheets[0].rows.some(row=>row[2]?.v==='240.000 đ'))
    const costSource=page.locator('.wp-entry').nth(4)
    const costTarget=page.locator('.wp-entry').nth(6)
    // Keep both rows away from the screen edges, where dragging scrolls the page.
    await page.evaluate(()=>scrollTo(0,300))
    const costPosition=await scrollPosition(page)
    const costSourceId=Number(await costSource.getAttribute('data-number'))
    const costTargetId=Number(await costTarget.getAttribute('data-number'))
    await drag(page,costSource.locator('.wt-drag'),costTarget)
    await saved(page)
    assert(sheets[0].rowNumbers.indexOf(costSourceId)>sheets[0].rowNumbers.indexOf(costTargetId))
    assert.deepEqual(await scrollPosition(page),costPosition)

    await page.locator('.wp-edit').first().click()
    await page.locator('dialog.slide-editor[open]').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('#workspaceNav a[href="#/rsvp"]').click()
    await page.getByRole('button',{name:'Khớp khách mời'}).filter({visible:true}).first().click()
    await page.getByRole('searchbox',{name:'Tìm theo tên hoặc mã khách'}).fill(plan.guests[0].id)
    assert.equal(await page.getByLabel('Khách mời tương ứng').inputValue(),plan.guests[0].id)
    await page.getByRole('button',{name:'Cập nhật danh sách'}).click()
    await page.locator('.wr-status').filter({hasText:'Đã liên kết RSVP với '+plan.guests[0].name+'.'}).waitFor()
    assert.equal(plan.guests[0].notes,'Ghi chú ban đầu\n\nDòng thứ hai\nRSVP thiệp · Đi cùng: 2')
    assert.equal(plan.guests[0].rsvp,'Tham dự')
    assert.equal(plan.guests.length,initialGuestCount)
    await page.click('.wr-locate:visible')
    await page.waitForSelector('#seatingDetails .chair.located')
    assert.equal(Number(await page.locator('#room .chosen').getAttribute('data-id')),plan.guests[0].table)
    assert.equal(Number(await page.locator('#seatingDetails .chair.located').getAttribute('data-seat')),plan.guests[0].seat)
    await page.locator('#workspaceNav a[href="#/rsvp"]').click()
    await page.waitForSelector('.wr-locate:visible')

    responseRows.push({id:uuid(101),guest_name:'Nguyễn Khách Mới',attending:false,guest_count:0,
      side:'bride',note:'Báo bận',created_at:'2026-12-21T09:00:00Z'})
    await page.setViewportSize({width:393,height:852})
    await page.getByRole('button',{name:'Làm mới',exact:true}).click()
    await page.locator('.wr-card').filter({hasText:'Nguyễn Khách Mới'}).getByRole('button',{name:'Khớp khách mời'}).click()
    await page.getByRole('button',{name:'Tạo khách mới'}).click()
    assert.equal(await page.getByLabel('Họ và tên',{exact:true}).inputValue(),'Nguyễn Khách Mới')
    assert.equal(await page.locator('dialog select[name=side]').inputValue(),'Nhà gái')
    await page.getByLabel('Họ và tên',{exact:true}).fill('Nguyễn Khách Mới Đã Sửa')
    await page.getByRole('button',{name:'Thêm vào danh sách'}).click()
    await page.locator('.wr-card').filter({hasText:'Nguyễn Khách Mới'}).getByText(/Đã liên kết.*Nguyễn Khách Mới Đã Sửa/).waitFor()
    const addedGuest=plan.guests.at(-1)
    assert.deepEqual([addedGuest.name,addedGuest.side,addedGuest.rsvp,addedGuest.table,addedGuest.seat],
      ['Nguyễn Khách Mới Đã Sửa','Nhà gái','Từ chối',null,null])
    await page.getByRole('button',{name:'Làm mới',exact:true}).click()
    await page.locator('.wr-status').filter({hasText:/Đã tải 2 phản hồi/}).waitFor()
    assert.equal(await page.getByRole('button',{name:'Khớp khách mời'}).count(),0)
    await page.selectOption('.wr-rsvp-filters [name=attendance]','no')
    await page.selectOption('.wr-rsvp-filters [name=linkage]','linked')
    await page.selectOption('.wr-rsvp-filters [name=side]','bride')
    assert.match(await page.innerText('.wr-rsvp-results'),/1 lượt gửi · 0 người/)
    await page.click('.wr-locate:visible')
    await page.waitForSelector('#seatingDetails .person.located')
    assert((await page.innerText('#seatingDetails .person.located')).includes(addedGuest.name))
    await page.goBack()
    await page.waitForSelector('.wr-locate:visible')
    await page.setViewportSize({width:1440,height:900})
    await page.getByRole('tab',{name:/Duyệt lời chúc/}).click()
    await page.locator('.wr-wish-card .wr-btn-primary').first().waitFor()
    await page.evaluate(()=>{
      for(let i=0;i<5;i++)document.querySelector('.wr-wish-card .wr-btn-primary').click()
    })
    await saved(page)
    assert.equal(wishes.filter(w=>w.is_approved).length,5)
    const initialWishCount=wishes.length
    await page.locator('.wr-wish-card .wr-btn-danger').first().click()
    const toastButton=page.locator('.app-undo button')
    await toastButton.waitFor()
    assert.equal(wishes.length,initialWishCount)
    await toastButton.click()
    assert.equal(await page.locator('.wr-wish-card').count(),1)
    const waitStarted=performance.now()
    await page.locator('.wr-wish-card .wr-btn-danger').first().click()
    assert.equal(wishes.length,initialWishCount)
    await saved(page)
    assert.equal(wishes.length,initialWishCount-1)
    assert(performance.now()-waitStarted>=5000)
    await page.locator('#workspaceNav a[href="#/invitation"]').click()
    await page.locator('iframe').waitFor()
    await page.getByRole('button',{name:'Mobile 390px'}).click()
    assert.equal((await page.locator('iframe').boundingBox()).width,390)
    await page.getByRole('button',{name:'Sao chép link/lời nhắn'}).click()
    const inviteVersionBeforeCopy=versions.plan
    const inviteStatuses=plan.guests.map(guest=>guest.invite)
    const inviteSearch=page.getByRole('searchbox',{name:'Tìm theo tên hoặc mã khách'})
    await inviteSearch.fill('zzzz')
    await page.getByText('Không tìm thấy khách mời theo bộ lọc.').waitFor()
    await page.getByRole('button',{name:'Xóa bộ lọc',exact:true}).click()
    assert.equal(await page.locator('.app-invite-row').count(),plan.guests.length)
    const statusFilter=page.getByRole('combobox',{name:'Lọc theo trạng thái thiệp'})
    await statusFilter.selectOption({label:'Chưa mời'})
    assert((await page.locator('.app-invite-status').allTextContents()).every(status=>status==='Chưa mời'))
    await page.getByRole('button',{name:'Xóa bộ lọc',exact:true}).click()
    await page.getByRole('button',{name:/^Sao chép link cho /}).first().click()
    assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/thiep-cuoi\.html\?guest=/)
    await page.getByRole('button',{name:/^Sao chép lời nhắn Zalo cho /}).first().click()
    assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/thân mời.+thiep-cuoi\.html\?guest=/)
    assert.equal(versions.plan,inviteVersionBeforeCopy)
    assert.deepEqual(plan.guests.map(guest=>guest.invite),inviteStatuses)
    const websiteGreeting='Rất mong bạn đến chung vui cùng chúng mình và gia đình hai bên.'
    const draftGreeting='Lời mời mới chỉ có trên bản thử.'
    const publicPreview=page.getByRole('button',{name:'Xem thiệp của khách',exact:true})
    const editInvitation=page.getByRole('button',{name:'Chỉnh sửa nội dung',exact:true})
    const wedding=page.frameLocator('iframe.app-preview')
    const draftWedding=page.frameLocator('iframe.ied-preview-frame')
    const publicContext=await fixtureContext()
    await publicContext.route(cloud+'/**',route=>mockApi(route,{viewer:true}))
    const publicPage=await publicContext.newPage()
    publicPage.setDefaultTimeout(10000)
    const openPublic=()=>publicPage.goto(base+'thiep-cuoi.html')
    await publicPreview.click()
    await verifyGreeting(wedding,websiteGreeting)
    await openPublic()
    await verifyGreeting(publicPage,websiteGreeting)
    await editInvitation.click()
    await page.getByText('Bản nháp chính thức',{exact:true}).waitFor()
    await page.locator('[data-section-edit=greeting]').waitFor()
    assert.equal(invitationDraft,null)
    await captureControls(page,'Trình sửa toàn bộ thiệp','admin')

    // Load an actual sample draft from the fixture to exercise the sample guard.
    const sampleModel=vm.runInNewContext(
      fs.readFileSync(path.join(root,'invitation/model.js'),'utf8')+'\nwindow.InvitationModel',{window:{}})
    invitationDraft=sampleModel.sample()
    invitationDraft.greeting='Lời mời của mẫu kiểm thử.'
    await page.getByRole('button',{name:'Làm mới bản nháp',exact:true}).click()
    await page.getByText('Bản nháp minh họa',{exact:true}).waitFor()
    assert(await page.getByRole('checkbox',{name:'Dùng dữ liệu minh họa'}).isChecked())
    assert.equal(await page.getByRole('textbox',{name:'Lời mời',exact:true}).inputValue(),invitationDraft.greeting)
    await captureControls(page,'Trình sửa thiệp mẫu','admin')
    const draftSave=page.getByRole('button',{name:'Lưu nháp',exact:true})
    const publish=page.getByRole('button',{name:'Xuất bản thiệp',exact:true})
    assert.equal(await publish.isEnabled(),false)
    await page.getByRole('button',{name:'Chỉnh toàn bộ thiệp',exact:true}).click()
    await page.locator('[data-section-edit=greeting]').click()
    await page.getByRole('textbox',{name:'Lời mời',exact:true}).fill(draftGreeting)
    await draftSave.click()
    await saved(page)
    assert.equal(invitationDraft.sample,false)
    assert.equal(invitationDraft.greeting,draftGreeting)
    await page.getByRole('button',{name:'Xem trước',exact:true}).click()
    await page.getByRole('button',{name:'Xem phong bì',exact:true}).click()
    await verifyGreeting(draftWedding,draftGreeting,page.getByRole('button',{name:'Xem nội dung',exact:true}))
    assert.equal(publishedInvitation,null)
    await openPublic()
    await verifyGreeting(publicPage,websiteGreeting)
    await publicPreview.click()
    await verifyGreeting(wedding,websiteGreeting)
    await editInvitation.click()
    await page.locator('[data-section-edit=greeting]').waitFor()
    const writesBeforeCancel=writes.length
    page.once('dialog',prompt=>prompt.dismiss())
    await publish.click()
    assert.equal(publishedInvitation,null)
    assert.equal(writes.length,writesBeforeCancel)
    page.once('dialog',prompt=>prompt.accept())
    await publish.click()
    await page.getByText('Đã xuất bản. Mở bản xem của khách để kiểm tra nội dung trên website.').waitFor()
    assert.equal(publishedInvitation.sample,false)
    assert.equal(publishedInvitation.greeting,draftGreeting)
    await publicPreview.click()
    await verifyGreeting(wedding,draftGreeting)
    assert.equal(await wedding.locator('[data-bind=thanks]').textContent(),
      'Cảm ơn bạn đã dành thời gian cho chúng mình. Hẹn gặp bạn ở tiệc cưới nhé!')
    await openPublic()
    await verifyGreeting(publicPage,draftGreeting)
    const accessButton=page.locator('.app-invite-access button')
    const writesBeforeResize=writes.length
    await page.getByRole('button',{name:'Mobile 390px'}).click()
    assert.equal((await page.locator('iframe.app-preview').boundingBox()).width,390)
    page.once('dialog',prompt=>prompt.dismiss())
    await accessButton.click()
    assert.equal(writes.length,writesBeforeResize)
    assert.equal(enabled,true)
    page.once('dialog',prompt=>prompt.accept())
    await accessButton.click()
    await saved(page)
    assert.equal(enabled,false)
    await openPublic()
    await publicPage.getByText('Thiệp cưới hiện đang tạm đóng.',{exact:true}).waitFor()
    assert(await publicPage.locator('#openInvitation').isDisabled())
    assert(await publicPage.locator('#main').isHidden())
    page.once('dialog',prompt=>prompt.accept())
    await accessButton.click()
    await saved(page)
    assert.equal(enabled,true)
    await openPublic()
    await verifyGreeting(publicPage,draftGreeting)
    await publicContext.close()
    report.invitation='default website, sample guard, isolated draft, confirmed fixture publication, access close/reopen'
    await page.locator('#workspaceNav a[href="#/guests"]').click()
    offline=true
    const quickRsvp=page.locator('.desktop-records [data-quick=rsvp]').first()
    await quickRsvp.selectOption(await quickRsvp.inputValue()==='Tham dự'?'Từ chối':'Tham dự')
    await page.waitForFunction(()=>document.querySelector('#saveStatus').dataset.state==='error')
    await page.reload()
    await quickRsvp.waitFor()
    await page.waitForFunction(()=>document.querySelector('#saveStatus').dataset.state==='error')
    offline=false
    await page.locator('#saveStatus').click()
    await saved(page)
    assert.equal(highestConcurrency,1)
    await page.screenshot({path:path.join(root,'.local-checks','workspace-desktop.png')})
    await page.setViewportSize({width:393,height:852})
    for(const route of ['',...routes]){
      console.log('Mobile',route||'home')
      await page.locator('#menuToggle').click()
      await page.locator('#workspaceNav a[href="#/'+route+'"]').click()
      await page.waitForURL(url=>url.hash==='#/'+route)
      await page.waitForFunction(()=>!document.body.classList.contains('drawer-open'))
      await verifyRouteControls(page,route)
      if(route==='seating')assert.equal(await page.locator('#room .banquet').count(),25)
      await verifyLayout(page,'mobile '+route)
      await captureControls(page,route||'home','admin')
    }
    await page.screenshot({path:path.join(root,'.local-checks','workspace-mobile.png')})
    for(const [width,height] of [[360,640],[844,390],[1366,768]]){
      await page.setViewportSize({width,height})
      for(const route of ['guests','seating','tables','planner','costs']){
        await page.goto(base+'index.html#/'+route)
        await verifyRouteControls(page,route)
        await verifyLayout(page,width+'x'+height+' '+route)
      }
    }
    assert.deepEqual(errors,[])
    await context.close()
    const viewer=await fixtureContext({viewport:{width:1440,height:900}})
    await viewer.route(cloud+'/**',route=>mockApi(route,{viewer:true}))
    const viewerPage=await viewer.newPage()
    viewerPage.setDefaultTimeout(10000)
    async function verifyViewerLanding(){
      await viewerPage.goto(base+'index.html#/admin')
      await viewerPage.locator('.guest-invitation').waitFor()
      await viewerPage.waitForURL(url=>url.hash==='#/')
      assert.equal(await viewerPage.locator('#workspaceNav a[href="#/admin"], #workspaceNav a[href="#/guests"], #mobileNav a[href="#/guests"]').count(),0)
      assert.equal(await viewerPage.locator('.wd-hero').count(),0)
      assert(await viewerPage.locator('#data').isHidden())
      await viewerPage.locator('.guest-landing-links').getByRole('button',{name:'Sơ đồ bàn tiệc'}).click()
      await viewerPage.locator('#room .banquet').first().waitFor()
    }
    async function verifyViewerSeats(){
      await viewerPage.locator('#room .banquet .seat').first().click()
      await viewerPage.locator('#seatingDetails .seat-summary').waitFor()
      assert.equal(await viewerPage.locator('#seatingDetails .person,#seatingDetails .seating-actions').count(),0)
      assert.equal(await viewerPage.locator('.chair[data-label*="Khách"]').count(),0)
      assert.equal(await viewerPage.locator('#editLayout,.room-edit-tools,#seatingDetails .result,#printRoom,#newTable,#reviewSeats').count(),0)
      assert.equal(await viewerPage.locator('#room .banquet').count(),25)
    }
    await verifyViewerLanding()
    assert.equal(await viewerPage.locator('#cloudStatus').textContent(),'Đăng nhập')
    await viewerPage.locator('#cloudStatus').click()
    await viewerPage.locator('#googleLogin').waitFor()
    await viewerPage.keyboard.press('Escape')
    await viewerPage.keyboard.press('Control+k')
    assert.equal(await viewerPage.locator('#paletteTrigger,#workspacePalette').count(),0)
    assert.equal(await viewerPage.locator('#filters').locator('*').count(),0)
    assert.equal(await viewerPage.locator('#names,#groupMove,#seatChips:not([hidden])').count(),0)
    await verifyViewerSeats()
    await viewerPage.setViewportSize({width:393,height:852})
    await verifyViewerLanding()
    await verifyViewerSeats()
    await viewerPage.locator('.layout.sheet-open #seatingDetails .seat-summary').waitFor()
    await verifySeatFrames(viewerPage,'mobile guest seating')
    await verifyLayout(viewerPage,'mobile guest seating')
    await captureControls(viewerPage,'Sơ đồ công khai','guest')
    await viewerPage.goto(base+'thiep-cuoi.html')
    assert.equal(await viewerPage.getByRole('link',{name:'Đăng nhập quản trị'}).count(),0)
    await viewer.close()
    report.viewer='desktop/mobile admin fallback, private menu absent, shared seating names hidden'

    const invitationOnly=await fixtureContext({viewport:{width:393,height:852}})
    const invitationPage=await invitationOnly.newPage()
    let allowStatus
    const statusGate=new Promise(resolve=>{allowStatus=resolve})
    await invitationOnly.route(cloud+'/**',async route=>{
      const rpc=new URL(route.request().url()).pathname.split('/').at(-1)
      const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'}
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
      if(rpc==='wedding_access')return route.fulfill({headers,json:{role:'viewer',active:true,configured:true,pages:[],capabilities:[]}})
      if(rpc==='wedding_invitation_read')await statusGate
      return mockApi(route)
    })
    try{
      const statusRequest=invitationPage.waitForRequest(request=>
        request.method()==='POST'&&request.url().endsWith('/wedding_invitation_read'))
      await invitationPage.goto(base+'?guest=Kh%C3%A1ch+th%E1%BB%AD#/')
      await statusRequest
      await invitationPage.locator('.guest-landing-status').waitFor()
      assert(await invitationPage.locator('#bootStatus').isHidden())
      assert.equal(await invitationPage.locator('.guest-invitation,.guest-landing-links,.wd-hero,#workspaceNav a').count(),0)
      assert(await invitationPage.locator('#mobileNav').isHidden())
      assert(await invitationPage.locator('#bootRetry').isHidden())
      await invitationPage.screenshot({path:path.join(root,'.local-checks','startup-mobile.png')})
      const navigation=invitationPage.waitForURL(url=>url.pathname.endsWith('/thiep-cuoi.html'))
      allowStatus()
      await invitationPage.locator('.guest-invitation').click()
      await navigation
      const destination=new URL(invitationPage.url())
      assert.equal(destination.searchParams.get('guest'),'Khách thử')
      await invitationPage.locator('#openInvitation').click()
      assert.equal(await invitationPage.locator('#rsvpName').inputValue(),'Khách thử')
      assert.equal(await invitationPage.locator('#bootStatus').count(),0)

      await invitationPage.goto(base+'?login=1')
      await invitationPage.locator('.guest-invitation').waitFor()
      assert(await invitationPage.locator('#cloudStatus').isVisible())
    }finally{
      allowStatus()
      await invitationOnly.close()
    }

    const denied=await fixtureContext()
    await denied.route(cloud+'/**',route=>route.fulfill({
      json:{role:'viewer',active:true,configured:true,pages:[],capabilities:[]},
      headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}
    }))
    const deniedPage=await denied.newPage()
    await deniedPage.goto(base+'index.html')
    await deniedPage.locator('.guest-landing').waitFor()
    await deniedPage.locator('#cloudStatus').click()
    await deniedPage.locator('#googleLogin').waitFor()
    assert(await deniedPage.locator('#bootStatus').isHidden())
    await denied.close()

    const stalled=await fixtureContext()
    await stalled.route(cloud+'/**',route=>mockApi(route,{viewer:true}))
    let resumeStage
    const stageGate=new Promise(resolve=>{resumeStage=resolve})
    await stalled.route('**/stages.js?v=*',async route=>{
      await stageGate
      await route.continue().catch(()=>{})
    })
    try{
      const stalledPage=await stalled.newPage()
      await stalledPage.goto(base+'index.html',{waitUntil:'commit'})
      await stalledPage.locator('#bootLoading').waitFor()
      assert(await stalledPage.locator('.app-topbar').isHidden())
      assert(await stalledPage.locator('.app-sidebar').isHidden())
      await stalledPage.waitForFunction(()=>document.querySelector('#bootStatus img').naturalWidth>0)
      await stalledPage.screenshot({path:path.join(root,'.local-checks','startup-desktop.png'),timeout:5000})
      await stalledPage.locator('#bootFailure').waitFor({timeout:12000})
      assert.equal(await stalledPage.locator('script[src*="/app.js"]').count(),1)
      assert(await stalledPage.locator('#bootLoading').isHidden())
      assert(await stalledPage.locator('#bootRetry').isVisible())
      assert(await stalledPage.locator('#cloudStatus').isHidden())
      resumeStage()
      await stalledPage.locator('.guest-invitation').waitFor()
      assert(await stalledPage.locator('#bootStatus').isHidden())
      assert(await stalledPage.locator('#cloudStatus').isVisible())
    }finally{
      resumeStage()
      await stalled.close()
    }
    if(controlLog)fs.writeFileSync(controlLog,JSON.stringify(controlInventory,null,2))
    console.log(JSON.stringify({...report,seating:hall,routes:10,viewports:2,preservedDragPositions:['tables','seating','checklist-page-2','expenses'],maxConcurrentWrites:highestConcurrency}))
  } finally {
    await browser.close()
    server.close()
  }
}
main().catch(error=>{console.error(error);server.close();process.exitCode=1})
