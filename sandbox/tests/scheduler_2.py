"""Scheduler part 2: stay in WAIT while any thread's LSU is busy."""
import cocotb
from common import power_on, zero_if_there
from helpers import read, tick


@cocotb.test()
async def test_wait_for_every_lsu(dut):
    zero_if_there(dut, "decoded_ret")
    await power_on(dut, ("start", "fetcher_state", "next_pc", "lsu_busy"), ("core_state", "current_pc"))
    await tick(dut, start=1)
    await tick(dut, fetcher_state=2)
    await tick(dut, fetcher_state=0)                    # DECODE -> REQUEST
    await tick(dut, lsu_busy=0b1111)                    # REQUEST -> WAIT
    for busy in (0b1111, 0b0100, 0b1000, 0b0001):
        await tick(dut, lsu_busy=busy)
        got = read(dut.core_state, "core_state")
        assert got == 4, (f"lsu_busy = {busy:04b}: thread(s) still waiting on memory, so stay in WAIT (4), "
                          f"but core_state = {got}. Every bit has to be 0 before EXECUTE.")
    await tick(dut, lsu_busy=0)
    got = read(dut.core_state, "core_state")
    assert got == 5, f"lsu_busy = 0000: every LSU is done, so EXECUTE (5), but core_state = {got}"
