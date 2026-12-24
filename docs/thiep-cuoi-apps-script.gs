/**
 * Google Apps Script nhận RSVP và lời chúc từ thiep-cuoi.html, ghi vào Google Sheets.
 *
 * Cách dùng:
 * 1. Tạo Google Sheet mới → Tiện ích mở rộng → Apps Script → dán toàn bộ file này.
 * 2. Triển khai → Tùy chọn triển khai mới → Loại: Ứng dụng web.
 *    - Thực thi dưới dạng: Tôi
 *    - Người có quyền truy cập: Bất kỳ ai
 * 3. Sao chép URL dạng https://script.google.com/macros/s/.../exec
 *    và dán vào integrations.rsvpEndpoint và integrations.wishesEndpoint trong js/wedding-data.js.
 *
 * Lời chúc chỉ hiện công khai sau khi bạn đánh dấu ô "Hiển thị" (cột F) trong trang "Lời chúc",
 * để tránh nội dung rác. Đổi SHOW_WISHES_IMMEDIATELY thành true nếu muốn hiện ngay.
 */
const SHOW_WISHES_IMMEDIATELY = false

function sheet_(name, header) {
  const book = SpreadsheetApp.getActiveSpreadsheet()
  let sheet = book.getSheetByName(name)
  if (!sheet) {
    sheet = book.insertSheet(name)
    sheet.appendRow(header)
    sheet.setFrozenRows(1)
  }
  return sheet
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON)
}

function clip_(value, max) {
  // Chặn công thức bảng tính bắt đầu bằng = + - @
  const text = String(value == null ? '' : value).slice(0, max)
  return /^[=+\-@]/.test(text) ? "'" + text : text
}

function doPost(e) {
  const lock = LockService.getScriptLock()
  lock.waitLock(10000)
  try {
    const data = JSON.parse(e.postData.contents)
    if (data.type === 'rsvp') {
      sheet_('RSVP', ['Thời gian', 'Họ tên', 'Tham dự', 'Số người', 'Khách phía', 'Ghi chú', 'Tên trên link mời'])
        .appendRow([new Date(), clip_(data.name, 80), data.attending === 'no' ? 'Không' : 'Có',
          Math.max(0, Math.min(5, Number(data.guests) || 0)), clip_(data.side, 20), clip_(data.note, 300), clip_(data.invitedAs, 60)])
      return json_({ ok: true })
    }
    if (data.type === 'wish') {
      sheet_('Lời chúc', ['Thời gian', 'Tên', 'Lời chúc', '', '', 'Hiển thị'])
        .appendRow([new Date(), clip_(data.name, 60), clip_(data.message, 500), '', '', SHOW_WISHES_IMMEDIATELY])
      return json_({ ok: true, published: SHOW_WISHES_IMMEDIATELY })
    }
    return json_({ ok: false, error: 'Loại dữ liệu không hợp lệ' })
  } catch (error) {
    return json_({ ok: false, error: 'Không đọc được dữ liệu' })
  } finally {
    lock.releaseLock()
  }
}

function doGet(e) {
  if (!e || !e.parameter || e.parameter.action !== 'wishes') return json_({ ok: true })
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Lời chúc')
  if (!sheet || sheet.getLastRow() < 2) return json_({ ok: true, wishes: [] })
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getValues()
  const wishes = rows
    .filter(row => row[5] === true)
    .reverse()
    .slice(0, 60)
    .map(row => ({ name: String(row[1]), message: String(row[2]) }))
  return json_({ ok: true, wishes })
}
