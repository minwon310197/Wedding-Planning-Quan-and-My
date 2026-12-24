const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const context = vm.createContext({structuredClone,dashboardElement(){},referenceComputed:()=>false,referenceCosts(){}})
for (const path of ['costs.js','stages.js','expenses.js','tasks.js','batch.js']) vm.runInContext(fs.readFileSync(path,'utf8'),context)
const {costs,stages,batch,tasks} = vm.runInContext('({costs:WeddingCosts,stages:WeddingStages,batch:WeddingBatch,tasks:WeddingTasks})',context)

const cells = values => values.map(v=>({v}))
const table = rows => ({title:'',rowNumbers:rows.map(([n])=>n),rows:rows.map(([,...values])=>cells(values))})
function book() {
  return [table([
    [4,'Nhóm'],
    [5,'Lễ nghi','Tráp','100 đ','90 đ','20 đ','70 đ','Đã trả một phần','','','',''],
    [30,'TỔNG ĐÍNH HÔN','','','','',''],
    [34,'Gói chụp','Album','200 đ','','','','','','','',''],
    [37,'TỔNG PRE-WEDDING','','','','',''],
    [40,'Nhà gái · Miền A','Tiệc','300 đ','300 đ','','','01/03/2027','','','','Cọc'],
    [50,'Nhà trai · Miền B','Tiệc','400 đ','','','','','','','',''],
    [60,'Dùng chung','Thiệp','50 đ','','','','','','','',''],
    [68,'TỔNG ĐÁM CƯỚI','','','','',''],
    [70,'TỔNG','','','','','']
  ]),table([[1,'']]),table([
    [5,'STT'],[46,'1','Lễ vật','Mua trầu','My','01/02/2027','Cần chuẩn bị',''],[47,'2','Lễ vật','Mua cau','','','Hoàn thành','']
  ]),table([[4,''],[5,'Lễ']])]
}
const row = (sheet,n) => sheet.rows[sheet.rowNumbers.indexOf(n)]
const classify = (sheets,n) => stages.classify(0,row(sheets[0],n),n)
const plain = value => JSON.parse(JSON.stringify(value))

test('existing wedding costs split by family and the rest stay shared',()=>{
  const sheets=book()
  assert.deepEqual([5,34,40,50,60].map(n=>classify(sheets,n)),['engagement','shoot','bride','groom','shared'])
  assert.equal(stages.labels.bride,'Đám cưới - Nhà gái')
  assert.equal(stages.labels.groom,'Đám cưới - Nhà trai')
})

test('a stage move changes the source block, its totals and keeps the deadline',()=>{
  const sheets=book()
  stages.assign(sheets,0,40,'engagement')
  costs.calculate(sheets,0)
  assert.deepEqual(plain(sheets[0].rowNumbers),[4,5,40,30,34,37,50,60,68,70])
  assert.equal(row(sheets[0],40)[6].v,'Chưa rõ đã trả')
  assert.equal(row(sheets[0],40)[6].hold,'01/03/2027')
  assert.equal(row(sheets[0],30)[2].v,'400 đ')
  assert.equal(row(sheets[0],68)[2].v,'450 đ')
  assert.equal(costs.computed(0,40,7,row(sheets[0],40)),true)
  stages.assign(sheets,0,40,'groom')
  costs.calculate(sheets,0)
  assert.equal(row(sheets[0],40)[6].v,'01/03/2027')
  assert.equal(row(sheets[0],40)[6].hold,undefined)
  assert.equal(row(sheets[0],70)[2].v,'1.050 đ')
  // Leaving the engagement block must not turn a calculated status into a deadline.
  stages.assign(sheets,0,5,'after')
  assert.equal(row(sheets[0],5)[6].v,'')
})

