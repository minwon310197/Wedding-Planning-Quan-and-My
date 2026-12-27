const roomTones={
  'Nhà trai':'#7db4ea','Nhà gái':'#f29cbf',other:'#d9b56f',
  rsvp:{yes:'#6fbf97',wait:'#f0c065',no:'#b9a7b4'},
  groups:['#7db4ea','#f29cbf','#6fbf97','#f0c065','#b39ddb','#ef9a7a','#6cc3c9','#c5b28f']
}
function createRoom(host,choose,{savePositions,showNames}){
  const $id=id=>document.getElementById(id)
  const layout=host.closest('.layout')
  const scroller=host.closest('.room-scroll')
  const editButton=$id('editLayout'), editStatus=$id('layoutStatus')
  const tools=layout.querySelector('.room-edit-tools')
  // "exact" follows the saved positions. A number packs that many tables into each row.
  const widths=['auto','exact','4','6','8','10']
  const zooms=[1,1.4,1.9,2.6]
  const tints=[['side','Phía (trai / gái)'],['rsvp','Phản hồi tham dự'],['group','Nhóm khách']]
  const prefs={
    view:ViewPrefs.get('seating.view',['map','list']),
    columns:ViewPrefs.get('seating.columns',widths),
    tint:showNames?ViewPrefs.get('seating.tint',tints.map(([key])=>key)):'side',
    zoom:ViewPrefs.get('seating.zoom',zooms),
    notes:ViewPrefs.get('seating.notes',[true,false])
  }
  let selectedId,shownTables=[],hits=null,columns=0,exact=false
  let positions=new Map(),draft=null,baseSignature,drag,suppressClick=false,saving=false
  const history=[]
  const cards=new Map()
  host.insertAdjacentHTML('beforeend','<div class="dais"><span>Sân khấu</span></div>')
  const aisle=dashboardElement('div','aisle')
  aisle.append(dashboardElement('span','','Lối đi'))
  const zones=['Bên trái lối đi','Bên phải lối đi'].map((label,i)=>{
    const zone=document.createElement('section')
    zone.className='zone'
    zone.setAttribute('aria-label',label)
    zone.innerHTML='<div class="banquets"></div>'
    if(i===1)host.append(aisle)
    host.append(zone)
    return zone
  })
  const board=dashboardElement('div','board')
  board.innerHTML='<div class="board-aisle"><span>Lối đi</span></div>'
  host.append(board)
  host.insertAdjacentHTML('beforeend','<div class="entrance"><span>Lối vào</span></div>')

  // "Tự động" shows the hall as arranged. Narrow screens keep each side of the
  // aisle and pack its tables closer, so a table stays at least about 80px wide.
  function isExact(){
    return !!draft||prefs.columns==='exact'||prefs.columns==='auto'&&scroller.clientWidth>=650
  }
  function wingSize(){
    if(!['auto','exact'].includes(prefs.columns))return Number(prefs.columns)/2
    return scroller.clientWidth<560?2:3
  }
  function redraw(){
    if(shownTables.length)update(shownTables,selectedId,hits)
  }
  function setPref(name,value){
    prefs[name]=value
    ViewPrefs.set('seating.'+name,value)
    apply()
  }
  function step(delta){
    if(exact){
      const next=zooms[zooms.indexOf(prefs.zoom)-delta]
      if(next)setPref('zoom',next)
      return
    }
    const next=[4,6,8,10][[4,6,8,10].indexOf(wingSize()*2)+delta]
    if(next){
      setPref('columns',String(next))
      columnSelect.value=prefs.columns
    }
  }
  const columnChoice=viewSelect('Cách xếp trên màn hình',widths.map(size=>[size,{auto:'Tự động theo màn hình',exact:'Đúng vị trí trong sảnh'}[size]??size+' bàn']),prefs.columns,value=>setPref('columns',value))
  const columnSelect=columnChoice.querySelector('select')
  const larger=dashboardButton('Bàn to hơn','app-menu-item',event=>{event.stopPropagation();step(-1)})
  const smaller=dashboardButton('Bàn nhỏ hơn','app-menu-item',event=>{event.stopPropagation();step(1)})
  const steps=dashboardElement('div','app-menu-steps')
  steps.append(smaller,larger)
  const notes=dashboardElement('label','app-menu-check')
  const notesBox=dashboardElement('input')
  notesBox.type='checkbox'
  notesBox.checked=prefs.notes
  notesBox.onchange=()=>setPref('notes',notesBox.checked)
  notes.append(notesBox,'Hiện tên nhóm dưới bàn')
  const options=[columnChoice,steps]
  if(showNames)options.push(viewSelect('Màu ghế theo',tints,prefs.tint,value=>setPref('tint',value)))
  options.push(notes)
  if(sync.allowed('tables')){
    const link=dashboardElement('a','app-menu-item','Mở danh sách bàn tiệc')
    link.href='#/tables'
    options.push(link)
  }
  $id('roomOptions').append(appMenu('Tùy chỉnh','sliders',options))

  const hallButton=$id('hallView'), listButton=$id('listView')
  hallButton.onclick=()=>setPref('view','map')
  listButton.onclick=()=>setPref('view','list')
  $id('togglePanel').onclick=()=>{
    const hidden=layout.classList.toggle('panel-hidden')
    $id('togglePanel').setAttribute('aria-expanded',String(!hidden))
    const label=hidden?'Hiện chi tiết':'Ẩn chi tiết'
    $id('togglePanel').setAttribute('aria-label',label)
    $id('togglePanel').querySelector('span').textContent=label
  }
  function apply(){
    const map=prefs.view==='map'||!!draft
    exact=map&&isExact()
    host.classList.toggle('fit-view',map)
    host.classList.toggle('exact',exact)
    host.classList.toggle('hide-notes',!prefs.notes)
    hallButton.setAttribute('aria-pressed',String(map))
    listButton.setAttribute('aria-pressed',String(!map))
    listButton.disabled=!!draft
    columnSelect.disabled=!map||!!draft
    columns=wingSize()
    smaller.disabled=!map||(exact?prefs.zoom===zooms[0]:columns>=5)
    larger.disabled=!map||(exact?prefs.zoom===zooms.at(-1):columns<=2)
    host.style.setProperty('--tables-per-wing',columns)
    host.style.width=exact&&prefs.zoom>1?prefs.zoom*100+'%':''
    measure()
    redraw()
  }
  // Table tiles are squares with an optional note line, so the row height follows
  // the column width.
  function measure(){
    if(!exact)return
    const unit=board.clientWidth/Model.positionWidth
    const tile=unit*2-6
    const small=tile<65
    host.classList.toggle('small-tables',small)
    board.style.setProperty('--u',unit+'px')
    board.style.setProperty('--r',(tile+6+(small||!prefs.notes?2:32))/2+'px')
  }
  let nameFitFrame=0
  function fitSeatNames(){
    if(nameFitFrame||host.classList.contains('fit-view'))return
    nameFitFrame=requestAnimationFrame(()=>{
      nameFitFrame=0
      if(host.classList.contains('fit-view'))return
      const names=[...host.querySelectorAll('.chair.taken .chair-name')]
      // Measure at the normal size before applying the two-line style.
      for(const name of names)name.classList.remove('compact')
      const text=document.createRange()
      const longer=names.filter(name=>{
        text.selectNodeContents(name)
        return text.getBoundingClientRect().width>name.getBoundingClientRect().width
      })
      for(const name of longer)name.classList.add('compact')
    })
  }
  const observer=new ResizeObserver(()=>{
    if(wingSize()!==columns||(host.classList.contains('fit-view')&&isExact())!==exact)apply()
    else measure()
    fitSeatNames()
  })
  observer.observe(scroller)
  document.fonts.addEventListener('loadingdone',fitSeatNames)

  const groupNames=()=>[...new Set(state.guests.map(g=>g.group.trim()||'Chưa ghi'))].sort((a,b)=>a.localeCompare(b,'vi'))
  let groupIndex=[]
  function toneKey(guest){
    if(prefs.tint==='rsvp'){
      const value=norm(guest.rsvp)
      return /^(tu choi|khong)/.test(value)?'Từ chối':/^(cho|chua|dang cho|$)/.test(value)?'Chờ phản hồi':'Tham dự'
    }
    if(prefs.tint==='group')return guest.group.trim()||'Chưa ghi'
    return seatFamily(guest.side)||'Khác'
  }
  function toneOf(key){
    if(prefs.tint==='rsvp')return roomTones.rsvp[{'Tham dự':'yes','Từ chối':'no'}[key]??'wait']
    if(prefs.tint==='group')return roomTones.groups[Math.max(0,groupIndex.indexOf(key))%roomTones.groups.length]
    return roomTones[key]??roomTones.other
  }
  const tone=guest=>toneOf(toneKey(guest))
  function legend(){
    const seated=state.guests.filter(g=>g.table)
    const counts=new Map()
    for(const guest of seated)counts.set(toneKey(guest),(counts.get(toneKey(guest))??0)+1)
    const order=prefs.tint==='rsvp'?['Tham dự','Chờ phản hồi','Từ chối']:prefs.tint==='group'?groupIndex:['Nhà trai','Nhà gái','Khác']
    const items=order.filter(key=>counts.has(key)).map(key=>[key,counts.get(key),toneOf(key),''])
    const capacity=shownTables.reduce((sum,t)=>sum+t.capacity,0)
    items.push(['Ghế trống',capacity-seated.length,'','free'])
    const special=showNames?seated.filter(g=>Model.hasSpecialNeeds(g.needs)).length:0
    if(special)items.push(['Cần lưu ý',special,'','ring'])
    $id('roomLegend').replaceChildren(...items.map(([label,count,color,kind])=>{
      const item=dashboardElement('span')
      const dot=dashboardElement('i',kind)
      if(color)dot.style.background=color
      item.append(dot,label+' ',dashboardElement('b','',String(count)))
      return item
    }))
  }

  const signature=tables=>JSON.stringify(tables.map(({id,position})=>[id,position]))
  const rowHeight=()=>parseFloat(board.style.getPropertyValue('--r'))
  const lastRow=()=>Number(board.style.getPropertyValue('--rows'))-2
  const announce=message=>{if(editStatus)editStatus.textContent=message}
  function placeTables(){
    const current=draft??positions
    for(const [id,{x,y}] of current){
      const card=cards.get(id)
      if(!card)continue
      card.style.setProperty('--px',x)
      card.style.setProperty('--py',y)
      const center=card.querySelector('.seat')
      center.setAttribute('aria-pressed',id===selectedId)
      center.setAttribute('aria-label',card.dataset.label+(draft?', cột '+(x+1)+', hàng '+(y+1)+'. Dùng phím mũi tên để di chuyển.':''))
    }
    const bottom=Math.max(2,...[...current.values()].map(point=>point.y+2))
    board.style.setProperty('--rows',Math.min(Model.maxPositionY+2,bottom+(draft?2:0)))
    if(!tools)return
    if(draft){
      const swap=$id('swapTable')
      swap.replaceChildren(new Option('Đổi chỗ với…',''),...shownTables.filter(t=>t.id!==selectedId)
        .map(t=>new Option(['Bàn '+pad(t.number),t.note,t.side].filter(Boolean).join(' · '),t.id)))
      swap.disabled=swap.options.length===1
      const newNumber=Model.roomOrder(shownTables,draft).findIndex(t=>t.id===selectedId)+1
      $id('layoutNumber').textContent='Bàn '+tableLabel(selectedId)+(history.length?' → Bàn '+pad(newNumber)+' khi lưu':'')
    }
    tools.querySelector('#undoLayout').disabled=!history.length
    tools.querySelector('#saveLayout').disabled=!history.length
    for(const arrow of tools.querySelectorAll('[data-direction]'))arrow.disabled=!selectedId
  }
  function announceEditSelection(id){
    announce(id?'Kéo bàn, dùng mũi tên hoặc chọn bàn để đổi chỗ. Số bàn sẽ theo vị trí mới.':'Chọn bàn cần di chuyển.')
  }
  function collisions(id,point){
    return [...draft].filter(([other,position])=>other!==id&&Model.overlapsPosition(point,position))
  }
  // Dropping a table onto another one exchanges the two places.
  function planMove(id,point){
    const hit=Model.validPosition(point)?collisions(id,point):[]
    const near=hit.length===1&&Math.abs(point.x-hit[0][1].x)+Math.abs(point.y-hit[0][1].y)<=1
    if(near)return {swap:hit[0][0]}
    if(!Model.validPosition(point))return {issue:'Hãy đặt bàn trong sảnh và giữ lối đi thông thoáng.'}
    return hit.length?{issue:'Vị trí này vướng bàn '+tableLabel(hit[0][0])+'.'}:{point}
  }
  function move(id,target){
    const plan=planMove(id,target)
    if(plan.issue)return announce(plan.issue)
    const before=draft.get(id)
    const point=plan.swap?draft.get(plan.swap):plan.point
    if(before.x===point.x&&before.y===point.y)return
    history.push({draft:new Map(draft),id})
    draft.set(id,point)
    if(plan.swap)draft.set(plan.swap,before)
    placeTables()
    announce(plan.swap?'Đã đổi chỗ bàn '+tableLabel(id)+' và bàn '+tableLabel(plan.swap)+'.':
      'Đã di chuyển bàn '+tableLabel(id)+' đến cột '+(point.x+1)+', hàng '+(point.y+1)+'.')
  }
  function nudge(id,dx,dy){
    if(!id)return
    let {x,y}=draft.get(id)
    // Skip occupied spaces and the aisle to reach the next open grid position.
    do{
      x+=dx
      y+=dy
      if(x<0||x>Model.positionWidth-2||y<0||y>lastRow())return announce('Không còn chỗ trống theo hướng này.')
    }while(!Model.validPosition({x,y})||collisions(id,{x,y}).length)
    move(id,{x,y})
    cards.get(id)?.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  function showEditing(){
    host.classList.toggle('editing-layout',!!draft)
    layout.classList.toggle('is-editing',!!draft)
    layout.classList.remove('sheet-open')
    tools.hidden=!draft
    editButton.hidden=!!draft
    apply()
  }
  function stopEditing(message){
    draft=null
    drag=null
    history.length=0
    showEditing()
    if(message)toast(message)
    editButton.focus({preventScroll:true})
  }
  if(editButton){
    $id('swapTable').onchange=event=>{
      const target=draft?.get(Number(event.target.value))
      if(!target)return
      move(selectedId,target)
      cards.get(selectedId)?.scrollIntoView({block:'nearest',inline:'nearest'})
    }
    editButton.onclick=()=>{
      draft=new Map(positions)
      baseSignature=signature(shownTables)
      showEditing()
      announceEditSelection(selectedId)
      cards.get(selectedId)?.querySelector('.seat').focus({preventScroll:true})
    }
    tools.querySelector('#cancelLayout').onclick=()=>stopEditing()
    tools.querySelector('#undoLayout').onclick=()=>{
      const last=history.pop()
      if(!last)return
      draft=last.draft
      choose(last.id,false)
      announce('Đã hoàn tác vị trí của bàn '+tableLabel(last.id)+'.')
    }
    tools.querySelector('#saveLayout').onclick=()=>{
      if(baseSignature!==signature(shownTables))return announce('Danh sách bàn đã thay đổi. Hãy hủy và mở lại trình chỉnh sửa.')
      try{
        saving=true
        savePositions(draft)
        stopEditing()
      }catch(error){announce(error.message)}
      finally{saving=false}
    }
  }
  const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
  if(tools)tools.onclick=event=>{
    const arrow=event.target.closest('[data-direction]')
    if(arrow)nudge(selectedId,...directions[arrow.dataset.direction])
  }
  host.onclick=event=>{
    const card=event.target.closest('.banquet')
    if(!card||event.target.closest('.chair')||suppressClick&&event.detail)return
    const id=Number(card.dataset.id)
    choose(id)
    if(draft)announceEditSelection(id)
  }
  host.onkeydown=event=>{
    const card=event.target.closest('.banquet'), direction=directions[event.key]
    if(!draft||!card||!direction)return
    event.preventDefault()
    const id=Number(card.dataset.id)
    if(id!==selectedId)choose(id,false)
    nudge(id,...direction)
  }
  host.onpointerdown=event=>{
    suppressClick=false
    const card=event.target.closest('.banquet')
    if(!draft||!card||!event.isPrimary||event.button!==0)return
    const id=Number(card.dataset.id)
    if(id!==selectedId)choose(id,false)
    announceEditSelection(id)
    drag={id,card,pointer:event.pointerId,startX:event.clientX,startY:event.clientY,origin:draft.get(id)}
    card.setPointerCapture(event.pointerId)
  }
  host.onpointermove=event=>{
    if(!drag||drag.pointer!==event.pointerId)return
    const dx=event.clientX-drag.startX, dy=event.clientY-drag.startY
    if(!drag.point&&Math.hypot(dx,dy)<5)return
    const unit=board.clientWidth/Model.positionWidth, row=rowHeight()
    drag.point={x:drag.origin.x+Math.round(dx/unit),y:drag.origin.y+Math.round(dy/row)}
    const plan=drag.point.y>lastRow()?{issue:'Hãy đặt bàn trong vùng lưới.'}:planMove(drag.id,drag.point)
    drag.issue=plan.issue
    for(const [id,card] of cards)card.classList.toggle('drop-target',id===plan.swap)
    drag.card.classList.toggle('drop-blocked',!!plan.issue)
    drag.card.classList.add('table-dragging')
    drag.card.style.translate=dx+'px '+dy+'px'
  }
  function endDrag(event){
    if(!drag||event.pointerId!==drag.pointer)return
    const {card,id,point,issue}=drag
    drag=null
    card.classList.remove('drop-blocked','table-dragging')
    card.style.translate=''
    for(const other of cards.values())other.classList.remove('drop-target')
    if(!draft||!point||event.type!=='pointerup')return
    suppressClick=true
    if(issue)announce(issue)
    else move(id,point)
  }
  host.onpointerup=host.onpointercancel=host.onlostpointercapture=endDrag
  function update(tables,selection,found=null){
    selectedId=selection
    shownTables=tables
    hits=found
    groupIndex=groupNames()
    positions=Model.roomPositions(tables)
    if(editButton)editButton.disabled=!tables.length
    if(draft&&!saving&&baseSignature!==signature(tables)){
      return stopEditing('Danh sách bàn đã thay đổi. Đã đóng phần đổi vị trí.')
    }
    const map=host.classList.contains('fit-view')
    const groups=zones.map(()=>[])
    const liveIds=new Set(tables.map(table=>table.id))
    for(const [id,card] of cards)if(!liveIds.has(id)){
      card.remove()
      cards.delete(id)
    }
    const occupants=new Map()
    for(const guest of state.guests){
      if(guest.table)occupants.set(guest.table+'-'+guest.seat,guest)
    }
    // Saved places decide the side of the aisle and the order from the stage.
    const arranged=map&&(prefs.columns==='auto'||tables.some(table=>table.position))
    const ordered=arranged?Model.roomOrder(tables,positions):tables
    for(const [index,t] of ordered.entries()){
      const zone=!map?0:arranged?Number(positions.get(t.id).x>=8):Number(index%(2*columns)>=columns)
      if(!exact)groups[zone].push(t)
      let card=cards.get(t.id)
      if(!card){
        card=document.createElement('article')
        card.dataset.id=t.id
        card.innerHTML='<div class="banquet-head"><b></b><span class="banquet-note"></span></div>'+
          '<div class="plate"><div class="circle"></div><button type="button" class="seat"><strong></strong><small></small></button></div>'
        cards.set(t.id,card)
      }
      const list=exact?board:zones[zone].lastElementChild
      if(card.parentElement!==list)list.append(card)
      card.className='banquet'+(selection===t.id?' chosen':'')+(t.match?'':' dim')
      card.querySelector('b').textContent='Bàn '+pad(t.number)
      const note=t.note||(seatFamily(t.side)?t.side:'')
      card.querySelector('.banquet-note').textContent=note||'Bàn '+pad(t.number)
      card.querySelector('small').textContent=t.used+'/'+t.capacity
      const center=card.querySelector('.seat')
      center.querySelector('strong').textContent=pad(t.number)
      center.style.setProperty('--occupied',100*t.used/t.capacity+'%')
      center.title=['Bàn '+pad(t.number),t.note,t.used===t.capacity?'Đã đầy':'Còn '+(t.capacity-t.used)+' ghế'].filter(Boolean).join(' · ')
      card.dataset.label='Bàn '+pad(t.number)+(t.note?', '+t.note:'')+', '+t.used+' trên '+t.capacity+' ghế'
      const circle=card.querySelector('.circle')
      circle.inert=map
      while(circle.childElementCount>t.capacity)circle.lastChild.remove()
      const families={'Nhà trai':0,'Nhà gái':0}
      for(let n=1;n<=t.capacity;n++){
        const chair=circle.children[n-1]||circle.appendChild(document.createElement('button'))
        if(!chair.firstElementChild)chair.append(
          dashboardElement('span','',String(n)),dashboardElement('span','chair-name'))
        const g=occupants.get(t.id+'-'+n)
        const side=g?seatFamily(g.side):''
        if(side)families[side]++
        chair.type='button'
        chair.className='chair'+(g?' taken':'')+(showNames&&g&&Model.hasSpecialNeeds(g.needs)?' special':'')+(hits&&g?hits.has(g.id)?' hit':' miss':'')
        chair.dataset.table=t.id
        chair.dataset.seat=n
        const label=g?(showNames?[g.name,g.side,Model.hasSpecialNeeds(g.needs)?g.needs:''].filter(Boolean).join(' · '):side||'Đã xếp'):'Trống'
        chair.dataset.label='Bàn '+pad(t.number)+' · Ghế '+n+' · '+label
        chair.setAttribute('aria-label',chair.dataset.label)
        chair.lastElementChild.textContent=g?(showNames?g.name:label):''
        chair.style.setProperty('--seat',g?tone(g):'transparent')
        // Percentages keep every seat inside its square at any table size.
        const angle=2*Math.PI*(n-1)/t.capacity-Math.PI/2
        chair.style.setProperty('--x',(Math.cos(angle)*41).toFixed(2)+'%')
        chair.style.setProperty('--y',(Math.sin(angle)*41).toFixed(2)+'%')
      }
      card.dataset.family=!t.used?'empty':families['Nhà trai']===families['Nhà gái']?'mixed':families['Nhà trai']>families['Nhà gái']?'groom':'bride'
      card.dataset.status=t.used===t.capacity?'full':t.used?'open':'empty'
    }
    zones.forEach((zone,i)=>{
      const list=zone.lastElementChild
      groups[i].forEach((table,index)=>{
        const card=cards.get(table.id)
        const current=list.children[index]
        if(current!==card)list.insertBefore(card,current??null)
      })
      zone.hidden=exact||!groups[i].length&&!map
    })
    placeTables()
    legend()
    fitSeatNames()
  }
  apply()
  return {
    update,tone,
    canLeave:()=>!history.length||confirm('Bỏ các thay đổi vị trí bàn chưa lưu?'),
    dispose(){
      observer.disconnect()
      cancelAnimationFrame(nameFitFrame)
      document.fonts.removeEventListener('loadingdone',fitSeatNames)
      host.onclick=host.onkeydown=host.onpointerdown=host.onpointermove=host.onpointerup=host.onpointercancel=host.onlostpointercapture=null
    }
  }
}
