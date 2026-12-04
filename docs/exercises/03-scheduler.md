# Exercise 3: the scheduler

**File:** `rtl/scheduler.sv` · **Test:** `make test-scheduler` (or press **Run tests** in the playground)

You'll build the conductor of a core: the state machine that walks all 4
threads through each instruction together, one stage at a time. It's the
closest thing in the GPU to your breadboard's microcode step counter, and
it's where "lockstep" actually happens. Do exercise 2 (LSU) first: the
scheduler waits on the LSUs.

---

## 1. The picture

On your breadboard, a 3-bit counter stepped through T0, T1, T2, T3, T4 for every
instruction, then reset to T0. Each step lit up different control lines.

The scheduler is the same counter, with named steps instead of numbers, and two
differences: some steps **wait** (memory is slow), and the next instruction's
address comes from the PC module.

```
           start
 CORE_IDLE ─────▶ CORE_FETCH ──(fetcher says FETCHED)──▶ CORE_DECODE
                     ▲   ↺ until fetched                      │
                     │                                         ▼
                     │                                   CORE_REQUEST
                     │                                         │
                     │                                         ▼
  current_pc <= next_pc                       ↺ while any LSU busy
                     │                                   CORE_WAIT
                     │                                         │
                CORE_UPDATE ◀──────── CORE_EXECUTE ◀───────────┘
                     │
                     └── instruction was RET ──▶ CORE_DONE (done = 1, stays)
```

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
| `lsu_busy` | one bit per thread: 1 = that thread's LSU is still waiting on memory |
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
| `CORE_WAIT` | wait for memory | while any `lsu_busy` bit is 1 |
| `CORE_EXECUTE` | ALUs calculate; PCs work out `next_pc` | 1 clock |
| `CORE_UPDATE` | registers are written; move to the next instruction | 1 clock |
| `CORE_DONE` | every thread hit RET | until the core is reset |

**Why does only thread 0's `next_pc` matter?** All threads run the same
instructions and (for now) take the same branches, so their `next_pc`s are
equal. Letting threads disagree is called *branch divergence*: a stretch goal.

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

---

## 4. Build it in three steps

### Step 1: reset, and IDLE waiting for start

**Idea:** a state machine is one `always_ff` with a `case` on the state, just
like the LSU.

On reset: `core_state <= CORE_IDLE`, `current_pc <= '0`, `done <= 1'b0`.
Otherwise, `case (core_state)`, and for now only one branch: in `CORE_IDLE`, if
`start` is 1, move to `CORE_FETCH`. Add `default: ;` at the end of the case.

✅ **Check:** `test_idle_until_start` passes.

### Step 2: the stages that go straight on, and the two that wait

**Idea:** a stage that lasts one clock always moves to the next state. A stage
that waits only moves when its condition is true; otherwise it doesn't assign
`core_state`, so the flip-flops hold it (like your '173 with load low).

- `CORE_FETCH`: move to DECODE only when `fetcher_state == FETCH_FETCHED`.
- `CORE_DECODE` → REQUEST, `CORE_REQUEST` → WAIT: always.
- `CORE_WAIT`: move to EXECUTE only when **no** LSU is busy. "All bits are 0"
  is `lsu_busy == '0`.
- `CORE_EXECUTE` → UPDATE: always.

✅ **Check:** `test_fetch_waits_for_fetcher` passes too. (The other tests also
check what happens after UPDATE, which is step 3.)

### Step 3: UPDATE, and finishing

**Idea:** UPDATE is the only stage with a choice of where to go next.

In `CORE_UPDATE`:
- If `decoded_ret`: set `done` to 1 and move to `CORE_DONE`. Don't touch the PC.
- Otherwise: `current_pc <= next_pc`, and go back to `CORE_FETCH`.

`CORE_DONE` needs no code: nothing leaves it except reset.

✅ **Check:** all 6 tests pass.

---

## 5. Rules to keep in front of you

- One `always_ff`, every assignment `<=`, one `case (core_state)`.
- Only assign `core_state` when it should change. Holding needs no code.
- The scheduler never looks at instructions or data. It only reacts to the
  fetcher, the LSUs, `decoded_ret` and `start`.

## 6. Mistakes people make here

| You see | Likely cause |
|---|---|
| `stages seen: FETCH DECODE ...` doesn't match | a stage moves to the wrong next state, or waits when it shouldn't |
| FETCH lasts 1 clock even while fetching | FETCH doesn't check `fetcher_state` |
| `WAIT should last while any lsu_busy bit is 1` | WAIT checks only one bit, or uses `!= '1` (not all busy) instead of `== '0` (none busy) |
| `current_pc should be ...` | UPDATE doesn't copy `next_pc`, or copies it in a different stage |
| `RET must not move the PC` | `current_pc <= next_pc` happens before checking `decoded_ret` |

When all 6 tests pass, paste your file in the thread for a review.
