# Exercise 1: the register file

**File:** `rtl/registers.sv` · **Test:** `make test-registers` (or press **Run tests** in the playground)

You'll build the place where each thread keeps its numbers. It's 16 registers,
like 16 copies of your breadboard A register, plus the logic that picks which
ones to read and which one to write. This page goes in order: the picture, every
name you'll meet, when things happen, then five small steps, each with a check.

---

## 1. The picture

On your 8-bit computer, the A register held a number. A control line (AI) said
"load from the bus now", and another (AO) said "put your value on the bus now".

Our GPU's instructions name registers by **number** instead. An instruction like

```
ADD R1, R2, R3        means: R1 = R2 + R3
```

needs to read two registers (R2 and R3) and later write one (R1). So instead of a
separate AO line per register, the register file has **selectors**: you give it
the number 2, and R2's value comes out.

```
                        one thread's register file
                 ┌──────────────────────────────────────┐
 rs_addr (=2) ──▶│ R0                                   │──▶ rs_data  (R2's value)
 rt_addr (=3) ──▶│ R1                                   │──▶ rt_data  (R3's value)
                 │ ...        general purpose, read/write│
                 │ R12                                  │
 block_id ──────▶│ R13  %blockIdx   copied every clock  │
                 │ R14  %blockDim   set at reset only   │
                 │ R15  %threadIdx  set at reset only   │
                 └──────────────────────────────────────┘
                                    ▲
             write port: rd_addr (=1) picks the register,
             reg_src picks which value goes in:
             alu_out  /  lsu_out  /  immediate
```

Every thread has its **own** register file. The GPU core has 4 threads, so it has
4 of these. All 4 get the *same* `rs_addr` (everyone runs the same instruction)
but each holds *different* numbers. That's how one program works on different data.

**Why R13 to R15?** They let a thread find out who it is. Thread 2 of block 1
reads R15 and gets 2, reads R13 and gets 1. A kernel uses them to compute which
piece of data is its own, for example `index = blockIdx * blockDim + threadIdx`.
They're **read-only**: writes to them are ignored.

---

## 2. Every name in the file

**Parameters** are knobs set when the chip is built, not wires. They're fixed while it runs.

| Name | Default | Plain meaning |
|---|---|---|
| `DATA_BITS` | 8 | how wide each register is, in bits (your computer: 8) |
| `NUM_REGS` | 16 | how many registers each thread has |
| `THREADS_PER_BLOCK` | 4 | how many threads run together on one core. Goes into R14 |
| `THREAD_ID` | 0 | which thread this register file belongs to (0, 1, 2 or 3). Goes into R15. Each copy of the register file is built with a different value |
| `REG_BITS` | 4 | how many bits it takes to write a register number. 16 registers → 4 bits (0 to 15). Worked out for you from `NUM_REGS` |

**Inputs** (wires coming in):

| Name | Width | Plain meaning |
|---|---|---|
| `clk` | 1 | the clock. Things only change on its rising edge |
| `reset` | 1 | when high on a clock edge: put everything back to its starting value |
| `enable` | 1 | is this thread in use? If a launch has 6 threads, the second block's threads 2 and 3 are switched off (`enable = 0`) and must do nothing |
| `block_id` | `DATA_BITS` | which block this core is running right now, from the dispatcher. Goes into R13 |
| `request` | 1 | high for one clock when the core is in its REQUEST stage: "read your registers now" |
| `update` | 1 | high for one clock when the core is in its UPDATE stage: "write the result now" |
| `rs_addr` | `REG_BITS` | **r**egister **s**ource: number of the first register to read. (`rs` and `rt` are traditional names from the MIPS processor; read them as "source 1" and "source 2") |
| `rt_addr` | `REG_BITS` | number of the second register to read |
| `rd_addr` | `REG_BITS` | **r**egister **d**estination: number of the register to write |
| `reg_write_enable` | 1 | from the decoder: "this instruction writes a register". ADD does, STR (store) doesn't |
| `reg_src` | 2 | from the decoder: where the value to write comes from (see below) |
| `immediate` | `DATA_BITS` | a number written inside the instruction itself, like the 42 in `CONST R1, 42` |
| `alu_out` | `DATA_BITS` | the result from this thread's ALU (for ADD, SUB, MUL, DIV) |
| `lsu_out` | `DATA_BITS` | the value this thread's LSU loaded from memory (for LDR) |

**Outputs** (wires going out):

| Name | Width | Plain meaning |
|---|---|---|
| `rs_data` | `DATA_BITS` | the value of register number `rs_addr`, captured during REQUEST |
| `rt_data` | `DATA_BITS` | the value of register number `rt_addr`, captured during REQUEST |

**`reg_src` values** (defined in `rtl/gpu_pkg.sv`, which every module shares):

| Value | Used by | Write this into `rd_addr` |
|---|---|---|
| `REG_SRC_ALU` | ADD, SUB, MUL, DIV | `alu_out` |
| `REG_SRC_LSU` | LDR | `lsu_out` |
| `REG_SRC_CONST` | CONST | `immediate` |

---

## 3. When things happen

