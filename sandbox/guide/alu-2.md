# ALU, part 2: choosing what to calculate

## Where this fits

A program is a list of **instructions**, like `ADD R0, R1, R2` ("add R1 and R2, put the answer in R0"). The ALU has to do whatever the current instruction says: add, subtract, multiply or divide. So it needs one more input that says *which* operation to do.

That input is called `op` (short for operation). Later, a part called the **decoder** will read each instruction and set `op` for you. For now, the test sets it directly.

## New words

- **Opcode / op:** a small number that names an operation. Here, 2 bits are enough for 4 operations.
- **Binary literal:** a number written bit by bit. `2'b01` means "2 bits wide, binary, value 01", which is 1.
- **Combinational logic:** a circuit with no memory. Its outputs depend only on its inputs right now. Your adder is combinational.
- **x (unknown):** what a simulator shows when a wire's value can't be worked out. Real hardware would show *some* value, but you couldn't predict which.

## The SystemVerilog you need

### Picking one of several answers: `always_comb` and `case`

One `assign` gives one formula. To pick between four formulas, use an `always_comb` block with a `case` inside:

```systemverilog
always_comb begin
  case (sel)
    2'b00: y = a;
    2'b01: y = b;
    2'b10: y = c;
    2'b11: y = d;
  endcase
end
```

- `always_comb` means "this block describes combinational logic": wires and gates, no memory. Whenever an input changes, the outputs are worked out again.
- `begin` ... `end` groups several lines into one block, like `{ }` in other languages.
- `case (sel)` looks at `sel` and takes the line whose label matches. It becomes a **multiplexer**: a switch that connects one of several inputs to the output.
- Inside `always_comb`, use `=` to set a value. (You'll meet `<=` in step 2, for circuits with memory.)
- `endcase` closes the `case`.

### Choosing with a condition: `? :`

```systemverilog
y = (b == 0) ? 8'd255 : a;
```

Read it as: "if `b == 0`, then 255, else `a`". `==` compares; `=` sets. `8'd255` is 255 written as an 8-bit decimal number. `8'hFF` (hexadecimal) and `8'b1111_1111` (binary) are the same value; the `_` is only there for reading.

### Operators

`+`, `-`, `*` and `/` all work on `logic` vectors. `/` throws away the remainder: 7 / 5 is 1.

## Your task

Add one input port and replace your `assign` with an `always_comb` block:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `op` | input | 2 bits `[1:0]` | which operation |
| `rs`, `rt` | input | 8 bits | the two numbers, as before |
| `result` | output | 8 bits | the answer |

| `op` | Operation | `result` |
|---|---|---|
| `2'b00` | ADD | `rs + rt` |
| `2'b01` | SUB | `rs - rt` |
| `2'b10` | MUL | `rs * rt`, keeping only the low 8 bits |
| `2'b11` | DIV | `rs / rt`, but **255 if `rt` is 0** |

- `result` is written inside `always_comb`, so you no longer need `assign result = ...`. Having both is an error: two drivers fighting over one wire.
- Part 1's test still runs. It sets `op = 00`, so ADD must still work.

## Examples

| `op` | Operation | rs | rt | `result` | Why |
|---|---|---|---|---|---|
| `00` | ADD | 7 | 5 | 12 | |
| `01` | SUB | 7 | 5 | 2 | |
| `01` | SUB | 3 | 5 | 254 | 3 − 5 = −2, which wraps to 256 − 2 |
| `10` | MUL | 7 | 5 | 35 | |
| `10` | MUL | 16 | 20 | 64 | 320 doesn't fit: 320 − 256 |
| `11` | DIV | 7 | 5 | 1 | the remainder (2) is dropped |
| `11` | DIV | 9 | 0 | 255 | the README's divide-by-zero rule |
| `11` | DIV | 0 | 0 | 255 | same rule |

Same shape, logic instead of arithmetic:

```systemverilog
module logic_unit (
  input  logic [1:0] op,
  input  logic [7:0] a, b,
  output logic [7:0] y
);
  always_comb begin
    case (op)
      2'b00: y = a & b;     // AND: 1100 & 1010 = 1000
      2'b01: y = a | b;     // OR:  1100 | 1010 = 1110
      2'b10: y = a ^ b;     // XOR: 1100 ^ 1010 = 0110
      2'b11: y = ~a;        // NOT: flips every bit
    endcase
  end
endmodule
```

## How the test checks it

- each operation with rs = 7 and rt = 5: 12, 2, 35 and 1;
- SUB below zero: 3 − 5 must wrap to 254 (256 − 2);
- MUL too big: 16 × 20 = 320 must keep only the low 8 bits, which is 64;
- DIV by zero: 9 / 0, 0 / 0 and 255 / 0 must all give 255.

## Why divide by zero needs its own line

In SystemVerilog, dividing by zero gives **x**. In a real chip, the divider circuit would put out some pattern nobody planned. The README picks one answer so every thread behaves the same way: "all ones if `rt = 0`". Eight 1s is 255. The test fails with a message about x until you check `rt == 0` first.

## Common mistakes

- **Writing `op` as 1 bit.** `input logic op` holds only 0 or 1; you need `[1:0]` for four choices.
- **Keeping the old `assign result`** alongside the `always_comb`.
- **Missing a `case` line.** Every `op` value must set `result`. Otherwise the circuit has to "remember" the old value, which is not what you want here.
- **Using `<=` in `always_comb`.** Use `=` here.
