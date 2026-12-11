// Module 0: the GPU card from feranno.github.io ("making shader kernels go brrr"), the working version in
// ~/Documents/Claude/feranno.github.io/js/content.js (uncommitted, Dec 9 19:07): kernel slide first, the chain
// gallery, and the updated predict-then-check page (steps.html, 19:13), copied into site/.
// The floorplan slides use the site's own js/floorplan.js and js/fpcompare.js and its data files,
// copied unchanged into site/. The races version of this page is in changes/zero.races.js.
const BASE = "./site/";
const CARD = {
  title: "making shader kernels go brrr",
  subtitle: "on the tradeoffs of hardware and alu utilization",
  slides: [
    { floorplan: { race: ["projects/beyond-tinygpu/floorplan-block-tiny.json", "projects/beyond-tinygpu/floorplan-block-warps.json"] },
      caption: "beyond-tinygpu renders the ball correctly in 6.3× fewer cycles, on 2.09× the logic; its ALUs are busy 18.3% of the run against 2.9%" },
    { floorplan: ["projects/beyond-tinygpu/floorplan-block-tiny.json", "projects/beyond-tinygpu/floorplan-block-warps.json"],
      caption: "comparing tiny-gpu to beyond-tinygpu" },
    { src: "projects/beyond-tinygpu/ball-asm.svg",
      caption: "The kernel: 25 instructions, run once per pixel by 256 threads" },
  ],
  gallery: [
    { src: "projects/beyond-tinygpu/chain-1.jpg", caption: "Step 1: 46 of 256 pixels come out wrong, so each thread gets its own program counter" },
    { src: "projects/beyond-tinygpu/chain-2.jpg", caption: "Step 2: 72% of cycles wait on instruction fetch, so cache instructions on the chip: 2.09× faster" },
    { src: "projects/beyond-tinygpu/chain-3.jpg", caption: "Step 3: The fetcher idles while an instruction runs, so it fetches the next early: 1.62× faster" },
    { src: "projects/beyond-tinygpu/chain-4.jpg", caption: "Step 4: The ALUs sit idle 73% of the time, so two warps take turns on them: 1.92× faster" },
    { src: "projects/beyond-tinygpu/chain-5.jpg", caption: "Step 5: Every instruction pays the fixed steps, so fuse multiply and add: ~1.07×, estimated" },
    { src: "projects/beyond-tinygpu/chain-6.jpg", caption: "Step 6: Each instruction serves only 4 pixels, so run 8 threads at once: ~1.66×, estimated" },
    { src: "projects/beyond-tinygpu/chain-7.jpg", caption: "Step 7: On one data channel a block's 4 stores queue, so merge them: ~1.45×, estimated" },
  ],
  link: [
    { text: "Where did the 30,849 cycles go?", href: "./site/projects/beyond-tinygpu/steps.html",
      note: "tiny-gpu's design spends 30,849 cycles drawing 256 pixels, and its ALUs are busy for 2.9% of them. This page finds where the rest go, one bottleneck at a time. One line predicts every design's cycles; at each step you read the trace, propose a fix, change one number in the line and predict, then simulate it and build it. The last test is a kernel you haven't seen" },
  ],
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const prose = (s) => s.split("\n\n").map((p) => `<p>${esc(p).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</p>`).join("");
const abs = (u) => BASE + u;
const fpUrl = (f) => (Array.isArray(f) ? f.map(abs) : { race: f.race.map(abs) });

export async function zero(root) {
  if (!document.documentElement.dataset.theme) document.documentElement.dataset.theme = "light";   // fpcompare picks its light colours
  const fp = await import(BASE + "js/floorplan.js");
  const n = CARD.slides.length;
  root.innerHTML = `<div class="zero sitecard">
    <span class="n">module 0 · the GPU card on feranno.github.io</span>
    <h1>${esc(CARD.title)}</h1>
    <p class="sub">${esc(CARD.subtitle)}</p>
    <section class="slides">
      <div class="slidebar"><button type="button" class="prev" aria-label="previous slide">←</button><span class="n count"></span><button type="button" class="next" aria-label="next slide">→</button></div>
      <div class="stage"></div>
      <p class="cap"></p>
      <div class="fp" hidden></div>
      <div class="slide-text" hidden></div>
    </section>
    <section class="gallery"><h2>Gallery</h2>
      <p class="gcap"></p>
      <div class="gview"><img alt=""><div class="ghot">${CARD.gallery.map((g, k) => `<button type="button" data-k="${k}" aria-label="${esc(g.caption.split(":")[0])}"></button>`).join("")}</div></div>
      <p class="n">click a bar in the diagram's top row, or use the arrow keys</p>
    </section>
    <section class="links"><h2>Links</h2>${CARD.link.map((l) =>
      `<p><a href="${l.href}" target="_blank" rel="noopener">${esc(l.text)}</a><span class="lnote">${esc(l.note)}</span></p>`).join("")}</section>
  </div>`;
  const $ = (s) => root.querySelector(s);
  let i = 0, detach = null, token = 0;
  async function show(k) {
    i = (k + n) % n; const me = ++token, s = CARD.slides[i];
    if (detach) { detach(); detach = null; }
    $(".count").textContent = `slide ${i + 1} of ${n}`;
    $(".cap").textContent = s.caption ?? "";
    const stage = $(".stage"), host = $(".fp"), text = $(".slide-text");
    stage.replaceChildren(); host.hidden = true; host.replaceChildren();
    text.hidden = !s.text; text.innerHTML = s.text ? prose(s.text) : "";
    if (s.video) {
      stage.innerHTML = `<video class="media" src="${abs(s.video)}" poster="${abs(s.poster)}" controls playsinline preload="metadata"></video>`;
    } else if (s.src) {
      stage.innerHTML = `<img class="media" src="${abs(s.src)}" alt="${esc(s.caption)}">`;
    } else if (s.floorplan) {
      const url = fpUrl(s.floorplan), src = await fp.render(url);
      if (me !== token) return;
      const img = document.createElement("img"); img.className = "media"; img.src = src; img.alt = s.caption;
      stage.append(img);
      await img.decode().catch(() => {});
      if (me !== token) return;
      detach = await fp.attach(img, host, url);
    }
  }
  let gi = 0;
  const gshow = (k) => {
    gi = (k + CARD.gallery.length) % CARD.gallery.length; const g = CARD.gallery[gi], [head, ...rest] = g.caption.split(": ");
    $(".gcap").innerHTML = `<b>${esc(head)}</b> ${esc(rest.join(": "))}`;
    $(".gview img").src = abs(g.src); $(".gview img").alt = g.caption;
    root.querySelectorAll(".ghot button").forEach((b, j) => b.classList.toggle("on", j === gi));
  };
  // The diagrams are 2400 px wide; the "ball, step by step" row has 8 bars (tiny-gpu, then steps 1-7),
  // each 170 px wide on a 188 px pitch from x = 599, between y = 200 and 400. Steps 1-7 get a button each.
  root.querySelectorAll(".ghot button").forEach((b) => {
    const k = +b.dataset.k, x = 787 + 188 * k;
    // the frame is sized for the tallest diagram (2400 x 1636) and every diagram fills its width, so the row sits at the same place in all of them
    Object.assign(b.style, { left: `${(x / 2400) * 100}%`, width: `${(170 / 2400) * 100}%`, top: `${(200 / 1636) * 100}%`, height: `${(200 / 1636) * 100}%` });
    b.onclick = () => gshow(k);
  });
  gshow(0);
  $(".prev").onclick = () => show(i - 1);
  $(".next").onclick = () => show(i + 1);
  // Arrow keys move whichever of the two is nearer the middle of the screen: the slides or the gallery.
  const mid = (el) => { const r = el.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - innerHeight / 2); };
  const onKey = (e) => {
    if (!root.isConnected) return document.removeEventListener("keydown", onKey);
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" || e.target.closest?.("input, textarea")) return;
    const d = e.key === "ArrowLeft" ? -1 : 1; e.preventDefault();
    if (mid($(".gallery")) < mid($(".slides"))) gshow(gi + d); else show(i + d);
  };
  document.addEventListener("keydown", onKey);
  await show(0);
  await programs(root);
}

