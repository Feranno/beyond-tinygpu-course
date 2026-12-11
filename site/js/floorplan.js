// ================================================================
// The GPU card's floorplan slide: where each part of the GPU sits on the
// layout, and which parts work on each clock cycle of a vector add.
// Used by panel.js for a slide with `floorplan: "<json>"` (content.js).
//
// Everything drawn comes from projects/beyond-tinygpu/floorplan.json,
// built by tools/floorplan/ from the chip's own GDS and gate-level netlist
// and from the tapeout repo's matadd test run on the same RTL. Nothing is
// placed by hand: a cell is coloured by the module the netlist says it
// came from, and a module lights up on the cycles the waveform says it works.
//
// A slide whose `floorplan` is a list of two files compares two chips (js/fpcompare.js).
// render(url) draws the still picture (the slide's image).
// attach(img, host, url) lays the lit-up parts over that picture and puts
// the clock stepper in host; it returns a function that takes both away.
// Styles: css/style.css, "Floorplan stepper".
// ================================================================

// Slide 1's colours: fill for the legend swatch, stroke for the cells
export const CATS = {
  control: { name: "Control", fill: "#ffe6cc", cell: "#d79b00" },
  compute: { name: "Compute", fill: "#fff2cc", cell: "#d6b656" },
  storage: { name: "On-chip memory", fill: "#d5e8d4", cell: "#82b366" },
  access:  { name: "Memory access", fill: "#dae8fc", cell: "#6c8ebf" },
  other:   { name: "Other", fill: "#eeeeee", cell: "#b3b3b3" },
};
export const INK = "#1a1a1a", GREY = "#666", SPACER = "#f1f1f1";
export const FONT = "ui-monospace, 'SF Mono', Menlo, Consolas, monospace";

// The picture, in slide 1's units: 900 wide, drawn at twice that
const W = 900, SCALE = 2;
const MAP = { x: 32, y: 104, w: 836 };
// The strip under the map: each cycle gets the colour of the first test it passes
const STRIP = [
  [(c, alu) => (c[4] & alu) !== 0, "#d6b656", "ALUs working"],
  [(c) => c[0] === 1, "#6c8ebf", "Fetching"],
  [(c) => c[0] === 4, "#a9c0e0", "Waiting on memory"],
  [() => true, "#d79b00", "Other steps"],
];
const STAGES = ["Between blocks", "Fetch", "Decode", "Request", "Wait", "Execute", "Update", "Done"];

let cache = null;                                    // { url, data, geom }
async function load(url) {
  if (cache?.url === url) return cache;
  const data = await (await fetch(url)).json();
  const [dw, dh] = data.die;
  const k = MAP.w / dw;
  const map = { ...MAP, h: dh * k, k, dh };
  const height = Math.ceil(map.y + map.h + 84);
  // Tags: one per ALU and register file, and the fetch-and-decode block. Each
  // goes where its cells are densest (a few stray cells sit far from the rest,
  // so the average position can land on another module's patch).
  const centre = (ids) => {
    const nx = 14, ny = 6, bins = new Float64Array(nx * ny);
    for (const id of ids) {
      const r = data.groups.find((g) => g.id === id).rects;
      for (let i = 0; i < r.length; i += 4) {
        const bx = Math.min(nx - 1, Math.floor((r[i] + r[i + 2] / 2) / dw * nx));
        const by = Math.min(ny - 1, Math.floor((r[i + 1] + r[i + 3] / 2) / dh * ny));
        bins[by * nx + bx] += r[i + 2] * r[i + 3];
      }
    }
    // the densest 2 × 2 block of bins, so a patch split across a bin edge still wins
    let best = 0, at = [0, 0];
    for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
      const s = bins[y * nx + x] + bins[y * nx + x + 1] + bins[(y + 1) * nx + x] + bins[(y + 1) * nx + x + 1];
      if (s > best) { best = s; at = [x + 1, y + 1]; }
    }
    return toPx(map, at[0] / nx * dw, at[1] / ny * dh);
  };
  const tags = [];
  for (let t = 0; t < 4; t++) {
    tags.push({ text: `ALU ${t}`, at: centre([`alu.t${t}`]), ids: [`alu.t${t}`] });
    tags.push({ text: `Registers ${t}`, at: centre([`registers.t${t}`]), ids: [`registers.t${t}`] });
  }
  tags.push({ text: "Fetch, decode", at: centre(["fetcher", "decoder", "program_mem_controller"]),
              ids: ["fetcher", "decoder", "program_mem_controller"] });
  cache = { url, data, map, height, tags };
  return cache;
}

