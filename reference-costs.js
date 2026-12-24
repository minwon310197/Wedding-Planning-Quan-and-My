// Row numbers match the source workbook and remain stable after deletions.
const referenceLastRows = {4: 102, 10: 29, 11: 11, 12: 39, 15: 16, 18: 68}
const referenceFinalBalanceRows = new Set([
  5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 20, 21, 22, 23, 31, 40, 41, 42,
  72, 73, 74, 75, 77, 78, 79, 80, 82, 83, 84, 85, 86, 88, 89, 91, 92,
  93, 94, 97, 98, 99
])
const referenceCheckupSections = [
  {month: 5, first: 2, total: 5},
  {month: 8, first: 6, total: 11},
  {month: 11, first: 14, total: 22},
  {month: 12, first: 23, total: 34},
  {month: 1, first: 35, total: 39}
]

function referenceComputed(active, row, column) {
  const appended = row > referenceLastRows[active]
  switch (active) {
    case 4:
      return (column === 5 && (appended || referenceFinalBalanceRows.has(row))) ||
        (row === 100 && [3, 4, 5, 8].includes(column)) ||
        (row === 102 && column >= 3 && column <= 5)
    case 10:
      return (column === 5 && (appended || (row >= 5 && row <= 15))) ||
        (row === 29 && column >= 3 && column <= 5)
    case 11:
      return row === 8 && column === 2
    case 12:
      return column === 4 && referenceCheckupSections.some(section => section.total === row)
    case 15:
      return column === 3 && (row === 10 || row === 16)
    case 18:
      return (column === 6 && (appended || (row >= 40 && row <= 67))) ||
        (row === 68 && ((column >= 3 && column <= 6) || column === 9))
    default:
      return false
  }
}

function referenceCosts(sheets, active, {read, write}) {
  const sheet = sheets[active]
  if (!sheet || !Object.hasOwn(referenceLastRows, active)) return

  const numbers = sheet.rowNumbers || sheet.rows.map((_, index) => index + 1)
  const rows = new Map(numbers.map((number, index) => [number, sheet.rows[index]]))
  const appended = numbers.filter(number => number > referenceLastRows[active])
  const text = (row, column) => rows.get(row)?.[column - 1]?.v?.trim() || ''
  const get = (row, column) => rows.has(row) ? read(sheet, row, column) : null
  const set = (row, column, value) => {
    if (rows.has(row)) write(sheet, row, column, value)
  }
  const difference = (row, left, right, rightRow = row) =>
    (get(row, left) ?? 0) - (get(rightRow, right) ?? 0)
  const sum = (column, first, last, extra = appended, blankWhenEmpty = false) => {
    let total = 0
    let hasValue = false
    function add(row) {
      const amount = get(row, column)
      if (amount === null) return
      total += amount
      hasValue = true
    }
    for (let row = first; row <= last; row++) add(row)
    extra.forEach(add)
    return hasValue || !blankWhenEmpty ? total : null
  }

  switch (active) {
    case 4:
      for (const row of referenceFinalBalanceRows) {
        set(row, 5, row === 79 ? difference(row, 3, 3, 64) : difference(row, 3, 4))
      }
      for (const row of appended) set(row, 5, difference(row, 3, 4))
      set(100, 3, sum(3, 72, 99))
      set(100, 4, sum(4, 71, 99))
      set(100, 5, difference(100, 3, 4))
      set(100, 8, sum(8, 71, 99))
      for (const column of [3, 4]) {
        set(102, column, (get(100, column) ?? 0) + (get(68, column) ?? 0))
      }
      set(102, 5, difference(102, 3, 4))
      break
    case 10:
      for (const row of numbers) {
        if (referenceComputed(active, row, 5) && row !== 29) {
          set(row, 5, difference(row, 3, 4))
        }
      }
      for (const column of [3, 4, 5]) set(29, column, sum(column, 5, 26))
      break
    case 11:
      set(8, 2, sum(2, 4, 7))
      break
    case 12: {
      const appendedMonths = new Map(appended.map(row => {
        const label = text(row, 1).match(/^(?:tháng\s+)?(1[0-2]|0?[1-9])$/i)
        const date = text(row, 2).match(/^\d{1,2}[/-](\d{1,2})[/-]\d{2,4}\b/)
        return [row, Number(label?.[1] || date?.[1] || 1)]
      }))
      for (const {month, first, total} of referenceCheckupSections) {
        set(total, 4, sum(4, first, total - 1, appended.filter(row => appendedMonths.get(row) === month)))
      }
      break
    }
    case 15: {
      const isSalary = row => /^tiền lương\b/i.test(text(row, 1))
      set(10, 3, sum(3, 4, 9, appended.filter(isSalary)))
      set(16, 3, sum(3, 12, 15, appended.filter(row => !isSalary(row))))
      break
    }
    case 18:
      for (const row of numbers) {
        if (row === 68 || !referenceComputed(active, row, 6)) continue
        const actual = get(row, 4)
        const paid = get(row, 5)
        set(row, 6, actual === null || paid === null ? null : Math.max(0, actual - paid))
      }
      for (const column of [3, 4, 5, 6]) set(68, column, sum(column, 40, 67, appended, true))
      set(68, 9, sum(9, 39, 67))
      break
  }
}

