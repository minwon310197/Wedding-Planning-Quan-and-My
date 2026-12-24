// Bulk edits for the cost and task lists, and the stage manager.
const WeddingBatch=(()=>{
  const el=(...args)=>dashboardElement(...args)
  const KEEP='', OTHER='\u0001', CLEAR='\u0002'
  const columns={0:{group:0,owner:7,payer:8,note:10},2:{group:1,owner:3,note:6}}

  // Returns a changed copy. Amounts that cannot be set are counted, not guessed.
  function apply(sheets,active,numbers,changes){
    const next=structuredClone(sheets), sheet=next[active]
    const stage=changes.newStage?WeddingStages.add(next,changes.newStage):changes.stage
    let skipped=0
    for(const number of numbers){
      const row=sheet.rows[sheet.rowNumbers.indexOf(number)]
      if(!row)continue
      const set=(i,v)=>{
        while(row.length<=i)row.push({v:''})
        row[i].v=v
      }
      // Imported costs take their stage from the group name. Pin it before the name changes.
      if(stage || active===0 && changes.group!==undefined)
        WeddingStages.assign(next,active,number,stage||WeddingStages.classify(active,row,number))
      for(const key of ['group','owner','payer'])if(changes[key]!==undefined)set(columns[active][key],changes[key])
      const noteColumn=columns[active].note, note=row[noteColumn]?.v.trim() || ''
      if(changes.note && !note.includes(changes.note))set(noteColumn,[note,changes.note].filter(Boolean).join(', '))
      if(active===2){
        if(changes.due!==undefined)set(4,changes.due)
        if(changes.status!==undefined){
          set(5,row[5]?.v ?? '')
          if(WeddingTasks.done([,,,,,{v:changes.status}]))WeddingTasks.toggle(row,true)
          else{
            row[5].v=changes.status
            delete row[5].beforeDone
          }
        }
        continue
      }
      if(changes.due!==undefined){
        if(WeddingCosts.phase(number,row)===0 && number!==6){
          set(6,row[6]?.v ?? '')
          if(changes.due)row[6].hold=changes.due
          else delete row[6].hold
        }else set(6,changes.due)
      }
      const read=i=>{const n=WeddingCosts.parse(row[i]?.v);return Number.isFinite(n)?n:undefined}
      for(const [key,i] of [['plan',2],['actual',3],['paid',4]]){
        if(changes[key]===undefined)continue
        const value=changes[key]==='plan'?read(2):changes[key]==='actual'?read(3):changes[key]
        if(value===undefined || WeddingCosts.computed(0,number,i+1,row))skipped++
        else set(i,WeddingCosts.money(value))
      }
    }
    return {sheets:next,skipped}
  }

  function remove(sheets,active,numbers){
    const next=structuredClone(sheets), sheet=next[active], gone=new Set(numbers)
    sheet.rows=sheet.rows.filter((_,i)=>!gone.has(sheet.rowNumbers[i]))
    sheet.rowNumbers=sheet.rowNumbers.filter(number=>!gone.has(number))
    return next
  }

  // Undo puts the old records back in their old positions and keeps later edits elsewhere.
  function restore(before,after,active,numbers,current){
    const old=before[active], done=after[active], restored=structuredClone(current), sheet=restored[active]
    const content=row=>JSON.stringify(active===2?[row[0]?.milestone,...row.slice(1)]:row)
    const moving=new Set(numbers)
    for(const number of numbers){
      const now=sheet.rowNumbers.indexOf(number), saved=done.rowNumbers.indexOf(number)
      if(now>=0!==saved>=0 || now>=0 && content(sheet.rows[now])!==content(done.rows[saved]))
        throw Error('Có mục vừa được sửa tiếp nên không thể hoàn tác.')
    }
    sheet.rows=sheet.rows.filter((_,i)=>!moving.has(sheet.rowNumbers[i]))
    sheet.rowNumbers=sheet.rowNumbers.filter(number=>!moving.has(number))
    old.rowNumbers.forEach((number,i)=>{
      if(!moving.has(number))return
      const previous=sheet.rowNumbers.indexOf(old.rowNumbers[i-1])
      const next=sheet.rowNumbers.indexOf(old.rowNumbers[i+1])
      const at=previous>=0?previous+1:next>=0?next:Math.min(i,sheet.rows.length)
      sheet.rows.splice(at,0,structuredClone(old.rows[i]))
      sheet.rowNumbers.splice(at,0,number)
    })
    return restored
  }

  function pickCard(card,number,name,select){
    // The whole card is the target, so its own controls rest while picking.
    for(const child of card.children)child.inert=true
    const label=el('label','batch-check')
    const box=el('input')
    box.type='checkbox'
    box.setAttribute('aria-label','Chọn '+name)
    label.append(box)
    card.prepend(label)
    card.classList.add('is-pickable')
    card.pick=()=>{
      box.checked=select.has(number)
      card.classList.toggle('is-picked',box.checked)
    }
    box.onchange=()=>select.set([number],box.checked)
    card.onclick=event=>{if(!label.contains(event.target))select.set([number],!select.has(number))}
    card.pick()
  }
  function pickGroup(group,select){
    const numbers=group.items.map(item=>item.number)
    const button=dashboardButton('','batch-group',()=>select.set(numbers,!numbers.every(select.has)))
    button.pick=()=>{button.textContent=(numbers.every(select.has)?'Bỏ chọn nhóm':'Chọn cả nhóm')+' ('+numbers.length+')'}
    button.pick()
    return button
  }

  function shell(title,context){
    const dialog=el('dialog','ww-editor ws-form slide-editor batch-editor')
    const heading=el('h2','',title)
    heading.id='batch-title'
    heading.tabIndex=-1
    dialog.setAttribute('aria-labelledby',heading.id)
    const form=el('form','ww-edit-form')
    const fields=el('fieldset','ww-edit-fields')
    const error=el('p','ww-edit-error')
    error.setAttribute('role','alert')
    const actions=el('div','ww-edit-actions')
    form.append(fields,error,actions)
    dialog.append(heading,el('p','ww-editor-context',context),form)
    return {dialog,heading,form,fields,error,actions}
  }

  // Each field starts at "Giữ nguyên". Only fields the user changes are applied.
  function choice(title,options,{input,current,wide}={}){
    const label=el('label',wide?'':'is-half',title)
    const select=el('select')
    select.setAttribute('aria-label',title)
    const values=current && new Set(current)
    const keep=!values?'Giữ nguyên':values.size>1?'Giữ nguyên (nhiều giá trị)':'Giữ nguyên ('+([...values][0]||'đang trống')+')'
    select.append(fieldOption(KEEP,keep),...options.map(option=>Array.isArray(option)?fieldOption(...option):fieldOption(option)))
    label.append(select)
    if(input){
      input.hidden=true
      input.setAttribute('aria-label',title+' mới')
      label.append(input)
      select.addEventListener('change',()=>{
        input.hidden=select.value!==OTHER
        if(!input.hidden)input.focus()
      })
    }
    return {label,select,input,read:()=>select.value===KEEP?undefined:select.value===CLEAR?'':select.value}
  }
  const textInput=placeholder=>Object.assign(el('input'),{maxLength:200,placeholder})
  const fail=(message,field)=>{throw Object.assign(Error(message),{field})}

  function open({sheets,active,numbers,save}){
    const costs=active===0, noun=costs?'khoản chi':'việc'
    const sheet=sheets[active]
    const rows=numbers.map(number=>sheet.rows[sheet.rowNumbers.indexOf(number)])
    const {dialog,heading,form,fields,error,actions}=shell('Sửa hàng loạt','Áp dụng cho '+numbers.length+' '+noun+' đã chọn. Mục “Giữ nguyên” không thay đổi.')
    const text=i=>rows.map(row=>row[i]?.v.trim()||'')
    const used=i=>sheet.rows.filter((row,j)=>costs?WeddingCosts.phase(sheet.rowNumbers[j],row)>=0:sheet.rowNumbers[j]>5)
      .map(row=>row[i]?.v.trim()).filter(Boolean)
    const named=(title,i,presets,clear=true)=>choice(title,[...new Set([...presets,...used(i)]),
      [OTHER,'＋ Nhập mục khác…'],...(clear?[[CLEAR,'Để trống']]:[])],{input:textInput('Nhập nội dung'),current:text(i)})
    const column=columns[active]
    const items={}
    items.stage=choice('Giai đoạn',[...Object.entries(WeddingStages.labels).filter(([key])=>key!=='all'),[OTHER,'＋ Thêm giai đoạn…']],{
      input:Object.assign(textInput('VD: Tiệc báo hỷ'),{maxLength:40}),
      current:rows.map((row,i)=>WeddingStages.labels[WeddingStages.classify(active,row,numbers[i])])})
    items.group=named(costs?'Nhóm chi':'Nhóm việc',column.group,costs?weddingPresets.costGroup:weddingPresets.taskGroup)
    if(!costs)items.status=choice('Trạng thái',weddingPresets.taskStatus,{current:text(5)})
    items.owner=named('Phụ trách',column.owner,weddingPresets.owner)
    if(costs)items.payer=named('Người chi trả',column.payer,weddingPresets.owner)
    const date=el('input')
    date.type='date'
    items.due=choice(costs?'Hạn thanh toán':'Hạn',[[OTHER,'Chọn ngày…'],[CLEAR,'Xóa hạn']],{input:date})
    if(costs){
      const amount=()=>Object.assign(textInput('VD: 12tr'),{inputMode:'text'})
      items.plan=choice('Dự kiến',[[OTHER,'Nhập số tiền…'],[CLEAR,'Để trống']],{input:amount()})
      items.actual=choice('Thực tế',[['plan','Lấy theo Dự kiến'],[OTHER,'Nhập số tiền…'],[CLEAR,'Để trống']],{input:amount()})
      items.paid=choice('Đã trả',[['actual','Trả đủ theo Thực tế'],['0','Chưa trả (0 đ)'],[OTHER,'Nhập số tiền…'],[CLEAR,'Để trống']],{input:amount()})
    }
    const noteLabel=el('label','','Thêm vào ghi chú')
    const note=el('textarea')
    note.rows=2
    note.maxLength=2000
    note.placeholder='Nối vào sau ghi chú đang có'
    noteLabel.append(note)
    fields.append(...Object.values(items).map(item=>item.label),noteLabel)
    const linked=!costs && rows.filter(row=>row[0]?.dueRule && !row[0].dueRule.manual).length
    if(linked)fields.append(el('small','',linked+' việc có hạn tự tính. Hạn sẽ dời theo khi giai đoạn mới có ngày mốc.'))

    function read(){
      const changes={}
      for(const [key,item] of Object.entries(items)){
        const value=item.read()
        if(value===undefined)continue
        const money=['plan','actual','paid'].includes(key)
        if(value!==OTHER){
          changes[key]=money?value===''?null:value==='0'?0:value:value
          continue
        }
        const typed=item.input.value.trim().replace(/\s+/g,' ')
        if(!typed)fail(key==='due'?'Chọn ngày cần đặt.':'Nhập nội dung mới hoặc chọn “Giữ nguyên”.',item.input)
        if(money){
          const parsed=WeddingCosts.parse(WeddingCosts.shorthand(typed))
          if(!Number.isFinite(parsed)||parsed<0)fail('Nhập số tiền hợp lệ, ví dụ 12tr, 500k hoặc 1.500.000.',item.input)
          changes[key]=parsed
        }else if(key==='due')changes.due=typed.split('-').reverse().join('/')
        else if(key==='stage')changes.newStage=typed
        else changes[key]=typed
      }
      if(note.value.trim())changes.note=note.value.trim()
      if(!Object.keys(changes).length)fail('Chọn ít nhất một mục cần đổi.',items.stage.select)
      return changes
    }
    const cancel=dashboardButton('Hủy','wd-back',()=>dialog.close())
    const submit=el('button','ww-primary','Áp dụng cho '+numbers.length+' '+noun)
    submit.type='submit'
    actions.append(cancel,submit)
    let busy=false
    form.addEventListener('submit',async event=>{
      event.preventDefault()
      if(busy)return
      error.textContent=''
      try{
        const changes=read()
        busy=fields.disabled=submit.disabled=cancel.disabled=true
        await save(changes)
        dialog.close()
      }catch(failure){
        busy=fields.disabled=submit.disabled=cancel.disabled=false
        error.textContent=failure.message
        failure.field?.focus()
      }
    })
    dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault()})
    return {dialog,heading}
  }

  // `current` returns the open workbook. `save` stores a changed copy and shows it.
  function manageStages({current,save}){
    const {dialog,heading,form,fields,error,actions}=shell('Quản lý giai đoạn','Dùng chung cho chi phí, việc cần làm và lịch.')
    let busy=false
    async function change(action){
      if(busy)return
      error.textContent=''
      busy=fields.disabled=true
      try{
        const next=structuredClone(current())
        action(next)
        await save(next)
      }catch(failure){error.textContent=failure.message}
      finally{busy=fields.disabled=false}
    }
    function usage(sheets,key){
      const count=(i,first)=>sheets[i].rows.filter((row,j)=>{
        const number=sheets[i].rowNumbers[j]
        return (i===0?WeddingCosts.phase(number,row)>=0:number>first) && WeddingStages.classify(i,row,number)===key
      }).length
      return count(0)+' khoản chi · '+count(2,5)+' việc'
    }
    function draw(){
      const sheets=current()
      WeddingStages.use(sheets)
      const own=new Set(WeddingStages.custom(sheets).map(item=>item.key))
      const list=el('ul','stage-list')
      for(const [key,name] of Object.entries(WeddingStages.labels)){
        if(key==='all')continue
        const line=el('li')
        if(own.has(key)){
          const input=Object.assign(el('input'),{value:name,maxLength:40})
          input.setAttribute('aria-label','Tên giai đoạn '+name)
          input.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();input.blur()}}
          input.onchange=async()=>{
            await change(next=>WeddingStages.rename(next,key,input.value))
            if(error.textContent)input.value=name
            else draw()
          }
          const remove=dashboardButton('Xóa','ww-danger',async()=>{
            const total=WeddingStages.tagged(current(),key).flat().length
            if(!confirm('Xóa giai đoạn “'+name+'”?'+(total?' '+total+' mục trong đó sẽ chuyển sang “Chưa phân loại”.':'')))return
            await change(next=>WeddingStages.remove(next,key))
            draw()
          })
          remove.setAttribute('aria-label','Xóa giai đoạn '+name)
          line.append(input,el('small','',usage(sheets,key)),remove)
        }else line.append(el('strong','',name),el('small','',usage(sheets,key)))
        list.append(line)
      }
      const adding=el('div','stage-add')
      const input=Object.assign(el('input'),{maxLength:40,placeholder:'VD: Tiệc báo hỷ'})
      input.setAttribute('aria-label','Tên giai đoạn mới')
      const button=el('button','ww-primary','+ Thêm')
      button.type='submit'
      adding.append(input,button)
      form.onsubmit=async event=>{
        event.preventDefault()
        const name=input.value
        let exists=false
        await change(next=>{
          const before=WeddingStages.custom(next).length
          WeddingStages.add(next,name)
          exists=WeddingStages.custom(next).length===before
          if(exists)throw Error('Đã có giai đoạn này.')
        })
        if(!error.textContent)draw()
        fields.querySelector('.stage-add input').focus()
      }
      fields.replaceChildren(list,adding)
    }
    actions.append(dashboardButton('Đóng','wd-back',()=>dialog.close()))
    dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault()})
    draw()
    return {dialog,heading}
  }
  return {apply,remove,restore,pickCard,pickGroup,open,manageStages}
})()
