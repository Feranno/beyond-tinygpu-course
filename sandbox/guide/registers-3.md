# Registers, part 3: registers that know which thread they are

## Where this fits

All 8 threads in `matadd` run the **same** program. Yet thread 0 must add `A[0] + B[0]`, thread 5 must add `A[5] + B[5]`, and so on. How does one program do different work in each thread?

Each thread reads its own **identity** from three special registers, then calculates its own index:

```
i = blockIdx × blockDim + threadIdx
```

Threads are grouped into **blocks**. Your GPU runs blocks of 4 threads (the README's `THREADS_PER_BLOCK = 4`), and each core runs one block:

| | threadIdx 0 | threadIdx 1 | threadIdx 2 | threadIdx 3 |
|---|---|---|---|---|
| **block 0** (core 0) | i = 0 | i = 1 | i = 2 | i = 3 |
| **block 1** (core 1) | i = 4 | i = 5 | i = 6 | i = 7 |

So thread 2 of block 1 works out i = 1 × 4 + 2 = 6, and adds `A[6] + B[6]`.

## New words

- **Block:** tiny-gpu's definition: a group of threads "that can be executed in parallel on a single core" ([Dispatcher](https://github.com/adam-maj/tiny-gpu#dispatcher)). Each core runs one block at a time.
- **%blockIdx:** which block this thread is in (0 or 1 here).
- **%blockDim:** how many threads are in a block (4 here).
- **%threadIdx:** which thread this is within its block (0 to 3).
- **Read-only register:** one a program can read but not change. Its value comes from the hardware.

From the README: R13 to R15 are read-only, in the order `%blockIdx`, `%blockDim`, `%threadIdx`. tiny-gpu calls these values "critical to SIMD" ([ISA](https://github.com/adam-maj/tiny-gpu#isa)).

## The SystemVerilog you need

Nothing new:

- The three values arrive on **input ports**. The dispatcher and core will set them later; the test sets them now.
- To make R13 to R15 ignore writes, the write must only happen when `rd` is a normal register. You can add a condition with `&&` ("and"):

```systemverilog
else if (write_en && rd < 13)
```

- To make reading R13 to R15 show the inputs, you have two choices. Both pass:
  - load them into `regs[13]`, `regs[14]` and `regs[15]` on every clock edge;
  - or make the read pick the input directly when the address is 13, 14 or 15.

Either works.

## Your task

Add three input ports:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `block_idx` | input | 8 `[7:0]` | this thread's block number: R13 |
| `block_dim` | input | 8 `[7:0]` | threads per block: R14 |
| `thread_idx` | input | 8 `[7:0]` | this thread's number in its block: R15 |

Then:

- reading R13, R14 or R15 (through `rs` or `rt`) shows `block_idx`, `block_dim` and `thread_idx`;
- writing R13, R14 or R15 changes nothing;
- R0 to R12 work exactly as before.

## Examples

All 8 threads of `matadd`, and the index each one works out:

| Core | Block (R13) | Block size (R14) | Thread (R15) | i = R13 × R14 + R15 | Thread adds |
|---|---|---|---|---|---|
| 0 | 0 | 4 | 0 | 0 | `A[0] + B[0]` |
| 0 | 0 | 4 | 1 | 1 | `A[1] + B[1]` |
| 0 | 0 | 4 | 2 | 2 | `A[2] + B[2]` |
| 0 | 0 | 4 | 3 | 3 | `A[3] + B[3]` |
| 1 | 1 | 4 | 0 | 4 | `A[4] + B[4]` |
| 1 | 1 | 4 | 1 | 5 | `A[5] + B[5]` |
| 1 | 1 | 4 | 2 | 6 | `A[6] + B[6]` |
| 1 | 1 | 4 | 3 | 7 | `A[7] + B[7]` |

The first two instructions of `matadd`, run by thread 2 of block 1:

```
MUL R0, R13, R14    ; R0 = 1 × 4 = 4
ADD R0, R0, R15     ; R0 = 4 + 2 = 6   ← this thread's i
```

Every thread runs those same two lines. The answer differs only because R13 and R15 differ.

## How the test checks it

The test pretends to be **thread 2 of block 1**, with 4 threads per block (`block_idx = 1`, `block_dim = 4`, `thread_idx = 2`).

- R13 reads 1, R14 reads 4, R15 reads 2.
- Writing 99 to R13, R14 and R15 leaves them reading 1, 4 and 2.
- R12 is still a normal register: writing 77 sticks. This catches `rd < 12` when you meant `rd < 13`.

## Common mistakes

- **Swapping R13 and R15.** Thread number and block number are both small, so it's easy to mix them up. The README order is block, dim, thread.
- **`rd <= 13`** instead of `rd < 13`: lets a program overwrite R13.
- **Clearing R13 to R15 on reset** without loading them again. After reset they'd read 0 instead of the inputs.
