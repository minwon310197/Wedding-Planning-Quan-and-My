/*
 * Giải mã và thu nhỏ ảnh ở luồng riêng cho js/space.js. Safari giải mã ngay trên luồng chính, Chrome thì thu nhỏ ngay trên luồng chính,
 * nên làm ở đó thì trang khựng giữa lúc khách đang cuộn.
 */
'use strict';
self.onmessage = async ({ data: { id, blob, most } }) => {
  try {
    let bitmap = await createImageBitmap(blob)
    if (bitmap.width > most) {
      const full = bitmap
      bitmap = await createImageBitmap(full, { resizeWidth: most, resizeQuality: 'high' })
      full.close()
    }
    self.postMessage({ id, bitmap }, [bitmap])
  } catch {
    self.postMessage({ id })
  }
}
