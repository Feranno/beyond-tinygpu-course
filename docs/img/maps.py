"""Code maps: each module drawn from its SystemVerilog, with a worked example.

    python3 docs/img/maps.py        # rewrites docs/img/map-*.svg

Boxes are the always blocks, assigns and instances in the .sv file. Every
wire carries its real signal name and, in a black tag, the value it holds in
the example. Red = control (decoder outputs, stage strobes, handshakes),
blue = instruction fields, gray = data. Same look as gen.py.
"""
from gen import Fig, INK, MUTED

CTL, INS, DAT = "#c0392b", "#3b6bc4", "#7a7a7a"
FY = 160  # top of the module frame


class Map(Fig):
    def __init__(self, h, module, title, sub, role="compute", x0=170, x1=760, top=True, bottom=False, notes=1):
        super().__init__(900, h, title, sub)
        self.fy = FY if top else 110
        self.x0, self.x1 = x0, x1
        self.fb = h - 46 - 18 * notes - (34 if bottom else 0)
        self.nb = self.fb + (58 if bottom else 24)
        self.frame(x0, self.fy, x1 - x0, self.fb - self.fy, f"module {module}", role)

    def frame(self, x, y, w, h, title, role="plain", hi=False):
        from gen import ROLE
        fill, stroke = ROLE[role]
        self.el.append(f'<rect x="{x + .75:g}" y="{y + .75:g}" width="{w - 1.5:g}" height="{h - 1.5:g}" '
                       f'fill="none" stroke="{stroke}" stroke-width="1.5"/>')
        self.el.append(f'<rect x="{x + .75:g}" y="{y + .75:g}" width="{w - 1.5:g}" height="28.5" '
                       f'fill="{fill if role != "plain" else "#fff"}" stroke="{stroke}" stroke-width="1.5"/>')
        self.text(x + 12, y + 15, title, 14, bold=True, anchor="start")

    def val(self, x, y, s):
        w = len(s) * 12 * .6 + 10
        self.el.append(f'<rect x="{x - w / 2:g}" y="{y - 9:g}" width="{w:g}" height="18" fill="{INK}"/>')
        self.text(x, y, s, 12, color="#fff", bold=True)

    def wire(self, pts, name=None, kind=DAT, value=None, at=None, vat=None, anchor="middle", head=True):
        (self.arrow if head else self.line)(pts, color=kind)
        a, b = pts[-2], pts[-1]
        if name:
            lx, ly = at or ((a[0] + b[0]) / 2, b[1] - 12)
            self.text(lx, ly, name, 12, color=kind, anchor=anchor)
        if value:
            self.val(*(vat or ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)), value)

    def left(self, y, name, kind=DAT, value=None, to=None, out=False):
        """A port on the left edge: an input (arrow in) or, with out=True, an output."""
        x = to or self.x0 + 40
        self.wire([(x, y), (14, y)] if out else [(14, y), (x, y)], kind=kind)
        self.text(16, y - 16, name, 11.5, color=kind, anchor="start")
        if value:
            self.val(self.x0 - 4 - len(value) * 3.6, y, value)

    def top(self, x, name, kind=CTL, value=None, to=None, label_y=114):
        self.wire([(x, label_y + 10), (x, to or self.fy + 40)], kind=kind)
        self.text(x, label_y, name, 12, color=kind)
        if value:
            self.val(x, self.fy - 14, value)

    def right(self, y, name, value=None, frm=None, kind=DAT, back=False):
        """A port on the right edge: an output, or with back=True an input."""
        x = frm or self.x1 - 40
        self.wire([(892, y), (x, y)] if back else [(x, y), (892, y)], kind=kind)
        self.text(self.x1 + 8, y - 16, name, 11.5, color=kind, anchor="start")
        if value:
            pw = len(value) * 7.2 + 10
            if self.x1 - x >= pw + 16:
                self.val((x + self.x1) / 2, y, value)
            else:
                self.val(self.x1 + 8 + pw / 2, y, value)

    def bottom(self, x, name, value=None, frm=None, kind=DAT):
        self.wire([(x, frm or self.fb - 40), (x, self.fb + 34)], kind=kind)
        self.text(x + 8, self.fb + 28, name, 12, color=kind, anchor="start")
        if value:
            self.val(x, self.fb, value)

    def block(self, x, y, w, h, tag, title, lines=(), role="compute", value=None, size=13):
        self.box(x, y, w, h, "", role)
        if isinstance(lines, str):
            lines = [lines]
        n = len(lines)
        cy = y + h / 2 - n * 10 + 6
        if tag:
            self.text(x + w / 2, y + 14, tag, 11, color=MUTED)
        self.text(x + w / 2, cy, title, size, bold=True)
        for i, ln in enumerate(lines):
            self.text(x + w / 2, cy + 20 * (i + 1), ln, 12)
        if value:
            self.val(x + w / 2, y + h, value)

    def mux(self, x, y, w, h, labels=("0", "1")):
        self.el.append(f'<path d="M{x} {y}L{x + w} {y + h * .2}L{x + w} {y + h * .8}L{x} {y + h}z" '
                       f'fill="#fff" stroke="{INK}" stroke-width="1.5"/>')
        for i, t in enumerate(labels):
            self.text(x + 10, y + h * (i + .5) / len(labels), t, 10, color=MUTED)

    def note(self, s, line=0):
        self.text(32, self.nb + line * 18, s, 12, color=MUTED, anchor="start")

    def finish(self, name, extra="clk, reset: every always_ff"):
        y, x = self.h - 18, 32
        for c, t in [(CTL, "control"), (INS, "instruction field"), (DAT, "data")]:
            self.arrow([(x, y), (x + 30, y)], color=c)
            self.text(x + 38, y, t, 12, color=c, anchor="start")
            x += 38 + len(t) * 7.2 + 26
        self.val(x + 14, y, "7")
        self.text(x + 30, y, "value in the example", 12, color=MUTED, anchor="start")
        self.text(868, y, extra, 12, color=MUTED, anchor="end")
        self.save(f"map-{name}")


