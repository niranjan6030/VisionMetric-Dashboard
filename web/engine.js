/* ------------------------------------------------------------------
   The engine: operators over raw pixel buffers, kept free of anything
   to do with the page. Same split as the Python version — camera.py
   feeds detector.py, benchmark.py times it, app.py only draws.
   ------------------------------------------------------------------ */

const Operators = {
  passthrough: {
    label: "Passthrough",
    run(src, dst) { dst.data.set(src.data); },
  },

  greyscale: {
    label: "Greyscale",
    run(src, dst) {
      const s = src.data, d = dst.data;
      for (let i = 0; i < s.length; i += 4) {
        // Rec. 709 luma — matching perceived brightness, not a flat average.
        const y = (s[i] * 0.2126 + s[i + 1] * 0.7152 + s[i + 2] * 0.0722) | 0;
        d[i] = d[i + 1] = d[i + 2] = y;
        d[i + 3] = 255;
      }
    },
  },

  sobel: {
    label: "Sobel edges",
    run(src, dst, w, h) {
      const s = src.data, d = dst.data;
      // Luma first, so the convolution reads one channel instead of three.
      const g = new Uint8ClampedArray(w * h);
      for (let i = 0, p = 0; i < s.length; i += 4, p++) {
        g[p] = (s[i] * 0.2126 + s[i + 1] * 0.7152 + s[i + 2] * 0.0722) | 0;
      }
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const p = y * w + x;
          const tl = g[p - w - 1], t = g[p - w], tr = g[p - w + 1];
          const l = g[p - 1],                   r = g[p + 1];
          const bl = g[p + w - 1], b = g[p + w], br = g[p + w + 1];
          const gx = -tl - 2 * l - bl + tr + 2 * r + br;
          const gy = -tl - 2 * t - tr + bl + 2 * b + br;
          const mag = Math.min(255, Math.hypot(gx, gy)) | 0;
          const o = p * 4;
          d[o] = d[o + 1] = d[o + 2] = mag;
          d[o + 3] = 255;
        }
      }
    },
  },

  motion: {
    label: "Motion",
    previous: null,
    run(src, dst, w, h) {
      const s = src.data, d = dst.data;
      if (!this.previous || this.previous.length !== s.length) {
        this.previous = new Uint8ClampedArray(s);
      }
      const prev = this.previous;
      for (let i = 0; i < s.length; i += 4) {
        const diff = Math.abs(s[i] - prev[i]) +
                     Math.abs(s[i + 1] - prev[i + 1]) +
                     Math.abs(s[i + 2] - prev[i + 2]);
        // Threshold, so sensor noise does not read as movement.
        const hit = diff > 60;
        d[i]     = hit ? 180 : s[i] * 0.25;
        d[i + 1] = hit ?  71 : s[i + 1] * 0.25;
        d[i + 2] = hit ?  31 : s[i + 2] * 0.25;
        d[i + 3] = 255;
      }
      prev.set(s);
    },
  },
};

/* Rolling window, mirroring benchmark.py: keep the last N durations and
   report the mean, so a single slow frame does not dominate the reading. */
class Benchmark {
  constructor(size = 120) { this.size = size; this.history = []; }
  record(ms) {
    this.history.push(ms);
    if (this.history.length > this.size) this.history.shift();
  }
  metrics() {
    const h = this.history;
    if (!h.length) return { avg: 0, fps: 0, p95: 0, min: 0, max: 0 };
    const avg = h.reduce((a, b) => a + b, 0) / h.length;
    const sorted = [...h].sort((a, b) => a - b);
    return {
      avg,
      fps: avg > 0 ? 1000 / avg : 0,
      p95: sorted[Math.floor(sorted.length * 0.95)] ?? avg,
      min: sorted[0],
      max: sorted[sorted.length - 1],
    };
  }
}

/* ---------------- interface ---------------- */

const srcCanvas = document.getElementById("src");
const outCanvas = document.getElementById("out");
const sctx = srcCanvas.getContext("2d", { willReadFrequently: true });
const octx = outCanvas.getContext("2d");
const W = srcCanvas.width, H = srcCanvas.height;

let current = "sobel";
const bench = new Benchmark();
let video = null;
let t = 0;

document.getElementById("ops").innerHTML = Object.entries(Operators)
  .map(([k, o]) => `<button class="pick" data-op="${k}" aria-pressed="${k === current}">${o.label}</button>`)
  .join("");

document.getElementById("ops").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-op]");
  if (!b) return;
  current = b.dataset.op;
  bench.history.length = 0;               // a fresh reading per operator
  Operators.motion.previous = null;
  document.querySelectorAll("button[data-op]").forEach(x =>
    x.setAttribute("aria-pressed", String(x.dataset.op === current)));
  document.getElementById("outcap").textContent = Operators[current].label;
});

