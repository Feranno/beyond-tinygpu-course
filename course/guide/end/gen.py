"""End-state pictures for One step: python3 gen.py writes <module>.svg, alu-matadd.svg and the four
beyond-tinygpu clock strips here (from traces.json, recorded from the RTL by trace_rtl.py; see its docstring).

<module>.svg zooms in three times: the GPU, one core, then the finished module with its ports.
Same style and colours as docs/img/architecture.svg. Earlier drafts are in drafts/.
"""
from pathlib import Path
HERE = Path(__file__).parent
C = {"ctl": ("#ffe6cc", "#d79b00"), "cmp": ("#fff2cc", "#d6b656"), "sto": ("#d5e8d4", "#82b366"),
     "mem": ("#dae8fc", "#6c8ebf"), "off": ("#f8cecc", "#b85450"), "box": ("#fff", "#999"), "dim": ("#f4f4f4", "#ccc")}
INK, MUTE, FAINT = "#1a1a1a", "#666", "#aaa"


class S:
    def __init__(s, w, h, title, sub):
        s.w, s.h, s.o = w, h, []
        s.t(32, 56, title, 24, bold=True); s.t(32, 81, sub, 16, fill=MUTE)

    def r(s, x, y, w, h, k="box", label=None, size=15, bold=False, sw=1.5, lc=INK, fill=None):
        f, st = C[k]
        s.o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill or f}" stroke="{st}" stroke-width="{sw}"/>')
        if label is not None:
            lines = label.split("\n")
            for i, l in enumerate(lines):
                s.t(x + w / 2, y + h / 2 + 5 + (i - (len(lines) - 1) / 2) * (size + 3), l, size, "middle", bold, lc)

    def t(s, x, y, text, size=14, anchor="start", bold=False, fill=INK):
        text = str(text).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        b = ' font-weight="700"' if bold else ""
        s.o.append(f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{anchor}" fill="{fill}"{b}>{text}</text>')

    def a(s, x1, y1, x2, y2, c="#555"):
        s.o.append(f'<path d="M{x1} {y1}L{x2} {y2}" stroke="{c}" stroke-width="1.5" fill="none" marker-end="url(#h)"/>')

    def line(s, pts, c="#555", dash=False):
        d = ' stroke-dasharray="5 4"' if dash else ""
        s.o.append(f'<path d="M{" L".join(f"{x} {y}" for x, y in pts)}" stroke="{c}" stroke-width="1.5" fill="none"{d}/>')

    def panel(s, x, y, w, h, title, k="box"):
        f, st = C[k]
        s.o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="none" stroke="{st}" stroke-width="1.5"/>')
        s.r(x, y, w, 32, k, title, 16, True, fill="#fff" if k in ("box", "dim") else f, lc=FAINT if k == "dim" else INK)

    def save(s, name):
        head = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {s.w} {s.h}" width="{s.w}" height="{s.h}" '
                'font-family="ui-monospace,\'SF Mono\',Menlo,Consolas,monospace"><defs><marker id="h" viewBox="0 0 10 10" '
                'refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#555"/></marker></defs>'
                f'<rect width="{s.w}" height="{s.h}" fill="#fff"/>')
        (HERE / name).write_text(head + "".join(s.o) + "</svg>")


LEGEND = [("ctl", "Control"), ("cmp", "Compute"), ("sto", "Storage"), ("mem", "Memory access"), ("off", "Off-chip memory")]


def legend(s, y):
    x = 32
    for k, n in LEGEND:
        s.r(x, y - 12, 16, 16, k); s.t(x + 26, y + 1, n, 13); x += 40 + len(n) * 8.5