# ====================================================================== ALU
def alu():
    m = Map(540, "alu", "alu.sv, wire by wire",
            "ADD R1, R2, R3 with R2 = 3, R3 = 4: every wire just after the EXECUTE clock")
    m.left(225, "rs", value="3", to=210)
    m.left(265, "rt", value="4", to=226)
    for xs, y, y2 in [(210, 225, 365), (226, 265, 405)]:
        m.wire([(xs, y), (260, y)])
        m.wire([(xs, y), (xs, y2), (260, y2)])
    m.block(260, 200, 170, 90, "always_comb", "case (alu_op)", "+  -  *  /")
    m.block(260, 340, 170, 90, "always_comb", "compare", "rs <, ==, > rt")
    m.top(345, "alu_op", value="ALU_ADD", to=200)
    m.wire([(430, 245), (520, 245)], "arith", value="7", vat=(475, 266))
    m.wire([(430, 385), (475, 385), (475, 355), (520, 355)], "nzp", at=(452, 373),
           value="100", vat=(475, 407))
    m.mux(520, 210, 44, 180)
    m.top(542, "alu_cmp", value="0", to=218)
    m.wire([(564, 300), (620, 300)])
    m.block(620, 255, 120, 90, "always_ff", "alu_out", "register", role="storage")
    m.top(650, "enable", value="1", to=255)
    m.top(710, "execute", value="1", to=255)
    m.right(300, "alu_out", value="7", frm=740)
    m.note("nzp = 100 means N (3 < 4). alu_cmp = 0 picks arith, so the clock edge stores 7.")
    m.finish("alu")


