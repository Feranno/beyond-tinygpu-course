"""A read-only copy of the M3 course pages, for GitHub Pages: no server, no tests.

  python3 playground/export_static.py [OUT]        (default OUT: playground/static)

Every part is shown as passed, with its worked code (course/solutions, else solutions/rtl) in the
editor and its gate count from Yosys. Nothing is read from your own files or course/progress.json.
M3's files are copied, then the copies are patched: absolute paths become relative, the server
calls read JSON written here, and Save and Run become a line on how to run the course locally."""
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import course  # noqa: E402

OUT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else HERE / "static"
REPO = "https://github.com/Feranno/beyond-tinygpu-course"
SKIP = re.compile(r"(^|/)(drafts|changes)(/|$)|-v\d[^/]*$")


def copy_m3():
    src = HERE / "m3"
    for f in src.rglob("*"):
        rel = f.relative_to(src).as_posix()
        if f.is_file() and not SKIP.search(rel):
            (OUT / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(f, OUT / rel)
    (OUT / "end").mkdir(exist_ok=True)
    for f in (ROOT / "course/guide/end").iterdir():
        if f.suffix in (".svg", ".html"):
            shutil.copy2(f, OUT / "end" / f.name)


def cells(sid, text):
    """Gates in the worked code: Yosys generic cells, as server.py's m3_cells counts them."""
    if not shutil.which("yosys"):
        return {"cells": None}
    tmp = OUT / f".{sid}.sv"
    tmp.write_text(text)
    try:
        r = subprocess.run(["yosys", "-p", f"read_verilog -sv {tmp}; synth -flatten -top {sid}; stat"],
                           capture_output=True, text=True, timeout=120)
    finally:
        tmp.unlink()
    stat = r.stdout[r.stdout.rfind("Printing statistics"):]
    if r.returncode or "=== " not in stat:
        return {"cells": None}
    m = re.findall(r"^ +(\d+) +cells$", stat, re.M) or ["0"]
    kinds = {k: int(n) for n, k in re.findall(r"^ +(\d+) +\$_(\w+)_$", stat, re.M)}
    return {"cells": int(m[-1]), "flipflops": sum(n for k, n in kinds.items() if "DFF" in k)}


def data():
    """What the server would answer, for a learner who has passed every part."""
    c = course.course()
    steps = []
    for s in c["steps"]:
        parts = s.get("parts", [])
        steps.append({**s, "exists": True, "done_parts": [True] * len(parts), "complete": bool(parts),
                      "unlocked": True, "written": bool(parts)})
    d = OUT / "data"
    for sub in ("guide", "file", "cells"):
        (d / sub).mkdir(parents=True, exist_ok=True)
    (d / "course.json").write_text(json.dumps({"steps": steps, "current": steps[0]["id"], "goal": c.get("goal"),
                                               "toolchain": []}))
    for s in steps:
        for p in s.get("parts", []):
            (d / "guide" / f"{s['id']}-{p['n']}.json").write_text(json.dumps(course.guide(s["id"], p["n"])))
        sol = course.solution(s["id"])["content"] or ""
        (d / "file" / f"{s['id']}.json").write_text(json.dumps({"content": sol}))
        g = cells(s["id"], sol) if sol else {"cells": None}
        (d / "cells" / f"{s['id']}.json").write_text(json.dumps(g))
        print(f"  {s['id']:15s} {len(s.get('parts', []))} parts  worked code {len(sol.splitlines()):4d} lines  gates {g['cells']}")


# The copies' patches: (file, old, new). Each old must occur, so a change to M3 that breaks one stops the export.
API = '''async function api(path, body) {
  if (body !== undefined) throw new Error("This copy is read-only.");
  const [p, q] = path.split("?"), a = new URLSearchParams(q || "");
  const file = p === "/api/course" ? "course" : p === "/api/course/guide" ? `guide/${a.get("step")}-${a.get("part")}`
    : p === "/api/course/file" ? `file/${a.get("step")}` : p === "/api/m3/cells" ? `cells/${a.get("step")}` : null;
  if (!file) throw new Error("This copy is read-only.");
  const r = await fetch(`./data/${file}.json`);
  if (!r.ok) throw new Error(r.statusText);
  return r.json();
}'''
RUN_LOCALLY = (f'<span class="n">The worked code. To write it yourself and run the tests: '
               f'<a href="{REPO}#readme" target="_blank" rel="noopener">clone the course</a>, then <code>make playground</code>.</span>')
PATCHES = [
    ("index.html", '<meta charset="utf-8">', '<meta charset="utf-8">\n<link rel="icon" href="data:,">'),
    ("m3.js", re.compile(r"async function api\(path, body\) \{.*?\n\}", re.S), API),
    ("m3.js", '<span class="n">${done} of ${total} parts pass</span></a>', '<span class="n">read-only: the worked code for every part</span></a>'),
    ("m3.js", '<span class="n">${done} of ${total} parts pass</span></p>', '<span class="n">read-only: the worked code for every part</span></p>'),
    ("m3.js", '${done ? "passed: the worked code is below" : "the worked code appears when this part\'s tests pass"}', "the worked code is below"),
    ("m3.js", '<button class="btn" id="save">save</button><button class="btn primary" id="runb">run the tests</button><span class="n" id="cmd"></span>', RUN_LOCALLY),
    ("m3.js", '<span class="saved" id="saved"></span>', '<span class="saved">worked code</span>'),
    ("m3.js", '<textarea id="src" spellcheck', '<textarea id="src" readonly spellcheck'),
    ("m3.js", "  $(\"#save\").onclick = save; $(\"#runb\").onclick = run;\n", ""),
    ("m3.js", "  const mark = () => { $(\"#saved\").textContent = ta.value === S.saved ? \"saved\" : \"not saved\"; };", "  const mark = () => {};"),
    ("m3.js", '`<p class="n">The tests run every part up to the first one not yet passed, on your saved file.</p>`',
     '`<p class="n">In the course, the tests run here: every part up to the first one not yet passed, on your saved file.</p>`'),
    ("m3.js", "Yosys, generic gates, from your saved file", "Yosys, generic gates, from the worked code"),
    ("m3.js", 'textContent = "gates in yours"', 'textContent = "gates in the worked code"'),
    ("m3.js", "  addEventListener(\"beforeunload\", () => {\n    if (S.content !== S.saved) navigator.sendBeacon?.(\"/api/course/save\", new Blob([JSON.stringify({ step: S.step, content: S.content })], { type: \"application/json\" }));\n  });\n", ""),
]


def patch():
    for f in [*OUT.glob("*.js"), *OUT.glob("*.html"), *OUT.glob("*.css"), *OUT.glob("lessons/*.js")]:
        s = f.read_text()
        s = re.sub(r"(?<!/api)/m3/", "./", s).replace('"/end/', '"./end/').replace("(/end/", "(./end/")
        f.write_text(s)
    for name, old, new in PATCHES:
        f = OUT / name
        s = f.read_text()
        if isinstance(old, re.Pattern):
            s, n = old.subn(lambda _: new, s, count=1)
        else:
            n = s.count(old)
            s = s.replace(old, new)
        if not n:
            sys.exit(f"patch didn't apply in {name}: {str(old)[:70]}")
        f.write_text(s)
    left = [f"{f.relative_to(OUT)}: {m}" for f in OUT.rglob("*") if f.suffix in (".js", ".html", ".css")
            for m in re.findall(r"[\"'`(]/(?:m3|end|api)/[^\"'`)]*", f.read_text()) if "/api/" not in m]
    if left:
        sys.exit("absolute paths left:\n  " + "\n  ".join(left))
    (OUT / ".nojekyll").write_text("")


if __name__ == "__main__":
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    copy_m3()
    data()
    patch()
    print(f"wrote {OUT}")