# Each module: title, colour, where it sits (GPU-level box or core-level box), ports in and out
# as (port, from/to), what it does, and the line under the picture.
M = {
 "alu": ("ALU", "cmp", "core", "ALU",
   [("op [1:0]", "decoder"), ("rs [7:0]", "Regs"), ("rt [7:0]", "Regs")],
   [("result [7:0]", "Regs"), ("nzp [2:0]", "PC")],
   ["result = rs op rt, on 8 wires", "op: ADD SUB MUL DIV", "DIV by 0 gives 255", "nzp = {rs<rt, rs==rt, rs>rt}"],
   "When alu_3 passes, this box is done, and the GPU makes eight copies of it: one per thread."),
 "registers": ("Registers", "sto", "core", "Regs",
   [("clk, reset", "clock"), ("write_en, rd", "decoder"), ("write_data", "ALU / LSU"), ("rs, rt", "decoder"),
    ("block_idx", "dispatcher"), ("block_dim", "core"), ("thread_idx", "core")],
   [("rs_data [7:0]", "ALU, LSU"), ("rt_data [7:0]", "ALU, LSU")],
   ["16 registers x 8 bits", "R0-R12: written on a clock edge", "R13-R15 read-only:", "  %blockIdx %blockDim %threadIdx"],
   "When registers_3 passes, each of the eight threads has its own copy, and knows which thread it is."),
 "decoder": ("Decoder", "ctl", "core", "Decoder",
   [("clk, reset", "clock"), ("decode", "scheduler"), ("instruction [15:0]", "fetcher")],
   [("rd, rs, rt addr", "Regs"), ("immediate", "Regs, PC"), ("alu_op", "ALUs"),
    ("mem read/write en", "LSUs"), ("branch, nzp", "PCs"), ("ret", "scheduler")],
   ["splits 16 bits into fields", "turns the opcode into", "  control wires", "one per core, shared by its threads"],
   "One decoder per core: all four threads obey the same decoded instruction."),
 "pc": ("PC and NZP", "ctl", "core", "PC",
   [("execute, update", "scheduler"), ("branch, nzp, target", "decoder"), ("nzp_write_enable", "decoder"),
    ("alu_out", "ALU"), ("current_pc", "scheduler")],
   [("next_pc", "scheduler")],
   ["keeps this thread's NZP flags", "  (CMP sets them)", "BRnzp: jump to target if a", "  tested flag is 1, else pc + 1"],
   "One PC per thread; the scheduler follows thread 0's next_pc."),
 "lsu": ("LSU", "mem", "core", "LSU",
   [("request, update", "scheduler"), ("mem read/write en", "decoder"), ("rs_data, rt_data", "Regs"),
    ("read/write ready, data", "mem ctrl")],
   [("read/write valid, addr", "mem ctrl"), ("write data", "mem ctrl"), ("lsu_state", "scheduler"), ("lsu_out", "Regs")],
   ["LDR and STR for one thread", "IDLE > REQUESTING >", "  WAITING > DONE", "holds valid until memory is ready"],
   "One LSU per thread: four per core, queuing at the data memory controller."),
 "fetcher": ("Fetcher", "mem", "core", "Fetcher",
   [("fetch, decode", "scheduler"), ("current_pc", "scheduler"), ("read ready, data", "prog mem ctrl")],
   [("read valid, address", "prog mem ctrl"), ("fetcher_state", "scheduler"), ("instruction", "decoder")],
   ["reads the instruction at", "  current_pc", "IDLE > FETCHING > FETCHED", "one per core"],
   "One fetcher per core: it brings in the instruction all four threads will run."),
 "mem_controller": ("Memory controller", "mem", "gpu", "memctl",
   [("consumer read/write", "LSUs or fetchers"), ("valid, address, data", ""), ("mem ready, data", "memory")],
   [("consumer ready, data", "LSUs or fetchers"), ("mem valid, address", "memory"), ("mem write data", "memory")],
   ["many consumers, few channels", "each channel serves one", "  request at a time", "program copy is read-only"],
   "Two copies in the GPU: one for program memory, one for data memory."),
 "dcr": ("Device control register", "sto", "gpu", "DCR",
   [("clk, reset", "clock"), ("write_enable", "host"), ("write_data", "host")],
   [("thread_count", "dispatcher")],
   ["one register:", "  how many threads to launch", "the host writes it", "  before it says start"],
   "The smallest module: the host's one setting for a launch."),
 "scheduler": ("Scheduler", "ctl", "core", "Scheduler",
   [("start", "dispatcher"), ("fetcher_state", "fetcher"), ("lsu_busy [3:0]", "LSUs"), ("decoded_ret", "decoder"),
    ("next_pc", "thread 0's PC")],
   [("core_state", "every unit"), ("current_pc", "fetcher, PCs"), ("done", "dispatcher")],
   ["FETCH DECODE REQUEST", "  WAIT EXECUTE UPDATE", "waits for every LSU", "RET ends the block"],
   "One per core: the clock-by-clock conductor of everything inside it."),
 "dispatcher": ("Dispatcher", "ctl", "gpu", "Dispatcher",
   [("start", "host"), ("thread_count", "DCR"), ("core_done", "cores")],
   [("core_start, core_reset", "cores"), ("core_block_id", "cores"), ("core_thread_count", "cores"), ("done", "host")],
   ["splits threads into blocks of 4", "gives each idle core", "  the next block", "done when every block is"],
   "One per GPU: it hands matadd's 8 threads to 2 cores as two blocks of 4."),
 "core": ("Core", "cmp", "gpu", "Core",
   [("start, block_id", "dispatcher"), ("thread_count", "dispatcher"), ("prog mem ready, data", "prog mem ctrl"),
    ("data mem ready, data", "data mem ctrl")],
   [("done", "dispatcher"), ("prog mem valid, addr", "prog mem ctrl"), ("data mem valid, addr", "data mem ctrl"),
    ("data mem write data", "data mem ctrl")],
   ["1 scheduler, fetcher, decoder", "4 x (PC, Regs, ALU, LSU)", "runs one block of 4 threads", ""],
   "Wires steps 1-6 and 9 together. The GPU uses two of them."),
 "gpu": ("GPU", "box", "gpu", "GPU",
   [("start", "host"), ("dcr write", "host"), ("prog mem ready, data", "memory"), ("data mem ready, data", "memory")],
   [("done", "host"), ("prog mem read", "memory"), ("data mem read/write", "memory")],
   ["DCR + dispatcher + 2 cores", "  + 2 memory controllers", "runs matadd:", "  C = 0 2 4 6 8 10 12 14"],
   "The tiny-gpu baseline. When matadd writes C = 0 2 4 ... 14, you have built a GPU."),
}
CORE_ROWS = [("PC", "ctl"), ("Regs", "sto"), ("ALU", "cmp"), ("LSU", "mem")]
CORE_BARS = [("Scheduler", "ctl"), ("Fetcher", "mem"), ("Decoder", "ctl")]


