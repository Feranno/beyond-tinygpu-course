"""Draw every diagram in docs/ as SVG, in the style of the beyond-tinygpu card.

    python3 docs/img/gen.py        # rewrites docs/img/*.svg

Style: white paper, monospace, square corners, 1.5px strokes, one pastel per
role (see ROLE), small filled arrowheads. A bold black outline marks "this
module" in the where-it-fits pictures.
"""
from pathlib import Path

OUT = Path(__file__).parent
INK, MUTED, FRAME = "#1a1a1a", "#666", "#999"
ROLE = {  # fill, stroke
    "control": ("#ffe6cc", "#d79b00"),
    "compute": ("#fff2cc", "#d6b656"),
    "storage": ("#d5e8d4", "#82b366"),
    "access":  ("#dae8fc", "#6c8ebf"),
    "offchip": ("#f8cecc", "#b85450"),
    "plain":   ("#fff", FRAME),
}
LEGEND = [("control", "Control"), ("compute", "Compute"), ("storage", "Storage"),
          ("access", "Memory access"), ("offchip", "Off-chip memory")]
CW = 0.6  # monospace character width, as a fraction of font size


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


class Fig:
    def __init__(self, w, h, title=None, sub=None):
        self.w, self.h, self.el = w, h, []
        if title:
            self.text(32, 48, title, 24, bold=True, anchor="start")
        if sub:
            self.text(32, 75, sub, 16, color=MUTED, anchor="start")

    def text(self, x, y, s, size=15, color=INK, bold=False, anchor="middle", italic=False):
        lines = s.split("\n")
        y0 = y - (len(lines) - 1) * size * 0.6
        for i, line in enumerate(lines):
            self.el.append(
                f'<text x="{x:g}" y="{y0 + i * size * 1.2 + size * 0.35:g}" font-size="{size}" '
                f'text-anchor="{anchor}" fill="{color}"'
                + (' font-weight="700"' if bold else "")
                + (' font-style="italic"' if italic else "")
                + f">{esc(line)}</text>")

    def box(self, x, y, w, h, label="", role="plain", hi=False, size=15, bold=False, dash=False):
        fill, stroke = ROLE[role]
        sw = 2.5 if hi else 1.5
        st = INK if hi else stroke
        self.el.append(f'<rect x="{x + .75:g}" y="{y + .75:g}" width="{w - 1.5:g}" height="{h - 1.5:g}" '
                       f'fill="{fill}" stroke="{st}" stroke-width="{sw}"'
                       + (' stroke-dasharray="5 4"' if dash else "") + "/>")
        if label:
            self.text(x + w / 2, y + h / 2, label, size, bold=bold)
        return (x, y, w, h)

    def frame(self, x, y, w, h, title, role="plain", hi=False):
        fill, stroke = ROLE[role]
        st, sw = (INK, 2.5) if hi else (stroke, 1.5)
        self.el.append(f'<rect x="{x + .75:g}" y="{y + .75:g}" width="{w - 1.5:g}" height="{h - 1.5:g}" '
                       f'fill="none" stroke="{st}" stroke-width="{sw}"/>')
        self.el.append(f'<rect x="{x + .75:g}" y="{y + .75:g}" width="{w - 1.5:g}" height="32.5" '
                       f'fill="{fill if role != "plain" else "#fff"}" stroke="{st}" stroke-width="{sw}"/>')
        self.text(x + w / 2, y + 17, title, 16, bold=True)

    def line(self, pts, color=INK, dash=False):
        d = "M" + "L".join(f"{x:g} {y:g}" for x, y in pts)
        self.el.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="1.5"'
                       + (' stroke-dasharray="5 4"' if dash else "") + "/>")

    def arrow(self, pts, label=None, at=None, color=INK, size=13, anchor="middle", dash=False):
        """Orthogonal polyline with a small filled head at the last point."""
        (x1, y1), (x2, y2) = pts[-2], pts[-1]
        dx, dy = (x2 > x1) - (x2 < x1), (y2 > y1) - (y2 < y1)
        self.line(pts[:-1] + [(x2 - dx * 7, y2 - dy * 7)], color, dash)
        if dx:
            head = f"M{x2:g} {y2:g}l{-dx * 9:g} -4.5v9z"
        else:
            head = f"M{x2:g} {y2:g}l-4.5 {-dy * 9:g}h9z"
        self.el.append(f'<path d="{head}" fill="{color}"/>')
        if label:
            lx, ly = at if at else ((x1 + x2) / 2, (y1 + y2) / 2 - 11)
            self.text(lx, ly, label, size, color=MUTED, anchor=anchor)

    def legend(self, y, hi_label=None, roles=None):
        items = [(r, t) for r, t in LEGEND if roles is None or r in roles]
        x = 32
        for r, t in items:
            self.box(x, y - 9, 18, 18, role=r)
            self.text(x + 26, y, t, 14, anchor="start")
            x += 26 + len(t) * 14 * CW + 26
        if hi_label:
            self.el.append(f'<rect x="{x + 1.25:g}" y="{y - 7.75:g}" width="15.5" height="15.5" '
                           f'fill="#fff" stroke="{INK}" stroke-width="2.5"/>')
            self.text(x + 26, y, hi_label, 14, anchor="start")

    def save(self, name):
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" '
               f'width="{self.w}" height="{self.h}" '
               "font-family=\"ui-monospace,'SF Mono',Menlo,Consolas,monospace\">"
               f'<rect width="{self.w}" height="{self.h}" fill="#fff"/>'
               + "".join(self.el) + "</svg>\n")
        (OUT / f"{name}.svg").write_text(svg)


