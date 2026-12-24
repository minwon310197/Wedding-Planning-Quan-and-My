function homeDay(){
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date())
}

function renderAdminHome(host,banner,sheets,open,expenses,reload,complete){
  if(sheets.length<4)throw Error('Thiếu bảng kế hoạch')
  const el=dashboardElement
  const stages=WeddingStages
  stages.use(sheets)
  const key=Object.hasOwn(stages.labels,host.dataset.stage) ? host.dataset.stage : 'all'
  const selected=sheets.slice(0,4).map((sheet,i)=>stages.subset(sheet,i,key))
  const agenda=weddingAgenda(selected)
  const nav=el('div','wh-stages')
  nav.setAttribute('role','group')
  nav.setAttribute('aria-label','Lọc kế hoạch theo giai đoạn')
  for(const [code,name] of Object.entries(stages.labels)){
    const button=dashboardButton(name,'',()=>{
      host.dataset.stage=code
      renderAdminHome(host,banner,sheets,open,expenses,reload,complete)
      host.querySelector('.wh-stages [aria-pressed=true]').focus({preventScroll:true})
    })
    button.setAttribute('aria-pressed',String(code===key))
    nav.append(button)
  }
  const tasks=WeddingTasks.summary(selected[2])
  const costs=expenseSummary(selected[0])
  const percent=tasks.total?Math.round(100*tasks.completed/tasks.total):0
  const money=n=>n===null?'—':n.toLocaleString('vi-VN')+' đ'
  const action=(label,fn)=>dashboardButton(label,'wh-action',fn)
  const relative=days=>days===0?'Hôm nay':days===1?'Ngày mai':days<0?'Đã qua':days+' ngày nữa'
  function section(name,link,fn){
    const block=el('section','wh-card')
    const top=el('div','wh-head')
    top.append(el('h2','',name),action(link,fn))
    block.append(top)
    return block
  }
  function entry(item,type){
    const button=dashboardButton('','wh-entry',()=>open(item.sheet,item.number))
    const badge=el('span','wh-date')
    badge.append(el('b','',item.date.slice(0,5)),el('small','',item.date.slice(6)))
    const copy=el('span','wh-copy')
    copy.append(el('strong','',item.title))
    const date=type==='task'&&item.detail===item.date
    const detail=type==='task'&&!date?item.detail:[item.time,relative(item.days)].filter(Boolean).join(' · ')
    copy.append(el('span','',detail))
    button.append(badge,copy,el('span','wh-arrow','›'))
    return button
  }
  const countdown=el('div','wh-countdown')
  const next=weddingAgenda(sheets).weddings[0]
  const intro=el('div','wh-intro')
  if(next){
    const count=el('div','wh-days')
    if(next.days===0)count.append(el('strong','','Hôm nay'))
    else count.append(el('span','','Còn'),el('strong','',String(next.days)),el('span','','ngày'))
    const event=el('div','wh-wedding-event')
    event.append(el('b','',next.title),el('span','',[next.date,next.time].filter(Boolean).join(' · ')))
    intro.append(count,event)
  }else{
    intro.append(el('b','','Chưa có lễ cưới sắp tới'))
  }
  countdown.append(intro,action('Lịch cưới & Pre-wedding →',()=>open(3,next?.number)))
  const checklist=()=>open(2,undefined,{key})
  const todo=section('Ưu tiên tiếp theo','Checklist →',checklist)
  const progress=el('div','wh-progress')
  const ring=el('div','wh-ring')
  ring.style.setProperty('--progress',percent+'%')
  ring.setAttribute('role','img')
  ring.setAttribute('aria-label',percent+'% công việc đã hoàn thành')
  const percentage=el('b','',''+percent+'%')
  ring.append(percentage)
  animateKpi(percentage,percent,value=>value+'%')
  const summary=el('div','wh-copy')
  summary.append(el('strong','',tasks.total?tasks.completed+' / '+tasks.total+' việc hoàn thành':'Chưa có công việc'),
    el('span','',tasks.total-tasks.completed+' việc còn lại'))
  progress.append(summary)
  todo.append(progress,el('h3','','Sắp đến hạn'))
  if(!agenda.tasks.length)todo.append(el('p','wh-note','Không có việc sắp đến hạn.'))
  for(const task of [...agenda.pastTasks,...agenda.tasks].slice(0,5)){
    const row=el('div','wh-quick-task')
    if(complete){
      const check=el('input')
      check.type='checkbox'
      check.setAttribute('aria-label','Hoàn thành '+task.title)
      check.onchange=()=>complete(task.number,check)
      row.append(check)
    }
    row.append(entry(task,'task'))
    todo.append(row)
  }
  if(agenda.overdue){
    const past=el('details','wh-past')
    past.append(el('summary','',agenda.overdue+' việc đã qua mốc dự kiến'))
    for(const task of agenda.pastTasks.slice(0,3))past.append(entry(task,'task'))
    if(agenda.overdue>3)past.append(action('Xem checklist →',checklist))
    todo.append(past)
  }
  if(agenda.undated)todo.append(el('p','wh-note',agenda.undated+' việc chưa có ngày cụ thể.'))
  if(stages.suggestions[key]){
    const ideas=el('div','wh-ideas')
    const existing=new Set(selected[2].rows.map(r=>r[2]?.v.trim().toLowerCase()))
    const missing=stages.suggestions[key].filter(([,title])=>!existing.has(title.toLowerCase()))
    if(missing.length){
      ideas.append(el('h3','','Gợi ý theo mốc'))
      for(const [group,title] of missing){
        const b=dashboardButton('','wh-entry',()=>open(2,undefined,{key,group,title}))
        const copy=el('span','wh-copy')
        copy.append(el('span','',group),el('strong','',title))
        b.append(copy,el('span','wh-arrow','＋'))
        ideas.append(b)
      }
      todo.append(ideas)
    }
  }
  const schedule=section('Lịch sắp tới','Lịch trình →',()=>open(agenda.events[0]?.sheet ?? (key==='bride'||key==='groom'?3:1)))
  if(!agenda.events.length)schedule.append(el('p','wh-note','Chưa có sự kiện nào sắp tới.'))
  for(const item of agenda.events.slice(0,4))schedule.append(entry(item,'event'))
  const budget=section('Chi phí'+(key==='all'?'':' · '+stages.labels[key]),'Biểu đồ chung →',expenses)
  const cards=el('div','wh-amounts')
  ;['Dự kiến','Thực tế','Đã trả','Còn lại'].forEach((label,i)=>{
    const cell=el('div')
    const value=el('strong','',money(costs.total[i]))
    cell.append(el('span','',label),value)
    if(Number.isFinite(costs.total[i]))animateKpi(value,costs.total[i],money)
    cards.append(cell)
  })
  budget.append(cards,el('p','wh-note','Còn lại chỉ tính khoản có đủ giá thực tế và số đã trả.'+
    (costs.unknown?' '+costs.unknown+' khoản chưa rõ số đã trả.':'')))
  if(key!=='all'){
    const items=[]
    selected[0].rows.forEach((row,index)=>{
      const n=selected[0].rowNumbers[index]
      if(WeddingCosts.phase(n,row)<0)return
      const name=row[1]?.v.trim() || row[0]?.v || 'Khoản chi'
      const actual=WeddingCosts.parse(row[3]?.v)
      const estimate=WeddingCosts.parse(row[2]?.v)
      const value=Number.isFinite(actual)?money(actual):Number.isFinite(estimate)?'Dự kiến '+money(estimate):'Chưa có giá'
      const b=dashboardButton('','wh-cost-row',()=>open(0,n))
      b.append(el('span','',name),el('b','',value))
      items.push(b)
    })
    if(items.length){
      const more=el('details','wh-past')
      more.append(el('summary','',items.length+' hạng mục chi phí'),...items)
      budget.append(more)
    }
  }
  const footer=el('div','wh-foot')
  footer.append(el('span','','Giờ Việt Nam · '+new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'short'}).format(new Date())),
    action('Cập nhật',reload))
  host.dataset.day=homeDay()
  const details=el('div','app-banner-details')
  details.append(countdown,ring)
  preserveWorkspacePosition(host,()=>{
    banner.replaceChildren(details)
    host.replaceChildren(nav,todo,schedule,budget,footer)
  })
}
