// k-means walkthrough. All state lives in the variables below, drawing is a pure function of them.
const W = 640, H = 440, CELL = 8;
const COLORS = ["#E69F00", "#56B4E9", "#009E73", "#F0E442", "#0072B2", "#D55E00", "#CC79A7"];

const canvas = document.getElementById("plot");
const ctx = canvas.getContext("2d");
ctx.setTransform(2, 0, 0, 2, 0, 0); // canvas is drawn at 2x for sharpness

const $ = (id) => document.getElementById(id);
const statusEl = $("status");

let points = [];      // {x, y, c}  c = -1 until assigned
let centroids = [];   // {x, y}
let k = 3;
let next = "assign";  // which phase the next Step performs
let iter = 0;
let converged = false;
let dataset = "custom";
let seed = 1;
let timer = null;
let drag = -1;

// Small seeded PRNG so a dataset can be redrawn reproducibly.
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rand = mulberry32(seed);
function gauss() {
  const u = 1 - rand(), v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

function makeBlobs() {
  const centres = [];
  while (centres.length < 3) {
    const c = { x: 90 + rand() * 460, y: 80 + rand() * 280 };
    if (centres.every((o) => d2(o, c) > 160 * 160)) centres.push(c);
  }
  const out = [];
  centres.forEach((c) => {
    for (let i = 0; i < 55; i++) {
      out.push({ x: clamp(c.x + gauss() * 30, 6, W - 6), y: clamp(c.y + gauss() * 30, 6, H - 6), c: -1 });
    }
  });
  return out;
}

function makeMoons() {
  const out = [];
  for (let i = 0; i < 90; i++) {
    const t = Math.PI * rand();
    // upper moon, then the lower one shifted right and flipped
    const up = { x: Math.cos(t), y: Math.sin(t) };
    const low = { x: 1 - Math.cos(t), y: 0.5 - Math.sin(t) };
    for (const p of [up, low]) {
      out.push({
        x: clamp(320 + (p.x - 0.5) * 220 + gauss() * 9, 6, W - 6),
        y: clamp(220 - (p.y - 0.25) * 190 + gauss() * 9, 6, H - 6),
        c: -1,
      });
    }
  }
  return out;
}

function makeUniform() {
  const out = [];
  for (let i = 0; i < 180; i++) out.push({ x: 10 + rand() * (W - 20), y: 10 + rand() * (H - 20), c: -1 });
  return out;
}

function loadDataset(name) {
  stopRun();
  dataset = name;
  if (name === "blobs") points = makeBlobs();
  else if (name === "moons") points = makeMoons();
  else if (name === "uniform") points = makeUniform();
  else points = [];
  initCentroids();
  $("moons-note").hidden = name !== "moons";
  document.querySelectorAll("#datasets button").forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.set === name));
  });
  setStatus(name === "clear" ? "Cleared. Click the plot to add points." : "Dataset loaded. Press Step to begin.");
  draw();
}

function initCentroids() {
  stopRun();
  points.forEach((p) => (p.c = -1));
  iter = 0; next = "assign"; converged = false;
  centroids = [];
  const randomSpot = () => ({ x: 30 + rand() * (W - 60), y: 30 + rand() * (H - 60) });
  if (points.length < k) {
    while (centroids.length < k) centroids.push(randomSpot());
  } else if ($("init").value === "plusplus") {
    const first = points[Math.floor(rand() * points.length)];
    centroids.push({ x: first.x, y: first.y });
    while (centroids.length < k) {
      // pick the next centroid with probability proportional to squared distance from the nearest one
      const dist = points.map((p) => Math.min(...centroids.map((c) => d2(p, c))));
      const total = dist.reduce((a, b) => a + b, 0);
      let r = rand() * total, i = 0;
      while (i < dist.length - 1 && r > dist[i]) { r -= dist[i]; i++; }
      centroids.push({ x: points[i].x, y: points[i].y });
    }
  } else {
    const pool = points.slice();
    while (centroids.length < k) {
      const p = pool.splice(Math.floor(rand() * pool.length), 1)[0];
      centroids.push({ x: p.x, y: p.y });
    }
  }
  draw();
}

