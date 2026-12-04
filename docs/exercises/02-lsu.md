# Exercise 2: the load/store unit (LSU)

**File:** `rtl/lsu.sv` · **Test:** `make test-lsu` (or press **Run tests** in the playground)

You'll build the part of a thread that reads and writes data memory. It's your
first module that has to **wait for something outside itself**, so it's built
as a small *state machine*. This page goes in order: the picture, every name
you'll meet, the handshake, then four small steps, each with a check.

Do exercise 1 (register file) first: the LSU gets its address and the value to
store from the registers.

---

## 1. The picture

On your 8-bit computer, RAM answered within one clock: put an address in the
memory address register, and the 74LS189 had the data ready on the next step.

Real memory is slow. A GPU's memory (HBM) takes hundreds of clock cycles to
answer, and many threads are asking at once, so they queue. You can't know in
advance how long a load will take. So the LSU works like ordering at a counter:

1. **Place the order:** hold up the address and say "I want this" (`valid = 1`).
2. **Wait** however long it takes. Keep holding the same order up.
3. **Get called:** memory says "here it is" (`ready = 1`) for one clock, with the
   data. Take it and put your hand down (`valid = 0`).
4. **Report back:** tell the core you're finished, then go back to waiting for
   the next instruction.

```
   from registers                       to/from data memory controller
   ┌─────────┐                  ┌─────┐  mem_read_valid  ──▶
   │ rs_data │── address ─────▶ │     │  mem_read_address ──▶
   │ rt_data │── value to store▶│ LSU │  ◀── mem_read_ready
   └─────────┘                  │     │  ◀── mem_read_data
                                │     │  (and the same four for writes)
   to register file ◀─ lsu_out ─│     │
   to scheduler     ◀─ lsu_state│     │
                                └─────┘
```

Each thread has its own LSU. With 2 cores × 4 threads, that's 8 LSUs sharing
4 memory channels (paths into memory), which is why some have to wait longer.

---

## 2. Every name in the file

**Instructions involved:**

| Instruction | Meaning | LSU's job |
|---|---|---|
| `LDR R1, R2` | **l**oa**d** **r**egister: R1 = memory[R2] | read memory at address R2, hand the value back in `lsu_out` |
| `STR R2, R3` | **st**ore **r**egister: memory[R2] = R3 | write R3's value to memory at address R2 |
| anything else | ADD, CONST, ... | nothing |

**Parameters:**

| Name | Default | Plain meaning |
|---|---|---|
| `DATA_BITS` | 8 | width of a data value, in bits |
| `DATA_ADDR_BITS` | 8 | width of a memory address. 8 bits → 256 addresses |

**Inputs from the core and decoder:**

| Name | Width | Plain meaning |
|---|---|---|
| `clk`, `reset` | 1 | clock, and "go back to starting values" |
| `enable` | 1 | is this thread in use? If 0, do nothing |
| `request` | 1 | high for one clock in the core's REQUEST stage: "start any memory access now" |
| `update` | 1 | high for one clock in the core's UPDATE stage: "the instruction is finishing" |
| `mem_read_enable` | 1 | from the decoder: this instruction is LDR. Stays steady for the whole instruction |
| `mem_write_enable` | 1 | from the decoder: this instruction is STR. Stays steady for the whole instruction |
| `rs_data` | `DATA_BITS` | from the register file: the **address** to read or write |
| `rt_data` | `DATA_BITS` | from the register file: the **value** to store (STR only) |

**Memory signals.** The read side and the write side each have their own set:

| Name | Direction | Plain meaning |
|---|---|---|
| `mem_read_valid` | out | 1 = "I have a read request, please serve it". Hold it until ready |
| `mem_read_address` | out | which address to read. Must not change while valid is 1 |
| `mem_read_ready` | in | memory says "done" for exactly one clock |
| `mem_read_data` | in | the value read. Only meaningful in the clock where ready is 1 |
| `mem_write_valid` | out | 1 = "I have a write request" |
| `mem_write_address` | out | which address to write |
| `mem_write_data` | out | the value to write |
| `mem_write_ready` | in | memory says "written" for exactly one clock |

**Outputs to the rest of the core:**

| Name | Plain meaning |
|---|---|
| `lsu_out` | the value loaded by LDR; the register file writes it in UPDATE |
| `lsu_state` | which step the LSU is on (below). The scheduler waits until no LSU is busy |

---

## 3. The state machine

A **state machine** is a register that remembers "which step am I on", plus
rules for moving to the next step. Your breadboard's microcode step counter
(T0, T1, T2...) was one: each clock it moved to the next step, and a reset line
sent it back to T0.