// ---------------------------------------------------------------- under the card: twelve small programs
// Each program is a real kernel in this GPU's instruction set, run on the Python model of it
// (img/programs.json, from tools/m0/programs.py, every result checked against course/tests/isa.py).
const PROGS = [
  ["matadd", "matadd", "Adds two lists of 8 numbers element by element, C[i] = A[i] + B[i]: 8 threads, one per element."],
  ["ball", "the ball", "Shades a 16 × 16 sphere: each of 255 threads computes its pixel's distance from the centre and writes a brightness."],
  ["threshold", "threshold", "Turns the ball's 255 pixels black or white: 0 below 128, otherwise 255, one thread per pixel."],
  ["clamp", "clamp", "Caps 16 numbers at 50, C[i] = min(A[i], 50): 16 threads, one per number."],
  ["gemv", "GEMV, batched", "Multiplies a 32 × 8 weight matrix by 8 users' vectors: 32 threads, each one row for all 8 users, results mod 256."],
  ["blur", "3×3 blur", "Averages each pixel of a 16 × 8 ring with its 8 neighbours, giving 14 × 6 pixels: 84 threads."],
  ["sum", "sum of a list", "Adds 32 numbers to 111 in 5 launches: each launch adds pairs and halves the list, 16 threads, then 8, 4, 2, 1."],
  ["sort", "sort 16 values", "Sorts 16 numbers in 16 launches: each thread compares one neighbouring pair and swaps it if it's out of order."],
  ["life", "Game of Life", "Runs 8 generations on a 12 × 10 grid: each of 80 threads counts its cell's 8 neighbours and applies the rules."],
  ["monte", "Monte Carlo", "Estimates π from 255 points: each thread hashes its index into a point and writes 1 if it lands in the quarter circle."],
  ["edges", "edge detection", "Outlines a disc in a 12 × 12 image: each of 100 threads writes |left − right|/2 + |up − down|/2."],
  ["attention", "attention, softmax", "Can't run here: softmax computes e to the x and divides into fractions, and the registers hold whole numbers 0 to 255."],
];
function cvs(w, h) { const c = document.createElement("canvas"); const d = Math.min(devicePixelRatio || 1, 2); c.width = w * d; c.height = h * d; c.style.width = `${w}px`; c.style.height = `${h}px`; const g = c.getContext("2d"); g.scale(d, d); return [c, g]; }
const INKC = "#1d1d1b", MID = "#b9b4aa", ACC = "#4b6a4e";
function grid(g, vals, w, h, x0, y0, cell, max = 255) {
  for (let i = 0; i < w * h; i++) { const v = Math.round(255 * Math.min(1, (vals[i] ?? 0) / max)); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x0 + (i % w) * cell, y0 + Math.floor(i / w) * cell, cell, cell); }
  g.strokeStyle = MID; g.lineWidth = 1; g.strokeRect(x0 - 0.5, y0 - 0.5, w * cell + 1, h * cell + 1);
}
function label(g, t, x, y) { g.fillStyle = "#6b675f"; g.font = "11px IBM Plex Mono, monospace"; g.fillText(t, x, y); }
function bars(g, vals, x0, y0, w, h, max, col) { const bw = w / vals.length; vals.forEach((v, i) => { const bh = (h * v) / max; g.fillStyle = col; g.fillRect(x0 + i * bw + 1, y0 + h - bh, bw - 2, bh); }); }

