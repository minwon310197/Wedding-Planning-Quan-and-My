const WeddingTasks = (() => {
  const el = dashboardElement
  const text = (row,i) => row[i]?.v.trim() || ''
  const group = row => text(row,1) || 'Chưa phân nhóm'
  const done = row => /^(đã hoàn thành|hoàn thành|đã xong|xong|done|completed|✓)$/iu.test(text(row,5))
  function toggle(row,checked) {
    while(row.length < 6) row.push({v:''})
    const status = row[5]
    if (checked === done(row)) return
    if (checked) {
      status.beforeDone = status.v
      status.v = 'Hoàn thành'
    } else {
      status.v = status.beforeDone ?? 'Cần chuẩn bị'
      delete status.beforeDone
    }
  }
  function summary(sheet) {
    const groups = new Map()
    let total=0, completed=0
    sheet.rows.forEach((row,i)=>{
      if(sheet.rowNumbers[i]<=5)return
      const key=group(row)
      if(!groups.has(key))groups.set(key,{total:0,completed:0})
      const g=groups.get(key)
      total++
      g.total++
      if(done(row)){ completed++;g.completed++ }
    })
    return {groups,total,completed}
  }
  const modes = [['all','Tất cả'],['todo','Chưa xong'],['late','Quá hạn'],['soon','30 ngày tới'],['done','Đã xong']]
  const arrangements = [['due','Theo hạn'],['group','Theo nhóm việc'],['owner','Theo người phụ trách'],['stage','Theo giai đoạn'],['manual','Thứ tự tự sắp xếp']]
  const owner = row => text(row,3) || 'Chưa phân công'
  // Reuse the home page date parser so both pages agree on overdue work.
  function dues(sheet) {
    const agenda = weddingAgenda([null,null,sheet])
    return new Map([...agenda.pastTasks,...agenda.tasks].map(({number,days,date})=>[number,{days,date}]))
  }
  function overview(sheet,host,choice,refresh,due) {
    const {total,completed}=summary(sheet)
    const percent=total?Math.round(100*completed/total):0
    const board=el('section','view-summary')
    const line=el('div','view-summary-line')
    line.append(el('strong','',completed+' / '+total+' việc đã xong'),el('span','',percent+'%'))
    const progress=el('progress')
    progress.max=total||1
    progress.value=completed
    progress.setAttribute('aria-label','Tiến độ chuẩn bị')
    board.append(line,progress)
    const rows=sheet.rows.map((row,i)=>({row,due:due.get(sheet.rowNumbers[i]),number:sheet.rowNumbers[i]})).filter(({number})=>number>5)
    const chips=modes.map(([key,label])=>[key,label,rows.filter(({row,due})=>matches(row,{mode:key},due)).length,key==='late'?'late':''])
      .filter(([key,,count])=>key!=='late'||count||choice.mode==='late')
    host.replaceChildren(board,filterChips('Lọc công việc',chips,choice.mode,key=>{choice.mode=key;refresh()}))
  }
  function filterOptions(sheet) {
    const rows=sheet.rows.filter((_,i)=>sheet.rowNumbers[i]>5)
    return {groups:[...new Set(rows.map(group))],owners:[...new Set(rows.map(owner))]}
  }
  function matches(row,choice,due){
    if(choice.group && choice.group!==group(row))return false
    if(choice.owner && choice.owner!==owner(row))return false
    const finished=done(row)
    switch(choice.mode){
      case 'all': return true
      case 'done': return finished
      case 'late': return !finished && !!due && due.days<0
      case 'soon': return !finished && !!due && due.days>=0 && due.days<=30
      default: return !finished
    }
  }
  function renumber(sheet){
    let ordinal=0
    sheet.rows.forEach((row,i)=>{
      if((sheet.rowNumbers?.[i] ?? i+1)<=5)return
      if(!row[0])row[0]={v:''}
      row[0].v=String(++ordinal)
    })
  }
  function move(sheet,fromNumber,toNumber,after=false){
    const numbers=sheet.rowNumbers || sheet.rows.map((_,i)=>i+1)
    const from=numbers.indexOf(fromNumber), to=numbers.indexOf(toNumber)
    if(from<0 || to<0 || from===to || fromNumber<=5 || toNumber<=5)return false
    const [row]=sheet.rows.splice(from,1)
    const [number]=numbers.splice(from,1)
    const target=numbers.indexOf(toNumber)+(after?1:0)
    sheet.rows.splice(target,0,row)
    numbers.splice(target,0,number)
    sheet.rowNumbers=numbers
    renumber(sheet)
    return true
  }
  function moveRows(sheet,fromNumber,toNumber,after=false){
    const numbers=sheet.rowNumbers || sheet.rows.map((_,i)=>i+1)
    const from=numbers.indexOf(fromNumber), to=numbers.indexOf(toNumber)
    if(from<0 || to<0 || from===to)return false
    const [row]=sheet.rows.splice(from,1), [number]=numbers.splice(from,1)
    const target=numbers.indexOf(toNumber)+(after?1:0)
    sheet.rows.splice(target,0,row)
    numbers.splice(target,0,number)
    sheet.rowNumbers=numbers
    return true
  }
  function moveSlots(sheet,orderedNumbers,fromNumber,toNumber,after=false){
    const numbers=sheet.rowNumbers || sheet.rows.map((_,i)=>i+1)
    const slots=orderedNumbers.map(n=>numbers.indexOf(n)).sort((a,b)=>a-b)
    if(slots.some(i=>i<0) || new Set(slots).size!==slots.length)return false
    const order=orderedNumbers.slice(), from=order.indexOf(fromNumber), to=order.indexOf(toNumber)
    if(from<0 || to<0 || from===to)return false
    const [moving]=order.splice(from,1)
    order.splice(order.indexOf(toNumber)+(after?1:0),0,moving)
    const rowsByNumber=new Map(numbers.map((n,i)=>[n,sheet.rows[i]]))
    slots.forEach((slot,i)=>{
      numbers[slot]=order[i]
      sheet.rows[slot]=rowsByNumber.get(order[i])
      if(!sheet.rows[slot][0])sheet.rows[slot][0]={v:''}
      sheet.rows[slot][0].manualTimeline=true
    })
    sheet.rowNumbers=numbers
    return true
  }
  function orderControl(root,card,entries,entry,name,reorder){
    const {number,ordinal}=entry
    card.dataset.reorderNumber=number
    const order=el('div','wt-order')
      const handle=dashboardButton('','wt-drag',()=>{})
      handle.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="5" r="1.5"/><circle cx="15" cy="5" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="15" cy="19" r="1.5"/></svg>'
      handle.setAttribute('aria-label','Đổi vị trí '+name)
      handle.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown')
      handle.title='Kéo hoặc dùng phím mũi tên lên, xuống để đổi thứ tự'
      handle.addEventListener('keydown',event=>{
        if(event.key!=='ArrowUp' && event.key!=='ArrowDown')return
        event.preventDefault()
        const after=event.key==='ArrowDown'
        const target=entries[entries.findIndex(e=>e.number===number)+(after?1:-1)]
        if(target)reorder(number,target.number,after)
      })
      handle.addEventListener('pointerdown',event=>{
        if(event.button!==0)return
        event.preventDefault()
        handle.setPointerCapture(event.pointerId)
        card.classList.add('wt-dragging')
        let target=null, after=false, lastX=event.clientX, lastY=event.clientY, scrollFrame=0
        const clear=()=>root.querySelectorAll('.wt-drop-before,.wt-drop-after').forEach(node=>node.classList.remove('wt-drop-before','wt-drop-after'))
        const locate=()=>{
          clear()
          target=document.elementFromPoint(lastX,lastY)?.closest('[data-reorder-number]')
          if(!target || target===card || !root.contains(target) || !entries.some(e=>e.number===Number(target.dataset.reorderNumber))){target=null;return}
          const bounds=target.getBoundingClientRect()
          const sourceBounds=card.getBoundingClientRect()
          const sameRow=Math.abs(sourceBounds.top-bounds.top)<Math.min(sourceBounds.height,bounds.height)/2 &&
            (sourceBounds.right<=bounds.left || bounds.right<=sourceBounds.left)
          after=sameRow ? lastX>bounds.left+bounds.width/2 : lastY>bounds.top+bounds.height/2
          target.classList.add(after?'wt-drop-after':'wt-drop-before')
        }
        const scroll=()=>{
          const delta=lastY<60 ? -14 : lastY>window.innerHeight-60 ? 14 : 0
          if(delta){
            const box=card.closest('.ww-scroll,.scroll')
            if(box && box.scrollHeight>box.clientHeight)box.scrollBy(0,delta)
            else window.scrollBy(0,delta)
            locate()
          }
          scrollFrame=requestAnimationFrame(scroll)
        }
        const moving=e=>{lastX=e.clientX;lastY=e.clientY;locate()}
        scrollFrame=requestAnimationFrame(scroll)
        const finish=e=>{
          cancelAnimationFrame(scrollFrame)
          handle.removeEventListener('pointermove',moving)
          handle.removeEventListener('pointerup',finish)
          handle.removeEventListener('pointercancel',cancel)
          card.classList.remove('wt-dragging')
          clear()
          if(target)reorder(number,Number(target.dataset.reorderNumber),after)
        }
        const cancel=()=>{target=null;finish()}
        handle.addEventListener('pointermove',moving)
        handle.addEventListener('pointerup',finish)
        handle.addEventListener('pointercancel',cancel)
      })
      const position=el('span','wt-number')
      position.append(el('small','','STT'),el('span','',String(ordinal)))
      position.setAttribute('aria-label','Số thứ tự '+ordinal)
      const up=dashboardButton('↑','wt-move',()=>reorder(number,entries[entries.findIndex(e=>e.number===number)-1]?.number,false))
      const down=dashboardButton('↓','wt-move',()=>reorder(number,entries[entries.findIndex(e=>e.number===number)+1]?.number,true))
      up.setAttribute('aria-label','Chuyển '+name+' lên')
      down.setAttribute('aria-label','Chuyển '+name+' xuống')
      up.disabled=entries[0].number===number
      down.disabled=entries.at(-1).number===number
      order.append(handle,position,up,down)
    return order
  }
  function dueLabel(row,due) {
    const raw=text(row,4)
    if(!due || done(row))return raw && [raw,'']
    const short=due.date.slice(0,5)
    if(due.days<0)return ['Quá hạn '+-due.days+' ngày','late']
    if(due.days===0)return ['Hạn hôm nay','late']
    if(due.days<=30)return ['Còn '+due.days+' ngày · '+short,'soon']
    return [due.date,'']
  }
  function sections(entries,arrange) {
    const last=Number.MAX_SAFE_INTEGER
    const days=entry=>done(entry.row)?last:entry.due?.days ?? last-1
    const sorted=entries.slice().sort((a,b)=>days(a)-days(b) || a.ordinal-b.ordinal)
    if(arrange==='due'){
      const buckets=collectGroups(sorted,({row,due})=>{
        if(done(row))return 'done'
        if(!due)return 'undated'
        if(due.days<0)return 'late'
        if(due.days<=7)return 'week'
        if(due.days<=30)return 'month'
        return due.date.slice(3)
      },key=>({late:'Quá hạn',week:'Trong 7 ngày tới',month:'Trong 30 ngày tới',undated:'Chưa có hạn',done:'Đã xong'})[key] ?? 'Tháng '+key.replace(/^0/,''))
      for(const bucket of buckets){
        bucket.closed=bucket.key==='done'
        bucket.tone=bucket.key==='late'?'late':bucket.key==='done'?'done':''
      }
      return buckets
    }
    const names=WeddingStages.labels
    const keyOf={group:({row})=>group(row),owner:({row})=>owner(row),stage:({row,number})=>WeddingStages.classify(2,row,number)}[arrange]
    const groups=collectGroups(arrange==='stage'?sorted:sorted.slice(),keyOf,key=>arrange==='stage'?names[key]:key)
    if(arrange==='stage')groups.sort((a,b)=>Object.keys(names).indexOf(a.key)-Object.keys(names).indexOf(b.key))
    for(const item of groups){
      const finished=item.items.filter(({row})=>done(row)).length
      item.meta='Xong '+finished+'/'+item.items.length
      item.closed=finished===item.items.length
    }
    return groups
  }
  function list(entries,{edit,tick,setStatus,reorder,arrange,select,allEntries=entries,force}){
    const root=el('div','wt-tasks')
    const manual=arrange==='manual'
    if(manual)root.append(el('p','wt-order-hint','Kéo tay nắm hoặc dùng nút lên, xuống để đổi thứ tự.'))
    function card({row,index,number,ordinal,due}){
      const finished=done(row)
      const card=el('article','wt-task'+(finished?' is-done':''))
      card.dataset.number=number
      const name=text(row,2)||'Việc chưa đặt tên'
      const label=el('label','wt-check')
      const check=el('input')
      check.type='checkbox'
      check.checked=finished
      check.setAttribute('aria-label',name)
      check.addEventListener('change',()=>tick(index,check,number))
      label.append(check)
      const open=dashboardButton('','wt-open',()=>edit(index))
      open.setAttribute('aria-label','Sửa '+name)
      open.append(el('strong','',name))
      const meta=el('span','wt-meta')
      const deadline=dueLabel(row,due)
      if(deadline)meta.append(el('span','wt-due'+(deadline[1]?' tone-'+deadline[1]:''),deadline[0]))
      if(text(row,3)&&arrange!=='owner')meta.append(el('span','',text(row,3)))
      if(arrange!=='group')meta.append(el('span','',group(row)))
      open.append(meta)
      const body=el('div','wt-task-body')
      body.append(open)
      const note=[text(row,6),...row.map(cell=>cell.n)].filter(Boolean).join(' · ')
      if(note){
        const button=dashboardButton(note,'view-note',()=>button.setAttribute('aria-expanded',String(button.classList.toggle('is-open'))))
        button.setAttribute('aria-expanded','false')
        body.append(button)
      }
      for(const cell of row){
        const url=workbookLink(cell.h)
        if(!url)continue
        const link=el('a','view-link','Mở liên kết ↗')
        link.href=url
        link.rel='noopener noreferrer'
        link.target='_blank'
        body.append(link)
      }
      const status=el('select','status-select')
      status.setAttribute('aria-label','Trạng thái của '+name)
      const current=text(row,5)||'Cần chuẩn bị'
      const states=weddingPresets.taskStatus
      status.append(...(states.includes(current)?states:[current,...states]).map(value=>fieldOption(value)))
      status.value=current
      status.dataset.tone=finished?'done':/đang|chờ/iu.test(current)?'doing':'todo'
      status.onchange=()=>setStatus(index,status.value,number,status)
      if(manual)card.append(orderControl(root,card,allEntries,{number,ordinal},name,reorder))
      card.append(label,body,status)
      if(select)WeddingBatch.pickCard(card,number,name,select)
      return card
    }
    if(manual)root.append(...entries.map(card))
    else root.append(groupedSections('tasks-'+arrange,sections(entries,arrange),{limit:narrowView.matches?12:24,force,render:card,lead:select&&(group=>WeddingBatch.pickGroup(group,select))}))
    return root
  }
  return {summary,done,toggle,overview,list,matches,dues,filterOptions,arrangements,move,moveRows,moveSlots,renumber,orderControl}
})()
