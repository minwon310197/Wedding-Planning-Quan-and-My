const assert = require('node:assert/strict')
const {existsSync, readFileSync} = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')

const context = vm.createContext({})
for (const filename of ['reference-costs.js', 'costs.js']) {
  vm.runInContext(readFileSync(path.join(__dirname, filename), 'utf8'), context, {filename})
}
const {calculate, computed, at} = vm.runInContext('WeddingCosts', context)

function testSheet(active, entries) {
  const sheets = []
  const sheet = {
    rowNumbers: entries.map(([number]) => number),
    rows: entries.map(([, ...values]) => values.map(v => ({v})))
  }
  sheets[active] = sheet
  return {
    calculate: () => calculate(sheets, active),
    value: (row, column) => at(sheet, row)?.[column - 1]?.v,
    remove(row) {
      const index = sheet.rowNumbers.indexOf(row)
      sheet.rowNumbers.splice(index, 1)
      sheet.rows.splice(index, 1)
    }
  }
}

test('final report and payment deadlines keep the source formula and manual amounts', () => {
  const final = testSheet(4, [
    [64, '', '', '30'],
    [68, '', '', '5', '2'],
    [79, '', '', '150', '5'],
    [95, '', '', '60', '20', '15'],
    [100, 'Tổng'],
    [102],
    [103, '', '', '12', '7', '', '', '', '2']
  ])
  final.calculate()
  assert.equal(final.value(79, 5), '120')
  assert.equal(final.value(95, 5), '15')
  assert.equal(final.value(100, 8), '2')
  assert.deepEqual([3, 4, 5].map(c => final.value(102, c)), ['227', '34', '193'])

  const deadline = testSheet(10, [
    [5, '', '', '80', '30'],
    [16, '', '', '10', '10', '5'],
    [29, 'Tổng'],
    [30, '', '', '25', '10']
  ])
  deadline.calculate()
  assert.equal(deadline.value(16, 5), '5')
  assert.equal(deadline.value(30, 5), '15')
  assert.deepEqual([3, 4, 5].map(c => deadline.value(29, c)), ['115', '50', '70'])
  deadline.remove(5)
  deadline.calculate()
  assert.equal(deadline.value(29, 5), '20')
})

test('reference subtotals include appended entries in their own groups', () => {
  const decor = testSheet(11, [[4, 'Trang trí', '10'], [8], [12, 'Bàn', '5']])
  decor.calculate()
  assert.equal(decor.value(8, 2), '15')

  const checkup = testSheet(12, [
    [2, '', '', '', '10'],
    [5],
    [13, 'Tổng', '', '', '12'],
    [38, '', '', '', '9,000,000'],
    [39],
    [40, '', '21/05/2027', '', '30'],
    [41, 'Tháng 1', '', '', '40']
  ])
  checkup.calculate()
  assert.equal(checkup.value(5, 4), '40')
  assert.equal(checkup.value(13, 4), '12')
  assert.equal(checkup.value(39, 4), '40')

  const money = testSheet(15, [
    [4, 'Tiền lương', '', '10'],
    [10],
    [16],
    [17, 'Tiền lương', '', '30'],
    [18, 'Tiết kiệm', '', '40']
  ])
  money.calculate()
  assert.equal(money.value(10, 3), '40')
  assert.equal(money.value(16, 3), '40')
})

test('reference budget leaves incomplete balances blank and clamps overpayments to zero', () => {
  const budget = testSheet(18, [
    [40, '', '', '', '40', '', '', '', '', '5'],
    [68, 'Tổng', '', '', '', '', '', '', '', '5'],
    [69, '', '', '1.200,5', '10', '12', '', '', '', '30']
  ])
  budget.calculate()
  assert.equal(budget.value(40, 6), '')
  assert.equal(budget.value(69, 6), '0')
  assert.deepEqual([3, 4, 5, 6, 9].map(c => budget.value(68, c)), ['1.200,5', '50', '12', '0', '35'])
  budget.remove(69)
  budget.calculate()
  assert.deepEqual([3, 4, 5, 6, 9].map(c => budget.value(68, c)), ['', '40', '', '', '5'])
  assert.equal(computed(18, 69, 6), true)
  assert.equal(computed(18, 69, 9), false)
})

const privatePath = process.env.WEDDING_FORMULA_CACHE || path.join(__dirname, '.private', 'workbook.json')
test('formula recalc preserves source caches and formatting', {skip: !existsSync(privatePath)}, () => {
  const original = JSON.parse(readFileSync(privatePath, 'utf8'))
  const current = structuredClone(original)
  for (const active of [0, 1, 4, 10, 11, 12, 15, 18]) calculate(current, active)
  assert.ok(JSON.stringify(current) === JSON.stringify(original), 'Cached workbook cells changed')
})

test('linked trip, category, stage and overall balances update after additions, edits and deletion', () => {
  const rows = [
    [1], [5,'Hoa','', '100','80','10'], [6,'Hoa','','','50','','','Đã bàn giao'],
    [18,'Bay'], [19,'Xe','','','25'], [30], [37], [40,'Tiệc','','','150','','','Tháng 5'],
    [68], [70], [74,'Hoa'], [84], [85,'Hoa','','','60','70']
  ]
  const main = testSheetData(rows)
  main.rows.at(-1)[0].phase = 0
  const trip = testSheetData([[51,'','1.500 đ'],[52,'','500'],[53],[56],[57],[58],[59],[60],[61]])
  const recalc = () => calculate([main,trip],1)
  const v = (n,c) => at(main,n)[c-1]?.v || ''
  recalc()
  assert.equal(v(5,7),'Đã trả một phần')
  assert.equal(v(6,7),'Đã bàn giao')
  assert.equal(v(40,7),'Tháng 5')
  assert.equal(v(85,7),'Đã trả đủ')
  assert.equal(v(85,6),'0 đ')
  assert.equal(v(84,2),'190 đ')
  assert.equal(v(70,6),'70 đ')
  assert.equal(v(70,4),'1.365 đ')
  assert.equal(at(trip,61)[1].v,'1.025 đ')
  at(trip,52)[1].v = '600'
  at(main,5)[4].v = ''
  recalc()
  assert.equal(v(18,4),'900 đ')
  assert.equal(v(5,6),'')
  assert.equal(v(5,7),'Chưa rõ đã trả')
  assert.equal(v(70,6),'0 đ')
  main.rows.pop()
  main.rowNumbers.pop()
  recalc()
  assert.equal(v(84,2),'130 đ')
  assert.equal(v(70,6),'')
  assert.equal(v(1,5),'1.055 đ')
})

function testSheetData(entries) {
  return {rowNumbers:entries.map(r=>r[0]),rows:entries.map(r=>r.slice(1).map(v=>({v})))}
}
