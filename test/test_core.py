"""One core on its own: run one block of a kernel against Python memories.

Needs exercises 1 to 3 (registers, LSU, scheduler).
"""
import sys
from pathlib import Path

import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, ReadOnly, RisingEdge

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "asm"))
from assembler import assemble  # noqa: E402
from memory_model import Memory  # noqa: E402

KERNELS = Path(__file__).resolve().parent.parent / "kernels"


async def run_block(dut, program, data, block_id, thread_count, seed=0):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    prog = Memory(dut, "program_mem", 256, 16, 8, writable=False, seed=seed, init=program)
    mem = Memory(dut, "data_mem", 256, 8, 8, writable=True, seed=seed + 1, init=data)
    prog.drive_idle()
    mem.drive_idle()
    dut.reset.value, dut.start.value = 1, 0
    dut.block_id.value, dut.thread_count.value = block_id, thread_count
    await RisingEdge(dut.clk)
    await FallingEdge(dut.clk)
    dut.reset.value = 0
    cocotb.start_soon(prog.run())
    cocotb.start_soon(mem.run())
    dut.start.value = 1
    for cycle in range(1, 5000):
        await RisingEdge(dut.clk)
        await ReadOnly()
        if int(dut.done.value):
            dut._log.info(f"block {block_id} ({thread_count} threads) done in {cycle} cycles")
            return mem
    raise AssertionError("done never went high")


@cocotb.test()
async def test_one_full_block(dut):
    """Block 1 of matadd: threads 4..7."""
    a, b = list(range(10, 18)), list(range(100, 108))
    mem = await run_block(dut, assemble((KERNELS / "matadd.asm").read_text()), a + b,
                          block_id=1, thread_count=4, seed=1)
    assert mem.data[20:24] == [a[i] + b[i] for i in range(4, 8)]
    assert mem.data[16:20] == [0] * 4, "block 1 must not touch block 0's results"


@cocotb.test()
async def test_inactive_lanes_do_nothing(dut):
    """thread_count = 3: lane 3 is switched off and stores nothing."""
    a, b = list(range(1, 9)), [5] * 8
    mem = await run_block(dut, assemble((KERNELS / "matadd.asm").read_text()), a + b,
                          block_id=0, thread_count=3, seed=2)
    assert mem.data[16:19] == [6, 7, 8]
    assert mem.data[19] == 0 and mem.writes == 3
