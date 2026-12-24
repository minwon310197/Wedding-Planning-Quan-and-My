const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const context=vm.createContext({dashboardElement(){}})
for (const file of ['tasks.js','costs.js']) vm.runInContext(fs.readFileSync(file,'utf8'),context)
const {WeddingTasks:tasks,WeddingCosts:costs}=vm.runInContext('({WeddingTasks,WeddingCosts})',context)
test('complete, reload, filter and undo retain status, notes and group counts',()=>{
  const row=[{v:'1'},{v:'Nhóm A'},{v:'Việc'}, {v:''},{v:''},{v:'Cần xác nhận',n:'Giữ nguyên'}]
  const original=structuredClone(row)
  tasks.toggle(row,true)
  const book=JSON.parse(JSON.stringify({rowNumbers:[5,6,46],rows:[[],row,[{v:'2'},{v:'Nhóm A'}]]}))
  const summary=tasks.summary(book)
  assert.equal(summary.total,2)
  assert.equal(summary.completed,1)
  assert.equal(summary.groups.get('Nhóm A').completed,1)
  assert.equal(tasks.matches(row,{mode:'todo'}),false)
  assert.equal(tasks.matches(row,{mode:'done',group:'Nhóm A'}),true)
  tasks.toggle(book.rows[1],false)
  assert.deepEqual(book.rows[1],original)
})
test('numeric travel milestones do not become trip expenses',()=>{
  const trip={rowNumbers:[61,62,63],rows:[[{v:'Tổng'}],[{v:'Ngày',kind:'event'},{v:'2027'}],[{v:'Xe'},{v:'300'}]]}
  costs.calculate([{rows:[],rowNumbers:[]},trip],1)
  assert.equal(trip.rows[0][1].v,'300 đ')
})
test('reordering preserves source identities and metadata and persists sequential ordinals',()=>{
  const sheet={rowNumbers:[1,5,6,46,9],rows:[[{v:'Tiêu đề'}],[{v:'STT',header:true}],
    [{v:'7',dueRule:{anchor:'bride'}},{v:'A'},{v:'Một'}],
    [{v:'2',milestone:'groom'},{v:'B'},{v:'Hai'}],
    [{v:'99'},{v:'A'},{v:'Ba'}]]}
  assert.equal(tasks.move(sheet,9,6,false),true)
  const loaded=JSON.parse(JSON.stringify(sheet))
  assert.deepEqual(loaded.rowNumbers,[1,5,9,6,46])
  assert.deepEqual(loaded.rows.slice(2).map(row=>row[0].v),['1','2','3'])
  assert.equal(loaded.rows[3][0].dueRule.anchor,'bride')
  assert.equal(loaded.rows[4][0].milestone,'groom')
  assert.equal(tasks.move(loaded,9,46,true),true)
  assert.deepEqual(loaded.rowNumbers,[1,5,6,46,9])
  assert.equal(tasks.move(loaded,1,6,false),false)
})
test('moving a general workbook row preserves the original coordinates and cell values',()=>{
  const sheet={rowNumbers:[4,5,6,7],rows:[[{v:'Nhóm',header:true}],[{v:'Chi A'}],[{v:'Chi B',n:'Ghi chú'}],[{v:'Tổng',total:true}]]}
  assert.equal(tasks.moveRows(sheet,6,5,false),true)
  assert.deepEqual(sheet.rowNumbers,[4,6,5,7])
  assert.equal(sheet.rows[1][0].n,'Ghi chú')
  assert.equal(sheet.rows[3][0].total,true)
})
test('timeline reordering keeps structural rows in place and carries row identities and date rules',()=>{
  const sheet={rowNumbers:[4,7,34,35,50,70],rows:[[{v:'Chuyến bay',header:true}],
    [{v:'Điểm đi'}],[{v:'Ngày A',dueRule:{anchor:'bride'}}],[{v:'Ngày B'}],
    [{v:'Chi phí',total:true}],[{v:'Ngày C',kind:'event'}]]}
  assert.equal(tasks.moveSlots(sheet,[34,35,70],70,34,false),true)
  assert.deepEqual(sheet.rowNumbers,[4,7,70,34,50,35])
  assert.equal(sheet.rows[3][0].dueRule.anchor,'bride')
  assert.equal(sheet.rows[4][0].total,true)
  assert.equal(sheet.rows[2][0].manualTimeline,true)
  assert.equal(tasks.moveSlots(sheet,[34,999],34,999,false),false)
})
