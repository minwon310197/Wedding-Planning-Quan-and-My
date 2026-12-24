// Read only detail rows. Summaries, reference sheets and linked travel rows
// would count the same payments twice.
function expenseSummary(sheet, filter='all', visibleNumbers=null) {
  const empty = () => [null,null,null,null]
  const total = empty()
  const stages = new Map()
  const groups = new Map()
  let unknown = 0
  sheet.rows.forEach((row,index)=>{
    const number=sheet.rowNumbers?.[index] ?? index+1
    if(visibleNumbers && !visibleNumbers.has(number))return
    if (WeddingCosts.phase(number,row) < 0) return
    const stage = WeddingStages.classify(0,row,number)
    if (!stages.has(stage)) stages.set(stage,empty())
    const values = [2,3,4].map(i=>WeddingCosts.parse(row[i]?.v))
    const [,actual,paid] = values
    if (Number.isFinite(actual) && !Number.isFinite(paid)) unknown++
    values.push(Number.isFinite(actual) && Number.isFinite(paid) ? Math.max(0,actual-paid) : null)
    const targets = [total,stages.get(stage)]
    if (filter==='all' || filter===stage) {
      const label = row[0]?.v.trim().replace(/\s+/g,' ') || 'Chưa phân nhóm'
      const key = label.toLocaleLowerCase('vi')
      if (!groups.has(key)) groups.set(key,{label,values:empty()})
      targets.push(groups.get(key).values)
    }
    values.forEach((v,i)=>{
      if (Number.isFinite(v)) for (const target of targets) target[i]=(target[i]??0)+v
    })
  })
  return {total,stages,groups:[...groups.values()],unknown}
}

