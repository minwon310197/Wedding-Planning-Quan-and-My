// Stable source coordinates are used only when a record has no explicit milestone.
const WeddingStages=(()=>{
  const builtIn={all:'Tất cả',engagement:'Đính hôn',shoot:'Pre-wedding',bride:'Đám cưới - Nhà gái',groom:'Đám cưới - Nhà trai',shared:'Đám cưới - Chung',after:'Sau cưới'}
  const NEW='\u0001'
  const labels={}
  use()
  const clean=name=>String(name??'').trim().replace(/\s+/g,' ')
  // Custom stages live on the cost sheet, so costs and tasks share one list.
  function custom(sheets){
    const saved=sheets?.[0]?.stages
    return Array.isArray(saved)?saved.filter(item=>typeof item?.key==='string'&&typeof item.name==='string'&&!Object.hasOwn(builtIn,item.key)):[]
  }
  function use(sheets){
    for(const key of Object.keys(labels))delete labels[key]
    Object.assign(labels,builtIn)
    for(const {key,name} of custom(sheets))labels[key]=name
    labels.other='Chưa phân loại'
  }
  function find(sheets,name){
    const same=value=>clean(value).toLocaleLowerCase('vi')===clean(name).toLocaleLowerCase('vi')
    return [...Object.entries({...builtIn,other:'Chưa phân loại'}),...custom(sheets).map(item=>[item.key,item.name])]
      .find(([key,label])=>key!=='all'&&same(label))?.[0]
  }
  // These functions change the given copy of the workbook.
  function add(sheets,name){
    name=clean(name)
    if(!name)throw Error('Nhập tên giai đoạn mới.')
    const existing=find(sheets,name)
    if(existing)return existing
    const key='x'+Date.now().toString(36)+custom(sheets).length
    sheets[0].stages=[...custom(sheets),{key,name}]
    return key
  }
  function rename(sheets,key,name){
    name=clean(name)
    if(!name)throw Error('Nhập tên giai đoạn.')
    if((find(sheets,name)??key)!==key)throw Error('Đã có giai đoạn tên “'+name+'”.')
    sheets[0].stages=custom(sheets).map(item=>item.key===key?{key,name}:item)
  }
  function tagged(sheets,key){
    return sheets.slice(0,4).map(sheet=>sheet.rowNumbers.filter((_,i)=>sheet.rows[i][0]?.milestone===key))
  }
  function remove(sheets,key){
    tagged(sheets,key).forEach((numbers,i)=>numbers.forEach(number=>assign(sheets,i,number,'other')))
    sheets[0].stages=custom(sheets).filter(item=>item.key!==key)
  }
  function assign(sheets,i,number,key){
    const sheet=sheets[i]
    const row=sheet.rows[sheet.rowNumbers.indexOf(number)]
    const before=i===0?WeddingCosts.phase(number,row):-1
    row[0].milestone=key
    if(before<0)return
    const after=WeddingCosts.phase(number,row)
    // Tabs opened before this release read only the block number.
    row[0].phase=after
    if(before===after)return
    // Engagement rows show a calculated status where other rows keep a deadline.
    if((before===0||after===0) && number!==6){
      while(row.length<7)row.push({v:''})
      const cell=row[6]
      if(after===0 && cell.v.trim())cell.hold=cell.v
      cell.v=before===0?cell.hold||'':''
      if(before===0)delete cell.hold
    }
    WeddingCosts.relocate(sheet,number)
  }
  const suggestions={
    engagement:[
      ['Trước lễ','Chốt lễ vật và người nhận tráp'],['Ngày lễ','Kiểm tra giờ khởi hành và người đón'],['Sau lễ','Đối chiếu chi phí đính hôn']
    ],
    shoot:[
      ['Trước buổi chụp','Chốt studio, địa điểm và trang phục'],['Ngày chụp','Kiểm tra phụ kiện và lịch di chuyển'],['Sau buổi chụp','Chọn ảnh, duyệt album và hẹn ngày nhận']
    ],
    shared:[
      ['Trước 2–3 tháng','Chốt ngân sách và hợp đồng dịch vụ'],['Trước 1 tháng','Gửi thiệp và xác nhận khách mời'],['Tuần cuối','Rà soát sơ đồ bàn và thực đơn']
    ],
    bride:[
      ['Trước 1 tháng','Chốt trang trí gia tiên và tiệc nhà gái'],['Tuần cuối','Xác nhận chỗ ở và xe đón đoàn nhà trai'],['Ngày cưới','Kiểm tra giờ trang điểm và đón đoàn']
    ],
    groom:[
      ['Trước 1 tháng','Chốt địa điểm tiệc và chương trình nhà trai'],['Tuần cuối','Xác nhận xe, lễ vật và người đi rước dâu'],['Ngày cưới','Kiểm tra giờ rước dâu và đón khách']
    ],
    after:[
      ['Sau tiệc','Kiểm tra đồ cá nhân và hoàn trả đồ thuê'],['Tuần đầu','Đối chiếu các khoản thanh toán còn lại'],['Sau khi nhận ảnh','Gửi lời cảm ơn và chia sẻ ảnh cưới']
    ]
  }
  function classify(i,row,n){
    const tag=row[0]?.milestone
    if(tag && tag!=='all' && Object.hasOwn(labels,tag))return tag
    if(i===0){
      const p=WeddingCosts.phase(n,row)
      if(p===0)return 'engagement'
      if(p===1)return 'shoot'
      if(p!==2)return 'other'
      const group=row[0]?.v.trim().toLowerCase() || ''
      return group.startsWith('nhà gái')?'bride':group.startsWith('nhà trai')?'groom':'shared'
    }
    if(i===2)return n<=45?'engagement':'other'
    if(i===1)return n<=61?'engagement':'other'
    const title=row[0]?.v.toLowerCase() || ''
    return title.includes('nhà gái')?'bride':title.includes('nhà trai')?'groom':'shared'
  }
  function subset(sheet,i,key){
    if(key==='all')return sheet
    const out={...sheet,rows:[],rowNumbers:[]}
    sheet.rows.forEach((row,index)=>{
      const n=sheet.rowNumbers[index]
      if(n<=[0,33,5,4][i]||classify(i,row,n)===key){
        out.rows.push(row)
        out.rowNumbers.push(n)
      }
    })
    return out
  }
  function fill(node,value,all=''){
    node.replaceChildren(...Object.entries(labels).filter(([key])=>all||key!=='all')
      .map(([key,name])=>fieldOption(key,key==='all'?all:name)))
    node.value=Object.hasOwn(labels,value)?value:all?'all':'other'
  }
  function picker(value,all=''){
    const node=dashboardElement('select','wh-picker')
    node.setAttribute('aria-label','Giai đoạn kế hoạch')
    fill(node,value,all)
    return node
  }
  // A picker for editors. Its last option names a new stage.
  function field(value){
    const select=picker(value)
    const name=dashboardElement('input','stage-name')
    name.maxLength=40
    name.placeholder='VD: Tiệc báo hỷ'
    name.setAttribute('aria-label','Tên giai đoạn mới')
    name.hidden=true
    select.append(fieldOption(NEW,'＋ Thêm giai đoạn…'))
    select.addEventListener('change',()=>{
      name.hidden=select.value!==NEW
      if(!name.hidden)name.focus()
    })
    return {select,name,
      missing:()=>select.value===NEW && !clean(name.value),
      resolve:sheets=>select.value===NEW?add(sheets,name.value):select.value}
  }
  return {labels,suggestions,use,custom,add,rename,remove,tagged,assign,classify,subset,fill,picker,field}
})()
