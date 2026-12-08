"""Tapeout part 3: stores, and the whole of matadd through 24 pins."""
import random

import cocotb
from helpers import need
from tt_host import Host, matadd, threshold


@cocotb.test()
async def test_matadd_through_the_pins(dut):
    need(dut, "uo_out", "uio_out", "ui_in", "uio_in")
    rng = random.Random(17)
    a = [rng.randrange(128) for _ in range(8)]
    b = [rng.randrange(128) for _ in range(8)]
    h = Host(dut, matadd(), a + b)
    await h.reset()
    await h.run(threads=8)
    want = [x + y for x, y in zip(a, b)]
    assert h.data[16:24] == want, f"C should be {want}, but the host's memory holds {h.data[16:24]}."
    assert h.writes == 8, f"matadd stores 8 numbers, but the host saw {h.writes} stores."
    dut._log.info(f"matadd through the pins: {h.fetches} instruction fetches, {h.reads} loads, {h.writes} stores")


@cocotb.test()
async def test_threshold_diverges(dut):
    """Four blocks of 4 threads, each with pixels on both sides of 128: every thread must take its own
    side of the branch, which needs your per-thread PCs from step 13 to survive the trip to the chip."""
    need(dut, "uo_out", "uio_out", "ui_in", "uio_in")
    pixels = [10, 200, 127, 128, 255, 0, 130, 90, 140, 60, 129, 3, 250, 126, 77, 180]
    h = Host(dut, threshold(), pixels)
    await h.reset()
    await h.run(threads=16)
    want = [255 if p >= 128 else 0 for p in pixels]
    wrong = [i for i in range(16) if h.data[i] != want[i]]
    assert not wrong, (f"Pixels {wrong} came out wrong: {[h.data[i] for i in wrong]} instead of "
                       f"{[want[i] for i in wrong]}. If they're all on one side of the branch, a warp "
                       f"followed one PC for every thread: check that your step 13 divergence is in the core.")
    dut._log.info(f"threshold through the pins: {h.fetches} instruction fetches, {h.writes} stores")