# ================================================================== decoder
def decoder():
    m = Map(620, "decoder", "decoder.sv, wire by wire",
            "instruction 0x3123 = ADD R1, R2, R3: every output just after the DECODE clock",
            role="control", notes=2)
    m.left(240, "instruction", INS, "0x3123", to=230)
    m.wire([(230, 240), (470, 240)], kind=INS)
    m.wire([(230, 240), (230, 380), (260, 380)], kind=INS)
    m.block(260, 350, 150, 60, "assign", "op = [15:12]", role="control")
    m.wire([(410, 380), (470, 380)], "op", INS, value="OP_ADD", vat=(440, 402), at=(440, 366))
    m.block(470, 200, 160, 320, "always_ff", "if (decode)",
            ["fields <= bits", "", "case (op)", "turns on what", "OP_ADD needs"], role="storage")
    m.top(550, "decode", value="1", to=200)
    outs = [("rd_addr", "1", INS), ("rs_addr", "2", INS), ("rt_addr", "3", INS), ("immediate", "0x23", INS),
            ("nzp", "000", INS), ("reg_write_enable", "1", CTL), ("reg_src", "REG_SRC_ALU", CTL),
            ("alu_op", "ALU_ADD", CTL), ("alu_cmp", "0", CTL), ("mem_read_enable", "0", CTL),
            ("mem_write_enable", "0", CTL), ("nzp_write_enable", "0", CTL), ("branch", "0", CTL),
            ("ret", "0", CTL)]
    for i, (n, v, k) in enumerate(outs):
        y = 214 + i * 22
        m.wire([(630, y), (892, y)], kind=k)
        m.text(m.x1 + 8, y - 9, n, 11, color=k, anchor="start")
        m.val(695, y, v)
    m.note("0x3123 = 0011 0001 0010 0011: opcode 3 is ADD, then rd 1, rs 2, rt 3.")
    m.note("Every field is copied for every opcode; units that don't need one ignore it.", 1)
    m.finish("decoder")


# ======================================================================= PC
def pc():
    m = Map(580, "pc", "pc.sv, wire by wire",
            "BRn 7 at current_pc = 10, after a CMP set N: every wire just after EXECUTE",
            role="control", x1=790)
    m.block(200, 300, 150, 80, "always_ff", "nzp_flags", "register", role="storage", value="100")
    m.top(240, "update", value="0", to=300)
    m.top(310, "nzp_write_enable", value="0", to=300, label_y=98)
    m.left(430, "alu_out", value="—", to=225)
    m.wire([(225, 430), (225, 380)])
    m.block(380, 200, 190, 90, "assign", "taken", ["branch &&", "(nzp_flags & nzp) != 0"], role="control")
    m.wire([(350, 340), (365, 340), (365, 260), (380, 260)])
    m.text(373, 312, "nzp_flags", 12, color=DAT, anchor="start")
    m.top(440, "branch", value="1", to=205)
    m.top(510, "nzp", INS, "100", to=205)
    m.mux(600, 290, 36, 120, ("1", "0"))
    m.wire([(570, 245), (618, 245), (618, 296)], kind=CTL)
    m.text(600, 230, "taken = 1", 12, color=CTL)
    m.wire([(585, 124), (585, 320), (600, 320)], kind=INS)
    m.text(585, 114, "target", 12, color=INS)
    m.val(585, m.fy - 14, "7")
    m.block(440, 430, 70, 50, "", "+ 1", role="compute")
    m.wire([(14, 500), (400, 500), (400, 455), (440, 455)])
    m.text(16, 486, "current_pc", 11.5, color=DAT, anchor="start")
    m.val(m.x0 - 22, 500, "10")
    m.wire([(510, 455), (575, 455), (575, 380), (600, 380)], value="11", vat=(545, 455))
    m.wire([(636, 350), (660, 350)])
    m.block(660, 305, 110, 90, "always_ff", "next_pc", "register", role="storage")
    m.top(715, "execute", value="1", to=305)
    m.right(350, "next_pc", value="7", frm=770)
    m.note("taken = 1 (flags 100 AND nzp 100 is not 0), so the mux picks target: next_pc = 7.")
    m.finish("pc")


# ====================================================================== DCR
def dcr():
    m = Map(340, "dcr", "dcr.sv, wire by wire",
            "The host writes 10 before start: every wire just after that clock", role="storage", top=False)
    m.left(180, "write_enable", CTL, "1", to=380)
    m.left(220, "write_data", DAT, "10", to=380)
    m.block(380, 155, 180, 90, "always_ff", "thread_count", "register", role="storage")
    m.right(200, "thread_count", value="10", frm=560)
    m.note("write_enable = 1 on this clock edge, so thread_count stores write_data and keeps it.")
    m.finish("dcr")


