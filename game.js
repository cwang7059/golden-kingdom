(() => {
  const { createArtTextures, drawIcon, iconSvg, makeIconBadgeTexture } = window.KingdomArt;
  if (typeof THREE === 'undefined') {
    document.body.innerHTML = '<div style="color:#fff;padding:24px;text-align:center">Three.js CDN 加载失败，请检查网络连接后刷新。</div>';
    return;
  }

  const shell = document.getElementById('game-shell');
  const webglWrap = document.getElementById('webgl-wrap');
  const hudCanvas = document.getElementById('hud-canvas');
  const hctx = hudCanvas.getContext('2d');
  const branchLayer = document.getElementById('branch-layer');
  const miniCanvas = document.getElementById('minimap');
  const mctx = miniCanvas.getContext('2d');

  const uiGold = document.getElementById('ui-gold');
  const uiWave = document.getElementById('ui-wave');
  const uiWaveTip = document.getElementById('ui-wave-tip');
  const uiWaveFill = document.getElementById('ui-wave-fill');
  const btnNextWave = document.getElementById('btn-next-wave');
  const uiSkipBonus = document.getElementById('ui-skip-bonus');
  const bannerEl = document.getElementById('banner');
  const skCleave = document.getElementById('sk-cleave');
  const skHorn = document.getElementById('sk-horn');
  const cdCleave = document.getElementById('cd-cleave');
  const cdHorn = document.getElementById('cd-horn');
  const modal = document.getElementById('modal');
  const modalTitle = document.getElementById('modal-title');
  const modalStats = document.getElementById('modal-stats');
  const modalCrest = document.querySelector('.modal-crest');
  const btnSound = document.getElementById('btn-sound');

  document.querySelectorAll('[data-icon]').forEach(el => {
    el.innerHTML = iconSvg(el.dataset.icon);
  });

  // ==================== AUDIO ====================
  let soundOn = true, audioCtx = null;
  let masterGain = null, noiseBuffer = null, sfxCooldown = {};
  function ensureAudio() {
    if (!soundOn) return null;
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.55;
        masterGain.connect(audioCtx.destination);
        const len = Math.floor(audioCtx.sampleRate * 0.6);
        noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch {
      return null;
    }
  }
  function canPlaySfx(tag, gapMs = 45) {
    if (!soundOn || !tag) return soundOn;
    const now = performance.now();
    if (now - (sfxCooldown[tag] || 0) < gapMs) return false;
    sfxCooldown[tag] = now;
    return true;
  }
  function playTone(freq, dur, type = 'sine', vol = 0.055, slide = 0, delay = 0) {
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + delay;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(40, freq), t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      o.connect(g); g.connect(masterGain || ctx.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch {}
  }
  function playNoise(dur, vol = 0.05, cutoff = 1200, filterType = 'bandpass', delay = 0) {
    const ctx = ensureAudio();
    if (!ctx || !noiseBuffer) return;
    try {
      const t0 = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(cutoff, t0);
      filter.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      src.connect(filter); filter.connect(g); g.connect(masterGain || ctx.destination);
      src.start(t0); src.stop(t0 + dur + 0.02);
    } catch {}
  }
  const SFX = {
    coin(pitch = 0) {
      if (!canPlaySfx('coin', 50)) return;
      const base = 1120 + pitch * 80 + Math.random() * 90;
      playTone(base, 0.075, 'sine', 0.055, 160);
      playTone(base * 1.498, 0.14, 'triangle', 0.04, 60, 0.045);
    },
    coinStep(step = 0) {
      if (!canPlaySfx('coinStep', 35)) return;
      const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
      const semi = scale[Math.min(scale.length - 1, step % scale.length)];
      const base = 1046.5 * Math.pow(2, semi / 12);
      playTone(base, 0.065, 'sine', 0.05, 80);
      playTone(base * 2, 0.045, 'triangle', 0.016, 0, 0.008);
    },
    mineTick() {
      if (!canPlaySfx('mineTick', 180)) return;
      playTone(440, 0.06, 'triangle', 0.032, 120);
      playTone(880, 0.075, 'sine', 0.026, 50, 0.035);
    },
    pay(ratio = 0) {
      if (!canPlaySfx('pay', 65)) return;
      const f = 680 + ratio * 340;
      playTone(f, 0.055, 'triangle', 0.038, 120);
    },
    shoot() {
      if (!canPlaySfx('shoot', 80)) return;
      playNoise(0.065, 0.045, 2200, 'highpass');
      playTone(540 + Math.random() * 60, 0.055, 'triangle', 0.032, -260);
    },
    volley() {
      if (!canPlaySfx('volley', 160)) return;
      playNoise(0.16, 0.09, 1900, 'highpass');
      [0, 0.03, 0.06].forEach((d, i) => playTone(640 + i * 95, 0.11, 'triangle', 0.048, -280, d));
    },
    horn() {
      [293.66, 440, 587.33].forEach((f, i) => playTone(f, 0.55 - i * 0.06, 'sawtooth', 0.032, 8, i * 0.06));
      playTone(146.83, 0.62, 'triangle', 0.045, 0, 0);
    },
    hit() {
      if (!canPlaySfx('hit', 55)) return;
      playNoise(0.05, 0.035, 900, 'bandpass');
      playTone(210 + Math.random() * 50, 0.05, 'square', 0.018, -90);
    },
    kill() {
      if (!canPlaySfx('kill', 55)) return;
      playTone(340, 0.08, 'triangle', 0.045, -140);
      playTone(510, 0.09, 'sine', 0.025, 110, 0.03);
    },
    cannon() {
      if (!canPlaySfx('cannon', 90)) return;
      playNoise(0.24, 0.11, 320, 'lowpass');
      playTone(125, 0.22, 'sawtooth', 0.065, -75);
    },
    ice() {
      if (!canPlaySfx('ice', 90)) return;
      playNoise(0.14, 0.045, 3600, 'highpass');
      playTone(1380, 0.12, 'sine', 0.032, -480);
      playTone(1860, 0.16, 'triangle', 0.022, -320, 0.03);
    },
    build() {
      [440, 554.37, 659.25, 880].forEach((f, i) => playTone(f, 0.18, 'triangle', 0.055, 0, i * 0.055));
      playNoise(0.12, 0.045, 800, 'bandpass', 0.02);
    },
    error() {
      playTone(180, 0.11, 'square', 0.04, -40);
      playTone(140, 0.14, 'square', 0.038, -30, 0.09);
    },
    waveStart() {
      playTone(196, 0.42, 'sawtooth', 0.036, -12);
      playTone(293.66, 0.48, 'triangle', 0.042, 0, 0.12);
    },
    waveClear() {
      [523.25, 659.25, 783.99].forEach((f, i) => playTone(f, 0.22, 'triangle', 0.048, 0, i * 0.08));
    },
    victory() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playTone(f, 0.38, 'triangle', 0.06, 0, i * 0.11));
    },
    defeat() {
      [293.66, 261.63, 220, 174.61].forEach((f, i) => playTone(f, 0.36, 'sawtooth', 0.045, -18, i * 0.13));
    }
  };
  ['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, ensureAudio, { passive: true, once: true }));
  btnSound.onclick = () => {
    soundOn = !soundOn;
    btnSound.innerHTML = iconSvg(soundOn ? 'volume' : 'mute');
    btnSound.setAttribute('aria-label', soundOn ? '关闭音效' : '开启音效');
    btnSound.setAttribute('aria-pressed', String(soundOn));
    if (soundOn) SFX.coin(1);
  };
  const btnPause = document.getElementById('btn-pause');
  const pauseOverlay = document.getElementById('pause-overlay');
  const btnResume = document.getElementById('btn-resume');

  function setPaused(paused) {
    if (!state || state.over) return;
    state.paused = !!paused;
    pauseOverlay.classList.toggle('show', state.paused);
    pauseOverlay.hidden = !state.paused;
    btnPause.innerHTML = iconSvg(state.paused ? 'play' : 'pause');
    btnPause.setAttribute('aria-label', state.paused ? '继续，快捷键 Esc' : '暂停，快捷键 Esc');
    btnPause.title = state.paused ? '继续（Esc）' : '暂停（Esc）';
    btnPause.setAttribute('aria-pressed', String(state.paused));
    if (state.paused) {
      resetJoystick();
      Object.keys(keys).forEach(code => { keys[code] = false; });
      btnResume.focus();
    }
  }
  function togglePause() {
    if (!state || state.over) return;
    setPaused(!state.paused);
  }

  document.getElementById('btn-reset').onclick = () => { setPaused(false); initGame(); };
  document.getElementById('modal-restart').onclick = () => { setPaused(false); initGame(); };
  document.getElementById('modal-continue').onclick = () => continueEndless();
  btnPause.onclick = () => togglePause();
  btnResume.onclick = () => setPaused(false);

  // ==================== MATERIALS & RENDERER ====================
  const {
    toonRamp,
    grass: texGrass,
    dirt: texDirt,
    court: texCourt,
    stone: texStone,
    roof: texRoof,
    wood: texWood,
    banner: texBanner,
    coin: texCoin
  } = createArtTextures();
  window.KingdomModels?.configure({ gradientMap: toonRamp });
  window.KingdomModels?.preload();

  // Stylized solid with readable contrast (Lambert = soft, not washed-out PBR)
  function solid(color, opts = {}) {
    return new THREE.MeshToonMaterial({ color, gradientMap: toonRamp, ...opts });
  }

  // ==================== THREE.JS SETUP ====================
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 1;
  webglWrap.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fc8d4);
  scene.fog = new THREE.Fog(0xb9cfcd, 70, 160);

  const camera = new THREE.PerspectiveCamera(36, 9 / 16, 0.4, 200);

  (function buildSky() {
    const skyGeo = new THREE.SphereGeometry(110, 40, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x6fa9c2) },
        midColor: { value: new THREE.Color(0xaacbd3) },
        botColor: { value: new THREE.Color(0xe4d9b8) },
        offset: { value: 12 },
        exponent: { value: 0.6 }
      },
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWorld = w.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor, midColor, botColor;
        uniform float offset, exponent;
        varying vec3 vWorld;
        void main() {
          float h = normalize(vWorld + vec3(0.0, offset, 0.0)).y;
          float t = max(pow(max(h, 0.0), exponent), 0.0);
          vec3 col = mix(botColor, midColor, smoothstep(0.0, 0.4, t));
          col = mix(col, topColor, smoothstep(0.3, 1.0, t));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffe8a0, fog: false })
    );
    sun.position.set(28, 38, -20);
    scene.add(sun);
    const sunGlow = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd070, transparent: true, opacity: 0.22, fog: false, depthWrite: false })
    );
    sunGlow.position.copy(sun.position);
    scene.add(sunGlow);
  })();

  (function buildClouds() {
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xe8f0f8, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      for (let j = 0; j < 4; j++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(1.8 + Math.random() * 1.4, 10, 8), cloudMat);
        p.scale.set(1.5 + Math.random() * 0.5, 0.5, 1.0 + Math.random() * 0.35);
        p.position.set((j - 1.5) * 2.0, Math.random() * 0.4, (Math.random() - 0.5) * 1.6);
        g.add(p);
      }
      g.position.set((Math.random() - 0.5) * 80, 28 + Math.random() * 8, -20 + Math.random() * 55);
      scene.add(g);
    }
  })();

  // Broad, soft light keeps the hand-painted palette saturated.
  const hemi = new THREE.HemisphereLight(0xdce9e8, 0x43533b, 0.5);
  scene.add(hemi);
  const amb = new THREE.AmbientLight(0xfff0d8, 0.08);
  scene.add(amb);
  const dirLight = new THREE.DirectionalLight(0xffe8bd, 0.55);
  dirLight.position.set(16, 30, 10);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(2048, 2048);
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 80;
  const dCam = 28;
  dirLight.shadow.camera.left = -dCam;
  dirLight.shadow.camera.right = dCam;
  dirLight.shadow.camera.top = dCam;
  dirLight.shadow.camera.bottom = -dCam;
  dirLight.shadow.bias = -0.0006;
  dirLight.shadow.normalBias = 0.035;
  dirLight.shadow.radius = 2;
  scene.add(dirLight);
  scene.add(dirLight.target);
  const fill = new THREE.DirectionalLight(0x9fc5d4, 0.16);
  fill.position.set(-16, 14, -6);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffc77e, 0.12);
  rim.position.set(4, 10, 22);
  scene.add(rim);

  const MAT = {
    grass: new THREE.MeshLambertMaterial({ map: texGrass, color: 0xffffff }),
    grassDark: solid(0x426f43),
    grassTuft: solid(0x628a50),
    dirt: new THREE.MeshLambertMaterial({ map: texDirt, color: 0xffffff }),
    court: new THREE.MeshLambertMaterial({ map: texCourt, color: 0xffffff }),
    cliff: solid(0x827b69),
    wood: solid(0x95683d, { map: texWood }),
    woodDark: solid(0x513b2a, { map: texWood }),
    stone: solid(0xc4c0ae, { map: texStone }),
    stoneTrim: solid(0xd7c9a5),
    roofBlue: solid(0x285eaa, { map: texRoof, emissive: 0x07182c, emissiveIntensity: 0.08 }),
    roofCyan: solid(0x397f9c, { map: texRoof, emissive: 0x08232c, emissiveIntensity: 0.08 }),
    roofWood: solid(0x9b5b32, { map: texRoof }),
    heroHorse: solid(0xd8d0bd),
    heroHorseShade: solid(0xaaa28f),
    heroArmor: solid(0x286a9e, { emissive: 0x071c2c, emissiveIntensity: 0.1 }),
    heroGold: solid(0xd8ad4c, { emissive: 0x513309, emissiveIntensity: 0.14 }),
    heroSkin: solid(0xd8a077),
    eye: solid(0x202a2c),
    ivory: solid(0xe8dfc5),
    leather: solid(0x654735),
    enemyDark: solid(0x4b3434),
    cyanGlow: new THREE.MeshBasicMaterial({ color: 0x69dec9, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    goldCoin: solid(0xffffff, { map: texCoin, emissive: 0x7c4f0a, emissiveIntensity: 0.28 }),
    goldCoinRim: solid(0xd49424, { emissive: 0x5c3606, emissiveIntensity: 0.22 }),
    goldOre: solid(0xf0c14d, { emissive: 0x8a5a10, emissiveIntensity: 0.55 }),
    goldRock: solid(0xb8923f, { emissive: 0x4a3208, emissiveIntensity: 0.22 }),
    goldVein: solid(0xffd76a, { emissive: 0xa56a12, emissiveIntensity: 0.42 }),
    blueKnight: solid(0x315f9f),
    blueHorse: solid(0x8ca5b1),
    redEnemy: solid(0xa94339),
    wolf: solid(0x98633f),
    thief: solid(0x765086, { emissive: 0x24142e, emissiveIntensity: 0.12 }),
    boss: solid(0x783036, { emissive: 0x260b0d, emissiveIntensity: 0.16 }),
    warlord: solid(0x7c3d8f, { emissive: 0x2a0c36, emissiveIntensity: 0.24 }),
    bossAura: new THREE.MeshBasicMaterial({ color: 0xff3b4d, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }),
    warlordAura: new THREE.MeshBasicMaterial({ color: 0xc44dff, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }),
    flashWhite: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    chillIce: solid(0x68c6d4, { emissive: 0x174853, emissiveIntensity: 0.24 }),
    smoke: new THREE.MeshBasicMaterial({ color: 0xcbd2cd, transparent: true, opacity: 0.42 }),
    fireFlash: new THREE.MeshBasicMaterial({ color: 0xff9b3d, transparent: true, opacity: 0.86, depthWrite: false }),
    fireCore: new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, opacity: 0.95, depthWrite: false }),
    iceShard: solid(0x68c6d4, { emissive: 0x174853, emissiveIntensity: 0.3 }),
    cannonBall: solid(0x303a42),
    arrow: solid(0xdec374, { emissive: 0x50400c, emissiveIntensity: 0.18 }),
    miner: solid(0xc38b37),
    collector: solid(0x3b8ea0),
    leaf: solid(0x417a47),
    leafLight: solid(0x628d4e),
    leafDark: solid(0x315e3d),
    flowerP: solid(0xbc788c),
    flowerY: solid(0xd0b45c),
    flowerW: solid(0xded9c2),
    banner: solid(0xffffff, { map: texBanner, side: THREE.DoubleSide }),
    cape: solid(0x285eaa, { side: THREE.DoubleSide }),
    portal: solid(0xb9484b, { emissive: 0x681316, emissiveIntensity: 0.55, transparent: true, opacity: 0.88 }),
    water: new THREE.MeshLambertMaterial({ color: 0x4e98a2, transparent: true, opacity: 0.72 }),
    windowGlow: new THREE.MeshBasicMaterial({ color: 0xe9c477 })
  };

  const GEO = {
    coin: new THREE.CylinderGeometry(0.3, 0.3, 0.085, 28),
    coinMats: null,
    box1: new THREE.BoxGeometry(1, 1, 1),
    sphere1: new THREE.SphereGeometry(0.5, 12, 10),
    cone1: new THREE.ConeGeometry(0.8, 1.2, 8),
    cyl1: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
    ring: new THREE.RingGeometry(0.75, 1.0, 32),
    projArrow: new THREE.BoxGeometry(0.11, 0.11, 0.55),
    projBall: new THREE.SphereGeometry(0.22, 8, 6),
    projIce: new THREE.OctahedronGeometry(0.26),
    heroArrow: new THREE.CylinderGeometry(0.035, 0.035, 0.72, 5)
  };
  GEO.coinMats = [MAT.goldCoinRim, MAT.goldCoin, MAT.goldCoin];
  const SHARED_GEOS = new Set(Object.values(GEO).filter(v => v && v.isBufferGeometry));
  // Dispose non-shared geometries when rebuilding procedural meshes (never dispose shared GEO/GLB geometries).
  function disposeTreeGeometries(root) {
    root?.traverse(node => {
      if (node.isMesh && node.geometry && !SHARED_GEOS.has(node.geometry) && !node.userData.glbOwned) node.geometry.dispose();
    });
  }

  // Uncapped coin stacking via InstancedMesh (1 draw call per stack, thousands of coins).
  // Beyond instance capacity, each rendered layer scales its thickness so total height still tracks count.
  function createCoinStackMesh({ capacity = 2048, spacing = 0.092, coinScale = 1.02, baseY = 0, grid3 = false } = {}) {
    const inst = new THREE.InstancedMesh(GEO.coin, GEO.coinMats, capacity);
    inst.castShadow = true;
    inst.receiveShadow = false;
    inst.frustumCulled = false;
    inst.count = 0;
    const dummy = new THREE.Object3D();
    let lastCount = -1, lastStretch = -1;
    function sync(visibleCount) {
      const n = Math.max(0, Math.floor(visibleCount));
      const shown = Math.min(capacity, n);
      const stretch = n > capacity ? n / capacity : 1;
      if (shown === lastCount && Math.abs(stretch - lastStretch) < 1e-5) return;
      for (let i = 0; i < shown; i++) {
        if (grid3) {
          const layer = Math.floor(i / 9);
          const cellIdx = i % 9;
          const col = (cellIdx % 3) - 1, row = Math.floor(cellIdx / 3) - 1;
          const py = baseY + (layer + 0.5) * spacing * stretch;
          dummy.position.set(col * 0.62 + (layer % 2 ? 0.04 : -0.04), py, row * 0.44);
        } else {
          dummy.position.set(0, baseY + (i + 0.5) * spacing * stretch, 0);
        }
        dummy.rotation.set(0, (i * 0.83) % (Math.PI * 2), 0);
        dummy.scale.set(coinScale, coinScale * stretch, coinScale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.count = shown;
      inst.instanceMatrix.needsUpdate = true;
      lastCount = shown; lastStretch = stretch;
    }
    sync(0);
    return { inst, sync };
  }
  GEO.ring.rotateX(-Math.PI / 2);

  let worldGroup = new THREE.Group();
  scene.add(worldGroup);
  let decorGroup = new THREE.Group();
  scene.add(decorGroup);
  let animFlags = [];
  let portalPulses = [];

  const PORTALS = {
    left: { x: -18, z: 44 },
    center: { x: 0, z: 44 },
    right: { x: 18, z: 44 }
  };

  let viewW = 450, viewH = 800;
  let state;
  let camZoom = 1;
  let camZoomSmooth = 1;
  const CAM_ZOOM_MIN = 0.62;
  const CAM_ZOOM_MAX = 1.9;

  function makeShadow(mesh, cast = true, recv = true) {
    mesh.traverse(c => {
      if (c.isMesh) { c.castShadow = cast; c.receiveShadow = recv; }
    });
    return mesh;
  }

  function addMesh(parent, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.y = ry;
    parent.add(m);
    return m;
  }

  function addArch(parent, width, height, depth, material, x, y, z) {
    const shape = new THREE.Shape();
    const radius = width / 2;
    shape.moveTo(-radius, 0);
    shape.lineTo(-radius, height - radius);
    shape.absarc(0, height - radius, radius, Math.PI, 0, true);
    shape.lineTo(radius, 0);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 1, curveSegments: 8
    });
    return addMesh(parent, geometry, material, x, y, z);
  }

  function addBattlements(parent, width, depth, y, material) {
    const block = new THREE.BoxGeometry(0.32, 0.32, 0.3);
    for (let i = -2; i <= 2; i++) {
      addMesh(parent, block, material, i * width / 4, y, depth / 2);
      addMesh(parent, block, material, i * width / 4, y, -depth / 2);
    }
    for (let i = -1; i <= 1; i++) {
      addMesh(parent, block, material, width / 2, y, i * depth / 3);
      addMesh(parent, block, material, -width / 2, y, i * depth / 3);
    }
  }

  function addShield(parent, material, x, y, z, scale = 1) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.55);
    shape.lineTo(0.42, 0.38);
    shape.lineTo(0.35, -0.2);
    shape.quadraticCurveTo(0.2, -0.5, 0, -0.62);
    shape.quadraticCurveTo(-0.2, -0.5, -0.35, -0.2);
    shape.lineTo(-0.42, 0.38);
    shape.closePath();
    const shield = addMesh(parent, new THREE.ExtrudeGeometry(shape, {
      depth: 0.07, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 1
    }), material, x, y, z, scale, scale, scale);
    addMesh(shield, new THREE.SphereGeometry(0.11, 8, 6), MAT.heroGold, 0, 0, 0.11);
    return shield;
  }

  // KayKit CC0 & local GLB roles: procedural meshes stay as fallback until the GLB arrives.
  const GLB_ROLES = {
    ally:    { key: 'knight',         height: 1.95, tint: '#9ec8ef', mounted: true },
    grunt:   { key: 'skeleton',       height: 1.45, tint: '#ffffff', emissiveBoost: 0.55 },
    wolf:    { key: 'skeletonMinion', height: 1.18, tint: '#e8b994', emissiveBoost: 0.45 },
    giant:   { key: 'barbarian',      height: 2.15, tint: '#ffb2a0' },
    boss:    { key: 'barbarian',      height: 2.65, tint: '#ff8f7a' },
    thief:   { key: 'rogue',          height: 1.5,  tint: '#d2c7ef' },
    warlord: { key: 'skeletonMage',   height: 2.25, tint: '#e6b8ff', emissiveBoost: 0.6 },
    miner:   { key: 'rogueScout',     height: 1.28, tint: '#f3c66a' },
    collector: { key: 'rogueScout',   height: 1.28, tint: '#7fdce8' }
  };

  function decorateWithGlb(target, role) {
    const cfg = GLB_ROLES[role];
    if (!cfg || !window.KingdomModels) return;
    if (cfg.mounted && window.KingdomModels.attachMountedKnight) {
      window.KingdomModels.attachMountedKnight(target, {
        height: cfg.height,
        tint: cfg.tint,
        onLoad: mesh => makeShadow(mesh, true, false)
      });
      return;
    }
    if (cfg.isStatic) {
      window.KingdomModels.attachStatic(target, cfg.key, {
        height: cfg.height,
        tint: cfg.tint,
        emissiveBoost: cfg.emissiveBoost,
        rotationY: cfg.rotationY || 0,
        onLoad: mesh => makeShadow(mesh, true, false)
      });
      return;
    }
    window.KingdomModels.attach(target, cfg.key, {
      height: cfg.height,
      tint: cfg.tint,
      emissiveBoost: cfg.emissiveBoost,
      onLoad: mesh => {
        makeShadow(mesh, true, false);
        if (target.userData.aura && target.userData.aura.parent !== target) target.add(target.userData.aura);
      }
    });
  }

  function addPropGlb(parent, key, x, z, height, rotationY = 0, tint = '#ffffff') {
    if (!window.KingdomModels?.attachStatic) return null;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    parent.add(g);
    window.KingdomModels.attachStatic(g, key, {
      height,
      tint,
      rotationY,
      onLoad: mesh => makeShadow(mesh, true, true)
    });
    return g;
  }

  // ==================== ENVIRONMENT ====================
  function createPortalAt(x, z) {
    const portal = new THREE.Group();
    addMesh(portal, new THREE.BoxGeometry(0.55, 3.6, 0.55), MAT.stone, x - 1.9, 1.8, z);
    addMesh(portal, new THREE.BoxGeometry(0.55, 3.6, 0.55), MAT.stone, x + 1.9, 1.8, z);
    addMesh(portal, new THREE.BoxGeometry(4.5, 0.55, 0.65), MAT.stone, x, 3.7, z);
    addMesh(portal, new THREE.ConeGeometry(0.42, 0.55, 6), MAT.roofBlue, x - 1.9, 4.05, z);
    addMesh(portal, new THREE.ConeGeometry(0.42, 0.55, 6), MAT.roofBlue, x + 1.9, 4.05, z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.16, 10, 28), MAT.portal);
    ring.position.set(x, 1.85, z);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(1.25, 24), new THREE.MeshBasicMaterial({
      color: 0xff6a7a, transparent: true, opacity: 0.4, side: THREE.DoubleSide
    }));
    glow.position.set(x, 1.85, z - 0.12);
    portal.add(ring, glow);
    makeShadow(portal);
    worldGroup.add(portal);
    return { ring, glow, t: Math.random() * 4 };
  }

  function buildStaticEnvironment() {
    animFlags = [];
    portalPulses = [];

    // Lush ground — sized past MAP_BOUNDS so the camera never flashes void at the rim.
    const gMesh = new THREE.Mesh(new THREE.PlaneGeometry(240, 260), MAT.grass);
    gMesh.rotation.x = -Math.PI / 2;
    gMesh.receiveShadow = true;
    worldGroup.add(gMesh);

    // Warm limestone courtyard with a proper cut-stone border.
    const court = new THREE.Mesh(new THREE.PlaneGeometry(18.4, 18.4), MAT.court);
    court.rotation.x = -Math.PI / 2;
    court.position.set(0, 0.028, -5);
    court.receiveShadow = true;
    worldGroup.add(court);
    [-9.25, 9.25].forEach(offset => {
      addMesh(worldGroup, new THREE.BoxGeometry(18.8, 0.1, 0.2), MAT.stoneTrim, 0, 0.055, -5 + offset);
      addMesh(worldGroup, new THREE.BoxGeometry(0.2, 0.1, 18.8), MAT.stoneTrim, offset, 0.055, -5);
    });

    // Warm cliff backdrop
    const cliffBase = new THREE.Mesh(new THREE.BoxGeometry(110, 5.6, 7.5), MAT.cliff);
    cliffBase.position.set(0, 2.7, -28);
    makeShadow(cliffBase);
    worldGroup.add(cliffBase);
    for (let rx = -42; rx <= 42; rx += 3.4) {
      const h = 1.8 + Math.abs(Math.sin(rx * 0.45)) * 2.4;
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5 + (Math.abs(rx) % 1.0) * 0.35, 0), MAT.cliff);
      boulder.position.set(rx, h * 0.42, -24.2 + (rx % 2) * 0.35);
      boulder.scale.set(1.05, h / 2.1, 1.0);
      boulder.rotation.set(0.2, rx, 0.1);
      makeShadow(boulder);
      worldGroup.add(boulder);
    }
    for (let rx = -36; rx <= 36; rx += 4.5) {
      addTree(rx + (rx % 2), -22.2, 0.9 + Math.abs(Math.sin(rx)) * 0.25, decorGroup, rx % 3 === 0);
    }

    // Three approach roads toward the keep
    [[0, 14], [-18, 22], [18, 22]].forEach(([ox, oz]) => {
      const mainRoad = new THREE.Mesh(new THREE.PlaneGeometry(2.4, ox === 0 ? 62 : 46), MAT.dirt);
      mainRoad.rotation.x = -Math.PI / 2;
      mainRoad.position.set(ox, 0.035, oz);
      mainRoad.receiveShadow = true;
      worldGroup.add(mainRoad);
    });
    createYBranchRoad(-18, 22, 0, 8);
    createYBranchRoad(18, 22, 0, 8);

    const stream = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 36), MAT.water);
    stream.rotation.x = -Math.PI / 2;
    stream.position.set(-34.5, 0.045, 10);
    worldGroup.add(stream);

    const treeSpots = [
      [-32, -10], [-35, 2], [-31, 14], [-34, 26], [-30, 38],
      [32, -11], [35, 1], [31, 15], [34, 27], [30, 39],
      [-20, -23], [20, -23], [-10, -24], [10, -24],
      [-38, 18], [38, 18], [-24, 46], [24, 46]
    ];
    treeSpots.forEach(([tx, tz], i) => addTree(tx, tz, 0.95 + (i % 4) * 0.1, decorGroup, i % 2 === 0));

    [[-24, 30], [23, 28], [-15, 40], [16, 39], [-6, -24], [7, -24], [-28, 10], [28, 10]].forEach(([rx, rz], i) => {
      const g = new THREE.Group();
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 + Math.random() * 0.35, 0), MAT.cliff);
      rock.position.y = 0.32;
      rock.rotation.set(Math.random(), Math.random(), 0);
      makeShadow(rock);
      g.add(rock);
      g.position.set(rx, 0, rz);
      decorGroup.add(g);
      window.KingdomModels?.attachStatic(g, i % 2 === 0 ? 'rockA' : 'rockB', {
        height: 0.75 + (i % 3) * 0.22,
        rotationY: i * 1.1,
        onLoad: mesh => makeShadow(mesh, true, true)
      });
    });

    // KayKit Medieval camp & courtyard props outside main lanes for atmosphere.
    addPropGlb(decorGroup, 'propTarget', -6.8, -2.2, 1.45, 0.35);
    addPropGlb(decorGroup, 'propTarget', 6.8, -2.2, 1.45, -0.35);
    addPropGlb(decorGroup, 'propWeaponrack', -6.6, -7.4, 1.25, 0.2);
    addPropGlb(decorGroup, 'propTent', -23.5, -16.0, 2.2, 0.45);
    addPropGlb(decorGroup, 'propWheelbarrow', -20.0, -18.5, 1.05, 0.3);
    addPropGlb(decorGroup, 'propCrate', 6.0, -11.2, 0.9, -0.3);
    addPropGlb(decorGroup, 'propBarrel', 7.1, -10.8, 0.85, 0.4);
    addPropGlb(decorGroup, 'propLumber', -6.4, -11.8, 0.78, 0.5);
    addPropGlb(decorGroup, 'propSack', 11.6, -13.8, 0.65, 0.2);
    addPropGlb(decorGroup, 'propTent', 21.0, -16.8, 2.2, -0.4);

    for (let i = 0; i < 52; i++) {
      const bx = (Math.random() - 0.5) * 74;
      const bz = -18 + Math.random() * 66;
      if (Math.abs(bx) < 10 && bz > -13 && bz < 36) continue;
      const g = new THREE.Group();
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.42 + Math.random() * 0.28, 10, 8), i % 2 ? MAT.leaf : MAT.leafLight);
      bush.position.y = 0.32;
      bush.scale.set(1.35, 0.8, 1.15);
      makeShadow(bush, true, false);
      g.add(bush);
      if (i % 2 === 0) {
        const fm = [MAT.flowerP, MAT.flowerY, MAT.flowerW][i % 3];
        for (let f = 0; f < 3; f++) {
          const fl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), fm);
          fl.position.set((f - 1) * 0.2, 0.55 + Math.random() * 0.1, (Math.random() - 0.5) * 0.25);
          g.add(fl);
        }
      }
      g.position.set(bx, 0, bz);
      decorGroup.add(g);
    }

    for (let i = 0; i < 150; i++) {
      const gx = (Math.random() - 0.5) * 70;
      const gz = -20 + Math.random() * 66;
      if (Math.abs(gx) < 1.4 && gz > -8 && gz < 44) continue;
      if (Math.hypot(gx, gz + 5) < 6.5) continue;
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.12 + Math.random() * 0.08, 0.35 + Math.random() * 0.25, 5), MAT.grassTuft);
      tuft.position.set(gx, 0.15, gz);
      tuft.rotation.z = (Math.random() - 0.5) * 0.3;
      decorGroup.add(tuft);
    }

    // Triple invasion portals: center push + left/right flanks
    portalPulses = [
      createPortalAt(PORTALS.left.x, PORTALS.left.z),
      createPortalAt(PORTALS.center.x, PORTALS.center.z),
      createPortalAt(PORTALS.right.x, PORTALS.right.z)
    ];
  }

  function addTree(x, z, scale, parent, roundCanopy = false) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.24 * scale, 1.35 * scale, 8), MAT.woodDark);
    trunk.position.y = 0.65 * scale;
    g.add(trunk);
    if (roundCanopy) {
      // Faceted crowns catch the light like hand-carved wooden miniatures.
      const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05 * scale, 1), MAT.leaf);
      c1.position.y = 1.85 * scale;
      const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75 * scale, 0), MAT.leafLight);
      c2.position.set(0.35 * scale, 2.35 * scale, 0.15 * scale);
      const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65 * scale, 0), MAT.leafDark);
      c3.position.set(-0.4 * scale, 2.15 * scale, -0.2 * scale);
      g.add(c1, c2, c3);
    } else {
      [[1.15, 1.55, 1.2], [0.88, 1.25, 2.2], [0.55, 0.95, 3.0]].forEach(([r, h, y], i) => {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(r * scale, h * scale, 8), i === 1 ? MAT.leafLight : MAT.leaf);
        leaf.position.y = y * scale;
        g.add(leaf);
      });
    }
    // Soft ground shadow disc
    const shade = new THREE.Mesh(
      new THREE.CircleGeometry(0.9 * scale, 12),
      new THREE.MeshBasicMaterial({ color: 0x0a2010, transparent: true, opacity: 0.28, depthWrite: false })
    );
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = 0.02;
    g.add(shade);

    g.position.set(x, 0, z);
    g.rotation.y = (x + z) * 0.3;
    makeShadow(g);
    parent.add(g);
    const treeKey = roundCanopy ? 'treeA' : 'treeB';
    window.KingdomModels?.attachStatic(g, treeKey, {
      height: (roundCanopy ? 4.2 : 5.0) * scale,
      onLoad: mesh => makeShadow(mesh, true, false)
    });
    return g;
  }

  function createYBranchRoad(fromX, fromZ, toX, toZ) {
    const dx = toX - fromX, dz = toZ - fromZ;
    const len = Math.hypot(dx, dz);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(2.1, len), MAT.dirt);
    road.rotation.x = -Math.PI / 2;
    road.rotation.z = -Math.atan2(dx, dz);
    road.position.set((fromX + toX) / 2, 0.028, (fromZ + toZ) / 2);
    road.receiveShadow = true;
    worldGroup.add(road);
  }

  function buildFenceSegment(x1, z1, x2, z2, gapCenter = true, level = 1) {
    const g = new THREE.Group();
    level = Math.max(1, Math.min(5, level || 1));
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz);
    const ux = dx / len, uz = dz / len;

    function addRail(a1, b1, a2, b2, h = 0.68, thick = 1) {
      const l = Math.hypot(a2 - a1, b2 - b1);
      if (l < 0.05) return;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.17 * thick, 0.15 * thick, l), level >= 3 ? MAT.stone : MAT.wood);
      rail.position.set((a1 + a2) / 2, h, (b1 + b2) / 2);
      rail.rotation.y = ang;
      g.add(rail);
      if (level >= 3) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.2 * thick, 0.04, l), MAT.heroGold);
        trim.position.set((a1 + a2) / 2, h + 0.08, (b1 + b2) / 2);
        trim.rotation.y = ang;
        g.add(trim);
      }
    }

    const railHeights = level >= 2 ? [0.32, 0.66, 0.98] : [0.34, 0.68];
    const addSpan = (a1, b1, a2, b2) => {
      railHeights.forEach(h => addRail(a1, b1, a2, b2, h));
      // Stone plinth base from Lv3 up
      if (level >= 3) {
        const l = Math.hypot(a2 - a1, b2 - b1);
        if (l < 0.2) return;
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.38, l), MAT.stoneTrim);
        plinth.position.set((a1 + a2) / 2, 0.19, (b1 + b2) / 2);
        plinth.rotation.y = ang;
        g.add(plinth);
      }
    };

    let leftEndX = x1, leftEndZ = z1, rightStartX = x2, rightStartZ = z2;
    if (gapCenter) {
      const gap = FENCE_GAP;
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      leftEndX = mx - ux * gap; leftEndZ = mz - uz * gap;
      rightStartX = mx + ux * gap; rightStartZ = mz + uz * gap;
      addSpan(x1, z1, leftEndX, leftEndZ);
      addSpan(rightStartX, rightStartZ, x2, z2);
    } else {
      addSpan(x1, z1, x2, z2);
    }

    const posts = 6;
    for (let i = 0; i <= posts; i++) {
      const u = i / posts;
      if (gapCenter && u > 0.33 && u < 0.67) continue;
      const px = x1 + dx * u, pz = z1 + dz * u;
      if (level >= 4) {
        addMesh(g, new THREE.BoxGeometry(0.28, 1.18, 0.28), MAT.stone, px, 0.59, pz);
        addMesh(g, new THREE.ConeGeometry(0.2, 0.25, 4), MAT.heroGold, px, 1.28, pz, 1, 1, 1, Math.PI / 4);
      } else {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 1.05 + (level - 1) * 0.06, 6), level >= 3 ? MAT.stoneTrim : MAT.woodDark);
        post.position.set(px, 0.53, pz);
        g.add(post);
      }
    }

    if (gapCenter) {
      // Gatehouse height & grandeur grow with fence level; doors CLOSED by default (leaves meet in center).
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      const gap = FENCE_GAP - 0.06;
      const postH = 2.05 + (level - 1) * 0.2;
      const doorH = 1.4 + (level - 1) * 0.14;
      const px = -uz, pz = ux; // perpendicular direction

      [-1, 1].forEach(s => {
        const gx = mx + ux * gap * s, gz = mz + uz * gap * s;
        // Gate pillar: wooden at Lv1-2, stone block at Lv3+, grand stone tower with blue roof at Lv4-5
        if (level >= 5) {
          addMesh(g, new THREE.BoxGeometry(0.85, postH + 0.9, 0.85), MAT.stone, gx, (postH + 0.9) / 2, gz);
          addMesh(g, new THREE.BoxGeometry(0.95, 0.16, 0.95), MAT.heroGold, gx, postH + 0.92, gz);
          addMesh(g, new THREE.ConeGeometry(0.72, 0.95, 4), MAT.roofBlue, gx, postH + 1.46, gz, 1, 1, 1, Math.PI / 4);
          addMesh(g, new THREE.ConeGeometry(0.12, 0.4, 4), MAT.heroGold, gx, postH + 2.05, gz);
        } else if (level >= 4) {
          addMesh(g, new THREE.BoxGeometry(0.72, postH + 0.45, 0.72), MAT.stone, gx, (postH + 0.45) / 2, gz);
          addMesh(g, new THREE.ConeGeometry(0.58, 0.7, 4), MAT.roofBlue, gx, postH + 0.8, gz, 1, 1, 1, Math.PI / 4);
        } else if (level >= 3) {
          addMesh(g, new THREE.BoxGeometry(0.52, postH + 0.15, 0.52), MAT.stone, gx, (postH + 0.15) / 2, gz);
          addMesh(g, new THREE.BoxGeometry(0.6, 0.12, 0.6), MAT.heroGold, gx, postH + 0.25, gz);
        } else {
          addMesh(g, new THREE.BoxGeometry(0.34, postH, 0.34), MAT.woodDark, gx, postH / 2, gz);
          addMesh(g, new THREE.BoxGeometry(0.42, 0.1, 0.42), MAT.heroGold, gx, postH + 0.04, gz);
        }

        // CLOSED door leaf: each half spans from hinge (gx) to center (mx), meeting flush at the middle.
        const halfW = gap - 0.04;
        const leafCx = (gx + mx) / 2, leafCz = (gz + mz) / 2;
        const doorMat = level >= 3 ? MAT.woodDark : MAT.wood;
        const door = new THREE.Mesh(new THREE.BoxGeometry(halfW, doorH, 0.12), doorMat);
        door.rotation.y = Math.atan2(ux, uz) - Math.PI / 2; // align local X along fence direction (ux, uz)
        door.position.set(leafCx, doorH / 2 + 0.02, leafCz);
        g.add(door);
        // Iron/iron-gold horizontal strap bars & center handle ring
        [0.32, 0.68].forEach(t => {
          const strap = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.92, 0.09, 0.15), level >= 3 ? MAT.heroGold : MAT.cannonBall);
          strap.rotation.y = door.rotation.y;
          strap.position.set(leafCx, doorH * t, leafCz);
          g.add(strap);
        });
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 6, 12), MAT.heroGold);
        handle.position.set(mx - ux * 0.18 * s + px * 0.08, doorH * 0.5, mz - uz * 0.18 * s + pz * 0.08);
        handle.rotation.y = door.rotation.y;
        g.add(handle);
      });

      // Lintel crossbeam + decorative roof eave
      const beamY = Math.max(postH - 0.1, doorH + 0.18);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(gap * 2 + 0.6, 0.26, 0.34), level >= 3 ? MAT.stoneTrim : MAT.woodDark);
      beam.rotation.y = Math.atan2(ux, uz) - Math.PI / 2;
      beam.position.set(mx, beamY, mz);
      const beamTrim = new THREE.Mesh(new THREE.BoxGeometry(gap * 2 + 0.7, 0.08, 0.4), MAT.heroGold);
      beamTrim.rotation.y = beam.rotation.y;
      beamTrim.position.set(mx, beamY + 0.16, mz);
      g.add(beam, beamTrim);
      if (level >= 3) {
        // Gatehouse roof canopy above lintel
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(gap * 2 + 1.1, 0.18, 1.15), MAT.roofBlue);
        canopy.rotation.y = beam.rotation.y;
        canopy.position.set(mx, beamY + 0.3, mz);
        g.add(canopy);
      }
    }
    makeShadow(g);
    worldGroup.add(g);
    return g;
  }

  // ==================== CHARACTER / BUILDING MESHES ====================
  function createArcherMesh() {
    const root = new THREE.Group();
    const halo = new THREE.Mesh(new THREE.RingGeometry(1.04, 1.19, 48), MAT.cyanGlow);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.055;
    root.add(halo);
    const haloInner = new THREE.Mesh(new THREE.CircleGeometry(1.0, 40), new THREE.MeshBasicMaterial({ color: 0x69dec9, transparent: true, opacity: 0.075, depthWrite: false }));
    haloInner.rotation.x = -Math.PI / 2; haloInner.position.y = 0.045; root.add(haloInner);
    const buffRing = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.43, 48), new THREE.MeshBasicMaterial({ color: 0xedcb78, side: THREE.DoubleSide, transparent: true, opacity: 0.82 }));
    buffRing.rotation.x = -Math.PI / 2; buffRing.position.y = 0.065; buffRing.visible = false; root.add(buffRing);

    const bodyGrp = new THREE.Group();
    // Royal scout silhouette: boots, fitted tunic, split cape and gold-trimmed hood.
    [-0.18, 0.18].forEach(x => {
      addMesh(bodyGrp, new THREE.CylinderGeometry(0.085, 0.1, 0.56, 8), MAT.leather, x, 0.34, 0);
      addMesh(bodyGrp, new THREE.BoxGeometry(0.19, 0.12, 0.3), MAT.heroArmor, x, 0.08, 0.08);
      addMesh(bodyGrp, new THREE.CylinderGeometry(0.07, 0.08, 0.46, 8), MAT.heroArmor, x * 1.8, 1.18, 0.02);
      addMesh(bodyGrp, new THREE.SphereGeometry(0.12, 9, 7), MAT.heroGold, x * 1.55, 1.48, 0.02);
    });
    addMesh(bodyGrp, new THREE.CylinderGeometry(0.25, 0.29, 0.68, 10), MAT.heroArmor, 0, 0.91, 0);
    addMesh(bodyGrp, new THREE.BoxGeometry(0.38, 0.12, 0.08), MAT.heroGold, 0, 0.84, 0.27);
    addMesh(bodyGrp, new THREE.BoxGeometry(0.14, 0.22, 0.06), MAT.heroGold, 0, 1.07, 0.29);
    addMesh(bodyGrp, new THREE.SphereGeometry(0.19, 12, 9), MAT.heroSkin, 0, 1.45, 0.02);
    // Hood frames the face without hiding the readable archer profile.
    addMesh(bodyGrp, new THREE.SphereGeometry(0.235, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.62), MAT.cape, 0, 1.51, -0.015);
    addMesh(bodyGrp, new THREE.BoxGeometry(0.31, 0.055, 0.06), MAT.enemyDark, 0, 1.43, 0.2);
    addMesh(bodyGrp, new THREE.ConeGeometry(0.11, 0.42, 7), MAT.heroGold, 0, 1.79, -0.02);
    const cape = addMesh(bodyGrp, new THREE.PlaneGeometry(0.62, 0.9), MAT.cape, 0, 0.96, -0.28);
    cape.rotation.x = 0.18;
    addMesh(bodyGrp, new THREE.BoxGeometry(0.15, 0.28, 0.1), MAT.leather, -0.24, 1.01, -0.08); // quiver
    for (let i = 0; i < 3; i++) {
      const shaft = addMesh(bodyGrp, new THREE.CylinderGeometry(0.018, 0.018, 0.53, 5), MAT.ivory, -0.3 + i * 0.06, 1.23, -0.08);
      shaft.rotation.z = -0.16;
      addMesh(bodyGrp, new THREE.ConeGeometry(0.04, 0.12, 5), MAT.heroGold, -0.3 + i * 0.06, 1.51, -0.08);
    }
    // Tall recurved bow and taut string remain legible at the camera's game scale.
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.42, 0.42, 0.27), new THREE.Vector3(0.63, 0.67, 0.27),
      new THREE.Vector3(0.68, 1.12, 0.27), new THREE.Vector3(0.52, 1.62, 0.27),
      new THREE.Vector3(0.39, 1.82, 0.27)
    ]);
    const bow = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 18, 0.045, 6, false), MAT.heroGold);
    bodyGrp.add(bow);
    const stringGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.42, 0.42, 0.3), new THREE.Vector3(0.49, 1.12, 0.3), new THREE.Vector3(0.39, 1.82, 0.3)]);
    bodyGrp.add(new THREE.Line(stringGeo, new THREE.LineBasicMaterial({ color: 0xffedc2 })));
    addMesh(bodyGrp, new THREE.CylinderGeometry(0.025, 0.025, 0.76, 5), MAT.ivory, 0.45, 1.14, 0.31, 1, 1, 1, -Math.PI / 2);
    addMesh(bodyGrp, new THREE.ConeGeometry(0.055, 0.16, 5), MAT.heroGold, 0.84, 1.14, 0.31, 1, 1, 1, -Math.PI / 2);
    makeShadow(bodyGrp); root.add(bodyGrp);
    window.KingdomModels?.attachMountedArcher(bodyGrp, {
      height: 2.35,
      onLoad: mesh => makeShadow(mesh, true, false)
    });

    const stackGrp = new THREE.Group();
    stackGrp.position.set(0.64, 1.08, -0.38);
    stackGrp.rotation.z = -0.08;
    const stack = createCoinStackMesh({ capacity: 2048, spacing: 0.098, coinScale: 1.04, baseY: 0 });
    stackGrp.add(stack.inst);
    root.add(stackGrp);
    const volleyRing = new THREE.Mesh(new THREE.RingGeometry(3.0, 4.9, 48, 1, -0.72, 1.44), MAT.cyanGlow);
    volleyRing.rotation.x = -Math.PI / 2; volleyRing.position.y = 0.28; volleyRing.visible = false; root.add(volleyRing);
    const volleyArrow = addMesh(root, new THREE.CylinderGeometry(0.025, 0.025, 0.76, 5), MAT.ivory, 0, 1.35, 0.62, 1, 1, 1, -Math.PI / 2);
    volleyArrow.visible = false;
    worldGroup.add(root);
    return { root, bodyGrp, buffRing, stackGrp, stack, cleaveRing: volleyRing, volleyArrow, halo, shotCd: 0, shotFlash: 0 };
  }

  function createKeepMesh(x, z) {
    const g = new THREE.Group();
    addMesh(g, new THREE.BoxGeometry(3.55, 0.24, 3.35), MAT.stoneTrim, 0, 0.12, 0);
    addMesh(g, new THREE.BoxGeometry(3.15, 2.55, 2.95), MAT.stone, 0, 1.4, 0);
    addMesh(g, new THREE.BoxGeometry(3.28, 0.14, 3.08), MAT.heroGold, 0, 1.05, 0);
    addMesh(g, new THREE.BoxGeometry(3.42, 0.24, 3.22), MAT.stoneTrim, 0, 2.7, 0);
    addBattlements(g, 3.05, 2.84, 2.98, MAT.stoneTrim);

    // Four turrets have stone bands, narrow arched windows and layered blue roofs.
    [[-1.43, -1.32], [1.43, -1.32], [-1.43, 1.32], [1.43, 1.32]].forEach(([lx, lz]) => {
      addMesh(g, new THREE.CylinderGeometry(0.46, 0.57, 3.15, 12), MAT.stone, lx, 1.58, lz);
      addMesh(g, new THREE.CylinderGeometry(0.54, 0.54, 0.12, 12), MAT.stoneTrim, lx, 1.05, lz);
      addMesh(g, new THREE.CylinderGeometry(0.61, 0.61, 0.2, 12), MAT.stoneTrim, lx, 3.18, lz);
      addMesh(g, new THREE.CylinderGeometry(0.64, 0.64, 0.09, 12), MAT.heroGold, lx, 3.32, lz);
      addMesh(g, new THREE.ConeGeometry(0.66, 0.94, 12), MAT.roofBlue, lx, 3.82, lz);
      addMesh(g, new THREE.CylinderGeometry(0.035, 0.035, 0.27, 6), MAT.heroGold, lx, 4.37, lz);
      addMesh(g, new THREE.SphereGeometry(0.085, 8, 6), MAT.heroGold, lx, 4.52, lz);
      if (lz > 0) {
        addArch(g, 0.25, 0.5, 0.04, MAT.enemyDark, lx, 1.83, lz + 0.47);
        addMesh(g, new THREE.BoxGeometry(0.035, 0.34, 0.055), MAT.heroGold, lx, 2.0, lz + 0.53);
      }
    });

    addMesh(g, new THREE.BoxGeometry(2.5, 0.12, 2.5), MAT.heroGold, 0, 2.91, 0, 1, 1, 1, Math.PI / 4);
    addMesh(g, new THREE.ConeGeometry(1.68, 1.52, 4), MAT.roofCyan, 0, 3.68, 0, 1, 1, 1, Math.PI / 4);
    addMesh(g, new THREE.CylinderGeometry(0.045, 0.045, 0.38, 7), MAT.heroGold, 0, 4.58, 0);
    addMesh(g, new THREE.OctahedronGeometry(0.16), MAT.heroGold, 0, 4.8, 0);

    // Recessed arched windows with mullions, framed by pale cut stone.
    [-0.78, 0.78].forEach(wx => {
      addArch(g, 0.48, 0.76, 0.06, MAT.stoneTrim, wx, 1.48, 1.47);
      addArch(g, 0.31, 0.59, 0.05, MAT.windowGlow, wx, 1.54, 1.56);
      addMesh(g, new THREE.BoxGeometry(0.035, 0.43, 0.05), MAT.woodDark, wx, 1.75, 1.64);
    });

    // Arched oak gate, individual planks, iron studs and broad entry steps.
    addArch(g, 1.32, 1.69, 0.1, MAT.stoneTrim, 0, 0.13, 1.48);
    addArch(g, 1.05, 1.46, 0.09, MAT.woodDark, 0, 0.15, 1.61);
    for (let i = -2; i <= 2; i++) {
      addMesh(g, new THREE.BoxGeometry(0.025, 1.12, 0.035), MAT.heroGold, i * 0.18, 0.76, 1.73);
    }
    addMesh(g, new THREE.BoxGeometry(0.96, 0.08, 0.06), MAT.heroGold, 0, 0.77, 1.76);
    [-0.13, 0.13].forEach(hx => addMesh(g, new THREE.SphereGeometry(0.045, 7, 5), MAT.heroGold, hx, 0.83, 1.82));
    addMesh(g, new THREE.BoxGeometry(1.95, 0.2, 0.78), MAT.stoneTrim, 0, 0.1, 1.95);
    addMesh(g, new THREE.BoxGeometry(1.58, 0.18, 0.58), MAT.stone, 0, 0.27, 2.13);

    // Heraldic flags use the same crown mark as the interface.
    [-1.05, 1.05].forEach(ox => {
      addMesh(g, new THREE.CylinderGeometry(0.035, 0.045, 2.2, 7), MAT.woodDark, ox, 3.68, 0.98);
      addMesh(g, new THREE.SphereGeometry(0.07, 7, 5), MAT.heroGold, ox, 4.82, 0.98);
      const flag = addMesh(g, new THREE.PlaneGeometry(0.68, 0.82, 4, 1), MAT.banner, ox + 0.34, 4.25, 0.98);
      flag.geometry.translate(0.34, 0, 0);
      animFlags.push(flag);
    });

    const shade = new THREE.Mesh(
      new THREE.CircleGeometry(2.5, 32),
      new THREE.MeshBasicMaterial({ color: 0x15251d, transparent: true, opacity: 0.22, depthWrite: false })
    );
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = 0.035;
    g.add(shade);

    g.position.set(x, 0, z);
    makeShadow(g);
    worldGroup.add(g);
    window.KingdomModels?.attachStatic(g, 'castle', {
      height: 5.8,
      onLoad: mesh => {
        makeShadow(mesh, true, true);
        mesh.add(shade);
      }
    });
    return g;
  }

  function createMineMesh(m) {
    const g = new THREE.Group();
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 0), MAT.goldRock);
    rock.position.y = 0.9; rock.scale.set(1.35, 0.95, 1.15);
    g.add(rock);
    // Embedded gold veins so the mine reads as a gold deposit even before GLB loads.
    for (let i = 0; i < 4; i++) {
      const vein = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38 + (i % 2) * 0.12, 0), MAT.goldVein);
      vein.position.set((i - 1.5) * 0.55, 0.85 + (i % 2) * 0.35, 0.55 - (i % 3) * 0.2);
      vein.rotation.set(i * 0.4, i * 0.7, 0.2);
      g.add(vein);
    }
    addArch(g, 1.28, 1.38, 0.16, MAT.woodDark, 0, 0.08, 1.08);
    addArch(g, 0.94, 1.12, 0.06, MAT.enemyDark, 0, 0.1, 1.27);
    addMesh(g, new THREE.BoxGeometry(2.0, 0.16, 0.18), MAT.heroGold, 0, 1.46, 1.18);
    for (let i = 0; i < 5; i++) {
      const ore = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), MAT.goldOre);
      ore.position.set((i - 2) * 0.42, 1.15 + (i % 2) * 0.28, 0.9);
      g.add(ore);
    }
    addMesh(g, new THREE.BoxGeometry(1.9, 0.2, 0.2), MAT.wood, 0, 1.4, 1.2);
    addMesh(g, new THREE.CylinderGeometry(0.1, 0.1, 1.35, 6), MAT.woodDark, -0.8, 0.7, 1.2);
    addMesh(g, new THREE.CylinderGeometry(0.1, 0.1, 1.35, 6), MAT.woodDark, 0.8, 0.7, 1.2);
    // Soft glow under ores
    const oreGlow = new THREE.Mesh(
      new THREE.CircleGeometry(0.9, 16),
      new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.32, depthWrite: false })
    );
    oreGlow.rotation.x = -Math.PI / 2;
    oreGlow.position.set(0, 0.06, 1.0);
    g.add(oreGlow);
    g.position.set(m.x, 0, m.z);
    makeShadow(g);
    worldGroup.add(g);
    window.KingdomModels?.attachStatic(g, 'mine', {
      height: 2.35,
      tint: '#ffd36a',
      emissiveBoost: 0.55,
      onLoad: mesh => {
        makeShadow(mesh, true, true);
        // KayKit mine ships blue — force a gold-ore look after material conversion.
        mesh.traverse(c => {
          if (!c.isMesh || !c.material) return;
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          mats.forEach(mat => {
            if (mat.color) mat.color.set('#e8b84a');
            if ('emissive' in mat) {
              mat.emissive.set('#8a5a12');
              mat.emissiveIntensity = 0.42;
            }
            if ('map' in mat) mat.map = null;
          });
        });
        // Extra ore crystals on the loaded building so it reads as a gold mine.
        for (let i = 0; i < 6; i++) {
          const nugget = new THREE.Mesh(new THREE.OctahedronGeometry(0.18 + (i % 3) * 0.05), MAT.goldOre);
          nugget.position.set((i % 3 - 1) * 0.55, 0.55 + (i % 2) * 0.45, 0.7 + Math.floor(i / 3) * 0.35);
          nugget.rotation.set(i * 0.5, i * 0.8, 0.2);
          mesh.add(nugget);
        }
        mesh.add(oreGlow);
      }
    });

    const tg = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.18, 1.4), MAT.wood);
    top.position.y = 0.72;
    tg.add(top);
    [[-0.9, -0.48], [0.9, -0.48], [-0.9, 0.48], [0.9, 0.48]].forEach(([lx, lz]) => {
      addMesh(tg, new THREE.CylinderGeometry(0.09, 0.11, 0.72, 7), MAT.woodDark, lx, 0.36, lz);
    });
    const tableStack = createCoinStackMesh({ capacity: 3600, spacing: 0.095, coinScale: 1.08, baseY: 0.85, grid3: true });
    tg.add(tableStack.inst);
    tg.position.set(m.tableX, 0, m.tableZ);
    makeShadow(tg);
    worldGroup.add(tg);
    return { rockGrp: g, tableGrp: tg, tableStack };
  }

  function createBarracksMesh(b) {
    const g = new THREE.Group();
    addMesh(g, new THREE.BoxGeometry(2.65, 0.25, 2.25), MAT.stoneTrim, 0, 0.13, 0);
    addMesh(g, new THREE.BoxGeometry(2.5, 1.5, 2.1), MAT.wood, 0, 0.88, 0);
    [-1.16, 1.16].forEach(x => {
      [-0.96, 0.96].forEach(z => addMesh(g, new THREE.BoxGeometry(0.16, 1.58, 0.16), MAT.woodDark, x, 0.91, z));
    });
    addMesh(g, new THREE.BoxGeometry(2.58, 0.14, 2.18), MAT.woodDark, 0, 1.05, 0);
    addMesh(g, new THREE.BoxGeometry(2.76, 0.18, 2.36), MAT.heroGold, 0, 1.67, 0);
    addMesh(g, new THREE.ConeGeometry(1.95, 1.28, 4), MAT.roofWood, 0, 2.38, 0, 1, 1, 1, Math.PI / 4);
    addMesh(g, new THREE.CylinderGeometry(0.035, 0.035, 0.32, 6), MAT.heroGold, 0, 3.15, 0);
    addMesh(g, new THREE.SphereGeometry(0.1, 8, 6), MAT.heroGold, 0, 3.33, 0);
    addArch(g, 0.92, 1.35, 0.09, MAT.woodDark, 0, 0.24, 1.05);
    for (let i = -1; i <= 1; i++) addMesh(g, new THREE.BoxGeometry(0.035, 0.9, 0.04), MAT.heroGold, i * 0.23, 0.75, 1.17);
    [-0.83, 0.83].forEach(x => {
      addMesh(g, new THREE.BoxGeometry(0.38, 0.48, 0.08), MAT.stoneTrim, x, 1.03, 1.08);
      addMesh(g, new THREE.BoxGeometry(0.25, 0.35, 0.06), MAT.windowGlow, x, 1.03, 1.15);
    });
    addMesh(g, new THREE.BoxGeometry(0.7, 0.68, 0.1), MAT.cape, 0, 1.65, 1.24);
    const badge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.56),
      new THREE.MeshBasicMaterial({ map: makeIconBadgeTexture('horse', 'NONE'), transparent: true })
    );
    badge.position.set(0, 1.66, 1.31);
    g.add(badge);
    g.position.set(b.x, 0, b.z);
    makeShadow(g);
    worldGroup.add(g);
    window.KingdomModels?.attachStatic(g, 'barracks', {
      height: 3.1,
      onLoad: mesh => makeShadow(mesh, true, true)
    });
    return g;
  }

  function towerBoosts(t) {
    if (!t.boosts) t.boosts = { arrow: 1, cannon: 0, ice: 0 };
    return t.boosts;
  }

  function towerUpgradeCost(tower, boostKey) {
    const lv = Math.min(5, (tower.level || 1) + 1);
    const base = { 2: 50, 3: 80, 4: 120, 5: 165 }[lv] || 60;
    const offset = boostKey === 'cannon' ? 10 : boostKey === 'arrow' ? -5 : 0;
    return base + offset;
  }

  function createTowerMesh(t) {
    if (t.mesh) { worldGroup.remove(t.mesh); disposeTreeGeometries(t.mesh); }
    const level = Math.max(1, Math.min(5, t.level || 1));
    const b = towerBoosts(t);
    const type = t.type || 'arrow';
    const g = new THREE.Group();

    // Stone foundation and timber columns supporting an open deck (weapons stay visible underneath roof).
    addMesh(g, new THREE.CylinderGeometry(1.1, 1.25, 0.3, 12), MAT.stoneTrim, 0, 0.15, 0);
    // Gold bands on the foundation increase with level
    for (let i = 1; i < level; i++) {
      addMesh(g, new THREE.CylinderGeometry(1.2 - i * 0.015, 1.22 - i * 0.015, 0.05, 12), MAT.heroGold, 0, 0.24 + i * 0.04, 0);
    }
    [[-0.68, -0.68], [0.68, -0.68], [-0.68, 0.68], [0.68, 0.68]].forEach(([lx, lz]) => {
      addMesh(g, new THREE.BoxGeometry(0.28, 1.45, 0.28), MAT.stone, lx, 0.88, lz);
      addMesh(g, new THREE.BoxGeometry(0.31, 0.1, 0.31), MAT.heroGold, lx, 1.45, lz);
    });
    // Main platform deck and gold trim
    addMesh(g, new THREE.BoxGeometry(2.05, 0.3, 2.05), MAT.wood, 0, 1.68, 0);
    addMesh(g, new THREE.BoxGeometry(2.12, 0.08, 2.12), MAT.heroGold, 0, 1.86, 0);

    // Level stars plaque on front of the tower (how many gold stars = what level)
    addMesh(g, new THREE.BoxGeometry(1.55, 0.3, 0.08), MAT.woodDark, 0, 1.64, 1.05);
    for (let i = 0; i < level; i++) {
      const sx = (i - (level - 1) / 2) * 0.28;
      const star = addMesh(g, new THREE.OctahedronGeometry(0.11), MAT.heroGold, sx, 1.64, 1.11);
      star.scale.set(1, 1, 0.45);
    }

    // Corner posts supporting roof
    [[-0.86, -0.86], [0.86, -0.86], [-0.86, 0.86], [0.86, 0.86]].forEach(([lx, lz]) => {
      addMesh(g, new THREE.CylinderGeometry(0.07, 0.08, 1.2, 7), MAT.woodDark, lx, 2.46, lz);
    });

    const deckY = 1.9;
    if (type === 'cannon') {
      // 1 barrel -> 2 barrels at cannon boost >=2 -> 3 barrels at cannon boost >=4; caliber grows too.
      const count = 1 + (b.cannon >= 2 ? 1 : 0) + (b.cannon >= 4 ? 1 : 0);
      const rBase = 0.18 + Math.min(0.1, b.cannon * 0.02);
      addMesh(g, new THREE.BoxGeometry(1.1, 0.22, 0.9), MAT.woodDark, 0, deckY + 0.11, 0);
      for (let i = 0; i < count; i++) {
        const ox = (i - (count - 1) / 2) * (rBase * 2.5);
        const barrel = addMesh(g, new THREE.CylinderGeometry(rBase * 0.88, rBase, 1.35, 12), MAT.cannonBall, ox, deckY + 0.42, 0.38);
        barrel.rotation.x = Math.PI / 2 - 0.12;
        const muzzleRing = addMesh(g, new THREE.CylinderGeometry(rBase * 0.98, rBase * 0.98, 0.1, 12), MAT.heroGold, ox, deckY + 0.34, 1.04);
        muzzleRing.rotation.x = Math.PI / 2;
      }
    } else if (type === 'ice') {
      const mainCrystal = addMesh(g, new THREE.OctahedronGeometry(0.42 + b.ice * 0.05), MAT.iceShard, 0, deckY + 0.78, 0);
      mainCrystal.scale.set(0.85, 1.45, 0.85);
      const orbitCount = Math.min(8, 2 + b.ice + (level - 1));
      for (let i = 0; i < orbitCount; i++) {
        const a = (i / orbitCount) * Math.PI * 2;
        const shard = addMesh(g, new THREE.OctahedronGeometry(0.16), MAT.iceShard, Math.cos(a) * 0.82, deckY + 0.45 + (i % 2) * 0.18, Math.sin(a) * 0.82);
        shard.scale.set(0.8, 1.5, 0.8);
        shard.rotation.z = 0.25;
      }
      addMesh(g, new THREE.CylinderGeometry(0.5, 0.62, 0.16, 10), MAT.stoneTrim, 0, deckY + 0.08, 0);
    } else {
      // Crossbow / rapid ballista with growing bolt rack
      addMesh(g, new THREE.BoxGeometry(0.95, 0.18, 0.95), MAT.woodDark, 0, deckY + 0.09, 0);
      const stock = addMesh(g, new THREE.BoxGeometry(0.16, 0.16, 1.35), MAT.wood, 0, deckY + 0.28, 0.18);
      stock.rotation.x = -0.12;
      const limb = addMesh(g, new THREE.BoxGeometry(1.45, 0.1, 0.12), MAT.heroGold, 0, deckY + 0.34, 0.62);
      limb.rotation.z = 0.04;
      const bolts = Math.min(7, 2 + b.arrow);
      for (let i = 0; i < bolts; i++) {
        const bx = -0.62 + (i % 4) * 0.12, bz = -0.25 + Math.floor(i / 4) * 0.16;
        addMesh(g, new THREE.CylinderGeometry(0.025, 0.025, 0.68, 5), MAT.arrow, bx, deckY + 0.42, bz);
      }
    }

    // Roof pyramid + spire ornaments scale with level and branch color
    const roofMat = type === 'cannon' ? MAT.roofWood : type === 'ice' ? MAT.iceShard : MAT.roofBlue;
    const roofRadius = 1.42;
    const roof = addMesh(g, new THREE.ConeGeometry(roofRadius, 1.25 + level * 0.06, 4), roofMat, 0, 3.52 + level * 0.03, 0, 1, 1, 1, Math.PI / 4);
    roof.castShadow = true;
    // Gold cornice band on roof eaves (level >= 2)
    if (level >= 2) {
      addMesh(g, new THREE.BoxGeometry(2.08, 0.09, 2.08), MAT.heroGold, 0, 2.96, 0, 1, 1, 1, 0);
    }
    if (level >= 3) {
      // Four gold corner spires on roof corners
      [[-0.95, -0.95], [0.95, -0.95], [-0.95, 0.95], [0.95, 0.95]].forEach(([cx, cz]) => {
        addMesh(g, new THREE.ConeGeometry(0.11, 0.42, 5), MAT.heroGold, cx, 3.2, cz);
      });
    }
    // Spire finial
    addMesh(g, new THREE.CylinderGeometry(0.045, 0.055, 0.5, 6), MAT.heroGold, 0, 4.42 + level * 0.05, 0);
    addMesh(g, new THREE.OctahedronGeometry(0.18 + level * 0.02), level >= 4 ? MAT.iceShard : MAT.heroGold, 0, 4.76 + level * 0.05, 0);
    if (level >= 5) {
      // Max-level royal halo ring and crown points
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.045, 8, 28), MAT.heroGold);
      halo.rotation.x = Math.PI / 2;
      halo.position.set(0, 4.95, 0);
      g.add(halo);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        addMesh(g, new THREE.ConeGeometry(0.08, 0.32, 4), MAT.heroGold, Math.cos(a) * 0.3, 4.38, Math.sin(a) * 0.3);
      }
    }
    g.position.set(t.x, 0, t.z);
    const sizeScale = 1 + (level - 1) * 0.11;
    g.scale.setScalar(sizeScale);
    makeShadow(g);
    worldGroup.add(g);
    const towerKey = type === 'cannon' ? 'towerCannon' : type === 'ice' ? 'towerIce' : 'towerArrow';
    const towerHeight = type === 'cannon' ? 3.55 : 4.25;
    const towerTint = type === 'ice' ? '#c6f0ff' : type === 'cannon' ? '#ffe0c2' : '#ffffff';
    window.KingdomModels?.attachStatic(g, towerKey, {
      height: towerHeight,
      tint: towerTint,
      onLoad: mesh => {
        makeShadow(mesh, true, true);
        if (type === 'ice') {
          const crystal = addMesh(mesh, new THREE.OctahedronGeometry(0.32 + b.ice * 0.04), MAT.iceShard, 0, towerHeight + 0.35, 0);
          crystal.scale.set(0.85, 1.4, 0.85);
          crystal.userData.isUiRing = true;
        }
        if (level >= 5) {
          const maxHalo = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 8, 28), MAT.heroGold);
          maxHalo.rotation.x = Math.PI / 2;
          maxHalo.position.set(0, towerHeight + 0.25, 0);
          maxHalo.userData.isUiRing = true;
          mesh.add(maxHalo);
        }
      }
    });
    t.mesh = g;
  }

  function createPadMesh(p) {
    const costLabel = p.kind === 'tower_branch' ? '' : String(Math.max(0, p.cost - p.paid));
    const tex = makeIconBadgeTexture(p.icon, costLabel);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 2.15), mat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(p.x, 0.055, p.z);
    worldGroup.add(plane);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.4, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(p.x, 0.065, p.z);
    ring.visible = false;
    worldGroup.add(ring);

    p.mesh = plane; p.tex = tex; p.ring = ring; p.lastShownCost = costLabel;
  }

  function createUnitMesh(kind, isAlly) {
    const g = new THREE.Group();
    if (isAlly) {
      const horseBody = addMesh(g, new THREE.CylinderGeometry(0.21, 0.25, 0.78, 10), MAT.blueHorse, 0, 0.43, 0);
      horseBody.rotation.x = Math.PI / 2;
      addMesh(g, new THREE.SphereGeometry(0.2, 10, 8), MAT.blueHorse, 0, 0.58, 0.4);
      addMesh(g, new THREE.SphereGeometry(0.1, 8, 6), MAT.heroHorseShade, 0, 0.5, 0.57, 0.85, 0.8, 1.25);
      [-0.09, 0.09].forEach(ex => {
        addMesh(g, new THREE.ConeGeometry(0.05, 0.19, 5), MAT.blueHorse, ex, 0.8, 0.36);
        addMesh(g, new THREE.SphereGeometry(0.022, 6, 4), MAT.eye, ex * 1.45, 0.63, 0.52);
      });
      [[-0.14, 0.23], [0.14, 0.23], [-0.14, -0.28], [0.14, -0.28]].forEach(([lx, lz]) => {
        addMesh(g, new THREE.CylinderGeometry(0.045, 0.06, 0.39, 6), MAT.blueHorse, lx, 0.2, lz);
        addMesh(g, new THREE.BoxGeometry(0.11, 0.07, 0.13), MAT.leather, lx, 0.035, lz);
      });
      addMesh(g, new THREE.BoxGeometry(0.5, 0.23, 0.46), MAT.cape, 0, 0.53, -0.03);
      addMesh(g, new THREE.BoxGeometry(0.36, 0.09, 0.4), MAT.leather, 0, 0.75, -0.02);
      addMesh(g, new THREE.CylinderGeometry(0.15, 0.19, 0.42, 8), MAT.blueKnight, 0, 0.99, 0);
      addMesh(g, new THREE.SphereGeometry(0.14, 10, 8), MAT.heroGold, 0, 1.29, 0);
      addMesh(g, new THREE.BoxGeometry(0.22, 0.045, 0.04), MAT.enemyDark, 0, 1.28, 0.13);
      const lance = addMesh(g, new THREE.CylinderGeometry(0.025, 0.025, 1.65, 6), MAT.woodDark, 0.28, 1.15, 0.16);
      lance.rotation.x = -0.32;
      const tip = addMesh(g, new THREE.ConeGeometry(0.07, 0.25, 6), MAT.ivory, 0.28, 1.98, 0.42);
      tip.rotation.x = -0.32;
      addShield(g, MAT.blueKnight, -0.28, 1.02, 0.18, 0.48);
    } else if (kind === 'wolf') {
      const body = addMesh(g, new THREE.CylinderGeometry(0.2, 0.26, 0.78, 9), MAT.wolf, 0, 0.39, 0);
      body.rotation.x = Math.PI / 2;
      addMesh(g, new THREE.SphereGeometry(0.25, 9, 7), MAT.wolf, 0, 0.49, 0.34);
      addMesh(g, new THREE.SphereGeometry(0.2, 9, 7), MAT.wolf, 0, 0.57, 0.54, 0.9, 0.9, 1.15);
      addMesh(g, new THREE.SphereGeometry(0.11, 8, 6), MAT.enemyDark, 0, 0.48, 0.75, 0.85, 0.7, 1.2);
      [-0.12, 0.12].forEach(ex => {
        addMesh(g, new THREE.ConeGeometry(0.09, 0.28, 5), MAT.wolf, ex, 0.82, 0.47);
        addMesh(g, new THREE.SphereGeometry(0.026, 6, 4), MAT.heroGold, ex, 0.61, 0.7);
      });
      [[-0.15, 0.25], [0.15, 0.25], [-0.15, -0.28], [0.15, -0.28]].forEach(([lx, lz]) => {
        addMesh(g, new THREE.CylinderGeometry(0.05, 0.065, 0.37, 6), MAT.wolf, lx, 0.19, lz);
      });
      const tail = addMesh(g, new THREE.ConeGeometry(0.12, 0.62, 7), MAT.wolf, 0, 0.52, -0.56);
      tail.rotation.x = -1.0;
      addMesh(g, new THREE.ConeGeometry(0.035, 0.13, 5), MAT.ivory, -0.07, 0.4, 0.83);
      addMesh(g, new THREE.ConeGeometry(0.035, 0.13, 5), MAT.ivory, 0.07, 0.4, 0.83);
    } else {
      const scale = kind === 'boss' ? 2.0 : kind === 'warlord' ? 1.6 : kind === 'giant' ? 1.38 : 1;
      const mat = kind === 'thief' ? MAT.thief : kind === 'boss' ? MAT.boss : kind === 'warlord' ? MAT.warlord : MAT.redEnemy;
      const torso = kind === 'thief' ? new THREE.ConeGeometry(0.34, 0.88, 10) : new THREE.CylinderGeometry(0.3, 0.35, 0.7, 10);
      addMesh(g, torso, mat, 0, 0.52 * scale, 0, scale, scale, scale);
      [-0.16, 0.16].forEach(lx => addMesh(g, new THREE.BoxGeometry(0.14, 0.38, 0.18), MAT.enemyDark, lx * scale, 0.2 * scale, 0, scale, scale, scale));
      addMesh(g, new THREE.SphereGeometry(0.22 * scale, 11, 8), kind === 'thief' ? MAT.enemyDark : MAT.heroSkin, 0, 1.02 * scale, 0);

      if (kind === 'thief') {
        addMesh(g, new THREE.ConeGeometry(0.32, 0.55, 10), mat, 0, 1.25, -0.03);
        addMesh(g, new THREE.BoxGeometry(0.28, 0.055, 0.05), MAT.heroGold, 0, 1.02, 0.2);
        addMesh(g, new THREE.SphereGeometry(0.3, 10, 8), MAT.leather, 0, 0.62, -0.33, 1, 1.15, 0.85);
        addMesh(g, new THREE.CylinderGeometry(0.06, 0.09, 0.18, 7), MAT.goldCoin, 0, 0.96, -0.34);
        const dagger = addMesh(g, new THREE.BoxGeometry(0.06, 0.52, 0.09), MAT.ivory, 0.38, 0.68, 0.08);
        dagger.rotation.z = -0.5;
      } else {
        addMesh(g, new THREE.SphereGeometry(0.26 * scale, 11, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), MAT.enemyDark, 0, 1.12 * scale, 0);
        addMesh(g, new THREE.BoxGeometry(0.34 * scale, 0.055 * scale, 0.05), MAT.enemyDark, 0, 1.04 * scale, 0.21 * scale);
        [-0.34, 0.34].forEach(ax => {
          addMesh(g, new THREE.SphereGeometry(0.14 * scale, 8, 6), kind === 'boss' ? MAT.heroGold : mat, ax * scale, 0.78 * scale, 0);
          addMesh(g, new THREE.CylinderGeometry(0.07 * scale, 0.085 * scale, 0.43 * scale, 7), mat, ax * scale, 0.54 * scale, 0.04);
        });
        const sword = addMesh(g, new THREE.BoxGeometry(0.09 * scale, 0.88 * scale, 0.12), MAT.ivory, 0.48 * scale, 0.72 * scale, 0.12);
        sword.rotation.z = -0.35;
        addMesh(g, new THREE.BoxGeometry(0.27 * scale, 0.07 * scale, 0.1), MAT.heroGold, 0.34 * scale, 0.35 * scale, 0.12);
        if (kind === 'giant' || kind === 'boss' || kind === 'warlord') {
          addMesh(g, new THREE.BoxGeometry(0.65 * scale, 0.14 * scale, 0.4 * scale), MAT.enemyDark, 0, 0.72 * scale, 0);
        }
        if (kind === 'boss' || kind === 'warlord') {
          for (let i = -2; i <= 2; i++) {
            addMesh(g, new THREE.ConeGeometry(0.09, 0.42 + (2 - Math.abs(i)) * 0.08, 5), MAT.heroGold, i * 0.16, 2.18, 0);
          }
          addMesh(g, new THREE.CylinderGeometry(0.45, 0.45, 0.16, 10), MAT.heroGold, 0, 2.0, 0);
          const cape = addMesh(g, new THREE.PlaneGeometry(0.85, 1.25), MAT.cape, 0, 1.05, -0.32);
          cape.rotation.x = 0.16;
        }
      }
    }
    g.traverse(child => {
      if (child.isMesh) child.userData.baseMaterial = child.material;
    });
    makeShadow(g, true, false);
    if (!isAlly && (kind === 'boss' || kind === 'warlord')) {
      const auraMat = kind === 'boss' ? MAT.bossAura : MAT.warlordAura;
      const aura = new THREE.Mesh(new THREE.RingGeometry(kind === 'boss' ? 1.15 : 0.9, kind === 'boss' ? 1.48 : 1.16, 32), auraMat);
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = 0.06;
      aura.userData.baseMaterial = auraMat;
      aura.userData.isUiRing = true;
      g.add(aura);
      g.userData.aura = aura;
    }
    if (isAlly) decorateWithGlb(g, 'ally');
    else if (kind === 'grunt') decorateWithGlb(g, 'grunt');
    else if (kind === 'giant') decorateWithGlb(g, 'giant');
    else if (kind === 'boss') decorateWithGlb(g, 'boss');
    else if (kind === 'warlord') decorateWithGlb(g, 'warlord');
    else if (kind === 'thief') decorateWithGlb(g, 'thief');
    else if (kind === 'wolf') decorateWithGlb(g, 'wolf');
    worldGroup.add(g);
    return g;
  }

  function createWorkerMesh(type) {
    const group = new THREE.Group();
    const uniform = type === 'miner' ? MAT.miner : MAT.collector;
    [-0.1, 0.1].forEach(x => addMesh(group, new THREE.BoxGeometry(0.12, 0.32, 0.15), MAT.leather, x, 0.17, 0));
    addMesh(group, new THREE.CylinderGeometry(0.18, 0.24, 0.52, 9), uniform, 0, 0.54, 0);
    addMesh(group, new THREE.SphereGeometry(0.17, 10, 8), MAT.heroSkin, 0, 0.94, 0);
    [-0.24, 0.24].forEach(x => addMesh(group, new THREE.CylinderGeometry(0.05, 0.065, 0.4, 7), uniform, x, 0.57, 0.03));
    if (type === 'miner') {
      addMesh(group, new THREE.SphereGeometry(0.21, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55), MAT.heroGold, 0, 1.02, 0);
      addMesh(group, new THREE.CylinderGeometry(0.24, 0.24, 0.05, 12), MAT.heroGold, 0, 0.99, 0);
      addMesh(group, new THREE.SphereGeometry(0.055, 7, 5), MAT.windowGlow, 0, 1.07, 0.19);
      const handle = addMesh(group, new THREE.CylinderGeometry(0.025, 0.025, 0.75, 6), MAT.woodDark, 0.32, 0.65, 0.06);
      handle.rotation.z = -0.5;
      const pick = addMesh(group, new THREE.BoxGeometry(0.48, 0.06, 0.07), MAT.cannonBall, 0.49, 0.98, 0.06);
      pick.rotation.z = -0.5;
    } else {
      addMesh(group, new THREE.ConeGeometry(0.23, 0.34, 9), MAT.collector, 0, 1.15, -0.02);
      addMesh(group, new THREE.BoxGeometry(0.4, 0.5, 0.22), MAT.leather, 0, 0.58, -0.25);
      addMesh(group, new THREE.BoxGeometry(0.42, 0.07, 0.25), MAT.heroGold, 0, 0.69, -0.25);
    }
    makeShadow(group, true, false);
    decorateWithGlb(group, type === 'miner' ? 'miner' : 'collector');
    worldGroup.add(group);
    return group;
  }

  function makeTowerSlot(id, yard, x, z) {
    return { id, yard, x, z, built: false, type: 'arrow', level: 1, cd: 0, hp: 0, maxHp: 220, mesh: null };
  }

  // One buildable turret on each fence side; long N/S edges get two so the perimeter stays covered.
  function buildYardPerimeterTowers() {
    const yards = [
      { id: 'center', x: -9, z: -14 },
      { id: 'left', x: -27, z: -14 },
      { id: 'right', x: 9, z: -14 },
      { id: 'front', x: -9, z: 4 },
      { id: 'leftFront', x: -27, z: 4 },
      { id: 'rightFront', x: 9, z: 4 }
    ];
    const w = 18, h = 18, inset = 1.75;
    const towers = [];
    yards.forEach(y => {
      towers.push(
        makeTowerSlot(`t_${y.id}_n1`, y.id, y.x + w * 0.28, y.z + inset),
        makeTowerSlot(`t_${y.id}_n2`, y.id, y.x + w * 0.72, y.z + inset),
        makeTowerSlot(`t_${y.id}_s1`, y.id, y.x + w * 0.28, y.z + h - inset),
        makeTowerSlot(`t_${y.id}_s2`, y.id, y.x + w * 0.72, y.z + h - inset),
        makeTowerSlot(`t_${y.id}_w`, y.id, y.x + inset, y.z + h * 0.5),
        makeTowerSlot(`t_${y.id}_e`, y.id, y.x + w - inset, y.z + h * 0.5)
      );
    });
    return towers;
  }

  // ==================== GAME LOGIC ====================
  function initGame() {
    modal.classList.remove('show');
    Object.keys(keys).forEach(code => { keys[code] = false; });
    resetJoystick();
    bannerEl.classList.remove('show');
    branchLayer.innerHTML = '';
    window.KingdomModels?.retire(worldGroup);
    if (state?.hero?.gfx?.root) window.KingdomModels?.retire(state.hero.gfx.root);
    scene.remove(worldGroup);
    scene.remove(decorGroup);
    worldGroup = new THREE.Group();
    decorGroup = new THREE.Group();
    scene.add(worldGroup);
    scene.add(decorGroup);

    buildStaticEnvironment();

    state = {
      time: 0, over: false, kills: 0, totalGoldEarned: 50, bannerTimer: 0,
      hero: {
        x: 0, z: -5.0, vx: 0, vz: 0, rotY: Math.PI,
        speed: 9.8, gold: 50, hp: 220, maxHp: 220, hurtFlash: 0,
        cleaveCd: 0, cleaveMaxCd: 6, cleaveFlash: 0,
        hornCd: 0, hornMaxCd: 14, buffTimer: 0,
        anim: 0, lagX: 0, lagZ: 0, recoil: 0,
        canPassGate: true, canPassWalls: true,
        gfx: createArcherMesh()
      },
      camera: { x: 0, z: -5.0, shake: 0, shakeDur: 0.2 },
      yards: {
        center:     { id: 'center',     x: -9,  z: -14, w: 18, h: 18, unlocked: true },
        left:       { id: 'left',       x: -27, z: -14, w: 18, h: 18, unlocked: false },
        right:      { id: 'right',      x: 9,   z: -14, w: 18, h: 18, unlocked: false },
        front:      { id: 'front',      x: -9,  z: 4,   w: 18, h: 18, unlocked: false },
        leftFront:  { id: 'leftFront',  x: -27, z: 4,   w: 18, h: 18, unlocked: false },
        rightFront: { id: 'rightFront', x: 9,   z: 4,   w: 18, h: 18, unlocked: false }
      },
      keep: { x: 0, z: -9.0, hp: 560, maxHp: 560 },
      mines: [
        { id: 'm1', x: -14.5, z: -20.5, unlocked: true, level: 1, tableX: -9.2, tableZ: -17.5, stored: 5, maxStore: 90, timer: 0, rate: 2.6, miner: false, inFlight: 0, collectCd: 0 },
        { id: 'm2', x: 14.5, z: -20.5, unlocked: false, level: 1, tableX: 9.2, tableZ: -17.5, stored: 0, maxStore: 100, timer: 0, rate: 2.3, miner: false, inFlight: 0, collectCd: 0 }
      ],
      barracks: [
        { id: 'b_c', yard: 'center', x: -3.4, z: -6.2, unlocked: false, level: 1, timer: 0, interval: 4.6, mesh: null },
        { id: 'b_l', yard: 'left',   x: -18,  z: -6.4, unlocked: false, level: 1, timer: 0, interval: 4.2, mesh: null },
        { id: 'b_r', yard: 'right',  x: 18,   z: -6.4, unlocked: false, level: 1, timer: 0, interval: 4.2, mesh: null },
        { id: 'b_lf', yard: 'leftFront',  x: -18, z: 11.0, unlocked: false, level: 1, timer: 0, interval: 3.8, mesh: null },
        { id: 'b_rf', yard: 'rightFront', x: 18,  z: 11.0, unlocked: false, level: 1, timer: 0, interval: 3.8, mesh: null }
      ],
      towers: buildYardPerimeterTowers(),
      workers: [], collectorsUnlocked: false,
      pads: [], allies: [], enemies: [], dyingEnemies: [], projectiles: [], coins: [], flyingCoins: [], corpses: [], particles: [], floatingTexts: [],
      walls: [], blockers: [], fences: new Map(), repairHintCd: 0, fenceWarnCd: 0, towerWarnCd: 0,
      wave: 0, maxWaves: 10, endless: false, paused: false, waveState: 'prep', waveTimer: 7, wavePrepTotal: 7, spawnQueue: [], spawnTimer: 0,
      activeTowerChoice: null
    };
    setPaused(false);

    createKeepMesh(state.keep.x, state.keep.z);
    state.mines.forEach(m => { m.gfx = createMineMesh(m); m.gfx.rockGrp.visible = m.unlocked; m.gfx.tableGrp.visible = m.unlocked; });
    syncCourtyardFences();
    rebuildPads();
    showBanner('金甲王国就绪：先守中路，再拓侧翼防偷袭', 2.8);
    updateHUD();
  }

  // Shared fence layout: every outer boundary run has a gate ('gap'); shared interior edges open ('none').
  function forEachFenceEdge(emit) {
    const y = state.yards;
    const edge = (yard, side, style) => {
      if (style === 'none') return;
      if (!yard.unlocked && yard.id !== 'center') return;
      const x = yard.x, z = yard.z, w = yard.w, h = yard.h;
      const key = yard.id + '_' + side;
      if (side === 'n') emit(key, x, z, x + w, z);
      if (side === 's') emit(key, x, z + h, x + w, z + h);
      if (side === 'w') emit(key, x, z, x, z + h);
      if (side === 'e') emit(key, x + w, z, x + w, z + h);
    };

    edge(y.center, 'n', 'gap');
    edge(y.center, 's', y.front.unlocked ? 'none' : 'gap');
    edge(y.center, 'w', y.left.unlocked ? 'none' : 'gap');
    edge(y.center, 'e', y.right.unlocked ? 'none' : 'gap');

    if (y.left.unlocked) {
      edge(y.left, 'n', 'gap');
      edge(y.left, 's', y.leftFront.unlocked ? 'none' : 'gap');
      edge(y.left, 'w', 'gap');
    }
    if (y.right.unlocked) {
      edge(y.right, 'n', 'gap');
      edge(y.right, 's', y.rightFront.unlocked ? 'none' : 'gap');
      edge(y.right, 'e', 'gap');
    }
    if (y.front.unlocked) {
      edge(y.front, 's', 'gap');
      edge(y.front, 'w', y.leftFront.unlocked ? 'none' : 'gap');
      edge(y.front, 'e', y.rightFront.unlocked ? 'none' : 'gap');
    }
    if (y.leftFront.unlocked) {
      edge(y.leftFront, 's', 'gap');
      edge(y.leftFront, 'w', 'gap');
      edge(y.leftFront, 'e', y.front.unlocked ? 'none' : 'gap');
    }
    if (y.rightFront.unlocked) {
      edge(y.rightFront, 's', 'gap');
      edge(y.rightFront, 'e', 'gap');
      edge(y.rightFront, 'w', y.front.unlocked ? 'none' : 'gap');
    }
  }

  function fenceMaxHpForLevel(level = 1) {
    return 240 + (level - 1) * 120;
  }

  function fenceUpgradeCost(level = 1) {
    return { 1: 40, 2: 65, 3: 95, 4: 135 }[level] || 45;
  }

  function ensureFenceRecord(key, x1, z1, x2, z2) {
    let f = state.fences.get(key);
    if (!f) {
      f = { id: key, x: (x1 + x2) / 2, z: (z1 + z2) / 2, x1, z1, x2, z2, gap: true, level: 1, hp: fenceMaxHpForLevel(1), maxHp: fenceMaxHpForLevel(1), broken: false, midX: (x1 + x2) / 2, midZ: (z1 + z2) / 2, repairCd: 0 };
      state.fences.set(key, f);
    }
    return f;
  }

  function fenceSpotNearWall(f, wantInward = true) {
    // Keep fence pads well off the gate road so walking through a door won't auto-buy upgrades.
    const dx = f.x2 - f.x1, dz = f.z2 - f.z1, len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    const mx = f.midX - ux * (len * 0.42), mz = f.midZ - uz * (len * 0.42);
    const toKX = state.keep.x - mx, toKZ = state.keep.z - mz, kl = Math.hypot(toKX, toKZ) || 1;
    const sign = wantInward ? 1 : -1;
    for (const inward of [2.6, -2.6, 3.4, -3.4, 1.8, -1.8]) {
      const px = mx + (toKX / kl) * inward * sign, pz = mz + (toKZ / kl) * inward * sign;
      if (!hitsSolid(px, pz, 0.62)) return { x: px, z: pz };
    }
    return { x: mx, z: mz };
  }

  function fenceRebuildSpot(f) {
    return fenceSpotNearWall(f, true);
  }

  function buildBrokenFenceSegment(x1, z1, x2, z2) {
    const g = new THREE.Group();
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz);
    for (let i = 0; i <= 6; i++) {
      const u = i / 6;
      if (u > 0.25 && u < 0.75) continue; // central gate area smashed wide open
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.36, 6), MAT.woodDark);
      stump.position.set(x1 + dx * u, 0.18, z1 + dz * u);
      stump.rotation.z = (i % 2 ? 0.18 : -0.2);
      g.add(stump);
    }
    // Fallen broken rails lying flat on the ground
    for (let i = 0; i < 3; i++) {
      const u = 0.15 + i * 0.32;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 1.6), MAT.wood);
      plank.position.set(x1 + dx * u + 0.5, 0.07, z1 + dz * u - 0.3);
      plank.rotation.y = ang + (i % 2 ? 0.9 : -0.7);
      g.add(plank);
    }
    makeShadow(g);
    worldGroup.add(g);
    return g;
  }

  function syncCourtyardFences() {
    if (state.fenceGroup) { worldGroup.remove(state.fenceGroup); disposeTreeGeometries(state.fenceGroup); }
    state.fenceGroup = new THREE.Group();
    const prevWG = worldGroup;
    worldGroup = state.fenceGroup;
    forEachFenceEdge((key, x1, z1, x2, z2) => {
      const f = ensureFenceRecord(key, x1, z1, x2, z2);
      if (f.broken) buildBrokenFenceSegment(x1, z1, x2, z2);
      else buildFenceSegment(x1, z1, x2, z2, true, f.level || 1);
    });
    worldGroup = prevWG;
    worldGroup.add(state.fenceGroup);
    rebuildColliders();
  }

  // Lightweight gameplay collision: fence segments + circular buildings. No unit-vs-unit physics.
  const FENCE_GAP = 1.65;
  const FENCE_HALF = 0.14;
  // Playable area matches the full field (was a tight courtyard box that cut off open grass).
  const MAP_BOUNDS = { minX: -92, maxX: 92, minZ: -88, maxZ: 98 };

  function pushFenceWall(x1, z1, x2, z2, gapCenter = false, fenceId = null) {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    if (len < 0.01) return;
    if (!gapCenter) {
      state.walls.push({ x1, z1, x2, z2, fenceId, gate: false });
      return;
    }
    const ux = dx / len, uz = dz / len;
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    state.walls.push({ x1, z1, x2: mx - ux * FENCE_GAP, z2: mz - uz * FENCE_GAP, fenceId, gate: false });
    state.walls.push({ x1: mx + ux * FENCE_GAP, z1: mz + uz * FENCE_GAP, x2, z2, fenceId, gate: false });
    // Closed gate door leaf spans the gateway: blocks monsters, hero/allies pass freely.
    state.walls.push({ x1: mx - ux * FENCE_GAP, z1: mz - uz * FENCE_GAP, x2: mx + ux * FENCE_GAP, z2: mz + uz * FENCE_GAP, fenceId, gate: true });
  }

  function rebuildColliders() {
    if (!state) return;
    state.walls = [];
    state.blockers = [];
    state.activeFences = [];
    state.fences.forEach(f => { f.active = false; });
    forEachFenceEdge((key, x1, z1, x2, z2) => {
      const f = ensureFenceRecord(key, x1, z1, x2, z2);
      f.active = true;
      if (!f.broken) { pushFenceWall(x1, z1, x2, z2, true, f.id); state.activeFences.push(f); }
    });

    state.blockers.push({ x: state.keep.x, z: state.keep.z, r: 1.75 });
    state.mines.forEach(m => {
      if (!m.unlocked) return;
      state.blockers.push({ x: m.x, z: m.z, r: 1.45 });
      state.blockers.push({ x: m.tableX, z: m.tableZ, r: 0.75 });
    });
    state.barracks.forEach(b => {
      if (b.unlocked) state.blockers.push({ x: b.x, z: b.z, r: 1.15 });
    });
    state.towers.forEach(t => {
      if (t.built) state.blockers.push({ x: t.x, z: t.z, r: 1.05 + ((t.level || 1) - 1) * 0.08 });
    });
    rebuildNavFields();
  }

  // ==================== GRID A* NAVIGATION & SMOOTH CURVED STEERING ====================
  const NAV = { cell: 0.85, cols: 0, rows: 0, passable: null, passableWide: null };

  function rebuildNavFields() {
    NAV.cols = Math.ceil((MAP_BOUNDS.maxX - MAP_BOUNDS.minX) / NAV.cell) + 1;
    NAV.rows = Math.ceil((MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ) / NAV.cell) + 1;
    NAV.passable = new Uint8Array(NAV.cols * NAV.rows);
    NAV.passableWide = new Uint8Array(NAV.cols * NAV.rows);
    for (let cz = 0; cz < NAV.rows; cz++) {
      for (let cx = 0; cx < NAV.cols; cx++) {
        const x = MAP_BOUNDS.minX + cx * NAV.cell;
        const z = MAP_BOUNDS.minZ + cz * NAV.cell;
        const i = cz * NAV.cols + cx;
        NAV.passable[i] = hitsSolid(x, z, 0.46, true) ? 0 : 1;
        NAV.passableWide[i] = hitsSolid(x, z, 0.7, true) ? 0 : 1;
      }
    }
  }

  function cellCenter(cx, cz) {
    return [MAP_BOUNDS.minX + cx * NAV.cell, MAP_BOUNDS.minZ + cz * NAV.cell];
  }

  function nearestPassableCell(x, z, maxRing = 8, pass = NAV.passable) {
    const bx = Math.max(0, Math.min(NAV.cols - 1, Math.round((x - MAP_BOUNDS.minX) / NAV.cell)));
    const bz = Math.max(0, Math.min(NAV.rows - 1, Math.round((z - MAP_BOUNDS.minZ) / NAV.cell)));
    if (pass[bz * NAV.cols + bx]) return bz * NAV.cols + bx;
    for (let r = 1; r <= maxRing; r++) {
      let best = -1, bestD = Infinity;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const cx = bx + dx, cz = bz + dz;
          if (cx < 0 || cx >= NAV.cols || cz < 0 || cz >= NAV.rows) continue;
          const idx = cz * NAV.cols + cx;
          if (!pass[idx]) continue;
          const [wx, wz] = cellCenter(cx, cz);
          const d = Math.hypot(wx - x, wz - z);
          if (d < bestD) { bestD = d; best = idx; }
        }
      }
      if (best >= 0) return best;
    }
    return bz * NAV.cols + bx;
  }

  function canPassStraight(x1, z1, x2, z2, radius, ignoreGates = false) {
    const d = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.max(1, Math.ceil(d / 0.4));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (hitsSolid(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t, radius, ignoreGates)) return false;
    }
    return true;
  }

  function findPathAStar(sx, sz, gx, gz, radius) {
    const { cols, rows } = NAV;
    const pass = radius > 0.5 ? NAV.passableWide : NAV.passable;
    const start = nearestPassableCell(sx, sz, 6, pass);
    const goal = nearestPassableCell(gx, gz, 10, pass);
    if (start === goal) return [[gx, gz]];

    const size = cols * rows;
    const gScore = new Float32Array(size).fill(Infinity);
    const closed = new Uint8Array(size);
    const cameFrom = new Int32Array(size).fill(-1);
    const heapF = [], heapI = [];
    const gxIdx = goal % cols, gzIdx = (goal / cols) | 0;
    const heur = (i) => {
      const dx = Math.abs((i % cols) - gxIdx), dz = Math.abs(((i / cols) | 0) - gzIdx);
      return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz);
    };
    const pushHeap = (f, i) => {
      let k = heapF.length;
      heapF.push(f); heapI.push(i);
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (heapF[p] <= heapF[k]) break;
        const tf = heapF[p]; heapF[p] = heapF[k]; heapF[k] = tf;
        const ti = heapI[p]; heapI[p] = heapI[k]; heapI[k] = ti;
        k = p;
      }
    };
    const popHeap = () => {
      const top = heapI[0], ld = heapF.pop(), li = heapI.pop();
      if (heapF.length) {
        heapF[0] = ld; heapI[0] = li;
        let k = 0;
        while (true) {
          const l = k * 2 + 1, r = l + 1;
          let m = k;
          if (l < heapF.length && heapF[l] < heapF[m]) m = l;
          if (r < heapF.length && heapF[r] < heapF[m]) m = r;
          if (m === k) break;
          const tf = heapF[m]; heapF[m] = heapF[k]; heapF[k] = tf;
          const ti = heapI[m]; heapI[m] = heapI[k]; heapI[k] = ti;
          k = m;
        }
      }
      return top;
    };

    gScore[start] = 0;
    pushHeap(heur(start), start);
    const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [-1, 1, 1.4142], [1, -1, 1.4142], [-1, -1, 1.4142]];
    let found = false, expansions = 0;

    while (heapF.length && expansions < 2800) {
      const cur = popHeap();
      if (closed[cur]) continue;
      closed[cur] = 1;
      expansions++;
      if (cur === goal) { found = true; break; }
      const cx = cur % cols, cz = (cur / cols) | 0;
      for (let n = 0; n < 8; n++) {
        const nx = cx + dirs[n][0], nz = cz + dirs[n][1];
        if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
        const nidx = nz * cols + nx;
        if (!pass[nidx] || closed[nidx]) continue;
        if (n >= 4 && (!pass[cz * cols + nx] || !pass[nz * cols + cx])) continue;
        const ng = gScore[cur] + dirs[n][2];
        if (ng < gScore[nidx] - 1e-4) {
          gScore[nidx] = ng;
          cameFrom[nidx] = cur;
          pushHeap(ng + heur(nidx), nidx);
        }
      }
    }

    const cells = [];
    let node = found ? goal : (cameFrom[goal] >= 0 ? goal : start);
    if (!found) {
      // Fall back to best partially explored node closest to goal
      let bestNode = start, bestScore = Infinity;
      for (let i = 0; i < size; i++) {
        if (closed[i] && gScore[i] < Infinity) {
          const s = heur(i) + gScore[i] * 0.25;
          if (s < bestScore) { bestScore = s; bestNode = i; }
        }
      }
      node = bestNode;
    }
    while (node !== -1 && node !== start) {
      cells.push(node);
      node = cameFrom[node];
    }
    cells.reverse();
    const pts = cells.map(idx => cellCenter(idx % cols, (idx / cols) | 0));
    if (found) pts.push([gx, gz]);
    return pts;
  }

  function smoothWaypoints(sx, sz, pts, radius, ignoreGates = false) {
    if (!pts.length) return pts;
    const out = [];
    let cx = sx, cz = sz, idx = 0;
    let guard = 0;
    while (idx < pts.length && guard++ < 80) {
      let best = idx;
      const maxLook = Math.min(pts.length - 1, idx + 12);
      for (let i = idx; i <= maxLook; i++) {
        const [px, pz] = pts[i];
        if (canPassStraight(cx, cz, px, pz, radius, ignoreGates)) best = i;
      }
      out.push(pts[best]);
      cx = pts[best][0]; cz = pts[best][1];
      idx = best + 1;
    }
    return out;
  }

  function navigateUnit(ent, tx, tz, spd, dt, radius, mesh, curveAmp = 0) {
    if (!Number.isFinite(ent.x) || !Number.isFinite(ent.z) || !Number.isFinite(tx) || !Number.isFinite(tz)) return;
    const passGate = !!ent.canPassGate;
    const distGoal = Math.hypot(tx - ent.x, tz - ent.z);
    if (distGoal < 0.05) return;

    // Short-range line-of-sight check throttled to every 0.15s; direct pursuit when clear.
    ent.losTimer = (ent.losTimer ?? 0) - dt;
    if (ent.losTimer <= 0) {
      ent.losTimer = 0.15;
      ent.losOk = distGoal < 7.5 && canPassStraight(ent.x, ent.z, tx, tz, radius, passGate);
    }

    let wx = tx, wz = tz;
    if (!ent.losOk) {
      ent.navTimer = (ent.navTimer ?? 0) - dt;
      const goalShift = Math.hypot(tx - (ent.navGoalX ?? 9999), tz - (ent.navGoalZ ?? 9999));
      const pathDone = !ent.navPath || ent.navIdx >= ent.navPath.length;
      if ((ent.navTimer <= 0 || goalShift > 3.0 || (pathDone && distGoal > 1.6)) && state.time - (ent.lastAStarAt ?? -10) >= 0.85) {
        const raw = findPathAStar(ent.x, ent.z, tx, tz, radius);
        ent.lastAStarAt = state.time;
        ent.navPath = smoothWaypoints(ent.x, ent.z, raw, radius, passGate);
        ent.navIdx = 0;
        ent.navGoalX = tx; ent.navGoalZ = tz;
        ent.navTimer = 1.0 + Math.random() * 0.7;
      }
      if (ent.navPath && ent.navIdx < ent.navPath.length) {
        wx = ent.navPath[ent.navIdx][0]; wz = ent.navPath[ent.navIdx][1];
        while (Math.hypot(wx - ent.x, wz - ent.z) < 0.5 && ent.navIdx < ent.navPath.length - 1) {
          ent.navIdx++;
          wx = ent.navPath[ent.navIdx][0]; wz = ent.navPath[ent.navIdx][1];
        }
      }
    }

    let dx = wx - ent.x, dz = wz - ent.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.02) return;
    dx /= d; dz /= d;

    const step = Math.min(spd * dt, Math.max(d, 0.01));
    // Gentle curve only on steps that stay clear of walls, so units weave without ever pushing into fences.
    if (curveAmp > 0 && d > 1.4) {
      const wave = Math.sin(state.time * 1.1 + (ent.curvePhase || 0) + ent.z * 0.16) * curveAmp;
      const cdx = dx - dz * wave, cdz = dz + dx * wave;
      const cl = Math.hypot(cdx, cdz) || 1;
      const mx = (cdx / cl) * step, mz = (cdz / cl) * step;
      if (!hitsSolid(ent.x + mx, ent.z + mz, radius, passGate)) {
        dx = cdx / cl; dz = cdz / cl;
      }
    }

    const ox = ent.x, oz = ent.z;
    moveWithCollision(ent, dx * step, dz * step, radius, passGate);
    const moved = Math.hypot(ent.x - ox, ent.z - oz);
    if (mesh && moved > 1e-5) mesh.rotation.y = Math.atan2(ent.x - ox, ent.z - oz);

    ent.stuckAcc = (ent.stuckAcc || 0) + moved;
    ent.stuckClock = (ent.stuckClock || 0) + dt;
    if (ent.stuckClock >= 0.6) {
      if (ent.stuckAcc < spd * ent.stuckClock * 0.2) {
        ent.navTimer = 0.25; ent.losTimer = 0.2;
      }
      ent.stuckAcc = 0; ent.stuckClock = 0;
    }
  }

  function hitsSolid(x, z, radius, ignoreGates = false, ignoreWalls = false) {
    if (x - radius < MAP_BOUNDS.minX || x + radius > MAP_BOUNDS.maxX) return true;
    if (z - radius < MAP_BOUNDS.minZ || z + radius > MAP_BOUNDS.maxZ) return true;
    for (let i = 0; i < state.blockers.length; i++) {
      const b = state.blockers[i];
      const dx = x - b.x, dz = z - b.z, r = radius + b.r;
      if (dx * dx + dz * dz < r * r) return true;
    }
    if (ignoreWalls) return false;
    const need = radius + FENCE_HALF, need2 = need * need;
    for (let i = 0; i < state.walls.length; i++) {
      const w = state.walls[i];
      if (ignoreGates && w.gate) continue;
      const dx = w.x2 - w.x1, dz = w.z2 - w.z1;
      const len2 = dx * dx + dz * dz;
      if (len2 < 1e-8) continue;
      let t = ((x - w.x1) * dx + (z - w.z1) * dz) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = w.x1 + dx * t - x, cz = w.z1 + dz * t - z;
      if (cx * cx + cz * cz < need2) return true;
    }
    return false;
  }

  function separateFromSolids(ent, radius, ignoreGates = false, ignoreWalls = false) {
    for (let i = 0; i < state.blockers.length; i++) {
      const b = state.blockers[i];
      const dx = ent.x - b.x, dz = ent.z - b.z;
      const minD = radius + b.r;
      const d = Math.hypot(dx, dz);
      if (d < minD) {
        if (d < 1e-5) { ent.x += minD; continue; }
        const push = (minD - d) / d;
        ent.x += dx * push;
        ent.z += dz * push;
      }
    }
    if (!ignoreWalls) {
      const need = radius + FENCE_HALF;
      for (let i = 0; i < state.walls.length; i++) {
        const w = state.walls[i];
        if (ignoreGates && w.gate) continue;
        const sx = w.x2 - w.x1, sz = w.z2 - w.z1;
        const len2 = sx * sx + sz * sz;
        if (len2 < 1e-8) continue;
        let t = ((ent.x - w.x1) * sx + (ent.z - w.z1) * sz) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = w.x1 + sx * t, cz = w.z1 + sz * t;
        const dx = ent.x - cx, dz = ent.z - cz;
        const d = Math.hypot(dx, dz);
        if (d < need) {
          if (d < 1e-5) {
            const inv = 1 / Math.sqrt(len2);
            ent.x += -sz * inv * need;
            ent.z += sx * inv * need;
          } else {
            const push = (need - d) / d;
            ent.x += dx * push;
            ent.z += dz * push;
          }
        }
      }
    }
    ent.x = Math.max(MAP_BOUNDS.minX + radius, Math.min(MAP_BOUNDS.maxX - radius, ent.x));
    ent.z = Math.max(MAP_BOUNDS.minZ + radius, Math.min(MAP_BOUNDS.maxZ - radius, ent.z));
  }

  function moveWithCollision(ent, dx, dz, radius, ignoreGates = false) {
    const passGate = ignoreGates || !!ent.canPassGate;
    const passWalls = !!ent.canPassWalls;
    separateFromSolids(ent, radius, passGate, passWalls);
    if (dx === 0 && dz === 0) return false;
    const nx = ent.x + dx, nz = ent.z + dz;
    if (!hitsSolid(nx, nz, radius, passGate, passWalls)) {
      ent.x = nx; ent.z = nz;
      return true;
    }
    let moved = false;
    if (dx !== 0 && !hitsSolid(ent.x + dx, ent.z, radius, passGate, passWalls)) {
      ent.x += dx;
      moved = true;
    }
    if (dz !== 0 && !hitsSolid(ent.x, ent.z + dz, radius, passGate, passWalls)) {
      ent.z += dz;
      moved = true;
    }
    if (!moved) {
      // Tangential fallback to slide around rounded building corners instead of wedging head-on.
      const options = [[-dz, dx], [dz, -dx]];
      options.sort((a, b) => (a[0] * dx + a[1] * dz < b[0] * dx + b[1] * dz ? 1 : -1));
      for (const [ox, oz] of options) {
        const l = Math.hypot(ox, oz) || 1;
        const tx = (ox / l) * Math.hypot(dx, dz), tz = (oz / l) * Math.hypot(dx, dz);
        if (!hitsSolid(ent.x + tx, ent.z + tz, radius, passGate, passWalls)) {
          ent.x += tx; ent.z += tz;
          return true;
        }
      }
    }
    return moved;
  }

  function rebuildPads() {
    state.pads.forEach(p => {
      if (p.mesh) {
        worldGroup.remove(p.mesh);
        p.mesh.material.map?.dispose();
        p.mesh.material.dispose();
        p.mesh.geometry.dispose();
      }
      if (p.ring) {
        worldGroup.remove(p.ring);
        p.ring.material.dispose();
        p.ring.geometry.dispose();
      }
    });
    const pads = [];
    const s = state;

    const bC = s.barracks[0];
    if (!bC.unlocked) pads.push({ id: 'p_bc', x: bC.x, z: bC.z + 2.1, cost: 30, paid: 0, icon: 'horse', kind: 'barracks', target: bC, charge: 0 });
    else if (bC.level < 3) pads.push({ id: 'p_bc_up', x: bC.x, z: bC.z + 2.2, cost: bC.level === 1 ? 65 : 120, paid: 0, icon: 'horse-up', kind: 'barracks_up', target: bC, charge: 0 });

    const m1 = s.mines[0];
    if (m1.level < 3) pads.push({ id: 'p_m1_up', x: -18.0, z: -17.8, cost: m1.level === 1 ? 45 : 95, paid: 0, icon: 'mine-up', kind: 'mine_up', target: m1, charge: 0 });
    if (!m1.miner) pads.push({ id: 'p_m1_mn', x: -14.0, z: -15.2, cost: 55, paid: 0, icon: 'worker', kind: 'hire_miner', target: m1, charge: 0 });

    const m2 = s.mines[1];
    if (!m2.unlocked) pads.push({ id: 'p_m2', x: 14.5, z: -17.8, cost: 70, paid: 0, icon: 'mine', kind: 'mine_unlock', target: m2, charge: 0 });
    else {
      if (m2.level < 3) pads.push({ id: 'p_m2_up', x: 18.0, z: -17.8, cost: m2.level === 1 ? 60 : 110, paid: 0, icon: 'mine-up', kind: 'mine_up', target: m2, charge: 0 });
      if (!m2.miner) pads.push({ id: 'p_m2_mn', x: 14.0, z: -15.2, cost: 65, paid: 0, icon: 'worker', kind: 'hire_miner', target: m2, charge: 0 });
    }

    if (!s.collectorsUnlocked) pads.push({ id: 'p_col', x: 0, z: -15.4, cost: 85, paid: 0, icon: 'pack', kind: 'hire_collectors', charge: 0 });

    if (!s.yards.left.unlocked) pads.push({ id: 'p_yl', x: -11.5, z: -5.0, cost: 75, paid: 0, icon: 'land', kind: 'yard', target: s.yards.left, charge: 0 });
    else {
      const bL = s.barracks[1];
      if (!bL.unlocked) pads.push({ id: 'p_bl', x: bL.x, z: bL.z + 2.1, cost: 60, paid: 0, icon: 'horse', kind: 'barracks', target: bL, charge: 0 });
      else if (bL.level < 3) pads.push({ id: 'p_bl_up', x: bL.x, z: bL.z + 2.2, cost: bL.level === 1 ? 80 : 130, paid: 0, icon: 'horse-up', kind: 'barracks_up', target: bL, charge: 0 });
      if (!s.yards.leftFront.unlocked) {
        pads.push({ id: 'p_ylf', x: -18.0, z: 5.8, cost: 110, paid: 0, icon: 'land', kind: 'yard', target: s.yards.leftFront, charge: 0 });
      } else {
        const bLF = s.barracks[3];
        if (!bLF.unlocked) pads.push({ id: 'p_blf', x: bLF.x, z: bLF.z + 2.1, cost: 75, paid: 0, icon: 'horse', kind: 'barracks', target: bLF, charge: 0 });
        else if (bLF.level < 3) pads.push({ id: 'p_blf_up', x: bLF.x, z: bLF.z + 2.2, cost: bLF.level === 1 ? 95 : 150, paid: 0, icon: 'horse-up', kind: 'barracks_up', target: bLF, charge: 0 });
      }
    }

    if (!s.yards.right.unlocked) pads.push({ id: 'p_yr', x: 11.5, z: -5.0, cost: 75, paid: 0, icon: 'land', kind: 'yard', target: s.yards.right, charge: 0 });
    else {
      const bR = s.barracks[2];
      if (!bR.unlocked) pads.push({ id: 'p_br', x: bR.x, z: bR.z + 2.1, cost: 60, paid: 0, icon: 'horse', kind: 'barracks', target: bR, charge: 0 });
      else if (bR.level < 3) pads.push({ id: 'p_br_up', x: bR.x, z: bR.z + 2.2, cost: bR.level === 1 ? 80 : 130, paid: 0, icon: 'horse-up', kind: 'barracks_up', target: bR, charge: 0 });
      if (!s.yards.rightFront.unlocked) {
        pads.push({ id: 'p_yrf', x: 18.0, z: 5.8, cost: 110, paid: 0, icon: 'land', kind: 'yard', target: s.yards.rightFront, charge: 0 });
      } else {
        const bRF = s.barracks[4];
        if (!bRF.unlocked) pads.push({ id: 'p_brf', x: bRF.x, z: bRF.z + 2.1, cost: 75, paid: 0, icon: 'horse', kind: 'barracks', target: bRF, charge: 0 });
        else if (bRF.level < 3) pads.push({ id: 'p_brf_up', x: bRF.x, z: bRF.z + 2.2, cost: bRF.level === 1 ? 95 : 150, paid: 0, icon: 'horse-up', kind: 'barracks_up', target: bRF, charge: 0 });
      }
    }

    if (!s.yards.front.unlocked) pads.push({ id: 'p_yf', x: 0, z: 6.4, cost: 95, paid: 0, icon: 'shield', kind: 'yard', target: s.yards.front, charge: 0 });

    s.towers.forEach(t => {
      if (!s.yards[t.yard].unlocked) return;
      if (!t.built) {
        const px = t.x, pz = hitsSolid(t.x, t.z + 1.5, 0.5) ? t.z - 2.4 : t.z + 1.5;
        pads.push({ id: 'p_' + t.id, x: px, z: pz, cost: 35, paid: 0, icon: 'arrow', kind: 'tower_build', target: t, charge: 0 });
      } else if (t.level < 5) {
        const pz = t.z + 2.2 + (t.level - 1) * 0.12;
        const finalZ = hitsSolid(t.x, pz, 0.45) ? t.z - 2.7 : pz;
        pads.push({ id: 'p_up_' + t.id, x: t.x, z: finalZ, cost: 0, paid: 0, icon: 'star', kind: 'tower_branch', target: t, charge: 0 });
      }
    });

    // Fence & gate: broken -> rebuild pad; intact below Lv5 -> fence upgrade pad off the main gate road.
    forEachFenceEdge((key, x1, z1, x2, z2) => {
      const f = s.fences.get(key);
      if (!f) return;
      if (f.broken) {
        const spot = fenceRebuildSpot(f);
        const cost = 45 + ((f.level || 1) - 1) * 12;
        pads.push({ id: 'p_f_' + key, x: spot.x, z: spot.z, cost, paid: 0, icon: 'land', kind: 'fence_rebuild', target: f, charge: 0 });
      } else if ((f.level || 1) < 5) {
        const spot = fenceSpotNearWall(f, true);
        pads.push({ id: 'p_fu_' + key, x: spot.x, z: spot.z, cost: fenceUpgradeCost(f.level), paid: 0, icon: 'land-up', kind: 'fence_upgrade', target: f, charge: 0 });
      }
    });

    if (s.pads.length) {
      pads.forEach(np => {
        const old = s.pads.find(op => op.id === np.id);
        if (old) { np.paid = old.paid; np.charge = old.charge; np.lockUntilExit = !!old.lockUntilExit; }
      });
    }
    pads.forEach(p => createPadMesh(p));
    s.pads = pads;
  }

  function showBanner(text, dur = 2.4) {
    bannerEl.textContent = text; bannerEl.classList.add('show'); state.bannerTimer = dur;
  }

  // ==================== INPUT ====================
  const keys = {};
  const joy = { active: false, id: null, startX: 0, startY: 0, curX: 0, curY: 0, dx: 0, dy: 0 };

  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      togglePause();
      return;
    }
    if (!state || state.over || state.paused) return;
    keys[e.code] = true;
    if (e.code === 'Space') { e.preventDefault(); triggerCleave(); }
    if (e.code === 'KeyE') triggerHorn();
    if (e.code === 'KeyN') skipWavePrep();
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  const padRaycaster = new THREE.Raycaster();
  const padPointer = new THREE.Vector2();
  const padGround = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const padHit = new THREE.Vector3();

  function screenToGround(clientX, clientY) {
    const r = shell.getBoundingClientRect();
    padPointer.x = ((clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
    padPointer.y = -((clientY - r.top) / Math.max(1, r.height)) * 2 + 1;
    padRaycaster.setFromCamera(padPointer, camera);
    if (padRaycaster.ray.intersectPlane(padGround, padHit)) return { x: padHit.x, z: padHit.z };
    return null;
  }

  function tryClickPad(clientX, clientY) {
    if (!state || state.over || state.paused) return false;
    const g = screenToGround(clientX, clientY);
    if (!g) return false;
    let best = null, bd = 1.45;
    for (let i = 0; i < state.pads.length; i++) {
      const p = state.pads[i];
      if (!p) continue;
      const d = Math.hypot(p.x - g.x, p.z - g.z);
      if (d < bd) { bd = d; best = p; }
    }
    if (!best) return false;

    if (best.kind === 'tower_branch') {
      openTowerChoice(best.target);
      return true;
    }

    const need = Math.max(0, best.cost - (best.paid || 0));
    if (need <= 0) {
      completePad(best);
      return true;
    }
    if (state.hero.gold < need) {
      SFX.error();
      showBanner(`金币不足！需要 ${need} 金币`, 1.3);
      return true;
    }

    state.hero.gold -= need;
    best.paid = best.cost;
    SFX.pay(1);
    spawnFlyingCoin3D(state.hero.x, 1.4, state.hero.z, best.x, 0.2, best.z, false);
    completePad(best);
    return true;
  }

  webglWrap.addEventListener('pointerdown', e => {
    if (state.over || state.paused) return;
    // Click/tap a build pad to buy instantly when gold is enough.
    if (tryClickPad(e.clientX, e.clientY)) return;
    const r = shell.getBoundingClientRect();
    joy.active = true; joy.id = e.pointerId;
    joy.startX = e.clientX - r.left; joy.startY = e.clientY - r.top;
    joy.curX = joy.startX; joy.curY = joy.startY;
    joy.dx = 0; joy.dy = 0;
  });
  window.addEventListener('pointermove', e => {
    if (!joy.active || e.pointerId !== joy.id) return;
    const r = shell.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const dx = px - joy.startX, dy = py - joy.startY, dist = Math.hypot(dx, dy);
    if (dist > 4) {
      const cl = Math.min(dist, 46);
      joy.curX = joy.startX + (dx / dist) * cl; joy.curY = joy.startY + (dy / dist) * cl;
      joy.dx = dx / dist; joy.dy = dy / dist;
    } else { joy.curX = px; joy.curY = py; joy.dx = 0; joy.dy = 0; }
  });
  function resetJoystick() {
    joy.active = false;
    joy.id = null;
    joy.dx = 0;
    joy.dy = 0;
  }
  window.addEventListener('pointerup', e => {
    if (joy.active && e.pointerId === joy.id) resetJoystick();
  });
  window.addEventListener('pointercancel', resetJoystick);
  window.addEventListener('blur', () => {
    Object.keys(keys).forEach(code => { keys[code] = false; });
    resetJoystick();
  });

  // Mouse wheel / trackpad: zoom camera in and out.
  webglWrap.addEventListener('wheel', e => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? viewH : 1;
    const delta = (e.deltaY * unit) / 420;
    const boost = e.ctrlKey ? 1.7 : 1;
    camZoom = Math.max(CAM_ZOOM_MIN, Math.min(CAM_ZOOM_MAX, camZoom + delta * 0.55 * boost));
  }, { passive: false });

  skCleave.onclick = () => triggerCleave();
  skHorn.onclick = () => triggerHorn();
  if (btnNextWave) btnNextWave.onclick = () => skipWavePrep();

  function addCameraShake(amount = 0.35, dur = 0.18) {
    if (!state?.camera) return;
    state.camera.shake = Math.min(1.1, Math.max(state.camera.shake || 0, amount));
    state.camera.shakeDur = Math.max(state.camera.shakeDur || 0, dur);
  }

  function applyHeroRecoil(strength = 1) {
    const h = state?.hero;
    if (!h) return;
    // Rider lean on the saddle only — no mount kick / camera punch.
    h.recoil = Math.min(1.15, (h.recoil || 0) + 0.62 * strength);
  }

  function applyHeroRiderLean(amount) {
    const body = state?.hero?.gfx?.bodyGrp;
    if (!body) return;
    const mrig = body.userData.mountedRig;
    if (mrig?.rider && mrig.riderBase) {
      const b = mrig.riderBase;
      const lean = Math.min(1.15, Math.max(0, amount || 0));
      // Tip the archer back in the saddle; horse stays planted.
      mrig.rider.rotation.x = b.rotX - lean * 0.46;
      mrig.rider.position.set(b.x, b.y + lean * 0.04, b.z - lean * 0.12);
      body.rotation.x = 0;
      body.position.z = 0;
      return;
    }
    // Procedural fallback before the mounted GLB finishes loading.
    body.rotation.x = -amount * 0.2;
    body.position.z = -amount * 0.08;
  }

  function spawnFloatingText(x, y, z, text, color = '#fff4d8', size = 14) {
    if (!state?.floatingTexts) return;
    state.floatingTexts.push({
      x: x + (Math.random() - 0.5) * 0.4,
      y,
      z: z + (Math.random() - 0.5) * 0.3,
      text: String(text),
      color,
      size,
      life: 0.72,
      maxLife: 0.72,
      vy: 1.9
    });
    if (state.floatingTexts.length > 48) state.floatingTexts.shift();
  }

  function spawnExplosion3D(x, z, scale = 1) {
    spawnDust3D(x, z, Math.round(7 * scale));
    const flash = new THREE.Mesh(GEO.sphere1, MAT.fireFlash);
    flash.position.set(x, 0.55, z);
    flash.scale.setScalar(0.95 * scale);
    worldGroup.add(flash);
    state.particles.push({ x, y: 0.55, z, vx: 0, vy: 0.6, vz: 0, life: 0.22, maxLife: 0.22, mesh: flash, expandScale: 2.1 * scale });

    const core = new THREE.Mesh(GEO.sphere1, MAT.fireCore);
    core.position.set(x, 0.5, z);
    core.scale.setScalar(0.55 * scale);
    worldGroup.add(core);
    state.particles.push({ x, y: 0.5, z, vx: 0, vy: 0.4, vz: 0, life: 0.14, maxLife: 0.14, mesh: core, expandScale: 1.3 * scale });
  }

  function skipWavePrep() {
    if (!state || state.over || state.paused || state.waveState !== 'prep') return;
    const bonus = Math.max(2, Math.ceil(state.waveTimer) * 3);
    state.hero.gold += bonus;
    state.totalGoldEarned += bonus;
    SFX.coin(2);
    spawnFloatingText(state.hero.x, 2.6, state.hero.z, `+${bonus}G`, '#ffe08a', 17);
    startNextWave();
    showBanner(`提前开波！获得整备奖励 +${bonus} 金币`, 2.2);
    updateHUD();
  }

  function triggerCleave() {
    if (state.over || state.paused || state.hero.cleaveCd > 0) return;
    const h = state.hero;
    h.cleaveCd = h.cleaveMaxCd; h.cleaveFlash = 0.42;
    h.gfx.cleaveRing.rotation.z = h.rotY - Math.PI / 2;
    h.gfx.cleaveRing.visible = true;
    window.KingdomModels?.action(h.gfx.bodyGrp, 'volley');
    SFX.volley();
    applyHeroRecoil(1.55);
    const fx = Math.sin(h.rotY), fz = Math.cos(h.rotY);
    const fanHalf = 2 + (h.level >= 4 ? 1 : 0);
    for (let i = -fanHalf; i <= fanHalf; i++) {
      const ang = h.rotY + i * 0.2;
      const glbArrow = window.KingdomModels?.getArrowMesh(1.6);
      const arrow = glbArrow || new THREE.Mesh(GEO.heroArrow, MAT.ivory);
      arrow.position.set(h.x, 1.65, h.z);
      worldGroup.add(arrow);
      state.projectiles.push({
        kind: glbArrow ? 'hero-arrow-glb' : 'hero-arrow',
        x: h.x, y: 1.65, z: h.z,
        tx: h.x + Math.sin(ang) * 8.5, tz: h.z + Math.cos(ang) * 8.5,
        target: null, speed: 28, dmg: 0, mesh: arrow, trail: [{ x: h.x, y: 1.65, z: h.z }], trailColor: '#7ce1d3'
      });
    }
    const volleyDmg = 24 + state.wave * 2 + (h.level || 0) * 7;
    state.enemies.forEach(en => {
      const dx = en.x - h.x, dz = en.z - h.z, d = Math.hypot(dx, dz);
      const forward = (dx * fx + dz * fz) / Math.max(0.001, d);
      if (d < 8.4 && forward > 0.32) damageEnemy(en, volleyDmg, { color: '#7ce1d3', size: 16 });
    });
  }

  function triggerHorn() {
    if (state.over || state.paused || state.hero.hornCd > 0) return;
    state.hero.hornCd = state.hero.hornMaxCd; state.hero.buffTimer = 6.5;
    SFX.horn();
    showBanner('全军鼓舞：攻速与移速提升', 2.0);
  }

  function openTowerChoice(tower) {
    if (!tower || !tower.built || (tower.level || 1) >= 5) { closeTowerChoice(); return; }
    if (state.activeTowerChoice && state.activeTowerChoice.tower === tower && state.activeTowerChoice.level === tower.level) return;
    state.activeTowerChoice = { tower, level: tower.level };
    branchLayer.innerHTML = '';
    const nextLv = tower.level + 1;
    const b = towerBoosts(tower);
    const opts = [
      { type: 'arrow',  icon: 'arrow',     label: `连弩强化（Lv.${nextLv}，攻速/多重箭）`, short: `连弩 ${b.arrow}→${b.arrow + 1}`, cost: towerUpgradeCost(tower, 'arrow'),  dx: -62, dy: -48 },
      { type: 'cannon', icon: 'cannon',    label: `火炮强化（Lv.${nextLv}，范围轰炸）`,     short: `火炮 ${b.cannon}→${b.cannon + 1}`, cost: towerUpgradeCost(tower, 'cannon'), dx: 0,   dy: -78 },
      { type: 'ice',    icon: 'snowflake', label: `寒冰强化（Lv.${nextLv}，减速冻结）`,     short: `寒冰 ${b.ice}→${b.ice + 1}`,  cost: towerUpgradeCost(tower, 'ice'),    dx: 62,  dy: -48 }
    ];
    opts.forEach(o => {
      const btn = document.createElement('button');
      btn.className = 'branch-btn';
      btn.innerHTML = `<span class="b-ico">${iconSvg(o.icon)}</span><span class="b-name">${o.short}</span><span class="b-cost">${o.cost}</span>`;
      btn.setAttribute('aria-label', `${o.label}，${o.cost} 金币`);
      btn.title = o.label;
      btn.onclick = ev => {
        ev.stopPropagation();
        if (tower.level >= 5) { closeTowerChoice(); rebuildPads(); return; }
        const cost = towerUpgradeCost(tower, o.type);
        if (state.hero.gold < cost) {
          SFX.error();
          showBanner(`金币不足！升级需要 ${cost} 金币`, 1.3);
          return;
        }
        state.hero.gold -= cost;
        tower.level = Math.min(5, tower.level + 1);
        b[o.type] = (b[o.type] || 0) + 1;
        tower.type = o.type; // dominant visual & main projectile follow what you reinforced; previous boost effects still stack
        tower.maxHp = towerBaseMaxHp(tower.type, tower.level);
        tower.hp = tower.maxHp;
        createTowerMesh(tower);
        rebuildColliders();
        spawnDust3D(tower.x, tower.z, 14);
        SFX.build();
        showBanner(`炮塔升至 Lv.${tower.level}：${o.short}，效果叠加增强！`, 2.0);
        closeTowerChoice();
        rebuildPads();
      };
      o.el = btn;
      branchLayer.appendChild(btn);
    });
    state.activeTowerChoice.opts = opts;
  }

  function closeTowerChoice() {
    state.activeTowerChoice = null;
    branchLayer.innerHTML = '';
  }

  // ==================== COMBAT & SPAWNING ====================
  const LANE_BASE_X = { left: -18, center: 0, right: 18 };

  function pickSpawnLane(kind) {
    if (kind === 'boss' || kind === 'warlord') return 'center';
    if (kind === 'thief' || kind === 'wolf') {
      if (state.wave < 2) return 'center';
      return Math.random() < 0.75 ? (Math.random() < 0.5 ? 'left' : 'right') : 'center';
    }
    if (state.wave < 2) return Math.random() < 0.6 ? 'center' : (Math.random() < 0.5 ? 'left' : 'right');
    const roll = Math.random();
    if (roll < 0.32) return 'left';
    if (roll < 0.64) return 'right';
    return 'center';
  }

  function waveBossPlan(w, maxWaves) {
    if (w === maxWaves) {
      return [
        { kind: 'boss', lane: 'left' },
        { kind: 'boss', lane: 'center' },
        { kind: 'boss', lane: 'right' },
        { kind: 'warlord', lane: 'center' }
      ];
    }
    if (w > maxWaves) {
      const extra = w - maxWaves;
      const plan = [
        { kind: 'boss', lane: 'left' },
        { kind: 'boss', lane: 'center' },
        { kind: 'boss', lane: 'right' }
      ];
      if (extra % 2 === 1) plan.push({ kind: 'warlord', lane: 'center' });
      if (extra >= 2) plan.push({ kind: 'warlord', lane: extra % 2 ? 'left' : 'right' });
      if (extra >= 4) plan.push({ kind: 'warlord', lane: 'left' }, { kind: 'warlord', lane: 'right' });
      return plan;
    }
    switch (w) {
      case 3: return [{ kind: 'warlord', lane: 'center' }];
      case 4: return [{ kind: 'warlord', lane: w % 2 ? 'left' : 'right' }];
      case 5: return [{ kind: 'boss', lane: 'center' }];
      case 6: return [{ kind: 'warlord', lane: 'left' }, { kind: 'warlord', lane: 'right' }];
      case 7: return [{ kind: 'boss', lane: 'center' }, { kind: 'warlord', lane: 'left' }];
      case 8: return [{ kind: 'warlord', lane: 'left' }, { kind: 'warlord', lane: 'center' }, { kind: 'warlord', lane: 'right' }];
      case 9: return [{ kind: 'boss', lane: 'left' }, { kind: 'boss', lane: 'right' }];
      default: return [];
    }
  }

  function startNextWave() {
    state.wave++;
    state.waveState = 'combat';
    SFX.waveStart();
    const w = state.wave;
    const bossPlan = waveBossPlan(w, state.maxWaves);

    // Bigger rosters each wave
    const regulars = [];
    for (let i = 0; i < 14 + w * 4; i++) regulars.push('grunt');
    if (w >= 2) for (let i = 0; i < Math.floor(w / 2) + 2; i++) regulars.push('wolf');
    if (w >= 3) for (let i = 0; i < Math.floor(w / 2) + 1; i++) regulars.push('giant');
    if (w >= 2 && w % 2 === 0) for (let i = 0; i < 2; i++) regulars.push('thief');
    if (w >= 6) for (let i = 0; i < 2; i++) regulars.push('thief');
    else if (w >= 3) regulars.push('thief');

    // Shuffle lightly so batches mix grunts with tougher units, then deal round-robin to lanes
    for (let i = regulars.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [regulars[i], regulars[j]] = [regulars[j], regulars[i]];
    }
    const laneLists = { left: [], center: [], right: [] };
    regulars.forEach(kind => laneLists[pickSpawnLane(kind)].push(kind));

    const q = bossPlan.map(b => ({ kind: b.kind, lane: b.lane }));
    let remaining = regulars.length;
    const order = ['left', 'center', 'right'];
    while (remaining > 0) {
      for (const lane of order) {
        const list = laneLists[lane];
        if (list.length) { q.push({ kind: list.shift(), lane }); remaining--; }
      }
    }
    state.spawnQueue = q; state.spawnTimer = 0.2;

    const hasBigBoss = bossPlan.some(b => b.kind === 'boss');
    const hasWarlord = bossPlan.some(b => b.kind === 'warlord');
    if (state.endless && w > state.maxWaves) showBanner(`无尽挑战第 ${w} 波：敌军更强，继续死守！`, 2.8);
    else if (w === state.maxWaves) showBanner(`最终波：三路大 Boss 齐攻，全军死守！`, 3.2);
    else if (hasBigBoss) showBanner(`第 ${w} 波：大型 Boss 降临，带领军团强攻！`, 3.0);
    else if (hasWarlord) showBanner(`第 ${w} 波：统领 Boss 率方阵来袭`, 2.8);
    else if (w === 2) showBanner('侧翼门户开启，注意左右增援', 2.4);
    else showBanner(`第 ${w} 波：敌军大部队列队进攻`, 2.0);
  }

  function spawnEnemy(kind, forcedLane, formOffset = 0) {
    const lane = forcedLane || pickSpawnLane(kind);
    const portal = PORTALS[lane];
    const x = portal.x + formOffset;
    const z = portal.z + (Math.random() - 0.5) * 0.35;
    const laneX = LANE_BASE_X[lane];
    const curvePhase = Math.random() * Math.PI * 2;
    const wS = 1.1 + (state.wave - 1) * 0.12;
    const cfg = {
      grunt:   { hp: 36 * wS,          spd: 2.7,  dmg: 8,  rng: 1.0,  rate: 0.9,  rew: 3,   elite: false },
      wolf:    { hp: 30 * wS,          spd: 4.4,  dmg: 7,  rng: 0.95, rate: 0.7,  rew: 3,   elite: false },
      giant:   { hp: 220 * wS,         spd: 1.8,  dmg: 20, rng: 1.25, rate: 1.4,  rew: 10,  elite: true },
      thief:   { hp: 80 * wS,          spd: 4.8,  dmg: 5,  rng: 0.9,  rate: 0.8,  rew: 12,  elite: true },
      warlord: { hp: 360 + state.wave * 32, spd: 2.1, dmg: 26, rng: 1.4, rate: 1.2, rew: 20, elite: true },
      boss:    { hp: 900 + state.wave * 60, spd: 1.65, dmg: 38, rng: 1.7, rate: 1.45, rew: 40, elite: true }
    }[kind];
    state.enemies.push({
      kind, lane, laneX, laneRoadX: LANE_BASE_X[lane], formOffset, passedRally: false,
      x, z, hp: cfg.hp, maxHp: cfg.hp, speed: cfg.spd, dmg: cfg.dmg,
      range: cfg.rng, atkRate: cfg.rate, reward: cfg.rew, elite: cfg.elite,
      cd: 0, flash: 0, chill: 0, laneOffset: laneX,
      curvePhase,
      curveAmp: kind === 'boss' || kind === 'warlord' ? 0.04 : 0.08,
      mesh: createUnitMesh(kind, false)
    });
  }

  const MAX_ALLIES = 24;
  function spawnAlly(b) {
    const hp = 65 + (b.level - 1) * 35;
    const laneKey = (b.yard === 'left' || b.yard === 'leftFront') ? 'left'
      : (b.yard === 'right' || b.yard === 'rightFront') ? 'right' : 'center';

    // Pick lowest free formation slot owned by this barracks so ranks self-heal without holes.
    const used = new Set();
    for (let i = 0; i < state.allies.length; i++) {
      const a = state.allies[i];
      if (a.barracksId === b.id) used.add(a.slotIndex);
    }
    let slot = 0;
    while (used.has(slot) && slot < 32) slot++;

    const col = (slot % 3) - 1;
    const row = Math.floor(slot / 3);
    const laneBaseX = LANE_BASE_X[laneKey];
    // Front rank (row 0) closest to portals (z larger); neat 3-wide ranks spaced 1.4 units apart.
    const rallyX = laneBaseX + col * 1.4;
    const rallyZ = 15.5 - row * 1.4;

    state.allies.push({
      barracksId: b.id, slotIndex: slot, canPassGate: true,
      x: b.x + (col * 0.45), z: b.z + 1.2,
      hp, maxHp: hp, dmg: 16 + (b.level - 1) * 9, speed: 4.6, cd: 0, flash: 0,
      laneOffset: rallyX, yard: b.yard, laneKey, rallyX, rallyZ,
      curvePhase: 0,
      mesh: createUnitMesh('ally', true)
    });
  }

  function spawnFallenCorpse(mesh, x, z, isAlly = false) {
    if (!mesh) return;
    // Restore base material before death animation so corpses do not stay frozen white/ice.
    mesh.traverse(c => {
      if (c.isMesh && c.userData.baseMaterial) c.material = c.userData.baseMaterial;
    });
    if (mesh.userData.aura) mesh.userData.aura.visible = false;
    const dur = window.KingdomModels?.die?.(mesh) || 0;
    if (dur > 0) {
      state.corpses.push({ x, z, life: Math.max(1.2, dur + 0.6), maxLife: Math.max(1.2, dur + 0.6), smokeT: 0.25, mesh, animated: true, isAlly });
    } else {
      window.KingdomModels?.retire(mesh);
      window.KingdomModels?.disposeGeometries?.(mesh);
      worldGroup.remove(mesh);
      spawnDust3D(x, z, 6);
    }
  }

  function damageHero(dmg) {
    const hero = state.hero;
    if (!hero || hero.hp <= 0) return;
    hero.hp = Math.max(0, hero.hp - dmg);
    hero.hurtFlash = 0.18;
    spawnFloatingText(hero.x, 2.5, hero.z, `-${Math.round(dmg)}`, '#ff7b7b', 15);
    addCameraShake(0.22, 0.12);
    if (hero.hp <= 0) {
      hero.hp = 0;
      endGame(false);
    }
  }

  function damageEnemy(en, dmg, opts = {}) {
    if (!en || en.dead) return;
    en.hp -= dmg; en.flash = 0.12;
    const showDmg = Math.max(1, Math.round(dmg));
    const yOff = en.kind === 'boss' ? 3.1 : en.kind === 'warlord' ? 2.5 : en.kind === 'giant' ? 2.2 : 1.75;
    spawnFloatingText(en.x, yOff, en.z, `-${showDmg}`, opts.color || (showDmg >= 45 ? '#ffe08a' : '#fff4d8'), opts.size || (showDmg >= 45 ? 16 : 13));
    if (en.hp <= 0 && !en.dead) {
      en.dead = true; state.kills++;
      if (en.kind === 'boss' || en.kind === 'warlord') addCameraShake(0.5, 0.24);
      spawnFallenCorpse(en.mesh, en.x, en.z, false);
      SFX.kill();
      // Drop physical 1-gold coins that scatter on the ground for the player to pick up one by one.
      const cnt = Math.max(1, Math.min(40, Math.round(en.reward)));
      const baseVal = en.reward >= cnt * 2 ? 2 : 1;
      const totalVal = baseVal * cnt;
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * Math.PI * 2 + Math.random() * 0.5, d = 0.3 + Math.random() * 0.6;
        const cm = new THREE.Mesh(GEO.coin, GEO.coinMats);
        const cx = en.x + Math.cos(a) * d, cz = en.z + Math.sin(a) * d;
        cm.position.set(cx, 0.25, cz); cm.castShadow = true;
        worldGroup.add(cm);
        state.coins.push({
          x: cx, z: cz, val: baseVal,
          vx: Math.cos(a) * (2.2 + Math.random() * 2.4),
          vz: Math.sin(a) * (2.2 + Math.random() * 2.4),
          pop: 1, mesh: cm
        });
      }
      // Bound uncollected ground coins by retiring oldest if the field gets flooded.
      while (state.coins.length > 420) {
        const old = state.coins.shift();
        if (old?.mesh) worldGroup.remove(old.mesh);
      }
    }
  }

  function spawnDust3D(x, z, count = 8) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1.2 + Math.random() * 2.2;
      const m = new THREE.Mesh(GEO.sphere1, MAT.smoke);
      m.scale.setScalar(0.35); m.position.set(x, 0.3, z);
      worldGroup.add(m);
      state.particles.push({ x, y: 0.3, z, vx: Math.cos(a) * sp, vy: 1.8, vz: Math.sin(a) * sp, life: 0.45, maxLife: 0.45, mesh: m });
    }
  }

  function spawnFlyingCoin3D(sx, sy, sz, tx, ty, tz, followHero = false, onArrive = null, dur = 0.22) {
    const m = new THREE.Mesh(GEO.coin, GEO.coinMats);
    m.position.set(sx, sy, sz);
    m.scale.setScalar(1.05);
    worldGroup.add(m);
    state.flyingCoins.push({ sx, sy, sz, tx, ty, tz, t: 0, dur, followHero, onArrive, mesh: m });
  }

  // ==================== UPDATE LOOP ====================
  function update(dt) {
    if (state.over || state.paused) return;
    state.time += dt;
    if (state.bannerTimer > 0) {
      state.bannerTimer -= dt;
      if (state.bannerTimer <= 0) bannerEl.classList.remove('show');
    }

    // Ambient animations
    animFlags.forEach((f, i) => {
      f.rotation.y = Math.sin(state.time * 2.2 + i) * 0.35;
    });
    portalPulses.forEach((portalPulse, i) => {
      portalPulse.t += dt;
      const s = 1 + Math.sin(portalPulse.t * 3 + i) * 0.08;
      portalPulse.ring.scale.setScalar(s);
      portalPulse.glow.material.opacity = 0.22 + Math.sin(portalPulse.t * 2.5 + i) * 0.12;
    });
    if (state.hero.gfx.halo) {
      state.hero.gfx.halo.material.opacity = 0.65 + Math.sin(state.time * 3) * 0.2;
      state.hero.gfx.halo.rotation.z = state.time * 0.4;
    }

    const h = state.hero;
    if (h.cleaveCd > 0) h.cleaveCd = Math.max(0, h.cleaveCd - dt);
    if (h.cleaveFlash > 0) {
      h.cleaveFlash = Math.max(0, h.cleaveFlash - dt);
      h.gfx.cleaveRing.scale.setScalar(1.1 - h.cleaveFlash * 0.4);
      if (h.cleaveFlash <= 0) { h.gfx.cleaveRing.visible = false; h.gfx.volleyArrow.visible = false; }
    }
    h.gfx.shotCd = Math.max(0, h.gfx.shotCd - dt);
    h.gfx.shotFlash = Math.max(0, h.gfx.shotFlash - dt);
    if (h.recoil > 0) h.recoil = Math.max(0, h.recoil - dt * 4.4);
    if (h.hurtFlash > 0) h.hurtFlash = Math.max(0, h.hurtFlash - dt);
    if (h.hornCd > 0) h.hornCd = Math.max(0, h.hornCd - dt);
    if (h.buffTimer > 0) h.buffTimer = Math.max(0, h.buffTimer - dt);
    h.gfx.buffRing.visible = h.buffTimer > 0;

    let ix = joy.dx, iz = joy.dy;
    if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) ix += 1;
    if (keys['KeyW'] || keys['ArrowUp']) iz -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) iz += 1;
    const ilen = Math.hypot(ix, iz);
    if (ilen > 0.05) {
      ix /= Math.max(1, ilen); iz /= Math.max(1, ilen);
      const spd = h.speed * (h.buffTimer > 0 ? 1.25 : 1);
      h.vx = ix * spd; h.vz = iz * spd;
      moveWithCollision(h, h.vx * dt, h.vz * dt, 0.48, true);
      h.rotY = Math.atan2(ix, iz);
      h.anim += dt * 14;
    } else { h.vx = 0; h.vz = 0; }

    h.gfx.root.position.set(h.x, 0, h.z);
    h.gfx.bodyGrp.rotation.y = h.rotY;
    const recoilAmt = h.recoil || 0;
    applyHeroRiderLean(recoilAmt);
    if (h.gfx.bodyGrp.userData.mountedRig || h.gfx.bodyGrp.userData.glbRig) {
      h.gfx.bodyGrp.position.y = 0;
      window.KingdomModels?.update(h.gfx.bodyGrp, dt, ilen > 0.05);
    } else {
      h.gfx.bodyGrp.position.y = (ilen > 0.05 ? Math.abs(Math.sin(h.anim)) * 0.09 : Math.sin(state.time * 2) * 0.018);
    }
    h.gfx.volleyArrow.visible = h.cleaveFlash > 0;
    h.gfx.stackGrp.position.set(0.64, 1.08 + h.gfx.bodyGrp.position.y, -0.38);

    // Keep stacking taller with every bit of gold (no cap); height follows count, sway scales gently and stays bounded.
    const visCoins = Math.ceil(h.gold / 3);
    h.gfx.stack.sync(visCoins);
    h.lagX += (-h.vx * 0.02 - h.lagX) * Math.min(1, dt * 10);
    h.lagZ += (-h.vz * 0.02 - h.lagZ) * Math.min(1, dt * 10);
    const swayMul = Math.min(5.5, 1 + Math.sqrt(visCoins) * 0.12);
    h.gfx.stackGrp.rotation.z = -0.08 - h.lagX * swayMul;
    h.gfx.stackGrp.rotation.x = h.lagZ * swayMul;

    // Lush isometric-ish camera — wider desktop aspect pulls back; wheel zoom scales distance.
    state.camera.x += (h.x - state.camera.x) * Math.min(1, dt * 6.5);
    state.camera.z += (h.z - state.camera.z) * Math.min(1, dt * 6.5);
    let shakeX = 0, shakeY = 0;
    if (state.camera.shake > 0.001) {
      const mag = state.camera.shake;
      shakeX = (Math.random() - 0.5) * 2 * mag;
      shakeY = (Math.random() - 0.5) * 1.4 * mag;
      const decay = state.camera.shakeDur > 0 ? dt / state.camera.shakeDur : dt * 6;
      state.camera.shake = Math.max(0, state.camera.shake - mag * Math.min(1, decay * 2.2));
      if (state.camera.shake < 0.01) state.camera.shake = 0;
    }
    camZoomSmooth += (camZoom - camZoomSmooth) * Math.min(1, dt * 12);
    const aspect = viewW / Math.max(1, viewH);
    const wide = aspect >= 1.15;
    const ultra = aspect >= 1.45;
    const z = camZoomSmooth;
    const camY = (ultra ? 28.5 : wide ? 26.2 : 20.5) * z;
    const camBack = (ultra ? 31.5 : wide ? 29.0 : 22.5) * z;
    const camSide = wide ? 0.2 : 1.4;
    camera.position.set(state.camera.x + camSide + shakeX, camY + shakeY, state.camera.z + camBack);
    camera.lookAt(state.camera.x + shakeX * 0.4, 1.1 + shakeY * 0.3, state.camera.z - (wide ? 0.8 : 2.2));
    dirLight.position.set(state.camera.x + (wide ? 20 : 14), 30, state.camera.z + 10);
    dirLight.target.position.set(state.camera.x, 0, state.camera.z);

    // The archer holds a defensive lane and fires at the nearest visible threat.
    if (h.gfx.shotCd <= 0 && state.enemies.length) {
      const heroRange = 12.5 + (h.level || 0) * 0.9;
      const candidates = [];
      state.enemies.forEach(en => {
        if (en.dead) return;
        const d = Math.hypot(en.x - h.x, en.z - h.z);
        if (d < heroRange) candidates.push({ en, d });
      });
      if (candidates.length) {
        candidates.sort((a, b) => a.d - b.d);
        const target = candidates[0].en;
        const rateMul = Math.max(0.65, 1 - (h.level || 0) * 0.08);
        h.gfx.shotCd = (h.buffTimer > 0 ? 0.28 : 0.4) * rateMul;
        h.gfx.shotFlash = 0.14;
        const dx = target.x - h.x, dz = target.z - h.z;
        h.rotY = Math.atan2(dx, dz);
        window.KingdomModels?.action(h.gfx.bodyGrp, 'shoot');
        const shots = 1 + ((h.level || 0) >= 2 ? 1 : 0) + ((h.level || 0) >= 4 ? 1 : 0);
        // ~half a grunt so two shots drop one; scales with wave HP growth.
        const arrowDmg = 20 + state.wave * 2 + (h.level || 0) * 3;
        for (let s = 0; s < shots; s++) {
          const shotTarget = candidates[s % candidates.length].en;
          const glbArrow = window.KingdomModels?.getArrowMesh(1.6);
          const arrow = glbArrow || new THREE.Mesh(GEO.heroArrow, MAT.ivory);
          arrow.position.set(h.x, 1.65, h.z);
          worldGroup.add(arrow);
          state.projectiles.push({
            kind: glbArrow ? 'hero-arrow-glb' : 'hero-arrow',
            x: h.x, y: 1.65, z: h.z, tx: shotTarget.x, tz: shotTarget.z, target: shotTarget,
            speed: 48, dmg: arrowDmg, mesh: arrow, heroShot: true,
            trail: [{ x: h.x, y: 1.65, z: h.z }],
            trailColor: h.buffTimer > 0 ? '#ffe08a' : '#fff4d8'
          });
        }
        applyHeroRecoil(0.75 + shots * 0.18);
        SFX.shoot();
      }
    }

    state.coinChainTimer = Math.max(0, (state.coinChainTimer || 0) - dt);
    const awardOneGold = (amount, tableOrGround) => {
      h.gold += amount; state.totalGoldEarned += amount;
      state.coinChain = (state.coinChainTimer > 0 ? (state.coinChain || 0) + 1 : 0);
      state.coinChainTimer = 0.45;
      SFX.coinStep(state.coinChain);
    };

    state.mines.forEach(m => {
      if (!m.unlocked) return;
      // Production: one gold coin at a time, slower interval, coin flies from mine mouth to table.
      m.timer += dt * (m.miner ? 1.45 : 1);
      const iv = Math.max(1.1, m.rate - (m.level - 1) * 0.38);
      const cap = m.maxStore + (m.level - 1) * 50;
      if (m.timer >= iv) {
        m.timer = 0;
        if (m.stored + (m.inFlight || 0) < cap) {
          m.inFlight = (m.inFlight || 0) + 1;
          spawnFlyingCoin3D(m.x, 1.35, m.z + 0.8, m.tableX + (Math.random() - 0.5) * 0.3, 1.0, m.tableZ + (Math.random() - 0.5) * 0.2, false, () => {
            if (state.mines.indexOf(m) === -1) return;
            m.inFlight = Math.max(0, (m.inFlight || 1) - 1);
            m.stored += 1;
            SFX.mineTick();
          }, 0.42);
        }
      }
      m.gfx.tableStack.sync(m.stored);

      // Pickup from table: one coin peeled off at a time, flying to hero and counting on arrival.
      m.collectCd = Math.max(0, (m.collectCd || 0) - dt);
      if (m.stored > 0 && m.collectCd <= 0 && Math.hypot(h.x - m.tableX, h.z - m.tableZ) < 2.8) {
        m.collectCd = 0.045;
        m.stored -= 1;
        const stackH = 1.0 + Math.floor(m.stored / 9) * 0.095;
        spawnFlyingCoin3D(m.tableX, stackH, m.tableZ, h.x, 1.35, h.z, true, () => {
          awardOneGold(1, 'table');
        }, 0.12);
      }
    });

    // Ground loot: magnet in nearby coins, then peel them into the hero quickly.
    h.coinPickupCd = Math.max(0, (h.coinPickupCd || 0) - dt);
    for (let i = state.coins.length - 1; i >= 0; i--) {
      const c = state.coins[i];
      c.pop = Math.max(0, c.pop - dt * 2.5);
      if (c.vx || c.vz) {
        c.x += (c.vx || 0) * dt; c.z += (c.vz || 0) * dt;
        const damp = Math.max(0, 1 - dt * 7);
        c.vx *= damp; c.vz *= damp;
        if (Math.abs(c.vx) < 0.05) c.vx = 0;
        if (Math.abs(c.vz) < 0.05) c.vz = 0;
      }
      c.mesh.rotation.y += dt * 2.6;
      c.mesh.rotation.x = 0.5 + Math.sin(state.time * 2.5 + i) * 0.12;
      const d = Math.hypot(h.x - c.x, h.z - c.z);
      if (d < 3.0 && d > 0.01) {
        const pull = 10.5 * dt;
        c.x += ((h.x - c.x) / d) * Math.min(d, pull);
        c.z += ((h.z - c.z) / d) * Math.min(d, pull);
      }
      if (d < 1.15 && h.coinPickupCd <= 0) {
        h.coinPickupCd = 0.03; // quick sequential pickup chain
        const cx = c.x, cz = c.z, val = c.val;
        worldGroup.remove(c.mesh);
        state.coins.splice(i, 1);
        spawnFlyingCoin3D(cx, 0.45, cz, h.x, 1.35, h.z, true, () => {
          awardOneGold(val, 'ground');
        }, 0.1);
        continue;
      }
      c.mesh.position.set(c.x, 0.28 + c.pop * 0.35, c.z);
    }

    state.workers.forEach(w => {
      const prevX = w.x, prevZ = w.z;
      if (w.type === 'miner') {
        const m = state.mines.find(mm => mm.id === w.mineId);
        const ph = Math.sin(state.time * 2.5);
        w.x = m.x + (m.tableX - m.x) * (0.35 + ph * 0.15);
        w.z = m.z + (m.tableZ - m.z) * (0.35 + ph * 0.15) + 0.8;
      } else {
        if (w.gold < 25) {
          let tc = null, bd = 999;
          state.coins.forEach(c => { const d = Math.hypot(c.x - w.x, c.z - w.z); if (d < bd) { bd = d; tc = c; } });
          if (tc) {
            moveTowardsXZ(w, tc.x, tc.z, 5.8, dt, w.mesh);
            if (bd < 0.8) { w.gold += tc.val; worldGroup.remove(tc.mesh); state.coins.splice(state.coins.indexOf(tc), 1); }
          } else {
            let bt = null, ms = 5;
            state.mines.forEach(m => { if (m.unlocked && m.stored > ms) { ms = m.stored; bt = m; } });
            if (bt) {
              moveTowardsXZ(w, bt.tableX, bt.tableZ, 5.8, dt, w.mesh);
              if (Math.hypot(bt.tableX - w.x, bt.tableZ - w.z) < 1.1) {
                const tk = Math.min(bt.stored, 25 - w.gold); bt.stored -= tk; w.gold += tk;
              }
            } else if (w.gold > 0) deliverToHero3D(w, dt);
            else moveTowardsXZ(w, w.offset, -13.2, 4.0, dt, w.mesh);
          }
        } else deliverToHero3D(w, dt);
      }
      const moved = Math.hypot(w.x - prevX, w.z - prevZ);
      if (moved > 1e-4) w.mesh.rotation.y = Math.atan2(w.x - prevX, w.z - prevZ);
      w.mesh.position.set(w.x, 0, w.z);
      window.KingdomModels?.update(w.mesh, dt, moved > 0.001);
    });

    // Pads are click-to-buy only; rings just pulse as hover/near hints.
    let onBranchPad = false;
    for (let i = state.pads.length - 1; i >= 0; i--) {
      const p = state.pads[i];
      if (!p || !p.ring) continue;
      const distPad = Math.hypot(h.x - p.x, h.z - p.z);
      const near = distPad < 2.4;
      if (near && p.kind === 'tower_branch') onBranchPad = true;
      p.ring.visible = near;
      if (near) {
        const pulse = 0.95 + Math.sin(state.time * 6 + i) * 0.08;
        p.ring.scale.setScalar(pulse);
      }
    }
    if (!onBranchPad && state.activeTowerChoice) closeTowerChoice();

    state.barracks.forEach(b => {
      if (!b.unlocked) return;
      b.timer += dt * (h.buffTimer > 0 ? 1.3 : 1);
      if (b.timer >= b.interval) {
        let owned = 0;
        for (let i = 0; i < state.allies.length; i++) if (state.allies[i].barracksId === b.id) owned++;
        const perBarracksCap = 6 + (b.level - 1) * 2;
        if (state.allies.length >= MAX_ALLIES || owned >= perBarracksCap) {
          b.timer = b.interval; // 编制已满，暂不继续刷兵；有空缺时立即补充
        } else {
          b.timer = 0;
          spawnAlly(b);
        }
      }
    });

    if (state.waveState === 'prep') {
      state.waveTimer -= dt;
      if (state.waveTimer <= 0) startNextWave();
    } else {
      if (state.spawnQueue.length > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          // Spawn neat rows of up to 3 from the same lane at high frequency.
          const batchLane = state.spawnQueue[0].lane;
          const batch = [];
          for (let i = 0; i < state.spawnQueue.length && batch.length < 3; i++) {
            if (state.spawnQueue[i].lane === batchLane) {
              batch.push(state.spawnQueue[i]);
              state.spawnQueue.splice(i, 1);
              i--;
            }
          }
          batch.forEach((item, idx) => {
            const colOffset = (idx - (batch.length - 1) / 2) * 1.3;
            spawnEnemy(item.kind, item.lane, colOffset);
          });
          state.spawnTimer = 0.45;
        }
      } else if (state.enemies.length === 0) {
        if (state.wave >= state.maxWaves && !state.endless) endGame(true);
        else {
          state.waveState = 'prep'; state.waveTimer = 8;
          SFX.waveClear();
          const waveLabel = state.endless ? `无尽第 ${state.wave} 波` : `第 ${state.wave} 波`;
          showBanner(`${waveLabel}已击退，整备领地（靠近受损塔/围栏自动修理）`, 2.6);
        }
      }
    }

    if (state.waveState === 'combat' && state.spawnQueue.length === 0 && state.enemies.length > 0) {
      if (state.lastCombatKills !== state.kills) { state.lastCombatKills = state.kills; state.combatIdle = 0; }
      else {
        state.combatIdle = (state.combatIdle || 0) + dt;
        if (state.combatIdle > 28) {
          // Safety net: never let a wave stall forever on a stuck/immobile straggler.
          state.combatIdle = 0;
          state.enemies.forEach((en, idx) => {
            const lx = en.laneRoadX || 0;
            en.x = lx + ((idx % 3) - 1) * 1.5; en.z = 12 + Math.floor(idx / 3) * 1.2;
            en.navPath = null; en.navTimer = 0; en.passedRally = true;
          });
        }
      }
    } else { state.combatIdle = 0; state.lastCombatKills = state.kills; }

    state.towers.forEach(t => {
      if (!t.built || t.hp <= 0) return;
      if (t.type === 'bunker') return;
      const b = towerBoosts(t);
      const primary = t.type === 'cannon' || t.type === 'ice' ? t.type : 'arrow';
      const baseCd = primary === 'cannon' ? 1.35 : primary === 'ice' ? 1.05 : 0.75;
      const cdMax = baseCd * Math.max(0.42, 1 - (b.arrow || 0) * 0.1);
      t.cd -= dt * (h.buffTimer > 0 ? 1.4 : 1);
      if (t.cd <= 0) {
        const range = (primary === 'cannon' ? 11.4 : 11.0) + (t.level - 1) * 0.7;
        // Pick up to `shots` distinct targets in range so multi-shot hits multiple enemies in a crowd.
        const shots = 1 + (b.arrow >= 2 ? 1 : 0) + (b.arrow >= 4 ? 1 : 0);
        const candidates = [];
        state.enemies.forEach(en => {
          if (en.dead) return;
          const d = Math.hypot(en.x - t.x, en.z - t.z);
          if (d <= range) candidates.push({ en, d });
        });
        if (candidates.length) {
          candidates.sort((a, b) => a.d - b.d);
          t.cd = cdMax;
          const dmg = primary === 'cannon' ? 22 + t.level * 5 + b.cannon * 9
            : primary === 'ice' ? 13 + t.level * 3 + b.ice * 5
            : 15 + t.level * 4 + b.arrow * 4;
          const splash = Math.max(
            primary === 'cannon' ? 2.1 + b.cannon * 0.5 + t.level * 0.12 : 0,
            b.cannon * 0.9
          );
          const chillTime = primary === 'ice' || b.ice > 0 ? 2.0 + b.ice * 0.45 : 0;
          const chillSlow = Math.max(0.34, 0.55 - (b.ice || 0) * 0.04);
          for (let i = 0; i < shots; i++) {
            const target = candidates[i % candidates.length].en;
            let pm;
            if (primary === 'cannon') { pm = new THREE.Mesh(GEO.projBall, MAT.cannonBall); pm.scale.setScalar(1 + b.cannon * 0.1 + (t.level - 1) * 0.05); }
            else if (primary === 'ice') { pm = new THREE.Mesh(GEO.projIce, MAT.iceShard); pm.scale.setScalar(1 + b.ice * 0.08 + (t.level - 1) * 0.04); }
            else pm = new THREE.Mesh(GEO.projArrow, MAT.arrow);
            const startY = 2.4 + (t.level - 1) * 0.22;
            pm.position.set(t.x, startY, t.z);
            worldGroup.add(pm);
            state.projectiles.push({
              kind: primary, isTower: true,
              x: t.x, y: startY, z: t.z, tx: target.x, tz: target.z, target,
              speed: primary === 'cannon' ? 14 : 21,
              dmg, splash, chillTime, chillSlow,
              impactSfx: primary === 'cannon' ? 'cannon' : primary === 'ice' ? 'ice' : 'hit',
              mesh: pm,
              trail: [{ x: t.x, y: startY, z: t.z }],
              trailColor: primary === 'cannon' ? '#ffb35c' : primary === 'ice' ? '#7ce1d3' : '#ffe8a3'
            });
          }
        }
      }
    });

    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const pr = state.projectiles[i];
      if (pr.target && !pr.target.dead && (pr.target.hp === undefined || pr.target.hp > 0)) { pr.tx = pr.target.x; pr.tz = pr.target.z; }
      const dx = pr.tx - pr.x, dy = (pr.enemyShot ? 1.1 : 0.6) - pr.y, dz = pr.tz - pr.z;
      const dist = Math.hypot(dx, dy, dz);
      const hitR = pr.heroShot ? 1.25 : 0.65;
      if (dist < hitR) {
        const splash = pr.splash || 0;
        if (pr.enemyShot) {
          SFX.hit();
          spawnDust3D(pr.tx, pr.tz, 3);
          if (pr.tType === 'hero') damageHero(pr.dmg);
          else if (pr.tType === 'ally' && pr.target && pr.target.hp > 0) { pr.target.hp -= pr.dmg; pr.target.flash = 0.12; }
          else if (pr.tType === 'tower' && pr.target && pr.target.built) damageTower(pr.target, pr.dmg);
          else if (pr.tType === 'keep') { state.keep.hp -= pr.dmg; if (state.keep.hp <= 0) { state.keep.hp = 0; endGame(false); } }
        } else if (pr.isTower) {
          if (pr.impactSfx === 'cannon') SFX.cannon(); else if (pr.impactSfx === 'ice') SFX.ice(); else SFX.hit();
          const dmgOpts = pr.kind === 'cannon' ? { color: '#ffad5a', size: 15 } : pr.kind === 'ice' ? { color: '#7ce1d3', size: 14 } : {};
          if (splash > 0.2) {
            state.enemies.forEach(en => {
              if (Math.hypot(en.x - pr.tx, en.z - pr.tz) <= splash) {
                damageEnemy(en, pr.dmg, dmgOpts);
                if (pr.chillTime) { en.chill = Math.max(en.chill, pr.chillTime); en.chillSlow = pr.chillSlow; }
              }
            });
            if (pr.kind === 'cannon') {
              spawnExplosion3D(pr.tx, pr.tz, 0.9 + splash * 0.14);
              addCameraShake(Math.min(0.45, 0.22 + splash * 0.05), 0.18);
            } else {
              spawnDust3D(pr.tx, pr.tz, 4);
            }
            const ringMat = pr.kind === 'ice' || (pr.chillTime && pr.kind !== 'cannon') ? MAT.iceShard : MAT.goldCoin;
            const ring = new THREE.Mesh(GEO.ring, ringMat);
            ring.position.set(pr.tx, 0.14, pr.tz);
            ring.scale.setScalar(splash * 0.85);
            worldGroup.add(ring);
            state.particles.push({ x: pr.tx, y: 0.14, z: pr.tz, vx: 0, vy: 0, vz: 0, life: 0.28, maxLife: 0.28, mesh: ring, staticRing: true });
          } else {
            if (pr.target && !pr.target.dead) {
              damageEnemy(pr.target, pr.dmg, dmgOpts);
              if (pr.chillTime) { pr.target.chill = Math.max(pr.target.chill, pr.chillTime); pr.target.chillSlow = pr.chillSlow; }
            } else {
              state.enemies.forEach(en => { if (Math.hypot(en.x - pr.tx, en.z - pr.tz) <= 0.9) damageEnemy(en, pr.dmg, dmgOpts); });
            }
          }
        } else if (pr.kind === 'cannon') {
          SFX.cannon();
          spawnExplosion3D(pr.tx, pr.tz, 1.1);
          addCameraShake(0.32, 0.18);
          state.enemies.forEach(en => { if (Math.hypot(en.x - pr.tx, en.z - pr.tz) <= 3.0) damageEnemy(en, pr.dmg, { color: '#ffad5a', size: 15 }); });
        } else if (pr.kind === 'ice') {
          SFX.ice();
          state.enemies.forEach(en => { if (Math.hypot(en.x - pr.tx, en.z - pr.tz) <= 3.1) { damageEnemy(en, pr.dmg, { color: '#7ce1d3', size: 14 }); en.chill = 2.4; } });
          const ring = new THREE.Mesh(GEO.ring, MAT.iceShard);
          ring.position.set(pr.tx, 0.15, pr.tz); ring.scale.setScalar(2.8);
          worldGroup.add(ring);
          state.particles.push({ x: pr.tx, y: 0.15, z: pr.tz, vx: 0, vy: 0, vz: 0, life: 0.25, maxLife: 0.25, mesh: ring, staticRing: true });
        } else if (pr.heroShot || pr.kind === 'hero-arrow' || pr.kind === 'hero-arrow-glb') {
          // Always resolve hero shots: prefer locked target, else nearest grunt at impact.
          if (pr.dmg > 0) {
            SFX.hit();
            if (pr.target && !pr.target.dead) {
              damageEnemy(pr.target, pr.dmg);
            } else {
              let best = null, bd = 1.8;
              state.enemies.forEach(en => {
                if (en.dead) return;
                const d = Math.hypot(en.x - pr.tx, en.z - pr.tz);
                if (d < bd) { bd = d; best = en; }
              });
              if (best) damageEnemy(best, pr.dmg);
            }
          }
        } else if (pr.target && !pr.target.dead) {
          damageEnemy(pr.target, pr.dmg);
          SFX.hit();
        }
        worldGroup.remove(pr.mesh);
        state.projectiles.splice(i, 1);
      } else {
        pr.x += (dx / dist) * pr.speed * dt;
        pr.y += (dy / dist) * pr.speed * dt;
        pr.z += (dz / dist) * pr.speed * dt;
        if (pr.trail) {
          pr.trail.push({ x: pr.x, y: pr.y, z: pr.z });
          if (pr.trail.length > 6) pr.trail.shift();
        }
        pr.mesh.position.set(pr.x, pr.y, pr.z);
        if (pr.kind === 'hero-arrow') {
          pr.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
        } else {
          pr.mesh.lookAt(pr.tx, pr.enemyShot ? 1.1 : 0.6, pr.tz);
        }
      }
    }

    for (let i = state.allies.length - 1; i >= 0; i--) {
      const a = state.allies[i];
      if (a.flash > 0) a.flash -= dt;
      if (a.cd > 0) a.cd -= dt;
      const spd = a.speed * (h.buffTimer > 0 ? 1.3 : 1);

      let target = null, bestD = 8.0;
      state.enemies.forEach(en => { const d = Math.hypot(en.x - a.x, en.z - a.z); if (d < bestD) { bestD = d; target = en; } });
      const prevX = a.x, prevZ = a.z;
      if (target) {
        if (bestD <= 1.08) {
          a.mesh.rotation.y = Math.atan2(target.x - a.x, target.z - a.z);
          if (a.cd <= 0) {
            a.cd = h.buffTimer > 0 ? 0.52 : 0.72;
            window.KingdomModels?.action(a.mesh, '1H_Melee_Attack_Chop');
            damageEnemy(target, a.dmg);
          }
        } else {
          navigateUnit(a, target.x, target.z, spd, dt, 0.42, a.mesh, 0.04);
        }
      } else if (Math.hypot(a.rallyX - a.x, a.rallyZ - a.z) > 0.38) {
        // March back to assigned rank in formation
        navigateUnit(a, a.rallyX, a.rallyZ, spd, dt, 0.42, a.mesh, 0);
      } else {
        // Stand in neat ranks facing oncoming portals (+Z)
        a.mesh.rotation.y = 0;
      }
      a.mesh.position.set(a.x, 0, a.z);
      window.KingdomModels?.update(a.mesh, dt, Math.hypot(a.x - prevX, a.z - prevZ) > 0.001);
      if (a.hp <= 0) {
        spawnFallenCorpse(a.mesh, a.x, a.z, true);
        state.allies.splice(i, 1);
      }
    }

    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const en = state.enemies[i];
      if (en.dead) { state.enemies.splice(i, 1); continue; }
      if (!Number.isFinite(en.x) || !Number.isFinite(en.z)) {
        const p = PORTALS[en.lane] || PORTALS.center;
        en.x = p.x; en.z = p.z; en.navPath = null; en.navTimer = 0;
      }
      if (en.flash > 0) en.flash -= dt;
      if (en.chill > 0) en.chill -= dt;
      if (en.cd > 0) en.cd -= dt;
      const spd = en.speed * (en.chill > 0 ? (en.chillSlow ?? 0.55) : 1);

      let target = null, bestD = 999, tType = 'keep', bestFence = null, bestFenceD = 999;
      // Prefer the hero when close enough to threaten them.
      if (h.hp > 0) {
        const hd = Math.hypot(h.x - en.x, h.z - en.z);
        if (hd < 5.2) { bestD = hd; target = h; tType = 'hero'; }
      }
      state.towers.forEach(t => {
        if (t.built && t.hp > 0) {
          const d = Math.hypot(t.x - en.x, t.z - en.z);
          if (d < 5.8 && d < bestD) { bestD = d; target = t; tType = 'tower'; }
        }
      });
      state.allies.forEach(a => {
        const d = Math.hypot(a.x - en.x, a.z - en.z);
        if (d < 6.2 && d < bestD) { bestD = d; target = a; tType = 'ally'; }
      });
      if (!target) { target = state.keep; bestD = Math.hypot(target.x - en.x, target.z - en.z); tType = 'keep'; }

      // Fences & gates: attack if the fence blocks the way to our goal, or a siege unit smashes a nearby fence.
      const isSiege = en.kind === 'giant' || en.kind === 'warlord' || en.kind === 'boss';
      const fenceList = state.activeFences || [];
      for (let i = 0; i < fenceList.length; i++) {
        const f = fenceList[i];
        const near = distToSegXZ(en.x, en.z, f.x1, f.z1, f.x2, f.z2);
        const limit = isSiege ? Math.max(2.4, en.range + 0.5) : en.range + 0.5;
        if (near.d > limit || near.d >= bestFenceD) continue;
        const crossE = (f.x2 - f.x1) * (en.z - f.z1) - (f.z2 - f.z1) * (en.x - f.x1);
        const crossT = (f.x2 - f.x1) * (target.z - f.z1) - (f.z2 - f.z1) * (target.x - f.x1);
        const blocksPath = crossE * crossT < 0;
        if (blocksPath || isSiege || near.d < 0.95) { bestFenceD = near.d; bestFence = f; }
      }
      if (bestFence && tType === 'keep') {
        tType = 'fence';
      } else if (bestFence && tType !== 'keep' && bestFenceD <= en.range + 0.4) {
        tType = 'fence';
      }

      const prevX = en.x, prevZ = en.z;
      if (tType === 'fence' && bestFence) {
        // Dedicated fence logic using segment coordinates (never read unit .x/.z from a fence object).
        const near = distToSegXZ(en.x, en.z, bestFence.x1, bestFence.z1, bestFence.x2, bestFence.z2);
        if (near.d <= en.range + 0.55) {
          en.mesh.rotation.y = Math.atan2(near.x - en.x, near.z - en.z);
          if (en.cd <= 0) {
            en.cd = en.atkRate;
            window.KingdomModels?.action(en.mesh, '1H_Melee_Attack_Chop');
            damageFence(bestFence, en.dmg);
          }
        } else {
          const r = unitRadius(en);
          navigateUnit(en, near.x, near.z, spd, dt, r, en.mesh, 0);
        }
      } else {
        const rangeBonus = tType === 'keep' ? 1.4 : tType === 'tower' ? 0.95 : tType === 'hero' ? 0.55 : 0.35;
        if (bestD <= en.range + rangeBonus) {
          en.mesh.rotation.y = Math.atan2(target.x - en.x, target.z - en.z);
          if (en.cd <= 0) {
            en.cd = en.atkRate;
            window.KingdomModels?.action(en.mesh, '1H_Melee_Attack_Chop');
            if (tType === 'ally') { target.hp -= en.dmg; target.flash = 0.12; }
            else if (tType === 'hero') damageHero(en.dmg);
            else if (tType === 'tower') damageTower(target, en.dmg);
            else { state.keep.hp -= en.dmg; if (state.keep.hp <= 0) { state.keep.hp = 0; endGame(false); } }
          }
        } else {
          const r = unitRadius(en);
          if (tType === 'keep') {
            if (!en.passedRally) {
              const meetX = en.laneRoadX + en.formOffset * 0.8;
              const meetZ = en.lane === 'center' ? 7.5 : 11.0;
              navigateUnit(en, meetX, meetZ, spd, dt, r, en.mesh, en.curveAmp);
              if (en.z <= meetZ + 1.2) en.passedRally = true;
            } else {
              navigateUnit(en, state.keep.x + en.formOffset * 0.3, state.keep.z, spd, dt, r, en.mesh, en.curveAmp);
            }
          } else {
            navigateUnit(en, target.x, target.z, spd, dt, r, en.mesh, 0.08);
          }
        }
      }
      en.mesh.position.set(en.x, 0, en.z);
      window.KingdomModels?.update(en.mesh, dt, Math.hypot(en.x - prevX, en.z - prevZ) > 0.001);
      const matState = en.flash > 0 ? 1 : en.chill > 0 ? 2 : 0;
      if (en.lastMatState !== matState) {
        en.lastMatState = matState;
        en.mesh.traverse(c => {
          if (c.isMesh) {
            if (matState === 1) c.material = MAT.flashWhite;
            else if (matState === 2) c.material = MAT.chillIce;
            else c.material = c.userData.baseMaterial || MAT.redEnemy;
          }
        });
      }
    }

    for (let i = state.corpses.length - 1; i >= 0; i--) {
      const cp = state.corpses[i];
      cp.life -= dt; cp.smokeT -= dt;
      if (cp.animated && cp.mesh) {
        window.KingdomModels?.update(cp.mesh, dt, false);
        if (cp.life < 0.55) {
          const t = Math.max(0, cp.life / 0.55);
          cp.mesh.position.y = -(1 - t) * 0.65;
        }
      }
      if (cp.smokeT <= 0 && cp.life > 0.35) {
        cp.smokeT = 0.28;
        const sm = new THREE.Mesh(GEO.sphere1, MAT.smoke);
        sm.scale.setScalar(0.32); sm.position.set(cp.x, 0.25, cp.z);
        worldGroup.add(sm);
        state.particles.push({ x: cp.x, y: 0.25, z: cp.z, vx: (Math.random() - 0.5) * 0.4, vy: 1.2, vz: 0, life: 0.65, maxLife: 0.65, mesh: sm });
      }
      if (cp.life <= 0) {
        window.KingdomModels?.retire(cp.mesh);
        window.KingdomModels?.disposeGeometries?.(cp.mesh);
        worldGroup.remove(cp.mesh);
        state.corpses.splice(i, 1);
      }
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.life -= dt;
      if (!pt.staticRing) {
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
        pt.mesh.position.set(pt.x, pt.y, pt.z);
        pt.mesh.scale.setScalar(0.35 * (pt.life / pt.maxLife));
      }
      if (pt.life <= 0) { worldGroup.remove(pt.mesh); state.particles.splice(i, 1); }
    }

    for (let i = state.flyingCoins.length - 1; i >= 0; i--) {
      const fc = state.flyingCoins[i];
      fc.t += dt;
      if (fc.followHero) { fc.tx = h.x; fc.tz = h.z; }
      const u = Math.min(1, fc.t / fc.dur);
      fc.mesh.position.set(
        fc.sx + (fc.tx - fc.sx) * u,
        fc.sy + (fc.ty - fc.sy) * u + Math.sin(u * Math.PI) * 1.4,
        fc.sz + (fc.tz - fc.sz) * u
      );
      fc.mesh.rotation.set(0.7, fc.t * 22, 0.25);
      if (u >= 1) {
        worldGroup.remove(fc.mesh);
        state.flyingCoins.splice(i, 1);
        if (typeof fc.onArrive === 'function') fc.onArrive();
      }
    }

    updateRepairs(dt, h);
    updateHUD();
  }

  function deliverToHero3D(w, dt) {
    const h = state.hero;
    moveTowardsXZ(w, h.x, h.z, 6.5, dt);
    if (Math.hypot(h.x - w.x, h.z - w.z) < 1.2 && w.gold > 0) {
      h.gold += w.gold; state.totalGoldEarned += w.gold; w.gold = 0;
      SFX.coin(1);
    }
  }

  function unitRadius(ent) {
    if (ent.kind === 'boss') return 0.78;
    if (ent.kind === 'warlord') return 0.62;
    if (ent.kind === 'giant') return 0.55;
    if (ent.kind === 'wolf') return 0.48;
    return 0.42;
  }

  function moveTowardsXZ(ent, tx, tz, spd, dt, mesh, radius) {
    const r = radius ?? unitRadius(ent);
    const dx = tx - ent.x, dz = tz - ent.z, d = Math.hypot(dx, dz);
    if (d > 0.05) {
      const step = Math.min(spd * dt, d);
      moveWithCollision(ent, (dx / d) * step, (dz / d) * step, r);
      if (mesh) mesh.rotation.y = Math.atan2(dx, dz);
    }
  }

  function towerBaseMaxHp(type, level = 1) {
    const base = type === 'bunker' ? 380 : type === 'cannon' ? 260 : type === 'ice' ? 230 : 220;
    return base + (level - 1) * 90;
  }

  function distToSegXZ(px, pz, x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1;
    const l2 = dx * dx + dz * dz || 1;
    let t = ((px - x1) * dx + (pz - z1) * dz) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const cx = x1 + dx * t, cz = z1 + dz * t;
    return { d: Math.hypot(px - cx, pz - cz), x: cx, z: cz, t };
  }

  function damageTower(t, dmg) {
    if (!t.built || t.hp <= 0) return;
    t.hp = Math.max(0, t.hp - dmg);
    spawnDust3D(t.x + (Math.random() - 0.5) * 0.6, t.z + (Math.random() - 0.5) * 0.6, 3);
    SFX.hit();
    if (t.hp <= 0) {
      // Destroyed: must be bought again via its rebuild pad.
      if (t.mesh) { worldGroup.remove(t.mesh); disposeTreeGeometries(t.mesh); t.mesh = null; }
      t.built = false; t.type = 'arrow'; t.level = 1;
      spawnDust3D(t.x, t.z, 16);
      SFX.cannon();
      rebuildColliders();
      rebuildPads();
      if ((state.towerWarnCd || 0) <= 0) {
        showBanner('一座防御塔被摧毁！站上去花 35 金币重建', 2.2);
        state.towerWarnCd = 4.0;
      }
    }
  }

  function damageFence(f, dmg) {
    if (!f || f.broken) return;
    f.hp = Math.max(0, f.hp - dmg);
    if (f.hp <= 0) {
      // Fence broken open: walkable breach until rebuilt with gold.
      f.broken = true;
      syncCourtyardFences();
      rebuildPads();
      spawnDust3D(f.midX, f.midZ, 14);
      SFX.cannon();
      if ((state.fenceWarnCd || 0) <= 0) {
        showBanner('围栏城门被撞破！踩墙侧重建垫花金币重建带门围栏', 2.4);
        state.fenceWarnCd = 4.0;
      }
    }
  }

  const repairSparkMat = new THREE.MeshBasicMaterial({ color: 0x7dffb2, transparent: true, opacity: 0.9 });
  function spawnRepairSpark(x, y, z) {
    const m = new THREE.Mesh(GEO.sphere1, repairSparkMat);
    m.scale.setScalar(0.16);
    m.position.set(x, y, z);
    worldGroup.add(m);
    state.particles.push({ x, y, z, vx: (Math.random() - 0.5) * 0.8, vy: 1.8 + Math.random(), vz: (Math.random() - 0.5) * 0.8, life: 0.4, maxLife: 0.4, mesh: m });
  }

  // Damaged (not destroyed) towers & fences auto-repair with gold when the hero stands nearby.
  function updateRepairs(dt, h) {
    state.towerWarnCd = Math.max(0, (state.towerWarnCd || 0) - dt);
    state.fenceWarnCd = Math.max(0, (state.fenceWarnCd || 0) - dt);
    state.repairHintCd = Math.max(0, (state.repairHintCd || 0) - dt);

    let repairing = false, starved = false;
    state.towers.forEach(t => {
      if (!t.built || t.hp >= t.maxHp) return;
      if (Math.hypot(h.x - t.x, h.z - t.z) > 2.8) return;
      t.repairCd = (t.repairCd || 0) - dt;
      if (t.repairCd > 0) return;
      if (h.gold >= 1) {
        h.gold -= 1; t.repairCd = 0.09;
        t.hp = Math.min(t.maxHp, t.hp + 30);
        spawnRepairSpark(t.x + (Math.random() - 0.5) * 0.8, 1.2 + Math.random() * 1.2, t.z + (Math.random() - 0.5) * 0.8);
        repairing = true;
      } else {
        starved = true; t.repairCd = 0.6;
      }
    });

    (state.activeFences || []).forEach(f => {
      if (f.broken || f.hp >= f.maxHp) return;
      const near = distToSegXZ(h.x, h.z, f.x1, f.z1, f.x2, f.z2);
      if (near.d > 2.6) return;
      f.repairCd = (f.repairCd || 0) - dt;
      if (f.repairCd > 0) return;
      if (h.gold >= 1) {
        h.gold -= 1; f.repairCd = 0.09;
        f.hp = Math.min(f.maxHp, f.hp + 35);
        spawnRepairSpark(near.x, 0.8 + Math.random() * 0.5, near.z);
        repairing = true;
      } else {
        starved = true; f.repairCd = 0.6;
      }
    });

    if (repairing && Math.random() < dt * 8) SFX.pay(0.4);
    if (starved && state.repairHintCd <= 0) {
      showBanner('金币不足：拾取金币靠近受损塔或围栏即可修理', 1.8);
      state.repairHintCd = 4.0;
    }
  }

  function completePad(p) {
    SFX.build();
    spawnDust3D(p.x, p.z, 10);
    if (p.kind === 'barracks') {
      p.target.unlocked = true; p.target.timer = p.target.interval - 0.3;
      p.target.mesh = createBarracksMesh(p.target);
      rebuildColliders();
    } else if (p.kind === 'barracks_up') {
      p.target.level++; p.target.interval = Math.max(2.6, p.target.interval - 0.35);
    } else if (p.kind === 'mine_unlock') {
      p.target.unlocked = true; p.target.stored = 10;
      p.target.gfx.rockGrp.visible = true; p.target.gfx.tableGrp.visible = true;
      rebuildColliders();
    } else if (p.kind === 'mine_up') {
      p.target.level++;
    } else if (p.kind === 'hire_miner') {
      p.target.miner = true;
      const wm = createWorkerMesh('miner');
      wm.position.set(p.target.x, 0, p.target.z + 0.8);
      state.workers.push({ type: 'miner', canPassGate: true, mineId: p.target.id, x: p.target.x, z: p.target.z + 0.8, mesh: wm });
    } else if (p.kind === 'hire_collectors') {
      state.collectorsUnlocked = true;
      [-1.5, 1.5].forEach(off => {
        const cm = createWorkerMesh('collector');
        cm.position.set(off, 0, -13.2);
        state.workers.push({ type: 'collector', canPassGate: true, x: off, z: -13.2, gold: 0, offset: off, mesh: cm });
      });
      showBanner('拾金小队已出动', 2.2);
    } else if (p.kind === 'yard') {
      p.target.unlocked = true;
      if (p.target.id === 'left') createYBranchRoad(-18, -5, 0, 1.5);
      if (p.target.id === 'right') createYBranchRoad(18, -5, 0, 1.5);
      if (p.target.id === 'front') createYBranchRoad(0, 15, 0, 5);
      if (p.target.id === 'leftFront') createYBranchRoad(-18, 13, -5, 13);
      if (p.target.id === 'rightFront') createYBranchRoad(18, 13, 5, 13);
      syncCourtyardFences();
    } else if (p.kind === 'tower_build') {
      p.target.built = true; p.target.type = 'arrow'; p.target.level = 1;
      p.target.boosts = { arrow: 1, cannon: 0, ice: 0 };
      p.target.maxHp = towerBaseMaxHp('arrow', 1);
      p.target.hp = p.target.maxHp;
      createTowerMesh(p.target);
      rebuildColliders();
    } else if (p.kind === 'fence_rebuild') {
      p.target.broken = false;
      p.target.maxHp = fenceMaxHpForLevel(p.target.level || 1);
      p.target.hp = p.target.maxHp;
      syncCourtyardFences();
      rebuildPads();
    } else if (p.kind === 'fence_upgrade') {
      p.target.level = Math.min(5, (p.target.level || 1) + 1);
      p.target.maxHp = fenceMaxHpForLevel(p.target.level);
      p.target.hp = p.target.maxHp;
      syncCourtyardFences();
      spawnDust3D(p.target.midX, p.target.midZ, 12);
      SFX.build();
      showBanner(`围栏与城门升至 Lv.${p.target.level}：耐久 ${p.target.maxHp}，城门更坚固！`, 2.2);
    }
    rebuildPads();
  }

  function continueEndless() {
    if (!state || !state.over || !state.endlessOffer) return;
    state.over = false;
    state.endless = true;
    state.endlessOffer = false;
    modal.classList.remove('show');
    document.getElementById('modal-continue').hidden = true;
    state.waveState = 'prep';
    state.waveTimer = 8;
    SFX.waveClear();
    showBanner('无尽挑战开启：击退后可继续坚守更深波次', 2.8);
    updateHUD();
  }

  function endGame(win) {
    state.over = true; closeTowerChoice();
    setPaused(false);
    if (win) SFX.victory(); else SFX.defeat();
    const canContinue = win && !state.endless && state.wave >= state.maxWaves;
    state.endlessOffer = canContinue;
    modalTitle.textContent = win
      ? (canContinue ? '金甲王国大获全胜' : '防线仍未失守')
      : '主城陷落';
    modalTitle.style.color = win ? '#edcb78' : '#f08a7f';
    modalCrest.innerHTML = iconSvg(win ? 'crown' : 'shield');
    const yards = Object.values(state.yards).filter(y => y.unlocked).length;
    const waveStat = state.endless || state.wave > state.maxWaves
      ? `${state.wave} 波`
      : `${state.wave} / ${state.maxWaves}`;
    modalStats.innerHTML = `
      <div><span>坚持波次</span><b>${waveStat}</b></div>
      <div><span>已开拓领地</span><b>${yards} 块</b></div>
      <div><span>击杀敌军</span><b>${state.kills}</b></div>
      <div><span>累计金币</span><b>${state.totalGoldEarned}</b></div>`;
    const continueBtn = document.getElementById('modal-continue');
    continueBtn.hidden = !canContinue;
    const restartBtn = document.getElementById('modal-restart');
    restartBtn.textContent = canContinue ? '凯旋收兵' : '再守一次王国';
    restartBtn.classList.toggle('modal-btn-secondary', canContinue);
    modal.classList.add('show');
    (canContinue ? continueBtn : restartBtn).focus();
  }

  function updateHUD() {
    uiGold.textContent = state.hero.gold;
    uiWave.textContent = state.endless || state.wave > state.maxWaves
      ? `第 ${Math.max(1, state.wave)} 波 · 无尽`
      : `第 ${Math.max(1, state.wave)} / ${state.maxWaves} 波`;
    if (state.waveState === 'prep') {
      uiWaveTip.textContent = `${Math.ceil(state.waveTimer)}s 后进攻`;
      uiWaveFill.style.width = `${((8 - state.waveTimer) / 8) * 100}%`;
    } else {
      uiWaveTip.textContent = `剩余 ${state.enemies.length + state.spawnQueue.length}`;
      uiWaveFill.style.width = '100%';
    }
    const h = state.hero;
    const cleaveReady = h.cleaveCd <= 0;
    const hornReady = h.hornCd <= 0;
    skCleave.classList.toggle('on-cd', !cleaveReady);
    skHorn.classList.toggle('on-cd', !hornReady);
    skCleave.setAttribute('aria-disabled', String(!cleaveReady));
    skHorn.setAttribute('aria-disabled', String(!hornReady));
    cdCleave.textContent = Math.ceil(h.cleaveCd);
    cdHorn.textContent = Math.ceil(h.hornCd);
  }

  // ==================== 2D OVERLAY & MINIMAP ====================
  const projV = new THREE.Vector3();
  function projectToScreen(x, y, z) {
    projV.set(x, y, z).project(camera);
    return { x: (projV.x * 0.5 + 0.5) * viewW, y: (-projV.y * 0.5 + 0.5) * viewH, z: projV.z };
  }

  function render2DOverlay() {
    hctx.clearRect(0, 0, viewW, viewH);

    // HP bars only during combat waves, or whenever something is not at full health.
    const inCombat = state.waveState === 'combat' || state.enemies.length > 0;
    const showHp = (hp, maxHp) => inCombat || hp < maxHp - 0.01;

    if (showHp(state.keep.hp, state.keep.maxHp)) {
      const kp = projectToScreen(state.keep.x, 4.2, state.keep.z);
      drawCapsuleHP(kp.x, kp.y, 58, 7, state.keep.hp / state.keep.maxHp, '#34d399');
    }

    if (showHp(state.hero.hp, state.hero.maxHp) || state.hero.hurtFlash > 0) {
      const hp = projectToScreen(state.hero.x, 2.55, state.hero.z);
      const ratio = state.hero.hp / state.hero.maxHp;
      const color = state.hero.hurtFlash > 0 ? '#fff4d8' : ratio < 0.35 ? '#f87171' : '#5eead4';
      drawCapsuleHP(hp.x, hp.y, 52, 7, ratio, color);
    }

    state.towers.forEach(t => {
      if (!t.built) return;
      const topY = 5.3 + (t.level - 1) * 0.62;
      const sp = projectToScreen(t.x, topY, t.z);
      hctx.save();
      hctx.font = '900 11px Nunito, "PingFang SC", sans-serif';
      hctx.textAlign = 'center'; hctx.textBaseline = 'middle';
      const label = 'Lv.' + t.level + (t.level >= 5 ? ' ★' : '');
      const w = hctx.measureText(label).width + 12;
      hctx.fillStyle = 'rgba(12, 26, 38, 0.85)';
      hctx.beginPath(); hctx.roundRect(sp.x - w / 2, sp.y - 9, w, 18, 6); hctx.fill();
      hctx.strokeStyle = t.level >= 5 ? '#edcb78' : 'rgba(237,203,120,0.5)'; hctx.lineWidth = 1;
      hctx.stroke();
      hctx.fillStyle = t.level >= 5 ? '#ffe08a' : '#fff4d8';
      hctx.fillText(label, sp.x, sp.y + 0.5);
      hctx.restore();
      if (showHp(t.hp, t.maxHp)) {
        drawCapsuleHP(sp.x, sp.y - 16, 40, 5, t.hp / t.maxHp, t.hp < t.maxHp * 0.35 ? '#f87171' : '#fbbf24');
      }
    });
    (state.activeFences || []).forEach(f => {
      if (!f.broken && showHp(f.hp, f.maxHp)) {
        const sp = projectToScreen(f.midX, 2.3, f.midZ);
        drawCapsuleHP(sp.x, sp.y, 42, 5, f.hp / f.maxHp, f.hp < f.maxHp * 0.35 ? '#f87171' : '#fbbf24');
      }
    });

    state.allies.forEach(a => {
      if (a.hp <= 0 || !(showHp(a.hp, a.maxHp) || a.flash > 0)) return;
      const sp = projectToScreen(a.x, 2.15, a.z);
      const ratio = a.hp / a.maxHp;
      drawCapsuleHP(sp.x, sp.y, 34, 5, ratio, ratio < 0.35 ? '#f87171' : '#60a5fa');
    });

    state.enemies.forEach(en => {
      if (en.dead || en.hp <= 0) return;
      if (showHp(en.hp, en.maxHp) || en.flash > 0) {
        const yOff = en.kind === 'boss' ? 3.4 : en.kind === 'warlord' ? 2.8 : en.kind === 'giant' ? 2.35 : 1.85;
        const bw = en.kind === 'boss' ? 68 : en.kind === 'warlord' ? 50 : en.kind === 'giant' ? 42 : 30;
        const bc = en.kind === 'warlord' ? '#d946ef' : en.kind === 'thief' ? '#c084fc' : '#f87171';
        const sp = projectToScreen(en.x, yOff, en.z);
        drawCapsuleHP(sp.x, sp.y, bw, 5, en.hp / en.maxHp, bc);
      }
      if (en.kind === 'thief' || en.kind === 'boss' || en.kind === 'warlord') {
        const edge = projectToScreen(en.x, 1.2, en.z);
        if (edge.x < 10 || edge.x > viewW - 10 || edge.y < 10 || edge.y > viewH - 10 || edge.z > 1) {
          const cx = Math.max(24, Math.min(viewW - 24, edge.x));
          const cy = Math.max(92, Math.min(viewH - 24, edge.z > 1 ? viewH - 24 : edge.y));
          hctx.fillStyle = en.kind === 'thief' ? '#c084fc' : en.kind === 'warlord' ? '#d946ef' : '#f87171';
          hctx.strokeStyle = '#fff'; hctx.lineWidth = 2;
          hctx.beginPath(); hctx.arc(cx, cy, 15, 0, Math.PI * 2); hctx.fill(); hctx.stroke();
          drawIcon(hctx, en.kind === 'thief' ? 'coin' : 'skull', cx - 9, cy - 9, 18, '#fff4d8');
        }
      }
    });

    if (state.activeTowerChoice) {
      const ch = state.activeTowerChoice;
      const base = projectToScreen(ch.tower.x, 2.8, ch.tower.z);
      ch.opts.forEach(o => {
        o.el.style.left = `${base.x + o.dx}px`;
        o.el.style.top = `${base.y + o.dy}px`;
        if (state.hero.gold < o.cost) o.el.classList.add('cant'); else o.el.classList.remove('cant');
      });
    }

    if (joy.active) {
      hctx.fillStyle = 'rgba(255,255,255,0.12)';
      hctx.strokeStyle = 'rgba(255,236,190,0.4)';
      hctx.lineWidth = 2;
      hctx.beginPath(); hctx.arc(joy.startX, joy.startY, 44, 0, Math.PI * 2); hctx.fill(); hctx.stroke();
      hctx.fillStyle = 'rgba(94, 234, 212, 0.9)';
      hctx.beginPath(); hctx.arc(joy.curX, joy.curY, 18, 0, Math.PI * 2); hctx.fill();
    }

    const mw = miniCanvas.width / 2, mh = miniCanvas.height / 2;
    mctx.setTransform(2, 0, 0, 2, 0, 0);
    mctx.clearRect(0, 0, mw, mh);
    const mapW = MAP_BOUNDS.maxX - MAP_BOUNDS.minX;
    const mapH = MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ;
    const mx = x => ((x - MAP_BOUNDS.minX) / mapW) * mw;
    const mz = z => ((z - MAP_BOUNDS.minZ) / mapH) * mh;

    mctx.fillStyle = '#294b3d';
    mctx.fillRect(0, 0, mw, mh);
    mctx.strokeStyle = 'rgba(221,214,166,0.09)';
    mctx.lineWidth = 0.5;
    for (let gx = 0; gx <= mw; gx += 15) {
      mctx.beginPath(); mctx.moveTo(gx, 0); mctx.lineTo(gx, mh); mctx.stroke();
    }
    for (let gy = 0; gy <= mh; gy += 15) {
      mctx.beginPath(); mctx.moveTo(0, gy); mctx.lineTo(mw, gy); mctx.stroke();
    }
    mctx.fillStyle = '#9b8c65';
    mctx.fillRect(mx(-1.2), mz(-14), mx(1.2) - mx(-1.2), mz(44) - mz(-14));
    [[-18, 22], [18, 22]].forEach(([rx, rz]) => {
      mctx.fillRect(mx(rx - 0.9), mz(rz - 10), mx(rx + 0.9) - mx(rx - 0.9), mz(rz + 12) - mz(rz - 10));
    });
    // Invasion portals
    mctx.fillStyle = '#c45b5b';
    Object.values(PORTALS).forEach(p => {
      mctx.beginPath(); mctx.arc(mx(p.x), mz(p.z), 2.6, 0, Math.PI * 2); mctx.fill();
    });

    Object.values(state.yards).forEach(y => {
      if (!y.unlocked) return;
      mctx.fillStyle = 'rgba(126,174,108,0.28)'; mctx.strokeStyle = 'rgba(166,206,133,0.78)';
      mctx.lineWidth = 0.8;
      const rx = mx(y.x), rz = mz(y.z), rw = mx(y.x + y.w) - rx, rh = mz(y.z + y.h) - rz;
      mctx.fillRect(rx, rz, rw, rh); mctx.strokeRect(rx, rz, rw, rh);
    });

    mctx.fillStyle = '#f6d36b';
    state.mines.forEach(m => { if (m.unlocked && m.stored > 12) { mctx.beginPath(); mctx.arc(mx(m.tableX), mz(m.tableZ), 2.4, 0, Math.PI * 2); mctx.fill(); } });
    state.coins.forEach(c => mctx.fillRect(mx(c.x), mz(c.z), 1.8, 1.8));
    mctx.fillStyle = '#60a5fa';
    state.allies.forEach(a => mctx.fillRect(mx(a.x) - 1, mz(a.z) - 1, 2.2, 2.2));
    mctx.fillStyle = '#ef4444';
    state.enemies.forEach(en => { const s = en.elite ? 3.4 : 2.2; mctx.fillRect(mx(en.x) - s / 2, mz(en.z) - s / 2, s, s); });
    mctx.fillStyle = '#edcb78';
    mctx.fillRect(mx(state.keep.x) - 2.5, mz(state.keep.z) - 2.5, 5, 5);
    mctx.strokeStyle = 'rgba(255,244,216,0.85)';
    mctx.lineWidth = 1;
    mctx.beginPath(); mctx.arc(mx(state.hero.x), mz(state.hero.z), 4.2, 0, Math.PI * 2); mctx.stroke();
    mctx.fillStyle = '#7ce1d3';
    mctx.beginPath(); mctx.arc(mx(state.hero.x), mz(state.hero.z), 2.7, 0, Math.PI * 2); mctx.fill();
  }

  function drawCapsuleHP(x, y, w, h, ratio, color) {
    const r = Math.max(0, Math.min(1, ratio));
    hctx.fillStyle = 'rgba(8, 12, 22, 0.85)';
    hctx.beginPath(); hctx.roundRect(x - w / 2 - 1, y - 1, w + 2, h + 2, 99); hctx.fill();
    hctx.fillStyle = color;
    hctx.beginPath(); hctx.roundRect(x - w / 2, y, w * r, h, 99); hctx.fill();
  }

  function resize() {
    const r = shell.getBoundingClientRect();
    viewW = r.width; viewH = r.height;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(viewW, viewH);
    const aspect = viewW / Math.max(1, viewH);
    camera.aspect = aspect;
    // Broader FOV on landscape so left/right yards stay in frame.
    camera.fov = aspect >= 1.45 ? 54 : aspect >= 1.15 ? 50 : aspect >= 0.85 ? 40 : 36;
    camera.updateProjectionMatrix();
    scene.fog.near = aspect >= 1.15 ? 58 : 48;
    scene.fog.far = aspect >= 1.15 ? 120 : 96;

    hudCanvas.width = Math.floor(viewW * dpr);
    hudCanvas.height = Math.floor(viewH * dpr);
    hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);

  let lastTime = 0;
  function loop(ts) {
    if (!lastTime) lastTime = ts;
    const dt = Math.min(0.05, (ts - lastTime) / 1000);
    lastTime = ts;
    update(dt);
    renderer.render(scene, camera);
    render2DOverlay();
    requestAnimationFrame(loop);
  }

  resize();
  initGame();
  requestAnimationFrame(loop);
})();
