"""Whole-GPU tests: assemble a kernel, load memories, launch, check results.

Needs every exercise finished (registers, LSU, scheduler, dispatcher).
Prints the cycle count of each run.
"""
import random
import sys
from pathlib import Path

import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, ReadOnly, RisingEdge

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "asm"))
from assembler import assemble  # noqa: E402
from memory_model import Memory  # noqa: E402

KERNELS = Path(__file__).resolve().parent.parent / "kernels"


async def launch(dut, program, data, threads, seed=0, max_latency=3, max_cycles=20000):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    prog = Memory(dut, "program_mem", 256, 16, 8, writable=False,
                  max_latency=max_latency, seed=seed, init=program)
    mem = Memory(dut, "data_mem", 256, 8, 8, writable=True,
                 max_latency=max_latency, seed=seed + 1, init=data)
    prog.drive_idle()
    mem.drive_idle()
    dut.reset.value, dut.start.value = 1, 0
    dut.dcr_write_enable.value, dut.dcr_write_data.value = 0, 0
    await RisingEdge(dut.clk)
    await RisingEdge(dut.clk)
    await FallingEdge(dut.clk)
    dut.reset.value = 0
    cocotb.start_soon(prog.run())
    cocotb.start_soon(mem.run())

    dut.dcr_write_enable.value, dut.dcr_write_data.value = 1, threads
    await FallingEdge(dut.clk)
    dut.dcr_write_enable.value = 0
    dut.start.value = 1
    for cycle in range(1, max_cycles + 1):
        await RisingEdge(dut.clk)
        await ReadOnly()
        if int(dut.done.value):
            dut._log.info(f"{threads} threads finished in {cycle} cycles "
                          f"({prog.reads} instruction fetches, {mem.reads} loads, {mem.writes} stores, seed {seed})")
            return mem, cycle
    raise AssertionError(f"done never went high in {max_cycles} cycles")


@cocotb.test()
async def test_matadd(dut):
    rng = random.Random(10)
    a = [rng.randrange(128) for _ in range(8)]
    b = [rng.randrange(128) for _ in range(8)]
    program = assemble((KERNELS / "matadd.asm").read_text())
    mem, _ = await launch(dut, program, a + b, threads=8, seed=10)
    assert mem.data[16:24] == [x + y for x, y in zip(a, b)], f"C = {mem.data[16:24]}"


@cocotb.test()
async def test_partial_block(dut):
    """6 threads: the second block has only 2, so C[6] and C[7] stay untouched."""
    a, b = list(range(1, 9)), [10] * 8
    program = assemble((KERNELS / "matadd.asm").read_text())
    mem, _ = await launch(dut, program, a + b, threads=6, seed=11)
    assert mem.data[16:22] == [x + 10 for x in a[:6]]
    assert mem.data[22:24] == [0, 0], "lanes beyond the thread count must not store"


@cocotb.test()
async def test_loop_kernel(dut):
    """A kernel with CMP and a backwards branch, 10 threads over 3 blocks."""
    rng = random.Random(12)
    a = [rng.randrange(80) for _ in range(10)]
    program = assemble((KERNELS / "times3_loop.asm").read_text())
    mem, _ = await launch(dut, program, a, threads=10, seed=12, max_latency=6)
    assert mem.data[16:26] == [3 * x for x in a], f"C = {mem.data[16:26]}"
