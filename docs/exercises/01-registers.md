# Step 3 exercise · The register file: each thread's 16 numbers, and the three that tell it who it is

**File:** `rtl/registers.sv` · **Test:** `make test-registers` (or press **Run tests** in the playground)

## Where you are

The lessons taught each idea on a small circuit. The four exercises are the real
GPU parts those circuits stood in for. This one is the real version of Step 3.

1. Warm-up: draw with wires. The ball as a fixed circuit.
2. Step 1: registers and logic. Register, adder, program counter.
3. **Steps 2–3: four lanes** ← this exercise: the register file each lane keeps.
4. Steps 4–5: waiting for memory. The LSU (exercise 2) and the scheduler (exercise 3).
5. Step 6: one complete core, `rtl/core.sv`.
6. Step 7: handing out work. The dispatcher (exercise 4).
7. Steps 8–9: shared memory, then your own program draws the ball.

Do the Steps 2–3 lesson first (`lessons/02-four-at-once`). New to the six
stages or blocks? Read [the big picture](../concepts.md) too.

## The problem this file solves

Start here's first chip took 123,072 clocks to draw the ball, because it did one
pixel at a time. Step 2's fix is **four lanes**: four ALUs that all obey one
decoder, so one instruction does four pixels' work. That made the GPU 3.6×
faster.

But four lanes obeying the same instruction will compute the same answer,
unless each lane has **its own numbers** to work on. `ADD R1, R2, R3` must add
lane 0's R2 and R3 in lane 0, and lane 3's R2 and R3 in lane 3. So each lane
(each thread) needs its own private set of registers. That's this file. The
core builds 4 copies of it, one per thread.

There's a second problem. Every lane starts with the same registers and runs
the same instructions, so they would stay identical forever. Something has to
be different in each lane from the very start. That's R13 to R15: three
registers that tell a thread **who it is**, so it can work out which pixel to draw.

![Where it fits](../img/where-registers.svg)

## You already built most of this

| Lesson task | What it taught | Where it is in `rtl/registers.sv` |
|---|---|---|
| `register.sv` (Step 1) | a register that loads on a clock edge | each of the 16 registers |
| `shelf.sv` (Steps 2–3) | four registers picked by a **number**: `regs[write_number] <= value` | 16 registers picked by `rs_addr`, `rt_addr` and `rd_addr` |
| `whoami.sv` (Steps 2–3) | register 3 always reads as the lane's `id`, and refuses writes | R15 = `THREAD_ID`, R14 = `THREADS_PER_BLOCK`, R13 = `block_id`, all read-only |

Three things are new:

1. **Two reads at once.** `ADD R1, R2, R3` needs R2 and R3 in the same instruction,
   so there are two read numbers (`rs_addr`, `rt_addr`) and two outputs.
2. **Reads are clocked.** In `shelf.sv` the read came straight out with an
   `assign`. Here the value is **captured** into `rs_data`/`rt_data` in the
   REQUEST stage and then held still while the ALU uses it.
3. **Three places a written value can come from**: the ALU, memory, or a number
   inside the instruction.

<details>
<summary>The finished circuit. Open it after your tests pass, and compare.</summary>

![registers.sv, wire by wire](../img/map-registers.svg)

This is the finished `rtl/registers.sv` you're building. Each box is an `always` block or `assign` the steps ask for, each wire is a port or signal with its real name, and the black tags are the values in one example. When your tests pass, your file matches this picture.

</details>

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

![The register file](../img/registers.svg)

**Why R13 to R15?** They let a thread find out who it is. Thread 2 of block 1
reads R15 and gets 2, reads R13 and gets 1. A kernel uses them to compute which
piece of data is its own. The ball kernel starts like this:

```
MUL R0, R13, R14      ; block 1 × 4 threads per block = 4
ADD R0, R0, R15       ; 4 + thread 2 = 6  → this thread draws pixel 6
```

They're **read-only**: writes to them are ignored. If a program could overwrite
R15, two threads could end up drawing the same pixel.

---

## 2. Every name in the file

**Parameters** are knobs set when the chip is built, not wires. They're fixed while it runs.

| Name | Default | Plain meaning |
|---|---|---|
| `DATA_BITS` | 8 | how wide each register is, in bits (your computer: 8) |
| `NUM_REGS` | 16 | how many registers each thread has |
| `THREADS_PER_BLOCK` | 4 | how many threads run together on one core. Goes into R14 |
| `THREAD_ID` | 0 | which thread this register file belongs to (0, 1, 2 or 3). Goes into R15. Each copy of the register file is built with a different value. The test builds it with 2 |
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

