"""Three drafts of the ALU end-state picture, in the style of docs/img/architecture.svg."""
from pathlib import Path
HERE = Path(__file__).parent
C = {"ctl": ("#ffe6cc", "#d79b00"), "cmp": ("#fff2cc", "#d6b656"), "sto": ("#d5e8d4", "#82b366"),
     "mem": ("#dae8fc", "#6c8ebf"), "off": ("#f8cecc", "#b85450"), "box": ("#fff", "#999"),
     "dim": ("#f4f4f4", "#ccc"), "you": ("#fff2cc", "#1a1a1a")}
INK, MUTE, FAINT = "#1a1a1a", "#666", "#aaa"

class S:
    def __init__(s, w, h, title, sub):
        s.w, s.h, s.o = w, h, []
        s.t(32, 56, title, 24, bold=True); s.t(32, 81, sub, 16, fill=MUTE)
    def r(s, x, y, w, h, k="box", label=None, size=15, bold=False, fill=None, sw=1.5, lc=INK):
        f, st = C[k]
        s.o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill or f}" stroke="{st}" stroke-width="{sw}"/>')
        if label is not None:
            lines = label.split("\n")
            for i, l in enumerate(lines):
                s.t(x + w / 2, y + h / 2 + 5 + (i - (len(lines) - 1) / 2) * (size + 3), l, size, "middle", bold, lc)
    def t(s, x, y, text, size=14, anchor="start", bold=False, fill=INK):
        text = str(text).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        s.o.append(f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{anchor}" fill="{fill}"'
                   f'{" font-weight=\"700\"" if bold else ""}>{text}</text>')
    def a(s, x1, y1, x2, y2, c="#555", dash=False):
        d = ' stroke-dasharray="5 4"' if dash else ""
        s.o.append(f'<path d="M{x1} {y1}L{x2} {y2}" stroke="{c}" stroke-width="1.5" fill="none"{d} marker-end="url(#h)"/>')
    def line(s, pts, c="#555", dash=False):
        d = ' stroke-dasharray="5 4"' if dash else ""
        s.o.append(f'<path d="M{" L".join(f"{x} {y}" for x, y in pts)}" stroke="{c}" stroke-width="1.5" fill="none"{d}/>')
    def panel(s, x, y, w, h, title, k="box"):
        f, st = C[k]
        s.o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="none" stroke="{st}" stroke-width="1.5"/>')
        s.r(x, y, w, 32, k, title, 16, True, fill="#fff" if k == "box" else f)
    def save(s, name):
        head = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {s.w} {s.h}" width="{s.w}" height="{s.h}" '
                'font-family="ui-monospace,\'SF Mono\',Menlo,Consolas,monospace"><defs><marker id="h" viewBox="0 0 10 10" '
                'refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#555"/></marker></defs>'
                f'<rect width="{s.w}" height="{s.h}" fill="#fff"/>')
        (HERE / name).write_text(head + "".join(s.o) + "</svg>")

def alu_box(s, x, y, w=300, h=190, ex=True):
    """The finished alu.sv with its five ports."""
    s.panel(x, y, w, h, "module alu", "cmp")
    for i, (p, bits) in enumerate([("op", "[1:0]"), ("rs", "[7:0]"), ("rt", "[7:0]")]):
        yy = y + 70 + i * 40
        s.a(x - 90, yy, x, yy); s.t(x - 88, yy - 6, f"{p} {bits}", 12, fill=MUTE)
    for i, (p, bits) in enumerate([("result", "[7:0]"), ("nzp", "[2:0]")]):
        yy = y + 85 + i * 50
        s.a(x + w, yy, x + w + 100, yy); s.t(x + w + 6, yy - 6, f"{p} {bits}", 12, fill=MUTE)
    if ex:
        for i, l in enumerate(["op picks ADD SUB MUL DIV", "8 wires: wraps at 256", "DIV by 0 gives 255",
                               "nzp = {rs<rt, rs==rt, rs>rt}"]):
            s.t(x + 16, y + 62 + i * 30, l, 13)

LEGEND = [("ctl", "Control"), ("cmp", "Compute"), ("sto", "Storage"), ("mem", "Memory access"), ("off", "Off-chip memory")]
def legend(s, y, extra=None):
    x = 32
    for k, n in LEGEND + ([extra] if extra else []):
        s.r(x, y - 12, 16, 16, k); s.t(x + 26, y + 1, n, 13); x += 40 + len(n) * 8.5

# ---------- A: zoom in, three levels ----------
s = S(1290, 640, "The end state: your ALU, inside the GPU", "Zoom in three times: the GPU, one core, then the module you write")
s.line([(178, 212), (380, 142)], FAINT, True); s.line([(178, 372), (380, 470)], FAINT, True)
s.line([(476, 338), (870, 192)], FAINT, True); s.line([(476, 378), (870, 400)], FAINT, True)
s.panel(32, 110, 300, 360, "GPU")
s.r(48, 158, 118, 40, "dim", "DCR", lc=FAINT); s.r(176, 158, 140, 40, "dim", "Dispatcher", lc=FAINT)
s.r(48, 212, 130, 160, "cmp", "Core 0", sw=2.5); s.r(188, 212, 128, 160, "dim", "Core 1", lc=FAINT)
s.r(48, 386, 130, 70, "dim", "Program mem\ncontroller", 13, lc=FAINT); s.r(188, 386, 128, 70, "dim", "Data mem\ncontroller", 13, lc=FAINT)
s.panel(380, 110, 400, 360, "Core 0, inside", "cmp")
s.r(396, 156, 368, 34, "dim", "Scheduler · Fetcher · Decoder", 14, lc=FAINT)
for i in range(4):
    x = 396 + i * 94
    s.t(x + 40, 212, f"thread {i}", 12, "middle", fill=MUTE)
    for j, (k, n) in enumerate([("ctl", "PC"), ("sto", "Regs"), ("cmp", "ALU"), ("mem", "LSU")]):
        hi = n == "ALU"
        s.r(x, 222 + j * 58, 80, 40, k if hi else "dim", n, bold=hi, sw=2.5 if hi else 1.5, lc=INK if hi else FAINT)
