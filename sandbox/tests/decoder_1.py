"""Decoder part 1: cut the 16-bit instruction into rd, rs, rt, immediate and nzp."""
import cocotb
from decoder_common import FIELDS, decode_one, outs, power_on


async def check(dut, word, asm, **want):
    await decode_one(dut, word)
    got = outs(dut, want)
    for name, v in want.items():
        assert got[name] == v, (f"{asm} is 16'h{word:04X}. `{name}` should be {v}, but it's {got[name]}. "
                                f"Which bits did you take for `{name}`?")


@cocotb.test()
async def test_every_digit_lands_in_its_field(dut):
    """Four different hex digits, so a swapped or shifted slice shows up."""
    await power_on(dut, *FIELDS)
    await check(dut, 0x3ABC, "ADD R10, R11, R12", rd_addr=0xA, rs_addr=0xB, rt_addr=0xC)


@cocotb.test()
async def test_matadd_registers(dut):
    await power_on(dut, *FIELDS)
    await check(dut, 0x50DE, "MUL R0, R13, R14", rd_addr=0, rs_addr=13, rt_addr=14)
    await check(dut, 0x300F, "ADD R0, R0, R15", rd_addr=0, rs_addr=0, rt_addr=15)
    await check(dut, 0x7440, "LDR R4, R4", rd_addr=4, rs_addr=4)
    await check(dut, 0x8076, "STR R7, R6", rs_addr=7, rt_addr=6)


@cocotb.test()
async def test_immediate_is_the_low_byte(dut):
    await power_on(dut, *FIELDS)
    await check(dut, 0x9310, "CONST R3, 16", rd_addr=3, immediate=16)
    await check(dut, 0x91C8, "CONST R1, 200", rd_addr=1, immediate=200)


@cocotb.test()
async def test_nzp_is_the_top_three_of_rd(dut):
    await power_on(dut, *FIELDS)
    await check(dut, 0x1807, "BRn 7", nzp=0b100, immediate=7)
    await check(dut, 0x1405, "BRz 5", nzp=0b010, immediate=5)
    await check(dut, 0x1E03, "BRnzp 3", nzp=0b111, immediate=3)
