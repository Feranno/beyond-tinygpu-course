"""Decoder part 2: the opcode turns on the right control wires, and only those."""
import cocotb
from decoder_common import CONTROL, decode_one, outs, power_on

OFF = dict.fromkeys(CONTROL, 0)

# (word, assembly, the wires that are on). Everything not listed must be 0.
PROGRAM = [
    (0x3645, "ADD R6, R4, R5", {"reg_write_enable": 1, "alu_op": 0}),
    (0x4123, "SUB R1, R2, R3", {"reg_write_enable": 1, "alu_op": 1}),
    (0x50DE, "MUL R0, R13, R14", {"reg_write_enable": 1, "alu_op": 2}),
    (0x6123, "DIV R1, R2, R3", {"reg_write_enable": 1, "alu_op": 3}),
    (0x7440, "LDR R4, R4", {"reg_write_enable": 1, "reg_src": 1, "mem_read_enable": 1}),
    (0x8076, "STR R7, R6", {"mem_write_enable": 1}),
    (0x9310, "CONST R3, 16", {"reg_write_enable": 1, "reg_src": 2}),
    (0x2035, "CMP R3, R5", {"nzp_write_enable": 1}),
    (0x1807, "BRn 7", {"branch": 1}),
    (0xF000, "RET", {"ret": 1}),
    (0x0000, "NOP", {}),
]

WHY = {
    "reg_write_enable": "Only instructions that put a result in rd write a register.",
    "alu_op": "alu_op must match your ALU's op: 0 ADD, 1 SUB, 2 MUL, 3 DIV.",
    "reg_src": "reg_src says where the written value comes from: 0 the ALU, 1 memory, 2 the immediate.",
}


async def expect(dut, word, asm, on):
    await decode_one(dut, word)
    unset = [n for n in CONTROL if not getattr(dut, n).value.is_resolvable]
    assert not unset, (f"After {asm} (16'h{word:04X}), " + ", ".join(f"`{n}`" for n in unset)
                       + (" are" if len(unset) > 1 else " is") + " x (unknown): nothing ever gave it a value. Give every output a value "
                       "at the top of the block, before the `case`.")
    got = outs(dut, CONTROL)
    want = {**OFF, **on}
    wrong = [n for n in CONTROL if got[n] != want[n]]
    if wrong:
        lines = [f"  {n}: should be {want[n]}, is {got[n]}" for n in wrong]
        hints = {WHY[n] for n in wrong if n in WHY}
        raise AssertionError(f"{asm} (16'h{word:04X}):\n" + "\n".join(lines)
                             + ("\n" + " ".join(sorted(hints)) if hints else ""))


@cocotb.test()
async def test_each_instruction(dut):
    await power_on(dut, *CONTROL)
    for word, asm, on in PROGRAM:
        await expect(dut, word, asm, on)


@cocotb.test()
async def test_nothing_left_on_from_before(dut):
    """Each instruction after a different one. Catches outputs that keep their last value."""
    await power_on(dut, *CONTROL)
    for (w1, a1, on1), (w2, a2, on2) in zip(PROGRAM, PROGRAM[1:] + PROGRAM[:1]):
        await expect(dut, w1, a1, on1)
        try:
            await expect(dut, w2, a2, on2)
        except AssertionError as e:
            raise AssertionError(f"Right after {a1}: {e}\nA wire stayed on from {a1}. Does every "
                                 f"output get a value for every instruction?") from None


@cocotb.test()
async def test_unused_opcodes_do_nothing(dut):
    await power_on(dut, *CONTROL)
    await expect(dut, 0x3645, "ADD R6, R4, R5", {"reg_write_enable": 1, "alu_op": 0})
    for op in range(0xA, 0xF):
        await expect(dut, op << 12 | 0x123, f"opcode {op:04b} (unused)", {})
