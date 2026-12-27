/*
 * Mức chuyển động của thiệp. Mọi khách, mọi thiết bị đều xem đủ hiệu ứng, thiệp không có nút giảm chuyển động.
 * Khách dễ chóng mặt thì gửi liên kết có thêm ?calm=1: mọi thứ đứng yên và hiện đủ (CSS đọc lớp .is-calm trên thẻ html).
 */
'use strict';
window.MotionChoice = Object.freeze({ matches: new URLSearchParams(window.location.search).get('calm') === '1' })
document.documentElement.classList.toggle('is-calm', window.MotionChoice.matches)
