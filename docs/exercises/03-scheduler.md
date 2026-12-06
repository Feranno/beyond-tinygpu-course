# Step 5 exercise · The scheduler: walk four threads through each instruction together

**File:** `rtl/scheduler.sv` · **Test:** `make test-scheduler` (or press **Run tests** in the playground)

## Where you are

The lessons taught each idea on a small circuit. The four exercises are the real
GPU parts those circuits stood in for. This one is the real version of Step 5.

1. Warm-up: draw with wires. The ball as a fixed circuit.
2. Step 1: registers and logic. Register, adder, program counter.
3. Steps 2–3: four lanes. The register file (exercise 1).
4. **Steps 4–5: waiting for memory** ← this exercise: the scheduler, Step 5. The LSU (exercise 2) was Step 4.
5. Step 6: one complete core, `rtl/core.sv`.
6. Step 7: handing out work. The dispatcher (exercise 4).
7. Steps 8–9: shared memory, then your own program draws the ball.

Do the Steps 4–5 lesson (`lessons/03-waiting`) and exercise 2 first. The
scheduler waits on the LSUs.

## The problem this file solves

Every instruction takes several clocks: fetch it, decode it, read registers,
maybe wait for memory, calculate, write the result. Some part of the core has to
say **which of those it's doing right now**, so the register file knows when to
read, the ALU when to calculate, and so on. On your breadboard that was the
microcode step counter.

A GPU core adds one complication. Its four lanes share one decoder, so they must
all be on the same instruction, in the same stage, at the same time. That's
called **lockstep**. If lane 2's load takes 9 clocks and lane 0's takes 3, the
whole core waits 9. The circuit that keeps everyone together, and holds them
until the slowest lane is ready, is the **scheduler**. One per core.

This is also where Start here's numbers come from. The first chip's ALU was busy
1 clock in 20 because the scheduler spent most clocks in FETCH or WAIT, and the
ALUs only work in EXECUTE. Counting the clocks your scheduler spends in each state
is how you'd measure that yourself.

![Where it fits](../img/where-scheduler.svg)

## You already built most of this

| Lesson task | What it taught | Where it is in `rtl/scheduler.sv` |
|---|---|---|
| `counter.sv` (Step 1) | a register that steps forward each clock, or loads a new value | `current_pc`, which loads `next_pc` in UPDATE |
| `steps.sv` (Steps 4–5) | step 0 to 5 and back, but stay at step 3 while any `busy` wire is 1 | `core_state` stepping FETCH … UPDATE, staying in WAIT while any `lsu_busy` bit is 1 |
| `busy.sv` (Steps 4–5) | a 1-bit flag that remembers "finished" | `done`, set when the program reaches `RET` |

Three things are new:

1. **Names instead of numbers**: `CORE_FETCH` instead of 0, from an enum.
2. **A start and an end**: IDLE waits for the dispatcher's `start`, and DONE is where the core stops after `RET`.
3. **FETCH waits too**, because program memory is slow as well.

<details>
<summary>The finished circuit. Open it after your tests pass, and compare.</summary>

![scheduler.sv, wire by wire](../img/map-scheduler.svg)

This is the finished `rtl/scheduler.sv` you're building. Each box is an `always` block or `assign` the steps ask for, each wire is a port or signal with its real name, and the black tags are the values in one example. When your tests pass, your file matches this picture.

</details>

---

## 1. The picture

On your breadboard, a 3-bit counter stepped through T0, T1, T2, T3, T4 for every
instruction, then reset to T0. Each step lit up different control lines.

The scheduler is the same counter, with named steps instead of numbers, and two
differences: some steps **wait** (memory is slow), and the next instruction's
address comes from the PC module.

