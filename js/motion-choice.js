/*
 * Mức chuyển động của thiệp. Mọi khách, mọi thiết bị đều xem đủ hiệu ứng, thiệp không có nút giảm chuyển động.
 * Khách dễ chóng mặt thì gửi liên kết có thêm ?calm=1: mọi thứ đứng yên và hiện đủ (CSS đọc lớp .is-calm trên thẻ html).
 */
'use strict';
window.MotionChoice = Object.freeze({
  matches: new URLSearchParams(window.location.search).get('calm') === '1',
  // WebKit có thể bỏ lỡ tín hiệu kết thúc khi chuyển ứng dụng. Luôn cho phép rời cảnh.
  waitForMotions(motions, grace = 350) {
    if (!motions.length) return Promise.resolve()
    const end = Math.max(...motions.map(motion => motion.effect.getComputedTiming().endTime))
    let timeout
    return Promise.race([
      Promise.allSettled(motions.map(motion => motion.finished)),
      new Promise(resolve => { timeout = setTimeout(resolve, end + grace) })
    ]).finally(() => clearTimeout(timeout))
  }
})
document.documentElement.classList.toggle('is-calm', window.MotionChoice.matches)
