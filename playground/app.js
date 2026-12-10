// One step: build your own GPU in course/, one module and one part at a time.
// Talks to playground/course.py through /api/course/*.
"use strict";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const inline = (s) => esc(s)
  .replace(/`([^`]+)`/g, "<code>$1</code>")
  .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
  .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>")
  .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

const S = {
  st: null,          // /api/course state
  step: null,        // id of the step on screen
  part: null,        // part number on screen
  content: null, saved: null,
  errors: [], run: null, running: false,
  home: true,        // the course page with every step's objective; the app opens on it
  lastRun: null,     // the file text the tests last ran on, so a pause without changes doesn't rerun them
};

async function api(path, body) {
  const r = await fetch(path, body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || r.statusText);
  return j;
}

// ------------------------------------------------------------ markdown (headings, code, tables, lists)

function md(text) {
  const out = [], lines = text.split("\n");
  let i = 0;
  while (i < lines.length) {
    const ln = lines[i];
    if (ln.startsWith("```")) {
      const code = [];
      for (i++; i < lines.length && !lines[i].startsWith("```"); i++) code.push(lines[i]);
      out.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`); i++; continue;
    }
    const h = ln.match(/^(#{1,3})\s+(.*)/);
    if (h) { out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); i++; continue; }
    if (ln.startsWith("|")) {
      const rows = [];
      for (; i < lines.length && lines[i].startsWith("|"); i++) rows.push(lines[i]);
      const cells = (r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const body = rows.filter((r, k) => k !== 1 || !/^\|[\s:|-]+\|$/.test(r));
      out.push("<table>" + body.map((r, k) => "<tr>" + cells(r).map((c) =>
        k === 0 ? `<th>${inline(c)}</th>` : `<td>${inline(c)}</td>`).join("") + "</tr>").join("") + "</table>");
      continue;
    }
    if (/^\s*(-|\d+\.)\s/.test(ln)) {
      const ordered = /^\s*\d+\./.test(ln), items = [];
      for (; i < lines.length && /^\s*(-|\d+\.)\s|^\s{2,}\S/.test(lines[i]); i++) {
        const m = lines[i].match(/^(\s*)(?:-|\d+\.)\s+(.*)/);
        if (m) items.push({ depth: m[1].length >= 2 ? 1 : 0, text: m[2] });
        else items[items.length - 1].text += " " + lines[i].trim();
      }
      const tag = ordered ? "ol" : "ul";
      let html = `<${tag}>`, open = false;
      for (const it of items) {
        if (it.depth && !open) { html = html.replace(/<\/li>$/, "") + "<ul>"; open = true; }
        if (!it.depth && open) { html += "</ul></li>"; open = false; }
        html += `<li>${inline(it.text)}</li>`;
      }
      if (open) html += "</ul></li>";
      out.push(html + `</${tag}>`); continue;
    }
    if (!ln.trim()) { i++; continue; }
    const para = [];
    for (; i < lines.length && lines[i].trim() && !/^(#|```|\||\s*(-|\d+\.)\s)/.test(lines[i]); i++) para.push(lines[i].trim());
    out.push(`<p>${inline(para.join(" "))}</p>`);
  }
  return out.join("\n");
}

// ------------------------------------------------------------ where you are

const stepOf = (id) => S.st.steps.find((s) => s.id === id);
const firstOpenPart = (s) => {
  const k = s.done_parts.indexOf(false);
  return k < 0 ? s.parts.length : k + 1;        // past the end when the step is complete
};

async function loadState(keepView) {
  S.st = await api("/api/course");
  if (!keepView || !S.step) {
    S.step = S.st.current;
    const s = stepOf(S.step);
    S.part = s.written ? Math.min(firstOpenPart(s), s.parts.length) : null;
  }
}

