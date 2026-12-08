"""Fetcher part 2: keep the instruction memory answered, for the decoder."""
import cocotb
from common import power_on
from helpers import read, tick


@cocotb.test()
async def test_keeps_the_instruction(dut):
    await power_on(dut, ("fetch", "decode", "current_pc", "mem_read_ready", "mem_read_data"),
                   ("mem_read_valid", "mem_read_address", "fetcher_state", "instruction"))
    await tick(dut, fetch=1, current_pc=0)
    await tick(dut, mem_read_ready=1, mem_read_data=0x50DE)
    dut.mem_read_ready.value = 0
    dut.mem_read_data.value = 0
    got = read(dut.instruction, "instruction")
    assert got == 0x50DE, f"Memory answered 16'h50DE (MUL R0, R13, R14), but instruction = 16'h{got:04X}"
    await tick(dut, fetch=0, decode=1)
    await tick(dut, decode=0)
    got = read(dut.instruction, "instruction")
    assert got == 0x50DE, (f"After memory's data went away, instruction changed to 16'h{got:04X}. "
                           f"Save mem_read_data on the tick mem_read_ready is 1.")
    await tick(dut, fetch=1, current_pc=1)
    await tick(dut, mem_read_ready=1, mem_read_data=0x300F)
    got = read(dut.instruction, "instruction")
    assert got == 0x300F, f"Second fetch answered 16'h300F, but instruction = 16'h{got:04X}"
