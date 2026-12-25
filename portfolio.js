(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const icon = (id, cls = '') => `<svg aria-hidden="true" class="${cls}"><use href="#${id}"/></svg>`;
  const quiet = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = $('#bay'),
    dialog = $('dialog'),
    inside = $('#inside');
  const titleScreen = $('#title-screen'),
    hudLayer = $('#hud-layer');
  const kickerEl = $('#kicker');
  const github = 'https://github.com/Akash-pugazh';
  const sites = {
    about: { name: 'About Aakash', place: 'South ridge', icon: 'person', x: -2, z: 14, side: -1 },
    work: { name: 'Engineering experience', place: 'The overlook', icon: 'radio', x: -4, z: 5, side: 1 },
    lab: { name: 'Hardware lab', place: 'Keeper’s cottage', icon: 'chip', x: -9, z: -6 },
    sound: { name: 'Music players', place: 'West meadow', icon: 'note', x: 3, z: -13, side: -1 },
    tools: { name: 'Browser tools', place: 'The saddle', icon: 'globe', x: 5, z: -21, side: 1 },
    swarm: { name: 'Claude Swarm', place: 'Radio house', icon: 'swarm', x: 13, z: -25 },
    mail: { name: 'Contact Aakash', place: 'Lighthouse', icon: 'mail', x: 7, z: -41 },
  };
  let walk,
    loading = false;
  function script(src) {
    return new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.onload = resolve;
      el.onerror = reject;
      el.src = src;
      document.head.append(el);
    });
  }
  const enter = $('#enter-sim');
  function unavailable() {
    canvas.hidden = hudLayer.hidden = enter.hidden = true;
    titleScreen.hidden = false;
    $('#status').textContent = 'The 3D walk is unavailable. You can still browse all projects here.';
    walk?.release();
  }
  if (!window.WebGL2RenderingContext || !document.createElement('canvas').getContext('webgl2')) unavailable();
  canvas.addEventListener('webglcontextlost', unavailable);
  enter.onclick = async () => {
    if (loading) return;
    loading = true;
    enter.disabled = true;
    enter.querySelector('span').textContent = 'Loading the coast…';
    const timeout = setTimeout(unavailable, 30000);
    try {
      await script('three.min.js');
      await Promise.all(
        [
          'assets/vendor/GLTFLoader.min.js',
          'coast.js',
          'character.js',
          'field.js',
          'landmarks.js',
          'vegetation.js',
          'world.js',
          'walk.js',
        ].map(script),
      );
      const trail = window.makeTrail(),
        bay = await window.makeBay(canvas, trail, quiet, sites);
      if (enter.hidden) return;
      walk = window.startWalk(bay, trail, sites, show, footstep);
      canvas.hidden = hudLayer.hidden = false;
      titleScreen.hidden = true;
      if (!dialog.open) canvas.focus({ preventScroll: true });
    } catch (error) {
      console.error('Walk unavailable', error);
      unavailable();
    } finally {
      clearTimeout(timeout);
    }
  };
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
  function footstep(sprint) {
    if (!enabled || !audio) return;
    const t = audio.currentTime;
    const osc = audio.createOscillator(),
      gain = audio.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(sprint ? 115 : 88, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.06);
    gain.gain.setValueAtTime(sprint ? 0.05 : 0.032, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 0.08);
  }
  $('#sound').onclick = () => setAudio(!enabled);

  const projects = {
    'claude-swarm': [
      'Claude Swarm',
      'Claude Code · tmux · Shell',
      'When several Claude Code agents work on the same task, I want to see what each one is doing. This plugin assigns roles and opens the sessions side by side in tmux. I can step into any pane.',
      'swarm',
    ],
    'sfy-cli': [
      'sfy-cli',
      'Python · Textual · Spotify',
      'A keyboard-driven Spotify client for the terminal. I built search, queue management, playback controls and device switching, with album covers rendered as ASCII art.',
      'sound',
    ],
    'esp-ht16k33': [
      'HT16K33 driver',
      'C · ESP-IDF · I²C',
      'Wiring differs from board to board. I moved the segment layout into a table of ROW and COM pairs, so changing displays doesn’t mean patching the driver. One flush writes all 128 LEDs in a single 17-byte transfer.',
      'lab',
      'matrix',
    ],
    'mt-mp3': [
      'mt-mp3',
      'React · Capacitor · Express',
      'The player can start a track before the whole file arrives. I used React and Express for playback and the queue, then connected Android’s media controls through Capacitor.',
      'sound',
    ],
    gg_flash_mgr: [
      'GG Flash Manager',
      'C · ESP32 · LittleFS',
      'What happens when a device keeps logging while the phone is offline? GG Flash Manager appends timestamped records to external SPI flash. The app can read them back in chunks, and the device can reclaim space from old entries.',
      'lab',
      'flash',
    ],
    'open-with-custom-url-firefox': [
      'Open With Custom URL',
      'Firefox · WebExtensions',
      'A context-menu extension that opens a link with a URL prefix you choose. The popup validates the base URL and remembers the setting locally.',
      'tools',
    ],
  };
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
      .filter(([, v]) => !site || v[3] === site)
      .map(([id, [name, desc, , key]]) => row(name, desc, sites[key].icon, 'show', id))
      .join('');
  }
  const nav = (key) => row(sites[key].name, sites[key].place, sites[key].icon, 'show', key);
  const bench = () =>
    row('Build a display frame', '16 × 8 editor, I²C bytes and ESP-IDF code', 'chip', 'show', 'bench');
  function map() {
    const { x, z } = walk.player;
    const path = Object.values(sites)
      .map((s) => `${s.x},${s.z}`)
      .join(' ');
    const points = Object.values(sites)
      .map(
        (s, i) =>
          `<g transform="translate(${s.x} ${s.z})"><circle r="2.3" fill="#efce97"/><text y="1" font-size="3.1" fill="#181c16" text-anchor="middle">${i + 1}</text></g>`,
      )
      .join('');
    const chart = `<svg class="trail-map" aria-hidden="true" viewBox="-35 -55 72 83" stroke="none">
      <path fill="#374238" d="M-7 27L-11 19 -8 9 -13 0 -20 -12 -14 -19 -2 -23 0 -28 -3 -37 0 -48 6 -53 15 -50 20 -42 22 -30 30 -20 26 0 30 17 22 27Z"/>
      <polyline points="${path}" fill="none" stroke="#cbbb94" stroke-dasharray=".8 1" stroke-width=".4"/>
      ${points}<circle cx="${x}" cy="${z}" r="1.7" fill="white" stroke="#27261f" stroke-width=".65"/>
    </svg>`;
    return (
      `${chart}<p>The white dot marks your position. Pick a stop to walk there, or use WASD to take over.</p>` +
      Object.entries(sites)
        .map(([key, s], i) => row(`${i + 1}. ${s.place}`, s.name, s.icon, 'travel', key))
        .join('')
    );
  }
  function panel(key) {
    if (projects[key]) {
      const [name, tech, text, site, type] = projects[key];
      return [
        'PROJECT',
        name,
        `<p><strong>${tech}</strong></p>${type ? '<div class="preview"></div>' : ''}<p>${text}</p>${type === 'matrix' ? bench() : ''}${link('View source on GitHub', `${github}/${key}`, 'git')}${nav(site)}`,
      ];
    }
    switch (key) {
      case 'projects':
        return [
          'AAKASH PUGAZH',
          'Projects',
          list('lab') +
            bench() +
            list('swarm') +
            list('sound') +
            list('tools') +
            link('All repositories', `${github}?tab=repositories`, 'git'),
        ];
      case 'about':
        return [
          'CHENNAI, INDIA',
          'Aakash Pugazh',
          `<p>I write C firmware for ESP32 devices. I like getting a prototype onto a real board early, so I can see what happens when the connection drops or the flash fills up.</p><p>Away from the bench, I tinker with keyboards and edit videos in DaVinci Resolve and Premiere Pro.</p>${nav('work')}${nav('lab')}${nav('mail')}${link('2026 portfolio', '2026/', 'archive')}`,
        ];
      case 'work':
        return [
          'EXPERIENCE',
          'Firmware & hardware',
          `<h3>Tracking missing readings</h3><p>I built a circular buffer on external SPI flash. When readings went missing or appeared twice, I compared the timestamps in flash with the history on the phone to trace where the two diverged.</p><h3>Keeping devices connected</h3><p>I tested BLE pairing and reconnection with Android, worked on Wi-Fi provisioning and MQTT, and fixed issues with over-the-air updates.</p><h3>On the bench</h3><p>I use ESP-IDF, GPIO and UART to check my code against real hardware. On the other end of the connection, I’ve built Android apps with Kotlin and Jetpack Compose and APIs with Express.</p>${nav('lab')}${nav('mail')}`,
        ];
      case 'lab':
        return [
          'KEEPER’S COTTAGE',
          'Hardware lab',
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
        return ['THE HEADLAND', 'Trail map', map()];
      case 'menu':
        return [
          'THE HEADLAND',
          'Paused',
          row('Trail map', 'Walk to a landmark', 'map', 'show', 'map') +
            row('Projects', '', 'folder', 'show', 'projects') +
            nav('about') +
            nav('mail') +
            `${bench()}<h3>Controls</h3><p>WASD or arrows to walk, Shift to run, Space to jump. Drag to look, scroll to zoom, click the ground to walk. On touch, move with your left thumb and look with your right.</p><p>E to inspect · R to centre the camera · M for map · P for projects · Esc for menu</p><div class="buttons"><button class="key" data-reset>Back to ridge</button><button class="key" data-title>Title screen</button></div>`,
        ];
      default:
        return [sites[key].place.toUpperCase(), sites[key].name, list(key)];
    }
  }
  function show(key, back = false) {
    if (!back && dialog.open && current !== key) historyStack.push(current);
    cleanup?.();
    cleanup = null;
    current = key;
    walk?.release();
    const [kicker, title, html] = panel(key);
    kickerEl.textContent = kicker;
    $('#heading').textContent = title;
    // Only authored panel markup goes through this path. Captured data stays in form fields.
    inside.replaceChildren(document.createRange().createContextualFragment(html));
    $('#back').hidden = !historyStack.length;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    $('#close-dialog').focus({ preventScroll: true });
    if ($('.preview')) inspect(projects[key]?.[4] || 'board');
    if (key === 'bench') window.mountBench($('#workbench'));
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
    if (btn.hasAttribute('data-title')) location.assign(location.pathname);
  });
  $('#close-dialog').onclick = () => dialog.close();
  $('#back').onclick = () => show(historyStack.pop(), true);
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

  const initial = location.hash.slice(1);
  const alias = { experience: 'work', contact: 'mail', stack: 'work', flash: 'gg_flash_mgr' };
  const key = Object.hasOwn(alias, initial) ? alias[initial] : initial;
  if (
    ['projects', 'bench', 'board'].includes(key) ||
    Object.hasOwn(sites, key) ||
    Object.hasOwn(projects, key)
  )
    show(key);
})();
