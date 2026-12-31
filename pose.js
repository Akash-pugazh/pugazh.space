// Post-animation constraints, in world metres. The two rigs use different axes and scales.
window.makePose = function makePose(root, skin, feet) {
  const {
    Vector3: V,
    Quaternion: Q,
    MathUtils: { smoothstep, clamp },
  } = window.THREE;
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
  const spine = arm && root.getObjectByName('mixamorigSpine');
  const arms = arm && [limb('mixamorigLeftHand', 1, 0, 0), arm];
  if (spine) saved.set(spine, new Q());
  capture();
  for (const leg of legs) leg.flat = leg.tip.getWorldQuaternion(new Q());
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
  // Animate in the rider's frame. On the ground the hips descend over
  // planted boots; in flight the knees lead and the trailing toe points down.
  const goal = new V(),
    localX = new V(1, 0, 0),
    pitch = new Q();
  let leadSide = 1,
    previousStage;
  function pointBone(bone, child, spread, pitch, weight) {
    delta.set(spread, -Math.cos(pitch), Math.sin(pitch)).applyQuaternion(root.quaternion);
    aim(bone, child, bone.getWorldPosition(goal).add(delta));
    bone.quaternion.slerp(saved.get(bone), 1 - weight);
  }
  function jumpPose(jump, air) {
    const { stage, age, duration, drive, impact } = jump;
    const loading = stage === 'load',
      landing = stage === 'land';
    const t = age / duration;
    const contactTime = loading ? jump.rebound : t;
    const recovery = 1 - smoothstep(contactTime, 0.27, 1);
    const rebound = loading && jump.rebound ? recovery : 0;
    let weight = 1;
    if (loading) weight = rebound + (1 - rebound) * smoothstep(t, 0, 0.75);
    if (landing) weight = recovery;
    const push = loading ? smoothstep(t, 0.43 * (1 - rebound), 1) : 1;
    const coil = loading ? smoothstep(t, 0, 0.5) * (1 - push) * (1 - rebound) : 0;
    const absorb = smoothstep(contactTime, 0, 0.31) * recovery * (landing ? 1 : 1 - push);
    // Stagger the arm drive, knee tuck and foot reach. A longer downhill
    // flight should open out for balance rather than freezing at the apex.
    const flight = stage === 'air' ? smoothstep(age, 0.13, 0.73) : 0;
    let reach = 1;
    if (loading) reach = rebound * (1 - push);
    if (stage === 'air')
      reach = Math.max(0.68 * flight, smoothstep(age, 0.19, 0.47) * (1 - smoothstep(air, 0.03, 0.42)));
    const tuck = stage === 'air' ? smoothstep(age, 0, 0.25) * (1 - reach) : 0;
    const lean = 0.07 + drive * 0.13 + coil * 0.42 + absorb * 0.36 + tuck * 0.16;
    pointBone(spine, spine.children[0], 0, Math.PI - lean, weight);
    if (loading && previousStage !== 'load' && !rebound) {
      delta.subVectors(legs[0].tip.getWorldPosition(start), legs[1].tip.getWorldPosition(end));
      leadSide = delta.dot(goal.set(0, 0, 1).applyQuaternion(root.quaternion)) < 0 ? -1 : 1;
    }
    // A runner already has a reciprocal arm swing. Preserve it through the
    // plant; only a standing takeoff needs the deep two-arm backswing.
    const swing = loading
      ? (-0.76 + 0.65 * drive) * (1 - push) * (1 - rebound) - 0.35 * reach
      : (1.12 * smoothstep(age, 0, 0.19) - 0.24 * flight) * (1 - reach) - 0.35 * reach;
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1,
        lead = side * leadSide;
      const arm = arms[i],
        leg = legs[i];
      const shoulder = swing - lead * (0.3 + 0.45 * drive) * (1 - 0.4 * coil) - 0.42 * absorb;
      const spread = side * (0.29 + 0.58 * reach + 0.28 * tuck);
      pointBone(arm.upper, arm.lower, spread, shoulder, weight);
      const elbow = Math.min(2.54, shoulder + 0.67 + 0.36 * drive + 0.34 * tuck + 0.2 * absorb);
      pointBone(arm.lower, arm.tip, -side * 0.23, elbow, weight);
      const forward =
        lead * (0.053 + 0.06 * drive + reach * 0.065) +
        (lead > 0 ? 0.07 + 0.145 * drive : -0.165 - 0.166 * drive) * tuck;
      const lift = tuck * (lead > 0 ? 0.2 + 0.12 * drive : 0.13 + 0.125 * drive);
      const toe = tuck * (lead > 0 ? 0.28 : 0.54) + 0.14 * push * (1 - reach);
      leg.target
        .set(side * 0.149, 0.134 + lift, forward)
        .applyQuaternion(root.quaternion)
        .add(root.position);
      leg.orientation.copy(root.quaternion).multiply(pitch.setFromAxisAngle(localX, toe)).multiply(leg.flat);
      solve(leg, weight);
    }
    root.updateMatrixWorld(true);
    return coil * (0.18 - 0.065 * drive) + absorb * (0.12 + 0.105 * impact);
  }
  function plant(floor, air, dt, compression) {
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
    root.position.y -= crouch + compression;
    for (const leg of legs) solve(leg);
  }
  const identity = new Q();
  let crouch = 0;
  function apply(floor, dt, air = 0, whistle = 0, jump) {
    capture();
    const compression = arm && floor && jump && jump.stage !== 'ground' ? jumpPose(jump, air) : 0;
    previousStage = jump?.stage;
    if (floor && air < 0.5) plant(floor, air, dt, compression);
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
