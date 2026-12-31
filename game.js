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
  function playTone(freq, dur, type = 'sine', vol = 0.055, slide = 0) {
    if (!soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, audioCtx.currentTime);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audioCtx.currentTime + dur);
      g.gain.setValueAtTime(vol, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + dur);
    } catch {}
  }
  btnSound.onclick = () => {
    soundOn = !soundOn;
    btnSound.innerHTML = iconSvg(soundOn ? 'volume' : 'mute');
    btnSound.setAttribute('aria-label', soundOn ? '关闭音效' : '开启音效');
    btnSound.setAttribute('aria-pressed', String(soundOn));
  };
  document.getElementById('btn-reset').onclick = () => initGame();
  document.getElementById('modal-restart').onclick = () => initGame();

  // ==================== MATERIALS & RENDERER ====================
  const {
    toonRamp,
    grass: texGrass,
    dirt: texDirt,
    court: texCourt,
    stone: texStone,
    roof: texRoof,
    wood: texWood,
    banner: texBanner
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
  scene.fog = new THREE.Fog(0xb9cfcd, 48, 96);

  const camera = new THREE.PerspectiveCamera(36, 9 / 16, 0.4, 160);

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
    goldCoin: solid(0xd8ad4c, { emissive: 0x64420c, emissiveIntensity: 0.26 }),
    blueKnight: solid(0x315f9f),
    blueHorse: solid(0x8ca5b1),
    redEnemy: solid(0xa94339),
    wolf: solid(0x98633f),
    thief: solid(0x765086, { emissive: 0x24142e, emissiveIntensity: 0.12 }),
    boss: solid(0x783036, { emissive: 0x260b0d, emissiveIntensity: 0.16 }),
    flashWhite: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    chillIce: solid(0x68c6d4, { emissive: 0x174853, emissiveIntensity: 0.24 }),
    corpse: solid(0x9da9aa),
    smoke: new THREE.MeshBasicMaterial({ color: 0xcbd2cd, transparent: true, opacity: 0.42 }),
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
    coin: new THREE.CylinderGeometry(0.28, 0.28, 0.09, 16),
    box1: new THREE.BoxGeometry(1, 1, 1),
    sphere1: new THREE.SphereGeometry(0.5, 12, 10),
    cone1: new THREE.ConeGeometry(0.8, 1.2, 8),
    cyl1: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
    ring: new THREE.RingGeometry(0.75, 1.0, 32)
  };
  GEO.ring.rotateX(-Math.PI / 2);

  let worldGroup = new THREE.Group();
  scene.add(worldGroup);
  let decorGroup = new THREE.Group();
  scene.add(decorGroup);
  let animFlags = [];
  let portalPulse = null;

  let viewW = 450, viewH = 800;
  let state;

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

  // KayKit CC0 roles: procedural meshes stay as fallback until the GLB arrives.
  const GLB_ROLES = {
    hero:  { key: 'knight',   height: 1.9,  tint: '#ffffff' },
    ally:  { key: 'knight',   height: 1.55, tint: '#9ec8ef' },
    grunt: { key: 'skeleton', height: 1.45, tint: '#ffffff', emissiveBoost: 0.55 },
    giant: { key: 'barbarian', height: 2.15, tint: '#ffb2a0' },
    boss:  { key: 'barbarian', height: 2.65, tint: '#ff8f7a' },
    thief: { key: 'rogue',    height: 1.5,  tint: '#d2c7ef' }
  };

  function decorateWithGlb(target, role) {
    const cfg = GLB_ROLES[role];
    if (!cfg || !window.KingdomModels) return;
    window.KingdomModels.attach(target, cfg.key, {
      height: cfg.height,
      tint: cfg.tint,
      emissiveBoost: cfg.emissiveBoost,
      onLoad: mesh => makeShadow(mesh, true, false)
    });
  }

  // ==================== ENVIRONMENT ====================
  function buildStaticEnvironment() {
    animFlags = [];
    portalPulse = null;

    // Lush ground
    const gMesh = new THREE.Mesh(new THREE.PlaneGeometry(100, 110), MAT.grass);
    gMesh.rotation.x = -Math.PI / 2;
    gMesh.receiveShadow = true;
    worldGroup.add(gMesh);

    // Fine painted grass texture supplies variation without flat, circular decals.

    // Warm limestone courtyard with a proper cut-stone border.
    const court = new THREE.Mesh(new THREE.PlaneGeometry(12.2, 12.2), MAT.court);
    court.rotation.x = -Math.PI / 2;
    court.position.set(0, 0.028, -4.2);
    court.receiveShadow = true;
    worldGroup.add(court);
    // Cut-stone border gives the courtyard a crafted miniature-diorama edge.
    [-6.16, 6.16].forEach(offset => {
      addMesh(worldGroup, new THREE.BoxGeometry(12.55, 0.1, 0.2), MAT.stoneTrim, 0, 0.055, -4.2 + offset);
      addMesh(worldGroup, new THREE.BoxGeometry(0.2, 0.1, 12.55), MAT.stoneTrim, offset, 0.055, -4.2);
    });

    // Warm cliff backdrop with colorful rock
    const cliffBase = new THREE.Mesh(new THREE.BoxGeometry(70, 5.6, 7.5), MAT.cliff);
    cliffBase.position.set(0, 2.7, -21.2);
    makeShadow(cliffBase);
    worldGroup.add(cliffBase);
    for (let rx = -26; rx <= 26; rx += 3.4) {
      const h = 1.8 + Math.abs(Math.sin(rx * 0.45)) * 2.4;
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5 + (Math.abs(rx) % 1.0) * 0.35, 0), MAT.cliff);
      boulder.position.set(rx, h * 0.42, -17.6 + (rx % 2) * 0.35);
      boulder.scale.set(1.05, h / 2.1, 1.0);
      boulder.rotation.set(0.2, rx, 0.1);
      makeShadow(boulder);
      worldGroup.add(boulder);
    }
    for (let rx = -24; rx <= 24; rx += 4.5) {
      addTree(rx + (rx % 2), -15.8, 0.9 + Math.abs(Math.sin(rx)) * 0.25, decorGroup, rx % 3 === 0);
    }

    // Cobble road (narrower, less sandy)
    const mainRoad = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 42), MAT.dirt);
    mainRoad.rotation.x = -Math.PI / 2;
    mainRoad.position.set(0, 0.035, 10);
    mainRoad.receiveShadow = true;
    worldGroup.add(mainRoad);
    [[-1.45], [1.45]].forEach(([ox]) => {
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 42), MAT.stoneTrim);
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(ox, 0.04, 10);
      worldGroup.add(edge);
    });

    // Sparkling stream
    const stream = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 20), MAT.water);
    stream.rotation.x = -Math.PI / 2;
    stream.position.set(-21.8, 0.045, 5);
    worldGroup.add(stream);

    // Border trees (round cartoon canopy)
    const treeSpots = [
      [-20, -8], [-22, -1], [-19.5, 7], [-21, 15], [-18, 23],
      [20, -9], [22, 0], [19.5, 8], [21, 16], [18, 24],
      [-14, -16], [14, -16], [-8, -17.2], [8, -17.2],
      [-23.5, 11], [23.5, 11], [-16, 28], [16, 28]
    ];
    treeSpots.forEach(([tx, tz], i) => addTree(tx, tz, 0.95 + (i % 4) * 0.1, decorGroup, i % 2 === 0));

    // Rocks
    [[-16, 20], [15, 18], [-10, 26], [11, 25], [-4, -18], [5, -18]].forEach(([rx, rz]) => {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 + Math.random() * 0.35, 0), MAT.cliff);
      rock.position.set(rx, 0.32, rz);
      rock.rotation.set(Math.random(), Math.random(), 0);
      makeShadow(rock);
      decorGroup.add(rock);
    });

    // Bushes + flower clusters
    for (let i = 0; i < 28; i++) {
      const bx = (Math.random() - 0.5) * 46;
      const bz = -12 + Math.random() * 40;
      if (Math.abs(bx) < 6 && bz > -9 && bz < 24) continue;
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.42 + Math.random() * 0.28, 10, 8), i % 2 ? MAT.leaf : MAT.leafLight);
      bush.position.set(bx, 0.32, bz);
      bush.scale.set(1.35, 0.8, 1.15);
      makeShadow(bush, true, false);
      decorGroup.add(bush);
      // Flowers on top
      if (i % 2 === 0) {
        const fm = [MAT.flowerP, MAT.flowerY, MAT.flowerW][i % 3];
        for (let f = 0; f < 3; f++) {
          const fl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), fm);
          fl.position.set(bx + (f - 1) * 0.2, 0.55 + Math.random() * 0.1, bz + (Math.random() - 0.5) * 0.25);
          decorGroup.add(fl);
        }
      }
    }

    // Grass tufts near play area (life + density)
    for (let i = 0; i < 90; i++) {
      const gx = (Math.random() - 0.5) * 40;
      const gz = -14 + Math.random() * 40;
      if (Math.abs(gx) < 1.4 && gz > -6 && gz < 28) continue;
      if (Math.hypot(gx, gz + 4) < 5.5) continue;
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.12 + Math.random() * 0.08, 0.35 + Math.random() * 0.25, 5), MAT.grassTuft);
      tuft.position.set(gx, 0.15, gz);
      tuft.rotation.z = (Math.random() - 0.5) * 0.3;
      decorGroup.add(tuft);
    }

    // Fancy enemy portal
    const portal = new THREE.Group();
    addMesh(portal, new THREE.BoxGeometry(0.75, 4.4, 0.75), MAT.stone, -2.5, 2.2, 29);
    addMesh(portal, new THREE.BoxGeometry(0.75, 4.4, 0.75), MAT.stone, 2.5, 2.2, 29);
    addMesh(portal, new THREE.BoxGeometry(5.8, 0.7, 0.8), MAT.stone, 0, 4.5, 29);
    addMesh(portal, new THREE.ConeGeometry(0.55, 0.7, 6), MAT.roofBlue, -2.5, 4.85, 29);
    addMesh(portal, new THREE.ConeGeometry(0.55, 0.7, 6), MAT.roofBlue, 2.5, 4.85, 29);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.2, 12, 32), MAT.portal);
    ring.position.set(0, 2.15, 29);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(1.6, 28), new THREE.MeshBasicMaterial({
      color: 0xff6a7a, transparent: true, opacity: 0.4, side: THREE.DoubleSide
    }));
    glow.position.set(0, 2.15, 28.85);
    portal.add(ring, glow);
    makeShadow(portal);
    worldGroup.add(portal);
    portalPulse = { ring, glow, t: 0 };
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

  function buildFenceSegment(x1, z1, x2, z2, gapCenter = false) {
    const g = new THREE.Group();
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz);

    function addRail(a1, b1, a2, b2) {
      const l = Math.hypot(a2 - a1, b2 - b1);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, l), MAT.wood);
      rail.position.set((a1 + a2) / 2, 0.68, (b1 + b2) / 2);
      rail.rotation.y = ang;
      const rail2 = rail.clone(); rail2.position.y = 0.34;
      g.add(rail, rail2);
    }

    if (gapCenter) {
      const ux = dx / len, uz = dz / len, gap = 1.65;
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      addRail(x1, z1, mx - ux * gap, mz - uz * gap);
      addRail(mx + ux * gap, mz + uz * gap, x2, z2);
    } else {
      addRail(x1, z1, x2, z2);
    }

    const posts = 6;
    for (let i = 0; i <= posts; i++) {
      const u = i / posts;
      if (gapCenter && u > 0.35 && u < 0.65) continue;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.05, 6), MAT.woodDark);
      post.position.set(x1 + dx * u, 0.52, z1 + dz * u);
      g.add(post);
    }
    makeShadow(g);
    worldGroup.add(g);
    return g;
  }

  // ==================== CHARACTER / BUILDING MESHES ====================
  function createHeroMesh() {
    const root = new THREE.Group();
    const halo = new THREE.Mesh(new THREE.RingGeometry(1.04, 1.19, 48), MAT.cyanGlow);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.055;
    root.add(halo);
    const haloInner = new THREE.Mesh(
      new THREE.CircleGeometry(1.0, 40),
      new THREE.MeshBasicMaterial({ color: 0x69dec9, transparent: true, opacity: 0.075, depthWrite: false })
    );
    haloInner.rotation.x = -Math.PI / 2;
    haloInner.position.y = 0.045;
    root.add(haloInner);

    const buffRing = new THREE.Mesh(
      new THREE.RingGeometry(1.3, 1.43, 48),
      new THREE.MeshBasicMaterial({ color: 0xedcb78, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
    );
    buffRing.rotation.x = -Math.PI / 2;
    buffRing.position.y = 0.065;
    buffRing.visible = false;
    root.add(buffRing);

    const bodyGrp = new THREE.Group();
    const horseBody = addMesh(bodyGrp, new THREE.CylinderGeometry(0.35, 0.4, 1.12, 14), MAT.heroHorse, 0, 0.73, 0);
    horseBody.rotation.x = Math.PI / 2;
    addMesh(bodyGrp, new THREE.SphereGeometry(0.36, 14, 10), MAT.heroHorse, 0, 0.75, 0.45, 1, 0.95, 1.1);
    const neck = addMesh(bodyGrp, new THREE.CylinderGeometry(0.19, 0.28, 0.67, 10), MAT.heroHorse, 0, 1.02, 0.48);
    neck.rotation.x = -0.35;
    addMesh(bodyGrp, new THREE.SphereGeometry(0.25, 12, 10), MAT.heroHorse, 0, 1.29, 0.66, 0.88, 1.05, 1.08);
    addMesh(bodyGrp, new THREE.SphereGeometry(0.16, 10, 8), MAT.heroHorseShade, 0, 1.17, 0.88, 0.88, 0.78, 1.25);

    // Ears, eyes, bridle and a segmented mane make the horse readable at game scale.
    [-0.12, 0.12].forEach(ex => {
      const ear = addMesh(bodyGrp, new THREE.ConeGeometry(0.085, 0.3, 6), MAT.heroHorse, ex, 1.57, 0.57);
      ear.rotation.z = ex * 0.8;
      addMesh(bodyGrp, new THREE.SphereGeometry(0.035, 7, 5), MAT.eye, ex * 1.45, 1.34, 0.79);
    });
    addMesh(bodyGrp, new THREE.BoxGeometry(0.35, 0.045, 0.055), MAT.leather, 0, 1.19, 1.015);
    addMesh(bodyGrp, new THREE.BoxGeometry(0.045, 0.38, 0.04), MAT.leather, 0, 1.37, 0.86);
    addMesh(bodyGrp, new THREE.SphereGeometry(0.045, 7, 5), MAT.heroGold, 0, 1.49, 0.88);
    for (let i = 0; i < 5; i++) {
      addMesh(bodyGrp, new THREE.BoxGeometry(0.11, 0.19, 0.2), MAT.leather, 0, 1.32 - i * 0.12, 0.37 - i * 0.035);
    }

    [[-0.23, 0.32], [0.23, 0.32], [-0.23, -0.37], [0.23, -0.37]].forEach(([lx, lz], index) => {
      const leg = addMesh(bodyGrp, new THREE.CylinderGeometry(0.065, 0.09, 0.54, 8), MAT.heroHorseShade, lx, 0.31, lz);
      leg.rotation.x = index % 2 ? 0.12 : -0.12;
      addMesh(bodyGrp, new THREE.CylinderGeometry(0.095, 0.105, 0.11, 8), MAT.leather, lx, 0.06, lz + (index % 2 ? 0.03 : -0.03));
    });
    const tail = addMesh(bodyGrp, new THREE.ConeGeometry(0.16, 0.72, 8), MAT.leather, 0, 0.58, -0.69);
    tail.rotation.x = -0.32;

    // Royal caparison, saddle and polished trim.
    addMesh(bodyGrp, new THREE.BoxGeometry(0.77, 0.38, 0.72), MAT.cape, 0, 0.82, -0.04);
    addMesh(bodyGrp, new THREE.BoxGeometry(0.8, 0.055, 0.75), MAT.heroGold, 0, 0.64, -0.04);
    addMesh(bodyGrp, new THREE.BoxGeometry(0.49, 0.15, 0.54), MAT.leather, 0, 1.04, -0.03);
    addMesh(bodyGrp, new THREE.BoxGeometry(0.52, 0.06, 0.57), MAT.heroGold, 0, 1.12, -0.03);
    addMesh(bodyGrp, new THREE.BoxGeometry(0.42, 0.28, 0.08), MAT.heroGold, 0, 0.94, 0.53);

    // Rider: boots, breastplate, pauldrons, helmet, visor and plume.
    [-0.24, 0.24].forEach(rx => addMesh(bodyGrp, new THREE.BoxGeometry(0.12, 0.42, 0.15), MAT.leather, rx, 1.23, 0));
    addMesh(bodyGrp, new THREE.CylinderGeometry(0.22, 0.27, 0.53, 10), MAT.heroArmor, 0, 1.48, 0);
    addMesh(bodyGrp, new THREE.BoxGeometry(0.32, 0.3, 0.08), MAT.heroGold, 0, 1.51, 0.23);
    [-0.27, 0.27].forEach(rx => {
      addMesh(bodyGrp, new THREE.SphereGeometry(0.14, 9, 7), MAT.heroGold, rx, 1.64, 0);
      addMesh(bodyGrp, new THREE.CylinderGeometry(0.07, 0.08, 0.35, 7), MAT.heroArmor, rx, 1.42, 0.08);
    });
    addMesh(bodyGrp, new THREE.SphereGeometry(0.18, 12, 9), MAT.heroSkin, 0, 1.85, 0.02);
    addMesh(bodyGrp, new THREE.SphereGeometry(0.215, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.62), MAT.heroGold, 0, 1.92, 0);
    addMesh(bodyGrp, new THREE.BoxGeometry(0.34, 0.07, 0.07), MAT.enemyDark, 0, 1.87, 0.18);
    addMesh(bodyGrp, new THREE.BoxGeometry(0.045, 0.19, 0.06), MAT.heroGold, 0, 1.86, 0.22);
    addMesh(bodyGrp, new THREE.ConeGeometry(0.09, 0.48, 7), MAT.cape, 0, 2.23, -0.02);
    const cape = addMesh(bodyGrp, new THREE.PlaneGeometry(0.52, 0.72), MAT.cape, 0, 1.38, -0.27);
    cape.rotation.x = 0.24;

    const sword = addMesh(bodyGrp, new THREE.BoxGeometry(0.065, 0.75, 0.09), MAT.ivory, 0.44, 1.42, 0.1);
    sword.rotation.z = -0.36;
    const guard = addMesh(bodyGrp, new THREE.BoxGeometry(0.23, 0.065, 0.09), MAT.heroGold, 0.31, 1.09, 0.1);
    guard.rotation.z = -0.36;
    const shield = addShield(bodyGrp, MAT.heroArmor, -0.41, 1.45, 0.18, 0.72);
    shield.rotation.z = -0.12;

    makeShadow(bodyGrp);
    root.add(bodyGrp);
    decorateWithGlb(bodyGrp, 'hero');

    const stackGrp = new THREE.Group();
    stackGrp.position.set(0, 1.28, -0.42);
    const stackCoins = [];
    for (let i = 0; i < 24; i++) {
      const coin = new THREE.Mesh(GEO.coin, MAT.goldCoin);
      coin.position.y = i * 0.11;
      coin.visible = false;
      coin.castShadow = true;
      stackGrp.add(coin);
      stackCoins.push(coin);
    }
    root.add(stackGrp);

    const cleaveRing = new THREE.Mesh(new THREE.RingGeometry(3.0, 4.9, 48), MAT.cyanGlow);
    cleaveRing.rotation.x = -Math.PI / 2;
    cleaveRing.position.y = 0.28;
    cleaveRing.visible = false;
    root.add(cleaveRing);

    worldGroup.add(root);
    return { root, bodyGrp, buffRing, stackGrp, stackCoins, cleaveRing, halo };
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
    return g;
  }

  function createMineMesh(m) {
    const g = new THREE.Group();
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 0), MAT.cliff);
    rock.position.y = 0.9; rock.scale.set(1.35, 0.95, 1.15);
    g.add(rock);
    addArch(g, 1.28, 1.38, 0.16, MAT.woodDark, 0, 0.08, 1.08);
    addArch(g, 0.94, 1.12, 0.06, MAT.enemyDark, 0, 0.1, 1.27);
    addMesh(g, new THREE.BoxGeometry(2.0, 0.16, 0.18), MAT.heroGold, 0, 1.46, 1.18);
    for (let i = 0; i < 5; i++) {
      const ore = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), MAT.goldCoin);
      ore.position.set((i - 2) * 0.42, 1.15 + (i % 2) * 0.28, 0.9);
      g.add(ore);
    }
    addMesh(g, new THREE.BoxGeometry(1.9, 0.2, 0.2), MAT.wood, 0, 1.4, 1.2);
    addMesh(g, new THREE.CylinderGeometry(0.1, 0.1, 1.35, 6), MAT.woodDark, -0.8, 0.7, 1.2);
    addMesh(g, new THREE.CylinderGeometry(0.1, 0.1, 1.35, 6), MAT.woodDark, 0.8, 0.7, 1.2);
    // Soft glow under ores
    const oreGlow = new THREE.Mesh(
      new THREE.CircleGeometry(0.9, 16),
      new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.2, depthWrite: false })
    );
    oreGlow.rotation.x = -Math.PI / 2;
    oreGlow.position.set(0, 0.06, 1.0);
    g.add(oreGlow);
    g.position.set(m.x, 0, m.z);
    makeShadow(g);
    worldGroup.add(g);

    const tg = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.18, 1.4), MAT.wood);
    top.position.y = 0.72;
    tg.add(top);
    [[-0.9, -0.48], [0.9, -0.48], [-0.9, 0.48], [0.9, 0.48]].forEach(([lx, lz]) => {
      addMesh(tg, new THREE.CylinderGeometry(0.09, 0.11, 0.72, 7), MAT.woodDark, lx, 0.36, lz);
    });
    const tableCoins = [];
    for (let i = 0; i < 18; i++) {
      const c = new THREE.Mesh(GEO.coin, MAT.goldCoin);
      const col = (i % 3) - 1, row = Math.floor(i / 3);
      c.position.set(col * 0.56, 0.88 + row * 0.11, 0);
      c.visible = false;
      tg.add(c);
      tableCoins.push(c);
    }
    tg.position.set(m.tableX, 0, m.tableZ);
    makeShadow(tg);
    worldGroup.add(tg);
    return { rockGrp: g, tableGrp: tg, tableCoins };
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
    return g;
  }

  function createTowerMesh(t) {
    if (t.mesh) worldGroup.remove(t.mesh);
    const g = new THREE.Group();
    addMesh(g, new THREE.CylinderGeometry(1.05, 1.18, 0.24, 12), MAT.stoneTrim, 0, 0.12, 0);
    [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]].forEach(([lx, lz]) => {
      addMesh(g, new THREE.CylinderGeometry(0.11, 0.13, 1.75, 7), MAT.woodDark, lx, 0.88, lz);
    });
    if (t.type === 'bunker') {
      addMesh(g, new THREE.BoxGeometry(1.95, 1.85, 1.95), MAT.stone, 0, 1.28, 0);
      addMesh(g, new THREE.BoxGeometry(2.15, 0.25, 2.15), MAT.stoneTrim, 0, 2.25, 0);
      addBattlements(g, 1.9, 1.9, 2.52, MAT.stoneTrim);
      addArch(g, 0.62, 0.95, 0.1, MAT.woodDark, 0, 0.55, 0.97);
      addMesh(g, new THREE.BoxGeometry(0.3, 0.35, 0.08), MAT.windowGlow, 0, 1.75, 1.0);
    } else {
      addMesh(g, new THREE.BoxGeometry(1.75, 0.34, 1.75), MAT.wood, 0, 1.75, 0);
      addMesh(g, new THREE.BoxGeometry(1.82, 0.08, 1.82), MAT.heroGold, 0, 1.94, 0);
      const topMat = t.type === 'cannon' ? MAT.cannonBall : t.type === 'ice' ? MAT.iceShard : MAT.roofBlue;
      addMesh(g, new THREE.ConeGeometry(1.2, 1.25, 4), topMat, 0, 2.55, 0, 1, 1, 1, Math.PI / 4);
      if (t.type === 'cannon') {
        const barrel = addMesh(g, new THREE.CylinderGeometry(0.16, 0.22, 1.05, 10), MAT.cannonBall, 0, 1.95, 0.6);
        barrel.rotation.x = Math.PI / 2;
      } else if (t.type === 'ice') {
        addMesh(g, new THREE.OctahedronGeometry(0.38), MAT.iceShard, 0, 3.0, 0);
      } else {
        addMesh(g, new THREE.CylinderGeometry(0.08, 0.08, 0.95, 6), MAT.woodDark, 0.35, 2.2, 0.35);
        addMesh(g, new THREE.SphereGeometry(0.1, 8, 6), MAT.heroGold, 0.35, 2.7, 0.35);
      }
    }
    g.position.set(t.x, 0, t.z);
    makeShadow(g);
    worldGroup.add(g);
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
      const scale = kind === 'boss' ? 1.8 : kind === 'giant' ? 1.38 : 1;
      const mat = kind === 'thief' ? MAT.thief : kind === 'boss' ? MAT.boss : MAT.redEnemy;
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
        if (kind === 'giant' || kind === 'boss') {
          addMesh(g, new THREE.BoxGeometry(0.65 * scale, 0.14 * scale, 0.4 * scale), MAT.enemyDark, 0, 0.72 * scale, 0);
        }
        if (kind === 'boss') {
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
    if (isAlly) decorateWithGlb(g, 'ally');
    else if (kind === 'grunt') decorateWithGlb(g, 'grunt');
    else if (kind === 'giant') decorateWithGlb(g, 'giant');
    else if (kind === 'boss') decorateWithGlb(g, 'boss');
    else if (kind === 'thief') decorateWithGlb(g, 'thief');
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
    worldGroup.add(group);
    return group;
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
        x: 0, z: -3.5, vx: 0, vz: 0, rotY: Math.PI,
        speed: 9.8, gold: 50,
        cleaveCd: 0, cleaveMaxCd: 6, cleaveFlash: 0,
        hornCd: 0, hornMaxCd: 14, buffTimer: 0,
        anim: 0, lagX: 0, lagZ: 0,
        gfx: createHeroMesh()
      },
      camera: { x: 0, z: -3.5 },
      yards: {
        center: { id: 'center', x: -6, z: -10, w: 12, h: 12, unlocked: true, fencesBuilt: false },
        left:   { id: 'left',   x: -18, z: -10, w: 12, h: 12, unlocked: false, fencesBuilt: false },
        right:  { id: 'right',  x: 6, z: -10, w: 12, h: 12, unlocked: false, fencesBuilt: false },
        front:  { id: 'front',  x: -6, z: 2, w: 12, h: 12, unlocked: false, fencesBuilt: false }
      },
      keep: { x: 0, z: -7.2, hp: 500, maxHp: 500 },
      mines: [
        { id: 'm1', x: -9.5, z: -15.5, unlocked: true, level: 1, tableX: -6.2, tableZ: -13.2, stored: 14, maxStore: 42, timer: 0, rate: 1.5, miner: false },
        { id: 'm2', x: 9.5, z: -15.5, unlocked: false, level: 1, tableX: 6.2, tableZ: -13.2, stored: 0, maxStore: 48, timer: 0, rate: 1.3, miner: false }
      ],
      barracks: [
        { id: 'b_c', yard: 'center', x: -2.6, z: -5.2, unlocked: false, level: 1, timer: 0, interval: 3.1, mesh: null },
        { id: 'b_l', yard: 'left',   x: -12,  z: -5.5, unlocked: false, level: 1, timer: 0, interval: 2.8, mesh: null },
        { id: 'b_r', yard: 'right',  x: 12,   z: -5.5, unlocked: false, level: 1, timer: 0, interval: 2.8, mesh: null }
      ],
      towers: [
        { id: 't_cl', yard: 'center', x: -6, z: 2, built: false, type: 'arrow', level: 1, cd: 0, hp: 0, maxHp: 0, mesh: null },
        { id: 't_cr', yard: 'center', x: 6,  z: 2, built: false, type: 'arrow', level: 1, cd: 0, hp: 0, maxHp: 0, mesh: null },
        { id: 't_ll', yard: 'left',   x: -18, z: 2, built: false, type: 'arrow', level: 1, cd: 0, hp: 0, maxHp: 0, mesh: null },
        { id: 't_rr', yard: 'right',  x: 18,  z: 2, built: false, type: 'arrow', level: 1, cd: 0, hp: 0, maxHp: 0, mesh: null },
        { id: 't_fl', yard: 'front',  x: -6, z: 14, built: false, type: 'arrow', level: 1, cd: 0, hp: 0, maxHp: 0, mesh: null },
        { id: 't_fr', yard: 'front',  x: 6,  z: 14, built: false, type: 'arrow', level: 1, cd: 0, hp: 0, maxHp: 0, mesh: null }
      ],
      workers: [], collectorsUnlocked: false,
      pads: [], allies: [], enemies: [], projectiles: [], coins: [], flyingCoins: [], corpses: [], particles: [],
      walls: [], blockers: [],
      wave: 0, maxWaves: 8, waveState: 'prep', waveTimer: 7, spawnQueue: [], spawnTimer: 0,
      activeTowerChoice: null
    };

    createKeepMesh(state.keep.x, state.keep.z);
    state.mines.forEach(m => { m.gfx = createMineMesh(m); m.gfx.rockGrp.visible = m.unlocked; m.gfx.tableGrp.visible = m.unlocked; });
    syncCourtyardFences();
    rebuildPads();
    showBanner('金甲王国就绪，踩虚线框造骑兵营', 2.8);
    updateHUD();
  }

  function syncCourtyardFences() {
    const yC = state.yards.center, yL = state.yards.left, yR = state.yards.right, yF = state.yards.front;
    if (state.fenceGroup) worldGroup.remove(state.fenceGroup);
    state.fenceGroup = new THREE.Group();
    const prevWG = worldGroup;
    worldGroup = state.fenceGroup;

    buildFenceSegment(yC.x, yC.z, yC.x + yC.w, yC.z, true);
    if (!yL.unlocked) buildFenceSegment(yC.x, yC.z, yC.x, yC.z + yC.h, false);
    if (!yR.unlocked) buildFenceSegment(yC.x + yC.w, yC.z, yC.x + yC.w, yC.z + yC.h, false);
    buildFenceSegment(yC.x, yC.z + yC.h, yC.x + yC.w, yC.z + yC.h, true);

    if (yL.unlocked) {
      buildFenceSegment(yL.x, yL.z, yL.x + yL.w, yL.z, true);
      buildFenceSegment(yL.x, yL.z, yL.x, yL.z + yL.h, false);
      buildFenceSegment(yL.x, yL.z + yL.h, yL.x + yL.w, yL.z + yL.h, false);
      buildFenceSegment(yL.x + yL.w, yL.z, yL.x + yL.w, yL.z + yL.h, true);
    }
    if (yR.unlocked) {
      buildFenceSegment(yR.x, yR.z, yR.x + yR.w, yR.z, true);
      buildFenceSegment(yR.x + yR.w, yR.z, yR.x + yR.w, yR.z + yR.h, false);
      buildFenceSegment(yR.x, yR.z + yR.h, yR.x + yR.w, yR.z + yR.h, false);
      buildFenceSegment(yR.x, yR.z, yR.x, yR.z + yR.h, true);
    }
    if (yF.unlocked) {
      buildFenceSegment(yF.x, yF.z, yF.x, yF.z + yF.h, false);
      buildFenceSegment(yF.x + yF.w, yF.z, yF.x + yF.w, yF.z + yF.h, false);
      buildFenceSegment(yF.x, yF.z + yF.h, yF.x + yF.w, yF.z + yF.h, true);
    }
    worldGroup = prevWG;
    worldGroup.add(state.fenceGroup);
    rebuildColliders();
  }

  // Lightweight gameplay collision: fence segments + circular buildings. No unit-vs-unit physics.
  const FENCE_GAP = 1.65;
  const FENCE_HALF = 0.14;
  const MAP_BOUNDS = { minX: -21, maxX: 21, minZ: -16.5, maxZ: 27 };

  function pushFenceWall(x1, z1, x2, z2, gapCenter = false) {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    if (len < 0.01) return;
    if (!gapCenter) {
      state.walls.push({ x1, z1, x2, z2 });
      return;
    }
    const ux = dx / len, uz = dz / len;
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    state.walls.push({ x1, z1, x2: mx - ux * FENCE_GAP, z2: mz - uz * FENCE_GAP });
    state.walls.push({ x1: mx + ux * FENCE_GAP, z1: mz + uz * FENCE_GAP, x2, z2 });
  }

  function rebuildColliders() {
    if (!state) return;
    state.walls = [];
    state.blockers = [];

    const yC = state.yards.center, yL = state.yards.left, yR = state.yards.right, yF = state.yards.front;
    pushFenceWall(yC.x, yC.z, yC.x + yC.w, yC.z, true);
    if (!yL.unlocked) pushFenceWall(yC.x, yC.z, yC.x, yC.z + yC.h, false);
    if (!yR.unlocked) pushFenceWall(yC.x + yC.w, yC.z, yC.x + yC.w, yC.z + yC.h, false);
    pushFenceWall(yC.x, yC.z + yC.h, yC.x + yC.w, yC.z + yC.h, true);
    if (yL.unlocked) {
      pushFenceWall(yL.x, yL.z, yL.x + yL.w, yL.z, true);
      pushFenceWall(yL.x, yL.z, yL.x, yL.z + yL.h, false);
      pushFenceWall(yL.x, yL.z + yL.h, yL.x + yL.w, yL.z + yL.h, false);
      pushFenceWall(yL.x + yL.w, yL.z, yL.x + yL.w, yL.z + yL.h, true);
    }
    if (yR.unlocked) {
      pushFenceWall(yR.x, yR.z, yR.x + yR.w, yR.z, true);
      pushFenceWall(yR.x + yR.w, yR.z, yR.x + yR.w, yR.z + yR.h, false);
      pushFenceWall(yR.x, yR.z + yR.h, yR.x + yR.w, yR.z + yR.h, false);
      pushFenceWall(yR.x, yR.z, yR.x, yR.z + yR.h, true);
    }
    if (yF.unlocked) {
      pushFenceWall(yF.x, yF.z, yF.x, yF.z + yF.h, false);
      pushFenceWall(yF.x + yF.w, yF.z, yF.x + yF.w, yF.z + yF.h, false);
      pushFenceWall(yF.x, yF.z + yF.h, yF.x + yF.w, yF.z + yF.h, true);
    }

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
      if (t.built) state.blockers.push({ x: t.x, z: t.z, r: 1.05 });
    });
  }

  function hitsSolid(x, z, radius) {
    if (x - radius < MAP_BOUNDS.minX || x + radius > MAP_BOUNDS.maxX) return true;
    if (z - radius < MAP_BOUNDS.minZ || z + radius > MAP_BOUNDS.maxZ) return true;
    for (let i = 0; i < state.blockers.length; i++) {
      const b = state.blockers[i];
      if (Math.hypot(x - b.x, z - b.z) < radius + b.r) return true;
    }
    const need = radius + FENCE_HALF;
    for (let i = 0; i < state.walls.length; i++) {
      const w = state.walls[i];
      const dx = w.x2 - w.x1, dz = w.z2 - w.z1;
      const len2 = dx * dx + dz * dz;
      if (len2 < 1e-8) continue;
      let t = ((x - w.x1) * dx + (z - w.z1) * dz) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = w.x1 + dx * t, cz = w.z1 + dz * t;
      if (Math.hypot(x - cx, z - cz) < need) return true;
    }
    return false;
  }

  function separateFromSolids(ent, radius) {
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
    const need = radius + FENCE_HALF;
    for (let i = 0; i < state.walls.length; i++) {
      const w = state.walls[i];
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
    ent.x = Math.max(MAP_BOUNDS.minX + radius, Math.min(MAP_BOUNDS.maxX - radius, ent.x));
    ent.z = Math.max(MAP_BOUNDS.minZ + radius, Math.min(MAP_BOUNDS.maxZ - radius, ent.z));
  }

  function moveWithCollision(ent, dx, dz, radius) {
    separateFromSolids(ent, radius);
    if (dx === 0 && dz === 0) return false;
    const nx = ent.x + dx, nz = ent.z + dz;
    if (!hitsSolid(nx, nz, radius)) {
      ent.x = nx; ent.z = nz;
      return true;
    }
    let moved = false;
    if (dx !== 0 && !hitsSolid(ent.x + dx, ent.z, radius)) {
      ent.x += dx;
      moved = true;
    }
    if (dz !== 0 && !hitsSolid(ent.x, ent.z + dz, radius)) {
      ent.z += dz;
      moved = true;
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
    if (m1.level < 3) pads.push({ id: 'p_m1_up', x: -13.0, z: -13.2, cost: m1.level === 1 ? 45 : 95, paid: 0, icon: 'mine-up', kind: 'mine_up', target: m1, charge: 0 });
    if (!m1.miner) pads.push({ id: 'p_m1_mn', x: -9.5, z: -11.2, cost: 55, paid: 0, icon: 'worker', kind: 'hire_miner', target: m1, charge: 0 });

    const m2 = s.mines[1];
    if (!m2.unlocked) pads.push({ id: 'p_m2', x: 9.5, z: -13.2, cost: 70, paid: 0, icon: 'mine', kind: 'mine_unlock', target: m2, charge: 0 });
    else {
      if (m2.level < 3) pads.push({ id: 'p_m2_up', x: 13.0, z: -13.2, cost: m2.level === 1 ? 60 : 110, paid: 0, icon: 'mine-up', kind: 'mine_up', target: m2, charge: 0 });
      if (!m2.miner) pads.push({ id: 'p_m2_mn', x: 9.5, z: -11.2, cost: 65, paid: 0, icon: 'worker', kind: 'hire_miner', target: m2, charge: 0 });
    }

    if (!s.collectorsUnlocked) pads.push({ id: 'p_col', x: 0, z: -11.5, cost: 85, paid: 0, icon: 'pack', kind: 'hire_collectors', charge: 0 });

    if (!s.yards.left.unlocked) pads.push({ id: 'p_yl', x: -8.0, z: -4.0, cost: 75, paid: 0, icon: 'land', kind: 'yard', target: s.yards.left, charge: 0 });
    else {
      const bL = s.barracks[1];
      if (!bL.unlocked) pads.push({ id: 'p_bl', x: bL.x, z: bL.z + 2.1, cost: 60, paid: 0, icon: 'horse', kind: 'barracks', target: bL, charge: 0 });
      else if (bL.level < 3) pads.push({ id: 'p_bl_up', x: bL.x, z: bL.z + 2.2, cost: bL.level === 1 ? 80 : 130, paid: 0, icon: 'horse-up', kind: 'barracks_up', target: bL, charge: 0 });
    }

    if (!s.yards.right.unlocked) pads.push({ id: 'p_yr', x: 8.0, z: -4.0, cost: 75, paid: 0, icon: 'land', kind: 'yard', target: s.yards.right, charge: 0 });
    else {
      const bR = s.barracks[2];
      if (!bR.unlocked) pads.push({ id: 'p_br', x: bR.x, z: bR.z + 2.1, cost: 60, paid: 0, icon: 'horse', kind: 'barracks', target: bR, charge: 0 });
      else if (bR.level < 3) pads.push({ id: 'p_br_up', x: bR.x, z: bR.z + 2.2, cost: bR.level === 1 ? 80 : 130, paid: 0, icon: 'horse-up', kind: 'barracks_up', target: bR, charge: 0 });
    }

    if (!s.yards.front.unlocked) pads.push({ id: 'p_yf', x: 0, z: 4.2, cost: 95, paid: 0, icon: 'shield', kind: 'yard', target: s.yards.front, charge: 0 });

    s.towers.forEach(t => {
      if (!s.yards[t.yard].unlocked) return;
      if (!t.built) pads.push({ id: 'p_' + t.id, x: t.x, z: t.z + 1.5, cost: 35, paid: 0, icon: 'arrow', kind: 'tower_build', target: t, charge: 0 });
      else if (t.level === 1) pads.push({ id: 'p_up_' + t.id, x: t.x, z: t.z + 1.5, cost: 0, paid: 0, icon: 'star', kind: 'tower_branch', target: t, charge: 0 });
    });

    if (s.pads.length) {
      pads.forEach(np => {
        const old = s.pads.find(op => op.id === np.id);
        if (old) { np.paid = old.paid; np.charge = old.charge; }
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
    keys[e.code] = true;
    if (e.code === 'Space') { e.preventDefault(); triggerCleave(); }
    if (e.code === 'KeyE') triggerHorn();
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  webglWrap.addEventListener('pointerdown', e => {
    if (state.over) return;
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

  skCleave.onclick = () => triggerCleave();
  skHorn.onclick = () => triggerHorn();

  function triggerCleave() {
    if (state.over || state.hero.cleaveCd > 0) return;
    const h = state.hero;
    h.cleaveCd = h.cleaveMaxCd; h.cleaveFlash = 0.35;
    h.gfx.cleaveRing.visible = true;
    window.KingdomModels?.action(h.gfx.bodyGrp, '2H_Melee_Attack_Spin');
    playTone(220, 0.22, 'sawtooth', 0.08, -120);
    state.enemies.forEach(en => {
      const d = Math.hypot(en.x - h.x, en.z - h.z);
      if (d < 5.2) {
        damageEnemy(en, 65);
        const a = Math.atan2(en.z - h.z, en.x - h.x);
        en.x += Math.cos(a) * 1.4; en.z += Math.sin(a) * 1.4;
      }
    });
  }

  function triggerHorn() {
    if (state.over || state.hero.hornCd > 0) return;
    state.hero.hornCd = state.hero.hornMaxCd; state.hero.buffTimer = 6.5;
    playTone(392, 0.35, 'triangle', 0.08, 120);
    showBanner('全军鼓舞：攻速与移速提升', 2.0);
  }

  function openTowerChoice(tower) {
    if (state.activeTowerChoice && state.activeTowerChoice.tower === tower) return;
    state.activeTowerChoice = { tower };
    branchLayer.innerHTML = '';
    const opts = [
      { type: 'cannon', icon: 'cannon', label: '火炮塔', cost: 75, dx: -58, dy: -46 },
      { type: 'ice',    icon: 'snowflake', label: '寒霜塔', cost: 70, dx: 0,   dy: -70 },
      { type: 'bunker', icon: 'shield', label: '护卫堡', cost: 80, dx: 58,  dy: -46 }
    ];
    opts.forEach(o => {
      const btn = document.createElement('button');
      btn.className = 'branch-btn';
      btn.innerHTML = `<span class="b-ico">${iconSvg(o.icon)}</span><span class="b-cost">${o.cost}</span>`;
      btn.setAttribute('aria-label', `${o.label}，${o.cost} 金币`);
      btn.title = o.label;
      btn.onclick = ev => {
        ev.stopPropagation();
        if (state.hero.gold < o.cost) {
          playTone(130, 0.14, 'square', 0.05);
          showBanner(`金币不足！需要 ${o.cost}`, 1.3);
          return;
        }
        state.hero.gold -= o.cost;
        tower.type = o.type; tower.level = 2;
        if (o.type === 'bunker') { tower.maxHp = 450; tower.hp = 450; }
        createTowerMesh(tower);
        spawnDust3D(tower.x, tower.z, 10);
        playTone(580, 0.25, 'triangle', 0.08, 220);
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
  function startNextWave() {
    state.wave++;
    state.waveState = 'combat';
    const w = state.wave, q = [];
    for (let i = 0; i < 5 + w * 3; i++) q.push('grunt');
    if (w >= 2) for (let i = 0; i < Math.floor(w / 2) + 1; i++) q.push('wolf');
    if (w >= 3) for (let i = 0; i < Math.floor(w / 2); i++) q.push('giant');
    if (w >= 2 && w % 2 === 0) q.push('thief');
    if (w === state.maxWaves) q.push('boss');
    state.spawnQueue = q; state.spawnTimer = 0.2;
    if (w === state.maxWaves) showBanner('最终波：红甲巨王降临', 3.0);
    else if (q.includes('thief')) showBanner(`第 ${w} 波来袭，注意拦截偷金贼`, 2.4);
    else showBanner(`第 ${w} 波敌军进攻`, 2.0);
  }

  function spawnEnemy(kind) {
    const x = (Math.random() - 0.5) * 1.8, z = 28;
    const wS = 1 + (state.wave - 1) * 0.16;
    const cfg = {
      grunt: { hp: 38 * wS, spd: 2.6, dmg: 8,  rng: 1.0, rate: 0.9, rew: 6,   elite: false },
      wolf:  { hp: 28 * wS, spd: 4.6, dmg: 7,  rng: 0.95,rate: 0.7, rew: 7,   elite: false },
      giant: { hp: 190 * wS,spd: 1.7, dmg: 22, rng: 1.25,rate: 1.4, rew: 22,  elite: true },
      thief: { hp: 65 * wS, spd: 5.2, dmg: 4,  rng: 0.9, rate: 0.8, rew: 45,  elite: true },
      boss:  { hp: 720,     spd: 1.45,dmg: 38, rng: 1.6, rate: 1.5, rew: 120, elite: true }
    }[kind];
    state.enemies.push({
      kind, x, z, hp: cfg.hp, maxHp: cfg.hp, speed: cfg.spd, dmg: cfg.dmg,
      range: cfg.rng, atkRate: cfg.rate, reward: cfg.rew, elite: cfg.elite,
      cd: 0, flash: 0, chill: 0, laneOffset: (Math.random() - 0.5) * 1.4,
      mesh: createUnitMesh(kind, false)
    });
  }

  function spawnAlly(b) {
    const hp = 52 + (b.level - 1) * 24;
    state.allies.push({
      x: b.x + (Math.random() - 0.5) * 0.6, z: b.z + 1.1,
      hp, maxHp: hp, dmg: 14 + (b.level - 1) * 6, speed: 4.5, cd: 0, flash: 0,
      laneOffset: (Math.random() - 0.5) * 1.2, yard: b.yard, stage: b.yard === 'center' ? 1 : 0,
      mesh: createUnitMesh('ally', true)
    });
  }

  function damageEnemy(en, dmg) {
    en.hp -= dmg; en.flash = 0.12;
    if (en.hp <= 0 && !en.dead) {
      en.dead = true; state.kills++;
      window.KingdomModels?.retire(en.mesh);
      worldGroup.remove(en.mesh);
      playTone(300, 0.08, 'triangle', 0.03, -80);
      const cnt = Math.min(7, Math.max(1, Math.ceil(en.reward / 6)));
      const each = Math.ceil(en.reward / cnt);
      for (let i = 0; i < cnt; i++) {
        const a = Math.random() * Math.PI * 2, d = 0.3 + Math.random() * 1.1;
        const cm = new THREE.Mesh(GEO.coin, MAT.goldCoin);
        const cx = en.x + Math.cos(a) * d, cz = en.z + Math.sin(a) * d;
        cm.position.set(cx, 0.25, cz); cm.castShadow = true;
        worldGroup.add(cm);
        state.coins.push({ x: cx, z: cz, val: i === 0 ? Math.max(1, en.reward - each * (cnt - 1)) : each, pop: 1, mesh: cm });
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

  function spawnFlyingCoin3D(sx, sy, sz, tx, ty, tz, followHero = false) {
    const m = new THREE.Mesh(GEO.coin, MAT.goldCoin);
    m.position.set(sx, sy, sz);
    worldGroup.add(m);
    state.flyingCoins.push({ sx, sy, sz, tx, ty, tz, t: 0, dur: 0.22, followHero, mesh: m });
  }

  // ==================== UPDATE LOOP ====================
  function update(dt) {
    if (state.over) return;
    state.time += dt;
    if (state.bannerTimer > 0) {
      state.bannerTimer -= dt;
      if (state.bannerTimer <= 0) bannerEl.classList.remove('show');
    }

    // Ambient animations
    animFlags.forEach((f, i) => {
      f.rotation.y = Math.sin(state.time * 2.2 + i) * 0.35;
    });
    if (portalPulse) {
      portalPulse.t += dt;
      const s = 1 + Math.sin(portalPulse.t * 3) * 0.08;
      portalPulse.ring.scale.setScalar(s);
      portalPulse.glow.material.opacity = 0.22 + Math.sin(portalPulse.t * 2.5) * 0.12;
    }
    if (state.hero.gfx.halo) {
      state.hero.gfx.halo.material.opacity = 0.65 + Math.sin(state.time * 3) * 0.2;
      state.hero.gfx.halo.rotation.z = state.time * 0.4;
    }

    const h = state.hero;
    if (h.cleaveCd > 0) h.cleaveCd = Math.max(0, h.cleaveCd - dt);
    if (h.cleaveFlash > 0) {
      h.cleaveFlash = Math.max(0, h.cleaveFlash - dt);
      h.gfx.cleaveRing.scale.setScalar(1.1 - h.cleaveFlash);
      if (h.cleaveFlash <= 0) h.gfx.cleaveRing.visible = false;
    }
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
      moveWithCollision(h, h.vx * dt, h.vz * dt, 0.48);
      h.rotY = Math.atan2(ix, iz);
      h.anim += dt * 14;
    } else { h.vx = 0; h.vz = 0; }

    h.gfx.root.position.set(h.x, 0, h.z);
    h.gfx.bodyGrp.rotation.y = h.rotY;
    if (h.gfx.bodyGrp.userData.glbRig) {
      h.gfx.bodyGrp.position.y = 0;
      window.KingdomModels.update(h.gfx.bodyGrp, dt, ilen > 0.05);
    } else {
      h.gfx.bodyGrp.position.y = ilen > 0.05 ? Math.abs(Math.sin(h.anim)) * 0.14 : Math.sin(state.time * 2) * 0.02;
    }
    h.gfx.stackGrp.position.set(Math.sin(h.rotY) * 0.42, 1.0 + h.gfx.bodyGrp.position.y, Math.cos(h.rotY) * 0.42);

    const visCoins = Math.min(14, Math.ceil(h.gold / 12));
    h.gfx.stackCoins.forEach((c, idx) => { c.visible = idx < visCoins; });
    h.lagX += (-h.vx * 0.02 - h.lagX) * Math.min(1, dt * 10);
    h.lagZ += (-h.vz * 0.02 - h.lagZ) * Math.min(1, dt * 10);
    h.gfx.stackGrp.rotation.z = -h.lagX;
    h.gfx.stackGrp.rotation.x = h.lagZ;

    // Lush isometric-ish camera — show sky + courtyard depth
    state.camera.x += (h.x - state.camera.x) * Math.min(1, dt * 6.5);
    state.camera.z += (h.z - state.camera.z) * Math.min(1, dt * 6.5);
    camera.position.set(state.camera.x + 1.2, 17.2, state.camera.z + 18.8);
    camera.lookAt(state.camera.x, 1.1, state.camera.z - 1.8);
    dirLight.position.set(state.camera.x + 14, 28, state.camera.z + 8);
    dirLight.target.position.set(state.camera.x, 0, state.camera.z);

    if (Math.floor(state.time * 2.5) !== Math.floor((state.time - dt) * 2.5)) {
      state.enemies.forEach(en => { if (Math.hypot(en.x - h.x, en.z - h.z) < 2.4) damageEnemy(en, 11); });
    }

    state.mines.forEach(m => {
      if (!m.unlocked) return;
      m.timer += dt * (m.miner ? 1.85 : 1);
      const iv = Math.max(0.55, m.rate - (m.level - 1) * 0.32);
      if (m.timer >= iv) {
        m.timer = 0;
        if (m.stored < m.maxStore + (m.level - 1) * 20) m.stored += 4 + (m.level - 1) * 3;
      }
      const visT = Math.min(18, Math.ceil(m.stored / 3));
      m.gfx.tableCoins.forEach((c, idx) => { c.visible = idx < visT; });

      if (m.stored > 0 && Math.hypot(h.x - m.tableX, h.z - m.tableZ) < 2.5) {
        const take = Math.min(m.stored, Math.max(2, Math.ceil(m.stored * 0.35)));
        m.stored -= take; h.gold += take; state.totalGoldEarned += take;
        playTone(880 + Math.random() * 120, 0.08, 'sine', 0.04, 180);
        spawnFlyingCoin3D(m.tableX, 1.0, m.tableZ, h.x, 1.3, h.z, true);
      }
    });

    for (let i = state.coins.length - 1; i >= 0; i--) {
      const c = state.coins[i];
      c.pop = Math.max(0, c.pop - dt * 4);
      c.mesh.rotation.y += dt * 4;
      const d = Math.hypot(h.x - c.x, h.z - c.z);
      if (d < 3.4) {
        c.x += ((h.x - c.x) / Math.max(0.01, d)) * 16 * dt;
        c.z += ((h.z - c.z) / Math.max(0.01, d)) * 16 * dt;
        if (d < 0.9) {
          h.gold += c.val; state.totalGoldEarned += c.val;
          playTone(940 + Math.random() * 140, 0.07, 'sine', 0.035, 160);
          worldGroup.remove(c.mesh);
          state.coins.splice(i, 1);
          continue;
        }
      }
      c.mesh.position.set(c.x, 0.22 + c.pop * 0.5, c.z);
    }

    state.workers.forEach(w => {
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
            moveTowardsXZ(w, tc.x, tc.z, 5.8, dt);
            if (bd < 0.8) { w.gold += tc.val; worldGroup.remove(tc.mesh); state.coins.splice(state.coins.indexOf(tc), 1); }
          } else {
            let bt = null, ms = 5;
            state.mines.forEach(m => { if (m.unlocked && m.stored > ms) { ms = m.stored; bt = m; } });
            if (bt) {
              moveTowardsXZ(w, bt.tableX, bt.tableZ, 5.8, dt);
              if (Math.hypot(bt.tableX - w.x, bt.tableZ - w.z) < 1.1) {
                const tk = Math.min(bt.stored, 25 - w.gold); bt.stored -= tk; w.gold += tk;
              }
            } else if (w.gold > 0) deliverToHero3D(w, dt);
            else moveTowardsXZ(w, w.offset, -10.5, 4.0, dt);
          }
        } else deliverToHero3D(w, dt);
      }
      w.mesh.position.set(w.x, 0, w.z);
    });

    let onBranchPad = false;
    for (let i = state.pads.length - 1; i >= 0; i--) {
      const p = state.pads[i];
      if (Math.hypot(h.x - p.x, h.z - p.z) < 1.45) {
        if (p.kind === 'tower_branch') onBranchPad = true;
        if (p.charge < 0.35) {
          p.charge += dt;
          p.ring.visible = true;
          const sc = 0.4 + (p.charge / 0.35) * 0.65;
          p.ring.scale.setScalar(sc);
        } else {
          p.ring.visible = false;
          if (p.kind === 'tower_branch') {
            openTowerChoice(p.target);
          } else {
            const need = p.cost - p.paid;
            if (need > 0 && h.gold > 0) {
              p.spendAcc = (p.spendAcc || 0) + dt * 48;
              const step = Math.min(need, h.gold, Math.floor(p.spendAcc));
              if (step > 0) {
                p.spendAcc -= step; h.gold -= step; p.paid += step;
                playTone(520 + (p.paid / p.cost) * 300, 0.06, 'sine', 0.03);
                spawnFlyingCoin3D(h.x, 1.4, h.z, p.x, 0.2, p.z, false);
                const remStr = String(Math.max(0, p.cost - p.paid));
                if (remStr !== p.lastShownCost) {
                  p.lastShownCost = remStr;
                  p.mesh.material.map.dispose();
                  p.mesh.material.map = makeIconBadgeTexture(p.icon, remStr);
                  p.mesh.material.needsUpdate = true;
                }
              }
            }
            if (p.paid >= p.cost) completePad(p);
          }
        }
      } else {
        p.charge = Math.max(0, p.charge - dt * 2.5);
        p.ring.visible = false;
      }
    }
    if (!onBranchPad && state.activeTowerChoice) closeTowerChoice();

    state.barracks.forEach(b => {
      if (!b.unlocked) return;
      b.timer += dt * (h.buffTimer > 0 ? 1.45 : 1);
      if (b.timer >= b.interval) { b.timer = 0; if (state.allies.length < 36) spawnAlly(b); }
    });

    if (state.waveState === 'prep') {
      state.waveTimer -= dt;
      if (state.waveTimer <= 0) startNextWave();
    } else {
      if (state.spawnQueue.length > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) { spawnEnemy(state.spawnQueue.shift()); state.spawnTimer = 0.72; }
      } else if (state.enemies.length === 0) {
        if (state.wave >= state.maxWaves) endGame(true);
        else {
          state.waveState = 'prep'; state.waveTimer = 8;
          state.towers.forEach(t => { if (t.built && t.type === 'bunker') t.hp = t.maxHp; });
          showBanner(`第 ${state.wave} 波已击退，整备领地`, 2.2);
        }
      }
    }

    state.towers.forEach(t => {
      if (!t.built || t.type === 'bunker') return;
      t.cd -= dt * (h.buffTimer > 0 ? 1.4 : 1);
      if (t.cd <= 0) {
        const range = t.type === 'cannon' ? 9.8 : 9.2;
        let target = null, bestZ = -99;
        state.enemies.forEach(en => {
          if (Math.hypot(en.x - t.x, en.z - t.z) <= range && en.z > bestZ) { bestZ = en.z; target = en; }
        });
        if (target) {
          t.cd = t.type === 'cannon' ? 1.45 : t.type === 'ice' ? 1.15 : 0.65;
          const pm = new THREE.Mesh(
            t.type === 'arrow' ? new THREE.BoxGeometry(0.12, 0.12, 0.55) : new THREE.SphereGeometry(0.24, 8, 6),
            t.type === 'cannon' ? MAT.cannonBall : t.type === 'ice' ? MAT.iceShard : MAT.arrow
          );
          pm.position.set(t.x, 2.2, t.z);
          worldGroup.add(pm);
          state.projectiles.push({
            kind: t.type, x: t.x, y: 2.2, z: t.z, tx: target.x, tz: target.z, target,
            speed: t.type === 'cannon' ? 12 : 17, dmg: t.type === 'cannon' ? 38 : t.type === 'ice' ? 16 : 19, mesh: pm
          });
        }
      }
    });

    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const pr = state.projectiles[i];
      if (pr.target && !pr.target.dead) { pr.tx = pr.target.x; pr.tz = pr.target.z; }
      const dx = pr.tx - pr.x, dy = 0.6 - pr.y, dz = pr.tz - pr.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 0.6) {
        if (pr.kind === 'cannon') {
          playTone(110, 0.16, 'sawtooth', 0.05, -50);
          spawnDust3D(pr.tx, pr.tz, 6);
          state.enemies.forEach(en => { if (Math.hypot(en.x - pr.tx, en.z - pr.tz) <= 3.0) damageEnemy(en, pr.dmg); });
        } else if (pr.kind === 'ice') {
          state.enemies.forEach(en => { if (Math.hypot(en.x - pr.tx, en.z - pr.tz) <= 3.1) { damageEnemy(en, pr.dmg); en.chill = 2.4; } });
          const ring = new THREE.Mesh(GEO.ring, MAT.iceShard);
          ring.position.set(pr.tx, 0.15, pr.tz); ring.scale.setScalar(2.8);
          worldGroup.add(ring);
          state.particles.push({ x: pr.tx, y: 0.15, z: pr.tz, vx: 0, vy: 0, vz: 0, life: 0.25, maxLife: 0.25, mesh: ring, staticRing: true });
        } else if (pr.target && !pr.target.dead) {
          damageEnemy(pr.target, pr.dmg);
        }
        worldGroup.remove(pr.mesh);
        state.projectiles.splice(i, 1);
      } else {
        pr.x += (dx / dist) * pr.speed * dt;
        pr.y += (dy / dist) * pr.speed * dt;
        pr.z += (dz / dist) * pr.speed * dt;
        pr.mesh.position.set(pr.x, pr.y, pr.z);
        pr.mesh.lookAt(pr.tx, 0.6, pr.tz);
      }
    }

    for (let i = state.allies.length - 1; i >= 0; i--) {
      const a = state.allies[i];
      if (a.flash > 0) a.flash -= dt;
      if (a.cd > 0) a.cd -= dt;
      const spd = a.speed * (h.buffTimer > 0 ? 1.3 : 1);

      let target = null, bestD = 7.2;
      state.enemies.forEach(en => { const d = Math.hypot(en.x - a.x, en.z - a.z); if (d < bestD) { bestD = d; target = en; } });
      const prevX = a.x, prevZ = a.z;
      if (target) {
        if (bestD <= 1.05) {
          if (a.cd <= 0) {
            a.cd = h.buffTimer > 0 ? 0.52 : 0.72;
            window.KingdomModels?.action(a.mesh, '1H_Melee_Attack_Chop');
            damageEnemy(target, a.dmg);
          }
        } else moveTowardsXZ(a, target.x, target.z, spd, dt, a.mesh);
      } else {
        if (a.stage === 0) {
          moveTowardsXZ(a, a.laneOffset, 0.2, spd, dt, a.mesh);
          if (Math.hypot(a.laneOffset - a.x, 0.2 - a.z) < 0.8) a.stage = 1;
        } else {
          const patZ = state.yards.front.unlocked ? 16 : 6.5;
          if (a.z < patZ) moveTowardsXZ(a, a.laneOffset, patZ, spd, dt, a.mesh);
        }
      }
      a.mesh.position.set(a.x, 0, a.z);
      window.KingdomModels?.update(a.mesh, dt, Math.hypot(a.x - prevX, a.z - prevZ) > 0.001);
      if (a.hp <= 0) {
        window.KingdomModels?.retire(a.mesh);
        worldGroup.remove(a.mesh);
        const cm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.2, 0.9), MAT.corpse);
        cm.position.set(a.x, 0.1, a.z); cm.rotation.y = Math.random();
        worldGroup.add(cm);
        state.corpses.push({ x: a.x, z: a.z, life: 4.5, smokeT: 0, mesh: cm });
        state.allies.splice(i, 1);
      }
    }

    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const en = state.enemies[i];
      if (en.dead) { state.enemies.splice(i, 1); continue; }
      if (en.flash > 0) en.flash -= dt;
      if (en.chill > 0) en.chill -= dt;
      if (en.cd > 0) en.cd -= dt;
      const spd = en.speed * (en.chill > 0 ? 0.55 : 1);

      let target = null, bestD = 999, tType = 'keep';
      state.towers.forEach(t => {
        if (t.built && t.type === 'bunker' && t.hp > 1) {
          const d = Math.hypot(t.x - en.x, t.z - en.z);
          if (d < 5.5 && d < bestD) { bestD = d; target = t; tType = 'bunker'; }
        }
      });
      if (!target) {
        state.allies.forEach(a => {
          const d = Math.hypot(a.x - en.x, a.z - en.z);
          if (d < 4.5 && d < bestD) { bestD = d; target = a; tType = 'ally'; }
        });
      }
      if (!target) { target = state.keep; bestD = Math.hypot(target.x - en.x, target.z - en.z); tType = 'keep'; }

      const prevX = en.x, prevZ = en.z;
      if (bestD <= en.range + (tType === 'keep' ? 1.4 : tType === 'bunker' ? 0.9 : 0.35)) {
        if (en.cd <= 0) {
          en.cd = en.atkRate;
          window.KingdomModels?.action(en.mesh, '1H_Melee_Attack_Chop');
          if (tType === 'ally') { target.hp -= en.dmg; target.flash = 0.12; }
          else if (tType === 'bunker') target.hp = Math.max(1, target.hp - en.dmg);
          else { state.keep.hp -= en.dmg; if (state.keep.hp <= 0) { state.keep.hp = 0; endGame(false); } }
        }
      } else {
        const tx = tType === 'keep' ? (en.z > 4 ? en.laneOffset : 0) : target.x;
        moveTowardsXZ(en, tx, target.z, spd, dt, en.mesh);
      }
      en.mesh.position.set(en.x, 0, en.z);
      window.KingdomModels?.update(en.mesh, dt, Math.hypot(en.x - prevX, en.z - prevZ) > 0.001);
      en.mesh.traverse(c => {
        if (c.isMesh) {
          if (en.flash > 0) c.material = MAT.flashWhite;
          else if (en.chill > 0) c.material = MAT.chillIce;
          else c.material = c.userData.baseMaterial || MAT.redEnemy;
        }
      });
    }

    for (let i = state.corpses.length - 1; i >= 0; i--) {
      const cp = state.corpses[i];
      cp.life -= dt; cp.smokeT -= dt;
      if (cp.smokeT <= 0 && cp.life > 0.6) {
        cp.smokeT = 0.32;
        const sm = new THREE.Mesh(GEO.sphere1, MAT.smoke);
        sm.scale.setScalar(0.32); sm.position.set(cp.x, 0.25, cp.z);
        worldGroup.add(sm);
        state.particles.push({ x: cp.x, y: 0.25, z: cp.z, vx: (Math.random() - 0.5) * 0.4, vy: 1.2, vz: 0, life: 0.65, maxLife: 0.65, mesh: sm });
      }
      if (cp.life <= 0) { worldGroup.remove(cp.mesh); state.corpses.splice(i, 1); }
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
      if (u >= 1) { worldGroup.remove(fc.mesh); state.flyingCoins.splice(i, 1); }
    }

    updateHUD();
  }

  function deliverToHero3D(w, dt) {
    const h = state.hero;
    moveTowardsXZ(w, h.x, h.z, 6.5, dt);
    if (Math.hypot(h.x - w.x, h.z - w.z) < 1.2 && w.gold > 0) {
      h.gold += w.gold; state.totalGoldEarned += w.gold; w.gold = 0;
      playTone(900, 0.08, 'sine', 0.04, 150);
    }
  }

  function unitRadius(ent) {
    if (ent.kind === 'boss') return 0.72;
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

  function completePad(p) {
    playTone(520, 0.25, 'triangle', 0.09, 260);
    spawnDust3D(p.x, p.z, 10);
    if (p.kind === 'barracks') {
      p.target.unlocked = true; p.target.timer = p.target.interval - 0.3;
      p.target.mesh = createBarracksMesh(p.target);
      rebuildColliders();
    } else if (p.kind === 'barracks_up') {
      p.target.level++; p.target.interval = Math.max(1.8, p.target.interval - 0.45);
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
      state.workers.push({ type: 'miner', mineId: p.target.id, x: p.target.x, z: p.target.z + 0.8, mesh: wm });
    } else if (p.kind === 'hire_collectors') {
      state.collectorsUnlocked = true;
      [-1.5, 1.5].forEach(off => {
        const cm = createWorkerMesh('collector');
        cm.position.set(off, 0, -10.5);
        state.workers.push({ type: 'collector', x: off, z: -10.5, gold: 0, offset: off, mesh: cm });
      });
      showBanner('拾金小队已出动', 2.2);
    } else if (p.kind === 'yard') {
      p.target.unlocked = true;
      if (p.target.id === 'left') createYBranchRoad(-12, -4, 0, 1.2);
      if (p.target.id === 'right') createYBranchRoad(12, -4, 0, 1.2);
      syncCourtyardFences();
    } else if (p.kind === 'tower_build') {
      p.target.built = true; p.target.type = 'arrow';
      createTowerMesh(p.target);
      rebuildColliders();
    }
    rebuildPads();
  }

  function endGame(win) {
    state.over = true; closeTowerChoice();
    modalTitle.textContent = win ? '金甲王国大获全胜' : '主城陷落';
    modalTitle.style.color = win ? '#edcb78' : '#f08a7f';
    modalCrest.innerHTML = iconSvg(win ? 'crown' : 'shield');
    const yards = Object.values(state.yards).filter(y => y.unlocked).length;
    modalStats.innerHTML = `
      <div><span>坚持波次</span><b>${state.wave} / ${state.maxWaves}</b></div>
      <div><span>已开拓领地</span><b>${yards} 块</b></div>
      <div><span>击杀敌军</span><b>${state.kills}</b></div>
      <div><span>累计金币</span><b>${state.totalGoldEarned}</b></div>`;
    modal.classList.add('show');
    document.getElementById('modal-restart').focus();
  }

  function updateHUD() {
    uiGold.textContent = state.hero.gold;
    uiWave.textContent = `第 ${Math.max(1, state.wave)} / ${state.maxWaves} 波`;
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

    const kp = projectToScreen(state.keep.x, 4.2, state.keep.z);
    drawCapsuleHP(kp.x, kp.y, 58, 7, state.keep.hp / state.keep.maxHp, '#34d399');

    state.towers.forEach(t => {
      if (t.built && t.type === 'bunker' && t.hp < t.maxHp) {
        const sp = projectToScreen(t.x, 2.6, t.z);
        drawCapsuleHP(sp.x, sp.y, 38, 5, t.hp / t.maxHp, '#5eead4');
      }
    });

    state.enemies.forEach(en => {
      if (en.elite && en.hp < en.maxHp) {
        const sp = projectToScreen(en.x, en.kind === 'boss' ? 2.8 : 1.9, en.z);
        drawCapsuleHP(sp.x, sp.y, en.kind === 'boss' ? 54 : 34, 5, en.hp / en.maxHp, '#f87171');
      }
      if (en.kind === 'thief' || en.kind === 'boss') {
        const sp = projectToScreen(en.x, 1.2, en.z);
        if (sp.x < 10 || sp.x > viewW - 10 || sp.y < 10 || sp.y > viewH - 10 || sp.z > 1) {
          const cx = Math.max(24, Math.min(viewW - 24, sp.x));
          const cy = Math.max(92, Math.min(viewH - 24, sp.z > 1 ? viewH - 24 : sp.y));
          hctx.fillStyle = en.kind === 'thief' ? '#c084fc' : '#f87171';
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
    const mx = x => ((x + 24) / 48) * mw;
    const mz = z => ((z + 22) / 52) * mh;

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
    mctx.fillRect(mx(-1.4), mz(-10), mx(1.4) - mx(-1.4), mz(29) - mz(-10));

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
    camera.aspect = viewW / viewH;
    camera.updateProjectionMatrix();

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
