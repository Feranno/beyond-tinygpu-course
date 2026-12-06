# Step 4 exercise · The load/store unit: one thread's trip to memory and back

**File:** `rtl/lsu.sv` · **Test:** `make test-lsu` (or press **Run tests** in the playground)

## Where you are

The lessons taught each idea on a small circuit. The four exercises are the real
GPU parts those circuits stood in for. This one is the real version of Step 4.

1. Warm-up: draw with wires. The ball as a fixed circuit.
2. Step 1: registers and logic. Register, adder, program counter.
3. Steps 2–3: four lanes. The register file (exercise 1).
4. **Steps 4–5: waiting for memory** ← this exercise: the LSU, Step 4. The scheduler (exercise 3) is Step 5.
5. Step 6: one complete core, `rtl/core.sv`.
6. Step 7: handing out work. The dispatcher (exercise 4).
7. Steps 8–9: shared memory, then your own program draws the ball.

Do the Steps 4–5 lesson (`lessons/03-waiting`) and exercise 1 first. The LSU
gets its address and value from the registers.

## The problem this file solves

The ball kernel ends by **storing** each pixel's brightness into memory, and
other kernels start by **loading** their inputs from it. Memory is on another
chip. From Start here: it takes 10 clocks to answer, and asking and collecting
the answer take 3 more, so one trip is 13 clocks. When several threads ask at
once they queue, so a trip can take longer, and **you can't know in advance how
long**.

So each thread needs a small helper that:

1. **asks** memory for one address, and keeps asking until memory answers,
2. **waits** any number of clocks without forgetting the question,
3. **catches** the answer in the one clock it's there, and keeps it for the register file,
4. **reports** whether it's still busy, so the scheduler (exercise 3) knows when every thread is ready to go on.

That helper is the **load/store unit (LSU)**. The core has one per thread, so
the 2-core GPU has 8.

Start here's first chip kept its ALU busy only 1 clock in 20. Most of the other
19 were spent right here, in this file's WAITING state. Every later speed-up in
Start here (warps, the cache, coalescing) is a way of doing something useful
during those clocks. You can't improve the wait until you've built it.

![Where it fits](../img/where-lsu.svg)

## You already built most of this

| Lesson task | What it taught | Where it is in `rtl/lsu.sv` |
|---|---|---|
| `busy.sv` | a 1-bit memory: "I've started and not finished" | `lsu_state` not being IDLE or DONE is exactly the core's `lsu_busy` bit |
| `ask.sv` | raise `valid` with an address, and hold both until `ready` | the REQUESTING and WAITING states, on the read side |
| `load.sv` | ask, wait, catch `mem_data` on the edge `ready` is 1, keep it until `take` | the whole file. `take` is now called `update` |

Three things are new:

1. **Stores.** `STR` uses a second set of wires (`mem_write_valid`, address, data,
   `mem_write_ready`). The LSU picks the read side or the write side from the decoder.
2. **A REQUESTING state** between IDLE and WAITING (explained in section 3).
3. **It ignores everything else.** Most instructions (ADD, CONST …) don't touch
   memory, and the LSU must stay in IDLE for them.

<details>
<summary>The finished circuit. Open it after your tests pass, and compare.</summary>

![lsu.sv, wire by wire](../img/map-lsu.svg)

This is the finished `rtl/lsu.sv` you're building. Each box is an `always` block or `assign` the steps ask for, each wire is a port or signal with its real name, and the black tags are the values in one example. When your tests pass, your file matches this picture.

</details>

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

![The valid/ready handshake](../img/handshake.svg)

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
| `lsu_state` | which step the LSU is on (below). The core turns REQUESTING or WAITING into this thread's `lsu_busy` bit, and the scheduler waits until no bit is 1 |

---

## 3. The state machine

A **state machine** is a register that remembers "which step am I on", plus
rules for moving to the next step. Your breadboard's microcode step counter
(T0, T1, T2...) was one: each clock it moved to the next step, and a reset line
sent it back to T0.

`lsu_state` has four possible values, defined in `rtl/gpu_pkg.sv` as an
**enum** (a list of names for numbers, so you write `LSU_WAITING` instead of `2`):

