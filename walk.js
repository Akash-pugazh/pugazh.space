// Input and locomotion share one movement path, including touch and map routes.
window.startWalk = function startWalk(bay, trail, sites, show, soundscape) {
  const $ = (s) => document.querySelector(s),
    canvas = $('#bay'),
    dialog = $('dialog');
  const player = { x: 0, z: 18, speed: 0, angle: Math.PI, h: 0, v: 0, whistle: 0 };
  const ride = window.makeRide(player, trail, bay.hasHorse);
  player.horse = ride.horse;
  const motion = window.makeMotion(player, trail, ride, (event, strength) =>
    soundscape.cue(event, strength, trail.pathDistance(player.x, player.z) < 1.22 ? 'gravel' : 'grass'),
  );
  let rideTimer,
    touchTimer,
    orbitHold = 0,
    lastSteer = 0,
    lastForward = 0;
  const holdMs = 480;
  function clearInput() {
    clearTimeout(rideTimer);
    clearTimeout(touchTimer);
    rideTimer = touchTimer = undefined;
  }
  const keys = new Set(),
    stick = $('#stick');
  let drag,
    thumb,
    dx = 0,
    dz = 0,
    last = performance.now(),
    route = [],
    destination,
    pin,
    nearby,
    toastTimer;
  function release() {
    clearInput();
    keys.clear();
    drag = thumb = null;
    dx = dz = lastSteer = lastForward = 0;
    stick.hidden = true;
    last = performance.now();
    motion.stop();
    player.whistle = 0;
    cancel();
  }
  function cancel() {
    route = [];
    destination = pin = null;
  }
  function reset() {
    cancel();
    release();
    Object.assign(player, { x: 0, z: 18, angle: Math.PI, h: 0, v: 0 });
    motion.stop();
    ride.reset();
    orbitHold = 0;
    bay.reset(player);
  }
  function toast(message) {
    const node = $('#toast');
    node.textContent = message;
    node.classList.add('pop');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('pop'), 3300);
  }
  function travel(x, z, key) {
    route = ride.route(x, z);
    destination = route.length ? key : null;
    if (!route.length) toast('Choose a spot on the trail.');
    pin = route.length ? { x, z } : null;
  }
  function horseAction(call = false) {
    if (!bay.hasHorse || dialog.open || canvas.hidden) return;
    if (call) {
      if (player.mounted || player.jump.stage !== 'ground' || player.whistle) return;
      player.whistle = 0.96;
      soundscape.cue('called');
      // Calling an already nearby horse is still a whistle, never a mount.
      if (ride.action !== 'Call horse') return;
    } else if (!['Mount', 'Dismount'].includes(ride.action)) return;
    const action = ride.interact();
    if (!call && action !== 'blocked' && action !== 'airborne') soundscape.cue(action);
    if (action === 'blocked') toast('Move onto open ground.');
    if (action === 'mounted' || action === 'dismounted') {
      player.whistle = 0;
      motion.stop();
      cancel();
      orbitHold = 0;
      bay.chase();
      bay.follow(player.angle, 1);
    }
    hud();
  }
  function jump() {
    if (!dialog.open && !canvas.hidden) motion.jump();
  }
  $('#camera').onclick = bay.cycle;
  $('#cancel-route').onclick = () => {
    cancel();
    motion.stop();
  };
  $('#jump-key').onclick = jump;
  $('#near').onclick = () => {
    if (nearby) show(nearby);
  };
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', release);
  window.addEventListener('keydown', (e) => {
    if (dialog.open || canvas.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === ' ' && e.target.closest('button,a')) return;
    if (key.startsWith('arrow') || key === ' ') e.preventDefault();
    if (e.repeat) return;
    keys.add(key);
    if (key === ' ') jump();
    if (key === 'f') {
      rideTimer = setTimeout(() => {
        rideTimer = undefined;
        horseAction(true);
      }, holdMs);
    }
    if (key === 'v') bay.cycle();
    if (key === 'r') {
      orbitHold = 0;
      bay.reset(player);
    }
    if (key === 'e' && nearby) show(nearby);
    if (key === 'm') show('map');
    if (key === 'p') show('projects');
    if (key === 'q') show('problems');
    if (key === 'escape') {
      e.preventDefault();
      show('menu');
    }
  });
  window.addEventListener('keyup', (e) => {
    const key = e.key.toLowerCase();
    keys.delete(key);
    if (key === 'f' && rideTimer !== undefined) {
      clearTimeout(rideTimer);
      rideTimer = undefined;
      horseAction();
    }
  });
  canvas.onwheel = (e) => {
    e.preventDefault();
    bay.zoom(e.deltaY);
  };
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const point = { id: e.pointerId, x: e.clientX, y: e.clientY, delta: 0 };
    if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.48 && !thumb) {
      thumb = point;
      stick.hidden = false;
      stick.style.left = `${point.x}px`;
      stick.style.top = `${point.y}px`;
      stick.firstElementChild.style.transform = 'none';
    } else if (!drag) {
      drag = point;
      if (e.pointerType === 'touch')
        touchTimer = setTimeout(() => {
          if (drag === point && point.delta <= 5) {
            point.held = true;
            horseAction(true);
          }
        }, holdMs);
    }
  };
  canvas.onpointermove = (e) => {
    if (thumb?.id === e.pointerId) {
      const x = e.clientX - thumb.x,
        z = e.clientY - thumb.y;
      thumb.delta = Math.max(thumb.delta, Math.hypot(x, z));
      const d = Math.max(48, Math.hypot(x, z));
      dx = x / d;
      dz = z / d;
      stick.firstElementChild.style.transform = `translate(${dx * 36}px,${dz * 36}px)`;
    } else if (drag?.id === e.pointerId) {
      const x = e.clientX - drag.x,
        y = e.clientY - drag.y;
      drag.delta += Math.hypot(x, y);
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (drag.delta > 5) {
        bay.orbit(x, y);
        orbitHold = 0.85;
      }
    }
  };
  canvas.onpointerup = (e) => {
    const pointer = thumb?.id === e.pointerId ? thumb : drag;
    if (pointer?.id !== e.pointerId || pointer.delta > 5 || pointer.held) return;
    if (
      e.pointerType === 'touch' &&
      ['Mount', 'Dismount'].includes(ride.action) &&
      bay.onHorse(e.clientX, e.clientY)
    ) {
      horseAction();
      return;
    }
    if (pointer === drag) {
      const p = bay.point(e.clientX, e.clientY);
      if (p) travel(p.x, p.z);
    }
  };
  canvas.onlostpointercapture = (e) => {
    if (thumb?.id === e.pointerId) {
      thumb = null;
      dx = dz = 0;
      stick.hidden = true;
    }
    if (drag?.id === e.pointerId) {
      clearTimeout(touchTimer);
      if (drag.delta > 5) orbitHold = 0.85;
      drag = null;
    }
  };
  const held = (a, b) => Number(keys.has(a) || keys.has(b));
  function axis(value) {
    // Ignore thumb wobble separately on each axis. Pushing straight ahead
    // should stay straight even when the finger is a few pixels off centre.
    return Math.sign(value) * Math.min(1, Math.max(0, (Math.abs(value) - 0.13) / 0.87));
  }
  function intent() {
    if (dialog.open) return null;
    const steer = axis(held('d', 'arrowright') - held('a', 'arrowleft') + dx);
    const forward = axis(held('w', 'arrowup') - held('s', 'arrowdown') - dz);
    // Let an explicit V selection last through the current input. A new
    // direction returns to the familiar chase view, even on a touch stick.
    const turning = Math.sign(steer),
      moving = Math.sign(forward);
    if ((turning && turning !== lastSteer) || (moving && moving !== lastForward)) bay.chase();
    lastSteer = turning;
    lastForward = moving;
    if (steer || forward) cancel();
    else if (route.length) {
      const x = route[0].x - player.x,
        z = route[0].z - player.z;
      if (Math.hypot(x, z) >= 0.001) return { x, z, route: true, sprint: keys.has('shift') };
      route.shift();
      if (!route.length) {
        const key = destination;
        cancel();
        motion.stop();
        if (key) show(key);
      }
      return null;
    }
    return { steer, forward, sprint: keys.has('shift') || Math.hypot(dx, dz) > 0.9 };
  }
  function obstructed({ x, z }) {
    if (pin && ride.contact(x, z)) {
      const blocked = route[0];
      travel(pin.x, pin.z, destination);
      if (blocked.x !== route[0]?.x || blocked.z !== route[0]?.z) return;
    }
    cancel();
    toast('Path blocked. Choose a closer spot.');
  }
  function hud() {
    const dist = (s) => Math.hypot(s.x - player.x, s.z - player.z);
    $('#jump-key').hidden = player.mounted;
    $('#cancel-route').hidden = !pin;
    if (pin) {
      $('#distance').textContent = `${Math.ceil(dist(pin))} m`;
      $('#place').textContent = sites[destination]?.place || 'Waypoint';
    }
    const near = Object.keys(sites).find((k) => dist(sites[k]) < 2.55);
    if (nearby !== near) {
      nearby = near;
      $('#near').hidden = !near;
      if (near) $('#near').textContent = sites[near].name;
    }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.max(0, Math.min(0.1, (now - last) * 0.001));
    last = now;
    if (document.hidden || dialog.open || canvas.hidden) return;
    motion.advance(dt, intent, obstructed);
    player.whistle = Math.max(0, player.whistle - dt);
    orbitHold = Math.max(0, orbitHold - dt);
    if (!drag && !orbitHold) bay.follow(player.angle, dt);
    bay.draw(player, dt);
    soundscape.tick(player, trail, bay.yaw, dt, bay.bootPhase, bay.hoofPhase);
    hud();
  }
  window.addEventListener('resize', bay.resize);
  bay.draw(player, 0);
  hud();
  requestAnimationFrame(frame);
  canvas.dataset.view = 'follow';
  return {
    player,
    release,
    reset,
    travel,
    route: ride.route,
    trail,
    go(key) {
      const s = sites[key];
      travel(s.x, s.z, key);
    },
  };
};