function renderExpenseDashboard(host,book,back,edit,reload) {
  const sheet=book.sheets[0]
  const el=dashboardElement
  const labels=['Dự kiến','Thực tế','Đã trả','Còn lại']
  const colors={engagement:'#cf759d',shoot:'#75a9d2',bride:'#9b8ac4',groom:'#6fae9b',shared:'#dba660',after:'#8b98ad',other:'#c4bccb'}
  const customColors=['#b5563f','#4a6fb0','#8c8a3a','#7d4f86']
  const number=new Intl.NumberFormat('vi-VN',{maximumFractionDigits:3})
  const money=v=>v===null?'—':number.format(v)+' đ'
  if (sheet?.title!=='Bảng chi tiêu') {
    renderWorkbookFrame(host,back,'Chưa có bảng chi tiêu.',reload)
    return
  }
  const frame=renderWorkbookFrame(host,back)
  frame.classList.add('wc-dashboard')
  const mast=frame.querySelector('.ww-mast')
  mast.querySelector('h1').textContent='Biểu đồ chi phí'
  const actions=el('div','wc-actions')
  actions.append(dashboardButton('Sửa các khoản chi','wc-open',edit),dashboardButton('Làm mới','wc-reload',reload))
  mast.append(actions)
  WeddingStages.use(book.sheets)
  const summary=expenseSummary(sheet)
  const used=Object.keys(WeddingStages.labels).filter(key=>summary.stages.has(key))
  used.filter(key=>!colors[key]).forEach((key,i)=>{colors[key]=customColors[i%customColors.length]})
  const cards=el('div','wc-stats')
  labels.forEach((label,i)=>{
    const card=el('div','wc-stat')
    card.append(el('span','',label),el('strong','',money(summary.total[i])))
    cards.append(card)
  })
  const note=el('p','wc-note','Còn lại chỉ tính khoản có đủ giá thực tế và số đã trả.'+
    (summary.unknown?' '+summary.unknown+' khoản chưa ghi số đã trả.':''))
  const controls=el('div','wc-metric')
  controls.setAttribute('role','group')
  controls.setAttribute('aria-label','Chỉ số cho cả hai biểu đồ')
  const charts=el('div','wc-charts')
  const phases=el('section','wc-phases')
  const groups=el('section','wc-groups')
  const phaseChart=el('div','wc-phase-chart')
  const groupChart=el('div','wc-group-chart')
  const filter=el('select','wc-filter')
  filter.setAttribute('aria-label','Lọc nhóm chi theo giai đoạn')
  filter.append(fieldOption('all','Tất cả giai đoạn'),...used.map(key=>fieldOption(key,WeddingStages.labels[key])))
  const groupHeader=el('div','wc-group-head')
  groupHeader.append(el('h2','','Theo nhóm chi'),filter)
  phases.append(el('h2','','Theo giai đoạn'),phaseChart)
  groups.append(groupHeader,groupChart)
  charts.append(phases,groups)
  frame.append(el('h2','wc-scope','Tổng toàn bộ khoản chi'),cards,note,controls,charts)
  let metric=1
  function line(name,value,color) {
    const label=el('div','wc-line')
    const title=el('span','',name)
    if(color)title.style.setProperty('--dot',color)
    label.append(title,el('b','',money(value)))
    return label
  }
  function drawGroups() {
    const data=expenseSummary(sheet,filter.value).groups
      .filter(g=>g.values[metric]!==null)
      .sort((a,b)=>b.values[metric]-a.values[metric])
    groupChart.replaceChildren()
    if (!data.length) {
      groupChart.append(el('p','wc-note','Chưa có số liệu cho lựa chọn này.'))
      return
    }
    const max=Math.max(...data.map(g=>Math.abs(g.values[metric]))) || 1
    for (const g of data) {
      const v=g.values[metric]
      const track=el('div','wc-track')
      const bar=el('div','wc-bar')
      bar.style.width=(Math.abs(v)/max*100)+'%'
      if(v<0)bar.style.background=colors.shoot
      track.append(bar)
      groupChart.append(line(g.label,v),track)
    }
  }
  function draw(i) {
    metric=i
    Array.from(controls.children).forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
    const ring=el('div','wc-ring')
    const center=el('div','wc-center')
    center.append(el('span','',labels[i]),el('strong','',money(summary.total[i])))
    ring.append(center)
    const values=used.map(key=>summary.stages.get(key)[i])
    let end=0
    if(summary.total[i]>0 && values.every(v=>v>=0)){
      const stops=values.map((v,j)=>{
        const start=end
        end+=100*(v??0)/summary.total[i]
        return colors[used[j]]+' '+start+'% '+end+'%'
      })
      ring.style.background='conic-gradient('+stops.join(',')+')'
    }
    phaseChart.replaceChildren(ring)
    values.forEach((v,j)=>phaseChart.append(line(WeddingStages.labels[used[j]],v,colors[used[j]])))
    drawGroups()
  }
  labels.forEach((label,i)=>controls.append(dashboardButton(label,'',()=>draw(i))))
  filter.addEventListener('change',drawGroups)
  draw(metric)
}

