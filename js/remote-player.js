(function (global) {
  'use strict';

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const number = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
  const assetKey = asset => asset && JSON.stringify([asset.id, asset.path, asset.url]);
  const isTimed = channel => ['slide', 'video', 'music'].includes(channel.type);
  const isMedia = channel => Boolean(channel) && (channel.type === 'video' || channel.type === 'music');
  // A command normally reaches a display well within this time. Later than that, the display is joining a show in progress.
  const FRESH = 3000;
  const MAX_HOLD = 30000;
  const TRANSITIONS = {
    fade: [1000, [{ opacity: 0 }, { opacity: 1 }]],
    slide: [900, [{ opacity: 0, transform: 'translateX(6%)' }, { opacity: 1, transform: 'none' }]],
    zoom: [1200, [{ opacity: 0, transform: 'scale(1.06)' }, { opacity: 1, transform: 'none' }]]
  };
  const channelItems = channel => Array.isArray(channel && channel.items) ? channel.items : [];

  function durationOf(channel, asset, knownDurations) {
    if (channel.type === 'slide') return clamp(number(channel.interval, 5), 0.25, 86400);
    if (channel.type === 'video' || channel.type === 'music') {
      const duration = knownDurations && knownDurations.get(assetKey(asset));
      return duration || (number(asset.duration) > 0 ? asset.duration : Infinity);
    }
    return Infinity;
  }

  function cursor(channel, nowMs, knownDurations) {
    const items = channelItems(channel);
    if (!items.length || channel.type === 'black') return { index: -1, position: 0, ended: false, overdue: 0 };
    const initial = clamp(Math.trunc(number(channel.index)), 0, items.length - 1);
    if (!isTimed(channel)) return { index: initial, position: 0, ended: false, overdue: 0 };
    const durations = items.map(asset => durationOf(channel, asset, knownDurations));
    const advanced = channel.paused ? 0 : Math.max(0, nowMs - number(channel.at, nowMs)) / 1000;
    let position = Math.max(0, number(channel.position)) + advanced;
    const loop = channel.loop || (channel.type === 'slide' ? 'all' : 'off');

    if (loop === 'one') {
      const duration = durations[initial];
      return { index: initial, position: Number.isFinite(duration) ? position % duration : position, ended: false, overdue: 0 };
    }
    const last = channel.type === 'video' && channel.end !== 'next' && loop !== 'all'
      ? initial : items.length - 1;
    if (loop === 'all') {
      const cycle = durations.reduce((total, duration) => total + duration, 0);
      if (Number.isFinite(cycle)) position %= cycle;
    }

    let index = initial;
    while (position >= durations[index]) {
      if (index === last && loop !== 'all') {
        return { index, position: durations[index], ended: true, overdue: position - durations[index] };
      }
      position -= durations[index];
      index = (index + 1) % items.length;
    }
    return { index, position, ended: false, overdue: 0 };
  }

  function remoteCursor(channel, nowMs) {
    const { index, position, ended } = cursor(channel, nowMs);
    return { index, position, ended };
  }

  function videoKey(visual) {
    if (!visual || visual.type !== 'video') return '';
    return JSON.stringify([visual.at, visual.index, channelItems(visual).map(assetKey), visual.policy]);
  }

  function musicKey(music) {
    if (!music) return '';
    return JSON.stringify([music.at, music.position, music.index, music.paused, channelItems(music).map(assetKey)]);
  }

  // The item that plays after the current one, if the channel moves on by itself or the operator presses Next.
  function upcoming(channel, index) {
    const items = channelItems(channel);
    if (items.length < 2 || index < 0 || !isTimed(channel)) return null;
    return items[(index + 1) % items.length];
  }

  function createRemotePlayer(host, resolveFile, now = Date.now, onChange = () => {}) {
    const document = host.ownerDocument;
    const view = document.defaultView;
    const knownDurations = new Map();
    let state = null;
    let destroyed = false;
    let audioEnabled = false;
    let localMute = false;
    let localPauseAt = null;
    let localVisual = null;
    let connected = true;
    let pastMusicDelay = 0;
    let pastMusicRestart = null;
    let snapshot = {};
    let updateActive = false;
    let updateSeen = false;
    let changeKey = '';
    let wake = 0;
    let layer = 0;
    const closing = new Set();

    const makeSlot = () => ({
      key: '', current: null, candidate: null, warm: null, warmRetryAt: 0, error: '', retryAt: 0, blocked: false,
      channelKey: null, lag: 0, clock: 0, held: 0, holding: false, joining: false
    });
    const visualSlot = makeSlot();
    const musicSlot = makeSlot();
    const surface = document.createElement('div');
    surface.className = 'remote-player-surface';
    Object.assign(surface.style, { position: 'absolute', inset: '0', overflow: 'hidden', background: '#000', zIndex: '0' });
    if (view.getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.append(surface);
    const isOnline = () => connected && view.navigator.onLine !== false;

    function release(record) {
      if (!record) return;
      closing.delete(record);
      view.clearTimeout(record.timeout);
      for (const [event, listener] of record.listeners) record.node.removeEventListener(event, listener);
      if (record.animation) record.animation.cancel();
      for (const older of record.under.splice(0)) release(older);
      if (record.media) {
        record.node.pause();
        record.node.removeAttribute('src');
        record.node.load();
      }
      record.root.remove();
    }

    const calm = () => Boolean(view.matchMedia && view.matchMedia('(prefers-reduced-motion: reduce)').matches);

    // Dissolve to black instead of cutting when the picture is taken off.
    function dismiss(record) {
      if (!record) return;
      if (record.kind === 'music' || !record.root.animate || calm()) return release(record);
      if (record.media) record.node.pause();
      closing.add(record);
      record.root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, easing: 'ease-in-out', fill: 'forwards' })
        .onfinish = () => release(record);
    }

    function active(slot, record) {
      return !destroyed && 
        (slot.current === record || slot.candidate === record || slot.warm === record);
    }

    function addListener(record, event, listener) {
      record.node.addEventListener(event, listener);
      record.listeners.push([event, listener]);
    }

    function fail(slot, record) {
      if (!active(slot, record)) return;
      // The resolver may know another way to read the same file, for example a full download instead of a stream.
      const retryNow = Boolean(resolveFile.failed && resolveFile.failed(record.asset));
      const delay = retryNow ? 0 : 4000;
      if (slot.warm === record) {
        slot.warm = null;
        slot.warmRetryAt = Date.now() + delay;
        release(record);
        return;
      }
      if (!retryNow) slot.error = record.asset.name || record.asset.id || 'Không mở được tệp';
      slot.retryAt = Date.now() + delay;
      if (slot.candidate === record) {
        slot.candidate = null;
        release(record);
      } else {
        // Keep the last picture up while the file is opened again.
        record.failed = true;
        record.node.pause();
      }
      update();
    }

    function ready(slot, record) {
      if (destroyed) return;
      record.ready = true;
      if (slot.candidate === record) showCandidate(slot, record);
    }

    function showCandidate(slot, record) {
      view.clearTimeout(record.timeout);
      const previous = slot.current;
      slot.current = record;
      slot.candidate = null;
      slot.error = '';
      record.root.style.zIndex = String(++layer);
      record.root.style.visibility = 'visible';
      placeVisual(record, slot.presentation);
      const wanted = slot.presentation && slot.presentation.transition;
      const transition = wanted === 'none' ? null : TRANSITIONS[wanted] || TRANSITIONS.fade;
      if (record.kind !== 'music' && record.root.animate && transition && !calm()) {
        // The outgoing picture stays underneath until the new one covers it, so the screen never dips to black.
        if (previous) {
          record.under = [...previous.under.splice(0), previous];
          if (previous.media) previous.node.pause();
        }
        record.animation = record.root.animate(transition[1], { duration: transition[0], easing: 'ease-in-out' });
        record.animation.onfinish = () => {
          record.animation = null;
          for (const older of record.under.splice(0)) release(older);
        };
      } else {
        release(previous);
      }
      update();
    }

    // Blur a tiny copy once and let the GPU enlarge it. A full-screen CSS blur is recomputed on every frame.
    function paintBackdrop(record) {
      const { backdrop, backdropContext: context, node } = record;
      const width = node.naturalWidth || node.videoWidth;
      const height = node.naturalHeight || node.videoHeight;
      if (!context || !width || !height) return;
      const scale = 160 / Math.max(width, height);
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      if (backdrop.width !== w || backdrop.height !== h) {
        backdrop.width = w;
        backdrop.height = h;
      }
      if ('filter' in context) context.filter = 'blur(4px) brightness(.6)';
      context.drawImage(node, -8, -8, w + 16, h + 16);
      record.painted = true;
      record.paintedAt = Date.now();
    }

    function followFrames(slot, record) {
      if (record.following || !record.node.requestVideoFrameCallback) return;
      record.following = true;
      record.node.requestVideoFrameCallback(() => {
        record.following = false;
        if (destroyed || slot.current !== record || !record.blurred) return;
        if (Date.now() - record.paintedAt > 90) paintBackdrop(record);
        followFrames(slot, record);
      });
    }

    function placeVisual(record, channel) {
      if (!record || !channel || record.kind === 'music') return;
      const fit = channel.fit || 'contain';
      const zoom = clamp(number(channel.zoom, 1), 0.1, 8);
      const x = clamp(number(channel.x, 50), 0, 100);
      const y = clamp(number(channel.y, 50), 0, 100);
      const place = [fit, zoom, x, y].join();
      if (record.place !== place) {
        record.place = place;
        record.node.style.objectFit = fit === 'cover' ? 'cover' : 'contain';
        record.node.style.objectPosition = x + '% ' + y + '%';
        record.node.style.transformOrigin = x + '% ' + y + '%';
        record.node.style.transform = zoom === 1 ? '' : 'scale(' + zoom + ')';
        record.blurred = fit === 'blur';
        record.backdrop.style.display = record.blurred ? '' : 'none';
        record.backdrop.style.objectPosition = x + '% ' + y + '%';
      }
      if (!record.blurred || !record.ready) return;
      if (!record.painted || (record.media && !record.node.requestVideoFrameCallback)) paintBackdrop(record);
      if (record.media && record === visualSlot.current) followFrames(visualSlot, record);
    }

    function build(slot, kind, asset, key, presentation) {
      const media = kind === 'video' || kind === 'music';
      const node = document.createElement(kind === 'music' ? 'audio' : (media ? 'video' : 'img'));
      const root = kind === 'music' ? node : document.createElement('div');
      const record = { kind, media, asset, node, root, listeners: [], pendingPlay: false, backdrop: null, key, under: [] };
      if (kind === 'music') {
        root.className = 'remote-player-audio';
        root.hidden = true;
      } else {
        root.className = 'remote-player-layer';
        root.setAttribute('aria-hidden', 'true');
        Object.assign(root.style, { position: 'absolute', inset: '0', overflow: 'hidden', visibility: 'hidden', background: '#000' });
        node.className = 'remote-player-media';
        Object.assign(node.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block' });
        const backdrop = document.createElement('canvas');
        backdrop.className = 'remote-player-backdrop';
        const context = backdrop.getContext('2d');
        Object.assign(backdrop.style, {
          position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(1.06)',
          filter: context && !('filter' in context) ? 'blur(24px) brightness(.6)' : ''
        });
        root.append(backdrop);
        record.backdrop = backdrop;
        record.backdropContext = context;
        if (kind === 'image') {
          node.alt = '';
          node.decoding = 'async';
        } else {
          node.playsInline = true;
          node.setAttribute('playsinline', '');
        }
        root.append(node);
        placeVisual(record, presentation);
      }
      surface.append(root);

      addListener(record, 'error', () => fail(slot, record));
      if (media) {
        node.preload = 'auto';
        node.muted = true;
        const rememberDuration = () => {
          if (!active(slot, record)) return;
          if (Number.isFinite(node.duration) && node.duration > 0) knownDurations.set(assetKey(asset), node.duration);
          update();
        };
        const flowing = () => { record.stalled = false; };
        addListener(record, 'loadedmetadata', rememberDuration);
        addListener(record, 'durationchange', rememberDuration);
        addListener(record, 'ended', () => { flowing(); rememberDuration(); });
        addListener(record, 'waiting', () => { record.stalled = !node.ended; });
        for (const event of ['playing', 'timeupdate', 'pause']) addListener(record, event, flowing);
        addListener(record, 'loadeddata', () => ready(slot, record));
        addListener(record, 'canplay', () => ready(slot, record));
      } else {
        // Decode before showing so the first frame of the transition is not the one that pays for it.
        const decoded = () => ready(slot, record);
        addListener(record, 'load', () => {
          if (node.decode) node.decode().then(decoded, decoded);
          else decoded();
        });
      }
      Promise.resolve().then(() => resolveFile(asset)).then(url => {
        if (!active(slot, record)) return;
        if (typeof url !== 'string' || !url) fail(slot, record);
        else node.src = url;
      }).catch(() => fail(slot, record));
      return record;
    }

    function stage(slot, kind, asset) {
      const warm = slot.warm && slot.warm.key === slot.key ? slot.warm : null;
      if (warm) slot.warm = null;
      const record = warm || build(slot, kind, asset, slot.key, slot.presentation);
      slot.candidate = record;
      if (record.ready) {
        showCandidate(slot, record);
        return;
      }
      record.timeout = view.setTimeout(() => fail(slot, record), 25000);
    }

    // Load and decode the next item ahead of time.
    function prepare(slot, kind, asset, presentation) {
      const key = asset ? kind + ':' + assetKey(asset) : '';
      if (slot.warm && slot.warm.key !== key) {
        release(slot.warm);
        slot.warm = null;
        slot.warmRetryAt = 0;
      }
      if (!key || slot.warm || key === slot.key || Date.now() < slot.warmRetryAt) return;
      slot.warm = build(slot, kind, asset, key, presentation);
    }

    function select(slot, kind, asset, presentation) {
      slot.presentation = presentation;
      const key = asset ? kind + ':' + assetKey(asset) : '';
      if (slot.key !== key) {
        release(slot.candidate);
        slot.candidate = null;
        slot.key = key;
        slot.blocked = false;
        slot.error = '';
        slot.retryAt = 0;
        if (!asset || slot === musicSlot) {
          dismiss(slot.current);
          slot.current = null;
        } else if (slot.current && slot.current.media) {
          slot.current.node.pause();
        }
      }
      if (!asset) return;
      if (slot === visualSlot) {
        placeVisual(slot.current, presentation);
        placeVisual(slot.candidate, presentation);
      }
      if (!showing(slot) && !slot.candidate && Date.now() >= slot.retryAt) stage(slot, kind, asset);
    }

    const showing = slot => Boolean(slot.current && slot.current.key === slot.key && !slot.current.failed);

    /*
     * A video or song that is still loading must not lose its opening. The channel clock waits for the file,
     * and also while playback is starved of data, instead of seeking ahead and starving it again.
     */
    function follow(slot, channel, key, time) {
      if (slot.channelKey !== key) {
        const waited = isMedia(channel) ? time - number(channel.at, time) : -1;
        const first = isMedia(channel) && channelItems(channel)[clamp(Math.trunc(number(channel.index)), 0, channelItems(channel).length - 1)];
        const loaded = first && slot.current && !slot.current.failed && slot.current.key === channel.type + ':' + assetKey(first);
        slot.channelKey = key;
        slot.holding = Boolean(first && !loaded && !channel.paused && waited >= 0 && waited < FRESH);
        // A display that reconnects mid-show catches up with the others instead of starting its own clock.
        slot.joining = Boolean(first && !loaded && !slot.holding);
        slot.lag = slot.holding ? waited : 0;
        slot.held = slot.lag;
      } else if (slot.holding) {
        const passed = Math.max(0, time - slot.clock);
        slot.held += passed;
        if (slot.held <= MAX_HOLD) slot.lag += passed;
      } else {
        slot.held = 0;
      }
      slot.clock = time;
      return delayed(slot, channel, time);
    }

    const delayed = (slot, channel, time) => slot.lag && isMedia(channel)
      ? { ...channel, at: number(channel.at, time) + slot.lag } : channel;

    function hold(slot, playing) {
      if (showing(slot)) slot.joining = false;
      slot.holding = Boolean(playing && !slot.joining && !slot.blocked && !slot.error && slot.key &&
        (!showing(slot) || slot.current.stalled));
    }

    // Short ramps keep ducking and volume changes from clicking or jumping.
    function setVolume(record, target) {
      const clock = view.performance ? view.performance.now() : 0;
      const step = clock && record.volumeAt ? Math.max(0.01, (clock - record.volumeAt) / 500) : 1;
      const volume = record.volume === undefined ? target
        : record.volume + clamp(target - record.volume, -step, step);
      record.volumeAt = clock;
      if (record.volume !== volume) record.node.volume = record.volume = volume;
      return volume !== target;
    }

    function syncMedia(slot, currentCursor, playing, volume, muted) {
      const record = slot.current;
      if (!record || record.failed || record.key !== slot.key || !record.media) return false;
      const node = record.node;
      const ramping = setVolume(record, clamp(volume, 0, 1));
      if (node.muted !== muted) node.muted = muted;
      if (node.readyState >= 1) {
        const lastFrame = record.kind === 'video' ? 0.03 : 0;
        const endpoint = Number.isFinite(node.duration) ? Math.max(0, node.duration - lastFrame) : Infinity;
        const position = Math.min(currentCursor.position, endpoint);
        if (!(playing && record.stalled) && Math.abs(node.currentTime - position) > (!playing ? 0.08 : 0.7)) {
          try { node.currentTime = position; } catch { /* Seek can wait for metadata. */ }
        }
      }
      if (!playing) {
        if (!node.paused) node.pause();
        return false;
      }
      if (!node.paused || record.pendingPlay || slot.blocked) return ramping;
      record.pendingPlay = true;
      let playback;
      try { playback = node.play(); } catch (error) { playback = Promise.reject(error); }
      Promise.resolve(playback).catch(error => {
        if (!active(slot, record)) return;
        if (error && error.name === 'NotAllowedError') slot.blocked = true;
        else if (!error || error.name !== 'AbortError') fail(slot, record);
      }).finally(() => {
        record.pendingPlay = false;
      });
      return ramping;
    }

    function interruption(visual, music, time, currentCursor) {
      if (!visual || !music || visual.type !== 'video' || music.paused || !channelItems(visual).length) {
        return { delay: 0, restart: null, active: false };
      }
      const at = number(visual.at, time);
      const end = currentCursor.ended ? time - currentCursor.overdue * 1000 : time;
      const active = !currentCursor.ended && time >= at;
      const start = Math.max(at, number(music.at, at));
      if (time < at || end < start) return { delay: 0, restart: null, active: false };
      if (visual.policy === 'stop') return { delay: 0, restart: end, active };
      return { delay: visual.policy === 'pause' ? end - start : 0, restart: null, active };
    }

    function effectiveVisual(channel, time) {
      let current = channel;
      let currentCursor = cursor(current, time, knownDurations);
      for (let depth = 0; depth < 8 && current && current.type === 'video' && currentCursor.ended; depth++) {
        const end = current.end || 'hold';
        if (end === 'hold' || (end === 'next' && !current.fallback)) break;
        if (['back', 'image', 'next'].includes(current.end) && current.fallback) {
          current = { ...current.fallback, at: time - currentCursor.overdue * 1000 };
        } else {
          current = { type: 'black', items: [] };
        }
        currentCursor = cursor(current, time, knownDurations);
      }
      return { channel: current, currentCursor };
    }

    function update() {
      if (destroyed || !state) return;
      if (updateActive) {
        updateSeen = true;
        return;
      }
      updateActive = true;
      try {
        const time = localPauseAt === null ? now() : localPauseAt;
        const chosenVisual = localVisual || state.visual;
        const baseVisual = follow(visualSlot, chosenVisual, videoKey(chosenVisual), time);
        const baseVisualCursor = cursor(baseVisual, time, knownDurations);
        const { channel: visual, currentCursor: visualCursor } = effectiveVisual(baseVisual, time);
        const videoInterruption = interruption(chosenVisual, state.music, time, baseVisualCursor);
        const restart = videoInterruption.restart === null ? pastMusicRestart : videoInterruption.restart;
        const baseMusic = state.music && (restart === null ? state.music : { ...state.music, at: restart, index: 0, position: 0 });
        const musicTime = time - pastMusicDelay - videoInterruption.delay;
        const music = follow(musicSlot, baseMusic, musicKey(state.music), time);
        const musicCursor = cursor(music, musicTime, knownDurations);
        const visualAsset = visualCursor.index >= 0 && channelItems(visual)[visualCursor.index];
        const musicAsset = musicCursor.index >= 0 && channelItems(music)[musicCursor.index];
        const video = visual && visual.type === 'video';
        const muted = !audioEnabled || localMute;
        const stopped = videoInterruption.active && baseVisual.policy === 'stop';
        const interrupted = videoInterruption.active && baseVisual.policy === 'pause';
        const ducked = videoInterruption.active && baseVisual.policy === 'duck';
        const locallyPaused = localPauseAt !== null;
        select(visualSlot, video ? 'video' : 'image', visualAsset, visual);
        select(musicSlot, 'music', musicAsset, music);
        let next = 250;
        const playingVisual = !locallyPaused && Boolean(visual) && !visual.paused && !visualCursor.ended;
        const visualLeft = visualAsset ? (durationOf(visual, visualAsset, knownDurations) - visualCursor.position) * 1000 : Infinity;
        if (video && syncMedia(visualSlot, visualCursor, playingVisual, number(visual.volume, 1), muted || visual.muted)) next = 40;
        hold(visualSlot, video && visual === baseVisual && playingVisual);
        if (playingVisual && isTimed(visual)) next = Math.min(next, visualLeft);
        if (music) {
          const playingMusic = !locallyPaused && !music.paused && !musicCursor.ended && !interrupted && !stopped;
          const fade = clamp(number(music.fade), 0, 60);
          const remaining = musicAsset ? durationOf(music, musicAsset, knownDurations) - musicCursor.position : Infinity;
          const edge = Math.min(musicCursor.position, remaining);
          const envelope = fade ? clamp(edge / fade, 0, 1) : 1;
          const gain = number(music.volume, 1) * envelope * (ducked ? 0.25 : 1);
          if (syncMedia(musicSlot, musicCursor, playingMusic, gain, muted || music.muted) || (playingMusic && edge < fade)) next = Math.min(next, 40);
          hold(musicSlot, playingMusic);
          if (playingMusic) next = Math.min(next, remaining * 1000);
        } else {
          musicSlot.holding = false;
        }
        // One decoder at a time is enough: a following video only opens near the end of the current one.
        prepare(visualSlot, video ? 'video' : 'image',
          showing(visualSlot) && (!video || visualLeft < 20000) ? upcoming(visual, visualCursor.index) : null, visual);
        prepare(musicSlot, 'music', showing(musicSlot) ? upcoming(music, musicCursor.index) : null, music);
        view.clearTimeout(wake);
        // The steady timer runs every 250 ms. Wake in between for an exact cut or a smooth ramp.
        if (next < 250) wake = view.setTimeout(update, Math.max(16, next));
        snapshot = {
          rev: state.rev,
          sampledAt: time,
          type: visual ? visual.type : 'black',
          index: visualCursor.index,
          position: visualCursor.position,
          visualName: visualAsset && visualAsset.name || '',
          musicIndex: musicCursor.index,
          musicPosition: musicCursor.position,
          musicName: musicAsset && musicAsset.name || '',
          visualEnded: baseVisualCursor.ended,
          musicEnded: musicCursor.ended,
          paused: locallyPaused || Boolean(visual && visual.paused),
          musicPaused: locallyPaused || interrupted || stopped || Boolean(music && music.paused),
          muted,
          loading: Boolean(visualSlot.candidate || musicSlot.candidate),
          visualError: visualSlot.error,
          musicError: musicSlot.error,
          error: visualSlot.error || musicSlot.error,
          online: isOnline()
        };
        const nextKey = JSON.stringify([snapshot.rev, snapshot.type, snapshot.index, snapshot.musicIndex, snapshot.loading, snapshot.error,
          snapshot.visualEnded, snapshot.musicEnded, snapshot.paused, snapshot.musicPaused, snapshot.muted, snapshot.online,
          visualSlot.blocked || musicSlot.blocked]);
        if (nextKey !== changeKey) {
          changeKey = nextKey;
          Promise.resolve().then(() => { if (!destroyed) onChange(); });
        }
      } finally {
        updateActive = false;
      }
      if (updateSeen) {
        updateSeen = false;
        Promise.resolve().then(update);
      }
    }

    function apply(next, enabled = audioEnabled) {
      if (destroyed) return;
      if (next && state && Number.isFinite(next.rev) && Number.isFinite(state.rev) && next.rev < state.rev) return;
      if (enabled !== audioEnabled) {
        visualSlot.blocked = false;
        musicSlot.blocked = false;
      }
      audioEnabled = Boolean(enabled);
      if (!next) return;
      if (state && next.rev !== state.rev) {
        localPauseAt = null;
        localVisual = null;
      }
      if (!state || musicKey(state.music) !== musicKey(next.music)) {
        pastMusicDelay = 0;
        pastMusicRestart = null;
      } else if (videoKey(state.visual) !== videoKey(next.visual) && state.visual && state.visual.type === 'video') {
        const clientTime = now();
        const eventTime = Math.max(number(state.visual.at, clientTime),
          Math.min(clientTime, number(next.visual && next.visual.at, clientTime)));
        const last = interruption(state.visual, state.music, eventTime,
          cursor(delayed(visualSlot, state.visual, eventTime), eventTime, knownDurations));
        pastMusicDelay += last.delay;
        if (last.restart !== null) {
          pastMusicRestart = last.restart;
          pastMusicDelay = 0;
        }
      }
      state = next;
      update();
    }

    function unlockAudio() {
      visualSlot.blocked = false;
      musicSlot.blocked = false;
      localMute = false;
      update();
    }

    function togglePause() {
      localPauseAt = localPauseAt === null ? now() : null;
      update();
    }

    function toggleMute() {
      localMute = !localMute;
      visualSlot.blocked = false;
      musicSlot.blocked = false;
      update();
    }

    function toggleFullscreen() {
      const action = document.fullscreenElement ? document.exitFullscreen && document.exitFullscreen()
        : host.requestFullscreen && host.requestFullscreen();
      if (action && action.catch) action.catch(() => {});
    }

    function keydown(event) {
      const target = event.target;
      if (event.repeat || event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented ||
          target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName))) return;
      if (event.code === 'Space') {
        event.preventDefault();
        togglePause();
      } else if (event.key && event.key.toLowerCase() === 'm') {
        toggleMute();
      } else if (!isOnline() && state && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
        const time = localPauseAt === null ? now() : localPauseAt;
        const { channel, currentCursor } = effectiveVisual(localVisual || state.visual, time);
        const count = channelItems(channel).length;
        if (count < 2) return;
        event.preventDefault();
        const direction = event.key === 'ArrowLeft' ? -1 : 1;
        const index = (currentCursor.index + direction + count) % count;
        localVisual = { ...channel, index, position: 0, at: time };
        update();
      } else if (event.key && event.key.toLowerCase() === 'f') {
        toggleFullscreen();
      }
    }

    function online() {
      if (isOnline()) localVisual = null;
      if (visualSlot.error) visualSlot.retryAt = 0;
      if (musicSlot.error) musicSlot.retryAt = 0;
      update();
    }

    const timer = view.setInterval(update, 250);
    view.addEventListener('keydown', keydown);
    view.addEventListener('online', online);
    view.addEventListener('offline', update);
    document.addEventListener('visibilitychange', update);

    return {
      apply,
      unlockAudio,
      togglePause,
      toggleMute,
      toggleFullscreen,
      setConnected(value) {
        const next = Boolean(value);
        if (next === connected) return;
        connected = next;
        if (isOnline()) online();
        else update();
      },
      status() {
        return { ...snapshot, autoplayBlocked: visualSlot.blocked || musicSlot.blocked, localPaused: localPauseAt !== null, localMute, audioEnabled };
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        view.clearInterval(timer);
        view.clearTimeout(wake);
        view.removeEventListener('keydown', keydown);
        view.removeEventListener('online', online);
        view.removeEventListener('offline', update);
        document.removeEventListener('visibilitychange', update);
        for (const slot of [visualSlot, musicSlot]) {
          release(slot.warm);
          release(slot.candidate);
          release(slot.current);
        }
        for (const record of [...closing]) release(record);
        surface.remove();
      }
    };
  }

  global.createRemotePlayer = createRemotePlayer;
  global.remoteCursor = remoteCursor;
})(window);
