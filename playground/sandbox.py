"""One step: the sandbox where you build your own GPU, one module at a time.

Your files live in sandbox/ at the repo root. sandbox/course.json lists the
modules in build order. Each module is split into parts; each part has a guide
(sandbox/guide/<module>-<n>.md) and a test file (sandbox/tests/<module>_<n>.py).
A run tests every part up to the one you're on, so a later part can't quietly
break an earlier one. Progress is saved in sandbox/progress.json.

server.py calls setup() once with its helpers, then hands /api/sandbox/* here.
"""

import json
import re
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BOX = ROOT / "sandbox"
H = {}  # helpers from server.py: parse_results, clean_log, tool_env, lock, explain, timeout


def setup(**helpers):
    H.update(helpers)


def course():
    return json.loads((BOX / "course.json").read_text())


def progress():
    p = BOX / "progress.json"
    return json.loads(p.read_text()) if p.exists() else {}


def save_progress(data):
    (BOX / "progress.json").write_text(json.dumps(data, indent=2, sort_keys=True) + "\n")


def find_step(sid):
    for s in course()["steps"]:
        if s["id"] == sid:
            return s
    raise ValueError(f"unknown step {sid}")


def state():
    """Every step with its parts, which are done, and where you are now."""
    c, prog = course(), progress()
    steps, unlocked = [], True
    for s in c["steps"]:
        parts = s.get("parts", [])
        done = [bool(prog.get(f"{s['id']}_{p['n']}")) for p in parts]
        written = bool(parts)
        complete = written and all(done)
        steps.append({
            **s,
            "exists": (BOX / s["file"]).exists(),
            "done_parts": done,
            "complete": complete,
            "unlocked": unlocked,
            "written": written,
        })
        unlocked = unlocked and complete
    current = next((s for s in steps if s["unlocked"] and not s["complete"]), steps[-1])
    return {"steps": steps, "current": current["id"], "goal": c.get("goal")}


def guide(sid, n):
    s = find_step(sid)
    part = next(p for p in s["parts"] if p["n"] == int(n))
    return {"text": (BOX / part["guide"]).read_text()}


def uses(s):
    """Modules a step's file needs to compile, as paths from the repo root: your own earlier files,
    plus, at the tapeout step, the bench module your wrapper instantiates (gpu_chip). Steps 13-16 have
    a bench too, but it wraps your file rather than the other way round, so it isn't needed here."""
    deps = [f"sandbox/{d}.sv" for d in s.get("uses", [])]
    if not s.get("top"):
        deps += [f"sandbox/{b}" for b in s.get("bench", [])]
    return deps


def file_path(sid):
    s = find_step(sid)
    if not re.fullmatch(r"[a-z][a-z0-9_]*\.sv", s["file"]):
        raise ValueError("bad file name in course.json")
    return BOX / s["file"]


STARTER = """// {file}: your {title}. You write all of it.
// Follow the guide on the left, one part at a time.

module {module} (
  // Part 1 tells you which pins (ports) go here.
);

  // Your circuit goes here.

endmodule
"""


def create(sid):
    """A new file for the step: a copy of your previous step's file when the step builds on it
    (course.json "starts_from"), with the module renamed; otherwise an empty module."""
    s, p = find_step(sid), file_path(sid)
    if not p.exists():
        prev = s.get("starts_from") and file_path(s["starts_from"])
        if prev and prev.exists():
            text = re.sub(rf"\bmodule\s+{prev.stem}\b", f"module {p.stem}", prev.read_text(), count=1)
            p.write_text(f"// {s['file']}: your {s['title'].lower()}, starting from a copy of your {prev.name}.\n" + text)
        else:
            p.write_text(STARTER.format(file=s["file"], title=s["title"].lower(), module=p.stem))
    return {"content": p.read_text()}


