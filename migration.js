function mergeWeddingPlans(base, local, cloud) {
  function validatePlan(plan) {
    if (!plan || typeof plan.demo !== 'boolean') {
      throw new Error('Trạng thái dữ liệu mẫu (demo) phải là đúng hoặc sai.');
    }
    const tables = Model.validateTables(plan.tables);
    return { guests: Model.validate(plan.guests, tables), tables, demo: plan.demo };
  }

  function mergeValue(original, left, right, label, field) {
    if (left === right || right === original) return left;
    if (left === original) return right;
    throw new Error(`${label}: trường ${field} được sửa khác nhau ở hai bản.`);
  }

  const comparable = (record, field) => field === 'position'
    ? JSON.stringify(record?.position) : record?.[field];

  function mergeRecords(original, left, right, identify, kind) {
    const toMap = (records) => new Map(records.map((record) => [identify(record), record]));
    const originals = toMap(original);
    const locals = toMap(left);
    const remotes = toMap(right);
    const ids = new Set([...originals.keys(), ...locals.keys(), ...remotes.keys()]);
    const merged = [];

    for (const id of ids) {
      const before = originals.get(id);
      const localRecord = locals.get(id);
      const cloudRecord = remotes.get(id);
      const label = `${kind} ${id}`;

      if (!localRecord || !cloudRecord) {
        const remaining = localRecord || cloudRecord;
        if (!remaining) continue;
        if (!before) {
          merged.push(remaining);
          continue;
        }
        const editedField = [...new Set([...Object.keys(before), ...Object.keys(remaining)])]
          .find(field => comparable(before, field) !== comparable(remaining, field));
        if (editedField) {
          throw new Error(`${label}: một bản đã xóa, bản kia đã sửa trường ${editedField}.`);
        }
        continue;
      }

      // A table and seat form one position. Combining halves can invent a move.
      if ('seat' in localRecord) {
        const position = g => g && JSON.stringify([g.table,g.seat]);
        mergeValue(position(before), position(localRecord), position(cloudRecord), label, 'bàn và ghế');
      }
      const keys = new Set([...Object.keys(localRecord), ...Object.keys(cloudRecord)]);
      const record = {};
      for (const field of keys) {
        const value = mergeValue(comparable(before, field), comparable(localRecord, field),
          comparable(cloudRecord, field), label, field === 'position' ? 'vị trí bàn' : field);
        if (value !== undefined) record[field] = field === 'position' ? JSON.parse(value) : value;
      }
      merged.push(record);
    }
    return merged;
  }

  const original = validatePlan(base);
  const left = validatePlan(local);
  const right = validatePlan(cloud);
  const demo = mergeValue(original.demo, left.demo, right.demo, 'Kế hoạch', 'demo');
  const mergedTables=mergeRecords(original.tables, left.tables, right.tables, (table) => table.id, 'Bàn');
  const sharedTables=new Set(original.tables.filter(table=>
    left.tables.some(item=>item.id===table.id)&&right.tables.some(item=>item.id===table.id)
  ).map(table=>table.id));
  const tableOrder=list=>list.filter(table=>sharedTables.has(table.id)).map(table=>table.id).join(',');
  const beforeTables=tableOrder(original.tables), localTables=tableOrder(left.tables), cloudTables=tableOrder(right.tables);
  if(localTables!==beforeTables && cloudTables!==beforeTables && localTables!==cloudTables)
    throw new Error('Thứ tự bàn tiệc được thay đổi khác nhau ở hai bản.');
  const tablePreference=localTables!==beforeTables ? left.tables : right.tables;
  const tableRank=new Map(tablePreference.map((table,i)=>[table.id,i]));
  mergedTables.sort((a,b)=>(tableRank.get(a.id)??Infinity)-(tableRank.get(b.id)??Infinity));
  const tables = Model.validateTables(mergedTables);
  const guests = mergeRecords(original.guests, left.guests, right.guests, (guest) => guest.id.trim(), 'Khách');
  // Merge order independently from field edits; never silently discard a reorder.
  const common = new Set(original.guests.map(g=>g.id.trim()).filter(id=>
    left.guests.some(g=>g.id.trim()===id) && right.guests.some(g=>g.id.trim()===id)));
  const sequence = list => list.map(g=>g.id.trim()).filter(id=>common.has(id)).join('\u0000');
  const beforeOrder=sequence(original.guests), localOrder=sequence(left.guests), cloudOrder=sequence(right.guests);
  if(localOrder!==beforeOrder && cloudOrder!==beforeOrder && localOrder!==cloudOrder)
    throw new Error('Thứ tự khách mời được thay đổi khác nhau ở hai bản.');
  if(localOrder!==beforeOrder || cloudOrder!==beforeOrder){
    const preferred=localOrder!==beforeOrder ? left.guests : right.guests;
    const rank=new Map(preferred.map((g,i)=>[g.id.trim(),i]));
    guests.sort((a,b)=>(rank.get(a.id.trim()) ?? Infinity)-(rank.get(b.id.trim()) ?? Infinity));
  }

  try {
    return { guests: Model.validate(guests, tables), tables, demo };
  } catch (error) {
    const match = /^Khách số (\d+): (.+)$/.exec(error.message);
    if (!match) throw error;
    const [, position, reason] = match;
    const guest = guests[Number(position) - 1];
    throw new Error(`Khách ${guest.id.trim()}: ${reason}`);
  }
}

function parseWeddingBackup(text) {
  if (typeof text !== 'string') throw new Error('Bản sao lưu phải là văn bản JSON.');
  const source = text.trim();
  const legacyPrefix = /^window\s*\.\s*weddingData\s*=\s*/;
  const json = legacyPrefix.test(source) ? source.replace(legacyPrefix, '').replace(/;$/, '') : source;
  try {
    return JSON.parse(json);
  } catch {
    throw new Error('Bản sao lưu không chứa JSON hợp lệ.');
  }
}