const ExpenseList = (() => {
  const el=(...args)=>dashboardElement(...args)
  const parse=value=>{const n=WeddingCosts.parse(value);return Number.isFinite(n)?n:null}
  const money=value=>value===null?'—':value.toLocaleString('vi-VN')+' đ'
  const amounts=row=>[2,3,4].map(i=>parse(row[i]?.v))
  const text=(row,i)=>row[i]?.v?.trim() || ''
  const filters=[
    ['all','Tất cả',()=>true],
    ['owe','Cần trả',row=>{const [,actual,paid]=amounts(row);return actual!==null&&(paid??0)<actual}],
    ['paid','Đã trả đủ',row=>WeddingCosts.status(row)==='Đã trả đủ'],
    ['plan','Chưa có giá thực tế',row=>amounts(row)[1]===null]
  ]
  const arrangements=[['phase','Theo giai đoạn'],['group','Theo nhóm chi'],['status','Theo tình trạng'],['payer','Theo người chi trả'],['manual','Thứ tự tự sắp xếp']]
  const matches=(row,key)=>filters.find(([name])=>name===key)[2](row)
  // The stored status keeps its spreadsheet wording. Zero paid reads better as unpaid here.
  function label(row) {
    const status=WeddingCosts.status(row)
    if(status==='Đã trả một phần'&&!amounts(row)[2])return 'Chưa trả'
    return {'Chỉ có dự kiến':'Mới dự kiến','Chưa rõ đã trả':'Chưa ghi đã trả'}[status] ?? status
  }
  function overview(sheet,host,choice,refresh,entries=null) {
    // Active filters narrow the totals to the rows on screen.
    const {total,unknown}=expenseSummary(sheet,'all',entries&&new Set(entries.map(entry=>entry.number)))
    const board=el('section','view-summary cost-summary')
    const cards=el('div','cost-kpis')
    ;['Dự kiến','Thực tế','Đã trả','Còn lại'].forEach((name,i)=>{
      const card=el('div')
      card.append(el('span','',name),el('strong','',money(total[i])))
      cards.append(card)
    })
    board.append(cards)
    if(total[1]>0){
      const progress=el('progress')
      progress.max=total[1]
      progress.value=Math.min(total[1],total[2]??0)
      progress.setAttribute('aria-label','Đã trả so với chi phí thực tế')
      board.append(progress)
    }
    if(entries)board.prepend(el('small','','Tổng '+entries.length+' khoản đang lọc'))
    if(unknown)board.append(el('small','',unknown+' khoản chưa ghi số đã trả nên chưa tính vào Còn lại.'))
    const rows=sheet.rows.filter((row,i)=>WeddingCosts.phase(sheet.rowNumbers[i],row)>=0)
    host.replaceChildren(board,filterChips('Lọc chi phí',filters.map(([key,name,test])=>[key,name,rows.filter(test).length]),
      choice.pay,key=>{choice.pay=key;refresh()}))
  }
  function sections(entries,arrange) {
    const names=WeddingStages.labels
    const phase=({number,row})=>WeddingStages.classify(0,row,number)
    const keyOf={phase,group:({row})=>text(row,0).replace(/\s+/g,' ')||'Chưa phân nhóm',status:({row})=>label(row),
      payer:({row})=>text(row,8)||'Chưa ghi người chi trả'}[arrange]
    const groups=collectGroups(entries,keyOf,key=>arrange==='phase'?names[key]:key)
    if(arrange==='phase')groups.sort((a,b)=>Object.keys(names).indexOf(a.key)-Object.keys(names).indexOf(b.key))
    for(const group of groups){
      let cost=null, left=null
      for(const {row} of group.items){
        const [plan,actual,paid]=amounts(row)
        if((actual??plan)!==null)cost=(cost??0)+(actual??plan)
        if(actual!==null&&paid!==null)left=(left??0)+Math.max(0,actual-paid)
      }
      group.meta=money(cost)+(left?' · còn '+money(left):'')
    }
    return groups
  }
  function list(entries,{edit,reorder,inline,pay,arrange,expanded,select,allEntries=entries,force}) {
    const root=el('div','wp-list')
    const manual=arrange==='manual'
    if(manual)root.append(el('p','wt-order-hint','Kéo tay nắm hoặc dùng nút lên, xuống để đổi thứ tự.'))
    function card(entry) {
      const {row,number,index}=entry
      const [plan,actual,paid]=amounts(row)
      const title=text(row,1)||text(row,0)||'Chưa đặt tên'
      const card=el('article','wp-entry'+(expanded.has(number)?' is-open':''))
      card.dataset.number=number
      if(manual&&entry.movable){
        const group=allEntries.filter(item=>item.movable && item.section===entry.section)
        card.append(WeddingTasks.orderControl(root,card,group,entry,title,reorder))
      }
      // Phones expand the amounts in place. Wider screens already show them.
      const main=dashboardButton('','wp-main',()=>{
        if(!narrowView.matches)return edit(index)
        const open=card.classList.toggle('is-open')
        open?expanded.add(number):expanded.delete(number)
        main.setAttribute('aria-expanded',String(open))
      })
      if(narrowView.matches)main.setAttribute('aria-expanded',String(expanded.has(number)))
      const status=label(row)
      const tag=el('span','wp-status',status)
      tag.dataset.tone={'Đã trả đủ':'done','Đã trả một phần':'doing','Chưa trả':'late','Chưa ghi đã trả':'late'}[status] ?? ''
      const meta=el('span','wt-meta')
      meta.append(tag)
      if(arrange!=='group'&&text(row,0))meta.append(el('span','',text(row,0)))
      if(arrange!=='phase'&&!manual)meta.append(el('span','',WeddingStages.labels[WeddingStages.classify(0,row,number)]))
      const deadline=WeddingCosts.phase(number,row)>0?text(row,6):row[6]?.hold
      if(deadline)meta.append(el('span','','Hạn '+deadline))
      const copy=el('span','wp-copy')
      copy.append(el('strong','wp-title',title),meta)
      const brief=el('span','wp-brief')
      brief.append(el('b','',money(actual??plan)))
      if(actual!==null&&paid!==null&&paid<actual)brief.append(el('small','','còn '+money(actual-paid)))
      else if(actual===null&&plan!==null)brief.append(el('small','','dự kiến'))
      main.append(copy,brief)
      card.append(main)
      const values=el('div','wp-amounts')
      ;['Dự kiến','Thực tế','Đã trả','Còn lại'].forEach((name,i)=>{
        const block=el('label')
        block.append(el('span','',name))
        if(i<3&&!WeddingCosts.computed(0,number,i+3,row)){
          const input=el('input','app-inline-cost')
          input.inputMode='text'
          input.value=text(row,i+2)
          input.placeholder='VD: 12tr'
          input.setAttribute('aria-label',name+' · '+title)
          input.onfocus=()=>input.select()
          input.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();input.blur()}}
          input.onchange=()=>inline(index,i+2,input.value,input)
          block.append(input)
        }else block.append(el('b','',money(parse(row[i+2]?.v) ?? (i===3&&actual!==null&&paid!==null?actual-paid:null))))
        values.append(block)
      })
      const actions=el('div','wp-actions')
      if(actual!==null&&(paid??0)<actual)actions.append(dashboardButton('Trả đủ','wp-pay',event=>pay(index,event.currentTarget)))
      const open=dashboardButton('Sửa','wp-edit',()=>edit(index))
      open.setAttribute('aria-label','Sửa '+title)
      actions.append(open)
      card.append(values,actions)
      const names={7:'Phụ trách',8:'Chi trả',9:'Số cũ'}
      const note=[text(row,10),...Object.entries(names).map(([i,name])=>text(row,i)&&name+': '+text(row,i)),...row.map(cell=>cell.n)].filter(Boolean).join(' · ')
      if(note){
        const button=dashboardButton(note,'view-note',()=>button.setAttribute('aria-expanded',String(button.classList.toggle('is-open'))))
        button.setAttribute('aria-expanded','false')
        card.append(button)
      }
      for(const cell of row){
        const url=workbookLink(cell.h)
        if(!url)continue
        const link=el('a','view-link',(cell.v||'Mở liên kết')+' ↗')
        link.href=url
        link.target='_blank'
        link.rel='noopener noreferrer'
        card.append(link)
      }
      if(select)WeddingBatch.pickCard(card,number,title,select)
      return card
    }
    if(manual)root.append(...entries.map(card))
    else root.append(groupedSections('costs-'+arrange,sections(entries,arrange),{limit:narrowView.matches?12:24,force,render:card,lead:select&&(group=>WeddingBatch.pickGroup(group,select))}))
    return root
  }
  return {matches,overview,list,arrangements}
})()