// Programs whose result builds up over launches (or over threads) are shown running, one frame per launch.
const ANIM = {
  sum(p) {
    const [c, g] = cvs(260, 150);
    const draw = (f) => { g.clearRect(0, 0, 260, 150);
      const r = p.rows[f], step = 1 << f, live = [...Array(32).keys()].filter((i) => i % step === 0);
      const max = Math.max(...live.map((i) => r[i]), 1), bw = 260 / live.length;
      live.forEach((i, j) => { const h = (110 * r[i]) / max; g.fillStyle = f === 5 ? ACC : INKC; g.fillRect(j * bw + 1, 120 - h, Math.max(1, bw - 2), h); });
      label(g, f === 0 ? "32 numbers" : `after launch ${f}: ${live.length} partial sums`, 0, 140); if (f === 5) label(g, `= ${p.total}`, 220, 12); };
    return { c, frames: p.rows.length, draw, ms: 900 };
  },
  sort(p) {
    const [c, g] = cvs(260, 150);
    const draw = (f) => { g.clearRect(0, 0, 260, 150);
      const r = p.rows[f], prev = p.rows[Math.max(0, f - 1)];
      r.forEach((v, i) => { const h = 8 + (112 * v) / 15; g.fillStyle = f && v !== prev[i] ? ACC : INKC; g.fillRect(i * 16.25 + 1, 120 - h, 14, h); });
      label(g, f === 0 ? "16 numbers" : `after launch ${f} of 16`, 0, 140); };
    return { c, frames: p.rows.length, draw, ms: 500 };
  },
  life(p) {
    const [c, g] = cvs(260, 150), cell = 12, x0 = (260 - p.w * cell) / 2;
    const draw = (f) => { g.clearRect(0, 0, 260, 150);
      p.frames[f].forEach((v, i) => { g.fillStyle = v ? INKC : "#f3f1ec"; g.fillRect(x0 + (i % p.w) * cell, Math.floor(i / p.w) * cell, cell - 1, cell - 1); });
      label(g, `generation ${f} of 8`, x0, 140); };
    return { c, frames: p.frames.length, draw, ms: 600 };
  },
  monte(p) {
    const [c, g] = cvs(260, 150), s = 8.2, x0 = 100, y0 = 2, per = 15, frames = Math.ceil(p.pts.length / per) + 1;
    const draw = (f) => { g.clearRect(0, 0, 260, 150);
      g.strokeStyle = MID; g.beginPath(); g.arc(x0, y0 + 15 * s, 15 * s, -Math.PI / 2, 0); g.stroke();
      const n = Math.min(p.pts.length, f * per); let inside = 0;
      for (let i = 0; i < n; i++) { const [x, y] = p.pts[i]; inside += p.inside[i]; g.fillStyle = p.inside[i] ? ACC : MID; g.beginPath(); g.arc(x0 + x * s, y0 + (15 - y) * s, 2, 0, 7); g.fill(); }
      label(g, `${n} points`, 0, 12); if (n) label(g, `π ≈ ${((4 * inside) / n).toFixed(2)}`, 0, 28); };
    return { c, frames, draw, ms: 250 };
  },
};
// One timer for all animations; each runs only while on screen, and holds its last frame for a beat before looping.
function animate(a) {
  let f = 0, t = null; a.draw(a.frames - 1);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return a.c;
  const tick = () => { a.draw(f); const last = f === a.frames - 1; f = (f + 1) % a.frames; t = setTimeout(tick, last ? 2000 : a.ms); };
  new IntersectionObserver(([e]) => { clearTimeout(t); t = null; if (e.isIntersecting) { f = 0; tick(); } }).observe(a.c);
  return a.c;
}

