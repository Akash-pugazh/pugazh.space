// Metres, Y up. All buildings face +Z. See assets/landmarks/CREDITS.md.
function makeLandmarks(scene, height) {
  const T = THREE,
    pi = Math.PI,
    tau = 2 * pi;
  const loader = new T.TextureLoader();
  function texture(name, color) {
    const map = loader.load(`assets/landmarks/${name}.webp`);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 4;
    if (color) map.colorSpace = T.SRGBColorSpace;
    return map;
  }
  function surface(name, relief, roughness = 0.9) {
    return new T.MeshStandardMaterial({
      vertexColors: true,
      roughness,
      map: texture(name, true),
      normalMap: texture(`${name}-n`, false),
      normalScale: new T.Vector2(relief, relief),
    });
  }
  const stone = surface('stone', 0.95),
    wash = surface('wash', 0.56);
  const wood = surface('planks', 0.64),
    slate = surface('slates', 0.85, 0.72);
  const iron = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.36 });
  const brass = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.39, metalness: 0.53 });
  const glow = new T.MeshBasicMaterial({ vertexColors: true });
  const glazing = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const black = 0x202427,
    bronze = 0xc4894e;
  const signs = [-1, 1];

  // One indexed buffer per finish per building, so whole buildings can be culled.
  const batches = new Map();
  let pose = new T.Matrix4();
  function at(x, y, z, yaw, build, pitch = 0) {
    const parent = pose;
    const local = new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch, yaw, 0, 'YXZ'));
    pose = new T.Matrix4().multiplyMatrices(parent, local.setPosition(x, y, z));
    build();
    pose = parent;
  }
  function part(mat, tint, geo) {
    if (!batches.has(mat)) batches.set(mat, { position: [], normal: [], uv: [], color: [], index: [] });
    const batch = batches.get(mat),
      start = batch.position.length / 3;
    const color = new T.Color(tint);
    geo.applyMatrix4(pose);
    const { position, normal, uv, shade } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      const k = shade ? shade.getX(i) : 1;
      batch.position.push(position.getX(i), position.getY(i), position.getZ(i));
      batch.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      batch.uv.push(uv.getX(i), uv.getY(i));
      batch.color.push(color.r * k, color.g * k, color.b * k);
    }
    for (const i of geo.index.array) batch.index.push(start + i);
  }
  function finish(name) {
    const group = new T.Group();
    group.name = name;
    for (const [mat, batch] of batches) {
      const geo = new T.BufferGeometry();
      for (const key of ['position', 'normal', 'uv', 'color']) {
        geo.setAttribute(key, new T.Float32BufferAttribute(batch[key], key === 'uv' ? 2 : 3));
      }
      geo.setIndex(batch.index);
      const mesh = new T.Mesh(geo, mat);
      mesh.castShadow = mesh.receiveShadow = !mat.isMeshBasicMaterial;
      group.add(mesh);
    }
    batches.clear();
    scene.add(group);
  }
  // Keep the physical grain and masonry scale independent of board and wall size.
  function box(mat, color, x, y, z, w, h, d, pitch = 0, roll = 0) {
    const geo = new T.BoxGeometry(w, h, d);
    if (mat.map) {
      const { normal, uv } = geo.attributes;
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i) * (normal.getX(i) ? d : w);
        const v = uv.getY(i) * (normal.getY(i) ? d : h);
        if (mat === wood && w > h) uv.setXY(i, (y + v) / 2, (x - u) / 2);
        else uv.setXY(i, (u + x + z) / 2, (v + y - h / 2) / 2);
      }
    }
    geo.rotateX(pitch).rotateZ(roll).translate(x, y, z);
    part(mat, color, geo);
  }
  function drum(mat, color, y0, y1, r0, r1 = r0, sides = 48) {
    const geo = new T.CylinderGeometry(r1, r0, y1 - y0, sides);
    const { uv, normal } = geo.attributes;
    for (let i = 0; i < uv.count; i++) {
      if (Math.abs(normal.getY(i)) < 0.995) {
        uv.setXY(i, uv.getX(i) * Math.round(pi * r0), (y0 + uv.getY(i) * (y1 - y0)) / 2);
      }
    }
    part(mat, color, geo.translate(0, (y0 + y1) / 2, 0));
  }
  function rod(mat, tint, a, b, radius, sides = 8) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b);
    const mid = start.clone().lerp(end, 0.5);
    const geo = new T.CylinderGeometry(radius, radius, start.distanceTo(end), sides);
    geo.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), end.sub(start).normalize()),
    );
    part(mat, tint, geo.translate(mid.x, mid.y, mid.z));
  }
  function ring(tint, y, radius, thickness) {
    part(iron, tint, new T.TorusGeometry(radius, thickness, 7, 64).rotateX(pi / 2).translate(0, y, 0));
  }

  // Feather the footing into the actual grade, not a horizontal shadow card.
  function footing(cx, cz, halfX, halfZ, round = false) {
    const grid = new T.PlaneGeometry(2 * halfX + 2, 2 * halfZ + 2, 36, 32).rotateX(-pi / 2);
    const pos = grid.attributes.position,
      rgba = [];
    let low = Infinity,
      high = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i),
        y = height(cx + x, cz + z);
      const dist = round ? Math.hypot(x, z) - halfX : Math.max(Math.abs(x) - halfX, Math.abs(z) - halfZ);
      if (dist < 0.12) {
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
      const fade = 1 - T.MathUtils.clamp(dist / 0.88, 0, 1);
      pos.setXYZ(i, cx + x, y + 0.025, cz + z);
      rgba.push(0.009, 0.006, 0.004, 0.67 * fade * fade);
    }
    grid.setAttribute('color', new T.Float32BufferAttribute(rgba, 4));
    scene.add(
      new T.Mesh(
        grid,
        new T.MeshBasicMaterial({
          transparent: true,
          vertexColors: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
      ),
    );
    return { low: low - 0.4, high };
  }
  function steps(x, z, top, width) {
    const n = T.MathUtils.clamp(Math.ceil((top - height(x, z + 0.55)) / 0.17), 1, 5);
    const rise = (top - height(x, z + n * 0.3)) / n;
    for (let i = 0; i < n; i++) {
      const tread = top - i * rise,
        front = z + (i + 1) * 0.3;
      const bottom = Math.min(
        tread - 0.18,
        height(x - width / 2, front) - 0.25,
        height(x + width / 2, front) - 0.25,
      );
      box(stone, 0xc0bdb3, x, (bottom + tread) / 2, front - 0.19, width, tread - bottom, 0.38);
      box(wash, 0x999689, x, tread - 0.041, front - 0.15, width + 0.06, 0.086, 0.34);
    }
  }

  // Sash windows. A warm interior falls off into the deep, cooler reveals.
  function sash(w, h, trim, light, shutters) {
    box(iron, black, 0, 0, -0.056, w + 0.16, h + 0.16, 0.21);
    const pane = new T.PlaneGeometry(w, h, 4, 6);
    const shade = [];
    for (let i = 0; i < pane.attributes.uv.count; i++) {
      const u = pane.attributes.uv.getX(i),
        v = pane.attributes.uv.getY(i);
      shade.push(0.24 + 1.75 * Math.sin(pi * u) * Math.sin(pi * v) * (1.3 - v));
    }
    pane.setAttribute('shade', new T.Float32BufferAttribute(shade, 1));
    part(glow, light, pane.translate(0, 0, 0.054));
    for (const side of signs) {
      box(wood, trim, side * (w / 2 + 0.042), 0, 0.081, 0.088, h + 0.14, 0.105);
      box(wood, trim, 0, side * (h / 2 + 0.035), 0.081, w + 0.01, 0.075, 0.106);
      box(wood, trim, 0, (side * h) / 6, 0.079, w, 0.031, 0.048);
      if (shutters) {
        const sx = side * (0.75 * w + 0.115);
        box(wood, shutters, sx, 0, 0.055, 0.49 * w, h + 0.14, 0.078);
        for (const hinge of signs) {
          box(wood, shutters, sx, hinge * h * 0.34, 0.102, w * 0.5, 0.095, 0.035);
          box(iron, black, sx - side * 0.074, hinge * h * 0.34, 0.126, w * 0.34, 0.034, 0.019);
        }
      }
    }
    box(wood, trim, 0, 0, 0.082, 0.039, h, 0.058);
    box(wash, 0xddcfb1, 0, -h / 2 - 0.12, 0.07, w + 0.37, 0.105, 0.31);
    box(wash, 0xbdb19b, 0, h / 2 + 0.13, 0.008, w + 0.4, 0.13, 0.2);
  }
  function door(paint, casing) {
    box(iron, black, 0, 0.985, -0.036, 1.25, 2.02, 0.196);
    box(wood, paint, 0, 0.985, 0.074, 0.985, 1.97, 0.083);
    for (const side of signs) {
      box(wood, casing, side * 0.574, 1, 0.092, 0.134, 2, 0.154);
      box(wood, paint, side * 0.43, 0.982, 0.124, 0.115, 1.95, 0.04);
      for (const y of [0.48, 1.41]) {
        box(wood, paint, side * 0.195, y, 0.117, 0.32, 0.669, 0.044);
      }
    }
    for (const y of [0.085, 0.925, 1.86]) box(wood, paint, 0, y, 0.124, 0.75, 0.127, 0.042);
    for (const y of [0.25, 1.7]) {
      box(iron, black, -0.37, y, 0.16, 0.37, 0.045, 0.036);
      rod(iron, black, [-0.52, y - 0.069, 0.18], [-0.52, y + 0.069, 0.18], 0.027);
      for (const x of [-0.425, -0.25]) rod(brass, bronze, [x, y, 0.17], [x, y, 0.195], 0.013);
    }
    box(iron, black, 0.35, 0.93, 0.15, 0.084, 0.235, 0.025);
    rod(brass, bronze, [0.35, 0.97, 0.16], [0.35, 0.97, 0.213], 0.019, 10);
    part(brass, bronze, new T.SphereGeometry(0.046, 12, 8).translate(0.35, 0.97, 0.225));
    box(brass, bronze, 0, 1.423, 0.147, 0.073, 0.095, 0.026);
    part(brass, bronze, new T.TorusGeometry(0.056, 0.011, 6, 16).translate(0, 1.375, 0.166));
    box(wood, casing, 0, 2.026, 0.09, 1.29, 0.112, 0.16);
  }

  function roof(ridge, trim) {
    const pitch = Math.atan(0.86),
      length = 2.29 / Math.cos(pitch),
      course = length / 16;
    for (const yaw of [0, pi])
      at(0, 0, 0, yaw, () => {
        at(
          0,
          ridge,
          0,
          0,
          () => {
            box(wood, 0x54483b, 0, -0.064, length / 2, 6.47, 0.13, length);
            // Each row kicks out over the next. The source slate scan has 29 courses.
            for (let row = 0; row < 16; row++) {
              const tile = new T.BoxGeometry(6.54, 0.038, course + 0.008);
              const { position, uv } = tile.attributes;
              for (let i = 0; i < uv.count; i++) {
                const down = 0.5 + position.getZ(i) / (course + 0.008);
                uv.setXY(i, position.getX(i) / (29 * course), 0.998 - (row + down) / 29);
                position.setY(i, position.getY(i) + down * 0.024);
              }
              part(slate, 0xc1ced5, tile.translate(0, 0.019, (row + 0.5) * course));
            }
            for (const side of signs) {
              box(wood, trim, side * 3.21, -0.06, length / 2, 0.1, 0.175, length + 0.08);
            }
            for (let x = -3; x <= 3; x += 0.5) box(wood, trim, x, -0.17, length - 0.25, 0.082, 0.105, 0.51);
          },
          pitch,
        );
        const gutter = ridge - length * Math.sin(pitch) - 0.045;
        box(wood, trim, 0, gutter - 0.036, 2.244, 6.54, 0.15, 0.078);
        rod(iron, 0x3a4142, [-3.27, gutter, 2.34], [3.27, gutter, 2.34], 0.068, 12);
        rod(iron, black, [2.88, gutter, 2.34], [2.88, gutter - 0.24, 2.075], 0.052);
        rod(iron, 0x3a4142, [2.88, gutter - 0.24, 2.075], [2.88, -0.09, 2.075], 0.052);
        for (const y of [0.21, 1.77]) box(iron, black, 2.88, y, 2.066, 0.16, 0.055, 0.144);
      });
    for (let i = 0; i < 22; i++) {
      const x = -3.3 + i * 0.3;
      rod(iron, i % 2 ? 0x4b5051 : 0x44484a, [x, ridge + 0.04, 0], [x + 0.298, ridge + 0.04, 0], 0.102, 12);
    }
  }
  function cottage(x, z, west) {
    const { low, high } = footing(x, z, 3, 2);
    const floor = high + 0.24,
      wall = 2.68,
      ridge = wall + 1.72;
    const trim = west ? 0xffefcf : 0xd3e1d8,
      paint = west ? 0xc75b41 : 0x528786;
    const cladding = west ? 0x774637 : 0x456365;
    const light = west ? 0xffad58 : 0xf4984b;
    steps(x, z + 2.04, floor, 1.52);
    at(x, floor, z, 0, () => {
      box(stone, 0x999791, 0, (low - floor) / 2, 0, 6.075, floor - low + 0.08, 4.075);
      // Exposed rubble at the west house, lime-painted weatherboards above
      // a stone dado at the east house. Both keep the same collision footprint.
      const masonry = west ? wall : 0.725;
      box(stone, west ? 0xffeee0 : 0xe5e9df, 0, masonry / 2, 0, 6, masonry, 4);
      for (const side of signs) {
        at(0, 0, 2 * side, side > 0 ? 0 : pi, () => {
          if (!west) weatherboards(6);
          for (const sx of signs) {
            for (let i = 0; i < (west ? 10 : 3); i++) {
              const w = i % 2 ? 0.24 : 0.375;
              box(
                wash,
                i % 3 ? 0xa9a390 : 0xbcb5a0,
                sx * (3.02 - w / 2),
                0.13 + 0.26 * i,
                -0.094,
                w,
                0.248,
                i % 2 ? 0.274 : 0.235,
              );
            }
            at(sx * 1.73, 1.32, 0, 0, () =>
              sash(0.814, 1.065, trim, side > 0 || sx > 0 ? light : 0x70523a, side > 0 && paint),
            );
          }
          if (side > 0) {
            door(paint, trim);
            box(wash, 0xc3bda9, 0, 2.144, 0.049, 1.53, 0.142, 0.237);
            // Caged porch lamp and wall bracket.
            box(iron, black, 0.808, 1.879, 0.086, 0.046, 0.047, 0.234);
            at(0.808, 1.63, 0.213, 0, () => {
              drum(iron, black, -0.042, 0, 0.067, 0.093, 8);
              drum(glow, 0xffce7f, 0, 0.17, 0.064, 0.081, 8);
              drum(iron, black, 0.17, 0.243, 0.119, 0.033, 8);
              for (const s of signs) rod(iron, black, [s * 0.053, 0, 0.048], [s * 0.071, 0.17, 0.053], 0.007);
            });
          } else at(0, 1.5, 0, 0, () => sash(0.6, 0.83, trim, 0xad673b));
        });
        at(3 * side, 0, 0, (side * pi) / 2, () => {
          if (!west) weatherboards(4);
          at(0, 1.32, 0, 0, () => sash(0.89, 1.065, trim, light, paint));
          box(wood, trim, 0, wall - 0.055, 0.02, 3.94, 0.14, 0.105);
          for (let i = 0; i < 11; i++) {
            const h = (ridge - wall) / 12;
            box(wood, cladding, 0, wall + (i + 0.5) * h, -0.037, (11 - i) / 3, h + 0.015, 0.15, -0.09);
          }
          at(0, wall + 0.57, 0.063, 0, () => sash(0.51, 0.551, trim, west ? 0x795038 : light));
        });
      }
      function weatherboards(width) {
        const h = (wall - masonry) / 14;
        for (let i = 0; i < 14; i++) {
          box(
            wood,
            i % 3 ? 0xf1dfbc : 0xe3d8ba,
            0,
            masonry + (i + 0.5) * h,
            -0.031,
            width,
            h + 0.009,
            0.069,
            -0.114,
          );
        }
        for (const s of signs) box(wood, trim, s * (width / 2 - 0.051), 1.697, 0.013, 0.116, 1.951, 0.066);
        box(wood, cladding, 0, masonry + 0.03, 0.016, width + 0.025, 0.096, 0.076);
      }
      roof(ridge, trim);
      at(west ? -2.27 : 2.27, ridge, 0, 0, () => {
        box(stone, 0xe4dcd0, 0, 0.159, 0, 0.735, 1.42, 0.598);
        box(iron, 0x383836, 0, -0.08, 0, 0.802, 0.263, 0.655);
        box(wash, 0xcac2ae, 0, 0.781, 0, 0.842, 0.132, 0.69);
        box(wash, 0x999079, 0, 0.911, 0, 0.905, 0.129, 0.765);
        for (const s of signs)
          at(s * 0.204, 0.97, 0, 0, () => {
            drum(iron, 0x8e5136, 0, 0.333, 0.146, 0.117, 16);
            drum(iron, 0x925139, 0.292, 0.372, 0.144, 0.144, 16);
            drum(iron, 0x191614, 0.372, 0.375, 0.106, 0.106, 16);
          });
      });
    });
    finish(west ? 'West keeper cottage' : 'East keeper cottage');
  }
  cottage(-9, -10, true);
  cottage(13, -29, false);

  function entrance() {
    // Round-headed stone surround with a radial fanlight and projecting keystone.
    box(wash, 0xc2b7a2, 0, 1.02, -0.145, 1.61, 2.095, 0.594);
    at(0, 0, 0.144, 0, () => door(0x568784, 0xc8b995));
    for (const side of signs) {
      for (let i = 0; i < 7; i++) {
        box(wash, i % 2 ? 0xc9bda6 : 0xd3c7b2, side * 0.713, 0.15 + 0.294 * i, 0.009, 0.181, 0.285, 0.498);
      }
      box(wash, 0xd7cdba, side * 0.713, 2.04, 0, 0.268, 0.167, 0.59);
    }
    const fan = new T.CircleGeometry(0.623, 28, 0, pi);
    const amber = new Float32Array(fan.attributes.position.count).fill(0.32);
    amber[0] = 1.3;
    fan.setAttribute('shade', new T.BufferAttribute(amber, 1));
    part(glow, 0xf8ad55, fan.translate(0, 2.06, 0.197));
    for (let i = 0; i < 11; i++) {
      const a = pi * ((i + 0.5) / 11 - 0.5),
        key = i === 5;
      box(
        wash,
        key ? 0xf0e4c6 : 0xcebea4,
        -0.72 * Math.sin(a),
        2.06 + 0.72 * Math.cos(a),
        -0.037,
        0.205,
        key ? 0.318 : 0.23,
        key ? 0.76 : 0.64,
        0,
        a,
      );
    }
    part(iron, black, new T.TorusGeometry(0.608, 0.034, 8, 32, pi).translate(0, 2.06, 0.213));
    for (let i = 1; i < 6; i++) {
      const a = (pi * i) / 6;
      rod(iron, black, [0, 2.06, 0.226], [0.605 * Math.cos(a), 2.06 + 0.605 * Math.sin(a), 0.226], 0.017);
    }
  }
  function tower(low) {
    drum(stone, 0xb6aea0, low, 0.36, 2.4, 2.4, 64);
    drum(wash, 0xaca693, 0.36, 0.63, 2.4, 2.35, 64);
    drum(wash, 0xbfb8a2, 0.63, 0.76, 2.375, 2.375, 64);
    drum(wash, 0xe2d6bb, 0.76, 0.86, 2.375, 2.238, 64);
    const base = 0.86,
      top = 11.86,
      taper = 0.068;
    const radius = (y) => 2.238 - (y - base) * taper;
    const shell = new T.CylinderGeometry(radius(top), radius(base), top - base, 96, 28, true);
    const { uv } = shell.attributes,
      patina = [];
    // Damp at the foot, streaking below the ironwork and shade under the gallery.
    for (let i = 0; i < uv.count; i++) {
      const a = tau * uv.getX(i),
        t = uv.getY(i);
      const stain = 0.38 + 0.2 * Math.sin(8 * a) + 0.13 * Math.sin(31 * a) + 0.11 * Math.cos(25 * a);
      patina.push(1 - stain * Math.exp(-t * 9) - (0.53 + stain * 0.55) * Math.exp((t - 1) * 14));
      uv.setXY(i, 5 * uv.getX(i), 4.5 * t);
    }
    shell.setAttribute('shade', new T.Float32BufferAttribute(patina, 1));
    part(wash, 0xfff7e3, shell.translate(0, (base + top) / 2, 0));
    at(0, 0.3, 2.2, 0, entrance);
    // Slender windows follow the stair landings and lie tangent to the battered wall.
    for (let i = 0; i < 12; i++) {
      const y = 2 + i * 0.786,
        a = ((i + 1) * pi) / 2;
      const r = radius(y) - 0.031;
      at(
        Math.sin(a) * r,
        y,
        Math.cos(a) * r,
        a,
        () => {
          sash(0.377, 0.897, 0x716f65, i % 3 === 0 ? 0xdf904a : 0x3b474b);
        },
        -Math.atan(taper),
      );
    }
    drum(wash, 0xe4d9c3, 11.4, 11.47, 1.58, 1.59);
    drum(wash, 0xb1a998, 11.47, 11.545, 1.59, 1.506);
    drum(wash, 0xc1b59e, 11.85, 12.22, 1.505, 1.795);
    drum(wash, 0xece0c6, 12.22, 12.33, 1.87, 1.87);
    for (let i = 0; i < 16; i++)
      at(0, 0, 0, (i * tau) / 16, () => {
        box(wash, 0x948a78, 0, 12.035, 1.783, 0.178, 0.198, 0.858, -0.705);
        box(wash, 0xb1a58d, 0, 12.252, 2.014, 0.208, 0.144, 0.332);
        rod(iron, black, [0, 11.88, 1.546], [0, 12.309, 2.246], 0.033);
      });
    drum(iron, 0x262728, 12.313, 12.497, 2.352, 2.352, 64);
    ring(0x393939, 12.478, 2.351, 0.044);
    // Riveted iron balustrade, with stays on every fourth post.
    for (let i = 0; i < 32; i++)
      at(0, 0, 0, (i * tau) / 32, () => {
        rod(iron, black, [0, 12.488, 2.291], [0, 13.537, 2.291], 0.028);
        rod(iron, 0x3c3731, [0, 12.484, 2.291], [0, 12.62, 2.291], 0.056);
        if (i % 4 === 0) rod(iron, black, [0, 12.497, 1.946], [0, 13.216, 2.291], 0.024);
      });
    for (const y of [12.73, 13.102, 13.537]) ring(black, y, 2.291, y > 13.5 ? 0.044 : 0.023);
  }

  function lantern() {
    const copper = 0x5b796f,
      seam = 0x324740;
    drum(iron, black, 12.492, 13.305, 1.205, 1.205, 16);
    drum(iron, 0x3c4140, 12.495, 12.663, 1.296, 1.259, 32);
    ring(black, 13.284, 1.204, 0.071);
    drum(brass, bronze, 13.298, 13.371, 1.205, 1.205, 16);
    for (let i = 0; i < 16; i++)
      at(0, 0, 0, (i * tau) / 16, () => {
        box(iron, 0x333837, 0, 13, 1.194, 0.088, 0.606, 0.077);
        box(iron, black, 0, 14.255, 1.203, 0.055, 1.841, 0.071);
        rod(brass, bronze, [0, 13.364, 1.205], [0, 13.487, 1.205], 0.054);
        const pane = new T.PlaneGeometry(0.471, 1.8).translate(0, 14.251, 1.181).rotateY(pi / 16);
        part(glazing, i % 3 ? 0xffae58 : 0xffcd83, pane);
      });
    ring(0x493c32, 14.638, 1.198, 0.018);
    // Illuminated Fresnel optic: brass carriage and stepped prisms visible through the panes.
    drum(brass, bronze, 13.32, 13.712, 0.386, 0.281, 24);
    drum(glow, 0xffd681, 13.682, 14.948, 0.413, 0.413, 32);
    for (let i = -6; i <= 6; i++) {
      const y = 14.298 + i * 0.098;
      drum(glow, i % 2 ? 0xffeda9 : 0xfffbcd, y - 0.038, y + 0.036, 0.516 - 0.011 * Math.abs(i), 0.421, 32);
    }
    drum(iron, black, 15.129, 15.31, 1.297, 1.415);
    ring(0x2b3837, 15.294, 1.417, 0.046);
    // Standing seams climb the bell-shaped verdigris cap to the vent.
    const profile = [
      [15.305, 1.418],
      [15.43, 1.224],
      [15.736, 0.918],
      [15.97, 0.514],
      [16.045, 0.263],
    ];
    for (let j = 1; j < profile.length; j++) {
      const [y, r] = profile[j - 1],
        [nextY, nextR] = profile[j];
      drum(brass, copper, y, nextY, r, nextR, 32);
      for (let i = 0; i < 16; i++)
        at(0, 0, 0, (i * tau) / 16, () => {
          rod(iron, seam, [0, y, r], [0, nextY, nextR], 0.021, 6);
        });
    }
    drum(iron, black, 16.038, 16.284, 0.22);
    for (const y of [16.082, 16.152, 16.222]) ring(copper, y, 0.239, 0.035);
    drum(brass, copper, 16.28, 16.469, 0.341, 0.065, 24);
    drum(brass, bronze, 16.455, 17, 0.059, 0.012, 12);
    part(brass, bronze, new T.SphereGeometry(0.104, 12, 8).translate(0, 16.58, 0));
  }

  const { low, high } = footing(7, -45, 2.4, 2.4, true);
  steps(7, -42.54, high + 0.3, 1.745);
  at(7, high, -45, 0, () => {
    tower(low - high);
    lantern();
  });
  finish('Headland light');

  const lamp = new T.PointLight(0xffab55, 8, 4);
  lamp.position.set(7, high + 14.31, -45);
  scene.add(lamp);

  // An additive, feathered shaft through the haze. Two crossed sheets avoid a
  // hard cone silhouette; no shadow map, postprocessing or camera dependency.
  const beam = new T.Group();
  beam.position.copy(lamp.position);
  const shaft = new T.PlaneGeometry(1, 1, 24, 24);
  const rgba = [],
    pos = shaft.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getX(i) + 0.5,
      side = 2 * pos.getY(i);
    pos.setXYZ(i, 0, side * (0.6 + t * 3.5), 1.18 + t * 44);
    rgba.push(1, 0.57, 0.235, 0.087 * (1 - t) ** 2 * (1 - side * side) ** 2);
  }
  shaft.setAttribute('color', new T.Float32BufferAttribute(rgba, 4));
  const haze = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    fog: false,
    depthWrite: false,
    forceSinglePass: true,
  });
  for (const side of signs) {
    const sheet = new T.Mesh(shaft, haze);
    sheet.rotation.z = (side * pi) / 4;
    beam.add(sheet);
  }
  scene.add(beam);

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d'),
    bloom = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const t of [0, 0.1, 0.22, 0.36, 0.55, 0.76, 1])
    bloom.addColorStop(t, `rgba(255,255,255,${(1 - t) ** 4})`);
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, 128, 128);
  const halo = new T.Sprite(
    new T.SpriteMaterial({
      map: new T.CanvasTexture(canvas),
      color: 0xffb24e,
      fog: false,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  halo.position.copy(lamp.position);
  halo.scale.set(9, 9, 1);
  const direction = new T.Vector3(),
    eye = new T.Vector3();
  halo.onBeforeRender = (renderer, scene, camera) => {
    camera.getWorldPosition(eye).sub(lamp.position).normalize();
    halo.material.opacity = 0.56 + 1.24 * Math.max(0, eye.dot(direction)) ** 52;
  };
  scene.add(halo);
  function update(time) {
    beam.rotation.y = 0.72 * time - 1.15;
    direction.set(Math.sin(beam.rotation.y), 0, Math.cos(beam.rotation.y));
  }
  update(0);
  return { update };
}
