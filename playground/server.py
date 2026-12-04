#!/usr/bin/env python3
"""SV Playground: a small local web app for the lessons and exercises.

Start it from the repo root with `make playground`. It serves one page on
http://127.0.0.1:8765 and uses the real toolchain (Icarus Verilog + cocotb)
to check and test your code. Standard library only, no installs.

How it works, in one paragraph: the page sends your code here. "Check" writes
it to a temp file and asks iverilog to compile it (fast, no tests). "Run"
saves the file, runs the same make target you'd run in a terminal, then reads
three things back: results.xml (which tests passed), the make output (compiler
errors), and a waveform file (every signal over time).
"""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import webbrowser
import xml.etree.ElementTree as ET
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import explain

ROOT = Path(__file__).resolve().parent.parent
HERE = Path(__file__).resolve().parent
RUN_TIMEOUT = 90  # seconds; a test that never finishes is usually a missing clock or a wait that never comes
EDITABLE_DIRS = ("lessons", "rtl", "test", "docs")
RUN_LOCK = threading.Lock()


# ---------------------------------------------------------------- units

def discover_units():
    """Everything you can open: lesson tasks, exercises, and finished modules."""
    units = []

    # Lessons: lessons/NN-name/X.sv with test_X.py next to it.
    for d in sorted((ROOT / "lessons").glob("[0-9][0-9]-*")):
        if not (d / "Makefile").exists():
            continue
        readme = d / "README.md"
        title = d.name
        if readme.exists():
            m = re.match(r"#\s*(.+)", readme.read_text().splitlines()[0])
            if m:
                title = m.group(1).split(":")[0].strip()
        for sv in sorted(d.glob("*.sv")):
            if not (d / f"test_{sv.stem}.py").exists():
                continue
            units.append({
                "id": f"{d.relative_to(ROOT)}/{sv.stem}",
                "name": sv.name,
                "group": title,
                "kind": "lesson",
                "sv": str(sv.relative_to(ROOT)),
                "test": str((d / f"test_{sv.stem}.py").relative_to(ROOT)),
                "guide": str(readme.relative_to(ROOT)) if readme.exists() else None,
                "anchor": f"`{sv.name}`",
            })
    lesson_order = {u["id"]: i for i, u in enumerate(units)}
    # Lesson tasks in the order the README introduces them (register, adder, counter).
    def task_pos(u):
        text = (ROOT / u["guide"]).read_text() if u["guide"] else ""
        i = text.find(u["anchor"] + ",")
        return (u["id"].rsplit("/", 1)[0], i if i >= 0 else 10**9, lesson_order[u["id"]])
    units.sort(key=task_pos)

    # Exercises: docs/exercises/*.md naming **File:** `rtl/x.sv`.
    exercise_files = {}
    for md in sorted((ROOT / "docs" / "exercises").glob("*.md")):
        m = re.search(r"\*\*File:\*\*\s*`(rtl/[\w]+\.sv)`", md.read_text())
        if m:
            exercise_files[m.group(1)] = md

    params = {}
    mk = ROOT / "Makefile"
    if mk.exists():
        for m in re.finditer(r"^PARAMS_(\w+)\s*:?=\s*(.*)$", mk.read_text(), re.M):
            params[m.group(1)] = m.group(2).strip()

    rtl_units = []
    for sv in sorted((ROOT / "rtl").glob("*.sv")):
        test = ROOT / "test" / f"test_{sv.stem}.py"
        if not test.exists():
            continue
        rel = str(sv.relative_to(ROOT))
        md = exercise_files.get(rel)
        rtl_units.append({
            "id": rel[:-3],
            "name": sv.name,
            "group": "Exercises" if md else "Finished modules (read these)",
            "kind": "rtl",
            "sv": rel,
            "test": str(test.relative_to(ROOT)),
            "guide": (str(md.relative_to(ROOT)) if md else
                      (f"docs/modules/{sv.stem}.md"
                       if (ROOT / "docs" / "modules" / f"{sv.stem}.md").exists() else None)),
            "anchor": None,
            "params": params.get(sv.stem, ""),
        })
    rtl_units.sort(key=lambda u: (u["group"] != "Exercises",
                                  str(exercise_files.get(u["sv"], "")), u["name"]))
    return units + rtl_units


def find_unit(uid):
    for u in discover_units():
        if u["id"] == uid:
            return u
    raise ValueError(f"unknown unit {uid}")


def safe_path(rel):
    p = (ROOT / rel).resolve()
    if ROOT not in p.parents or p.relative_to(ROOT).parts[0] not in EDITABLE_DIRS:
        raise ValueError("path outside the lessons, rtl, test and docs folders")
    return p


# ---------------------------------------------------------------- toolchain

def tool_env():
    env = dict(os.environ)
    # Make sure cocotb-config from the same Python (your .venv) is found first.
    env["PATH"] = os.pathsep.join([str(Path(sys.executable).parent),
                                   "/opt/homebrew/bin", "/usr/local/bin", env.get("PATH", "")])
    env.pop("MAKEFLAGS", None)
    return env


