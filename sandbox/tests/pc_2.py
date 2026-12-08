"""PC part 2: save the ALU's nzp flags in UPDATE of a CMP."""
import cocotb
from common import power_on, zero_if_there
from helpers import read, tick

IN = ("enable", "execute", "update", "current_pc", "nzp_write_enable", "alu_nzp")


async def start(dut):
    zero_if_there(dut, "branch", "nzp", "target")
    await power_on(dut, IN, ("next_pc", "flags"))
    dut.enable.value = 1


def flags(dut):
    return read(dut.flags, "flags")


@cocotb.test()
async def test_cmp_saves_flags_in_update(dut):
    await start(dut)
    assert flags(dut) == 0, f"After reset the flags should be 000, but they're {flags(dut):03b}"
    await tick(dut, update=1, nzp_write_enable=1, alu_nzp=0b100)
    assert flags(dut) == 0b100, f"UPDATE of a CMP with alu_nzp = 100 should save 100, but flags = {flags(dut):03b}"


@cocotb.test()
async def test_other_instructions_keep_flags(dut):
    await start(dut)
    await tick(dut, update=1, nzp_write_enable=1, alu_nzp=0b010)
    await tick(dut, update=1, nzp_write_enable=0, alu_nzp=0b001)
    assert flags(dut) == 0b010, (f"UPDATE of an instruction that isn't CMP (nzp_write_enable = 0) changed the flags "
                                 f"to {flags(dut):03b}. Only CMP saves them; an ADD between CMP and BRn must not.")


@cocotb.test()
async def test_only_in_update(dut):
    await start(dut)
    await tick(dut, update=1, nzp_write_enable=1, alu_nzp=0b010)
    await tick(dut, execute=1, update=0, nzp_write_enable=1, alu_nzp=0b001)
    assert flags(dut) == 0b010, (f"With nzp_write_enable = 1 but in EXECUTE, not UPDATE, the flags changed to "
                                 f"{flags(dut):03b}. Save them only when update = 1.")


@cocotb.test()
async def test_switched_off_thread_keeps_flags(dut):
    await start(dut)
    await tick(dut, update=1, nzp_write_enable=1, alu_nzp=0b010)
    await tick(dut, enable=0, update=1, nzp_write_enable=1, alu_nzp=0b100)
    assert flags(dut) == 0b010, f"With enable = 0 the flags changed to {flags(dut):03b}. A switched-off thread changes nothing."