function renderLadder() {
  const steps = S.st.steps;
  let h = `<div class="steps" style="--n:${steps.length}">`;
  steps.forEach((s, k) => {
    const cls = [s.complete ? "done" : s.id === S.st.current ? "now" : "", s.unlocked ? "open" : "", s.id === S.step ? "viewing" : ""].join(" ");
    const label = `Step ${k + 1}: ${s.title}. ${s.complete ? "Done." : s.id === S.st.current ? "You are here." : s.unlocked ? "" : "Locked."}`;
    h += `<button class="step ${cls}" data-step="${s.id}" title="${esc(s.why)}" aria-label="${esc(label)}">
      <span class="bar"></span><span class="name">${k + 1} ${esc(s.short)}</span></button>`;
  });
  h += `</div>`;
  const s = stepOf(S.step);
  if (s.written) {
    const open = firstOpenPart(s);
    h += `<div class="sub">`;
    s.parts.forEach((p, k) => {
      const done = s.done_parts[k], now = p.n === open && s.unlocked;
      h += `<button class="part ${done ? "done" : ""} ${now ? "now" : ""} ${p.n === S.part ? "viewing" : ""}" data-part="${p.n}"
        ${done || now ? "" : "disabled"}>${done ? "✓ " : ""}Part ${p.n}: ${esc(p.title)}</button>`;
    });
    h += `</div>`;
  }
  $("#ladder").innerHTML = h;
  const k = steps.indexOf(s);
  $("#where").textContent = S.home ? "" : `Step ${k + 1} of ${steps.length}: ${s.title}` + (S.part && s.written && S.part <= s.parts.length ? ` · part ${S.part} of ${s.parts.length}` : "");
}

$("#ladder").addEventListener("click", async (ev) => {
  const st = ev.target.closest("[data-step]"), pt = ev.target.closest("[data-part]");
  if (st && !st.disabled) {
    if (!(await leaveFile())) return;
    S.step = st.dataset.step;
    const s = stepOf(S.step);
    S.part = s.written ? Math.min(firstOpenPart(s), s.parts.length) : null;
    S.run = null;
    await openStep();
  } else if (pt && !pt.disabled) {
    S.part = +pt.dataset.part;
    renderAll();
  }
});

// ------------------------------------------------------------ home: the end state, then every step's objective

function renderHome() {
  const steps = S.st.steps;
  const total = steps.reduce((a, s) => a + s.parts.length, 0);
  const done = steps.reduce((a, s) => a + s.done_parts.filter(Boolean).length, 0);
  const cur = stepOf(S.st.current), ck = steps.indexOf(cur), cp = Math.min(firstOpenPart(cur), cur.parts.length);
  const row = (s, k) => {
    const cls = s.complete ? "done" : s.id === S.st.current ? "now" : s.unlocked ? "" : "locked";
    const pips = s.done_parts.map((d) => (d ? "✓" : "·")).join("");
    return `<li class="${cls}"><button data-home-step="${s.id}" ${s.unlocked || s.complete ? "" : "disabled"}>
      <span class="num">${k + 1}</span><span class="t"><b>${esc(s.title)}</b><span>${esc(s.objective || s.why)}</span></span>
      <span class="pips" aria-label="${s.done_parts.filter(Boolean).length} of ${s.parts.length} parts pass">${pips}</span></button></li>`;
  };
  const group = (from, to) => steps.slice(from, to).map((s, j) => row(s, from + j)).join("");
  $("#home").innerHTML = `<div class="home-in">
    <h1>Build a GPU yourself, one tested part at a time</h1>
    <p class="end">At the end, your GPU draws the ball in <b>4,907 cycles</b> with every pixel right.
      tiny-gpu takes <b>30,849</b> and gets <b>46 pixels wrong</b>. Then your design is laid out as a chip.</p>
    <div class="go"><button class="primary" id="btn-continue">Continue: step ${ck + 1}, ${esc(cur.title)}${cur.written ? `, part ${cp}` : ""}</button>
      <span>${done} of ${total} parts pass</span></div>
    <h2>Steps 1–12: tiny-gpu <span>· your GPU runs matadd (C = A + B) on 2 cores × 4 threads</span></h2>
    <ol>${group(0, 12)}</ol>
    <h2>Steps 13–17: beyond tiny-gpu <span>· each adds one thing and is measured on the ball</span></h2>
    <ol>${group(12, steps.length)}</ol>
    <p class="after">After step 17: the open problems in <code>course/GOALS.md</code>. None has an answer yet.</p>
  </div>`;
}

function showHome(on) {
  S.home = on;
  $("#home").hidden = !on;
  $("#ladder").hidden = on;
  $("#os-main").hidden = on;
  if (on) { $("#where").textContent = ""; renderHome(); }
}

