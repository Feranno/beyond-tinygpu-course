"""Cache part 2: remember each instruction, and answer a repeat without asking memory."""
import cocotb
from cache_1 import PROGRAM, fetch, setup
from helpers import read


@cocotb.test()
async def test_repeat_is_a_hit(dut):
    mem = await setup(dut, latency=3)
    await fetch(dut, 3)
    before = mem.reads
    got, clocks = await fetch(dut, 3)
    assert got == PROGRAM[3], f"Second fetch of address 3 answered 16'h{got:04X}, should be 16'h{PROGRAM[3]:04X}"
    assert mem.reads == before, "The second fetch of address 3 went to memory again. The cache should answer it."
    assert clocks <= 2, f"A hit should be answered within 2 clocks; it took {clocks}."
    assert read(dut.hits, "hits") == 1, f"One fetch was answered from the cache, but hits = {read(dut.hits, 'hits')}"


@cocotb.test()
async def test_same_line_other_address(dut):
    mem = await setup(dut)
    await fetch(dut, 3)
    got, _ = await fetch(dut, 35)
    assert got == PROGRAM[35], (f"Address 35 uses the same line as 3 (35 % 32 = 3). The cache answered "
                                f"16'h{got:04X}, which is address 3's instruction if it's 16'h{PROGRAM[3]:04X}. "
                                f"Check the tag, not only the line.")
    before = mem.reads
    await fetch(dut, 3)
    assert mem.reads == before + 1, "Address 35 replaced 3 in line 3, so fetching 3 again has to go to memory."


@cocotb.test()
async def test_reset_forgets(dut):
    mem = await setup(dut)
    await fetch(dut, 8)
    await cocotb.triggers.FallingEdge(dut.clk)
    dut.reset.value = 1
    await cocotb.triggers.RisingEdge(dut.clk)
    await cocotb.triggers.FallingEdge(dut.clk)
    dut.reset.value = 0
    before = mem.reads
    await fetch(dut, 8)
    assert mem.reads == before + 1, ("After reset the cache holds nothing: a fetch of 8 must go to memory. "
                                     "Does reset clear the valid bits?")


@cocotb.test()
async def test_32_lines(dut):
    mem = await setup(dut)
    await fetch(dut, 3)
    await fetch(dut, 19)
    before = mem.reads
    await fetch(dut, 3)
    assert mem.reads == before, ("Addresses 3 and 19 fit in different lines of a 32-line cache (19 % 32 = 19), so "
                                 "3 should still be there. Is the line number the address's low 5 bits?")
