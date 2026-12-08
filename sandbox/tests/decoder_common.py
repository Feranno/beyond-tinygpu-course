"""Shared by the decoder tests. Parts 1 and 2 are plain wires; part 3 adds a clock.
These helpers work either way, so every run can check the earlier parts again."""
from helpers import need, read, settle, start_clock, tick

FIELDS = ("rd_addr", "rs_addr", "rt_addr", "immediate", "nzp")
CONTROL = ("reg_write_enable", "reg_src", "mem_read_enable", "mem_write_enable",
           "nzp_write_enable", "alu_op", "branch", "ret")


async def power_on(dut, *outputs):
    need(dut, "instruction", *outputs)
    dut.instruction.value = 0
    if hasattr(dut, "clk"):
        need(dut, "reset", "decode")
        await start_clock(dut)
        await tick(dut, reset=1, decode=0)
        await tick(dut, reset=0)


async def decode_one(dut, word):
    """Show the decoder one instruction and let it finish."""
    if hasattr(dut, "clk"):
        await tick(dut, instruction=word, decode=1)
    else:
        await settle(dut, instruction=word)


def outs(dut, names):
    return {n: read(getattr(dut, n), n) for n in names}
