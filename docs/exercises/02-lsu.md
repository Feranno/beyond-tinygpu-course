# Exercise 2: the load/store unit

**File:** `rtl/lsu.sv` · **Test:** `make test-lsu` (8 tests, all fail until you're done)

## Why it matters

Arithmetic takes one cycle. Memory takes as long as it takes. The LSU is your
first module that has to *wait for something outside itself*, and the way it
does that (a state machine plus a valid/ready handshake) shows up all over
hardware: buses, caches, network-on-chip, PCIe. It's also where you'll feel
why memory is the bottleneck in GPUs: while one LSU waits, the whole block
stalls.

## What to build

The state is `lsu_state` (type `lsu_state_t` from `rtl/gpu_pkg.sv`). Nothing
changes while `enable` is low.

| State | What happens | Next state |
|---|---|---|
| `LSU_IDLE` | nothing | `LSU_REQUESTING` if `request` and (`mem_read_enable` or `mem_write_enable`) |
| `LSU_REQUESTING` | raise the right `valid`, drive address = `rs_data` (and write data = `rt_data` for a store) | `LSU_WAITING` |
| `LSU_WAITING` | hold valid and address steady | on `ready`: drop valid, capture `mem_read_data` into `lsu_out` for a load, go to `LSU_DONE` |
| `LSU_DONE` | hold `lsu_out` | `LSU_IDLE` on `update` |

On reset: `LSU_IDLE`, both valids low, every output zero.

## SystemVerilog you'll need

- **`case (lsu_state)`** inside `always_ff`, one branch per state. This is the standard
  way to write a state machine: the state register and its transitions in one place.
- **Enum values** such as `LSU_WAITING` can be assigned and compared directly.
- **Registered outputs:** assign `mem_read_valid` etc. with `<=` inside the same block,
  so they change only on clock edges. Never assign one signal from two `always` blocks.
- **Read the test's `Memory` class** in `test/test_lsu.py`. It shows exactly what the
  other side of the handshake does, and it asserts if your valid or address
  wobbles while waiting.

## Hints (open one at a time)

<details><summary>1. Why is there a REQUESTING state at all?</summary>

It's the cycle where the LSU *decides* to start a request and registers the address.
Raising valid on the following cycle means the address and valid both come from
flip-flops, so the memory controller never sees a half-set-up request.
</details>

<details><summary>2. How do I know whether I'm waiting on a read or a write?</summary>

The decoder's `mem_read_enable` / `mem_write_enable` stay steady for the whole
instruction, so you can check them in any state. Or check which valid you raised.
</details>

<details><summary>3. My test hangs with "never reached DONE"</summary>

Check that you actually raise a valid in REQUESTING, and that in WAITING you look
for `ready` on the same kind of port (read ready for a read, write ready for a write).
</details>

<details><summary>4. "valid dropped before ready" or "address changed while waiting"</summary>

Only the WAITING branch should clear valid, and only when ready is high. Make sure
nothing else assigns the address after REQUESTING.
</details>

<details><summary>5. Latency 0 fails but others pass</summary>

With latency 0 the ready pulse can arrive on the very next clock after valid rises.
Make sure WAITING checks ready on its first cycle, not after waiting one extra cycle.
</details>

When all 8 tests pass, tell Claude and ask for a review.
