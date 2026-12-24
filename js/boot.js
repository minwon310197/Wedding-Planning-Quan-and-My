;(() => {
  const started = performance.now()
  let failed = false
  let timeout
  const status = () => document.getElementById('bootStatus')

  function recover() {
    failed = true
    clearTimeout(timeout)
    if (!status() || status().hidden) return
    document.getElementById('bootLoading').hidden = true
    document.getElementById('bootFailure').hidden = false
    document.getElementById('bootRetry').hidden = false
  }

  function resourceError(event) {
    if (event.target instanceof HTMLScriptElement || event instanceof ErrorEvent) recover()
  }

  function ready() {
    clearTimeout(timeout)
    window.removeEventListener('error', resourceError, true)
    document.removeEventListener('wedding:boot-failed', recover)
  }

  function observe() {
    if (!status() || status().hidden) return ready()
    document.getElementById('bootRetry').addEventListener('click', event => {
      event.preventDefault()
      location.reload()
    })
    if (failed) recover()
    else timeout = setTimeout(() => {
      document.getElementById('bootFailure').textContent = 'Tải trang đang lâu hơn dự kiến.'
      recover()
    }, Math.max(0, 8000 - (performance.now() - started)))
  }

  window.addEventListener('error', resourceError, true)
  document.addEventListener('wedding:boot-failed', recover)
  document.addEventListener('wedding:boot-ready', ready, {once:true})
  // DOMContentLoaded waits for deferred dependencies, including a stalled download.
  if (document.readyState === 'loading') document.addEventListener('readystatechange', observe, {once:true})
  else observe()
})()
