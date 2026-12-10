"""Registers part 1: one register (R0) with clk, reset, write_en, write_data and rs_data."""
import cocotb
from helpers import need, read, start_clock, tick

PINS = ("clk", "reset", "write_en", "rd", "write_data", "rs", "rs_data")


async def power_on(dut):
    need(dut, *PINS)
    for name in ("rt", "block_idx", "block_dim", "thread_idx"):   # ports later parts add
        if hasattr(dut, name):
            getattr(dut, name).value = 0
    dut.rd.value = 0
    dut.rs.value = 0
    await start_clock(dut)
    await tick(dut, reset=1, write_en=0, write_data=0)
    await tick(dut, reset=0)


def r0(dut):
    return read(dut.rs_data, "rs_data")


@cocotb.test()
async def test_reset_clears(dut):
    await power_on(dut)
    assert r0(dut) == 0, f"After reset, R0 should be 0, but rs_data shows {r0(dut)}"


@cocotb.test()
async def test_write_then_hold(dut):
    await power_on(dut)
    await tick(dut, write_en=1, write_data=42)
    assert r0(dut) == 42, f"After a clock tick with write_en = 1 and write_data = 42, R0 should be 42, but it's {r0(dut)}"
    await tick(dut, write_en=0, write_data=99)
    assert r0(dut) == 42, (f"With write_en = 0 the register must keep its number. It should still be 42, "
                           f"but it's {r0(dut)}. Does your write check write_en?")


@cocotb.test()
async def test_reset_wins(dut):
    await power_on(dut)
    await tick(dut, write_en=1, write_data=42)
    await tick(dut, reset=1, write_en=1, write_data=7)
    assert r0(dut) == 0, (f"reset = 1 and write_en = 1 on the same tick: reset must win and give 0, "
                          f"but R0 is {r0(dut)}. Is the write in an `else` after the reset?")
