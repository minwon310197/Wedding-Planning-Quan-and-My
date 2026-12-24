'use strict'
;(() => {
  const current = document.querySelector('meta[name="wedding-release"]')?.content
  if (!current) return

  const planner = document.querySelector('#cloudStatus')
  // Never reload a partially initialized planner without its draft and save guards.
  if (planner && typeof window.weddingUpdateBlocked !== 'function') return
  let checking = false
  let pending = false
  let lastInput = performance.now()
  let retry
  const pointers = new Set()
  const touch = () => { lastInput = performance.now() }
  for (const event of ['input','change','keydown','compositionend','wheel','scroll']) {
    document.addEventListener(event, touch, {capture:true, passive:true})
  }
  document.addEventListener('pointerdown', e => { pointers.add(e.pointerId); touch() }, true)
  for (const event of ['pointerup','pointercancel']) {
    document.addEventListener(event, e => { pointers.delete(e.pointerId); touch() }, true)
  }
  window.addEventListener('blur', () => pointers.clear())

  function blocked() {
    return document.hidden || !navigator.onLine || pointers.size ||
      performance.now() - lastInput < 5000 ||
      document.activeElement?.matches('input,textarea,select,[contenteditable=true]') ||
      document.querySelector('dialog[open],.dragging,.wd-save:enabled') ||
      window.weddingUpdateBlocked?.()
  }

  async function check() {
    clearTimeout(retry)
    if (checking || document.hidden || !navigator.onLine) return
    if (pending && blocked()) {
      retry = setTimeout(check, 3000)
      return
    }
    checking = true
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 12000)
    try {
      // Probe only the public page path. Never send OAuth or invitation parameters.
      const probe = new URL(location.pathname, location.origin)
      probe.searchParams.set('check', Date.now())
      const response = await fetch(probe, {cache:'no-store', credentials:'omit',
        redirect:'error', signal:controller.signal})
      if (!response.ok) return
      const next = (await response.text()).match(/<meta name="wedding-release" content="(\d{13})">/)?.[1]
      if (!next || next <= current) return
      pending = true
      // Recheck after the network request, including edits made while it was in flight.
      if (blocked()) {
        retry = setTimeout(check, 3000)
        return
      }
      const target = new URL(location.href)
      if (target.searchParams.get('release') === next) return
      target.searchParams.set('release', next)
      location.replace(target.href)
    } catch {
      // Keep the working page on network failure. The next poll retries.
    } finally {
      clearTimeout(timer)
      checking = false
    }
  }
  setInterval(check, 60000)
  window.addEventListener('online', check)
  window.addEventListener('pageshow', check)
  document.addEventListener('visibilitychange', check)
})()
