// Visual assets for Golden Kingdom: one icon language and deterministic, tileable textures.
const ICON_PATHS = {
  volume: [
    { d: 'M11 5 6.5 9H3v6h3.5l4.5 4V5Z' },
    { d: 'M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12' }
  ],
  mute: [
    { d: 'M11 5 6.5 9H3v6h3.5l4.5 4V5ZM16 10l5 5m0-5-5 5' }
  ],
  restart: [
    { d: 'M4 8V3m0 5h5M5.2 7a8 8 0 1 1-1 7M12 8v4l3 2' }
  ],
  pause: [
    { d: 'M7 5h3v14H7zM14 5h3v14h-3z', fill: true }
  ],
  play: [
    { d: 'M8 5v14l11-7z', fill: true }
  ],
  coin: [
    { d: 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Z' },
    { d: 'M12 5.4a6.6 6.6 0 1 0 0 13.2 6.6 6.6 0 0 0 0-13.2Z' },
    { d: 'M12 7.8 14.4 12 12 16.2 9.6 12Z', fill: true }
  ],
  swords: [
    { d: 'm4 3 7 7m-7-4v-3h3l13 13v4h-4L5 9M20 3l-7 7m7-4v-3h-3L4 16v4h4l11-11M7 17l-3 3m13-3 3 3' }
  ],
  volley: [
    { d: 'M4 20Q12 1 20 20M4 20 12 12l8 8M12 12v8M8 16l-2 2m10-2 2 2' },
    { d: 'M7 7h.01M12 4h.01M17 7h.01' }
  ],
  horn: [
    { d: 'M4 10v4h4l9 5V5L8 10H4Zm13-1 4-2m-4 10 4 2M7 14l2 6H5l-2-6' },
    { d: 'M20 5c1.3 2 1.3 12 0 14' }
  ],
  crown: [
    { d: 'm3 7 5 4 4-7 4 7 5-4-2 11H5L3 7Zm3 14h12' },
    { d: 'M6 15h12' }
  ],
  horse: [
    { d: 'M7 20v-5l-3-2 2-7 3 2 2-5 3 4 4 1 3 5-4 2-3-2-2 7H7Zm3-12 2 2m5 1h.01' },
    { d: 'M7 16h5M9 5 6 3' }
  ],
  mine: [
    { d: 'm14 5 6 6M4 20 15 7M5 5c5-3 11-2 15 2-5-1-9 0-12 3L5 5Z' }
  ],
  worker: [
    { d: 'M8 9a4 4 0 1 0 8 0 4 4 0 0 0-8 0ZM5 13h14l-2-4H7l-2 4Zm7 0v8m-5 0 1-7m9 7-1-7' }
  ],
  pack: [
    { d: 'M8 7V5a4 4 0 0 1 8 0v2M5 8h14l2 13H3L5 8Zm3 4a4 4 0 0 0 8 0' }
  ],
  land: [
    { d: 'm3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15M12 8v6m-3-3h6' }
  ],
  shield: [
    { d: 'M12 2 20 5v6c0 5-3 9-8 11-5-2-8-6-8-11V5l8-3Zm0 5v8m-4-4h8' }
  ],
  arrow: [
    { d: 'M5 20 19 4m-7 0h7v7M4 12l8 8M3 21l4-1-3-3-1 4Z' }
  ],
  star: [
    { d: 'm12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z' }
  ],
  cannon: [
    { d: 'M9 8h8l4 4-4 4H9V8Zm0 2-4-2v8l4-2M8 16l-3 5m10-5 3 5M5 21h16M18 8l2-3m-1 4h3' }
  ],
  snowflake: [
    { d: 'M12 2v20M4 7l16 10M4 17 20 7M9 4l3 3 3-3M9 20l3-3 3 3M4 11l4 1-1-4m13 5-4-1 1 4M4 13l4-1-1 4m13-5-4 1 1-4' }
  ],
  up: [{ d: 'm5 15 7-7 7 7M12 8v12' }],
  fastForward: [
    { d: 'M5 6l7 6-7 6V6Zm8 0l7 6-7 6V6Z', fill: true }
  ],
  skull: [
    { d: 'M5 11a7 7 0 1 1 14 0c0 3-2 4-3 5v4H8v-4c-1-1-3-2-3-5Zm4 0h.01M15 11h.01M10 20v-3m4 3v-3' }
  ]
};

function iconSvg(name, className = '') {
  const paths = ICON_PATHS[name] || ICON_PATHS.shield;
  const body = paths.map(path => `<path d="${path.d}"${path.fill ? ' class="icon-fill"' : ''}></path>`).join('');
  return `<svg class="icon-svg ${className}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}

function drawIcon(ctx, name, x, y, size, color = '#fff4d8') {
  if (name.endsWith('-up')) {
    drawIcon(ctx, name.slice(0, -3), x, y + size * 0.08, size * 0.82, color);
    drawIcon(ctx, 'up', x + size * 0.64, y, size * 0.36, '#edcb78');
    return;
  }
  const paths = ICON_PATHS[name] || ICON_PATHS.shield;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.65;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  paths.forEach(path => {
    const shape = new Path2D(path.d);
    if (path.fill) ctx.fill(shape); else ctx.stroke(shape);
  });
  ctx.restore();
}

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size, height = size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = height;
  return [canvas, canvas.getContext('2d')];
}

function canvasTexture(canvas, repeatX = 1, repeatY = 1) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.encoding = THREE.sRGBEncoding;
  texture.anisotropy = 8;
  return texture;
}

function makeToonRamp() {
  const [canvas, ctx] = makeCanvas(4, 1);
  ['#343a40', '#727a7c', '#aeb3ad', '#ded9c8'].forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(index, 0, 1, 1);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  return texture;
}

function makeGrassTexture() {
  const random = seededRandom(9102);
  const [canvas, ctx] = makeCanvas(512);
  ctx.fillStyle = '#527e4e';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 150; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(29,70,43,0.09)' : 'rgba(176,190,105,0.075)';
    ctx.beginPath();
    ctx.ellipse(random() * 512, random() * 512, 14 + random() * 50, 8 + random() * 30, random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 1700; i++) {
    const x = random() * 512, y = random() * 512;
    ctx.strokeStyle = random() > 0.52 ? 'rgba(25,66,38,0.23)' : 'rgba(188,201,120,0.18)';
    ctx.lineWidth = 0.7 + random() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 1, y - 3, x + (random() - 0.5) * 5, y - 4 - random() * 5);
    ctx.stroke();
  }
  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = ['#d7b866', '#d9d8bd', '#b98291'][i % 3];
    ctx.beginPath();
    ctx.arc(random() * 512, random() * 512, 0.8 + random() * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvasTexture(canvas, 8, 9);
}

function makePathTexture() {
  const random = seededRandom(3419);
  const [canvas, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#78694f';
  ctx.fillRect(0, 0, 128, 256);
  for (let row = 0; row < 15; row++) {
    const y = row * 18;
    for (let col = -1; col < 7; col++) {
      const x = col * 22 + (row % 2) * 11;
      const light = 142 + Math.floor(random() * 24);
      ctx.fillStyle = `rgb(${light + 20},${light + 4},${light - 24})`;
      ctx.beginPath();
      ctx.roundRect(x + 1, y + 1, 19, 14, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(238,218,171,0.18)';
      ctx.beginPath();
      ctx.moveTo(x + 5, y + 3);
      ctx.lineTo(x + 16, y + 3);
      ctx.stroke();
    }
  }
  return canvasTexture(canvas, 1.1, 7);
}

function makeCourtTexture() {
  const random = seededRandom(7781);
  const [canvas, ctx] = makeCanvas(512);
  ctx.fillStyle = '#817d6f';
  ctx.fillRect(0, 0, 512, 512);
  const size = 64;
  for (let row = 0; row < 8; row++) {
    for (let col = -1; col < 9; col++) {
      const x = col * size + (row % 2) * 32;
      const y = row * size;
      const light = 158 + Math.floor(random() * 18);
      ctx.fillStyle = `rgb(${light + 14},${light + 9},${light - 3})`;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, 60, 60, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(245,234,202,0.22)';
      ctx.beginPath();
      ctx.moveTo(x + 7, y + 5);
      ctx.lineTo(x + 56, y + 5);
      ctx.stroke();
      for (let n = 0; n < 7; n++) {
        ctx.fillStyle = 'rgba(70,66,57,0.10)';
        ctx.fillRect(x + 6 + random() * 48, y + 8 + random() * 46, 1.5, 1.5);
      }
    }
  }
  return canvasTexture(canvas, 3, 3);
}

function makeStoneTexture() {
  const random = seededRandom(5530);
  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = '#696e68';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 10; row++) {
    const y = row * 26;
    const offset = (row % 2) * 20;
    for (let col = -1; col < 8; col++) {
      const x = col * 40 + offset;
      const light = 137 + Math.floor(random() * 22);
      ctx.fillStyle = `rgb(${light + 7},${light + 6},${light})`;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, 36, 22, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(236,229,203,0.22)';
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 4);
      ctx.lineTo(x + 33, y + 4);
      ctx.stroke();
      if (random() > 0.66) {
        ctx.strokeStyle = 'rgba(67,69,63,0.28)';
        ctx.beginPath();
        ctx.moveTo(x + 20, y + 5);
        ctx.lineTo(x + 17, y + 11);
        ctx.lineTo(x + 22, y + 17);
        ctx.stroke();
      }
    }
  }
  return canvasTexture(canvas);
}

function makeRoofTexture() {
  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = '#a8b0b5';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const y = row * 34;
    for (let col = -1; col < 9; col++) {
      const x = col * 32 + (row % 2) * 16;
      ctx.fillStyle = row % 2 ? '#bbc2c3' : '#c5c9c5';
      ctx.beginPath();
      ctx.moveTo(x + 1, y);
      ctx.lineTo(x + 31, y);
      ctx.lineTo(x + 29, y + 23);
      ctx.quadraticCurveTo(x + 16, y + 36, x + 3, y + 23);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(49,62,69,0.28)';
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,240,0.28)';
      ctx.beginPath();
      ctx.moveTo(x + 5, y + 3);
      ctx.lineTo(x + 27, y + 3);
      ctx.stroke();
    }
  }
  return canvasTexture(canvas, 2, 2);
}

function makeWoodTexture() {
  const random = seededRandom(1190);
  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = '#c3b9a4';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 42) {
    ctx.fillStyle = x % 84 ? 'rgba(70,55,38,0.12)' : 'rgba(255,246,218,0.09)';
    ctx.fillRect(x, 0, 40, 256);
    ctx.strokeStyle = 'rgba(61,50,38,0.25)';
    ctx.beginPath(); ctx.moveTo(x + 40, 0); ctx.lineTo(x + 40, 256); ctx.stroke();
  }
  for (let i = 0; i < 65; i++) {
    const x = random() * 256, y = random() * 256;
    ctx.strokeStyle = 'rgba(66,49,32,0.13)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + 7, y + 8, x - 5, y + 20, x + 3, y + 32);
    ctx.stroke();
  }
  return canvasTexture(canvas, 2, 2);
}

function makeBannerTexture() {
  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = '#26558c';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#d8b65d';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 232, 232);
  ctx.strokeStyle = 'rgba(255,239,174,0.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(23, 23, 210, 210);
  drawIcon(ctx, 'crown', 53, 48, 150, '#e7c76f');
  return canvasTexture(canvas);
}

function makeCoinTexture() {
  const [canvas, ctx] = makeCanvas(128);
  const cx = 64, cy = 64;
  const baseGrad = ctx.createRadialGradient(44, 38, 6, cx, cy, 62);
  baseGrad.addColorStop(0, '#fff4b8');
  baseGrad.addColorStop(0.45, '#f2c24b');
  baseGrad.addColorStop(0.82, '#c88722');
  baseGrad.addColorStop(1, '#8c5510');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#ffec9e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#9c6216';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 46, 0, Math.PI * 2);
  ctx.stroke();

  const innerGrad = ctx.createRadialGradient(50, 46, 4, cx, cy, 42);
  innerGrad.addColorStop(0, '#ffe88a');
  innerGrad.addColorStop(0.7, '#dfa131');
  innerGrad.addColorStop(1, '#a86b18');
  ctx.fillStyle = innerGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.fill();

  // Embossed diamond emblem matching the HUD coin icon.
  ctx.fillStyle = '#8b530e';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 22);
  ctx.lineTo(cx + 15, cy);
  ctx.lineTo(cx, cy + 22);
  ctx.lineTo(cx - 15, cy);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fff1a6';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 24);
  ctx.lineTo(cx + 13, cy - 2);
  ctx.lineTo(cx, cy + 20);
  ctx.lineTo(cx - 13, cy - 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 240, 0.45)';
  ctx.beginPath();
  ctx.ellipse(44, 34, 16, 7, -0.55, 0, Math.PI * 2);
  ctx.fill();
  return canvasTexture(canvas);
}

function createArtTextures() {
  return {
    toonRamp: makeToonRamp(),
    grass: makeGrassTexture(),
    dirt: makePathTexture(),
    court: makeCourtTexture(),
    stone: makeStoneTexture(),
    roof: makeRoofTexture(),
    wood: makeWoodTexture(),
    banner: makeBannerTexture(),
    coin: makeCoinTexture()
  };
}

function makeIconBadgeTexture(icon, costText) {
  const [canvas, ctx] = makeCanvas(256);
  const framed = costText !== 'NONE';
  if (framed) {
    ctx.fillStyle = 'rgba(10,29,39,0.88)';
    ctx.strokeStyle = '#88dfd0';
    ctx.lineWidth = 5;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.roundRect(18, 18, 220, 220, 38);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(237,203,120,0.38)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(28, 28, 200, 200, 30);
    ctx.stroke();
  }
  const hasCost = Boolean(costText) && costText !== 'NONE';
  drawIcon(ctx, icon, hasCost ? 76 : 55, hasCost ? 43 : 55, hasCost ? 104 : 146, '#f4efd9');
  if (hasCost) {
    ctx.font = '900 48px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const width = ctx.measureText(costText).width;
    drawIcon(ctx, 'coin', 128 - width / 2 - 37, 164, 31, '#edcb78');
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(4,13,20,0.82)';
    ctx.strokeText(costText, 140, 181);
    ctx.fillStyle = '#edcb78';
    ctx.fillText(costText, 140, 181);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.encoding = THREE.sRGBEncoding;
  texture.anisotropy = 8;
  return texture;
}

window.KingdomArt = { createArtTextures, drawIcon, iconSvg, makeIconBadgeTexture };