# ---------------------------------------------------------------- whole GPU
def architecture(name, title, sub, hi=()):
    """The whole GPU (left) and the inside of one core (right).
    hi: parts to outline in bold, e.g. {"lsu"}."""
    h = lambda k: k in hi
    f = Fig(900, 726, title, sub)
    # GPU
    f.frame(32, 104, 400, 366, "GPU", hi=h("gpu"))
    f.box(48, 154, 120, 44, "DCR", "storage", h("dcr"))
    f.box(180, 154, 236, 44, "Dispatcher", "control", h("dispatcher"))
    f.box(48, 214, 180, 168, "Core 0", "compute", h("core"))
    f.box(236, 214, 180, 168, "Core 1", "compute", h("core"))
    f.box(48, 398, 180, 56, "Program memory\ncontroller", "access", h("memctl"))
    f.box(236, 398, 180, 56, "Data memory\ncontroller", "access", h("memctl"))
    # off-chip
    f.frame(32, 490, 400, 162, "Off-chip memory")
    f.box(48, 540, 180, 96, "Program memory", "offchip", h("memory"))
    f.box(236, 540, 180, 96, "Data memory", "offchip", h("memory"))
    # one core
    f.frame(462, 104, 406, 548, "Core 0, inside", "compute", hi=h("core"))
    cx, cw = 479, 372
    f.box(cx, 154, cw, 40, "Scheduler: six stages", "control", h("scheduler"))
    f.arrow([(665, 194), (665, 218)])
    f.box(cx, 218, cw, 40, "Fetcher", "access", h("fetcher"))
    f.arrow([(665, 258), (665, 282)])
    f.box(cx, 282, cw, 40, "Decoder", "control", h("decoder"))
    lw, gap = 87, 8
    xs = [cx + i * (lw + gap) for i in range(4)]
    f.line([(665, 322), (665, 332)])
    f.line([(xs[0] + lw / 2, 332), (xs[3] + lw / 2, 332)])
    for i, x in enumerate(xs):
        f.arrow([(x + lw / 2, 332), (x + lw / 2, 352)])
        f.text(x + lw / 2, 362, f"thread {i}", 12, color=MUTED)
        for j, (lab, role, key) in enumerate([("PC", "control", "pc"), ("Regs", "storage", "regs"),
                                              ("ALU", "compute", "alu"), ("LSU", "access", "lsu")]):
            f.box(x, 376 + j * 50, lw, 40, lab, role, h(key))
        f.arrow([(x + lw / 2, 566), (x + lw / 2, 592)])
    f.box(cx, 592, cw, 40, "to the data memory controller", "plain", size=14)
    f.legend(696, "This module" if hi else None)
    f.save(name)


