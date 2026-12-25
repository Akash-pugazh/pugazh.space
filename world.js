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
  const buildings = makeLandmarks(scene, trail.height);
  const plants = makeVegetation(scene, trail.height, coast.clearance);
  trail.obstacles.push(...plants.trees);
  const field = window.makeField(scene, trail, sites);
  const [actor] = await Promise.all([loadExplorer(), ready, ...tasks]);
  scene.add(actor.root);
  // Soft sky reflection on the rescue suit, with the sun behind it.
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
  const start = new T.Vector3(),
    look = new T.Vector3(),
    view = new T.Vector3();
  let yaw = 0,
    pitch = 0.13,
    distance = 4.35,
    angle = 0,
    lift = 0.13,
    range = 4.35;
  let intro = 0,
    time = 0,
    ground = trail.height(0, 18),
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
      floor = trail.height(x, z);
    const smooth = quiet ? 1 : 1 - Math.exp(-dt * 10);
    ground += (floor - ground) * smooth;
    actor.root.position.set(x, floor + h - 0.028, z);
    actor.root.rotation.y = player.angle - 0.25 * (1 - intro) * (quiet ? 0 : 1);
    actor.update(dt, speed, h > 0.04, quiet);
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
    angle += (yaw - angle) * smooth;
    lift += (pitch - lift) * smooth;
    const forward = Math.cos(angle),
      side = Math.sin(angle);
    const portrait = camera.aspect < 0.84;
    const shoulder = portrait ? 0.14 : 0.45;
    look.set(x + forward * shoulder, ground + 1.37 + h * 0.48, z - side * shoulder);
    const len = trail.boom(
      look.x,
      look.y,
      look.z,
      side * Math.cos(lift),
      Math.sin(lift),
      forward * Math.cos(lift),
      distance,
    );
    range = Math.min(len, range + (len - range) * smooth);
    view
      .set(side * Math.cos(lift), Math.sin(lift), forward * Math.cos(lift))
      .multiplyScalar(range)
      .add(look);
    if (quiet) intro = 1;
    const blend = T.MathUtils.smootherstep(intro, 0, 1);
    start.set(x + (portrait ? 0.22 : 0.44), floor + (portrait ? 1.7 : 1.84), z + (portrait ? 5.1 : 4.35));
    camera.position.copy(start).lerp(view, blend);
    start.add(new T.Vector3(portrait ? -0.13 : -1.1, portrait ? -0.46 : -0.2, -4));
    camera.lookAt(start.lerp(look, blend));
    camera.fov = T.MathUtils.lerp(
      portrait ? 61 : 46,
      (portrait ? 66 : 52) + (quiet ? 0 : Math.max(0, speed - 2)),
      blend,
    );
    camera.updateProjectionMatrix();
    actor.root.visible = range > 0.77 || blend < 0.7;
    coast.update(time, camera);
    renderer.render(scene, camera);
    intro = Math.min(1, intro + dt * (speed > 0.1 ? 2 : 1 / 2.6));
  }
  return {
    draw,
    resize,
    get yaw() {
      return angle;
    },
    reset(player) {
      angle = yaw = 0;
      pitch = lift = 0.13;
      distance = range = 4.35;
      ground = trail.height(player.x, player.z);
    },
    follow(heading, dt) {
      const turn = heading - Math.PI - yaw;
      yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 3.2));
    },
    orbit(dx, dy) {
      yaw -= dx * 0.005;
      pitch = T.MathUtils.clamp(pitch + dy * 0.004, -0.26, 0.98);
      intro = 1;
    },
    zoom(delta) {
      distance = T.MathUtils.clamp(distance + delta * 0.006, 2.25, 8);
    },
    point(x, y) {
      ray.setFromCamera({ x: (2 * x) / innerWidth - 1, y: 1 - (2 * y) / innerHeight }, camera);
      return ray.intersectObject(coast.land, false)[0]?.point;
    },
  };
};
