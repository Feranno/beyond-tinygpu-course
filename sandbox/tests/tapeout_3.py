"""Tapeout part 3: stores, and the whole of matadd through 24 pins."""
import random

import cocotb
from helpers import need
from tt_host import Host, matadd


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
