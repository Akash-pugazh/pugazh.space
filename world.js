// Circuit Bay — Realistic Coastal Research Facility (Three.js PBR + Third-Person Exploration)
function makeBay(canvas, sites, cells, progress, quiet) {
  const T = THREE, pi = Math.PI, tau = 2 * pi;

  // Renderer: ACES Filmic tone mapping + sRGB + soft dynamic shadows
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new T.Scene();
  const fog = new T.FogExp2(0x1f2833, 0.0085);
  scene.fog = fog;

  const camera = new T.PerspectiveCamera(48, innerWidth / innerHeight, 0.15, 420);
  const pmrem = new T.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  // Deterministic PRNG for reproducible natural placement
  let seed = 4219;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = a => a[Math.floor(rand() * a.length)];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // Scene helpers
  const add = (p, o, x = 0, y = 0, z = 0) => { p.add(o); o.position.set(x, y, z); return o; };
  const grp = (p, x = 0, y = 0, z = 0, ry = 0) => { const g = add(p, new T.Group(), x, y, z); g.rotation.y = ry; return g; };

  // Procedural PBR texture factory
  function makeCanvas(w, h, fn) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    fn(c.getContext('2d'), w, h);
    return c;
  }
  function makeTex(canvasEl, rx = 1, ry = 1, isColor = true) {
    const t = new T.CanvasTexture(canvasEl);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 4);
    if (isColor) t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  function noiseField(ctx, w, h, base, spread, count, sizeMax = 4) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < count; i++) {
      const v = (rand() - 0.5) * 2;
      const a = Math.abs(v) * spread;
      ctx.fillStyle = v > 0 ? `rgba(255,252,244,${a})` : `rgba(12,16,20,${a})`;
      const s = 1 + rand() * sizeMax;
      ctx.fillRect(rand() * w, rand() * h, s, s);
    }
  }

  // PBR texture sets
  const texConcrete = (() => {
    const col = makeCanvas(512, 512, (c, w, h) => {
      noiseField(c, w, h, '#8c8d89', 0.14, 9000, 3);
      // Subtle weathering patches
      for (let i = 0; i < 40; i++) {
        const x = rand() * w, y = rand() * h, r = 20 + rand() * 70;
        const g = c.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, `rgba(48,50,48,${0.06 + rand() * 0.1})`);
        g.addColorStop(1, 'rgba(48,50,48,0)');
        c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // Formwork seams & tie-rod holes
      c.strokeStyle = 'rgba(30,34,36,0.28)';
      c.lineWidth = 2;
      for (let y = 0; y < h; y += 128) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      for (let x = 0; x < w; x += 256) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      c.fillStyle = 'rgba(26,28,30,0.38)';
      for (let y = 32; y < h; y += 64) for (let x = 32; x < w; x += 128) {
        c.beginPath(); c.arc(x, y, 3, 0, tau); c.fill();
      }
    });
    const bmp = makeCanvas(256, 256, (c, w, h) => {
      noiseField(c, w, h, '#808080', 0.25, 6000, 2.5);
      c.strokeStyle = '#383838'; c.lineWidth = 2;
      for (let y = 0; y < h; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    });
    return { map: makeTex(col, 2, 2, true), bumpMap: makeTex(bmp, 2, 2, false) };
  })();

  const texGrass = (() => {
    const col = makeCanvas(512, 512, (c, w, h) => {
      noiseField(c, w, h, '#465436', 0.18, 12000, 4);
      for (let i = 0; i < 65; i++) {
        const x = rand() * w, y = rand() * h, r = 16 + rand() * 56;
        const g = c.createRadialGradient(x, y, 2, x, y, r);
        const dry = rand() > 0.55;
        g.addColorStop(0, dry ? 'rgba(98,94,58,0.28)' : 'rgba(54,74,40,0.3)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // Fine blade strokes
      c.lineWidth = 1;
      for (let i = 0; i < 3800; i++) {
        const x = rand() * w, y = rand() * h;
        c.strokeStyle = rand() > 0.5 ? 'rgba(112,126,74,0.32)' : 'rgba(34,46,24,0.32)';
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rand() - 0.5) * 4, y - 4 - rand() * 5); c.stroke();
      }
    });
    const bmp = makeCanvas(256, 256, (c, w, h) => noiseField(c, w, h, '#808080', 0.35, 8000, 2));
    return { map: makeTex(col, 6, 4, true), bumpMap: makeTex(bmp, 6, 4, false) };
  })();

  const texRock = (() => {
    const col = makeCanvas(512, 512, (c, w, h) => {
      noiseField(c, w, h, '#4f514f', 0.22, 10000, 5);
      for (let i = 0; i < 24; i++) {
        const y = rand() * h;
        c.fillStyle = `rgba(${28 + rand() * 45},${30 + rand() * 42},${32 + rand() * 38},0.22)`;
        c.fillRect(0, y, w, 6 + rand() * 24);
      }
    });
    const bmp = makeCanvas(256, 256, (c, w, h) => {
      noiseField(c, w, h, '#787878', 0.4, 7000, 4);
    });
    return { map: makeTex(col, 3, 2, true), bumpMap: makeTex(bmp, 3, 2, false) };
  })();

  const texAsphalt = (() => {
    const col = makeCanvas(512, 512, (c, w, h) => {
      noiseField(c, w, h, '#3a3e42', 0.2, 14000, 2);
      for (let i = 0; i < 30; i++) {
        const x = rand() * w, y = rand() * h, r = 18 + rand() * 52;
        const g = c.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, `rgba(20,22,24,${0.12 + rand() * 0.1})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
    const bmp = makeCanvas(256, 256, (c, w, h) => noiseField(c, w, h, '#808080', 0.42, 9000, 1.8));
    return { map: makeTex(col, 6, 3, true), bumpMap: makeTex(bmp, 6, 3, false) };
  })();

  const texWood = (() => {
    const col = makeCanvas(512, 256, (c, w, h) => {
      c.fillStyle = '#5c4632'; c.fillRect(0, 0, w, h);
      const planks = 8, ph = h / planks;
      for (let i = 0; i < planks; i++) {
        const y = i * ph;
        const shade = Math.floor((rand() - 0.5) * 24);
        c.fillStyle = `rgb(${94 + shade},${72 + shade * 0.8},${52 + shade * 0.6})`;
        c.fillRect(0, y + 1, w, ph - 2);
        for (let g = 0; g < 36; g++) {
          c.fillStyle = rand() > 0.5 ? 'rgba(38,26,16,0.22)' : 'rgba(130,104,76,0.14)';
          c.fillRect(0, y + rand() * ph, w, 1 + rand() * 1.5);
        }
        c.fillStyle = 'rgba(18,12,8,0.65)';
        c.fillRect(0, y, w, 2);
      }
    });
    const bmp = makeCanvas(256, 128, (c, w, h) => {
      c.fillStyle = '#888'; c.fillRect(0, 0, w, h);
      const ph = h / 8;
      for (let i = 0; i < 8; i++) { c.fillStyle = '#222'; c.fillRect(0, i * ph, w, 2); }
    });
    return { map: makeTex(col, 1, 1, true), bumpMap: makeTex(bmp, 1, 1, false) };
  })();

  const texMetalPanel = (() => {
    const col = makeCanvas(256, 256, (c, w, h) => {
      noiseField(c, w, h, '#3a424a', 0.08, 2500, 2);
      c.strokeStyle = 'rgba(15,18,22,0.55)'; c.lineWidth = 3;
      for (let x = 0; x < w; x += 64) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      c.strokeStyle = 'rgba(255,255,255,0.06)'; c.lineWidth = 1;
      for (let x = 2; x < w; x += 64) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      c.beginPath(); c.moveTo(0, 128); c.lineTo(w, 128); c.stroke();
    });
    return { map: makeTex(col, 2, 1, true) };
  })();

  const texSolar = makeTex(makeCanvas(256, 256, (c, w, h) => {
    c.fillStyle = '#0d1a2e'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(150,185,220,0.45)'; c.lineWidth = 2;
    for (let x = 0; x <= w; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (let y = 0; y <= h; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.strokeStyle = 'rgba(180,210,240,0.16)'; c.lineWidth = 1;
    for (let x = 8; x < w; x += 16) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
  }), 1, 1, true);

  // Material library (calibrated PBR values)
  const mat = {
    concrete: new T.MeshStandardMaterial({ map: texConcrete.map, bumpMap: texConcrete.bumpMap, bumpScale: 0.04, roughness: 0.88, metalness: 0.04 }),
    concreteDark: new T.MeshStandardMaterial({ map: texConcrete.map, bumpMap: texConcrete.bumpMap, bumpScale: 0.045, color: 0x62676b, roughness: 0.9, metalness: 0.06 }),
    grass: new T.MeshStandardMaterial({ map: texGrass.map, bumpMap: texGrass.bumpMap, bumpScale: 0.055, roughness: 0.96, metalness: 0 }),
    asphalt: new T.MeshStandardMaterial({ map: texAsphalt.map, bumpMap: texAsphalt.bumpMap, bumpScale: 0.035, roughness: 0.86, metalness: 0.04 }),
    sand: new T.MeshStandardMaterial({ color: 0x8d8169, bumpMap: texGrass.bumpMap, bumpScale: 0.03, roughness: 0.94, metalness: 0 }),
    rock: new T.MeshStandardMaterial({ map: texRock.map, bumpMap: texRock.bumpMap, bumpScale: 0.09, roughness: 0.92, metalness: 0.05 }),
    wood: new T.MeshStandardMaterial({ map: texWood.map, bumpMap: texWood.bumpMap, bumpScale: 0.04, roughness: 0.84, metalness: 0.02 }),
    steel: new T.MeshStandardMaterial({ map: texMetalPanel.map, color: 0x515b66, roughness: 0.42, metalness: 0.72 }),
    steelDark: new T.MeshStandardMaterial({ color: 0x22282f, roughness: 0.45, metalness: 0.78 }),
    steelLight: new T.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.32, metalness: 0.82 }),
    copper: new T.MeshStandardMaterial({ color: 0xb8763e, roughness: 0.34, metalness: 0.85 }),
    solar: new T.MeshStandardMaterial({ map: texSolar, roughness: 0.14, metalness: 0.6 }),
    glass: new T.MeshStandardMaterial({ color: 0x1e303c, roughness: 0.08, metalness: 0.45, transparent: true, opacity: 0.72 }),
    glassGlow: new T.MeshStandardMaterial({ color: 0x243440, emissive: 0xffc885, emissiveIntensity: 0.35, roughness: 0.12, metalness: 0.2 }),
    bark: new T.MeshStandardMaterial({ color: 0x4b3b2e, bumpMap: texRock.bumpMap, bumpScale: 0.06, roughness: 0.95, metalness: 0 }),
    pineA: new T.MeshStandardMaterial({ color: 0x263b2a, roughness: 0.92, metalness: 0 }),
    pineB: new T.MeshStandardMaterial({ color: 0x2f4730, roughness: 0.9, metalness: 0 }),
    pineC: new T.MeshStandardMaterial({ color: 0x3b5235, roughness: 0.92, metalness: 0 }),
    hazard: new T.MeshStandardMaterial({ color: 0xd69632, roughness: 0.55, metalness: 0.15 }),
    whitePaint: new T.MeshStandardMaterial({ color: 0xc9c7bf, roughness: 0.58, metalness: 0.08 }),
    redBeacon: new T.MeshBasicMaterial({ color: 0xff3b2f }),
    amberGlow: new T.MeshBasicMaterial({ color: 0xffbe63 }),
    tealGlow: new T.MeshBasicMaterial({ color: 0x4cc9b0 }),
    cyanScreen: new T.MeshStandardMaterial({ color: 0x123238, emissive: 0x3ed6be, emissiveIntensity: 0.9, roughness: 0.2 }),
  };

  const unitBox = new T.BoxGeometry(1, 1, 1);
  const cylCache = new Map();
  function makeBox(p, x, y, z, w, h, d, m, shadowCast = true) {
    const o = add(p, new T.Mesh(unitBox, m), x, y, z);
    o.scale.set(w, h, d);
    o.castShadow = shadowCast;
    o.receiveShadow = true;
    return o;
  }
  function makeCyl(p, x, y, z, rTop, rBot, h, seg, m, shadowCast = true) {
    const k = `${(rTop / rBot).toFixed(2)}:${seg}`;
    if (!cylCache.has(k)) cylCache.set(k, new T.CylinderGeometry(rTop / rBot, 1, 1, seg));
    const o = add(p, new T.Mesh(cylCache.get(k), m), x, y, z);
    o.scale.set(rBot, h, rBot);
    o.castShadow = shadowCast;
    o.receiveShadow = true;
    return o;
  }
  function makeRod(p, x1, y1, z1, x2, y2, z2, r, m, seg = 6) {
    const v = new T.Vector3(x2 - x1, y2 - y1, z2 - z1);
    const len = v.length();
    const o = makeCyl(p, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, r, r, len, seg, m, false);
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize());
    return o;
  }

  // Lighting rig
  const sun = new T.DirectionalLight(0xffcf99, 2.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 24, bottom: -24, near: 4, far: 140 });
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);

  const hemi = new T.HemisphereLight(0x88a8c8, 0x3b3328, 0.75);
  scene.add(hemi);

  // Subtle rim light to keep silhouette crisp at dusk/night
  const rim = new T.DirectionalLight(0x5f88b8, 0.45);
  rim.position.set(24, 16, -28);
  scene.add(rim);

  // Practical architectural point lights (capped to 3 pools for fast per-pixel PBR shading)
  const practicalLights = [];
  function addPractical(x, y, z, color, intensity, distance = 16) {
    if (practicalLights.length >= 3) return null;
    const l = new T.PointLight(color, intensity, distance, 2);
    l.position.set(x, y, z);
    l.userData.base = intensity;
    scene.add(l);
    practicalLights.push(l);
    return l;
  }

  // Atmospheric Sky Dome shader
  const skyUniforms = {
    uSunDir: { value: new T.Vector3(-0.7, 0.22, -0.65).normalize() },
    uZenith: { value: new T.Color(0x132438) },
    uHorizon: { value: new T.Color(0xd99666) },
    uSunCol: { value: new T.Color(0xffe1b0) },
    uStars: { value: 0.0 },
    uTime: { value: 0 },
  };
  const skyDome = new T.Mesh(
    new T.SphereGeometry(280, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir, uZenith, uHorizon, uSunCol;
        uniform float uStars, uTime;
        varying vec3 vDir;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453123); }
        float noise(vec2 p){
          vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y);
        }
        float fbm(vec2 p){
          return noise(p) * 0.65 + noise(p * 2.12 + vec2(3.1, 1.7)) * 0.35;
        }
        void main(){
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.52));
          float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSunCol * pow(sunAmt, 10.0) * 0.42;
          col += uSunCol * smoothstep(0.9972, 0.9994, sunAmt) * 2.4;
          // High altitude soft clouds
          if (d.y > 0.02) {
            vec2 uv = d.xz / (d.y + 0.16) * 1.45 + vec2(uTime * 0.006, -uTime * 0.003);
            float cl = smoothstep(0.46, 0.8, fbm(uv));
            vec3 clCol = mix(uHorizon * 1.08, uSunCol * 1.02, pow(sunAmt, 3.0) * 0.65 + 0.15);
            col = mix(col, clCol, cl * smoothstep(0.02, 0.22, d.y) * 0.48);
          }
          // Stars at night
          if (uStars > 0.01 && d.y > 0.04) {
            vec2 sg = floor(d.xz / (d.y + 0.01) * 190.0);
            float s = hash(sg);
            if (s > 0.9965) {
              float tw = 0.65 + 0.35 * sin(uTime * 2.0 + s * 80.0);
              col += vec3(0.9, 0.94, 1.0) * uStars * smoothstep(0.04, 0.35, d.y) * tw * 1.1;
            }
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  scene.add(skyDome);

  // Realistic GLSL Ocean Surface with Fresnel reflection, sun glitter, and coastal foam
  const oceanUniforms = {
    uTime: { value: 0 },
    uSunDir: skyUniforms.uSunDir,
    uSunCol: skyUniforms.uSunCol,
    uDeep: { value: new T.Color(0x0b2230) },
    uShallow: { value: new T.Color(0x1b5c64) },
    uSky: { value: new T.Color(0x9a8f88) },
  };
  const ocean = new T.Mesh(
    new T.PlaneGeometry(420, 420, 48, 48),
    new T.ShaderMaterial({
      uniforms: oceanUniforms,
      transparent: false,
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorld;
        varying float vWave;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float w = sin(wp.x * 0.24 + uTime * 1.05) * 0.09
                  + cos(wp.z * 0.31 - uTime * 0.85) * 0.07
                  + sin((wp.x + wp.z) * 0.16 + uTime * 0.65) * 0.06;
          wp.y += w;
          vWave = w;
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir, uSunCol, uDeep, uShallow, uSky;
        varying vec3 vWorld;
        varying float vWave;
        float sdBox(vec2 p, vec2 b, float r){
          vec2 q = abs(p) - b + vec2(r);
          return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
        }
        float islandDist(vec2 p){
          float m = sdBox(p, vec2(12.6, 9.1), 3.4);
          float w = sdBox(p - vec2(-21.0, 0.0), vec2(5.1, 6.1), 2.8);
          float e = sdBox(p - vec2(21.0, 0.0), vec2(5.1, 6.1), 2.8);
          return min(m, min(w, e));
        }
        void main() {
          vec2 p = vWorld.xz;
          float nx = cos(p.x * 0.65 + uTime * 1.35) * 0.09 + sin(p.x * 1.9 - p.y * 1.1 + uTime * 1.8) * 0.04;
          float nz = sin(p.y * 0.72 - uTime * 1.15) * 0.09 + cos(p.y * 1.8 + p.x * 1.3 - uTime * 1.5) * 0.04;
          vec3 N = normalize(vec3(nx, 1.0, nz));
          vec3 V = normalize(cameraPosition - vWorld);
          vec3 L = normalize(uSunDir);
          vec3 H = normalize(L + V);

          float d = islandDist(p);
          float shallow = 1.0 - smoothstep(-0.2, 7.5, d);
          vec3 waterCol = mix(uDeep, uShallow, shallow);

          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.8);
          vec3 col = mix(waterCol, uSky * 0.85, clamp(fresnel * 0.88, 0.0, 0.88));

          float spec = pow(max(dot(N, H), 0.0), 190.0) * 2.2 + pow(max(dot(N, H), 0.0), 28.0) * 0.14;
          col += uSunCol * spec;

          // Subtle coastal surf foam near islands
          float foamBand = (1.0 - smoothstep(0.0, 1.55, d)) * smoothstep(-0.8, 0.15, d);
          float foamNoise = 0.55 + 0.45 * sin(d * 5.2 - uTime * 2.2 + sin(p.x * 0.8) * 2.0);
          float foam = foamBand * smoothstep(0.32, 0.82, foamNoise) * 0.52;
          col = mix(col, mix(uSky, vec3(0.92, 0.94, 0.95), 0.55), foam);

          // Atmospheric distance fog
          float dist = length(cameraPosition - vWorld);
          float f = 1.0 - exp(-pow(dist * 0.0085, 1.55));
          col = mix(col, uSky * 0.65, clamp(f, 0.0, 0.92));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  ocean.rotation.x = -pi / 2;
  ocean.position.y = -1.05;
  scene.add(ocean);

  // Environment presets (Golden Hour default, Midday Coastal, Night Ops)
  const presets = {
    dusk: {
      sunPos: [-38, 17, -34],
      sunColor: 0xffc68f, sunInt: 2.85,
      hemiSky: 0x7c97b8, hemiGround: 0x453528, hemiInt: 0.72,
      zenith: 0x16283e, horizon: 0xc9885c, sunCol: 0xffe0aa,
      deep: 0x0b1f2e, shallow: 0x1d565e, waterSky: 0xb08a75,
      fog: 0x262934, fogDens: 0.0082, exposure: 1.08, stars: 0.15,
      practical: 1.0, windowGlow: 0.55,
    },
    day: {
      sunPos: [-28, 42, 26],
      sunColor: 0xfff5e4, sunInt: 3.1,
      hemiSky: 0xaed2f2, hemiGround: 0x5c5b4c, hemiInt: 0.92,
      zenith: 0x2e6496, horizon: 0xb8d0df, sunCol: 0xfff6dc,
      deep: 0x0d3652, shallow: 0x1f7682, waterSky: 0xaec8dc,
      fog: 0x8ea7ba, fogDens: 0.0062, exposure: 1.02, stars: 0.0,
      practical: 0.18, windowGlow: 0.06,
    },
    night: {
      sunPos: [26, 30, -32],
      sunColor: 0x8ab0e0, sunInt: 0.95,
      hemiSky: 0x23354f, hemiGround: 0x101318, hemiInt: 0.48,
      zenith: 0x050911, horizon: 0x162230, sunCol: 0xaec8f0,
      deep: 0x040c16, shallow: 0x0a2530, waterSky: 0x1b2b3d,
      fog: 0x0c131c, fogDens: 0.011, exposure: 1.15, stars: 0.95,
      practical: 1.85, windowGlow: 1.4,
    },
  };

  let envRT = null;
  let currentTod = 'dusk';
  function buildEnvMap(p) {
    const ec = makeCanvas(256, 128, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      const z = new T.Color(p.zenith).getStyle();
      const ho = new T.Color(p.horizon).getStyle();
      const dp = new T.Color(p.deep).getStyle();
      g.addColorStop(0, z);
      g.addColorStop(0.48, ho);
      g.addColorStop(0.54, dp);
      g.addColorStop(1, '#0c1014');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      // Sun hotspot
      const sg = c.createRadialGradient(w * 0.28, h * 0.36, 2, w * 0.28, h * 0.36, 32);
      sg.addColorStop(0, new T.Color(p.sunCol).getStyle());
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = sg; c.fillRect(0, 0, w, h);
    });
    const t = new T.CanvasTexture(ec);
    t.mapping = T.EquirectangularReflectionMapping;
    t.colorSpace = T.SRGBColorSpace;
    const next = pmrem.fromEquirectangular(t);
    t.dispose();
    if (envRT) envRT.dispose();
    envRT = next;
    scene.environment = envRT.texture;
  }

  function applyTimeOfDay(mode) {
    const p = presets[mode] || presets.dusk;
    currentTod = mode in presets ? mode : 'dusk';
    sun.position.set(...p.sunPos);
    sun.color.setHex(p.sunColor);
    sun.intensity = p.sunInt;
    hemi.color.setHex(p.hemiSky);
    hemi.groundColor.setHex(p.hemiGround);
    hemi.intensity = p.hemiInt;
    skyUniforms.uSunDir.value.set(...p.sunPos).normalize();
    skyUniforms.uZenith.value.setHex(p.zenith);
    skyUniforms.uHorizon.value.setHex(p.horizon);
    skyUniforms.uSunCol.value.setHex(p.sunCol);
    skyUniforms.uStars.value = p.stars;
    oceanUniforms.uDeep.value.setHex(p.deep);
    oceanUniforms.uShallow.value.setHex(p.shallow);
    oceanUniforms.uSky.value.setHex(p.waterSky);
    fog.color.setHex(p.fog);
    fog.density = p.fogDens;
    renderer.toneMappingExposure = p.exposure;
    mat.glassGlow.emissiveIntensity = p.windowGlow;
    for (const l of practicalLights) l.intensity = l.userData.base * p.practical;
    buildEnvMap(p);
  }
  applyTimeOfDay('dusk');

  // === ISLAND TERRAIN, SEAWALLS, CLIFFS & BRIDGES ===
  const staticGrp = grp(scene);
  const labels = [], rotors = [], statusLeds = [];
  const flag = (key, x, y, z) => labels.push({ key, point: new T.Vector3(x, y, z) });

  function roundedSlab(parent, x, topY, z, w, d, h, r, material) {
    const s = new T.Shape();
    const a = w / 2, b = d / 2;
    s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r);
    s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b);
    s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r);
    s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
    const geo = new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 6 });
    geo.rotateX(-pi / 2);
    // World-space planar UV scaling so concrete/grass textures never stretch
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) * 0.16, pos.getZ(i) * 0.16);
    }
    const m = add(parent, new T.Mesh(geo, material), x, topY - h, z);
    m.receiveShadow = true;
    m.castShadow = true;
    return m;
  }

  // Three islands matching collision map
  for (const cx of [-21, 0, 21]) {
    const w = cx ? 10.2 : 25.2, d = cx ? 12.2 : 18.2, r = cx ? 2.8 : 3.4;
    roundedSlab(staticGrp, cx, -0.82, 0, w + 1.4, d + 1.4, 0.9, r + 0.6, mat.sand);
    roundedSlab(staticGrp, cx, -0.32, 0, w + 0.4, d + 0.4, 0.85, r + 0.2, mat.rock);
    // Weathered concrete seawall coping
    roundedSlab(staticGrp, cx, -0.02, 0, w + 0.15, d + 0.15, 0.34, r, mat.concreteDark);
    // Main coastal turf top surface
    roundedSlab(staticGrp, cx, 0.03, 0, w - 0.15, d - 0.15, 0.09, Math.max(0.8, r - 0.15), mat.grass);

    // Coastal basalt boulders around shoreline
    for (const side of [-1, 1]) {
      const n = cx ? 10 : 20;
      for (let i = 0; i < n; i++) {
        const px = cx + (rand() - 0.5) * (w + 0.4);
        const pz = side * (d / 2 + 0.2 + rand() * 1.15);
        const sr = 0.28 + rand() * 0.62;
        const rk = new T.Mesh(new T.DodecahedronGeometry(sr, 1), mat.rock);
        rk.position.set(px, -0.78 + rand() * 0.2, pz);
        rk.scale.set(1 + rand() * 0.5, 0.55 + rand() * 0.45, 0.85 + rand() * 0.5);
        rk.rotation.set(rand(), rand() * pi, rand());
        rk.castShadow = true; rk.receiveShadow = true;
        staticGrp.add(rk);
      }
    }
  }

  // Paved asphalt/concrete walkways with subtle curb edges
  roundedSlab(staticGrp, 0, 0.048, 1, 25.0, 2.38, 0.03, 0.3, mat.asphalt);
  roundedSlab(staticGrp, 0, 0.048, 1.3, 2.9, 11.4, 0.03, 0.4, mat.asphalt);
  for (const s of [-1, 1]) {
    roundedSlab(staticGrp, s * 7.56, 0.048, 1.6, 2.2, 9.3, 0.03, 0.35, mat.asphalt);
    roundedSlab(staticGrp, s * 19.4, 0.048, 1, 6.8, 2.28, 0.03, 0.3, mat.asphalt);
    // Painted amber walkway centerlines
    makeBox(staticGrp, s * 6.5, 0.088, 1, 8.2, 0.01, 0.06, mat.hazard, false);
  }

  // Concrete & steel-cable spawn plaza pad at (0, 1)
  makeCyl(staticGrp, 0, 0.06, 1, 2.25, 2.35, 0.08, 48, mat.concrete, false);
  makeCyl(staticGrp, 0, 0.095, 1, 1.82, 1.82, 0.025, 48, mat.steelDark, false);
  makeCyl(staticGrp, 0, 0.105, 1, 1.65, 1.65, 0.018, 48, mat.concreteDark, false);
  for (let i = 0; i < 8; i++) {
    const a = (i * pi) / 4;
    makeBox(staticGrp, Math.sin(a) * 1.96, 0.1, 1 + Math.cos(a) * 1.96, 0.32, 0.018, 0.07, mat.hazard, false).rotation.y = a;
  }

  // Illuminated copper/fiber conduit tracks connecting stations
  for (const [key, pts] of [
    ['lab', [[-1.8, 0.19], [-3.5, 0.19], [-4.3, -0.61], [-6.1, -0.61]]],
    ['swarm', [[1.8, 0.19], [3.5, 0.19], [4.3, -0.61], [6.1, -0.61]]],
    ['sound', [[-1.67, 2.04], [-2.42, 2.79], [-2.42, 4.66], [-3.31, 5.55], [-6.1, 5.55]]],
    ['mail', [[1.67, 2.04], [2.42, 2.79], [2.42, 4.66], [3.31, 5.55], [6.1, 5.55]]],
  ]) {
    const ledMat = new T.MeshBasicMaterial({ color: 0xd89c40 });
    statusLeds.push([key, ledMat]);
    for (let i = 1; i < pts.length; i++) {
      const [x1, z1] = pts[i - 1], [x2, z2] = pts[i];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const ang = Math.atan2(z1 - z2, x2 - x1);
      makeBox(staticGrp, (x1 + x2) / 2, 0.072, (z1 + z2) / 2, len + 0.06, 0.028, 0.18, mat.steelDark, false).rotation.y = ang;
      makeBox(staticGrp, (x1 + x2) / 2, 0.088, (z1 + z2) / 2, len + 0.02, 0.014, 0.055, ledMat, false).rotation.y = ang;
    }
    const [ex, ez] = pts.at(-1);
    makeCyl(staticGrp, ex, 0.09, ez, 0.24, 0.28, 0.09, 16, mat.steelDark, false);
    makeCyl(staticGrp, ex, 0.135, ez, 0.16, 0.16, 0.024, 16, ledMat, false);
  }

  // Timber-deck & steel-truss suspension bridges
  for (const s of [-1, 1]) {
    // Deck planks
    for (let j = 0; j < 13; j++) {
      const x = s * (12.0 + j * 0.37);
      makeBox(staticGrp, x, 0.01, 1, 0.33, 0.12, 2.75, mat.wood, true);
    }
    // Under-deck steel I-beams
    for (const z of [-0.15, 2.15]) {
      makeBox(staticGrp, s * 14.25, -0.09, z, 4.9, 0.16, 0.16, mat.steelDark, true);
    }
    // Stanchions, cables & bridge bollards
    for (const z of [-0.36, 2.36]) {
      makeRod(staticGrp, s * 12.1, 0.85, z, s * 16.4, 0.85, z, 0.036, mat.steelLight);
      makeRod(staticGrp, s * 12.1, 0.45, z, s * 16.4, 0.45, z, 0.024, mat.steel);
      for (let j = 0; j < 5; j++) {
        const x = s * (12.1 + j * 1.075);
        makeCyl(staticGrp, x, 0.22, z, 0.075, 0.085, 1.45, 10, mat.steelDark, true);
        if (j === 0 || j === 4) {
          makeBox(staticGrp, x, 0.98, z, 0.14, 0.08, 0.14, mat.amberGlow, false);
        }
      }
    }
  }

  // Warm pathway bollard lights along main island
  for (const [bx, bz] of [[-4.2, -0.4], [4.2, -0.4], [-4.2, 2.4], [4.2, 2.4], [-9.4, 2.4], [9.4, 2.4], [-1.75, 5.2], [1.75, 5.2]]) {
    makeCyl(staticGrp, bx, 0.38, bz, 0.065, 0.075, 0.72, 10, mat.steelDark, true);
    makeCyl(staticGrp, bx, 0.72, bz, 0.056, 0.056, 0.09, 10, mat.amberGlow, false);
    makeCyl(staticGrp, bx, 0.79, bz, 0.08, 0.08, 0.04, 10, mat.steelDark, false);
  }

  // Realistic coastal pine / cypress trees (layered foliage cones & natural trunks)
  function pineTree(x, z, h) {
    const g = grp(staticGrp, x, 0, z, rand() * tau);
    g.scale.setScalar(h);
    makeCyl(g, 0, 0.8, 0, 0.08, 0.15, 1.6, 8, mat.bark, true);
    const tierMat = pick([mat.pineA, mat.pineB, mat.pineC]);
    for (let i = 0; i < 4; i++) {
      const r = 0.88 - i * 0.18;
      const cone = add(g, new T.Mesh(new T.ConeGeometry(r, 1.15 - i * 0.1, 7), tierMat), (rand() - 0.5) * 0.08, 1.35 + i * 0.62, (rand() - 0.5) * 0.08);
      cone.rotation.y = rand() * pi;
      cone.castShadow = true;
      cone.receiveShadow = true;
    }
  }
  function bush(x, z, r) {
    const b = new T.Mesh(new T.DodecahedronGeometry(r, 1), pick([mat.pineA, mat.pineB, mat.pineC]));
    b.position.set(x, r * 0.45, z);
    b.scale.set(1.2, 0.68, 1.1);
    b.rotation.set(rand(), rand() * pi, rand());
    b.castShadow = true; b.receiveShadow = true;
    staticGrp.add(b);
  }
  for (let j = 0; j < 20; j++) pineTree(-10.5 + j * 1.1, -7.7 + rand() * 0.75, 0.85 + rand() * 0.7);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 5; j++) pineTree(s * (11.35 - rand() * 0.5), -6.2 + j * 1.12, 0.75 + rand() * 0.62);
    for (let j = 0; j < 3; j++) pineTree(s * (11.1 - rand() * 0.5), 3.7 + j * 1.35, 0.78 + rand() * 0.55);
    for (let j = 0; j < 7; j++) pineTree(s * (17.2 + rand() * 7.2), -4.8 + rand() * 0.8, 0.85 + rand() * 0.75);
    for (const [x, z, h] of [[4.5, -5.8, 1.2], [5.1, -4.6, 0.78], [4.2, 7.4, 1.1], [10.1, 7.1, 1.05], [17.5, 3.8, 0.9], [24.6, 2.3, 1.25]]) pineTree(s * x, z, h);
    for (let j = 0; j < 18; j++) bush(s * (1.2 + rand() * 9), -6.3 + rand() * 0.9, 0.34 + rand() * 0.35);
    for (let j = 0; j < 10; j++) bush(s * (3.4 + rand() * 6), 8.0 - rand() * 0.6, 0.32 + rand() * 0.35);
    for (let j = 0; j < 8; j++) bush(s * (10.6 + rand() * 0.8), rand() * 5.2 - 5.4, 0.28 + rand() * 0.36);
  }

  // Coastal tall grass tufts (InstancedMesh for high perf)
  const tuftGeo = new T.ConeGeometry(0.05, 0.26, 3);
  const tuftCount = 340;
  const tufts = new T.InstancedMesh(tuftGeo, mat.pineC, tuftCount);
  const dummy = new T.Object3D();
  let placed = 0;
  for (let i = 0; i < 650 && placed < tuftCount; i++) {
    const x = (rand() - 0.5) * 24, z = (rand() - 0.5) * 15.6;
    if (Math.abs(x) < 1.65 || Math.abs(z - 1) < 1.4 || Math.abs(Math.abs(x) - 7.5) < 1.35 || Math.hypot(x, z - 1) < 2.6) continue;
    dummy.position.set(x, 0.14, z);
    dummy.rotation.set((rand() - 0.5) * 0.25, rand() * tau, (rand() - 0.5) * 0.25);
    dummy.scale.setScalar(0.75 + rand() * 0.85);
    dummy.updateMatrix();
    tufts.setMatrixAt(placed++, dummy.matrix);
  }
  tufts.count = placed;
  tufts.receiveShadow = true;
  staticGrp.add(tufts);

  // Steel guard railings near cliffs
  function guardrail(x, z, ang, len) {
    const f = grp(staticGrp, x, 0, z, ang);
    const posts = Math.max(2, Math.floor(len / 1.2) + 1);
    makeRod(f, -len / 2, 0.72, 0, len / 2, 0.72, 0, 0.032, mat.steelLight);
    makeRod(f, -len / 2, 0.38, 0, len / 2, 0.38, 0, 0.022, mat.steel);
    for (let i = 0; i < posts; i++) makeCyl(f, -len / 2 + (len * i) / (posts - 1), 0.38, 0, 0.04, 0.045, 0.76, 8, mat.steelDark, true);
  }
  guardrail(-4.09, -2.12, -0.14, 2.2);
  guardrail(4.09, -2.12, 0.14, 2.2);
  guardrail(0, 8.21, 0, 4.4);
  for (const s of [-1, 1]) {
    guardrail(s * 10.46, 5.15, s * 0.14 + pi / 2, 3.2);
    guardrail(s * 20, 3.98, 0, 4.2);
  }

  // === ARCHITECTURAL STATIONS (7 Portfolio Stops) ===
  function stationPad(x, z, ang, w = 4.4, d = 3.6) {
    const g = grp(staticGrp, x, 0.04, z, ang);
    roundedSlab(g, 0, 0.24, 0, w + 0.7, d + 0.75, 0.24, 0.25, mat.concreteDark);
    roundedSlab(g, 0, 0.32, 0, w + 0.35, d + 0.4, 0.1, 0.15, mat.concrete);
    // Concrete entry steps
    makeBox(g, 0, 0.1, d / 2 + 0.56, 2.0, 0.18, 0.42, mat.concreteDark);
    makeBox(g, 0, 0.22, d / 2 + 0.26, 2.0, 0.16, 0.42, mat.concrete);
    return g;
  }
  function addBeacon(g, x, y, z, key) {
    makeCyl(g, x, y, z, 0.14, 0.16, 0.14, 12, mat.steelDark);
    const bulbMat = new T.MeshBasicMaterial({ color: 0xe09f3e });
    statusLeds.push([key, bulbMat]);
    const b = add(g, new T.Mesh(new T.SphereGeometry(0.11, 12, 10), bulbMat), x, y + 0.16, z);
    return b;
  }

  // 1) ABOUT AAKASH — Brutalist Concrete & Anodized Steel Facility Monolith (center-north)
  const mono = grp(staticGrp, 0, 0.04, -4.35);
  roundedSlab(mono, 0, 0.22, 0, 7.9, 2.0, 0.22, 0.18, mat.concreteDark);
  makeBox(mono, 0, 1.9, -0.15, 7.4, 3.25, 0.55, mat.concrete);
  // Steel frame surround
  makeBox(mono, 0, 3.55, -0.15, 7.62, 0.16, 0.68, mat.steelDark);
  makeBox(mono, -3.76, 1.9, -0.15, 0.18, 3.3, 0.68, mat.steelDark);
  makeBox(mono, 3.76, 1.9, -0.15, 0.18, 3.3, 0.68, mat.steelDark);
  // Brushed-metal recessed plaque
  const signTex = makeTex(makeCanvas(1536, 480, (c, w, h) => {
    c.fillStyle = '#121820'; c.fillRect(0, 0, w, h);
    // Subtle hairline grid texture
    c.strokeStyle = 'rgba(255,255,255,0.035)'; c.lineWidth = 2;
    c.strokeRect(24, 24, w - 48, h - 48);
    c.fillStyle = '#e0a143'; c.fillRect(70, 92, 68, 8);
    c.font = '700 28px monospace'; c.fillStyle = '#8fa0ae';
    c.fillText('FACILITY 01  //  CHENNAI RESEARCH BAY  //  13.08°N 80.27°E', 162, 106);
    c.font = '800 132px Manrope, sans-serif'; c.fillStyle = '#f2efe8';
    c.fillText('AAKASH PUGAZH', 70, 268);
    c.font = '500 50px Manrope, sans-serif'; c.fillStyle = '#9aa8b4';
    c.fillText('Embedded Systems Developer  ·  ESP32  ·  C Firmware', 74, 356);
    // Status indicators bottom right
    c.fillStyle = '#4cc9b0'; c.fillRect(w - 280, h - 88, 16, 16);
    c.font = '600 26px monospace'; c.fillStyle = '#4cc9b0';
    c.fillText('SYSTEMS READY', w - 246, h - 71);
  }), 1, 1, true);
  const plaque = add(mono, new T.Mesh(new T.PlaneGeometry(6.9, 2.15), new T.MeshStandardMaterial({ map: signTex, roughness: 0.35, metalness: 0.25 })), 0, 1.98, 0.14);
  plaque.receiveShadow = true;
  // Architectural ground uplights
  for (const lx of [-2.4, 0, 2.4]) {
    makeBox(mono, lx, 0.26, 0.65, 0.42, 0.08, 0.24, mat.steelDark);
    makeBox(mono, lx, 0.31, 0.65, 0.3, 0.02, 0.12, mat.amberGlow, false);
  }
  // 3 station online status bars on plinth
  for (let i = 0; i < 3; i++) {
    const bm = new T.MeshBasicMaterial({ color: 0xe0a143 });
    statusLeds.push([['lab', 'swarm', 'sound'][i], bm]);
    makeBox(mono, (i - 1) * 0.56, 0.58, 0.18, 0.42, 0.06, 0.08, bm, false);
  }
  addPractical(0, 2.2, 2.4, 0xffd29a, 3.8, 11);
  flag('about', 0, 2.2, -4.33);

  // 2) HARDWARE LAB (West-North) — Concrete & steel electronics bay with AC unit, glass window, RF mast
  const lab = stationPad(-7.84, -3.08, 0.25, 4.3, 3.6);
  makeBox(lab, 0, 1.62, 0, 4.05, 2.55, 3.3, mat.concrete);
  // Roof parapet & canted overhang
  makeBox(lab, 0, 2.98, 0.12, 4.48, 0.26, 3.76, mat.steelDark);
  makeBox(lab, 0, 2.82, 1.65, 4.4, 0.08, 0.72, mat.hazard, false);
  // Steel roller shutter & recessed glazed bench bay
  makeBox(lab, -0.82, 1.32, 1.66, 1.65, 1.98, 0.1, mat.steel);
  for (let y = 0; y < 8; y++) makeBox(lab, -0.82, 0.5 + y * 0.22, 1.72, 1.56, 0.04, 0.04, mat.steelDark, false);
  makeBox(lab, 0.96, 1.5, 1.67, 1.52, 1.28, 0.08, mat.glassGlow, false);
  makeBox(lab, 0.96, 1.5, 1.72, 1.58, 0.06, 0.06, mat.steelDark, false);
  makeBox(lab, 0.96, 1.5, 1.72, 0.06, 1.32, 0.06, mat.steelDark, false);
  // Rooftop PCB / Antenna instrumentation
  makeBox(lab, -0.8, 3.24, -0.4, 1.55, 0.24, 1.15, mat.steelDark);
  makeCyl(lab, -1.6, 4.15, -1.2, 0.04, 0.06, 2.3, 10, mat.steelLight);
  makeCyl(lab, -1.6, 5.25, -1.2, 0.02, 0.03, 0.65, 8, mat.copper);
  // Exterior HVAC condenser on east wall
  makeBox(lab, 2.18, 1.12, -0.2, 0.42, 0.95, 1.22, mat.steelLight);
  makeCyl(lab, 2.41, 1.12, -0.2, 0.34, 0.34, 0.05, 16, mat.steelDark).rotation.z = pi / 2;
  // Exterior workbench console
  const osc = makeBox(lab, 0.96, 1.18, 1.56, 0.6, 0.36, 0.06, mat.cyanScreen, false);
  void osc;
  addBeacon(lab, 1.75, 3.15, 1.35, 'lab');
  addPractical(-7.3, 2.4, -0.8, 0xffd095, 3.5, 11);
  flag('lab', -7.84, 4.75, -3.08);

  // 3) SWARM HQ (East-North) — Brutalist server compute container pod
  const sw = stationPad(7.85, -3.09, -0.29, 4.4, 3.55);
  makeBox(sw, 0, 1.58, 0, 4.2, 2.48, 3.2, mat.steel);
  makeBox(sw, 0, 2.9, 0, 4.46, 0.24, 3.45, mat.steelDark);
  // Vertical louver cooling ribs along front
  for (let i = -5; i <= 5; i++) makeBox(sw, i * 0.34, 1.58, 1.62, 0.08, 2.1, 0.14, mat.steelDark, true);
  // Glazed server rack window revealing blinking blades
  makeBox(sw, -0.85, 1.58, 1.66, 1.8, 1.72, 0.08, mat.glass, false);
  for (let r = 0; r < 5; r++) {
    makeBox(sw, -0.85, 1.0 + r * 0.28, 1.55, 1.52, 0.18, 0.22, mat.steelDark, false);
    makeBox(sw, -1.35 + (r % 2) * 0.45, 1.0 + r * 0.28, 1.68, 0.28, 0.04, 0.03, r % 2 ? mat.tealGlow : mat.amberGlow, false);
  }
  // Rooftop satellite dish & ventilation stack
  makeBox(sw, 1.15, 3.26, -0.5, 1.15, 0.48, 1.25, mat.steelLight);
  makeCyl(sw, -1.2, 3.35, -0.4, 0.07, 0.09, 0.72, 10, mat.steelDark);
  const dish = add(sw, new T.Mesh(new T.SphereGeometry(0.55, 16, 10, 0, tau, 0, pi * 0.4), mat.whitePaint), -1.2, 3.92, -0.4);
  dish.rotation.x = pi * 0.72; dish.castShadow = true;
  addBeacon(sw, 1.72, 3.08, 1.25, 'swarm');
  addPractical(7.6, 2.4, -0.8, 0x5be0c8, 3.2, 11);
  flag('swarm', 7.85, 4.75, -3.09);

  // 4) SOUND STUDIO (West-South) — Timber-slatted acoustic studio cabin
  const sd = stationPad(-7.68, 5.64, 0.41, 4.2, 2.9);
  makeBox(sd, 0, 1.48, 0, 4.0, 2.26, 2.65, mat.wood);
  makeBox(sd, 0, 2.7, 0.08, 4.45, 0.22, 3.18, mat.steelDark);
  // Acoustic control room observation window
  makeBox(sd, 0, 1.62, 1.35, 2.85, 1.12, 0.08, mat.glassGlow, false);
  // Exterior studio monitor speakers embedded in baffle
  for (const s of [-1, 1]) {
    makeBox(sd, s * 1.1, 1.62, 1.24, 0.56, 0.72, 0.16, mat.steelDark, false);
    makeCyl(sd, s * 1.1, 1.5, 1.33, 0.18, 0.18, 0.06, 16, mat.concreteDark, false).rotation.x = pi / 2;
  }
  // Vertical acoustic wood slats
  for (let i = -8; i <= 8; i++) makeBox(sd, i * 0.23, 0.72, 1.36, 0.08, 0.74, 0.06, mat.bark, false);
  addBeacon(sd, 1.72, 2.86, 1.05, 'sound');
  addPractical(-7.3, 2.3, 7.6, 0xffbe75, 3.4, 11);
  flag('sound', -7.68, 4.2, 5.64);

  // 5) CONTACT / COMMS KIOSK (East-South)
  const ml = stationPad(7.66, 5.69, -0.38, 3.6, 2.6);
  makeBox(ml, 0, 1.42, -0.35, 3.25, 2.18, 1.65, mat.concreteDark);
  makeBox(ml, 0, 2.58, 0.06, 3.7, 0.18, 2.8, mat.steelDark);
  makeBox(ml, 0, 1.45, 0.5, 2.6, 1.25, 0.08, mat.glassGlow, false);
  // Terminal drop-box & antenna
  makeBox(ml, -0.82, 1.05, 0.78, 0.62, 1.22, 0.48, mat.steel);
  makeBox(ml, -0.82, 1.42, 1.04, 0.44, 0.28, 0.04, mat.cyanScreen, false);
  makeCyl(ml, 1.15, 3.25, -0.45, 0.04, 0.06, 1.35, 10, mat.steelLight);
  makeBox(ml, 1.15, 3.92, -0.45, 0.1, 0.1, 0.1, mat.amberGlow, false);
  addPractical(7.3, 2.3, 7.6, 0xffca8a, 3.0, 10);
  flag('mail', 7.66, 4.35, 5.69);

  // 6 & 7) OUTPOST ISLANDS — Field Station (West) & Browser Mill / Wind Turbine (East)
  for (const s of [-1, 1]) {
    const ox = s * 21;
    const g = stationPad(ox, -1.42, -s * 0.25, 3.6, 2.75);
    makeBox(g, 0, 1.34, 0, 3.35, 1.98, 2.4, mat.concrete);
    makeBox(g, 0, 2.4, 0, 3.68, 0.22, 2.72, mat.steelDark);
    makeBox(g, 0, 1.38, 1.22, 2.1, 0.88, 0.08, mat.glassGlow, false);
    if (s < 0) {
      // Field Station: tall steel lattice radio telemetry mast + aviation beacon
      for (const [cx, cz] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) {
        makeRod(g, cx, 2.48, cz, cx * 0.35, 7.1, cz * 0.35, 0.045, mat.steelLight);
      }
      for (let i = 1; i < 4; i++) {
        const y = 2.5 + i * 1.1, k = 1 - i * 0.18;
        makeRod(g, -0.45 * k, y, -0.45 * k, 0.45 * k, y, -0.45 * k, 0.025, mat.steel);
        makeRod(g, -0.45 * k, y, 0.45 * k, 0.45 * k, y, 0.45 * k, 0.025, mat.steel);
        makeRod(g, -0.45 * k, y, -0.45 * k, -0.45 * k, y, 0.45 * k, 0.025, mat.steel);
        makeRod(g, 0.45 * k, y, -0.45 * k, 0.45 * k, y, 0.45 * k, 0.025, mat.steel);
      }
      // Aviation warning light at mast apex
      add(g, new T.Mesh(new T.SphereGeometry(0.14, 10, 10), mat.redBeacon), 0, 7.22, 0);
      addPractical(ox, 7.3, -1.4, 0xff4433, 2.8, 12);
      flag('work', ox, 7.9, -1.42);
    } else {
      // Browser Mill: realistic tapered tubular coastal wind turbine
      makeCyl(g, 0, 4.4, -0.25, 0.16, 0.34, 4.2, 20, mat.whitePaint);
      makeBox(g, 0, 6.62, -0.1, 0.56, 0.48, 1.15, mat.whitePaint);
      const blades = grp(g, 0, 6.62, 0.55);
      rotors.push(blades);
      add(blades, new T.Mesh(new T.SphereGeometry(0.24, 14, 12), mat.steelLight), 0, 0, 0.06);
      for (let i = 0; i < 3; i++) {
        const b = grp(blades);
        b.rotation.z = (i * tau) / 3;
        makeBox(b, 0, 1.65, 0, 0.22, 3.1, 0.06, mat.whitePaint, true);
        makeBox(b, 0, 3.05, 0, 0.2, 0.32, 0.065, mat.hazard, false);
      }
      addPractical(ox, 2.6, 0.8, 0xa8d2ff, 2.2, 10);
      flag('tools', ox, 8.2, -1.42);
    }
    // Tilted monocrystalline solar array
    for (let k = 0; k < 2; k++) {
      const sp = grp(staticGrp, ox + s * (2.6 + k * 1.18), 0.72, 1.95);
      sp.rotation.x = 0.44;
      makeCyl(sp, 0, -0.45, 0, 0.06, 0.08, 0.85, 8, mat.steelDark);
      makeBox(sp, 0, 0, 0, 1.05, 0.07, 2.15, mat.steelLight);
      makeBox(sp, 0, 0.045, 0, 0.96, 0.02, 2.04, mat.solar, false);
    }
  }

  // Merge static non-animated geometry by material to slash draw calls (~450 -> ~18)
  (() => {
    const skipMats = new Set(statusLeds.map(([, m]) => m));
    const rotorSet = new Set(rotors);
    staticGrp.updateWorldMatrix(true, true);
    const inv = staticGrp.matrixWorld.clone().invert();
    const buckets = new Map();
    const toRemove = [];
    const walk = obj => {
      if (rotorSet.has(obj)) return;
      if (obj.isMesh && !obj.isInstancedMesh && obj.geometry && obj.material && !Array.isArray(obj.material) && !skipMats.has(obj.material) && obj.material !== signTex) {
        const g = obj.geometry;
        if (g.attributes.position && g.attributes.normal && g.attributes.uv) {
          const key = obj.material.uuid + ':' + (obj.castShadow ? 1 : 0);
          if (!buckets.has(key)) buckets.set(key, { mat: obj.material, cast: obj.castShadow, items: [] });
          buckets.get(key).items.push(obj);
          toRemove.push(obj);
        }
      }
      for (const ch of [...obj.children]) walk(ch);
    };
    walk(staticGrp);
    const v = new T.Vector3(), m4 = new T.Matrix4(), n3 = new T.Matrix3();
    for (const { mat: bMat, cast, items } of buckets.values()) {
      if (items.length < 2) continue;
      let totalV = 0;
      for (const it of items) totalV += it.geometry.attributes.position.count;
      const pos = new Float32Array(totalV * 3), nrm = new Float32Array(totalV * 3), uv = new Float32Array(totalV * 2);
      const idx = [];
      let off = 0;
      for (const it of items) {
        const a = it.geometry.attributes, ix = it.geometry.index;
        m4.multiplyMatrices(inv, it.matrixWorld);
        n3.getNormalMatrix(m4);
        const cnt = a.position.count;
        for (let i = 0; i < cnt; i++) {
          const p = off + i;
          v.fromBufferAttribute(a.position, i).applyMatrix4(m4).toArray(pos, p * 3);
          v.fromBufferAttribute(a.normal, i).applyNormalMatrix(n3).normalize().toArray(nrm, p * 3);
          uv[p * 2] = a.uv.getX(i); uv[p * 2 + 1] = a.uv.getY(i);
        }
        if (ix) for (let i = 0; i < ix.count; i++) idx.push(off + ix.getX(i));
        else for (let i = 0; i < cnt; i++) idx.push(off + i);
        off += cnt;
        it.removeFromParent();
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.BufferAttribute(nrm, 3));
      geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      geo.setIndex(idx);
      const merged = new T.Mesh(geo, bMat);
      merged.castShadow = cast;
      merged.receiveShadow = true;
      staticGrp.add(merged);
    }
    renderer.shadowMap.needsUpdate = true;
  })();

  // Offshore moored research skiff / workboat & navigation buoy
  const boat = grp(scene, -6.5, -0.88, 13.8, 0.32);
  makeBox(boat, 0, 0.22, 0, 4.6, 0.52, 1.65, mat.steelDark);
  makeBox(boat, 0, 0.5, 0, 4.3, 0.14, 1.52, mat.concreteDark);
  makeBox(boat, -0.7, 1.05, 0, 1.7, 1.05, 1.25, mat.whitePaint);
  makeBox(boat, -0.7, 1.12, 0.64, 1.2, 0.42, 0.06, mat.glassGlow, false);
  makeCyl(boat, -0.7, 1.95, 0, 0.04, 0.05, 0.85, 8, mat.steelLight);
  makeBox(boat, -0.7, 2.38, 0, 0.1, 0.1, 0.1, mat.amberGlow, false);
  makeBox(boat, 1.15, 0.82, 0, 1.05, 0.58, 0.92, mat.hazard);

  const buoy = grp(scene, 11.4, -0.92, 12.2);
  makeCyl(buoy, 0, 0.18, 0, 0.46, 0.62, 0.48, 14, mat.hazard);
  makeCyl(buoy, 0, 0.72, 0, 0.12, 0.34, 0.75, 12, mat.whitePaint);
  const buoyLight = add(buoy, new T.Mesh(new T.SphereGeometry(0.11, 10, 10), mat.redBeacon), 0, 1.18, 0);

  // Atmospheric circling seabirds over the bay
  const birds = [];
  for (let i = 0; i < 6; i++) {
    const bg = grp(scene);
    const wingMat = new T.MeshStandardMaterial({ color: 0xd8dad8, roughness: 0.8 });
    const lw = makeBox(bg, -0.22, 0, 0, 0.44, 0.03, 0.14, wingMat, false);
    const rw = makeBox(bg, 0.22, 0, 0, 0.44, 0.03, 0.14, wingMat, false);
    birds.push({ g: bg, lw, rw, r: 11 + rand() * 14, h: 9.5 + rand() * 6, spd: 0.16 + rand() * 0.14, off: rand() * tau });
  }

  // Atmospheric drifting sun motes / sea spray particles
  const moteCount = 180;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (rand() - 0.5) * 56;
    motePos[i * 3 + 1] = 0.4 + rand() * 8.5;
    motePos[i * 3 + 2] = (rand() - 0.5) * 28;
  }
  const moteGeo = new T.BufferGeometry();
  moteGeo.setAttribute('position', new T.BufferAttribute(motePos, 3));
  const motes = new T.Points(moteGeo, new T.PointsMaterial({ color: 0xffe6c4, size: 0.09, transparent: true, opacity: 0.42, depthWrite: false }));
  scene.add(motes);

  // === REALISTIC ARTICULATED HUMAN CHARACTER (Third-Person Explorer) ===
  function buildHuman() {
    const skinMat = new T.MeshStandardMaterial({ color: 0xc28e68, roughness: 0.62, metalness: 0.02 });
    const hairMat = new T.MeshStandardMaterial({ color: 0x1a1715, roughness: 0.82, metalness: 0.04 });
    const jacketMat = new T.MeshStandardMaterial({ color: 0x2c3836, roughness: 0.78, metalness: 0.06 }); // Slate-olive field jacket
    const trimMat = new T.MeshStandardMaterial({ color: 0x181e22, roughness: 0.65, metalness: 0.12 });
    const pantsMat = new T.MeshStandardMaterial({ color: 0x1f242b, roughness: 0.86, metalness: 0.02 });
    const bootMat = new T.MeshStandardMaterial({ color: 0x2a211b, roughness: 0.72, metalness: 0.06 });
    const soleMat = new T.MeshStandardMaterial({ color: 0x141517, roughness: 0.92, metalness: 0.0 });
    const packMat = new T.MeshStandardMaterial({ color: 0x252b32, roughness: 0.84, metalness: 0.12 });
    const accentMat = new T.MeshStandardMaterial({ color: 0xe09f3e, roughness: 0.45, metalness: 0.2 });
    const packLedMat = new T.MeshBasicMaterial({ color: 0x4cc9b0 });
    const glassesMat = new T.MeshStandardMaterial({ color: 0x10161e, roughness: 0.08, metalness: 0.8 });

    const root = grp(scene);
    const hips = grp(root, 0, 0.96, 0);

    // Pelvis / belt
    const pelvis = add(hips, new T.Mesh(new T.BoxGeometry(0.32, 0.16, 0.21), pantsMat), 0, 0.0, 0);
    pelvis.castShadow = true;
    makeBox(hips, 0, 0.075, 0, 0.335, 0.048, 0.225, trimMat, true);
    makeBox(hips, 0, 0.075, 0.115, 0.06, 0.046, 0.02, mat.steelLight, false); // Belt buckle

    // Spine & Torso
    const spine = grp(hips, 0, 0.08, 0);
    const torso = add(spine, new T.Mesh(new T.CapsuleGeometry(0.165, 0.34, 6, 12), jacketMat), 0, 0.28, 0);
    torso.scale.set(1.14, 1.0, 0.76);
    torso.castShadow = true; torso.receiveShadow = true;
    // Jacket collar, zipper, chest utility pocket
    makeCyl(spine, 0, 0.56, 0, 0.1, 0.13, 0.1, 12, jacketMat, true);
    makeBox(spine, 0, 0.31, 0.128, 0.022, 0.46, 0.02, trimMat, false);
    makeBox(spine, 0.095, 0.39, 0.122, 0.08, 0.09, 0.02, trimMat, false);
    makeBox(spine, -0.09, 0.44, 0.128, 0.045, 0.018, 0.018, accentMat, false); // Tactical amber tab

    // Hardware Field Backpack
    const pack = grp(spine, 0, 0.3, -0.17);
    makeBox(pack, 0, 0, 0, 0.31, 0.44, 0.15, packMat, true);
    makeBox(pack, 0, 0.19, -0.01, 0.28, 0.08, 0.14, trimMat, true);
    makeBox(pack, 0, -0.08, -0.078, 0.22, 0.14, 0.03, trimMat, false);
    // Horizontal status LED bar on backpack (visible in third-person!)
    makeBox(pack, 0, 0.11, -0.082, 0.16, 0.022, 0.016, packLedMat, false);
    // Shoulder straps
    for (const s of [-1, 1]) {
      makeBox(spine, s * 0.115, 0.36, 0.09, 0.042, 0.28, 0.03, packMat, false);
      makeBox(spine, s * 0.115, 0.52, -0.02, 0.044, 0.035, 0.22, packMat, false);
    }

    // Neck & Sculpted Head
    const neck = grp(spine, 0, 0.58, 0);
    makeCyl(neck, 0, 0.06, 0, 0.056, 0.064, 0.13, 12, skinMat, true);
    const head = grp(neck, 0, 0.19, 0.01);
    const skull = add(head, new T.Mesh(new T.SphereGeometry(0.128, 18, 14), skinMat), 0, 0.01, 0);
    skull.scale.set(0.88, 1.06, 0.96);
    skull.castShadow = true;
    // Hair volume & styled top
    const hair = add(head, new T.Mesh(new T.SphereGeometry(0.133, 16, 12, 0, tau, 0, pi * 0.58), hairMat), 0, 0.03, -0.015);
    hair.scale.set(0.92, 1.05, 1.02);
    hair.castShadow = true;
    makeBox(head, 0, 0.135, 0.035, 0.145, 0.045, 0.13, hairMat, true).rotation.x = -0.18;
    // Ears
    for (const s of [-1, 1]) {
      const ear = add(head, new T.Mesh(new T.SphereGeometry(0.024, 8, 8), skinMat), s * 0.112, 0.0, -0.005);
      ear.scale.set(0.6, 1.15, 0.8);
    }
    // Sleek dark glasses
    makeBox(head, 0, 0.028, 0.118, 0.165, 0.042, 0.026, glassesMat, false);
    for (const s of [-1, 1]) makeBox(head, s * 0.088, 0.03, 0.06, 0.014, 0.012, 0.11, trimMat, false);

    // Articulated Arms
    function makeArm(side) {
      const sh = grp(spine, side * 0.23, 0.49, 0);
      const upper = add(sh, new T.Mesh(new T.CapsuleGeometry(0.056, 0.21, 5, 10), jacketMat), 0, -0.13, 0);
      upper.castShadow = true;
      const elbow = grp(sh, 0, -0.27, 0);
      const fore = add(elbow, new T.Mesh(new T.CapsuleGeometry(0.048, 0.2, 5, 10), jacketMat), 0, -0.12, 0);
      fore.castShadow = true;
      // Smartwatch on left wrist
      if (side === -1) {
        makeCyl(elbow, 0, -0.21, 0, 0.05, 0.05, 0.025, 10, trimMat, false);
        makeBox(elbow, -0.03, -0.21, 0.04, 0.032, 0.028, 0.01, mat.tealGlow, false);
      }
      const hand = add(elbow, new T.Mesh(new T.SphereGeometry(0.044, 10, 8), skinMat), 0, -0.26, 0);
      hand.scale.set(0.85, 1.15, 0.72);
      hand.castShadow = true;
      return { sh, elbow };
    }
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);

    // Articulated Legs & Boots
    function makeLeg(side) {
      const hip = grp(hips, side * 0.1, -0.05, 0);
      const thigh = add(hip, new T.Mesh(new T.CapsuleGeometry(0.072, 0.3, 5, 10), pantsMat), 0, -0.2, 0);
      thigh.castShadow = true; thigh.receiveShadow = true;
      const knee = grp(hip, 0, -0.41, 0);
      const shin = add(knee, new T.Mesh(new T.CapsuleGeometry(0.058, 0.32, 5, 10), pantsMat), 0, -0.19, 0);
      shin.castShadow = true; shin.receiveShadow = true;
      const ankle = grp(knee, 0, -0.39, 0);
      makeBox(ankle, 0, -0.02, 0.045, 0.105, 0.1, 0.24, bootMat, true);
      makeBox(ankle, 0, -0.08, 0.048, 0.112, 0.032, 0.255, soleMat, false);
      return { hip, knee, ankle };
    }
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);

    return { root, hips, spine, head, leftArm, rightArm, leftLeg, rightLeg, packLedMat };
  }
  const human = buildHuman();
  // Slightly heroic scale so the human reads clearly against the 3D research buildings
  human.root.scale.setScalar(1.12);

  // Subtle grounded contact shadow beneath the human
  const shadowCanvas = makeCanvas(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(0,0,0,0.65)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  const contactShadow = add(scene, new T.Mesh(new T.PlaneGeometry(1.1, 1.1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false, opacity: 0.65 })), 0, 0.11, 1);
  contactShadow.rotation.x = -pi / 2;

  // Sleek Field Power Cell Capsules (replaces cartoon floating lightning bolts)
  const cellMeshes = cells.map(([x, z]) => {
    const g = grp(scene, x, 0.85, z);
    makeCyl(g, 0, 0, 0, 0.14, 0.14, 0.48, 16, mat.steelDark, true);
    makeCyl(g, 0, 0.26, 0, 0.11, 0.11, 0.07, 16, mat.steelLight, false);
    makeCyl(g, 0, -0.26, 0, 0.11, 0.11, 0.07, 16, mat.steelLight, false);
    const ringMat = new T.MeshBasicMaterial({ color: 0xe0a143 });
    makeCyl(g, 0, 0.08, 0, 0.148, 0.148, 0.05, 16, ringMat, false);
    makeCyl(g, 0, -0.08, 0, 0.148, 0.148, 0.05, 16, ringMat, false);
    // Faint vertical beacon beam
    const beam = add(scene, new T.Mesh(new T.CylinderGeometry(0.03, 0.12, 2.2, 8, 1, true), new T.MeshBasicMaterial({ color: 0xe0a143, transparent: true, opacity: 0.16, depthWrite: false, side: T.DoubleSide })), x, 1.2, z);
    return { g, beam };
  });

  // Carbon-fiber helper quadcopters (unlocked by Swarm / all 6 cells)
  const fleet = [];
  for (let i = 0; i < 3; i++) {
    const d = grp(scene);
    makeBox(d, 0, 0, 0, 0.42, 0.14, 0.34, mat.steelDark, true);
    makeBox(d, 0, 0.02, 0.18, 0.14, 0.08, 0.06, i === 0 ? mat.tealGlow : mat.amberGlow, false);
    const props = [];
    for (const [ax, az] of [[-0.28, -0.22], [0.28, -0.22], [-0.28, 0.22], [0.28, 0.22]]) {
      makeRod(d, 0, 0, 0, ax, 0.02, az, 0.02, mat.steelLight, 6);
      const prop = makeBox(d, ax, 0.05, az, 0.26, 0.012, 0.04, mat.steelLight, false);
      props.push(prop);
    }
    fleet.push({ g: d, props });
  }

  // Ground navigation target ring
  const goalRing = add(scene, new T.Mesh(new T.RingGeometry(0.28, 0.35, 32), new T.MeshBasicMaterial({ color: 0xe0a143, transparent: true, opacity: 0.85, depthWrite: false })), 0, 0.12, 0);
  goalRing.rotation.x = -pi / 2;
  goalRing.visible = false;

  // Sound Studio EQ bars (visible when Sound Studio system is online)
  const bars = [];
  for (let i = 0; i < 7; i++) {
    const b = makeBox(scene, 0, 0, 0, 0.14, 1, 0.08, new T.MeshBasicMaterial({ color: i % 2 ? 0x4cc9b0 : 0xe0a143 }), false);
    b.visible = false;
    bars.push(b);
  }

  // Hardware Lab glowing LED matrix display (visible when Lab system is online)
  const labDisplay = grp(scene, -7.25, 1.5, -0.95, 0.25);
  makeBox(labDisplay, 0, 0, 0, 1.4, 0.56, 0.09, mat.steelDark, false);
  const glyph = ['011101110', '010101010', '011101110', '010101000', '010101000'];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) if (glyph[r][c] === '1') {
    makeBox(labDisplay, (c - 4) * 0.115, (2 - r) * 0.095, 0.055, 0.072, 0.064, 0.03, mat.tealGlow, false);
  }
  labDisplay.visible = false;

  // Dust / spark burst particles
  const dust = [];
  for (let i = 0; i < 28; i++) {
    const o = add(scene, new T.Mesh(new T.BoxGeometry(0.08, 0.08, 0.08), new T.MeshBasicMaterial({ color: i % 2 ? 0xe0a143 : 0x4cc9b0 })), 0, -10, 0);
    dust.push({ o, life: 0, vx: 0, vy: 0, vz: 0 });
  }
  function burst(x, z) {
    for (const d of dust) {
      d.life = 0.45 + rand() * 0.45;
      d.vx = (rand() - 0.5) * 5.2;
      d.vy = 1.6 + rand() * 4.4;
      d.vz = (rand() - 0.5) * 5.2;
      d.o.position.set(x, 0.9, z);
    }
  }

  // === THIRD-PERSON ORBIT CAMERA ===
  let camYaw = 0.0;        // 0 = behind player facing -Z (north toward monolith & sea)
  let camPitch = 0.30;     // radians above horizon
  let camDist = 8.4;       // distance behind character
  let targetYaw = 0.0;
  let targetPitch = 0.30;
  let targetDist = 8.4;
  let lookX = 0, lookY = 1.45, lookZ = 1;
  let cinematic = true;    // Title-screen orbit mode
  let walkPhase = 0;
  let charYaw = pi;        // Faces north on spawn (wait: camera looks from +Z to -Z, face south on title or north?)
  let ratio = 1;

  function orbit(dx, dy) {
    targetYaw -= dx * 0.0055;
    targetPitch = clamp(targetPitch + dy * 0.0045, 0.08, 1.15);
  }
  function zoom(delta) {
    targetDist = clamp(targetDist + delta * 0.006, 3.8, 18.5);
  }
  function setCinematic(active) {
    cinematic = active;
    if (!active) {
      targetYaw = 0.0;
      targetPitch = 0.28;
      targetDist = 7.8;
    }
  }
  function resetCamera() {
    targetYaw = 0.0;
    targetPitch = 0.28;
    targetDist = 7.8;
  }

  const ray = new T.Raycaster();
  const groundPlane = new T.Plane(new T.Vector3(0, 1, 0), -0.05);
  function pickPoint(clientX, clientY) {
    const ndc = { x: (clientX / innerWidth) * 2 - 1, y: 1 - (clientY / innerHeight) * 2 };
    ray.setFromCamera(ndc, camera);
    const out = new T.Vector3();
    return ray.ray.intersectPlane(groundPlane, out) ? { x: out.x, z: out.z } : null;
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    ratio = Math.min(devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
  }
  resize();

  const tempV = new T.Vector3();
  function draw(player, t, dt, target, snap, sprinting = false) {
    const low = quiet.matches;
    const time = low ? 0 : t;
    skyUniforms.uTime.value = time;
    oceanUniforms.uTime.value = time;

    // World props animation
    rotors.forEach(r => (r.rotation.z = -time * 0.72));
    boat.position.y = -0.88 + Math.sin(time * 0.9) * 0.08;
    boat.rotation.z = Math.sin(time * 0.75) * 0.04;
    boat.rotation.x = Math.cos(time * 0.62) * 0.025;
    buoy.position.y = -0.92 + Math.sin(time * 1.45) * 0.1;
    buoy.rotation.z = Math.sin(time * 1.1) * 0.1;
    buoyLight.visible = Math.sin(time * 3.1) > 0.25;

    for (const b of birds) {
      const a = time * b.spd + b.off;
      b.g.position.set(Math.cos(a) * b.r, b.h + Math.sin(time * 1.2 + b.off) * 0.45, Math.sin(a) * (b.r * 0.65) - 2);
      b.g.rotation.y = -a;
      const flap = Math.sin(time * 6.5 + b.off * 3) * 0.42;
      b.lw.rotation.z = flap;
      b.rw.rotation.z = -flap;
    }
    motes.rotation.y = time * 0.012;

    // Station online state
    const soundOn = progress.on.includes('sound');
    for (const [i, bar] of bars.entries()) {
      bar.visible = soundOn;
      if (soundOn) {
        bar.scale.y = 0.45 + Math.sin(time * 5.8 + 1.3 * i) * 0.34;
        bar.position.set(-8.45 + i * 0.24, 3.1 + bar.scale.y * 0.5, 6.2 - i * 0.1);
      }
    }
    labDisplay.visible = progress.on.includes('lab');
    for (const [key, m] of statusLeds) m.color.setHex(progress.on.includes(key) ? 0x4cc9b0 : 0xe0a143);
    human.packLedMat.color.setHex(progress.cells.length === cells.length ? 0x4cc9b0 : 0xe0a143);

    // Character positioning & realistic procedural locomotion
    const floor = Math.hypot(player.x, player.z - 1) < 2.25 ? 0.11 : 0.055;
    human.root.position.set(player.x, floor + player.h, player.z);

    if (player.moving) {
      const desired = player.angle;
      charYaw += Math.atan2(Math.sin(desired - charYaw), Math.cos(desired - charYaw)) * Math.min(1, dt * 13);
      walkPhase += dt * (sprinting ? 14.2 : 9.4);
    } else if (cinematic) {
      // Face slightly toward camera hero angle on title screen
      const heroFace = 0.38;
      charYaw += Math.atan2(Math.sin(heroFace - charYaw), Math.cos(heroFace - charYaw)) * Math.min(1, dt * 3);
    }
    human.root.rotation.y = charYaw;

    const moving = player.moving && !low;
    const amp = sprinting ? 1.0 : 0.62;
    if (player.h > 0.04) {
      // Airborne jump pose
      human.leftLeg.hip.rotation.x = -0.45;
      human.leftLeg.knee.rotation.x = 0.72;
      human.rightLeg.hip.rotation.x = 0.22;
      human.rightLeg.knee.rotation.x = 0.35;
      human.leftArm.sh.rotation.x = -0.6;
      human.rightArm.sh.rotation.x = -0.45;
      human.spine.rotation.x = 0.14;
    } else if (moving) {
      const s = Math.sin(walkPhase);
      const c = Math.cos(walkPhase);
      human.hips.position.y = 0.96 + Math.abs(c) * (sprinting ? 0.06 : 0.032);
      human.hips.rotation.y = s * 0.07 * amp;
      human.spine.rotation.y = -s * 0.11 * amp;
      human.spine.rotation.x = sprinting ? 0.19 : 0.06;
      human.leftLeg.hip.rotation.x = s * 0.68 * amp;
      human.rightLeg.hip.rotation.x = -s * 0.68 * amp;
      human.leftLeg.knee.rotation.x = Math.max(0, -c) * 0.85 * amp + 0.06;
      human.rightLeg.knee.rotation.x = Math.max(0, c) * 0.85 * amp + 0.06;
      human.leftArm.sh.rotation.x = -s * 0.58 * amp;
      human.rightArm.sh.rotation.x = s * 0.58 * amp;
      human.leftArm.elbow.rotation.x = -0.25 - Math.max(0, -s) * 0.45 * amp;
      human.rightArm.elbow.rotation.x = -0.25 - Math.max(0, s) * 0.45 * amp;
      human.head.rotation.x = sprinting ? -0.14 : -0.04;
      human.head.rotation.y = s * 0.05 * amp;
    } else {
      // Natural idle breathing & slight glance
      const br = Math.sin(time * 1.9);
      human.hips.position.y = 0.96 + br * 0.008;
      human.hips.rotation.y = 0;
      human.spine.rotation.y = Math.sin(time * 0.6) * 0.03;
      human.spine.rotation.x = br * 0.015;
      human.leftLeg.hip.rotation.x = 0.02;
      human.rightLeg.hip.rotation.x = -0.02;
      human.leftLeg.knee.rotation.x = 0.04;
      human.rightLeg.knee.rotation.x = 0.04;
      human.leftArm.sh.rotation.x = 0.04 + br * 0.02;
      human.rightArm.sh.rotation.x = -0.04 - br * 0.02;
      human.leftArm.elbow.rotation.x = -0.14;
      human.rightArm.elbow.rotation.x = -0.14;
      human.head.rotation.y = Math.sin(time * 0.52) * 0.16;
      human.head.rotation.x = 0;
    }

    contactShadow.position.set(player.x, floor + 0.01, player.z);
    contactShadow.scale.setScalar(Math.max(0.45, 1.0 - player.h * 0.25));

    // Dynamic FOV sprint kick
    const desiredFov = cinematic ? 46 : sprinting && moving ? 53 : 48;
    if (Math.abs(camera.fov - desiredFov) > 0.05) {
      camera.fov = lerp(camera.fov, desiredFov, Math.min(1, dt * 6));
      camera.updateProjectionMatrix();
    }

    // Camera update (smooth spring-damped third-person or cinematic title orbit)
    const damp = snap || low ? 1 : 1 - Math.exp(-8 * dt);
    if (cinematic) {
      const orbitA = 0.62 + Math.sin(time * 0.14) * 0.42;
      const dist = 10.6;
      const cx = player.x + Math.sin(orbitA) * dist;
      const cz = player.z + Math.cos(orbitA) * dist;
      camera.position.set(cx, 3.6 + Math.sin(time * 0.22) * 0.35, cz);
      camera.lookAt(player.x - 1.2, 1.75, player.z - 2.6);
    } else {
      camYaw += (targetYaw - camYaw) * damp;
      camPitch += (targetPitch - camPitch) * damp;
      camDist += (targetDist - camDist) * damp;
      const headBob = moving ? Math.sin(walkPhase * 2) * (sprinting ? 0.045 : 0.02) : Math.sin(time * 1.4) * 0.015;
      lookX += (player.x - lookX) * damp;
      lookY += (floor + 1.55 + player.h * 0.5 + headBob - lookY) * damp;
      lookZ += (player.z - lookZ) * damp;
      const horiz = Math.cos(camPitch) * camDist;
      const cx = lookX + Math.sin(camYaw) * horiz;
      const cy = Math.max(0.95, lookY + Math.sin(camPitch) * camDist + 0.35);
      const cz = lookZ + Math.cos(camYaw) * horiz;
      camera.position.set(cx, cy, cz);
      camera.lookAt(lookX, lookY + 0.18, lookZ);
    }

    // Navigation goal marker
    goalRing.visible = !cinematic && !!target && !target.site;
    if (goalRing.visible) {
      goalRing.position.set(target.x, 0.12, target.z);
      const sc = 0.88 + Math.sin(time * 5) * 0.14;
      goalRing.scale.setScalar(sc);
    }

    // Collectibles
    cellMeshes.forEach(({ g, beam }, i) => {
      const show = !progress.cells.includes(i);
      g.visible = beam.visible = show;
      if (show) {
        g.position.y = 0.85 + Math.sin(time * 2.3 + i) * 0.12;
        g.rotation.y = time * 1.2 + i;
      }
    });

    // Helper drones
    fleet.forEach(({ g, props }, i) => {
      g.visible = (i === 0 && progress.on.includes('swarm')) || progress.cells.length === cells.length;
      if (!g.visible) return;
      const a = time * 1.45 + (i * tau) / 3;
      g.position.set(player.x + Math.sin(a) * 1.65, floor + 2.45 + Math.cos(a * 1.7) * 0.18 + player.h, player.z + Math.cos(a) * 1.25);
      g.rotation.y = -a;
      props.forEach(p => (p.rotation.y += dt * 32));
    });

    // Particles
    for (const d of dust) {
      d.life -= dt;
      d.o.visible = !low && d.life > 0;
      if (d.o.visible) {
        d.o.position.x += dt * d.vx;
        d.o.position.z += dt * d.vz;
        d.o.position.y += dt * d.vy;
        d.vy -= dt * 11;
        d.o.scale.setScalar(Math.min(1, d.life * 2.6));
      }
    }

    // World-space tactical markers (hidden during title screen)
    for (const { key, point } of labels) {
      const el = sites[key].button;
      if (cinematic) { el.hidden = true; continue; }
      tempV.copy(point).project(camera);
      const sx = (tempV.x + 1) * innerWidth * 0.5;
      const sy = (1 - tempV.y) * innerHeight * 0.5;
      const dist = Math.hypot(player.x - sites[key].x, player.z - sites[key].z);
      const offscreen = tempV.z > 1 || tempV.z < -1 || sx < 24 || sx > innerWidth - 24 || sy < 52 || sy > innerHeight - 40;
      el.hidden = offscreen;
      if (!offscreen) {
        el.style.transform = `translate(-50%,-100%) translate(${Math.round(sx)}px,${Math.round(sy)}px)`;
        el.classList.toggle('far', dist > 15);
        const distEl = el.querySelector('.tag-dist');
        if (distEl) distEl.textContent = `${Math.round(dist)}M`;
      }
    }

    renderer.render(scene, camera);
  }

  return {
    draw, resize, pickPoint, burst,
    orbit, zoom, setCinematic, resetCamera,
    setTimeOfDay: applyTimeOfDay,
    getTimeOfDay: () => currentTod,
    getCamYaw: () => camYaw,
    getHeadingDeg: () => (((-camYaw * 180) / pi) % 360 + 360) % 360,
  };
}
