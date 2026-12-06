"""ALU part 2: op picks ADD (00), SUB (01), MUL (10) or DIV (11)."""
import cocotb
from helpers import need, read, settle

NAMES = {0: "ADD", 1: "SUB", 2: "MUL", 3: "DIV"}


async def calc(dut, op, a, b):
    await settle(dut, op=op, rs=a, rt=b)
    if op == 3 and b == 0 and not dut.result.value.is_resolvable:
        raise AssertionError(f"DIV with rs = {a}, rt = 0 gave x (unknown). In SystemVerilog, dividing by 0 "
                             "gives x. The README says it must give all ones (255): check for rt == 0 first.")
    return read(dut.result, "result")


async def check(dut, op, a, b, want, why=""):
    got = await calc(dut, op, a, b)
    assert got == want, f"op = {op:02b} ({NAMES[op]}) with rs = {a}, rt = {b}: result should be {want}, but it is {got}. {why}"


@cocotb.test()
async def test_each_operation(dut):
    need(dut, "op", "rs", "rt", "result")
    await check(dut, 0, 7, 5, 12)
    await check(dut, 1, 7, 5, 2)
    await check(dut, 2, 7, 5, 35)
    await check(dut, 3, 7, 5, 1, "DIV throws away the remainder: 7 / 5 is 1.")


@cocotb.test()
async def test_wrapping(dut):
    need(dut, "op", "rs", "rt", "result")
    await check(dut, 1, 3, 5, 254, "3 − 5 goes below 0 and wraps around to the top: 256 − 2 = 254.")
    await check(dut, 2, 16, 20, 64, "16 × 20 = 320 doesn't fit; keep the low 8 bits: 320 − 256 = 64.")


@cocotb.test()
async def test_divide_by_zero(dut):
    need(dut, "op", "rs", "rt", "result")
    for a in (9, 0, 255):
        await check(dut, 3, a, 0, 255, "The README says DIV by 0 gives all ones: 8'b1111_1111 = 255.")