Your 8-bit computer ran each instruction as a few microcode steps (T0, T1, T2...)
driven by a step counter. Our GPU core does the same with six named steps, called
**stages**:

| Stage | What happens | Register file's job |
|---|---|---|
| FETCH | get the instruction from program memory | nothing |
| DECODE | turn it into control signals (`rd_addr`, `reg_src`...) | nothing |
| **REQUEST** | read registers, start any memory access | `request` is high: copy two registers into `rs_data`, `rt_data` |
| WAIT | wait for memory, if needed | nothing (outputs hold steady) |
| EXECUTE | ALU calculates | nothing (outputs hold steady, the ALU is using them) |
| **UPDATE** | save the result | `update` is high: write one register |

So the register file only acts in two of the six stages. The rest of the time
its outputs must **not** change, because the ALU and LSU are reading them.

---

## 4. Build it in five steps

Each step adds one idea. After each one, run the tests and check that the named
tests pass. The others will keep failing until later steps, and that's expected.
In a terminal you can run just one test:
`make test-registers TEST=test_reset_values`.

### Step 1: declare the 16 registers

**Idea:** an *array* is many registers of the same width with one name. You
pick one with `name[number]`.

```systemverilog
logic [7:0] mem [4];     // 4 registers, each 8 bits: mem[0] .. mem[3]
```

The first `[...]` (before the name) is the width of each one. The second (after
the name) is how many. Use the parameters instead of 7 and 4 so the file still
works if someone changes them.

✅ **Check:** the tests compile and run (they'll fail, but you see a results
table instead of a "syntax error").

### Step 2: reset

**Idea:** on a reset clock edge, every flip-flop gets its starting value.
On your breadboard, registers held random junk at power-on until you hit reset.
Here, unreset registers hold `X` (unknown).

You need, inside `always_ff @(posedge clk) begin ... end`:

- R0 to R13 → 0. A `for` loop saves writing 14 lines:
  ```systemverilog
  for (int i = 0; i < 4; i++) mem[i] <= '0;   // '0 = "all zeros, any width"
  ```
  A loop here doesn't run over time. It's shorthand that unrolls into 14 parallel
  assignments, all happening on the same clock edge.
- R14 → `THREADS_PER_BLOCK`, R15 → `THREAD_ID`. These parameters are plain
  integers (32 bits), so trim them to your width with a cast: `DATA_BITS'(THREAD_ID)`.
  Name the registers with parameter math: R15 is `NUM_REGS-1`, R14 is `NUM_REGS-2`.
- `rs_data` and `rt_data` → 0.

Everything in reset goes inside **one** `if (reset) begin ... end`. Without
`begin ... end`, an `if` only covers the *single next line*.

✅ **Check:** still compiles. (The reset test also needs reads, which come next.)

### Step 3: reads

**Idea:** in REQUEST, copy two registers to the outputs. `mem[some_number]`
picks a register by a number that arrives on wires, like an address into RAM.

After the reset part, add `else if (enable) begin ... end`, and inside it, when
`request` is high, copy register `rs_addr` into `rs_data` and register `rt_addr`
into `rt_data`. Two lines, so wrap them in `begin ... end`.

✅ **Check:** `test_reset_values` passes.

### Step 4: R13 follows `block_id`

**Idea:** some registers are updated every clock, not only on a stage.

Inside `else if (enable)` (but not inside the `request` part), copy `block_id`
into R13 (`NUM_REGS-3`) on every clock.

✅ **Check:** `test_block_idx_follows_dispatcher` and `test_special_registers_read_only` pass.

### Step 5: writes

**Idea:** a `case` statement picks one of several options, like a multiplexer chip.

```systemverilog
case (sel)
  OPTION_A: out <= x;
  OPTION_B: out <= y;
  default:  ;              // anything else: do nothing
endcase
```

Write register `rd_addr` only when **all** of these are true: `update`,
`reg_write_enable`, and `rd_addr` is below R13 (so R13 to R15 stay read-only).
In SystemVerilog, "and" between conditions is `&&`. Then use `case (reg_src)` to
pick `alu_out`, `lsu_out` or `immediate`.

✅ **Check:** all 7 tests pass.

---

## 5. Rules to keep in front of you

- Inside `always_ff`, every assignment uses `<=`, never `=`.
- One `always_ff` block for this whole file. Never assign the same signal in two blocks.
- More than one line under an `if`? Wrap them in `begin ... end`.
- Use only names from the tables above. If it's not in a table, it doesn't exist
  (`outputs`, `R13` and `N` aren't signals).

## 6. Mistakes people make here

| You see | Likely cause |
|---|---|
| `syntax error` on a line | missing `begin`/`end`, `;`, or parentheses around an `if` condition |
| `Unable to bind wire/reg/memory 'X'` | a name that doesn't exist (typo, or not declared) |
| `contains non-0/1 values` | something is `X`: a register or output isn't set in reset |
| R14/R15 wrong only after other tests | a write reached R13 to R15; check the `rd_addr` guard |
| `test_outputs_hold_between_requests` fails | reads happen outside `request` |

When all 7 tests pass, paste your file in the thread for a review.