# ================================================================== fetcher
def fetcher():
    m = Map(520, "fetcher", "fetcher.sv, wire by wire",
            "Fetching slot 1 (0x300F): every wire just after memory answered", role="access",
            top=False, bottom=True)
    m.left(170, "fetch", CTL, "1", to=330)
    m.left(210, "decode", CTL, "0", to=330)
    m.left(280, "current_pc", DAT, "1", to=330)
    m.block(330, 150, 240, 190, "always_ff", "case (fetcher_state)",
            ["IDLE: fetch → valid", "FETCHING: ready →", "  take data", "FETCHED: decode → IDLE"],
            role="access")
    m.right(170, "mem_read_valid", value="0", frm=570, kind=CTL)
    m.right(210, "mem_read_address", value="1", frm=570)
    m.right(250, "mem_read_ready", value="1", frm=570, kind=CTL, back=True)
    m.right(290, "mem_read_data", value="0x300F", frm=570, back=True)
    m.bottom(390, "instruction", "0x300F", frm=340)
    m.bottom(510, "fetcher_state", "FETCH_FETCHED", frm=340)
    m.note("ready was 1 on this edge: instruction = mem_read_data, valid drops, state = FETCHED.")
    m.finish("fetcher")


# =========================================================== mem_controller
def mem_controller():
    m = Map(560, "mem_controller", "mem_controller.sv, wire by wire",
            "Data memory: LSU 5 asks to read address 9; channel 0 has just picked it",
            role="access", x0=200, x1=740, top=False, notes=2)
    lefts = [("consumer_read_valid", "bit5=1", CTL, False), ("consumer_read_address", "[5]=9", DAT, False),
             ("consumer_read_ready", "0", CTL, True), ("consumer_read_data", "—", DAT, True),
             ("consumer_write_valid", "0", CTL, False), ("consumer_write_address", "—", DAT, False),
             ("consumer_write_data", "—", DAT, False), ("consumer_write_ready", "0", CTL, True)]
    for i, (n, v, k, out) in enumerate(lefts):
        m.left(160 + i * 36, n, k, v, to=420, out=out)
    m.block(250, 424, 150, 48, "always_comb", "taken", role="access")
    m.wire([(400, 452), (420, 452)])
    m.block(420, 145, 200, 330, "always_ff", "per channel ch:", ["case (ch_state[ch])", "",
            "ch_state[0]", "= CH_WAIT_MEM", "ch_consumer[0] = 5", "ch_is_write[0] = 0"], role="control")
    rights = [("mem_read_valid", "[0]=1", CTL, False), ("mem_read_address", "[0]=9", DAT, False),
              ("mem_read_ready", "0", CTL, True), ("mem_read_data", "—", DAT, True),
              ("mem_write_valid", "0", CTL, False), ("mem_write_address", "—", DAT, False),
              ("mem_write_data", "—", DAT, False), ("mem_write_ready", "0", CTL, True)]
    for i, (n, v, k, back) in enumerate(rights):
        m.right(160 + i * 36, n, v, frm=620, kind=k, back=back)
    m.note("From the next clock, taken[5] = 1, so channel 1 skips LSU 5. When mem_read_ready[0] = 1,")
    m.note("channel 0 copies the data to consumer_read_data[5] and raises consumer_read_ready[5] for one clock.", 1)
    m.finish("mem_controller")


