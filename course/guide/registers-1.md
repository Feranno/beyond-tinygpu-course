# Registers, part 1: remembering one number

## Where this fits

Your ALU calculates, but it forgets right away: when its inputs change, its output changes. A program like `ADD R0, R1, R2` needs places to **keep** numbers between instructions. Those places are **registers**. In tiny-gpu, each thread has its own register file, which holds "the data that each thread is performing computations on" ([Register Files](https://github.com/adam-maj/tiny-gpu#register-files)).

Each thread gets 16 registers, R0 to R15. In this step you build them in three parts:

1. **Now:** one register that remembers one number.
2. Sixteen of them, picked by number.
3. Three special ones that tell a thread who it is.

## New words

- **Clock:** a signal that goes 0, 1, 0, 1… forever. Every memory in the chip updates at the same moment: when the clock goes from 0 to 1. That moment is the **rising edge**, or **posedge**.
- **Register:** a group of flip-flops that holds a number. It only changes on a clock edge, and only when told to.
- **Flip-flop:** one bit of memory. It copies its input to its output on the rising edge, then holds it until the next edge.
- **Reset:** an input that puts the circuit back to a known starting state (here, 0). Without it, memory powers up as x (unknown).
- **Write enable:** an input that says "save a new number on this edge". When it's 0, the register keeps what it has.
- **Sequential logic:** a circuit with memory, which changes on clock edges. The ALU was combinational; registers are sequential.

## The SystemVerilog you need

### A block that runs on the clock edge: `always_ff`

```systemverilog
always_ff @(posedge clk) begin
  if (reset)
    count <= 0;
  else if (go)
    count <= count + 1;
end
```

- `always_ff` means "this block is flip-flops": memory.
- `@(posedge clk)` means "update only at the rising edge of `clk`". Between edges, `count` holds still.
- `if (reset) ... else if (go) ...` is checked from top to bottom. The **first** true condition wins and the rest are skipped. Because `reset` is checked first, reset wins over everything else. That's what you want: reset is the emergency stop.
- `<=` (read it "gets") is the assignment for flip-flops. Every `<=` in the block uses the values from *just before* the edge, and they all update together. Always use `<=` in `always_ff` and `=` in `always_comb`.

### Declaring the memory inside the module

A register that isn't a port is declared inside the module body:

```systemverilog
logic [7:0] value;          // 8 flip-flops
assign out = value;         // let the outside see it
```

## Your task

Make `module registers` in `registers.sv` with these ports. You'll use all of them by part 3. For now, the test keeps `rd` and `rs` at 0, so you can treat this as one register, **R0**.

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `clk` | input | 1 | the clock |
| `reset` | input | 1 | 1 = clear to 0 on the next edge |
| `write_en` | input | 1 | 1 = save `write_data` on the next edge |
| `rd` | input | 4 `[3:0]` | which register to write (0 for now) |
| `write_data` | input | 8 `[7:0]` | the number to save |
| `rs` | input | 4 `[3:0]` | which register to read (0 for now) |
| `rs_data` | output | 8 `[7:0]` | the number in that register |

Behaviour, on each rising edge of `clk`:

1. If `reset` is 1, the register becomes 0.
2. Otherwise, if `write_en` is 1, the register becomes `write_data`.
3. Otherwise, it keeps its number.

`rs_data` always shows what's stored. Reading needs no clock.

## Examples

One register, clock tick by clock tick:

| Tick | `reset` | `write_en` | `write_data` | R0 after the tick | Why |
|---|---|---|---|---|---|
| 1 | 1 | 0 | 0 | 0 | reset |
| 2 | 0 | 1 | 42 | 42 | write |
| 3 | 0 | 0 | 99 | 42 | `write_en` is 0: hold |
| 4 | 0 | 1 | 7 | 7 | write |
| 5 | 1 | 1 | 9 | 0 | reset wins over the write |
| 6 | 0 | 0 | 5 | 0 | hold |

Why `<=` matters: two registers, `a = 1` and `b = 2`, after one clock edge:

```systemverilog
always_ff @(posedge clk) begin
  a <= b;      // a becomes 2
  b <= a;      // b becomes 1: the OLD a. They swap.
end

always_ff @(posedge clk) begin
  a = b;       // a becomes 2 right away
  b = a;       // b reads the NEW a: 2. Both are 2; nothing swapped.
end
```

Real flip-flops all update at once. `<=` describes that.

## How the test checks it

- After reset, `rs_data` is 0.
- A tick with `write_en = 1` and `write_data = 42` gives 42.
- A tick with `write_en = 0` and `write_data = 99` keeps 42.
- A tick with **both** `reset = 1` and `write_en = 1` gives 0: reset wins.

## Common mistakes

- **Two separate `if`s** instead of `if ... else if`. Then the second one also runs during a reset, and the write overwrites the reset. The last test catches this.
- **`=` instead of `<=`** inside `always_ff`.
- **Forgetting `begin` / `end`** when an `if` controls more than one line. Without them, only the first line belongs to the `if`.
- **Writing `rs_data` inside `always_ff`.** Then reading would wait a clock. Keep the stored value in its own `logic`, and `assign` it to `rs_data`.