test('custom stages are shared, renamed and removed without losing records',()=>{
  const sheets=book()
  const key=stages.add(sheets,'  Tiệc   báo hỷ ')
  assert.equal(stages.add(sheets,'tiệc báo hỷ'),key)
  assert.equal(stages.add(sheets,'Đám cưới - nhà gái'),'bride')
  assert.throws(()=>stages.add(sheets,' '),/Nhập tên/)
  stages.use(sheets)
  assert.equal(stages.labels[key],'Tiệc báo hỷ')
  stages.assign(sheets,0,60,key)
  stages.assign(sheets,2,46,key)
  assert.equal(classify(sheets,60),key)
  assert.equal(context.expenseSummary(sheets[0],key).groups.length,1)
  assert.equal(context.expenseSummary(sheets[0]).stages.get(key)[0],50)
  assert.throws(()=>stages.rename(sheets,key,'Đính hôn'),/Đã có/)
  stages.rename(sheets,key,'Báo hỷ')
  assert.equal(stages.custom(sheets)[0].name,'Báo hỷ')
  stages.remove(sheets,key)
  stages.use(sheets)
  assert.equal(classify(sheets,60),'other')
  assert.equal(row(sheets[2],46)[0].milestone,'other')
  assert.equal(sheets[0].rowNumbers.length,book()[0].rowNumbers.length)
})

test('bulk cost edits apply only chosen fields and count amounts they cannot fill',()=>{
  const sheets=book()
  const result=batch.apply(sheets,0,[40,50,5],{group:'Ăn uống',payer:'Quân',paid:'actual',note:'Giữ hóa đơn',due:'09/09/2027'})
  const next=result.sheets
  costs.calculate(next,0)
  assert.equal(result.skipped,1)
  assert.deepEqual([40,50,5].map(n=>classify(next,n)),['bride','groom','engagement'])
  assert.equal(row(next[0],40)[4].v,'300 đ')
  assert.equal(row(next[0],40)[5].v,'0 đ')
  assert.equal(row(next[0],40)[10].v,'Cọc, Giữ hóa đơn')
  assert.equal(row(next[0],40)[1].v,'Tiệc')
  assert.equal(row(next[0],5)[6].v,'Đã trả đủ')
  assert.equal(row(next[0],5)[6].hold,'09/09/2027')
  assert.deepEqual(plain(sheets),plain(book()))
  const added=batch.apply(sheets,0,[50,60],{newStage:'Tiệc báo hỷ',plan:null})
  stages.use(added.sheets)
  assert.equal(stages.labels[classify(added.sheets,50)],'Tiệc báo hỷ')
  assert.equal(row(added.sheets[0],50)[2].v,'')
  stages.use()
})

test('bulk task edits reuse the completion rules',()=>{
  const {sheets}=batch.apply(book(),2,[46,47],{status:'Đang thực hiện',owner:'Quân & My',stage:'bride',due:''})
  assert.deepEqual([46,47].map(n=>row(sheets[2],n)[5].v),['Đang thực hiện','Đang thực hiện'])
  assert.deepEqual([46,47].map(n=>row(sheets[2],n)[0].milestone),['bride','bride'])
  assert.equal(row(sheets[2],46)[4].v,'')
  const done=batch.apply(sheets,2,[46],{status:'Hoàn thành'}).sheets
  assert.equal(row(done[2],46)[5].beforeDone,'Đang thực hiện')
  assert.equal(tasks.done(row(done[2],46)),true)
})

test('bulk undo restores content and order, and refuses rows edited since',()=>{
  const before=book()
  costs.calculate(before,0)
  for(const after of [batch.apply(before,0,[40,50],{stage:'engagement'}).sheets,batch.remove(before,0,[34,40,50])]){
    const numbers=after[0].rowNumbers.includes(34)?[40,50]:[34,40,50]
    costs.calculate(after,0)
    const current=structuredClone(after)
    row(current[0],60)[10].v='Sửa sau'
    const undone=batch.restore(before,after,0,numbers,current)
    costs.calculate(undone,0)
    assert.equal(row(undone[0],60)[10].v,'Sửa sau')
    row(undone[0],60)[10].v=''
    assert.deepEqual(plain(undone),plain(before))
  }
  const after=batch.apply(before,0,[40],{owner:'My'}).sheets
  const current=structuredClone(after)
  row(current[0],40)[2].v='1 đ'
  assert.throws(()=>batch.restore(before,after,0,[40],current),/không thể hoàn tác/)
})
