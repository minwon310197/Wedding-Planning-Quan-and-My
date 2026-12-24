const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const {readFileSync} = require('node:fs')

const context = vm.createContext({dashboardElement() {}})
for (const file of ['tasks.js', 'home-dates.js']) {
  vm.runInContext(readFileSync(file, 'utf8'), context)
}
const agenda = vm.runInContext('weddingAgenda', context)
const cell = value => typeof value === 'string' ? {v: value} : value
const sheet = (title, entries) => ({
  title,
  rows: entries.map(([, ...values]) => values.map(cell)),
  rowNumbers: entries.map(([number]) => number)
})

test('uses the Vietnam calendar day and combines sorted travel and ceremony rows', () => {
  const book = [null,
    sheet('Lịch trình 2028', [
      [34, '27/02', '23:30 • Mốc cũ'],
      [35, '28/02', '09:30 • Đi sân bay'],
      [36, '28/02', 'Khoảng 04:30 • Đến sân bay', 'Giờ dự kiến'],
      [55, '28/02', 'Chi phí'],
      [62, {v: '29/02/2028', kind: 'event'}, 'Mốc thêm'],
      [63, '29/02/2028', 'Khoản chi thêm']
    ]),
    null,
    sheet('Lịch cưới 2028', [
      [5, 'Tiệc cưới', '', '1/03/2028 00:00', '', '10:30', 'Dự kiến'],
      [9, 'Lễ cưới', '', '28/02', '', '05:30']
    ])
  ]
  const result = agenda(book, new Date('2028-02-27T17:00:00Z'))
  assert.deepEqual(Array.from(result.events, row => [row.sheet, row.number, row.days]), [
    [1, 36, 0], [3, 9, 0], [1, 35, 0], [1, 62, 1], [3, 5, 2]
  ])
  assert.deepEqual({...result.events[0]}, {
    title: 'Đến sân bay', date: '28/02/2028', days: 0, time: 'Khoảng 04:30',
    sheet: 1, number: 36, detail: 'Giờ dự kiến'
  })
  assert.deepEqual(Array.from(result.weddings, row => row.date), ['28/02/2028', '01/03/2028'])
})

test('counts pending tasks using explicit deadline dates and preserves proposed wording', () => {
  const task = (number, title, deadline, status = '') => [number, '', '', title, '', deadline, status]
  const deadline = 'Gợi ý: trước giờ hẹn ngày 28/02'
  const data = sheet('Checklist', [
    [2, 'Lịch chuẩn bị tháng 02/2028.'],
    [5, '', '', 'Tiêu đề', '', 'Hạn'],
    task(6, 'Hôm nay', deadline),
    task(7, 'Đã qua hạn', '27/02'),
    task(8, 'Ngày chưa rõ', 'Sau khi chốt'),
    task(9, 'Ngày không có thật', '31/02'),
    task(10, 'Đã xong', '27/02', 'HOÀN THÀNH'),
    task(11, 'Việc thêm', '02/03/2028'),
    task(12, 'Nhiều mốc', '28/02 hoặc 29/02'),
    task(13, 'Năm thiếu chữ số', '28/02/28')
  ])
  const result = agenda([null, null, data], new Date('2028-02-27T18:30:00Z'))
  assert.equal(result.overdue, 1)
  assert.equal(result.undated, 4)
  assert.deepEqual(Array.from(result.pastTasks, row => [row.number, row.days]), [[7, -1]])
  assert.deepEqual(Array.from(result.tasks, row => [row.date, row.number, row.detail]), [
    ['28/02/2028', 6, deadline], ['02/03/2028', 11, '02/03/2028']
  ])
})

test('stage filters partition costs and tasks without moving original rows or copying totals',()=>{
  for(const f of ['costs.js','stages.js','expenses.js']){
    vm.runInContext(readFileSync(f,'utf8'),context)
  }
  const stages=vm.runInContext('WeddingStages',context)
  const costs=sheet('Costs',[[5,'A','','','5'],[30,'Total','','','5'],[35,'B','','','4'],
    [40,'Nhà gái · A','','','7'],[52,'Nhà trai · B','','','9'],[60,'Dùng chung','','','8'],
    [85,{v:'new',phase:1},'','','2']])
  const actual=key=>context.expenseSummary(stages.subset(costs,0,key)).total[1]
  assert.equal(actual('all'),35)
  assert.equal(actual('bride'),7)
  assert.equal(actual('groom'),9)
  assert.equal(actual('shoot'),6)
  assert.equal(actual('shared'),8)
  const tasks=sheet('Tasks',[[5,'Header'],[6,'1'],[46,{v:'2',milestone:'after'}],[47,'3']])
  assert.deepEqual(Array.from(stages.subset(tasks,2,'engagement').rowNumbers),[5,6])
  assert.deepEqual(Array.from(stages.subset(tasks,2,'after').rowNumbers),[5,46])
  assert.deepEqual(Array.from(stages.subset(tasks,2,'other').rowNumbers),[5,47])
})

test('a pinned or estimated shoot appears in the agenda but not the wedding countdown',()=>{
  for(const autoShoot of [true,false]){
    const result=agenda([null,null,null,sheet('Calendar',[
      [5,'Ceremony','','30/05/2028'],
      [7,{v:'Shoot',milestone:'shoot',autoShoot},'','29/02/2028']
    ])],new Date('2028-01-01T00:00:00Z'))
    assert.deepEqual(Array.from(result.events,e=>e.number),[7,5])
    assert.deepEqual(Array.from(result.weddings,e=>e.number),[5])
  }
})

test('date preview applies calendar offsets to automatic rules and leaves the input sheets intact',()=>{
  const impact=vm.runInContext('weddingDateImpact',context)
  const editDate=vm.runInContext('editPlanDate',context)
  const date=vm.runInContext('planCalendarDate',context)
  const linked=(title,anchor,deadline,manual=false,months=0,days=-7)=>
    [{v:'1',dueRule:{anchor,manual,months,days}},'',title,'',deadline]
  const tasks=sheet('Tasks',[
    [6,...linked('Lễ nhà gái','bride','24/08/2027')],
    [7,...linked('Chụp hình','shoot','24/05/2027')],
    [8,...linked('Hạn cố định','bride','25/08/2027',true)],
    [9,...linked('Lễ đầu','shared','04/07/2027')],
    [10,...linked('Sau lễ','after','30/09/2027',false,1,0)]
  ])
  tasks.scheduleRevision=7
  const calendar=sheet('Calendar',[
    [5,'Lễ Nhà gái','','31/08/2027'],
    [6,'Lễ Nhà trai','','11/07/2027 00:00'],
    [7,{v:'Chụp ảnh',autoShoot:true},'','31/05/2027']
  ])
  const book=[null,null,tasks,calendar]
  const before=JSON.stringify(book)
  assert.equal(editDate('11/07/2027 00:00'),'11/07/2027')
  assert.equal(date('11/07/2027').toISOString(),'2027-07-11T00:00:00.000Z')
  assert.equal(date('31/02/2027'),null)
  const preview=impact(book,5,'31/05/2027')
  assert.deepEqual({...preview.shoot},{before:'31/05/2027',after:'28/02/2027'})
  assert.deepEqual(Array.from(preview.deadlines,({title,before,after})=>[title,before,after]),[
    ['Lễ nhà gái','24/08/2027','24/05/2027'],
    ['Chụp hình','24/05/2027','21/02/2027'],
    ['Lễ đầu','04/07/2027','24/05/2027'],
    ['Sau lễ','30/09/2027','11/08/2027']
  ])
  assert.equal(JSON.stringify(book),before)
})