def solution(sid):
    """The worked solution for a step, or None if there isn't one.

    First the per-part answer in sandbox/solutions (written to match the lessons),
    else the complete module from solutions/rtl, which passes the repo's unit tests."""
    name = file_path(sid).name
    part = BOX / "solutions" / name
    if part.exists():
        return {"content": part.read_text(), "source": f"sandbox/solutions/{name}", "whole": False, "note": None}
    note = None
    full = ROOT / "solutions" / "rtl" / name
    if full.exists():
        return {"content": full.read_text(), "source": f"solutions/rtl/{name}", "whole": True, "note": note}
    return {"content": None}


def read(sid):
    p = file_path(sid)
    return {"content": p.read_text() if p.exists() else None}


def write(sid, content):
    file_path(sid).write_text(content)
    return {"ok": True}


def check(sid, content):
    """Compile only, for error markers while you type."""
    p = file_path(sid)
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td) / p.name
        tmp.write_text(content)
        try:
            deps = [str(ROOT / u) for u in uses(find_step(sid))]
            r = subprocess.run(["iverilog", "-g2012", "-t", "null", *deps, str(tmp)], capture_output=True,
                               text=True, timeout=20, env=H["tool_env"](), cwd=td)
        except (FileNotFoundError, subprocess.TimeoutExpired):
            return {"errors": []}
        out = (r.stdout + r.stderr).replace(str(tmp), f"sandbox/{p.name}")
    ex = H["explain"]
    return {"errors": ex.refine(ex.compiler_messages(out, ROOT), f"sandbox/{p.name}", content)}


def run(sid, content):
    """Save, then test every part up to the first one not yet passed."""
    s, p = find_step(sid), file_path(sid)
    if content is not None:
        p.write_text(content)
    prog = progress()
    parts = s.get("parts", [])
    upto = []
    for part in parts:
        upto.append(part)
        if not prog.get(f"{sid}_{part['n']}"):
            break
    mods = ",".join(f"{sid}_{part['n']}" for part in upto)
    cmd = ["make", "--no-print-directory", "sim", f"TASK={p.stem}", f"TESTS={mods}"]
    results = BOX / "results.xml"
    if results.exists():
        results.unlink()
    with H["lock"]:
        try:
            r = subprocess.run(cmd, cwd=BOX, capture_output=True, text=True,
                               timeout=H["timeout"], env=H["tool_env"]())
            log, timed_out = r.stdout + r.stderr, False
        except subprocess.TimeoutExpired as e:
            log = e.stdout.decode(errors="replace") if isinstance(e.stdout, bytes) else (e.stdout or "")
            timed_out = True
    log = H["clean_log"](log)
    tests = H["parse_results"](results) if results.exists() else []
    ex = H["explain"]
    errors = ex.refine(ex.compiler_messages(log, ROOT), f"sandbox/{p.name}", p.read_text())
    compiled = not any(e["severity"] == "error" for e in errors)

    # Which parts pass: every test in that part's file passed.
    for part in upto:
        mine = [t for t in tests if t.get("module") == f"{sid}_{part['n']}"]
        ok = bool(mine) and all(t["status"] == "pass" for t in mine)
        prog[f"{sid}_{part['n']}"] = ok or None
    prog = {k: v for k, v in prog.items() if v}
    save_progress(prog)
    resp = {
        "command": f"make -C sandbox sim TASK={p.stem} TESTS={mods}",
        "tests": tests, "errors": errors, "compiled": compiled,
        "timed_out": timed_out, "log": log,
    }
    if timed_out:
        resp["note"] = ex.TIMEOUT
    elif not tests and compiled:
        resp["note"] = ex.no_results(log)
    resp["state"] = state()
    return resp


def get(path, q):
    if path == "/api/sandbox":
        return state()
    if path == "/api/sandbox/guide":
        return guide(q["step"], q["part"])
    if path == "/api/sandbox/file":
        return read(q["step"])
    if path == "/api/sandbox/solution":
        return solution(q["step"])
    return None


def post(path, data):
    if path == "/api/sandbox/create":
        return create(data["step"])
    if path == "/api/sandbox/save":
        return write(data["step"], data["content"])
    if path == "/api/sandbox/check":
        return check(data["step"], data["content"])
    if path == "/api/sandbox/run":
        return run(data["step"], data.get("content"))
    return None
