"""ALU part 3: nzp = {N, Z, P} = {rs < rt, rs == rt, rs > rt}, unsigned."""
import cocotb
from helpers import need, read, settle


async def cmp(dut, a, b):
    await settle(dut, op=0, rs=a, rt=b)
    return read(dut.nzp, "nzp")


def bits(v):
    return f"{v:03b} (N={v >> 2 & 1}, Z={v >> 1 & 1}, P={v & 1})"


@cocotb.test()
async def test_compare(dut):
    need(dut, "rs", "rt", "nzp")
    for a, b, want in [(5, 5, 0b010), (2, 9, 0b100), (9, 2, 0b001), (0, 0, 0b010)]:
        got = await cmp(dut, a, b)
        assert got == want, f"rs = {a}, rt = {b}: nzp should be {bits(want)}, but it is {bits(got)}"


@cocotb.test()
async def test_compare_is_unsigned(dut):
    """200 is 200, not −56. There are no negative numbers in this GPU."""
    need(dut, "rs", "rt", "nzp")
    for a, b, want in [(3, 200, 0b100), (200, 3, 0b001), (0, 255, 0b100), (128, 127, 0b001)]:
        got = await cmp(dut, a, b)
        assert got == want, (f"rs = {a}, rt = {b}: nzp should be {bits(want)}, but it is {bits(got)}. "
                             f"If you got it backwards, check that nothing in your module is `signed`.")


@cocotb.test()
async def test_compare_does_not_change_result(dut):
    """nzp is a separate output; the ADD result next to it still has to be right."""
    need(dut, "rs", "rt", "nzp", "result")
    await settle(dut, op=0, rs=4, rt=6)
    assert read(dut.result, "result") == 10, "With op = ADD, result should still be 4 + 6 = 10"
    assert read(dut.nzp, "nzp") == 0b100