WHERE = {  # guide -> (title, subtitle, parts to outline)
    "where-registers": ("Where the register file fits", "One per thread: 4 per core, 8 in the GPU", {"regs"}),
    "where-lsu": ("Where the LSU fits", "One per thread: 4 per core, 8 in the GPU", {"lsu"}),
    "where-scheduler": ("Where the scheduler fits", "One per core: all 4 threads obey it", {"scheduler"}),
    "where-dispatcher": ("Where the dispatcher fits", "One per GPU: hands blocks to cores", {"dispatcher"}),
    "where-alu": ("Where the ALU fits", "One per thread: same operation, different numbers", {"alu"}),
    "where-decoder": ("Where the decoder fits", "One per core, shared by all 4 threads", {"decoder"}),
    "where-pc": ("Where the PC fits", "One per thread; the core follows thread 0's", {"pc"}),
    "where-dcr": ("Where the DCR fits", "One per GPU: the host writes the thread count here", {"dcr"}),
    "where-fetcher": ("Where the fetcher fits", "One per core: one fetch serves all 4 threads", {"fetcher"}),
    "where-mem_controller": ("Where the memory controllers fit", "Two per GPU: program and data", {"memctl"}),
    "where-core": ("Where the core fits", "Two per GPU, each running one block", {"core"}),
    "where-gpu": ("The GPU top level", "Everything inside the GPU frame lives in rtl/gpu.sv", {"gpu"}),
}


# ---------------------------------------------------------------- concepts
def stages():
    f = Fig(900, 300, "The six stages", "One instruction, start to finish. The scheduler picks the stage.")
    names = [("FETCH", "access", "until memory\nanswers"), ("DECODE", "control", "1 clock"),
             ("REQUEST", "storage", "1 clock"), ("WAIT", "access", "until every\nLSU is done"),
             ("EXECUTE", "compute", "1 clock"), ("UPDATE", "storage", "1 clock")]
    w, g = 120, 28
    for i, (n, r, t) in enumerate(names):
        x = 32 + i * (w + g)
        f.box(x, 110, w, 48, n, r, bold=True, size=14)
        f.text(x + w / 2, 186, t, 13, color=MUTED)
        if i < 5:
            f.arrow([(x + w, 134), (x + w + g, 134)])
    last = 32 + 5 * (w + g) + w / 2
    f.arrow([(last, 210), (last, 246), (32 + w / 2, 246), (32 + w / 2, 210)],
            "next instruction (RET ends the block instead)", at=(450, 266))
    f.save("stages")


def handshake():
    f = Fig(900, 330, "The valid/ready handshake", "How every request to memory works, clock by clock")
    x0, step, n = 170, 110, 6
    for c in range(n + 1):
        x = x0 + c * step
        f.line([(x, 104), (x, 290)], color="#e3e3e3")
        if c < n:
            f.text(x + step / 2, 112, f"clock {c + 1}", 12, color=MUTED)
    rows = [("valid", 150), ("address", 192), ("ready", 234), ("read data", 276)]
    for lab, y in rows:
        f.text(150, y - 10, lab, 15, anchor="end")
    hi, lo = -22, 0
    def wave(y, up, down):
        xa, xb = x0 + up * step, x0 + down * step
        f.line([(x0, y + lo), (xa, y + lo), (xa, y + hi), (xb, y + hi), (xb, y + lo), (x0 + n * step, y + lo)])
    def bus(y, a, b, label, role):
        f.line([(x0, y - 11), (x0 + a * step, y - 11)], color=FRAME)
        f.box(x0 + a * step, y - 22, (b - a) * step, 22, "", role)
        f.text(x0 + (a + b) / 2 * step, y - 11, label, 13)
        f.line([(x0 + b * step, y - 11), (x0 + n * step, y - 11)], color=FRAME)
    wave(150, 1, 4)
    bus(192, 1, 4, "held steady while valid is 1", "access")
    wave(234, 3, 4)
    bus(276, 3, 4, "value", "storage")
    for c, t in [(1, "1. ask"), (3, "2. answer"), (4, "3. done")]:
        f.text(x0 + c * step + 6, 310, t, 13, color=MUTED, anchor="start")
    f.save("handshake")


