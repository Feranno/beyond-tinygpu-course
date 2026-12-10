"""Registers part 2: R0 to R12, written by rd, read by rs and rt at the same time."""
import cocotb
from helpers import need, read, start_clock, tick


async def power_on(dut):
    need(dut, "clk", "reset", "write_en", "rd", "write_data", "rs", "rt", "rs_data", "rt_data")
    for name in ("block_idx", "block_dim", "thread_idx"):
        if hasattr(dut, name):
            getattr(dut, name).value = 0
    dut.rs.value = dut.rt.value = dut.rd.value = 0
    await start_clock(dut)
    await tick(dut, reset=1, write_en=0, write_data=0)
    await tick(dut, reset=0)


async def look(dut, rs, rt):
    await tick(dut, write_en=0, rs=rs, rt=rt)
    return read(dut.rs_data, "rs_data"), read(dut.rt_data, "rt_data")


@cocotb.test()
async def test_each_box_keeps_its_own_number(dut):
    await power_on(dut)
    for i in range(13):
        await tick(dut, write_en=1, rd=i, write_data=10 * i + 1)
    for i in range(13):
        a, _ = await look(dut, i, 0)
        assert a == 10 * i + 1, f"R{i} should hold {10 * i + 1}, but rs_data shows {a} with rs = {i}"


@cocotb.test()
async def test_two_reads_at_once(dut):
    await power_on(dut)
    await tick(dut, write_en=1, rd=3, write_data=7)
    await tick(dut, write_en=1, rd=8, write_data=50)
    a, b = await look(dut, 3, 8)
    assert (a, b) == (7, 50), f"rs = 3 and rt = 8 should show 7 and 50, but show {a} and {b}"
    a, b = await look(dut, 8, 3)
    assert (a, b) == (50, 7), f"rs = 8 and rt = 3 should show 50 and 7, but show {a} and {b}"
    a, b = await look(dut, 3, 3)
    assert (a, b) == (7, 7), f"rs and rt can both point at R3; both should show 7, but show {a} and {b}"


@cocotb.test()
async def test_write_touches_only_rd(dut):
    await power_on(dut)
    await tick(dut, write_en=1, rd=4, write_data=44)
    await tick(dut, write_en=1, rd=5, write_data=55)
    a, b = await look(dut, 4, 5)
    assert a == 44, f"Writing R5 changed R4 to {a}. Only the box named by rd may change."
    assert b == 55


@cocotb.test()
async def test_reset_clears_all(dut):
    await power_on(dut)
    for i in range(13):
        await tick(dut, write_en=1, rd=i, write_data=200)
    await tick(dut, reset=1, write_en=0)
    await tick(dut, reset=0)
    for i in range(13):
        a, _ = await look(dut, i, 0)
        assert a == 0, f"After reset R{i} should be 0, but it's {a}. Reset has to clear every box."