def check_toolchain():
    problems = []
    if not shutil.which("iverilog", path=tool_env()["PATH"]):
        problems.append("iverilog not found. Install it with: brew install icarus-verilog")
    try:
        subprocess.run([sys.executable, "-c", "import cocotb"], check=True,
                       capture_output=True, timeout=30)
    except Exception:
        problems.append("cocotb not found for this Python. Run: source .venv/bin/activate, "
                        "then: pip install cocotb (or start with make playground)")
    return problems


def compile_sources(unit, override_path=None):
    """The .sv files the make target would compile, with one swapped for a temp copy."""
    target = ROOT / unit["sv"]
    if unit["kind"] == "lesson":
        files = [target]
    else:
        # Same list as test/Makefile: package, the module's DEPS_, the module.
        rtl = ROOT / "rtl"
        deps = []
        mk = ROOT / "test" / "Makefile"
        if mk.exists():
            m = re.search(rf"^DEPS_{re.escape(target.stem)}\s*:=\s*(.*)$", mk.read_text(), re.M)
            if m:
                deps = m.group(1).split()
        files = [rtl / "gpu_pkg.sv"] + [rtl / f"{d}.sv" for d in deps] + [target]
    if override_path:
        files = [override_path if f == target else f for f in files]
    return files


def check(unit, content):
    """Compile only (no tests) for instant error markers while typing."""
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td) / Path(unit["sv"]).name
        tmp.write_text(content)
        files = compile_sources(unit, tmp)
        try:
            p = subprocess.run(["iverilog", "-g2012", "-t", "null", *map(str, files)],
                               capture_output=True, text=True, timeout=20, env=tool_env(), cwd=td)
        except FileNotFoundError:
            return {"errors": [], "toolchain": check_toolchain()}
        except subprocess.TimeoutExpired:
            return {"errors": []}
        out = (p.stdout + p.stderr).replace(str(tmp), unit["sv"])
    return {"errors": explain.refine(explain.compiler_messages(out, ROOT), unit["sv"], content)}


def run(unit, content):
    target = ROOT / unit["sv"]
    if content is not None and content != target.read_text():
        target.write_text(content)

    stem = Path(unit["sv"]).stem
    if unit["kind"] == "lesson":
        workdir = target.parent
        cmd = ["make", "--no-print-directory", "sim", f"TASK={stem}"]
    else:
        workdir = ROOT / "test"
        cmd = ["make", "--no-print-directory", f"DUT={stem}"]
        if unit.get("params"):
            cmd.append(f"PARAMS={unit['params']}")
    # WAVES=1 asks cocotb to record every signal; FST=-vcd makes Icarus write
    # the plain-text VCD format, which this server can read without extra tools.
    cmd += ["WAVES=1", "FST=-vcd"]
    results = workdir / "results.xml"
    wave = workdir / "sim_build" / stem / f"{stem}.fst"
    for f in (results, wave):
        if f.exists():
            f.unlink()

    with RUN_LOCK:
        try:
            p = subprocess.run(cmd, cwd=workdir, capture_output=True, text=True,
                               timeout=RUN_TIMEOUT, env=tool_env())
            log, timed_out = p.stdout + p.stderr, False
        except subprocess.TimeoutExpired as e:
            log = (e.stdout or b"").decode(errors="replace") if isinstance(e.stdout, bytes) else (e.stdout or "")
            timed_out = True
        except FileNotFoundError:
            return {"toolchain": ["make not found. On a Mac run: xcode-select --install"],
                    "tests": [], "errors": [], "log": ""}

    log = clean_log(log)
    tests = parse_results(results) if results.exists() else []
    errors = explain.refine(explain.compiler_messages(log, ROOT), unit["sv"], target.read_text())
    resp = {
        "command": (f"cd {workdir.relative_to(ROOT)} && make {stem}" if unit["kind"] == "lesson"
                    else f"make test-{stem}"),
        "tests": tests,
        "errors": errors,
        "compiled": not any(e["severity"] == "error" for e in errors) and "sim.vvp] Error" not in log,
        "timed_out": timed_out,
        "log": log,
        "waves": read_vcd(wave) if wave.exists() else None,
    }
    if timed_out:
        resp["note"] = explain.TIMEOUT
    elif not tests and resp["compiled"]:
        resp["note"] = explain.no_results(log)
        resp["toolchain"] = check_toolchain()
    return resp


def clean_log(log):
    """Drop cocotb start-up chatter so the log shows what matters."""
    keep = []
    for line in log.splitlines():
        if re.search(r"\bgpi\b|pygpi|cocotb\.initialize|^rm -f|^mkdir -p|COCOTB_TEST_MODULES=|/vvp -m", line):
            continue
        keep.append(line)
    return "\n".join(keep).strip()


def parse_results(path):
    tests = []
    root = ET.parse(path).getroot()
    for tc in root.iter("testcase"):
        props = {p.get("name"): p.get("value") for p in tc.iter("property")}
        fail = tc.find("failure")
        if fail is None:
            fail = tc.find("error")
        skipped = tc.find("skipped") is not None
        t = {
            "name": tc.get("name"),
            "status": "skip" if skipped else ("fail" if fail is not None else "pass"),
            "line": int(props["line"]) if props.get("line", "").isdigit() else None,
            "time_ns": float(props.get("sim_time_stop") or 0),
            "start_ns": float(props.get("sim_time_start") or 0),
        }
        if fail is not None:
            t.update(explain.test_failure(fail.get("message") or "", fail.text or "",
                                          fail.get("type") or ""))
        tests.append(t)
    return tests