def blocks():
    f = Fig(900, 470, "Threads, blocks and cores",
            "10 threads, 4 per block: the dispatcher deals 3 blocks to 2 cores")
    tw = 44
    for b in range(3):
        bx = 32 + b * 290
        f.frame(bx, 104, 266, 104, f"block {b}   (R13 = {b})", "compute")
        for t in range(4):
            idx = b * 4 + t
            x = bx + 16 + t * (tw + 14)
            if idx < 10:
                f.box(x, 150, tw, 40, str(idx), "storage")
            else:
                f.box(x, 150, tw, 40, "off", "plain", dash=True, size=12)
    f.text(32, 232, "R15 (threadIdx) = position in the block, R14 (blockDim) = 4,"
           " so thread 9 is block 2 × 4 + 1.", 13, color=MUTED, anchor="start")
    # timeline
    f.text(32, 280, "Over time", 16, bold=True, anchor="start")
    x0, u = 130, 52
    f.arrow([(x0, 430), (x0 + 13.6 * u, 430)], "clock", at=(x0 + 13.6 * u - 4, 448), anchor="end")
    for i, (core, spans) in enumerate([("core 0", [(0, 5, "block 0"), (5, 6, None), (6, 10, "block 2"), (10, 11, None)]),
                                       ("core 1", [(0, 9, "block 1"), (9, 10, None)])]):
        y = 310 + i * 56
        f.text(x0 - 14, y + 20, core, 15, anchor="end")
        for a, b, lab in spans:
            if lab:
                f.box(x0 + a * u, y, (b - a) * u, 40, lab, "compute", size=14)
            else:
                f.box(x0 + a * u, y, (b - a) * u, 40, "reset", "plain", size=11)
    xd = x0 + 11 * u + 8
    f.box(xd, 334, 110, 40, "done = 1", "control", size=14)
    f.save("blocks")


# ---------------------------------------------------------------- modules
def registers():
    f = Fig(900, 580, "The register file", "ADD R1, R2, R3: read R2 and R3 in REQUEST, write R1 in UPDATE")
    x, w, rh, y0 = 360, 280, 32, 110
    rows = ["R0", "R1", "R2", "R3", "...", "R12",
            "R13  %blockIdx", "R14  %blockDim", "R15  %threadIdx"]
    ry = lambda i: y0 + i * rh + rh / 2
    for i, r in enumerate(rows):
        role = "control" if i >= 6 else "plain" if r == "..." else "storage"
        f.box(x, y0 + i * rh, w, rh, r, role, size=14)
    f.arrow([(200, ry(2)), (x, ry(2))], "rs_addr = 2", at=(280, ry(2) - 11))
    f.arrow([(200, ry(3)), (x, ry(3))], "rt_addr = 3", at=(280, ry(3) - 11))
    f.arrow([(x + w, ry(2)), (x + w + 110, ry(2))])
    f.text(x + w + 118, ry(2), "rs_data", 14, anchor="start")
    f.arrow([(x + w, ry(3)), (x + w + 110, ry(3))])
    f.text(x + w + 118, ry(3), "rt_data", 14, anchor="start")
    # write port: mux below-left, up and into R1
    f.box(60, 450, 200, 44, "reg_src picks one", "control", size=14)
    f.arrow([(160, 450), (160, ry(1)), (x, ry(1))], "rd_addr = 1", at=(280, ry(1) - 11))
    for i, s_ in enumerate(["alu_out", "lsu_out", "immediate"]):
        sx = 80 + i * 80
        f.arrow([(sx, 530), (sx, 494)])
        f.text(sx, 545, s_, 13)
    f.text(x, 470, "green: read and write", 13, color=MUTED, anchor="start")
    f.text(x, 492, "orange: read-only, set by the hardware", 13, color=MUTED, anchor="start")
    f.save("registers")


