"""Records the clock strips for the step 13-16 pictures from the RTL, not from a model.

Runs the ball on a step's bench (the same one its last test measures: a one-core GPU built from the
step before next to one built from this step), samples every clock, and merges the result into
traces.json. Run it from sandbox/ for each step, then python3 guide/end/gen.py:

  for t in divergence cache pipeline warps; do
    PYTHONPATH=guide/end make sim SRC=solutions TASK=$t TESTS=trace_rtl
  done
"""
import json
from pathlib import Path

import cocotb
from cocotb.triggers import ReadOnly, RisingEdge

from bench_common import kernel, measure

HERE = Path(__file__).parent
OUT = HERE / "traces.json"
STAGE = {1: "F", 2: "D", 3: "R", 4: "W", 5: "E", 6: "U"}
MATH = {0b0010, 0b0011, 0b0100, 0b0101, 0b0110}       # CMP ADD SUB MUL DIV: the ALUs compute
SRC = (Path(__file__).resolve().parents[2] / "tests" / "kernels" / "ball.asm").read_text()
TEXT = [l.split(";")[0].strip() for l in SRC.splitlines()]
TEXT = [t.split(":", 1)[1].strip() if ":" in t else t for t in TEXT if t and not t.endswith(":")]


def val(h, default=0):
    v = h.value
    return int(v) if v.is_resolvable else default


def warps_of(core):
    """Handles for each warp's stage, pc, active lanes and fetch-ahead, whatever the core type."""
    if hasattr(core, "warp"):
        return [core.warp[w] for w in range(2)]
    return [core]


def sample(core, gpu, program, two):
    out = []
    for w, h in enumerate(warps_of(core)):
        st, pc = val(h.core_state), val(h.current_pc)
        if hasattr(h, "active"):
            act = val(h.active)
        else:                                          # tiny-gpu's core: every lane in the block runs
            act = (1 << val(core.thread_count)) - 1
        pf = (val(h.pf_state), val(h.pf_pc)) if hasattr(h, "pf_state") else (0, 0)
        blk = val(core.block_id)
        if two:
            blk = (blk >> (8 * w)) & 0xFF
        out.append((st, pc, act, pf[0], pf[1], blk))
    return val(gpu.cycles), out


def letter(st, pc, program):
    L = STAGE.get(st)
    if L == "E" and (program[pc] >> 12) not in MATH:
        L = "e"
    return L


def segs(letters):
    """[(clock, letter or None)] -> [[start, length, letter]], consecutive clocks merged."""
    out = []
    for c, L in letters:
        if L is None:
            continue
        if out and out[-1][2] == L and out[-1][0] + out[-1][1] == c:
            out[-1][1] += 1
        else:
            out.append([c, 1, L])
    return out


def instruction_rows(trace, program, frm, n):
    """One row per instruction run, as in a pipeline diagram: each clock's stage on the row of the pc it serves."""
    rows = []
    for c, ws in trace:
        if not frm <= c < frm + n:
            continue
        st, pc, act, pfs, pfpc, blk = ws[0]
        events = []
        if pfs == 1:
            events.append(("F", pfpc))
        if st in STAGE and not (st == 1 and pfs == 1 and pfpc == pc):
            events.append((letter(st, pc, program), pc))
        for L, p in events:
            row = next((r for r in rows if r["pc"] == p and not r["closed"]), None)
            if row is None:
                row = {"pc": p, "closed": False, "l": []}
                rows.append(row)
            row["l"].append((c - frm, L))
            if L == "U":
                row["closed"] = True
    return [{"name": TEXT[r["pc"]], "segs": segs(r["l"])} for r in rows]


def busy(trace, program):
    lanes = 0
    for c, ws in trace:
        for st, pc, act, *_ in ws:
            if st == 5 and (program[pc] >> 12) in MATH:
                lanes += bin(act).count("1")
    return round(100 * lanes / (4 * max(c for c, _ in trace)), 1)