$("#home").addEventListener("click", async (ev) => {
  const go = ev.target.closest("#btn-continue"), st = ev.target.closest("[data-home-step]");
  if (!go && !(st && !st.disabled)) return;
  S.step = go ? S.st.current : st.dataset.homeStep;
  const s = stepOf(S.step);
  S.part = s.written ? Math.min(firstOpenPart(s), s.parts.length) : null;
  S.run = null;
  showHome(false);
  await openStep();
  renderLadder();
});

$("#btn-home").addEventListener("click", async () => {
  if (S.home) return;
  await leaveFile();
  await loadState(true);
  showHome(true);
});

// ------------------------------------------------------------ the lesson column

// Begin with the end in mind: what the finished module is and where it sits in the GPU.
// The pictures are drawn by course/guide/end/gen.py.
const END = ["alu", "registers", "decoder", "pc", "lsu", "fetcher", "mem_controller", "dcr", "scheduler", "dispatcher", "core", "gpu",
  "warps", "pipeline", "cache", "divergence", "tapeout"];
function endState(s, open) {
  if (!END.includes(s.id)) return "";
  const img = (f, alt) => `<a href="/end/${f}.svg" target="_blank" rel="noopener"><img class="end" src="/end/${f}.svg" alt="${esc(alt)}"></a>`;
  const pics = (s.id === "alu" ? img("alu-matadd", "Your ALU running matadd: four threads add at the same clock") : "")
    + img(s.id, `Where ${s.title} sits: the GPU, one core, then the finished module and its ports`)
    + (s.id === "tapeout" ? img("tapeout-chip", "The finished chip: beyond-tinygpu's real sky130 layout, whole and close up") : "")
    + (s.id === "tapeout" ? `<p><a href="/end/tapeout-flow.html" target="_blank" rel="noopener">From code to a chip, step by step, with your finished chip</a></p>` : "");
  return `<details class="endstate" ${open ? "open" : ""}><summary>The end state: ${esc(s.title)}</summary>${pics}
    <p class="muted">Click a picture to open it full size.</p></details>`;
}

async function renderLesson() {
  const s = stepOf(S.step), el = $("#lesson");
  const k = S.st.steps.indexOf(s);
  if (!s.written) {
    el.innerHTML = `<h1>${esc(s.title)}</h1><p>${esc(s.why)}</p>${endState(s, true)}
      <div class="locked-note">The lessons for this step are written when you get here.</div>`;
    return;
  }
  const p = s.parts.find((x) => x.n === S.part) || s.parts[s.parts.length - 1];
  const g = await api(`/api/course/guide?step=${s.id}&part=${p.n}`);
  el.innerHTML = endState(s, p.n === 1) + md(g.text);
}

// ------------------------------------------------------------ editor

const ed = $("#code");

function renderGutter() {
  const n = ed.value.split("\n").length;
  const bad = new Set(S.errors.filter((e) => e.severity === "error").map((e) => e.line));
  $("#gutter").innerHTML = Array.from({ length: n }, (_, k) => bad.has(k + 1) ? `<span class="bad">${k + 1}</span>` : String(k + 1)).join("\n");
  $("#gutter").scrollTop = ed.scrollTop;
}

function dirty() { return S.content !== null && S.content !== S.saved; }

function renderFileBar() {
  const s = stepOf(S.step);
  $("#file-tab").textContent = `course/${s.file}${dirty() ? " •" : ""}`;
  const errs = S.errors.filter((e) => e.severity === "error").length;
  $("#lint").textContent = S.content === null ? "" : errs ? `${errs} error${errs > 1 ? "s" : ""}` : "compiles";
  $("#lint").className = "lint" + (errs ? " bad" : "");
  const can = S.content !== null && s.written && s.unlocked;
  $("#btn-run").disabled = !can || S.running;
  $("#btn-save").disabled = S.content === null;
}

// The worked solution sits over the editor when toggled on; the file itself is never changed.
async function loadSolution() {
  const s = stepOf(S.step), b = $("#btn-solution");
  S.sol = await api(`/api/course/solution?step=${s.id}`);
  S.solution = S.sol.content;
  b.hidden = S.solution === null;
  showSolution(false);
}
function showSolution(on) {
  const s = stepOf(S.step), box = $("#solution");
  on = on && S.solution !== null;
  $("#btn-solution").setAttribute("aria-pressed", on);
  $("#btn-solution").textContent = on ? "Hide solution" : "Solution";
  box.hidden = !on;
  if (on) {
    const o = S.sol;
    box.querySelector(".solution-note").textContent = o.whole
      ? `Complete module: ${o.source}, from the finished GPU in solutions/. It isn't split into this step's parts, and port names may differ from the lesson.${o.note ? " " + o.note : ""} Read-only; your file is unchanged.`
      : `Worked solution: ${o.source}, all ${s.parts.length} parts. Read-only; your file is unchanged.`;
    box.querySelector("pre").textContent = S.solution;
  }
}
$("#btn-solution").addEventListener("click", () => showSolution($("#solution").hidden));

