# Decoder, part 1: cutting an instruction into fields

## Where this fits

Your registers have three address inputs: `rd` (which register to write), `rs` and `rt` (which two to read). Your ALU has an `op` input. So far the tests set them by hand. In the finished GPU, something has to set them from the program.

The program arrives as numbers. Here is the first instruction of `matadd`, as the assembler writes it and as it sits in program memory:

```
MUL R0, %blockIdx, %blockDim      →   16'h50DE
```

`%blockIdx` is R13 and `%blockDim` is R14, the special registers you built in part 3. Before reading on, try this: which of the four hex digits in `50DE` is R0? Which are R13 and R14?

One hex digit is exactly 4 bits, so `16'h50DE` is four groups of 4 wires:

```
 5      0      D      E
0101   0000   1101   1110
 │      │      │      └── bits  3..0  = 14   the 2nd register to read (rt)
 │      │      └───────── bits  7..4  = 13   the 1st register to read (rs)
 │      └──────────────── bits 11..8  =  0   the register to write (rd)
 └─────────────────────── bits 15..12 =  5   which operation: 5 is MUL
```

Each group of bits with its own meaning is a **field**. The **decoder** is the circuit that cuts the 16 wires into fields and sends each field where it's needed. tiny-gpu gives each core one decoder, shared by all its threads ([Decoder](https://github.com/adam-maj/tiny-gpu#decoder)). All four threads run the same instruction, so they need it decoded only once.

You'll build it in three parts:

1. **Now:** cut the instruction into fields.
2. Turn the top 4 bits (the **opcode**) into on/off wires for the rest of the core.
3. Hold the result steady while the instruction runs.

## Not every instruction uses the same fields

`ADD`, `SUB`, `MUL` and `DIV` use all three registers. The others use the same 16 bits differently:

| Instruction | Bits 15..12 | Bits 11..8 | Bits 7..4 | Bits 3..0 |
|---|---|---|---|---|
| `ADD rd, rs, rt` (also SUB, MUL, DIV) | `0011` | rd | rs | rt |
| `LDR rd, rs`: rd = memory[rs] | `0111` | rd | rs | unused |
| `STR rs, rt`: memory[rs] = rt | `1000` | unused | rs | rt |
| `CMP rs, rt`: compare | `0010` | unused | rs | rt |
| `CONST rd, number` | `1001` | rd | the number (8 bits) ||
| `BRnzp target`: jump if… | `0001` | n z p and 1 unused | the target (8 bits) ||
| `RET`: this thread is done | `1111` | unused | unused | unused |

The 8-bit number in `CONST` and `BRnzp` is called the **immediate**: the value is right there in the instruction, not in a register.

`BRnzp` is how loops work. `CMP` saves three flags: n (rs < rt), z (rs == rt), p (rs > rt). Your ALU already makes those as its `nzp` output. `BRn loop` means "jump to `loop` if the last CMP said rs < rt". The three bits 11, 10, 9 say which flags to check. The PC will use them in step 4.

The decoder doesn't need to know which fields an instruction uses. It sends every field out every time, and the parts that don't need a field ignore it. For `CONST R3, 16` (`16'h9310`), `rs_addr` comes out as 1 and `rt_addr` as 0. Nobody reads them.

## The SystemVerilog you need

### Taking some of the bits: slices

```systemverilog
logic [15:0] word;
logic [3:0]  top;
assign top = word[15:12];   // bits 15, 14, 13 and 12 of word
```

`word[15:12]` is a **slice**: 4 of the 16 wires, kept in order. The highest bit goes first, as in a declaration. The width on the left must match: `[15:12]` is 4 bits, so `top` is `[3:0]`.

### Writing a 16-bit number in hex

`16'h50DE` means "16 bits, hexadecimal, 50DE". It's the same number as `16'b0101_0000_1101_1110`. The tests use hex because each digit is one 4-bit field.

## Your task

Make `module decoder` in `decoder.sv` with these ports:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `instruction` | input | 16 `[15:0]` | the instruction to decode |
| `rd_addr` | output | 4 `[3:0]` | bits 11..8 |
| `rs_addr` | output | 4 `[3:0]` | bits 7..4 |
| `rt_addr` | output | 4 `[3:0]` | bits 3..0 |
| `immediate` | output | 8 `[7:0]` | bits 7..0 |
| `nzp` | output | 3 `[2:0]` | bits 11..9 |

Every output is a slice of `instruction`. Yes, the bits overlap: bits 7..4 are both `rs_addr` and the top half of `immediate`. Wires can go to more than one place.

## Examples

| Instruction | Hex | `rd_addr` | `rs_addr` | `rt_addr` | `immediate` | `nzp` |
|---|---|---|---|---|---|---|
| `ADD R0, R0, R15` | `300F` | 0 | 0 | 15 | 15 | `000` |
| `LDR R4, R4` | `7440` | 4 | 4 | 0 | 64 | `010` |
| `CONST R2, 8` | `9208` | 2 | 0 | 8 | 8 | `001` |
| `BRn 7` | `1807` | 8 | 0 | 7 | 7 | `100` |

Most of these numbers are nonsense for their instruction (`nzp` for an `LDR`, `rd_addr` for a branch). That's fine. Each part of the core reads only the fields it needs.

`BRn 7`, bit by bit:

```
0001 1000 0000 0111
     ^^^            bits 11..9 = 100: n is on, z and p are off
```

## How the test checks it

- `16'h3ABC`: rd, rs and rt must be 10, 11 and 12. All three digits are different, so a swapped or shifted slice shows up.
- Four instructions from `matadd`: `MUL R0, R13, R14`, `ADD R0, R0, R15`, `LDR R4, R4`, `STR R7, R6`.
- `CONST R3, 16` and `CONST R1, 200`: `immediate` is the whole low byte, not just 4 bits.
- `BRn`, `BRz` and `BRnzp`: `nzp` is bits 11..9.

## Common mistakes

- **`instruction[3:0]` for `rs_addr` and `[7:4]` for `rt_addr`.** In `ADD rd, rs, rt` the fields go left to right in the same order as the hex digits.
- **`nzp` from `[10:8]`.** n, z and p are the *top* three bits of the rd field.
- **An output narrower than its slice,** for example `output logic [3:0] immediate`. The top 4 bits are silently dropped: 200 comes out as 8.