# ================================================================ registers
def registers():
    m = Map(680, "registers", "registers.sv, wire by wire (the finished exercise)",
            "Thread 2 of block 1 runs ADD R1, R2, R3 with R2 = 3, R3 = 4: just after UPDATE",
            role="storage", notes=2)
    rows = [("R0", "0"), ("R1", "7"), ("R2", "3"), ("R3", "4"), ("...", ""), ("R13", "1"), ("R14", "4"), ("R15", "2")]
    x, w, rh, y0 = 330, 220, 28, 230
    m.box(x, y0 - 28, w, rh * 8 + 36, "", "storage")
    m.text(x + w / 2, y0 - 14, "always_ff: 16 registers", 11, color=MUTED)
    ry = lambda i: y0 + i * rh + rh / 2
    for i, (r, v) in enumerate(rows):
        role = "control" if i >= 5 else "plain" if r == "..." else "storage"
        m.box(x + 10, y0 + i * rh, w - 20, rh, "", role)
        m.text(x + 30, ry(i), r, 12, anchor="start")
        if v:
            m.text(x + w - 30, ry(i), v, 12, bold=True, anchor="end")
    m.left(ry(1), "rd_addr", INS, "1", to=x + 10)
    m.left(ry(2), "rs_addr", INS, "2", to=x + 10)
    m.left(ry(3), "rt_addr", INS, "3", to=x + 10)
    m.left(ry(5), "block_id", DAT, "1", to=x + 10)
    m.right(ry(2), "rs_data", "3", frm=x + w - 10)
    m.right(ry(3), "rt_data", "4", frm=x + w - 10)
    m.top(380, "request", value="0", to=y0 - 28)
    m.top(440, "update", value="1", to=y0 - 28)
    m.top(500, "enable", value="1", to=y0 - 28)
    yb = y0 + rh * 8 + 8          # bottom of the array
    m.mux(240, 490, 36, 110, ("A", "L", "C"))
    m.left(508, "alu_out", DAT, "7", to=240)
    m.left(545, "lsu_out", DAT, "—", to=240)
    m.left(582, "immediate", INS, "—", to=240)
    m.wire([(276, 545), (440, 545), (440, yb)], value="7", vat=(360, 545))
    m.text(452, 524, "written into R[rd_addr]", 11, color=MUTED, anchor="start")
    m.right(500, "reg_write_enable", "1", frm=446, kind=CTL, back=True)
    m.wire([(892, 606), (258, 606), (258, 597)], kind=CTL)
    m.text(m.x1 + 8, 592, "reg_src", 11.5, color=CTL, anchor="start")
    m.val(m.x1 - 60, 606, "REG_SRC_ALU")
    m.note("REQUEST copied R2, R3 out (rs_data 3, rt_data 4). UPDATE wrote alu_out into R1.")
    m.note("R13 follows block_id every clock; R14 = 4 and R15 = 2 were set at reset.", 1)
    m.finish("registers")


# ====================================================================== LSU
def lsu():
    m = Map(560, "lsu", "lsu.sv, wire by wire (the finished exercise)",
            "LDR R4, R4 with R4 = 9 and memory[9] = 42: just after memory answered",
            role="access", top=False, bottom=True)
    for i, (n, k, v) in enumerate([("request", CTL, "0"), ("update", CTL, "0"),
                                   ("mem_read_enable", CTL, "1"), ("mem_write_enable", CTL, "0"),
                                   ("rs_data", DAT, "9"), ("rt_data", DAT, "—")]):
        m.left(164 + i * 38 + (16 if i >= 4 else 0), n, k, v, to=320)
    m.block(320, 150, 240, 280, "always_ff", "case (lsu_state)",
            ["IDLE: request + LDR/STR", "REQUESTING: valid = 1", "WAITING: ready → take", "DONE: update → IDLE"],
            role="access")
    rights = [("mem_read_valid", "0", CTL, False), ("mem_read_address", "9", DAT, False),
              ("mem_read_ready", "1", CTL, True), ("mem_read_data", "42", DAT, True),
              ("mem_write_valid", "0", CTL, False), ("mem_write_address", "—", DAT, False),
              ("mem_write_data", "—", DAT, False), ("mem_write_ready", "0", CTL, True)]
    for i, (n, v, k, back) in enumerate(rights):
        m.right(164 + i * 36, n, v, frm=560, kind=k, back=back)
    m.bottom(380, "lsu_out", "42", frm=430)
    m.bottom(500, "lsu_state", "LSU_DONE", frm=430)
    m.note("ready was 1 on this edge: lsu_out = 42, valid dropped, lsu_state = LSU_DONE until update.")
    m.finish("lsu")


