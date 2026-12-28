(function () {
  'use strict';

  const versions = ['Ảnh gốc', 'Ảnh studio'];
  const fields = [['color', 'Màu sắc'], ['face', 'Gương mặt'], ['bg', 'Hậu cảnh']];
  const icons = {
    search: 'M21 21l-4.4-4.4M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
    copy: 'M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2M10 3h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z',
    arrow: 'M7 17 17 7M7 7h10v10',
    prev: 'm14 7-5 5 5 5',
    next: 'm10 7 5 5-5 5',
    close: 'm6 6 12 12M18 6 6 18',
    zoom: 'M21 21l-4.4-4.4M11 7v8M7 11h8M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z'
  };

  function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content) node.textContent = content;
    return node;
  }

  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.7');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', icons[name]);
    svg.append(path);
    return svg;
  }

  function button(label, className, action, graphic) {
    const node = element('button', className);
    node.type = 'button';
    if (graphic) node.append(icon(graphic));
    if (label) node.append(document.createTextNode(label));
    node.addEventListener('click', action);
    return node;
  }

  function iconButton(label, graphic, action) {
    const node = button('', 'pw-button pw-icon-button', action, graphic);
    node.setAttribute('aria-label', label);
    node.title = label;
    return node;
  }

  function showImage(source, alt) {
    const image = element('img');
    image.alt = alt;
    image.decoding = 'async';
    if (typeof source === 'string' && /^data:image\/(?:jpeg|png|webp|avif);base64,/i.test(source)) image.src = source;
    return image;
  }

  function normalized(text) {
    return String(text ?? '').toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
  }

  function feedback(photo) {
    const notes = fields.filter(([key]) => photo[key]).map(([key, label]) => `${label}: ${photo[key]}`);
    return [photo.code, photo.title, photo.ask && `Đề nghị chỉnh: ${photo.ask}`, ...notes].filter(Boolean).join('\n');
  }

  async function copyText(text, anchor, status) {
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = 'Đã sao chép phản hồi.';
    } catch {
      const editor = element('textarea', 'pw-copy-text');
      editor.value = text;
      editor.readOnly = true;
      editor.setAttribute('aria-label', 'Nội dung phản hồi');
      anchor.querySelector('.pw-copy-text')?.remove();
      anchor.append(editor);
      editor.focus();
      editor.select();
      if (typeof document.execCommand === 'function' && document.execCommand('copy')) {
        editor.remove();
        status.textContent = 'Đã sao chép phản hồi.';
      } else {
        status.textContent = 'Chọn sao chép phần văn bản bên dưới.';
      }
    }
  }

  function renderPrewedding(host, load) {
    host.classList.add('pw-album');
    let rounds = [];
    let round;
    let category = '';
    let photos = [];
    let active = 0;
    let request = 0;
    let mode = 'full';
    let zoomed = false;
    let detail;
    let lastCard;

    const hero = element('header', 'pw-hero');
    const intro = element('div', 'pw-intro');
    const title = element('h1', 'pw-title', 'Đánh giá ảnh Album Prewedding');
    intro.append(title, element('p', 'pw-subtitle', 'Chọn ảnh để xem cận cảnh. Bản in và nội dung sao chép gồm các ảnh đang lọc.'));
    const roundLabel = element('label', 'pw-round');
    const roundsSelect = element('select');
    roundsSelect.disabled = true;
    roundLabel.append(element('span', '', 'Đợt chỉnh ảnh'), roundsSelect);
    hero.append(intro, roundLabel);

    const toolbar = element('div', 'pw-toolbar');
    const filterRow = element('div', 'pw-filter-row');
    const searchLabel = element('label', 'pw-search');
    const search = element('input');
    search.type = 'search';
    search.placeholder = 'Tìm mã ảnh hoặc ghi chú';
    search.setAttribute('aria-label', search.placeholder);
    search.disabled = true;
    searchLabel.append(icon('search'), search);
    const summary = element('div', 'pw-summary');
    const summaryStatus = element('div', 'pw-copy-status');
    summaryStatus.setAttribute('role', 'status');
    const copyAll = button('Sao chép tổng hợp', 'pw-button pw-button-primary', () => {
      copyText([`Phản hồi ảnh Prewedding · ${round.title}`, ...photos.map(feedback)].join('\n\n'), summary, summaryStatus);
    }, 'copy');
    copyAll.disabled = true;
    const printArea = element('div','pw-print');
    let printing = false;
    const printButton = button('In / Lưu PDF','pw-button', async () => {
      if (!photos.length) return;
      const selected = photos.slice();
      const batch = round;
      printing = true;
      printButton.disabled = true;
      const pages = [];
      try {
        for (let i=0; i<selected.length; i+=3) {
          summaryStatus.textContent = `Đang chuẩn bị bản in · ${i} / ${selected.length}`;
          const group = await Promise.all(selected.slice(i,i+3).map(async (photo,j) => {
            const data = await load(batch.id,photo.code);
            const page = element('article');
            page.append(element('b','',`PREWEDDING   /   ${batch.title}   /   ${photo.code}     ·     ${i+j+1} / ${selected.length}`),
              element('h2','',photo.title));
            const pictures = element('div');
            for (const [index,name] of versions.entries()) {
              const figure = element('figure');
              figure.append(element('figcaption','',name),showImage(data.full[index],name),showImage(data.zoom[index],name));
              pictures.append(figure);
            }
            page.append(pictures,element('h3','','Đề nghị chỉnh sửa'),element('p','',photo.ask));
            for(const [key,label] of fields) {
              const line = element('p');
              line.append(element('b','',label+' · '),photo[key]);
              page.append(line);
            }
            await Promise.all([...pictures.querySelectorAll('img')].map(img=>img.decode()));
            return page;
          }));
          if(!host.isConnected || selected.length!==photos.length || selected.some((p,i)=>photos[i]!==p)) {
            summaryStatus.textContent='Bộ lọc đã đổi. Hãy chọn in lại.';
            return;
          }
          pages.push(...group);
        }
        printArea.replaceChildren(...pages);
        summaryStatus.textContent = '';
        window.addEventListener('afterprint',()=>printArea.replaceChildren(),{once:true});
        window.print();
      } catch {
        summaryStatus.textContent = 'Không tải đủ ảnh cho bản in. Vui lòng thử lại.';
      } finally {
        printing = false;
        printButton.disabled = !photos.length;
      }
    });
    printButton.disabled = true;
    summary.append(printButton,copyAll, summaryStatus);
    filterRow.append(searchLabel, summary);
    const chips = element('div', 'pw-chips');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', 'Nhóm ảnh cần chỉnh');
    toolbar.append(filterRow, chips);

    const result = element('div', 'pw-result');
    const count = element('p', 'pw-count', 'Đang tải album…');
    count.setAttribute('role', 'status');
    const gallery = element('div', 'pw-grid');
    result.append(count, gallery);

    const dialog = element('dialog', 'pw-dialog');
    dialog.setAttribute('aria-label', 'So sánh ảnh gốc và ảnh studio');
    const dialogHead = element('header', 'pw-dialog-head');
    const dialogHeading = element('div', 'pw-dialog-heading');
    const detailCode = element('div', 'pw-code');
    const detailTitle = element('h2', 'pw-detail-title');
    dialogHeading.append(detailCode, detailTitle);
    const navigation = element('div', 'pw-navigation');
    const position = element('span', 'pw-position');
    const prev = iconButton('Ảnh trước', 'prev', () => openPhoto(active - 1));
    const next = iconButton('Ảnh sau', 'next', () => openPhoto(active + 1));
    const close = iconButton('Đóng so sánh', 'close', () => dialog.close());
    close.autofocus = true;
    navigation.append(prev, position, next, close);
    dialogHead.append(dialogHeading, navigation);

    const detailBody = element('div', 'pw-detail');
    const viewer = element('section', 'pw-viewer');
    viewer.setAttribute('aria-label', 'Ảnh so sánh');
    const controls = element('div', 'pw-viewer-controls');
    const modes = element('div', 'pw-segment');
    modes.setAttribute('role', 'group');
    modes.setAttribute('aria-label', 'Khung ảnh');
    const full = button('Toàn ảnh', '', () => changeMode('full'));
    const crop = button('Cận cảnh', '', () => changeMode('zoom'));
    modes.append(full, crop);
    const magnify = button('Phóng to', 'pw-button pw-magnify', () => {
      zoomed = !zoomed;
      updateViewer();
    }, 'zoom');
    controls.append(modes, magnify);
    const canvas = element('div', 'pw-canvas');
    viewer.append(controls, canvas);
    const notes = element('section', 'pw-notes');
    detailBody.append(viewer, notes);
    dialog.append(dialogHead, detailBody);
    dialog.addEventListener('close', () => {
      request++;
      detail = null;
      canvas.replaceChildren();
      lastCard?.focus({ preventScroll: true });
    });
    dialog.addEventListener('keydown', event => {
      if (event.target.closest('textarea') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        openPhoto(active + (event.key === 'ArrowLeft' ? -1 : 1));
      }
    });
    host.replaceChildren(hero, toolbar, result, dialog, printArea);

    function changeMode(nextMode) {
      mode = nextMode;
      zoomed = false;
      updateViewer();
    }

    function updateViewer() {
      const photo = photos[active];
      const pair = detail?.[mode];
      full.disabled = !detail?.full?.length;
      crop.disabled = !detail?.zoom?.length;
      full.setAttribute('aria-pressed', String(mode === 'full'));
      crop.setAttribute('aria-pressed', String(mode === 'zoom'));
      magnify.disabled = !pair?.length;
      magnify.setAttribute('aria-pressed', String(zoomed));
      if (!pair?.length) return;
      canvas.dataset.mode = mode;
      const columns = element('div', 'pw-pair');
      for (let index = 0; index < versions.length; index++) {
        const name = versions[index];
        const figure = element('figure');
        const caption = element('figcaption', 'pw-photo-label', name);
        if (mode === 'full' && photo.sizes?.[index]) caption.append(element('span', '', photo.sizes[index]));
        const frame = element('div', zoomed ? 'pw-photo-frame pw-zoomed' : 'pw-photo-frame');
        if (zoomed) {
          frame.tabIndex = 0;
          frame.setAttribute('aria-label', `${name} đang phóng to. Cuộn để xem các vùng khác.`);
        }
        frame.append(showImage(pair[index], `${name} ${photo.code}`));
        figure.append(caption, frame);
        columns.append(figure);
      }
      canvas.replaceChildren(columns);
      if (zoomed) {
        const frames = [...columns.querySelectorAll('.pw-photo-frame')];
        frames.forEach((frame,i)=>frame.addEventListener('scroll',()=>{
          const other=frames[1-i];
          if(Math.abs(other.scrollLeft-frame.scrollLeft)>1) other.scrollLeft=frame.scrollLeft;
          if(Math.abs(other.scrollTop-frame.scrollTop)>1) other.scrollTop=frame.scrollTop;
        },{passive:true}));
      }
    }

    function showNotes(photo) {
      const heading = element('h3', '', 'Ghi chú cho studio');
      const content = [heading];
      if (photo.ask) {
        const ask = element('div', 'pw-ask');
        ask.append(element('strong', '', 'Đề nghị chỉnh'), element('p', '', photo.ask));
        content.push(ask);
      }
      const list = element('dl', 'pw-notes-list');
      for (const [key, label] of fields) {
        if (photo[key]) list.append(element('dt', '', label), element('dd', '', photo[key]));
      }
      if (list.childElementCount) content.push(list);
      if(photo.metrics?.length===2){
        const measures=element('details','pw-measures');
        measures.append(element('summary','','Số đo toàn ảnh'));
        ['Độ sáng trung bình','Vùng rất tối','Vùng rất sáng'].forEach((name,i)=>{
          const values=photo.metrics.map(row=>row[i].toLocaleString('vi-VN')+(i?'%':''));
          measures.append(element('p','',name+' · '+values.join(' → ')));
        });
        measures.append(element('small','','Gốc → Studio. Đo trên ảnh xem trước, thang xám 0–255. Vùng rất tối 0–15, rất sáng 245–255. Tỷ lệ thay đổi theo khung hình và không tự chứng minh mất chi tiết.'));
        content.push(measures);
      }
      if (content.length === 1) content.push(element('p', 'pw-empty-notes', 'Chưa có ghi chú cho ảnh này.'));
      const status = element('p', 'pw-copy-status');
      status.setAttribute('role', 'status');
      content.push(button('Sao chép phản hồi ảnh', 'pw-button pw-button-primary', () => copyText(feedback(photo), notes, status), 'copy'), status);
      notes.replaceChildren(...content);
    }

    async function openPhoto(index) {
      const photo = photos[index];
      if (!photo) return;
      active = index;
      const current = ++request;
      detail = null;
      zoomed = false;
      if (!dialog.open) mode = 'full';
      detailCode.textContent = photo.code;
      detailTitle.textContent = photo.title || 'So sánh ảnh';
      position.textContent = `${index + 1} / ${photos.length}`;
      prev.disabled = index === 0;
      next.disabled = index === photos.length - 1;
      showNotes(photo);
      notes.scrollTop = 0;
      updateViewer();
      const loading = element('p', 'pw-loading', 'Đang tải cặp ảnh…');
      loading.setAttribute('role', 'status');
      canvas.replaceChildren(loading);
      if (!dialog.open) dialog.showModal();
      detailBody.scrollTop = 0;
      try {
        const data = await load(round.id, photo.code);
        if (current !== request || !dialog.open || !host.isConnected) return;
        if (!Array.isArray(data?.full) || data.full.length !== 2) throw new Error('Incomplete photo pair');
        detail = data;
        if (!detail[mode]?.length) mode = 'full';
        updateViewer();
      } catch {
        if (current !== request || !dialog.open || !host.isConnected) return;
        loading.textContent = 'Chưa tải được cặp ảnh.';
        loading.append(button('Thử lại', 'pw-button', () => openPhoto(index)));
      }
    }

    function drawGallery() {
      const query = normalized(search.value).trim();
      photos = (round?.photos || []).filter(photo => (!category || category === photo.category) &&
        query.split(/\s+/).every(word => normalized([photo.code, photo.title, photo.ask, photo.category,
          ...fields.map(([key]) => photo[key])].join(' ')).includes(word)));
      count.textContent = `${photos.length} / ${round?.photos?.length || 0} cặp ảnh`;
      copyAll.disabled = !photos.length;
      printButton.disabled = printing || !photos.length;
      printArea.replaceChildren();
      summaryStatus.textContent = '';
      summary.querySelector('.pw-copy-text')?.remove();
      gallery.replaceChildren();
      if (!photos.length) {
        gallery.append(element('p', 'pw-empty', round?.photos?.length ? 'Không tìm thấy ảnh phù hợp. Thử bỏ bộ lọc hoặc đổi từ khóa.' : 'Đợt này chưa có ảnh để đánh giá.'));
        return;
      }
      photos.forEach((photo, index) => {
        const card = button('', 'pw-card', () => {
          lastCard = card;
          openPhoto(index);
        });
        const preview = element('span', 'pw-preview');
        const image = showImage(photo.thumb, '');
        if (index > 3) image.loading = 'lazy';
        const labels = element('span', 'pw-preview-labels');
        labels.setAttribute('aria-hidden', 'true');
        versions.forEach(version => labels.append(element('span', '', version)));
        preview.append(image, labels);
        const caption = element('span', 'pw-caption');
        const facts = element('span', 'pw-card-facts');
        facts.append(element('span', 'pw-code', photo.code));
        if (photo.category) facts.append(element('span', 'pw-category', photo.category));
        caption.append(facts, element('strong', 'pw-card-title', photo.title || 'So sánh ảnh'));
        if (photo.ask) caption.append(element('span', 'pw-card-ask', photo.ask));
        const launch = element('span', 'pw-open');
        launch.append(document.createTextNode('Xem so sánh'), icon('arrow'));
        caption.append(launch);
        card.append(preview, caption);
        gallery.append(card);
      });
    }

    function chooseRound() {
      if (dialog.open) dialog.close();
      round = rounds.find(item => String(item.id) === roundsSelect.value);
      category = '';
      search.value = '';
      const categories = [...new Set((round?.photos || []).map(photo => photo.category).filter(Boolean))];
      chips.replaceChildren(...['', ...categories].map(value => {
        const total = (round?.photos || []).filter(p=>!value || p.category===value).length;
        const chip = button((value || 'Tất cả')+' · '+total, 'pw-chip', () => {
          category = value;
          for (const item of chips.children) item.setAttribute('aria-pressed', String(item === chip));
          drawGallery();
        });
        chip.setAttribute('aria-pressed', String(!value));
        return chip;
      }));
      drawGallery();
    }

    async function loadAlbum() {
      count.textContent = 'Đang tải album…';
      gallery.replaceChildren();
      try {
        const manifest = await load();
        if (!host.isConnected) return;
        if (!Array.isArray(manifest?.rounds)) throw new Error('Invalid album');
        rounds = manifest.rounds;
        roundsSelect.replaceChildren(...rounds.map(item => {
          const option = element('option', '', item.title);
          option.value = item.id;
          return option;
        }));
        roundsSelect.disabled = !rounds.length;
        search.disabled = !rounds.length;
        chooseRound();
      } catch {
        if (!host.isConnected) return;
        count.textContent = 'Chưa tải được album.';
        gallery.append(button('Thử lại', 'pw-button', loadAlbum));
      }
    }

    search.addEventListener('input', drawGallery);
    roundsSelect.addEventListener('change', chooseRound);
    loadAlbum();
  }

  window.renderPrewedding = renderPrewedding;
})();