async function openStep() {
  const s = stepOf(S.step);
  loadSolution();
  const f = await api(`/api/course/file?step=${s.id}`);
  S.content = S.saved = f.content;
  S.errors = [];
  const cr = $("#create");
  if (f.content === null) {
    cr.hidden = false;
    cr.innerHTML = s.written && s.unlocked
      ? `<button class="primary" id="btn-create">Create ${esc(s.file)}</button>`
      : `<div>Locked.</div>`;
    ed.value = "";
  } else {
    cr.hidden = true;
    ed.value = f.content;
    lintSoon(0);
  }
  renderAll();
}

$("#create").addEventListener("click", async (ev) => {
  if (!ev.target.closest("#btn-create")) return;
  const f = await api("/api/course/create", { step: S.step });
  S.content = S.saved = f.content;
  ed.value = f.content;
  $("#create").hidden = true;
  await loadState(true);
  renderAll();
  ed.focus();
  lintSoon(0);
});

let lintTimer = null;
function lintSoon(ms = 700) {
  clearTimeout(lintTimer);
  lintTimer = setTimeout(async () => {
    if (S.content === null) return;
    const text = S.content;
    try {
      const r = await api("/api/course/check", { step: S.step, content: text });
      if (text === S.content) {
        S.errors = r.errors; renderGutter(); renderFileBar(); if (!S.run) renderResults();
        // Tighter loop: once it compiles and you've paused, run the tests without a keypress (about 1.5 s).
        const s = stepOf(S.step);
        if ($("#auto").checked && s.written && s.unlocked && !r.errors.some((e) => e.severity === "error") && text !== S.lastRun) runTests(true);
      }
    } catch (e) { /* the server may be busy running tests */ }
  }, ms);
}

