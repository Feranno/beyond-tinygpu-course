# Exercise 4: the dispatcher

**File:** `rtl/dispatcher.sv` · **Test:** `make test-dispatcher` (or press **Run tests** in the playground)

## The vision

![Where it fits](../img/where-dispatcher.svg)

The dispatcher shares the work out between cores. The host asks for N
threads; the dispatcher cuts them into [blocks](../concepts.md#threads-and-blocks) and
hands each block to a free core until all have run. It's the only exercise
that thinks about the whole GPU instead of one core. (On NVIDIA GPUs this is
the "GigaThread engine".)

Read the [memory controller guide](../modules/mem_controller.md) first: you'll
reuse its "pick the first free one" trick.

---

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
- `blocks_dispatched`: how many blocks it has handed out (= the next block's number).
- `blocks_done`: how many have finished.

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
nothing is lost.

---

## 4. Build it in three steps

### Step 1: counting blocks, and reset

**Idea 1: rounding up with integers.** 10 threads in blocks of 4 is 3 blocks,
not 2.5 and not 2. The trick: `(a + b - 1) / b` divides and rounds up. Check it:
(10 + 3) / 4 = 3, (8 + 3) / 4 = 2.

Declare three `logic [DATA_BITS-1:0]` signals: `total_blocks`,
`blocks_dispatched`, `blocks_done`. Make `total_blocks` an `assign` from
`thread_count` (it's just arithmetic, no memory needed).

**Idea 2: `'1` = all ones.** On reset, every core is held in reset at once:
`core_reset <= '1`. Everything else (`core_start`, `core_block_id`,
`core_thread_count`, both counters, `done`) goes to `'0`.

Then `else if (start) begin ... end` for steps 2 and 3.

✅ **Check:** `test_reset_state` passes.

### Step 2: launch the next block on the first idle core

**Idea: "find the first one".** You need a loop over the cores that acts on
only the first core that qualifies. Use a scratch flag, exactly like the
memory controller's `found`:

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

A core qualifies for launch if `core_reset[i]` is 1 and
`blocks_dispatched < total_blocks`. Then:
- `core_reset[i] <= 0`, `core_start[i] <= 1`
- `core_block_id[i] <= blocks_dispatched`
- `core_thread_count[i]` <= the threads left (`thread_count - blocks_dispatched * THREADS_PER_BLOCK`),
  but at most `THREADS_PER_BLOCK`. A `? :` does "at most":
  `(left > MAX) ? MAX : left`. Cast both to `COUNT_BITS'(...)`.
- `blocks_dispatched <= blocks_dispatched + 1`

✅ **Check:** `test_first_blocks_go_to_both_cores` passes. (It takes two
clocks: core 0 on the first, core 1 on the second.)

### Step 3: retire finished cores, and done

Before the launch loop, add:
- `if (blocks_done == total_blocks) done <= 1;`
- A second "find the first" loop (reset `found` to 0 again first): a core
  qualifies if `core_start[i]` and `core_done[i]` are both 1. Then
  `core_start[i] <= 0`, `core_reset[i] <= 1`, `blocks_done <= blocks_done + 1`.

A retired core is idle (`core_reset = 1`), so on the *next* clock the launch
loop can give it a new block. That one clock of reset is what wipes the core
clean between blocks.

✅ **Check:** all 6 tests pass, including 37 threads (10 blocks, the last
with 1 thread) with cores finishing at random times, and an empty launch.

---

## 5. Rules to keep in front of you

- One `always_ff`. Flip-flops use `<=`; only the scratch `found` uses `=`.
- `found` is declared *inside* the `always_ff`, and set back to 0 before each loop.
- A core is either running (`core_start = 1`) or idle (`core_reset = 1`), never both.

## 6. Mistakes people make here

| You see | Likely cause |
|---|---|
| `block N started twice` | the launch loop starts more than one core per clock without `found`, so both get the same `blocks_dispatched` |
| `done went high after 2 of 3 blocks finished` | `done` compares `blocks_dispatched` instead of `blocks_done` |
| `done never went high` | retire never happens: check the `core_start[i] && core_done[i]` condition |
| last block has 4 threads, not 2 | the "at most THREADS_PER_BLOCK" choice is the wrong way round |
| `core i: start and reset both high` | launching or retiring sets only one of the two |
| zero-thread launch never finishes | `total_blocks` isn't 0 for 0 threads, or done isn't checked when nothing was launched |

When all 6 tests pass, paste your file in the thread for a review.
