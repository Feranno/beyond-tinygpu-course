# LSU, part 1: waiting for memory

## Where this fits

Two instructions in `matadd` touch memory:

```
 6  LDR R4, R4     ; R4 = memory[R4]      (load A[i])
11  STR R7, R6     ; memory[R7] = R6      (store C[i])
```

Everything you've built so far answers within one clock: the ALU at once, the registers and decoder on the next edge. Memory doesn't. It sits outside the chip, and the time it takes isn't fixed: in these tests memory answers after 0 to 3 extra clocks, picked at random, and on a real GPU a trip to memory takes hundreds. A thread can't know in advance how long to wait.

So the thread asks, then waits until memory says "done". The unit that does this is the **LSU** (load-store unit), one per thread ([LSU](https://github.com/adam-maj/tiny-gpu#lsu)). While any thread's LSU is waiting, the whole core waits in its WAIT stage (step 9).

You'll build it in three parts:

1. **Now:** keeping track of where it is in the wait.
2. Loads: asking memory for a number and keeping the answer.
3. Stores: sending memory a number to keep.

## Four steps, remembered

A load goes through four steps, and the LSU has to remember which one it's on, across clock edges:

| # | Name | What's happening | Moves on when |
|---|---|---|---|
| 0 | IDLE | nothing | REQUEST of an LDR or STR: `request` and (`mem_read_enable` or `mem_write_enable`) |
| 1 | REQUESTING | sending the request (part 2) | the next edge, always |
| 2 | WAITING | memory is working | memory says done: `mem_read_ready` for a load, `mem_write_ready` for a store |
| 3 | DONE | answer is in; core can go on | UPDATE: `update`, back to IDLE |

The number of the step it's on is the LSU's **state**, kept in a 2-bit register. A circuit built this way is a **state machine**: on each edge, it looks at its state and its inputs, and picks its next state. You built a tiny one in the decoder (hold, or decode), but there the choice didn't depend on what it had done before. Here it does.

Why wait for UPDATE before going back to IDLE? DONE tells the core "this thread's memory access is finished". The core has to see that, then finish the instruction (UPDATE writes the loaded value into the register). Only then can the LSU take the next one.

## The SystemVerilog you need

Name the states, so the code says `WAITING` instead of `2`:

```systemverilog
localparam IDLE = 2'd0, REQUESTING = 2'd1, WAITING = 2'd2, DONE = 2'd3;
```

A `localparam` is a constant inside the module. Then a `case` on the state, inside `always_ff`:

```systemverilog
case (lsu_state)
  IDLE:       if (...) lsu_state <= REQUESTING;
  REQUESTING: lsu_state <= WAITING;
  ...
endcase
```

## Your task

Make `module lsu` in `lsu.sv`:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `clk`, `reset` | input | 1 each | as always; reset goes to IDLE |
| `enable` | input | 1 | 1 = this thread is in use (off: nothing changes) |
| `request` | input | 1 | 1 = the core is in REQUEST |
| `update` | input | 1 | 1 = the core is in UPDATE |
| `mem_read_enable` | input | 1 | from the decoder: LDR |
| `mem_write_enable` | input | 1 | from the decoder: STR |
| `mem_read_ready` | input | 1 | from memory: "your load is done", for one clock |
| `mem_write_ready` | input | 1 | from memory: "your store is done", for one clock |
| `lsu_state` | output | 2 `[1:0]` | the state: 0 to 3 as in the table |

## Examples

An LDR, with memory taking 2 extra clocks:

| Tick | Stage | `request` | `mem_read_ready` | `update` | `lsu_state` after |
|---|---|---|---|---|---|
| 1 | REQUEST | 1 | 0 | 0 | 1 REQUESTING |
| 2 | WAIT | 0 | 0 | 0 | 2 WAITING |
| 3 | WAIT | 0 | 0 | 0 | 2 WAITING |
| 4 | WAIT | 0 | 1 | 0 | 3 DONE |
| 5 | EXECUTE | 0 | 0 | 0 | 3 DONE |
| 6 | UPDATE | 0 | 0 | 1 | 0 IDLE |

An `ADD` in the same stages stays at 0 the whole time.

## How the test checks it

- An LDR through every state, waiting 3 extra ticks in WAITING, holding DONE until UPDATE.
- A store moves on at `mem_write_ready`, not `mem_read_ready`.
- An ADD in REQUEST stays IDLE. A switched-off thread stays IDLE.
- Reset in the middle of WAITING goes back to IDLE.

## Common mistakes

- **Leaving IDLE on every `request`.** Most instructions don't touch memory.
- **DONE → IDLE straight away,** without waiting for `update`.
- **No `begin`/`end`** around a `case` item that does more than one thing. You'll need them in part 2.