ed.addEventListener("input", () => { S.content = ed.value; renderGutter(); renderFileBar(); lintSoon(); });
ed.addEventListener("scroll", () => { $("#gutter").scrollTop = ed.scrollTop; });
ed.addEventListener("keydown", (ev) => {
  if (ev.key === "Tab") {
    ev.preventDefault();
    const a = ed.selectionStart, b = ed.selectionEnd, v = ed.value;
    if (a === b && !ev.shiftKey) {
      ed.setRangeText("  ", a, b, "end");
    } else {
      const start = v.lastIndexOf("\n", a - 1) + 1;
      const block = v.slice(start, b);
      const changed = ev.shiftKey ? block.replace(/^ {1,2}/gm, "") : block.replace(/^/gm, "  ");
      ed.setRangeText(changed, start, b, "select");
    }
    ed.dispatchEvent(new Event("input"));
  } else if (ev.key === "Enter" && !ev.metaKey && !ev.ctrlKey) {
    // keep the indentation of the line above
    const a = ed.selectionStart, v = ed.value;
    const line = v.slice(v.lastIndexOf("\n", a - 1) + 1, a);
    const indent = line.match(/^\s*/)[0] + (/\b(begin|case\s*\(.*\))\s*$/.test(line) || /\($/.test(line) ? "  " : "");
    ev.preventDefault();
    ed.setRangeText("\n" + indent, a, ed.selectionEnd, "end");
    ed.dispatchEvent(new Event("input"));
  }
});

async function save() {
  if (S.content === null || !dirty()) return;
  await api("/api/course/save", { step: S.step, content: S.content });
  S.saved = S.content;
  renderFileBar();
}

async function leaveFile() {
  if (dirty()) await save();
  return true;
}

// ------------------------------------------------------------ run

const pretty = (n) => n.replace(/^test_/, "").replace(/_/g, " ");

async function runTests(auto = false) {
  if (S.running || S.content === null) return;
  S.running = true;
  S.lastRun = S.content;
  renderFileBar();
  const before = stepOf(S.step).done_parts.slice();
  if (auto && S.run) $("#lint").textContent = "testing…";   // keep the last results on screen while it runs
  else $("#results").innerHTML = `<div class="summary err"><span class="big">Compiling and running the tests…</span></div>
`;
  try {
    const t0 = performance.now();
    const r = await api("/api/course/run", { step: S.step, content: S.content });
    r.seconds = (performance.now() - t0) / 1000;
    S.saved = S.content;
    S.errors = r.errors;
    S.st = r.state;
    const after = stepOf(S.step).done_parts;
    r.newlyDone = after.map((d, k) => d && !before[k] ? k + 1 : 0).filter(Boolean);
    S.run = r;
  } catch (e) {
    S.run = { failed: e.message };
  }
  S.running = false;
  renderLadder(); renderGutter(); renderFileBar(); renderResults();
  if (S.content !== S.lastRun) lintSoon();       // you typed while it ran: check and run again
}

function renderResults() {
  const el = $("#results"), r = S.run, s = stepOf(S.step);
  if (!r) {
    const errs = S.errors.filter((e) => e.severity === "error");
    let h = `<div class="empty"><kbd>⌘</kbd> <kbd>Enter</kbd> runs the tests.</div>`;
    if (errs.length) h = `<div class="section-title">While you type</div>` + errs.map(errItem).join("") + h;
    el.innerHTML = h;
    return;
  }
  if (r.failed) {
    el.innerHTML = `<div class="summary err"><span class="big">Couldn't reach the playground server</span></div>
      <div class="empty">${esc(r.failed)}</div>`;
    return;
  }
  const errs = r.errors.filter((e) => e.severity === "error");
  const passed = r.tests.filter((t) => t.status === "pass").length, failed = r.tests.length - passed;
  let cls, big;
  if (!r.compiled) { cls = "err"; big = `Didn't compile: ${errs.length} error${errs.length === 1 ? "" : "s"}`; }
  else if (!r.tests.length) { cls = "err"; big = r.timed_out ? "Timed out" : "No tests ran"; }
  else if (!failed) { cls = "pass"; big = `All ${r.tests.length} tests pass`; }
  else { cls = "fail"; big = `${failed} of ${r.tests.length} tests fail`; }
  // This part's own tests: how many pass, so progress inside a part shows, not only when it all passes.
  const mine = r.tests.filter((t) => t.module === `${s.id}_${S.part}`);
  const minePass = mine.filter((t) => t.status === "pass").length;
  const partLine = mine.length ? `part ${S.part}: ${minePass} of ${mine.length} · ` : "";
  let h = `<div class="summary ${cls}"><span class="big">${big}</span><span class="meta">${partLine}${r.seconds ? r.seconds.toFixed(1) + " s" : ""}</span></div>`;
  const mins = stuckMinutes(s, minePass);
  if (mins >= 20) h += `<div class="stuck">${mins} minutes on part ${S.part} without a new passing test. Stop here and ask for one hint: tell Claude "stuck on ${s.id}_${S.part}".</div>`;

  if (r.newlyDone && r.newlyDone.length) {
    const open = firstOpenPart(s);
    const k = S.st.steps.indexOf(s);
    if (s.complete) {
      const next = S.st.steps[k + 1];
      h += `<div class="next"><b>Step ${k + 1} is done.</b> ${next ? `Next: ${esc(next.title)}.` : "Your GPU is complete."}
        ${next ? `<button class="primary" data-go-step="${next.id}">Go to step ${k + 2}</button>` : ""}</div>`;
    } else {
      h += `<div class="next"><b>Part ${r.newlyDone.join(", ")} passes.</b>
        <button class="primary" data-go-part="${open}">Go to part ${open}</button></div>`;
    }
  }
  if (r.note) h += `<div class="item"><div class="head"><span class="dot err"></span>${inline(r.note)}</div></div>`;
  if (r.errors.length) h += `<div class="section-title">Compiler</div>` + r.errors.map(errItem).join("");
  if (r.tests.length) {
    h += `<div class="section-title">Tests</div>`;
    // Fix one thing at a time: the first failing test is open; the others are folded.
    let first = true;
    for (const t of [...r.tests].sort((a, b) => (a.status === "pass") - (b.status === "pass"))) {
      const part = (t.module || "").split("_").pop();
      h += `<div class="item ${t.status}"><div class="head"><span class="dot ${t.status}"></span>
        <span class="name">${esc(pretty(t.name))}</span><span class="when">part ${esc(part)} · ${t.status === "pass" ? "passed" : "failed"}</span></div>`;
      if (t.status !== "pass" && first) {
        first = false;
        h += `<div class="body"><div class="msg">${inline(t.message)}</div>`;
        if (t.hint && !/Waves tab/.test(t.hint)) h += `<div class="hint">${inline(t.hint)}</div>`;
        h += `<details class="detail"><summary>Full error</summary><pre>${esc(t.detail)}</pre></details></div>`;
      } else if (t.status !== "pass") {
        h += `<details class="body more"><summary>Fix the one above first</summary><div class="msg">${inline(t.message)}</div></details>`;
      }
      h += `</div>`;
    }
  }
  h += `<details class="log"${r.compiled ? "" : " open"}><summary>Terminal output</summary>
    <div class="cmd">Same as running <code>${esc(r.command)}</code></div><pre>${esc(r.log)}</pre></details>`;
  el.innerHTML = h;
}

function stuckMinutes(s, passing) {
  if (!S.part || s.done_parts[S.part - 1]) return 0;
  const key = `svpg:progress:${s.id}_${S.part}`, now = Date.now();
  let m = null;
  try { m = JSON.parse(localStorage.getItem(key)); } catch { /* fresh start */ }
  if (!m || passing > m.best) { m = { best: passing, since: now }; localStorage.setItem(key, JSON.stringify(m)); }
  return Math.floor((now - m.since) / 60000);
}

function errItem(e) {
  return `<div class="item ${e.severity}" data-line="${e.line}"><div class="head"><span class="dot ${e.severity === "error" ? "fail" : "err"}"></span>
    <span class="name">line ${e.line}</span><span class="when">${e.severity}</span></div>
    <div class="body"><div class="raw">${esc(e.message)}</div>${e.explain ? `<div class="hint">${inline(e.explain)}</div>` : ""}</div></div>`;
}

$("#results").addEventListener("click", async (ev) => {
  const gp = ev.target.closest("[data-go-part]"), gs = ev.target.closest("[data-go-step]"), ln = ev.target.closest("[data-line]");
  if (gp) { S.part = +gp.dataset.goPart; S.run = null; renderAll(); $("#lesson").scrollTop = 0; }
  else if (gs) {
    S.step = gs.dataset.goStep;
    const s = stepOf(S.step);
    S.part = s.written ? firstOpenPart(s) : null;
    S.run = null;
    await openStep();
    $("#lesson").scrollTop = 0;
  } else if (ln) {
    const n = +ln.dataset.line, lines = ed.value.split("\n");
    const at = lines.slice(0, n - 1).reduce((a, l) => a + l.length + 1, 0);
    ed.focus();
    ed.setSelectionRange(at, at + (lines[n - 1] || "").length);
    ed.scrollTop = (n - 4) * parseFloat(getComputedStyle(ed).lineHeight);
  }
});

// ------------------------------------------------------------ header

function setTheme(t) {
  document.documentElement.dataset.theme = t;
  localStorage.setItem("svpg:theme", t);
  $("#btn-theme").textContent = t === "dark" ? "Light" : "Dark";
}
$("#btn-theme").addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));

$("#btn-save").addEventListener("click", save);
$("#btn-run").addEventListener("click", runTests);
document.addEventListener("keydown", (ev) => {
  if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") { ev.preventDefault(); runTests(); }
  else if ((ev.metaKey || ev.ctrlKey) && ev.key === "s") { ev.preventDefault(); save(); }
});
window.addEventListener("beforeunload", (ev) => { if (dirty()) { save(); ev.preventDefault(); } });

function renderAll() {
  renderLadder(); renderLesson(); renderGutter(); renderFileBar(); renderResults();
}

(async function init() {
  setTheme(document.documentElement.dataset.theme || "dark");
  try {
    await loadState(false);
    if (S.st.toolchain && S.st.toolchain.length) {
      $("#banner").hidden = false;
      $("#banner").textContent = S.st.toolchain.join(" · ");
    }
    showHome(true);                               // your file opens (and its tests run) when you press Continue
  } catch (e) {
    $("#banner").hidden = false;
    $("#banner").textContent = "Couldn't load the course: " + e.message;
  }
})();
