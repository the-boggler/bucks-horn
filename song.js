"use strict";

// Song of Eratosthenes — an interactive pulse model by William Reed Buckley Mower.
// This is an exact finite sieve visualization, not a closed-form gap predictor.

function buildPulseMap(limit) {
  if (!Number.isSafeInteger(limit) || limit < 2) {
    throw new RangeError("The number-line limit must be an integer of at least 2.");
  }
  const strikes = Array.from({ length: limit + 1 }, () => []);
  const primes = [];

  for (let n = 2; n <= limit; n++) {
    if (strikes[n].length) continue;
    primes.push(n);
    // A prime q first adds a new composite mark at q², then ticks by q.
    if (n * n <= limit) {
      for (let position = n * n; position <= limit; position += n) {
        strikes[position].push(n);
      }
    }
  }
  return { limit, primes, strikes };
}

const axisColors = new Map([
  [2, "#81d9f2"], [3, "#bd9af2"], [5, "#ffb078"],
  [7, "#f58fab"], [11, "#f3d77b"], [13, "#8cdeb0"],
]);
const MAX_NUMBER = 1_000_000_000;
const NEARBY_PRIMES = 8;
const state = { start: 2, windowMode: "auto", windowSize: 199, limit: 200, selected: 2, axis: 2, playhead: 2, autoPlaying: true, audioEnabled: false, showAllHoles: false };
const $ = id => document.getElementById(id);
let hornRun = 0;
let audioContext;
let currentMap;

function color(q) { return axisColors.get(q) || "#9ec8ed"; }
function primesThrough(limit) {
  const marked = new Uint8Array(limit + 1);
  const primes = [];
  for (let n = 2; n <= limit; n++) {
    if (marked[n]) continue;
    primes.push(n);
    if (n * n <= limit) for (let multiple = n * n; multiple <= limit; multiple += n) marked[multiple] = 1;
  }
  return primes;
}
function isPrime(n) {
  if (n < 2 || !Number.isSafeInteger(n)) return false;
  if (n === 2) return true;
  if (n % 2 === 0) return false;
  for (let d = 3; d * d <= n; d += 2) if (n % d === 0) return false;
  return true;
}
function previousPrimeBefore(n) { for (let p = n - 1; p >= 2; p--) if (isPrime(p)) return p; }
function buildWindowMap(start, end) {
  const sources = primesThrough(Math.floor(Math.sqrt(end)));
  const strikes = new Map();
  for (let n = start; n <= end; n++) strikes.set(n, []);
  for (const q of sources) {
    for (let n = firstStrike(q, start); n <= end; n += q) strikes.get(n).push(q);
  }
  const primes = [];
  for (let n = start; n <= end; n++) if (n >= 2 && strikes.get(n).length === 0) primes.push(n);
  return { start, limit: end, sources, primes, strikes };
}
function adaptiveWindowEnd(start, target = NEARBY_PRIMES) {
  let width = Math.max(16, Math.ceil(target * Math.log(Math.max(start, 3))));
  let end = Math.min(MAX_NUMBER, start + width - 1);
  let map = buildWindowMap(start, end);
  while (map.primes.length < target && end < MAX_NUMBER) {
    width = Math.ceil(width * 1.5);
    end = Math.min(MAX_NUMBER, start + width - 1);
    map = buildWindowMap(start, end);
  }
  return map.primes.length >= target ? map.primes[target - 1] : end;
}
function hitsAt(map, n) { return map.strikes.get(n) || []; }
function sourceAxes(map, limit) { return map.sources.filter(q => q * q <= limit); }
function firstStrike(q, start) { return Math.max(q * q, Math.ceil(start / q) * q); }
function visibleAxes(map, start, end) {
  const needed = new Set();
  for (let n = start; n <= end; n++) {
    const leastSource = hitsAt(map, n)[0];
    if (leastSource) needed.add(leastSource);
  }
  return [...needed].sort((a, b) => a - b);
}
function scoreHitsAt(map, n) { return map.activeSources ? hitsAt(map, n).filter(q => map.activeSources.has(q)) : hitsAt(map, n); }
function displayedAxes(axes) { return state.showAllHoles || axes.length <= 8 ? axes : [...axes.slice(0, 4), ...axes.slice(-4)]; }
function nextPrimeAfter(n) {
  for (let p = n + 1; Number.isSafeInteger(p); p++) if (isPrime(p)) return p;
  throw new RangeError("The next prime exceeds exact JavaScript number range.");
}
function primeAtOrAfter(n) { return isPrime(n) ? n : nextPrimeAfter(n); }