function nearest(p) {
  let best = 0, bd = Infinity;
  centroids.forEach((c, i) => {
    const d = d2(p, c);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

function setStatus(text) { statusEl.textContent = text; }

function step() {
  if (converged) return;
  if (!points.length) { setStatus("Add some points first."); stopRun(); return; }
  if (next === "assign") {
    let changed = 0;
    points.forEach((p) => {
      const c = nearest(p);
      if (c !== p.c) { changed++; p.c = c; }
    });
    if (changed === 0) {
      converged = true;
      stopRun();
      setStatus(`Converged after ${iter} steps: assignments stopped changing, so the centroids will not move again.`);
    } else {
      iter++;
      next = "update";
      setStatus(`Assign: each point joins its nearest centroid (${changed} changed).`);
    }
  } else {
    centroids.forEach((c, i) => {
      const mine = points.filter((p) => p.c === i);
      if (!mine.length) return; // empty cluster: leave the centroid where it is
      c.x = mine.reduce((s, p) => s + p.x, 0) / mine.length;
      c.y = mine.reduce((s, p) => s + p.y, 0) / mine.length;
    });
    next = "assign";
    setStatus("Update: each centroid moves to the mean of its points.");
  }
  draw();
}

function stopRun() {
  clearInterval(timer);
  timer = null;
  $("run").textContent = "Run";
}
function toggleRun() {
  if (timer) { stopRun(); return; }
  if (converged) { setStatus(`Already converged after ${iter} steps. Reset centroids to go again.`); return; }
  $("run").textContent = "Pause";
  step();
  if (!converged) timer = setInterval(step, 450);
}

function inertia() {
  let s = 0, n = 0;
  points.forEach((p) => { if (p.c >= 0) { s += d2(p, centroids[p.c]); n++; } });
  return n ? s : null;
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  // nearest-centroid regions on a coarse grid
  for (let y = 0; y < H; y += CELL) {
    for (let x = 0; x < W; x += CELL) {
      ctx.fillStyle = COLORS[nearest({ x: x + CELL / 2, y: y + CELL / 2 })] + "26";
      ctx.fillRect(x, y, CELL, CELL);
    }
  }
  if ($("lines").checked) {
    ctx.lineWidth = 1;
    points.forEach((p) => {
      if (p.c < 0) return;
      ctx.strokeStyle = COLORS[p.c] + "40";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(centroids[p.c].x, centroids[p.c].y);
      ctx.stroke();
    });
  }
  points.forEach((p) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = p.c < 0 ? "#8a949c" : COLORS[p.c];
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();
  });
  centroids.forEach((c, i) => {
    ctx.beginPath();
    ctx.arc(c.x, c.y, 10, 0, Math.PI * 2);
    ctx.fillStyle = COLORS[i];
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#12171c";
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#f2efe6";
    ctx.stroke();
  });
  const sse = inertia();
  $("iter").textContent = iter;
  $("count").textContent = points.length;
  $("inertia").textContent = sse === null ? "-" : Math.round(sse).toLocaleString("en-US");
}

// Pointer handling: grab a centroid if close, otherwise add a point.
function toCanvas(e) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}
canvas.addEventListener("pointerdown", (e) => {
  const p = toCanvas(e);
  const hit = centroids.findIndex((c) => d2(c, p) < 16 * 16);
  if (hit >= 0) {
    drag = hit;
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  stopRun();
  points.push({ x: p.x, y: p.y, c: -1 });
  dataset = "custom";
  document.querySelectorAll("#datasets button").forEach((b) => b.setAttribute("aria-pressed", "false"));
  $("moons-note").hidden = true;
  converged = false; next = "assign";
  setStatus("Point added. Press Step to assign it.");
  draw();
});
canvas.addEventListener("pointermove", (e) => {
  if (drag < 0) return;
  const p = toCanvas(e);
  centroids[drag].x = clamp(p.x, 0, W);
  centroids[drag].y = clamp(p.y, 0, H);
  draw();
});
function endDrag() {
  if (drag < 0) return;
  drag = -1;
  stopRun();
  converged = false; next = "assign";
  setStatus("Centroid moved. Next step re-assigns the points.");
}
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

document.querySelectorAll("#datasets button").forEach((b) => {
  b.addEventListener("click", () => { seed++; rand = mulberry32(seed * 7919); loadDataset(b.dataset.set); });
});
$("shuffle").addEventListener("click", () => {
  if (dataset === "custom" || dataset === "clear") { setStatus("Shuffle redraws Blobs, Moons or Uniform. Pick one first."); return; }
  seed++; rand = mulberry32(seed * 7919);
  loadDataset(dataset);
});
$("k").addEventListener("input", () => {
  k = +$("k").value;
  $("k-out").textContent = k;
  initCentroids();
  setStatus(`k = ${k}. Centroids reset.`);
});
$("init").addEventListener("change", () => { initCentroids(); setStatus("Centroids re-initialised."); });
$("lines").addEventListener("change", draw);
$("step").addEventListener("click", () => { stopRun(); step(); });
$("run").addEventListener("click", toggleRun);
$("reset").addEventListener("click", () => { initCentroids(); setStatus("Centroids reset. Points are unassigned."); });

rand = mulberry32(12345);
loadDataset("blobs");
