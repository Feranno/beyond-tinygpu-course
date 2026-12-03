"""Unit tests for rtl/decoder.sv: every opcode sets exactly the right controls."""
import cocotb
from cocotb.clock import Clock
from cocotb.triggers import RisingEdge, ReadOnly

from asm_util import enc, enc_imm, enc_br

ALU, LSU, CONST = 0, 1, 2
ADD, SUB, MUL, DIV = 0, 1, 2, 3
CONTROLS = ("reg_write_enable", "reg_src", "mem_read_enable", "mem_write_enable",
            "nzp_write_enable", "alu_op", "alu_cmp", "branch", "ret")


async def setup(dut):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    dut.reset.value = 1
    dut.decode.value = 0
    dut.instruction.value = 0
    await RisingEdge(dut.clk)
    dut.reset.value = 0


async def decode(dut, instr):
    dut.instruction.value = instr
    dut.decode.value = 1
    await RisingEdge(dut.clk)
    await ReadOnly()
    got = {name: int(getattr(dut, name).value) for name in CONTROLS}
    fields = {name: int(getattr(dut, name).value)
              for name in ("rd_addr", "rs_addr", "rt_addr", "immediate", "nzp")}
    await RisingEdge(dut.clk)
    dut.decode.value = 0
    return got, fields


def expect(**on):
    exp = dict.fromkeys(CONTROLS, 0)
    exp.update(on)
    return exp


@cocotb.test()
async def test_each_opcode(dut):
    await setup(dut)
    cases = [
        (enc("NOP"), expect()),
        (enc("ADD", 1, 2, 3), expect(reg_write_enable=1, alu_op=ADD)),
        (enc("SUB", 1, 2, 3), expect(reg_write_enable=1, alu_op=SUB)),
        (enc("MUL", 1, 2, 3), expect(reg_write_enable=1, alu_op=MUL)),
        (enc("DIV", 1, 2, 3), expect(reg_write_enable=1, alu_op=DIV)),
        (enc("LDR", 1, 2), expect(reg_write_enable=1, reg_src=LSU, mem_read_enable=1)),
        (enc("STR", 0, 2, 3), expect(mem_write_enable=1)),
        (enc_imm("CONST", 4, 200), expect(reg_write_enable=1, reg_src=CONST)),
        (enc("CMP", 0, 2, 3), expect(alu_cmp=1, nzp_write_enable=1)),
        (enc_br(1, 0, 1, 9), expect(branch=1)),
        (enc("RET"), expect(ret=1)),
    ]
    for instr, exp in cases:
        got, _ = await decode(dut, instr)
        assert got == exp, f"{instr:#06x}: got {got}, want {exp}"


@cocotb.test()
async def test_fields(dut):
    await setup(dut)
    _, f = await decode(dut, enc("ADD", 0xA, 0xB, 0xC))
    assert (f["rd_addr"], f["rs_addr"], f["rt_addr"]) == (0xA, 0xB, 0xC)
    _, f = await decode(dut, enc_imm("CONST", 5, 0xE7))
    assert (f["rd_addr"], f["immediate"]) == (5, 0xE7)
    _, f = await decode(dut, enc_br(1, 1, 0, 42))
    assert (f["nzp"], f["immediate"]) == (0b110, 42)


@cocotb.test()
async def test_holds_outside_decode(dut):
    """Outputs only change in DECODE, so later stages see stable controls."""
    await setup(dut)
    await decode(dut, enc("ADD", 1, 2, 3))
    dut.instruction.value = enc("RET")
    await RisingEdge(dut.clk)
    await ReadOnly()
    assert int(dut.ret.value) == 0 and int(dut.reg_write_enable.value) == 1
