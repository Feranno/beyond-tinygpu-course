// Real per-clock traces for the step 13-16 pictures, from the simulator behind Keep the ALUs Busy.
//   node trace.js ../../../../feranno.github.io/build-a-gpu     (writes traces.json here)
// Every number in the pictures comes from these runs of the ball kernel (255 threads, 25 instructions)
// on 2 cores x 4 lanes, 10-clock memory, 4 data channels, 1 program channel. The strips show core 0.
const fs = require("fs"), path = require("path");
const dir = process.argv[2];
const GPUSim = new Function(fs.readFileSync(path.join(dir, "sim.js"), "utf8") + ";return GPUSim")();
const m = fs.readFileSync(path.join(dir, "measure.js"), "utf8");
const PRE = m.slice(m.indexOf("const PRE = `") + 13, m.indexOf("`;", m.indexOf("const PRE")));
const b0 = m.indexOf("ball: {"), s0 = m.indexOf("src: PRE + `", b0) + 12;
const SRC = PRE + m.slice(s0, m.indexOf("` },", s0));
const src = SRC.split("\n").filter((l) => l.replace(/;.*/, "").trim()).map((l) => l.replace(/;.*|^\w+:/g, "").trim().replace(/\s+/g, " "));
if (src.length !== 25) throw Error("expected the 25-instruction ball kernel, got " + src.length);
const BASE = { cores: 2, lanes: 4, dch: 4, pch: 1, lat: 10, threads: 255 };
const MATH = /^(ADD|SUB|MUL|DIV|CMP)/;

function total(flags) {
  const r = GPUSim.run(SRC, { ...BASE, ...flags });
  return { clocks: r.cycles, busy: +(r.busy * 100).toFixed(1), mem: [...r.mem.slice(0, 256)] };
}
// One row per instruction (or per warp), one column per clock, like the guide's clocks().
function strip(flags, { from, n, perWarp }) {
  const T = GPUSim.run(SRC, { ...BASE, ...flags, trace: from + n + 400 }).trace;
  const rows = new Map(), seq = {}, was = {};
  const put = (key, name, t, w) => { if (t < from || t >= from + n) return; if (!rows.has(key)) rows.set(key, { name, at: [] }); rows.get(key).at.push([t - from, w]); };
  const step = (s) => s.st === "WAIT" && /^(LDR|STR)/.test(src[s.pc]) ? "M" : s.st === "EXECUTE" && MATH.test(src[s.pc]) ? "E" : s.st[0].replace("E", "e");
  T.forEach((slots, t) => slots.forEach((s, i) => {
    if (s.core) return;
    if (was[i] === "UPDATE") seq[i] = (seq[i] || 0) + 1; was[i] = s.st;
    if (s.st === "IDLE" || s.st === "DONE") return;
    if (perWarp) return put("w" + s.warp, `warp ${s.warp}`, t, step(s));
    const k = seq[i] || 0;
    put(i + "." + k, src[s.pc], t, step(s));
    if (s.st !== "FETCH" && s.f !== "IDLE" && s.fpc !== s.pc) put(i + "." + (k + 1), src[s.fpc], t, "F");
  }));
  if (perWarp) for (let t = from; t < from + n; t++) if (T[t].some((s) => !s.core && s.st === "EXECUTE" && MATH.test(src[s.pc]))) put("alu", "ALUs (math)", t, "E");
  return [...rows.values()].map(({ name, at }) => {
    const segs = [];
    for (const [c, w] of at) { const l = segs[segs.length - 1]; if (l && l[2] === w && l[0] + l[1] === c) l[1]++; else segs.push([c, 1, w]); }
    return { name, segs };
  });
}
// The clock at which core 0 starts block `block`'s instruction `pc` (the guide's data-at rule).
function startOf(flags, block, pc) {
  const T = GPUSim.run(SRC, { ...BASE, ...flags, trace: 6000, max: 6000 }).trace;
  return T.findIndex((t) => t[0].block >= block && t[0].pc === pc && t[0].st === (flags.pipeline ? "DECODE" : "FETCH"));
}
// Per lane: which instruction each lane of core 0 runs, or "masked", over one block's branch.
function lanes(flags, block) {
  const T = GPUSim.run(SRC, { ...BASE, ...flags, trace: 30000, max: 30000 }).trace;
  const br = src.findIndex((s) => s.startsWith("BRzp"));
  const t0 = T.findIndex((t) => t[0].block === block && t[0].pc === br && t[0].st === "EXECUTE");
  let t1 = t0; while (T[t1] && T[t1][0].block === block && T[t1][0].st !== "DONE") t1++;
  return { from: t0, n: t1 - t0, rows: [0, 1, 2, 3].map((j) => {
    const segs = [];
    for (let t = t0; t < t1; t++) {
      const s = T[t][0], cpc = flags.diverge ? Math.min(...s.pcs.filter((_, i) => s.live[i]), 255) : s.pcs[0];
      const on = s.live[j] && (!flags.diverge || s.pcs[j] === cpc), w = on ? src[cpc] : "masked", l = segs[segs.length - 1];
      if (l && l[2] === w) l[1]++; else segs.push([t - t0, 1, w]);
    }
    return { name: `lane ${j} (pixel ${block * 4 + j})`, segs };
  }) };
}