def zoom(mid):
    title, kind, level, key, ins, outs, does, foot = M[mid]
    n = max(len(ins), len(outs))
    bh = max(380, 130 + n * 40 + len(does) * 24)
    s = S(1290, 110 + bh + 140, f"The end state: {title}", "Zoom in: the GPU, one core, then the module you write")
    lit_gpu = {"core": {"Core 0"}, "gpu": {key}}[level]
    whole = mid == "gpu"
    in_core = level == "core"
    # zoom lines first, so the boxes sit on top of them
    gbox = {"DCR": (48, 158, 118, 40), "Dispatcher": (176, 158, 140, 40), "Core 0": (48, 212, 130, 180),
            "Core 1": (188, 212, 128, 180), "memctl": (48, 404, 268, 70), "Core": (48, 212, 130, 180)}
    if in_core or mid == "core":
        x, y, w, h = gbox["Core 0"]
        s.line([(x + w, y), (380, 110)], FAINT, True); s.line([(x + w, y + h), (380, 490)], FAINT, True)
    def core_box(name):
        if name in ("Scheduler", "Fetcher", "Decoder"):
            i = [b for b, _ in CORE_BARS].index(name); return (396, 152 + i * 40, 368, 30)
        j = [r for r, _ in CORE_ROWS].index(name); return (396, 282 + j * 48, 368, 38)
    if in_core:
        x, y, w, h = core_box(key)
        s.line([(x + w, y), (870, 110)], FAINT, True); s.line([(x + w, y + h), (870, 110 + bh)], FAINT, True)
    elif mid == "core":
        s.line([(780, 110), (870, 110)], FAINT, True); s.line([(780, 490), (870, 110 + bh)], FAINT, True)
    elif not whole:
        x, y, w, h = gbox[key]
        s.line([(x + w, y), (870, 110)], FAINT, True); s.line([(x + w, y + h), (870, 110 + bh)], FAINT, True)
    # the GPU
    s.panel(32, 110, 300, 380, "GPU", "box")
    lit = lambda name: whole or name in lit_gpu or (key == "memctl" and name.startswith("mem")) or (mid == "core" and name == "Core 0")
    for name, k, lab, x, y, w, h in [("DCR", "sto", "DCR", 48, 158, 118, 40), ("Dispatcher", "ctl", "Dispatcher", 176, 158, 140, 40),
                                     ("Core 0", "cmp", "Core 0", 48, 212, 130, 180), ("Core 1", "cmp", "Core 1", 188, 212, 128, 180),
                                     ("memP", "mem", "Program mem\ncontroller", 48, 404, 130, 70),
                                     ("memD", "mem", "Data mem\ncontroller", 188, 404, 128, 70)]:
        on = lit(name) or (whole and True)
        s.r(x, y, w, h, k if on else "dim", lab, 13 if "\n" in lab else 15, bold=on and not whole, sw=2.5 if on and not whole else 1.5,
            lc=INK if on else FAINT)
    # one core
    core_on = in_core or mid in ("core", "gpu")
    s.panel(380, 110, 400, 380, "Core 0, inside", "cmp" if core_on else "dim")
    for name, k in CORE_BARS:
        on = name == key or mid in ("core", "gpu")
        x, y, w, h = core_box(name)
        s.r(x, y, w, h, k if on else "dim", name, 14, bold=name == key, sw=2.5 if name == key else 1.5, lc=INK if on else FAINT)
    for i in range(4):
        x = 396 + i * 94
        s.t(x + 40, 274, f"thread {i}", 12, "middle", fill=MUTE if core_on else FAINT)
        for j, (name, k) in enumerate(CORE_ROWS):
            on = name == key or mid in ("core", "gpu")
            s.r(x, 282 + j * 48, 80, 38, k if on else "dim", name, 14, bold=name == key, sw=2.5 if name == key else 1.5,
                lc=INK if on else FAINT)
    # the module
    bx, bw = 870, 390
    s.panel(bx, 110, bw, bh, f"module {mid}", kind)
    s.t(bx + 16, 166, "in", 12, bold=True, fill=MUTE); s.t(bx + bw - 16, 166, "out", 12, "end", True, MUTE)
    for i, (p, frm) in enumerate(ins):
        y = 192 + i * 40
        s.a(bx - 12, y - 4, bx + 6, y - 4); s.t(bx + 16, y, p, 13); s.t(bx + 16, y + 15, f"from {frm}" if frm else "", 11, fill=MUTE)
    for i, (p, to) in enumerate(outs):
        y = 192 + i * 40
        s.a(bx + bw - 6, y - 4, bx + bw + 12, y - 4); s.t(bx + bw - 16, y, p, 13, "end"); s.t(bx + bw - 16, y + 15, f"to {to}", 11, "end", fill=MUTE)
    dy = 192 + n * 40 + 4
    s.line([(bx + 16, dy - 18), (bx + bw - 16, dy - 18)], "#e2e2e2")
    for i, l in enumerate(does):
        s.t(bx + 16, dy + i * 24, l, 13)
    s.t(32, 110 + bh + 50, foot, 15)
    legend(s, 110 + bh + 100)
    s.save(f"{mid}.svg")


