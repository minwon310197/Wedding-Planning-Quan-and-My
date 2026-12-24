'use strict'
// No credentials or legacy guest caches. Each record belongs to a verified user
// and one editing session. If another tab advanced a record, fork on the next edit.
function createWeddingDrafts(identity, notify, storage = () => window.localStorage, rechecking = () => false) {
  let selected
  const prefix = user => 'wedding:drafts:1:' + encodeURIComponent(user.project) + ':' + encodeURIComponent(user.id) + ':'
  const same = (a,b) => a && b && a.id === b.id && a.project === b.project
  const failed = () => notify('Không lưu được nháp trên thiết bị. Hãy lưu lên máy chủ trước khi đóng trang.')
  function list() {
    const user = identity()
    if (!user) return []
    const result = []
    try {
      const db = storage()
      for (let i=0;i<db.length;i++) {
        const id = db.key(i)
        if (!id?.startsWith(prefix(user))) continue
        let row
        try { row = JSON.parse(db.getItem(id)) } catch { continue }
        if (row?.id !== id || row?.owner !== user.id) continue
        if (row.project !== user.project || !user.can(row.kind) || !Number.isSafeInteger(row.time) ||
            !Number.isSafeInteger(row.version) || !row.meta || typeof row.key !== 'string') continue
        result.push(row)
      }
    } catch { failed() }
    return result.sort((a,b)=>b.time-a.time)
  }
  function remove(row) {
    if (!row) return true
    const user=identity()
    if (!user || row.owner!==user.id || !row.id.startsWith(prefix(user)) || !user.can(row.kind)) return false
    try {
      const db=storage()
      if (db.getItem(row.id)!==JSON.stringify(row)) return false
      db.removeItem(row.id)
      return true
    } catch { failed(); return false }
  }
  function bind({kind,key,version,label,meta,read,restore}) {
    const user=identity()
    const writable = () => {
      const now=identity()
      return same(user,now) && now.can(kind)
    }
    let active=writable(), restored=false, row
    if (active) {
      const matches = list().filter(r=>r.kind===kind && r.key===key && r.version===version)
      row = selected ? matches.find(r=>r.id===selected) : matches[0]
      selected=undefined
      if (row) {
        try { restore(structuredClone(row.value)); restored=true }
        catch { row=null; notify('Không mở được nháp. Bản gốc vẫn còn trên thiết bị.') }
      }
    }
    function discard() {
      const ok=remove(row)
      if (ok) row=null
      return ok
    }
    function capture() {
      if (!active || !user || (!writable() && !rechecking(user.id))) return false
      try {
        const value=read()
        if (value==null) return discard()
        const db=storage()
        const reuse=row && db.getItem(row.id)===JSON.stringify(row)
        const id=reuse?row.id:prefix(user)+crypto.randomUUID()
        const next={id,owner:user.id,project:user.project,kind,key,version,label,meta,value,time:Date.now()}
        const serialized=JSON.stringify(next)
        db.setItem(id,serialized)
        row=JSON.parse(serialized)
        return true
      } catch { failed(); return false }
    }
    return {restored,capture,discard,get saved(){return !!row},dispose(){active=false}}
  }
  return {list,remove,bind,select(id){selected=id}}
}
