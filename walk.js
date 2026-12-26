// Input and locomotion share one movement path, including touch and map routes.
window.startWalk = function startWalk(bay, trail, sites, show, soundscape) {
  const $ = (s) => document.querySelector(s),
    canvas = $('#bay'),
    dialog = $('dialog');
  const player = { x: 0, z: 18, speed: 0, angle: Math.PI, h: 0, v: 0, whistle: 0 };
  const ride = window.makeRide(player, trail, bay.hasHorse);
  player.horse = ride.horse;
  let rideTimer,
    touchTimer,
    steeringYaw,
    orbitHold = 0;
  const holdMs = 480;
  function clearInput() {
    clearTimeout(rideTimer);
    clearTimeout(touchTimer);
    rideTimer = touchTimer = undefined;
    steeringYaw = undefined;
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
    dx = dz = 0;
    stick.hidden = true;
    player.speed = player.whistle = 0;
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
      if (player.mounted || player.h || player.v || player.whistle) return;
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
      cancel();
      steeringYaw = undefined;
      orbitHold = 0;
      bay.follow(player.angle, 1);
    }
    hud();
  }
  function jump() {
    if (!player.mounted && player.h === 0 && !dialog.open) player.v = 4.4;
  }
  $('#camera').onclick = bay.cycle;
  $('#cancel-route').onclick = cancel;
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
    if (key === 'r') bay.reset(player);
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
        orbitHold = 1.15;
        steeringYaw = undefined;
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
      drag = null;
    }
  };
  const held = (a, b) => Number(keys.has(a) || keys.has(b));
  function slide(x, z) {
    const flank = ride.contact(x, z);
    const radius = player.mounted ? 0.47 : 0.29;
    const obstacle = flank || trail.obstacles.find((o) => Math.hypot(x - o.x, z - o.z) < o.r + radius);
    if (obstacle) {
      // Project movement onto the tangent of the obstacle or the horse's flank.
      const nx = (flank ? x : player.x) - obstacle.x,
        nz = (flank ? z : player.z) - obstacle.z;
      const tangent = ((z - player.z) * nx - (x - player.x) * nz) / (nx * nx + nz * nz);
      const a = player.x - nz * tangent,
        b = player.z + nx * tangent;
      if (Math.abs(tangent) > 0.0001 && ride.walkable(a, b)) {
        player.x = a;
        player.z = b;
        return;
      }
    }
    if (Math.abs(x - player.x) > 1e-6 && ride.walkable(x, player.z)) player.x = x;
    else if (Math.abs(z - player.z) > 1e-6 && ride.walkable(player.x, z)) player.z = z;
    else player.speed = 0;
  }
  function step(dt) {
    const sx = held('d', 'arrowright') - held('a', 'arrowleft') + dx;
    const sz = held('s', 'arrowdown') - held('w', 'arrowup') + dz;
    // Lock the movement axes for a held input. Otherwise following a strafe
    // rotates the movement vector again on every frame and sends it in circles.
    const moving = Math.hypot(sx, sz) > 0.09;
    if (!moving || orbitHold > 0) steeringYaw = undefined;
    if (moving) steeringYaw ??= bay.yaw;
    const yaw = steeringYaw ?? bay.yaw;
    let vx = sx * Math.cos(yaw) + sz * Math.sin(yaw);
    let vz = sz * Math.cos(yaw) - sx * Math.sin(yaw);
    if (moving) cancel();
    else if (route.length) {
      vx = route[0].x - player.x;
      vz = route[0].z - player.z;
      if (Math.hypot(vx, vz) < 0.001) {
        route.shift();
        if (!route.length) {
          const key = destination;
          cancel();
          if (key) show(key);
        }
        return;
      }
    } else vx = vz = 0;
    const len = Math.hypot(vx, vz);
    const sprint = keys.has('shift') || Math.hypot(dx, dz) > 0.9;
    let speed = 0;
    if (len && player.mounted && sprint) speed = 8.2;
    else if (len && player.mounted) speed = route.length ? 6.6 : 4.4;
    else if (len && sprint) speed = 4.8;
    else if (len) speed = route.length ? 2.65 : 1.7;
    player.speed += (speed - player.speed) * (1 - Math.exp(-dt * 11));
    if (len) {
      const turn = Math.atan2(vx, vz) - player.angle;
      player.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 16));
      const dist = Math.min(player.speed * dt, len),
        x = player.x + (vx / len) * dist,
        z = player.z + (vz / len) * dist;
      if (ride.walkable(x, z)) {
        player.x = x;
        player.z = z;
      } else if (route.length && ride.contact(x, z)) {
        // A previously clear path can change while the horse is coming to us.
        const blocked = route[0];
        travel(pin.x, pin.z, destination);
        if (route[0]?.x === blocked.x && route[0].z === blocked.z) {
          cancel();
          toast('Path blocked. Choose a closer spot.');
        }
      } else if (route.length) {
        cancel();
        toast('Path blocked. Choose a closer spot.');
      } else slide(x, z);
    }
    const airborne = player.h > 0;
    player.v -= dt * 12;
    player.h = Math.max(0, player.h + player.v * dt);
    if (!player.h) {
      player.v = 0;
      if (airborne) soundscape.cue('land');
    }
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
    const n = Math.ceil(dt / 0.024);
    for (let i = 0; i < n && !dialog.open; i++) {
      step(dt / n);
      ride.step(dt / n);
    }
    player.whistle = Math.max(0, player.whistle - dt);
    orbitHold = Math.max(0, orbitHold - dt);
    if (!drag && !orbitHold && player.speed > 0.15) bay.follow(player.angle, dt);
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
