// One sky for the horizon and the sea. Both sample the same rotated panorama.
window.makeCoast = function makeCoast(scene, trail, load) {
  const T = window.THREE;
  let seed = 83507;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const { height, shore, walls, pathDistance, obstacles } = trail;
  const sky = load('sky');
  const uniforms = { panorama: { value: sky }, seconds: { value: 0 } };
  const atmosphere = `
    uniform sampler2D panorama;
    uniform float seconds;
    varying vec3 world;
    vec3 skyAt(vec3 d){
      vec2 uv = vec2(.647 + atan(d.x,-d.z)/6.283185, .5+asin(clamp(d.y,-1.,1.))/3.141593);
      // Crossing atan's wrap must not select the coarsest mip for one column.
      vec2 dx=dFdx(uv), dy=dFdy(uv);
      dx.x -= round(dx.x);
      dy.x -= round(dy.x);
      vec3 s = textureGrad(panorama,uv,dx,dy).rgb;
      float gold = exp(-4.*abs(d.y));
      return s * mix(vec3(.54,.68,.81),vec3(1.45,1.03,.68),gold) +
        vec3(1.,.56,.23)*pow(max(0.,dot(d,normalize(vec3(-.145,.051,-1.)))),50.)*.47;
    }`;
  function horizon(geometry, body, water) {
    const mat = new T.ShaderMaterial({
      uniforms,
      side: water ? T.FrontSide : T.BackSide,
      vertexShader: `varying vec3 world;
        void main(){ world=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.); }`,
      fragmentShader: `${atmosphere}${body}
        #include <colorspace_fragment>
      }`,
    });
    const mesh = new T.Mesh(geometry, mat);
    scene.add(mesh);
    return mesh;
  }
  const dome = horizon(
    new T.SphereGeometry(780, 48, 24),
    `void main(){
    gl_FragColor=vec4(skyAt(normalize(world-cameraPosition)),1.);`,
  );
  horizon(
    new T.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2),
    `
    float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    void main(){
      vec3 v=normalize(world-cameraPosition);
      vec2 p=world.xz*vec2(.8,2.2);
      float t=seconds*.42;
      float a=noise(p+vec2(t,t*.7))-.5;
      float b=noise(p*2.5-vec2(t,t*1.6))-.5;
      float c=noise(p*.31-t*.5)-.5;
      vec3 n=normalize(vec3(.11*(a+b),1.,.18*(a-b+c)));
      vec3 r=reflect(v,n); r.y=abs(r.y);
      float sun=pow(max(dot(r,normalize(vec3(-.145,.051,-1.))),0.),350.);
      vec3 col=mix(vec3(.018,.076,.093)*(1.+a+b),skyAt(r),.09+.46*pow(1.+v.y,4.));
      col+=sun*vec3(1.,.63,.28)*(.4+smoothstep(.22,.5,b)*2.);
      gl_FragColor=vec4(mix(col,vec3(.65,.59,.48),smoothstep(45.,460.,length(cameraPosition-world))),1.);`,
    true,
  );

  // Broken offshore ridges, each with its own skyline and atmospheric depth.
  for (let band = 0; band < 3; band++) {
    const geo = new T.PlaneGeometry(1, 1, 1450, 7);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const a = pos.getX(i) * Math.PI * 2,
        f = pos.getY(i) + 0.5;
      let h = 0.48 + 0.22 * Math.sin(a * 6 + band * 4) + 0.115 * Math.cos(a * 14 + band);
      for (let j = 1; j < 8; j++) h += (0.069 / j) * Math.sin(a * (9 * j * j) + band * 13 + f * j * 0.72);
      const d = 105 + band * 82 + Math.sin(a * 12) * 9 + f * 54 + 1.8 * Math.sin(a * 94 + f * 6);
      h *= Math.min(1, Math.max(0, Math.abs(a + 0.21) * 1.6 - 0.25 + band * 0.095));
      pos.setXYZ(
        i,
        Math.sin(a) * d,
        -4 + h * (20 + band * 17) * Math.pow(f, 0.67) + random() * 0.62,
        -Math.cos(a) * d,
      );
    }
    geo.computeVertexNormals();
    scene.add(
      new T.Mesh(
        geo,
        new T.MeshBasicMaterial({ side: T.DoubleSide, color: [0x454e50, 0x677270, 0x808982][band] }),
      ),
    );
  }
  const ground = new T.PlaneGeometry(76, 104, 190, 260).rotateX(-Math.PI / 2).translate(0, 0, -12);
  const pos = ground.attributes.position,
    weights = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      y = height(x, z);
    pos.setY(i, y);
    const edge = shore(x, z),
      grit = random() * 0.32 + 0.16 * Math.sin(z * 1.8 + x * 2.5);
    const path = Math.min(pathDistance(x, z), walls(x, z) - 0.35);
    const ao = 0.85 + 0.1 * Math.sin(0.7 * x) * Math.cos(0.9 * z) + 0.05 * Math.sin(x * 3 - z * 0.5);
    weights.push(
      1 - T.MathUtils.smoothstep(path + grit, 0.78, 1.68),
      1 - T.MathUtils.smoothstep(edge + grit, 0.65, 2.7),
      ao,
    );
  }
  ground.setAttribute('color', new T.Float32BufferAttribute(weights, 3));
  ground.computeVertexNormals();
  // Sample the same diagonal and vertices as the rendered PlaneGeometry.
  // The continuous height field differs by several cm on uneven ground.
  const columns = ground.parameters.widthSegments + 1;
  const step = ground.parameters.width / (columns - 1);
  function floor(x, z) {
    const u = (x - pos.getX(0)) / step,
      v = (z - pos.getZ(0)) / step;
    const col = Math.floor(u),
      row = Math.floor(v);
    const i = row * columns + col;
    const a = u - col,
      b = v - row;
    if (a + b <= 1) return (1 - a - b) * pos.getY(i) + a * pos.getY(i + 1) + b * pos.getY(i + columns);
    return (
      (a + b - 1) * pos.getY(i + columns + 1) + (1 - a) * pos.getY(i + columns) + (1 - b) * pos.getY(i + 1)
    );
  }
  const cliff = load('rock_face_03-diff'),
    cliffN = load('rock_face_03-nor_gl', false);
  const surface = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 });
  const layers = {
    sand: load('rocky_trail_02-diff'),
    sandN: load('rocky_trail_02-nor_gl', false),
    turf: load('withered_grass-diff'),
    turfN: load('withered_grass-nor_gl', false),
    cliff,
    cliffN,
  };
  surface.onBeforeCompile = (shader) => {
    for (const [k, v] of Object.entries(layers)) shader.uniforms[k] = { value: v };
    shader.vertexShader = `varying vec3 vGround;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vGround=position;',
    );
    shader.fragmentShader =
      `varying vec3 vGround; uniform sampler2D sand,sandN,turf,turfN,cliff,cliffN;\n${shader.fragmentShader}`
        .replace(
          '#include <color_fragment>',
          `
        vec2 uv0=vGround.xz*.26; vec2 uv1=uv0+vGround.y*vec2(.11,.17);
        float road=smoothstep(.12,.85,vColor.r+(texture2D(turf,uv0).r-.5)*.4);
        vec3 field=texture2D(turf,uv0).rgb*vec3(.45,.55,.22);
        vec3 track=texture2D(sand,uv0).rgb*vec3(1.35,1.27,1.20);
        vec3 rock=texture2D(cliff,uv1).rgb*vec3(.51,.6,.67);
        diffuseColor.rgb=mix(mix(field,track,road),rock,vColor.g)*vColor.b;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 detail=mix(mix(texture2D(turfN,uv0).xyz,texture2D(sandN,uv0).xyz,road),texture2D(cliffN,uv1).xyz,vColor.g);
        normal=normalize(normal+mat3(viewMatrix)*vec3(detail.x-.5,0.,.5-detail.y)*1.15);`,
        );
  };
  const land = new T.Mesh(ground, surface);
  land.receiveShadow = land.castShadow = true;
  scene.add(land);

  // Embed outcrops in the cliff rather than balancing them on the height field.
  const stone = new T.DodecahedronGeometry(1, 1),
    vertices = stone.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i),
      z = vertices.getZ(i);
    const k = 1 + 0.14 * Math.sin(6 * x + z) * Math.cos(5 * z + y) + 0.09 * Math.sin(y * 8 - z * 4);
    vertices.setXYZ(i, (x + y * 0.19) * k, y * k, z * k);
  }
  stone.computeVertexNormals();
  const rocks = new T.InstancedMesh(
    stone,
    new T.MeshStandardMaterial({ map: cliff, normalMap: cliffN, roughness: 0.97 }),
    1000,
  );
  const dummy = new T.Object3D(),
    stoneVertex = new T.Vector3();
  let count = 0;
  for (let i = 0; i < 4600 && count < 1000; i++) {
    const x = random() * 64 - 30,
      z = random() * 92 - 58,
      d = shore(x, z);
    if (d < -7 || walls(x, z) < 2) continue;
    const coast = d < 1.7;
    if (!coast && random() > 0.16) continue;
    let r = coast ? 0.6 + random() * 2.2 : 0.04 + random() ** 4 * 1.28;
    if (!coast && pathDistance(x, z) < r + 1.9) r *= 0.055;
    const h = r * (0.4 + random() * 0.9),
      y = height(x, z) - h * 0.25;
    if (y + h < 0) continue;
    dummy.position.set(x, y, z);
    dummy.scale.set(r, h, r * 0.88);
    dummy.rotation.set(random() * 0.35, random() * 6, 0.2 + random() * 0.45);
    dummy.updateMatrix();
    rocks.setMatrixAt(count, dummy.matrix);
    rocks.setColorAt(count++, new T.Color(0.51, 0.6, 0.68).multiplyScalar(0.45 + random() * 0.7));
    if (r > 0.32) {
      // Tilt and deformation change the highest point. Measure it once so
      // the boots and camera clear the rendered rock, not an unrotated sphere.
      let top = -Infinity;
      for (let j = 0; j < vertices.count; j++)
        top = Math.max(top, stoneVertex.fromBufferAttribute(vertices, j).applyMatrix4(dummy.matrix).y);
      obstacles.push({ x, z, r: r * 0.9, top });
    }
  }
  rocks.count = count;
  rocks.castShadow = rocks.receiveShadow = true;
  scene.add(rocks);
  function clearance(x, z) {
    let d = Math.min(pathDistance(x, z) - 1.05, walls(x, z) - 0.38, shore(x, z) - 1.1);
    if (d > 0)
      for (const o of obstacles)
        if (Math.abs(o.x - x) < o.r + 4 && Math.abs(o.z - z) < o.r + 4)
          d = Math.min(d, Math.hypot(x - o.x, z - o.z) - o.r);
    return d;
  }
  return {
    land,
    floor,
    clearance,
    update(t, camera) {
      dome.position.copy(camera.position);
      uniforms.seconds.value = t;
    },
  };
};
