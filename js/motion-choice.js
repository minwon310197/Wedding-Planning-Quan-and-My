/*
 * Mức chuyển động của thiệp. Mọi thiết bị đều mở đủ hiệu ứng ngay từ đầu.
 * Khách dễ chóng mặt bấm nút "Giảm chuyển động" (cuối thiệp, và ngay trên phong bì nếu máy của khách đang bật
 * chế độ này), lựa chọn được nhớ cho lần sau. CSS đọc lớp .is-calm trên thẻ html.
 * Dùng như một MediaQueryList: .matches là true khi khách muốn ít chuyển động, sự kiện 'change' báo khi đổi ý.
 */
'use strict';
window.MotionChoice = (() => {
  const KEY = 'wedding-qm:motion:v1'
  const choice = new EventTarget()
  let calm = false
  try { calm = window.localStorage.getItem(KEY) === 'calm' } catch { /* Trình duyệt chặn bộ nhớ thì dùng mặc định. */ }
  Object.defineProperty(choice, 'matches', { get: () => calm })

  const buttons = () => document.querySelectorAll('[data-motion-choice]')
  function paint() {
    document.documentElement.classList.toggle('is-calm', calm)
    for (const button of buttons()) button.textContent = calm ? 'Bật lại hiệu ứng' : 'Giảm chuyển động'
  }
  function set(value) {
    if (calm === value) return
    calm = value
    try { window.localStorage.setItem(KEY, calm ? 'calm' : 'full') } catch { /* Vẫn đổi được cho lần xem này. */ }
    paint()
    choice.dispatchEvent(new Event('change'))
  }

  const asked = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  for (const button of buttons()) {
    button.addEventListener('click', () => set(!calm))
    if (button.dataset.motionChoice === 'asked') button.hidden = !asked && !calm
  }
  paint()
  return choice
})()
