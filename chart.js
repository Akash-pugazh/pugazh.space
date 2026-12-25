// The chart samples the same metre grid as the renderer and route planner.
window.trailChart = function trailChart(node, walk, sites, solved, go) {
  const { player, trail } = walk;
  const entries = Object.entries(sites);
  const number = (i) => String(i + 1).padStart(2, '0');
  node.replaceChildren(
    document.createRange().createContextualFragment(`<div class="survey">
    <div class="plot">
      <canvas width="500" height="720" aria-hidden="true"></canvas>
      <svg class="trail-map" viewBox="-24 -56 62.5 90" aria-label="Headland chart. Choose a stop from the list or mark open ground.">
        <path class="track"/><path class="route"/>
        ${entries.map(([id, s], i) => `<g data-stop="${id}" transform="translate(${s.x} ${s.z})"><circle r="3"/><text y="1">${number(i)}</text></g>`).join('')}
        <circle cx="${player.x}" cy="${player.z}" r="1.6" fill="#bf3d21" stroke="#fff" stroke-width=".6"/>
        <circle class="mark" r="2.6" fill="none" stroke="#a33621" stroke-width=".6" visibility="hidden"/>
        <path fill="#102f38" d="M-18 -52l2 7-2-1-2 1z"/><text x="-18" y="-41">N</text>
        <path stroke="#102f38" stroke-width=".55" d="M-20 28v2h10v-2"/><text x="-15" y="27">10 m</text>
      </svg>
    </div>
    <div class="gazetteer">${entries.map(([id, s], i) => `<button data-travel="${id}"><b>${number(i)}</b><span>${s.place}<small>${s.name}${solved.has(s.station) ? ' · Solved' : ''}</small></span></button>`).join('')}</div>
  </div><div class="itinerary"><p role="status">Select a stop or mark open ground on the chart.</p><button class="key primary" hidden></button></div>`),
  );
  const svg = node.querySelector('svg');
  const ctx = node.querySelector('canvas').getContext('2d');
  ctx.fillStyle = '#b7d2ce';
  ctx.fillRect(0, 0, 500, 720);
  const bands = [
    '#ede9cd',
    '#e2e1bf',
    '#d9dcb8',
    '#cdd5af',
    '#c1cba7',
    '#b5c29f',
    '#aab898',
    '#9dac8c',
    '#93a584',
    '#879776',
  ];
  for (let j = 0; j < 720; j += 2)
    for (let i = 0; i < 500; i += 2) {
      const x = i / 8 - 24,
        z = j / 8 - 56;
      const level = trail.height(x, z);
      if (level <= 0) continue;
      ctx.fillStyle = level % 2 < 0.11 ? '#849375' : bands[Math.min(9, Math.floor(level / 2))];
      ctx.fillRect(i, j, 2, 2);
    }
  const line = (points) => 'M' + points.map(({ x, z }) => `${x} ${z}`).join('L');
  svg.querySelector('.track').setAttribute('d', line(entries.map(([, s]) => s)));
  const message = node.querySelector('p'),
    start = node.querySelector('.itinerary button');
  function mark(x, z, key) {
    const route = trail.route(player.x, player.z, x, z);
    const marker = svg.querySelector('.mark');
    marker.setAttribute('cx', x);
    marker.setAttribute('cy', z);
    marker.setAttribute('visibility', 'visible');
    const trace = [player, ...route];
    svg.querySelector('.route').setAttribute('d', route.length ? line(trace) : '');
    start.hidden = !route.length;
    if (!route.length) {
      message.textContent = 'No trail here. Choose open ground.';
      return;
    }
    const metres = route.reduce((d, p, i) => d + Math.hypot(p.x - trace[i].x, p.z - trace[i].z), 0);
    message.textContent = `${sites[key]?.place || 'Waypoint'} · ${Math.ceil(metres)} m`;
    start.textContent = player.mounted ? 'Ride here' : 'Walk here';
    start.onclick = () => go(x, z, key);
  }
  svg.onclick = (event) => {
    const id = event.target.closest('[data-stop]')?.dataset.stop;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    if (id) mark(sites[id].x, sites[id].z, id);
    else mark(p.x, p.y);
  };
};
