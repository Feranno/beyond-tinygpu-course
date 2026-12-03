# Exercise 1: the register file

**File:** `rtl/registers.sv` · **Test:** `make test-registers` (7 tests, all fail until you're done)

## Why it matters

This is where SIMT becomes concrete. Every thread gets the *same* `rs_addr`
from the decoder, but reads from its *own* register file, so each thread
sees a different value. R13 to R15 are how one program can do different work
per thread: a kernel computes its element index as
`blockIdx * blockDim + threadIdx` and uses it as a memory address.

## What to build

| Event | Behaviour |
|---|---|
| `reset` | R0 to R12 = 0, R13 = 0, R14 = `THREADS_PER_BLOCK`, R15 = `THREAD_ID`, outputs = 0 |
| every clock while `enable` | R13 = `block_id` |
| `request` and `enable` | `rs_data = regs[rs_addr]`, `rt_data = regs[rt_addr]` |
| `update`, `reg_write_enable` and `enable` | `regs[rd_addr] =` ALU / LSU / immediate, chosen by `reg_src`. Ignore writes to R13 to R15 |

`rs_data` and `rt_data` must not change outside `request`.

## SystemVerilog you'll need

- **Unpacked arrays:** `logic [WIDTH-1:0] name [DEPTH];` declares `DEPTH` words of `WIDTH` bits.
- **`always_ff @(posedge clk)`** with nonblocking assignment `<=`. All right-hand sides
  are read *before* any register updates, so order inside the block doesn't matter.
- **Loops in `always_ff`:** `for (int i = 0; i < N; i++)` is fine. It unrolls into
  parallel hardware, it doesn't run in time.
- **Width casts:** `DATA_BITS'(THREAD_ID)` turns an `int` parameter into a `DATA_BITS`-wide value.
- **Fill literals:** `'0` means "all zeros, whatever the width".
- **Enums from the package:** `REG_SRC_ALU`, `REG_SRC_LSU`, `REG_SRC_CONST` (see `rtl/gpu_pkg.sv`).

## Hints (open one at a time)

<details><summary>1. Where do the special registers live?</summary>

In the same array as the others. Their indexes are `NUM_REGS-3`, `NUM_REGS-2` and
`NUM_REGS-1`. Write them by parameter math, not the literals 13 to 15, so the file
still works if someone changes `NUM_REGS`.
</details>

<details><summary>2. How do I make R13 to R15 read-only?</summary>

Only allow a write when `rd_addr` is below the first special register. R13 is still
assigned from `block_id` every cycle. R14 and R15 are only assigned at reset.
</details>

<details><summary>3. Two assignments to R13 in one clock?</summary>

If you guard the write port so it never touches R13, there is no conflict. If two
nonblocking assignments to the same register ever do happen in one clock, the last
one in the code wins, which is legal but easy to get wrong.
</details>

<details><summary>4. Test says "contains non-0/1 values"</summary>

Something is X: an output or register was never reset. Check the reset branch covers
`rs_data`, `rt_data` and every register.
</details>

When all 7 tests pass, tell Claude and ask for a review.
