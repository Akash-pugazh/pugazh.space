(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const icon = (id, cls = '') => `<svg aria-hidden="true" class="${cls}"><use href="#${id}"/></svg>`;
  const quiet = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = $('#bay'), dialog = $('dialog'), inside = $('#inside');
  const titleScreen = $('#title-screen'), hudLayer = $('#hud-layer');
  const compassStrip = $('#compass-strip'), compassDeg = $('#compass-deg');
  const radarCanvas = $('#radar'), radarCtx = radarCanvas?.getContext('2d');
  const coordsEl = $('#coords'), kickerEl = $('#kicker');
  const github = 'https://github.com/Akash-pugazh';
  const archive = location.protocol === 'file:' ? '2026/index.html' : '2026/';

  const sites = {
    lab:   { name: 'Hardware Lab',  icon: 'chip',   color: '#4cc9b0', x: -7.75, z: -3.05, stop: -0.25, task: 'Wire the display' },
    swarm: { name: 'Swarm HQ',      icon: 'swarm',  color: '#e0a143', x:  7.8,  z: -3.1,  stop: -0.28, task: 'Dispatch three agents' },
    sound: { name: 'Sound Studio',  icon: 'note',   color: '#4cc9b0', x: -7.7,  z:  5.6,  stop:  3.32, task: 'Repeat the melody' },
    mail:  { name: 'Contact',       icon: 'mail',   color: '#e0a143', x:  7.7,  z:  5.7,  stop:  3.41 },
    about: { name: 'About Aakash',  icon: 'person', color: '#4cc9b0', x:  0,    z: -4.35, stop: -2.6 },
    work:  { name: 'Field Station', icon: 'radio',  color: '#4cc9b0', x: -21,   z: -1.42, stop:  1.09 },
    tools: { name: 'Browser Mill',  icon: 'globe',  color: '#e0a143', x:  21,   z: -1.42, stop:  1.09 }
  };
  const cells = [[-3.81, 1], [3.81, 1], [0, 6.14], [3.98, -3.39], [-18.1, 1], [18.1, 1]];
  const fresh = () => ({ on: [], cells: [] });
  let progress = fresh();
  try {
    const save = JSON.parse(localStorage.getItem('circuit-bay-v1'));
    if (Array.isArray(save?.on) && Array.isArray(save?.cells)) {
      progress.on = Object.keys(sites).filter(k => sites[k].task && save.on.includes(k));
      progress.cells = cells.map((_, i) => i).filter(i => save.cells.includes(i));
    }
  } catch {}

  function score() {
    $('#collected').textContent = `${progress.cells.length}/${cells.length}`;
    $('#built').textContent = `${progress.on.length}/3`;
    for (const [key, site] of Object.entries(sites)) {
      if (key === 'about' || !site.button) continue;
      const active = progress.on.includes(key);
      site.button.classList.toggle('online', active);
      site.button.innerHTML = `${site.name}<span class="tag-dist"></span>`;
    }
    try { localStorage.setItem('circuit-bay-v1', JSON.stringify(progress)); } catch {}
  }

  for (const [key, site] of Object.entries(sites)) {
    const b = site.button = document.createElement('button');
    b.className = key === 'about' ? 'sign-link' : 'tag';
    b.style.setProperty('--color', site.color);
    b.setAttribute('aria-label', site.name);
    if (key !== 'about') b.innerHTML = `${site.name}<span class="tag-dist"></span>`;
    b.onclick = () => travel(key);
    b.hidden = true;
    $('#markers').append(b);
  }
  score();

  // Procedural Web Audio (subtle ocean surf ambience + UI cues + footsteps)
  let audio = null, ambientGain = null, enabled = false, stepTimer = 0;
  function initAudio() {
    if (audio || !window.AudioContext) return;
    audio = new AudioContext();
    // Gentle filtered brown-noise ocean surf bed
    const len = audio.sampleRate * 3;
    const buf = audio.createBuffer(1, len, audio.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.4;
    }
    const src = audio.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 340;
    const lfo = audio.createOscillator();
    const lfoGain = audio.createGain();
    lfo.frequency.value = 0.14; lfoGain.gain.value = 140;
    lfo.connect(lfoGain).connect(filter.frequency);
    ambientGain = audio.createGain();
    ambientGain.gain.value = 0.0;
    src.connect(filter).connect(ambientGain).connect(audio.destination);
    src.start(); lfo.start();
  }
  function setAudio(on) {
    enabled = on;
    $('#sound').ariaPressed = String(enabled);
    $('#sound').innerHTML = icon(enabled ? 'audio' : 'mute');
    if (enabled) {
      initAudio();
      if (audio?.state === 'suspended') audio.resume();
      ambientGain?.gain.setTargetAtTime(0.09, audio.currentTime, 0.35);
      tone(520, 0.06); tone(780, 0.09, 0.05);
    } else if (ambientGain && audio) {
      ambientGain.gain.setTargetAtTime(0.0, audio.currentTime, 0.25);
    }
  }
  function tone(f = 490, d = 0.07, delay = 0) {
    if (!enabled || !audio) return;
    const t = audio.currentTime + delay;
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = 'sine'; osc.frequency.value = f;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.06, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(gain).connect(audio.destination);
    osc.start(t); osc.stop(t + d + 0.02);
  }
  function footstep(sprint) {
    if (!enabled || !audio) return;
    const t = audio.currentTime;
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(sprint ? 115 : 88, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.06);
    gain.gain.setValueAtTime(sprint ? 0.05 : 0.032, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    osc.connect(gain).connect(audio.destination);
    osc.start(t); osc.stop(t + 0.08);
  }
  $('#sound').onclick = () => setAudio(!enabled);

  let toastTimer;
  function toast(text, ms = 2400) {
    clearTimeout(toastTimer);
    $('#toast').textContent = text;
    $('#toast').classList.add('pop');
    toastTimer = setTimeout(() => $('#toast').classList.remove('pop'), ms);
  }

  // Build 3D World
  let bay;
  try { bay = makeBay(canvas, sites, cells, progress, quiet); }
  catch (err) { console.warn('3D unavailable:', err); }
  const loadEl = $('#loading');
  loadEl.classList.add('done');
  setTimeout(() => { loadEl.hidden = true; }, 700);

  let entered = false;
  function enterSimulation() {
    if (entered) return;
    entered = true;
    titleScreen?.classList.add('hide');
    hudLayer.hidden = false;
    bay?.setCinematic(false);
    canvas.focus({ preventScroll: true });
    toast('EXPLORATION ACTIVE · DRAG TO ORBIT · SCROLL TO ZOOM', 2800);
  }
  $('#enter-sim').onclick = enterSimulation;

  // Time of day switcher
  const todModes = ['dusk', 'day', 'night'];
  const todMeta = {
    dusk:  { icon: 'sunset', label: 'LIGHTING · GOLDEN HOUR' },
    day:   { icon: 'sun',    label: 'LIGHTING · MIDDAY COASTAL' },
    night: { icon: 'moon',   label: 'LIGHTING · NIGHT OPS' }
  };
  function cycleTod() {
    if (!bay) return;
    const next = todModes[(todModes.indexOf(bay.getTimeOfDay()) + 1) % todModes.length];
    bay.setTimeOfDay(next);
    $('#tod-btn').innerHTML = icon(todMeta[next].icon);
    toast(todMeta[next].label, 1800);
    tone(next === 'night' ? 320 : next === 'day' ? 640 : 480, 0.08);
  }
  $('#tod-btn').onclick = cycleTod;

  // Player state & collision-safe navigation
  const player = { x: 0, z: 1, h: 0, v: 0, angle: Math.PI, moving: false, started: false };
  const keys = new Set();
  let pointer = null, route = [], destination = null, nearby = null, last = performance.now(), elapsed = 0;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  function jump() {
    if (!entered || player.h > 0.001 || dialog.open) return;
    player.v = 6.2; player.started = true;
    tone(260, 0.06); tone(410, 0.1, 0.04);
  }
  $('#jump-key').onclick = jump;

  function walkable(x, z) {
    if (Math.abs(x) > 25.12 || Math.abs(z) > 7.6) return false;
    const ax = Math.abs(x), az = Math.abs(z);
    if (ax > 11.98 && ax < 16.44 && Math.abs(z - 1) > 1.09) return false;
    if (ax >= 16.44 && (az > 4.93 || Math.hypot(Math.max(0, ax - 22.6), Math.max(0, az - 2.6)) > 2.68)) return false;
    if (ax <= 11.98 && Math.hypot(Math.max(0, ax - 9), Math.max(0, az - 5.42)) > 3.04) return false;
    if (az > 6.3 && z < 0) return false;
    if (ax > 10.63 && ax < 12.12 && Math.abs(z - 1) > 1.59) return false;
    if (ax < 3.55 && Math.abs(z + 4.35) < 0.92) return false;
    if (Math.abs(ax - 7.82) < 2.53 && Math.abs(z + 3.07) < 2.36) return false;
    if (Math.abs(ax - 7.72) < 2.41 && Math.abs(z - 5.65) < 1.96) return false;
    if (Math.abs(ax - 21) < 2.39 && Math.abs(z + 1.42) < 2.04) return false;
    return true;
  }
  function stop() { route = []; destination = null; }
  function navigate(x, z, site) {
    const dest = { x, z, site };
    if (!walkable(x, z)) { if (!site) toast('ROUTE BLOCKED · USE WALKWAYS OR BRIDGES', 1500); return; }
    const start = { x: Math.round(player.x * 2) * 0.5, z: Math.round(player.z * 2) * 0.5 };
    const queue = [start], seen = new Set(); let end;
    for (let n = 0; n < queue.length; n++) {
      const p = queue[n];
      if (distance(p, dest) < 0.53) { end = p; break; }
      for (const [a, b] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
        const u = p.x + a * 0.5, v = p.z + b * 0.5, k = u * 200 + v;
        if (seen.has(k) || !walkable(u, v)) continue;
        seen.add(k); queue.push({ x: u, z: v, prev: p });
      }
    }
    if (!end) return;
    const points = [dest];
    for (let p = end; p.prev; p = p.prev) points.unshift(p);
    route = []; let at = player;
    for (let i = 0; i < points.length;) {
      let j = points.length - 1;
      for (; j > i; j--) {
        const p = points[j], steps = Math.ceil(distance(p, at) * 6); let clear = true;
        for (let s = 1; s < steps; s++) if (!walkable(at.x + (p.x - at.x) * s / steps, at.z + (p.z - at.z) * s / steps)) { clear = false; break; }
        if (clear) break;
      }
      at = points[j]; route.push(at); i = j + 1;
    }
    destination = dest; player.started = true;
  }
  function travel(key) {
    if (!entered) enterSimulation();
    const site = sites[key];
    if (!bay) { show(key); return; }
    if (dialog.open) dialog.close();
    tone(510, 0.06);
    navigate(site.x, site.stop, key);
  }
  function release() { keys.clear(); pointer = null; $('#stick').hidden = true; }
  window.addEventListener('blur', release);

  // Orbit camera drag + scroll zoom + click-to-walk
  canvas.onpointerdown = e => {
    if (e.button !== 0 && e.button !== 2) return;
    if (!e.isPrimary || !bay) return;
    canvas.setPointerCapture(e.pointerId);
    pointer = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, dx: 0, dy: 0, id: e.pointerId, drag: false, touch: e.pointerType === 'touch' };
  };
  canvas.onpointermove = e => {
    if (!pointer || e.pointerId !== pointer.id) return;
    const p = pointer;
    const total = Math.hypot(e.clientX - p.x, e.clientY - p.y);
    if (total > 5) p.drag = true;
    if (!p.drag) return;
    if (p.touch && entered) {
      // Touch virtual joystick moves player
      const x = e.clientX - p.x, y = e.clientY - p.y, len = Math.hypot(x, y);
      stop(); p.dx = x / Math.max(36, len); p.dy = y / Math.max(36, len);
      const stick = $('#stick'); stick.hidden = false; stick.style.left = p.x + 'px'; stick.style.top = p.y + 'px';
      stick.firstElementChild.style.translate = `${p.dx * 34}px ${p.dy * 34}px`;
    } else if (entered) {
      // Desktop mouse drag orbits third-person camera
      bay.orbit(e.clientX - p.lx, e.clientY - p.ly);
    }
    p.lx = e.clientX; p.ly = e.clientY;
  };
  canvas.onpointercancel = release;
  canvas.onpointerup = e => {
    if (!pointer || e.pointerId !== pointer.id) return;
    if (!pointer.drag && entered) {
      const pt = bay.pickPoint(e.clientX, e.clientY);
      if (pt) {
        const building = Object.entries(sites).find(([, s]) => Math.abs(pt.x - s.x) < 2.6 && pt.z > s.z - 2.6 && pt.z < s.z + 2.2);
        const cell = cells.find(([x, z], i) => !progress.cells.includes(i) && Math.hypot(pt.x - x, pt.z - z) < 1.1);
        if (cell) navigate(...cell);
        else if (building) travel(building[0]);
        else navigate(pt.x, pt.z);
      }
    }
    pointer = null; $('#stick').hidden = true;
  };
  canvas.addEventListener('wheel', e => {
    if (!bay || !entered || dialog.open) return;
    e.preventDefault();
    bay.zoom(e.deltaY);
  }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  const controls = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'a', 'd', 'w', 's', 'shift'];
  window.addEventListener('keydown', e => {
    if (dialog.open || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (!entered && (key === 'enter' || key === ' ')) { e.preventDefault(); enterSimulation(); return; }
    if (controls.includes(key)) {
      if (!entered) enterSimulation();
      keys.add(key); stop(); canvas.focus({ preventScroll: true }); e.preventDefault();
    }
    if (e.repeat) return;
    if (key === ' ' && !e.target.closest('button,a')) { e.preventDefault(); jump(); }
    if (key === 'e' && nearby) show(nearby);
    if (key === 't') cycleTod();
    if (key === 'r' && bay && entered) { bay.resetCamera(); toast('CAMERA RESET', 1200); }
    if (key === 'm' || key === 'p' || key === 'escape') {
      e.preventDefault();
      if (!entered) enterSimulation();
      show({ m: 'map', p: 'projects', escape: 'menu' }[key]);
    }
  });
  window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

  function collect() {
    cells.forEach(([x, z], i) => {
      if (progress.cells.includes(i) || Math.hypot(x - player.x, z - player.z) > 1.05) return;
      progress.cells.push(i); score(); bay?.burst(x, z);
      tone(660, 0.09); tone(990, 0.16, 0.06);
      toast(progress.cells.length === cells.length ? 'ALL POWER CELLS RECOVERED · DRONE CREW ONLINE' : `POWER CELL RECOVERED  ${progress.cells.length}/${cells.length}`, 1900);
    });
  }

  const near = $('#near');
  near.onclick = () => { if (nearby) show(nearby); };

  function step(dt) {
    if (!entered) return;
    const held = (a, b) => Number(keys.has(a) || keys.has(b));
    const ix = held('d', 'arrowright') - held('a', 'arrowleft') + (pointer?.dx || 0);
    const iz = held('s', 'arrowdown') - held('w', 'arrowup') + (pointer?.dy || 0);
    const sprinting = keys.has('shift');

    // Camera-relative movement direction
    const yaw = bay ? bay.getCamYaw() : 0;
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    let dx = ix * cy + iz * sy;
    let dz = -ix * sy + iz * cy;
    let stride = (sprinting ? 8.6 : 4.8) * dt;

    if (route.length) {
      const point = route[0];
      dx = point.x - player.x; dz = point.z - player.z;
      const len = Math.hypot(dx, dz);
      stride = Math.min(6.8 * dt, len);
      if (len < 0.08) {
        route.shift();
        if (!route.length) {
          const key = destination.site;
          stop();
          if (key) show(key);
        }
      }
    }

    const len = Math.hypot(dx, dz);
    player.moving = len > 0.001;
    if (player.moving) {
      player.angle = Math.atan2(dx, dz);
      player.started = true;
      const nx = player.x + (dx * stride) / len;
      const nz = player.z + (dz * stride) / len;
      if (walkable(nx, player.z)) player.x = nx;
      if (walkable(player.x, nz)) player.z = nz;
      collect();
      if (player.h <= 0.01) {
        stepTimer -= dt;
        if (stepTimer <= 0) {
          footstep(sprinting);
          stepTimer = sprinting ? 0.28 : 0.43;
        }
      }
    } else {
      stepTimer = 0.08;
    }

    player.v -= dt * 16.5;
    player.h = Math.max(0, player.h + dt * player.v);
    if (player.h === 0) player.v = 0;

    const active = Object.keys(sites).find(k => Math.hypot(player.x - sites[k].x, player.z - sites[k].stop) < 1.9);
    if (active !== nearby) {
      nearby = active;
      near.hidden = !active;
      if (active) near.innerHTML = `<kbd>E</kbd> INSPECT ${sites[active].name.toUpperCase()}`;
    }
  }

  // === LIVE COMPASS TAPE ===
  const compassItems = [];
  for (let d = 0; d < 360; d += 15) {
    const lbl = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[d];
    compassItems.push({ deg: d, lbl });
  }
  function updateCompass() {
    if (!entered || !bay || !compassStrip) return;
    const heading = bay.getHeadingDeg();
    compassDeg.textContent = `${String(Math.round(heading)).padStart(3, '0')}°`;
    const width = compassStrip.parentElement.clientWidth || 320;
    const pxPerDeg = width / 120; // 120° FOV on tape
    let html = '';
    for (const it of compassItems) {
      let diff = ((it.deg - heading + 540) % 360) - 180;
      if (Math.abs(diff) > 65) continue;
      const x = width * 0.5 + diff * pxPerDeg;
      html += `<span class="c-mark${it.lbl ? ' major' : ''}" style="left:${x}px">${it.lbl || '·'}<i></i></span>`;
    }
    // Station diamond blips on compass
    for (const [key, s] of Object.entries(sites)) {
      const ang = (Math.atan2(s.x - player.x, -(s.z - player.z)) * 180 / Math.PI + 360) % 360;
      let diff = ((ang - heading + 540) % 360) - 180;
      if (Math.abs(diff) > 62) continue;
      const x = width * 0.5 + diff * pxPerDeg;
      const on = progress.on.includes(key);
      html += `<span class="c-blip${on ? ' online' : ''}" style="left:${x}px"></span>`;
    }
    compassStrip.innerHTML = html;
  }

  // === LIVE TACTICAL RADAR MINIMAP ===
  function drawRadar() {
    if (!entered || !radarCtx) return;
    const ctx = radarCtx, w = radarCanvas.width, h = radarCanvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#091017';
    ctx.fillRect(0, 0, w, h);

    // Subtle concentric range rings
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 26, 0, Math.PI * 2);
    ctx.arc(w / 2, h / 2, 52, 0, Math.PI * 2);
    ctx.stroke();

    // Coordinate map: world X [-29,29], Z [-12,12]
    const sx = x => w / 2 + x * 2.3;
    const sz = z => h / 2 + z * 2.3;

    // Islands
    ctx.fillStyle = 'rgba(72,94,104,0.45)';
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    for (const [cx, rw, rd] of [[-21, 10, 12], [0, 25, 18], [21, 10, 12]]) {
      ctx.beginPath();
      ctx.roundRect(sx(cx - rw / 2), sz(-rd / 2), rw * 2.3, rd * 2.3, 6);
      ctx.fill(); ctx.stroke();
    }
    // Bridges
    ctx.fillStyle = 'rgba(224,161,67,0.4)';
    ctx.fillRect(sx(-16.5), sz(-0.2), 4.5 * 2.3, 2.4 * 2.3);
    ctx.fillRect(sx(12), sz(-0.2), 4.5 * 2.3, 2.4 * 2.3);

    // Power cells
    ctx.fillStyle = '#e0a143';
    cells.forEach(([x, z], i) => {
      if (progress.cells.includes(i)) return;
      ctx.beginPath(); ctx.arc(sx(x), sz(z), 2.3, 0, Math.PI * 2); ctx.fill();
    });

    // Stations
    for (const [key, s] of Object.entries(sites)) {
      const on = progress.on.includes(key);
      ctx.fillStyle = on ? '#4cc9b0' : key === 'about' ? '#eceae4' : '#e0a143';
      ctx.fillRect(sx(s.x) - 2.6, sz(s.z) - 2.6, 5.2, 5.2);
    }

    // Camera view cone
    const yaw = bay ? bay.getCamYaw() : 0;
    const lookAng = Math.atan2(-Math.sin(yaw), -Math.cos(yaw));
    const px = sx(player.x), pz = sz(player.z);
    ctx.fillStyle = 'rgba(76,201,176,0.16)';
    ctx.beginPath();
    ctx.moveTo(px, pz);
    ctx.arc(px, pz, 28, lookAng - Math.PI / 2 - 0.45, lookAng - Math.PI / 2 + 0.45);
    ctx.closePath(); ctx.fill();

    // Player marker
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(px, pz, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#090d12'; ctx.lineWidth = 1.2; ctx.stroke();

    if (coordsEl) coordsEl.textContent = `${String(Math.round(player.x)).padStart(2, '0')}, ${String(Math.round(player.z)).padStart(2, '0')}`;
  }

  let hudTick = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (dialog.open || document.hidden) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now; elapsed += dt;
    const steps = Math.ceil(dt / 0.032);
    for (let i = 0; i < steps && !dialog.open; i++) step(dt / steps);
    const sprinting = keys.has('shift') && player.moving;
    bay?.draw(player, elapsed, dt, destination, false, sprinting);
    hudTick += dt;
    if (hudTick > 0.04) { hudTick = 0; updateCompass(); drawRadar(); }
  }
  function resize() {
    if (bay) { bay.resize(); bay.draw(player, elapsed, 0, destination, true, false); }
  }
  window.addEventListener('resize', resize);
  if (bay) { resize(); requestAnimationFrame(frame); }
  else {
    titleScreen?.classList.add('hide');
    $('#markers').hidden = true;
    canvas.style.background = 'center / min(85vw,720px) auto no-repeat url(board.webp),#090d12';
  }

  // === PORTFOLIO DIRECTORY, PANELS, HARDWARE INSPECTOR & MINI-GAMES ===
  const projects = {
    'claude-swarm': ['Claude Swarm', 'Claude Code · tmux · Shell', 'I built a plugin for running teams of Claude Code agents in parallel. It creates specialized roles and opens their sessions side by side in tmux so I can watch the work and step in.', 'swarm'],
    'sfy-cli': ['sfy-cli', 'Python · Textual · Spotify', 'A keyboard-driven Spotify client for the terminal. I built search, queue management, playback controls and device switching, with album covers rendered as ASCII art.', 'sound'],
    'esp-ht16k33': ['HT16K33 driver', 'C · ESP-IDF · I²C', 'My driver for LED matrices and seven-segment displays shares the I²C bus with other peripherals. It buffers a full frame, writes it in 17 bytes and reads the key matrix.', 'lab', 'matrix'],
    'mt-mp3': ['mt-mp3', 'React · Capacitor · Express', 'I built a mobile music player with a queue, Android media controls and progressive playback. The React client talks to an Express API, with Capacitor packaging the Android app.', 'sound'],
    'gg_flash_mgr': ['GG Flash Manager', 'C · ESP32 · LittleFS', 'I built a storage component for external SPI flash. It appends timestamped records, reads them in chunks and clears older entries as storage fills.', 'lab', 'flash'],
    'open-with-custom-url-firefox': ['Open With Custom URL', 'Firefox · WebExtensions', 'A context-menu extension that opens a link with a URL prefix you choose. The popup validates the base URL and remembers the setting locally.', 'tools']
  };
  const historyStack = [];
  let cleanup = null, current = null, viewer;
  const row = (name, desc, ico, cmd, value) => `<button class="row" data-${cmd}="${value}">${icon(ico)}<span>${name}${desc ? `<small>${desc}</small>` : ''}</span>${icon('next', 'right')}</button>`;
  const link = (text, url, ico = 'out') => `<a class="row" href="${url}" target="_blank" rel="noopener noreferrer">${icon(ico)}<span>${text}</span>${icon('out', 'right')}</a>`;
  const action = (text, cmd, value, ico = 'next') => `<button class="key primary" data-${cmd}="${value}">${text}${icon(ico)}</button>`;
  function list(site) { return Object.entries(projects).filter(([, v]) => !site || v[3] === site).map(([id, [name, desc, , key]]) => row(name, desc, sites[key].icon, 'show', id)).join(''); }
  function directory() {
    return list('swarm') + list('sound') + list('tools') + '<h3>ESP-IDF Components</h3>' + list('lab') + link('All repositories on GitHub', github + '?tab=repositories', 'git');
  }
  const nav = (key, desc = '') => row(sites[key].name, desc, sites[key].icon, 'show', key);

  function panel(key) {
    if (projects[key]) {
      const [name, tech, text, site, type] = projects[key];
      return ['PROJECT DOSSIER', name, `<p><strong>${tech}</strong></p>${type ? '<div class="preview"></div>' : ''}<p>${text}</p>${link('View source on GitHub', github + '/' + key, 'git')}${nav(site)}`];
    }
    const s = sites[key];
    if (s?.task) {
      const desc = {
        lab: 'Calibrate the LED display routing circuit, or inspect the C components built for ESP32 devices.',
        swarm: 'Run the local multi-agent dispatch simulation inspired by claude-swarm.',
        sound: 'Calibrate the acoustic pattern sampler, then browse the terminal and Android music players.'
      };
      return ['FACILITY STATION', s.name, `<p>${desc[key]}</p><div class="buttons">${action((progress.on.includes(key) ? 'Replay: ' : '') + s.task, 'show', 'game-' + key, 'bolt')}</div><h3>${key === 'lab' ? 'ESP-IDF Components' : 'Projects'}</h3>${list(key)}${key === 'lab' ? row('Inspect ESP32 Dev Board', 'Interactive WebGL2 hardware model', 'chip', 'show', 'board') + nav('work') : ''}`];
    }
    switch (key) {
      case 'board': return ['HARDWARE BENCH', 'ESP32 Dev Board', '<div class="preview"></div><p>Interactive exploded 3D illustration of an ESP32 development board. Drag to rotate, or use arrow keys. Toggle layers to inspect the RF shield, PCB, and header pins.</p>' + list('lab')];
      case 'tools': return ['EAST OUTPOST', 'Browser Mill', '<p>A focused Firefox shortcut extension for custom URL workflows.</p>' + list('tools') + link('More tools on GitHub', github + '?tab=repositories', 'git')];
      case 'projects': return ['ARCHIVE INDEX', 'Projects & Repositories', directory()];
      case 'about': return ['PERSONNEL FILE', 'Aakash Pugazh', `<p><strong>Embedded systems developer · Chennai, India</strong></p><p>I write C firmware for ESP32 devices. My favorite way to work is to prototype quickly, put the code on a real board and see what happens.</p><p>I also enjoy live coding, exploring random JavaScript tools and tinkering with keyboards and desk setups. Away from the desk, I work out and edit videos in DaVinci Resolve and Premiere Pro.</p>${nav('work', 'Firmware, hardware testing and connectivity')}${nav('mail')}${link('GitHub profile', github, 'git')}`];
      case 'work': return ['WEST OUTPOST', 'Field Station · Experience', `<p><strong>Core engineering focus</strong></p><h3>Firmware &amp; Hardware</h3><p>I write C with ESP-IDF, build LED display drivers and test them on physical boards. I use GPIO and UART to check how the firmware and hardware interact.</p><h3>Wireless &amp; Updates</h3><p>I’ve worked on Bluetooth Low Energy pairing and data transfer to Android, tested reconnections and fixed issues with over-the-air updates. I’ve also worked with Wi-Fi provisioning and MQTT.</p><h3>Storage &amp; Sync</h3><p>I built a circular buffer for readings on external SPI flash. To investigate missing or duplicate readings, I compared timestamps on the device with the history in the app.</p><h3>Beyond the Board</h3><p>I’ve built Android apps with Kotlin and Jetpack Compose and backend APIs with JavaScript and Express.</p>${nav('lab')}${nav('about')}`];
      case 'mail': return ['COMMS TERMINAL', 'Contact Aakash', `<p>Working on a device, a firmware problem or a tool you’d like to build together? Send a message.</p>${link('aakashit13@gmail.com', 'mailto:aakashit13@gmail.com', 'mail')}${link('Akash-pugazh on GitHub', github, 'git')}${link('@akash_pugazh on X', 'https://x.com/akash_pugazh', 'social-x')}${link('LinkedIn', 'https://www.linkedin.com/in/aakash2003', 'linkedin')}${link('@akash.arc__ on Instagram', 'https://www.instagram.com/akash.arc__/', 'instagram')}${link('u/Akash_me on Reddit', 'https://www.reddit.com/user/Akash_me/', 'reddit')}${nav('about')}`];
      case 'map': return ['TACTICAL MAP', 'Circuit Bay', `<p>Select any facility stop to auto-navigate your character there.</p><div class="map-view">${[['work'], ['lab', 'about', 'swarm', 'sound', 'mail'], ['tools']].map(group => `<div>${group.map(k => `<button title="${sites[k].name}" aria-label="Visit ${sites[k].name}" data-travel="${k}">${icon(sites[k].icon)}</button>`).join('')}</div>`).join('')}</div><h3>Waypoints</h3>` + Object.entries(sites).map(([k, v]) => row(v.name, v.task || (k === 'work' ? 'Experience · West island' : k === 'tools' ? 'Firefox extension · East island' : ''), v.icon, 'travel', k)).join('')];
      case 'quest': return ['OBJECTIVES', 'Facility Power Grid', `<p>Restore all three subsystems to bring the research bay online. Each terminal runs a short calibration sequence.</p>${['lab', 'swarm', 'sound'].map(k => row(sites[k].name, sites[k].task, progress.on.includes(k) ? 'done' : 'chip', 'travel', k)).join('')}<h3>Power Cells · ${progress.cells.length} / 6</h3><p>${progress.cells.length === 6 ? 'All six cells recovered. Drone telemetry crew is online.' : 'Recover all six field battery capsules around the facility and bridges to activate the drone crew.'}</p><div class="buttons">${action('Open Map', 'show', 'map', 'map')}</div>`];
      case 'menu': return ['SYSTEM MENU', 'Circuit Bay', nav('about', 'Personnel file · Embedded systems developer') + nav('work', 'Field experience & stack') + row('Projects Archive', 'Browse shipped repositories', 'folder', 'show', 'projects') + nav('mail', 'Email and social channels') + link('2026 Static Archive', archive, 'archive') + row('Power Grid Objectives', 'Three systems and six power cells', 'bolt', 'show', 'quest') + row('Controls & Environment', 'Keybindings, lighting & reset', 'menu', 'show', 'settings')];
      case 'settings': return ['SYSTEM CONFIG', 'Controls & Settings', `<p><strong>WASD / Arrows</strong> · Move (camera-relative)<br><strong>Shift</strong> · Sprint &nbsp; <strong>Space</strong> · Jump<br><strong>Mouse Drag</strong> · Orbit camera &nbsp; <strong>Scroll</strong> · Zoom<br><strong>Click Ground</strong> · Auto-navigate<br><strong>E</strong> · Inspect station &nbsp; <strong>T</strong> · Time of Day<br><strong>R</strong> · Reset camera &nbsp; <strong>M</strong> · Map &nbsp; <strong>P</strong> · Projects</p><div class="buttons">${action('Cycle Lighting', 'tod', 'cycle', 'sun')}${action('Respawn', 'reset', 'home', 'again')}<button class="key" data-show="reset">Clear Progress</button></div>`];
      case 'reset': return ['CONFIRMATION', 'Clear Progress?', `<p>This removes collected power cells and completed subsystem calibrations from this browser.</p>${action('Clear & Restart', 'reset', 'all', 'again')}`];
    }
    return ['CALIBRATION', sites[key.slice(5)].task, '<div class="puzzle"></div>'];
  }

  function show(key, back = false) {
    if (!back && dialog.open && current !== key) historyStack.push(current);
    cleanup?.(); cleanup = null; current = key; release(); stop();
    const [kicker, title, html] = panel(key);
    if (kickerEl) kickerEl.textContent = kicker;
    $('#heading').textContent = title;
    inside.innerHTML = html;
    $('#back').hidden = !historyStack.length;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    $('#close-dialog').focus({ preventScroll: true });
    if (key.startsWith('game-')) challenge(key.slice(5));
    if ($('.preview')) inspect(projects[key]?.[4] || 'board');
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const { show: key, travel: site, reset, tod } = b.dataset;
    if (key) { tone(540, 0.04); show(key); }
    if (site) travel(site);
    if (tod) cycleTod();
    if (reset) {
      if (reset === 'all') { Object.assign(progress, fresh()); score(); }
      stop(); Object.assign(player, { x: 0, z: 1, h: 0, v: 0, started: false });
      dialog.close(); resize();
    }
  });
  $('#close-dialog').onclick = () => dialog.close();
  $('#back').onclick = () => show(historyStack.pop(), true);
  dialog.addEventListener('close', () => { cleanup?.(); cleanup = null; historyStack.length = 0; current = null; release(); last = performance.now(); });
  dialog.onclick = e => { if (e.target === dialog) { const r = dialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close(); } };

  // Hardware inspection bench (WebGL2 ESP32 / HT16K33 / Flash)
  function inspect(type) {
    const slot = $('.preview');
    if (!bay) { slot.innerHTML = '<img src="board.webp" alt="ESP32 development board" width="100%">'; return; }
    const c = viewer?.canvas || document.createElement('canvas');
    if (!viewer) {
      const engine = hardware(c);
      if (!engine) return;
      viewer = { canvas: c, engine };
    }
    slot.append(c); c.tabIndex = 0; c.id = 'inspect';
    c.setAttribute('aria-label', 'Hardware illustration. Rotate with arrow keys or drag.');
    const layer = document.createElement('button');
    layer.className = 'key square'; layer.innerHTML = icon('layers');
    layer.setAttribute('aria-label', 'Separate layers'); layer.ariaPressed = 'false';
    slot.append(layer);
    const { engine } = viewer; engine.load(type);
    let pitch = 0.75, yaw = 0, roll = type === 'matrix' ? -0.33 : 0.64, spread = 0, drag = null;
    function render() {
      const a = Math.cos(roll), b = Math.sin(roll), u = Math.cos(pitch), v = Math.sin(pitch), e = Math.cos(yaw), f = Math.sin(yaw);
      const rotation = [a * e + b * v * f, b * u, b * v * e - a * f, -b * e + a * v * f, a * u, a * v * e + b * f, u * f, -v, u * e];
      engine.draw(rotation, Math.min(c.width, c.height) / (type === 'board' ? 63 + spread * 1.9 : 54 + spread * 2), spread, 0);
    }
    const ob = new ResizeObserver(() => { c.width = c.clientWidth * 2; c.height = c.clientHeight * 2; render(); });
    ob.observe(c);
    c.onpointerdown = e => { drag = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); };
    c.onlostpointercapture = () => { drag = null; };
    c.onpointermove = e => { if (!drag) return; yaw += (e.clientX - drag[0]) * 0.016; pitch -= (e.clientY - drag[1]) * 0.016; drag = [e.clientX, e.clientY]; render(); };
    c.onkeydown = e => {
      if (!e.key.startsWith('Arrow')) return;
      e.preventDefault();
      yaw += e.key === 'ArrowLeft' ? -0.21 : e.key === 'ArrowRight' ? 0.21 : 0;
      pitch += e.key === 'ArrowUp' ? 0.21 : e.key === 'ArrowDown' ? -0.21 : 0;
      render();
    };
    layer.onclick = () => { spread = spread ? 0 : 8; layer.ariaPressed = String(!!spread); render(); };
    let clockTimer;
    if (type === 'matrix') {
      const clock = document.createElement('button');
      clock.className = 'key clock'; clock.title = 'Chennai clock demo'; clock.ariaPressed = 'false'; clock.textContent = 'IST';
      clock.setAttribute('aria-label', 'Chennai clock demo'); slot.append(clock);
      const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      const tick = () => { engine.display(fmt.format(new Date()).replace(':', '')); render(); };
      clock.onclick = () => {
        clock.ariaPressed = String(clock.ariaPressed !== 'true');
        if (clock.ariaPressed === 'true') { tick(); clockTimer = setInterval(tick, 1000); }
        else { clearInterval(clockTimer); engine.display('initials'); render(); }
      };
    }
    cleanup = () => { ob.disconnect(); clearInterval(clockTimer); };
  }

  // Station calibration mini-games
  function challenge(key) {
    const board = $('.puzzle'), timers = [];
    let won = false;
    const later = (fn, t) => timers.push(setTimeout(fn, t));
    cleanup = () => timers.forEach(clearTimeout);
    const result = message => { $('#result').textContent = message; };
    const start = (caption, html) => { board.innerHTML = `<p>${caption}</p>${html}<div id="result" role="status"></div>`; };
    function win() {
      if (won) return; won = true;
      if (!progress.on.includes(key)) progress.on.push(key);
      score(); [440, 554, 659, 880].forEach((n, i) => tone(n, 0.22, i * 0.08));
      const effect = { lab: 'CIRCUIT ONLINE · DISPLAY ACTIVE', swarm: 'SWARM DEPLOYED · DRONE ONLINE', sound: 'SIGNAL LOCKED · AUDIO ONLINE' };
      result(effect[key]);
      board.querySelectorAll('button').forEach(b => (b.disabled = true));
      if (progress.on.length === 3) board.insertAdjacentHTML('beforeend', '<p class="reward">ALL FACILITY SUBSYSTEMS ONLINE</p>');
      board.insertAdjacentHTML('beforeend', '<div class="buttons"><button class="key primary" id="return">Return to Field</button><button class="key" id="replay">Replay</button></div>');
      $('#return').onclick = () => dialog.close();
      $('#replay').onclick = () => show('game-' + key, true);
      $('#return').focus({ preventScroll: true });
      bay?.burst(player.x, player.z);
    }
    if (key === 'lab') {
      start('Rotate the circuit traces to route power from the top left to the bottom right.', '<div class="wires"></div>');
      const bends = [2, 3, 5, 6], rotation = [1, 0, 1, 0, 1, 2, 3, 0, 1];
      if (progress.on.includes('lab')) for (let i = 1; i < 9; i++) rotation[i] = Math.floor(Math.random() * 4);
      const tiles = rotation.map((_, i) => {
        const b = document.createElement('button');
        b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${bends.includes(i) ? 'M12 0v12h12' : 'M0 12h24'}"/></svg>`;
        b.onclick = () => { rotation[i]++; tone(315 + i * 32, 0.05); update(); };
        $('.wires').append(b); return b;
      });
      function update() {
        const ports = tiles.map((b, i) => {
          const dirs = (bends.includes(i) ? [0, 1] : [1, 3]).map(n => (n + rotation[i]) % 4);
          b.classList.remove('lit'); b.firstChild.style.transform = `rotate(${rotation[i] * 90}deg)`;
          b.setAttribute('aria-label', `Tile ${i + 1}: ${dirs.map(n => ['up', 'right', 'down', 'left'][n]).join(' and ')}`);
          return dirs;
        });
        let cell = 0, from = 3, lit = 0;
        while (ports[cell]?.includes(from) && lit < 9) {
          tiles[cell].classList.add('lit'); lit++;
          const to = ports[cell].find(n => n !== from);
          if (cell === 8 && to === 1) { win(); return; }
          if ((to === 1 && cell % 3 === 2) || (to === 3 && cell % 3 === 0)) break;
          from = (to + 2) % 4; cell += [-3, 1, 3, -1][to];
        }
        result(lit ? `${lit} nodes powered` : 'Rotate the first node to engage power.');
      }
      update();
    } else if (key === 'swarm') {
      start('Complete all eight tasks in four turns. Select two agents per turn.', '<div class="agents"></div><div class="buttons"><button class="key primary" id="dispatch">Run Turn</button><button class="key" id="restart">Restart</button></div>');
      const jobs = [3, 3, 2], pair = new Set(); let turn = 0;
      const agents = ['Firmware', 'API', 'Testing'].map((name, i) => {
        const b = document.createElement('button'); b.ariaPressed = 'false';
        b.innerHTML = `${icon(['chip', 'swarm', 'done'][i])}${name}<small></small>`;
        b.onclick = () => {
          if (pair.has(i)) pair.delete(i);
          else if (pair.size < 2) pair.add(i);
          b.ariaPressed = String(pair.has(i)); tone(370 + 90 * i, 0.05); draw();
        };
        $('.agents').append(b); return b;
      });
      function draw() {
        agents.forEach((b, i) => { b.lastChild.textContent = jobs[i] ? `${jobs[i]} left` : 'Done'; b.disabled = !jobs[i]; });
        $('#dispatch').disabled = pair.size !== 2;
        if (jobs.every(n => n === 0)) return win();
        if (Math.max(...jobs) > 4 - turn) {
          result('Queue overloaded · Restart and balance workload.');
          $('#dispatch').disabled = true; agents.forEach(b => (b.disabled = true)); return;
        }
        result(`Turn ${turn + 1}/4 · ${pair.size}/2 agents selected`);
      }
      $('#dispatch').onclick = () => { for (const i of pair) { jobs[i]--; agents[i].ariaPressed = 'false'; } turn++; pair.clear(); tone(620, 0.07); draw(); };
      $('#restart').onclick = () => show('game-swarm', true);
      draw();
    } else {
      start('Observe the sequence of four pulses, then repeat it.', '<div class="pads"></div><div class="buttons"><button id="listen" class="key primary">Play Pattern</button></div>');
      const notes = [262, 330, 392, 523], pattern = notes.map(() => Math.floor(Math.random() * 4));
      let index = 0, waiting = true;
      const pads = notes.map((n, i) => {
        const b = document.createElement('button'); b.textContent = `0${i + 1}`;
        b.style.setProperty('--pad', ['#e0a143', '#4cc9b0', '#7ca7d6', '#d87a6a'][i]);
        $('.pads').append(b);
        b.onclick = () => {
          if (waiting) return;
          flash(i);
          if (i !== pattern[index]) { index = 0; result('Mismatch · Retry from step 1.'); return; }
          index++; if (index === 4) win(); else result(`${index}/4 matched`);
        };
        return b;
      });
      function flash(i) { pads[i].classList.add('flash'); tone(notes[i], 0.25); later(() => pads[i].classList.remove('flash'), 290); }
      $('#listen').onclick = () => {
        waiting = true; index = 0; $('#listen').disabled = true;
        pattern.forEach((n, i) => later(() => { flash(n); result(`Pulse ${i + 1}: channel 0${n + 1}`); }, i * 620));
        later(() => { waiting = false; result('Awaiting input'); $('#listen').disabled = false; $('#listen').textContent = 'Replay Pattern'; }, 2400);
      };
      result('Ready');
    }
  }

  if (!bay) show('menu');
  else if (location.hash) {
    const initial = location.hash.slice(1);
    const alias = { home: '', experience: 'work', contact: 'mail', stack: 'work', flash: 'gg_flash_mgr' };
    const key = Object.hasOwn(alias, initial) ? alias[initial] : initial;
    if (key === 'projects' || Object.hasOwn(sites, key) || Object.hasOwn(projects, key)) {
      enterSimulation();
      show(key);
    }
  }
})();