![The LSU's four states](../img/lsu-states.svg)

| State | Meaning | What you do in it |
|---|---|---|
| `LSU_IDLE` | nothing to do | watch for `request` on an LDR or STR |
| `LSU_REQUESTING` | about to place the order | set valid = 1 and the address (and data, for STR) |
| `LSU_WAITING` | order placed, waiting | hold everything steady; on ready, take the data and drop valid |
| `LSU_DONE` | finished | hold `lsu_out` steady until `update` |

**Why have REQUESTING at all?** It's the clock where the LSU sets up the order.
Valid and address then both come out of flip-flops on the same clock edge, so
memory never sees "valid" with a half-set-up address.

**Compared with `load.sv`:** there, IDLE copied the address and went straight to
WAITING, and `valid` was an `assign` from the state. Here `valid` is its own
flip-flop, set in REQUESTING and cleared in WAITING, because there are two of
them (read and write) and only one should go up.

### One load, clock by clock

Thread 0 runs `LDR R1, R2`, with R2 = 42. Memory holds 7 at address 42 and,
this time, answers 2 clocks after it sees the request.

| Core stage | LSU state this clock | What happens at the edge |
|---|---|---|
| REQUEST | IDLE | `request` = 1 and `mem_read_enable` = 1 → go to REQUESTING |
| WAIT | REQUESTING | `mem_read_valid` ← 1, `mem_read_address` ← 42 → go to WAITING |
| WAIT | WAITING | memory has seen the request (1 of 2) |
| WAIT | WAITING | still waiting (2 of 2) |
| WAIT | WAITING, `mem_read_ready` = 1, `mem_read_data` = 7 | `lsu_out` ← 7, `mem_read_valid` ← 0 → go to DONE |
| WAIT | DONE | no LSU busy now, so the scheduler moves on to EXECUTE |
| EXECUTE | DONE | nothing |
| UPDATE | DONE, `update` = 1 | the register file writes R1 ← 7; the LSU goes to IDLE |

Notice the first row: in the clock the core is in REQUEST, the LSU is still
IDLE. It reaches REQUESTING on the same edge that the scheduler reaches WAIT, so
by the time the scheduler looks at `lsu_busy`, this thread already shows busy.

A store is the same, except REQUESTING raises the three write signals, WAITING
watches `mem_write_ready`, and there's nothing to copy into `lsu_out`.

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

<details>
<summary>Hint: the reset part</summary>

```systemverilog
  if (reset) begin
    lsu_state <= LSU_IDLE;
    mem_read_valid  <= 0; mem_read_address  <= '0;
    mem_write_valid <= 0; mem_write_address <= '0; mem_write_data <= '0;
    lsu_out <= ___;
  end
```
</details>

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

<details>
<summary>Hint: the skeleton</summary>

```systemverilog
      LSU_IDLE:
        if (request && (___ || ___)) lsu_state <= LSU_REQUESTING;
      LSU_REQUESTING: begin
        if (mem_read_enable) begin
          mem_read_valid <= 1; mem_read_address <= ___;
        end else begin
          mem_write_valid <= 1; mem_write_address <= ___; mem_write_data <= ___;
        end
        lsu_state <= LSU_WAITING;
      end
```
</details>

### Step 3: wait, then take the answer

**Idea:** staying in a state needs no code. If you don't assign `lsu_state`,
the flip-flops keep their value, like your '173 with its load line low.

In `LSU_WAITING`:
- If `mem_read_valid` and `mem_read_ready` are both 1: copy `mem_read_data`
  into `lsu_out`, set `mem_read_valid` to 0, move to `LSU_DONE`.
- Same for writes with `mem_write_valid` and `mem_write_ready` (no data to copy).

Copy the data on the **same** edge that `ready` is 1. `load.sv`'s common mistake
applies here too: one clock later, `mem_read_data` is gone.

✅ **Check:** `test_state_sequence` passes too. The rest fail with "UPDATE
should return the LSU to IDLE". That's step 4.

<details>
<summary>Hint: the skeleton</summary>

```systemverilog
      LSU_WAITING: begin
        if (mem_read_valid && mem_read_ready) begin
          lsu_out <= ___; mem_read_valid <= 0; lsu_state <= LSU_DONE;
        end
        if (mem_write_valid && ___) begin
          mem_write_valid <= 0; lsu_state <= LSU_DONE;
        end
      end
```
</details>

### Step 4: finish

In `LSU_DONE`: when `update` is high, go back to `LSU_IDLE`.

✅ **Check:** all 8 tests pass, including random loads and stores with memory
answering anywhere from 0 to 12 clocks later.

---

## 5. What each test checks

The test file has a small Python `Memory` that plays the other side of the
handshake. It answers after a set number of clocks, and fails the test at once if
`valid` drops or the address changes while it's working.

| Test | What it does | Passes after |
|---|---|---|
| `test_reset_state` | after reset: state IDLE, both valids 0 | step 1 |
| `test_ignores_non_memory_instructions` | a `request` with neither enable set (an ADD). Must stay IDLE and never touch memory | step 1 |
| `test_inactive_thread_stays_idle` | a load `request` with `enable` = 0. Must stay IDLE | step 1 |
| `test_state_sequence` | one load with memory taking 3 clocks. The states seen must be exactly REQUESTING, WAITING, DONE, and DONE must hold until `update` | step 3 |
| `test_load` | loads address 42 and checks the value, and that memory was read once | step 4 |
| `test_store_then_load` | stores 123 at address 7, then loads it back | step 4 |
| `test_any_latency` | loads with memory answering after 0, 1, 5 and 12 clocks | step 4 |
| `test_random_traffic` | 40 random loads and stores, with random delays, checked against a Python copy of memory | step 4 |

## 6. Rules to keep in front of you

- One `always_ff` block, every assignment `<=`.
- Only the WAITING branch clears a valid, and only when ready is 1.
- Nothing may change the address while valid is 1.
- Read the `Memory` class in `test/test_lsu.py`: it's the other side of the
  handshake, written in Python, and shows exactly what memory does.

## 7. Mistakes people make here

| You see | Likely cause |
|---|---|
| `LSU never reached DONE` | valid is never set in REQUESTING, or WAITING checks the wrong ready (read vs write) |
| `valid dropped before ready` | something other than the ready check clears valid |
| `address changed while waiting` | the address is assigned outside REQUESTING |
| latency 0 fails, others pass | WAITING waits an extra clock before checking ready |
| `contains non-0/1 values` | an output isn't set in reset |
| loads return the previous load's value | `lsu_out` is copied in DONE instead of in WAITING |

---

## Check yourself

<details>
<summary>1. An `ADD` reaches the REQUEST stage. What does the LSU do, and what does the scheduler see?</summary>

Nothing: neither `mem_read_enable` nor `mem_write_enable` is 1, so the LSU stays
IDLE. Its `lsu_busy` bit stays 0, so the scheduler spends exactly one clock in
WAIT and moves on. That's why an instruction with no memory access costs no
extra clocks for memory.
</details>

<details>
<summary>2. Thread 0's load takes 3 clocks and thread 2's takes 9. How long does the core wait?</summary>

9 clocks. Thread 0's LSU reaches DONE early and its busy bit drops, but thread
2's is still busy, and the scheduler only moves on when **no** bit is 1. That's
lockstep: four lanes share one decoder, so they all wait for the slowest. You
built this rule in `steps.sv`, and you'll build it for real in exercise 3.
</details>

<details>
<summary>3. Start here's first chip kept the ALU busy 1 clock in 20. Where in this file are those idle clocks spent?</summary>

In `LSU_WAITING`. While any thread's LSU is there, the scheduler sits in WAIT
and every ALU in the core does nothing. Later steps attack exactly these clocks:
a cache makes the wait shorter, coalescing makes four trips into one, and warps
give the ALUs a different group's instructions to run meanwhile.
</details>

## What comes next

Each thread can now reach memory and report when it's done. Something still has
to walk all four threads through every instruction together and hold them in
WAIT until the slowest LSU has finished. Exercise 3 builds it: the
[scheduler](03-scheduler.md).
