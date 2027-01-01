(function () {
  'use strict';

  const tabs = [
    ['image', 'Trình chiếu'], ['music', 'Nhạc'], ['video', 'Video'], ['still', 'Ảnh tĩnh'],
  ];
  const modes = {
    image: ['slide', 'Chiếu bộ ảnh'],
    music: ['music', 'Phát nhạc'],
    video: ['video', 'Phát video'],
    still: ['image', 'Chiếu ảnh'],
  };
  const defaults = {
    image: { interval: 5, transition: 'fade', loop: 'all', fit: 'contain' },
    music: { volume: 0.8, fade: 2, loop: 'all' },
    video: { volume: 1, end: 'back', policy: 'pause', fit: 'contain', loop: 'off' },
    still: { fit: 'contain', zoom: 100, x: 50, y: 50 },
  };
  const choices = {
    transition: [['fade', 'Tan dần'], ['slide', 'Trượt'], ['zoom', 'Phóng nhẹ'], ['none', 'Không hiệu ứng']],
    loop: [['off', 'Tắt lặp'], ['all', 'Lặp danh sách'], ['one', 'Lặp một mục']],
    fit: [['contain', 'Vừa khung'], ['cover', 'Phủ kín'], ['blur', 'Nền mờ']],
    end: [['hold', 'Giữ khung cuối'], ['back', 'Trở về nội dung trước'], ['black', 'Màn đen'], ['image', 'Ảnh chờ'], ['next', 'Video tiếp theo']],
    policy: [['duck', 'Giảm nhạc nền'], ['pause', 'Tạm dừng nhạc nền'], ['keep', 'Giữ nhạc nền · tắt tiếng video'], ['stop', 'Dừng nhạc nền']],
  };
  const typeText = { image: 'Ảnh', slide: 'Trình chiếu', video: 'Video', black: 'Màn đen', music: 'Nhạc' };
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const find = (node, selector) => node.querySelector(selector);
  const action = (name, label, extra = '') => `<button type="button" data-act="${name}" ${extra}>${label}</button>`;
  const select = (key, label, value) => `<label>${label}<select data-opt="${key}">${choices[key].map(([id, name]) =>
    `<option value="${id}" ${id === value ? 'selected' : ''}>${name}</option>`).join('')}</select></label>`;
  const range = (key, label, value, min, max, step = 1) => `<label>${label}<input data-opt="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"><output>${value}</output></label>`;
  const time = value => {
    const seconds = Math.floor(Math.max(0, Number(value) || 0));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  };
  const searchKey = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('vi').replace(/đ/g, 'd').trim();

  window.createRemoteControls = function (host, { getState, getLibrary, send, resolveFile, notify, now = Date.now }) {
    const options = Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, { ...value }]));
    const selections = Object.fromEntries(tabs.map(([key]) => [key, { list: '', search: '', id: '', shuffle: false }]));
    const resolved = new Map();
    let tab = 'image';
    let busy = false;
    let destroyed = false;
    let libraryKey = '';
    let previewKey = 0;
    let livePreviewKey = 0;
    let liveKey = '';
    let queueKey = '';
    const thumbnailJobs = new WeakMap();
    const thumbnailObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        thumbnailObserver.unobserve(entry.target);
        thumbnailJobs.get(entry.target)?.();
      }
    }, { rootMargin: '90px' });

    host.classList.add('rc');
    host.innerHTML = `
      <section class="rc-live" aria-label="Điều khiển trực tiếp">
        <div class="rc-live-body">
          <div class="rc-live-visual" data-role="live-visual"></div>
          <div class="rc-live-copy"><span class="rc-live-label">ĐANG PHÁT</span><strong data-role="live-title">Chưa phát nội dung</strong><small data-role="live-subtitle"></small></div>
          <div class="rc-actions rc-visual-actions" data-role="visual-actions">
            ${action('visual-prev', 'Trước')}${action('visual-pause', 'Tạm dừng')}${action('visual-next', 'Tiếp')}${action('visual-restart', 'Phát lại')}${action('visual-stop', 'Dừng')}
          </div>
          <div class="rc-live-track" data-role="visual-track" hidden>
            <input type="range" min="0" max="1" step="0.1" value="0" aria-label="Vị trí video" data-live="visual-seek">
            <small data-role="visual-time"></small>
            <input type="range" min="0" max="100" value="100" aria-label="Âm lượng video" data-live="visual-volume">
            ${action('visual-mute', 'Tắt tiếng')}
            ${action('visual-seekback', '−10 giây')}${action('visual-seeknext', '+10 giây')}
          </div>
        </div>
        <div class="rc-live-music">
          <div class="rc-live-copy"><span class="rc-live-label">NHẠC NỀN</span><strong data-role="music-title">Chưa phát nhạc</strong><small data-role="music-subtitle"></small></div>
          <div class="rc-actions" data-role="music-actions">
            ${action('music-prev', 'Bài trước')}${action('music-pause', 'Tạm dừng')}${action('music-next', 'Bài sau')}${action('music-restart', 'Phát lại')}${action('music-stop', 'Dừng')}
          </div>
          <div class="rc-live-track" data-role="music-track" hidden>
            <input type="range" min="0" max="1" step="0.1" value="0" aria-label="Vị trí bài nhạc" data-live="music-seek">
            <small data-role="music-time"></small>
            <input type="range" min="0" max="100" value="80" aria-label="Âm lượng nhạc" data-live="music-volume">
            ${action('music-mute', 'Tắt tiếng')}${action('music-duck', 'Giảm cho MC')}
            <label class="rc-inline">Lặp<select data-live="music-loop" aria-label="Chế độ lặp nhạc">${choices.loop.map(([value, name]) => `<option value="${value}">${name}</option>`).join('')}</select></label>
            <label class="rc-inline">Fade (giây)<input data-live="music-fade" type="number" min="0" max="15" step="0.5" value="2" aria-label="Thời gian chuyển âm lượng"></label>
          </div>
          <details data-role="queue" hidden><summary>Hàng đợi nhạc</summary><ol class="rc-queue" data-role="queue-items"></ol></details>
        </div>
        <div class="rc-actions rc-scene-actions">
          ${action('standby', 'Ảnh chờ')}${action('black', 'Màn đen')}${action('stop-all', 'Dừng tất cả', 'class="rc-danger"')}
        </div>
      </section>
      <section class="rc-library" aria-label="Chọn nội dung phát">
        <div class="rc-tabs" role="tablist" aria-label="Loại nội dung">${tabs.map(([key, label]) =>
          action('tab', label, `role="tab" data-id="${key}" aria-selected="${key === tab}"`)).join('')}</div>
        <div class="rc-workbench">
          <div class="rc-browse">
            <div class="rc-filters">
              <label><span>Tìm media</span><input type="search" placeholder="Nhập tên tệp" data-role="search"></label>
              <label><span data-role="list-label">Album</span><select data-role="list" aria-label="Album hoặc danh sách phát"></select></label>
            </div>
            <div class="rc-assets" data-role="assets"></div>
          </div>
          <div class="rc-editor">
            <div class="rc-preview" data-role="preview"><span>Chọn nội dung để xem trước</span></div>
            <strong class="rc-selected" data-role="selected"></strong>
            <div class="rc-options" data-role="options"></div>
            <div class="rc-actions rc-take-actions">
              ${action('preview', 'Xem trước')}${action('take', 'Phát ngay', 'class="rc-primary"')}
              ${action('enqueue', 'Thêm vào hàng đợi', 'hidden')}
            </div>
          </div>
        </div>
      </section>`;

    const role = name => find(host, `[data-role="${name}"]`);
    const button = name => find(host, `button[data-act="${name}"]`);
    const liveInput = name => find(host, `[data-live="${name}"]`);
    const selection = () => selections[tab];
    const state = () => getState() || {};
    const library = () => getLibrary() || { assets: [], lists: [] };
    const getAsset = id => (library().assets || []).find(asset => asset.id === id);

    function visibleAssets() {
      const { assets = [], lists = [] } = library();
      const { search, list } = selection();
      const query = searchKey(search);
      const mediaType = tab === 'still' ? 'image' : tab;
      const stack = lists.find(entry => entry.id === list);
      const ordered = stack ? (stack.ids || []).map(getAsset).filter(Boolean) : assets;
      return ordered.filter(asset => asset.type === mediaType &&
        (list !== ':favorites' || asset.favorite) &&
        (!query || searchKey(asset.name).includes(query)));
    }

    function renderOptions() {
      const opts = options[tab];
      const fields = {
        image: () => `<label>Mỗi ảnh (giây)<input type="number" min="1" max="600" value="${opts.interval}" data-opt="interval"></label>${select('transition', 'Chuyển ảnh', opts.transition)}${select('fit', 'Khung chiếu', opts.fit)}${select('loop', 'Lặp', opts.loop)}`,
        music: () => `${range('volume', 'Âm lượng', Math.round(opts.volume * 100), 0, 100)}<label>Fade (giây)<input data-opt="fade" type="number" min="0" max="15" step="0.5" value="${opts.fade}"></label>${select('loop', 'Lặp', opts.loop)}`,
        video: () => `${range('volume', 'Âm lượng', Math.round(opts.volume * 100), 0, 100)}${select('fit', 'Khung chiếu', opts.fit)}${select('end', 'Khi video kết thúc', opts.end)}${select('policy', 'Nhạc nền khi chiếu', opts.policy)}<label class="rc-check"><input type="checkbox" data-opt="loopOne" ${opts.loop === 'one' ? 'checked' : ''}> Lặp video hiện tại</label>`,
        still: () => `${select('fit', 'Khung chiếu', opts.fit)}${range('zoom', 'Phóng to (%)', opts.zoom, 100, 300)}${range('x', 'Vị trí ngang (%)', opts.x, 0, 100)}${range('y', 'Vị trí dọc (%)', opts.y, 0, 100)}`,
      };
      const shuffle = tab === 'still' || tab === 'video' ? '' :
        `<label class="rc-check"><input type="checkbox" data-opt="shuffle" ${selection().shuffle ? 'checked' : ''}> Xáo trộn thứ tự</label>`;
      role('options').innerHTML = fields[tab]() + shuffle;
      button('enqueue').hidden = tab !== 'music';
    }

    function fileUrl(asset) {
      if (/\.drive$/.test(asset.path)) return resolveFile(asset);
      const key = JSON.stringify([asset.id, asset.path, asset.url]);
      if (!resolved.has(key)) {
        const pending = Promise.resolve().then(() => resolveFile(asset)).catch(error => {
          resolved.delete(key);
          throw error;
        });
        resolved.set(key, pending);
      }
      return resolved.get(key);
    }

    function renderAssetList() {
      const assets = visibleAssets();
      const selected = assets.find(asset => asset.id === selection().id);
      const selectedId = selected?.id;
      thumbnailObserver.disconnect();
      role('assets').innerHTML = assets.length ? assets.map((asset, index) => `
        <button type="button" class="rc-asset" data-act="select" data-id="${escape(asset.id)}" aria-pressed="${asset.id === selectedId}">
          <span class="rc-thumb" data-thumb="${index}" aria-hidden="true">${asset.type === 'music' ? '♪' : asset.type === 'video' ? '▶' : '◇'}</span>
          <span class="rc-asset-name">${escape(asset.name || typeText[asset.type])}${asset.favorite ? '<small>♥ Yêu thích</small>' : asset.duration ? `<small>${time(asset.duration)}</small>` : ''}</span>
        </button>`).join('') : '<p class="rc-empty">Không có nội dung phù hợp.</p>';
      role('assets').querySelectorAll('[data-thumb]').forEach(thumb => {
        const asset = assets[Number(thumb.dataset.thumb)];
        if (asset.type !== 'image') return;
        const img = new Image();
        img.alt = '';
        img.loading = 'lazy';
        const thumbnail = asset.thumb || asset.thumbUrl || asset.thumbnailUrl;
        thumbnailJobs.set(thumb, () => {
          Promise.resolve(thumbnail || fileUrl(asset)).then(url => {
            if (!thumb.isConnected || !url) return;
            img.src = url;
            thumb.replaceChildren(img);
          }).catch(() => {});
        });
        thumbnailObserver.observe(thumb);
      });
      role('selected').textContent = selected?.name || '';
      button('preview').disabled = !selected;
      button('take').disabled = !selected && !assets.length;
      button('enqueue').disabled = !selected;
      button('take').textContent = modes[tab][1];
    }

    function renderLibrary() {
      const data = library();
      const mediaType = tab === 'still' ? 'image' : tab;
      const lists = (data.lists || []).filter(list => list.type === mediaType);
      const form = selection();
      if (form.list && form.list !== ':favorites' && !lists.some(list => list.id === form.list)) form.list = '';
      role('list-label').textContent = mediaType === 'image' ? 'Album' : 'Danh sách phát';
      role('list').innerHTML = '<option value="">Tất cả</option><option value=":favorites">Yêu thích</option>' +
        lists.map(list => `<option value="${escape(list.id)}">${escape(list.name)}</option>`).join('');
      role('list').value = form.list;
      if (role('search').value !== form.search) role('search').value = form.search;
      renderAssetList();
    }

    function media(asset, url, controls) {
      if (!url) return null;
      const tag = { image: 'img', video: 'video', music: 'audio' }[asset.type];
      if (!tag) return null;
      const element = document.createElement(tag);
      if (tag === 'img') element.alt = asset.name || '';
      else {
        element.controls = controls;
        element.preload = controls ? 'metadata' : 'none';
        element.playsInline = true;
        if (!controls) element.muted = true;
      }
      element.src = url;
      return element;
    }

    function preview(asset, enablePlayback = false) {
      const panel = role('preview');
      const key = ++previewKey;
      panel.replaceChildren();
      if (!asset) {
        panel.textContent = 'Chọn nội dung để xem trước';
        return;
      }
      if (asset.type === 'music' && !enablePlayback) {
        panel.textContent = '♪ ' + (asset.name || 'Nhạc');
        return;
      }
      panel.textContent = 'Đang tải bản xem trước…';
      fileUrl(asset).then(url => {
        if (destroyed || key !== previewKey) return;
        const element = media(asset, url, true);
        if (!element) throw new Error('Thiếu địa chỉ media');
        panel.replaceChildren(element);
        applyPreviewFit();
        if (enablePlayback && asset.type !== 'image' && element.getClientRects().length) element.play().catch(() => {});
      }).catch(() => {
        if (!destroyed && key === previewKey) panel.textContent = 'Không thể tải bản xem trước.';
      });
    }

    function applyPreviewFit() {
      const element = find(role('preview'), 'img,video');
      if (!element) return;
      const opts = options[tab];
      element.style.objectFit = opts.fit === 'cover' ? 'cover' : 'contain';
      element.style.objectPosition = `${opts.x ?? 50}% ${opts.y ?? 50}%`;
      element.style.transformOrigin = element.style.objectPosition;
      element.style.transform = opts.zoom ? `scale(${opts.zoom / 100})` : '';
    }

    function cursor(channel) {
      if (!channel) return { index: 0, position: 0 };
      if (typeof window.remoteCursor === 'function') return window.remoteCursor(channel, now());
      const elapsed = channel.paused ? 0 : Math.max(0, (now() - Number(channel.at || now())) / 1000);
      return { index: channel.index || 0, position: (channel.position || 0) + elapsed };
    }

    function receiverStatus(current) {
      const { status, rev, seen } = current;
      return status?.started && status.rev === rev && (!seen || now() - seen < 12000) ? status : null;
    }

    function liveCursor(key, channel) {
      const mark = cursor(channel);
      const status = receiverStatus(state());
      if (!status || (key === 'visual' && status.type !== channel?.type)) return mark;
      const index = key === 'visual' ? status.index : status.musicIndex;
      const position = key === 'visual' ? status.position : status.musicPosition;
      return Number.isInteger(index) && index >= 0 && index < channel?.items?.length
        ? { ...mark, index, position: Number(position) || 0 } : mark;
    }

    function renderLivePreview(channel, current) {
      const key = JSON.stringify([channel?.type, current?.id, current?.url, current?.path]);
      if (key === liveKey) return;
      liveKey = key;
      const previewId = ++livePreviewKey;
      const panel = role('live-visual');
      panel.textContent = channel?.type === 'black' ? 'Màn đen' : channel?.type === 'video' ? '▶' : '◇';
      panel.classList.toggle('is-black', channel?.type === 'black');
      if (current?.type !== 'image') return;
      fileUrl(current).then(url => {
        if (destroyed || previewId !== livePreviewKey) return;
        const element = media(current, url, false);
        if (element) panel.replaceChildren(element);
      }).catch(() => {});
    }

    function refreshTrack(key, channel, current, position) {
      const track = role(`${key}-track`);
      track.hidden = !channel;
      if (!channel) return;
      const duration = Number(current?.duration) || 0;
      const seek = liveInput(`${key}-seek`);
      const volume = liveInput(`${key}-volume`);
      const durationLabel = duration ? ` / ${time(duration)}` : '';
      if (document.activeElement !== seek) {
        seek.disabled = !duration;
        seek.max = duration || 1;
        seek.value = Math.min(duration || 1, position);
      }
      if (document.activeElement !== volume) volume.value = Math.round((channel.volume ?? 1) * 100);
      role(`${key}-time`).textContent = `${time(position)}${durationLabel}`;
      button(`${key}-mute`).textContent = channel.muted ? 'Bật tiếng' : 'Tắt tiếng';
      button(`${key}-mute`).setAttribute('aria-pressed', String(Boolean(channel.muted)));
      if (key === 'music') {
        const loop = liveInput('music-loop');
        const fade = liveInput('music-fade');
        if (document.activeElement !== loop) loop.value = channel.loop || 'off';
        if (document.activeElement !== fade) fade.value = channel.fade ?? 2;
        button('music-duck').textContent = channel.mcVolume != null ? 'Khôi phục nhạc' : 'Giảm cho MC';
        button('music-duck').setAttribute('aria-pressed', String(channel.mcVolume != null));
      }
    }

    function refreshQueue(channel, index) {
      role('queue').hidden = !channel?.items?.length;
      const key = JSON.stringify([channel?.items?.map(asset => [asset.id, asset.name]), index]);
      if (key === queueKey) return;
      queueKey = key;
      role('queue-items').innerHTML = (channel?.items || []).map((asset, itemIndex, items) =>
        `<li class="${itemIndex === index ? 'is-current' : ''}">
          ${action('queue-play', escape(asset.name || 'Bài nhạc'), `data-id="${itemIndex}" ${itemIndex === index ? 'aria-current="true"' : ''}`)}
          ${action('queue-up', '↑', `data-id="${itemIndex}" aria-label="Đưa lên" ${itemIndex === 0 ? 'disabled' : ''}`)}
          ${action('queue-down', '↓', `data-id="${itemIndex}" aria-label="Đưa xuống" ${itemIndex === items.length - 1 ? 'disabled' : ''}`)}
          ${action('queue-remove', '×', `data-id="${itemIndex}" aria-label="Xóa khỏi hàng đợi"`)}
        </li>`).join('');
    }

    function refreshLive() {
      const current = state();
      const { visual, music } = current;
      const visualCursor = cursor(visual);
      const musicCursor = cursor(music);
      const actual = receiverStatus(current);
      const displayVisual = actual?.visualEnded && actual.type !== visual?.type
        ? (actual.type === 'black' ? { type: 'black', items: [] } : visual?.fallback || visual) : visual;
      const visualIndex = actual?.index ?? visualCursor.index;
      const musicIndex = actual?.musicIndex ?? musicCursor.index;
      const currentVisual = displayVisual?.items?.[visualIndex];
      const currentMusic = music?.items?.[musicIndex];
      role('live-title').textContent = actual?.visualName || currentVisual?.name ||
        (displayVisual ? typeText[displayVisual.type] : 'Chưa phát nội dung');
      const visualPaused = displayVisual?.type !== 'image' && (actual?.paused ?? displayVisual?.paused);
      const visualDetail = actual?.loading ? 'Đang tải' : visualPaused ? 'Đang tạm dừng' : typeText[displayVisual?.type];
      role('live-subtitle').textContent = !displayVisual || displayVisual.type === 'black' ? '' :
        `${visualDetail || ''}${displayVisual.items?.length > 1 ? ` · ${visualIndex + 1}/${displayVisual.items.length}` : ''}`;
      role('music-title').textContent = actual?.musicName || currentMusic?.name || 'Chưa phát nhạc';
      role('music-subtitle').textContent = !music ? '' : music.mcVolume != null ? 'Đang giảm âm lượng cho MC'
        : (actual?.musicPaused ?? music.paused) ? 'Đang tạm dừng' : '';
      renderLivePreview(displayVisual, currentVisual);
      refreshTrack('visual', displayVisual?.type === 'video' ? visual : null, currentVisual, actual?.position ?? visualCursor.position);
      refreshTrack('music', music, currentMusic, actual?.musicPosition ?? musicCursor.position);
      refreshQueue(music, musicIndex);
      for (const [key, channel] of [['visual', visual], ['music', music]]) {
        const canTransport = Boolean(channel && channel.type !== 'black' && channel.type !== 'image');
        const canSkip = canTransport && channel.items?.length > 1;
        role(`${key}-actions`).hidden = !channel;
        for (const task of ['prev', 'next']) button(`${key}-${task}`).hidden = !canSkip;
        button(`${key}-pause`).hidden = !canTransport;
        button(`${key}-pause`).textContent = channel?.paused ? 'Tiếp tục' : 'Tạm dừng';
        button(`${key}-restart`).hidden = !canTransport;
        button(`${key}-stop`).disabled = !channel;
      }
    }

    function refresh() {
      if (destroyed) return;
      const nextLibraryKey = JSON.stringify(library());
      if (libraryKey !== nextLibraryKey) {
        libraryKey = nextLibraryKey;
        renderLibrary();
      }
      refreshLive();
    }

    function mediaItem(asset) {
      if (!asset.url && !asset.path) throw new Error(`Thiếu địa chỉ phát cho ${asset.name || 'tệp'}.`);
      return { ...asset, duration: Number(asset.duration) || 0 };
    }

    function resetAt(channel, patch = {}, key) {
      const mark = key ? liveCursor(key, channel) : cursor(channel);
      return { ...channel, index: mark.index, position: mark.position, at: now(), ...patch };
    }

    function shuffled(items) {
      const deck = [...items];
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      return deck;
    }

    function standby(at) {
      const background = getAsset(library().background);
      return background ? {
        type: 'image', items: [mediaItem(background)], at, index: 0, position: 0, fit: 'contain', paused: true,
      } : { type: 'black', items: [], at, index: 0, position: 0 };
    }

    async function takeLive() {
      const source = tab;
      const form = { ...selection() };
      const opts = { ...options[source] };
      const assets = visibleAssets();
      const chosen = assets.find(asset => asset.id === form.id) || assets[0];
      if (!chosen) return;
      const deck = source === 'still' ? [chosen] : form.shuffle ? shuffled(assets) : assets;
      const items = deck.map(mediaItem);
      const channel = {
        type: modes[source][0], items, index: form.shuffle ? 0 : Math.max(0, deck.indexOf(chosen)),
        at: now(), position: 0, paused: false, muted: false, loop: 'off', ...opts,
      };
      if (source === 'still') channel.zoom = opts.zoom / 100;
      if (source === 'music') return send({ music: channel });
      if (source === 'video') {
        channel.muted = opts.policy === 'keep';
        const { visual, music } = state();
        if (opts.end === 'back') channel.fallback = visual ? resetAt(visual, { fallback: null }, 'visual') : standby(now());
        if (opts.end === 'image') channel.fallback = standby(now());
        channel.at = now();
        if (opts.policy === 'stop' && music) return send({ visual: channel, music: null });
      }
      return send({ visual: channel });
    }

    async function queueEdit(task, index) {
      const music = state().music;
      if (task === 'enqueue') {
        const asset = visibleAssets().find(entry => entry.id === selection().id);
        if (!asset) return;
        const item = mediaItem(asset);
        const latest = state().music;
        if (!latest) return send({
          music: { type: 'music', items: [item], index: 0, position: 0, at: now(), paused: true, ...options.music },
        });
        return send({ music: resetAt(latest, { items: [...latest.items, item] }, 'music') });
      }
      if (!music?.items?.[index]) return;
      const mark = liveCursor('music', music);
      if (task === 'queue-play') return send({ music: resetAt(music, { index, position: 0, paused: false }) });
      const items = [...music.items];
      let nextIndex = mark.index;
      let position = mark.position;
      if (task === 'queue-remove') {
        items.splice(index, 1);
        if (!items.length) return send({ music: null });
        if (index === mark.index) {
          nextIndex = Math.min(index, items.length - 1);
          position = 0;
        } else if (index < mark.index) nextIndex--;
      } else {
        const target = index + (task === 'queue-up' ? -1 : 1);
        if (!items[target]) return;
        [items[index], items[target]] = [items[target], items[index]];
        if (mark.index === index) nextIndex = target;
        else if (mark.index === target) nextIndex = index;
      }
      return send({ music: resetAt(music, { index: nextIndex, position, items }) });
    }

    async function transport(key, task, value) {
      const channel = state()[key];
      if (!channel) return;
      if (task === 'stop') return send({ [key]: null });
      const mark = liveCursor(key, channel);
      const duration = Number(channel.items?.[mark.index]?.duration) || Infinity;
      const patches = {
        pause: { paused: !channel.paused },
        restart: { position: 0, paused: false },
        prev: { index: (mark.index + channel.items.length - 1) % channel.items.length, position: 0 },
        next: { index: (mark.index + 1) % channel.items.length, position: 0 },
        mute: { muted: !channel.muted },
        duck: channel.mcVolume != null ?
          { volume: channel.mcVolume, mcVolume: null } : { volume: (channel.volume ?? 1) * 0.22, mcVolume: channel.volume ?? 1 },
        seek: { position: Number(value) },
        seekback: { position: Math.max(0, mark.position - 10) },
        seeknext: { position: Math.min(duration, mark.position + 10) },
        volume: { volume: Number(value) / 100, mcVolume: null },
        loop: { loop: value },
        fade: { fade: Math.min(15, Math.max(0, Number(value) || 0)) },
      };
      return send({ [key]: resetAt(channel, patches[task], key) });
    }

    async function perform(operation) {
      if (busy || destroyed) return;
      busy = true;
      host.setAttribute('aria-busy', 'true');
      try {
        await operation();
      } catch (error) {
        notify(error?.message || 'Không thể gửi lệnh.');
      } finally {
        busy = false;
        host.removeAttribute('aria-busy');
        refresh();
      }
    }

    function choose(id) {
      selection().id = id;
      for (const entry of role('assets').querySelectorAll('[data-act="select"]')) {
        entry.setAttribute('aria-pressed', String(entry.dataset.id === id));
      }
      const asset = getAsset(id);
      role('selected').textContent = asset?.name || '';
      button('preview').disabled = !asset;
      button('enqueue').disabled = !asset;
      preview(asset);
    }

    function click(event) {
      const node = event.target.closest('button[data-act]');
      if (!node || !host.contains(node)) return;
      const { act, id } = node.dataset;
      if (act === 'tab') {
        if (tab === id) return;
        tab = id;
        host.querySelectorAll('[role="tab"]').forEach(element => element.setAttribute('aria-selected', String(element === node)));
        renderLibrary();
        renderOptions();
        preview(visibleAssets().find(asset => asset.id === selection().id));
      } else if (act === 'select') {
        choose(id);
      } else if (act === 'preview') {
        preview(getAsset(selection().id), true);
      } else if (act === 'take') {
        perform(takeLive);
      } else if (act === 'standby') {
        perform(() => send({ visual: standby(now()) }));
      } else if (act === 'black') {
        perform(() => send({ visual: { type: 'black', items: [], index: 0, position: 0, at: now() } }));
      } else if (act === 'stop-all') {
        perform(() => send({ visual: standby(now()), music: null }));
      } else if (act === 'enqueue' || act.startsWith('queue-')) {
        perform(() => queueEdit(act, Number(id)));
      } else {
        const [key, task] = act.split('-');
        perform(() => transport(key, task));
      }
    }

    function updateOption(input) {
      const key = input.dataset.opt;
      if (key === 'shuffle') {
        selection().shuffle = input.checked;
        return;
      }
      if (key === 'loopOne') {
        options[tab].loop = input.checked ? 'one' : 'off';
        return;
      }
      if (input.type === 'number' || input.type === 'range') {
        const value = Math.min(Number(input.max), Math.max(Number(input.min), Number(input.value)));
        options[tab][key] = key === 'volume' ? value / 100 : value;
        const output = find(input.parentElement, 'output');
        if (output) output.value = value;
      } else {
        options[tab][key] = input.value;
      }
      applyPreviewFit();
    }

    function input(event) {
      const element = event.target;
      if (element === role('search')) {
        selection().search = element.value;
        renderAssetList();
        if (!visibleAssets().some(asset => asset.id === selection().id)) preview(null);
      } else if (element.dataset.opt && element.type === 'range') {
        updateOption(element);
      }
    }

    function change(event) {
      const element = event.target;
      if (element === role('list')) {
        selection().list = element.value;
        renderAssetList();
        preview(visibleAssets().find(asset => asset.id === selection().id));
      } else if (element.dataset.opt) {
        updateOption(element);
      } else if (element.dataset.live) {
        const [key, task] = element.dataset.live.split('-');
        perform(() => transport(key, task, element.value));
      }
    }

    host.addEventListener('click', click);
    host.addEventListener('input', input);
    host.addEventListener('change', change);
    renderOptions();
    refresh();
    const timer = setInterval(refreshLive, 900);
    return {
      refresh,
      destroy() {
        destroyed = true;
        clearInterval(timer);
        thumbnailObserver.disconnect();
        host.removeEventListener('click', click);
        host.removeEventListener('input', input);
        host.removeEventListener('change', change);
        host.classList.remove('rc');
        host.replaceChildren();
      },
    };
  };
})();
