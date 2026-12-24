function workbookFlightFields(sheet) {
  const fields = []
  for (let number = 4; number <= 10; number++) {
    const index = sheet.rowNumbers?.indexOf(number) ?? number - 1
    const row = sheet.rows[index]
    if (!row) continue
    const column = number === 4 ? 0 : 2
    const title = number === 4 ? 'Tên sự kiện theo nguồn' : number === 5 ? 'Ngày bay (DD/MM/YYYY)' :
      row[0]?.v || 'Thông tin chuyến bay'
    fields.push({row, index, column, number, title})
  }
  return fields
}

function plannerTimeline(sheet, active, entries, editRow, reorder) {
  const el = dashboardElement
  const timeline = el('div', 'wt-timeline')
  const display = cell => String(cell?.v ?? '').trim()
  const value = (entry, column) => display(entry.row[column])
  const empty = () => el('p', 'wt-empty', 'Không tìm thấy mục phù hợp.')
  const all=sheet.rows.map((row,index)=>({row,index,number:sheet.rowNumbers?.[index] ?? index+1}))
  const visible=new Set(entries.map(entry=>entry.number))
  function order(card,entry,ordered,name){
    const shown=ordered.map((item,index)=>({...item,ordinal:index+1})).filter(item=>visible.has(item.number))
    const current=shown.find(item=>item.number===entry.number)
    if(!current)return
    card.prepend(WeddingTasks.orderControl(timeline,card,shown,current,name,
      (from,to,after)=>reorder(from,to,after,ordered.map(item=>item.number))))
    card.classList.add('wt-orderable')
  }

  function edit(entry, title) {
    const button = dashboardButton('Sửa', 'wt-edit', () => editRow(entry.index))
    button.dataset.number = entry.number
    button.setAttribute('aria-label', title ? 'Sửa ' + title : 'Sửa dòng ' + (entry.index+1))
    return button
  }

  function textNode(tag, className, cell, text = display(cell)) {
    const node = el(tag, className)
    const href = workbookLink(cell?.h)
    if (href) {
      const anchor = el('a', '', text || 'Mở liên kết')
      anchor.href = href
      anchor.target = '_blank'
      anchor.rel = 'noopener noreferrer'
      node.append(anchor)
    } else {
      node.textContent = text
    }
    return node
  }

  function notes(node, row) {
    const fragments = row.filter(cell => cell?.n)
    if (!fragments.length) return
    const detail = el('details', 'wt-notes')
    detail.append(el('summary', '', 'Ghi chú'))
    for (const cell of fragments) detail.append(el('p', 'wt-copy', cell.n))
    node.append(detail)
  }

  function record(entry, titleColumn, columns, {price = -1, modifier = '', editable = true} = {}) {
    const card = el('article', 'wt-record' + (modifier ? ' ' + modifier : ''))
    const main = el('div', 'wt-record-main')
    const heading = entry.row[titleColumn]
    main.append(textNode('h4', 'wt-record-title', heading, display(heading) || 'Mục chưa có tên'))
    for (const column of columns) {
      const cell = entry.row[column]
      if (!display(cell) && !cell?.h) continue
      const raw = display(cell)
      const amount = column === price && /^\d+$/.test(raw)
        ? Number(raw).toLocaleString('vi-VN') + ' đ'
        : raw
      main.append(textNode('p', column === price ? 'wt-amount' : 'wt-copy', cell, amount))
    }
    notes(main, entry.row)
    card.append(main)
    if (editable) card.append(edit(entry, display(heading)))
    return card
  }

  function accordion(label, cards, extraClass = '', count = '') {
    if (!cards.length) return
    const detail = el('details', 'wt-accordion' + (extraClass ? ' ' + extraClass : ''))
    const summary = el('summary', '', label)
    if (count) summary.append(el('span', 'wt-count', count))
    const content = el('div', 'wt-accordion-body')
    content.append(...cards)
    detail.append(summary, content)
    timeline.append(detail)
  }

  function dateParts(text, fallbackYear) {
    const parts = text.match(/^(\d{1,2})[/.\-](\d{1,2})(?:[/.\-](\d{4}))?(?=\s|$)/)
    if (!parts) return null
    const [, day, month, year = fallbackYear] = parts
    if (+day < 1 || +day > 31 || +month < 1 || +month > 12) return null
    return {
      short: day.padStart(2, '0') + '/' + month.padStart(2, '0'),
      key: Number(year || 0) * 10000 + +month * 100 + +day
    }
  }

  function timeKey(text) {
    const time = text.match(/(?:^|\s)(\d{1,2}):(\d\d)\b/)
    return time ? +time[1] * 60 + +time[2] : Infinity
  }

  const sourceYear = sheet.title.match(/\b20\d{2}\b/)?.[0]

  if (active === 3) {
    const schedule = all.filter(entry => entry.number > 4)
    const grid = el('div', 'wt-wedding')
    if(!schedule.some(entry=>entry.row[0]?.manualTimeline))schedule.sort((a, b) =>
      (dateParts(value(a, 2), sourceYear)?.key ?? Infinity) -
      (dateParts(value(b, 2), sourceYear)?.key ?? Infinity) ||
      timeKey(value(a, 4)) - timeKey(value(b, 4)) || a.number - b.number)
    for (const entry of schedule.filter(item=>visible.has(item.number))) {
      const {row} = entry
      const card = el('article', 'wt-event wt-ceremony')
      const top = el('div', 'wt-ceremony-top')
      const solar = editPlanDate(value(entry, 2))
      const status = value(entry, 5)
      top.append(textNode('p', 'wt-ceremony-date', row[2], solar || 'Chưa chốt ngày'))
      if (status || row[5]?.h) top.append(textNode('p', 'wt-status', row[5]))
      card.append(top, textNode('h3', '', row[0], value(entry, 0) || 'Lễ cưới'))
      const details = el('dl', 'wt-ceremony-details')
      for (const [column, label] of [[1, 'Ngày âm lịch'], [3, 'Thứ'], [4, 'Giờ Việt Nam']]) {
        if (!value(entry, column) && !row[column]?.h) continue
        const pair = el('div')
        pair.append(el('dt', '', label), textNode('dd', '', row[column]))
        details.append(pair)
      }
      if (details.children.length) card.append(details)
      notes(card, row)
      card.append(edit(entry, value(entry, 0)))
      order(card,entry,schedule,value(entry,0)||'lễ cưới')
      grid.append(card)
    }
    timeline.append(grid.children.length ? grid : empty())
    return timeline
  }

  const rows = new Map(entries.map(entry => [entry.number, entry]))
  const range = (first, last) => entries.filter(({number}) => number >= first && number <= last)
  const flightRows = range(4, 10)
  if (flightRows.length) {
    const hero = el('section', 'wt-flight')
    const header = el('div', 'wt-flight-head')
    const fields = workbookFlightFields(sheet)
    const event = fields.find(field => field.number === 4)
    const date = fields.find(field => field.number === 5)
    const dateText = editPlanDate(display(date?.row[2]))
    const copy = el('div')
    copy.append(textNode('h3', '', date?.row[2], dateText ? 'Ngày bay · ' + dateText : 'Chuyến bay'))
    if (event && display(event.row[0])) {
      const source = el('p', 'wt-flight-source')
      source.append(el('span', '', 'Tên sự kiện theo bảng nguồn'), textNode('strong', '', event.row[0]))
      copy.append(source)
      notes(copy, event.row)
    }
    const editFlight = dashboardButton('Sửa chuyến bay', 'wt-edit wt-flight-edit', () => editRow(fields[0].index, 'flight'))
    if (date) editFlight.dataset.number = date.number
    header.append(copy, editFlight)
    hero.append(header)
    const route = el('div', 'wt-route')
    for (const number of [7, 8]) {
      const entry = rows.get(number)
      if (!entry) continue
      const cell = entry.row[2]
      const [time, ...place] = display(cell).split('•')
      const stop = el('article', 'wt-stop')
      stop.append(textNode('p', 'wt-kicker', entry.row[0]))
      stop.append(textNode('p', 'wt-stop-time', cell, time.trim() || 'Chưa có giờ'))
      if (place.length) stop.append(el('p', 'wt-copy', place.join('•').trim()))
      notes(stop, entry.row)
      if (route.children.length) {
        const arrow = el('span', 'wt-route-arrow', '→')
        arrow.setAttribute('aria-hidden', 'true')
        route.append(arrow)
      }
      route.append(stop)
    }
    if (route.children.length) hero.append(route)
    const facts = flightRows.filter(({number}) => [6, 9, 10].includes(number))
    if (facts.length) {
      const factGrid = el('div', 'wt-facts')
      factGrid.append(...facts.map(entry => record(entry, 0, [2], {editable:false})))
      hero.append(factGrid)
    }
    if (rows.has(5)) notes(hero, rows.get(5).row)
    timeline.append(hero)
  }

  const events = all.filter(({number, row}) =>
    (number >= 34 && number <= 47) || (number > 61 && row[0]?.kind === 'event'))
  if (events.length) {
    const journey = el('section', 'wt-journey')
    journey.append(el('h3', 'wt-section-title', 'Di chuyển và lễ đính hôn'))
    const groups = new Map()
    for (const entry of events) {
      const day = value(entry, 0) || 'Chưa chốt ngày'
      const date = dateParts(day, sourceYear)
      const key = date?.key ?? day
      if (!groups.has(key)) groups.set(key, {day: date?.short ?? day, key: date?.key ?? Infinity, events: []})
      const group = groups.get(key).events
      group.push(entry)
    }
    for (const group of [...groups.values()].sort((a, b) => a.key - b.key)) {
      if(!group.events.some(entry=>entry.row[0]?.manualTimeline)){
        const original=[]
        for(const entry of group.events){
          const time=timeKey(value(entry,1))
          const later=entry.number>61 && Number.isFinite(time) ? original.findIndex(other=>timeKey(value(other,1))>time) : -1
          original.splice(later<0?original.length:later,0,entry)
        }
        group.events=original
      }
      if(!group.events.some(entry=>visible.has(entry.number)))continue
      const day = el('section', 'wt-day')
      day.append(el('h4', 'wt-day-title', group.day))
      const list = el('ol', 'wt-event-list')
      for (const entry of group.events.filter(item=>visible.has(item.number))) {
        const [first, ...activity] = value(entry, 1).split('•')
        const event = el('li', 'wt-event wt-travel-event')
        const main = el('div', 'wt-event-main')
        if (activity.length) main.append(el('p', 'wt-event-time', first.trim()))
        const title = (activity.length ? activity.join('•') : first).trim()
        main.append(textNode('h5', '', entry.row[1], title || 'Hoạt động'))
        if (value(entry, 2) || entry.row[2]?.h) main.append(textNode('p', 'wt-copy', entry.row[2]))
        notes(main, entry.row)
        event.append(main, edit(entry, title))
        order(event,entry,group.events,title||'hoạt động')
        list.append(event)
      }
      day.append(list)
      journey.append(day)
    }
    timeline.append(journey)
  }

  const allPassengers=all.filter(({number})=>number>=15 && number<=24)
  const passengers = allPassengers.filter(entry=>visible.has(entry.number))
  const passengerCards = passengers.map(entry => {
    const card = record(entry, 1, [3])
    if (value(entry, 2) || entry.row[2]?.h) {
      card.firstChild.append(textNode('p', 'wt-copy', entry.row[2], 'Mã Traveloka · ' + value(entry, 2)))
    }
    order(card,entry,allPassengers,value(entry,1)||'hành khách')
    return card
  })
  if (rows.has(25)) passengerCards.push(record(rows.get(25), 0, [2], {modifier: 'wt-total'}))
  accordion('Hành khách và đặt chỗ', passengerCards, 'wt-passengers',
    passengers.length ? passengers.length + ' hành khách' : '')

  const costRows = entries.filter(({number, row}) =>
    (number >= 50 && number <= 61) || (number > 61 && row[0]?.kind !== 'event'))
  const allCosts=all.filter(({number,row})=>((number>=50 && number<=61)||(number>61 && row[0]?.kind!=='event')) &&
    ![50,53,55,56,57,58,59,60,61].includes(number) && !row.some(cell=>cell?.total))
  accordion('Chi phí chuyến đi', costRows.map(entry => {
    const card=record(entry,0,[1,2],{price:1,modifier:[50,55].includes(entry.number)?'wt-subsection':
      entry.row.some(cell=>cell?.total)?'wt-total':''})
    if(allCosts.some(item=>item.number===entry.number))order(card,entry,allCosts,value(entry,0)||'khoản chi')
    return card
  }), 'wt-costs')

  const information = entries.filter(({number}) =>
    number < 4 || (number > 10 && number < 15) || (number > 25 && number < 34) ||
    (number > 47 && number < 50))
  const allInformation=all.filter(({number})=>number<4 || (number>10 && number<15) || (number>25 && number<34) || (number>47 && number<50))
    .filter(({row})=>row.length>1 && !row.some(cell=>cell.header || cell.total))
  accordion('Thông tin lịch trình và nguồn', information.map(entry => {
    const card=record(entry,0,entry.row.map((_,column)=>column).slice(1))
    if(allInformation.some(item=>item.number===entry.number))order(card,entry,allInformation,value(entry,0)||'thông tin')
    return card
  }))
  if (!timeline.children.length) timeline.append(empty())
  return timeline
}
