const Model = (() => {
  const sides = Object.freeze(['Nhà trai', 'Nhà gái']);
  const groups = Object.freeze(['Gia đình', 'Họ hàng', 'Bạn bè', 'Đồng nghiệp', 'Hàng xóm']);
  const rsvps = Object.freeze(['Tham dự', 'Chờ phản hồi', 'Từ chối']);
  const invites = Object.freeze(['Đã mời', 'Chưa mời']);
  const tableNotes = [
    'Gia đình chú rể', 'Họ nội', 'Họ nội', 'Họ ngoại', 'Họ ngoại',
    'Bạn thời phổ thông', 'Bạn đại học', 'Bạn thân', 'Đồng nghiệp', 'Đồng nghiệp',
    'Hàng xóm', 'Bạn gia đình', 'Gia đình cô dâu', 'Họ nội', 'Họ ngoại',
    'Họ ngoại', 'Bạn thời phổ thông', 'Bạn đại học', 'Bạn thân', 'Đồng nghiệp',
    'Đồng nghiệp', 'Hàng xóm', 'Khách phát sinh', 'Khách phát sinh', 'Bàn linh hoạt',
  ];
  const tables = Object.freeze(tableNotes.map((note, index) => Object.freeze({
    id: index + 1,
    side: index < 12 ? sides[0] : index < 22 ? sides[1] : 'Dự phòng',
    note,
    type: 'Bàn tròn',
    capacity: 10,
  })));

  function demo() {
    const familyNames = [
      'Nguyễn Văn Thành', 'Trần Ngọc Lan', 'Nguyễn Đức Huy', 'Phạm Thu Thảo',
      'Nguyễn Gia Bảo', 'Nguyễn Mai Anh', 'Nguyễn Thị Kim Oanh', 'Trần Văn Nghĩa',
    ];
    const familyAges = [59, 55, 32, 31, 7, 4, 72, 65];
    const familyParties = [
      'Ba mẹ chú rể', 'Ba mẹ chú rể', 'Nhà anh Huy', 'Nhà anh Huy',
      'Nhà anh Huy', 'Nhà anh Huy', 'Nhà cô Oanh', 'Nhà cô Oanh',
    ];
    const surnames = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Võ', 'Đặng', 'Huỳnh', 'Bùi', 'Đỗ', 'Phan', 'Hoàng'];
    const givenNames = [
      'Thị Bích Ngọc', 'Tuấn Anh', 'Minh Châu', 'Hữu Phước', 'Bảo Trâm',
      'Thanh Tùng', 'Quỳnh Như', 'Quốc Bảo', 'Thảo Nguyên', 'Đức Duy',
      'Ngọc Hân', 'Minh Khang', 'Thanh Hà', 'Việt Hoàng', 'Tú Anh',
      'Hải Đăng', 'Kim Liên', 'Nhật Quang', 'Thùy Linh', 'Trọng Nghĩa',
      'Phương Thảo', 'Hoàng Nam', 'Yến Nhi', 'Quang Vinh', 'Khánh Vy',
    ];
    const counts = [8, 9, 10, 7, 8, 10, 6, 9, 10, 7, 5, 8, 8, 10, 9, 7, 6, 10, 8, 10, 9, 5];
    const tableGroups = [0, 1, 1, 1, 1, 2, 2, 2, 3, 3, 4, 2, 0, 1, 1, 1, 2, 2, 2, 3, 3, 4];
    const guests = [];

    function addGuest(table, seat) {
      const index = guests.length;
      const primaryFamily = table === 1;
      const side = table === null ? sides[seat % 2] : tables[table - 1].side;
      const group = groups[table === null ? seat % groups.length : tableGroups[table - 1]];
      const name = primaryFamily ? familyNames[seat] :
        `${surnames[(index * 7) % surnames.length]} ${givenNames[(index * 9) % givenNames.length]}`;
      const invite = !primaryFamily && (table === null || index % 13 === 0) ? invites[1] : invites[0];
      let rsvp = rsvps[0];
      if (invite === invites[1] || (!primaryFamily && index % 11 === 0)) rsvp = rsvps[1];
      else if (!primaryFamily && index % 23 === 0) rsvp = rsvps[2];

      guests.push({
        id: `K${String(index + 1).padStart(3, '0')}`,
        name,
        side,
        group,
        age: primaryFamily ? familyAges[seat] : index % 9 === 0 ? null : 24 + (index * 17) % 49,
        party: primaryFamily ? familyParties[seat] : '',
        invite,
        rsvp,
        table,
        needs: index === 5 ? 'Ghế trẻ em' : index % 19 === 6 ? 'Suất chay' : '',
        notes: index === 6 ? 'Ưu tiên chỗ gần lối đi' : index % 31 === 10 ? 'Đi cùng người thân' : '',
      });
    }

    counts.forEach((count, index) => {
      for (let seat = 0; seat < count; seat += 1) addGuest(index + 1, seat);
    });
    for (let seat = 0; seat < 12; seat += 1) addGuest(null, seat);
    return validate(guests);
  }

  const maxTableId = 2147483647;
  const hasSpecialNeeds = value => {
    const text = String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    return !/^(?:khong(?: co| can)?|none|no|n\/?a|[-–—])?[.!]?$/.test(text);
  };
  const maxPositionY = 4095;
  const positionWidth = 18;
  const validPosition = ({x, y}) => Number.isInteger(x) && Number.isInteger(y)
    && x >= 0 && x <= positionWidth - 2 && y >= 0 && y <= maxPositionY
    && (x <= 6 || x >= 10);
  const overlapsPosition = (a, b) => Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;

  function roomPositions(layout) {
    const occupied = new Map(layout.filter(table => table.position).map(table => [table.id, table.position]));
    let index = 0;
    for (const {id} of layout) {
      if (occupied.has(id)) continue;
      let position;
      do {
        const column = index % 8;
        position = {x: column * 2 + (column >= 4 ? 2 : 0), y: Math.floor(index++ / 8) * 2};
        if (!validPosition(position)) throw new Error('Không còn vị trí cho bàn trong sơ đồ.');
      } while ([...occupied.values()].some(other => overlapsPosition(position, other)));
      occupied.set(id, position);
    }
    return occupied;
  }

  function roomOrder(layout, positions) {
    return layout.slice().sort((a, b) => {
      const from = positions.get(a.id), to = positions.get(b.id);
      return from.y - to.y || from.x - to.x;
    });
  }

  function validateTables(array) {
    if (!Array.isArray(array)) throw new Error('Danh sách bàn phải là một mảng.');

    const ids = new Set();
    const positions = [];
    const layout = Array.from(array, (table, index) => {
      if (table === null || typeof table !== 'object' || Array.isArray(table)) {
        throw new Error(`Bàn ở dòng ${index + 1} có dữ liệu không hợp lệ.`);
      }
      const { id, side, note, type, capacity, position } = table;
      if (!Number.isInteger(id) || id < 1 || id > maxTableId) {
        throw new Error(`Số bàn ở dòng ${index + 1} phải là số nguyên dương hợp lệ.`);
      }
      if (ids.has(id)) throw new Error(`Bàn ${id} xuất hiện nhiều lần.`);
      ids.add(id);
      if ([side, note, type].some((value) => typeof value !== 'string')) {
        throw new Error(`Bên gia đình, ghi chú và loại bàn của bàn ${id} phải là văn bản.`);
      }
      if (capacity !== 10) {
        throw new Error(`Bàn ${id} phải có đúng 10 ghế.`);
      }
      const item = { id, side, note, type, capacity };
      if (position !== undefined) {
        if (!position || !validPosition(position) || positions.some(other => overlapsPosition(position, other))) {
          throw new Error(`Vị trí của bàn ${id} không hợp lệ hoặc trùng với bàn khác.`);
        }
        item.position = {x: position.x, y: position.y};
        positions.push(item.position);
      }
      return item;
    });
    return layout;
  }

  function validate(array, tableList = tables) {
    if (!Array.isArray(array)) throw new Error('Danh sách khách phải là một mảng.');

    const layout = new Map(validateTables(tableList).map(table => [table.id, table]));
    const ids = new Set();
    const seatCounts = new Map();
    const occupiedSeats = new Map([...layout.keys()].map(id => [id, new Set()]));

    const guests = Array.from(array, (guest, index) => {
      const fail = (reason) => {
        throw new Error(`Khách số ${index + 1}: ${reason}`);
      };
      if (guest === null || typeof guest !== 'object' || Array.isArray(guest)) {
        fail('Dữ liệu khách không hợp lệ.');
      }

      const readText = (key, label, required = false) => {
        if (typeof guest[key] !== 'string') fail(`${label} phải là văn bản.`);
        const value = guest[key];
        if (required && !value.trim()) fail(`${label} không được để trống.`);
        return value;
      };

      const id = readText('id', 'Mã khách', true);
      const trimmedId = id.trim();
      if (ids.has(trimmedId)) fail(`Mã khách ${trimmedId} đã xuất hiện trong danh sách.`);
      ids.add(trimmedId);

      const { age, table } = guest;
      let seat = null;
      if (age !== null && typeof age !== 'string' && !Number.isFinite(age)) {
        fail('Tuổi phải là số, văn bản hoặc để trống.');
      }
      if (table !== null) {
        if (!layout.has(table)) fail('Số bàn phải có trong sơ đồ hoặc để trống.');
        const { capacity } = layout.get(table);
        const count = (seatCounts.get(table) ?? 0) + 1;
        seatCounts.set(table, count);
        if (count > capacity) fail(`Bàn ${table} vượt quá ${capacity} chỗ.`);
        if (guest.seat !== undefined && guest.seat !== null) {
          seat = guest.seat;
          if (!Number.isInteger(seat) || seat < 1 || seat > capacity) {
            fail(`Số ghế ở bàn ${table} phải từ 1 đến ${capacity}.`);
          }
          const occupied = occupiedSeats.get(table);
          if (occupied.has(seat)) fail(`Ghế ${seat} ở bàn ${table} đã có khách.`);
          occupied.add(seat);
        }
      }

      return {
        id,
        name: readText('name', 'Tên khách', true),
        side: readText('side', 'Bên gia đình'),
        group: readText('group', 'Nhóm khách'),
        age,
        party: readText('party', 'Nhóm đi cùng'),
        invite: readText('invite', 'Tình trạng mời'),
        rsvp: readText('rsvp', 'Phản hồi tham dự'),
        table,
        seat,
        needs: readText('needs', 'Nhu cầu đặc biệt'),
        notes: readText('notes', 'Ghi chú'),
      };
    });

    const nextSeats = new Map();
    for (const guest of guests) {
      if (guest.table === null || guest.seat !== null) continue;
      const occupied = occupiedSeats.get(guest.table);
      let seat = nextSeats.get(guest.table) ?? 1;
      while (occupied.has(seat)) seat += 1;
      guest.seat = seat;
      nextSeats.set(guest.table, seat + 1);
    }
    return guests;
  }

  function upsert(array, guest, tableList = tables) {
    const [updatedGuest] = validate([guest], tableList);
    const next = validate(array, tableList);
    const index = next.findIndex(({ id }) => id.trim() === updatedGuest.id.trim());
    if (guest.seat === undefined && next[index]?.table === updatedGuest.table) {
      updatedGuest.seat = next[index].seat;
    } else if (guest.seat == null) {
      updatedGuest.seat = null;
    }
    if (index === -1) next.push(updatedGuest);
    else next[index] = updatedGuest;
    return validate(next, tableList);
  }

  function transfer(array, ids, table, seat = null, tableList = tables) {
    const guests = validate(array, tableList);
    const selection = new Set(ids);
    const moving = guests.filter((guest) => selection.has(guest.id));
    if (!moving.length || moving.length !== selection.size) {
      throw new Error('Chọn khách có trong danh sách để chuyển ghế.');
    }
    if (seat !== null && (table === null || moving.length !== 1)) {
      throw new Error('Chỉ chọn được ghế cụ thể khi chuyển một khách vào bàn.');
    }

    const [source] = moving;
    const target = seat === null ? null : guests.find((guest) =>
      guest !== source && guest.table === table && guest.seat === seat);
    if (target && source.table === null) {
      throw new Error('Khách chưa có chỗ để đổi. Hãy chọn ghế trống.');
    }
    return validate(guests.map((guest) => {
      if (guest === target) return { ...guest, table: source.table, seat: source.seat };
      if (!selection.has(guest.id) || (table === guest.table && seat === null)) return guest;
      return { ...guest, table, seat };
    }), tableList);
  }

  return Object.freeze({ tables, maxTableId, maxPositionY, positionWidth, hasSpecialNeeds, validPosition, overlapsPosition, roomPositions, roomOrder,
    sides, groups, rsvps, invites, demo, validateTables, validate, upsert, transfer });
})();