function toPx(map, x, y) {                          // layout units → picture px (y up → y down)
  return [map.x + x * map.k, map.y + (map.dh - y) * map.k];
}

export function fillRects(ctx, map, r, colour) {
  ctx.fillStyle = colour;
  for (let i = 0; i < r.length; i += 4) {
    const [x, y] = toPx(map, r[i], r[i + 1] + r[i + 3]);
    ctx.fillRect(x, y, Math.max(r[i + 2] * map.k - 0.25, 0.4), r[i + 3] * map.k - 0.25);
  }
}

export function drawTag(ctx, text, [x, y], lit) {
  ctx.font = `600 13px ${FONT}`;
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = lit ? INK : "rgba(255,255,255,0.92)";
  ctx.strokeStyle = INK; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - 10, w, 20, 3); ctx.fill(); ctx.stroke();
  ctx.fillStyle = lit ? "#fff" : INK;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, x, y + 0.5);
}

// ---------- the still picture ----------
export async function render(url) {
  if (Array.isArray(url)) return import("./fpcompare.js").then((m) => m.render(url));   // two chips, one clock
  if (url?.race) return import("./fpcompare.js").then((m) => m.renderRace(url.race));   // the whole run, both chips
  const { data, map, height, tags } = await load(url);
  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE; canvas.height = height * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, height);

  ctx.fillStyle = INK; ctx.font = `700 24px ${FONT}`; ctx.textBaseline = "alphabetic";
  ctx.fillText("Which parts work on each clock cycle", 32, 48);
  ctx.fillStyle = GREY; ctx.font = `16px ${FONT}`;
  ctx.fillText("Each cell coloured by its module. While the run plays, idle parts fade.", 32, 76);

  fillRects(ctx, map, data.spacers, SPACER);
  for (const g of data.groups) fillRects(ctx, map, g.rects, CATS[g.cat].cell);
  ctx.strokeStyle = "#999"; ctx.lineWidth = 1;
  ctx.strokeRect(map.x - 0.5, map.y - 0.5, map.w + 1, map.h + 1);
  for (const t of tags) drawTag(ctx, t.text, t.at, false);

  // Legend: slide 1's four kinds, plus glue, each with its share of the working area
  const share = {};
  for (const g of data.groups) share[g.cat] = (share[g.cat] ?? 0) + g.share;
  let x = 32;
  const y = map.y + map.h + 34;
  ctx.font = `14px ${FONT}`; ctx.textBaseline = "middle";
  for (const [id, c] of Object.entries(CATS)) {
    ctx.fillStyle = c.cell; ctx.fillRect(x, y - 8, 16, 16);
    ctx.fillStyle = INK; ctx.textAlign = "left";
    const label = `${c.name} ${Math.round(share[id] * 100)}%`;
    ctx.fillText(label, x + 24, y + 1);
    x += 24 + ctx.measureText(label).width + 22;
  }
  ctx.fillStyle = GREY; ctx.font = `13px ${FONT}`;
  ctx.fillText("Share of the area of cells that do work. Other: glue logic, clock tree, pin interface.", 32, y + 30);

  const blob = await new Promise((done) => canvas.toBlob(done, "image/png"));
  return URL.createObjectURL(blob);
}

