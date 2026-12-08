"""Dispatcher part 2: more blocks than cores. A core that finishes gets the next block, after a reset."""
import cocotb
from dispatch_common import Cores


@cocotb.test()
async def test_four_blocks_on_two_cores(dut):
    assert hasattr(dut, "core_reset"), "Your module has no port called `core_reset`. Part 2 adds it."
    cores = Cores(dut, clocks_per_block=(5, 12))
    await cores.run(16)
    assert cores.blocks() == [0, 1, 2, 3], (f"16 threads = blocks 0, 1, 2, 3, each run exactly once. "
                                            f"Blocks started: {cores.blocks()}")
    assert cores.reset_between and all(n >= 1 for _, n in cores.reset_between), (
        "Before a core starts its next block, hold it in reset (core_reset = 1) for at least one clock, so it "
        "starts clean: registers, PC and scheduler back to 0. " + str(cores.reset_between))
    on_core0 = [b for c, b, _, _ in cores.started if c == 0]
    assert len(on_core0) >= 2, (f"Core 0 finishes first (5 clocks per block against 12), so it should take more "
                                f"than one block. It ran: {on_core0}. Give the next block to whichever core is free.")


@cocotb.test()
async def test_three_blocks(dut):
    cores = Cores(dut)
    await cores.run(12)
    assert cores.blocks() == [0, 1, 2], f"12 threads = blocks 0, 1, 2. Started: {cores.blocks()}"