def matadd():
    s = S(1100, 700, "The end state: your ALU running matadd", "One instruction, ADD R6, R4, R5, reaching four threads at the same clock")
    s.r(330, 110, 440, 40, "ctl", "Decoder:  ADD R6, R4, R5  >  op = ADD (00)", 14)
    for i in range(4):
        x = 120 + i * 230
        s.line([(550, 150), (550, 165), (x - 14, 165), (x - 14, 305)]); s.a(x - 14, 305, x, 305)
        s.t(x - 20, 296, "op", 11, "end", fill=MUTE)
        s.t(x + 90, 190, f"thread {i}", 12, "middle", fill=MUTE)
        s.r(x, 200, 180, 50, "sto", f"Regs  R4={i}  R5={i}", 13)
        s.a(x + 50, 250, x + 50, 270); s.a(x + 130, 250, x + 130, 270)
        s.t(x + 56, 264, "rs", 11, fill=MUTE); s.t(x + 136, 264, "rt", 11, fill=MUTE)
        s.r(x, 270, 180, 70, "cmp", f"your ALU\n{i} + {i} = {2 * i}", 15, True, sw=2.5)
        s.a(x + 90, 340, x + 90, 370); s.r(x, 370, 180, 40, "sto", f"R6 = {2 * i}", 13)
        s.a(x + 90, 410, x + 90, 440); s.r(x, 440, 180, 40, "mem", f"LSU: C[{i}] = {2 * i}", 13)
        s.a(x + 90, 480, x + 90, 520)
    s.r(120, 520, 870, 70, "off")
    s.t(140, 548, "Data memory after the whole run (Core 1 does threads 4-7 the same way):", 14)
    s.t(140, 575, "C = 0  2  4  6  8  10  12  14", 16, bold=True)
    s.t(32, 625, "The yellow boxes are what this step builds. Everything else comes in later steps.", 14, fill=MUTE)
    legend(s, 670)
    s.save("alu-matadd.svg")


