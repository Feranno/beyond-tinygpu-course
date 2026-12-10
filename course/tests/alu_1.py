"""ALU part 1: a circuit that adds. Ports: rs, rt (in), result (out), 8 bits each."""
import cocotb
from helpers import need, read, settle


async def add(dut, a, b):
    extra = {"op": 0} if hasattr(dut, "op") else {}   # part 2 adds op; 00 means ADD
    await settle(dut, rs=a, rt=b, **extra)
    return read(dut.result, "result")


@cocotb.test()
async def test_adds_small_numbers(dut):
    need(dut, "rs", "rt", "result")
    for a, b in [(2, 3), (0, 0), (100, 55), (1, 254)]:
        got = await add(dut, a, b)
        assert got == a + b, f"{a} + {b} should be {a + b}, but result is {got}"


@cocotb.test()
async def test_wraps_past_255(dut):
    """8 wires only hold 0 to 255. The bit worth 256 falls off."""
    need(dut, "rs", "rt", "result")
    for a, b in [(200, 100), (255, 1), (128, 128)]:
        got = await add(dut, a, b)
        want = (a + b) % 256
        assert got == want, (f"{a} + {b} = {a + b} doesn't fit in 8 bits; result should wrap to {want}, "
                             f"but it is {got}. Are rs, rt and result all [7:0]?")
