"""Unit tests for rtl/pc.sv: sequential flow, branches and NZP flags."""
import cocotb
from cocotb.clock import Clock
from cocotb.triggers import RisingEdge, ReadOnly

N, Z, P = 0b100, 0b010, 0b001


async def setup(dut):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    for s in ("execute", "update", "branch", "nzp", "target", "nzp_write_enable",
              "alu_out", "current_pc"):
        getattr(dut, s).value = 0
    dut.reset.value = 1
    dut.enable.value = 1
    await RisingEdge(dut.clk)
    dut.reset.value = 0
    return len(dut.next_pc)


async def strobe(dut, name):
    getattr(dut, name).value = 1
    await RisingEdge(dut.clk)
    await ReadOnly()
    await RisingEdge(dut.clk)
    getattr(dut, name).value = 0


async def execute(dut, pc, branch=0, nzp=0, target=0):
    dut.current_pc.value, dut.branch.value = pc, branch
    dut.nzp.value, dut.target.value = nzp, target
    await strobe(dut, "execute")
    return int(dut.next_pc.value)


async def set_flags(dut, flags):
    """Simulate a CMP's UPDATE stage writing the flags."""
    dut.alu_out.value, dut.nzp_write_enable.value = flags, 1
    await strobe(dut, "update")
    dut.nzp_write_enable.value = 0


@cocotb.test()
async def test_increment_and_wrap(dut):
    bits = await setup(dut)
    assert await execute(dut, 7) == 8
    assert await execute(dut, (1 << bits) - 1) == 0


@cocotb.test()
async def test_branch_conditions(dut):
    await setup(dut)
    for flags in (N, Z, P):
        await set_flags(dut, flags)
        for mask in range(8):
            got = await execute(dut, 10, branch=1, nzp=mask, target=50)
            exp = 50 if flags & mask else 11
            assert got == exp, f"flags={flags:03b} mask={mask:03b}: got {got}"


@cocotb.test()
async def test_no_branch_without_branch_flag(dut):
    await setup(dut)
    await set_flags(dut, Z)
    assert await execute(dut, 3, branch=0, nzp=0b111, target=50) == 4


@cocotb.test()
async def test_flags_only_written_by_cmp(dut):
    """UPDATE without nzp_write_enable must keep the old flags."""
    await setup(dut)
    await set_flags(dut, Z)
    dut.alu_out.value = N
    await strobe(dut, "update")
    assert await execute(dut, 3, branch=1, nzp=Z, target=20) == 20