function combinedSequence(map, start, end) {
  let previousPrime = map.primes.filter(p => p < start).at(-1) || previousPrimeBefore(start);
  return Array.from({ length: end - start + 1 }, (_, i) => {
    const value = start + i;
    const hits = scoreHitsAt(map, value);
    const prime = hits.length === 0;
    const gap = prime && previousPrime ? value - previousPrime : null;
    if (prime) previousPrime = value;
    return { value, hits, prime, gap };
  });
}

function renderHorn(map) {
  const spot = state.selected;
  const end = state.limit;
  const steps = combinedSequence(map, spot, end);
  const notes = visibleAxes(map, state.start, end);
  const shown = displayedAxes(notes);
  $("blowButton").textContent = state.audioEnabled ? "Mute sound" : "Enable sound";
  $("blowButton").setAttribute("aria-pressed", String(state.audioEnabled));
  $("hornNotes").innerHTML = shown.map(q =>
    `<span class="horn-note" data-note="${q}" style="--axis-color:${color(q)}">${q}</span>`
  ).join("") + (shown.length < notes.length ? `<span class="horn-note more-note" data-note="more">+${notes.length - shown.length}</span>` : "");
  $("holeWord").textContent = `Hole word: ${shown.join("")}${shown.length < notes.length ? ` · ${notes.length - shown.length} more holes in the combined score` : ""}`;
  $("hornStatus").textContent = `The score is moving through ${spot}–${end}. ${notes.length} source notes and ${steps.filter(step => step.prime).length} prime openings are in this passage.${state.audioEnabled ? " Sound is on." : " Select Enable sound to hear it."}`;
  $("hornMultiples").innerHTML = steps.map(step =>
    `<span class="horn-multiple ${step.prime ? "open" : "covered"} ${step.hits.length > 1 ? "chord" : ""}" data-horn-value="${step.value}" title="${step.prime ? `Prime opening${step.gap ? ` after gap ${step.gap}` : ""}` : `Strike by ${step.hits.join(", ")}`}"><strong>${step.value}</strong><small>${step.prime ? (step.gap ? `gap ${step.gap}` : "start") : step.hits.join(" + ")}</small></span>`
  ).join("");
}

function renderOverview(map) {
  const squares = sourceAxes(map, state.limit);
  const squareSet = new Set(squares.map(q => q * q));
  $("overviewRange").textContent = `${state.start}–${state.limit}`;
  $("numberOverview").style.gridTemplateColumns = `repeat(${state.windowSize}, minmax(0, 1fr))`;
  $("numberOverview").innerHTML = Array.from({ length: state.windowSize }, (_, i) => {
    const n = state.start + i;
    const hits = scoreHitsAt(map, n);
    return `<span class="overview-bar ${hits.length ? "covered" : "prime"} ${squareSet.has(n) ? "square" : ""} ${n === state.selected ? "selected" : ""}" data-overview-number="${n}" title="${n}: ${hits.length ? `covered by ${hits.join(", ")}` : "prime opening"}"></span>`;
  }).join("");
  $("overviewScrubber").min = state.start;
  $("overviewScrubber").max = state.limit;
  $("overviewScrubber").value = state.selected;
  $("overviewSelected").textContent = state.selected;
  $("overviewSquares").textContent = `New holes: ${squares.filter(q => q * q >= state.start).map(q => `${q} at ${q * q}`).join(" · ") || "none in this view"}`;
}

const noteFrequencies = new Map([[2, 174.61], [3, 220], [5, 261.63], [7, 329.63], [11, 392], [13, 440]]);

function soundChord(context, sources, duration = 0.11) {
  if (!sources.length) return;
  const now = context.currentTime;
  for (const q of sources) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.value = noteFrequencies.get(q) || 440;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14 / Math.sqrt(sources.length), now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.01);
  }
}

function soundPrime(context) {
  const now = context.currentTime;
  for (const [frequency, volume] of [[659.25, 0.075], [1318.5, 0.02]]) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.25);
  }
}

