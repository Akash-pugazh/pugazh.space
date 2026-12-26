// The parent owns position and yaw; the in-place clips only drive the skeleton.
window.loadExplorer = async function loadExplorer() {
  const T = THREE;
  const { scene: model, animations } = await new T.GLTFLoader().loadAsync('assets/explorer/explorer.glb');
  const root = new T.Group();
  root.add(model);
  model.traverse((node) => {
    if (node.isSkinnedMesh) node.castShadow = node.receiveShadow = true;
  });

  const mixer = new T.AnimationMixer(model);
  const play = (name) => mixer.clipAction(T.AnimationClip.findByName(animations, name)).play();
  const idle = play('Idle'),
    walk = play('Walk'),
    run = play('Run'),
    ride = play('Ride');
  // Both strides start on the right foot. Drive them from one distance clock so
  // changing speed never crossfades a planted leg into the opposite swing.
  walk.paused = run.paused = true;
  let phase = 0,
    moving = 0,
    sprinting = 0;

  function update(dt, speed, airborne, reduced, mounted = false) {
    ride.weight = mounted ? 1 : 0;
    ride.paused = !mounted || reduced;
    if (mounted) {
      moving = sprinting = 0;
      idle.weight = walk.weight = run.weight = 0;
      mixer.update(dt);
      return;
    }

    const stride = T.MathUtils.smoothstep(speed, 1.65, 4.8);
    moving = T.MathUtils.damp(moving, airborne ? 1 : T.MathUtils.smoothstep(speed, 0, 1.65), 16, dt);
    sprinting = T.MathUtils.damp(sprinting, airborne ? Math.max(stride, 0.65) : stride, 12, dt);
    if (airborne) {
      // Ease into the nearer flight pose instead of cycling the feet in midair.
      phase = T.MathUtils.damp(phase, phase < 0.5 ? 0.25 : 0.75, 12, dt);
    } else {
      const metresPerCycle = T.MathUtils.lerp(1.78, 3.15, sprinting);
      phase = (phase + (dt * speed) / metresPerCycle) % 1;
    }
    idle.paused = reduced;
    idle.weight = 1 - moving;
    walk.weight = moving * (1 - sprinting);
    run.weight = moving * sprinting;
    walk.time = phase * walk.getClip().duration;
    run.time = phase * run.getClip().duration;
    mixer.update(dt);
  }

  // Sample the fixed riding pivot before the parent transforms the root.
  update(0, 0, false, false, true);
  const seat = model.getObjectByName('mixamorigHips').getWorldPosition(new T.Vector3());
  update(0, 0, false, false);
  return {
    root,
    update,
    seat,
    get phase() {
      return phase;
    },
  };
};
