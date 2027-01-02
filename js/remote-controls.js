(function () {
  'use strict';

  const tabs = [
    ['still', 'Một ảnh'], ['image', 'Nhiều ảnh'], ['video', 'Video'], ['music', 'Nhạc nền'],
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
  const paths = {
    prev: 'M7 5v14M18 6v12l-8-6z', next: 'M17 5v14M6 6v12l8-6z', play: 'M8 5v14l11-7z', pause: 'M8 5v14M16 5v14',
    restart: 'M4 5v5h5M5 10a8 8 0 1 1-1 5', stop: 'M7 7h10v10H7z', volume: 'M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 0 6',
    muted: 'M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4', back10: 'M11 7l-5 5 5 5M18 7l-5 5 5 5', next10: 'M13 7l5 5-5 5M6 7l5 5-5 5',
    dark: 'M4 6h16v11H4zM9 20h6', up: 'M12 18V6M7 11l5-5 5 5', down: 'M12 6v12M7 13l5 5 5-5', remove: 'M7 7l10 10M17 7L7 17',
  };
  const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  const typeText = { image: 'Ảnh', slide: 'Trình chiếu', video: 'Video', black: 'Màn đen', music: 'Nhạc' };
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const find = (node, selector) => node.querySelector(selector);
  const action = (name, label, extra = '') => `<button type="button" data-act="${name}" ${extra}>${label}</button>`;
  const iconAction = (name, image, label, extra = '') => action(name, icon(image), `class="rc-icon" aria-label="${label}" title="${label}" ${extra}`);
  const select = (key, label, value) => `<label>${label}<select data-opt="${key}">${choices[key].map(([id, name]) =>
    `<option value="${id}" ${id === value ? 'selected' : ''}>${name}</option>`).join('')}</select></label>`;
  const range = (key, label, value, min, max, step = 1) => `<label>${label}<input data-opt="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"><output>${value}</output></label>`;
  const time = value => {
    const seconds = Math.floor(Math.max(0, Number(value) || 0));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  };
  const searchKey = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('vi').replace(/đ/g, 'd').trim();

  window.createRemoteControls = function (host, { getState, getLibrary, send, resolveFile, resolveThumb, notify, now = Date.now }) {
    const options = Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, { ...value }]));
    const selections = Object.fromEntries(tabs.map(([key]) => [key, { list: '', search: '', id: '', ids: [], shuffle: false }]));
    const commands = [];
    let tab = 'still';
    let sending = false;
    let sendingKey = '';
    let previewing = false;
    let destroyed = false;
    let libraryKey;
    let previewKey = 0;
    let livePreviewKey = 0;
    let liveKey = '';
    let queueKey = '';
    let cueThumbId = '';
    let shownPreview = '';
    let onAir = new Set();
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
      <div class="rc-side">
        <section class="rc-card rc-live" aria-label="Đang chiếu">
          <div class="rc-monitor" data-role="live-visual"></div>
          <div class="rc-copy"><strong data-role="live-title">Chưa phát nội dung</strong><small data-role="live-subtitle"></small></div>
          <div class="rc-transport" data-role="visual-actions">
            ${iconAction('visual-restart', 'restart', 'Phát lại từ đầu')}${iconAction('visual-prev', 'prev', 'Trước')}${iconAction('visual-pause', 'pause', 'Tạm dừng')}${iconAction('visual-next', 'next', 'Tiếp')}${iconAction('visual-stop', 'stop', 'Dừng hình')}
          </div>
          <div class="rc-track" data-role="visual-track" hidden>
            <div class="rc-seek">${iconAction('visual-seekback', 'back10', 'Lùi 10 giây')}<input type="range" min="0" max="1" step="0.1" value="0" aria-label="Vị trí video" data-live="visual-seek">${iconAction('visual-seeknext', 'next10', 'Tới 10 giây')}</div>
            <div class="rc-sound">${iconAction('visual-mute', 'volume', 'Tắt tiếng video')}<input type="range" min="0" max="100" value="100" aria-label="Âm lượng video" data-live="visual-volume"><small data-role="visual-time"></small></div>
          </div>
          <div class="rc-scenes">${action('standby', 'Ảnh chờ')}${action('black', 'Màn đen')}${action('stop-all', 'Dừng tất cả', 'class="rc-danger"')}</div>
        </section>
        <section class="rc-card rc-music" aria-label="Nhạc nền">
          <div class="rc-copy"><strong data-role="music-title">Chưa phát nhạc</strong><small data-role="music-subtitle"></small></div>
          <div class="rc-transport" data-role="music-actions">
            ${iconAction('music-restart', 'restart', 'Phát lại bài')}${iconAction('music-prev', 'prev', 'Bài trước')}${iconAction('music-pause', 'pause', 'Tạm dừng nhạc')}${iconAction('music-next', 'next', 'Bài sau')}${iconAction('music-stop', 'stop', 'Dừng nhạc')}
          </div>
          <div class="rc-track" data-role="music-track" hidden>
            <div class="rc-sound">${iconAction('music-mute', 'volume', 'Tắt tiếng nhạc')}<input type="range" min="0" max="100" value="80" aria-label="Âm lượng nhạc" data-live="music-volume">${action('music-duck', 'Giảm cho MC')}</div>
            <details><summary>Tua, lặp và hàng đợi</summary>
              <div class="rc-seek"><input type="range" min="0" max="1" step="0.1" value="0" aria-label="Vị trí bài nhạc" data-live="music-seek"><small data-role="music-time"></small></div>
              <div class="rc-options">
                <label>Lặp<select data-live="music-loop" aria-label="Chế độ lặp nhạc">${choices.loop.map(([value, name]) => `<option value="${value}">${name}</option>`).join('')}</select></label>
                <label>Nhỏ dần đầu, cuối bài (giây)<input data-live="music-fade" type="number" min="0" max="15" step="0.5" value="2"></label>
              </div>
              <ol class="rc-queue" data-role="queue-items" aria-label="Hàng đợi nhạc"></ol>
            </details>
          </div>
        </section>
      </div>
      <section class="rc-card rc-library" aria-label="Chọn nội dung phát">
        <div class="rc-tabs" role="group" aria-label="Bạn muốn chiếu gì?">${tabs.map(([key, label]) =>
          action('tab', label, `data-id="${key}" aria-pressed="${key === tab}"`)).join('')}</div>
        <p class="rc-guide" data-role="guide"></p>
        <div class="rc-filters">
          <input type="search" placeholder="Tìm theo tên" aria-label="Tìm theo tên" data-role="search">
          <select data-role="list" aria-label="Album hoặc danh sách phát"></select>
        </div>
        <details class="rc-settings"><summary>Cách chiếu <small data-role="settings-summary"></small></summary><div class="rc-options" data-role="options"></div></details>
        <div class="rc-batch" data-role="batch" hidden>
          ${action('all', 'Chọn tất cả')}${action('clear', 'Bỏ chọn hết')}
          <details data-role="review"><summary data-role="count"></summary><div data-role="picks"></div></details>
        </div>
        <div class="rc-assets" data-role="assets"></div>
        <div class="rc-foot">
          <div class="rc-preview" data-role="preview" hidden></div>
          <div class="rc-cue">
            <span class="rc-thumb" data-role="cue-thumb" aria-hidden="true"></span>
            <div class="rc-copy"><strong class="rc-selected" data-role="selected"></strong><small data-role="cue-note"></small></div>
            ${action('preview', 'Xem trước', 'aria-expanded="false"')}
            ${action('enqueue', 'Thêm vào hàng đợi', 'hidden')}
            ${action('take', 'Phát ngay', 'class="rc-primary"')}
          </div>
          <div class="rc-dock" data-role="dock" hidden>
            <small data-role="dock-title"></small>${iconAction('visual-prev', 'prev', 'Trước')}${iconAction('visual-pause', 'pause', 'Tạm dừng')}${iconAction('visual-next', 'next', 'Tiếp')}${iconAction('black', 'dark', 'Màn đen')}
          </div>
        </div>
      </section>`;

    const role = name => find(host, `[data-role="${name}"]`);
    const buttons = name => host.querySelectorAll(`button[data-act="${name}"]`);
    const button = name => buttons(name)[0];
    const name = (node, label) => { node.title = label; node.setAttribute('aria-label', label); };
    const draw = (node, image) => { if (node.dataset.icon !== image) { node.dataset.icon = image; node.innerHTML = icon(image); } };
    // Small transport buttons follow the operator once the main ones scroll out of view.
    const liveObserver = new IntersectionObserver(([entry]) => { role('dock').hidden = entry.isIntersecting || !entry.boundingClientRect.height; },
      { rootMargin: '-100px 0px 0px' });
    liveObserver.observe(find(host, '.rc-live'));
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

    function describeOptions() {
      const opts = options[tab];
      const label = key => choices[key].find(([id]) => id === opts[key])?.[1];
      role('settings-summary').textContent = ({
        image: () => [opts.interval + ' giây mỗi ảnh', label('transition'), label('fit'), selection().shuffle && 'Xáo trộn'],
        music: () => ['Âm lượng ' + Math.round(opts.volume * 100) + '%', label('loop'), selection().shuffle && 'Xáo trộn'],
        video: () => [label('fit'), label('policy'), selection().ids.length > 1 ? 'Phát lần lượt, giữ khung cuối' : 'Xong: ' + label('end')?.toLocaleLowerCase('vi')],
        still: () => [label('fit'), opts.zoom > 100 && 'Phóng ' + opts.zoom + '%'],
      })[tab]().filter(Boolean).join(' · ');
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
      describeOptions();
    }

    function picture(asset) {
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      return resolveThumb(asset).then(url => {
        img.src = url;
        return img.decode().catch(() => {});
      }).then(() => img.naturalWidth ? img : null);
    }

    const multiple = () => tab === 'image' || tab === 'video';
    function pickedAssets() {
      const form = selection();
      const byId = new Map((library().assets || []).map(item => [item.id, item]));
      return form.ids.map(id => byId.get(id)).filter(item => item?.type === tab);
    }

    function paintSelection(assets = visibleAssets()) {
      const form = selection();
      const picks = multiple() ? pickedAssets() : [];
      const order = new Map(picks.map((item, i) => [item.id, i + 1]));
      if (multiple()) {
        form.ids = [...order.keys()];
        if (!order.has(form.id)) form.id = form.ids.at(-1) || '';
      }
      const selected = multiple() ? getAsset(form.id) : assets.find(asset => asset.id === form.id);
      for (const entry of role('assets').querySelectorAll('[data-act="select"]')) {
        const id = entry.dataset.id;
        entry.setAttribute('aria-pressed', String(multiple() ? order.has(id) : id === selected?.id));
        entry.dataset.order = order.get(id) || '✓';
      }
      role('batch').hidden = !multiple();
      if (multiple()) {
        button('all').textContent = 'Chọn cả ' + assets.length + (tab === 'image' ? ' ảnh' : ' video');
        button('all').disabled = !assets.some(asset => !order.has(asset.id));
        button('clear').disabled = !picks.length;
        role('review').hidden = !picks.length;
        role('count').textContent = 'Đã chọn ' + picks.length;
        role('picks').innerHTML = picks.map((item, i) =>
          action('select', (i + 1) + '. ' + escape(item.name) + ' ×', `data-id="${escape(item.id)}" aria-label="Bỏ ${escape(item.name)}"`)).join('');
      }
      renderCue(selected, assets, picks);
    }

    function renderAssetList() {
      const assets = visibleAssets();
      thumbnailObserver.disconnect();
      role('assets').innerHTML = assets.length ? assets.map((asset, index) => `
        <button type="button" class="rc-asset" data-act="select" data-id="${escape(asset.id)}">
          <span class="rc-thumb" data-thumb="${index}" aria-hidden="true">${asset.type === 'music' ? '♪' : asset.type === 'video' ? '▶' : ''}</span>
          <span class="rc-asset-name">${escape(asset.name || typeText[asset.type])}${asset.duration ? `<small>${time(asset.duration)}</small>` : ''}</span>
        </button>`).join('') : `<p class="rc-empty">${library().assets?.length ? 'Không có nội dung phù hợp.' : 'Thư viện đang trống.'}</p>`;
      role('assets').scrollTop = 0;
      role('assets').classList.toggle('is-rows', tab === 'music');
      role('assets').querySelectorAll('[data-thumb]').forEach(thumb => {
        const asset = assets[Number(thumb.dataset.thumb)];
        if (asset.type === 'music') return;
        thumbnailJobs.set(thumb, () => picture(asset).then(img => {
          if (img && thumb.isConnected) thumb.replaceChildren(img);
        }).catch(() => {}));
        thumbnailObserver.observe(thumb);
      });
      paintSelection(assets);
      markLive();
    }

    function renderCue(selected, assets, picks) {
      const first = selected || (tab === 'music' ? assets[0] : null);
      const count = picks.length;
      const sequence = tab === 'video' && count > 1;
      role('guide').textContent = {
        still: 'Chọn một ảnh để giữ cố định trên màn hình.',
        image: 'Chạm ít nhất 2 ảnh theo thứ tự muốn chiếu. Chạm lại để bỏ.',
        video: 'Chọn một video hoặc chạm nhiều video để phát lần lượt.',
        music: 'Chọn bài bắt đầu. Nhạc sẽ phát tiếp theo danh sách đang xem.',
      }[tab];
      role('selected').textContent = first?.name || (tab === 'video' ? 'Chưa chọn video' : tab === 'music' ? 'Chưa có nhạc' : 'Chưa chọn ảnh');
      role('cue-note').textContent = tab === 'image' ? count < 2 ? 'Cần ít nhất 2 ảnh' :
        count + ' ảnh · ' + (selection().shuffle ? 'Xáo trộn' : options.image.interval + ' giây/ảnh')
        : sequence ? count + ' video · Theo thứ tự chọn'
        : tab === 'music' ? assets.length + ' bài' : selected?.duration ? time(selected.duration) : '';
      if (tab === 'video') {
        for (const key of ['end', 'loopOne']) find(role('options'), '[data-opt="' + key + '"]').closest('label').hidden = sequence;
        describeOptions();
      }
      const thumb = role('cue-thumb');
      thumb.replaceChildren();
      thumb.textContent = first?.type === 'music' ? '♪' : first?.type === 'video' ? '▶' : '';
      cueThumbId = first?.id;
      if (first && first.type !== 'music') picture(first).then(img => {
        if (img && cueThumbId === first.id) thumb.replaceChildren(img);
      }).catch(() => {});
      button('preview').disabled = !selected;
      button('take').disabled = !first || (tab === 'image' && count < 2);
      button('enqueue').disabled = !selected;
      button('take').textContent = tab === 'image' && count >= 2 ? 'Chiếu ' + count + ' ảnh'
        : sequence ? 'Phát ' + count + ' video' : modes[tab][1];
      renderPreview(selected);
    }

    function markLive() {
      for (const entry of role('assets').querySelectorAll('[data-act="select"]')) {
        entry.classList.toggle('is-live', onAir.has(entry.dataset.id));
      }
    }

    function renderLibrary() {
      const data = library();
      const mediaType = tab === 'still' ? 'image' : tab;
      const lists = (data.lists || []).filter(list => list.type === mediaType);
      const form = selection();
      if (form.list && form.list !== ':favorites' && !lists.some(list => list.id === form.list)) form.list = '';
      role('list').innerHTML = `<option value="">${mediaType === 'image' ? 'Tất cả ảnh' : mediaType === 'music' ? 'Tất cả nhạc' : 'Tất cả video'}</option><option value=":favorites">Yêu thích</option>` +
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

    function renderPreview(asset) {
      const panel = role('preview');
      const open = previewing && Boolean(asset);
      panel.hidden = !open;
      button('preview').setAttribute('aria-expanded', String(open));
      button('preview').textContent = open ? 'Đóng xem trước' : 'Xem trước';
      const shown = open ? asset.id : '';
      if (shown === shownPreview) return;
      shownPreview = shown;
      const key = ++previewKey;
      panel.replaceChildren();
      if (!open) return;
      panel.textContent = 'Đang mở…';
      const ready = element => {
        if (destroyed || key !== previewKey || !element) return;
        panel.replaceChildren(element);
        applyPreviewFit();
      };
      // The list picture is already here, so show it while the full file opens.
      if (asset.type === 'image') picture(asset).then(img => { if (!find(panel, 'img')) ready(img); }).catch(() => {});
      resolveFile(asset).then(url => {
        const element = media(asset, url, true);
        if (!element) throw new Error('Thiếu địa chỉ media');
        if (asset.type === 'image') return element.decode().then(() => ready(element));
        ready(element);
        if (key === previewKey) element.play().catch(() => {});
      }).catch(() => {
        if (!destroyed && key === previewKey) panel.textContent = 'Không mở được bản xem trước.';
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
      if (!Number.isInteger(index) || index < 0 || index >= channel?.items?.length) return mark;
      return { ...mark, index, position: played(status, key, position, channel.items[index]) };
    }

    // The report is a moment old. Add the time that has passed since, or every command would pull playback back.
    function played(status, key, position, asset) {
      const still = key === 'visual' ? status.paused || status.visualEnded : status.musicPaused || status.musicEnded;
      const since = still || status.loading || !status.sampledAt ? 0 : Math.max(0, now() - status.sampledAt) / 1000;
      return Math.min((Number(position) || 0) + since, Number(asset?.duration) || Infinity);
    }

    function renderLivePreview(channel, current) {
      const panel = role('live-visual');
      const key = JSON.stringify([channel?.type, current?.id, channel?.fit]);
      if (key === liveKey) return;
      liveKey = key;
      const previewId = ++livePreviewKey;
      const black = channel?.type === 'black';
      panel.classList.toggle('is-cover', channel?.fit === 'cover');
      if (!current) {
        panel.replaceChildren();
        panel.textContent = black ? 'Màn đen' : 'Chưa phát nội dung';
        return;
      }
      picture(current).then(img => {
        if (destroyed || previewId !== livePreviewKey) return;
        if (img) panel.replaceChildren(img);
        else panel.textContent = typeText[current.type];
      }).catch(() => { if (previewId === livePreviewKey) panel.textContent = typeText[current.type]; });
    }

    // A slider keeps the value under the operator's finger, and until the command it caused has been sent.
    const held = input => input.matches(':active') || commands.some(entry => entry.key === input.dataset.live) || sendingKey === input.dataset.live;

    function refreshTrack(key, channel, current, position) {
      const track = role(`${key}-track`);
      track.hidden = !channel;
      if (!channel) return;
      const duration = Number(current?.duration) || 0;
      const seek = liveInput(`${key}-seek`);
      const volume = liveInput(`${key}-volume`);
      const durationLabel = duration ? ` / ${time(duration)}` : '';
      if (!held(seek)) {
        seek.disabled = !duration;
        seek.max = duration || 1;
        seek.value = Math.min(duration || 1, position);
      }
      if (!held(volume)) volume.value = Math.round((channel.volume ?? 1) * 100);
      role(`${key}-time`).textContent = `${time(position)}${durationLabel}`;
      draw(button(`${key}-mute`), channel.muted ? 'muted' : 'volume');
      name(button(`${key}-mute`), (channel.muted ? 'Bật tiếng ' : 'Tắt tiếng ') + (key === 'music' ? 'nhạc' : 'video'));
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
      const key = JSON.stringify([channel?.items?.map(asset => [asset.id, asset.name]), index]);
      if (key === queueKey) return;
      queueKey = key;
      role('queue-items').innerHTML = (channel?.items || []).map((asset, itemIndex, items) =>
        `<li class="${itemIndex === index ? 'is-current' : ''}">
          ${action('queue-play', escape(asset.name || 'Bài nhạc'), `data-id="${itemIndex}" ${itemIndex === index ? 'aria-current="true"' : ''}`)}
          ${iconAction('queue-up', 'up', 'Đưa lên', `data-id="${itemIndex}" ${itemIndex === 0 ? 'disabled' : ''}`)}
          ${iconAction('queue-down', 'down', 'Đưa xuống', `data-id="${itemIndex}" ${itemIndex === items.length - 1 ? 'disabled' : ''}`)}
          ${iconAction('queue-remove', 'remove', 'Xóa khỏi hàng đợi', `data-id="${itemIndex}"`)}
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
      const count = displayVisual?.items?.length || 0;
      const following = count > 1 && displayVisual.type === 'slide' ? displayVisual.items[(visualIndex + 1) % count]?.name : '';
      role('live-subtitle').textContent = !displayVisual || displayVisual.type === 'black' ? '' :
        [actual?.error ? 'Không mở được ' + actual.error : visualDetail, count > 1 && `${visualIndex + 1}/${count}`, following && 'Tiếp: ' + following].filter(Boolean).join(' · ');
      role('dock-title').textContent = role('live-title').textContent;
      const dark = visual?.type === 'black';
      for (const node of buttons('black')) {
        const label = dark && visual.fallback ? 'Hiện lại' : 'Màn đen';
        node.setAttribute('aria-pressed', String(dark));
        if (node.classList.contains('rc-icon')) name(node, label);
        else node.textContent = label;
      }
      const air = [currentVisual?.id, currentMusic?.id].filter(Boolean);
      if (air.length !== onAir.size || air.some(id => !onAir.has(id))) {
        onAir = new Set(air);
        markLive();
      }
      role('music-title').textContent = actual?.musicName || currentMusic?.name || 'Chưa phát nhạc';
      role('music-subtitle').textContent = !music ? '' : music.mcVolume != null ? 'Đang giảm âm lượng cho MC'
        : music.paused ? 'Đang tạm dừng' : actual?.musicEnded ? 'Đã phát hết'
        : actual?.musicPaused && actual.type === 'video' ? 'Tự phát lại khi video xong' : music.items?.length > 1 ? `${musicIndex + 1}/${music.items.length}` : '';
      renderLivePreview(displayVisual, currentVisual);
      refreshTrack('visual', displayVisual?.type === 'video' ? visual : null, currentVisual, 
        actual ? played(actual, 'visual', actual.position, currentVisual) : visualCursor.position);
      refreshTrack('music', music, currentMusic, 
        actual ? played(actual, 'music', actual.musicPosition, currentMusic) : musicCursor.position);
      refreshQueue(music, musicIndex);
      find(host, '.rc-music').hidden = !music && tab !== 'music';
      for (const [key, channel] of [['visual', visual], ['music', music]]) {
        const canTransport = Boolean(channel && channel.type !== 'black' && channel.type !== 'image');
        const canSkip = canTransport && channel.items?.length > 1;
        role(`${key}-actions`).hidden = !channel || channel.type === 'black';
        for (const task of ['prev', 'next']) for (const node of buttons(`${key}-${task}`)) node.disabled = !canSkip;
        for (const node of buttons(`${key}-pause`)) {
          node.disabled = !canTransport;
          draw(node, channel?.paused || !canTransport ? 'play' : 'pause');
          name(node, (channel?.paused ? 'Tiếp tục' : 'Tạm dừng') + (key === 'music' ? ' nhạc' : ''));
        }
        button(`${key}-restart`).disabled = !canTransport;
      }
    }

    function refresh() {
      if (destroyed) return;
      if (libraryKey !== getLibrary()) {
        libraryKey = getLibrary();
        renderLibrary();
      }
      refreshLive();
    }

    function mediaItem(asset) {
      if (!asset.url && !asset.path) throw new Error(`Thiếu địa chỉ phát cho ${asset.name || 'tệp'}.`);
      const { id, type, path, url, thumb, thumbPath, driveId, size } = asset;
      return { id, type, name: asset.name, path, url, thumb, thumbPath, driveId, modifiedTime: asset.modifiedTime, size, duration: Number(asset.duration) || 0 };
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

    async function takeLive(source, form, opts, assets) {
      if (source === 'image' && assets.length < 2) return;
      if (source === 'video' && assets.length > 1) Object.assign(opts, { end: 'next', loop: 'off' });
      const chosen = source === 'image' || source === 'video' ? assets[0] : assets.find(asset => asset.id === form.id) || (source === 'music' && assets[0]);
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

    // Black keeps what was showing, so the same button brings it back where it stopped.
    function blackout() {
      const { visual } = state();
      if (visual?.type === 'black') {
        return send({ visual: visual.fallback ? { ...visual.fallback, at: now() } : standby(now()) });
      }
      let fallback = null;
      if (visual) {
        fallback = resetAt(visual, { fallback: null }, 'visual');
        if (visual.fallback && visual.end !== 'next') fallback.end = 'hold';
      }
      return send({ visual: { type: 'black', items: [], index: 0, position: 0, at: now(), fallback } });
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
      // Sound changes keep the channel clock, so playback does not move.
      if (['volume', 'mute', 'duck', 'fade'].includes(task)) return send({ [key]: { ...channel, ...patches[task] } });
      return send({ [key]: resetAt(channel, patches[task], key) });
    }

    // Commands run one after another and each reads the state left by the previous one, so quick presses all count.
    // A slider sends only its latest value.
    async function perform(operation, key = '') {
      if (destroyed) return;
      const waiting = key && commands.find(entry => entry.key === key);
      if (waiting) waiting.operation = operation;
      else commands.push({ operation, key });
      if (sending) return;
      sending = true;
      host.setAttribute('aria-busy', 'true');
      while (commands.length && !destroyed) {
        const command = commands.shift();
        sendingKey = command.key;
        try {
          await command.operation();
        } catch (error) {
          commands.length = 0;
          notify(error?.message || 'Không thể gửi lệnh.');
        }
      }
      sending = false;
      sendingKey = '';
      host.removeAttribute('aria-busy');
      refresh();
    }

    function choose(id) {
      const form = selection();
      if (multiple()) {
        form.ids = form.ids.includes(id) ? form.ids.filter(value => value !== id) : [...form.ids, id];
      }
      form.id = id;
      paintSelection();
    }

    function click(event) {
      const node = event.target.closest('button[data-act]');
      if (!node || !host.contains(node)) return;
      const { act, id } = node.dataset;
      if (act === 'tab') {
        if (tab === id) return;
        previewing = false;
        tab = id;
        role('review').open = false;
        find(host, '.rc-settings').open = false;
        refreshLive();
        buttons('tab').forEach(element => element.setAttribute('aria-pressed', String(element === node)));
        renderOptions();
        renderLibrary();
      } else if (act === 'all' || act === 'clear') {
        const form = selection();
        form.ids = act === 'clear' ? [] : [...new Set([...form.ids, ...visibleAssets().map(item => item.id)])];
        form.id = form.ids[0] || '';
        paintSelection();
      } else if (act === 'select') {
        choose(id);
      } else if (act === 'preview') {
        previewing = !previewing;
        renderPreview(getAsset(selection().id));
      } else if (act === 'take') {
        const source = tab;
        const form = { ...selection() };
        const opts = { ...options[source] };
        const assets = multiple() ? pickedAssets() : visibleAssets();
        perform(() => takeLive(source, form, opts, assets), 'take');
      } else if (act === 'standby') {
        perform(() => send({ visual: standby(now()) }));
      } else if (act === 'black') {
        perform(blackout);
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
        paintSelection();
        describeOptions();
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
      describeOptions();
      if (key === 'interval') paintSelection();
      // Framing a still needs the picture in sight.
      if (tab === 'still' && !previewing && selection().id) {
        previewing = true;
        renderPreview(getAsset(selection().id));
      }
      applyPreviewFit();
    }

    function input(event) {
      const element = event.target;
      if (element === role('search')) {
        selection().search = element.value;
        renderAssetList();
      } else if (element.dataset.opt && element.type === 'range') {
        updateOption(element);
      } else if (element.dataset.live?.endsWith('-volume')) {
        adjust(element);
      }
    }

    function adjust(element) {
      const [key, task] = element.dataset.live.split('-');
      const { value } = element;
      perform(() => transport(key, task, value), element.dataset.live);
    }

    function change(event) {
      const element = event.target;
      if (element === role('list')) {
        selection().list = element.value;
        renderAssetList();
      } else if (element.dataset.opt) {
        updateOption(element);
      } else if (element.dataset.live) {
        adjust(element);
      }
    }

    // The same keys as slide remotes and presentation software.
    function keydown(event) {
      const { target, key } = event;
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || !host.offsetParent ||
          target.closest?.('input,select,textarea,summary,dialog')) return;
      const { visual } = state();
      const moving = visual && !['black', 'image'].includes(visual.type);
      const many = moving && visual.items?.length > 1;
      let task;
      if (key === ' ' && !target.closest?.('button,a')) task = moving && (() => transport('visual', 'pause'));
      else if (key === 'ArrowRight' || key === 'PageDown') task = many && (() => transport('visual', 'next'));
      else if (key === 'ArrowLeft' || key === 'PageUp') task = many && (() => transport('visual', 'prev'));
      else if (key.toLowerCase() === 'b') task = blackout;
      if (!task) return;
      event.preventDefault();
      perform(task);
    }

    host.addEventListener('click', click);
    host.addEventListener('input', input);
    host.addEventListener('change', change);
    document.addEventListener('keydown', keydown);
    renderOptions();
    refresh();
    const timer = setInterval(refreshLive, 900);
    return {
      refresh,
      destroy() {
        destroyed = true;
        clearInterval(timer);
        thumbnailObserver.disconnect();
        liveObserver.disconnect();
        document.removeEventListener('keydown', keydown);
        host.removeEventListener('click', click);
        host.removeEventListener('input', input);
        host.removeEventListener('change', change);
        host.classList.remove('rc');
        host.replaceChildren();
      },
    };
  };
})();
