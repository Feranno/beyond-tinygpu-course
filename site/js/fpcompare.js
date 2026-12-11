// ================================================================
// Two of the GPU card's slides.
//   The whole picture (slide 3, `floorplan: { race: [...] }`): the 16 x 16 ball filling in
//     on both chips on one shared clock, drawn over the slide's own picture.
//   One block on both chips (slide 2, `floorplan: [...]`): block 10's layouts on both chips
//     at the same scale, and under it where every cycle of the run goes on each of the five
//     designs, with what each change cut and what it cost in logic cells.
// Cycles: each design's SystemVerilog on the course bench, memory that answers
// in 10 clocks (tools/floorplan/trace_bench.py, rebench.py ... BLOCK, breakdown.py). The
// layouts are the chips' own (floorplan.json, floorplan-warps.json).
// Used by js/floorplan.js when a slide's `floorplan` is a list of two files
// [first chip, two-warp chip], or { race: that list }. Same interface as floorplan.js:
// render(urls) and attach(img, host, urls), and renderRace / attachRace.
// Styles: css/style.css, "Floorplan stepper" and "Floorplan comparison".
// ================================================================
import { CATS, INK, GREY, SPACER, FONT, fillRects, drawTag } from "./floorplan.js";

const W = 900, SCALE = 2, X = 32, MAPW = 836;
const fmt = (v) => v.toLocaleString("en-US");

let cache = null;
async function load(urls) {
  if (cache?.key === urls.join()) return cache;
  const [a, b] = await Promise.all(urls.map(async (u) => (await fetch(u)).json()));
  const k = MAPW / Math.max(a.die[0], b.die[0]);           // one scale for both: sizes compare
  let y = 112;
  const chips = [a, b].map((data, n) => {
    const map = { x: X, y: y + 26, w: data.die[0] * k, h: data.die[1] * k, k, dh: data.die[1] };
    y = map.y + map.h + 30;
    const index = Object.fromEntries(data.groups.map((g, i) => [g.id, i]));
    const two = n === 1;
    const tags = [0, 1, 2, 3].map((t) => ({ text: `ALU ${t}`, at: centre(data, map, index[`alu.t${t}`]), bit: 1 << index[`alu.t${t}`] }));
    for (let i = 1; i < tags.length; i++) {               // nudge a tag down until it clears the ones before it
      for (let j = 0; j < i; j++) {
        const [x0, y0] = tags[j].at, [x1, y1] = tags[i].at;
        if (Math.abs(x1 - x0) < 62 && Math.abs(y1 - y0) < 22) { tags[i].at = [x1, y0 + 24]; j = -1; }
      }
    }
    return { data, map, tags, two,
             name: two ? "beyond-tinygpu" : "tiny-gpu's design", tiles: two ? "8 × 2 tiles" : "3 × 2 tiles" };
  });
  cache = { key: urls.join(), chips, height: Math.ceil(y + 10), block: a.block };
  return cache;
}

// A tag goes where its group's cells are densest (as js/floorplan.js)
function centre(data, map, gi) {
  const [dw, dh] = data.die, nx = 14, ny = 4, bins = new Float64Array(nx * ny), r = data.groups[gi].rects;
  for (let i = 0; i < r.length; i += 4) {
    const bx = Math.min(nx - 1, Math.floor((r[i] + r[i + 2] / 2) / dw * nx));
    const by = Math.min(ny - 1, Math.floor((r[i + 1] + r[i + 3] / 2) / dh * ny));
    bins[by * nx + bx] += r[i + 2] * r[i + 3];
  }
  let best = -1, at = 0;
  bins.forEach((v, i) => { if (v > best) { best = v; at = i; } });
  const x = (at % nx + 0.5) / nx * dw, y = (Math.floor(at / nx) + 0.5) / ny * dh;
  return [map.x + x * map.k, map.y + (map.dh - y) * map.k];
}