# Steps 13-16 change *when* things happen, not which boxes exist. Their pictures are clock strips
# recorded by trace_rtl.py from the RTL, on the benches the step tests use: nothing here is drawn by hand.
import json
ST = {"F": ("mem", "fetch"), "M": ("off", "memory"), "E": ("cmp", "math"), "e": ("box", "execute"),
      "D": ("dim", "decode"), "R": ("dim", "request"), "W": ("dim", "wait"), "U": ("dim", "update")}
X0, X1 = 250, 1160


def strip(s, y, rows, n, start, rh=26, gap=6):
    cw = (X1 - X0) / n
    for i, r in enumerate(rows):
        yy = y + i * (rh + gap)
        s.t(X0 - 12, yy + rh / 2 + 5, r["name"], 12.5, "end", fill=INK)
        for c, k, w in r["segs"]:
            x, wd = X0 + c * cw, k * cw
            if w == "masked":
                s.line([(x, yy + rh / 2), (x + wd, yy + rh / 2)], FAINT, True); continue
            kind, word = ST.get(w, ("cmp", w))
            if len(w) > 1: kind = "cmp"
            s.r(round(x, 1), yy, round(wd, 1), rh, kind, sw=2 if w == "E" else 1)
            lab = w if len(w) > 1 else (f"{word} {k}" if wd > 7.2 * len(f"{word} {k}") + 8 else w if k == 1 or wd < 7.2 * len(word) + 8 else word)
            if len(w) > 1 and wd < 6.6 * len(lab) + 6: lab = w.split()[0] if wd > 6.6 * len(w.split()[0]) + 6 else ""
            if len(w) == 1 and k > 1 and wd < 7.2 * len(word) + 8:   # one letter per clock
                for j in range(k): s.t(round(x + (j + .5) * cw, 1), yy + rh / 2 + 4, w, 11, "middle", fill=MUTE)
            elif lab: s.t(round(x + wd / 2, 1), yy + rh / 2 + 4, lab, 11, "middle", fill=INK if w in "EF" or len(w) > 1 else MUTE)
    yb = y + len(rows) * (rh + gap)
    s.line([(X0, yb), (X1, yb)], "#999")
    step = 10 if n <= 60 else 20
    for t in range(0, n + 1, step):
        x = round(X0 + t * cw, 1); s.line([(x, yb), (x, yb + 5)], "#999")
        s.t(x, yb + 18, f"clock {start + t:,}" if t == 0 else f"{start + t:,}", 11, "middle" if t else "start", fill=MUTE)
    return yb + 30


