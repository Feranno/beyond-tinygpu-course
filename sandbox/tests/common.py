"""Shared by the tests from step 4 on: start a clocked module with every input at 0."""
from helpers import need, start_clock, tick


async def power_on(dut, inputs, outputs=()):
    """Check the ports exist, zero every input this part (or a later one) uses, reset for one tick."""
    need(dut, "clk", "reset", *inputs, *outputs)
    for name in inputs:
        getattr(dut, name).value = 0
    await start_clock(dut)
    await tick(dut, reset=1)
    await tick(dut, reset=0)


def zero_if_there(dut, *names):
    """Inputs that later parts add: hold them at 0 so an earlier part's test still works."""
    for n in names:
        if hasattr(dut, n):
            getattr(dut, n).value = 0
