function planCalendarDate(text) {
  const [, day, month, year] = String(text ?? '').trim().match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?: 00:00(?::00)?)?$/
  ) || []
  if (!year || +year < 1) return null
  const date = new Date(0)
  date.setUTCFullYear(+year, +month - 1, +day)
  return date.getUTCMonth() === +month - 1 && date.getUTCDate() === +day ? date : null
}

function formatPlanDate(date) {
  return [date.getUTCDate(), date.getUTCMonth() + 1, date.getUTCFullYear()]
    .map((n, i) => String(n).padStart(i === 2 ? 4 : 2, '0')).join('/')
}

function editPlanDate(text) {
  const date = planCalendarDate(text)
  return date ? formatPlanDate(date) : text || ''
}

function offsetPlanDate(date, months, days = 0) {
  const result = new Date(date)
  const day = result.getUTCDate()
  result.setUTCDate(1)
  result.setUTCMonth(result.getUTCMonth() + months + 1, 0)
  result.setUTCDate(Math.min(result.getUTCDate(), day) + days)
  return result
}

// Preview the offsets maintained by the workbook's deadline trigger. Leave the
// queued workbook untouched so the server can distinguish derived and manual dates.
function weddingDateImpact(sheets, number, value) {
  const tasks = sheets[2]
  const calendar = sheets[3]
  const row = n => calendar.rows[calendar.rowNumbers?.indexOf(n) ?? n - 1]
  const current = n => planCalendarDate(row(n)?.[2]?.v)
  const requested = planCalendarDate(value)
  const bride = number === 5 ? requested : current(5)
  const groom = number === 6 ? requested : current(6)
  const autoShoot = number === 7 ? !value : row(7)?.[0]?.autoShoot !== false
  const shoot = autoShoot && bride ? offsetPlanDate(bride, -3) :
    number === 7 ? requested : current(7)
  const shootBefore = current(7)
  const shootAfter = shoot && row(7) && tasks?.scheduleRevision != null ? formatPlanDate(shoot) : ''
  const anchors = {bride, groom, shoot}
  if (bride && groom) {
    anchors.shared = bride <= groom ? bride : groom
    anchors.after = bride >= groom ? bride : groom
  }
  const deadlines = []
  if (tasks?.scheduleRevision != null) {
    for (const task of tasks.rows) {
      const rule = task[0]?.dueRule
      const base = anchors[task[0]?.milestone ?? rule?.anchor]
      if (!rule || rule.manual || !base || !Number.isInteger(rule.months) || !Number.isInteger(rule.days)) continue
      const before = task[4]?.v || ''
      const after = formatPlanDate(offsetPlanDate(base, rule.months, rule.days))
      if (before !== after) deadlines.push({title: task[2]?.v || 'Việc chưa đặt tên', before, after})
    }
  }
  return {deadlines, shoot: number !== 7 && shootAfter && shootAfter !== (shootBefore && formatPlanDate(shootBefore))
    ? {before: shootBefore ? formatPlanDate(shootBefore) : '', after: shootAfter} : null,
  date: requested ? formatPlanDate(requested) : shootAfter}
}

function weddingDateConfirmation(form, input, sheets, number, original) {
  const el = dashboardElement
  const block = el('section', 'wt-date-impact')
  const heading = el('h3', '', 'Xem trước khi đổi ngày')
  const results = el('div')
  const label = el('label', 'wt-date-confirm')
  const check = el('input')
  check.type = 'checkbox'
  label.append(check, 'Tôi xác nhận đổi ngày và cập nhật các mốc liên quan.')
  heading.id = 'wt-date-impact-title'
  block.setAttribute('aria-labelledby', heading.id)
  block.append(heading, results, label,
    el('small', '', 'Sau khi lưu, bạn có 5 giây để hoàn tác trước khi đồng bộ.'))
  form.querySelector('.ww-edit-error').before(block)
  const changed = value => value.trim() !== original
  function refresh() {
    const value = input.value.trim()
    check.checked = false
    block.hidden = !changed(value) || !(workbookDate(value) || (number === 7 && !value))
    if (block.hidden) return
    const impact = weddingDateImpact(sheets, number, value)
    const list = el('ul')
    const format = (before, after) => (before || 'Chưa đặt') + ' → ' + (after || 'Tự tính theo lễ nhà gái')
    results.replaceChildren(el('p', '', format(original, impact.date)))
    if (impact.shoot) list.append(el('li', '', 'Chụp ảnh Pre-wedding · ' + format(impact.shoot.before, impact.shoot.after)))
    if (impact.deadlines.length) {
      for (const item of impact.deadlines) list.append(el('li', '', item.title + ' · ' + format(item.before, item.after)))
    } else if (sheets[2]?.scheduleRevision != null) {
      results.append(el('p', '', 'Không có hạn công việc tự tính thay đổi.'))
    } else {
      results.append(el('p', '', 'Phiên bản sổ hiện tại chưa có quy tắc tự tính hạn công việc.'))
    }
    if (list.children.length) results.append(list)
  }
  input.addEventListener('input', refresh)
  refresh()
  return {refresh, check}
}