# ---------------------------------------------------------------- waves

def read_vcd(path, max_changes=4000):
    """Signals of the top module and their value changes, times in ns."""
    scale_ps = {"s": 1e12, "ms": 1e9, "us": 1e6, "ns": 1e3, "ps": 1, "fs": 1e-3}
    ts_ps = 1.0
    signals, by_code, depth, t = [], {}, 0, 0
    text = path.read_text(errors="replace")
    head, _, body = text.partition("$enddefinitions")
    m = re.search(r"\$timescale\s+(\d+)\s*(\w+)", head)
    if m:
        ts_ps = int(m.group(1)) * scale_ps.get(m.group(2), 1)
    for tok in re.finditer(r"\$(scope|upscope|var)\b(.*?)\$end", head, re.S):
        kind, rest = tok.group(1), tok.group(2).split()
        if kind == "scope":
            depth += 1
        elif kind == "upscope":
            depth -= 1
        elif depth == 1 and rest[0] != "parameter":
            sig = {"name": rest[3], "width": int(rest[1]), "changes": []}
            signals.append(sig)
            by_code.setdefault(rest[2], []).append(sig)
    for line in body.splitlines():
        line = line.strip()
        if not line or line.startswith("$"):
            continue
        c = line[0]
        if c == "#":
            t = int(line[1:]) * ts_ps / 1000.0
            continue
        if c in "bBrR":
            val, _, code = line[1:].partition(" ")
        else:
            val, code = c, line[1:]
        for sig in by_code.get(code.strip(), ()):
            ch = sig["changes"]
            if len(ch) < max_changes and (not ch or ch[-1][1] != val):
                if ch and ch[-1][0] == t:
                    ch[-1][1] = val
                else:
                    ch.append([t, val.lower()])
    return {"end": t, "signals": signals}


# ---------------------------------------------------------------- http

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, obj, status=200, ctype="application/json"):
        body = obj if isinstance(obj, bytes) else json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path, _, query = self.path.partition("?")
        q = dict(p.split("=", 1) for p in query.split("&") if "=" in p)
        from urllib.parse import unquote
        try:
            if path in ("/", "/index.html"):
                return self.send((HERE / "index.html").read_bytes(), ctype="text/html; charset=utf-8")
            if path in ("/app.js", "/style.css"):
                ctype = "text/javascript" if path.endswith(".js") else "text/css"
                return self.send((HERE / path[1:]).read_bytes(), ctype=ctype + "; charset=utf-8")
            if path == "/api/units":
                return self.send({"units": discover_units(), "toolchain": check_toolchain()})
            if path == "/api/file":
                p = safe_path(unquote(q["path"]))
                return self.send({"path": q["path"], "content": p.read_text()})
            if path == "/api/img":
                p = safe_path(unquote(q["path"]))
                types = {".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg"}
                if p.suffix not in types:
                    raise ValueError("not an image")
                return self.send(p.read_bytes(), ctype=types[p.suffix])
            if path == "/api/original":
                rel = str(safe_path(unquote(q["path"])).relative_to(ROOT))
                p = subprocess.run(["git", "show", f"HEAD:{rel}"], cwd=ROOT,
                                   capture_output=True, text=True)
                if p.returncode:
                    return self.send({"error": "no committed version of this file"}, 404)
                return self.send({"content": p.stdout})
            self.send({"error": "not found"}, 404)
        except Exception as e:
            self.send({"error": str(e)}, 400)

    def do_POST(self):
        if self.headers.get("Origin") not in (None, f"http://{self.headers.get('Host')}"):
            return self.send({"error": "forbidden"}, 403)
        try:
            data = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            if self.path == "/api/save":
                safe_path(data["path"]).write_text(data["content"])
                return self.send({"ok": True})
            if self.path == "/api/check":
                return self.send(check(find_unit(data["unit"]), data["content"]))
            if self.path == "/api/run":
                return self.send(run(find_unit(data["unit"]), data.get("content")))
            self.send({"error": "not found"}, 404)
        except Exception as e:
            self.send({"error": f"{type(e).__name__}: {e}"}, 400)


def main():
    port = int(os.environ.get("PORT", 8765))
    for p in range(port, port + 20):
        try:
            server = ThreadingHTTPServer(("127.0.0.1", p), Handler)
            break
        except OSError:
            continue
    else:
        sys.exit("No free port found near %d" % port)
    url = f"http://127.0.0.1:{server.server_port}"
    print(f"\n  SV Playground running at {url}\n  Press Ctrl+C here to stop it.\n")
    for problem in check_toolchain():
        print("  !", problem)
    if os.environ.get("NO_BROWSER") != "1":
        threading.Timer(0.5, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n  Stopped.")


if __name__ == "__main__":
    main()