def side(s, y, head, d, n, total=True):
    s.t(32, y, head, 15, bold=True)
    if total: s.t(X1, y, f"{d['clocks']:,} clocks for the whole ball  ·  ALUs busy {d['busy']}%", 14, "end", True)
    return strip(s, y + 14, d["rows"], n, d["from"])


def stage_key(s, y, extra=()):
    x = 32
    for k, n in [("mem", "F fetch"), ("dim", "D R W U decode, request, wait, update"), ("cmp", "E the ALUs compute"), ("box", "e execute, ALUs idle")] + list(extra):
        s.r(x, y - 12, 16, 16, k, sw=2 if k == "cmp" else 1); s.t(x + 24, y + 1, n, 12.5); x += 36 + len(n) * 7.6
    return x


def page(mid, title, sub, parts, lines, h, key=True):
    s = S(1200, h, f"The end state: {title}", sub)
    y = 120
    for part in parts: y = part(s, y) + 18
    if key: stage_key(s, y)
    else:
        s.line([(32, y - 4), (60, y - 4)], FAINT, True); s.t(70, y + 1, "masked: the lane sits out while the others run", 12.5)
        s.r(470, y - 12, 16, 16, "cmp"); s.t(494, y + 1, "the instruction the lane runs", 12.5)
    y += 34
    for l in lines: s.t(32, y, l, 14); y += 24
    s.t(32, y + 6, "Recorded from the RTL by trace_rtl.py: the worked answers, one core of 4 lanes, the ball (255 threads, 25 instructions), memory that answers in 10 clocks.", 11.5, fill=MUTE)
    s.h = y + 22
    s.save(f"{mid}.svg")


