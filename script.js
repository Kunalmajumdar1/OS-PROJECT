/*  =====================================================
    CPU SCHEDULING VISUALIZER — script.js
    Algorithms: FCFS, SJF (NP), SRTF, Round-Robin,
                Priority (NP), Priority (Preemptive)
    ===================================================== */

// ---- JOB LABELS ----
const JOB_LABELS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// ---- GLOBAL STATE (for re-run) ----
let _lastProcs   = [];   // original process objects after last solve
let _lastAlgo    = '';   // last chosen algorithm
let _lastQuantum = 2;    // last quantum (for RR)

// ---- JOB COLORS ----
const COLORS = [
  '#6366f1','#0ea5e9','#10b981','#f59e0b','#ef4444',
  '#8b5cf6','#ec4899','#14b8a6','#f97316','#84cc16',
];

// ---- ALGO BADGE LABELS ----
const BADGE_MAP = {
  fcfs: 'FCFS',
  sjf:  'SJF',
  srtf: 'SRTF',
  rr:   'RR',
  priority_np: 'P-NP',
  priority_p:  'P-P',
};

// ---- UI WIRING ----
document.getElementById('algorithm-select').addEventListener('change', function () {
  const v = this.value;
  document.getElementById('quantum-group').style.display   = (v === 'rr') ? '' : 'none';
  document.getElementById('priority-group').style.display  = (v === 'priority_np' || v === 'priority_p') ? '' : 'none';
  // Sync active sidebar tab
  document.querySelectorAll('.algo-tab').forEach(t => t.classList.remove('active'));
  const matchTab = document.getElementById('tab-' + v);
  if (matchTab) matchTab.classList.add('active');
});

// ---- SIDEBAR TAB SELECTION ----
function showDonateTab(btn) {
  // Highlight active tab
  document.querySelectorAll('.algo-tab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');

  // Hide input and output panels
  document.getElementById('input-panel').style.display = 'none';
  document.getElementById('output-panel').style.display = 'none';
  
  // Show donate panel
  document.getElementById('donate-panel').style.display = 'block';
}

