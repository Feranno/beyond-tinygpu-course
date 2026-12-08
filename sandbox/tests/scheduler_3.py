"""Scheduler part 3: RET finishes the block."""
import cocotb
from common import power_on
from helpers import read, tick


@cocotb.test()
async def test_ret_finishes(dut):
    await power_on(dut, ("start", "fetcher_state", "next_pc", "lsu_busy", "decoded_ret"),
                   ("core_state", "current_pc", "done"))
    await tick(dut, start=1, next_pc=5)
    await tick(dut, fetcher_state=2)
    for _ in range(4):
        await tick(dut, fetcher_state=0, decoded_ret=1)    # DECODE .. EXECUTE of a RET
        assert read(dut.done, "done") == 0, "done went to 1 before UPDATE of the RET"
    await tick(dut)                                        # UPDATE
    got = (read(dut.core_state, "core_state"), read(dut.done, "done"), read(dut.current_pc, "current_pc"))
    assert got == (7, 1, 0), (f"After UPDATE of a RET: core_state 7 (DONE), done 1, current_pc unchanged (0); got "
                              f"core_state {got[0]}, done {got[1]}, current_pc {got[2]}")
    for _ in range(3):
        await tick(dut, decoded_ret=0, fetcher_state=2)
    got = (read(dut.core_state, "core_state"), read(dut.done, "done"))
    assert got == (7, 1), f"DONE is the end: it stays until reset. Got core_state {got[0]}, done {got[1]}"
    await tick(dut, reset=1)
    got = (read(dut.core_state, "core_state"), read(dut.done, "done"))
    assert got == (0, 0), f"Reset: core_state 0 and done 0, got {got}"