def first_run(trace, pc, after):
    """Clock where the first run of `pc` at or after clock `after` starts (its fetch)."""
    prev = None
    for c, ws in trace:
        st, p = ws[0][0], ws[0][1]
        if c >= after and st in STAGE and p == pc and (prev is None or prev != pc):
            return c
        if st in STAGE:
            prev = p
    raise ValueError(f"pc {pc} never runs after clock {after}")


@cocotb.test()
async def trace_rtl(dut):
    step = dut._name.replace("bench_", "")
    program = kernel("ball")
    two = step == "warps"
    traces = {"before": [], "after": []}

    async def recorder():
        while True:
            await RisingEdge(dut.clk)
            await ReadOnly()
            for side in traces:
                gpu = getattr(dut, f"{side}_gpu")
                c, ws = sample(gpu.core_inst, gpu, program, two and side == "after")
                if c and (not traces[side] or traces[side][-1][0] != c):
                    traces[side].append((c, ws))
    cocotb.start_soon(recorder())
    r = await measure(dut, "ball")
    data = json.loads(OUT.read_text()) if OUT.exists() else {}
    data["src"] = TEXT
    side = {s: {"clocks": r[s]["cycles"], "busy": busy(traces[s], program)} for s in traces}
    rtl = "RTL: sandbox/solutions on tests/bench, one core, the ball (255 threads), memory that answers in 10 clocks"

    if step in ("cache", "pipeline"):
        # The same instruction in both: MUL R3, R2, R1 (pc 4) in the first block after clock 600,
        # by then the cache holds the whole kernel.
        n = 48
        for s in traces:
            frm = first_run(traces[s], 4, 600)
            side[s].update({"from": frm, "rows": instruction_rows(traces[s], program, frm, n)})
    elif step == "warps":
        n, frm = 60, 1000
        for s in traces:
            rows, alu = [], []
            nw = len(traces[s][0][1])
            for w in range(nw):
                rows.append({"name": f"warp {w}", "segs": segs(
                    [(c - frm, letter(ws[w][0], ws[w][1], program)) for c, ws in traces[s] if frm <= c < frm + n])})
            for c, ws in traces[s]:
                if frm <= c < frm + n and any(st == 5 and (program[pc] >> 12) in MATH for st, pc, *_ in ws):
                    alu.append((c - frm, "E"))
            rows.append({"name": "ALUs compute", "segs": segs(alu)})
            side[s].update({"from": frm, "rows": rows})
    elif step == "divergence":
        ref = r["want"]
        wrong = [i for i in range(256) if r["before"]["out"][i] != ref[i]]
        blk = min({i // 4 for i in wrong if i // 4 * 4 + 4 <= 255})
        wrong_lanes = [i - blk * 4 for i in wrong if i // 4 == blk]
        for s in traces:
            tr = [(c, ws) for c, ws in traces[s] if ws[0][5] == blk]
            frm = first_run(tr, 18, 0) - 2                  # just before BRzp
            end = max(c for c, ws in tr if ws[0][0] in STAGE) + 1
            rows = []
            for lane in range(4):
                lab = []
                for c, ws in tr:
                    st, pc, act = ws[0][:3]
                    if frm <= c < end and st in STAGE:
                        lab.append((c - frm, TEXT[pc] if act >> lane & 1 else "masked"))
                rows.append({"name": f"lane {lane} (pixel {blk * 4 + lane})", "segs": segs(lab)})
            side[s].update({"from": frm, "n": end - frm, "rows": rows, "mem": r[s]["out"], "wrong": r[s]["wrong"]})
        data["divergence"] = {"before": side["before"], "after": side["after"], "ref": ref, "block": blk,
                              "wrongLanes": wrong_lanes}
    if step != "divergence":
        data[step] = {"before": side["before"], "after": side["after"]}
    data["rtl"] = rtl
    OUT.write_text(json.dumps(data))
    dut._log.info(f"{step}: {side['before']['clocks']} -> {side['after']['clocks']} clocks, "
                  f"ALUs busy {side['before']['busy']}% -> {side['after']['busy']}%")
