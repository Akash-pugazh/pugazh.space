// Scene lifecycle and camera. Portfolio navigation doesn't depend on this module loading.
window.makeBay = async function makeBay(canvas, trail, reduced, sites) {
  const { THREE: T, makeCoast, makeLandmarks, makeVegetation, loadExplorer } = window;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(46, 1, 0.055, 900);
  scene.fog = new T.FogExp2(0xe6c8a4, 0.0056);
  const skyLight = new T.HemisphereLight(0xd3e7ff, 0xc4aaa2, 1.48);
  const sun = new T.DirectionalLight(0xffd196, 3.6);
  sun.position.set(-27, 24, -65);
  sun.target.position.set(0, 4, -9);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -42, right: 42, bottom: -41, top: 41, near: 1, far: 150 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.022;
  sun.shadow.bias = -0.00018;
  scene.add(skyLight, sun, sun.target);

  const tasks = [];
  const loader = new T.TextureLoader();
  function load(name, srgb = true) {
    let texture;
    tasks.push(
      new Promise((resolve, reject) => {
        texture = loader.load(`assets/coast/${name}.webp`, resolve, undefined, reject);
      }),
    );
    if (srgb) texture.colorSpace = T.SRGBColorSpace;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return texture;
  }
  const ready = new Promise((resolve) => {
    T.DefaultLoadingManager.onLoad = resolve;
  });
  const coast = makeCoast(scene, trail, load);
  trail.floor = coast.floor;
  const buildings = makeLandmarks(scene, trail.height);
  const plants = makeVegetation(scene, trail.height, coast.clearance);
  trail.obstacles.push(...plants.trees);
  const field = window.makeField(scene, trail, sites);
  const [actor, horse] = await Promise.all([
    loadExplorer(),
    window.loadHorse?.().catch((err) => console.warn('Horse unavailable', err)),
    ready,
    ...tasks,
  ]);
  if (horse) scene.add(horse.root);
  scene.add(actor.root);
  const boots = window.makePose(actor.root, 'TrailRider', [
    ['mixamorigLeftFoot', 1],
    ['mixamorigRightFoot', 1],
  ]);
  const hooves =
    horse &&
    window.makePose(horse.root, 'Bay', [
      ['Horse_Hand_L', 1],
      ['Horse_Hand_R', 1],
      ['Horse_Foot_L', -1],
      ['Horse_Foot_R', -1],
    ]);
  // Bounce light on the rider with the sun behind the ridge.
  const fill = new T.DirectionalLight(0xd6ebff, 0.82);
  fill.position.set(6, 3, 3);
  scene.add(fill);
  // Local contact occlusion fills in the gap between shadow-map texels at the boots.
  const shade = document.createElement('canvas');
  shade.width = shade.height = 64;
  const ctx = shade.getContext('2d'),
    fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(16,9,2,.72)');
  fade.addColorStop(1, 'rgba(16,9,2,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 64, 64);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.05, 0.81).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(shade), transparent: true, depthWrite: false }),
  );
  scene.add(shadow);
  const up = new T.Vector3(0, 1, 0);
  const normal = new T.Vector3();
  const ray = new T.Raycaster();
  const look = new T.Vector3(),
    view = new T.Vector3(),
    offset = new T.Vector3();
  const horseShadow = shadow.clone();
  horseShadow.material = shadow.material.clone();
  horseShadow.scale.set(1.6, 3.3, 1);
  if (horse) scene.add(horseShadow);
  const shots = [
    { name: 'follow', turn: 0, pitch: 0.13, length: 4.35, fov: 52 },
    { name: 'track', turn: 1.18, pitch: 0.035, length: 7.8, fov: 34 },
    { name: 'vista', turn: -0.48, pitch: 0.52, length: 13, fov: 47 },
    { name: 'reverse', turn: Math.PI - 0.22, pitch: 0.09, length: 5.8, fov: 40 },
  ];
  let shot = 0,
    orbitYaw = null,
    fov = 52,
    saddle = 0;
  function select(i) {
    orbitYaw = null;
    shot = i;
    canvas.dataset.view = shots[i].name;
    document.querySelector('#camera').setAttribute('aria-pressed', String(i > 0));
  }
  function positionHorse(body, dt, quiet) {
    const { x, z, angle } = body;
    const dx = 0.74 * Math.sin(angle),
      dz = 0.74 * Math.cos(angle);
    const fore = coast.floor(x + dx, z + dz),
      aft = coast.floor(x - dx, z - dz);
    const rise = T.MathUtils.clamp(Math.atan2(fore - aft, 1.48), -0.69, 0.69);
    const across = coast.floor(x + dz, z - dx) - coast.floor(x - dz, z + dx);
    const roll = T.MathUtils.clamp(Math.atan2(across, 1.48), -0.16, 0.16);
    const y = coast.floor(x, z);
    horse.root.position.set(x, (fore + aft + 2 * y) / 4, z);
    horse.root.rotation.set(-rise, angle, roll + (quiet ? 0 : body.bank || 0), 'YXZ');
    hooves.restore();
    horse.update(dt, Math.max(body.speed, body.pivot || 0), quiet, body.backing);
    hooves.apply(coast.floor, dt);
    horseShadow.position.set(x, y + 0.04, z);
    horseShadow.quaternion.copy(horse.root.quaternion);
  }
  let yaw = 0,
    pitch = 0.13,
    distance = 4.35,
    angle = 0,
    lift = 0.13,
    range = 4.35,
    slope = 0,
    lead = 0;
  let time = 0,
    ground = coast.floor(0, 18),
    quality = 1,
    slow = 0;
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    const cap = Math.sqrt(2100000 / (innerWidth * innerHeight));
    renderer.setPixelRatio(Math.min(devicePixelRatio, cap, 1.6) * quality);
    renderer.setSize(innerWidth, innerHeight, false);
  }
  resize();
  function draw(player, dt) {
    const quiet = reduced.matches;
    if (!quiet) time += dt;
    if (dt > 0.043) slow++;
    else slow = Math.max(0, slow - 1);
    if (slow >= 28 && quality > 0.68) {
      quality *= 0.81;
      slow = 0;
      resize();
    }
    const { x, z, h, speed } = player,
      floor = coast.floor(x, z);
    const smooth = quiet ? 1 : 1 - Math.exp(-dt * 10);
    ground += (floor - ground) * smooth;
    actor.root.position.set(x, floor + h, z);
    actor.root.rotation.set(0, player.angle, quiet ? 0 : player.bank || 0, 'YXZ');
    const riding = player.mounted && !!horse;
    boots.restore();
    actor.update(
      dt,
      Math.max(speed, player.pivot || 0),
      player.jump?.stage === 'air' || h > 0.04,
      quiet,
      riding,
      player.backing,
    );
    boots.apply(riding ? null : coast.floor, dt, h, player.whistle, player.jump);
    if (horse) positionHorse(player.horse, dt, quiet);
    if (riding) {
      actor.root.position
        .copy(horse.root.position)
        .add(offset.copy(horse.seat).applyQuaternion(horse.root.quaternion))
        .sub(offset.copy(actor.seat).applyQuaternion(actor.root.quaternion));
    }
    shadow.visible = !riding;
    shadow.position.set(x, floor + 0.035, z);
    normal
      .set(
        trail.height(x - 0.2, z) - trail.height(x + 0.2, z),
        0.4,
        trail.height(x, z - 0.2) - trail.height(x, z + 0.2),
      )
      .normalize();
    shadow.quaternion.setFromUnitVectors(up, normal);
    shadow.material.opacity = 1 / (1 + 3 * h);
    plants.update(time);
    buildings.update(time);
    field(time);
    const preset = shots[shot],
      portrait = camera.aspect < 0.84;
    // Off-axis shots change the lens, not the movement coordinate frame.
    const ease = quiet ? 1 : 1 - Math.exp(-dt * 3.4);
    saddle += (Number(riding) - saddle) * smooth;
    // Keep the signed travel of a drag, even if it crosses half a turn.
    // Only automatic camera moves take the short arc back to the subject.
    if (orbitYaw !== null) angle += (orbitYaw - angle) * smooth;
    else {
      const turn = yaw + preset.turn - angle;
      const error = Math.atan2(Math.sin(turn), Math.cos(turn));
      const follow = 1 - Math.exp(-dt * (shot ? 4.5 : 10));
      angle += quiet ? error : T.MathUtils.clamp(error * follow, -4.8 * dt, 4.8 * dt);
    }
    const pace = quiet ? 0 : Math.min(1, speed / 7);
    const aheadX = x + Math.sin(player.angle) * 2.8,
      aheadZ = z + Math.cos(player.angle) * 2.8;
    const grade = trail.shore(aheadX, aheadZ) > 2 ? Math.atan2(floor - trail.height(aheadX, aheadZ), 2.8) : 0;
    slope += ((quiet || shot ? 0 : T.MathUtils.clamp(grade * 0.48, -0.1, 0.27)) - slope) * ease;
    lead += (pace * (shot ? 0.28 : 0.82) - lead) * ease;
    lift += ((shot ? preset.pitch : pitch + slope) - lift) * (shot ? ease : smooth);
    const forward = Math.cos(angle),
      side = Math.sin(angle);
    const shoulder = shot || portrait ? 0.08 : 0.43;
    const jump = player.jump;
    const landing =
      quiet || jump?.stage !== 'land'
        ? 0
        : 0.055 * jump.impact * Math.sin((Math.PI * jump.age) / jump.duration) ** 2;
    look.set(
      x + forward * shoulder + lead * Math.sin(player.angle),
      ground + (shot ? 1.18 : 1.37) + saddle * 0.58 + h * 0.39 - landing,
      z - side * shoulder + lead * Math.cos(player.angle),
    );
    const len = trail.boom(
      look.x,
      look.y,
      look.z,
      side * Math.cos(lift),
      Math.sin(lift),
      forward * Math.cos(lift),
      (shot ? preset.length : distance + pace * 0.65) + saddle * 1.8,
    );
    range = Math.min(len, range + (len - range) * ease);
    view
      .set(side * Math.cos(lift), Math.sin(lift), forward * Math.cos(lift))
      .multiplyScalar(range)
      .add(look);
    camera.position.copy(view);
    camera.lookAt(look);
    fov += (preset.fov + (portrait ? 14 : 0) + (quiet || shot ? 0 : Math.max(0, speed - 2)) - fov) * ease;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    actor.root.visible = range > 0.77;
    if (horse) horse.root.visible = !riding || actor.root.visible;
    coast.update(time, camera);
    renderer.render(scene, camera);
  }
  return {
    draw,
    resize,
    hasHorse: !!horse,
    get bootPhase() {
      return actor.phase;
    },
    get hoofPhase() {
      return horse?.phase;
    },
    cycle() {
      select((shot + 1) % shots.length);
    },
    get yaw() {
      return angle;
    },
    chase() {
      if (shot) select(0);
    },
    reset(player) {
      select(0);
      slope = lead = 0;
      angle = yaw = player.angle - Math.PI;
      pitch = lift = 0.13;
      distance = range = 4.35;
      ground = coast.floor(player.x, player.z);
    },
    follow(heading, dt) {
      orbitYaw = null;
      yaw = heading - Math.PI;
      pitch += (0.13 - pitch) * (1 - Math.exp(-dt * 5));
    },
    orbit(dx, dy) {
      if (shot) {
        pitch = lift;
        select(0);
      }
      orbitYaw = (orbitYaw ?? angle) - dx * 0.005;
      pitch = T.MathUtils.clamp(pitch + dy * 0.004, -0.26, 0.98);
    },
    zoom(delta) {
      distance = T.MathUtils.clamp(distance + delta * 0.006, 2.25, 8);
    },
    onHorse(x, y) {
      if (!horse) return false;
      ray.setFromCamera({ x: (2 * x) / innerWidth - 1, y: 1 - (2 * y) / innerHeight }, camera);
      offset.copy(horse.root.position);
      offset.y += 1.3;
      return ray.ray.distanceToPoint(offset) < 1.18;
    },
    point(x, y) {
      ray.setFromCamera({ x: (2 * x) / innerWidth - 1, y: 1 - (2 * y) / innerHeight }, camera);
      return ray.intersectObject(coast.land, false)[0]?.point;
    },
  };
};