![The scheduler's loop](../img/scheduler-states.svg)

The scheduler doesn't do any work itself. It only says *which stage it is*.
The core turns `core_state` into the one-clock signals you've already met:
`request` for the register file and LSU when the state is REQUEST, `execute` for
the ALU and PC in EXECUTE, `update` in UPDATE, and so on.

**Lockstep:** there's one scheduler per core, and all 4 threads obey it. Thread 3
can't move on to EXECUTE while thread 1 is still waiting for memory: everyone
waits for the slowest. That's the price of sharing one decoder and one
scheduler, and it's why memory latency hurts GPUs.

---

## 2. Every name in the file

**Parameters:**

| Name | Default | Plain meaning |
|---|---|---|
| `THREADS_PER_BLOCK` | 4 | threads in this core, so how many LSUs to wait for |
| `PROGRAM_ADDR_BITS` | 8 | width of an instruction address (8 → 256 instructions) |

**Inputs:**

| Name | Plain meaning |
|---|---|
| `clk`, `reset` | clock; go back to the start |
| `start` | from the dispatcher: 1 = this core has a block to run |
| `fetcher_state` | from the fetcher: `FETCH_FETCHED` means the instruction has arrived |
| `lsu_busy` | one bit per thread: 1 = that thread's LSU is still working (REQUESTING or WAITING) |
| `decoded_ret` | from the decoder: 1 = the current instruction is RET ("this thread is finished") |
| `next_pc` | from thread 0's PC module: the address of the next instruction (`current_pc + 1`, or a branch target) |

**Outputs:**

| Name | Plain meaning |
|---|---|
| `core_state` | which stage the core is in now (one of the values below) |
| `current_pc` | the address of the instruction being run. The fetcher reads it |
| `done` | 1 = the block finished. The dispatcher sees it and gives the core a new block |

**`core_state` values** (an enum in `rtl/gpu_pkg.sv`):

| Value | Stage | Lasts |
|---|---|---|
| `CORE_IDLE` | waiting for `start` | until start |
| `CORE_FETCH` | get the instruction from program memory | until `fetcher_state == FETCH_FETCHED` |
| `CORE_DECODE` | the decoder turns it into control signals | 1 clock |
| `CORE_REQUEST` | registers are read; LSUs start any memory access | 1 clock |
| `CORE_WAIT` | wait for memory | while any `lsu_busy` bit is 1 (at least 1 clock) |
| `CORE_EXECUTE` | ALUs calculate; PCs work out `next_pc` | 1 clock |
| `CORE_UPDATE` | registers are written; move to the next instruction | 1 clock |
| `CORE_DONE` | every thread hit RET | until the core is reset |

**Why does only thread 0's `next_pc` matter?** All threads run the same
instructions and (for now) take the same branches, so their `next_pc`s are
equal. Letting threads disagree is called *branch divergence*: a later step on
the Map.

---

## 3. When things happen

The scheduler *is* the "when". One instruction, with no memory access, looks
like this, one clock per row:

| Clock | `core_state` | What the rest of the core does |
|---|---|---|
| 1 | FETCH | fetcher reads `current_pc` (may take several clocks) |
| 2 | DECODE | decoder reads the instruction |
| 3 | REQUEST | register files capture `rs_data`, `rt_data` |
| 4 | WAIT | nobody's busy, so this lasts one clock |
| 5 | EXECUTE | ALUs store results, PCs compute `next_pc` |
| 6 | UPDATE | registers written; `current_pc <= next_pc` |
| 7 | FETCH | next instruction |

### The same, for a load

Now `LDR R1, R2` at address 5, where the fetcher takes 2 clocks and the slowest
lane's memory trip keeps its LSU busy for 4 clocks:

| Clock | `core_state` | `fetcher_state` | `lsu_busy` | At the edge |
|---|---|---|---|---|
| 1 | FETCH | FETCHING | 0000 | stay: not fetched yet |
| 2 | FETCH | FETCHED | 0000 | → DECODE |
| 3 | DECODE | | 0000 | → REQUEST |
| 4 | REQUEST | | 0000 | → WAIT. The LSUs leave IDLE on this same edge |
| 5 | WAIT | | 1111 | stay |
| 6 | WAIT | | 0101 | stay: lanes 0 and 2 are still busy |
| 7 | WAIT | | 0100 | stay: lane 2 is the slowest |
| 8 | WAIT | | 0100 | stay |
| 9 | WAIT | | 0000 | → EXECUTE |
| 10 | EXECUTE | | 0000 | → UPDATE |
| 11 | UPDATE | | 0000 | `current_pc` ← 6, → FETCH |

11 clocks for one instruction, and the ALUs did nothing in any of them (an LDR
doesn't use them). Six of the 11 were spent waiting. That's why Start here's
first chip was so slow.

---

## 4. Build it in three steps

### Step 1: reset, and IDLE waiting for start

**Idea:** a state machine is one `always_ff` with a `case` on the state, just
like the LSU.

On reset: `core_state <= CORE_IDLE`, `current_pc <= '0`, `done <= 1'b0`.
Otherwise, `case (core_state)`, and for now only one branch: in `CORE_IDLE`, if
`start` is 1, move to `CORE_FETCH`. Add `default: ;` at the end of the case.

✅ **Check:** `test_idle_until_start` passes.

<details>
<summary>Hint: the skeleton</summary>

```systemverilog
always_ff @(posedge clk) begin
  if (reset) begin
    core_state <= CORE_IDLE; current_pc <= '0; done <= 1'b0;
  end else begin
    case (core_state)
      CORE_IDLE: if (___) core_state <= CORE_FETCH;
      default: ;
    endcase
  end
end
```
</details>

### Step 2: the stages that go straight on, and the two that wait

**Idea:** a stage that lasts one clock always moves to the next state. A stage
that waits only moves when its condition is true; otherwise it doesn't assign
`core_state`, so the flip-flops hold it (like your '173 with load low).

- `CORE_FETCH`: move to DECODE only when `fetcher_state == FETCH_FETCHED`.
- `CORE_DECODE` → REQUEST, `CORE_REQUEST` → WAIT: always.
- `CORE_WAIT`: move to EXECUTE only when **no** LSU is busy. "All bits are 0"
  is `lsu_busy == '0`. (In `steps.sv` you wrote the opposite, "stay while
  `|busy`". Both say the same thing.)
- `CORE_EXECUTE` → UPDATE: always.

✅ **Check:** `test_fetch_waits_for_fetcher` passes too. (The other tests also
check what happens after UPDATE, which is step 3.)

<details>
<summary>Hint: the skeleton</summary>

```systemverilog
      CORE_FETCH:   if (fetcher_state == ___) core_state <= CORE_DECODE;
      CORE_DECODE:  core_state <= CORE_REQUEST;
      CORE_REQUEST: core_state <= ___;
      CORE_WAIT:    if (lsu_busy == ___) core_state <= CORE_EXECUTE;
      CORE_EXECUTE: core_state <= ___;
```
</details>

### Step 3: UPDATE, and finishing

**Idea:** UPDATE is the only stage with a choice of where to go next.

In `CORE_UPDATE`:
- If `decoded_ret`: set `done` to 1 and move to `CORE_DONE`. Don't touch the PC.
- Otherwise: `current_pc <= next_pc`, and go back to `CORE_FETCH`.

`CORE_DONE` needs no code: nothing leaves it except reset. When the dispatcher
sees `done`, it resets this core and gives it a new block (exercise 4).

✅ **Check:** all 6 tests pass.

<details>
<summary>Hint: the skeleton</summary>

```systemverilog
      CORE_UPDATE:
        if (decoded_ret) begin
          done <= ___; core_state <= CORE_DONE;
        end else begin
          current_pc <= ___; core_state <= CORE_FETCH;
        end
```
</details>

---

## 5. What each test checks

The test plays the rest of the core: it decides when the instruction has been
fetched, which LSUs are busy, and whether the instruction is a `RET`.

| Test | What it does | Passes after |
|---|---|---|
| `test_idle_until_start` | 3 clocks without `start`: must stay IDLE with `done` 0 and PC 0. Then `start`: must go to FETCH | step 1 |
| `test_fetch_waits_for_fetcher` | the fetcher takes 5 clocks: must see FETCH 5 times, then DECODE | step 2 |
| `test_stage_order` | one plain instruction: FETCH, DECODE, REQUEST, WAIT, EXECUTE, UPDATE, FETCH, one clock each | step 3 |
| `test_wait_waits_for_lsus` | `lsu_busy` = 0101 for 4 clocks: must see WAIT exactly 4 times, then EXECUTE, UPDATE, FETCH | step 3 |
| `test_pc_advances` | four instructions with `next_pc` = 1, 2, 9 and 3 (the 9 is a jump): `current_pc` must follow | step 3 |
| `test_ret_finishes` | an instruction, then a `RET`: must end in DONE with `done` = 1, PC still 1, and stay there | step 3 |

## 6. Rules to keep in front of you

- One `always_ff`, every assignment `<=`, one `case (core_state)`.
- Only assign `core_state` when it should change. Holding needs no code.
- The scheduler never looks at instructions or data. It only reacts to the
  fetcher, the LSUs, `decoded_ret` and `start`.

## 7. Mistakes people make here

| You see | Likely cause |
|---|---|
| `stages seen: FETCH DECODE ...` doesn't match | a stage moves to the wrong next state, or waits when it shouldn't |
| FETCH lasts 1 clock even while fetching | FETCH doesn't check `fetcher_state` |
| `WAIT should last while any lsu_busy bit is 1` | WAIT checks only one bit, or uses `!= '1` (not all busy) instead of `== '0` (none busy) |
| `current_pc should be ...` | UPDATE doesn't copy `next_pc`, or copies it in a different stage |
| `RET must not move the PC` | `current_pc <= next_pc` happens before checking `decoded_ret` |

---

## Check yourself

<details>
<summary>1. The fetcher takes 3 clocks and the instruction is an ADD. How many clocks does the instruction take?</summary>

8: FETCH for 3, then DECODE, REQUEST, WAIT (one clock, since nobody's busy),
EXECUTE and UPDATE for one each. The ALU works in 1 of those 8.
</details>

<details>
<summary>2. What goes wrong if WAIT moves on when `lsu_busy != '1` instead of `lsu_busy == '0`?</summary>

`!= '1` means "not every lane is busy", so the core would move on as soon as
**one** lane's load finished. In UPDATE, the other lanes would write whatever
was left in their `lsu_out`, an old value. The `0101` test case catches this:
two lanes are idle from the start, so `!= '1` is true straight away.
</details>

<details>
<summary>3. Start here says two warps match two cores' speed with 11,456 fewer gates. Which of your scheduler's states are the warps taking advantage of?</summary>

WAIT (and FETCH). While one warp's scheduler sits there, the core's ALUs do
nothing. A second warp has its own registers and PC, so it can use EXECUTE
during those clocks. A second core gets the same speed by copying the ALUs too,
which costs the extra gates.
</details>

## What comes next

You now have every part of a core: registers, ALU, program counter, LSU and
scheduler. Step 6 wires them together in `rtl/core.sv` (already written: read
its [guide](../modules/core.md) and run `make test-core`). A core runs one block
of 4 threads. To use two cores, something has to cut the job into blocks and
hand them out. That's exercise 4, the [dispatcher](04-dispatcher.md).
