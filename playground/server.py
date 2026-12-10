#!/usr/bin/env python3
"""One step: a small local web app for building your GPU in course/.

Start it from the repo root with `make playground`. It serves one page on
http://127.0.0.1:8765 and uses the real toolchain (Icarus Verilog + cocotb).
Standard library only, no installs.

The page sends your code here. "Check" compiles it with iverilog (fast, no
tests) so errors show while you type. "Run" saves the file, runs the same make
command you'd type in a terminal, and reads back results.xml (which tests
passed) and the make output (compiler errors). course.py knows the course.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import threading
import webbrowser
import xml.etree.ElementTree as ET
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

import explain
import course

HERE = Path(__file__).resolve().parent
RUN_TIMEOUT = 90  # seconds; a test that never finishes is usually a missing clock
RUN_LOCK = threading.Lock()
TOOLCHAIN = []
STATIC = {"/": ("index.html", "text/html"), "/app.js": ("app.js", "text/javascript"),
          "/style.css": ("style.css", "text/css")}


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
        subprocess.run([sys.executable, "-c", "import cocotb"], check=True, capture_output=True, timeout=30)
    except Exception:
        problems.append("cocotb not found for this Python. Run: source .venv/bin/activate, "
                        "then: pip install cocotb (or start with make playground)")
    return problems


def clean_log(log):
    """Drop cocotb start-up chatter so the log shows what matters."""
    skip = r"\bgpi\b|pygpi|cocotb\.initialize|^rm -f|^mkdir -p|COCOTB_TEST_MODULES=|/vvp -m"
    return "\n".join(ln for ln in log.splitlines() if not re.search(skip, ln)).strip()


def parse_results(path):
    tests = []
    for tc in ET.parse(path).getroot().iter("testcase"):
        fail = tc.find("failure")
        if fail is None:
            fail = tc.find("error")
        t = {"name": tc.get("name"), "module": tc.get("classname"),
             "status": "skip" if tc.find("skipped") is not None else ("fail" if fail is not None else "pass")}
        if fail is not None:
            # cocotb 1.x writes message/type; cocotb 2.x writes error_msg/error_type
            msg = fail.get("message") or fail.get("error_msg") or ""
            typ = fail.get("type") or fail.get("error_type") or ""
            t.update(explain.test_failure(msg, fail.text or "", typ))
        tests.append(t)
    return tests


course.setup(parse_results=parse_results, clean_log=clean_log, tool_env=tool_env,
              lock=RUN_LOCK, explain=explain, timeout=RUN_TIMEOUT)


TRACES = HERE.parent / "course" / "sim_build" / "traces"


def m3_cells(step):
    """m3, fix 4: what the learner's module costs in gates. Yosys, generic cells, as the GPU card counts them."""
    import subprocess, shutil as sh
    f = HERE.parent / "course" / f"{step}.sv"
    if not f.exists() or not sh.which("yosys"):
        return {"cells": None}
    r = subprocess.run(["yosys", "-p", f"read_verilog -sv {f}; synth -flatten -top {step}; stat"],
                       capture_output=True, text=True, timeout=60)
    stat = r.stdout[r.stdout.rfind("Printing statistics"):]
    m = re.findall(r"^ +(\d+) +cells$", stat, re.M)
    if r.returncode or "=== " not in stat:
        return {"cells": None}
    m = m or ["0"]
    kinds = {k: int(n) for n, k in re.findall(r"^ +(\d+) +\$_(\w+)_$", stat, re.M)}
    ff = sum(n for k, n in kinds.items() if "DFF" in k)
    return {"cells": int(m[-1]), "flipflops": ff}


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
        q = {k: unquote(v) for k, v in (p.split("=", 1) for p in query.split("&") if "=" in p)}
        try:
            if path in STATIC:
                name, ctype = STATIC[path]
                return self.send((HERE / name).read_bytes(), ctype=ctype + "; charset=utf-8")
            if path in ("/m2", "/m3") or path.startswith(("/m2/", "/m3/")):   # the part-by-part pages (m3: the pedagogy fixes)
                page = path[1:3]
                f = (HERE / page / (path[4:] or "index.html")).resolve()
                types = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png"}
                if f.is_file() and (HERE / page) in f.parents and f.suffix in types:
                    return self.send(f.read_bytes(), ctype=types[f.suffix] + ("; charset=utf-8" if f.suffix in (".html", ".js", ".css", ".json") else ""))
            if path.startswith("/end/") and path.endswith((".svg", ".html")):
                f = (HERE.parent / "course/guide" / path.lstrip("/")).resolve()
                if f.is_file() and (HERE.parent / "course/guide/end") in f.parents:
                    return self.send(f.read_bytes(), ctype="image/svg+xml" if f.suffix == ".svg" else "text/html; charset=utf-8")
            if path == "/api/course":
                return self.send({**course.state(), "toolchain": TOOLCHAIN})
            if path == "/api/m3/cells":
                return self.send(m3_cells(q["step"]))
            out = course.get(path, q)
            if out is not None:
                return self.send(out)
            self.send({"error": "not found"}, 404)
        except Exception as e:
            self.send({"error": str(e)}, 400)

    def do_POST(self):
        if self.headers.get("Origin") not in (None, f"http://{self.headers.get('Host')}"):
            return self.send({"error": "forbidden"}, 403)
        try:
            data = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            if self.path == "/api/course/run":           # m3: clear old traces, then attach each failed test's
                shutil.rmtree(TRACES, ignore_errors=True)
                out = course.post(self.path, data)
                for t in out.get("tests", []):
                    f = TRACES / f"{t['name']}.json"
                    if t["status"] == "fail" and f.exists():
                        t["trace"] = json.loads(f.read_text())
                return self.send(out)
            out = course.post(self.path, data)
            if out is not None:
                return self.send(out)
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
    global TOOLCHAIN
    TOOLCHAIN = check_toolchain()   # once: it takes about a second
    url = f"http://127.0.0.1:{server.server_port}"
    print(f"\n  One step running at {url}\n  Press Ctrl+C here to stop it.\n")
    for problem in TOOLCHAIN:
        print("  !", problem)
    if os.environ.get("NO_BROWSER") != "1":
        threading.Timer(0.5, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n  Stopped.")


if __name__ == "__main__":
    main()
