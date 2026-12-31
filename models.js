// Local KayKit GLB loading, skinned cloning and shared toon-material conversion.
(() => {
  const MODELS = {
    knight: { url: './assets/models/knight/Knight.glb' },
    barbarian: { url: './assets/models/barbarian/Barbarian.glb' },
    rogue: { url: './assets/models/rogue/Rogue_Hooded.glb' },
    skeleton: { url: './assets/models/skeleton/Skeleton_Warrior.glb' }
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
    const material = new THREE.MeshToonMaterial({
      name: `${original.name || key}_toon`,
      map: original.map || null,
      color: new THREE.Color(tint),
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
    });

    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const scale = (options.height || 1.5) / Math.max(0.001, size.y);
    model.scale.setScalar(scale);
    model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);

    // KayKit's authored forward is -Z; game movement uses +Z.
    const content = new THREE.Group();
    content.name = `glb_${key}`;
    content.rotation.y = Math.PI;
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

  function update(target, dt, moving) {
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
    play(target, name, { once: true, fade: 0.08 });
  }

  function retire(root) {
    root?.traverse(node => {
      node.userData.retired = true;
      if (node.userData.glbRig) node.userData.glbRig.mixer.stopAllAction();
    });
  }

  function preload() {
    return Promise.allSettled(Object.keys(MODELS).map(loadSource));
  }

  window.KingdomModels = { configure, preload, attach, update, action, retire };
})();
