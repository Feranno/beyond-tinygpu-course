// SV Playground front end. One file, no libraries.
// Sections: helpers, syntax highlighting, editor, sidebar, results, waves, guide, map, wiring.
"use strict";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const api = async (path, body) => {
  const r = await fetch(path, body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
};
// `code` and **bold** in short messages
const inlineMd = (s) => esc(s || "").replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");

const S = {
  units: [], unit: null, etab: "code", ptab: "results",
  files: {},        // path -> { content, saved }
  runs: {},         // unit id -> last run response
  lint: [],         // compiler messages for the open .sv file
  focusLine: null,  // highlighted line in the test tab
  lintSeq: 0, running: false,
  radix: localStorage.getItem("svpg:radix") || "dec", zoom: 1, cursor: null,
};

// ------------------------------------------------------------------ highlighting

const SV_KW = new Set(("module endmodule input output inout parameter localparam always always_ff always_comb always_latch assign begin end if else case casez casex endcase default for while repeat forever posedge negedge or and not initial function endfunction task endtask return generate endgenerate genvar package endpackage import typedef enum struct packed union unique priority automatic static const interface endinterface modport inside break continue do foreach").split(" "));
const SV_TY = new Set("logic wire reg bit byte int integer shortint longint signed unsigned real time".split(" "));
const PY_KW = new Set("def async await for in if elif else return import from as assert with while True False None and or not is class lambda try except finally raise yield pass break continue global nonlocal".split(" "));
const PY_FN = new Set("int range len print list dict set tuple str min max sum enumerate zip abs bool".split(" "));

const SV_RE = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*")|(\d*'[sS]?[bBoOdDhH][0-9a-fA-FxXzZ_?]+|'[01xXzZ]|\b\d[\d_]*(?:\.\d+)?\b)|(\$\w+)|(`\w+)|([A-Za-z_]\w*)|(<=|>=|==|!=|&&|\|\||<<|>>|[-+*/%&|^~!<>=?:@#{}()\[\];,.])/g;
const PY_RE = /(#[^\n]*)|([rbfRBF]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'))|(\b\d[\d_]*(?:\.\d+)?\b|\b0[xb][0-9a-fA-F_]+\b)|(@\w+(?:\.\w+)*)|()([A-Za-z_]\w*)|()/g;

function tokens(text, lang) {
  const re = lang === "py" ? PY_RE : SV_RE;
  const out = [];
  let last = 0, m;
  re.lastIndex = 0;
  while ((m = re.exec(text))) {
    if (m[0] === "") { re.lastIndex++; continue; }
    if (m.index > last) out.push(["", text.slice(last, m.index)]);
    let cls = "";
    if (m[1]) cls = "c";
    else if (m[2]) cls = "s";
    else if (m[3]) cls = "n";
    else if (m[4]) cls = lang === "py" ? "d" : "f";
    else if (m[5]) cls = "d";
    else if (m[6]) {
      const w = m[6];
      if (lang === "py") cls = PY_KW.has(w) ? "k" : PY_FN.has(w) ? "f" : (w === "dut" ? "ty" : "");
      else cls = SV_KW.has(w) ? "k" : SV_TY.has(w) ? "ty" : "";
    } else if (m[7]) cls = "o";
    out.push([cls, m[0]]);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(["", text.slice(last)]);
  return out;
}

// Highlighted HTML split per line, so we can add a message at the end of a line.
function highlightLines(text, lang) {
  const lines = [""];
  for (const [cls, t] of tokens(text, lang)) {
    t.split("\n").forEach((part, i) => {
      if (i > 0) lines.push("");
      if (part) lines[lines.length - 1] += cls ? `<span class="${cls}">${esc(part)}</span>` : esc(part);
    });
  }
  return lines;
}
const highlight = (text, lang) => highlightLines(text, lang).join("\n");

// ------------------------------------------------------------------ editor

const ta = $("#code"), hl = $("#hl"), gutter = $("#gutter"), marks = $("#marks"), scroller = $("#scroller");
const LH = 20, PAD = 12;

function edLang() { return S.etab === "test" ? "py" : "sv"; }
function edPath() { return S.etab === "test" ? S.unit.test : S.unit.sv; }

function lineMarks() {
  const m = {};
  if (S.etab === "code") {
    for (const e of S.lint) {
      if (e.file !== S.unit.sv) continue;
      if (!m[e.line] || e.severity === "error") m[e.line] = e;
    }
  } else if (S.focusLine) {
    m[S.focusLine] = { severity: "focus" };
  }
  return m;
}

function renderEditor() {
  const lines = highlightLines(ta.value, edLang());
  const lm = lineMarks();
  let html = "", g = "", mk = "";
  lines.forEach((l, i) => {
    const e = lm[i + 1];
    const lens = e && e.severity !== "focus"
      ? `<span class="lens ${e.severity}">    ← ${esc((e.message || "").split("\n")[0])}</span>` : "";
    html += `<div>${l}${lens}</div>`;
    g += `<div data-line="${i + 1}"${e ? ` class="${e.severity}"` : ""}>${i + 1}</div>`;
    if (e) mk += `<div class="${e.severity}" data-mark="${i}"></div>`;
  });
  hl.innerHTML = html;
  gutter.innerHTML = g;
  marks.innerHTML = mk;
  layoutLines();
}

// Long lines wrap, so line numbers and highlights take their height from the text.
function layoutLines() {
  const hs = [...hl.children].map((d) => d.offsetHeight);
  hs.forEach((h, i) => { gutter.children[i].style.height = h + "px"; });
  for (const m of marks.children) {
    const d = hl.children[+m.dataset.mark];
    m.style.top = d.offsetTop + "px";
    m.style.height = d.offsetHeight + "px";
  }
}
new ResizeObserver(layoutLines).observe(hl);

function setEditor(text) {
  ta.value = text;
  ta.setSelectionRange(0, 0);
  scroller.scrollTop = 0;
  renderEditor();
}

// Where the caret is drawn, measured on the highlighted copy of the text.
function caretTop() {
  const before = ta.value.slice(0, ta.selectionEnd).split("\n");
  const div = hl.children[before.length - 1];
  let col = before[before.length - 1].length;
  if (!div) return PAD;
  if (!col) return div.offsetTop;
  const walk = document.createTreeWalker(div, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode()); col -= n.length) {
    if (n.parentNode.classList.contains("lens")) break;
    if (col > n.length) continue;
    const r = document.createRange();
    r.setStart(n, Math.max(0, col - 1)); r.setEnd(n, col);
    const box = [...r.getClientRects()].pop();
    return div.offsetTop + (box ? Math.floor((box.top - div.getBoundingClientRect().top + 4) / LH) * LH : 0);
  }
  return div.offsetTop;
}

function caretIntoView() {
  if (document.activeElement !== ta) return;
  const y = caretTop();
  if (y < scroller.scrollTop + 4) scroller.scrollTop = y - LH;
  else if (y + LH > scroller.scrollTop + scroller.clientHeight - 4) scroller.scrollTop = y + 2 * LH - scroller.clientHeight;
}

function scrollToLine(line) {
  const d = hl.children[line - 1];
  if (d) scroller.scrollTop = Math.max(0, d.offsetTop - scroller.clientHeight / 3);
}

function goToLine(line) {
  const lines = ta.value.split("\n");
  let pos = 0;
  for (let i = 0; i < line - 1 && i < lines.length; i++) pos += lines[i].length + 1;
  const end = pos + (lines[line - 1] || "").length;
  ta.focus({ preventScroll: true });
  ta.setSelectionRange(end, end);
  scrollToLine(line);
}

// Insert text through the browser so Cmd+Z still works.
function insert(text) {
  if (!document.execCommand("insertText", false, text)) {
    ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, "end");
    onInput();
  }
}

function lineBlock() {
  const v = ta.value;
  const start = v.lastIndexOf("\n", ta.selectionStart - 1) + 1;
  let end = v.indexOf("\n", ta.selectionEnd - (ta.selectionEnd > ta.selectionStart && v[ta.selectionEnd - 1] === "\n" ? 1 : 0));
  if (end < 0) end = v.length;
  return [start, end];
}

function replaceLines(fn) {
  const [s, e] = lineBlock();
  const out = fn(ta.value.slice(s, e).split("\n")).join("\n");
  ta.setSelectionRange(s, e);
  insert(out);
  ta.setSelectionRange(s, s + out.length);
}

ta.addEventListener("keydown", (ev) => {
  const mod = ev.metaKey || ev.ctrlKey;
  if (mod && ev.key === "s") { ev.preventDefault(); save(); return; }
  if (mod && ev.key === "Enter") { ev.preventDefault(); runTests(); return; }
  const py = S.etab === "test", pad = py ? "    " : "  ";
  if (ev.key === "Tab") {
    ev.preventDefault();
    if (ev.shiftKey) replaceLines((ls) => ls.map((l) => l.replace(py ? /^ {1,4}/ : /^ {1,2}/, "")));
    else if (ta.value.slice(ta.selectionStart, ta.selectionEnd).includes("\n")) replaceLines((ls) => ls.map((l) => pad + l));
    else insert(pad);
  } else if (ev.key === "Enter" && !mod && !ev.shiftKey && !ev.altKey) {
    ev.preventDefault();
    const v = ta.value, s = ta.selectionStart;
    const cur = v.slice(v.lastIndexOf("\n", s - 1) + 1, s);
    let ind = cur.match(/^\s*/)[0];
    if (py ? /:\s*$/.test(cur) : /(\bbegin|\(|\bcase\b.*\)|\bmodule\b.*)\s*(\/\/.*)?$/.test(cur) && !/\)\s*;\s*$/.test(cur)) ind += pad;
    insert("\n" + ind);
  } else if (mod && ev.key === "/") {
    ev.preventDefault();
    replaceLines((ls) => ls.every((l) => /^\s*(\/\/|#)/.test(l) || !l.trim())
      ? ls.map((l) => l.replace(/^(\s*)(\/\/|#) ?/, "$1"))
      : ls.map((l) => (l.trim() ? l.replace(/^(\s*)/, py ? "$1# " : "$1// ") : l)));
  }
});

// Dedent "end" as you finish typing it, to line up with its "begin".
ta.addEventListener("input", (ev) => {
  if (S.etab !== "code" || ev.inputType !== "insertText") return;
  const v = ta.value, s = ta.selectionStart;
  if (v[s] !== undefined && v[s] !== "\n") return;
  const ls = v.lastIndexOf("\n", s - 1) + 1;
  const m = v.slice(ls, s).match(/^( +)end$/);
  if (!m) return;
  let p = ls - 1, prev = "";
  while (p > 0 && !prev.trim()) { const ps = v.lastIndexOf("\n", p - 1) + 1; prev = v.slice(ps, p); p = ps - 1; }
  const prevInd = prev.match(/^ */)[0].length;
  const opens = /\bbegin\s*(\/\/.*)?$/.test(prev);
  const inside = opens ? prevInd + 2 : prevInd;
  if (m[1].length !== inside) return;
  const want = " ".repeat(opens ? prevInd : Math.max(0, prevInd - 2));
  ta.setSelectionRange(ls, ls + m[1].length);
  insert(want);
  ta.setSelectionRange(ls + want.length + 3, ls + want.length + 3);
});

let lintTimer;
function onInput() {
  renderEditor();
  S.files[edPath()].content = ta.value;
  markDirty();
  if (S.etab !== "code") return;
  clearTimeout(lintTimer);
  lintTimer = setTimeout(lint, 450);
  $("#lint").className = "lint";
  $("#lint").textContent = "checking…";
}
ta.addEventListener("input", onInput);
document.addEventListener("selectionchange", () => requestAnimationFrame(caretIntoView));

gutter.addEventListener("mousemove", (ev) => {
  const d = ev.target.closest("[data-line]");
  const e = d && S.etab === "code" && S.lint.find((x) => x.file === S.unit.sv && x.line === +d.dataset.line);
  if (!e) return hideTip();
  showTip(ev, `<b>${esc(e.message)}</b>${e.explain ? "<br><br>" + inlineMd(e.explain) : ""}`);
});
gutter.addEventListener("mouseleave", hideTip);
function showTip(ev, html) {
  const t = $("#tip");
  t.innerHTML = html; t.hidden = false;
  t.style.left = Math.min(ev.clientX + 14, innerWidth - 400) + "px";
  t.style.top = ev.clientY + 14 + "px";
}
function hideTip() { $("#tip").hidden = true; }

// ------------------------------------------------------------------ files, lint, save

// Your code and its test can both be edited.
const unsaved = () => (S.unit ? [S.unit.sv, S.unit.test] : []).filter((p) => S.files[p] && S.files[p].content !== S.files[p].saved);

function markDirty() {
  const dirty = unsaved().length > 0;
  const el = $("#savestate");
  el.textContent = !S.unit ? "" : dirty ? "● unsaved" : "saved";
  el.className = "savestate" + (dirty ? " dirty" : "");
}

async function save() {
  for (const path of unsaved()) {
    const content = S.files[path].content;
    await api("/api/save", { path, content });
    S.files[path].saved = content;
  }
  markDirty();
}

async function lint() {
  const seq = ++S.lintSeq;
  const content = S.files[S.unit.sv].content;
  try {
    const r = await api("/api/check", { unit: S.unit.id, content });
    if (seq !== S.lintSeq) return;
    S.lint = r.errors;
    const own = r.errors.filter((e) => e.severity === "error");
    const el = $("#lint");
    if (!own.length) { el.className = "lint ok"; el.textContent = "✓ compiles"; }
    else {
      el.className = "lint bad";
      const other = own.filter((e) => e.file !== S.unit.sv);
      el.textContent = `${own.length} error${own.length > 1 ? "s" : ""}` + (other.length ? ` (${other.length} in ${other[0].file})` : "");
    }
    if (S.etab === "code") renderEditor();
  } catch (e) { /* server busy or stopped */ }
}

async function loadFile(path) {
  if (!S.files[path]) {
    const r = await api("/api/file?path=" + encodeURIComponent(path));
    S.files[path] = { content: r.content, saved: r.content };
  }
  return S.files[path];
}

// ------------------------------------------------------------------ sidebar

const statusKey = (id) => "svpg:status:" + id;

function renderSidebar() {
  let html = "", group = null;
  for (const u of S.units) {
    if (u.group !== group) { group = u.group; html += `<h3>${esc(group)}</h3>`; }
    const st = JSON.parse(localStorage.getItem(statusKey(u.id)) || "null");
    html += `<button class="unit${S.unit && S.unit.id === u.id ? " active" : ""}" data-id="${esc(u.id)}">
      <span class="dot ${st ? st.state : ""}"></span>${esc(u.name)}
      ${st && st.total ? `<span class="count">${st.passed}/${st.total}</span>` : ""}</button>`;
  }
  $("#sidebar").innerHTML = html;
}
$("#sidebar").addEventListener("click", (ev) => {
  const b = ev.target.closest(".unit");
  if (b) openUnit(b.dataset.id);
});

async function openUnit(id) {
  showMap(false);
  await save().catch(() => {});
  const u = S.units.find((x) => x.id === id) || S.units[0];
  S.unit = u; S.lint = []; S.focusLine = null; S.cursor = null; S.zoom = 1;
  localStorage.setItem("svpg:unit", u.id);
  history.replaceState(null, "", "#" + u.id);
  $("#filepath").textContent = u.sv;
  renderSidebar();
  await Promise.all([loadFile(u.sv), loadFile(u.test)]);
  switchEditorTab("code");
  markDirty();
  switchPanel(S.runs[u.id] ? "results" : "guide");
  renderResults();
  renderWaves();
  await renderGuide();
  lint();
}

function switchEditorTab(tab) {
  S.etab = tab;
  document.querySelectorAll("[data-etab]").forEach((b) => b.classList.toggle("active", b.dataset.etab === tab));
  $("#lint").hidden = tab !== "code";
  setEditor(S.files[edPath()].content);
  if (tab === "test" && S.focusLine) scrollToLine(S.focusLine);
}
document.querySelectorAll("[data-etab]").forEach((b) => b.addEventListener("click", () => switchEditorTab(b.dataset.etab)));

function switchPanel(tab) {
  S.ptab = tab;
  document.querySelectorAll("[data-ptab]").forEach((b) => b.classList.toggle("active", b.dataset.ptab === tab));
  for (const t of ["results", "waves", "guide"]) $("#p-" + t).hidden = t !== tab;
  if (tab === "waves") renderWaves();
}
document.querySelectorAll("[data-ptab]").forEach((b) => b.addEventListener("click", () => switchPanel(b.dataset.ptab)));

// ------------------------------------------------------------------ run + results

async function runTests() {
  if (S.running || !S.unit) return;
  S.running = true;
  showMap(false);
  const unit = S.unit;
  $("#btn-run").disabled = true;
  const t0 = performance.now();
  switchPanel("results");
  $("#p-results").innerHTML = `<div class="summary running"><span class="big">Compiling and running tests</span></div>
    <div class="empty">This runs the same command you'd type in the terminal. It usually takes a few seconds.</div>`;
  try {
    await save();
    const r = await api("/api/run", { unit: unit.id, content: S.files[unit.sv].content });
    r.seconds = (performance.now() - t0) / 1000;
    S.files[unit.sv].saved = S.files[unit.sv].content;
    S.runs[unit.id] = r;
    const passed = r.tests.filter((t) => t.status === "pass").length;
    const state = !r.compiled || !r.tests.length ? "err" : passed === r.tests.length ? "pass" : "fail";
    localStorage.setItem(statusKey(unit.id), JSON.stringify({ state, passed, total: r.tests.length }));
    if (S.unit === unit) {
      S.lint = r.errors;
      if (S.etab === "code") renderEditor();
      markDirty();
      S.cursor = null;
    }
  } catch (e) {
    S.runs[unit.id] = { failed: e.message };
  }
  S.running = false;
  $("#btn-run").disabled = false;
  renderSidebar();
  if (S.unit === unit) { renderResults(); renderWaves(); }
}

const pretty = (name) => name.replace(/^test_/, "").replace(/_/g, " ");

function renderResults() {
  const r = S.runs[S.unit.id], el = $("#p-results");
  if (!r) {
    el.innerHTML = `<div class="empty">Write your code on the left, then press <b>Run tests</b> or <kbd>⌘</kbd> <kbd>Enter</kbd>.<br>
      Results show up here: which tests pass, what went wrong and why, in plain words.<br><br>
      Errors appear in the editor as you type, before you even run anything.
      Hover a red line number to see what it means.</div>`;
    setBadge(0);
    return;
  }
  if (r.failed) {
    el.innerHTML = `<div class="summary err"><span class="big">Couldn't reach the playground server</span></div>
      <div class="empty">${esc(r.failed)}<br><br>Is the terminal running <code>make playground</code> still open?</div>`;
    return;
  }
  const errs = r.errors.filter((e) => e.severity === "error");
  const warns = r.errors.filter((e) => e.severity !== "error");
  const passed = r.tests.filter((t) => t.status === "pass").length;
  const failed = r.tests.length - passed;
  let cls, big, sub = "";
  if (!r.compiled) { cls = "err"; big = "Didn't compile"; sub = `${errs.length} error${errs.length === 1 ? "" : "s"} to fix before tests can run`; }
  else if (!r.tests.length) { cls = "err"; big = r.timed_out ? "Timed out" : "No tests ran"; }
  else if (!failed) { cls = "pass"; big = r.tests.length === 1 ? "Test passes" : `All ${r.tests.length} tests pass`; }
  else { cls = "fail"; big = r.tests.length === 1 ? "Test fails" : `${failed} of ${r.tests.length} tests fail`; }
  setBadge(cls === "pass" ? 0 : failed || errs.length);

  let h = `<div class="summary ${cls}"><span class="big">${big}</span><span>${esc(sub)}</span><span class="meta">${r.seconds ? r.seconds.toFixed(1) + " s" : ""}</span></div>`;
  if (cls === "pass") {
    const step = M.nodes.find((n) => n.do.some((t) => t.unit === S.unit.id));
    const next = step && step.do.find((t) => t.unit && !taskDone(step, t));
    h += next ? `<p><button class="primary" data-next="${next.unit}">Next: ${esc(next.unit.split("/").pop())}.sv</button></p>`
      : `<p><button class="primary" data-map>See what's next on the map</button></p>`;
  }
  // A test can print "PICTURE name" and 256 brightnesses in hex ("--" if a pixel isn't set).
  const pics = [...r.log.matchAll(/PICTURE (\w+) ((?:[0-9a-f]{2}|--){256})/g)];
  if (pics.length) h += `<div class="pics">${pics.map((p) => `<figure><canvas width="16" height="16"></canvas><figcaption>${p[1]}</figcaption></figure>`).join("")}</div>`;
  if (r.note) h += `<div class="item"><div class="head"><span class="dot err"></span>${inlineMd(r.note)}</div></div>`;
  if (r.toolchain && r.toolchain.length) h += r.toolchain.map((p) => `<div class="item"><div class="head"><span class="dot fail"></span>${esc(p)}</div></div>`).join("");

  if (r.errors.length) {
    h += `<div class="section-title">Compiler ${errs.length ? "errors" : "warnings"}</div>`;
    for (const e of [...errs, ...warns]) {
      const other = e.file !== S.unit.sv;
      h += `<div class="item ${e.severity}" data-file="${esc(e.file)}" data-line="${e.line}">
        <div class="head"><span class="dot ${e.severity === "error" ? "fail" : "err"}"></span><span class="name">${other ? esc(e.file) + " · " : ""}line ${e.line}</span><span class="when">${e.severity}</span></div>
        <div class="body"><div class="raw">${esc(e.message)}</div>${e.explain ? `<div class="hint">${inlineMd(e.explain)}</div>` : ""}</div></div>`;
    }
  }
  if (r.tests.length) {
    h += `<div class="section-title">Tests</div>`;
    for (const t of r.tests) {
      h += `<div class="item ${t.status}"><div class="head"><span class="dot ${t.status}"></span>
        <span class="name">${esc(pretty(t.name))}</span><span class="when">${t.status === "pass" ? "passed" : t.status === "fail" ? "failed at " + fmtT(t.time_ns) : t.status}</span></div>`;
      if (t.status === "fail") {
        h += `<div class="body"><div class="msg">${inlineMd(t.message)}</div>`;
        if (t.got !== null && t.got !== undefined)
          h += `<table class="gotexp"><tr class="got"><td>your chip</td><td class="v">${esc(t.got)}</td></tr><tr><td>expected</td><td class="v">${esc(t.expected)}</td></tr></table>`;
        if (t.hint) h += `<div class="hint">${inlineMd(t.hint)}</div>`;
        h += `<div class="links">`;
        if (t.test_line) h += `<a data-testline="${t.test_line}">Test line ${t.test_line}: <code>${esc(t.source || "")}</code></a>`;
        if (r.waves) h += `<a data-wavet="${t.time_ns}">See signals at ${fmtT(t.time_ns)}</a>`;
        h += `</div><details class="detail"><summary>Full error</summary><pre>${esc(t.detail)}</pre></details></div>`;
      }
      h += `</div>`;
    }
  }
  h += `<details class="log"${r.compiled ? "" : " open"}><summary>Terminal output</summary>
    <div class="cmd">Same as running <code>${esc(r.command)}</code></div><pre>${esc(r.log.replace(/PICTURE .*\n?/g, ""))}</pre></details>`;
  el.innerHTML = h;
  el.querySelectorAll("canvas").forEach((c, i) => {
    const g = c.getContext("2d");
    pics[i][2].match(/../g).forEach((v, k) => {
      const n = parseInt(v, 16);
      g.fillStyle = v === "--" ? "#a0584d" : `rgb(${n},${n},${n})`;
      g.fillRect(k % 16, k >> 4, 1, 1);
    });
  });
}

function setBadge(n) {
  const b = document.querySelector('[data-ptab="results"]');
  b.innerHTML = "Results" + (n ? `<span class="badge">${n}</span>` : "");
}

$("#p-results").addEventListener("click", (ev) => {
  if (ev.target.closest("[data-map]")) return showMap(true);
  const next = ev.target.closest("[data-next]");
  if (next) return openUnit(next.dataset.next);
  const err = ev.target.closest("[data-file]");
  const tl = ev.target.closest("[data-testline]");
  const wt = ev.target.closest("[data-wavet]");
  if (tl) {
    S.focusLine = +tl.dataset.testline;
    switchEditorTab("test");
  } else if (wt) {
    S.cursor = +wt.dataset.wavet;
    S.zoomTo = true;
    switchPanel("waves");
  } else if (err && err.dataset.file === S.unit.sv) {
    if (S.etab !== "code") switchEditorTab("code");
    goToLine(+err.dataset.line);
  }
});

// ------------------------------------------------------------------ waves

function fmtT(ns) {
  if (ns >= 1000) return +(ns / 1000).toFixed(2) + " µs";
  return +ns.toFixed(2) + " ns";
}

function fmtVal(v, width) {
  if (/[xz]/.test(v)) return /^z+$/.test(v) ? "z" : "x";
  if (width === 1) return v;
  const bits = v.padStart(width, "0");
  if (S.radix === "bin") return bits;
  const n = BigInt("0b" + bits);
  return S.radix === "hex" ? "0x" + n.toString(16) : n.toString();
}

function valueAt(sig, t) {
  const ch = sig.changes;
  let lo = 0, hi = ch.length - 1, ans = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (ch[mid][0] <= t) { ans = ch[mid][1]; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

function orderSignals(sigs) {
  const rank = (n) => (/^clk|clock/i.test(n) ? 0 : /^(reset|rst)/i.test(n) ? 1 : 2);
  return [...sigs].sort((a, b) => rank(a.name) - rank(b.name));
}

function renderWaves() {
  const el = $("#p-waves");
  const r = S.unit && S.runs[S.unit.id];
  const w = r && r.waves;
  if (!w || !w.signals.length) {
    el.innerHTML = `<div class="empty">After you run the tests, every signal in your chip shows up here over time,
      like probing your breadboard with a logic analyser. Tests run one after another, so you'll see each test's
      inputs and what your chip did on every clock edge.</div>`;
    return;
  }
  if (S.ptab !== "waves") return;
  const sigs = orderSignals(w.signals);
  const ROW = 32, AX = 24;
  const end = Math.max(w.end, 1);
  if (S.zoomTo) { S.zoom = Math.max(1, Math.min(200, end / 160)); S.zoomTo = false; }
  const avail = Math.max(200, el.clientWidth - 190);
  const px = (avail / end) * S.zoom;
  const W = Math.ceil(end * px) + 40, H = AX + sigs.length * ROW;
  const X = (t) => 8 + t * px;
  const tests = (r.tests || []);

  let svg = `<svg class="waves" width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <line x1="0" y1="0" x2="0" y2="5" style="stroke:var(--wave-hatch)" stroke-width="2"/></pattern></defs>`;
  // test bands
  tests.forEach((t, i) => {
    const x0 = X(t.start_ns), x1 = X(t.time_ns);
    if (i % 2) svg += `<rect x="${x0}" y="0" width="${Math.max(0, x1 - x0)}" height="${H}" style="fill:var(--wave-band)"/>`;
  });
  // axis
  const steps = [1, 2, 5];
  let step = 1;
  outer: for (let k = -2; k < 9; k++) for (const s of steps) { step = s * 10 ** k; if (step * px >= 80) break outer; }
  for (let t = 0; t <= end; t += step) {
    svg += `<line x1="${X(t)}" y1="${AX - 5}" x2="${X(t)}" y2="${H}" style="stroke:var(--line-soft)"/>
      <text x="${X(t) + 3}" y="${AX - 8}" style="fill:var(--faint)">${fmtT(t)}</text>`;
  }
  svg += `<line x1="0" y1="${AX}" x2="${W}" y2="${AX}" style="stroke:var(--line)"/>`;
  // test labels
  tests.forEach((t) => {
    const x0 = X(t.start_ns);
    svg += `<line x1="${x0}" y1="0" x2="${x0}" y2="${H}" style="stroke:var(--line)" stroke-dasharray="2 3"/>`;
  });

  sigs.forEach((s, i) => {
    const y0 = AX + i * ROW, top = y0 + 7, bot = y0 + ROW - 7, mid = (top + bot) / 2;
    svg += `<line x1="0" y1="${y0 + ROW}" x2="${W}" y2="${y0 + ROW}" style="stroke:var(--line-soft)"/>`;
    const ch = s.changes;
    const isClk = /^clk|clock/i.test(s.name);
    const color = isClk ? "var(--wave-clk)" : "var(--wave)";
    let path = "";
    for (let j = 0; j < ch.length; j++) {
      const t0 = ch[j][0], t1 = j + 1 < ch.length ? ch[j + 1][0] : end;
      const x0 = X(t0), x1 = X(t1), v = ch[j][1];
      if (x1 <= x0 && j + 1 < ch.length) continue;
      const unk = /[xz]/.test(v);
      if (s.width === 1) {
        if (unk) {
          svg += `<rect x="${x0}" y="${top}" width="${x1 - x0}" height="${bot - top}" fill="url(#hatch)"/>
            <line x1="${x0}" y1="${mid}" x2="${x1}" y2="${mid}" style="stroke:var(--warn)"/>`;
          path += ` M${x1},${mid}`;
        } else {
          const y = v === "1" ? top : bot;
          path += path ? ` L${x0},${y} L${x1},${y}` : ` M${x0},${y} L${x1},${y}`;
        }
      } else {
        const sl = Math.min(3, (x1 - x0) / 2);
        svg += `<polygon points="${x0},${mid} ${x0 + sl},${top} ${x1 - sl},${top} ${x1},${mid} ${x1 - sl},${bot} ${x0 + sl},${bot}"
          style="fill:${unk ? "url(#hatch)" : "var(--raised)"};stroke:var(--${unk ? "warn" : "wave-clk"})" stroke-width="1"/>`;
        const label = fmtVal(v, s.width);
        if (label.length * 7.9 < x1 - x0 - 8)
          svg += `<text x="${(x0 + x1) / 2}" y="${mid + 4}" text-anchor="middle" style="fill:var(--${unk ? "warn" : "ink"})">${esc(label)}</text>`;
      }
    }
    if (path) svg += `<path d="${path}" fill="none" style="stroke:${color}" stroke-width="1.4"/>`;
  });
  // failures
  tests.filter((t) => t.status === "fail").forEach((t) => {
    const x = X(t.time_ns);
    svg += `<line x1="${x}" y1="${AX}" x2="${x}" y2="${H}" style="stroke:var(--fail)" stroke-width="1.2" stroke-dasharray="4 3"/>
      <rect x="${x - 4}" y="${AX - 4}" width="8" height="8" style="fill:var(--fail)"><title>${esc(pretty(t.name))} failed here</title></rect>`;
  });
  svg += `<line id="wcur" x1="0" y1="0" x2="0" y2="${H}" style="stroke:var(--ink)" stroke-width="1" visibility="hidden"/></svg>`;

  const names = [`<div><span class="w">signal</span><span class="w">value</span></div>`]
    .concat(sigs.map((s, i) => `<div><span>${esc(s.name)}${s.width > 1 ? ` <span class="w">[${s.width - 1}:0]</span>` : ""}</span><span class="val" id="wv${i}"></span></div>`));
  el.innerHTML = `<div class="wave-tools">
      <button data-z="0.5">−</button><button data-z="2">+</button><button data-z="fit">fit</button>
      ${["dec", "hex", "bin"].map((x) => `<button data-radix="${x}" class="${S.radix === x ? "on" : ""}">${x}</button>`).join("")}
      <span class="t" id="wtime">hover to read values</span></div>
    <div class="wave-wrap"><div class="wave-names">${names.join("")}</div><div class="wave-svg">${svg}</div></div>`;

  const svgEl = el.querySelector("svg"), cur = el.querySelector("#wcur");
  const show = (t) => {
    if (t === null || t === undefined) return;
    t = Math.max(0, Math.min(end, t));
    cur.setAttribute("x1", X(t)); cur.setAttribute("x2", X(t)); cur.setAttribute("visibility", "visible");
    const inTest = tests.find((x) => t >= x.start_ns && t <= x.time_ns);
    $("#wtime").textContent = fmtT(t) + (inTest ? "  ·  " + pretty(inTest.name) : "");
    sigs.forEach((s, i) => {
      const v = valueAt(s, t);
      const n = el.querySelector("#wv" + i);
      if (n) n.textContent = v === null ? "" : fmtVal(v, s.width);
    });
  };
  svgEl.addEventListener("mousemove", (ev) => show((ev.clientX - svgEl.getBoundingClientRect().left - 8) / px));
  svgEl.addEventListener("mouseleave", () => { if (S.cursor !== null) show(S.cursor); });
  svgEl.addEventListener("click", (ev) => { S.cursor = (ev.clientX - svgEl.getBoundingClientRect().left - 8) / px; show(S.cursor); });
  el.querySelectorAll("[data-z]").forEach((b) => b.addEventListener("click", () => {
    S.zoom = b.dataset.z === "fit" ? 1 : Math.max(1, Math.min(200, S.zoom * +b.dataset.z));
    renderWaves();
  }));
  el.querySelectorAll("[data-radix]").forEach((b) => b.addEventListener("click", () => {
    S.radix = b.dataset.radix; localStorage.setItem("svpg:radix", S.radix); renderWaves();
  }));
  if (S.cursor !== null) {
    if (S.zoom === 1 && end > 0) { /* keep fit */ }
    show(S.cursor);
    el.scrollLeft = Math.max(0, X(S.cursor) - el.clientWidth / 2);
  }
}
window.addEventListener("resize", () => { if (S.ptab === "waves") renderWaves(); });

// ------------------------------------------------------------------ guide (small Markdown renderer)

function mdInline(s) {
  return s.split(/(`[^`]+`)/).map((part) => {
    if (/^`[^`]+`$/.test(part)) return `<code>${esc(part.slice(1, -1))}</code>`;
    return esc(part)
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/(^|[^*\w])\*([^*\n]+)\*/g, "$1<i>$2</i>")
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a data-href="$2">$1</a>');
  }).join("");
}

// Resolve a link in the guide being shown (S.mdBase is its folder) to a repo path.
function resolveDoc(href) {
  const base = (S.mdBase || "").split("/").filter(Boolean);
  for (const p of href.split("#")[0].split("/")) { if (p === "..") base.pop(); else if (p !== ".") base.push(p); }
  return base.join("/");
}

function md(text) {
  const L = text.split("\n");
  let out = "", para = [];
  const flush = () => { if (para.length) { out += `<p>${mdInline(para.join(" "))}</p>`; para = []; } };
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    let m;
    if ((m = l.match(/^```\s*(\w*)/))) {
      flush();
      const code = [];
      while (++i < L.length && !/^```/.test(L[i])) code.push(L[i]);
      const lang = /^(sv|systemverilog|verilog)$/.test(m[1]) ? "sv" : /^(py|python)$/.test(m[1]) ? "py" : null;
      out += `<pre><code>${lang ? highlight(code.join("\n"), lang) : esc(code.join("\n"))}</code></pre>`;
    } else if (/^---+\s*$/.test(l)) {
      flush();
      out += "<hr>";
    } else if ((m = l.match(/^!\[([^\]]*)\]\(([^)]+)\)\s*$/))) {
      flush();
      out += `<img class="fig" alt="${esc(m[1])}" src="/api/img?path=${encodeURIComponent(resolveDoc(m[2]))}">`;
    } else if ((m = l.match(/^(#{1,6})\s+(.*)/))) {
      flush();
      out += `<h${m[1].length}>${mdInline(m[2])}</h${m[1].length}>`;
    } else if (/^\s*\|/.test(l) && L[i + 1] && /^\s*\|[\s:|-]+\|\s*$/.test(L[i + 1])) {
      flush();
      const cells = (row) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => mdInline(c.trim()));
      out += "<table><tr>" + cells(l).map((c) => `<th>${c}</th>`).join("") + "</tr>";
      i++;
      while (L[i + 1] && /^\s*\|/.test(L[i + 1])) out += "<tr>" + cells(L[++i]).map((c) => `<td>${c}</td>`).join("") + "</tr>";
      out += "</table>";
    } else if ((m = l.match(/^\s*([-*]|\d+\.)\s+(.*)/))) {
      flush();
      const ordered = /\d/.test(m[1]);
      const items = [m[2]];
      while (L[i + 1] !== undefined && (/^\s*([-*]|\d+\.)\s+/.test(L[i + 1]) || (/^\s{2,}\S/.test(L[i + 1])))) {
        const n = L[++i];
        const mm = n.match(/^\s*([-*]|\d+\.)\s+(.*)/);
        if (mm) items.push(mm[2]); else items[items.length - 1] += " " + n.trim();
      }
      out += (ordered ? "<ol>" : "<ul>") + items.map((x) => `<li>${mdInline(x)}</li>`).join("") + (ordered ? "</ol>" : "</ul>");
    } else if ((m = l.match(/^>\s?(.*)/))) {
      flush();
      const q = [m[1]];
      while (L[i + 1] && /^>/.test(L[i + 1])) q.push(L[++i].replace(/^>\s?/, ""));
      out += `<blockquote>${md(q.join("\n"))}</blockquote>`;
    } else if (/^\s*<\/?(details|summary|div|br|p|img|sub|sup)/.test(l)) {
      flush();
      out += l.replace(/<summary>(.*?)<\/summary>/, (_, s) => `<summary>${mdInline(s)}</summary>`);
    } else if (!l.trim()) {
      flush();
    } else {
      para.push(l.trim());
    }
  }
  flush();
  return out;
}

async function renderGuide() {
  const el = $("#p-guide");
  const u = S.unit;
  if (!u.guide) {
    el.innerHTML = `<div class="empty">This is one of the finished modules. There's no exercise for it:
      read it to see how the pieces fit, change something, and run its tests to see what breaks.
      The full design is in the project <code>README.md</code>.</div>`;
    return;
  }
  const r = await api("/api/file?path=" + encodeURIComponent(u.guide));
  if (S.unit !== u) return;
  S.mdBase = u.guide.split("/").slice(0, -1).join("/");
  el.innerHTML = md(r.content);
  el.scrollTop = 0;
  S.guideAnchor = S.ptab === "guide" ? null : el.firstElementChild; // a hidden pane can't scroll yet
  if (u.anchor) {
    const name = u.anchor.replace(/`/g, "");
    const h = [...el.querySelectorAll("h2, h3")].find((x) => x.textContent.includes(name));
    if (h) {
      h.classList.add("here");
      if (S.ptab === "guide") el.scrollTop = h.offsetTop - 12;
      else S.guideAnchor = h;
    }
  }
}
$("#p-guide").addEventListener("click", (ev) => {
  const a = ev.target.closest("a[data-href]");
  if (!a) return;
  const href = a.dataset.href;
  if (/^https?:/.test(href)) return window.open(href, "_blank");
  const path = resolveDoc(href);
  const target = S.units.find((x) => x.sv === path || x.test === path || x.guide === path);
  if (target) return openUnit(target.id);
  if (path.endsWith(".md")) showDoc(path, href.split("#")[1]);
});

// Show any other markdown page (e.g. docs/concepts.md) in the guide pane.
async function showDoc(path, anchor) {
  const el = $("#p-guide");
  const r = await api("/api/file?path=" + encodeURIComponent(path));
  S.mdBase = path.split("/").slice(0, -1).join("/");
  el.innerHTML = `<p><a data-back>← back to this unit's guide</a></p>` + md(r.content);
  el.scrollTop = 0;
  if (anchor) {
    const slug = (t) => t.toLowerCase().replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-");
    const h = [...el.querySelectorAll("h2, h3")].find((x) => slug(x.textContent) === anchor);
    if (h) el.scrollTop = h.offsetTop - 12;
  }
}
$("#p-guide").addEventListener("click", (ev) => {
  if (ev.target.closest("a[data-back]")) renderGuide();
  if (ev.target.matches("img.fig")) window.open(ev.target.src, "_blank");
});
document.querySelector('[data-ptab="guide"]').addEventListener("click", () => {
  if (S.guideAnchor) { $("#p-guide").scrollTop = S.guideAnchor.offsetTop - 12; S.guideAnchor = null; }
});

// ------------------------------------------------------------------ map
// What to do and in which order. The steps are in docs/map.json and follow the guide.
// An exercise with a unit is done when its tests pass. Everything else is ticked by hand.

const M = { nodes: [], sel: null, view: "tree" };
const tickKey = (n, t) => `svpg:map:${n.id}:${t === n.problem ? "problem" : n.do.indexOf(t)}`;
const unitStatus = (id) => (JSON.parse(localStorage.getItem(statusKey(id)) || "null") || {}).state;
const taskDone = (n, t) => (t.unit ? unitStatus(t.unit) === "pass" : !!localStorage.getItem(tickKey(n, t)));
const stepDone = (n) => n.do.every((t) => taskDone(n, t));
const stepReady = (n) => n.needs.every((id) => stepDone(M.nodes.find((x) => x.id === id)));

// The one thing to do now.
const currentStep = () => M.nodes.find((n) => !stepDone(n) && stepReady(n));

function showMap(on) {
  $("#map").hidden = !on;
  document.querySelector("main").hidden = on;
  document.body.classList.toggle("mapping", on);
  $("#btn-map").textContent = on ? "Back to code" : "Map";
  if (!on) return;
  M.sel = (currentStep() || M.nodes[0]).id;
  renderMap();
  const el = $("#map-view .now");
  if (el) el.scrollIntoView({ block: "center" });
}

function renderMap() {
  document.querySelectorAll("[data-mview]").forEach((b) => b.classList.toggle("active", b.dataset.mview === M.view));
  const now = currentStep();
  const state = (n) => (stepDone(n) ? "done" : n === now ? "now" : stepReady(n) ? "ready" : "later");
  // One exercise or problem: a tick, what to do, and a button if there's a file to open.
  const task = (n, t) => {
    const u = t.unit && S.units.find((x) => x.id === t.unit);
    const next = n === now && t === n.do.find((x) => !taskDone(n, x));
    return `<div class="task"><label><input type="checkbox" data-tick="${tickKey(n, t)}"${taskDone(n, t) ? " checked" : ""}${
      u ? ' disabled title="Ticks itself when the tests pass"' : ""}><span>${inlineMd(t.text)}</span></label>${
      u ? `<button class="${next ? "primary" : "ghost"}" data-open="${u.id}">${esc(u.name)}</button>` : ""}</div>`;
  };

  if (M.view === "tree") {
    $("#map-view").innerHTML = `<div class="tree"><svg></svg>${M.nodes.map((n) => `
      <button class="step ${state(n)}${n.id === M.sel ? " sel" : ""}" data-step="${n.id}" style="grid-area:${n.row + 1}/${n.col + 1}">
        <span class="dot ${stepDone(n) ? "pass" : ""}"></span><span><b>${esc(n.title)}</b>
        <small>${n === now ? `Do this next: ${n.do.filter((t) => taskDone(n, t)).length} of ${n.do.length} done` : `${n.kind}: ${esc(n.topic)}`}</small></span></button>`).join("")}</div>`;
    drawLines();
  } else {
    let group = "", h = "";
    for (const n of M.nodes) {
      if (n.group !== group) { group = n.group; h += `<h2>${esc(group)}</h2>`; }
      h += `<div class="todo ${state(n)}"><a data-step="${n.id}">${esc(n.title)}</a>
        ${n.do.map((t) => task(n, t)).join("")}${n.problem ? `<p class="auto">Design problem</p>${task(n, n.problem)}` : ""}</div>`;
    }
    $("#map-view").innerHTML = `<div class="guide">${h}</div>`;
  }

  const n = M.nodes.find((x) => x.id === M.sel);
  const needs = n.needs.map((id) => M.nodes.find((x) => x.id === id));
  $("#map-detail").innerHTML = `<h1>${esc(n.title)}</h1><p>${inlineMd(n.idea)}</p>
    <p><a href="${M.guide}#${n.step}" target="_blank" rel="noopener">Read this step in Keep the ALUs busy</a></p>
    ${needs.length ? `<h3>Finish first</h3><ul class="needs">${needs.map((x) =>
      `<li><span class="dot ${stepDone(x) ? "pass" : ""}"></span><a data-step="${x.id}">${esc(x.title)}</a>${stepDone(x) ? " (done)" : ""}</li>`).join("")}</ul>` : ""}
    <h3>Exercises</h3>${n.do.map((t) => task(n, t)).join("")}
    ${n.problem ? `<h3>Design problem</h3>${task(n, n.problem)}` : ""}`;
}

// Lines run down from each step to the ones that need it.
function drawLines() {
  const tree = $("#map-view .tree");
  if (!tree || !tree.offsetWidth) return;
  const at = (id) => tree.querySelector(`.step[data-step="${id}"]`);
  let h = "";
  for (const n of M.nodes) for (const id of n.needs) {
    const a = at(id), b = at(n.id);
    const x0 = a.offsetLeft + a.offsetWidth / 2, y0 = a.offsetTop + a.offsetHeight;
    const x1 = b.offsetLeft + b.offsetWidth / 2, y1 = b.offsetTop;
    h += `<path class="${b.classList.contains("now") ? "now" : ""}" d="M${x0},${y0} V${y1 - 12} H${x1} V${y1}"/>`;
  }
  tree.querySelector("svg").innerHTML = h;
}
new ResizeObserver(drawLines).observe($("#map-view"));

$("#btn-map").addEventListener("click", () => showMap($("#map").hidden));
$("#map").addEventListener("click", (ev) => {
  const open = ev.target.closest("[data-open]"), view = ev.target.closest("[data-mview]");
  const step = ev.target.closest("a[data-step], button[data-step]");
  if (open) return openUnit(open.dataset.open);
  if (view) M.view = view.dataset.mview;
  else if (step) M.sel = step.dataset.step;
  else return;
  renderMap();
});
$("#map").addEventListener("change", (ev) => {
  if (ev.target.checked) localStorage.setItem(ev.target.dataset.tick, "1");
  else localStorage.removeItem(ev.target.dataset.tick);
  renderMap();
});

// ------------------------------------------------------------------ wiring

function setTheme(t) {
  document.documentElement.dataset.theme = t;
  $("#btn-theme").textContent = t === "dark" ? "Light mode" : "Dark mode";
}
setTheme(document.documentElement.dataset.theme);
$("#btn-theme").addEventListener("click", () => {
  const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("svpg:theme", t);
  setTheme(t);
});

const setSide = (w) => document.querySelector("main").style.setProperty("--side", w || "36%");
setSide(localStorage.getItem("svpg:side"));
$("#divider").addEventListener("pointerdown", (ev) => { ev.preventDefault(); ev.target.setPointerCapture(ev.pointerId); });
$("#divider").addEventListener("pointermove", (ev) => {
  if (!ev.target.hasPointerCapture(ev.pointerId)) return;
  const w = ((innerWidth - ev.clientX) / innerWidth * 100).toFixed(1) + "%";
  localStorage.setItem("svpg:side", w);
  setSide(w);
});
$("#divider").addEventListener("pointerup", () => { if (S.ptab === "waves") renderWaves(); });
$("#divider").addEventListener("dblclick", () => { localStorage.removeItem("svpg:side"); setSide(); });

$("#btn-run").addEventListener("click", runTests);
$("#btn-save").addEventListener("click", save);
$("#btn-revert").addEventListener("click", async () => {
  if (!confirm(`Replace ${edPath()} with its last committed version?\n\nYou can still undo with ⌘Z right after.`)) return;
  const r = await api("/api/original?path=" + encodeURIComponent(edPath()));
  ta.focus();
  ta.setSelectionRange(0, ta.value.length);
  insert(r.content);
  ta.setSelectionRange(0, 0);
  await save();
});
document.addEventListener("keydown", (ev) => {
  const mod = ev.metaKey || ev.ctrlKey;
  if (mod && ev.key === "s") { ev.preventDefault(); save(); }
  if (mod && ev.key === "Enter") { ev.preventDefault(); runTests(); }
});
window.addEventListener("beforeunload", () => {
  for (const path of unsaved()) fetch("/api/save", {
    method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path, content: S.files[path].content }),
  });
});

(async function init() {
  const r = await api("/api/units");
  S.units = r.units;
  Object.assign(M, JSON.parse((await api("/api/file?path=docs/map.json")).content));
  if (r.toolchain.length) {
    $("#banner").hidden = false;
    $("#banner").innerHTML = "Setup needed: " + r.toolchain.map(esc).join(" · ");
  }
  const want = decodeURIComponent(location.hash.slice(1)) || localStorage.getItem("svpg:unit");
  await openUnit(S.units.some((u) => u.id === want) ? want : S.units[0].id);
})();