`lsu_state` has four possible values, defined in `rtl/gpu_pkg.sv` as an
**enum** (a list of names for numbers, so you write `LSU_WAITING` instead of `2`):

```
              request and (LDR or STR)
  LSU_IDLE ───────────────────────────▶ LSU_REQUESTING
     ▲                                       │ next clock
     │                                       ▼
     │ update                           LSU_WAITING ──┐ no ready yet:
     │                                       │  ▲─────┘ stay here
     │                                       │ ready
  LSU_DONE ◀─────────────────────────────────┘
```

| State | Meaning | What you do in it |
|---|---|---|
| `LSU_IDLE` | nothing to do | watch for `request` on an LDR or STR |
| `LSU_REQUESTING` | about to place the order | set valid = 1 and the address (and data, for STR) |
| `LSU_WAITING` | order placed, waiting | hold everything steady; on ready, take the data and drop valid |
| `LSU_DONE` | finished | hold `lsu_out` steady until `update` |

**Why have REQUESTING at all?** It's the clock where the LSU sets up the order.
Valid and address then both come out of flip-flops on the same clock edge, so
memory never sees "valid" with a half-set-up address.

---

## 4. Build it in four steps

After each step, run the tests and check that the named tests pass. Others keep
failing until later steps, and that's expected. In a terminal you can run one
test: `make test-lsu TEST=test_load`.

### Step 1: reset, and a `case` on the state

**Idea:** a state machine in SystemVerilog is one `always_ff` block with a
`case` on the state register. Each branch says what happens in that state.

```systemverilog
always_ff @(posedge clk) begin
  if (reset) begin
    // every output and lsu_state to its starting value
  end else if (enable) begin
    case (lsu_state)
      LSU_IDLE:       begin /* ... */ end
      LSU_REQUESTING: begin /* ... */ end
      LSU_WAITING:    begin /* ... */ end
      LSU_DONE:       begin /* ... */ end
    endcase
  end
end
```

On reset: `lsu_state <= LSU_IDLE`, both valids to 0, and every other output to
`'0`. Leave the four branches empty for now.

✅ **Check:** `test_reset_state`, `test_ignores_non_memory_instructions` and
`test_inactive_thread_stays_idle` pass. (An LSU that never leaves IDLE passes
those, which is fine: they check it doesn't do things it shouldn't.)

### Step 2: place the order

**Idea:** changing state is just assigning the state register:
`lsu_state <= LSU_REQUESTING;`.

- In `LSU_IDLE`: if `request` is high **and** the instruction is LDR or STR,
  move to `LSU_REQUESTING`. "Or" between conditions is `||`, "and" is `&&`.
- In `LSU_REQUESTING`: if it's a load (`mem_read_enable`), set `mem_read_valid`
  to 1 and `mem_read_address` to `rs_data`. If it's a store, set the three write
  signals instead (address from `rs_data`, data from `rt_data`). Then move to
  `LSU_WAITING`.

✅ **Check:** still the same 3 tests pass. The others fail, most with "LSU
never reached DONE", because nothing leaves WAITING yet. That's step 3.

### Step 3: wait, then take the answer

**Idea:** staying in a state needs no code. If you don't assign `lsu_state`,
the flip-flops keep their value, like your '173 with its load line low.

In `LSU_WAITING`:
- If `mem_read_valid` and `mem_read_ready` are both 1: copy `mem_read_data`
  into `lsu_out`, set `mem_read_valid` to 0, move to `LSU_DONE`.
- Same for writes with `mem_write_valid` and `mem_write_ready` (no data to copy).

✅ **Check:** `test_state_sequence` passes too. The rest fail with "UPDATE
should return the LSU to IDLE". That's step 4.

### Step 4: finish

In `LSU_DONE`: when `update` is high, go back to `LSU_IDLE`.

✅ **Check:** all 8 tests pass, including random loads and stores with memory
answering anywhere from 0 to 12 clocks later.

---

## 5. Rules to keep in front of you

- One `always_ff` block, every assignment `<=`.
- Only the WAITING branch clears a valid, and only when ready is 1.
- Nothing may change the address while valid is 1.
- Read the `Memory` class in `test/test_lsu.py`: it's the other side of the
  handshake, written in Python, and shows exactly what memory does.

## 6. Mistakes people make here

| You see | Likely cause |
|---|---|
| `LSU never reached DONE` | valid is never set in REQUESTING, or WAITING checks the wrong ready (read vs write) |
| `valid dropped before ready` | something other than the ready check clears valid |
| `address changed while waiting` | the address is assigned outside REQUESTING |
| latency 0 fails, others pass | WAITING waits an extra clock before checking ready |
| `contains non-0/1 values` | an output isn't set in reset |

When all 8 tests pass, paste your file in the thread for a review.