const STEPS = {
  cache:      { before: { diverge: true }, after: { diverge: true, icache: 32 } },
  pipeline:   { before: { diverge: true, icache: 32, coalesce: true }, after: { diverge: true, icache: 32, coalesce: true, pipeline: true } },
  warps:      { before: { diverge: true, icache: 32, coalesce: true, pipeline: true }, after: { diverge: true, icache: 32, coalesce: true, pipeline: true, warps: 4 } },
  divergence: { before: {}, after: { diverge: true } },
};
const out = { src };
for (const [k, { before, after }] of Object.entries(STEPS)) {
  const B = total(before), A = total(after);
  out[k] = { before: { flags: before, clocks: B.clocks, busy: B.busy }, after: { flags: after, clocks: A.clocks, busy: A.busy } };
  if (k === "warps") {
    for (const [side, f] of [["before", before], ["after", after]]) { const from = 1000; /* past start-up, before either run ends */ Object.assign(out[k][side], { from, rows: strip(f, { from, n: 60, perWarp: true }) }); }
  } else if (k === "divergence") {
    const ref = total({ ...after, cores: 1, lanes: 1, dch: 1 }).mem;
    out[k].ref = ref; out[k].before.mem = B.mem; out[k].after.mem = A.mem;
    out[k].before.wrong = B.mem.filter((v, i) => v !== ref[i]).length; out[k].after.wrong = A.mem.filter((v, i) => v !== ref[i]).length;
    // a block on core 0 (even block numbers) whose lanes disagree at the branch
    const wrong = B.mem.map((v, i) => v !== ref[i]), blk = [...Array(64).keys()].find((b) => b % 2 === 0 && wrong.slice(b * 4, b * 4 + 4).some(Boolean) && !wrong.slice(b * 4, b * 4 + 4).every(Boolean));
    out[k].block = blk; out[k].wrongLanes = [0, 1, 2, 3].filter((j) => wrong[blk * 4 + j]);
    for (const [side, f] of [["before", before], ["after", after]]) Object.assign(out[k][side], lanes(f, blk));
  } else {
    for (const [side, f] of [["before", before], ["after", after]]) { const from = startOf(f, 2, 4); Object.assign(out[k][side], { from, rows: strip(f, { from, n: 48 }) }); }
  }
}
fs.writeFileSync(path.join(__dirname, "traces.json"), JSON.stringify(out));
for (const k of Object.keys(STEPS)) console.log(k, out[k].before.clocks, "->", out[k].after.clocks, "busy", out[k].before.busy, "->", out[k].after.busy,
  out[k].before.rows.length, "rows /", out[k].after.rows.length, out[k].block !== undefined ? `block ${out[k].block} wrong ${out[k].before.wrong}->${out[k].after.wrong} lanes ${out[k].wrongLanes}` : "");
