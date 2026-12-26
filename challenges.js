(() => {
  'use strict';

  const arrivals = [72, 120, 96, 24, 0, 0, 96, 120, 48, 0, 0, 0];
  const blocked = [2, 3];
  const ramLimit = 320;

  function buffer({ ring, batch }) {
    let left = 0,
      lost = 0;
    const trace = arrivals.map((bytes, i) => {
      const incoming = left + bytes;
      const peak = Math.min(ring - 1, incoming);
      lost += incoming - peak;
      left = blocked.includes(i + 1) ? peak : Math.max(0, peak - batch);
      return { peak, lost: incoming - peak, left };
    });
    const ram = ring + batch;
    const peak = Math.max(...trace.map((tick) => tick.peak));
    return { trace, ram, peak, lost, left, ok: ram <= ramLimit && !lost && !left };
  }

  const trials = [
    {
      name: 'Crash mid-write',
      events: [
        ['A', 0],
        ['A', 5],
      ],
      crash: true,
    },
    {
      name: 'Lost reply',
      events: [
        ['A', 0],
        ['A', 5],
      ],
    },
    {
      name: 'Radio delay',
      events: [
        ['A', 0],
        ['A', 45],
      ],
    },
    {
      name: 'New transfer',
      events: [
        ['A', 0],
        ['B', 10],
      ],
    },
  ];

  function delivery({ key, write, ttl }) {
    const runs = trials.map(({ events, crash }) => {
      const receipts = new Map();
      const ledger = new Map(events.map(([id]) => [id, 0]));
      events.forEach(([id, time], attempt) => {
        const token = { boat: 'boat-7', attempt, transfer: id }[key];
        if (receipts.has(token) && time < receipts.get(token)) return;
        const interrupted = crash && attempt === 0;
        // A crash keeps only the first durable write. A single transaction rolls both back.
        if (!interrupted || write === 'credit') ledger.set(id, ledger.get(id) + 1);
        if (!interrupted || write === 'receipt') receipts.set(token, time + ttl);
      });
      const credits = [...ledger.values()];
      return { credits, ok: credits.every((count) => count === 1) };
    });
    return { runs, ok: runs.every((run) => run.ok) };
  }

  const jobs = [
    { id: 'A', name: 'Fetch', needs: [], minutes: [4, 2] },
    { id: 'B', name: 'Depth', needs: ['A'], minutes: [8, 4] },
    { id: 'C', name: 'Tides', needs: ['A'], minutes: [6, 3] },
    { id: 'D', name: 'Contours', needs: ['B'], minutes: [6, 3] },
    { id: 'E', name: 'Verify', needs: ['B', 'C'], minutes: [4, 2] },
    { id: 'F', name: 'Publish', needs: ['D', 'E'], minutes: [4, 2] },
  ];
  const workers = ['Local', 'Cloud'];
  const rates = [1, 3];
  const deadline = 16,
    budget = 41;

  function agents(plan) {
    const timeline = [],
      finish = {},
      chains = {},
      free = [0, 0];
    let cost = 0,
      start = 0;
    while (timeline.length < jobs.length) {
      for (const job of jobs) {
        const worker = plan[job.id];
        if (finish[job.id] || free[worker] > start || !job.needs.every((id) => finish[id] <= start)) continue;
        const duration = job.minutes[worker];
        if (!duration) throw new RangeError(`Missing or invalid agent for ${job.id}`);
        // A job can be held up by its inputs or by the worker's previous task.
        const blocker = timeline.find(
          (t) => t.finish === start && (job.needs.includes(t.id) || t.worker === worker),
        );
        chains[job.id] = blocker ? [...chains[blocker.id], job.id] : [job.id];
        free[worker] = finish[job.id] = start + duration;
        cost += rates[worker] * duration;
        timeline.push({ id: job.id, worker, start, finish: free[worker] });
      }
      start = Math.min(...free.filter((time) => time > start));
    }
    const minutes = Math.max(...free);
    return { timeline, minutes, cost, chain: chains.F, ok: minutes <= deadline && cost <= budget };
  }

  if (typeof module !== 'undefined') module.exports = { buffer, delivery, agents };
  if (typeof window === 'undefined') return;

  function select(name, label, options) {
    return `<label>${label}<select name="${name}">${options
      .map(([value, text]) => `<option value="${value}">${text}</option>`)
      .join('')}</select></label>`;
  }

  function bars(values, max, highlight) {
    return `<div class="samples">${values
      .map(
        (value, i) =>
          `<span role="img" aria-label="Tick ${i + 1}: ${value} bytes" class="${highlight(i) ? 'alert' : ''}">${value}<i style="height:${(42 * value) / max}px"></i>${i + 1}</span>`,
      )
      .join('')}</div>`;
  }

  function bufferReport(result) {
    const { trace, ram, peak, lost, left } = result;
    const notes = [];
    if (ram > ramLimit)
      notes.push(`Over budget by ${ram - ramLimit} B. The drain needs its own scratch space.`);
    if (lost)
      notes.push(
        `Lost ${lost} B, starting at tick ${trace.findIndex((t) => t.lost) + 1}. The ring filled before the drain.`,
      );
    if (left) notes.push(`${left} B still queued at 120 ms. Increase the batch size.`);
    return `<div class="reading">RAM ${ram} B · Peak ${peak} B · Lost ${lost} B · Left ${left} B</div>
      <p>${notes.join(' ') || 'The receiver absorbs both bursts and drains the last bytes on time.'}</p>
      <div class="legend">Peak bytes each tick${lost ? ' · Red marks data loss' : ''}</div>
      ${bars(
        trace.map((t) => t.peak),
        peak,
        (i) => trace[i].lost,
      )}`;
  }

  function deliveryReport({ runs }, plan) {
    const notes = [];
    if (!runs[0].ok && plan.write !== 'atomic')
      notes.push(
        plan.write === 'credit'
          ? 'The credit survived without a receipt. A retry credits A twice.'
          : 'The receipt survived without a credit. It blocks the retry.',
      );
    if (!runs[1].ok) notes.push('The retry used a new key, so the ledger treated A as new.');
    if (!runs[2].ok && runs[1].ok) notes.push('A’s receipt expired before the 45 s replay.');
    if (!runs[3].ok) notes.push('B shares the boat key with A and gets suppressed.');
    return `<div class="reading">${runs.filter((run) => run.ok).length} / ${runs.length} traces passed</div>
      <p>${notes.join(' ') || 'Each transfer was credited once. The receipt and credit survive or roll back together.'}</p>`;
  }

  function scheduleReport({ timeline, minutes, cost, chain }, plan) {
    const notes = [];
    if (minutes > deadline) {
      const hint =
        plan.B === plan.C
          ? 'B and C could start together on different agents.'
          : 'Shorten the critical chain by moving a local task to Cloud.';
      notes.push(`${minutes - deadline} min late. ${hint}`);
    }
    if (cost > budget)
      notes.push(
        `${cost - budget} credits over budget. Try running a Cloud task locally while Cloud is busy.`,
      );
    return `<div class="reading">Finish ${minutes} min · Cost ${cost} credits<br>Critical chain: ${chain.join(' → ')}</div>
      <p>${notes.join(' ') || 'Both branches finish in time for publication, with no double-booking.'}</p>
      <div class="legend">Worker time · 0 to ${minutes} min</div>
      ${workers
        .map(
          (name, i) =>
            `<div class="lane">${name}<div>${timeline
              .filter((t) => t.worker === i)
              .map((t) => {
                const label = `${name} ${t.id}: ${t.start}–${t.finish} min`;
                return `<span title="${label}" role="img" aria-label="${label}" style="left:${(100 * t.start) / minutes}%;width:${(100 * (t.finish - t.start)) / minutes}%">${t.id}</span>`;
              })
              .join('')}</div></div>`,
        )
        .join('')}`;
  }

  const challenges = {
    buffer: {
      brief: `Capture a tide gauge’s UART bursts without losing a byte. Empty the ring by <strong>120 ms</strong> using at most <strong>${ramLimit} B of RAM</strong>.`,
      controls: `<div class="legend">Incoming bytes · 10 ms per tick</div>
        ${bars(arrivals, 120, (i) => blocked.includes(i + 1))}
        <p>Bytes arrive before each drain. Flash writes block drains on ticks 2 and 3. One ring slot stays empty. Each drain copies up to one batch into a separate RAM buffer.</p>
        <div class="settings">
          ${select(
            'ring',
            'Ring allocation',
            [128, 192, 256, 320].map((n) => [n, `${n} B`]),
          )}
          ${select(
            'batch',
            'Batch size',
            [32, 48, 64, 80, 96].map((n) => [n, `${n} B`]),
          )}
        </div>`,
      initial: { ring: 192, batch: 48 },
      solution: { ring: 256, batch: 64 },
      explain:
        'Allocate 256 B to the ring and 64 B to the batch. Tick 1 leaves 8 B. With two blocked drains, the queue reaches 8 + 120 + 96 + 24 = 248 B before drain 4. That fits the 255 usable slots and leaves enough RAM to drain the next burst on time.',
      run: buffer,
      report: bufferReport,
      action: 'Replay bursts',
    },
    delivery: {
      brief:
        'A boat reports fuel transfers over an unreliable radio. Credit <strong>each transfer exactly once</strong> in the port ledger, even if the server crashes.',
      controls: `<table><thead><tr><th>Test</th><th>Packets at time</th><th>Credits</th></tr></thead>
        <tbody>${trials.map((t) => `<tr><th scope="row">${t.name}</th><td>${t.events.map(([id, time]) => `${id} ${time}s`).join(' → ')}</td><td data-credits>—</td></tr>`).join('')}</tbody></table>
        <p>Each test starts fresh. A and B are different transfers from the same boat. Ignore packets with a live receipt for their key. A crash strikes between writes or rolls back an unfinished transaction.</p>
        <div class="settings">
          ${select('key', 'Receipt key', [
            ['attempt', 'Attempt ID'],
            ['boat', 'Boat ID'],
            ['transfer', 'Transfer ID'],
          ])}
          ${select('write', 'Write order', [
            ['credit', 'Credit first'],
            ['receipt', 'Receipt first'],
            ['atomic', 'One transaction'],
          ])}
          ${select(
            'ttl',
            'Keep receipts',
            [10, 30, 60].map((n) => [n, `${n} s`]),
          )}
        </div>`,
      initial: { key: 'transfer', write: 'credit', ttl: 30 },
      solution: { key: 'transfer', write: 'atomic', ttl: 60 },
      explain:
        'Use the transfer ID as the key. Commit the credit and its receipt in one transaction. A retry then finds both or neither. Keep receipts for 60 s to cover the 45 s replay. A longer retry window would require longer retention.',
      run: delivery,
      report: deliveryReport,
      action: 'Run fault tests',
    },
    agents: {
      brief: `Publish a new depth chart in <strong>${deadline} minutes</strong> for at most <strong>${budget} credits</strong>. Assign each task to one of two agents.`,
      controls: `<div class="legend">Run time · Minutes per task</div>
        <table class="dispatch"><thead><tr><th>Task</th><th>After</th><th>Local</th><th>Cloud</th></tr></thead>
        <tbody>${jobs
          .map(
            (job) => `<tr><th scope="row">${job.id} · ${job.name}</th><td>${job.needs.join('+') || '—'}</td>
          ${job.minutes.map((m, i) => `<td><label><input type="radio" name="${job.id}" value="${i}" aria-label="${job.id} ${job.name}, ${workers[i]}, ${m} minutes">${m}</label></td>`).join('')}</tr>`,
          )
          .join('')}</tbody></table>
        <p>Local costs 1 credit per busy minute, Cloud costs 3. Each runs one task at a time. Free agents start the first ready task in letter order once all its inputs finish.</p>`,
      initial: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 },
      solution: { A: 0, B: 1, C: 0, D: 1, E: 0, F: 1 },
      explain:
        'Run A, C and E locally. Put B, D and F on Cloud. After A, the B–D branch takes 7 minutes while C–E takes 10. B finishes before C, so E never waits for B. The critical path A–C–E–F takes 4 + 6 + 4 + 2 = 16 minutes. Cost: 14 + 3 × 9 = 41 credits.',
      run: agents,
      report: scheduleReport,
      action: 'Run schedule',
    },
  };

  window.mountChallenge = (node, key, onSolved) => {
    const spec = challenges[key];
    node.replaceChildren(
      document.createRange()
        .createContextualFragment(`<form class="problem"><p>${spec.brief}</p>${spec.controls}
      <div class="commands"><button type="submit">${spec.action}</button><button type="button" data-restore>Reset</button></div>
      <div role="status" aria-atomic="true"></div>
      <details><summary>Working solution</summary><p>${spec.explain}</p><button type="button" data-apply>Load solution</button></details></form>`),
    );
    const form = node.querySelector('form');
    const status = form.querySelector('[role=status]');
    const credits = form.querySelectorAll('[data-credits]');
    const submit = form.querySelector('[type=submit]');
    let solved = false;

    function clearResult() {
      status.replaceChildren();
      for (const cell of credits) {
        cell.textContent = '—';
        cell.className = '';
      }
    }
    function load(values) {
      for (const [field, value] of Object.entries(values))
        form.elements.namedItem(field).value = String(value);
      clearResult();
      form.querySelector('details').open = false;
    }
    load(spec.initial);
    form.onchange = clearResult;
    form.querySelector('[data-restore]').onclick = () => load(spec.initial);
    form.querySelector('[data-apply]').onclick = () => {
      load(spec.solution);
      submit.focus();
    };
    form.onsubmit = (event) => {
      event.preventDefault();
      const plan = Object.fromEntries(new FormData(form));
      for (const field in spec.initial)
        if (typeof spec.initial[field] === 'number') plan[field] = Number(plan[field]);
      const result = spec.run(plan);
      node.dispatchEvent(new CustomEvent('problem-result', { bubbles: true, detail: result.ok }));
      credits.forEach((cell, i) => {
        const { credits, ok } = result.runs[i];
        cell.textContent = credits.map((n, index) => `${index ? 'B' : 'A'}×${n}`).join(' ');
        cell.className = ok ? '' : 'alert';
      });
      status.replaceChildren(
        document
          .createRange()
          .createContextualFragment(
            `<div class="verdict ${result.ok ? '' : 'alert'}">${result.ok ? 'Solved' : 'Test failed'}</div>${spec.report(result, plan)}`,
          ),
      );
      status.scrollIntoView({ block: 'nearest' });
      if (result.ok && !solved) {
        solved = true;
        onSolved();
      }
    };
  };
})();
