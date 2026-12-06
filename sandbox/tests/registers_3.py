"""Registers part 3: R13 = %blockIdx, R14 = %blockDim, R15 = %threadIdx, read-only."""
import cocotb
from helpers import need, read, start_clock, tick

WHO = {"block_idx": 1, "block_dim": 4, "thread_idx": 2}


async def power_on(dut):
    need(dut, "clk", "reset", "write_en", "rd", "write_data", "rs", "rt", "rs_data", "rt_data",
         "block_idx", "block_dim", "thread_idx")
    for k, v in WHO.items():
        getattr(dut, k).value = v
    dut.rs.value = dut.rt.value = dut.rd.value = 0
    await start_clock(dut)
    await tick(dut, reset=1, write_en=0, write_data=0)
    await tick(dut, reset=0)


async def reg(dut, i):
    await tick(dut, write_en=0, rs=i, rt=0)
    return read(dut.rs_data, "rs_data")


@cocotb.test()
async def test_special_registers(dut):
    await power_on(dut)
    for i, name in [(13, "block_idx"), (14, "block_dim"), (15, "thread_idx")]:
        got = await reg(dut, i)
        assert got == WHO[name], (f"R{i} should read %{name.replace('_i', 'I').replace('_d', 'D')} = {WHO[name]} "
                                  f"(from the `{name}` input), but it reads {got}")


@cocotb.test()
async def test_special_registers_are_read_only(dut):
    await power_on(dut)
    for i in (13, 14, 15):
        await tick(dut, write_en=1, rd=i, write_data=99)
    for i, name in [(13, "block_idx"), (14, "block_dim"), (15, "thread_idx")]:
        got = await reg(dut, i)
        assert got == WHO[name], f"After a write of 99 to R{i}, it should still read {WHO[name]} (`{name}`), but it reads {got}. R13 to R15 ignore writes."


@cocotb.test()
async def test_r12_is_still_yours(dut):
    """The last normal register. Catches an off-by-one in the read-only check."""
    await power_on(dut)
    await tick(dut, write_en=1, rd=12, write_data=77)
    got = await reg(dut, 12)
    assert got == 77, f"R12 is a normal register: writing 77 should stick, but it reads {got}"