def state_lsu():
    f = Fig(900, 420, "The LSU's four states", "One trip to memory per LDR or STR")
    A, B = (60, 130), (610, 130)
    C, D = (610, 290), (60, 290)
    w, hh = 230, 52
    f.box(*A, w, hh, "LSU_IDLE", "plain", bold=True, size=14)
    f.box(*B, w, hh, "LSU_REQUESTING", "control", bold=True, size=14)
    f.box(*C, w, hh, "LSU_WAITING", "access", bold=True, size=14)
    f.box(*D, w, hh, "LSU_DONE", "storage", bold=True, size=14)
    f.arrow([(A[0] + w, 156), (B[0], 156)], "request, on LDR or STR")
    f.arrow([(B[0] + w / 2, B[1] + hh), (C[0] + w / 2, C[1])], "next clock: raise valid",
            at=(B[0] + w / 2 + 12, 236), anchor="start")
    f.arrow([(C[0], 316), (D[0] + w, 316)], "ready: take data, drop valid")
    f.arrow([(D[0] + w / 2, D[1]), (A[0] + w / 2, A[1] + hh)], "update",
            at=(D[0] + w / 2 + 12, 236), anchor="start")
    f.text(C[0] + w / 2, 372, "no ready yet: stay here", 13, color=MUTED)
    f.text(D[0] + w / 2, 372, "hold lsu_out for the registers", 13, color=MUTED)
    f.save("lsu-states")


def state_fetcher():
    f = Fig(900, 300, "The fetcher's three states", "The LSU's handshake, read-only and one step shorter")
    w, y = 200, 120
    xs = [32, 350, 668]
    for x, (n, r) in zip(xs, [("FETCH_IDLE", "plain"), ("FETCH_FETCHING", "access"), ("FETCH_FETCHED", "storage")]):
        f.box(x, y, w, 52, n, r, bold=True, size=14)
    f.arrow([(xs[0] + w, 146), (xs[1], 146)], "fetch")
    f.arrow([(xs[1] + w, 146), (xs[2], 146)], "ready")
    f.arrow([(xs[2] + w / 2, 172), (xs[2] + w / 2, 220), (xs[0] + w / 2, 220), (xs[0] + w / 2, 172)],
            "decode: the decoder has read the instruction", at=(450, 240))
    f.save("fetcher-states")


def state_scheduler():
    f = Fig(900, 420, "The scheduler's loop", "core_state, one stage at a time; two stages wait")
    w, hh = 140, 50
    c = [24, 249, 474, 699]
    top, bot = 130, 290
    f.box(c[0], top, w, hh, "CORE_IDLE", "plain", bold=True, size=14)
    f.box(c[1], top, w, hh, "CORE_FETCH", "access", bold=True, size=14)
    f.box(c[2], top, w, hh, "CORE_DECODE", "control", bold=True, size=14)
    f.box(c[3], top, w, hh, "CORE_REQUEST", "storage", bold=True, size=14)
    f.box(c[3], bot, w, hh, "CORE_WAIT", "access", bold=True, size=14)
    f.box(c[2], bot, w, hh, "CORE_EXECUTE", "compute", bold=True, size=14)
    f.box(c[1], bot, w, hh, "CORE_UPDATE", "storage", bold=True, size=14)
    f.box(c[0], bot, w, hh, "CORE_DONE", "control", bold=True, size=14)
    m = top + hh / 2
    f.arrow([(c[0] + w, m), (c[1], m)], "start")
    f.arrow([(c[1] + w, m), (c[2], m)], "fetched")
    f.arrow([(c[2] + w, m), (c[3], m)])
    f.arrow([(c[3] + w / 2, top + hh), (c[3] + w / 2, bot)])
    mb = bot + hh / 2
    f.arrow([(c[3], mb), (c[2] + w, mb)], "LSUs done")
    f.arrow([(c[2], mb), (c[1] + w, mb)])
    f.arrow([(c[1], mb), (c[0] + w, mb)], "RET")
    f.arrow([(c[1] + w / 2, bot), (c[1] + w / 2, top + hh)], "not RET: pc = next_pc",
            at=(c[1] + w / 2 + 10, 236), anchor="start")
    f.text(c[1] + w / 2, top - 16, "waits for the fetcher", 13, color=MUTED)
    f.text(c[3] + w / 2, bot + hh + 22, "waits while any LSU is busy", 13, color=MUTED)
    f.text(c[0] + w / 2, bot + hh + 22, "done = 1, stays", 13, color=MUTED)
    f.save("scheduler-states")


