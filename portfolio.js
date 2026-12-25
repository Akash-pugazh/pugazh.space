(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const icon = (id, cls = '') => `<svg aria-hidden="true" class="${cls}"><use href="#${id}"/></svg>`;
  const quiet = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = $('#bay'),
    dialog = $('dialog'),
    inside = $('#inside');
  const hudLayer = $('#hud-layer');
  const kickerEl = $('#kicker');
  const github = 'https://github.com/Akash-pugazh';
  const sites = {
    about: { name: 'About Aakash', place: 'South ridge', icon: 'person', x: -2, z: 14, side: -1 },
    work: {
      name: 'UART buffer',
      problem: 'buffer',
      place: 'The overlook',
      icon: 'radio',
      x: -4,
      z: 5,
      side: 1,
    },
    lab: { name: 'Hardware lab', place: 'Keeper’s cottage', icon: 'chip', x: -9, z: -6 },
    sound: { name: 'sfy-cli', place: 'West meadow', icon: 'note', x: 3, z: -13, side: -1 },
    tools: {
      name: 'Reliable delivery',
      problem: 'delivery',
      place: 'The saddle',
      icon: 'globe',
      x: 5,
      z: -21,
      side: 1,
    },
    swarm: { name: 'Agent dispatch', problem: 'agents', place: 'Radio house', icon: 'swarm', x: 13, z: -25 },
    mail: { name: 'Contact Aakash', place: 'Lighthouse', icon: 'mail', x: 7, z: -41 },
  };
  let walk,
    failed = false;
  const mapButton = $('.mast [data-show="map"]');
  function script(src) {
    return new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.onload = resolve;
      el.onerror = reject;
      el.src = src;
      document.head.append(el);
    });
  }
  function unavailable() {
    failed = true;
    canvas.hidden = hudLayer.hidden = mapButton.hidden = true;
    $('#still').hidden = $('#status').hidden = false;
    $('#status').textContent = '3D is unavailable. Projects and puzzles are still open.';
    walk?.release();
    walk = null;
  }
  canvas.addEventListener('webglcontextlost', unavailable);
  async function enter() {
    if (!window.WebGL2RenderingContext || !document.createElement('canvas').getContext('webgl2'))
      return unavailable();
    const timeout = setTimeout(unavailable, 30000);
    try {
      await Promise.all([
        script('three.min.js').then(() => script('assets/vendor/GLTFLoader.min.js')),
        script('horse.js').catch(() => {}),
        ...[
          'coast.js',
          'character.js',
          'field.js',
          'landmarks.js',
          'vegetation.js',
          'world.js',
          'walk.js',
        ].map(script),
      ]);
      const trail = window.makeTrail(),
        bay = await window.makeBay(canvas, trail, quiet, sites);
      if (failed) return;
      walk = window.startWalk(bay, trail, sites, show, footstep, whistle);
      canvas.hidden = hudLayer.hidden = mapButton.hidden = false;
      $('#still').hidden = true;
      if (!dialog.open && document.activeElement === document.body) canvas.focus({ preventScroll: true });
    } catch (error) {
      console.error('Walk unavailable', error);
      unavailable();
    } finally {
      clearTimeout(timeout);
    }
  }
  // Procedural Web Audio (subtle ocean surf ambience + UI cues + footsteps)
  let audio = null,
    ambientGain = null,
    enabled = false;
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
    src.buffer = buf;
    src.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    const lfo = audio.createOscillator();
    const lfoGain = audio.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain).connect(filter.frequency);
    ambientGain = audio.createGain();
    ambientGain.gain.value = 0.0;
    src.connect(filter).connect(ambientGain).connect(audio.destination);
    src.start();
    lfo.start();
  }
  function setAudio(on) {
    enabled = on;
    $('#sound').ariaPressed = String(enabled);
    $('#sound use').setAttribute('href', enabled ? '#audio' : '#mute');
    if (enabled) {
      initAudio();
      if (audio?.state === 'suspended') audio.resume();
      ambientGain?.gain.setTargetAtTime(0.09, audio.currentTime, 0.35);
      tone(520, 0.06);
      tone(780, 0.09, 0.05);
    } else if (ambientGain && audio) {
      ambientGain.gain.setTargetAtTime(0.0, audio.currentTime, 0.25);
    }
  }
  function tone(f = 490, d = 0.07, delay = 0) {
    if (!enabled || !audio) return;
    const t = audio.currentTime + delay;
    const osc = audio.createOscillator(),
      gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.06, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + d + 0.02);
  }
  function whistle() {
    // The explicit call gesture makes a whistle even if the ambient surf is off.
    initAudio();
    if (!audio) return;
    audio.resume();
    const t = audio.currentTime,
      gain = audio.createGain(),
      osc = audio.createOscillator();
    osc.frequency.setValueAtTime(1180, t);
    osc.frequency.exponentialRampToValueAtTime(2040, t + 0.17);
    osc.frequency.exponentialRampToValueAtTime(1540, t + 0.39);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.055, t + 0.054);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.43);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 0.45);
  }
  function footstep(sprint, mounted) {
    if (!enabled || !audio) return;
    const t = audio.currentTime;
    const osc = audio.createOscillator(),
      gain = audio.createGain();
    osc.type = 'triangle';
    if (mounted) tone(148, 0.042, 0.086);
    const stepPitch = sprint ? 115 : 88;
    osc.frequency.setValueAtTime(mounted ? 180 : stepPitch, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.06);
    gain.gain.setValueAtTime(sprint ? 0.05 : 0.032, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 0.08);
  }
  $('#sound').onclick = () => setAudio(!enabled);

  const projects = {
    'open-downloader': [
      'Open Downloader',
      'Python · Windows · FFmpeg',
      'The queue lives on your PC. You can inspect available formats, save a job for later and resume it from the browser. The local server runs on the Python standard library and hands media processing to yt-dlp and FFmpeg.',
      'tools',
      null,
      'A local job queue for video and audio',
      'Dec 2026',
      '<path d="M6 8h32v8H6zM6 24h32v8H6zM6 40h32v8H6zM44 12h8v32h-8m8-16h24m-7-7 7 7-7 7M84 16v24h21V16zM89 32h11"/>',
    ],
    'esp-ht16k33': [
      'HT16K33 driver',
      'C · ESP-IDF · I²C',
      'Displays wired to the same controller can have different segment layouts. I put the ROW and COM pairs in a table so a new board needs a new mapping rather than a driver patch. One 17-byte transfer updates all 128 LEDs.',
      'lab',
      'matrix',
      '128 LEDs in one I²C transfer',
      'Nov 2026',
      [0, 0x399c, 0x4422, 0x7dc2, 0x451c, 0x4500, 0x4500, 0]
        .map((word, j) =>
          Array.from(
            { length: 16 },
            (_, i) =>
              `<circle cx="${11 + i * 6}" cy="${7 + j * 6}" r="1.6" stroke="none" fill="currentColor" opacity="${word & (1 << (15 - i)) ? 1 : 0.27}"/>`,
          ).join(''),
        )
        .join(''),
    ],
    gg_flash_mgr: [
      'GG Flash Manager',
      'C · ESP32 · LittleFS',
      'What happens when the phone goes offline but the ESP32 keeps sampling? The logger appends timestamped records to external SPI flash. The phone reads them back in chunks, and the logger reclaims space from old entries.',
      'lab',
      'flash',
      'A circular log for disconnected devices',
      'Jan 2026',
      '<path d="M9 14h90v28H9zM19 14v28m10 0V14m10 0v28m10 0V14m10 0v28m10 0V14m10 0v28m10 0V14M14 10V5h80v5m-4-4 4 4 4-4"/><path fill="currentColor" d="M31 17h6v22h-6zM41 17h6v22h-6zM51 17h6v22h-6z"/>',
    ],
    'claude-swarm': [
      'Claude Swarm',
      'Shell · tmux · Claude Code',
      'I wanted to see what each agent was doing without switching windows. The plugin opens a team in tmux, assigns roles from a plan or a template and lets me step into any session to check its work.',
      'swarm',
      null,
      'Agent teams in inspectable tmux panes',
      'Mar 2026',
      '<path d="M45 4h20v12H45zM55 16v10M16 36V26h78v10M55 26v10M6 36h20v14H6zM45 36h20v14H45zM84 36h20v14H84zM11 40l3 3-3 3m39-6 3 3-3 3m39-6 3 3-3 3"/>',
    ],
    'sfy-cli': [
      'sfy-cli',
      'Python · Textual · Spotify',
      'A Spotify remote for the terminal. You can switch playback devices, search the library and edit the queue with the keyboard. Album covers become grids of ASCII characters.',
      'sound',
      null,
      'Playback controls and ASCII album art',
      'Mar 2026',
      '<path d="M7 6h96v44H7zM7 15h96M12 10h2m4 0h2M16 24l5 5-5 5m9 0h8M43 28v9m6-14v19m6-15v11m6-16v20m6-13v6m6-11v16m6-18v21m6-17v12m6-9v6"/>',
    ],
  };
  const problems = {
    buffer: ['work', 'A serial receiver with a hard memory limit'],
    beacon: ['lab', 'Restore a 16 × 8 beacon in three RAM writes'],
    delivery: ['tools', 'Handle retries and crashes without duplicate work'],
    agents: ['swarm', 'Schedule a team under a deadline and a budget'],
  };
  function problemName(id) {
    return id === 'beacon' ? 'Beacon repair' : sites[problems[id][0]].name;
  }
  const progressKey = 'headland-solved-v1';
  const solved = new Set();
  sites.lab.station = 'beacon';
  for (const site of Object.values(sites)) {
    site.station ??= site.problem;
    site.solved = () => solved.has(site.station);
  }
  try {
    for (const id of JSON.parse(localStorage.getItem(progressKey) || '[]'))
      if (Object.hasOwn(problems, id)) solved.add(id);
  } catch {
    /* In-memory progress still works in private browsing. */
  }
  const historyStack = [];
  let cleanup = null,
    current = null,
    viewer;
  const row = (name, desc, ico, cmd, value) =>
    `<button class="row" data-${cmd}="${value}">${icon(ico)}<span>${name}${desc ? `<small>${desc}</small>` : ''}</span>${icon('next', 'right')}</button>`;
  const link = (text, url, ico = 'out') =>
    `<a class="row" href="${url}" target="_blank" rel="noopener noreferrer">${icon(ico)}<span>${text}</span>${icon('out', 'right')}</a>`;
  function list(site) {
    return Object.entries(projects)
      .map(([id, [name, , , key, , , date, sketch]], i) =>
        site && key !== site
          ? ''
          : `<button class="project-entry" data-show="${id}">
        <b>0${i + 1}</b><span>${name}<small>${projects[id][5]}</small></span>
        <svg viewBox="0 0 110 56" aria-hidden="true">${sketch}</svg><time>${date}</time></button>`,
      )
      .join('');
  }
  const nav = (key) => row(sites[key].name, sites[key].place, sites[key].icon, 'show', key);
  const bench = () =>
    row('Build a display frame', '16 × 8 editor, I²C bytes and ESP-IDF code', 'chip', 'show', 'bench');
  function panel(key) {
    const id = sites[key]?.problem || (Object.hasOwn(problems, key) ? key : null);
    if (id) {
      const site = problems[id][0],
        { place } = sites[site],
        name = problemName(id);
      let related = list(site);
      if (site === 'lab') related = bench();
      if (site === 'work') related = row('Firmware experience', '', 'radio', 'show', 'experience');
      return [place, name, `<div id="challenge" data-problem="${id}"></div>${related}`];
    }
    if (key === 'sound') return panel('sfy-cli');
    if (projects[key]) {
      const [name, tech, text, site, type] = projects[key];
      return [
        'PROJECT',
        name,
        `<p><strong>${tech}</strong></p>${type ? '<div class="preview"></div>' : ''}<p>${text}</p>${type === 'matrix' ? bench() : ''}${link('View source on GitHub', `${github}/${key}`, 'git')}${site === 'sound' ? '' : nav(site)}`,
      ];
    }
    switch (key) {
      case 'projects':
        return [
          'Aakash Pugazh / Selected work',
          'Projects',
          '<div class="register">' +
            list() +
            '</div>' +
            link('All repositories', `${github}?tab=repositories`, 'git'),
        ];
      case 'problems':
        return [
          'Field problems',
          'Engineering puzzles',
          Object.entries(problems)
            .map(([id, [key, desc]]) =>
              row(
                problemName(id),
                `${sites[key].place} / ${desc}`,
                solved.has(id) ? 'done' : sites[key].icon,
                'show',
                id,
              ),
            )
            .join('') + bench(),
        ];
      case 'about':
        return [
          'CHENNAI, INDIA',
          'Aakash Pugazh',
          `<p>I write C firmware for ESP32 devices. I like getting a prototype onto a real board early, so I can see what happens when the connection drops or the flash fills up.</p><p>Away from the bench, I tinker with keyboards and edit videos in DaVinci Resolve and Premiere Pro.</p>${row('Firmware experience', '', 'radio', 'show', 'experience')}${nav('lab')}${nav('mail')}${link('2026 portfolio', '2026/', 'archive')}`,
        ];
      case 'experience':
        return [
          'EXPERIENCE',
          'Firmware & hardware',
          `<h3>Tracking missing readings</h3><p>I built a circular buffer on external SPI flash. When readings went missing or appeared twice, I compared the timestamps in flash with the history on the phone to trace where the two diverged.</p><h3>Keeping devices connected</h3><p>I tested BLE pairing and reconnection with Android, worked on Wi-Fi provisioning and MQTT, and fixed issues with over-the-air updates.</p><h3>On the bench</h3><p>I use ESP-IDF, GPIO and UART to check my code against real hardware. On the other end of the connection, I’ve built Android apps with Kotlin and Jetpack Compose and APIs with Express.</p>${nav('lab')}${nav('mail')}`,
        ];
      case 'lab':
        return [
          'KEEPER’S COTTAGE',
          'Hardware lab',
          row(
            'Beacon repair',
            'Three writes to restore a lighthouse',
            solved.has('beacon') ? 'done' : 'radio',
            'show',
            'beacon',
          ) +
            bench() +
            row(
              'ESP32 development board',
              'Rotate the board and separate the layers',
              'layers',
              'show',
              'board',
            ) +
            list(key),
        ];
      case 'bench':
        return [
          'HT16K33',
          'Display workbench',
          `<div id="workbench"></div><p>Your frame also appears beside the door of the keeper’s cottage.</p>${link('Driver and wiring notes', `${github}/esp-ht16k33`, 'git')}`,
        ];
      case 'board':
        return [
          'HARDWARE LAB',
          'ESP32 development board',
          `<div class="preview"></div><p>Drag or use the arrow keys to rotate. Separate the layers to see the shield, PCB and headers.</p>${list('lab')}`,
        ];
      case 'mail':
        return [
          'CONTACT',
          'Get in touch',
          link('aakashit13@gmail.com', 'mailto:aakashit13@gmail.com', 'mail') +
            link('GitHub', github, 'git') +
            link('LinkedIn', 'https://www.linkedin.com/in/aakash2003', 'linkedin') +
            link('@akash_pugazh on X', 'https://x.com/akash_pugazh', 'social-x') +
            link('Instagram', 'https://www.instagram.com/akash.arc__/', 'instagram') +
            link('Reddit', 'https://www.reddit.com/user/Akash_me/', 'reddit'),
        ];
      case 'map':
        return [`The headland / ${walk.player.mounted ? 'Horseback' : 'On foot'}`, 'Trail map', ''];
      case 'menu':
        return [
          'Aakash Pugazh',
          'Field guide',
          nav('about') +
            row('Selected projects', '', 'folder', 'show', 'projects') +
            row('Engineering puzzles', '', 'swarm', 'show', 'problems') +
            bench() +
            nav('lab') +
            nav('mail') +
            (walk
              ? `<details><summary>Controls</summary><p>Move with WASD or the arrow keys. Shift runs, Space jumps. Drag to look, scroll to zoom or tap open ground to travel. On a touchscreen, steer with the left thumb.</p><p>H calls the horse, mounts or dismounts. V changes the camera. R recentres it. E opens a nearby stop. M opens the map and P opens projects.</p></details><button class="key" data-reset>Return to ridge</button>`
              : ''),
        ];
      default:
        return [sites[key].place.toUpperCase(), sites[key].name, list(key)];
    }
  }
  function show(key, restore) {
    if (!restore && dialog.open && current !== key) {
      historyStack.push({
        key: current,
        opener: document.activeElement?.dataset.show,
        scroll: dialog.scrollTop,
      });
    }
    cleanup?.();
    cleanup = null;
    current = key;
    walk?.release();
    const [kicker, title, html] = panel(key);
    dialog.dataset.page = key;
    kickerEl.textContent = kicker;
    $('#heading').textContent = title;
    // Only authored panel markup goes through this path. Captured data stays in form fields.
    inside.replaceChildren(document.createRange().createContextualFragment(html));
    $('#back').hidden = !historyStack.length;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    $('#close-dialog').focus({ preventScroll: true });
    if (key === 'map')
      window.trailChart(inside, walk, sites, solved, (x, z, id) => {
        dialog.close();
        walk.travel(x, z, id);
      });
    const challenge = $('#challenge');
    if (challenge) {
      const id = challenge.dataset.problem;
      const mount = id === 'beacon' ? window.mountBeacon : window.mountChallenge;
      mount(challenge, id, () => {
        solved.add(id);
        try {
          localStorage.setItem(progressKey, JSON.stringify([...solved]));
        } catch {}
      });
    }
    if ($('.preview')) inspect(projects[key]?.[4] || 'board');
    if (key === 'bench') window.mountBench($('#workbench'));
    if (restore) {
      dialog.scrollTop = restore.scroll;
      inside.querySelector(`[data-show="${restore.opener}"]`)?.focus({ preventScroll: true });
    }
  }
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.show) show(btn.dataset.show);
    if (btn.dataset.travel) {
      dialog.close();
      walk.go(btn.dataset.travel);
    }
    if (btn.hasAttribute('data-reset')) {
      walk.reset();
      dialog.close();
    }
  });
  $('#close-dialog').onclick = () => dialog.close();
  $('#back').onclick = () => {
    const previous = historyStack.pop();
    if (previous) show(previous.key, previous);
  };
  dialog.addEventListener('close', () => {
    cleanup?.();
    cleanup = null;
    historyStack.length = 0;
    current = null;
    if (walk && !canvas.hidden) canvas.focus();
  });
  dialog.onclick = (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close();
  };
  // Hardware inspection bench (WebGL2 ESP32 / HT16K33 / Flash)
  function inspect(type) {
    const slot = $('.preview');
    const c = viewer?.canvas || document.createElement('canvas');
    if (!viewer) {
      const engine = window.hardware(c);
      if (!engine) {
        if (type === 'board') {
          const photo = new Image();
          photo.src = 'board.webp';
          photo.alt = 'ESP32 development board';
          photo.style.width = '100%';
          slot.append(photo);
        } else slot.hidden = true;
        return;
      }
      viewer = { canvas: c, engine };
    }
    slot.append(c);
    c.tabIndex = 0;
    c.id = 'inspect';
    c.setAttribute('aria-label', 'Hardware illustration. Rotate with arrow keys or drag.');
    const layer = document.createElement('button');
    layer.className = 'key square';
    layer.append(document.createRange().createContextualFragment(icon('layers')));
    layer.setAttribute('aria-label', 'Separate layers');
    layer.ariaPressed = 'false';
    slot.append(layer);
    const { engine } = viewer;
    engine.load(type);
    let pitch = 0.75,
      yaw = 0,
      roll = type === 'matrix' ? -0.33 : 0.64,
      spread = 0,
      drag = null;
    function render() {
      const a = Math.cos(roll),
        b = Math.sin(roll),
        u = Math.cos(pitch),
        v = Math.sin(pitch),
        e = Math.cos(yaw),
        f = Math.sin(yaw);
      const rotation = [
        a * e + b * v * f,
        b * u,
        b * v * e - a * f,
        -b * e + a * v * f,
        a * u,
        a * v * e + b * f,
        u * f,
        -v,
        u * e,
      ];
      engine.draw(
        rotation,
        Math.min(c.width, c.height) / (type === 'board' ? 63 + spread * 1.9 : 54 + spread * 2),
        spread,
        0,
      );
    }
    const ob = new ResizeObserver(() => {
      c.width = c.clientWidth * 2;
      c.height = c.clientHeight * 2;
      render();
    });
    ob.observe(c);
    c.onpointerdown = (e) => {
      drag = [e.clientX, e.clientY];
      c.setPointerCapture(e.pointerId);
    };
    c.onlostpointercapture = () => {
      drag = null;
    };
    c.onpointermove = (e) => {
      if (!drag) return;
      yaw += (e.clientX - drag[0]) * 0.016;
      pitch -= (e.clientY - drag[1]) * 0.016;
      drag = [e.clientX, e.clientY];
      render();
    };
    c.onkeydown = (e) => {
      if (!e.key.startsWith('Arrow')) return;
      e.preventDefault();
      if (e.key === 'ArrowLeft') yaw -= 0.21;
      if (e.key === 'ArrowRight') yaw += 0.21;
      if (e.key === 'ArrowUp') pitch -= 0.21;
      if (e.key === 'ArrowDown') pitch += 0.21;
      render();
    };
    layer.onclick = () => {
      spread = spread ? 0 : 8;
      layer.ariaPressed = String(!!spread);
      render();
    };
    let clockTimer;
    if (type === 'matrix') {
      const clock = document.createElement('button');
      clock.className = 'key clock';
      clock.title = 'Chennai clock demo';
      clock.ariaPressed = 'false';
      clock.textContent = 'IST';
      clock.setAttribute('aria-label', 'Chennai clock demo');
      slot.append(clock);
      const fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      });
      const tick = () => {
        engine.display(fmt.format(new Date()).replace(':', ''));
        render();
      };
      clock.onclick = () => {
        clock.ariaPressed = String(clock.ariaPressed !== 'true');
        if (clock.ariaPressed === 'true') {
          tick();
          clockTimer = setInterval(tick, 1000);
        } else {
          clearInterval(clockTimer);
          engine.display('initials');
          render();
        }
      };
    }
    cleanup = () => {
      ob.disconnect();
      clearInterval(clockTimer);
    };
  }

  enter();

  const initial = location.hash.slice(1);
  const alias = { work: 'experience', contact: 'mail', stack: 'experience', flash: 'gg_flash_mgr' };
  const key = Object.hasOwn(alias, initial) ? alias[initial] : initial;
  if (
    ['projects', 'bench', 'board', 'experience', 'problems'].includes(key) ||
    Object.hasOwn(problems, key) ||
    Object.hasOwn(sites, key) ||
    Object.hasOwn(projects, key)
  )
    show(key);
})();
