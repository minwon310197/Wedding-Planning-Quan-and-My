const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const read = (path) => readFileSync(join(__dirname, path), 'utf8');
const context = vm.createContext({});
for (const script of ['model.js', 'csv.js']) vm.runInContext(read(script), context, { filename: script });
const { Model, CSV } = vm.runInContext('({ Model, CSV })', context);
const guestText = read('samples/khach-moi.csv');
const tableText = read('samples/ban-tiec.csv');
const review = (guests, tables) => CSV.review(guests, tables, Model.demo(), Model.tables);

const result = review('\uFEFF' + guestText.replace(/\r?\n/g, '\r\n'), tableText);
assert.equal(result.errors.length, 0, result.errors.join('\n'));
assert.equal(result.warnings.length, 0, result.warnings.join('\n'));
assert.equal(result.guests.length, 4);
assert.equal(result.tables.length, 25);
assert.equal(result.guests.filter((guest) => guest.table === 1).length, 2);
assert.equal(result.guests.filter((guest) => guest.table === 2).length, 1);
assert.equal(result.guests.filter((guest) => guest.table === null).length, 1);
assert.equal(result.guests.map((guest) => guest.id).join(','), 'DEMO-001,DEMO-002,DEMO-003,DEMO-004');
assert.equal(result.guests[0].name, 'Nguyễn Minh An');
assert.equal(result.guests[0].needs, 'Ăn chay, không đậu phộng');
assert.equal(result.guests[0].notes, 'Báo nhóm phục vụ, ghi "Ăn chay".');
assert.equal(result.guests[1].name, 'Bé Nguyễn Bảo Anh');
assert.equal(result.guests[1].age, 'Trẻ em');
assert.equal(result.guests[0].party, 'GĐ-01');
assert.equal(result.guests[1].party, result.guests[0].party);
assert.equal(result.guests[2].notes, 'Đến sau lễ\r\nHẹn tại sảnh.');
assert.equal(result.tables[0].note, 'Gần lối đi, hỗ trợ xe lăn');
assert.equal(result.tables[0].type, 'Bàn gia đình');
assert.equal(result.tables[0].side, 'Nhà trai');
assert.equal(result.tables[0].capacity, 10);

const mismatch = review(guestText, tableText.replace('10,2,8,Còn chỗ', '10,1,9,Đã đầy'));
assert.equal(mismatch.errors.length, 0);
assert.equal(mismatch.warnings.length, 3);
assert.equal(mismatch.guests.filter((guest) => guest.table === 1).length, 2);

const invalid = review(
  guestText.replace('DEMO-002', 'DEMO-001').replace('Tham dự,2', 'Tham dự,26'),
  tableText.replace('Nhà trai,10,2,8', 'Nhà trai,1,2,8'),
);
assert.match(invalid.errors.join('\n'), /trùng Mã khách/);
assert.match(invalid.errors.join('\n'), /Bàn số không hợp lệ/);
assert.match(invalid.errors.join('\n'), /Bàn 1 phải có đúng 10 ghế/);
assert.match(review(guestText.replace('Mã khách', 'ID'), tableText).errors.join('\n'), /Thiếu cột/);
assert.match(review(guestText + '\n"chưa đóng', tableText).errors.join('\n'), /chưa được đóng/);

const guestsOnly = CSV.review(guestText, null, Model.demo(), result.tables);
assert.equal(guestsOnly.errors.length, 0);
assert.equal(guestsOnly.tables[0].capacity, 10);
const tablesOnly = CSV.review(null, tableText, result.guests, Model.tables);
assert.equal(tablesOnly.errors.length, 0);
assert.equal(tablesOnly.warnings.length, 0);
assert.equal(tablesOnly.guests.length, 4);