async function toggleSound() {
  if (state.audioEnabled) {
    state.audioEnabled = false;
    $("blowButton").textContent = "Enable sound";
    $("blowButton").setAttribute("aria-pressed", "false");
    return;
  }
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) {
    $("hornStatus").textContent = "Audio is unavailable in this browser; the visual score continues.";
    return;
  }
  try {
    audioContext ||= new AudioContextClass();
    await audioContext.resume();
    state.audioEnabled = true;
    $("blowButton").textContent = "Mute sound";
    $("blowButton").setAttribute("aria-pressed", "true");
    soundChord(audioContext, displayedAxes(visibleAxes(currentMap, state.start, state.limit)), 0.25);
  } catch {
    $("hornStatus").textContent = "Sound could not start; the visual score continues.";
  }
}

function showPlayhead(run) {
  if (run !== hornRun || !state.autoPlaying) return;
  if (state.playhead > state.limit) {
    const previousEnd = state.limit;
    if (previousEnd >= MAX_NUMBER) {
      state.autoPlaying = false;
      $("pauseButton").textContent = "At number limit";
      $("pauseButton").disabled = true;
      $("hornStatus").textContent = `Reached the displayed limit of ${MAX_NUMBER.toLocaleString()}.`;
      return;
    }
    const lastPrime = currentMap.primes.filter(p => p <= previousEnd).at(-1) || previousPrimeBefore(previousEnd + 1);
    state.start = state.windowMode === "auto" ? previousEnd + 1 : Math.max(lastPrime, previousEnd - 20);
    if (state.windowMode !== "auto") state.start = Math.min(state.start, MAX_NUMBER - state.windowSize + 1);
    state.selected = state.start;
    state.playhead = previousEnd + 1;
    render(false);
    return;
  }

  const n = state.playhead;
  const hits = scoreHitsAt(currentMap, n);
  const prime = hits.length === 0;
  const gap = prime && state.lastPrime ? n - state.lastPrime : null;
  if (prime) state.lastPrime = n;
  document.querySelectorAll(".sounding").forEach(el => el.classList.remove("sounding"));
  const chip = $("hornMultiples").querySelector(`[data-horn-value="${n}"]`);
  chip?.classList.add("sounding");
  $("numberOverview").querySelector(`[data-overview-number="${n}"]`)?.classList.add("sounding");
  for (const q of hits) {
    const badge = $("hornNotes").querySelector(`[data-note="${q}"]`) || $("hornNotes").querySelector('[data-note="more"]');
    badge?.classList.add("sounding");
  }
  $("pulseGrid").querySelectorAll(`[data-number="${n}"]`).forEach(el => el.classList.add("sounding"));
  const strip = $("hornMultiples");
  if (chip) strip.scrollLeft = Math.max(0, chip.offsetLeft - strip.offsetWidth / 2);
  const score = $("scoreScroll");
  score.scrollLeft = Math.max(0, 128 + (n - state.start) * 49 - score.clientWidth / 2);
  $("hornStatus").textContent = prime
    ? `${n}: prime chime${gap ? ` after a gap of ${gap}` : " at the start"}.`
    : `${n}: source ${hits.join(" + ")} ${hits.length > 1 ? "form a chord" : "strikes"}.`;
  if (state.audioEnabled && audioContext?.state === "running") {
    if (prime) soundPrime(audioContext);
    else soundChord(audioContext, hits, 0.1);
  }
  state.playhead = n + 1;
  setTimeout(() => showPlayhead(run), 120);
}