// ---------- the stepper ----------
export async function attach(img, host, url) {
  if (Array.isArray(url)) return import("./fpcompare.js").then((m) => m.attach(img, host, url));
  if (url?.race) return import("./fpcompare.js").then((m) => m.attachRace(img, host, url.race));
  const { data, map, height, tags } = await load(url);
  const cycles = data.cycles;
  const groupIndex = Object.fromEntries(data.groups.map((g, k) => [g.id, k]));
  const ALU = 1 << groupIndex["alu.t0"];

  // Over the picture: a canvas the picture's size; pointer events go through it
  const overlay = document.createElement("canvas");
  overlay.className = "fp-overlay";
  overlay.setAttribute("aria-hidden", "true");
  img.insertAdjacentElement("afterend", overlay);
  const place = () => {
    overlay.style.left = `${img.offsetLeft}px`;
    overlay.style.top = `${img.offsetTop}px`;
    overlay.style.width = `${img.offsetWidth}px`;
    overlay.style.height = `${img.offsetHeight}px`;
    const dpr = devicePixelRatio || 1;
    overlay.width = Math.round(img.offsetWidth * dpr);
    overlay.height = Math.round(img.offsetHeight * dpr);
    draw();
  };

  host.hidden = false;
  host.innerHTML = `
    <p class="fp-tally"></p>
    <p class="fp-split"></p>
    <canvas class="fp-strip" role="slider" tabindex="0" aria-label="Clock cycle"
      aria-valuemin="1" aria-valuemax="${cycles.length}"></canvas>
    <p class="fp-key">${STRIP.map(([, c, name]) => `<span><i style="background:${c}"></i>${name}</span>`).join("")}</p>
    <div class="fp-controls">
      <button type="button" class="fp-back" aria-label="One cycle back">◀</button>
      <button type="button" class="fp-play" aria-label="Play">▶</button>
      <button type="button" class="fp-next" aria-label="One cycle on">▶|</button>
      <span class="fp-cycle"></span>
    </div>
    <p class="fp-now"><code class="fp-ins"></code> <span class="fp-block"></span></p>
    <p class="fp-stage"></p>`;
  const $ = (s) => host.querySelector(s);
  const strip = $(".fp-strip"), play = $(".fp-play");
  // What the strip shows for a cycle: the first kind that applies
  const kindOf = (c) => STRIP.findIndex(([test]) => test(c, ALU));
  const kinds = cycles.map(kindOf);

  // Running counts up to each cycle, so scrubbing anywhere is instant
  const tally = [];
  let alu = 0, fetch = 0, wait = 0;
  for (const c of cycles) {
    if (c[4] & ALU) alu++;
    if (c[0] === 1) fetch++;
    if (c[0] === 4) wait++;
    tally.push([alu, fetch, wait]);
  }

  let at = -1, timer = null;                        // -1: nothing lit, the still picture shows

  // The strip: one sliver per cycle, the whole run end to end
  function drawStrip() {
    const dpr = devicePixelRatio || 1, w = strip.clientWidth, h = strip.clientHeight;
    if (!w) return;
    strip.width = Math.round(w * dpr); strip.height = Math.round(h * dpr);
    const ctx = strip.getContext("2d");
    ctx.scale(dpr, dpr);
    const step = w / cycles.length;
    kinds.forEach((k, i) => {
      ctx.fillStyle = STRIP[k][1];
      ctx.fillRect(i * step, 4, Math.max(step, 1.5), h - 8);   // at least 1.5 px, so one cycle shows
    });
    if (at >= 0) {
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillRect((at + 1) * step, 4, w - (at + 1) * step, h - 8);     // what hasn't run yet
      ctx.fillStyle = getComputedStyle(host).color;
      ctx.fillRect(Math.min(w - 2, (at + 0.5) * step - 1), 0, 2, h);   // the playhead
    }
  }
  const seek = (e) => {
    const r = strip.getBoundingClientRect();
    stop(); show(Math.floor((e.clientX - r.left) / r.width * cycles.length));
  };
  strip.addEventListener("pointerdown", (e) => {
    strip.setPointerCapture(e.pointerId); seek(e);
    const move = (m) => seek(m);
    strip.addEventListener("pointermove", move);
    strip.addEventListener("pointerup", () => strip.removeEventListener("pointermove", move), { once: true });
  });
  strip.addEventListener("keydown", (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1, PageDown: -20, PageUp: 20 }[e.key];
    if (d) { e.preventDefault(); e.stopPropagation(); stop(); show(at + d); }
  });

  function stageText([state, pc, , fetching]) {
    const op = (data.program[pc] ?? "").split(" ")[0];
    switch (state) {
      case 0: return "Between blocks: the dispatcher hands the core its next 4 threads.";
      case 1: return fetching
        ? `Fetch: the fetcher asks the host for the instruction at address ${pc}. Each byte crosses the pins on its own handshake.`
        : "Fetch: the instruction has arrived.";
      case 2: return `Decode: the decoder turns ${op} into control signals.`;
      case 3: return op === "LDR" || op === "STR"
        ? "Request: each thread reads its registers, and its load/store unit (LSU) asks the host for memory."
        : "Request: each thread reads its registers.";
      case 4: return op === "LDR" || op === "STR"
        ? "Wait: the core waits until every LSU has its answer. The host answers one byte at a time."
        : "Wait: no memory access in this instruction, so the wait is one cycle.";
      case 5: return ["ADD", "SUB", "MUL", "DIV", "CMP"].includes(op)
        ? "Execute: all four ALUs calculate at once, one per thread."
        : `Execute: ${op} gives the ALUs nothing to do.`;
      case 6: return op === "RET"
        ? "Update: every thread reached RET, so this block is finished."
        : "Update: results go back into the registers and the program counter moves on.";
      default: return "Done: the core reports that the block is finished.";
    }
  }

  function draw() {
    const ctx = overlay.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    if (at < 0) return;
    const s = overlay.width / W;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    // Fade the whole map, then draw the working parts at full strength
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillRect(map.x - 1, map.y - 1, map.w + 2, map.h + 2);
    const mask = cycles[at][4];
    data.groups.forEach((g, k) => {
      if (mask & (1 << k)) fillRects(ctx, map, g.rects, CATS[g.cat].cell);
    });
    for (const t of tags) {
      const lit = t.ids.some((id) => mask & (1 << groupIndex[id]));
      drawTag(ctx, t.text, t.at, lit);
    }
  }

  function show(k) {
    at = Math.max(0, Math.min(cycles.length - 1, k));
    const c = cycles[at];
    strip.setAttribute("aria-valuenow", at + 1);
    $(".fp-cycle").textContent = `cycle ${at + 1} of ${cycles.length}`;
    $(".fp-ins").textContent = c[0] === 0 ? "—" : data.program[c[1]] ?? "";
    $(".fp-block").textContent = `block ${c[2]}, threads ${c[2] * 4}–${c[2] * 4 + 3} · ${STAGES[c[0]]}`;
    $(".fp-stage").textContent = stageText(c);
    const [a, f, w] = tally[at], n = at + 1;
    $(".fp-tally").textContent = `ALUs working: ${a} of ${n} cycles (${(100 * a / n).toFixed(1)}%)`;
    $(".fp-split").textContent = `Fetching instructions: ${f}. Waiting on memory: ${w}.`;
    draw();
    drawStrip();
  }

  function stop() {
    clearInterval(timer); timer = null;
    play.textContent = "▶"; play.setAttribute("aria-label", "Play");
  }
  function start() {
    if (at >= cycles.length - 1) at = -1;
    play.textContent = "❚❚"; play.setAttribute("aria-label", "Pause");
    timer = setInterval(() => {
      if (at >= cycles.length - 1) return stop();
      show(at + 1);
    }, 1000 / 20);                                  // 20 cycles a second, every cycle the same: the run takes 37 s
  }
  play.addEventListener("click", () => (timer ? stop() : start()));
  $(".fp-back").addEventListener("click", () => { stop(); show(at - 1); });
  $(".fp-next").addEventListener("click", () => { stop(); show(at + 1); });

  $(".fp-stage").textContent = "A vector add: 8 threads, in 2 blocks of 4, on this chip's RTL.";
  $(".fp-cycle").textContent = `${cycles.length} cycles`;
  $(".fp-tally").textContent = `ALUs working: ${alu} of ${cycles.length} cycles (${(100 * alu / cycles.length).toFixed(1)}%)`;
  $(".fp-split").textContent = `Fetching instructions: ${fetch}. Waiting on memory: ${wait}.`;

  const watch = new ResizeObserver(() => { place(); drawStrip(); });
  watch.observe(img);
  watch.observe(strip);
  place();
  drawStrip();
  // The run is the point of this slide: it starts on its own, unless motion is reduced
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) start();

  return () => {
    stop();
    watch.disconnect();
    overlay.remove();
    host.replaceChildren();
    host.hidden = true;
  };
}