const reorderedTables = [result.tables[1], result.tables[0], ...result.tables.slice(2)];
const reassignedByNumber = CSV.review(guestText, tableText, result.guests, reorderedTables);
assert.equal(reassignedByNumber.errors.length, 0);
assert.equal(reassignedByNumber.warnings.length, 0);
assert.deepEqual([...reassignedByNumber.tables.slice(0, 2)].map(table => table.id), [2, 1]);
assert.deepEqual([...reassignedByNumber.guests].map(guest => guest.table), [2, 2, 1, null]);
const retainedSeats = CSV.review(null, tableText, result.guests, reorderedTables);
assert.deepEqual(retainedSeats.guests, result.guests);

const demo = Model.demo();
assert.equal(demo.filter((guest) => guest.table === 1).map((guest) => guest.seat).join(','), '1,2,3,4,5,6,7,8');
assert.ok(demo.filter((guest) => guest.table === null).every((guest) => guest.seat === null));

const [first, second, third, fourth] = demo;
const assigned = Model.validate([
  { ...first, seat: undefined },
  { ...second, seat: 1 },
  { ...third, seat: null },
  { ...fourth, table: null, seat: 4 },
]);
assert.deepEqual(Array.from(assigned, (guest) => guest.seat), [2, 1, 3, null]);
assert.deepEqual(Model.validate(assigned), assigned);
assert.throws(() => Model.validate([first, { ...second, seat: first.seat }]), /Ghế 1.*đã có khách/);
for (const seat of [0, 1.5, 11, '1']) {
  assert.throws(() => Model.validate([{ ...first, seat }], result.tables), /ghế.*1 đến 10/);
}
for (const capacity of [2, 9, 11, 30, '10']) {
  assert.throws(() => Model.validateTables(result.tables.map(t => t.id === 1 ? {...t, capacity} : t)), /đúng 10 ghế/);
}
assert.equal(Model.upsert(assigned, { ...fourth, seat: null }).find((guest) => guest.id === fourth.id).seat, 4);
assert.equal(Model.upsert(assigned, { ...first, seat: undefined })[0].seat, 2);
assert.equal(Model.upsert(assigned, { ...first, table: 2, seat: null })[0].seat, 1);

const guestAt = (guest, table, seat) => ({ ...guest, table, seat });
const seating = [guestAt(first, 1, 1), guestAt(second, 1, 2), guestAt(third, 2, 1), guestAt(fourth, null, null)];
const layout = result.tables;
const transfer = (ids, table, seat = null) =>
  Array.from(Model.transfer(seating, ids, table, seat, layout), (guest) => ({ ...guest }));
assert.deepEqual(transfer([first.id], 1, 2),
  [guestAt(first, 1, 2), guestAt(second, 1, 1), seating[2], seating[3]]);
assert.deepEqual(transfer([first.id], 2, 1),
  [guestAt(first, 2, 1), seating[1], guestAt(third, 1, 1), seating[3]]);
assert.deepEqual(transfer([third.id, fourth.id], 2),
  [...seating.slice(0, 3), guestAt(fourth, 2, 2)]);
assert.deepEqual(transfer([first.id, third.id], null),
  [guestAt(first, null, null), seating[1], guestAt(third, null, null), seating[3]]);
const full = Array.from({length:10}, (_,i)=>guestAt({...first,id:'full-'+i},2,i+1));
assert.throws(() => Model.transfer([...full, guestAt(fourth,null,null)], [fourth.id], 2, null, layout), /Bàn 2 vượt quá 10 chỗ/);
assert.throws(() => transfer([fourth.id], 1, 1), /Khách chưa có chỗ để đổi/);
assert.throws(() => transfer([first.id, third.id], 2, 2), /chuyển một khách/);
assert.throws(() => transfer(['missing'], 2), /khách có trong danh sách/);
assert.deepEqual(seating, [guestAt(first, 1, 1), guestAt(second, 1, 2), guestAt(third, 2, 1), guestAt(fourth, null, null)]);

console.log('CSV fixtures OK: 4 guests, 25 tables, 3 assignments, 1 unassigned, plus validation and reconciliation checks.');
console.log('Seat validation, legacy assignment, upsert, and transfers OK.');
