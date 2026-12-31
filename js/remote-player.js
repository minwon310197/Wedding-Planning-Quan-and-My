(function (global) {
  'use strict';

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const number = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
  const assetKey = asset => asset && JSON.stringify([asset.id, asset.path, asset.url]);
  const isTimed = channel => ['slide', 'video', 'music'].includes(channel.type);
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

  function createRemotePlayer(host, resolveFile, now = Date.now) {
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

    const makeSlot = () => ({ key: '', current: null, candidate: null, error: '', retryAt: 0, blocked: false });
    const visualSlot = makeSlot();
    const musicSlot = makeSlot();
    const surface = document.createElement('div');
    surface.className = 'remote-player-surface';
    Object.assign(surface.style, { position: 'absolute', inset: '0', overflow: 'hidden', background: '#000' });
    if (view.getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.append(surface);
    const isOnline = () => connected && view.navigator.onLine !== false;

    function release(record) {
      if (!record) return;
      view.clearTimeout(record.timeout);
      for (const [event, listener] of record.listeners) record.node.removeEventListener(event, listener);
      if (record.media) {
        record.node.pause();
        record.node.removeAttribute('src');
        record.node.load();
      }
      if (record.animation) record.animation.cancel();
      record.root.remove();
    }

    function active(slot, record) {
      return !destroyed && (slot.current === record || slot.candidate === record);
    }

    function addListener(record, event, listener) {
      record.node.addEventListener(event, listener);
      record.listeners.push([event, listener]);
    }

    function fail(slot, record) {
      if (!active(slot, record)) return;
      slot.error = record.asset.name || record.asset.id || 'Không mở được tệp';
      slot.retryAt = Date.now() + 4000;
      if (slot.candidate === record) slot.candidate = null;
      if (slot.current === record) slot.current = null;
      release(record);
      update();
    }

    function showCandidate(slot, record) {
      if (slot.candidate !== record || destroyed) return;
      view.clearTimeout(record.timeout);
      const previous = slot.current;
      slot.current = record;
      slot.candidate = null;
      slot.error = '';
      record.root.style.visibility = 'visible';
      release(previous);
      if (record.kind !== 'music' && record.root.animate) {
        const animations = {
          fade: [{ opacity: 0 }, { opacity: 1 }],
          slide: [{ opacity: 0, transform: 'translateX(5%)' }, { opacity: 1, transform: 'translateX(0)' }],
          zoom: [{ opacity: 0, transform: 'scale(1.04)' }, { opacity: 1, transform: 'scale(1)' }]
        };
        const transition = slot.presentation && slot.presentation.transition;
        const frames = animations[transition];
        if (frames && (!view.matchMedia || !view.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
          record.animation = record.root.animate(frames, { duration: 420, easing: 'ease-out' });
        }
      }
      update();
    }

    function placeVisual(record, channel) {
      if (!record || !channel) return;
      const fit = channel.fit || 'contain';
      const zoom = clamp(number(channel.zoom, 1), 0.1, 8);
      const x = clamp(number(channel.x, 50), 0, 100);
      const y = clamp(number(channel.y, 50), 0, 100);
      record.node.style.objectFit = fit === 'cover' ? 'cover' : 'contain';
      record.node.style.objectPosition = x + '% ' + y + '%';
      record.node.style.transformOrigin = x + '% ' + y + '%';
      record.node.style.transform = 'scale(' + zoom + ')';
      if (record.backdrop) {
        record.backdrop.style.display = fit === 'blur' ? '' : 'none';
        record.backdrop.style.objectPosition = x + '% ' + y + '%';
      }
      if (fit === 'blur' && record.backdropContext && record.node.readyState >= 2 &&
          record.canvasTime !== record.node.currentTime) {
        record.backdropContext.drawImage(record.node, 0, 0, record.backdrop.width, record.backdrop.height);
        record.canvasTime = record.node.currentTime;
      }
    }

    function stage(slot, kind, asset) {
      const media = kind === 'video' || kind === 'music';
      const node = document.createElement(kind === 'music' ? 'audio' : (media ? 'video' : 'img'));
      const root = kind === 'music' ? node : document.createElement('div');
      const record = { kind, media, asset, node, root, listeners: [], pendingPlay: false, backdrop: null, key: slot.key };
      slot.candidate = record;
      if (kind === 'music') {
        root.className = 'remote-player-audio';
        root.hidden = true;
      } else {
        root.className = 'remote-player-layer';
        root.setAttribute('aria-hidden', 'true');
        Object.assign(root.style, { position: 'absolute', inset: '0', overflow: 'hidden', visibility: 'hidden' });
        node.className = 'remote-player-media';
        Object.assign(node.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block' });
        const backdrop = document.createElement(kind === 'image' ? 'div' : 'canvas');
        backdrop.className = 'remote-player-backdrop';
        Object.assign(backdrop.style, {
          position: 'absolute', inset: '0', backgroundSize: 'cover', backgroundPosition: 'center',
          width: '100%', height: '100%', objectFit: 'cover',
          filter: 'blur(24px) brightness(.6)', transform: 'scale(1.12)'
        });
        root.append(backdrop);
        record.backdrop = backdrop;
        if (kind === 'image') {
          node.alt = '';
        } else {
          record.backdropContext = backdrop.getContext('2d');
          node.playsInline = true;
          node.setAttribute('playsinline', '');
        }
        root.append(node);
        placeVisual(record, slot.presentation);
      }
      surface.append(root);
      record.timeout = view.setTimeout(() => fail(slot, record), 25000);

      addListener(record, 'error', () => fail(slot, record));
      if (media) {
        node.preload = 'auto';
        node.muted = true;
        const rememberDuration = () => {
          if (!active(slot, record)) return;
          if (Number.isFinite(node.duration) && node.duration > 0) knownDurations.set(assetKey(asset), node.duration);
          if (record.backdropContext && node.videoWidth && node.videoHeight) {
            const scale = 128 / Math.max(node.videoWidth, node.videoHeight);
            const width = Math.max(1, Math.round(node.videoWidth * scale));
            const height = Math.max(1, Math.round(node.videoHeight * scale));
            if (record.backdrop.width !== width || record.backdrop.height !== height) {
              record.backdrop.width = width;
              record.backdrop.height = height;
              record.canvasTime = null;
            }
          }
          update();
        };
        addListener(record, 'loadedmetadata', rememberDuration);
        addListener(record, 'durationchange', rememberDuration);
        addListener(record, 'ended', rememberDuration);
        addListener(record, 'loadeddata', () => showCandidate(slot, record));
        addListener(record, 'canplay', () => showCandidate(slot, record));
      } else {
        addListener(record, 'load', () => showCandidate(slot, record));
      }
      Promise.resolve().then(() => resolveFile(asset)).then(url => {
        if (slot.candidate !== record || destroyed) return;
        if (typeof url !== 'string' || !url) {
          fail(slot, record);
          return;
        }
        if (record.kind === 'image') record.backdrop.style.backgroundImage = 'url(' + JSON.stringify(url) + ')';
        node.src = url;
        if (!media && node.complete && node.naturalWidth) showCandidate(slot, record);
        if (media && node.readyState >= 2) showCandidate(slot, record);
      }).catch(() => fail(slot, record));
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
          release(slot.current);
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
      if ((!slot.current || slot.current.key !== key) && !slot.candidate && Date.now() >= slot.retryAt) stage(slot, kind, asset);
    }

    function syncMedia(slot, currentCursor, playing, volume, muted, seek = false) {
      const record = slot.current;
      if (!record || record.key !== slot.key || !record.media) return;
      const node = record.node;
      node.volume = clamp(volume, 0, 1);
      node.muted = muted;
      if (node.readyState >= 1) {
        const lastFrame = record.kind === 'video' ? 0.03 : 0;
        const endpoint = Number.isFinite(node.duration) ? Math.max(0, node.duration - lastFrame) : Infinity;
        const position = Math.min(currentCursor.position, endpoint);
        if (Math.abs(node.currentTime - position) > (seek || !playing ? 0.08 : 0.7)) {
          try { node.currentTime = position; } catch { /* Seek can wait for metadata. */ }
        }
      }
      if (!playing) {
        node.pause();
        return;
      }
      if (!node.paused || record.pendingPlay || slot.blocked) return;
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
        const baseVisual = localVisual || state.visual;
        const baseVisualCursor = cursor(baseVisual, time, knownDurations);
        const { channel: visual, currentCursor: visualCursor } = effectiveVisual(baseVisual, time);
        const videoInterruption = interruption(baseVisual, state.music, time, baseVisualCursor);
        const restart = videoInterruption.restart === null ? pastMusicRestart : videoInterruption.restart;
        const music = state.music && (restart === null ? state.music : { ...state.music, at: restart, index: 0, position: 0 });
        const musicTime = time - pastMusicDelay - videoInterruption.delay;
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
        if (video) syncMedia(visualSlot, visualCursor, !locallyPaused && !visual.paused && !visualCursor.ended,
          number(visual.volume, 1), muted || visual.muted);
        if (music) {
          const fade = clamp(number(music.fade), 0, 60);
          const remaining = musicAsset ? durationOf(music, musicAsset, knownDurations) - musicCursor.position : Infinity;
          const envelope = fade ? clamp(Math.min(musicCursor.position, remaining) / fade, 0, 1) : 1;
          const gain = number(music.volume, 1) * envelope * (ducked ? 0.25 : 1);
          syncMedia(musicSlot, musicCursor, !locallyPaused && !music.paused && !musicCursor.ended && !interrupted && !stopped,
            gain, muted || music.muted);
        }
        snapshot = {
          rev: state.rev,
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
        const last = interruption(state.visual, state.music, eventTime, cursor(state.visual, eventTime, knownDurations));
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

    function keydown(event) {
      const target = event.target;
      if (event.repeat || event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented ||
          target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName))) return;
      if (event.code === 'Space') {
        event.preventDefault();
        localPauseAt = localPauseAt === null ? now() : null;
        update();
      } else if (event.key && event.key.toLowerCase() === 'm') {
        localMute = !localMute;
        visualSlot.blocked = false;
        musicSlot.blocked = false;
        update();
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
        const action = document.fullscreenElement ? document.exitFullscreen && document.exitFullscreen()
          : host.requestFullscreen && host.requestFullscreen();
        if (action && action.catch) action.catch(() => {});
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
      setConnected(value) {
        const next = Boolean(value);
        if (next === connected) return;
        connected = next;
        if (isOnline()) online();
        else update();
      },
      status() {
        return { ...snapshot, autoplayBlocked: visualSlot.blocked || musicSlot.blocked, audioEnabled };
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        view.clearInterval(timer);
        view.removeEventListener('keydown', keydown);
        view.removeEventListener('online', online);
        view.removeEventListener('offline', update);
        document.removeEventListener('visibilitychange', update);
        for (const slot of [visualSlot, musicSlot]) {
          release(slot.candidate);
          release(slot.current);
        }
        surface.remove();
      }
    };
  }

  global.createRemotePlayer = createRemotePlayer;
  global.remoteCursor = remoteCursor;
})(window);