function renderGrid(map) {
  const grid = $("pulseGrid");
  const axes = visibleAxes(map, state.start, state.limit);
  const shown = displayedAxes(axes);
  const hidden = axes.filter(q => !shown.includes(q));
  const count = state.limit - state.start + 1;
  grid.style.gridTemplateColumns = `128px repeat(${count}, 46px)`;
  let html = '<div class="grid-label flute-cap">n →</div>';

  for (let n = state.start; n <= state.limit; n++) {
    const prime = hitsAt(map, n).length === 0;
    html += `<button type="button" class="grid-cell number-head selectable ${prime ? "is-prime" : ""} ${n === state.selected ? "selected-column" : ""}" data-number="${n}" aria-label="Inspect ${n}">${n}</button>`;
  }

  for (const q of shown) {
    const axisStyle = `style="--axis-color:${color(q)}"`;
    html += `<button type="button" class="axis-label flute-label ${q === state.axis ? "focused" : ""}" ${axisStyle} data-axis="${q}" aria-label="Inspect source ${q}"><span class="flute-hole">${q}</span><span class="flute-name">q = ${q}</span></button>`;
    for (let n = state.start; n <= state.limit; n++) {
      if (n < q * q || n % q !== 0) {
        html += `<div class="grid-cell axis-cell empty ${n < q * q ? "before-square" : "stream-idle"} ${n === state.selected ? "selected-column" : ""}" ${axisStyle} aria-hidden="true"></div>`;
        continue;
      }
      const fresh = hitsAt(map, n)[0] === q;
      const kind = fresh ? "new closure" : `collision; source ${hitsAt(map, n)[0]} covered ${n} first`;
      html += `<button type="button" class="grid-cell axis-cell selectable ${fresh ? "fresh" : "collision"} ${n === q * q ? "square" : ""} ${n === state.selected ? "selected-column" : ""}" ${axisStyle} data-number="${n}" data-source="${q}" aria-label="Source ${q} strikes ${n}: ${kind}"><span class="mark">${n}</span></button>`;
    }
  }

  if (hidden.length) {
    const hiddenSet = new Set(hidden);
    html += `<div class="grid-label aggregate-label">+${hidden.length} holes</div>`;
    for (let n = state.start; n <= state.limit; n++) {
      const hits = hitsAt(map, n).filter(q => hiddenSet.has(q));
      if (!hits.length) html += '<div class="grid-cell axis-cell empty aggregate-empty" aria-hidden="true"></div>';
      else html += `<button type="button" class="grid-cell axis-cell aggregate-cell selectable" data-number="${n}" aria-label="Additional sources ${hits.join(", ")} strike ${n}"><span class="mark">${hits.join("+")}</span></button>`;
    }
  }

  html += '<div class="grid-label open-label">Open ↓</div>';
  for (let n = state.start; n <= state.limit; n++) {
    const prime = hitsAt(map, n).length === 0;
    html += `<button type="button" class="grid-cell open-cell selectable ${prime ? "is-prime" : "covered"} ${n === state.selected ? "selected-column" : ""}" data-number="${n}" aria-label="${n} is ${prime ? "prime" : "covered"}">${prime ? n : "·"}</button>`;
  }
  html += '<div class="grid-label gap-label">Gap arches</div>';
  html += `<div class="gap-track" style="grid-column:2 / span ${count}">${gapArches(map, state.start, state.limit)}</div>`;
  grid.innerHTML = html;

  grid.querySelectorAll("[data-number]").forEach(button => button.addEventListener("click", () => {
    const n = Number(button.dataset.number);
    state.selected = n;
    state.playhead = n;
    state.axis = button.dataset.source ? Number(button.dataset.source) : (hitsAt(map, n)[0] || n);
    render(true);
  }));
  grid.querySelectorAll("[data-axis]").forEach(button => button.addEventListener("click", () => {
    state.axis = Number(button.dataset.axis);
    state.selected = Math.min(state.limit, Math.max(state.start, state.axis * state.axis));
    state.playhead = state.selected;
    render(true);
  }));
}

