'use strict'
;(() => {
  const app = 'wedding-remote-offline-v1'
  const permission = {mode: 'readwrite'}
  const modes = new Set(['none', 'browser', 'folder'])
  const metadataName = /^[a-f0-9]{64}\.json$/
  const mediaName = /^media-[a-f0-9-]{36}\.[a-z0-9]{1,16}$/
  const mediaType = /^(?:image|video|audio)\/[a-z0-9][a-z0-9.+-]*$/
  const positive = value => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : 0
  const byteError = () => Error('Kích thước hoặc định dạng tệp tải về không hợp lệ.')
  const cancelled = () => new DOMException('Lượt tải ngoại tuyến đã dừng.', 'AbortError')

  async function assetKey(asset) {
    const source = [asset.id, asset.path, asset.driveId, asset.url, positive(asset.size), asset.modifiedTime]
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(source.map(value => value ?? ''))))
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
  }

  async function folderSetting(namespace, handle) {
    const save = handle !== undefined
    const db = await new Promise((resolve, reject) => {
      const opening = indexedDB.open(app, 1)
      opening.onupgradeneeded = () => opening.result.createObjectStore('folders')
      opening.onsuccess = () => resolve(opening.result)
      opening.onerror = () => reject(opening.error)
    })
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction('folders', save ? 'readwrite' : 'readonly')
        const folders = transaction.objectStore('folders')
        const request = save ? folders.put(handle, namespace) : folders.get(namespace)
        transaction.oncomplete = () => resolve(request.result)
        transaction.onabort = () => reject(transaction.error)
      })
    } finally {
      db.close()
    }
  }

  async function remove(dir, name) {
    try { await dir.removeEntry(name) }
    catch (error) { if (error.name !== 'NotFoundError') throw error }
  }

  async function readEntry(dir, name) {
    try {
      const file = await (await dir.getFileHandle(name)).getFile()
      if (!file.size || file.size > 1024) return null
      const {payload, mime, bytes} = JSON.parse(await file.text())
      if (!mediaName.test(payload) || !mediaType.test(mime) || positive(bytes) !== bytes) return null
      const data = await (await dir.getFileHandle(payload)).getFile()
      return data.size === bytes ? {data, mime, bytes} : null
    } catch (error) {
      if (['NotFoundError', 'SyntaxError', 'TypeError', 'TypeMismatchError'].includes(error.name)) return null
      throw error
    }
  }

  function mediaFile(entry, asset) {
    return new File([entry.data], asset.name || entry.data.name, {type: entry.mime, lastModified: entry.data.lastModified})
  }

  window.createRemoteOffline = function (namespace) {
    if (!/^[a-zA-Z0-9_-]{1,96}$/.test(namespace)) throw Error('Mã lưu trữ thiết bị không hợp lệ.')
    const setting = app + ':' + namespace
    const bookmark = 'Wedding-Remote-' + namespace
    let mode = 'none', folder, generation = 0, queued = Promise.resolve()
    const transfers = new Set()
    try {
      const saved = localStorage.getItem(setting)
      if (modes.has(saved)) mode = saved
    } catch {}

    function lock(suffix, type, task) {
      if (navigator.locks) return navigator.locks.request(setting + suffix, {mode: type}, task)
      if (suffix) return task()
      const next = queued.then(task)
      queued = next.catch(() => {})
      return next
    }

    function stopTransfers() {
      generation++
      for (const controller of transfers) controller.abort(cancelled())
    }

    async function directory(create = false, selected = mode) {
      if (selected === 'none') return null
      let root
      if (selected === 'browser') {
        if (!navigator.storage?.getDirectory || !window.FileSystemFileHandle?.prototype.createWritable)
          throw Error('Trình duyệt này chưa hỗ trợ bộ nhớ ngoại tuyến.')
        root = await navigator.storage.getDirectory()
      } else {
        root = folder || await folderSetting(namespace)
        folder = root
        if (!root || await root.queryPermission(permission) !== 'granted')
          throw Error('Hãy cấp lại quyền truy cập thư mục lưu ngoại tuyến.')
      }
      try { return await root.getDirectoryHandle(bookmark, {create}) }
      catch (error) {
        if (!create && error.name === 'NotFoundError') return null
        throw error
      }
    }

    function setMode(value) {
      localStorage.setItem(setting, value)
      stopTransfers()
      mode = value
      return mode
    }

    async function select(value) {
      if (!modes.has(value)) throw Error('Nơi lưu ngoại tuyến không hợp lệ.')
      if (value === 'folder') {
        if (!window.showDirectoryPicker) throw Error('Trình duyệt này chưa hỗ trợ chọn thư mục.')
        const picked = await window.showDirectoryPicker({mode: permission.mode, id: app})
        await picked.getDirectoryHandle(bookmark, {create: true})
        await folderSetting(namespace, picked)
        folder = picked
      } else if (value === 'browser') {
        await directory(true, value)
        await navigator.storage.persist?.().catch(() => false)
      }
      return setMode(value)
    }

    async function restore() {
      const root = folder || await folderSetting(namespace)
      if (!root || await root.requestPermission(permission) !== 'granted')
        throw Error('Hãy cấp lại quyền truy cập thư mục lưu ngoại tuyến.')
      await root.getDirectoryHandle(bookmark, {create: true})
      folder = root
      return setMode('folder')
    }

    async function get(asset) {
      if (mode === 'none') return null
      const start = generation
      try {
        const dir = await directory()
        const entry = dir && await readEntry(dir, await assetKey(asset) + '.json')
        return entry && start === generation ? mediaFile(entry, asset) : null
      } catch {
        return null
      }
    }

    async function put(asset, response, still = () => true, {rendered = asset.rendered === true} = {}) {
      const start = generation, selected = mode, controller = new AbortController()
      const check = () => {
        if (start !== generation || selected === 'none' || !still()) throw cancelled()
      }
      const body = response.body
      transfers.add(controller)
      try {
        check()
        const mime = (response.headers.get('Content-Type') || '').split(';', 1)[0].trim().toLowerCase()
        const category = asset.type === 'music' ? 'audio' : asset.type
        const matchingType = mime.startsWith(category + '/') || (category === 'audio' && mime === 'video/webm')
        if (response.status !== 200 || response.headers.has('Content-Range') || !body ||
            !mediaType.test(mime) || !matchingType ||
            (rendered && (asset.type !== 'image' || /^image\/hei[cfx]/.test(mime)))) throw byteError()
        const encoding = response.headers.get('Content-Encoding')
        const length = encoding && encoding.toLowerCase() !== 'identity' ? 0 : positive(response.headers.get('Content-Length'))
        const expected = rendered ? 0 : positive(asset.size)
        if (expected && length && length !== expected) throw byteError()
        const name = await assetKey(asset) + '.json'
        return await lock('', 'shared', () => lock(':' + name, 'exclusive', async () => {
          check()
          const dir = await directory(true, selected)
          check()
          const cached = await readEntry(dir, name)
          check()
          if (cached) return mediaFile(cached, asset)
          const extension = ({'image/jpeg': 'jpg', 'video/quicktime': 'mov', 'audio/mpeg': 'mp3',
            'audio/mp4': 'm4a', 'audio/x-wav': 'wav'})[mime] || mime.split('/')[1].split('+')[0].replace(/[^a-z0-9]/g, '').slice(0, 16)
          const payload = 'media-' + crypto.randomUUID() + '.' + extension
          let bytes = 0, dataWriter, indexWriter, committed = false
          try {
            const handle = await dir.getFileHandle(payload, {create: true})
            dataWriter = await handle.createWritable()
            const verify = new TransformStream({
              transform(chunk, stream) {
                check()
                bytes += chunk.byteLength
                if ((expected || length) && bytes > (expected || length)) throw byteError()
                stream.enqueue(chunk)
              },
              flush() {
                check()
                if (!bytes || ((expected || length) && bytes !== (expected || length))) throw byteError()
              }
            })
            await body.pipeThrough(verify).pipeTo(dataWriter, {preventClose: true, signal: controller.signal})
            check()
            await dataWriter.close()
            const data = await handle.getFile()
            if (data.size !== bytes) throw byteError()
            check()
            indexWriter = await (await dir.getFileHandle(name, {create: true})).createWritable()
            await indexWriter.write(JSON.stringify({payload, bytes, mime}))
            check()
            await indexWriter.close()
            committed = true
            return mediaFile({data, mime}, asset)
          } finally {
            if (!committed) {
              await dataWriter?.abort().catch(() => {})
              await indexWriter?.abort().catch(() => {})
              await remove(dir, payload).catch(() => {})
            }
          }
        }))
      } finally {
        transfers.delete(controller)
        if (body && !body.locked) body.cancel().catch(() => {})
      }
    }

    async function clear() {
      stopTransfers()
      const selected = mode
      return lock('', 'exclusive', async () => {
        const dir = await directory(false, selected)
        if (!dir) return
        for await (const [name, entry] of dir.entries()) {
          if (entry.kind === 'file' && (metadataName.test(name) || mediaName.test(name))) await remove(dir, name)
        }
      })
    }

    async function stats() {
      const result = {count: 0, bytes: 0}
      const dir = await directory()
      if (!dir) return result
      for await (const [name, entry] of dir.entries()) {
        if (entry.kind !== 'file' || !metadataName.test(name)) continue
        const saved = await readEntry(dir, name)
        if (!saved) continue
        result.count++
        result.bytes += saved.bytes
      }
      return result
    }

    return {select, restore, get, put, clear, stats, get mode() { return mode }}
  }
})()
