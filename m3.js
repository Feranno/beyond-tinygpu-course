// M2: one page per part. The part's diagram and end state at the top; the strips that this part
// writes, with their code hidden, as the spec; your file and the real tests beside them. When the
// part passes, each strip shows the worked code and its questions. Talks to /api/course/* like app.js.
import { LESSONS, TERMS } from "./lessons/index.js";
import { UNLOCKS, unlockCard } from "./unlocks.js";
import { zero } from "./zero.js";
import { esc, inline, md } from "./md.js";

const $ = (q, r = document) => r.querySelector(q);
const params = new URLSearchParams(location.search);
const S = { st: null, step: null, part: null, content: "", saved: "", run: null, running: false };

async function api(path, body) {
  if (body !== undefined) throw new Error("This copy is read-only.");
  const [p, q] = path.split("?"), a = new URLSearchParams(q || "");
  const file = p === "/api/course" ? "course" : p === "/api/course/guide" ? `guide/${a.get("step")}-${a.get("part")}`
    : p === "/api/course/file" ? `file/${a.get("step")}` : p === "/api/m3/cells" ? `cells/${a.get("step")}` : null;
  if (!file) throw new Error("This copy is read-only.");
  const r = await fetch(`./data/${file}.json`);
  if (!r.ok) throw new Error(r.statusText);
  return r.json();
}

const stepOf = (id) => S.st.steps.find((s) => s.id === id);
const lessonOf = (id) => LESSONS.find((l) => l.ID === id);

// m3 fix 5 (and fix 4's numbers for the ALU): sections added to a guide part, measured in this session
const EXTRA = {
  "alu-2": { after: "Your task", h: "What each operation costs", md: `Yosys, the tool that turns SystemVerilog into gates, counts each 8-bit operation on its own (generic gates, \`synth -flatten\`):

| Line | Gates |
|---|---|
| \`assign y = a + b;\` | 34 |
| \`assign y = a - b;\` | 34 |
| \`assign y = a * b;\` | 140 |
| \`assign y = a / b;\` | 202 |

Each is one line of code, but divide costs about 6 times what add does. The worked ALU, all four operations plus the compare, is 478 gates.` },
  "registers-1": { after: "The SystemVerilog you need", h: "Why <= and not =: a swap", md: `Two registers that swap on every clock edge, \`a\` starting at 1 and \`b\` at 2:

\`\`\`systemverilog
always_ff @(posedge clk) begin
  a <= b;
  b <= a;
end
\`\`\`

Run in Icarus Verilog, three edges:

| | with \`<=\` | with \`=\` |
|---|---|---|
| after edge 1 | a=2, b=1 | a=2, b=2 |
| after edge 2 | a=1, b=2 | a=2, b=2 |
| after edge 3 | a=2, b=1 | a=2, b=2 |

With \`<=\`, both lines read the values from *before* the edge, so they really swap: that's two flip-flops wired to each other. With \`=\`, the first line changes \`a\` straight away, so the second line reads the new \`a\` and \`b\` gets its own value back. The 1 is lost on the first edge.

Your registers have one \`<=\` per box, so \`=\` would pass the tests here. It breaks as soon as a block reads a flip-flop that the same block also writes, as the swap does. M3 checks for it: a \`=\` inside \`always_ff\` shows up under the tests.` },
};

