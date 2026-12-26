/*
 * Nhạc nền thiệp cưới.
 * - Phát file MP3 trong cấu hình, tăng âm lượng mượt từ 0.
 * - Hiệu ứng âm thanh (kim đĩa, mở thư, lật trang, chuông) đi theo nút nhạc: tắt nhạc là im hẳn.
 * - Nếu file trống/lỗi: tự chuyển sang giai điệu hộp nhạc tổng hợp bằng Web Audio API.
 */
'use strict';
window.WeddingMusic = (() => {
  const TARGET = 0.7
  const BOX_LEVEL = 0.45
  const BPM = 76
  const BEAT = 60 / BPM
  const BAR = BEAT * 3
  // Hợp âm mỗi ô nhịp (MIDI) và giai điệu [phách bắt đầu, nốt MIDI, độ dài phách].
  const CHORDS = [
    [48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50],
    [48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50],
    [41, 45, 48], [43, 47, 50], [40, 43, 47], [45, 48, 52],
    [41, 45, 48], [43, 47, 50], [48, 52, 55], [43, 47, 50]
  ]
  const MELODY = [
    [[0, 76, 1.5], [1.5, 74, .5], [2, 72, 1]],
    [[0, 72, 1], [1, 76, 1], [2, 79, 1]],
    [[0, 77, 1.5], [1.5, 76, .5], [2, 74, 1]],
    [[0, 74, 2], [2, 71, 1]],
    [[0, 72, 1.5], [1.5, 74, .5], [2, 76, 1]],
    [[0, 81, 1], [1, 79, 1], [2, 76, 1]],
    [[0, 77, 1], [1, 76, 1], [2, 74, 1]],
    [[0, 74, 3]],
    [[0, 81, 1.5], [1.5, 79, .5], [2, 77, 1]],
    [[0, 79, 1], [1, 77, 1], [2, 74, 1]],
    [[0, 76, 1.5], [1.5, 77, .5], [2, 79, 1]],
    [[0, 81, 2], [2, 76, 1]],
    [[0, 77, 1], [1, 81, 1], [2, 84, 1]],
    [[0, 83, 1.5], [1.5, 81, .5], [2, 79, 1]],
    [[0, 76, 1], [1, 74, 1], [2, 72, 1]],
    [[0, 71, 1.5], [1.5, 74, 1.5]]
  ]

  let audio = null
  let fallback = false
  let playing = false
  let wantPlay = false
  let canAdjustVolume = true
  let fadeFrame = 0
  let listeners = []
  let resumeOnVisible = false

  // ---------- Hộp nhạc Web Audio ----------
  let ctx = null
  let master = null
  let schedTimer = 0
  let nextBarTime = 0
  let barIndex = 0

  const freq = m => 440 * Math.pow(2, (m - 69) / 12)

  function ensureContext() {
    if (ctx) return true
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return false
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = 0
    const delay = ctx.createDelay(1)
    delay.delayTime.value = BEAT * 0.75
    const feedback = ctx.createGain()
    feedback.gain.value = 0.28
    const wet = ctx.createGain()
    wet.gain.value = 0.22
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = 5200
    master.connect(tone)
    tone.connect(ctx.destination)
    master.connect(delay)
    delay.connect(feedback)
    feedback.connect(delay)
    delay.connect(wet)
    wet.connect(tone)
    return true
  }

  function tine(time, midi, dur, amp) {
    const f = freq(midi)
    const end = time + Math.min(dur + 1.6, 3)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, time)
    env.gain.exponentialRampToValueAtTime(amp, time + 0.006)
    env.gain.exponentialRampToValueAtTime(0.0001, end)
    env.connect(master)
    const partials = [[1, 1], [2, 0.22], [5.4, 0.06]]
    for (const [ratio, level] of partials) {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = f * ratio
      g.gain.value = level
      osc.connect(g)
      g.connect(env)
      osc.start(time)
      osc.stop(end + 0.05)
    }
  }

  function scheduleBar(time, index) {
    const chord = CHORDS[index % CHORDS.length]
    tine(time, chord[0] + 12, BEAT, 0.09)
    tine(time + BEAT, chord[1] + 12, BEAT, 0.055)
    tine(time + 2 * BEAT, chord[2] + 12, BEAT, 0.055)
    for (const [offset, note, beats] of MELODY[index % MELODY.length]) {
      tine(time + offset * BEAT, note, beats * BEAT, 0.16)
    }
  }

  function scheduler() {
    while (nextBarTime < ctx.currentTime + 0.6) {
      scheduleBar(nextBarTime, barIndex)
      nextBarTime += BAR
      barIndex++
    }
  }

  function startBox() {
    if (!ensureContext()) return false
    const begin = () => {
      if (!schedTimer) {
        nextBarTime = ctx.currentTime + 0.08
        scheduler()
        schedTimer = window.setInterval(scheduler, 120)
      }
      const now = ctx.currentTime
      master.gain.cancelScheduledValues(now)
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now)
      master.gain.linearRampToValueAtTime(BOX_LEVEL, now + 2.5)
    }
    if (ctx.state === 'suspended') {
      ctx.resume().then(() => { if (wantPlay) begin() }, () => {
        if (wantPlay) {
          wantPlay = false
          setPlaying(false)
        }
      })
    } else begin()
    return true
  }

  function stopBox(immediate = false) {
    if (!ctx) return
    const now = ctx.currentTime
    master.gain.cancelScheduledValues(now)
    if (immediate) {
      master.gain.setValueAtTime(0, now)
      window.clearInterval(schedTimer)
      schedTimer = 0
      ctx.suspend().catch(() => {})
      return
    }
    master.gain.setValueAtTime(master.gain.value, now)
    master.gain.linearRampToValueAtTime(0, now + 0.6)
    window.setTimeout(() => {
      if (playing) return
      window.clearInterval(schedTimer)
      schedTimer = 0
      ctx.suspend().catch(() => {})
    }, 700)
  }

  // ---------- File MP3 ----------
  function fadeTo(target, ms, done) {
    cancelAnimationFrame(fadeFrame)
    const start = performance.now()
    const from = audio.volume
    const step = now => {
      const t = Math.min(1, (now - start) / ms)
      audio.volume = Math.max(0, Math.min(1, from + (target - from) * t))
      if (t < 1) fadeFrame = requestAnimationFrame(step)
      else if (done) done()
    }
    fadeFrame = requestAnimationFrame(step)
  }

  function useFallback() {
    if (fallback) return
    fallback = true
    cancelAnimationFrame(fadeFrame)
    if (audio) {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
    if (wantPlay) setPlaying(startBox())
  }

  function setPlaying(value) {
    playing = value
    for (const fn of listeners) fn(playing)
  }

  function init(url, onTime, effects = {}) {
    if (audio || fallback) return
    if (typeof url !== 'string' || !/^\.\/[\w\-./]+\.(mp3|m4a|ogg|wav)$/i.test(url)) {
      fallback = true
      return
    }
    audio = new Audio()
    audio.loop = true
    audio.preload = 'auto'
    audio.volume = 0
    audio.addEventListener('error', useFallback)
    if (onTime) audio.addEventListener('timeupdate', () => {
      if (playing && !fallback) onTime(audio.currentTime)
    })
    audio.src = url
    loadSounds(effects)
  }

  // ---------- Hiệu ứng âm thanh ----------
  let fx = null
  const bytes = {}
  const buffers = {}
  const sounding = new Map()
  let hush = 0

  /* Vài chục KB, tải sẵn khi khách còn ngắm phong bì để tiếng đầu tiên kịp đúng lúc chạm. */
  function loadSounds(sounds) {
    if (!window.AudioContext && !window.webkitAudioContext) return
    for (const [name, url] of Object.entries(sounds)) {
      bytes[name] = fetch(url).then(reply => reply.ok ? reply.arrayBuffer() : null).catch(() => null)
    }
  }

  /* Phải gọi trong lúc khách chạm thì iOS mới cho phát. Lỗi ở đây chỉ làm mất hiệu ứng, không ảnh hưởng nhạc. */
  function wakeSounds() {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC || fallback || !Object.keys(bytes).length) return
    try {
      fx ??= new AC()
      fx.resume().catch(() => {})
      for (const [name, loading] of Object.entries(bytes)) {
        buffers[name] ??= loading
          .then(data => data && new Promise((resolve, reject) => fx.decodeAudioData(data, resolve, reject)))
          .catch(() => null)
      }
    } catch { fx = null }
  }

  async function cue(name, delay = 0) {
    if (!fx || !playing || !buffers[name]) return
    const turn = hush
    if (delay) await new Promise(resolve => window.setTimeout(resolve, delay))
    const asked = performance.now()
    const buffer = await buffers[name]
    // Tải về quá trễ so với cử chỉ của khách thì bỏ, tiếng lệch hình còn khó chịu hơn không có tiếng.
    if (!buffer || !playing || turn !== hush || performance.now() - asked > 450) return
    silence(name)
    const source = fx.createBufferSource()
    const gain = fx.createGain()
    source.buffer = buffer
    source.connect(gain).connect(fx.destination)
    source.onended = () => { if (sounding.get(name)?.source === source) sounding.delete(name) }
    sounding.set(name, { source, gain })
    source.start()
  }

  /* Không kèm tên là dừng hết, kể cả tiếng còn đang hẹn giờ. */
  function silence(name) {
    if (!name) hush++
    for (const [key, { source, gain }] of sounding) {
      if (name && key !== name) continue
      gain.gain.setTargetAtTime(0, fx.currentTime, .04)
      source.stop(fx.currentTime + .2)
      sounding.delete(key)
    }
  }

  function play() {
    wantPlay = true
    cancelAnimationFrame(fadeFrame)
    if (fallback || !audio) {
      fallback = true
      setPlaying(startBox())
      return
    }
    wakeSounds()
    // Trên iOS Safari, audio.volume luôn là 1 (chỉ đọc).
    audio.volume = 0
    canAdjustVolume = audio.volume === 0
    const attempt = audio.play()
    setPlaying(true)
    if (attempt && typeof attempt.then === 'function') {
      attempt.then(() => {
        if (!wantPlay) audio.pause()
        else if (canAdjustVolume) fadeTo(TARGET, 4200)
      }, error => {
        if (error && error.name === 'NotAllowedError') {
          wantPlay = false
          setPlaying(false)
        } else useFallback()
      })
    } else if (canAdjustVolume) fadeTo(TARGET, 4200)
  }

  function pause(immediate = false) {
    silence()
    wantPlay = false
    setPlaying(false)
    if (fallback) stopBox(immediate)
    else if (audio) {
      cancelAnimationFrame(fadeFrame)
      if (immediate || !canAdjustVolume) audio.pause()
      else fadeTo(0, 500, () => { if (!wantPlay) audio.pause() })
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) {
      resumeOnVisible = true
      pause(true)
    } else if (!document.hidden && resumeOnVisible) {
      resumeOnVisible = false
      play()
    }
  })

  return Object.freeze({
    init,
    cue,
    silence,
    play,
    pause,
    toggle() { playing ? pause() : play() },
    get playing() { return playing },
    get usingFallback() { return fallback },
    onChange(fn) { listeners.push(fn) }
  })
})()