# ================================================================ scheduler
def scheduler():
    m = Map(470, "scheduler", "scheduler.sv, wire by wire (the finished exercise)",
            "UPDATE of the instruction at 5 (not RET), next_pc = 6: just after that clock",
            role="control", top=False)
    for i, (n, k, v) in enumerate([("start", CTL, "1"), ("fetcher_state", CTL, "FETCH_IDLE"),
                                   ("lsu_busy", CTL, "0000"), ("decoded_ret", CTL, "0")]):
        m.left(170 + i * 40, n, k, v, to=340)
    m.left(360, "next_pc", DAT, "6", to=340)
    m.block(340, 150, 240, 170, "always_ff", "case (core_state)",
            ["FETCH, WAIT: may wait", "others: next stage", "UPDATE: RET → DONE"], role="control")
    m.block(340, 335, 240, 50, "", "current_pc", role="storage")
    m.right(200, "core_state", "CORE_FETCH", frm=580, kind=CTL)
    m.right(270, "done", "0", frm=580, kind=CTL)
    m.right(360, "current_pc", "6", frm=580)
    m.note("decoded_ret = 0 in UPDATE: core_state goes back to CORE_FETCH and current_pc takes next_pc.")
    m.finish("scheduler")


# =============================================================== dispatcher
def dispatcher():
    m = Map(480, "dispatcher", "dispatcher.sv, wire by wire (the finished exercise)",
            "10 threads on 2 cores: block 0 finished on core 0, which now runs block 2",
            role="control", top=False)
    m.left(170, "start", CTL, "1", to=470)
    m.left(240, "thread_count", DAT, "10", to=240)
    m.left(350, "core_done", CTL, "00", to=470)
    m.block(240, 210, 170, 60, "assign", "total_blocks", role="compute", value="3")
    m.wire([(410, 240), (470, 240)])
    m.block(470, 150, 180, 230, "always_ff", "launch, retire",
            ["blocks_dispatched = 3", "blocks_done = 1", "", "first idle core gets", "the next block"],
            role="control")
    outs = [("core_start", "11", CTL), ("core_reset", "00", CTL), ("core_block_id", "[1]=1 [0]=2", DAT),
            ("core_thread_count", "[1]=4 [0]=2", DAT), ("done", "0", CTL)]
    for i, (n, v, k) in enumerate(outs):
        m.right(172 + i * 46, n, v, frm=650, kind=k)
    m.note("total_blocks rounds up: 10 threads / 4 = 3 blocks. Block 2 has 10 - 8 = 2 threads.")
    m.finish("dispatcher")


# ===================================================================== core
def core():
    m = Map(620, "core", "core.sv, wire by wire",
            "Block 1 runs ADD R1, R2, R3: every wire in thread[2] just after EXECUTE",
            role="compute", x0=150, x1=770, top=False, notes=2)
    m.left(170, "start", CTL, "1", to=190)
    m.block(190, 150, 150, 60, "instance", "scheduler_inst", role="control", value="CORE_EXECUTE")
    m.wire([(340, 180), (420, 180)], "core_state", CTL, at=(380, 168))
    m.block(420, 150, 170, 60, "assign ×5", "execute_stage", role="control", value="1")
    m.block(190, 250, 150, 60, "instance", "fetcher_inst", role="access")
    m.left(280, "program_mem_*", DAT, None, to=190)
    m.wire([(340, 280), (420, 280)], "instruction", INS, value="0x3123", vat=(380, 299), at=(380, 266))
    m.block(420, 250, 170, 60, "instance", "decoder_inst", role="control")
    m.wire([(505, 310), (505, 350)], kind=CTL)
    m.text(515, 332, "rd/rs/rt_addr, alu_op, reg_src, ...", 10, color=CTL, anchor="start")
    m.frame(170, 350, 580, 160, "thread[2]  (for genvar i ... : thread)", "plain")
    m.block(190, 400, 120, 60, "instance", "registers_inst", role="storage", size=12)
    m.block(370, 400, 100, 60, "instance", "alu_inst", role="compute", size=12)
    m.block(500, 400, 100, 60, "instance", "lsu_inst", role="access", size=12)
    m.block(630, 400, 100, 60, "instance", "pc_inst", role="control", size=12)
    m.wire([(310, 415), (370, 415)], value="3", vat=(340, 415))
    m.wire([(310, 445), (370, 445)], value="4", vat=(340, 445))
    m.text(340, 400, "rs_data", 10, color=DAT)
    m.text(340, 462, "rt_data", 10, color=DAT)
    m.wire([(420, 460), (420, 490), (250, 490), (250, 460)], value="7", vat=(335, 490))
    m.text(335, 478, "alu_out", 10, color=DAT)
    m.left(430, "block_id", DAT, "1", to=190)
    m.wire([(680, 400), (680, 230), (320, 230), (320, 210)], kind=DAT)
    m.text(600, 222, "next_pc[0]", 11, color=DAT)
    m.wire([(550, 460), (550, 496), (892, 496)], kind=DAT)
    m.text(m.x1 + 8, 482, "data_mem_*[2]", 11.5, color=DAT, anchor="start")
    m.note("thread_count = 4 sets enable = 1 in every lane; lsu_busy = 0000, so WAIT took one clock.")
    m.note("done (to the dispatcher) comes from scheduler_inst; program_mem_* is fetcher_inst's port.", 1)
    m.finish("core", "every instance gets clk, reset")


