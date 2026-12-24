const CSV = (() => {
  const guestHeaders = {
    id: 'Mã khách',
    name: 'Họ và tên',
    side: 'Phía',
    group: 'Nhóm / Quan hệ',
    age: 'Độ tuổi',
    party: 'Mã nhóm (Party Key)',
    invite: 'Trạng thái thiệp',
    rsvp: 'Trạng thái RSVP',
    table: 'Bàn số',
    needs: 'Nhu cầu đặc biệt',
    notes: 'Ghi chú',
  };
  const tableHeaders = {
    id: 'Bàn số',
    type: 'Loại bàn',
    side: 'Khu vực / Phía',
    capacity: 'Sức chứa',
    occupied: 'Số ghế đã xếp',
    remaining: 'Ghế còn trống',
    status: 'Tình trạng sức chứa',
    note: 'Gần lối đi / Hỗ trợ đặc biệt',
  };

  function parse(text) {
    const input = text.replace(/^\uFEFF/, '');
    const rows = [];
    let cells = [];
    let value = '';
    let quoted = false;
    let closed = false;
    let line = 1;
    let rowLine = 1;
    let hasContent = false;

    function endCell() {
      cells.push(value);
      value = '';
      closed = false;
    }

    function endRow() {
      if (hasContent) {
        endCell();
        rows.push({ line: rowLine, cells });
      }
      cells = [];
      hasContent = false;
      rowLine = line;
    }

    for (let i = 0; i < input.length; i += 1) {
      const char = input[i];
      const newline = char === '\r' || char === '\n';
      const lineBreak = char === '\r' && input[i + 1] === '\n' ? '\r\n' : char;
      if (newline) {
        line += 1;
        i += lineBreak.length - 1;
        if (quoted) value += lineBreak;
        else endRow();
        continue;
      }
      hasContent = true;
      if (quoted) {
        if (char !== '"') value += char;
        else if (input[i + 1] === '"') {
          value += '"';
          i += 1;
        } else {
          quoted = false;
          closed = true;
        }
      } else if (char === ',') endCell();
      else if (closed || (char === '"' && value !== '')) {
        throw new Error(`Dòng ${line} có dấu ngoặc kép không hợp lệ.`);
      } else if (char === '"') quoted = true;
      else value += char;
    }
    if (quoted) throw new Error(`Ô có dấu ngoặc kép từ dòng ${rowLine} chưa được đóng.`);
    endRow();
    return rows;
  }

  function records(input, headers, sheet, errors) {
    let parsed;
    try {
      parsed = parse(input);
    } catch (error) {
      errors.push(`${sheet} · ${error.message}`);
      return [];
    }

    const [header, ...rows] = parsed;
    if (!header) {
      errors.push(`${sheet} · Tệp trống hoặc thiếu hàng tiêu đề.`);
      return [];
    }
    const columns = Object.entries(headers).map(([key, label]) => {
      const index = header.cells.indexOf(label);
      if (index < 0) errors.push(`${sheet} · Thiếu cột “${label}”.`);
      else if (header.cells.lastIndexOf(label) !== index) {
        errors.push(`${sheet} · Cột “${label}” xuất hiện nhiều lần.`);
        return [key, -1];
      }
      return [key, index];
    });
    if (columns.some(([, index]) => index < 0)) return [];

    const mapped = new Set(columns.map(([, index]) => index));
    const extraColumns = header.cells.map((_, index) => index).filter((index) => !mapped.has(index));
    for (const index of extraColumns) {
      if (header.cells[index] !== '' || rows.some(({ cells }) => (cells[index] ?? '') !== '')) {
        const label = header.cells[index] ? `“${header.cells[index]}”` : `số ${index + 1} thiếu tiêu đề`;
        errors.push(`${sheet} · Cột ${label} nằm ngoài mẫu nhập.`);
      }
    }

    return rows.flatMap(({ line, cells }) => {
      if (cells.length !== header.cells.length) {
        errors.push(`${sheet} · Dòng ${line} có ${cells.length} ô, cần ${header.cells.length} ô.`);
        return [];
      }
      return [{ line, data: Object.fromEntries(columns.map(([key, index]) => [key, cells[index]])) }];
    });
  }

  function integer(text) {
    const trimmed = text.trim();
    if (!/^[+-]?\d+$/.test(trimmed)) return NaN;
    const result = Number(trimmed);
    return Number.isSafeInteger(result) ? result : NaN;
  }

  function expectedStatus(occupied, capacity) {
    if (occupied === 0) return ['trống', 'còn trống', 'chưa xếp', 'chưa xếp khách'];
    if (occupied < capacity) return ['còn chỗ', 'còn ghế', 'còn trống', 'chưa đầy'];
    if (occupied === capacity) return ['đã đầy', 'đầy', 'đủ', 'đã đủ', 'đầy bàn', 'hết chỗ', 'đủ chỗ'];
    return ['quá tải', 'quá sức chứa', 'vượt sức chứa', 'vượt', 'quá chỗ'];
  }

  function review(guestText, tableText, currentGuests, currentTables) {
    const errors = [];
    const warnings = [];
    const tableRows = tableText == null ? [] : records(tableText, tableHeaders, 'Bàn tiệc', errors);
    let imported = tableRows.map(({ data }) => ({
      id: integer(data.id), type: data.type, side: data.side, capacity: integer(data.capacity), note: data.note,
    }));
    let tables = currentTables;
    const idsByNumber = new Map(currentTables.map((table, index) => [index + 1, table.id]));
    if (errors.length === 0) {
      try {
        if (tableText == null) tables = Model.validateTables(currentTables);
        else imported = Model.validateTables(imported);
      } catch (error) {
        errors.push(`Bàn tiệc · ${error.message}`);
      }
    }
    const numbersById = new Map(currentTables.map((table, index) => [table.id, index + 1]));
    if (errors.length === 0 && tableText != null) {
      const usedIds = new Set(currentTables.map(table => table.id));
      let nextId = 1;
      for (const { id: number } of imported) {
        if (idsByNumber.has(number)) continue;
        while (usedIds.has(nextId)) nextId++;
        const id = usedIds.has(number) ? nextId : number;
        idsByNumber.set(number, id);
        numbersById.set(id, number);
        usedIds.add(id);
      }
      const live = new Map(currentTables.map(table => [table.id, table]));
      tables = imported.map(table => {
        const id = idsByNumber.get(table.id);
        const position = live.get(id)?.position;
        return position ? { ...table, id, position } : { ...table, id };
      });
      const submitted = new Set(tables.map(table => table.id));
      const omitted = currentTables.filter(table => !submitted.has(table.id));
      if (omitted.length) {
        tables = [...tables, ...omitted];
        warnings.push(`Giữ ${omitted.length} bàn không có trong tệp CSV.`);
      }
    }
    const tablesValid = errors.length === 0;
    const beforeGuestParsing = errors.length;
    const guestRows = guestText == null ? [] : records(guestText, guestHeaders, 'Khách mời', errors);
    const guestsParsed = errors.length === beforeGuestParsing;
    let guests = guestText == null ? currentGuests.map(g => g.table && g.seat > tables.find(t=>t.id===g.table)?.capacity ? {...g,seat:null} : g) : guestRows.map(({ data }) => ({
      ...data,
      table: data.table.trim() === '' ? null : idsByNumber.get(integer(data.table)) ?? NaN,
    }));
    const guestLines = new Map();
    const occupied = new Map();
    const knownTables = new Set(tables.map(table => table.id));
    for (const [index, guest] of guests.entries()) {
      const location = guestText == null ? `Khách ${guest.id}` : `Khách mời · Dòng ${guestRows[index].line}`;
      const key = guest.id.trim();
      if (key === '') errors.push(`${location} thiếu Mã khách.`);
      else if (guestLines.has(key)) errors.push(`${location} trùng Mã khách “${guest.id}” với ${guestLines.get(key)}.`);
      else guestLines.set(key, location);
      if (guest.name.trim() === '') errors.push(`${location} thiếu Họ và tên.`);
      if (guest.table == null) continue;
      if (!Number.isInteger(guest.table) || guest.table < 1 || guest.table > Model.maxTableId
        || !knownTables.has(guest.table)) {
        const label = guestText == null ? numbersById.get(guest.table) ?? guest.table : guestRows[index].data.table;
        errors.push(`${location} có Bàn số không hợp lệ “${label}”.`);
        continue;
      }
      occupied.set(guest.table, (occupied.get(guest.table) ?? 0) + 1);
    }
    if (tablesValid) {
      for (const table of tables) {
        const count = occupied.get(table.id) ?? 0;
        if (count > table.capacity) errors.push(`Bàn ${numbersById.get(table.id)} vượt sức chứa (${count}/${table.capacity} khách).`);
      }
    }
    if (errors.length === 0) {
      try {
        guests = Model.validate(guests, tables);
      } catch (error) {
        errors.push(`Khách mời · ${error.message}`);
      }
    }
    if (tablesValid && guestsParsed && tableText != null) {
      for (const { data } of tableRows) {
        const id = integer(data.id);
        const capacity = integer(data.capacity);
        const count = occupied.get(idsByNumber.get(id)) ?? 0;
        const remaining = Math.max(0, capacity - count);
        if (integer(data.occupied) !== count) {
          warnings.push(`Bàn ${id} · Số ghế đã xếp là “${data.occupied}” trong CSV, tính từ khách mời là ${count}.`);
        }
        if (integer(data.remaining) !== remaining) {
          warnings.push(`Bàn ${id} · Ghế còn trống là “${data.remaining}” trong CSV, tính từ khách mời là ${remaining}.`);
        }
        const status = data.status.trim().normalize('NFC').toLocaleLowerCase('vi');
        const expected = expectedStatus(count, capacity);
        if (!expected.includes(status)) {
          warnings.push(`Bàn ${id} · Tình trạng là “${data.status}” trong CSV, tính từ khách mời là “${expected[0]}”.`);
        }
      }
    }
    return { guests, tables, errors, warnings };
  }

  return { review };
})();
