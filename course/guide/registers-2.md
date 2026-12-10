# Registers, part 2: sixteen boxes, picked by number

## Where this fits

`ADD R0, R1, R2` reads **two** registers (R1 and R2) and writes **one** (R0), all in the same instruction. So the register file needs:

- one **write port**: `rd` says which register to write;
- two **read ports**: `rs` and `rt` say which two to read, and `rs_data` and `rt_data` show them.

tiny-gpu: each register is named by 4 bits, so there are 16; R0 to R12 are free registers that support read and write ([ISA](https://github.com/adam-maj/tiny-gpu#isa)). In this part, R0 to R12 are normal registers. R13 to R15 are special; part 3 handles them.

## New words

- **Register file:** a set of registers with numbered addresses. Yours has 16, so a 4-bit address picks one (2⁴ = 16).
- **Address / index:** the number that says which register you mean.
- **Read port:** a way to look into the register file. Two read ports mean two registers can be read at once.

## The SystemVerilog you need

### An array of registers

```systemverilog
logic [7:0] regs [16];
```

This declares 16 registers called `regs[0]` to `regs[15]`, each 8 bits wide. Read the two sizes carefully:

- `[7:0]` **before** the name: how wide each register is (8 bits);
- `[16]` **after** the name: how many registers (16).

### Picking one with an index

```systemverilog
assign rs_data = regs[rs];      // read the register whose number is in rs
...
regs[rd] <= write_data;         // inside always_ff: write the one named by rd
```

The index can be a signal. `regs[rs]` becomes a multiplexer: 16 inputs, and `rs` picks one.

### Doing something to many registers: `for`

To clear R0 to R12 on reset:

```systemverilog
if (reset) begin
  for (int i = 0; i < 13; i++)
    regs[i] <= 0;
end
```

A `for` loop in hardware doesn't run over time. It's shorthand: it writes out 13 lines (`regs[0] <= 0; regs[1] <= 0; ...`) that all happen on the same edge. `int i` declares the loop counter. Because the `for` has a `begin`/`end` around it, the `else` that follows still belongs to the `if (reset)`.

## Your task

Add two ports (`rt` and `rt_data`), and turn your one register into an array:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `rt` | input | 4 `[3:0]` | the second register to read |
| `rt_data` | output | 8 `[7:0]` | the number in register `rt` |

On each rising edge:

1. If `reset` is 1, R0 to R12 become 0.
2. Otherwise, if `write_en` is 1, the register numbered `rd` becomes `write_data`. Only that one.

`rs_data` shows register `rs`; `rt_data` shows register `rt`. Both at once, with no clock.

## Examples

Writes and reads, tick by tick. The read columns show what you see after the tick.

| Tick | `write_en` | `rd` | `write_data` | `rs` | `rt` | `rs_data` | `rt_data` |
|---|---|---|---|---|---|---|---|
| 1 | 1 | 3 | 7 | 3 | 0 | 7 | 0 |
| 2 | 1 | 8 | 50 | 3 | 8 | 7 | 50 |
| 3 | 0 | 8 | 99 | 8 | 3 | 50 | 7 |
| 4 | 1 | 3 | 1 | 3 | 3 | 1 | 1 |

On tick 3, `write_en` is 0, so the 99 is ignored. On tick 4, R3 changes from 7 to 1, and both ports show it.

The array after tick 4:

```
regs[0]  = 0
regs[1]  = 0
regs[2]  = 0
regs[3]  = 1      written on tick 1, then again on tick 4
...
regs[8]  = 50     written on tick 2
...
regs[12] = 0
```

An address is just a number on 4 wires: `rs = 4'b1000` is 8, so `rs_data` shows `regs[8]`.

## How the test checks it

- It writes `10 × i + 1` into each of R0 to R12, then reads each one back.
- R3 = 7 and R8 = 50: `rs = 3, rt = 8` shows 7 and 50, and swapping them swaps the outputs. `rs = rt = 3` shows 7 twice.
- Writing R5 must not change R4.
- Reset clears every one of R0 to R12.
- Part 1's tests still run (with everything at address 0).

## Common mistakes

- **`logic [15:0] regs [8]`:** the sizes swapped. That gives 8 registers of 16 bits.
- **`logic [7:0] regs [15]`:** 15 registers (0 to 14), one short. `[16]` gives 0 to 15.
- **A `for` without `begin`/`end`** around it, followed by more lines you meant to be inside the `if`.
- **Writing `regs` both in `always_ff` and with an `assign`.** Each register gets one driver: the `always_ff`.
