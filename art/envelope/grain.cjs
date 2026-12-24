// Vân giấy rất nhạt cho nền các mục, để dải chuyển màu không lộ sọc trên màn hình điện thoại.
// Chạy: SHARP=đường/dẫn/sharp node art/envelope/grain.cjs
const path = require('path')
const sharp = require(process.env.SHARP || 'sharp')
const SIZE = 96
let seed = 7
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const pixels = Buffer.alloc(SIZE * SIZE * 4)
for (let i = 0; i < SIZE * SIZE; i++) {
  const grain = (random() + random() + random()) / 3 - .5
  pixels.set(grain > 0 ? [255, 255, 255, Math.round(grain * 10) * 10] : [104, 116, 150, Math.round(-grain * 10) * 3], i * 4)
}
sharp(pixels, { raw: { width: SIZE, height: SIZE, channels: 4 } }).webp({ lossless: true, effort: 6 })
  .toFile(path.join(__dirname, '../../assets/generated/paper-grain.webp'))
  .then(info => console.log('paper-grain.webp', info.size + ' B'))
