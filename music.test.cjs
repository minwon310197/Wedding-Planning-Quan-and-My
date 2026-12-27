const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')

test('Back restores music once, ignores stale aborts and respects manual pause', async () => {
  const events = {}
  const addEventListener = (name, fn) => { events[name] = fn }
  const window = { addEventListener }
  const document = { addEventListener, hidden: false }
  const attempts = []
  class Audio {
    addEventListener() {}
    pause() { this.paused = true }
    play() {
      this.paused = false
      return new Promise((resolve, reject) => attempts.push({ resolve, reject }))
    }
  }
  vm.runInNewContext(fs.readFileSync('js/music.js', 'utf8'), {
    window, document, Audio, cancelAnimationFrame() {}
  })
  const music = window.WeddingMusic
  music.init('./song.mp3')
  music.play()
  events.pagehide()
  document.hidden = true
  events.visibilitychange()
  events.pageshow()
  assert.equal(attempts.length, 1)
  document.hidden = false
  events.visibilitychange()
  events.focus()
  assert.equal(attempts.length, 2)
  attempts[0].reject({ name: 'AbortError' })
  attempts[1].reject({ name: 'NotAllowedError' })
  await Promise.resolve()
  assert.equal(music.usingFallback, false)
  assert.equal(music.playing, false)
  events.click({ target: { closest: () => null } })
  attempts[2].resolve()
  await Promise.resolve()
  assert.equal(music.playing, true)
  events.pagehide()
  events.pageshow()
  assert.equal(music.playing, false)
  attempts[3].resolve()
  await Promise.resolve()
  assert.equal(music.playing, true)
  music.pause(true)
  events.pagehide()
  events.pageshow()
  events.click({})
  assert.equal(attempts.length, 4)
  assert.equal(music.playing, false)
})
