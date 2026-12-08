"""PC part 3: BRnzp jumps to target when any flag it checks is on."""
import cocotb
from common import power_on
from helpers import read, tick

IN = ("enable", "execute", "update", "current_pc", "nzp_write_enable", "alu_nzp", "branch", "nzp", "target")


async def start(dut, saved):
    """Reset, then save `saved` as the flags (a CMP), so the branch has something to check."""
    await power_on(dut, IN, ("next_pc", "flags"))
    dut.enable.value = 1
    await tick(dut, update=1, nzp_write_enable=1, alu_nzp=saved)
    await tick(dut, update=0, nzp_write_enable=0, alu_nzp=0)


async def branch(dut, nzp, alu_nzp=0, is_branch=1):
    await tick(dut, execute=1, current_pc=10, branch=is_branch, nzp=nzp, target=3, alu_nzp=alu_nzp)
    return read(dut.next_pc, "next_pc")


@cocotb.test()
async def test_taken(dut):
    await start(dut, 0b100)
    got = await branch(dut, 0b100)
    assert got == 3, f"Flags 100 (rs < rt), BRn 3 at PC 10: should jump to 3, but next_pc = {got}"


@cocotb.test()
async def test_not_taken(dut):
    await start(dut, 0b001)
    got = await branch(dut, 0b100)
    assert got == 11, f"Flags 001 (rs > rt), BRn 3 at PC 10: n is off, so no jump: next_pc should be 11, but it's {got}"


@cocotb.test()
async def test_any_flag_is_enough(dut):
    await start(dut, 0b010)
    got = await branch(dut, 0b111)
    assert got == 3, (f"Flags 010, BRnzp 3 (nzp = 111): z is one of the flags it checks, so it jumps to 3. "
                      f"next_pc = {got}. Checking `flags == nzp` asks for all three at once; any one is enough.")


@cocotb.test()
async def test_only_branches_jump(dut):
    await start(dut, 0b100)
    got = await branch(dut, 0b100, is_branch=0)
    assert got == 11, (f"branch = 0 (an ADD, say) whose nzp bits happen to match the flags: no jump, next_pc "
                       f"should be 11, but it's {got}. Only a BRnzp jumps.")


@cocotb.test()
async def test_uses_saved_flags(dut):
    await start(dut, 0b001)
    got = await branch(dut, 0b100, alu_nzp=0b100)
    assert got == 11, (f"The saved flags are 001; the ALU's nzp right now is 100 (from whatever it's computing). "
                       f"BRn must check the saved flags, so no jump: next_pc should be 11, but it's {got}.")