const DRAW = {
  matadd(p) { const [c, g] = cvs(260, 150); [["A", p.a], ["B", p.b], ["C = A + B", p.c]].forEach(([n, v], r) => { label(g, n, 0, 12 + r * 50); bars(g, v, 70, r * 50, 190, 40, 30, r === 2 ? ACC : INKC); }); return c; },
  ball(p) { const [c, g] = cvs(260, 150); grid(g, p.out.map((v, i) => (i === 255 ? 0 : v)), 16, 16, 60, 4, 9); return c; },
  threshold(p) { const [c, g] = cvs(260, 150); grid(g, p.inp, 16, 16, 4, 4, 7.5); grid(g, p.out.map((v, i) => (i === 255 ? 0 : v)), 16, 16, 136, 4, 7.5); label(g, "in", 4, 140); label(g, "out", 136, 140); return c; },
  clamp(p) { const [c, g] = cvs(260, 150); bars(g, p.inp, 0, 0, 260, 60, 150, MID); bars(g, p.out, 0, 80, 260, 60, 150, ACC); g.strokeStyle = INKC; g.setLineDash([3, 3]); const y = 80 + 60 - (60 * 50) / 150; g.beginPath(); g.moveTo(0, y); g.lineTo(260, y); g.stroke(); g.setLineDash([]); label(g, "in", 0, 10); label(g, "out, capped at 50", 0, 90); return c; },
  gemv(p) { const [c, g] = cvs(260, 150); grid(g, p.w, 32, 8, 0, 16, 4, 15); grid(g, p.y, 32, 8, 134, 16, 4, 255); label(g, "weights, 32 × 8", 0, 10); label(g, "8 users' results", 134, 10); return c; },
  blur(p) { const [c, g] = cvs(260, 150); grid(g, p.inp, 16, 8, 0, 20, 7.5, 28); grid(g, p.out, 14, 6, 136, 27, 7.5, 28); label(g, "in", 0, 12); label(g, "out", 136, 12); return c; },
  sum(p) { const [c, g] = cvs(260, 150); p.rows.forEach((r, k) => { const step = 1 << k; for (let i = 0; i < 32; i++) { const live = i % step === 0; const v = live ? r[i] : 0; const s = Math.round(255 - Math.min(1, v / 111) * 200); g.fillStyle = live ? `rgb(${s},${s},${s})` : "#f3f1ec"; g.fillRect(i * 8, k * 24 + 2, 7, 18); } }); label(g, `total ${p.total}`, 200, 146); return c; },
  sort(p) { const [c, g] = cvs(260, 150); p.rows.forEach((r, k) => r.forEach((v, i) => { const s = Math.round(240 - (v / 15) * 220); g.fillStyle = `rgb(${s},${s},${s})`; g.fillRect(i * 16, k * 8.6, 15, 8); })); return c; },
  life(p) { const [c, g] = cvs(260, 150); p.frames.slice(0, 9).forEach((f, k) => { const x0 = (k % 5) * 52, y0 = Math.floor(k / 5) * 72; f.forEach((v, i) => { g.fillStyle = v ? INKC : "#f3f1ec"; g.fillRect(x0 + (i % p.w) * 4, y0 + Math.floor(i / p.w) * 4, 3.5, 3.5); }); label(g, `${k}`, x0, y0 + 52); }); return c; },
  monte(p) { const [c, g] = cvs(260, 150); const s = 8.5, x0 = 70, y0 = 4; g.strokeStyle = MID; g.beginPath(); g.arc(x0, y0 + 15 * s, 15 * s, -Math.PI / 2, 0); g.stroke(); p.pts.forEach(([x, y], i) => { g.fillStyle = p.inside[i] ? ACC : "#b9b4aa"; g.beginPath(); g.arc(x0 + x * s, y0 + (15 - y) * s, 2, 0, 7); g.fill(); }); label(g, `π ≈ ${p.est}`, 0, 146); return c; },
  edges(p) { const [c, g] = cvs(260, 150); grid(g, p.inp, 12, 12, 0, 4, 10); grid(g, p.out, 10, 10, 140, 14, 10, 170); return c; },
};
export async function programs(root) {
  const P = await (await fetch("./img/programs.json")).json();
  const sec = document.createElement("section"); sec.className = "progs";
  sec.innerHTML = `<h2>What the finished GPU can run</h2>
    <p>Twelve small programs. Each picture is the output of a real kernel in this GPU's instruction set, run on a model of the GPU and checked against course/tests/isa.py. The four that take many launches, or build up an estimate, are shown running.</p>
    <div class="pgrid"></div>`;
  const grid_ = sec.querySelector(".pgrid");
  for (const [k, name, desc] of PROGS) {
    const p = P[k], f = document.createElement("figure"); f.className = `prog${k === "attention" ? " none" : ""}`;
    const vis = document.createElement("div"); vis.className = "vis";
    if (ANIM[k] && p) vis.append(animate(ANIM[k](p))); else if (DRAW[k] && p) vis.append(DRAW[k](p)); else vis.innerHTML = `<p class="nope">e<sup>x</sup> and fractions: not in an 8-bit whole-number instruction set</p>`;
    f.append(vis);
    f.insertAdjacentHTML("beforeend", `<figcaption><b>${name}</b><span class="d">${desc}</span></figcaption>`);
    grid_.append(f);
  }
  root.querySelector(".zero").append(sec);
}