export async function render(urls) {
  const { chips, height, block } = await load(urls);
  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE; canvas.height = height * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, height);
  ctx.fillStyle = INK; ctx.font = `700 24px ${FONT}`; ctx.textBaseline = "alphabetic";
  ctx.fillText("One block on both chips", X, 48);
  ctx.fillStyle = GREY; ctx.font = `16px ${FONT}`;
  ctx.fillText(`Block ${block}: pixels ${block * 4}–${block * 4 + 3} of the shading kernel. Drawn at the same scale.`, X, 76);
  for (const c of chips) {
    ctx.fillStyle = INK; ctx.font = `600 15px ${FONT}`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";   // drawTag centres
    ctx.fillText(c.name, X, c.map.y - 9);
    const w = ctx.measureText(c.name).width;
    ctx.fillStyle = GREY; ctx.font = `14px ${FONT}`;
    ctx.fillText(`${c.tiles}, ${Math.round(c.data.die[0] / 100)} × ${Math.round(c.data.die[1] / 100)} µm: ${c.data.cycles.length} cycles for this block`,
      X + w + 14, c.map.y - 9);
    fillRects(ctx, c.map, c.data.spacers, SPACER);
    for (const g of c.data.groups) fillRects(ctx, c.map, g.rects, CATS[g.cat].cell);
    ctx.strokeStyle = "#999"; ctx.lineWidth = 1;
    ctx.strokeRect(c.map.x - 0.5, c.map.y - 0.5, c.map.w + 1, c.map.h + 1);
    for (const t of c.tags) drawTag(ctx, t.text, t.at, false);
  }
  const blob = await new Promise((done) => canvas.toBlob(done, "image/png"));
  return URL.createObjectURL(blob);
}

// ---------- slide 1, the whole picture: the 16 x 16 ball filling in on both chips ----------
// Thread i shades pixel i (tests/kernels/ball.asm); a block's four pixels appear on the cycle its
// STR reaches data memory (run_totals.stored, from rebench.py). Both designs are counted in the same
// clock cycles, from RTL simulation. The pixels are what each design wrote (ball-output.json):
// tiny-gpu's design writes 46 wrong (one program counter per block, so threads that branch differently
// follow the wrong path); beyond-tinygpu's equals the kernel's expected output (tests/warps_3.py).
const RATE = 1500;                                          // cycles a second, the same for both
const RH = 584, CELL = 22, BALL = 16 * CELL, WRONG = "#e5484d";
const grey = (v) => `rgb(${v},${v},${v})`;
let outputs = null;
const loadOutputs = (urls) => outputs ??= fetch(new URL("ball-output.json", new URL(urls[0], location.href))).then((r) => r.json());
function raceFrame(ctx, chips, t, out) {
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, RH);
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.fillStyle = INK; ctx.font = `700 24px ${FONT}`;
  ctx.fillText("One kernel, two designs, counted in cycles", X, 46);
  ctx.fillStyle = GREY; ctx.font = `15px ${FONT}`;
  ctx.fillText("A block of four pixels appears on the cycle it is stored. Outlined in red: a wrong pixel.", X, 76);
  const gap = W - 2 * X - 2 * BALL;
  const pixels = [out.tiny, out.ref];
  const cells = ["7,442", "15,568"];
  chips.forEach((c, n) => {
    const x0 = X + n * (BALL + gap), y0 = 106, rt = c.data.run_totals, done = t >= rt.cycles;
    let wrong = 0;
    for (let i = 0; i < 256; i++) {
      const px = x0 + (i % 16) * CELL, py = y0 + (i >> 4) * CELL;
      const on = i < 255 && (i >> 2) < rt.stored.length && rt.stored[i >> 2] <= t;
      if (!on) { ctx.fillStyle = "#ececec"; ctx.fillRect(px, py, CELL - 2, CELL - 2); continue; }
      ctx.fillStyle = grey(pixels[n][i]); ctx.fillRect(px, py, CELL, CELL);
      if (pixels[n][i] !== out.ref[i]) { wrong++; ctx.strokeStyle = WRONG; ctx.lineWidth = 2.5; ctx.strokeRect(px + 1.5, py + 1.5, CELL - 3, CELL - 3); }
    }
    ctx.textAlign = "left"; ctx.fillStyle = INK; ctx.font = `600 16px ${FONT}`;
    ctx.fillText(c.name, x0, y0 + BALL + 28);
    ctx.fillStyle = GREY; ctx.font = `14px ${FONT}`;
    ctx.fillText(done ? `done in ${fmt(rt.cycles)} cycles, ALUs busy ${rt.busy}%` : `${fmt(Math.floor(t))} of ${fmt(rt.cycles)} cycles`, x0, y0 + BALL + 50);
    ctx.fillStyle = wrong ? WRONG : GREY;
    ctx.fillText((wrong ? `${wrong} pixels wrong` : "every pixel right") + (done ? "" : " so far"), x0, y0 + BALL + 70);
    ctx.fillStyle = GREY;
    ctx.fillText(`${cells[n]} logic cells`, x0, y0 + BALL + 90);
  });
}
async function finishedFrame(chips, t, out) {
  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE; canvas.height = RH * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);
  raceFrame(ctx, chips, t, out);
  const blob = await new Promise((done) => canvas.toBlob(done, "image/png"));
  return URL.createObjectURL(blob);
}
export async function renderRace(urls) {
  const [{ chips }, out] = await Promise.all([load(urls), loadOutputs(urls)]);
  return finishedFrame(chips, Math.max(...chips.map((c) => c.data.run_totals.cycles)), out);
}

