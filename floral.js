function bouquet(ctx, x, y, scale = 1, rotation = 0, seed = 1) {
  let state = (Number(seed) >>> 0) || 1;
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
  const range = (low, high) => low + random() * (high - low);
  const twoPi = Math.PI * 2;

  const stroke = (color, width, draw) => {
    ctx.beginPath();
    draw();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };

  const leaf = (x, y, angle, length, width, colors) => {
    const curve = range(-0.26, 0.26) * width;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const wash = ctx.createLinearGradient(length * 0.3, -width, length * 0.65, width);
    wash.addColorStop(0, colors[0]);
    wash.addColorStop(0.52, colors[1]);
    wash.addColorStop(1, colors[2]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(length * 0.31, -width * 1.38, length * 0.77, -width * 0.7, length, curve);
    ctx.bezierCurveTo(length * 0.74, width * 0.92, length * 0.32, width * 0.67, 0, 0);
    ctx.fillStyle = wash;
    ctx.fill();
    stroke('#77816e79', 0.38, () => {
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(length * 0.58, -width * 0.12, length * 0.94, curve * 0.95);
    });
    for (let t = 0.22; t < 0.83; t += 0.15) {
      stroke('#f1edce76', 0.29, () => {
        const mid = length * t;
        const shoulder = width * Math.sin(Math.PI * t);
        ctx.moveTo(mid, 0);
        ctx.quadraticCurveTo(mid + length * 0.08, -shoulder * 0.22, mid + length * 0.11, -shoulder * 0.6);
        ctx.moveTo(mid, 0);
        ctx.quadraticCurveTo(mid + length * 0.06, shoulder * 0.11, mid + length * 0.12, shoulder * 0.45);
      });
    }
    ctx.restore();
  };

  const sage = ['#e2dcc496', '#a2af95e8', '#6e856fc7'];
  const eucalyptus = ['#cdd9bfac', '#8ea895d9', '#567b69d9'];
  const olive = ['#d8d8a397', '#a2a579ee', '#66734dcf'];
  const branch = (x, y, endX, endY, spread, colors, count, narrow = false) => {
    const dx = endX - x;
    const dy = endY - y;
    const bend = range(-8, 8);
    const point = (t) => [x + dx * t, y + dy * t + 4 * bend * t * (1 - t)];
    stroke('#829170ab', 0.64, () => {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + dx * 0.5, y + dy * 0.5 + 2 * bend, endX, endY);
    });
    const direction = Math.atan2(dy, dx);
    for (let i = 0; i < count; i++) {
      const t = 0.2 + 0.68 * i / Math.max(1, count - 1);
      const [px, py] = point(t);
      const length = spread * (1.19 - t * 0.65) * range(0.78, 1.16);
      const opening = range(0.38, 1.06);
      const side = i % 2 ? -1 : 1;
      leaf(px, py, direction + side * opening, length, length * (narrow ? 0.16 : 0.32), colors);
      if (i % 3 !== 2) {
        leaf(px, py, direction - side * range(0.58, 1.16), length * 0.88, length * (narrow ? 0.14 : 0.24), colors);
      }
    }
    leaf(endX, endY, direction + range(-0.15, 0.15), spread * 0.49, spread * 0.12, colors);
  };

  const bud = (x, y, size, gold) => {
    for (let i = 0; i < 5; i++) {
      const theta = i * twoPi / 5 + range(-0.12, 0.12);
      const px = x + Math.cos(theta) * size * 0.48;
      const py = y + Math.sin(theta) * size * 0.48;
      ctx.beginPath();
      ctx.ellipse(px, py, size * range(0.44, 0.60), size * 0.34, theta, 0, twoPi);
      ctx.fillStyle = gold ? '#e7c697e8' : '#c4bda063';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(px - 0.24, py - 0.34, size * 0.49, size * 0.32, theta, 0, twoPi);
      ctx.fillStyle = gold ? '#ffe2ada8' : '#fffcf2f2';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(x, y, size * 0.21, 0, twoPi);
    ctx.fillStyle = gold ? '#a97c4b' : '#ccb084';
    ctx.fill();
  };

  const sprig = (x, y, endX, endY, count) => {
    const dx = endX - x;
    const dy = endY - y;
    const normal = Math.atan2(dy, dx) + Math.PI * 0.5;
    stroke('#8f906d94', 0.52, () => {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + dx * 0.65, y + dy * 0.31, endX, endY);
    });
    for (let i = 0; i < count; i++) {
      const t = 0.37 + i * 0.60 / (count - 1);
      const px = x + 2 * (1 - t) * t * dx * 0.65 + t * t * dx;
      const py = y + 2 * (1 - t) * t * dy * 0.31 + t * t * dy;
      const offset = range(4, 10) * (i % 2 ? -1 : 1);
      const bx = px + Math.cos(normal) * offset + dx * 0.07;
      const by = py + Math.sin(normal) * offset + dy * 0.07;
      stroke('#8c8b649b', 0.42, () => {
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo((px + bx) * 0.5, (py + by) * 0.5 + 1, bx, by);
      });
      bud(bx, by, range(1.05, 2.1), i % 3 === 1);
    }
    bud(endX, endY, 1.5, false);
  };

  const blush = ['#b77b76', '#c48b86', '#dea9a1', '#efc4bb', '#f9dbd0'];
  const cream = ['#ba907a', '#c7a58f', '#dec1a7', '#f0dac2', '#fff5df'];
  const apricot = ['#ab7273', '#c88c81', '#dea194', '#efbeac', '#f9d8c3'];
  const flower = (x, y, radius, tilt, colors, squeeze = 1) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(1, squeeze);
    const underwash = ctx.createRadialGradient(-radius * 0.12, -radius * 0.21, 1, 0, radius * 0.09, radius * 1.18);
    underwash.addColorStop(0, colors[2]);
    underwash.addColorStop(0.72, colors[1]);
    underwash.addColorStop(1, '#9a686419');
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 0.95, radius * 1.03, 0, 0, twoPi);
    ctx.fillStyle = underwash;
    ctx.fill();

    const petal = (angle, inner, outer, width, skew, fold) => {
      ctx.save();
      ctx.rotate(angle);
      const depth = outer - inner;
      const pigment = ctx.createLinearGradient(inner, 0, outer, -width * 0.19);
      pigment.addColorStop(0, colors[0]);
      pigment.addColorStop(0.36, colors[1]);
      pigment.addColorStop(0.67, colors[2]);
      pigment.addColorStop(0.91, colors[3]);
      pigment.addColorStop(1, colors[4]);
      ctx.beginPath();
      ctx.moveTo(inner, width * 0.04);
      ctx.bezierCurveTo(inner + depth * 0.26, -width * 0.37, outer - depth * 0.29, -width * 1.18, outer - depth * 0.1, -width * 0.74);
      ctx.bezierCurveTo(outer + depth * 0.16, -width * 0.44, outer - depth * 0.05, -width * 0.04, outer + fold, width * skew);
      ctx.bezierCurveTo(outer + depth * 0.04, width * 0.85, outer - depth * 0.38, width * 1.08, outer - depth * 0.43, width * 0.81);
      ctx.bezierCurveTo(inner + depth * 0.25, width * 0.66, inner + depth * 0.12, width * 0.31, inner, width * 0.04);
      ctx.fillStyle = pigment;
      ctx.fill();
      stroke(colors[4] + 'b8', radius * 0.033, () => {
        ctx.moveTo(outer - depth * 0.14, -width * 0.68);
        ctx.bezierCurveTo(outer + depth * 0.14, -width * 0.49, outer - depth * 0.04, -width * 0.10, outer + fold, width * skew);
        ctx.quadraticCurveTo(outer, width * 0.75, outer - depth * 0.27, width * 0.82);
      });
      if (depth > 4) {
        stroke(colors[4] + '67', radius * 0.018, () => {
          ctx.moveTo(inner + depth * 0.4, width * 0.44);
          ctx.quadraticCurveTo(outer - depth * 0.36, width * 0.57, outer - depth * 0.17, width * 0.45);
        });
      }
      ctx.restore();
    };

    const rings = [
      [8, 1, 0.35, 0.42],
      [8, 0.79, 0.26, 0.34],
      [7, 0.60, 0.16, 0.25],
      [5, 0.42, 0.06, 0.20],
      [4, 0.28, 0.015, 0.13],
      [3, 0.17, -0.025, 0.082],
    ];
    for (const [count, beyond, base, width] of rings) {
      const start = range(0, twoPi);
      for (let i = 0; i < count; i++) {
        petal(
          start + i * twoPi / count + range(-0.18, 0.18),
          radius * base * range(0.91, 1.10),
          radius * beyond * range(0.91, 1.10),
          radius * width * range(0.87, 1.05),
          range(-0.04, 0.41),
          radius * range(-0.038, 0.046),
        );
      }
    }
    for (let i = 0; i < 56; i++) {
      const angle = range(0, twoPi);
      const distance = radius * Math.sqrt(random()) * 0.93;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * distance, Math.sin(angle) * distance, range(0.09, 0.34), 0, twoPi);
      ctx.fillStyle = i % 2 ? '#fff2d938' : '#955b6326';
      ctx.fill();
    }
    ctx.restore();
  };

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  branch(-6, 8, -83, -14, 27, eucalyptus, 6);
  branch(-3, -3, -55, -36, 24, sage, 5);
  branch(-5, 5, -65, 27, 24, olive, 5, true);
  branch(7, 1, 76, -17, 26, olive, 6, true);
  branch(10, 7, 80, 17, 24, eucalyptus, 6);
  branch(-2, 10, 47, 35, 23, sage, 4);
  branch(11, -8, 36, -37, 20, eucalyptus, 4);
  branch(-7, 5, -27, 35, 18, eucalyptus, 4);
  sprig(-12, 7, -93, 3, 7);
  sprig(-2, 5, -35, -40, 6);
  sprig(3, 0, 88, -7, 7);
  sprig(10, -5, 60, -28, 5);
  sprig(12, 9, 59, 34, 5);
  flower(-44, -7, 13, -0.57, blush, 0.93);
  flower(42, 5, 15, 0.25, apricot, 0.85);
  flower(-20, -18, 17, -0.25, cream, 0.9);
  flower(14, -17, 15, 0.49, blush, 0.86);
  flower(23, 9, 22, 0.12, cream, 0.91);
  flower(-12, 10, 24, -0.16, blush, 0.94);
  flower(-34, 19, 10, -0.34, cream, 0.87);
  flower(2, 28, 10, 0.13, apricot, 0.72);
  sprig(-43, 8, -62, 18, 4);
  sprig(40, 14, 67, 23, 4);
  ctx.restore();
}
