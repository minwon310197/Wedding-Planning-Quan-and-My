// Chụp từng lớp trong studio.html thành WebP trong suốt.
// PLAYWRIGHT và CHROMIUM trỏ tới bản cài sẵn trên máy nếu không có trong node_modules.
const path = require('node:path')
const fs = require('node:fs')
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright')
const sharp = require(process.env.SHARP || 'sharp')

// Tên lớp → chất lượng nén. Ảnh vốn đã mờ thì nén mạnh hơn.
const LAYERS = {
  back: 72, pocket: 82, flap: 84, flapback: 76, flapshade: 60, foilmask: 40,
  ribbon: 80, loop: 82, tail: 82, sealback: 76, leaves: 50
}

;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
  const page = await browser.newPage({ viewport: { width: 1000, height: 4600 } })
  await page.goto('file:///' + path.join(__dirname, 'studio.html').replaceAll('\\', '/'))
  await page.waitForTimeout(500)
  for (const [id, quality] of Object.entries(LAYERS)) {
    const png = await page.locator('svg#' + id).screenshot({ omitBackground: true })
    const file = path.join(__dirname, '../../assets/generated/envelope-' + id + '.webp')
    await sharp(png).webp({ quality, alphaQuality: Math.min(90, quality + 8), effort: 6 }).toFile(file)
    console.log(path.basename(file), (fs.statSync(file).size / 1024).toFixed(1) + ' KB')
  }
  await browser.close()
})()
