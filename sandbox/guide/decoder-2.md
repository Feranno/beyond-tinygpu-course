# Decoder, part 2: what each instruction turns on

## Where this fits

Your decoder now says *which* registers an instruction names. It doesn't yet say *what to do* with them. Take two instructions from `matadd` that look alike:

```
LDR R4, R4         16'h7440
ADD R4, R4, R0     16'h3440     (not in matadd, but it could be)
```

Both write R4 and read R4. But the ADD has to send the ALU's answer to the registers, and the LDR has to ask memory and save what comes back. The parts of the core can't tell the difference from `rd_addr` and `rs_addr`. They need one on/off wire per job: "write a register now", "read memory now", and so on. These are **control wires**: they control what happens, and the fields carry the values it happens to.

The decoder reads the opcode, bits 15..12, and sets the control wires.

## The control wires

| Wire | Width | Who listens | 1 (or the value) means |
|---|---|---|---|
| `reg_write_enable` | 1 | registers: your `write_en` | write register rd at the end of this instruction |
| `reg_src` | 2 | registers | what to write: 0 the ALU's answer, 1 the value loaded from memory, 2 the immediate |
| `alu_op` | 2 | ALU: your `op` | 0 ADD, 1 SUB, 2 MUL, 3 DIV, the encoding your ALU already uses |
| `mem_read_enable` | 1 | LSU (step 5) | read memory at the address in rs |
| `mem_write_enable` | 1 | LSU | write rt to memory at the address in rs |
| `nzp_write_enable` | 1 | PC (step 4) | save your ALU's `nzp` flags |
| `branch` | 1 | PC | this is a BRnzp: maybe jump |
| `ret` | 1 | scheduler (step 9) | this thread is done |

Your ALU works out `nzp` all the time, for every instruction. So `CMP` doesn't need the ALU to do anything different. It only needs the PC to *save* the flags, which is what `nzp_write_enable` is for.

Which wires each instruction turns on. Every wire not listed is 0:

| Opcode | Instruction | On |
|---|---|---|
| `0000` | NOP | nothing |
| `0001` | BRnzp | `branch` |
| `0010` | CMP | `nzp_write_enable` |
| `0011` | ADD | `reg_write_enable`, `alu_op` = 0 |
| `0100` | SUB | `reg_write_enable`, `alu_op` = 1 |
| `0101` | MUL | `reg_write_enable`, `alu_op` = 2 |
| `0110` | DIV | `reg_write_enable`, `alu_op` = 3 |
| `0111` | LDR | `reg_write_enable`, `reg_src` = 1, `mem_read_enable` |
| `1000` | STR | `mem_write_enable` |
| `1001` | CONST | `reg_write_enable`, `reg_src` = 2 |
| `1111` | RET | `ret` |
| `1010` to `1110` | unused | nothing |

## The problem with "turn on what it needs"

You know `case` from the ALU. Here's a first try for two instructions:

```systemverilog
always_comb begin
  case (instruction[15:12])
    4'b0011: reg_write_enable = 1;     // ADD
    4'b1000: mem_write_enable = 1;     // STR
  endcase
end
```

Run `ADD`, then `STR`. What is `reg_write_enable` during the STR?

Nothing in the block sets it for opcode `1000`, so it keeps its last value: 1. The STR would store to memory *and* write a register. Its rd field is 0, so it would overwrite R0, which holds this thread's index `i`, and the rest of `matadd` would use the wrong address. A combinational block that sometimes doesn't set an output has turned into memory by accident. That accidental memory is called a **latch**.

The fix is one idea: **set every output to its "off" value at the top of the block, then let the `case` turn on only what this instruction needs.**

```systemverilog
always_comb begin
  light = 0;            // off unless something below turns it on
  buzzer = 0;
  case (button)
    2'b01: light = 1;
    2'b10: begin light = 1; buzzer = 1; end
  endcase
end
```

Inside `always_comb`, a later `=` overrides an earlier one, so the defaults only stick when the `case` doesn't change them. And every output gets a value on every pass, so nothing is left over from the last instruction.

## Your task

Add the 8 control outputs from the table above, with those names and widths. Set them from `instruction[15:12]` in one `always_comb` block: defaults first, then a `case`.

Keep your field `assign`s from part 1 as they are.

## Examples

Four instructions in a row:

| Instruction | `reg_write_enable` | `reg_src` | `alu_op` | `mem_read_enable` | `mem_write_enable` |
|---|---|---|---|---|---|
| `CONST R1, 0` | 1 | 2 | 0 | 0 | 0 |
| `LDR R4, R4` | 1 | 1 | 0 | 1 | 0 |
| `MUL R0, R13, R14` | 1 | 0 | 2 | 0 | 0 |
| `STR R7, R6` | 0 | 0 | 0 | 0 | 1 |

Each row starts from all zeros, not from the row above.

## How the test checks it

- All 11 instructions, each checked on all 8 wires. A failure lists every wrong wire.
- Every instruction right after a different one. This catches a wire left on from the instruction before.
- Opcodes `1010` to `1110` turn nothing on.
- Part 1's tests run again.

## Common mistakes

- **`alu_op = instruction[13:12]`.** It looks like a shortcut, but ADD is `0011`, so its low two bits are `11`: your ALU would divide.
- **`reg_write_enable = 1` for STR or CMP.** They name registers, but they don't write one.
- **A default missing for one output.** The second test will name it.
- **Writing an output both in the `always_comb` and with an `assign`.** One driver per wire.