def beyond():
    D = json.load(open(HERE / "traces.json"))
    fetch = lambda d: max(k for r in d["rows"] for _, k, w in r["segs"] if w == "F")
    c = D["cache"]
    page("cache", "Instruction cache", "Fetch each instruction from program memory once, then from a cache next to the core",
         [lambda s, y: side(s, y, "Before: every fetch is a trip to program memory", c["before"], 48),
          lambda s, y: side(s, y, "After: a 32-line instruction cache in front of the core", c["after"], 48)],
         [f"Before, MUL R3 waits {fetch(c['before'])} clocks for its fetch: 10 in program memory, the rest passing through the memory controller.",
          f"After, the first block fills the cache with all 25 instructions; every later block finds them there, so a fetch takes {fetch(c['after'])} clocks.",
          f"Measure: {c['before']['clocks']:,} -> {c['after']['clocks']:,} clocks, the biggest single gain. The cost: 32 lines of 16 bits, their tags and valid bits."], 0)
    p = D["pipeline"]
    starts = lambda d: [next(c0 for c0, _, w in r["segs"] if w == "D") for r in d["rows"] if any(w == "D" for _, _, w in r["segs"])]
    gap_ = lambda d: (lambda st: round((st[-1] - st[0]) / (len(st) - 1)))(starts(d))
    page("pipeline", "Pipelining", "Fetch the next instruction while this one is still running",
         [lambda s, y: side(s, y, "Before: fetch, then decode, request, wait, execute, update", p["before"], 48),
          lambda s, y: side(s, y, "After: the fetcher works one instruction ahead", p["after"], 48)],
         [f"Before, an instruction starts every {gap_(p['before'])} clocks: its fetch begins only after the one above has updated.",
          f"After, each fetch overlaps the instruction above it, so one starts every {gap_(p['after'])} clocks.",
          f"Measure: {p['before']['clocks']:,} -> {p['after']['clocks']:,} clocks. When the word fetched ahead is the right one, UPDATE goes straight to DECODE."], 0)
    w = D["warps"]
    math = lambda d: sum(k for r in d["rows"] if r["name"].startswith("ALU") for _, k, _ in r["segs"])
    page("warps", "Warp scheduling", "Two groups of threads take turns on the same four ALUs, so they sit idle less",
         [lambda s, y: side(s, y, "Before: one warp per core", w["before"], 60),
          lambda s, y: side(s, y, "After: 2 warps share the core's 4 ALUs and its instruction cache", w["after"], 60)],
         [f"Before, the ALUs compute in {math(w['before'])} of these 60 clocks; the rest of the time the one warp is fetching, decoding or waiting.",
          f"After, while one warp decodes or waits, the other executes: the ALUs compute in {math(w['after'])} of 60 clocks.",
          f"Measure: {w['before']['clocks']:,} -> {w['after']['clocks']:,} clocks with the same 4 ALUs. The cost: a second warp's registers, PCs, decoder and fetch-ahead."], 0)
    v = D["divergence"]; blk = v["block"]; wl = v["wrongLanes"]
    masked = max(k for r in v["after"]["rows"] for _, k, x in r["segs"] if x == "masked")
    waits = [i for i, r in enumerate(v["after"]["rows"]) if any(x == "masked" for _, _, x in r["segs"])]
    runs = [i for i in range(4) if i not in waits]
    nums = lambda ls: ", ".join(map(str, ls))
    inside = any(x == "CONST R11, 250" for _, _, x in v["after"]["rows"][wl[0]]["segs"])

    def balls(s, y):
        for i, (lab, mem) in enumerate([(f"Before: {v['before']['wrong']} of 256 pixels wrong (red)", v["before"]["mem"]),
                                        (f"After: {v['after']['wrong']} wrong", v["after"]["mem"]), ("Correct (one thread at a time)", v["ref"])]):
            x0 = 32 + i * 300; s.t(x0, y, lab, 13, bold=i < 2)
            for p_ in range(256):
                g = mem[p_]; col = f"#{g:02x}{g:02x}{g:02x}"; bad = mem[p_] != v["ref"][p_]
                s.o.append(f'<rect x="{x0 + (p_ % 16) * 11}" y="{y + 10 + (p_ // 16) * 11}" width="11" height="11" fill="{col}"'
                           + (' stroke="#e5484d" stroke-width="2"' if bad else "") + "/>")
            for j in range(4):
                p_ = blk * 4 + j
                if i == 0 and j == 0: s.o.append(f'<rect x="{x0 + (p_ % 16) * 11 - 2}" y="{y + 8 + (p_ // 16) * 11}" width="48" height="15" fill="none" stroke="#2563eb" stroke-width="2.5"/>')
        s.t(932, y + 60, f"Blue box: block {blk},", 12.5, fill="#2563eb"); s.t(932, y + 78, f"pixels {blk*4}-{blk*4+3},", 12.5, fill="#2563eb"); s.t(932, y + 96, "the lanes traced above", 12.5, fill="#2563eb")
        return y + 10 + 176

    def lane_side(head, d, tot):
        def f(s, y):
            s.t(32, y, head, 15, bold=True)
            s.t(X1, y, f"{d['clocks']:,} clocks for the whole ball", 14, "end", True)
            return strip(s, y + 14, d["rows"], max(v["before"]["n"], v["after"]["n"]), d["from"])   # one scale for both
        return f
    page("divergence", "Branch divergence", "When threads disagree at BRzp, run each side with the others masked off",
         [lane_side(f"Before: tiny-gpu's core, one PC, so every lane follows lane 0", v["before"], True),
          lane_side(f"After: each lane has its own PC; the core runs the lowest one", v["after"], True), balls],
         [(f"Before, pixel{'s' if len(wl) > 1 else ''} {nums([blk*4+j for j in wl])} {'are' if len(wl) > 1 else 'is'} inside the ball, but lane 0 is outside and jumps to DONE, and every lane follows it."
           if inside else f"Before, pixels {nums([blk*4+j for j in wl])} are outside the ball but follow lane 0 into CONST R11, 250."),
          f"After, lane{'s' if len(waits) > 1 else ''} {nums(waits)} wait masked for {masked} clocks while lane{'s' if len(runs) > 1 else ''} {nums(runs)} run{'' if len(runs) > 1 else 's'} the ball's four instructions; all four rejoin at STR.",
          f"Measure: {v['before']['wrong']} -> {v['after']['wrong']} wrong pixels, for {v['after']['clocks'] - v['before']['clocks']} more clocks ({v['before']['clocks']:,} -> {v['after']['clocks']:,})."], 0, key=False)


