// Local KayKit GLB loading, skinned cloning and shared toon-material conversion.
(() => {
  const MODELS = {
    // KayKit Adventurers & Skeletons (animated characters)
    knight: { url: './assets/models/knight/Knight.glb' },
    barbarian: { url: './assets/models/barbarian/Barbarian.glb' },
    rogue: { url: './assets/models/rogue/Rogue_Hooded.glb' },
    rogueScout: { url: './assets/models/rogue/Rogue.glb' },
    skeleton: { url: './assets/models/skeleton/Skeleton_Warrior.glb' },
    skeletonMinion: { url: './assets/models/skeleton/Skeleton_Minion.glb' },
    skeletonMage: { url: './assets/models/skeleton/Skeleton_Mage.glb' },
    // Mounted archer & cavalry mount
    archerRider: { url: './assets/models/archer/rider.glb' },
    archerHorse: { url: './assets/models/archer/horse.glb' },
    archerBow: { url: './assets/models/archer/bow.glb' },
    archerArrow: { url: './assets/models/archer/arrow.glb' },
    // KayKit Medieval Hexagon Pack (buildings, nature & props)
    castle: { url: './assets/models/kaykit/building_castle_blue.gltf' },
    barracks: { url: './assets/models/kaykit/building_barracks_blue.gltf' },
    mine: { url: './assets/models/kaykit/building_mine_blue.gltf' },
    towerArrow: { url: './assets/models/kaykit/building_tower_A_blue.gltf' },
    towerIce: { url: './assets/models/kaykit/building_tower_B_blue.gltf' },
    towerCannon: { url: './assets/models/kaykit/building_tower_catapult_blue.gltf' },
    treeA: { url: './assets/models/kaykit/tree_single_A.gltf' },
    treeB: { url: './assets/models/kaykit/tree_single_B.gltf' },
    rockA: { url: './assets/models/kaykit/rock_single_A.gltf' },
    rockB: { url: './assets/models/kaykit/rock_single_B.gltf' },
    propTarget: { url: './assets/models/kaykit/target.gltf' },
    propBarrel: { url: './assets/models/kaykit/barrel.gltf' },
    propCrate: { url: './assets/models/kaykit/crate_A_big.gltf' },
    propTent: { url: './assets/models/kaykit/tent.gltf' },
    propWheelbarrow: { url: './assets/models/kaykit/wheelbarrow.gltf' },
    propWeaponrack: { url: './assets/models/kaykit/weaponrack.gltf' },
    propLumber: { url: './assets/models/kaykit/resource_lumber.gltf' },
    propSack: { url: './assets/models/kaykit/sack.gltf' }
  };

  let gradientMap = null;
  const sources = new Map();
  const materialCache = new Map();
  let loader = null;

  function configure(options) {
    gradientMap = options.gradientMap;
    if (typeof THREE.GLTFLoader === 'function') loader = new THREE.GLTFLoader();
  }

  function cloneSkinned(source) {
    const clone = source.clone(true);
    const sourceLookup = new Map();
    const cloneLookup = new Map();

    function parallelTraverse(a, b, callback) {
      callback(a, b);
      for (let i = 0; i < a.children.length; i++) parallelTraverse(a.children[i], b.children[i], callback);
    }
    parallelTraverse(source, clone, (a, b) => {
      sourceLookup.set(b, a);
      cloneLookup.set(a, b);
    });

    clone.traverse(node => {
      if (!node.isSkinnedMesh) return;
      const sourceMesh = sourceLookup.get(node);
      node.skeleton = sourceMesh.skeleton.clone();
      node.bindMatrix.copy(sourceMesh.bindMatrix);
      node.skeleton.bones = sourceMesh.skeleton.bones.map(bone => cloneLookup.get(bone));
      node.bind(node.skeleton, node.bindMatrix);
    });
    return clone;
  }

  function toToonMaterial(original, key, tint, emissiveBoost) {
    const cacheKey = `${key}:${tint}:${emissiveBoost}:${original.uuid}`;
    if (materialCache.has(cacheKey)) return materialCache.get(cacheKey);
    const glow = original.name.toLowerCase().includes('glow');
    const color = original.color ? original.color.clone().multiply(new THREE.Color(tint)) : new THREE.Color(tint);
    const material = new THREE.MeshToonMaterial({
      name: `${original.name || key}_toon`,
      map: original.map || null,
      color,
      vertexColors: Boolean(original.vertexColors),
      gradientMap,
      side: original.side,
      transparent: original.transparent,
      opacity: original.opacity,
      alphaTest: original.alphaTest,
      emissive: glow ? new THREE.Color(0x4bc6b5) : new THREE.Color(0x000000),
      emissiveMap: glow ? original.map || null : null,
      emissiveIntensity: glow ? emissiveBoost : 0
    });
    materialCache.set(cacheKey, material);
    return material;
  }

  function prepareModel(source, key, options) {
    const model = cloneSkinned(source.scene);
    const tint = options.tint || '#ffffff';
    model.traverse(node => {
      if (!node.isMesh) return;
      const convert = material => toToonMaterial(material, key, tint, options.emissiveBoost || 0.45);
      node.material = Array.isArray(node.material) ? node.material.map(convert) : convert(node.material);
      node.castShadow = true;
      node.receiveShadow = false;
      node.frustumCulled = false;
      node.userData.baseMaterial = node.material;
      node.userData.glbOwned = true;
    });

    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const scale = (options.height || 1.5) / Math.max(0.001, size.y);
    model.scale.setScalar(scale);
    model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);

    // KayKit models are authored facing +Z, matching game movement heading atan2(dx, dz).
    const content = new THREE.Group();
    content.name = `glb_${key}`;
    content.add(model);

    const mixer = new THREE.AnimationMixer(model);
    return { content, mixer, clips: source.animations, current: null, currentName: '', lock: 0 };
  }

  function play(target, name, options = {}) {
    const rig = target?.userData?.glbRig;
    if (!rig || rig.currentName === name) return;
    const clip = THREE.AnimationClip.findByName(rig.clips, name)
      || THREE.AnimationClip.findByName(rig.clips, 'Idle');
    if (!clip) return;

    const next = rig.mixer.clipAction(clip);
    const fade = options.fade ?? 0.14;
    next.reset();
    next.setLoop(options.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = Boolean(options.once);
    if (rig.current && rig.current !== next) {
      next.play();
      rig.current.crossFadeTo(next, fade, false);
    } else {
      next.fadeIn(fade).play();
    }
    rig.current = next;
    rig.currentName = name;
    if (options.once) rig.lock = options.lock || Math.min(clip.duration, 0.8);
  }

  function loadSource(key) {
    if (sources.has(key)) return sources.get(key);
    const promise = new Promise((resolve, reject) => {
      if (!loader) return reject(new Error('GLTFLoader is unavailable'));
      loader.load(MODELS[key].url, resolve, undefined, reject);
    }).catch(error => {
      sources.delete(key);
      console.warn(`[models] ${key} 加载失败，继续使用程序模型。`, error);
      throw error;
    });
    sources.set(key, promise);
    return promise;
  }

  function attach(target, key, options = {}) {
    if (!target || !MODELS[key]) return Promise.resolve(false);
    return loadSource(key).then(source => {
      // A reset may have removed this target while the model was downloading.
      if (target.userData.retired) return false;
      disposeUnitGeometries(target);
      const rig = prepareModel(source, key, options);
      target.clear();
      target.add(rig.content);
      target.userData.glbRig = rig;
      target.userData.modelKey = key;
      target.traverse(node => {
        if (node.isMesh) node.userData.baseMaterial = node.material;
      });
      play(target, 'Idle', { fade: 0 });
      if (options.onLoad) options.onLoad(target);
      return true;
    }).catch(() => false);
  }

  function convertMaterials(root, key, tint, emissiveBoost) {
    root.traverse(node => {
      if (!node.isMesh) return;
      const convert = material => toToonMaterial(material, key, tint, emissiveBoost);
      node.material = Array.isArray(node.material) ? node.material.map(convert) : convert(node.material);
      node.castShadow = true;
      node.receiveShadow = false;
      node.frustumCulled = false;
      node.userData.baseMaterial = node.material;
      node.userData.glbOwned = true;
    });
  }

  // Dispose procedural fallback geometries when clearing or removing a unit (never touches GLB geometry).
  function disposeUnitGeometries(root) {
    root?.traverse(node => {
      if (node.isMesh && node.geometry && !node.userData.glbOwned && !node.userData.isUiRing) node.geometry.dispose();
    });
  }

  function playOnRig(rig, name, options = {}) {
    if (!rig || rig.currentName === name) return;
    const fallback = options.fallback || 'Idle';
    const clip = THREE.AnimationClip.findByName(rig.clips, name)
      || THREE.AnimationClip.findByName(rig.clips, fallback)
      || rig.clips[0];
    if (!clip) return;

    const next = rig.mixer.clipAction(clip);
    const fade = options.fade ?? 0.14;
    next.reset();
    next.setLoop(options.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = Boolean(options.once);
    if (options.timeScale) next.timeScale = options.timeScale;
    if (rig.current && rig.current !== next) {
      next.play();
      rig.current.crossFadeTo(next, fade, false);
    } else {
      next.fadeIn(fade).play();
    }
    rig.current = next;
    rig.currentName = name;
    if (options.once) rig.lock = options.lock || Math.min(clip.duration / (options.timeScale || 1), 0.45);
  }

  function attachMountedArcher(target, options = {}) {
    if (!target) return Promise.resolve(false);
    return Promise.all([
      loadSource('archerHorse'),
      loadSource('archerRider'),
      loadSource('archerBow')
    ]).then(([horseSrc, riderSrc, bowSrc]) => {
      if (target.userData.retired) return false;

      const horse = cloneSkinned(horseSrc.scene);
      const rider = cloneSkinned(riderSrc.scene);
      const bow = cloneSkinned(bowSrc.scene);
      const tint = options.tint || '#ffffff';
      convertMaterials(horse, 'archerHorse', tint, 0.35);
      convertMaterials(rider, 'archerRider', tint, 0.35);
      convertMaterials(bow, 'archerBow', '#ffffff', 0.35);

      const saddle = horse.getObjectByName('eyer');
      if (saddle) {
        saddle.add(rider);
      } else {
        rider.position.set(0, 1.35, 0);
        horse.add(rider);
      }

      const bowSocket = rider.getObjectByName('yay_yuva');
      if (bowSocket) {
        bowSocket.add(bow);
      } else {
        bow.position.set(0.35, 0.9, 0.25);
        rider.add(bow);
      }

      const horseRig = { mixer: new THREE.AnimationMixer(horse), clips: horseSrc.animations, current: null, currentName: '', lock: 0 };
      const riderRig = { mixer: new THREE.AnimationMixer(rider), clips: riderSrc.animations, current: null, currentName: '', lock: 0 };
      const bowRig = { mixer: new THREE.AnimationMixer(bow), clips: bowSrc.animations, current: null, currentName: '', lock: 0 };

      playOnRig(horseRig, 'durus', { fade: 0, fallback: 'durus' });
      playOnRig(riderRig, 'otur', { fade: 0, fallback: 'otur' });
      playOnRig(bowRig, 'Idle', { fade: 0, fallback: 'Idle' });
      horseRig.mixer.update(0);
      riderRig.mixer.update(0);
      bowRig.mixer.update(0);
      horse.updateMatrixWorld(true);

      const bounds = new THREE.Box3().setFromObject(horse);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const scale = (options.height || 2.35) / Math.max(0.001, size.y);
      horse.scale.setScalar(scale);
      horse.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);

      const content = new THREE.Group();
      content.name = 'glb_mounted_archer';
      content.add(horse);

      target.clear();
      target.add(content);
      target.userData.mountedRig = {
        content,
        horseRig,
        riderRig,
        bowRig,
        rider,
        riderBase: {
          x: rider.position.x,
          y: rider.position.y,
          z: rider.position.z,
          rotX: rider.rotation.x
        }
      };
      target.userData.modelKey = 'mountedArcher';
      target.traverse(node => {
        if (node.isMesh) node.userData.baseMaterial = node.material;
      });
      if (options.onLoad) options.onLoad(target);
      return true;
    }).catch(error => {
      console.warn('[models] 骑射主角加载失败，继续使用程序模型。', error);
      return false;
    });
  }

  function attachMountedKnight(target, options = {}) {
    if (!target) return Promise.resolve(false);
    return Promise.all([
      loadSource('archerHorse'),
      loadSource('knight')
    ]).then(([horseSrc, knightSrc]) => {
      if (target.userData.retired) return false;
      disposeUnitGeometries(target);

      const horse = cloneSkinned(horseSrc.scene);
      const knight = cloneSkinned(knightSrc.scene);
      const horseTint = options.horseTint || '#d6e4f0';
      const knightTint = options.tint || '#9ec8ef';
      convertMaterials(horse, 'archerHorse', horseTint, 0.3);
      convertMaterials(knight, 'knight', knightTint, 0.45);

      // Normalize knight height relative to horse before mounting on saddle.
      const kBounds = new THREE.Box3().setFromObject(knight);
      const kSize = kBounds.getSize(new THREE.Vector3());
      const kScale = 1.08 / Math.max(0.001, kSize.y);
      knight.scale.setScalar(kScale);

      const saddle = horse.getObjectByName('eyer');
      if (saddle) {
        knight.position.set(0, -0.08, -0.04);
        saddle.add(knight);
      } else {
        knight.position.set(0, 1.15, 0);
        horse.add(knight);
      }

      const horseRig = { mixer: new THREE.AnimationMixer(horse), clips: horseSrc.animations, current: null, currentName: '', lock: 0 };
      const knightRig = { mixer: new THREE.AnimationMixer(knight), clips: knightSrc.animations, current: null, currentName: '', lock: 0 };

      playOnRig(horseRig, 'durus', { fade: 0, fallback: 'durus' });
      playOnRig(knightRig, 'Idle', { fade: 0, fallback: 'Idle' });
      horseRig.mixer.update(0);
      knightRig.mixer.update(0);
      horse.updateMatrixWorld(true);

      const bounds = new THREE.Box3().setFromObject(horse);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const scale = (options.height || 1.95) / Math.max(0.001, size.y);
      horse.scale.setScalar(scale);
      horse.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);

      const content = new THREE.Group();
      content.name = 'glb_mounted_knight';
      content.add(horse);

      target.clear();
      target.add(content);
      target.userData.mountedKnightRig = { content, horseRig, knightRig };
      target.userData.modelKey = 'mountedKnight';
      target.traverse(node => {
        if (node.isMesh) node.userData.baseMaterial = node.material;
      });
      if (options.onLoad) options.onLoad(target);
      return true;
    }).catch(error => {
      console.warn('[models] 骑兵模型加载失败，回退为步行骑士。', error);
      return attach(target, 'knight', options);
    });
  }

  let arrowTemplate = null;
  function getArrowMesh(scale = 1.6) {
    if (arrowTemplate) {
      const clone = arrowTemplate.clone(true);
      clone.scale.setScalar(scale);
      return clone;
    }
    loadSource('archerArrow').then(src => {
      if (arrowTemplate) return;
      const m = src.scene.clone(true);
      convertMaterials(m, 'archerArrow', '#ffffff', 0.35);
      arrowTemplate = m;
    }).catch(() => {});
    return null;
  }

  function update(target, dt, moving) {
    const mrig = target?.userData?.mountedRig;
    if (mrig) {
      mrig.horseRig.mixer.update(dt);
      mrig.riderRig.mixer.update(dt);
      mrig.bowRig.mixer.update(dt);
      playOnRig(mrig.horseRig, moving ? 'dortnal' : 'durus', { fade: 0.16, fallback: 'durus' });
      if (mrig.riderRig.lock > 0) {
        mrig.riderRig.lock -= dt;
      } else {
        playOnRig(mrig.riderRig, 'otur', { fade: 0.16, fallback: 'otur' });
      }
      if (mrig.bowRig.lock > 0) {
        mrig.bowRig.lock -= dt;
      } else {
        playOnRig(mrig.bowRig, 'Idle', { fade: 0.14, fallback: 'Idle' });
      }
      return;
    }
    const mkrig = target?.userData?.mountedKnightRig;
    if (mkrig) {
      mkrig.horseRig.mixer.update(dt);
      mkrig.knightRig.mixer.update(dt);
      if (mkrig.dead) return;
      playOnRig(mkrig.horseRig, moving ? 'dortnal' : 'durus', { fade: 0.16, fallback: 'durus' });
      if (mkrig.knightRig.lock > 0) {
        mkrig.knightRig.lock -= dt;
      } else {
        playOnRig(mkrig.knightRig, 'Idle', { fade: 0.16, fallback: 'Idle' });
      }
      return;
    }
    const rig = target?.userData?.glbRig;
    if (!rig) return;
    rig.mixer.update(dt);
    if (rig.lock > 0) {
      rig.lock -= dt;
      return;
    }
    play(target, moving ? 'Running_A' : 'Idle');
  }

  function action(target, name) {
    const mrig = target?.userData?.mountedRig;
    if (mrig) {
      if (name === 'shoot' || name === 'volley') {
        mrig.riderRig.currentName = '';
        mrig.bowRig.currentName = '';
        playOnRig(mrig.riderRig, 'birak', { once: true, fade: 0.06, timeScale: 1.5, lock: 0.32, fallback: 'otur' });
        playOnRig(mrig.bowRig, 'Release', { once: true, fade: 0.06, timeScale: 1.5, lock: 0.32, fallback: 'Idle' });
      }
      return;
    }
    const mkrig = target?.userData?.mountedKnightRig;
    if (mkrig) {
      mkrig.knightRig.currentName = '';
      playOnRig(mkrig.knightRig, name, { once: true, fade: 0.08, lock: 0.55, fallback: 'Idle' });
      return;
    }
    play(target, name, { once: true, fade: 0.08 });
  }

  function die(target) {
    const mkrig = target?.userData?.mountedKnightRig;
    if (mkrig) {
      mkrig.dead = true;
      playOnRig(mkrig.horseRig, 'durus', { fade: 0.1, fallback: 'durus' });
      const names = ['Death_A', 'Death_B'].filter(n => THREE.AnimationClip.findByName(mkrig.knightRig.clips, n));
      if (!names.length) return 0.55;
      const chosen = names[Math.floor(Math.random() * names.length)];
      const clip = THREE.AnimationClip.findByName(mkrig.knightRig.clips, chosen);
      mkrig.knightRig.currentName = '';
      playOnRig(mkrig.knightRig, chosen, { once: true, fade: 0.06, lock: 99, fallback: 'Idle' });
      return clip ? clip.duration : 0.7;
    }
    const rig = target?.userData?.glbRig;
    if (!rig) return 0;
    const names = ['Death_A', 'Death_B'].filter(n => THREE.AnimationClip.findByName(rig.clips, n));
    if (!names.length) return 0;
    const chosen = names[Math.floor(Math.random() * names.length)];
    const clip = THREE.AnimationClip.findByName(rig.clips, chosen);
    rig.currentName = '';
    play(target, chosen, { once: true, fade: 0.06, lock: 99 });
    return clip ? clip.duration : 0.7;
  }

  function retire(root) {
    root?.traverse(node => {
      node.userData.retired = true;
      if (node.userData.glbRig) node.userData.glbRig.mixer.stopAllAction();
      if (node.userData.mountedRig) {
        node.userData.mountedRig.horseRig.mixer.stopAllAction();
        node.userData.mountedRig.riderRig.mixer.stopAllAction();
        node.userData.mountedRig.bowRig.mixer.stopAllAction();
      }
      if (node.userData.mountedKnightRig) {
        node.userData.mountedKnightRig.horseRig.mixer.stopAllAction();
        node.userData.mountedKnightRig.knightRig.mixer.stopAllAction();
      }
    });
  }

  function attachStatic(target, key, options = {}) {
    if (!target || !MODELS[key]) return Promise.resolve(false);
    return loadSource(key).then(source => {
      if (target.userData.retired) return false;
      const model = source.scene.clone(true);
      const tint = options.tint || '#ffffff';
      convertMaterials(model, key, tint, options.emissiveBoost ?? 0.3);

      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const scale = options.scale
        ? options.scale
        : (options.height || 1.5) / Math.max(0.001, size.y);
      model.scale.setScalar(scale);
      model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);

      const content = new THREE.Group();
      content.name = `glb_${key}`;
      if (options.rotationY) content.rotation.y = options.rotationY;
      content.add(model);

      if (options.replace !== false) { disposeUnitGeometries(target); target.clear(); }
      target.add(content);
      target.userData.modelKey = key;
      target.traverse(node => {
        if (node.isMesh) node.userData.baseMaterial = node.material;
      });
      if (options.onLoad) options.onLoad(target);
      return true;
    }).catch(() => false);
  }

  function preload() {
    loadSource('archerArrow').then(src => {
      if (arrowTemplate) return;
      const m = src.scene.clone(true);
      convertMaterials(m, 'archerArrow', '#ffffff', 0.35);
      arrowTemplate = m;
    }).catch(() => {});
    return Promise.allSettled(Object.keys(MODELS).map(loadSource));
  }

  window.KingdomModels = { configure, preload, attach, attachMountedArcher, attachMountedKnight, attachStatic, disposeGeometries: disposeUnitGeometries, getArrowMesh, update, action, die, retire };
})();