export async function attachRace(img, host, urls) {
  const [{ chips }, out] = await Promise.all([load(urls), loadOutputs(urls)]);
  const [tiny, two] = chips;
  const end = Math.max(...chips.map((c) => c.data.run_totals.cycles));
  const overlay = document.createElement("canvas");
  overlay.className = "fp-overlay";
  overlay.setAttribute("aria-hidden", "true");
  img.insertAdjacentElement("afterend", overlay);
  const ctx = overlay.getContext("2d");
  let t = 0, raf = 0, timer = 0, last = 0;
  const draw = () => {
    ctx.setTransform(overlay.width / W, 0, 0, overlay.height / RH, 0, 0);
    raceFrame(ctx, chips, t, out);
  };
  const place = () => {
    overlay.style.left = `${img.offsetLeft}px`;
    overlay.style.top = `${img.offsetTop}px`;
    overlay.style.width = `${img.offsetWidth}px`;
    overlay.style.height = `${img.offsetHeight}px`;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    overlay.width = Math.round(img.offsetWidth * dpr);
    overlay.height = Math.round(img.offsetHeight * dpr);
    draw();
  };
  const sized = new ResizeObserver(place);
  sized.observe(img);
  // The next frame, or a timer if the browser holds frames back: whichever comes first draws
  const halt = () => { cancelAnimationFrame(raf); clearTimeout(timer); raf = timer = 0; };
  const next = () => { halt(); raf = requestAnimationFrame(tick); timer = setTimeout(tick, 50); };
  function tick() {
    // real time, at most a quarter second a step, so a hidden tab picks up where it left off
    const now = performance.now();
    t = Math.min(end, t + Math.min(250, Math.max(0, now - last)) / 1000 * RATE); last = now;
    draw();
    if (t < end) next(); else halt();
  }
  const start = () => { last = performance.now(); next(); };
  host.hidden = false;
  host.innerHTML = `
    <p class="fpc-run">tiny-gpu's design gets 46 pixels wrong: it keeps one program counter for all four threads of a block, so when they branch differently, some follow the wrong path.</p>`;   // Dec 9: Pause/Play/Replay button removed; the race plays once each time the slide opens
  place();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { t = end; draw(); }
  else start();
  return () => { halt(); sized.disconnect(); overlay.remove(); host.replaceChildren(); host.hidden = true; };
}