def tapeout():
    """tapeout.svg: the wrapper. Host with the memory on the left, 24 pins, then the chip."""
    s = S(1100, 610, "Tapeout: your GPU behind Tiny Tapeout's 24 pins",
          "The host keeps the memory and answers one byte at a time; the chip is the GPU plus a bridge")
    # host
    s.panel(32, 120, 250, 400, "Host (demo board)", "off")
    s.r(52, 180, 210, 70, "off", "program memory\n256 x 16 bits", 14)
    s.r(52, 270, 210, 70, "off", "data memory\n256 x 8 bits", 14)
    s.t(52, 375, "answers each request:", 13, fill=MUTE)
    s.t(52, 395, "fetch: low byte, high byte", 13, fill=MUTE)
    s.t(52, 415, "load: one byte", 13, fill=MUTE)
    s.t(52, 435, "store: reads address, data", 13, fill=MUTE)
    s.t(52, 455, "pulses strobe after each", 13, fill=MUTE)
    # pins
    pins_out = [("uo_out[7:0]", "address / store data"), ("uio[0] req", ""), ("uio[1] is_prog", ""),
                ("uio[2] is_write", ""), ("uio[3] done", ""), ("uio[7] second", "")]
    pins_in = [("ui_in[7:0]", "byte / thread count"), ("uio[4] start", ""), ("uio[5] strobe", ""), ("uio[6] dcr_we", "")]
    y = 150
    for n, _ in pins_out:
        s.a(470, y, 290, y); s.t(380, y - 5, n, 12.5, "middle"); y += 26
    y += 12
    for n, _ in pins_in:
        s.a(290, y, 470, y); s.t(380, y - 5, n, 12.5, "middle"); y += 26
    s.t(380, y + 16, "+ clk, ena,", 12.5, "middle", fill=MUTE)
    s.t(380, y + 34, "rst_n (0 = reset)", 12.5, "middle", fill=MUTE)
    # chip
    s.panel(480, 120, 588, 440, "tt_um_beyond_tinygpu (8x2 tiles, sky130)", "box")
    s.r(500, 170, 150, 110, "ctl", "synchronizers\n2 flip-flops\neach + edge\ndetect", 13)
    s.r(500, 300, 150, 120, "ctl", "bridge\nIDLE PROG_LO\nPROG_HI DATA_RD\nWR_ADDR WR_DATA\nACK", 12.5)
    s.r(500, 440, 150, 50, "sto", "lo: low byte", 13)
    s.panel(690, 170, 358, 360, "gpu_inst: gpu_chip", "cmp")
    s.r(710, 220, 150, 50, "ctl", "DCR, dispatcher", 13)
    s.r(880, 220, 150, 50, "mem", "32-line cache", 13)
    for w in range(2):
        s.r(710 + w * 170, 290, 150, 60, "ctl", f"warp {w}: stages,\nfetch-ahead, decoder,\n4 x regs, LSU, PC", 11.5)
    s.r(710, 370, 320, 80, "cmp", "4 ALUs, shared by the two warps", 13)
    s.r(710, 465, 320, 45, "mem", "memory controllers: 1 channel each", 13)
    s.a(650, 345, 690, 345); s.a(690, 380, 650, 380)
    s.t(670, 337, "ready", 11, "middle", fill=MUTE); s.t(670, 398, "valid", 11, "middle", fill=MUTE)
    s.a(575, 280, 575, 300)
    s.t(32, 585, "Every request: the GPU's valid -> bridge shows req and the address -> host answers -> bridge gives the GPU ready for one clock.", 13, fill=MUTE)
    s.save("tapeout.svg")


if __name__ == "__main__":
    for m in M: zoom(m)
    matadd()
    beyond()
    tapeout()
    print("wrote", len(M) + 6, "pictures")
