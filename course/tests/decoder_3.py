"""Decoder part 3: decode only when told to, on the clock edge, and hold it."""
import cocotb
from cocotb.triggers import Timer
from decoder_common import CONTROL, FIELDS, decode_one, outs, power_on
from helpers import need, tick

ALL = FIELDS + CONTROL
ADD = 0x3645                    # ADD R6, R4, R5
STR = 0x8076                    # STR R7, R6: the next instruction in matadd


async def start(dut):
    need(dut, "clk", "reset", "decode")
    await power_on(dut, *ALL)


@cocotb.test()
async def test_reset_clears_everything(dut):
    await start(dut)
    await decode_one(dut, ADD)
    await tick(dut, reset=1, decode=1, instruction=0x7440)
    got = outs(dut, ALL)
    on = [n for n in ALL if got[n] != 0]
    assert not on, (f"After a tick with reset = 1 (and decode = 1), every output should be 0, but "
                    + ", ".join(f"{n} = {got[n]}" for n in on) + ". Reset has to win over decode.")


@cocotb.test()
async def test_changes_only_on_the_edge(dut):
    await start(dut)
    await decode_one(dut, 0x7440)          # LDR R4, R4
    dut.instruction.value = ADD
    dut.decode.value = 1
    await Timer(1, unit="ns")              # the clock is low: no edge yet
    got = outs(dut, ("rd_addr", "mem_read_enable"))
    assert got == {"rd_addr": 4, "mem_read_enable": 1}, (
        f"LDR R4, R4 was decoded. Then `instruction` became ADD R6, R4, R5, and before the next clock edge "
        f"the outputs already changed (rd_addr = {got['rd_addr']}, mem_read_enable = {got['mem_read_enable']}; "
        f"the LDR has 4 and 1). They should change only on the rising edge. Are they still `assign`s?")
    await tick(dut)
    got = outs(dut, ("rd_addr", "mem_read_enable"))
    assert got == {"rd_addr": 6, "mem_read_enable": 0}, \
        f"After the edge with decode = 1, the ADD should show: rd_addr 6, mem_read_enable 0, got {got}"


@cocotb.test()
async def test_holds_while_the_fetcher_moves_on(dut):
    await start(dut)
    await decode_one(dut, ADD)
    want = outs(dut, ALL)
    for _ in range(4):                     # REQUEST, WAIT, EXECUTE, UPDATE
        await tick(dut, decode=0, instruction=STR)
        got = outs(dut, ALL)
        moved = [n for n in ALL if got[n] != want[n]]
        assert not moved, (
            "ADD R6, R4, R5 was decoded, then `instruction` changed to STR R7, R6 with decode = 0. "
            "The outputs must keep showing the ADD, but "
            + ", ".join(f"{n} went {want[n]} -> {got[n]}" for n in moved)
            + ". The core would never write R6. Is every output inside the `if (decode)`?")
    await tick(dut, decode=1, instruction=STR)
    got = outs(dut, ("mem_write_enable", "reg_write_enable"))
    assert got == {"mem_write_enable": 1, "reg_write_enable": 0}, \
        f"With decode = 1 again, the STR should show: mem_write_enable 1, reg_write_enable 0, got {got}"
