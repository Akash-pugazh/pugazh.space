// Short, local field recordings. No autoplay request until a user gesture.
window.makeSoundscape = function makeSoundscape(button, dialog) {
  const clips = new Map(),
    loops = new Map();
  let audio,
    output,
    noise,
    muted = false,
    breaths = 12,
    gust = 7,
    variant = 0;
  let lastStep = 0,
    lastHoof = 0,
    lastMix = -1;
  try {
    muted = localStorage.getItem('headland-muted') === 'true';
  } catch {
    /* session only */
  }
  const names = [
    'surf',
    'wind',
    'whinny',
    'reply',
    'breath',
    'snort',
    'gust',
    ...['grass', 'gravel', 'hoof'].flatMap((k) => [1, 2, 3, 4].map((i) => `${k}${i}`)),
  ];
  const clamp = (n) => Math.max(-1, Math.min(1, n));
  const active = () => audio && !muted && !document.hidden;
  const vary = () => 0.94 + Math.random() * 0.12;
  function play(name, volume, rate = 1, pan = 0, delay = 0, loop = false) {
    const buffer = clips.get(name);
    if (!buffer || !audio || (!loop && !active())) return;
    const source = audio.createBufferSource(),
      gain = audio.createGain(),
      stereo = audio.createStereoPanner();
    source.buffer = buffer;
    source.loop = loop;
    source.playbackRate.value = rate;
    stereo.pan.value = clamp(pan);
    gain.gain.value = volume;
    source.connect(gain).connect(stereo).connect(output);
    source.start(audio.currentTime + delay);
    if (loop) loops.set(name, { gain: gain.gain, pan: stereo.pan });
  }
  async function load(name) {
    try {
      const response = await fetch(`assets/sfx/${name}.mp3`);
      if (!response.ok) return;
      clips.set(name, await audio.decodeAudioData(await response.arrayBuffer()));
      if (name === 'surf' || name === 'wind') play(name, 0.09, 1, 0, 0, true);
    } catch {
      /* A missing recording must never stop navigation. */
    }
  }
  function unlock() {
    if (muted || !window.AudioContext) return;
    if (!audio) {
      try {
        audio = new AudioContext();
      } catch {
        return;
      }
      output = audio.createGain();
      output.gain.value = 0.88;
      output.connect(audio.destination);
      noise = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.35), audio.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      for (const name of names) load(name);
    }
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  }
  function reflect() {
    button.ariaPressed = String(!muted);
    button.querySelector('use').setAttribute('href', muted ? '#mute' : '#audio');
    if (output) output.gain.setTargetAtTime(muted ? 0 : 0.88, audio.currentTime, 0.018);
  }
  reflect();
  button.onclick = () => {
    muted = !muted;
    if (!muted) unlock();
    reflect();
    try {
      localStorage.setItem('headland-muted', String(muted));
    } catch {
      /* optional */
    }
  };
  for (const event of ['pointerdown', 'keydown', 'touchend'])
    document.addEventListener(
      event,
      (e) => {
        if (!button.contains(e.target)) unlock();
      },
      { capture: true, passive: true },
    );
  document.addEventListener('visibilitychange', () => {
    if (!audio) return;
    if (document.hidden) audio.suspend().catch(() => {});
    else if (!muted) unlock();
  });
  // A short filtered noise envelope makes paper, switches and leather sound distinct.
  function rustle(hz, duration, volume, delay = 0, quality = 1) {
    if (!active()) return;
    const t = audio.currentTime + delay;
    const src = audio.createBufferSource(),
      filter = audio.createBiquadFilter(),
      gain = audio.createGain();
    src.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(hz * vary(), t);
    filter.frequency.exponentialRampToValueAtTime(hz * 0.52, t + duration);
    filter.Q.value = quality;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter).connect(gain).connect(output);
    src.start(t);
    src.stop(t + duration);
  }
  const tack = () => {
    rustle(680, 0.31, 0.25, 0, 5);
    rustle(3900, 0.09, 0.11, 0.075, 7);
  };
  function cue(id, strength = 1, surface = 'gravel') {
    if (!active()) return;
    if (id === 'called') {
      // The rider raises the hand before blowing the whistle.
      const t = audio.currentTime + 0.2,
        osc = audio.createOscillator(),
        gain = audio.createGain();
      osc.frequency.setValueAtTime(1140, t);
      osc.frequency.exponentialRampToValueAtTime(2030, t + 0.16);
      osc.frequency.exponentialRampToValueAtTime(1460, t + 0.42);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.054, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
      osc.connect(gain).connect(output);
      osc.start(t);
      osc.stop(t + 0.5);
      rustle(1850, 0.25, 0.042);
      play(Math.random() > 0.5 ? 'reply' : 'whinny', 0.31, vary(), 0, 0.66);
    } else if (id === 'mounted' || id === 'dismounted') {
      tack();
      play('snort', 0.23, vary(), 0.15, 0.18);
      if (id === 'dismounted') play('gravel2', 0.4, 0.92, -0.12, 0.12);
    } else if (id === 'launch') {
      play(`${surface}1`, 0.2 + strength * 0.08, 1.15);
      rustle(1250, 0.23, 0.105);
    } else if (id === 'land') {
      play(`${surface}3`, 0.39 * strength, 0.85, -0.09);
      play(`${surface}2`, 0.23 * strength, 0.93, 0.12, 0.048);
      rustle(240, 0.17, 0.21 * strength);
    } else if (id === 'solved') {
      rustle(650, 0.14, 0.31);
      rustle(3200, 0.18, 0.13, 0.09, 5);
    } else if (id === 'failure') rustle(275, 0.24, 0.33);
    else if (id === 'paper') rustle(2100, 0.24, 0.095);
    else rustle(1450, 0.068, 0.14);
  }
  document.addEventListener('click', (e) => {
    if (button.contains(e.target)) return;
    if (e.target.closest('[data-show], summary, #back, #close-dialog')) cue('paper');
    else if (e.target.closest('button,select,input,[data-stop]')) cue('click');
  });
  function mix() {
    if (!audio) return;
    lastMix = -1;
    if (dialog.open)
      for (const loop of loops.values()) loop.gain.setTargetAtTime(0.036, audio.currentTime, 0.12);
  }
  dialog.addEventListener('close', mix);
  // Phase comes from the actual animation clocks, not a second timer.
  function tick(player, trail, yaw, dt, bootPhase, hoofPhase) {
    const bootPrev = lastStep,
      hoofPrev = lastHoof;
    lastStep = bootPhase;
    lastHoof = hoofPhase;
    if (!active() || !dt || dialog.open) return;
    const passed = (a, b, t, reverse) => {
      if (reverse) [a, b] = [b, a];
      return a > b ? t > a || t <= b : t > a && t <= b;
    };
    const { horse, x, z, speed, mounted, h } = player;
    const d = Math.hypot(horse.x - x, horse.z - z);
    const horsePan =
      clamp(((horse.x - x) * Math.cos(yaw) - (horse.z - z) * Math.sin(yaw)) / Math.max(3, d)) * 0.76;
    const fade = 1 / (1 + d * 0.14);
    if (
      !mounted &&
      !h &&
      player.jump?.stage === 'ground' &&
      Math.max(speed, player.pivot || 0) > 0.4 &&
      (passed(bootPrev, bootPhase, 0.05, player.backing) || passed(bootPrev, bootPhase, 0.55, player.backing))
    ) {
      const surface = trail.pathDistance(x, z) < 1.22 ? 'gravel' : 'grass';
      play(
        `${surface}${(++variant % 4) + 1}`,
        surface === 'grass' ? 0.61 : 0.32,
        vary() * (speed > 3 ? 1.17 : 1),
        bootPhase > 0.5 ? 0.12 : -0.12,
      );
    }
    if (hoofPhase !== undefined && Math.max(horse.speed, horse.pivot || 0) > 0.25) {
      let beats = [0, 0.25, 0.5, 0.75];
      if (horse.speed > 5.4) beats = [0, 0.18, 0.4];
      else if (horse.speed > 2.65) beats = [0, 0.5];
      for (const beat of beats)
        if (passed(hoofPrev, hoofPhase, beat, horse.backing)) {
          play(`hoof${(++variant % 4) + 1}`, 0.49 * fade, vary() * 0.85, horsePan);
          if (beats.length === 2)
            play(`hoof${((variant + 1) % 4) + 1}`, 0.26 * fade, vary(), horsePan, 0.047);
          if (beat === 0 && mounted) rustle(930, 0.21, 0.095, 0.04, 4);
        }
    }
    breaths -= dt;
    gust -= dt;
    if (breaths <= 0 && hoofPhase !== undefined) {
      play(Math.random() < 0.6 ? 'breath' : 'snort', 0.18 * fade, vary(), horsePan);
      breaths = 12 + Math.random() * 19;
    }
    if (gust <= 0) {
      play('gust', 0.09, vary(), Math.random() - 0.5);
      gust = 17 + Math.random() * 18;
    }
    if (audio.currentTime - lastMix < 0.16) return;
    lastMix = audio.currentTime;
    const coast = 1 - Math.min(1, trail.shore(x, z) / 18);
    const wind = loops.get('wind'),
      surf = loops.get('surf');
    surf?.gain.setTargetAtTime(0.1 + 0.21 * coast, lastMix, 0.35);
    surf?.pan.setTargetAtTime((x < 6 ? -0.32 : 0.32) * Math.cos(yaw), lastMix, 0.45);
    wind?.gain.setTargetAtTime(0.09 + trail.height(x, z) * 0.007 + speed * 0.012, lastMix, 0.5);
  }
  function disable() {
    muted = true;
    reflect();
  }
  return { cue, tick, mix, disable };
};