function selectAlgoTab(btn, algo) {
  // Highlight active tab
  document.querySelectorAll('.algo-tab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');

  // Show normal visualizer, hide donate
  document.getElementById('input-panel').style.display = '';
  document.getElementById('output-panel').style.display = '';
  document.getElementById('donate-panel').style.display = 'none';

  // Sync the dropdown
  const sel = document.getElementById('algorithm-select');
  sel.value = algo;

  // Show/hide extra inputs
  document.getElementById('quantum-group').style.display   = (algo === 'rr') ? '' : 'none';
  document.getElementById('priority-group').style.display  = (algo === 'priority_np' || algo === 'priority_p') ? '' : 'none';

  // Scroll input panel into view on mobile
  document.getElementById('input-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---- MAIN SOLVE ----
function solve() {
  clearError();
  const algo        = document.getElementById('algorithm-select').value;
  const arrivalRaw  = document.getElementById('arrival-input').value.trim();
  const burstRaw    = document.getElementById('burst-input').value.trim();
  const priorityRaw = document.getElementById('priority-input').value.trim();
  const quantumRaw  = document.getElementById('quantum-input').value.trim();

  // Parse inputs
  const arrival  = arrivalRaw.split(/\s+/).map(Number);
  const burst    = burstRaw.split(/\s+/).map(Number);
  const n        = arrival.length;

  if (!arrivalRaw || !burstRaw) { showError('Please enter Arrival and Burst times.'); return; }
  if (arrival.some(isNaN) || burst.some(isNaN)) { showError('Only numeric values allowed.'); return; }
  if (arrival.length !== burst.length) { showError('Arrival and Burst must have the same count.'); return; }
  if (n > 26) { showError('Maximum 26 processes supported.'); return; }

  let priority = [];
  if (algo === 'priority_np' || algo === 'priority_p') {
    priority = priorityRaw.split(/\s+/).map(Number);
    if (!priorityRaw || priority.some(isNaN) || priority.length !== n) {
      showError('Priority values must match the number of processes.'); return;
    }
  }

  let quantum = 2;
  if (algo === 'rr') {
    quantum = parseInt(quantumRaw, 10);
    if (isNaN(quantum) || quantum < 1) { showError('Time quantum must be ≥ 1.'); return; }
  }

  // Build process list
  const procs = [];
  for (let i = 0; i < n; i++) {
    procs.push({
      id: i,
      label: JOB_LABELS[i],
      arrival: arrival[i],
      burst: burst[i],
      priority: priority[i] ?? 0,
      color: COLORS[i % COLORS.length],
    });
  }

  // Run chosen algorithm
  let gantt, results;
  switch (algo) {
    case 'fcfs':        ({ gantt, results } = runFCFS(procs));        break;
    case 'sjf':         ({ gantt, results } = runSJF(procs));         break;
    case 'srtf':        ({ gantt, results } = runSRTF(procs));        break;
    case 'rr':          ({ gantt, results } = runRR(procs, quantum)); break;
    case 'priority_np': ({ gantt, results } = runPriorityNP(procs));  break;
    case 'priority_p':  ({ gantt, results } = runPriorityP(procs));   break;
    default: showError('Unknown algorithm.'); return;
  }

  // Track state for re-run
  _lastProcs   = procs;
  _lastAlgo    = algo;
  _lastQuantum = quantum;

  // Update badge
  document.getElementById('algo-badge').textContent = BADGE_MAP[algo];

  // Render
  renderGantt(gantt);
  renderTable(results);

  document.getElementById('output-placeholder').style.display = 'none';
  document.getElementById('output-result').style.display      = '';
  document.getElementById('rerun-btn').style.display           = '';
}

/* =====================================================
   ALGORITHM IMPLEMENTATIONS
   ===================================================== */

// ---- FCFS ----
function runFCFS(procs) {
  const sorted = [...procs].sort((a, b) => a.arrival - b.arrival || a.id - b.id);
  const gantt  = [];
  let time = 0;

  const results = sorted.map(p => {
    if (time < p.arrival) {
      gantt.push({ label: 'idle', start: time, end: p.arrival, color: null, idle: true });
      time = p.arrival;
    }
    const start  = time;
    const finish = time + p.burst;
    gantt.push({ label: p.label, start, end: finish, color: p.color, idle: false });
    time = finish;
    const tat = finish - p.arrival;
    const wt  = tat - p.burst;
    return { ...p, finish, tat, wt };
  });

  return { gantt, results };
}

// ---- SJF (Non-Preemptive) ----
function runSJF(procs) {
  const gantt = [];
  let time     = 0;
  const done   = new Array(procs.length).fill(false);
  const fin    = {};
  const order  = [];

  while (order.length < procs.length) {
    // Available: arrived and not done
    const avail = procs.filter(p => !done[p.id] && p.arrival <= time);
    if (avail.length === 0) {
      const next = procs.filter(p => !done[p.id]).sort((a,b) => a.arrival - b.arrival)[0];
      gantt.push({ label: 'idle', start: time, end: next.arrival, color: null, idle: true });
      time = next.arrival;
      continue;
    }
    // Pick shortest burst, break ties by arrival, then id
    avail.sort((a,b) => a.burst - b.burst || a.arrival - b.arrival || a.id - b.id);
    const p      = avail[0];
    const finish = time + p.burst;
    gantt.push({ label: p.label, start: time, end: finish, color: p.color, idle: false });
    fin[p.id]   = finish;
    done[p.id]  = true;
    time         = finish;
    order.push(p);
  }

  const results = order.map(p => {
    const finish = fin[p.id];
    const tat    = finish - p.arrival;
    const wt     = tat - p.burst;
    return { ...p, finish, tat, wt };
  });

  return { gantt, results };
}

// ---- SRTF (Preemptive SJF) ----
function runSRTF(procs) {
  const gantt    = [];
  const n        = procs.length;
  const rem      = procs.map(p => p.burst);
  const finish   = new Array(n).fill(0);
  let time       = 0;
  let completed  = 0;
  const total    = procs.reduce((s,p) => s + p.burst, 0);
  const maxTime  = Math.max(...procs.map(p=>p.arrival)) + total + 1;
  let lastLabel  = '';
  let segStart   = 0;

  while (completed < n && time <= maxTime) {
    const avail = procs.filter(p => p.arrival <= time && rem[p.id] > 0);
    if (avail.length === 0) {
      // idle
      if (lastLabel !== 'idle') {
        if (lastLabel !== '') gantt.push({ label: lastLabel, start: segStart, end: time, color: lastColor, idle: lastLabel==='idle' });
        segStart  = time;
        lastLabel = 'idle';
        lastColor = null;
      }
      time++;
      continue;
    }
    avail.sort((a,b) => rem[a.id] - rem[b.id] || a.arrival - b.arrival || a.id - b.id);
    const p = avail[0];

    if (lastLabel !== p.label) {
      if (lastLabel !== '') gantt.push({ label: lastLabel, start: segStart, end: time, color: lastColor, idle: lastLabel==='idle' });
      segStart  = time;
      lastLabel = p.label;
      lastColor = p.color;
    }

    rem[p.id]--;
    time++;

    if (rem[p.id] === 0) {
      finish[p.id] = time;
      completed++;
      gantt.push({ label: p.label, start: segStart, end: time, color: p.color, idle: false });
      lastLabel = '';
      segStart  = time;
    }
  }
  if (lastLabel && lastLabel !== '') {
    gantt.push({ label: lastLabel, start: segStart, end: time, color: lastColor, idle: lastLabel==='idle' });
  }

  const results = procs.map(p => {
    const f   = finish[p.id];
    const tat = f - p.arrival;
    const wt  = tat - p.burst;
    return { ...p, finish: f, tat, wt };
  });

  // Merge consecutive same-label gantt blocks
  const merged = mergeGantt(gantt);
  return { gantt: merged, results };
}

// ---- ROUND ROBIN ----
function runRR(procs, quantum) {
  const gantt   = [];
  const n       = procs.length;
  const rem     = procs.map(p => p.burst);
  const finish  = new Array(n).fill(0);
  const sorted  = [...procs].sort((a,b) => a.arrival - b.arrival || a.id - b.id);
  const queue   = [];
  const inQueue = new Array(n).fill(false);
  let time      = sorted[0].arrival;
  // Enqueue processes that arrive at time 0 (or first arrival)
  sorted.filter(p => p.arrival <= time).forEach(p => { queue.push(p.id); inQueue[p.id] = true; });

  let iterations = 0;
  const maxIter  = procs.reduce((s,p) => s + p.burst, 0) * 2 + 100;

  while (queue.length > 0 && iterations++ < maxIter) {
    const pid = queue.shift();
    const p   = procs[pid];
    if (time < p.arrival) time = p.arrival;

    const run    = Math.min(rem[pid], quantum);
    const start  = time;
    const end    = time + run;
    gantt.push({ label: p.label, start, end, color: p.color, idle: false });
    rem[pid] -= run;
    time      = end;

    // Enqueue newly arrived processes
    sorted.forEach(q => {
      if (!inQueue[q.id] && q.arrival <= time && rem[q.id] > 0) {
        inQueue[q.id] = true;
        queue.push(q.id);
      }
    });

    if (rem[pid] > 0) {
      queue.push(pid);
    } else {
      finish[pid] = time;
    }
  }

  const results = procs.map(p => {
    const f   = finish[p.id];
    const tat = f - p.arrival;
    const wt  = tat - p.burst;
    return { ...p, finish: f, tat, wt };
  });

  return { gantt, results };
}

// ---- PRIORITY (Non-Preemptive) ----
function runPriorityNP(procs) {
  const gantt = [];
  let time     = 0;
  const done   = new Array(procs.length).fill(false);
  const fin    = {};
  const order  = [];

  while (order.length < procs.length) {
    const avail = procs.filter(p => !done[p.id] && p.arrival <= time);
    if (avail.length === 0) {
      const next = procs.filter(p => !done[p.id]).sort((a,b) => a.arrival - b.arrival)[0];
      gantt.push({ label: 'idle', start: time, end: next.arrival, color: null, idle: true });
      time = next.arrival;
      continue;
    }
    avail.sort((a,b) => a.priority - b.priority || a.arrival - b.arrival || a.id - b.id);
    const p      = avail[0];
    const finish = time + p.burst;
    gantt.push({ label: p.label, start: time, end: finish, color: p.color, idle: false });
    fin[p.id]   = finish;
    done[p.id]  = true;
    time         = finish;
    order.push(p);
  }

  const results = order.map(p => {
    const finish = fin[p.id];
    const tat    = finish - p.arrival;
    const wt     = tat - p.burst;
    return { ...p, finish, tat, wt };
  });

  return { gantt, results };
}

// ---- PRIORITY (Preemptive) ----
function runPriorityP(procs) {
  const gantt    = [];
  const n        = procs.length;
  const rem      = procs.map(p => p.burst);
  const finish   = new Array(n).fill(0);
  let time       = 0;
  let completed  = 0;
  const total    = procs.reduce((s,p) => s + p.burst, 0);
  const maxTime  = Math.max(...procs.map(p=>p.arrival)) + total + 1;
  let lastLabel  = '';
  let lastColor  = null;
  let segStart   = 0;

  while (completed < n && time <= maxTime) {
    const avail = procs.filter(p => p.arrival <= time && rem[p.id] > 0);
    if (avail.length === 0) {
      if (lastLabel !== 'idle') {
        if (lastLabel) gantt.push({ label: lastLabel, start: segStart, end: time, color: lastColor, idle: false });
        segStart  = time;
        lastLabel = 'idle';
        lastColor = null;
      }
      time++;
      continue;
    }
    avail.sort((a,b) => a.priority - b.priority || a.arrival - b.arrival || a.id - b.id);
    const p = avail[0];

    if (lastLabel !== p.label) {
      if (lastLabel !== '') gantt.push({ label: lastLabel, start: segStart, end: time, color: lastColor, idle: lastLabel==='idle' });
      segStart  = time;
      lastLabel = p.label;
      lastColor = p.color;
    }

    rem[p.id]--;
    time++;

    if (rem[p.id] === 0) {
      finish[p.id] = time;
      completed++;
      gantt.push({ label: p.label, start: segStart, end: time, color: p.color, idle: false });
      lastLabel = '';
      segStart  = time;
    }
  }
  if (lastLabel && lastLabel !== '') {
    gantt.push({ label: lastLabel, start: segStart, end: time, color: lastColor, idle: lastLabel==='idle' });
  }

  const results = procs.map(p => {
    const f   = finish[p.id];
    const tat = f - p.arrival;
    const wt  = tat - p.burst;
    return { ...p, finish: f, tat, wt };
  });

  return { gantt: mergeGantt(gantt), results };
}

/* =====================================================
   RENDER HELPERS
   ===================================================== */

// Merge consecutive same-label gantt blocks
function mergeGantt(gantt) {
  if (!gantt.length) return gantt;
  const out = [{ ...gantt[0] }];
  for (let i = 1; i < gantt.length; i++) {
    const last = out[out.length - 1];
    const cur  = gantt[i];
    if (cur.label === last.label && cur.start === last.end) {
      last.end = cur.end;
    } else {
      out.push({ ...cur });
    }
  }
  return out;
}

// Render Gantt Chart
function renderGantt(gantt) {
  const barsEl  = document.getElementById('gantt-bars');
  const timesEl = document.getElementById('gantt-times');
  barsEl.innerHTML  = '';
  timesEl.innerHTML = '';

  if (!gantt.length) return;

  const totalTime = gantt[gantt.length - 1].end - gantt[0].start;

  // Scale: minimum 36px per unit, max reasonable size
  const SCALE = Math.max(36, Math.min(64, Math.floor(700 / totalTime)));

  gantt.forEach((block, idx) => {
    const duration = block.end - block.start;
    const width    = duration * SCALE;
    const el       = document.createElement('div');
    el.className   = 'gantt-block' + (block.idle ? ' idle' : '');
    el.style.width = width + 'px';
    el.style.animationDelay = (idx * 0.04) + 's';
    if (!block.idle) el.style.background = block.color;
    el.textContent = block.label === 'idle' ? '' : block.label;
    el.title       = `${block.label} [${block.start} → ${block.end}]`;
    barsEl.appendChild(el);
  });

  // Time markers
  const containerWidth = gantt.reduce((w, b) => w + (b.end - b.start) * SCALE, 0);
  timesEl.style.width  = containerWidth + 'px';

  const timestamps = [...new Set(gantt.flatMap(b => [b.start, b.end]))].sort((a,b)=>a-b);
  timestamps.forEach(t => {
    const offset  = (t - gantt[0].start) * SCALE;
    const marker  = document.createElement('span');
    marker.className = 'gantt-time-marker';
    marker.style.left = offset + 'px';
    marker.textContent = t;
    timesEl.appendChild(marker);
  });
}

// Render Table
function renderTable(results) {
  const tbody = document.getElementById('results-tbody');
  const tfoot = document.getElementById('results-tfoot');
  tbody.innerHTML = '';
  tfoot.innerHTML = '';

  let sumTAT = 0, sumWT = 0;
  const n = results.length;

  // Sort by original process id for display
  const sorted = [...results].sort((a,b) => a.id - b.id);

  sorted.forEach(r => {
    sumTAT += r.tat;
    sumWT  += r.wt;

    const tr = document.createElement('tr');
    tr.dataset.procId = r.id;

    // Determine styling
    const tatCls = r.tat > (sumTAT / n) * 1.5 ? 'cell-warn' : '';
    const wtCls  = r.wt  === 0                  ? 'cell-ok'
                 : r.wt  > (sumWT / n) * 1.5    ? 'cell-warn' : 'cell-highlight';

    tr.innerHTML = `
      <td><span class="job-dot" style="background:${r.color}">${r.label}</span></td>
      <td><input class="cell-input" data-field="arrival" data-id="${r.id}" type="number" value="${r.arrival}" min="0" title="Click to edit arrival time"/></td>
      <td><input class="cell-input" data-field="burst"   data-id="${r.id}" type="number" value="${r.burst}"   min="1" title="Click to edit burst time"/></td>
      <td class="readonly-cell">${r.finish}</td>
      <td class="readonly-cell ${tatCls}">${r.tat}</td>
      <td class="readonly-cell ${wtCls}">${r.wt}</td>
    `;
    tbody.appendChild(tr);
  });

  // Average row
  const avgTAT = (sumTAT / n).toFixed(1);
  const avgWT  = (sumWT  / n).toFixed(1);

  const avgRow = document.createElement('tr');
  avgRow.innerHTML = `
    <td colspan="4" style="text-align:right;">Average</td>
    <td>${sumTAT} / ${n} = ${avgTAT}</td>
    <td>${sumWT} / ${n} = ${avgWT}</td>
  `;
  tfoot.appendChild(avgRow);
}

// ---- RE-RUN FROM EDITED TABLE ----
function reRunFromTable() {
  clearError();

  // Read edited values from table inputs
  const inputs = document.querySelectorAll('#results-tbody .cell-input');
  const edits  = {};
  let hasError = false;

  inputs.forEach(inp => {
    const id    = parseInt(inp.dataset.id, 10);
    const field = inp.dataset.field;
    const val   = parseInt(inp.value, 10);

    if (isNaN(val) || val < 0 || (field === 'burst' && val < 1)) {
      inp.classList.add('cell-input-error');
      hasError = true;
    } else {
      inp.classList.remove('cell-input-error');
    }

    if (!edits[id]) edits[id] = {};
    edits[id][field] = val;
  });

  if (hasError) {
    showError('Invalid values: Arrival ≥ 0 and Burst ≥ 1 required.');
    return;
  }

  // Apply edits to proc list
  const procs = _lastProcs.map(p => ({
    ...p,
    arrival: edits[p.id] ? edits[p.id].arrival : p.arrival,
    burst:   edits[p.id] ? edits[p.id].burst   : p.burst,
  }));

  // Sync edited values back to the input fields
  const newArrivals = procs.map(p => p.arrival).join(' ');
  const newBursts   = procs.map(p => p.burst).join(' ');
  document.getElementById('arrival-input').value = newArrivals;
  document.getElementById('burst-input').value   = newBursts;

  // Re-run algorithm
  let gantt, results;
  switch (_lastAlgo) {
    case 'fcfs':        ({ gantt, results } = runFCFS(procs));              break;
    case 'sjf':         ({ gantt, results } = runSJF(procs));               break;
    case 'srtf':        ({ gantt, results } = runSRTF(procs));              break;
    case 'rr':          ({ gantt, results } = runRR(procs, _lastQuantum));  break;
    case 'priority_np': ({ gantt, results } = runPriorityNP(procs));        break;
    case 'priority_p':  ({ gantt, results } = runPriorityP(procs));         break;
    default: showError('Unknown algorithm.'); return;
  }

  // Update stored state
  _lastProcs = procs;

  renderGantt(gantt);
  renderTable(results);

  // Flash the output panel to signal update
  const panel = document.getElementById('output-result');
  panel.classList.add('rerun-flash');
  setTimeout(() => panel.classList.remove('rerun-flash'), 600);
}

// ---- ERROR HELPERS ----
function showError(msg) {
  document.getElementById('error-msg').textContent = msg;
}
function clearError() {
  document.getElementById('error-msg').textContent = '';
}
