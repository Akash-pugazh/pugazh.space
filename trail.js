// Coordinates are metres. North is -Z; the ocean is at Y = 0.
function makeTrail() {
  const { sin, cos, hypot, abs, min, max } = Math;
  function smooth(value) {
    const t = max(0, min(value, 1));
    return t * t * (3 - 2 * t);
  }
  function shore(x, z) {
    // Two bays either side of a narrow saddle, with a rocky point to the north.
    const west = -15 + 6 * sin(z * 0.14) + 3 * cos(z * 0.27) + 10 * smooth((-z - 9) / 18);
    const east = 27 + 4 * sin(z * 0.18) - 9 * smooth((-z - 29) / 19);
    const irregular = 0.8 * sin(0.95 * x + 0.42 * z) + 0.4 * cos(z * 1.7 - x * 0.7);
    return (
      min(x - west, east - x, 30 - z, z + 54, 17 - hypot(x - 7, min(0, z + 36)) + max(0, z + 36)) + irregular
    );
  }
  const buildings = [
    [-9, -10],
    [13, -29],
    [7, -45],
  ];
  function relief(x, z) {
    return (
      5.6 +
      8.3 * smooth((z + 5) / 24) +
      8 * smooth((-z - 21) / 26) +
      3.7 * smooth((x - 9) / 12) +
      0.6 * sin(x * 0.38 + z * 0.14) +
      0.5 * cos(z * 0.42 - x * 0.16) +
      0.16 * sin(x * 0.85 + z * 0.42) * cos(z * 0.85) +
      0.045 * sin(1.52 * x) * sin(z * 1.84)
    );
  }
  function height(x, z) {
    let h = relief(x, z);
    for (const [a, b] of buildings) {
      const dist = hypot(x - a, z - b);
      if (dist < 7) h += (relief(a, b) - h) * smooth((7 - dist) / 3);
    }
    return (h + 2) * smooth((shore(x, z) + 3.5) / 5.4) - 2;
  }
  function pathX(z) {
    return -3.6 * smooth((20 - z) / 15) + 10.6 * smooth((-z + 7) / 32) + 1.25 * Math.sin((z - 18) * 0.23);
  }
  function pathDistance(x, z) {
    let d = abs(x - pathX(z));
    for (const [a, b] of [
      [-9, -6],
      [13, -25],
    ]) {
      d = min(d, hypot(z - b, max(0, min(a, pathX(b)) - x, x - max(a, pathX(b)))));
    }
    return d;
  }
  function walls(x, z) {
    return min(
      max(abs(x + 9) - 3.25, abs(z + 10) - 2.25),
      max(abs(x - 13) - 3.25, abs(z + 29) - 2.25),
      hypot(x - 7, z + 45) - 2.65,
    );
  }
  const obstacles = [];
  // The headland is static after construction. Index expanded footprints so
  // each clearance probe only visits local rocks, signposts and tree trunks.
  const cells = new Map();
  const indexMargin = 1.1;
  const empty = [];
  let indexed = 0;
  const cell = (v) => Math.floor(v / 4);
  function nearby(x, z) {
    while (indexed < obstacles.length) {
      const o = obstacles[indexed++],
        extent = o.r + indexMargin;
      for (let a = cell(o.x - extent); a <= cell(o.x + extent); a++)
        for (let b = cell(o.z - extent); b <= cell(o.z + extent); b++) {
          const key = 256 * a + b;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(o);
        }
    }
    return cells.get(256 * cell(x) + cell(z)) || empty;
  }
  function clear(x, z, margin, y = 0) {
    if (walls(x, z) < margin) return false;
    for (const o of margin <= indexMargin ? nearby(x, z) : obstacles) {
      const radius = o.r + margin;
      if (
        abs(o.x - x) < radius &&
        abs(o.z - z) < radius &&
        (o.x - x) ** 2 + (o.z - z) ** 2 < radius * radius &&
        (!o.top || o.top > y)
      )
        return false;
    }
    return true;
  }
  // The renderer installs the triangle sampler once its mesh is built. This
  // same support surface drives grounded motion, the map and camera clearance.
  function grade(x, z) {
    const f = terrain.floor;
    return hypot(f(x + 0.14, z) - f(x - 0.14, z), f(x, z + 0.14) - f(x, z - 0.14)) / 0.28;
  }
  const walkable = (x, z, radius = 0.29, feetY = 0) =>
    shore(x, z) > 1.81 + radius && grade(x, z) <= 1.18 && clear(x, z, radius, feetY);
  function normal(x, z, r) {
    const o = nearby(x, z).find((o) => (x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + r) ** 2);
    if (o) return { x: x - o.x, z: z - o.z };
    let boundary;
    if (walls(x, z) < r) boundary = walls;
    else if (shore(x, z) <= 1.81 + r) boundary = shore;
    if (boundary)
      return {
        x: boundary(x + 0.01, z) - boundary(x - 0.01, z),
        z: boundary(x, z + 0.01) - boundary(x, z - 0.01),
      };
    if (grade(x, z) > 1.18)
      return { x: grade(x - 0.05, z) - grade(x + 0.05, z), z: grade(x, z - 0.05) - grade(x, z + 0.05) };
    return null;
  }
  function boom(x, y, z, dx, dy, dz, length) {
    function free(t) {
      const a = x + t * dx,
        b = z + t * dz,
        h = y + t * dy;
      return terrain.floor(a, b) < h - 0.23 && clear(a, b, 0.22, h - 0.19);
    }
    for (let t = 0.12; t < length + 0.12; t += 0.12) {
      if (free(min(t, length))) continue;
      let near = t - 0.12,
        far = min(t, length);
      for (let i = 0; i < 5; i++) {
        const mid = (near + far) * 0.5;
        if (free(mid)) near = mid;
        else far = mid;
      }
      return max(0.08, near - 0.025);
    }
    return length;
  }

  function direct(a, b, allowed = walkable) {
    const steps = Math.ceil(hypot(a.x - b.x, a.z - b.z) * 10);
    for (let i = 0; i < steps; i++)
      if (!allowed(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps)) return false;
    return allowed(b.x, b.z);
  }

  // Uniform grid BFS only runs on destination selection. Prefer straight lines on open slopes.
  function route(x, z, tx, tz, allowed = walkable) {
    if (!allowed(tx, tz)) return [];
    const start = { x, z },
      end = { x: tx, z: tz };
    if (direct(start, end, allowed)) return [end];
    const queue = [start],
      seen = new Set();
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i];
      if (hypot(p.x - tx, p.z - tz) < 0.8 && direct(p, end, allowed)) {
        const path = [end];
        for (let child = p, step = p.parent; step; child = step, step = step.parent) {
          if (!direct(step, path[0], allowed)) path.unshift({ x: child.x, z: child.z });
        }
        return path;
      }
      for (const [dx, dz] of [
        [0.5, 0],
        [-0.5, 0],
        [0, 0.5],
        [0, -0.5],
      ]) {
        const a = p.x + dx,
          b = p.z + dz,
          key = 512 * a + b;
        if (seen.has(key)) continue;
        seen.add(key);
        if (allowed(a, b) && direct(p, { x: a, z: b }, allowed)) queue.push({ x: a, z: b, parent: p });
      }
    }
    return [];
  }
  const terrain = {
    height,
    floor: height,
    shore,
    walls,
    obstacles,
    clear,
    normal,
    walkable,
    pathDistance,
    direct,
    route,
    boom,
  };
  return terrain;
}
if (typeof module !== 'undefined') module.exports = makeTrail;
