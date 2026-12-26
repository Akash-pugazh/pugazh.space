// Each meadow instance is a small stand of blades, not a camera-facing sprite.
window.makeVegetation = function makeVegetation(scene, height, clearance) {
  const T = THREE,
    { sin, cos, PI } = Math;
  let seed = 617813;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const between = (a, b) => a + (b - a) * random();
  const loader = new T.TextureLoader(),
    seconds = { value: 0 };
  function texture(name) {
    const map = loader.load(`assets/vegetation/${name}.webp`);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 2;
    return map;
  }
  function batch(name, geometry, material, limit, cast = false) {
    const mesh = new T.InstancedMesh(geometry, material, limit);
    mesh.name = name;
    mesh.count = 0;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  const matrix = new T.Matrix4(),
    tint = new T.Color();
  function plant(mesh) {
    mesh.setMatrixAt(mesh.count, matrix);
    mesh.setColorAt(mesh.count++, tint);
  }

  // Two-sided leaves share a sun-facing normal; flipping it exposes every card edge.
  function leaves(name) {
    const mat = new T.MeshLambertMaterial({
      map: texture(name),
      side: T.DoubleSide,
      alphaTest: 0.16,
      alphaToCoverage: true,
      blending: T.NoBlending,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.seconds = seconds;
      shader.vertexShader =
        'attribute float tile; uniform float seconds;\n' +
        shader.vertexShader
          .replace(
            '#include <uv_vertex>',
            `#include <uv_vertex>
          if(tile>=0.) vMapUv=(vec2(mod(tile,2.),1.-floor(tile*.5))+.013+uv*.974)*.5;`,
          )
          .replace(
            '#include <defaultnormal_vertex>',
            `vec3 transformedNormal=normalMatrix*
          normalize(vec3(instanceMatrix[2].x*.21,1.,instanceMatrix[2].z*.21));`,
          )
          .replace(
            '#include <project_vertex>',
            `
          vec4 plant=instanceMatrix*vec4(transformed,1.);
          vec2 root=instanceMatrix[3].xz;
          float gust=.071*sin(seconds*1.68-dot(root,vec2(.79,.34)))+
                     .032*sin(seconds*3.2+dot(root,vec2(-1.7,.97)));
          float bend=tile<0. || tile>2. ? .25:1.;
          plant.xz+=vec2(.29+gust,.06+gust*.55)*instanceMatrix[1].y*uv.y*bend;
          vec4 mvPosition=modelViewMatrix*plant;
          gl_Position=projectionMatrix*mvPosition;`,
          );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);')
        .replace(
          '#include <alphatest_fragment>',
          `#include <alphatest_fragment>
          diffuseColor.a=smoothstep(.12,.58,diffuseColor.a);`,
        );
    };
    return mat;
  }
  const limit = 62000,
    tiles = new T.InstancedBufferAttribute(new Float32Array(limit), 1);
  const card = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  card.setAttribute('tile', tiles);
  const meadow = batch('Dune meadow', card, leaves('meadow'), limit);
  function tuft(x, y, z, w, h, tile) {
    const a = random() * PI * 2,
      c = cos(a),
      s = sin(a);
    // Shear the baseline along the local slope to root both ends of a patch.
    const rise = height(x + c * w * 0.5, z + s * w * 0.5) - height(x - c * w * 0.5, z - s * w * 0.5);
    matrix.set(w * c, 0, -s, x, rise, h, 0, y - 0.035 - h * 0.065, w * s, 0, c, z, 0, 0, 0, 1);
    tiles.setX(meadow.count, tile);
    plant(meadow);
    // The thinning verge exposes individual clumps; cross their bases with low leaves.
    if (tile < 2 && h < 0.32) {
      const across = height(x - s * w * 0.33, z + c * w * 0.33) - height(x + s * w * 0.33, z - c * w * 0.33);
      matrix.set(-w * s * 0.66, 0, -c, x, across, h * 0.83, 0, y - 0.042, w * c * 0.66, 0, -s, z, 0, 0, 0, 1);
      tiles.setX(meadow.count, 1);
      plant(meadow);
    }
  }
  const frond = new T.PlaneGeometry(0.24, 1, 1, 3),
    fp = frond.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const t = fp.getY(i) + 0.5;
    fp.setXYZ(i, fp.getX(i), 1.28 * t - 0.9 * t * t, 0.29 * t + 0.53 * t * t);
  }
  frond.setAttribute('tile', new T.InstancedBufferAttribute(new Float32Array(3000).fill(-1), 1));
  const ferns = batch('Bracken', frond, leaves('bracken'), 3000);
  const scale = new T.Vector3();
  function fern(x, y, z, size) {
    const n = between(9, 15);
    for (let j = 0; j < n && ferns.count < 3000; j++) {
      const l = size * between(0.58, 1.12);
      matrix.makeRotationY(j * 2.4 + random()).scale(scale.set(l, l * between(0.68, 1.97), l));
      matrix.setPosition(x, y - 0.03, z);
      tint.setRGB(0.87, 1.13, 0.98).multiplyScalar(between(0.59, 1.58));
      plant(ferns);
    }
  }

  // Different scales of shelter, moisture and exposure break up the swathes.
  for (let i = 0; i < 231000 && meadow.count < limit - 10; i++) {
    const x = between(-30, 35),
      z = between(-61, 38),
      d = clearance(x, z);
    if (d <= 0) continue;
    const y = height(x, z);
    if (y < 0.8) continue;
    const patch = sin(0.52 * x + 0.29 * z) + 0.58 * cos(0.94 * z - x * 0.61) + 0.44 * sin(x * 2.47 + z * 1.9);
    if (random() > 0.77 + 0.21 * patch) continue;
    const edge = T.MathUtils.smoothstep(d, 0, 0.74);
    const size = (0.45 + 0.55 * edge) * (0.57 + 0.11 * patch);
    const dry = 0.52 + 0.24 * sin(x * 0.38 - z * 0.43) + 0.16 * cos(z * 0.9 + x * 0.26) + 0.18 * random();
    const kind = random();
    if (kind < 0.006 && d > 0.47 && dry < 0.8) {
      fern(x, y, z, between(0.48, 0.92));
    } else if (kind < 0.01 && d > 0.69 && patch > 0.16) {
      const h = between(0.55, 1.26);
      for (let j = 0; j < 6; j++) {
        tint.setRGB(0.72, 0.79, 0.66).multiplyScalar(between(0.52, 1.2));
        tuft(x, y, z, h * between(0.88, 1.57), h * between(0.63, 1.05), 3);
      }
    } else if (
      kind < 0.058 &&
      d > 0.22 &&
      sin(x * 1.72 + z * 0.42) + cos(z * 1.34 - x * 0.85) > (d < 0.93 ? -0.28 : 0.49)
    ) {
      tint.setRGB(1.29, 1.18, 1.04);
      tuft(x, y, z, between(0.31, 0.56), size * between(1.02, 1.42), 2);
    } else {
      const seeded = random() < 0.11 + 0.24 * dry;
      tint.setRGB(0.4 + dry * 0.68, 0.68 + dry * 0.27, 0.59 + dry * 0.14).multiplyScalar(between(0.65, 1.27));
      tuft(
        x,
        y,
        z,
        (0.3 + 0.26 * edge) * between(0.67, 1.31),
        size * between(0.58, seeded ? 1.54 : 1.09),
        seeded ? 0 : 1,
      );
    }
  }

  // Build individual wind-shaped crowns around crooked, tapered spines. Each
  // whorl has both flat sprays and drooping side boughs, including deadwood.
  seed = 63090;
  const trees = [],
    bark = texture('bark'),
    positions = [],
    uv = [],
    indices = [];
  bark.wrapT = T.RepeatWrapping;
  const needles = new T.MeshLambertMaterial({ map: texture('boughs'), side: T.DoubleSide, alphaTest: 0.44 });
  const sprays = [];
  for (let tile = 0; tile < 4; tile++) {
    const geo = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0),
      tex = geo.attributes.uv;
    for (let j = 0; j < tex.count; j++)
      tex.setXY(
        j,
        ((tile % 2) + 0.014 + 0.972 * tex.getX(j)) * 0.5,
        (1 - Math.floor(tile / 2) + 0.008 + 0.974 * tex.getY(j)) * 0.5,
      );
    sprays.push(batch('Pine boughs', geo, needles, 3200, true));
  }
  const twist = new T.Matrix4(),
    spin = new T.Euler(0, 0, 0, 'YXZ');
  function pine(x, y, z, h) {
    const r = h * between(0.014, 0.024),
      start = positions.length / 3;
    trees.push({ x, z, r: r * 1.29 });
    const lean = between(0.02, 0.17),
      phase = random() * 6,
      width = between(0.19, 0.29),
      skirt = between(0.17, 0.49);
    let a = random() * 6,
      cx = x,
      cz = z;
    for (let i = 0; i <= 15; i++) {
      const t = i / 15,
        radius = r * (1.04 - t) * (i === 0 ? 1.55 : 1);
      const px = cx,
        pz = cz,
        cy = y - 0.32 + (h + 0.32) * t;
      cx = x + h * t * (lean * t + 0.026 * sin(phase + t * 7));
      cz = z + h * t * 0.033 * cos(t * 8 + phase);
      for (let j = 0; j <= 8; j++) {
        const b = (j * PI) / 4 + 0.15 * sin(t * 6),
          v = start + i * 9 + j;
        positions.push(cx + cos(b) * radius, cy, cz + sin(b) * radius);
        uv.push(j / 8, t * 7);
        if (i && j) indices.push(v - 10, v - 1, v, v - 10, v, v - 9);
      }
      if (!i || (t < skirt && random() < 0.65)) continue;
      const dead = t < skirt,
        n = dead ? 4 : between(9, 15);
      for (let k = 0; k < n; k++) {
        a += between(0.53, 1.36);
        const l = h * width * (0.16 + Math.pow(1 - t, 0.63)) * between(0.61, 1.32) * (dead ? 0.51 : 1);
        const pitch = between(1.34, 2.16) - 0.69 * t * t;
        const tile = dead ? 3 : Math.floor(random() * 3);
        const roll = tile === 0 ? between(-0.35, 0.35) : between(0.67, 1.61) * (random() < 0.5 ? -1 : 1);
        matrix
          .makeRotationFromEuler(spin.set(pitch, a, 0))
          .multiply(twist.makeRotationY(roll))
          .scale(scale.set(l * between(0.59, 1.09), l, 1));
        const f = random() * 0.72;
        matrix.setPosition(cx + (px - cx) * f, cy - ((h + 0.32) * f) / 15, cz + (pz - cz) * f);
        tint.setRGB(1.9, 2.14, 1.92).multiplyScalar(between(0.74, 1.48) * (0.56 + 0.54 * t));
        plant(sprays[tile]);
      }
    }
  }
  for (let i = 0; i < 7500 && trees.length < 26; i++) {
    const x = random() < 0.06 ? between(-27, -7) : between(10, 31),
      z = between(-57, 34);
    if (clearance(x, z) <= 4 || (x < 0 && z < 23)) continue;
    const y = height(x, z);
    if (y < 2 || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.7)) continue;
    pine(x, y, z, between(4.8, 11.8));
  }
  const stems = new T.BufferGeometry();
  stems.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  stems.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  stems.setIndex(indices);
  stems.computeVertexNormals();
  const trunks = new T.Mesh(stems, new T.MeshLambertMaterial({ map: bark, color: 0xe6d8cb }));
  trunks.name = 'Pine trunks';
  trunks.castShadow = trunks.receiveShadow = true;
  scene.add(trunks);
  return {
    trees,
    update(time) {
      seconds.value = time;
    },
  };
};
