# ALU, part 3: comparing two numbers

## Where this fits

Programs make decisions: "if i < 8, go back and do the loop again". In this GPU that takes two instructions:

1. `CMP rs, rt` compares two numbers and records the answer in three bits called **NZP**.
2. `BRnzp` (branch) jumps to another instruction if the NZP bits match what it asks for.

tiny-gpu's definition: `CMP` outputs whether the difference between two registers is negative, zero or positive, and stores that in the NZP register in the PC unit ([ALUs](https://github.com/adam-maj/tiny-gpu#alus)). The ALU does the comparing. In step 4 another part, the **PC** (program counter), will store the NZP bits and use them to decide whether to jump. For now you only produce them.

## New words

- **NZP:** three flag bits. Exactly one of them is 1 after a compare:
  - **N** ("negative") is 1 when `rs < rt`, so `rs − rt` would be below zero;
  - **Z** ("zero") is 1 when `rs == rt`;
  - **P** ("positive") is 1 when `rs > rt`.
- **Flag:** a single bit that records a yes/no fact.
- **Unsigned:** every bit pattern is a plain count from 0 to 255; there are no negative numbers. The README: "Arithmetic is unsigned".
- **Concatenation:** joining wires side by side into a wider group.

## The SystemVerilog you need

### Comparisons give one bit

`a < b`, `a == b` and `a > b` each give a 1-bit answer: 1 for true, 0 for false.

```systemverilog
assign is_small = (a < 10);   // is_small is 1 when a is below 10
```

### Joining bits: `{ }`

Curly braces join wires into one wider group. The first item becomes the leftmost (highest) bit:

```systemverilog
assign three = {x, y, z};   // three[2] = x, three[1] = y, three[0] = z
```

### Signed vs unsigned

The pattern `1100_1000` can mean 200 (unsigned) or −56 (signed: the top bit means "negative"). `logic [7:0]` is unsigned unless you write `signed`, so `<` already compares as plain counts. Don't add `signed` anywhere.

### More than one output

A module can have as many outputs as you like. `nzp` is driven by its own `assign`, next to the `always_comb` that drives `result`. Each output has exactly one driver.

## Your task

Add one output port:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `nzp` | output | 3 bits `[2:0]` | `{rs < rt, rs == rt, rs > rt}` |

Bit order, from the README: `[2] = N`, `[1] = Z`, `[0] = P`. That matches the order of the `nzp` field in `BRnzp`, so the branch can compare them directly.

`nzp` is worked out all the time, whatever `op` is. The core will only save it when the instruction is `CMP`.

## Examples

| rs | rt | N (`rs < rt`) | Z (`rs == rt`) | P (`rs > rt`) | `nzp` |
|---|---|---|---|---|---|
| 5 | 5 | 0 | 1 | 0 | `010` |
| 2 | 9 | 1 | 0 | 0 | `100` |
| 9 | 2 | 0 | 0 | 1 | `001` |
| 3 | 200 | 1 | 0 | 0 | `100` (unsigned: 200 is 200) |
| 128 | 127 | 0 | 0 | 1 | `001` (`1000_0000` > `0111_1111`) |
| 0 | 255 | 1 | 0 | 0 | `100` |

How a program uses it: a loop that runs 8 times.

```
      CONST R1, #0       ; i = 0
      CONST R2, #8       ; the limit
      CONST R3, #1
LOOP: ...                ; the loop body
      ADD   R1, R1, R3   ; i = i + 1
      CMP   R1, R2       ; i < 8 gives nzp = 100
      BRn   LOOP         ; N is 1, so jump back. At i = 8, nzp = 010 and it falls through.
```

## How the test checks it

- 5 vs 5 → `010`; 2 vs 9 → `100`; 9 vs 2 → `001`.
- Unsigned: 3 vs 200 must be `100` (N, because 3 < 200). If your compare is signed, 200 counts as −56 and you get `001` instead.
- `result` still works: with `op = ADD`, 4 + 6 must still be 10 while `nzp` shows `100`.

## Common mistakes

- **Bits in the wrong order.** `{rs > rt, rs == rt, rs < rt}` swaps N and P.
- **`[3:0]` or `[2:1]`.** Three flags need exactly `[2:0]`.
- **Writing `nzp` inside the `case`.** It doesn't depend on `op`, so give it its own `assign`.
