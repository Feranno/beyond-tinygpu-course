"""Unit tests for rtl/alu.sv.

Each test drives the ALU's inputs, pulses one EXECUTE cycle, and checks
alu_out against a tiny Python reference model. The width is read from
the DUT, so the same tests pass for any DATA_BITS.
"""
import random

import cocotb
from cocotb.clock import Clock
from cocotb.triggers import RisingEdge, ReadOnly

ADD, SUB, MUL, DIV = 0, 1, 2, 3
NZP_N, NZP_Z, NZP_P = 0b100, 0b010, 0b001


def model(op, cmp, rs, rt, bits):
    """Reference model: what alu_out should become."""
    mask = (1 << bits) - 1
    if cmp:
        return NZP_N if rs < rt else NZP_Z if rs == rt else NZP_P
    if op == ADD:
        return (rs + rt) & mask
    if op == SUB:
        return (rs - rt) & mask
    if op == MUL:
        return (rs * rt) & mask
    return mask if rt == 0 else rs // rt


async def setup(dut):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    dut.reset.value = 1
    dut.enable.value = 1
    dut.execute.value = 0
    dut.alu_op.value = ADD
    dut.alu_cmp.value = 0
    dut.rs.value = 0
    dut.rt.value = 0
    await RisingEdge(dut.clk)
    await RisingEdge(dut.clk)
    dut.reset.value = 0
    return len(dut.rs)


async def run_op(dut, op, cmp, rs, rt, execute=1):
    """Drive one operation for one clock and return alu_out after the edge."""
    dut.alu_op.value = op
    dut.alu_cmp.value = cmp
    dut.rs.value = rs
    dut.rt.value = rt
    dut.execute.value = execute
    await RisingEdge(dut.clk)
    await ReadOnly()
    out = int(dut.alu_out.value)
    await RisingEdge(dut.clk)  # leave ReadOnly before driving again
    dut.execute.value = 0
    return out


@cocotb.test()
async def test_reset_clears_output(dut):
    await setup(dut)
    await ReadOnly()
    assert int(dut.alu_out.value) == 0


@cocotb.test()
async def test_edge_cases(dut):
    """Overflow, underflow, divide by zero, and compare boundaries."""
    bits = await setup(dut)
    top = (1 << bits) - 1
    cases = [
        (ADD, 0, top, 1),      # wraps to 0
        (ADD, 0, top, top),
        (SUB, 0, 0, 1),        # wraps to all ones
        (SUB, 0, 5, 5),
        (MUL, 0, top, top),    # keeps low bits only
        (MUL, 0, 0, top),
        (DIV, 0, 7, 0),        # divide by zero -> all ones
        (DIV, 0, 0, 0),
        (DIV, 0, 7, 2),        # truncates
        (DIV, 0, top, 1),
        (ADD, 1, 3, 3),        # CMP equal
        (ADD, 1, 0, top),      # CMP less
        (ADD, 1, top, 0),      # CMP greater
    ]
    for op, cmp, rs, rt in cases:
        got = await run_op(dut, op, cmp, rs, rt)
        exp = model(op, cmp, rs, rt, bits)
        assert got == exp, f"op={op} cmp={cmp} rs={rs} rt={rt}: got {got}, want {exp}"


@cocotb.test()
async def test_random(dut):
    """1000 random operations against the reference model."""
    bits = await setup(dut)
    rng = random.Random(1234)
    for _ in range(1000):
        op = rng.randrange(4)
        cmp = rng.random() < 0.2
        rs = rng.getrandbits(bits)
        rt = rng.getrandbits(bits)
        got = await run_op(dut, op, int(cmp), rs, rt)
        exp = model(op, cmp, rs, rt, bits)
        assert got == exp, f"op={op} cmp={cmp} rs={rs} rt={rt}: got {got}, want {exp}"


@cocotb.test()
async def test_holds_without_execute(dut):
    """Outside EXECUTE the result must hold so UPDATE can write it back."""
    await setup(dut)
    assert await run_op(dut, ADD, 0, 2, 3) == 5
    assert await run_op(dut, MUL, 0, 4, 4, execute=0) == 5


@cocotb.test()
async def test_holds_when_disabled(dut):
    """An inactive thread (enable=0) never changes its output."""
    await setup(dut)
    assert await run_op(dut, ADD, 0, 2, 3) == 5
    dut.enable.value = 0
    assert await run_op(dut, MUL, 0, 4, 4) == 5
    dut.enable.value = 1
    assert await run_op(dut, MUL, 0, 4, 4) == 16