function taskFirst(text, key) {
  const parts = text.split(/^(?=## )/m);
  const lead = parts[0].startsWith("## ") ? "" : parts.shift();
  const sec = parts.map((p) => ({ h: p.match(/^## (.*)/)[1].trim(), body: p.replace(/^## .*\n/, "") }));
  const ex = EXTRA[key];
  if (ex) { const i = sec.findIndex((x) => x.h === ex.after); sec.splice(i < 0 ? sec.length : i + 1, 0, { h: ex.h, body: ex.md, added: true }); }
  const ti = sec.findIndex((x) => x.h === "Your task");
  if (ti < 0) return md(text);
  const words = (b) => b.split(/\s+/).filter(Boolean).length;
  const fold = (x, open) => `<details class="fold${x.added ? " added" : ""}" ${open ? "open" : ""}><summary>${esc(x.h)} <span class="n">${words(x.body)} words${x.added ? " · new in M3" : ""}</span></summary><div class="md">${md(x.body)}</div></details>`;
  const before = sec.slice(0, ti), task = sec[ti], ex2 = sec.find((x) => x.h === "Examples");
  const after = sec.slice(ti + 1).filter((x) => x !== ex2);
  return `${lead.trim() ? md(lead) : ""}
    <section class="task"><h3>Your task</h3>${md(task.body.replace(/the table above/g, "the table below"))}${ex2 ? fold(ex2, false) : ""}</section>
    <p class="foldlabel">Read when you need it</p>${before.map((x) => fold(x, /^\|[-| ]+\|$/m.test(x.body) && /table above/.test(task.body))).join("")}
    <p class="foldlabel">When it fails</p>${after.map((x) => fold(x, false)).join("")}`;
}
const firstOpen = (s) => { const k = s.done_parts.indexOf(false); return k < 0 ? s.parts.length : k + 1; };
const passed = () => stepOf(S.step).done_parts[S.part - 1];
const url = (step, part) => `./?step=${step}&part=${part}`;

// ------------------------------------------------------------ the strips of a part
const inPart = (L, n) => L.STRIPS.map((s, k) => [s, k]).filter(([s]) => (s.parts ?? [1]).includes(n));
const earlier = (L, n) => L.STRIPS.map((s, k) => [s, k]).filter(([s]) => !(s.parts ?? [1]).includes(n) && Math.min(...(s.parts ?? [1])) < n);

function partNote(s) {
  const p = (s.parts ?? [1]).filter((x) => x !== S.part);
  if (!p.length) return "";
  const before = p.filter((x) => x < S.part), after = p.filter((x) => x > S.part);
  return [before.length ? `started in part ${before.join(", ")}` : "", after.length ? `grows in part ${after.join(", ")}` : ""].filter(Boolean).join("; ");
}

function svLine(l) {
  const i = l.indexOf("//");
  return i < 0 ? esc(l) : esc(l.slice(0, i)) + `<span class="cm">${esc(l.slice(i))}</span>`;
}
const ranges = (s) => (!s.lines.length ? [] : Array.isArray(s.lines[0]) ? s.lines : [s.lines]);
const lineCount = (s) => ranges(s).reduce((t, [a, b]) => t + b - a + 1, 0);
const rangeText = (s) => ranges(s).map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(", ");
function code(L, s) {   // each range of the strip, with a gap mark between ranges
  const lines = L.CODE.split("\n");
  return ranges(s).map(([a, b]) => lines.slice(a - 1, b).map((l, j) => `<div class="ln"><i>${a + j}</i><span>${svLine(l) || " "}</span></div>`).join("")).join('<div class="ln gap"><i>⋮</i><span></span></div>');
}

// terms: new the first time any strip of any lesson so far uses them
function termsFold(L, k) {
  const ids = L.STRIPS[k].terms ?? [];
  if (!ids.length) return "";
  const seen = new Set();
  const li = LESSONS.indexOf(L);
  LESSONS.slice(0, li).forEach((l) => l.STRIPS.forEach((s) => s.terms.forEach((t) => seen.add(t))));
  L.STRIPS.slice(0, k).forEach((s) => s.terms.forEach((t) => seen.add(t)));
  const fresh = ids.filter((t) => !seen.has(t)).length;
  return `<details class="tf"><summary>${ids.length} term${ids.length > 1 ? "s" : ""}${fresh ? `, ${fresh} new` : ""}</summary><ul class="terms">${ids.map((id) => {
    const t = TERMS[id];
    return `<li><b>${esc(t.word)}</b> ${seen.has(id) ? esc(t.short) : `<span class="new">new</span> ${esc(t.full)}`}</li>`;
  }).join("")}</ul></details>`;
}

function guessBox(q, a, key) {
  const d = document.createElement("div"); d.className = "guess";
  d.innerHTML = `<p class="q">${inline(q)}</p><textarea rows="1" placeholder="your guess"></textarea><button type="button" disabled>check</button><p class="a" hidden>${inline(a)}</p>`;
  const ta = $("textarea", d), b = $("button", d);
  ta.value = sessionStorage.getItem(key) ?? ""; b.disabled = !ta.value.trim();
  ta.oninput = () => { sessionStorage.setItem(key, ta.value); b.disabled = !ta.value.trim(); };
  ta.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (!b.disabled) b.click(); } };
  b.onclick = () => { $(".a", d).hidden = false; b.hidden = true; };
  return d;
}
function pickBox(s) {
  const d = document.createElement("div"); d.className = "opts";
  d.innerHTML = `<p class="q">${inline(s.pick.q)}</p>`;
  const bs = s.pick.options.map(([t, why, ok]) => {
    const b = document.createElement("button"); b.type = "button"; b.textContent = t;
    b._r = (mine) => { if (ok || mine) { b.className = ok ? "ok" : "no"; b.insertAdjacentHTML("beforeend", `<span class="why">${esc((ok ? "in the code: " : "") + why)}</span>`); } b.disabled = true; };
    d.append(b); return b;
  });
  bs.forEach((b) => (b.onclick = () => bs.forEach((x) => x._r(x === b))));
  return d;
}

// ------------------------------------------------------------ the page
function nav() {
  const steps = S.st.steps;
  const row = (st, k) => {
    const cls = [st.id === S.step && !S.home ? "on" : "", st.complete ? "done" : st.id === S.st.current ? "now" : "", st.unlocked || st.complete ? "" : "locked"].join(" ");
    const pips = `<span class="bar">${st.done_parts.map((d) => `<i class="${d ? "ok" : ""}"></i>`).join("")}</span>`;
    let h = `<li class="${cls}"><a href="${url(st.id, st.complete ? 1 : Math.min(firstOpen(st), st.parts.length))}" title="${esc(st.objective || st.title)}">
      <span class="num">${k + 1}</span><span class="nm">${esc(lessonOf(st.id)?.TITLE ?? st.title)}</span>${pips}</a>`;
    if (st.id === S.step && !S.home) h += `<ol class="sub">${st.parts.map((p, i) =>
      `<li class="${p.n === S.part ? "on" : ""} ${st.done_parts[i] ? "done" : ""}"><a href="${url(st.id, p.n)}">${st.done_parts[i] ? "✓" : p.n} ${esc(p.title)}</a></li>`).join("")}</ol>`;
    return h + "</li>";
  };
  const done = steps.reduce((t, x) => t + x.done_parts.filter(Boolean).length, 0), total = steps.reduce((t, x) => t + x.parts.length, 0);
  $("#rail").innerHTML = `<a class="home ${S.home ? "on" : ""}" href="./?home=1">beyond-tinygpu<span class="n">read-only: the worked code for every part</span></a>
    <a class="zerolink ${S.zero ? "on" : ""}" href="./?zero=1"><span class="num">0</span>making shader kernels go brrr</a>
    <span class="grp">1–12 · tiny-gpu</span><ol>${steps.slice(0, 12).map((x, k) => row(x, k)).join("")}</ol>
    <span class="grp">13–17 · beyond tiny-gpu</span><ol>${steps.slice(12).map((x, k) => row(x, k + 12)).join("")}</ol>`;
  if (S.home || S.zero) { $("#parts").innerHTML = ""; return; }
  const s = stepOf(S.step), k = steps.indexOf(s);
  $("#parts").innerHTML = `<div class="where">Step ${k + 1} of ${steps.length}: ${esc(lessonOf(s.id)?.TITLE ?? s.title)} · part ${S.part} of ${s.parts.length}</div>` + s.parts.map((p, i) =>
    `<a class="${p.n === S.part ? "on" : ""} ${s.done_parts[i] ? "done" : ""} ${!s.done_parts[i] && p.n === firstOpen(s) ? "now" : ""}" href="${url(S.step, p.n)}">${s.done_parts[i] ? "✓ " : ""}Part ${p.n}: ${esc(p.title)}</a>`).join("");
}

// ------------------------------------------------------------ home: One step's course page
function home() {
  const steps = S.st.steps, cur = stepOf(S.st.current), ck = steps.indexOf(cur), cp = Math.min(firstOpen(cur), cur.parts.length);
  const done = steps.reduce((t, x) => t + x.done_parts.filter(Boolean).length, 0), total = steps.reduce((t, x) => t + x.parts.length, 0);
  const row = (st, k) => `<li class="${st.complete ? "done" : st.id === S.st.current ? "now" : st.unlocked ? "" : "locked"}">
    <a href="${url(st.id, st.complete ? 1 : Math.min(firstOpen(st), st.parts.length))}"><span class="num">${k + 1}</span>
    <span class="t"><b>${esc(lessonOf(st.id)?.TITLE ?? st.title)}</b><span>${esc(st.objective || st.why || "")}</span></span>
    <span class="bar">${st.done_parts.map((d) => `<i class="${d ? "ok" : ""}"></i>`).join("")}</span></a></li>`;
  document.querySelector(".grid").classList.add("homegrid");
  $("#right").remove();
  $("#left").innerHTML = `<section class="homepage">
    <h1>Build a GPU yourself, one tested part at a time</h1>
    <p class="end">At the end, your GPU draws the ball in <b>4,907 cycles</b> with every pixel right. tiny-gpu takes <b>30,849</b> and gets <b>46 pixels wrong</b>. Then your design is laid out as a chip.</p>
    <p class="go"><a class="btn primary" href="${url(cur.id, cp)}">Continue: step ${ck + 1}, ${esc(lessonOf(cur.id)?.TITLE ?? cur.title)}, part ${cp}</a><span class="n">read-only: the worked code for every part</span></p>
    <p class="zerogo"><a href="./?zero=1">Module 0: making shader kernels go brrr</a> <span class="n">the GPU card from the website: the slides, gallery and links</span></p>
    <h2>Steps 1–12: tiny-gpu <span class="n">your GPU runs matadd (C = A + B) on 2 cores × 4 threads</span></h2>
    <ol class="course">${steps.slice(0, 12).map((x, k) => row(x, k)).join("")}</ol>
    <h2>Steps 13–17: beyond tiny-gpu <span class="n">each adds one thing and is measured on the ball</span></h2>
    <ol class="course">${steps.slice(12).map((x, k) => row(x, k + 12)).join("")}</ol>
  </section>`;
}

function left() {
  const L = lessonOf(S.step), s = stepOf(S.step), p = s.parts[S.part - 1], idx = S.st.steps.indexOf(s);
  const el = $("#left"), done = passed();
  el.innerHTML = `
    <section class="endstate">
      <span class="n">step ${idx + 1} · part ${S.part} of ${s.parts.length}</span>
      <h2>${esc(p.title)}</h2>
      <p class="end"><span class="k">When the step is done</span> ${inline(L.END)}</p>
      <details class="pic" ${S.part === 1 ? "open" : ""}><summary>Where it sits</summary><a href="./end/${S.step}.svg" target="_blank" rel="noopener"><img src="./end/${S.step}.svg" alt="Where ${esc(s.title)} sits, and the finished module's ports"></a></details>
    </section>
    <section class="recall" id="recall"></section>
    <section class="spec">
      <div class="spechead"><h2>${L.STRIPS.some((x) => x.md) ? "This part" : "Write these"}</h2><span class="n">the worked code is below</span></div>
      <ol class="strips" id="strips"></ol>
      ${earlier(L, S.part).length ? `<details class="already"><summary>Already in your file from earlier parts</summary><ul>${earlier(L, S.part).map(([x, k]) => `<li><span class="n">${x.parts ? `part ${x.parts[0]}` : k + 1}</span> ${esc(x.title)}</li>`).join("")}</ul></details>` : ""}
    </section>
    ${L.STRIPS.some((x) => x.md) ? "" : `<details class="guide" id="guide"><summary>The guide for this part</summary><div class="md">loading</div></details>`}
    <p class="next" id="nextp"></p>`;

  // recall: the previous part's questions, or the last step's recall cards for part 1
  const rc = $("#recall");
  let cards = [];
  if (S.part > 1) cards = inPart(L, S.part - 1).map(([x]) => x.predict).slice(0, 3);
  else { const prev = LESSONS[LESSONS.indexOf(L) - 1]; if (prev) cards = prev.RECALL.slice(0, 2); }
  if (cards.length) {
    rc.innerHTML = `<h2>Before you start <span class="opt">from ${S.part > 1 ? `part ${S.part - 1}` : esc(LESSONS[LESSONS.indexOf(L) - 1].TITLE)}</span></h2><ol class="ex"></ol>`;
    cards.forEach(([q, a], i) => { const li = document.createElement("li"); li.append(guessBox(q, a, `m2.r.${S.step}.${S.part}.${i}`)); $(".ex", rc).append(li); });
  } else rc.remove();

  const ol = $("#strips");
  inPart(L, S.part).forEach(([x, k]) => {
    const li = document.createElement("li"); li.className = "card" + (done ? " open" : "");
    const note = partNote(x);
    li.innerHTML = x.md ? `
      <div class="md guidetext">${taskFirst(x.md, (x.guide || "").replace(".md", ""))}</div>
      ${done ? (ranges(x).length ? `<div class="worked"><span class="k">worked code, lines ${rangeText(x)}</span><div class="code">${code(L, x)}</div></div>` : `<p class="n">This part adds no code: the tests measure what you built.</p>`) + `<div class="qs"></div>` : ""}` : `<span class="n">strip ${k + 1} · ${lineCount(x)} line${lineCount(x) > 1 ? "s" : ""}${note ? ` · ${note}` : ""}</span>
      <h3>${esc(x.title)}</h3>
      <dl class="slots">${x.problem ? `<dt>Problem</dt><dd>${inline(x.problem)}</dd>` : ""}<dt>Does</dt><dd>${inline(x.does)}</dd>${x.why ? `<dt>Why</dt><dd>${inline(x.why)}</dd>` : ""}${x.cost ? `<dt>Cost</dt><dd>${inline(x.cost)}</dd>` : ""}</dl>
      ${termsFold(L, k)}
      ${done ? `<div class="worked"><span class="k">worked code, lines ${rangeText(x)}</span><div class="code">${code(L, x)}</div></div><div class="qs"></div>` : ""}`;
    if (done) { const qs = $(".qs", li); qs.append(guessBox(x.predict[0], x.predict[1], `m2.p.${S.step}.${k}`), pickBox(x)); }
    ol.append(li);
  });

  if (done) api(`/api/m3/cells?step=${S.step}`).then((c) => {
    if (c.cells == null) return;
    const box = document.createElement("section"); box.className = "cost";
    box.innerHTML = `<h3>What it costs in gates</h3>
      <p><b>${c.cells.toLocaleString()}</b> gates, <b>${c.flipflops.toLocaleString()}</b> of them flip-flops <span class="n">Yosys, generic gates, from the worked code</span></p>
      ${c.cells === 0 ? `<p class="n">0: so far it's only wires. Cutting a signal into slices costs nothing in hardware.</p>` : ""}`;
    $("#nextp").before(box);
  });
  if ($("#guide")) api(`/api/course/guide?step=${S.step}&part=${S.part}`).then((g) => { $("#guide .md").innerHTML = md(g.text); }).catch(() => { $("#guide .md").textContent = "The guide couldn't be loaded."; });

  const np = $("#nextp");
  if (done) {
    const nextPart = s.parts[S.part], nextStep = S.st.steps[idx + 1];
    np.innerHTML = nextPart ? `<a class="btn primary" href="${url(S.step, S.part + 1)}">Next: part ${S.part + 1}, ${esc(nextPart.title)}</a>`
      : nextStep ? `<a class="btn primary" href="${url(nextStep.id, 1)}">Step done. Next: ${esc(lessonOf(nextStep.id)?.TITLE ?? nextStep.title)}</a>` : "Your GPU is complete.";
  } else np.remove();
  milestone(s);
}

// ------------------------------------------------------------ finish lines: the chips, and the ball
// Numbers: counted from each chip's .gds the same way (cells = standard cells minus fill, tap, decap and diodes);
// the 8x2 is Feranno/tt-beyond-tinygpu's two-warps run 48035242499 (commit a3284e5), sky130, 0 flow errors.
// Clock counts: course/tests/bench_common.py CARD. Ball pixels: img/ball.json (from guide/end/traces.json).
const VIEW = "https://gds-viewer.tinytapeout.com/?model=";
const CHIP_3X2 = { src: "./img/chip-3x2-tinygpu.jpg", w: 509, h: 226, name: "tiny-gpu's design (one core), laid out",
  facts: "3x2 tiles, 509 × 226 µm, sky130 · 7,174 cells, 1,027 of them flip-flops",
  gds: "https://feranno.github.io/projects/beyond-tinygpu/tt_um_beyond_tinygpu.gds" };
const CHIP_8X2 = { src: "./img/chip-8x2.jpg", w: 1378, h: 226, name: "Your GPU, laid out",
  facts: "8x2 tiles, 1,378 × 226 µm, sky130 · 17,063 cells, 2,873 of them flip-flops",
  gds: "https://raw.githubusercontent.com/Feranno/tt-beyond-tinygpu/tinytapeout-layout/tt_um_feranno_beyond_tinygpu.gds" };
const chipFig = (c, scale) => `<figure class="chip"><img src="${c.src}" alt="${esc(c.name)}: the layout, one colour per layer" style="width:${scale}%"><figcaption><b>${esc(c.name)}</b><span class="n">${esc(c.facts)}</span><a href="${VIEW}${c.gds}" target="_blank" rel="noopener">Open it in 3D in Tiny Tapeout's viewer</a></figcaption></figure>`;
const SAME = [
  "The instruction set: 16-bit instructions, 8-bit data, R0 to R12 plus the three read-only thread registers.",
  "Per thread: registers, an ALU, an LSU and a PC, four threads to a block.",
  "One fetcher and one decoder per instruction stream, and the same stages: FETCH, DECODE, REQUEST, WAIT, EXECUTE, UPDATE.",
  "Memory outside the chip, reached through the valid/ready handshake; on Tiny Tapeout, through the same pins and host bridge.",
];
const DIFF = [
  ["Branches", "tiny-gpu's design follows thread 0's next PC, so threads that should branch differently go along: 46 wrong pixels on the ball. Yours keeps a PC per thread, runs the lowest and switches the rest off (step 13)."],
  ["Instructions", "tiny-gpu's design goes to program memory for every instruction. Yours keeps the last 32 in a cache next to the core (step 14)."],
  ["Overlap", "tiny-gpu's design fetches only after UPDATE. Yours fetches the next instruction during REQUEST and skips FETCH when it guessed right (step 15)."],
  ["Blocks in the core", "tiny-gpu's design runs one block at a time. Yours holds two warps, each with its own registers, PCs and LSUs, sharing the four ALUs and the instruction port (step 16)."],
  ["Cost", "2.4 times the cells (7,174 to 17,063) and 2.8 times the flip-flops (1,027 to 2,873): 8x2 tiles instead of 3x2."],
];

// the tapeout step: your two Tiny Tapeout layouts, on every part, before the guide
function chips() {
  if (S.step !== "tapeout") return;
  const sec = document.createElement("section"); sec.className = "milestone chips";
  sec.innerHTML = `<span class="n">your Tiny Tapeout layouts</span><h2>3x2 and 8x2</h2>
    <p>Both chips at the same scale. The 3x2 is tiny-gpu's design with one core. The 8x2, the largest Tiny Tapeout size, is your GPU after steps 13 to 16. Open either one in 3D.</p>
    ${chipFig(CHIP_3X2, (100 * CHIP_3X2.w / CHIP_8X2.w).toFixed(1))}${chipFig(CHIP_8X2, 100)}
    <details class="cmpfold"><summary>What's the same, and what's different</summary>
      <h3>What's the same</h3><ul class="cmp">${SAME.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      <h3>What's different</h3><dl class="cmp">${DIFF.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl></details>`;
  $(".endstate").after(sec);
}

function milestone(s) {
  chips();
  if (s.complete && S.part === s.parts.length && UNLOCKS[S.step]) {
    const k = S.st.steps.indexOf(s), u = UNLOCKS[S.step];
    const card = unlockCard(k + 1, lessonOf(S.step)?.TITLE ?? s.title, s.parts.length, u, S.justDone === S.step);
    S.justDone = null;
    $(".endstate").after(card);
    api(`/api/m3/cells?step=${S.step}`).then((c) => {          // your own gate count in the first box
      if (c.cells == null || typeof u.stats[0][0] !== "number" || !/^gates$/.test(u.stats[0][1])) return;
      const b = card.querySelector(".stats .mine"); b.querySelector("b").textContent = c.cells.toLocaleString(); b.querySelector("span").textContent = "gates in the worked code";
    }).catch(() => {});
  }
  if (!s.complete || S.part !== s.parts.length || !["gpu", "tapeout"].includes(S.step)) return;
  const sec = document.createElement("section"); sec.className = "milestone";
  if (S.step === "gpu") {
    sec.innerHTML = `<span class="n">step 12 done</span><h2>You've rebuilt tiny-gpu</h2>
      <p>Two cores of four threads, a dispatcher, two memory controllers: the design tiny-gpu describes. Built with one core and run through the chip tools, it comes out like this: rows of cells crossed by metal wire; the pink stripes carry power.</p>
      ${chipFig(CHIP_3X2, 100)}
      <p class="n">Steps 13 to 16 make it faster, and step 17 lays your version out the same way.</p>`;
  } else {
    sec.innerHTML = `<span class="n">step 17 done</span><h2>What the two chips draw</h2>
      <h3>The ball, on both</h3>
      <p>255 threads, one pixel each, one core, memory that answers in 10 clocks. Outlined in red: a pixel that differs from the kernel's expected output. Grey, bottom right: pixel 255, which has no thread.</p>
      <div class="balls"><figure><canvas id="ball-tiny" width="256" height="256"></canvas><figcaption><b>tiny-gpu's design</b><span class="n">30,849 clocks · 46 pixels wrong: threads that should branch differently follow thread 0</span></figcaption></figure>
      <figure><canvas id="ball-yours" width="256" height="256"></canvas><figcaption><b>Your GPU</b><span class="n">4,907 clocks · every pixel right</span></figcaption></figure></div>
      <table class="steps"><tr><th>after step</th><th>clocks</th><th>change</th></tr>
        ${[["12 tiny-gpu's design", 30849], ["13 branch divergence", 31809], ["14 instruction cache", 15238], ["15 pipelining", 9416], ["16 warp scheduling", 4907]]
          .map(([n, c], i, a) => `<tr><td>${n}</td><td>${c.toLocaleString()}</td><td>${i ? `${Math.round((c - a[i - 1][1]) * 100 / a[i - 1][1])}%` : ""}</td></tr>`).join("")}</table>
      <p class="n">These are the worked solution's numbers; your own runs printed yours in each step's part 3.</p>`;
    fetch("./img/ball.json").then((r) => r.json()).then((d) => { drawBall($("#ball-tiny", sec), d.tiny, d.ref); drawBall($("#ball-yours", sec), d.ref, d.ref); });
  }
  $("#left").append(sec);
}

function drawBall(cv, px, want) {   // 16 × 16 pixels; pixel 255 has no thread (255 threads)
  const g = cv.getContext("2d"), k = cv.width / 16;
  for (let i = 0; i < 256; i++) {
    const x = (i % 16) * k, y = Math.floor(i / 16) * k;
    if (i === 255) { g.fillStyle = "#e8e4dc"; g.fillRect(x, y, k, k); continue; }
    g.fillStyle = `rgb(${px[i]},${px[i]},${px[i]})`; g.fillRect(x, y, k, k);
    if (px[i] !== want[i]) { g.strokeStyle = "#d6453d"; g.lineWidth = 2; g.strokeRect(x + 1.5, y + 1.5, k - 3, k - 3); }
  }
}

// ------------------------------------------------------------ your file and the tests
function right() {
  const s = stepOf(S.step);
  $("#right").innerHTML = `
    <div class="ed">
      <div class="edhead"><code>course/${esc(s.file)}</code><span class="saved">worked code</span></div>
      <div class="edbody"><pre class="gut" id="gut" aria-hidden="true"></pre><textarea id="src" readonly spellcheck="false" autocapitalize="off" aria-label="your ${esc(s.file)}"></textarea></div>
      <div class="edfoot"><span class="n">The worked code. To write it yourself and run the tests: <a href="https://github.com/Feranno/beyond-tinygpu-course#readme" target="_blank" rel="noopener">clone the course</a>, then <code>make playground</code>.</span></div>
    </div>
    <div class="results" id="results"></div>`;
  const ta = $("#src");
  ta.value = S.content;
  const gutter = () => { $("#gut").textContent = ta.value.split("\n").map((_, i) => i + 1).join("\n"); $("#gut").scrollTop = ta.scrollTop; };
  const mark = () => {};
  ta.oninput = () => { S.content = ta.value; gutter(); mark(); };
  ta.onscroll = () => { $("#gut").scrollTop = ta.scrollTop; };
  ta.onkeydown = (e) => {
    if (e.key === "Tab") { e.preventDefault(); ta.setRangeText("  ", ta.selectionStart, ta.selectionEnd, "end"); ta.oninput(); }
    if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); save(); }
  };
  gutter(); mark(); results();
}

async function save() {
  await api("/api/course/save", { step: S.step, content: S.content });
  S.saved = S.content; $("#saved").textContent = "saved";
}

async function run() {
  if (S.running) return;
  S.running = true; $("#runb").disabled = true; $("#runb").textContent = "running";
  try {
    const was = passed(), wasDone = stepOf(S.step).complete;
    S.run = await api("/api/course/run", { step: S.step, content: S.content });
    S.saved = S.content; S.st = S.run.state;
    nav(); results();
    if (!stepOf(S.step).complete !== !wasDone && stepOf(S.step).complete) S.justDone = S.step;
    if (passed() !== was) left();     // this part just passed (or stopped passing): redraw the spec
    $("#saved").textContent = "saved";
  } catch (e) {
    S.run = { note: String(e.message), tests: [], errors: [] }; results();
  } finally {
    S.running = false; $("#runb").disabled = false; $("#runb").textContent = "run the tests";
  }
}

function blocking(src) {
  const out = [], lines = (src || "").split("\n");
  let depth = 0, inFF = false;
  lines.forEach((ln, i) => {
    const c = ln.replace(/\/\/.*/, "");
    if (/\balways_ff\b/.test(c)) { inFF = true; depth = 0; }
    if (!inFF) return;
    if (/(^|[^<>=!])=(?!=)/.test(c.replace(/\bfor\s*\(.*\)/, "")) && !/\bparameter\b|\blocalparam\b/.test(c)) out.push(i + 1);
    depth += (c.match(/\bbegin\b/g) || []).length - (c.match(/\bend\b/g) || []).length;
    if (depth <= 0 && /;|\bend\b/.test(c) && !/\balways_ff\b.*\bbegin\b/.test(c)) inFF = false;
  });
  return out;
}

function timeline(tr) {
  if (!tr?.rows?.length) return "";
  const rows = tr.rows, names = Object.keys(rows[0]).filter((n) => !n.startsWith("_") && n !== "clk");
  const cell = (r, n, j) => { const v = r[n], prev = j ? rows[j - 1][n] : v; return `<td class="${v !== prev ? "ch" : ""}${v === "x" ? " x" : ""}">${v}</td>`; };
  return `<details class="trace" open><summary>The last ${rows.length} clock edge${rows.length > 1 ? "s" : ""} before it failed <span class="n">each column: what every port showed after one rising edge; shaded: it changed</span></summary>
    <div class="tw"><table><thead><tr><th></th>${rows.map((r, j) => `<th title="${esc(r._note || "")}">${j + 1}</th>`).join("")}</tr></thead>
    <tbody>${names.map((n) => `<tr><th>${esc(n)}</th>${rows.map((r, j) => cell(r, n, j)).join("")}</tr>`).join("")}
    <tr class="set"><th>the test set</th>${rows.map((r) => `<td>${esc((r._note || "").replace(/, /g, "\n"))}</td>`).join("")}</tr></tbody></table></div></details>`;
}

function results() {
  const r = S.run, el = $("#results");
  if (!r) { el.innerHTML = `<p class="n">In the course, the tests run here: every part up to the first one not yet passed, on your saved file.</p>`; return; }
  $("#cmd").textContent = r.command ?? "";
  let h = "";
  const errs = (r.errors ?? []).filter((e) => e.severity === "error");
  if (errs.length) h += `<h3>Doesn't compile</h3><ul class="errs">${errs.map((e) => `<li><span class="n">line ${e.line}</span> ${inline(e.message)}</li>`).join("")}</ul>`;
  if (r.note) h += `<p class="note">${inline(r.note)}</p>`;
  if (r.tests?.length) {
    const ok = r.tests.filter((t) => t.status === "pass").length;
    h += `<h3>${ok} of ${r.tests.length} tests pass</h3><ul class="tests">${r.tests.map((t) => `<li class="${t.status}"><span class="st">${t.status}</span> <span class="tn">${esc(t.name)}</span>${t.status === "fail" ? `<div class="msg">${inline(t.message ?? "")}</div>${t.hint ? `<div class="hint">${inline(t.trace?.rows?.length ? t.hint.replace(/Open the Waves tab and look at/, "The table below shows") : t.hint.replace(/ ?Open the Waves tab[^.]*\./, ""))}</div>` : ""}${timeline(t.trace)}` : ""}</li>`).join("")}</ul>`;
  }
  const bl = blocking(S.content);
  if (bl.length) h += `<div class="lint"><h3>Check before it bites</h3>${bl.map((n) => `<p><span class="n">line ${n}</span> uses <code>=</code> inside <code>always_ff</code>. Flip-flops update together on the edge; use <code>&lt;=</code>. See "Why &lt;= and not =" in registers, part 1.</p>`).join("")}</div>`;
  el.innerHTML = h;
}

// ------------------------------------------------------------ start
async function start() {
  S.st = await api("/api/course");
  S.zero = params.has("zero");
  if (S.zero) {
    document.title = "Module 0: making shader kernels go brrr"; nav();
    document.querySelector(".grid").classList.add("homegrid"); $("#right").remove();
    await zero($("#left")); return;
  }
  S.home = params.has("home") || !params.get("step");
  if (S.home) { document.title = "beyond-tinygpu"; nav(); home(); return; }
  S.step = params.get("step") && stepOf(params.get("step")) ? params.get("step") : S.st.current;
  const s = stepOf(S.step);
  S.part = Math.min(Math.max(1, +params.get("part") || Math.min(firstOpen(s), s.parts.length)), s.parts.length);
  document.title = `${lessonOf(S.step)?.TITLE ?? s.title}, part ${S.part}`;
  const f = s.exists ? await api(`/api/course/file?step=${S.step}`) : await api("/api/course/create", { step: S.step });
  S.content = S.saved = f.content ?? "";
  nav(); left(); right();
}
start().catch((e) => { $("#left").innerHTML = `<p class="note">${esc(e.message)}</p>`; });