document.getElementById("cam").addEventListener("click", async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: W, height: H } });
    video = document.createElement("video");
    video.srcObject = stream;
    video.playsInline = true;
    await video.play();
    document.getElementById("srcnote").textContent = "Camera — frames stay in your browser";
    document.getElementById("cam").textContent = "Camera on";
  } catch {
    document.getElementById("srcnote").textContent =
      "Camera unavailable, staying on the synthetic source";
  }
});

/* A synthetic scene, so the page works with no camera and no permission
   prompt — and so the benchmark has consistent input to compare against. */
function drawSynthetic() {
  t += 0.016;
  sctx.fillStyle = "#0f1216";
  sctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 7; i++) {
    const x = W / 2 + Math.cos(t * (0.6 + i * 0.19) + i) * (60 + i * 26);
    const y = H / 2 + Math.sin(t * (0.5 + i * 0.23) + i * 2) * (40 + i * 18);
    const r = 26 + Math.sin(t * 1.4 + i) * 12;
    sctx.beginPath();
    sctx.arc(x, y, r, 0, Math.PI * 2);
    sctx.fillStyle = i % 2 ? "#B4471F" : "#3F6B4E";
    sctx.fill();
  }
  sctx.strokeStyle = "#2a3038";
  sctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    sctx.beginPath();
    sctx.moveTo(0, (i + 1) * H / 6 + Math.sin(t + i) * 10);
    sctx.lineTo(W, (i + 1) * H / 6 + Math.cos(t + i) * 10);
    sctx.stroke();
  }
}

const out = octx.createImageData(W, H);

function loop() {
  if (!running) return;
  if (video && video.readyState >= 2) sctx.drawImage(video, 0, 0, W, H);
  else drawSynthetic();

  const frame = sctx.getImageData(0, 0, W, H);

  // Time the operator alone — capture above and paint below are excluded.
  const t0 = performance.now();
  Operators[current].run(frame, out, W, H);
  bench.record(performance.now() - t0);

  octx.putImageData(out, 0, 0);
  render();
  if (running) requestAnimationFrame(loop);
}

let lastPaint = 0;
function render(force = false) {
  const now = performance.now();
  if (!force && now - lastPaint < 250) return;   // the readout does not need 60fps
  lastPaint = now;

  const m = bench.metrics();
  document.getElementById("stats").innerHTML = [
    ["Throughput",  m.fps.toFixed(0) + " fps", "operator only"],
    ["Mean latency", m.avg.toFixed(2) + " ms", "over 120 frames"],
    ["95th pct",    m.p95.toFixed(2) + " ms",  "the slow tail"],
    ["Range",       `${m.min.toFixed(1)}–${m.max.toFixed(1)} ms`, "min to max"],
  ].map(([l, v, n]) =>
    `<div class="stat"><p class="label">${l}</p><p class="v tnum">${v}</p><p class="n">${n}</p></div>`
  ).join("");

  const h = bench.history, Wd = 900, Hd = 200, pad = 26;
  // Math.max(...[]) is -Infinity, which collapsed the scale before the
  // first frame had been measured.
  const cap = Math.max(4, Math.ceil((h.length ? Math.max(...h) : 1) * 1.25));
  const pts = h.map((v, i) => {
    const x = pad + (i / Math.max(h.length - 1, 1)) * (Wd - pad * 2);
    const y = Hd - pad - (v / cap) * (Hd - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");

  document.getElementById("trace").innerHTML = `
    <line x1="${pad}" y1="${Hd - pad}" x2="${Wd - pad}" y2="${Hd - pad}" stroke="#E6E4E0"/>
    <line x1="${pad}" y1="${pad}" x2="${Wd - pad}" y2="${pad}" stroke="#F1EFEC"/>
    <text x="${pad}" y="${pad - 8}" font-size="11" fill="#6B7280">${cap} ms</text>
    <polyline points="${pts}" fill="none" stroke="#B4471F" stroke-width="1.6"/>`;
}

/* Browsers pause rAF on a hidden tab, so the readout would sit blank with no
   explanation. Pausing explicitly — and clearing the window on resume — means
   the figures always describe frames that were actually just measured. */
let running = false;
function start() { if (!running) { running = true; requestAnimationFrame(loop); } }
function stop() { running = false; }

document.addEventListener("visibilitychange", () => {
  if (document.hidden) { stop(); return; }
  bench.history.length = 0;
  Operators.motion.previous = null;
  start();
});

document.getElementById("outcap").textContent = Operators[current].label;
render(true);   // structure on screen before the first frame is measured
start();
