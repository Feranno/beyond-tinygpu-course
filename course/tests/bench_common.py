"""Shared by the step 13-16 tests, which run on a bench (tests/bench/bench_<step>.sv).

Parts 1 and 2 test your module on its own. Part 3 runs the ball, the kernel on the GPU card, on two
one-core GPUs side by side: "before" (the previous step's design) and "after" (with this step's
change), on memory that always answers in 10 clocks. Those are the rules the card's numbers were
measured with, on the repo's solutions/rtl, so the worked solutions here give exactly the card's numbers."""
import cocotb
from cocotb.clock import Clock
from cocotb.triggers import Combine, FallingEdge, RisingEdge, Timer

import isa
from gpu_common import kernel

# The card's clock counts for the ball (255 threads), one core, as measured on solutions/rtl.
CARD = {"tiny-gpu": 30849, "divergence": 31809, "cache": 15238, "pipeline": 9416, "warps": 4907}
SLACK = 0.10      # your design may schedule a clock differently: within 10% of the card counts


def quiet_gpus(dut):
    """Parts 1 and 2 test your module alone: keep the bench's two GPUs idle."""
    dut.run_start.value = 0
    dut.run_dcr_write_enable.value = 0
    dut.run_dcr_write_data.value = 0


async def start_alone(dut, **inputs):
    """Zero the module's inputs, start the clock, reset for one tick."""
    quiet_gpus(dut)
    for k, v in inputs.items():
        getattr(dut, k).value = v
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    dut.reset.value = 1
    await RisingEdge(dut.clk)
    await FallingEdge(dut.clk)
    dut.reset.value = 0


async def measure(dut, name="ball", data=(), threads=255, max_cycles=60000):
    """Run a kernel on both GPUs at once. Returns {"before"/"after": {"cycles", "out", "wrong"}, "want"}."""
    program = kernel(name)
    want = isa.run(program, data, threads)
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    quiet_gpus(dut)
    dut.reset.value = 1
    for side in ("before", "after"):
        m = getattr(dut, f"{side}_mem")
        for i in range(256):
            m.pmem[i].value = program[i] if i < len(program) else 0
            m.dmem[i].value = data[i] if i < len(data) else 0
    for _ in range(3):
        await FallingEdge(dut.clk)
    dut.reset.value = 0
    await FallingEdge(dut.clk)
    dut.run_dcr_write_enable.value, dut.run_dcr_write_data.value = 1, threads
    await FallingEdge(dut.clk)
    dut.run_dcr_write_enable.value = 0
    dut.run_start.value = 1

    async def finish(side):
        await RisingEdge(getattr(dut, f"{side}_done"))
    waiting = Combine(cocotb.start_soon(finish("before")), cocotb.start_soon(finish("after")))
    timeout = Timer(10 * max_cycles, unit="ns")
    from cocotb.triggers import First
    if await First(waiting, timeout) is timeout:
        late = [s for s in ("before", "after") if not int(getattr(dut, f"{s}_done").value)]
        raise AssertionError(f"`done` never went to 1 on the {' and '.join(late)} GPU in {max_cycles} clock cycles. "
                             f"Something is stuck: a stage waiting for a ready that never comes, or a block that never finishes.")
    await FallingEdge(dut.clk)
    r = {"want": want}
    for side in ("before", "after"):
        m = getattr(dut, f"{side}_mem")
        out = [int(m.dmem[i].value) if m.dmem[i].value.is_resolvable else -1 for i in range(256)]
        r[side] = {"cycles": int(getattr(dut, f"{side}_cycles").value), "out": out,
                   "wrong": sum(o != w for o, w in zip(out, want))}
    return r


def report(dut, r, before_name, after_name):
    b, a = r["before"], r["after"]
    change = (a["cycles"] - b["cycles"]) * 100 / b["cycles"]
    dut._log.info(f"MEASURED the ball, 255 threads, one core: {before_name} {b['cycles']:,} clock cycles "
                  f"({b['wrong']} wrong pixels), {after_name} {a['cycles']:,} ({a['wrong']} wrong), {change:+.0f}%. "
                  f"The card: {CARD[before_name]:,} -> {CARD[after_name]:,}.")


def check_close(after_cycles, step):
    target = CARD[step]
    assert after_cycles <= target * (1 + SLACK), (
        f"Your GPU took {after_cycles:,} clock cycles on the ball; the worked solution takes {target:,}, the number "
        f"on the card. More than {SLACK:.0%} over means a clock is lost somewhere in every instruction or every fetch.")
