# Step 7 exercise · The dispatcher: deal blocks of threads to free cores until the job is done

**File:** `rtl/dispatcher.sv` · **Test:** `make test-dispatcher` (or press **Run tests** in the playground)

## Where you are

The lessons taught each idea on a small circuit. The four exercises are the real
GPU parts those circuits stood in for. This one is the real version of Step 7.

1. Warm-up: draw with wires. The ball as a fixed circuit.
2. Step 1: registers and logic. Register, adder, program counter.
3. Steps 2–3: four lanes. The register file (exercise 1).
4. Steps 4–5: waiting for memory. The LSU (exercise 2) and the scheduler (exercise 3).
5. Step 6: one complete core, `rtl/core.sv`.
6. **Step 7: handing out work** ← this exercise: the dispatcher.
7. Steps 8–9: shared memory, then your own program draws the ball.

Do the Step 7 lesson (`lessons/04-sharing`) first. It builds every piece of
this file on its own.

## The problem this file solves

One core runs 4 threads at a time, and the ball has 256 pixels, so 256 threads.
Start here's Step 7 fix is a **second core**, with its own decoder and scheduler,
so the two can be at different places in the program. Two cores draw the ball in
5,526 clocks.

But the host (the computer that launches the job) only says "run 256 threads".
Something on the GPU has to cut those into **blocks** of 4, give each block to a
free core, tell each core which block it has and how many threads are in it,
and notice when every block has finished. That's the **dispatcher**. One per GPU.
(On NVIDIA GPUs it's called the GigaThread engine.)

It's the only exercise that looks at the whole GPU instead of one core. It never
sees an instruction: it only starts cores and waits for them to say they're done.

![Where it fits](../img/where-dispatcher.svg)

## You already built most of this

| Lesson task | What it taught | Where it is in `rtl/dispatcher.sv` |
|---|---|---|
| `groups.sv` | how many groups do N threads need? `(N + 3) / 4`, without losing the top bit | `total_blocks` |
| `seats.sv` | how many threads are in group g? 4, except the last | `core_thread_count[i]` |
| `finished.sv` | count groups as cores finish them | `blocks_done` |
| `deal.sv` | give each free core the next group number, never the same one twice | `blocks_dispatched` and `core_block_id[i]` |

Three things are new:

1. **Starting and resetting cores.** A core that isn't running a block is held
   in reset (`core_reset[i] = 1`). Starting it means lowering reset and raising
   `core_start[i]`.
2. **Any number of cores.** The lessons had exactly two, so you wrote out
   `free[0]` and `free[1]`. Here there are `NUM_CORES`, so you use a `for` loop.
3. **One launch and one finish per clock**, instead of handling both cores in
   the same clock as `deal.sv` and `finished.sv` did. It's simpler, and nothing
   is lost (section 3 explains why).

<details>
<summary>The finished circuit. Open it after your tests pass, and compare.</summary>

![dispatcher.sv, wire by wire](../img/map-dispatcher.svg)

This is the finished `rtl/dispatcher.sv` you're building. Each box is an `always` block or `assign` the steps ask for, each wire is a port or signal with its real name, and the black tags are the values in one example. When your tests pass, your file matches this picture.

</details>

---

## 1. The picture

Your breadboard had one CPU doing one thing. Here the host says "run this
kernel on 10 threads", but a core only has 4 thread slots. So the dispatcher
cuts the launch into **blocks** of 4 and deals them out like cards:

![Threads, blocks and cores](../img/blocks.svg)

A core that isn't running a block is held in reset (`core_reset = 1`), which
puts its scheduler back in IDLE with `current_pc = 0`, ready for a fresh block.

The dispatcher keeps two counters:
- `blocks_dispatched`: how many blocks it has handed out (= the next block's number). This is `deal.sv`'s `next`.
- `blocks_done`: how many have finished. This is `finished.sv`'s `count`.

When `blocks_done` reaches `total_blocks`, the launch is finished.

---

## 2. Every name in the file

**Parameters:**

| Name | Default | Plain meaning |
|---|---|---|
| `NUM_CORES` | 2 | how many cores to share work between |
| `THREADS_PER_BLOCK` | 4 | block size: thread slots per core |
| `DATA_BITS` | 8 | width of `thread_count`, block numbers and the counters |
| `COUNT_BITS` | 3 | bits to hold a block's thread count, 0 to 4. Worked out for you |

**Inputs:**

| Name | Plain meaning |
|---|---|
| `clk`, `reset` | clock; start over |
| `start` | from the host: 1 = run the launch (stays 1 for the whole launch) |
| `thread_count` | from the DCR: how many threads this launch has |
| `core_done` | one bit per core: 1 = that core's scheduler reached DONE. It stays 1 until the core is reset |

**Outputs** (one entry per core, `[i]` = core i):

| Name | Plain meaning |
|---|---|
| `core_start[i]` | 1 = core i is running a block |
| `core_reset[i]` | 1 = core i is idle; hold it in reset |
| `core_block_id[i]` | which block core i runs. Becomes that core's R13 (`%blockIdx`) |
| `core_thread_count[i]` | how many threads that block has (4, or fewer for the last block). Threads at or above it are switched off (`enable = 0`) |
| `done` | 1 = every block has finished |

`core_block_id` is a **packed 2-D array**: one `DATA_BITS`-wide value per core,
side by side. `core_block_id[1]` is core 1's. (Same as the memory controller's ports.)

---

## 3. When things happen

The dispatcher doesn't follow the six stages: it runs every clock while
`start` is 1. A core's whole block (many instructions, each six stages) happens
between the dispatcher starting it and seeing its `core_done`.

Per clock, it does up to three things:

1. **Finish check:** if `blocks_done == total_blocks`, set `done`.
2. **Retire:** the first core that's running (`core_start[i]`) and finished
   (`core_done[i]`) gets `core_start[i] <= 0`, `core_reset[i] <= 1`, and
   `blocks_done` goes up by 1.
3. **Launch:** the first core that's idle (`core_reset[i]`), if
   `blocks_dispatched < total_blocks`, gets the next block.

Only **one** core is retired and **one** launched per clock. If two cores
finish together, the second waits one clock; its `core_done` stays high, so
nothing is lost. A block runs for hundreds of clocks, so one clock's delay
doesn't matter. That's why this file doesn't need `finished.sv`'s "add both in
one clock" trick.

### A launch of 10 threads, clock by clock

10 threads make 3 blocks: 4, 4 and 2. "Edge" means the rising clock edge at the
end of that clock.

| Clock | What the dispatcher sees | At the edge |
|---|---|---|
| 1 | `start` = 1; both cores idle | launch core 0: block 0, 4 threads. `blocks_dispatched` = 1 |
| 2 | core 1 is the first idle one | launch core 1: block 1, 4 threads. `blocks_dispatched` = 2 |
| … | both cores run their blocks | nothing |
| 60 | `core_done[0]` = 1 | retire core 0: `core_reset[0]` = 1. `blocks_done` = 1 |
| 61 | core 0 is idle | launch core 0: block 2. Threads left = 10 − 2 × 4 = 2, so 2 threads |
| … | | |
| 75 | `core_done[1]` = 1 | retire core 1. `blocks_done` = 2. No launch: all 3 blocks are out |
| 90 | `core_done[0]` = 1 | retire core 0. `blocks_done` = 3 |
| 91 | `blocks_done` = `total_blocks` | `done` = 1 |

(The clock numbers 60, 75 and 90 are made up; how long a block takes depends on
the program.) In clock 60, core 0 is retired but not relaunched until clock 61.
That clock in reset is what wipes the core clean between blocks.

---

## 4. Build it in three steps

### Step 1: counting blocks, and reset

**Idea 1: rounding up with integers.** 10 threads in blocks of 4 is 3 blocks,
not 2.5 and not 2. The trick from `groups.sv`: `(a + b - 1) / b` divides and
rounds up. Check it: (10 + 3) / 4 = 3, (8 + 3) / 4 = 2.

Declare three `logic [DATA_BITS-1:0]` signals: `total_blocks`,
`blocks_dispatched`, `blocks_done`. Make `total_blocks` an `assign` from
`thread_count` (it's just arithmetic, no memory needed). Write the whole sum in
one expression, as `groups.sv` taught: `THREADS_PER_BLOCK` is a 32-bit integer,
so the sum is worked out at 32 bits and 255 + 3 doesn't wrap round.

**Idea 2: `'1` = all ones.** On reset, every core is held in reset at once:
`core_reset <= '1`. Everything else (`core_start`, `core_block_id`,
`core_thread_count`, both counters, `done`) goes to `'0`.

Then `else if (start) begin ... end` for steps 2 and 3.

✅ **Check:** `test_reset_state` passes.

<details>
<summary>Hint: the skeleton</summary>

```systemverilog
logic [DATA_BITS-1:0] total_blocks, blocks_dispatched, blocks_done;
assign total_blocks = (thread_count + ___) / THREADS_PER_BLOCK;

always_ff @(posedge clk) begin
  if (reset) begin
    core_reset <= ___; core_start <= '0; core_block_id <= '0; core_thread_count <= '0;
    blocks_dispatched <= '0; blocks_done <= '0; done <= 1'b0;
  end else if (start) begin
    // steps 2 and 3 go here
  end
end
```
</details>

### Step 2: launch the next block on the first idle core

**Idea: "find the first one".** You need a loop over the cores that acts on
only the first core that qualifies. Use a scratch flag, exactly like the
[memory controller](../modules/mem_controller.md)'s `found`:

```systemverilog
always_ff @(posedge clk) begin
  logic found;                  // scratch, not a flip-flop
  ...
  found = 1'b0;                 // blocking: the loop sees it change
  for (int i = 0; i < NUM_CORES; i++) begin
    if (!found && /* core i qualifies */) begin
      found = 1'b1;
      // <= assignments for core i
    end
  end
```

`found` uses `=`, not `<=`, because the loop must see the change **straight
away**, at the next value of `i`. It's not a register: it only exists while the
block is being worked out. Without it, both idle cores would get the same
`blocks_dispatched`, and block 0 would run twice.

A core qualifies for launch if `core_reset[i]` is 1 and
`blocks_dispatched < total_blocks`. Then:
- `core_reset[i] <= 0`, `core_start[i] <= 1`
- `core_block_id[i] <= blocks_dispatched`
- `core_thread_count[i]` <= the threads left (`thread_count - blocks_dispatched * THREADS_PER_BLOCK`),
  but at most `THREADS_PER_BLOCK`. A `? :` does "at most":
  `(left > MAX) ? MAX : left`. Cast both to `COUNT_BITS'(...)`.
  Unlike `seats.sv`, you don't need the "past the end" case: the launch only
  happens while `blocks_dispatched < total_blocks`, so at least 1 thread is left.
- `blocks_dispatched <= blocks_dispatched + 1`

✅ **Check:** `test_first_blocks_go_to_both_cores` passes. (It takes two
clocks: core 0 on the first, core 1 on the second.)

<details>
<summary>Hint: the skeleton</summary>

```systemverilog
  logic found;
  logic [DATA_BITS-1:0] left;      // scratch too: threads not yet handed out
  ...
  end else if (start) begin
    found = 1'b0;
    for (int i = 0; i < NUM_CORES; i++)
      if (!found && core_reset[i] && blocks_dispatched < total_blocks) begin
        found = 1'b1;
        left = thread_count - blocks_dispatched * THREADS_PER_BLOCK;
        core_reset[i] <= 1'b0; core_start[i] <= 1'b1;
        core_block_id[i] <= ___;
        core_thread_count[i] <= (left > THREADS_PER_BLOCK) ? COUNT_BITS'(___) : COUNT_BITS'(___);
        blocks_dispatched <= blocks_dispatched + 1;
      end
  end
```
</details>

### Step 3: retire finished cores, and done

Before the launch loop, add:
- `if (blocks_done == total_blocks) done <= 1;`
- A second "find the first" loop (reset `found` to 0 again first): a core
  qualifies if `core_start[i]` and `core_done[i]` are both 1. Then
  `core_start[i] <= 0`, `core_reset[i] <= 1`, `blocks_done <= blocks_done + 1`.

A retired core is idle (`core_reset = 1`), so on the *next* clock the launch
loop can give it a new block. In this clock the launch loop still sees the old
`core_reset[i]` of 0 (that's what `<=` means), so it can't relaunch the core it
just retired.

✅ **Check:** all 6 tests pass, including 37 threads (10 blocks, the last
with 1 thread) with cores finishing at random times, and an empty launch.

<details>
<summary>Hint: the skeleton</summary>

```systemverilog
    if (blocks_done == total_blocks) done <= 1'b1;
    found = 1'b0;
    for (int i = 0; i < NUM_CORES; i++)
      if (!found && core_start[i] && ___) begin
        found = 1'b1;
        core_start[i] <= 1'b0; core_reset[i] <= ___; blocks_done <= ___;
      end
    // then the launch loop from step 2
```
</details>

---

## 5. What each test checks

The test plays the cores: each block it's given finishes after a random 1 to 11
clocks, and it fails at once if a block starts twice, or if a core has `start`
and `reset` high together.

| Test | What it does | Passes after |
|---|---|---|
| `test_reset_state` | after reset: every core held in reset, none started, `done` 0 | step 1 |
| `test_first_blocks_go_to_both_cores` | 10 threads: within a few clocks, core 0 and core 1 have blocks 0 and 1 | step 2 |
| `test_all_blocks_run_once` | 16 threads: blocks 0 to 3 each run exactly once, with 4 threads each | step 3 |
| `test_partial_last_block` | 10 threads: blocks of 4, 4 and 2 | step 3 |
| `test_many_blocks_random_timing` | 37 threads: blocks 0 to 9 all run, and block 9 has 1 thread | step 3 |
| `test_zero_threads` | 0 threads: `done` within 5 clocks, and no core ever starts | step 3 |

## 6. Rules to keep in front of you

- One `always_ff`. Flip-flops use `<=`; only the scratch `found` and `left` use `=`.
- `found` and `left` are declared *inside* the `always_ff`, and `found` is set back to 0 before each loop.
- A core is either running (`core_start = 1`) or idle (`core_reset = 1`), never both.

## 7. Mistakes people make here

| You see | Likely cause |
|---|---|
| `block N started twice` | the launch loop starts more than one core per clock without `found`, so both get the same `blocks_dispatched` |
| `done went high after 2 of 3 blocks finished` | `done` compares `blocks_dispatched` instead of `blocks_done` |
| `done never went high` | retire never happens: check the `core_start[i] && core_done[i]` condition |
| last block has 4 threads, not 2 | the "at most THREADS_PER_BLOCK" choice is the wrong way round |
| `core i: start and reset both high` | launching or retiring sets only one of the two |
| zero-thread launch never finishes | `total_blocks` isn't 0 for 0 threads, or done isn't checked when nothing was launched |
| 253 to 255 threads give 0 blocks | the sum went into an 8-bit wire before the divide (`groups.sv`'s trap) |

---

## Check yourself

<details>
<summary>1. 37 threads. How many blocks, and what do the cores' `core_thread_count` and R13 say for the last one?</summary>

(37 + 3) / 4 = 10 blocks, numbered 0 to 9. Blocks 0 to 8 hold 36 threads, so
block 9 has 1: `core_thread_count` = 1 and R13 = 9. That core switches off
lanes 1 to 3, and lane 0 works out its pixel as 9 × 4 + 0 = 36.
</details>

<details>
<summary>2. Why can't a core go straight from one block to the next, without a clock in reset?</summary>

At the end of a block its scheduler is in DONE, with `done` = 1 and the PC
pointing at the `RET`. Reset puts the scheduler back in IDLE with PC 0, clears
the registers and LSUs, and drops `core_done`. Without it, the core would
start the new block from the end of the program, and the dispatcher would see
its old `core_done` and count the new block as finished at once.
</details>

<details>
<summary>3. `deal.sv` handed out two groups in one clock when both cores were free. Why doesn't the real dispatcher bother?</summary>

It saves at most one clock per block, and only when two cores are free at once.
A block runs for hundreds of clocks, so that's a tiny fraction. Handing out one
per clock means one `found` loop works for any number of cores, which is easier
to get right than a `case` with one line per combination of free cores.
</details>

## What comes next

Your dispatcher is the last part you write yourself. Step 8 makes the two cores
share one data memory through the [memory controller](../modules/mem_controller.md),
and `rtl/gpu.sv` wires everything together: run `make test-gpu`. Then Step 9 is
the payoff: your own program, assembled and run on your GPU, draws the ball.
