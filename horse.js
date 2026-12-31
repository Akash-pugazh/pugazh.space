// The caller owns travel and yaw. The saddle marker follows the animated spine.
window.loadHorse = async function loadHorse() {
  const T = THREE;
  const { scene: model, animations } = await new T.GLTFLoader().loadAsync('assets/horse/bay.glb');
  const root = new T.Group();
  root.add(model);
  model.rotation.x = -Math.PI / 2; // Z-up, nose along -Y in the source rig.
  model.scale.setScalar(0.393);
  model.position.z = -0.1;
  model.traverse((node) => {
    if (node.isMesh) node.castShadow = node.receiveShadow = true;
  });

  const seat = new T.Vector3(),
    anchor = model.getObjectByName('Seat');
  const mixer = new T.AnimationMixer(model);
  const action = (name) => mixer.clipAction(T.AnimationClip.findByName(animations, name)).play();
  const idle = action('Idle'),
    walk = action('Walk'),
    trot = action('Trot'),
    canter = action('Canter');
  idle.timeScale = 0.21;
  walk.paused = trot.paused = canter.paused = true;
  const { smoothstep, damp, lerp } = T.MathUtils;
  let phase = 0,
    moving = 0,
    trotting = 0,
    cantering = 0;

  function update(dt, speed, reduced, backing = false) {
    moving = damp(moving, smoothstep(speed, 0, 1.4), 14, dt);
    trotting = damp(trotting, smoothstep(speed, 2.3, 4.5), 12, dt);
    cantering = damp(cantering, smoothstep(speed, 5.2, 7.6), 12, dt);
    const stride = lerp(lerp(1.66, 2.8, trotting), 4.55, cantering);
    phase = (1 + phase + (dt * speed * (backing ? -1 : 1)) / stride) % 1;
    idle.paused = reduced;
    idle.weight = 1 - moving;
    walk.weight = moving * (1 - trotting);
    trot.weight = moving * trotting * (1 - cantering);
    canter.weight = moving * trotting * cantering;
    // One second per cycle in the GLB. Align right forefoot contact across gaits.
    walk.time = phase;
    trot.time = (phase + 0.75) % 1;
    canter.time = (phase + 0.85) % 1;
    mixer.update(dt);
    anchor.getWorldPosition(seat);
    root.worldToLocal(seat);
  }

  update(0, 0, false);
  return {
    root,
    update,
    seat,
    get phase() {
      return phase;
    },
  };
};
