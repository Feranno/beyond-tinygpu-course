"""Shared by the warps tests: run two blocks at once on your warps module, alone on the bench."""
import cocotb
from bench_common import quiet_gpus
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, ReadOnly, RisingEdge
from helpers import need
from memory import Memory, _set_bits


async def run_warps(dut, program, data, blocks=(0, 1), threads=(4, 4), seed=0, max_latency=3, max_cycles=5000,
                    delay=0):
    """Warp w runs block blocks[w] with threads[w] threads (None = not started). Warp 1 starts `delay` clocks late.
    Returns (data memory, cycles, clocks with both warps in EXECUTE, clocks with each warp in EXECUTE)."""
    need(dut, "clk", "reset", "warp_reset", "start", "done", "block_id", "thread_count", "in_execute", "hits")
    quiet_gpus(dut)
    tasks = [cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())]
    prog = Memory(dut, "program_mem", 256, 16, 8, writable=False, max_latency=max_latency, seed=seed, init=program)
    mem = Memory(dut, "data_mem", 256, 8, 8, writable=True, max_latency=max_latency, seed=seed + 1, init=data)
    prog.drive_idle()
    mem.drive_idle()
    used = [w for w in range(2) if blocks[w] is not None]
    dut.reset.value, dut.start.value, dut.warp_reset.value = 1, 0, 0
    dut.block_id.value = _set_bits([b or 0 for b in blocks], 8)
    dut.thread_count.value = _set_bits([t or 0 for t in threads], 3)
    await RisingEdge(dut.clk)
    await RisingEdge(dut.clk)
    await FallingEdge(dut.clk)
    dut.reset.value = 0
    tasks += [cocotb.start_soon(prog.run()), cocotb.start_soon(mem.run())]
    want_start = [1 if w in used else 0 for w in range(2)]
    both, each = 0, [0, 0]
    for cycle in range(1, max_cycles + 1):
        dut.start.value = _set_bits([want_start[0], want_start[1] if cycle > delay else 0], 1)
        await RisingEdge(dut.clk)
        await ReadOnly()
        ex = dut.in_execute.value
        if ex.is_resolvable:
            ex = int(ex)
            both += ex == 3
            each[0] += ex & 1
            each[1] += (ex >> 1) & 1
        d = dut.done.value
        if d.is_resolvable and all((int(d) >> w) & 1 for w in used):
            await FallingEdge(dut.clk)
            dut.start.value = 0
            for task in tasks:              # so the next run starts with its own clock and memories
                task.cancel()
            mem.program = prog              # so a test can count trips to program memory
            return mem, cycle, both, each
        await FallingEdge(dut.clk)
    raise AssertionError(f"`done` never went to 1 for warp(s) {used} in {max_cycles} clock cycles.")