// ---------- slide 3, under the block picture: where the cycles go on each design ----------
// One bar per design, the whole run of the ball, each cycle in one bucket (tools/floorplan/breakdown.py).
// Colours: the dataviz reference palette, ALUs / fetching / waiting / fixed steps; validate_palette.js
// passes in this order on both themes' surfaces (light: under 3:1, relieved by the key, the numbers
// in each bar's label and the sentence under it). Drafts B and C: gpu-drafts/block-tab.html.
// Cells: yosys synth -flatten, generic gates (tools/gpu-overview.py): 7,442 +493 +2,451 −88 +5,270.
const KINDS = [
  ["ALUs working", "#f2a600", "#d28e05", "ADD, SUB, MUL, DIV or CMP executing"],
  ["Fetching instructions", "#257de0", "#338ced", "waiting for the next instruction from program memory"],
  ["Waiting on data memory", "#f47230", "#e76624", "a load or store in flight"],
  ["Fixed steps", "#00b894", "#00a888", "decode, register reads, write-back, dispatch between blocks"],
];
const DESIGNS = [
  ["gpu_one_core", "tiny-gpu", 7442, "The starting point: every instruction is fetched from memory, one at a time."],
  ["gpu_one_divergence", "+ a program counter per thread", 7935, "Lets threads that branch differently each follow their own path."],
  ["gpu_one_cache", "+ an instruction cache", 10386, "Keeps the program on the chip, so instructions stop coming from memory."],
  ["gpu_one_pipeline", "+ fetching ahead", 10298, "Fetches the next instruction while the current one runs."],
  ["gpu_one_warps", "+ a second warp", 15568, "Gives the ALUs a second group of threads to run while the first is busy elsewhere."],
];
const pct = (x, total) => `${(100 * x / total).toFixed(x / total < 0.1 ? 1 : 0)}%`;
function makeBars(counts) {
  const el = document.createElement("div");
  el.className = "fpc-bars";
  const dark = document.documentElement.dataset.theme !== "light";
  const colour = (k) => (dark ? KINDS[k][2] : KINDS[k][1]);
  const totals = DESIGNS.map(([id]) => counts[id].reduce((a, b) => a + b));
  const base = totals[0], max = Math.max(...totals);
  const ticks = [0, 10000, 20000, 30000].filter((v) => v <= max * 0.92);   // leave room for the unit at the end
  el.innerHTML =
    `<p class="fpc-intro">Distribution of clock cycles</p>
     <ul class="fpc-key">${KINDS.map(([n, , , what], k) => `<li><i style="background:${colour(k)}"></i><b>${n}</b>: ${what}</li>`).join("")}</ul>` +
    DESIGNS.map(([id, name, cells, cut], d) => {
      const v = counts[id], total = totals[d];
      const label = `${name}: ${fmt(total)} cycles, ${fmt(cells)} logic cells. ` + v.map((x, k) => `${KINDS[k][0]} ${fmt(x)} (${pct(x, total)})`).join(", ");
      return `<p class="fpc-row"><span class="fpc-name">${name}</span>
          <span class="fpc-tally">${fmt(total)} cycles${d ? ` · ${(base / total).toFixed(2)}× tiny-gpu` : ""} · ${fmt(cells)} cells</span></p>
        <div class="fpc-bar" role="img" aria-label="${label}" style="width:${100 * total / max}%">${v.map((x, k) =>
          `<span title="${KINDS[k][0]}: ${fmt(x)} cycles, ${pct(x, total)}" style="flex:${x};background:${colour(k)}"></span>`).join("")}</div>
        <p class="fpc-cut">${cut}</p>`;
    }).join("") +
    `<div class="fpc-axis">${ticks.map((v) => `<span style="left:${100 * v / max}%">${v ? `${v / 1000}k` : "0"}</span>`).join("")}<em>cycles</em></div>
     <p class="fpc-end">Left at 4,907 cycles, 6.29× fewer than tiny-gpu, on 2.09× the logic: fixed steps 51%, ALUs 19%, waiting on memory 18%, fetching 12%. The ALU work, 904 to 928 cycles, is about the same in every design; the fixed steps are the next thing to cut.</p>`;
  return el;
}

export async function attach(img, host, urls) {
  const counts = await (await fetch(new URL("rtl/breakdown.json", new URL(urls[0], location.href)))).json();
  host.hidden = false;
  host.replaceChildren();
  let bars = makeBars(counts);
  host.append(bars);
  const theme = new MutationObserver(() => { const b = makeBars(counts); bars.replaceWith(b); bars = b; });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => { theme.disconnect(); host.replaceChildren(); host.hidden = true; };
}
