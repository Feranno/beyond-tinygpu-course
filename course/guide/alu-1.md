# ALU, part 1: a circuit that adds

## Where this fits

A **GPU** (graphics processing unit) is a chip that does the same small calculation on lots of numbers at the same time. A normal processor (a **CPU**) adds the 8 pairs in `C = A + B` one after another. A GPU gives each pair to its own **thread** and adds all 8 at once.

A **thread** is one worker running the program. Every thread runs the *same* instructions, but on its own numbers. tiny-gpu calls this the SIMD pattern: same instruction, multiple data ([Register Files](https://github.com/adam-maj/tiny-gpu#register-files)). Your finished GPU will have 2 **cores**, each running 4 threads, so 8 threads in all: one for each pair in `matadd`.

Each thread needs its own calculator. That calculator is the **ALU** (arithmetic logic unit). tiny-gpu defines it as a "dedicated arithmetic-logic unit for each thread to perform computations" that handles `ADD`, `SUB`, `MUL` and `DIV` ([ALUs](https://github.com/adam-maj/tiny-gpu#alus)). You'll build it in three parts:

1. **Now:** a circuit that adds two numbers.
2. Choosing between add, subtract, multiply and divide.
3. Comparing two numbers.

## New words

- **Bit:** one wire, either 0 or 1.
- **8-bit number:** 8 wires side by side. Read together, they count from 0 to 255 (2⁸ = 256 different values).
- **Module:** one circuit with named wires going in and out. It's like one chip on a breadboard. Everything you write in SystemVerilog lives inside a module.
- **Port:** a named wire (or group of wires) going in or out of a module. Like a chip's pins.
- **SystemVerilog:** a language for *describing* circuits. You aren't writing steps for a computer to follow. You're describing wires and gates, and they all work at the same time.

## The SystemVerilog you need

A module that passes one 8-bit number straight through:

```systemverilog
module copier (
  input  logic [7:0] a,
  output logic [7:0] y
);
  assign y = a;
endmodule
```

- `module copier (` starts a circuit called `copier`. The name must match the file name: `alu.sv` holds `module alu`.
- `input logic [7:0] a,` declares an input port named `a`.
  - `input` means the signal comes in from outside.
  - `logic` is the type: wires that carry 0s and 1s.
  - `[7:0]` means 8 wires, numbered 7 down to 0. Wire 7 is the biggest (worth 128) and wire 0 the smallest (worth 1).
  - Ports are separated by commas. The last one has no comma.
- `);` ends the list of ports.
- `assign y = a;` connects `y` to `a`, permanently. Whenever `a` changes, `y` changes with it, like a wire soldered in place. `assign` is for a wire whose value is a formula of other wires.
- `endmodule` ends the circuit.

Arithmetic works on the right of `assign`:

```systemverilog
assign y = a + 1;   // y is always one more than a
```

The `+` becomes a real adder made of gates.

`//` starts a comment: the rest of the line is ignored.

## Your task

Open `alu.sv` (press **Create alu.sv** if it isn't there yet). Write `module alu` with exactly these ports:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `rs` | input | 8 bits `[7:0]` | the first number |
| `rt` | input | 8 bits `[7:0]` | the second number |
| `result` | output | 8 bits `[7:0]` | `rs + rt` |

Then make `result` equal `rs + rt` with one `assign`.

The names `rs` and `rt` come from the README's instruction table. They are the two source registers an instruction reads. You'll build those registers in step 2.

## Examples

| rs | rt | rs + rt | `result` (8 wires) | Why |
|---|---|---|---|---|
| 2 | 3 | 5 | 5 | fits |
| 100 | 55 | 155 | 155 | fits |
| 255 | 0 | 255 | 255 | the biggest number that fits |
| 255 | 1 | 256 | 0 | 256 is `1_0000_0000`: 9 bits; the 9th falls off |
| 200 | 100 | 300 | 44 | 300 − 256 |
| 128 | 128 | 256 | 0 | 256 − 256 |

200 + 100, bit by bit:

```
  1100_1000   200
+ 0110_0100   100
-----------
1_0010_1100   300: 9 bits
  0010_1100   keep the low 8 bits: 44
```

Similar module: doubles one number.

```systemverilog
module doubler (
  input  logic [7:0] a,
  output logic [7:0] y
);
  assign y = a + a;    // a = 7 gives 14; a = 200 gives 144 (400 − 256)
endmodule
```

## How the test checks it

The test sets `rs` and `rt`, waits a moment for the gates to settle, and reads `result`. It tries:

- small sums: 2 + 3, 0 + 0, 100 + 55, 1 + 254;
- sums too big for 8 bits: 200 + 100, 255 + 1, 128 + 128.

For the big ones, `result` must **wrap around**. 200 + 100 = 300, but 8 wires only reach 255. The 9th bit (worth 256) has no wire to go on, so it's dropped: 300 − 256 = 44. The README says it too: "Arithmetic is unsigned and wraps at `DATA_BITS`".

## Common mistakes

- **The file name and module name differ.** `alu.sv` must contain `module alu`.
- **A comma after the last port.** `output logic [7:0] result,` followed by `);` is an error.
- **Forgetting `[7:0]`.** Without it, a port is 1 wire, so it can only be 0 or 1.
- **A missing semicolon** after `assign ...`.
- **Misspelled port names.** The test looks for `rs`, `rt` and `result`, exactly.
