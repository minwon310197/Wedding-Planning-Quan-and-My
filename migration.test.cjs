const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const context = vm.createContext({});
for (const filename of ['model.js', 'migration.js']) {
  vm.runInContext(readFileSync(path.join(__dirname, filename), 'utf8'), context, { filename });
}
const { mergeWeddingPlans, parseWeddingBackup } = context;
const tables = vm.runInContext('Model.tables', context);

function guest(id, fields = {}) {
  return {
    id, name: 'Khách mẫu', side: '', group: '', age: null, party: '',
    invite: '', rsvp: '', table: null, seat: null, needs: '', notes: '', ...fields,
  };
}

function plan(...guests) {
  return { guests, tables: tables.map((table) => ({ ...table })), demo: false };
}

test('merges edits by trimmed guest ID and table ID and carries a demo change', () => {
  const base = plan(guest(' A '));
  const local = plan(guest('A', { notes: 'Bản cục bộ' }));
  const cloud = plan(guest(' A ', { needs: 'Bản đám mây' }));
  local.tables[0].note = 'Ghi chú mới';
  cloud.tables[0].type = 'Bàn gia đình';
  cloud.tables.reverse();
  cloud.demo = true;

  const result = mergeWeddingPlans(base, local, cloud);

  assert.equal(result.guests.length, 1);
  assert.equal(result.guests[0].id, 'A');
  assert.equal(result.guests[0].notes, 'Bản cục bộ');
  assert.equal(result.guests[0].needs, 'Bản đám mây');
  assert.equal(result.tables.find(t=>t.id===1).note, 'Ghi chú mới');
  assert.equal(result.tables.find(t=>t.id===1).type, 'Bàn gia đình');
  assert.equal(result.tables[0].id,25);
  assert.equal(result.demo, true);
});

test('keeps explicit and concurrent deletions along with additions from both plans', () => {
  const base = plan(guest('A'), guest('B'), guest('C'));
  const local = plan(guest('B'), guest('L'));
  const cloud = plan(guest('A'), guest('R'));
  const result = mergeWeddingPlans(base, local, cloud);

  assert.deepEqual(Array.from(result.guests, ({ id }) => id), ['L', 'R']);
});

test('merges a guest reorder with a remote edit and rejects competing orders', () => {
  const base=plan(guest('A'),guest('B'),guest('C'));
  const local=plan(guest('C'),guest('A'),guest('B'));
  const cloud=plan(guest('A',{notes:'Đã xác nhận'}),guest('B'),guest('C'));
  const result=mergeWeddingPlans(base,local,cloud);
  assert.deepEqual(Array.from(result.guests,g=>g.id),['C','A','B']);
  assert.equal(result.guests[1].notes,'Đã xác nhận');
  assert.throws(()=>mergeWeddingPlans(base,local,plan(guest('B'),guest('A'),guest('C'))),/Thứ tự khách mời/);
});
test('table display order merges independently of seat assignments and detects conflicting reorders',()=>{
  const base=plan(guest('A',{table:1,seat:1}));
  const local=structuredClone(base), cloud=structuredClone(base);
  local.tables.unshift(local.tables.pop());
  cloud.guests[0].notes='Đã xác nhận';
  const result=mergeWeddingPlans(base,local,cloud);
  assert.equal(result.tables[0].id,25);
  assert.equal(result.guests[0].table,1);
  assert.equal(result.guests[0].seat,1);
  assert.equal(result.guests[0].notes,'Đã xác nhận');
  cloud.tables.unshift(cloud.tables.splice(1,1)[0]);
  assert.throws(()=>mergeWeddingPlans(base,local,cloud),/Thứ tự bàn tiệc/);
});

test('reports divergent field edits and delete/edit conflicts with guest ID and field', () => {
  const base = plan(guest('A'));
  const local = plan(guest('A', { notes: 'A' }));
  const cloud = plan(guest('A', { notes: 'B' }));

  assert.throws(() => mergeWeddingPlans(base, local, cloud), /Khách A.*notes/);
  assert.throws(() => mergeWeddingPlans(base, plan(), cloud), /Khách A.*xóa.*notes/);
});

test('rejects a duplicate seat produced by independent valid changes', () => {
  const base = plan(guest('A'), guest('B'));
  const local = plan(guest('A', { table: 1, seat: 3 }), guest('B'));
  const cloud = plan(guest('A'), guest('B', { table: 1, seat: 3 }));

  assert.throws(() => mergeWeddingPlans(base, local, cloud), /Khách B.*Ghế 3 ở bàn 1/);
});

test('parses plain JSON and legacy assignment without executing script content', () => {
  assert.equal(parseWeddingBackup(' {"demo":true} ').demo, true);
  assert.equal(parseWeddingBackup('window.weddingData = {"demo":false};\n').demo, false);
  assert.throws(() => parseWeddingBackup('window.weddingData = {demo: true};'), /JSON hợp lệ/);
  assert.throws(() => parseWeddingBackup('window.weddingData = {}; globalThis.executed = true;'), /JSON hợp lệ/);
  assert.equal(context.executed, undefined);
});
test('a move and a reseat cannot silently create a different position',()=>{
  const at=(table,seat)=>plan(guest('A',{table,seat}))
  assert.throws(()=>mergeWeddingPlans(at(1,1),at(2,1),at(1,2)),/bàn và ghế/)
})