Each instruction passes through [six stages](../concepts.md#the-six-stages).
The register file acts in two of them:

| Stage | What happens | Register file's job |
|---|---|---|
| FETCH | get the instruction from program memory | nothing |
| DECODE | turn it into control signals (`rd_addr`, `reg_src`...) | nothing |
| **REQUEST** | read registers, start any memory access | `request` is high: copy two registers into `rs_data`, `rt_data` |
| WAIT | wait for memory, if needed | nothing (outputs hold steady) |
| EXECUTE | ALU calculates | nothing (outputs hold steady, the ALU is using them) |
| **UPDATE** | save the result | `update` is high: write one register |

The rest of the time its outputs must **not** change, because the ALU and LSU are reading them.

### One instruction, clock by clock

Thread 2 runs `ADD R1, R2, R3`, with R2 = 5 and R3 = 7 already stored. "After
the edge" means the value the flip-flops hold once that clock's rising edge has passed.

| Stage | Inputs this clock | After the edge |
|---|---|---|
| DECODE | the decoder sets `rs_addr` = 2, `rt_addr` = 3, `rd_addr` = 1, `reg_src` = ALU, `reg_write_enable` = 1 | nothing changes |
| REQUEST | `request` = 1 | `rs_data` = 5, `rt_data` = 7 |
| WAIT | (ADD doesn't touch memory) | `rs_data`, `rt_data` still 5 and 7 |
| EXECUTE | the ALU adds them: `alu_out` = 12 | still 5 and 7 |
| UPDATE | `update` = 1 | **R1 = 12** |

The other three threads do exactly the same clocks, with their own R2 and R3.
That's how one decoder drives four different answers.

---

## 4. Build it in five steps

Each step adds one idea. After each one, run the tests and check that the named
tests pass. The others will keep failing until later steps, and that's expected.
In a terminal you can run just one test:
`make test-registers TEST=test_reset_values`.

### Step 1: declare the 16 registers

**Idea:** an *array* is many registers of the same width with one name. You
pick one with `name[number]`. It's `shelf.sv`'s `regs`, with 16 instead of 4.

```systemverilog
logic [7:0] mem [4];     // 4 registers, each 8 bits: mem[0] .. mem[3]
```

The first `[...]` (before the name) is the width of each one. The second (after
the name) is how many. Use the parameters instead of 7 and 4 so the file still
works if someone changes them.

✅ **Check:** the tests compile and run (they'll fail, but you see a results
table instead of a "syntax error").

<details>
<summary>Hint: the line</summary>

```systemverilog
logic [DATA_BITS-1:0] mem [___];
```
</details>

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

<details>
<summary>Hint: the skeleton</summary>

```systemverilog
always_ff @(posedge clk) begin
  if (reset) begin
    for (int i = 0; i < NUM_REGS-2; i++) mem[i] <= '0;   // R0 .. R13
    mem[NUM_REGS-2] <= DATA_BITS'(___);                  // R14
    mem[NUM_REGS-1] <= DATA_BITS'(___);                  // R15
    rs_data <= '0;
    rt_data <= '0;
  end
end
```
</details>

### Step 3: reads

**Idea:** in REQUEST, copy two registers to the outputs. `mem[some_number]`
picks a register by a number that arrives on wires, like an address into RAM.

After the reset part, add `else if (enable) begin ... end`, and inside it, when
`request` is high, copy register `rs_addr` into `rs_data` and register `rt_addr`
into `rt_data`. Two lines, so wrap them in `begin ... end`.

✅ **Check:** `test_reset_values` passes.

<details>
<summary>Hint: the skeleton</summary>

```systemverilog
  end else if (enable) begin
    if (request) begin
      rs_data <= mem[___];
      rt_data <= mem[___];
    end
  end
```
</details>

### Step 4: R13 follows `block_id`

**Idea:** some registers are updated every clock, not only on a stage.

Inside `else if (enable)` (but not inside the `request` part), copy `block_id`
into R13 (`NUM_REGS-3`) on every clock. When the dispatcher gives this core a
new block, R13 shows the new number on the next clock.

✅ **Check:** `test_block_idx_follows_dispatcher` and `test_special_registers_read_only` pass.

<details>
<summary>Hint: the line</summary>

```systemverilog
    mem[NUM_REGS-3] <= ___;
```
</details>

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

This is `whoami.sv`'s `write_number != 3` guard, made wider: there it protected
one register, here it protects three.

✅ **Check:** all 7 tests pass.

<details>
<summary>Hint: the skeleton</summary>

```systemverilog
    if (update && reg_write_enable && rd_addr < ___) begin
      case (reg_src)
        REG_SRC_ALU:   mem[rd_addr] <= ___;
        REG_SRC_LSU:   mem[rd_addr] <= ___;
        REG_SRC_CONST: mem[rd_addr] <= ___;
        default: ;
      endcase
    end
```
</details>

---

## 5. What each test checks

| Test | What it does | Passes after |
|---|---|---|
| `test_reset_values` | after reset, reads R0 to R12 (all 0), then R14 and R15 (4 and 2) | step 3 |
| `test_write_from_each_source` | writes R1 from the ALU, R2 from the LSU and R3 from the instruction, then reads them back | step 5 |
| `test_all_general_registers` | writes a different value into each of R0 to R12, then reads every one, in pairs | step 5 |
| `test_special_registers_read_only` | tries to write R13, R14 and R15. They must keep 5 (from `block_id`), 4 and 2 | step 4 |
| `test_block_idx_follows_dispatcher` | sets `block_id` to 1, reads R13, then 7, reads again | step 4 |
| `test_no_write_without_permission` | tries to write R4 with one of `update`, `reg_write_enable` and `enable` off each time. R4 must keep 50 | step 5 |
| `test_outputs_hold_between_requests` | reads R1 = 10 and R2 = 20, then swaps `rs_addr`/`rt_addr` and writes 99 into R1, all without `request`. The outputs must still be 10 and 20 | step 5 |

## 6. Rules to keep in front of you

- Inside `always_ff`, every assignment uses `<=`, never `=`.
- One `always_ff` block for this whole file. Never assign the same signal in two blocks.
- More than one line under an `if`? Wrap them in `begin ... end`.
- Use only names from the tables above. If it's not in a table, it doesn't exist
  (`outputs`, `R13` and `N` aren't signals).

## 7. Mistakes people make here

| You see | Likely cause |
|---|---|
| `syntax error` on a line | missing `begin`/`end`, `;`, or parentheses around an `if` condition |
| `Unable to bind wire/reg/memory 'X'` | a name that doesn't exist (typo, or not declared) |
| `contains non-0/1 values` | something is `X`: a register or output isn't set in reset |
| R14/R15 wrong only after other tests | a write reached R13 to R15; check the `rd_addr` guard |
| `test_outputs_hold_between_requests` fails | reads happen outside `request` |
| R13 always 0 | the `block_id` copy is inside `if (request)`, or outside `else if (enable)` |

---

## Check yourself

<details>
<summary>1. Why are reads captured into `rs_data` in REQUEST, instead of coming straight out with an `assign` like in `shelf.sv`?</summary>

In UPDATE this instruction writes a register, which may be one it read. `ADD R1,
R1, R2` reads R1 and writes R1. If the read came straight out, then the moment R1
changed, the ALU's input would change too. Capturing the values in REQUEST
freezes them for the whole instruction, however long WAIT lasts.
</details>

<details>
<summary>2. A launch has 6 threads. What does thread 3 of block 1 do, and why does `enable` matter here?</summary>

Block 1 holds threads 4 to 7 of the launch, but only 4 and 5 exist. Its lanes 2
and 3 are switched off (`enable = 0`). They still receive every `request` and
`update`, but must not change anything. Otherwise they'd store results for
pixels that don't exist, and the LSU next door would write them into memory.
</details>

<details>
<summary>3. Why does each thread need its own register file, but only one decoder per core?</summary>

The decoder works out **what** to do: "add R2 and R3, put it in R1". That's the
same for every thread, so one is enough. The register file holds **what to do
it to**, which is different in every thread. This split is Step 2's whole idea:
copy the cheap per-thread parts, share the expensive control.
</details>

## What comes next

Your register file can now hold numbers and tell a thread who it is. But only
three instructions put a new number in it: arithmetic, `CONST`, and `LDR`. The
last one needs memory, which is slow and unpredictable. Exercise 2 builds the
part that fetches it: the [load/store unit](02-lsu.md).
