"""PC part 1: next_pc = current_pc + 1, worked out in EXECUTE and held."""
import cocotb
from common import power_on, zero_if_there
from helpers import read, tick

IN = ("enable", "execute", "update", "current_pc")


async def start(dut):
    zero_if_there(dut, "nzp_write_enable", "alu_nzp", "branch", "nzp", "target")
    await power_on(dut, IN, ("next_pc",))
    dut.enable.value = 1


def nxt(dut):
    return read(dut.next_pc, "next_pc")


@cocotb.test()
async def test_execute_adds_one(dut):
    await start(dut)
    assert nxt(dut) == 0, f"After reset next_pc should be 0, but it's {nxt(dut)}"
    await tick(dut, execute=1, current_pc=5)
    assert nxt(dut) == 6, f"In EXECUTE with current_pc = 5, next_pc should become 6, but it's {nxt(dut)}"


@cocotb.test()
async def test_only_in_execute(dut):
    await start(dut)
    await tick(dut, execute=1, current_pc=5)
    await tick(dut, execute=0, current_pc=9)
    assert nxt(dut) == 6, (f"current_pc changed to 9 outside EXECUTE, and next_pc changed to {nxt(dut)}. "
                           f"It should stay 6: work it out only on an edge where execute = 1.")
    await tick(dut, execute=0, update=1, current_pc=20)
    assert nxt(dut) == 6, f"In UPDATE (update = 1, execute = 0) next_pc changed to {nxt(dut)}. Only EXECUTE changes it."


@cocotb.test()
async def test_wraps_at_255(dut):
    await start(dut)
    await tick(dut, execute=1, current_pc=255)
    assert nxt(dut) == 0, f"255 + 1 doesn't fit in 8 bits: next_pc should wrap to 0, but it's {nxt(dut)}"


@cocotb.test()
async def test_switched_off_thread_holds(dut):
    await start(dut)
    await tick(dut, execute=1, current_pc=5)
    await tick(dut, enable=0, execute=1, current_pc=40)
    assert nxt(dut) == 6, (f"With enable = 0 this thread isn't in use, but next_pc changed to {nxt(dut)}. "
                           f"A switched-off thread changes nothing.")
