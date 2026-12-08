"""Dispatcher part 1: one block per core, and done when they're all finished."""
import cocotb
from dispatch_common import Cores


@cocotb.test()
async def test_two_blocks_two_cores(dut):
    cores = Cores(dut)
    await cores.run(8)
    got = sorted((c, b) for c, b, _, _ in cores.started)
    assert got == [(0, 0), (1, 1)], (f"8 threads = 2 blocks of 4: core 0 runs block 0, core 1 runs block 1. "
                                     f"Got: {got} as (core, block).")
    last = max(t for *_, t in cores.started) + max(cores.length) - 1
    assert cores.finish_clock >= last, (f"done went to 1 at clock {cores.finish_clock}, before every core had "
                                        f"finished (core 1 finished at clock {last}).")


@cocotb.test()
async def test_one_block(dut):
    cores = Cores(dut)
    await cores.run(4)
    assert cores.blocks() == [0], (f"4 threads = 1 block: only block 0 should start, but blocks started: "
                                   f"{cores.blocks()}")
