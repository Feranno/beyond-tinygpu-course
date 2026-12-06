"""End-state pictures for One step: python3 gen.py writes <module>.svg and alu-matadd.svg here.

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
   [("rd, rs, rt addr", "Regs"), ("immediate", "Regs, PC"), ("alu_op, alu_cmp", "ALUs"),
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


# Steps 13-16 change *when* things happen, not which boxes exist, so their end state is a
# before/after timeline. Widths show the shape of the change; they are not measurements.
def timeline(mid, title, sub, before, after, foot, where):
    s = S(1200, 600, f"The end state: {title}", sub)
    X0 = 210                  # left edge of the time axis
    U = 880 / max(sum(n for n, _, _ in segs) for _, segs in before + after)   # pixels per clock

    def row(y, label, segs):
        s.t(X0 - 14, y + 24, label, 13, "end")
        x = X0
        segs = [(n, k, lab if n * U >= 7.5 * len(lab) + 8 else "") for n, k, lab in segs]
        for n, k, lab in segs:
            w = n * U
            if k == "gap": s.line([(x, y + 19), (x + w, y + 19)], FAINT, True)
            else: s.r(x, y + 4, w, 30, k, lab, 12)
            x += w
        return round(x, 1)

    for (head, rows, y0) in [("Before (tiny-gpu)", before, 110), ("After (your step)", after, 110 + 30 + 46 * len(before) + 30)]:
        s.t(32, y0 + 4, head, 15, bold=True)
        ends = [row(y0 + 14 + i * 46, l, segs) for i, (l, segs) in enumerate(rows)]
        end = max(ends)
        s.line([(end, y0 + 10), (end, y0 + 14 + 46 * len(rows))], "#b85450")
        s.t(end + 6, y0 + 24, "done", 12, fill="#b85450")
    yb = 110 + 30 + 46 * len(before) + 30 + 30 + 46 * len(after) + 20
    s.line([(X0, yb), (1160, yb)], "#999"); s.a(1150, yb, 1162, yb, "#999")
    s.t(1160, yb + 18, "time (clocks)", 12, "end", fill=MUTE)
    s.t(32, yb + 50, where, 14, fill=MUTE)
    s.t(32, yb + 78, foot, 15)
    legend(s, yb + 120)
    s.line([(980, yb + 115), (1010, yb + 115)], FAINT, True); s.t(1020, yb + 120, "waiting", 13)
    s.h = yb + 140
    s.save(f"{mid}.svg")


def beyond():
    I = lambda lab="": (6, "cmp", lab)           # one instruction through the six stages
    W = lambda n=40: (n, "gap", "")               # waiting on memory
    L = lambda: (4, "mem", "LDR")
    timeline("warps", "Warp scheduling", "While one group of threads waits on memory, another runs",
        [("warp 0", [I(), L(), W(), I("ADD"), I()]), ("warp 1", [(66, "gap", ""), L(), W(), I("ADD"), I()])],
        [("warp 0", [I(), L(), W(), I("ADD"), I()]), ("warp 1", [(10, "gap", ""), I(), L(), W(), I("ADD"), I()])],
        "Measure it: matadd's clock count before and after. The wait is still there; the core just stops sitting in it.",
        "Where: the scheduler keeps one PC per warp and picks a ready warp each time; each warp has its own registers.")
    timeline("pipeline", "Pipelining", "Start the next instruction before this one finishes",
        [("instr 1", [(6, "cmp", "F D R W E U")]), ("instr 2", [(6, "gap", ""), (6, "cmp", "F D R W E U")]),
         ("instr 3", [(12, "gap", ""), (6, "cmp", "F D R W E U")])],
        [("instr 1", [(6, "cmp", "F D R W E U")]), ("instr 2", [(1, "gap", ""), (6, "cmp", "F D R W E U")]),
         ("instr 3", [(2, "gap", ""), (6, "cmp", "F D R W E U")])],
        "Measure it: clocks per instruction, from 6 toward 1. Then fix what breaks: an instruction that needs the one before it.",
        "Where: the scheduler; each stage gets a register between it and the next, so six instructions are in flight.")
    timeline("cache", "Cache", "The second load of the same number comes from next door, not from memory",
        [("1st load of A[i]", [L(), W(), I()]), ("2nd load of A[i]", [(50, "gap", ""), L(), W(), I()])],
        [("1st load of A[i]", [L(), W(), I()]), ("2nd load of A[i]", [(50, "gap", ""), (1, "sto", ""), I()])],
        "Measure it: matmul's clock count, since matmul reads every number more than once. Check the output is unchanged.",
        "Where: a cache between each core's LSUs and the data memory controller: a hit answers in 1 clock.")
    timeline("divergence", "Branch divergence", "Threads that disagree at an if/else both get the right answer",
        [("threads 0-1 (if)", [I("CMP"), I("BR"), I("if"), I()]), ("threads 2-3 (else)", [I("CMP"), I("BR"), (6, "off", "if (wrong)"), I()])],
        [("threads 0-1 (if)", [I("CMP"), I("BR"), I("if"), (6, "gap", ""), I()]),
         ("threads 2-3 (else)", [I("CMP"), I("BR"), (6, "gap", ""), I("else"), I()])],
        "Measure it: a kernel with if/else gives the right answer at all. It costs both sides' clocks, run one after the other.",
        "Where: the scheduler keeps an active mask; masked-off threads skip register writes and stores until the paths rejoin.")


if __name__ == "__main__":
    for m in M: zoom(m)
    matadd()
    beyond()
    print("wrote", len(M) + 5, "pictures")
