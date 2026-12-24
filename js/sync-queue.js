'use strict';

// One writer per authenticated tab. Versioned snapshots retain the server CAS
// precondition even when multiple local revisions collapse into one request.
function createSyncQueue({send, storage, namespace, changed, clock = Date.now, debounce = 550}) {
  let owner, rows = [], active = null, timer, failure, storageError
  const storageKey = () => namespace + ':' + owner
  const status = () => ({count: rows.length, error: failure, storageError})
  function publish() {
    storageError = false
    try {
      if (owner && storage) {
        if (rows.length) storage.setItem(storageKey(), JSON.stringify(rows))
        else storage.removeItem(storageKey())
      } else storageError = rows.length > 0
    } catch { storageError = rows.length > 0 }
    changed(status())
  }
  function schedule() {
    clearTimeout(timer)
    if (rows.length && !active && !failure) {
      timer = setTimeout(flush, Math.max(0, rows[0].due - clock()))
    }
  }
  async function flush() {
    if (active || failure || !rows.length || rows[0].due > clock()) return schedule()
    const row = active = rows[0]
    const identity = owner
    // A timed-out request may have committed. Never rewrite its snapshot
    // during coalescing or assume the next write owns its resulting version.
    const retrying = Boolean(row.attempted)
    row.attempted = true
    publish()
    try {
      const version = await send(row, identity, retrying)
      if (identity !== owner) return
      rows.shift()
      const next = rows.find(item => item.key === row.key)
      if (next && Number.isSafeInteger(version)) next.expected = version
    } catch (error) {
      if (identity === owner) failure = error.message
    } finally {
      active = null
      publish()
      schedule()
    }
  }
  function bind(identity) {
    if (owner === identity) return
    clearTimeout(timer)
    owner = identity
    rows = []
    failure = null
    try {
      const stored = owner && JSON.parse(storage?.getItem(storageKey()) || '[]')
      if (Array.isArray(stored)) rows = stored
    } catch { /* Browser storage can be unavailable. */ }
    publish()
    schedule()
  }
  function latest(key) { return rows.findLast(row => row.key === key) }
  function enqueue(key, payload, {expected, revision, delay = debounce, undo = false, derivedDates = false} = {}) {
    if (!owner) throw Error('Hãy đăng nhập lại để lưu thay đổi.')
    const last = rows.at(-1)
    const row = {id: crypto.randomUUID(), key, payload, expected, revision, due: clock() + delay, undo}
    if (derivedDates) row.derivedDates = true
    if (!undo && last?.key === key && !last.undo && !last.attempted) {
      row.expected = last.expected
      rows[rows.length - 1] = row
    } else rows.push(row)
    publish()
    schedule()
    return row.id
  }
  function cancel(id, restore = value => value) {
    const index = rows.findIndex(row => row.id === id && row.undo && !row.attempted && row.due > clock())
    if (index < 0) return false
    const row = rows[index]
    const updates = rows.slice(index + 1).filter(item => item.key === row.key)
    const restored = updates.map(item => restore(item.payload))
    updates.forEach((item, i) => { item.payload = restored[i] })
    if (updates.length) updates[0].expected = row.expected
    rows.splice(index, 1)
    publish()
    schedule()
    return true
  }
  return {
    bind, status, enqueue, latest, cancel,
    entries: () => rows.slice(),
    retry() { failure = null; publish(); schedule() },
    discard() {
      if(active || !failure)return false
      rows=[]
      failure=null
      publish()
      schedule()
      return true
    }
  }
}

if (typeof module !== 'undefined') module.exports = {createSyncQueue}