# ====================================================================== GPU
def gpu():
    m = Map(560, "gpu", "gpu.sv, wire by wire",
            "A launch of 10 threads: core 0 runs block 2, core 1 runs block 1", role="plain",
            x0=170, x1=770, top=False, notes=1)
    m.left(170, "start", CTL, "1", to=430)
    m.left(215, "dcr_write_enable", CTL, "0", to=200)
    m.left(250, "dcr_write_data", DAT, "10", to=200)
    m.block(200, 200, 140, 70, "instance", "dcr_inst", role="storage")
    m.wire([(340, 235), (430, 235)], value="10", vat=(385, 235))
    m.text(385, 220, "thread_count", 10, color=DAT)
    m.block(430, 150, 190, 110, "instance", "dispatcher_inst", ["core_start = 11", "core_block_id", "[1]=1 [0]=2"],
            role="control", size=13)
    m.right(170, "done", "0", frm=620, kind=CTL)
    m.wire([(525, 260), (525, 290), (300, 290), (300, 320)], kind=CTL)
    m.wire([(525, 290), (525, 320)], kind=CTL)
    m.text(620, 300, "core_start/reset/block_id/thread_count[c]", 10, color=CTL)
    m.block(220, 320, 170, 70, "cores[0]", "core_inst", role="compute", value="block 2")
    m.block(440, 320, 170, 70, "cores[1]", "core_inst", role="compute", value="block 1")
    m.block(220, 430, 170, 56, "instance", "program_mem_controller", role="access", size=11)
    m.block(440, 430, 170, 56, "instance", "data_mem_controller", role="access", size=11)
    m.wire([(260, 390), (260, 430)], kind=DAT)
    m.wire([(460, 390), (460, 412), (290, 412), (290, 430)], kind=DAT)
    m.wire([(560, 390), (560, 430)], kind=DAT)
    m.wire([(350, 390), (350, 420), (500, 420), (500, 430)], kind=DAT)
    m.text(254, 418, "fetch_*", 10, color=DAT, anchor="end")
    m.text(566, 418, "lsu_*", 10, color=DAT, anchor="start")
    m.right(458, "data_mem_*", None, frm=610)
    m.wire([(305, 486), (305, 500), (892, 500)], kind=DAT)
    m.text(m.x1 + 8, 486, "program_mem_*", 11.5, color=DAT, anchor="start")
    m.note("Fetchers are program consumers 0..1; core c's thread t is data consumer c*4 + t (lsu_* wires).")
    m.finish("gpu", "every instance gets clk, reset")


if __name__ == "__main__":
    alu(); decoder(); pc(); dcr(); fetcher(); mem_controller()
    registers(); lsu(); scheduler(); dispatcher(); core(); gpu()