function workbookReference(sheet, index, duplicate) {
  const title=sheet.title.replace(/\s*\(tham khảo\)\s*/giu,'').trim()
  const key=norm(title)
  const section=/chi (phi|tieu)|ngan sach|thanh toan|bao gia/.test(key)?'Chi phí và thanh toán':
    /bay|di chuyen|lich |kham|y te/.test(key)?'Lịch trình và chuẩn bị':
    /check.?list|to.?do|cong viec|chuan bi/.test(key)?'Danh sách công việc':
    /khach|ban tiec/.test(key)?'Khách mời và tiệc':'Tài liệu khác'
  const generic=/^(?:check\s*list|to\s*do\s*list)(?:\s*[-–]\s*\d+)?$/i.test(title)
  const intro=generic && sheet.rows.slice(0,5).find(row=>{
    const present=row.filter(cell=>cell.v.trim() || cell.h || cell.n)
    return present.length===1 && !present[0].header && !/^(check.?list|to.?do)/i.test(present[0].v)
  })?.find(cell=>cell.v.trim())?.v.trim()
  const format=key.includes('check')?'Checklist tham khảo':'Danh sách việc tham khảo'
  return {
    section,
    name:generic ? format+' · '+(intro?.length>8 && intro.length<=70 ? intro : 'Bảng nguồn '+(index+1)) :
      title+(duplicate>1?' — '+duplicate:''),
    title
  }
}

function workbookReferenceRows(sheet,entries,edit) {
  const el=dashboardElement
  const list=el('div','ww-reference-rows')
  const headers=[]
  let current=null
  for(const row of sheet.rows){
    if(row.some(cell=>cell.header))current=row
    headers.push(current)
  }
  for(const {row,index,number} of entries){
    const article=el('article','ww-reference-row')
    article.dataset.number=number
    const isHeader=row.some(cell=>cell.header)
    const populated=row.map((cell,column)=>({cell,column})).filter(({cell})=>cell.v.trim() || cell.n || cell.h)
    if(!populated.length)continue
    const title=el('h3','',isHeader?'Tiêu đề cột':row.some(cell=>cell.total)?'Tổng theo bảng nguồn':'')
    const first=populated.find(({cell})=>cell.v.trim() && !/^\d+$/.test(cell.v.trim()))
    if(!title.textContent)title.textContent=first?.cell.v || 'Dữ liệu tham khảo'
    const button=dashboardButton('Sửa','ww-edit-row',()=>edit(index))
    button.setAttribute('aria-label','Sửa dòng nguồn '+number)
    const top=el('div','ww-reference-head')
    top.append(el('div',''),button)
    top.firstChild.append(el('small','','Dòng nguồn '+number),title)
    article.append(top)
    const values=el('dl','ww-reference-values')
    for(const {cell,column} of populated){
      if(!isHeader && !row.some(item=>item.total) && first?.column===column && !cell.n && !cell.h)continue
      const label=el('dt','',headers[index]?.[column]?.v || 'Cột '+workbookColumn(column))
      const value=el('dd')
      value.append(...workbookCell(cell,false).childNodes)
      values.append(el('div',''))
      values.lastChild.append(label,value)
    }
    if(values.childElementCount)article.append(values)
    list.append(article)
  }
  return list
}
