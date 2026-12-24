// Coordinates use the original Excel row numbers, not the current display order.
const WeddingCosts = (() => {
  const ends = [30, 37, 68]
  const format = new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 6})
  const at = (sheet, n) => sheet.rows[sheet.rowNumbers.indexOf(n)]
  // The source sheet has three blocks. Every wedding and custom stage uses the third.
  const section = key => ({engagement:0, shoot:1})[key] ?? 2
  function phase(n, row) {
    const source = n >= 5 && n <= 29 ? 0 : n >= 34 && n <= 36 ? 1 : n >= 40 && n <= 67 || n > 84 ? 2 : -1
    if (source < 0) return -1
    if (row?.[0]?.milestone) return section(row[0].milestone)
    return n > 84 ? row?.[0]?.phase ?? 2 : source
  }
  // Move a record into the block that matches its stage, above the block total.
  function relocate(sheet, n) {
    const from = sheet.rowNumbers.indexOf(n)
    const end = ends[phase(n, sheet.rows[from])]
    if (!sheet.rowNumbers.includes(end)) return
    const [row] = sheet.rows.splice(from, 1)
    sheet.rowNumbers.splice(from, 1)
    const to = sheet.rowNumbers.indexOf(end)
    sheet.rows.splice(to, 0, row)
    sheet.rowNumbers.splice(to, 0, n)
  }
  const money = value => value === null ? '' : format.format(value) + ' đ'
  function parse(raw) {
    const s = String(raw ?? '').trim().replace(/\s*(?:đ|₫|vnd)$/iu,'').replace(/\s/g,'')
    if (!s) return null
    if (!/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/.test(s)) return NaN
    const amount = Number(s.replaceAll('.','').replace(',','.'))
    return Math.abs(amount) <= Number.MAX_SAFE_INTEGER ? amount : NaN
  }
  // People type 12tr or 500k on a phone. Convert only that shorthand.
  function shorthand(raw) {
    const match = String(raw ?? '').trim().match(/^(\d+(?:[.,]\d{1,3})?)\s*(k|nghìn|ngàn|tr|triệu|tỷ|tỉ)$/iu)
    if (!match) return raw
    const unit = {k:1e3,'nghìn':1e3,'ngàn':1e3,tr:1e6,'triệu':1e6,'tỷ':1e9,'tỉ':1e9}[match[2].toLowerCase()]
    return Math.round(Number(match[1].replace(/\.(?=\d{3}$)/,'').replace(',','.')) * unit).toLocaleString('vi-VN') + ' đ'
  }
  function read(sheet, n, col) {
    const value = parse(at(sheet,n)?.[col-1]?.v)
    return Number.isFinite(value) ? value : null
  }
  function put(sheet,n,col,v) {
    const row = at(sheet,n)
    if (!row || (!v && row.length < col)) return
    while (row.length < col) row.push({v:''})
    row[col-1].v = v
  }
  function write(sheet,n,col,value,currency=false) {
    if (value !== null && !Number.isFinite(value)) throw Error('Số tiền không hợp lệ.')
    const old = at(sheet,n)?.[col-1]?.v ?? ''
    if (parse(old) === value) return
    put(sheet,n,col,value === null ? '' : format.format(value) + (currency ? ' đ' : ''))
  }
  function status(row) {
    const [plan,cost,paid] = [2,3,4].map(i=>parse(row[i]?.v))
    if (Number.isFinite(cost)) {
      if (!Number.isFinite(paid)) return 'Chưa rõ đã trả'
      return paid >= cost ? 'Đã trả đủ' : 'Đã trả một phần'
    }
    return Number.isFinite(paid) ? 'Đã ghi nhận trả' : Number.isFinite(plan) ? 'Chỉ có dự kiến' : 'Chưa có số'
  }
  function computed(i,n,c,row) {
    if (i === 1) return c === 2 && (n === 53 || (n >= 56 && n <= 61))
    if (i !== 0) return referenceComputed(i,n,c)
    if (n === 1) return [5,6,8].includes(c)
    if (n === 18 && c === 4) return true
    const block = phase(n,row)
    if (block >= 0) return c === 6 || (block === 0 && n !== 6 && c === 7)
    if (ends.includes(n) || n === 70) return (c >= 3 && c <= 6) || (n === 30 && c === 10)
    return n >= 74 && n <= 84 && c >= 2 && c <= 4
  }
  function sum(sheet, list, c, fallback=null) {
    const values = list.map(n=>read(sheet,n,c)).filter(Number.isFinite)
    return values.length ? values.reduce((a,b)=>a+b,0) : fallback
  }
  function calculate(sheets,active) {
    if (active > 1) return referenceCosts(sheets,active,{read,write})
    const [cost,trip] = sheets
    const amount = (n,c,v)=>write(cost,n,c,v,true)
    const flight = (read(trip,51,2) ?? 0) - (read(trip,52,2) ?? 0)
    write(trip,53,2,flight)
    amount(18,4,flight)
    write(trip,56,2,flight,true)
    ;[19,20,16,21].forEach((n,i)=>write(trip,57+i,2,read(cost,n,4) ?? 0,true))
    write(trip,61,2,sum(trip,trip.rowNumbers.filter(n=>n>=56 && n!==61 && at(trip,n)?.[0]?.kind!=='event'),2,0),true)

    const groups = ends.map(()=>[])
    for (const n of cost.rowNumbers) {
      const row = at(cost,n)
      const p = phase(n,row)
      if (p < 0) continue
      groups[p].push(n)
      const d = read(cost,n,4), e = read(cost,n,5)
      amount(n,6,d === null || e === null ? null : Math.max(0,d-e))
      if (p === 0 && n !== 6) put(cost,n,7,status(row))
    }
    for (const c of [3,4,5,6]) {
      ends.forEach((n,i)=>amount(n,c,sum(cost,groups[i],c)))
      amount(70,c,sum(cost,ends,c))
    }
    write(cost,30,10,sum(cost,groups[0].filter(n=>n<=23),10,0))
    for (const c of [5,6,8]) amount(1,c,read(cost,30,c===5?4:5) ?? 0)
    const categories = cost.rowNumbers.filter(n=>n>=74 && n<=83)
    const key = n => (at(cost,n)[0]?.v ?? '').toLocaleLowerCase('vi')
    for (const n of categories) {
      const matches = groups[0].filter(r=>key(r)===key(n))
      ;[4,3,5].forEach((c,i)=>amount(n,2+i,sum(cost,matches,c)))
    }
    for (const c of [2,3,4]) amount(84,c,sum(cost,categories,c,0))
  }
  return {calculate,computed,phase,section,ends,relocate,money,status,parse,shorthand,at}
})()