s.t(580, 460, "four ALUs, one per thread, all doing the same op", 12, "middle", fill=MUTE)
alu_box(s, 870, 160, 300, 240, ex=False)
for i, l in enumerate(["op picks ADD SUB MUL DIV", "8 wires: wraps at 256", "DIV by 0 gives 255", "nzp = {rs<rt,", "       rs==rt, rs>rt}"]):
    s.t(886, 222 + i * 30, l, 13)
s.t(32, 520, "Parts 1-3 build exactly the right-hand box. When alu_3 passes, all eight of these ALUs are yours:", 15)
s.t(32, 546, "the same file is copied once per thread, and on matadd each copy adds a different pair of numbers.", 15)
legend(s, 600)
s.save("alu-a.svg")

# ---------- B: the finished module, port by port ----------
s = S(1000, 640, "The end state: alu.sv, finished", "Five ports, one always_comb, and every case the tests will try")
alu_box(s, 300, 120, 360, 200)
for i, l in enumerate(["from the decoder", "from Regs (R_s)", "from Regs (R_t)"]):
    s.t(200, 195 + i * 40, l, 12, "end", fill=MUTE)
s.t(770, 210, "to Regs (R_d)", 12, fill=MUTE); s.t(770, 260, "to the PC (BRnzp)", 12, fill=MUTE)
rows = [("Part 1", "ADD", "200", "100", "44", "", "300 wraps to 44"),
        ("Part 2", "SUB", "9", "4", "5", "", ""),
        ("Part 2", "MUL", "20", "13", "4", "", "260 keeps the low 8 bits"),
        ("Part 2", "DIV", "9", "0", "255", "", "all ones"),
        ("Part 3", "CMP", "3", "200", "", "100", "unsigned: 3 < 200")]
y0 = 380; cols = [32, 130, 210, 280, 350, 440, 520]
for c, h in zip(cols, ["part", "op", "rs", "rt", "result", "nzp", "why"]):
    s.t(c, y0, h, 13, bold=True, fill=MUTE)
for i, r in enumerate(rows):
    y = y0 + 28 + i * 28
    s.line([(32, y - 19), (968, y - 19)], "#e2e2e2")
    for c, v in zip(cols, r): s.t(c, y, v, 14, bold=(c == 350 or c == 440))
legend(s, 600)
s.save("alu-b.svg")

# ---------- C: your ALU running matadd ----------
s = S(1100, 700, "The end state: your ALU running matadd", "One instruction, ADD R6, R4, R5, reaching four threads at the same clock")
s.r(330, 110, 440, 40, "ctl", "Decoder:  ADD R6, R4, R5  →  op = ADD (00)", 14)
A, B = [0, 1, 2, 3], [0, 1, 2, 3]
for i in range(4):
    x = 120 + i * 230
    s.line([(550, 150), (550, 165), (x - 14, 165), (x - 14, 305)], "#555"); s.a(x - 14, 305, x, 305)
    s.t(x - 20, 296, "op", 11, "end", fill=MUTE)
    s.t(x + 90, 190, f"thread {i}", 12, "middle", fill=MUTE)
    s.r(x, 200, 180, 50, "sto", f"Regs  R4={A[i]}  R5={B[i]}", 13)
    s.a(x + 50, 250, x + 50, 270); s.a(x + 130, 250, x + 130, 270); s.t(x + 56, 264, "rs", 11, fill=MUTE); s.t(x + 136, 264, "rt", 11, fill=MUTE)
    s.r(x, 270, 180, 70, "cmp", f"your ALU\n{A[i]} + {B[i]} = {A[i] + B[i]}", 15, True, sw=2.5)
    s.a(x + 90, 340, x + 90, 370)
    s.r(x, 370, 180, 40, "sto", f"R6 = {A[i] + B[i]}", 13)
    s.a(x + 90, 410, x + 90, 440)
    s.r(x, 440, 180, 40, "mem", f"LSU: C[{i}] = {A[i] + B[i]}", 13); s.a(x + 90, 480, x + 90, 520)
s.r(120, 520, 870, 70, "off", None)
s.t(140, 548, "Data memory after the whole run (Core 1 does threads 4-7 the same way):", 14)
s.t(140, 575, "C = 0  2  4  6  8  10  12  14", 16, bold=True)
s.t(32, 625, "Everything else on this page is built in later steps. The yellow boxes are the only ones this step asks for.", 14, fill=MUTE)
legend(s, 670)
s.save("alu-c.svg")

html = "".join(f'<h2 style="font:600 18px system-ui;margin:28px 0 8px">{n}</h2><img src="alu-{k}.svg" style="max-width:100%;border:1px solid #ddd">'
               for k, n in [("a", "A · Zoom in: GPU → core → your module"), ("b", "B · The finished module, port by port, with every test case"),
                            ("c", "C · Your ALU running matadd, one clock, four threads")])
(HERE / "compare.html").write_text(f'<!DOCTYPE html><html><body style="margin:24px;background:#fafafa">{html}</body></html>')