def alu():
    f = Fig(900, 330, "The ALU", "Calculates in EXECUTE, then holds the result")
    f.arrow([(40, 160), (200, 160)], "rs", at=(70, 148))
    f.arrow([(40, 224), (200, 224)], "rt", at=(70, 212))
    f.frame(200, 110, 330, 170, "pick one: alu_op / alu_cmp", "compute")
    for i, op in enumerate(["ADD", "SUB", "MUL", "DIV"]):
        f.box(216 + i * 76, 160, 66, 40, op, "compute", size=14)
    f.box(216, 214, 298, 44, "CMP → one of N, Z, P", "compute", size=14)
    f.arrow([(530, 195), (600, 195)])
    f.box(600, 165, 150, 60, "result\nregister", "storage", size=14)
    f.text(675, 250, "loads when\nexecute = 1", 13, color=MUTED)
    f.arrow([(750, 195), (860, 195)], "alu_out", at=(805, 183))
    f.save("alu")


def decoder():
    f = Fig(900, 420, "The decoder", "16 bits in; fields out, plus a control word from the opcode")
    x0, cw = 32, 100
    for i, b in enumerate(["15..12", "11..8", "7..4", "3..0"]):
        f.text(x0 + i * cw + cw / 2, 114, b, 12, color=MUTED)
    rows = [("ADD R1,R2,R3", [("opcode", 1, "control"), ("rd", 1, "storage"), ("rs", 1, "storage"), ("rt", 1, "storage")]),
            ("CONST R1,42", [("opcode", 1, "control"), ("rd", 1, "storage"), ("immediate", 2, "compute")]),
            ("BRz 5", [("opcode", 1, "control"), ("nzp,0", 1, "access"), ("immediate", 2, "compute")])]
    for r, (ex, cells) in enumerate(rows):
        y, x = 130 + r * 56, x0
        for lab, span, role in cells:
            f.box(x, y, cw * span, 44, lab, role, size=14)
            x += cw * span
        f.text(x0 + 4 * cw + 16, y + 22, ex, 14, anchor="start")
    f.arrow([(x0 + cw / 2, 298), (x0 + cw / 2, 334)])
    f.box(x0, 334, 4 * cw, 50, "case (opcode)", "control", size=14)
    f.arrow([(x0 + 4 * cw, 359), (x0 + 4 * cw + 40, 359)])
    f.text(x0 + 4 * cw + 50, 340, "control word:", 13, color=MUTED, anchor="start")
    f.text(x0 + 4 * cw + 50, 362, "reg_write_enable, reg_src, mem_read_enable,", 13, anchor="start")
    f.text(x0 + 4 * cw + 50, 382, "mem_write_enable, alu_op, alu_cmp, branch, ret", 13, anchor="start")
    f.save("decoder")


def pc():
    f = Fig(900, 330, "The PC", "Next instruction: the one after, or a branch target")
    y, hh = 140, 80
    f.box(40, y, 180, hh, "nzp_flags\nregister", "storage", size=14)
    f.box(300, y, 240, hh, "taken =\nbranch AND\n(flags AND nzp) ≠ 0", "control", size=13)
    f.box(620, y, 200, hh, "taken ?\ntarget :\ncurrent_pc + 1", "compute", size=14)
    f.arrow([(220, y + hh / 2), (300, y + hh / 2)])
    f.arrow([(540, y + hh / 2), (620, y + hh / 2)])
    f.arrow([(820, y + hh / 2), (885, y + hh / 2)], "next_pc", at=(852, y + hh / 2 - 12))
    f.arrow([(420, 108), (420, y)], "branch, nzp (from the decoder)", at=(420, 98))
    f.arrow([(130, 270), (130, y + hh)])
    f.text(40, 286, "alu_out[2:0], saved in CMP's UPDATE", 13, color=MUTED, anchor="start")
    f.arrow([(720, 270), (720, y + hh)])
    f.text(720, 286, "current_pc, immediate", 13, color=MUTED)
    f.save("pc")


