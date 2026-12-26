// Trail furniture and the keeper's working display. The same RAM words feed the
// editor, the exported C and this texture — there is no second display layout.
window.makeField = function makeField(scene, trail, sites) {
  const T = window.THREE;
  const wood = new T.TextureLoader().load('assets/landmarks/planks.webp');
  wood.colorSpace = T.SRGBColorSpace;
  const post = new T.MeshStandardMaterial({ map: wood, color: 0x927053 });
  const iron = new T.MeshStandardMaterial({ color: 0x252624, metalness: 0.44, roughness: 0.72 });
  function block(x, y, z, width, h, depth, material, yaw = 0) {
    const item = new T.Mesh(new T.BoxGeometry(width, h, depth), material);
    item.position.set(x, y, z);
    item.rotation.y = yaw;
    item.castShadow = item.receiveShadow = true;
    scene.add(item);
  }
  function canvas(w, h) {
    const el = document.createElement('canvas');
    el.width = w;
    el.height = h;
    return el.getContext('2d');
  }
  function face(ctx, x, y, z, width, h, yaw, lit = false) {
    const map = new T.CanvasTexture(ctx.canvas);
    map.colorSpace = T.SRGBColorSpace;
    const material = lit
      ? new T.MeshBasicMaterial({ map, toneMapped: false })
      : new T.MeshStandardMaterial({ map });
    const plaque = new T.Mesh(new T.PlaneGeometry(width, h), material);
    plaque.rotation.y = yaw;
    plaque.position.set(x, y, z);
    scene.add(plaque);
    return map;
  }
  for (const [i, site] of Object.values(sites).entries()) {
    if (!site.side) continue;
    const x = site.x + site.side * 1.31,
      z = site.z,
      y = trail.height(x, z),
      yaw = -site.side * 0.42;
    trail.obstacles.push({ x, z, r: 0.15, top: y + 1.28, sign: true });
    block(x, y + 0.53, z, 0.17, 1.46, 0.17, post, yaw);
    block(x, y + 1.26, z, 0.185, 0.035, 0.185, iron, yaw);
    const ctx = canvas(512, 160);
    ctx.fillStyle = '#20332c';
    ctx.fillRect(0, 0, 512, 160);
    ctx.fillStyle = ctx.strokeStyle = '#efdfba';
    ctx.lineWidth = 3;
    ctx.strokeRect(9, 9, 494, 142);
    ctx.textAlign = 'center';
    ctx.font = 'bold 36px Georgia';
    ctx.fillText(`— 0${i + 1} —`, 256, 59);
    ctx.font = '49px Georgia';
    ctx.fillText(site.place, 256, 122);
    const dx = Math.sin(yaw),
      dz = Math.cos(yaw);
    block(x + dx * 0.1, y + 1.04, z + dz * 0.1, 0.87, 0.29, 0.06, post, yaw);
    face(ctx, x + dx * 0.132, y + 1.04, z + dz * 0.132, 0.83, 0.26, yaw);
  }
  // A powered radio box at each problem site. A green pilot lamp records a repair.
  const indicators = [];
  for (const site of Object.values(sites)) {
    if (!site.station) continue;
    const x = site.x + (site.side || 1) * 1.31,
      z = site.z;
    const y = trail.height(x, z),
      yaw = -(site.side || 1) * 0.42;
    const front = (d) => [x + Math.sin(yaw) * d, z + Math.cos(yaw) * d];
    if (!site.side) {
      block(x, y + 0.38, z, 0.14, 1.18, 0.14, post, yaw);
      trail.obstacles.push({ x, z, r: 0.16, top: y + 1.05 });
    }
    const h = y + (site.side ? 0.68 : 0.92);
    block(x, h, z, 0.55, 0.33, 0.23, iron, yaw);
    const label = canvas(432, 210);
    label.fillStyle = '#d9d4b7';
    label.fillRect(0, 0, 432, 210);
    label.fillStyle = '#122c31';
    label.font = 'bold 39px sans-serif';
    label.fillText(site.station.toUpperCase(), 32, 66);
    for (let j = 0; j < 6; j++) label.fillRect(32, 89 + j * 15, 230, 6);
    const [a, b] = front(0.117);
    face(label, a, h, b, 0.5, 0.27, yaw);
    const lens = new T.MeshBasicMaterial({ toneMapped: false });
    const [sx, sz] = front(0.128);
    const light = new T.Mesh(new T.SphereGeometry(0.038, 12, 8), lens);
    light.position.set(sx + Math.cos(yaw) * 0.143, h - 0.032, sz - Math.sin(yaw) * 0.143);
    scene.add(light);
    indicators.push({ site, lens });
  }
  const ctx = canvas(512, 256),
    y = trail.height(-9, -10) + 1.35;
  block(-9.86, y, -7.84, 0.69, 0.37, 0.13, iron);
  const screen = face(ctx, -9.86, y, -7.77, 0.63, 0.315, 0, true);
  let previous;
  function update(t) {
    for (const { site, lens } of indicators) lens.color.setHex(site.solved() ? 0x74ffae : 0xff9a37);
    if (previous !== window.displayFrame) {
      previous = window.displayFrame;
      ctx.fillStyle = '#151515';
      ctx.fillRect(0, 0, 512, 256);
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 16; i++) {
          ctx.fillStyle = previous[j] & (1 << (15 - i)) ? '#ffb051' : '#35352e';
          ctx.beginPath();
          ctx.arc(i * 32 + 16, j * 32 + 16, 12, 0, Math.PI * 2);
          ctx.fill();
        }
      screen.needsUpdate = true;
    }
    // Gliding gulls over the bay, banking together as the updraft changes.
    for (const [i, bird] of birds.entries()) {
      const a = t * 0.11 + i * 0.18;
      bird.position.set(-45 + Math.sin(a) * 28, 22 + Math.sin(a * 2) * 2 + i * 0.52, -38 + Math.cos(a) * 16);
      bird.rotation.set(0.07, a + Math.PI / 2, 0.29 * Math.sin(a + i));
      const beat = 0.25 * Math.sin(t * 5 + i) * Math.max(0, Math.sin(a * 4 + i));
      bird.children[0].rotation.z = beat;
      bird.children[1].rotation.z = -beat;
    }
  }
  const wing = new T.BufferGeometry();
  wing.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [0, 0, -0.18, 0, 0, 0.15, 0.4, 0.12, 0.04, 0.4, 0.12, -0.09, 0.78, 0.018, -0.2],
      3,
    ),
  );
  wing.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4]);
  const feathers = new T.MeshBasicMaterial({ color: 0x373636, side: T.DoubleSide });
  const birds = Array.from({ length: 5 }, () => {
    const bird = new T.Group(),
      left = new T.Mesh(wing, feathers),
      right = left.clone();
    left.scale.x = -1;
    bird.add(left, right);
    scene.add(bird);
    return bird;
  });
  return update;
};