function gapArches(map, start, end) {
  const primes = map.primes.filter(p => p >= start && p <= end);
  const width = (end - start + 1) * 46 + (end - start) * 3;
  let drawing = '';
  for (let i = 0; i < primes.length - 1; i++) {
    const left = primes[i], right = primes[i + 1], gap = right - left;
    const x1 = 23 + (left - start) * 49, x2 = 23 + (right - start) * 49;
    const mid = (x1 + x2) / 2, rise = Math.min(55, 16 + gap * 4);
    drawing += `<path d="M${x1} 78 Q${mid} ${78 - 2 * rise} ${x2} 78"/><text x="${mid}" y="${73 - rise}" text-anchor="middle">${gap}</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 88" width="${width}" height="88" role="img" aria-label="Arches labeled by the gaps between consecutive visible primes">${drawing}</svg>`;
}

function renderNumberDetail(map) {
  const n = state.selected;
  const hits = scoreHitsAt(map, n);
  const previous = map.primes.filter(p => p < n).at(-1) || previousPrimeBefore(n);
  const next = map.primes.find(p => p > n) || nextPrimeAfter(n);
  const pair = previous && next
    ? `<p>Between <strong>${previous}</strong> and <strong>${next}</strong>: gap <strong>${next - previous}</strong>, with ${next - previous - 1} covered positions.</p>`
    : previous ? `<p>Previous prime: <strong>${previous}</strong>.</p>` : `<p>First prime on the number line.</p>`;

  if (!hits.length) {
    const previousGap = previous ? `${n - previous} from ${previous}` : "none";
    const nextGap = next ? `${next - n} to ${next}` : "beyond this view";
    $("numberDetail").innerHTML = `<p class="eyebrow">SELECTED POSITION</p><strong class="number-large status-prime">${n}</strong><h3>Prime opening</h3><p>No source pulse reaches ${n}. Its neighboring gaps are <strong>${previousGap}</strong> and <strong>${nextGap}</strong>.</p>`;
    return;
  }
  const owner = hits[0];
  const collisions = hits.slice(1);
  $("numberDetail").innerHTML = `<p class="eyebrow">SELECTED POSITION</p><strong class="number-large status-covered">${n}</strong><h3>Covered position</h3><p>Source <strong>${owner}</strong> makes the first effective closure.${collisions.length ? ` Sources <strong>${collisions.join(", ")}</strong> strike here too, as collisions.` : ""}</p>${pair}`;
}

function renderAxisDetail(map) {
  const q = state.axis;
  if (q * q > state.limit) {
    $("axisDetail").innerHTML = `<p class="eyebrow">SELECTED SOURCE</p><h3 style="color:${color(q)}">q = ${q}</h3><p>This prime's own stream begins at <strong>${q}² = ${q * q}</strong>, beyond the displayed window. Move the flute to that square to hear it enter.</p>`;
    return;
  }
  const prior = map.sources.filter(p => p < q);
  const shown = Math.min(q, 12);
  const packet = Array.from({ length: shown }, (_, i) => q * (q + i + 1));
  const chips = packet.map(n => {
    const earlier = prior.filter(p => n % p === 0);
    const fresh = earlier.length === 0;
    return `<span class="packet-chip ${fresh ? "fresh" : ""} ${n > state.limit ? "beyond" : ""}" title="${fresh ? "New closure" : `Collision with ${earlier.join(", ")}`}">${n}${fresh ? " ●" : " ○"}</span>`;
  }).join("");
  $("axisDetail").innerHTML = `<p class="eyebrow">SELECTED SOURCE</p><h3 style="color:${color(q)}">q = ${q}</h3><p>First new composite strike: <strong>${q}² = ${q * q}</strong>. The first packet after the square has <strong>${q} pulses</strong>, each ${q} steps apart${shown < q ? `; the first ${shown} are shown` : ""}.</p><div class="packet" aria-label="First pulse packet for source ${q}">${chips}</div><p>● new closure · ○ collision with an earlier source. The axis continues after this packet.</p>`;
}

function renderGapNotes(map) {
  const primes = map.primes.filter(p => p >= state.start && p <= state.limit);
  const pairs = primes.slice(0, -1).map((p, i) => ({ left: p, right: primes[i + 1], gap: primes[i + 1] - p }));
  const maxGap = Math.max(1, ...pairs.map(pair => pair.gap));
  $("gapNotes").innerHTML = pairs.map(pair => {
    const active = pair.left < state.selected && state.selected <= pair.right;
    const height = 18 + Math.round(78 * pair.gap / maxGap);
    return `<button type="button" class="gap-note ${active ? "active" : ""}" data-gap-right="${pair.right}" aria-label="Gap ${pair.gap} from ${pair.left} to ${pair.right}"><span class="gap-value">${pair.gap}</span><span class="gap-bar" style="--bar-height:${height}px"></span><span class="gap-pair">${pair.left}–${pair.right}</span></button>`;
  }).join("");
  $("gapNotes").querySelectorAll("[data-gap-right]").forEach(button => button.addEventListener("click", () => {
    state.selected = Number(button.dataset.gapRight);
    state.playhead = state.selected;
    render(true);
  }));
}

function renderStreams(map) {
  const axes = visibleAxes(map, state.start, state.limit);
  const shown = displayedAxes(axes);
  $("sourceStreams").innerHTML = shown.map(q => {
    const fresh = [];
    let echoes = 0;
    for (let n = firstStrike(q, state.start); n <= state.limit; n += q) {
      if (hitsAt(map, n)[0] === q) fresh.push(n);
      else echoes++;
    }
    return `<div class="stream-line"><span class="stream-source" style="--axis-color:${color(q)}">${q}</span><span>${fresh.length ? fresh.join(", ") : "no new closures here"}</span><small>${echoes} collision${echoes === 1 ? "" : "s"}</small></div>`;
  }).join("") + (shown.length < axes.length ? `<div class="stream-line extra-streams">${axes.length - shown.length} additional streams are folded into the +${axes.length - shown.length} holes row above.</div>` : "");
}

function renderMovement(map) {
  const anchor = map.primes.find(p => p >= state.selected) || primeAtOrAfter(state.selected);
  const next = nextPrimeAfter(anchor);
  const gap = next - anchor;
  const nextSource = nextPrimeAfter(Math.floor(Math.sqrt(state.limit)));
  const phases = displayedAxes(visibleAxes(map, state.start, state.limit)).map(q => {
    const multiplier = Math.max(q, Math.ceil(state.start / q));
    return `<span class="phase-chip" style="--axis-color:${color(q)}">${q} × ${multiplier} = ${q * multiplier} (+${q * multiplier - state.start})</span>`;
  }).join("");
  $("movementDetail").innerHTML = `<strong>What moves the flute?</strong> Listening starts at <strong>a = ${state.start}</strong>. Each hole updates its multiplier to meet this point on the score:<div class="phase-list">${phases}</div><div class="movement-gap">Prime anchor ${anchor}${anchor !== state.selected ? ` (first prime at or after ${state.selected})` : ""} → next opening ${next}: the gap slides the viewing window <strong>+${gap}</strong>.</div><div class="phase-formula">Only holes that make a new closure in [a, b] sound. A hole q enters only when q ≤ √b and it strikes at least one position that smaller holes leave open. This passage needs ${visibleAxes(map, state.start, state.limit).length} holes. Collision-only holes are folded away; the prime openings remain exact.</div>`;
  $("advanceButton").textContent = `Advance +${gap} to ${next}`;
  $("advanceButton").disabled = state.windowMode === "auto" ? next > MAX_NUMBER : state.start + gap + state.windowSize - 1 > MAX_NUMBER;
  $("nextSquareButton").textContent = `Jump to ${nextSource}² = ${nextSource * nextSource}`;
  $("nextSquareButton").disabled = state.windowMode === "auto" ? nextSource * nextSource > MAX_NUMBER : nextSource * nextSource - 10 + state.windowSize - 1 > MAX_NUMBER;
}

function render(scrollToSelected = false) {
  hornRun++;
  state.limit = state.windowMode === "auto" ? adaptiveWindowEnd(state.start) : state.start + state.windowSize - 1;
  state.windowSize = state.limit - state.start + 1;
  const map = buildWindowMap(state.start, Math.min(MAX_NUMBER, state.limit + 200));
  currentMap = map;
  const axes = visibleAxes(map, state.start, state.limit);
  map.activeSources = new Set(axes);
  if (state.selected < state.start || state.selected > state.limit) state.selected = state.start;
  if (state.playhead < state.start || state.playhead > state.limit + 1) state.playhead = state.selected;
  state.lastPrime = previousPrimeBefore(state.playhead);
  if (!(map.sources.includes(state.axis) || map.primes.includes(state.axis)) || state.axis > state.limit) state.axis = hitsAt(map, state.selected)[0] || axes[0];
  $("windowStart").value = state.start;
  $("windowStart").max = state.windowMode === "auto" ? MAX_NUMBER : MAX_NUMBER - state.windowSize + 1;
  $("windowSize").value = state.windowMode === "auto" ? "auto" : state.windowSize;
  renderGrid(map);
  renderOverview(map);
  renderHorn(map);
  renderNumberDetail(map);
  renderAxisDetail(map);
  renderGapNotes(map);
  renderStreams(map);
  renderMovement(map);
  $("toggleHolesButton").hidden = axes.length <= 8;
  $("toggleHolesButton").textContent = state.showAllHoles ? "Fold extra holes" : `Show all ${axes.length} holes`;
  $("pauseButton").textContent = state.autoPlaying ? "Pause motion" : "Resume motion";
  $("pauseButton").disabled = !state.autoPlaying && state.limit >= MAX_NUMBER;
  const primeCount = map.primes.filter(p => p >= state.start && p <= state.limit).length;
  $("scoreStats").innerHTML = `<span><strong>${primeCount}</strong> prime openings${state.windowMode === "auto" ? ` (target ${NEARBY_PRIMES})` : ""}</span><span><strong>${state.windowSize - primeCount}</strong> covered positions</span><span><strong>${axes.length}</strong> needed source holes</span><span><strong>${Math.max(0, primeCount - 1)}</strong> complete gap arches</span>`;
  $("nextPrimeButton").disabled = !map.primes.some(p => p > state.selected && p <= state.limit);
  if (scrollToSelected) {
    const scroll = $("scoreScroll");
    const x = 128 + (state.selected - state.start) * 49;
    scroll.scrollTo({ left: Math.max(0, x - scroll.clientWidth * .4), behavior: "smooth" });
  }
  if (state.autoPlaying) {
    const run = hornRun;
    setTimeout(() => showPlayhead(run), 250);
  }
}

if (typeof document !== "undefined") {
  $("blowButton").addEventListener("click", toggleSound);
  $("pauseButton").addEventListener("click", () => {
    state.autoPlaying = !state.autoPlaying;
    hornRun++;
    $("pauseButton").textContent = state.autoPlaying ? "Pause motion" : "Resume motion";
    if (state.autoPlaying) showPlayhead(hornRun);
    else {
      document.querySelectorAll(".sounding").forEach(el => el.classList.remove("sounding"));
      $("hornStatus").textContent = `Paused at ${state.playhead}.`;
    }
  });
  $("toggleHolesButton").addEventListener("click", () => {
    state.showAllHoles = !state.showAllHoles;
    const left = $("scoreScroll").scrollLeft;
    render(false);
    $("scoreScroll").scrollLeft = left;
  });
  $("overviewScrubber").addEventListener("change", event => {
    state.selected = Number(event.target.value);
    state.playhead = state.selected;
    state.axis = hitsAt(currentMap, state.selected)[0] || state.selected;
    render(true);
  });
  $("windowForm").addEventListener("submit", event => {
    event.preventDefault();
    const start = Number($("windowStart").value);
    const choice = $("windowSize").value;
    const size = Number(choice);
    if (!Number.isSafeInteger(start) || start < 2 || start > MAX_NUMBER || (choice !== "auto" && start + size - 1 > MAX_NUMBER)) return;
    state.start = start;
    state.windowMode = choice === "auto" ? "auto" : "fixed";
    if (state.windowMode === "fixed") state.windowSize = size;
    state.selected = start;
    state.playhead = start;
    render(false);
    $("scoreScroll").scrollLeft = 0;
  });
  $("advanceButton").addEventListener("click", () => {
    const map = currentMap;
    const anchor = map.primes.find(p => p >= state.selected) || primeAtOrAfter(state.selected);
    const next = nextPrimeAfter(anchor);
    const gap = next - anchor;
    state.start = Math.max(state.start + gap, next - state.windowSize + 1);
    state.selected = next;
    state.playhead = next;
    render(true);
  });
  $("nextSquareButton").addEventListener("click", () => {
    const q = nextPrimeAfter(Math.floor(Math.sqrt(state.limit)));
    state.start = Math.max(2, q * q - 10);
    state.selected = q * q;
    state.playhead = q * q;
    state.axis = q;
    render(true);
  });
  $("nextPrimeButton").addEventListener("click", () => {
    const next = currentMap.primes.find(p => p > state.selected && p <= state.limit);
    if (next) { state.selected = next; state.playhead = next; render(true); }
  });
  render(false);
}

if (typeof module !== "undefined") module.exports = { buildPulseMap, buildWindowMap, adaptiveWindowEnd, visibleAxes, combinedSequence };