def dcr():
    f = Fig(900, 220, "The DCR", "One 8-bit register the host writes before pressing start")
    f.box(32, 110, 200, 60, "Host\n(testbench)", "plain", size=14)
    f.arrow([(232, 140), (350, 140)], "write = 10", at=(291, 128))
    f.box(350, 110, 200, 60, "DCR", "storage", bold=True)
    f.arrow([(550, 140), (668, 140)], "thread_count", at=(609, 128))
    f.box(668, 110, 200, 60, "Dispatcher", "control")
    f.save("dcr")


def mem_controller():
    f = Fig(900, 520, "The data memory controller", "8 LSUs share 4 channels; each free channel takes the lowest waiting LSU")
    for i in range(8):
        y = 110 + i * 48
        f.box(32, y, 120, 38, f"LSU {i}", "access", size=14)
        f.arrow([(152, y + 19), (300, y + 19)])
    f.frame(300, 104, 290, 386, "controller", "access")
    for c in range(4):
        y = 156 + c * 82
        f.box(316, y, 258, 64, f"channel {c}\nIDLE → WAIT → RESPOND", "control", size=13)
        f.arrow([(574, y + 32), (690, y + 32)])
    f.box(690, 156, 178, 310, "Data\nmemory", "offchip")
    f.text(450, 506, "valid/address in, ready/data back", 13, color=MUTED)
    f.save("mem_controller")


def gpu_host():
    f = Fig(900, 300, "A launch, from the outside", "The host drives three wires; both memories live outside the chip")
    f.box(32, 110, 200, 70, "Host\n(testbench)", "plain", size=14)
    f.arrow([(232, 128), (460, 128)], "dcr_write: thread count")
    f.arrow([(232, 162), (460, 162)], "start", at=(346, 174))
    f.box(460, 104, 170, 110, "GPU", "compute", bold=True)
    f.arrow([(460, 200), (132, 200), (132, 180)], "done", at=(346, 214))
    f.arrow([(630, 130), (690, 130)])
    f.arrow([(630, 190), (690, 190)])
    f.box(690, 104, 178, 50, "Program memory", "offchip", size=14)
    f.box(690, 164, 178, 50, "Data memory", "offchip", size=14)
    f.text(450, 270, "The host also loads both memories before start, and reads data memory after done.",
           13, color=MUTED)
    f.save("gpu-host")


def assembler():
    f = Fig(900, 260, "The assembler", "Text you can read in, numbers program memory holds out")
    f.box(32, 110, 300, 100, "", "plain")
    f.text(48, 140, "ADD R0, R0, %threadIdx", 14, anchor="start")
    f.text(48, 180, "LDR R4, R4", 14, anchor="start")
    f.arrow([(332, 160), (390, 160)])
    f.box(390, 110, 160, 100, "two passes:\nlabels, then\nencode", "control", size=13)
    f.arrow([(550, 160), (608, 160)])
    f.box(608, 110, 260, 100, "", "offchip")
    f.text(624, 140, "slot 1: 0x300F", 14, anchor="start")
    f.text(624, 180, "slot 6: 0x7440", 14, anchor="start")
    f.text(182, 234, "kernels/matadd.asm", 13, color=MUTED)
    f.text(738, 234, "program memory", 13, color=MUTED)
    f.save("assembler")


if __name__ == "__main__":
    architecture("architecture", "beyond-tinygpu", "The whole GPU, and the inside of one core")
    for name, (t, s, hi) in WHERE.items():
        architecture(name, t, s, hi)
    stages(); handshake(); blocks(); registers(); state_lsu(); state_fetcher()
    state_scheduler(); alu(); decoder(); pc(); dcr(); mem_controller(); gpu_host(); assembler()
