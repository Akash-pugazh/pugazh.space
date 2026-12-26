// Post-animation constraints, in world metres. The two rigs use different axes and scales.
window.makePose = function makePose(root, skin, feet) {
  const {
    Vector3: V,
    Quaternion: Q,
    MathUtils: { smoothstep, clamp },
  } = THREE;
  const mesh = root.getObjectByName(skin);
  const up = new V(),
    normal = new V(),
    point = new V(),
    delta = new V();
  const axis = new V(),
    bend = new V(),
    start = new V(),
    joint = new V(),
    end = new V();
  const from = new V(),
    to = new V(),
    parent = new Q(),
    rotation = new Q();
  const saved = new Map();
  function limb(name, x, y, z) {
    const tip = root.getObjectByName(name),
      lower = tip.parent,
      upper = lower.parent;
    for (const bone of [upper, lower, tip]) saved.set(bone, new Q());
    return { upper, lower, tip, pole: new V(x, y, z), target: new V(), orientation: new Q() };
  }
  // A paused mixer may skip unchanged tracks. Never feed our corrections back into its next pose.
  function restore() {
    for (const [bone, q] of saved) bone.quaternion.copy(q);
  }
  function capture() {
    for (const [bone, q] of saved) q.copy(bone.quaternion);
    root.updateMatrixWorld(true);
  }
  function aim(bone, child, goal) {
    bone.getWorldPosition(point);
    from.subVectors(child.getWorldPosition(from), point).normalize();
    to.subVectors(goal, point).normalize();
    rotation.setFromUnitVectors(from, to);
    bone.parent.getWorldQuaternion(parent);
    rotation.multiply(parent).premultiply(parent.invert());
    bone.quaternion.premultiply(rotation);
  }
  function solve({ upper, lower, tip, pole, target, orientation }, weight = 1) {
    upper.getWorldPosition(start);
    lower.getWorldPosition(joint);
    tip.getWorldPosition(end);
    const a = start.distanceTo(joint),
      b = joint.distanceTo(end);
    axis.subVectors(target, start);
    const d = clamp(axis.length(), Math.abs(a - b) + 1e-5, a + b - 1e-5);
    axis.normalize();
    // Intersect the two bone-length spheres in the natural knee/elbow plane.
    const along = (a * a - b * b + d * d) / (2 * d);
    bend.copy(pole).applyQuaternion(root.quaternion).projectOnPlane(axis).normalize();
    joint
      .copy(start)
      .addScaledVector(axis, along)
      .addScaledVector(bend, Math.sqrt(Math.max(0, a * a - along * along)));
    aim(upper, lower, joint);
    aim(lower, tip, target);
    tip.quaternion.copy(lower.getWorldQuaternion(parent).invert()).multiply(orientation);
    if (weight < 1)
      for (const bone of [upper, lower, tip]) bone.quaternion.slerp(saved.get(bone), 1 - weight);
  }

  const legs = feet.map(([name, direction]) => ({
    ...limb(name, 0, 0, direction),
    samples: [],
    tilt: new Q(),
  }));
  const arm = skin === 'TrailRider' && limb('mixamorigRightHand', -1, -0.55, 0.7);
  const head = arm && root.getObjectByName('mixamorigHead');
  capture();
  // Pick the rim of each sole once from the idle skin. Sampling these skinned
  // vertices also follows toe roll, without raycasting a whole mesh every frame.
  for (const leg of legs) leg.tip.getWorldPosition(leg.target);
  for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
    mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
    if (point.y > 0.04) continue;
    const leg = legs.reduce((a, b) =>
      point.distanceToSquared(a.target) < point.distanceToSquared(b.target) ? a : b,
    );
    for (let j = 0; j < 12; j++) {
      const angle = (j * Math.PI) / 6;
      const score = point.x * Math.cos(angle) + point.z * Math.sin(angle) - 1.5 * point.y;
      if (!leg.samples[j] || score > leg.samples[j].score) leg.samples[j] = { i, score, p: new V() };
    }
  }
  function plant(floor, air, dt) {
    up.set(0, 1, 0).applyQuaternion(root.quaternion);
    let lowerBy = 0;
    for (const leg of legs) {
      const { tip, upper, lower, samples, target, orientation, tilt } = leg;
      tip.getWorldPosition(target);
      const { x, z } = target;
      normal
        .set(floor(x - 0.12, z) - floor(x + 0.12, z), 0.24, floor(x, z - 0.12) - floor(x, z + 0.12))
        .normalize();
      let lift = Infinity;
      for (const { i, p } of samples) {
        mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
        lift = Math.min(lift, delta.subVectors(p, root.position).dot(up));
      }
      const contact = 1 - smoothstep(lift + air, 0.04, 0.27);
      tilt.setFromUnitVectors(up, normal).slerp(identity, 1 - contact);
      tip.getWorldQuaternion(orientation).premultiply(tilt);
      let rise = -Infinity;
      for (const { p } of samples) {
        p.sub(target).applyQuaternion(tilt).add(target);
        rise = Math.max(rise, floor(p.x, p.z) - p.y + 0.006);
      }
      // Keep the swing from the source clip, but clear the uphill edge even in flight.
      target.y += Math.max(rise, contact * (rise + Math.max(0, lift) + air));
      upper.getWorldPosition(start);
      lower.getWorldPosition(joint);
      const length = start.distanceTo(joint) + joint.distanceTo(tip.getWorldPosition(end));
      const reach = Math.sqrt(Math.max(0, length * length - (start.x - x) ** 2 - (start.z - z) ** 2));
      lowerBy = Math.max(lowerBy, start.y - target.y - reach);
    }
    // Lower the pelvis for the downhill leg rather than stretching its bones.
    crouch = Math.min(0.24, Math.max(lowerBy, crouch - dt * 1.4));
    root.position.y -= crouch;
    for (const leg of legs) solve(leg);
  }
  const identity = new Q();
  let crouch = 0;
  function apply(floor, dt, air = 0, whistle = 0) {
    capture();
    if (floor && air < 0.5) plant(floor, air, dt);
    else crouch = 0;
    if (!arm || !whistle) return;
    const weight = smoothstep(whistle, 0, 0.24) * (1 - smoothstep(whistle, 0.72, 0.96));
    head.getWorldPosition(arm.target).add(delta.set(-0.085, -0.005, 0.2).applyQuaternion(root.quaternion));
    arm.tip.getWorldQuaternion(arm.orientation);
    from.set(-0.16, 0.92, -0.37).normalize().applyQuaternion(arm.orientation);
    to.set(0.61, 0.62, -0.49).normalize().applyQuaternion(root.quaternion);
    arm.orientation.premultiply(rotation.setFromUnitVectors(from, to));
    solve(arm, weight);
  }
  return { restore, apply };
};
