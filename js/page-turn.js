/*
 * Lật trang giấy cong cho sổ lời chúc.
 * - Tờ giấy được chia thành nhiều dải dọc nối nhau. Mỗi dải xoay một góc riêng nên cả tờ uốn cong như giấy thật:
 *   lúc nhấc lên thì mép ngoài đi trước, lúc hạ xuống thì mép ngoài trễ lại vì sức cản của gió.
 * - Tờ giấy luôn nằm bên phải gáy sổ. Mặt trước là nội dung trang phải, mặt sau là nội dung trang trái. Lật lui là cùng tờ ấy đi ngược lại.
 * - Mọi khung hình được tính sẵn thành keyframe, trình duyệt tự chạy trên GPU. Vì thế có thể dừng, tua theo ngón tay hay cho chạy ngược.
 */
'use strict';
window.PageTurn = (() => {
  // BEND: tờ giấy uốn nhiều hay ít. SINGLE: sổ một trang thì tờ giấy lật qua gáy tới góc này rồi tan đi.
  // LAP: dải sau đè lên dải trước chừng này điểm ảnh, để không hở khe giữa hai dải.
  const BEND = .21, SINGLE = 128, STEPS = 28, LAP = 1.6
  const clamp = value => Math.max(0, Math.min(1, value))
  const ease = t => t * t * (3 - 2 * t)
  // Ngược của ease: tờ giấy đi được chừng này đường thì đang ở thời điểm nào.
  const moment = share => .5 - Math.sin(Math.asin(1 - 2 * clamp(share)) / 3)

  function make(className, host) {
    const node = document.createElement('div')
    node.className = className
    host.append(node)
    return node
  }

  /*
   * host: khung phẳng nằm đúng trên trang phải, có transform-style: preserve-3d. front, back: hai tờ .guestbook-paper chưa gắn vào trang.
   * width: bề rộng trang tính bằng px. forward: lật tới hay lật lui. single: sổ một trang. lift: độ cao của tờ giấy trong chồng [lúc nằm phải, lúc nằm trái].
   * scrolls: trang trước và trang sau đang cuộn tới đâu. Trả về các Animation cùng một nhịp, phần tử đầu tiên báo lúc xong.
   */
  function turn(host, { front, back, width, forward = true, single = false, duration = 1600, delay = 0, lift = [0, 0], scrolls = [0, 0], quiet = false }) {
    // Một mặt giấy liền trên điện thoại để chữ không bị xé tại các mép dải.
    const count = single ? 1 : 14, piece = width / count, sweep = single ? SINGLE : 180
    const leaf = make('leaf', host)
    const moments = Array.from({ length: STEPS + 1 }, (_, k) => forward ? k / STEPS : 1 - k / STEPS)
    const poses = moments.map(t => {
      let x = 0, z = .5 + lift[0] + (lift[1] - lift[0]) * ease(t)
      return Array.from({ length: count }, (_, i) => {
        const turned = sweep * ease(clamp(t + BEND * ((i + .5) / count - .5) * Math.sin(2 * Math.PI * t)))
        const pose = { x, z, turned }
        x += piece * Math.cos(turned * Math.PI / 180)
        z += piece * Math.sin(turned * Math.PI / 180)
        return pose
      })
    })
    const timing = { duration, delay, easing: 'linear', fill: 'both' }, motions = []
    const play = (node, frames) => motions.push(node.animate(frames, timing))

    const strips = Array.from({ length: count }, (_, i) => {
      const strip = make('leaf-strip', leaf)
      strip.style.width = piece + (i < count - 1 ? LAP : 0) + 'px'
      play(strip, poses.map(pose => ({ transform: 'translate3d(' + pose[i].x.toFixed(2) + 'px,0,' + pose[i].z.toFixed(2) + 'px) rotateY(' + -pose[i].turned.toFixed(2) + 'deg)' })))
      const sides = [front, back].map((page, side) => {
        const face = make('leaf-face ' + (side ? 'is-back' : 'is-front'), strip), copy = page.cloneNode(true)
        copy.removeAttribute('id')
        copy.style.width = width + 'px'
        // Mặt sau soi gương: dải sát gáy mang mép phải của trang trái.
        copy.style.left = (side ? (i + 1) * piece + (i < count - 1 ? LAP : 0) - width : -i * piece) + 'px'
        face.append(copy)
        const shade = make('leaf-shade', face)
        play(shade, poses.map(pose => {
          const upright = Math.sin(Math.min(180, pose[i].turned) * Math.PI / 180)
          return { opacity: ((side ? .2 : .11) * upright ** 1.25).toFixed(3) }
        }))
        // Sổ một trang: tờ giấy tan đi sau khi đã qua khỏi gáy.
        if (single) play(face, moments.map(t => ({ opacity: (1 - ease(clamp((t - .6) / .3))).toFixed(3) })))
        return [copy, side]
      })
      return sides
    })
    for (const [copy, side] of strips.flat()) copy.scrollTop = scrolls[side]
    // Bóng của tờ giấy đổ xuống hai trang nằm dưới, thu lại dần khi tờ giấy hạ xuống.
    if (!quiet) for (const side of single ? ['right'] : ['right', 'left']) {
      const cast = make('leaf-cast is-' + side, leaf)
      play(cast, poses.map(pose => {
        const middle = pose[Math.floor(count * .6)].turned * Math.PI / 180, reach = Math.cos(middle) * (side === 'right' ? 1 : -1)
        return { transform: 'translateZ(.2px) scaleX(' + Math.max(.02, Math.min(1, reach + .16 * Math.sin(middle))).toFixed(3) + ')', opacity: (Math.sin(middle) ** .8 * ease(clamp((reach + .15) / .32))).toFixed(3) }
      }))
    }

    return {
      leaf,
      motions,
      /* Tua tới chỗ tờ giấy đã đi được share phần đường, từ 0 tới 1. */
      seek(share) { for (const motion of motions) motion.currentTime = delay + moment(share) * duration },
      pause() { for (const motion of motions) motion.pause() },
      play(rate = 1) {
        for (const motion of motions) {
          motion.updatePlaybackRate(rate)
          motion.play()
        }
      },
      remove() {
        motions[0].onfinish = null
        for (const motion of motions) motion.cancel()
        leaf.remove()
      }
    }
  }

  return Object.freeze({ turn })
})()