function weddingAgenda(sheets, now = new Date()) {
  const dayMs = 86400000
  const vietnamDate = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: 'numeric', day: 'numeric'
  })
  const value = (row, column) => String(row[column]?.v ?? '').trim()
  const {year, month, day} = Object.fromEntries(
    vietnamDate.formatToParts(now).map(({type, value}) => [type, Number(value)])
  )
  const today = Date.UTC(year, month - 1, day)
  const sourceDate = /(?<![\d/.\-–])([0-9]{1,2})([/.\-])([0-9]{1,2})(?:\2([0-9]{4}))?(?![\d/]|[.\-]\d)/g
  const weddings = [], events = [], tasks = [], pastTasks = []
  let undated = 0

  function dateOf(text, fallbackYear) {
    const dates = [...text.matchAll(sourceDate)]
    if (dates.length !== 1) return null
    const [, dayText, , monthText, yearText] = dates[0]
    const day = Number(dayText), month = Number(monthText), year = Number(yearText || fallbackYear)
    const timestamp = Date.UTC(year, month - 1, day)
    const date = new Date(timestamp)
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
    return {
      date: dayText.padStart(2, '0') + '/' + monthText.padStart(2, '0') + '/' + year,
      days: (timestamp - today) / dayMs
    }
  }

  function read(sheet, headerLast, visit) {
    const source = sheets?.[sheet]
    if (!source) return
    const yearIn = text => text.match(/\b20\d{2}\b/)?.[0]
    const year = yearIn(source.title || '') || source.rows
      .filter((_, index) => (source.rowNumbers?.[index] ?? index + 1) <= headerLast)
      .flatMap(row => row.map(cell => yearIn(String(cell?.v ?? ''))))
      .find(Boolean)
    source.rows.forEach((row, index) => {
      const number = source.rowNumbers?.[index] ?? index + 1
      if (number > headerLast) visit(row, year, number)
    })
  }

  read(3, 4, (row, year, number) => {
    const date = dateOf(value(row, 2), year)
    if (!date || date.days < 0) return
    // The photo session shares the calendar but never starts the wedding countdown.
    const target = row[0]?.milestone === 'shoot' || row[0]?.autoShoot !== undefined ? events : weddings
    target.push({
      ...date, title: value(row, 0) || 'Lễ cưới', time: value(row, 4),
      sheet: 3, number, detail: value(row, 5)
    })
  })

  read(1, 33, (row, year, number) => {
    if (number > 47 && !(number > 61 && row[0]?.kind === 'event')) return
    const date = dateOf(value(row, 0), year)
    if (!date || date.days < 0) return
    const [first, ...activity] = value(row, 1).split('•')
    events.push({
      ...date, title: (activity.length ? activity.join('•') : first).trim() || 'Hoạt động',
      time: activity.length ? first.trim() : '', sheet: 1, number, detail: value(row, 2)
    })
  })

  read(2, 5, (row, year, number) => {
    if (WeddingTasks.done(row)) return
    const detail = String(row[4]?.v ?? '')
    const date = dateOf(detail, year)
    if (!date) {
      undated++
    } else {
      const list = date.days < 0 ? pastTasks : tasks
      list.push({
        ...date, title: value(row, 2) || 'Việc chưa đặt tên', time: '', sheet: 2, number, detail
      })
    }
  })

  function timeKey(text) {
    const match = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/)
    return match ? Number(match[1]) * 60 + Number(match[2]) : Infinity
  }

  const sort = (a, b) => a.days - b.days || timeKey(a.time) - timeKey(b.time) ||
    a.sheet - b.sheet || a.number - b.number
  return {
    weddings: weddings.sort(sort),
    events: events.concat(weddings).sort(sort),
    tasks: tasks.sort(sort),
    pastTasks: pastTasks.sort(sort),
    overdue: pastTasks.length,
    undated
  }
}
