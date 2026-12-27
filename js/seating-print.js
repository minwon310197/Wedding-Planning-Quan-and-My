function buildSeatingPrint(tables, guests, { includeNames = false, includeNotes = false, includeIndex = false } = {}) {
  const element = (tag, className, content) => {
    const node = document.createElement(tag);
    node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  };

  const documentRoot = element('div', 'seating-print');
  documentRoot.id = 'seatingPrint';
  const positions = Model.roomPositions(tables);
  const seatedByTable = new Map(tables.map(({ id }) => [id, []]));
  for (const guest of guests) seatedByTable.get(guest.table)?.push(guest);
  const printTables = tables.map((table, index) => ({
    ...table, note: includeNotes ? table.note : '', number: String(index + 1).padStart(2, '0'), position: positions.get(table.id), guests: seatedByTable.get(table.id),
  }));
  const occupantCount = printTables.reduce((sum, table) => sum + table.guests.length, 0);
  const seatCount = printTables.reduce((sum, table) => sum + table.capacity, 0);

  function createPage(title, detail, root = documentRoot) {
    const page = element('section', 'seating-print-page');
    const header = element('header', 'seating-print-header');
    const heading = element('div', 'seating-print-heading');
    heading.append(element('p', 'seating-print-couple', 'Quân & My'), element('h2', 'seating-print-title', title));
    header.append(heading, element('p', 'seating-print-summary', detail));
    page.append(header);
    root.append(page);
    return page;
  }

  // Each table spans two coordinate rows. Slices cap the height at 16 rows
  // and retain gaps inside a slice. The row ranges identify any omitted gaps.
  const mapSlices = [];
  let slice = { start: 0, end: 2, tables: [] };
  for (const table of printTables.slice().sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x)) {
    const end = table.position.y + 2;
    if (end > slice.start + 16) {
      if (slice.tables.length) mapSlices.push(slice);
      slice = { start: table.position.y, end, tables: [] };
    }
    slice.end = end;
    slice.tables.push(table);
  }
  mapSlices.push(slice);

  mapSlices.forEach(({ start, end, tables: positioned }, index) => {
    const page = createPage('Sơ đồ bàn tiệc', `${tables.length} bàn · ${occupantCount}/${seatCount} chỗ đã xếp`);
    page.append(element('p', 'seating-print-stage', index === 0 ? 'Sân khấu' : '↑ Về phía sân khấu'));
    const board = element('div', 'seating-print-board');
    if (end - start > 12) board.classList.add('dense');
    board.style.setProperty('--seating-print-rows', end - start);
    board.style.setProperty('--seating-print-unit', Math.min(19, 182 / (end - start)) + 'mm');
    const aisle = element('div', 'seating-print-aisle');
    aisle.append(element('span', '', 'Lối đi'));
    board.append(aisle);

    for (const table of positioned) {
      const card = element('article', 'seating-print-table');
      card.style.gridColumn = `${table.position.x + 1} / span 2`;
      card.style.gridRow = `${table.position.y - start + 1} / span 2`;
      const number = element('strong', 'seating-print-number', String(table.number));
      number.setAttribute('aria-label', `Bàn ${table.number}`);
      const ring = element('div', 'seating-print-ring');
      ring.append(number);
      for (let i = 0; i < table.capacity; i++) {
        const dot = element('i', table.guests.some(g => g.seat === i + 1) ? 'filled' : '');
        dot.style.setProperty('--angle', (360 * i / table.capacity) + 'deg');
        ring.append(dot);
      }
      card.append(ring, element('span', 'seating-print-label', table.note.trim() || table.side));
      if (table.note.trim() && table.side && table.side !== table.note.trim()) {
        card.append(element('span', 'seating-print-side', table.side));
      }
      card.append(element('span', 'seating-print-count', `${table.guests.length}/${table.capacity} chỗ`));
      board.append(card);
    }
    if (!positioned.length) board.append(element('p', 'seating-print-empty', 'Chưa có bàn tiệc.'));
    page.append(board, element('p', 'seating-print-entrance', index === mapSlices.length - 1 ? 'Lối vào' : '↓ Về phía lối vào'));

    const footer = element('footer', 'seating-print-footer');
    footer.append(element('span', '', 'Số dưới mỗi bàn thể hiện số chỗ đã xếp / sức chứa.'));
    if (mapSlices.length > 1 || start > 0) {
      footer.append(element('span', '', `Hàng ${start + 1}–${end} · Sơ đồ ${index + 1}/${mapSlices.length}`));
    }
    page.append(footer);
  });

  if (includeNames === true) {
    const occupiedTables = printTables.filter(table => table.guests.length);
    const cards = occupiedTables.map(table => {
      const card = element('section', 'seating-print-roster-table');
      card.append(element('h3', 'seating-print-roster-heading', `Bàn ${table.number} · ${table.guests.length}/${table.capacity} chỗ`));
      const label = [table.side, table.note].filter(value => value.trim()).join(' · ');
      if (label) card.append(element('p', 'seating-print-roster-label', label));
      const seats = element('ul', 'seating-print-roster-seats');
      for (const guest of table.guests.slice().sort((a, b) => a.seat - b.seat)) {
        const row = element('li', 'seating-print-roster-seat');
        row.append(element('span', '', `Ghế ${String(guest.seat).padStart(2, '0')}`), element('span', '', guest.name));
        seats.append(row);
      }
      card.append(seats);
      return card;
    });

    // Measure at paper width, independently of the zoom used in the preview.
    // A row shares the height of its taller card. Keep each pair on one sheet.
    const measure = element('div', 'seating-print seating-print-roster seating-print-measure');
    measure.append(...cards);
    document.body.append(measure);
    const groups = [[]];
    try {
      const gap = parseFloat(getComputedStyle(measure).rowGap);
      let height = 0;
      for (let i = 0; i < cards.length; i += 2) {
        const pair = cards.slice(i, i + 2);
        const rowHeight = Math.max(...pair.map(card => card.getBoundingClientRect().height));
        if (height && (height + gap + rowHeight > measure.clientHeight || groups.at(-1).length >= 6)) {
          groups.push([]);
          height = 0;
        }
        groups.at(-1).push(...pair);
        height += (height ? gap : 0) + rowHeight;
      }
    } finally {
      measure.remove();
    }
    groups.forEach((group, index) => {
      const page = createPage('Danh sách khách theo bàn', `Nội bộ · ${index + 1}/${groups.length}`);
      const grid = element('div', 'seating-print-roster');
      grid.append(...group);
      if (!occupiedTables.length) grid.append(element('p', '', 'Chưa có khách được xếp bàn.'));
      page.append(grid);
    });
  }

  if (includeIndex === true) {
    const collator = new Intl.Collator('vi');
    const entries = printTables.flatMap(table => table.guests
      .filter(guest => Number.isInteger(guest.seat) && guest.seat >= 1 && guest.seat <= table.capacity)
      .map(guest => {
        const name = guest.name.trim();
        const side = guest.side?.trim();
        return {
          name, givenName: name.split(/\s+/).at(-1), seat: guest.seat, table: table.number,
          side: Model.sides.includes(side) ? side : '—',
        };
      })
    );
    entries.sort((a, b) => collator.compare(a.givenName, b.givenName) ||
      collator.compare(a.name, b.name) || Number(a.table) - Number(b.table) || a.seat - b.seat);

    const rows = entries.map(guest => {
      const row = element('tr', 'seating-print-index-row');
      row.append(
        element('td', 'seating-print-index-name', guest.name),
        element('td', 'seating-print-index-side', guest.side),
        element('td', 'seating-print-index-number', guest.table),
        element('td', 'seating-print-index-number', String(guest.seat).padStart(2, '0')),
      );
      return row;
    });

    function createIndexPage(detail, root) {
      const page = createPage('Tra chỗ ngồi theo tên', detail, root);
      page.classList.add('seating-print-index-page');
      if (!rows.length) {
        page.append(element('p', 'seating-print-index-hint', 'Chưa có khách được xếp ghế.'));
        return;
      }

      const directory = element('table', 'seating-print-index');
      const head = directory.createTHead().insertRow();
      for (const label of ['Họ và tên', 'Bên gia đình', 'Bàn', 'Ghế']) {
        const cell = element('th', '', label);
        cell.scope = 'col';
        head.append(cell);
      }
      page.append(element('p', 'seating-print-index-hint', 'Xếp theo tiếng cuối của họ tên.'), directory);
      return directory.createTBody();
    }

    const groups = [[]];
    if (rows.length) {
      // Use the same header, width and row styles as the preview and print sheets.
      const measure = element('div', 'seating-print seating-print-index-measure');
      const sheetRows = createIndexPage('Nội bộ · Trang 1/1', measure);
      const sheet = measure.firstElementChild;
      for (const row of rows) sheetRows.append(row);
      document.body.append(measure);
      try {
        const bottom = sheet.getBoundingClientRect().bottom - parseFloat(getComputedStyle(sheet).paddingBottom);
        const available = bottom - sheetRows.getBoundingClientRect().top;
        let used = 0;
        for (const row of rows) {
          const height = row.getBoundingClientRect().height;
          if (used && used + height > available) {
            groups.push([]);
            used = 0;
          }
          groups.at(-1).push(row);
          used += height;
        }
      } finally {
        measure.remove();
      }
    }
    groups.forEach((group, index) => {
      const sheetRows = createIndexPage(`Nội bộ · Trang ${index + 1}/${groups.length}`);
      sheetRows?.append(...group);
    });
  }

  return documentRoot;
}
