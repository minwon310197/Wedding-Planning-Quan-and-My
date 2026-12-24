const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const context = vm.createContext({})
for (const path of ['costs.js','stages.js','expenses.js']) vm.runInContext(fs.readFileSync(path,'utf8'),context)
test('dashboard excludes summaries and counts only recorded balances, including new phases',()=>{
  const sheet = {
    rowNumbers:[5,6,7,30,34,40,85,70,74],
    rows:[
      ['Hoa','','100','90','20'], ['hoa','','','50',''],['Xe','','','10','25'],
      ['TỔNG','','100','150','45'],['Quay phim','','200','','40'],
      ['Tiệc','','0'],[' Hoa ','','','30','0'],['TỔNG','','300','180'],['Hoa','140']
    ].map(row=>row.map(v=>({v})))
  }
  sheet.rows[6][0].phase=1
  const all=context.expenseSummary(sheet)
  assert.deepEqual([...all.total],[300,180,85,100])
  assert.equal(all.unknown,1)
  assert.equal(all.groups.length,4)
  assert.deepEqual([...all.groups[0].values],[100,170,20,100])
  const filtered=context.expenseSummary(sheet,'shoot')
  assert.deepEqual([...filtered.total],[300,180,85,100])
  assert.deepEqual([...filtered.stages.get('shared')],[0,null,null,null])
  assert.equal(filtered.groups.length,2)
  assert.equal(filtered.groups.find(g=>g.label==='Hoa').values[1],30)
})
