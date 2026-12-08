# Divergence, part 1: a PC for each thread

## Where this fits

Here's a kernel that clamps each number to at most 50 (it's in `sandbox/tests/kernels/clamp.asm`):

```
 2  LDR   R1, R0          ; x = A[i]
 3  CONST R2, 50
 4  CMP   R1, R2
 5  BRn   small           ; x < 50: skip to 7
 6  CONST R1, 50          ;   otherwise x = 50
 7  small: CONST R3, 16
 …  store x at C[i]
```

Run it on your step 12 GPU with A = 10, 60, 20, 70, …: thread 0 has 10, so its BRn jumps. Your core follows thread 0's `next_pc` (core part 2), so all four threads jump. Threads 1 and 3 skip the clamp and store 60 and 70. Wrong. tiny-gpu has the same problem: its threads can't disagree at a branch.

Every thread already has its own PC, and each one works out the right `next_pc`. They just aren't used. The fix:

- Each thread **remembers where it is**: a per-thread PC register, `tpc[i]`, updated in UPDATE to its own `next_pc`.
- The core runs **the lowest** `tpc` among the threads. Threads at that address are **active**; the others sit out, switched off with `enable`, as if they weren't there.
- They catch up later. In `clamp`, threads 0 and 2 wait at 7 while 1 and 3 run 6. Then all four are at 7, and run together again.

Running the lowest PC first works because programs mostly jump forward, and the threads meet again further down. Real GPUs keep a stack of masks instead, to also handle loops where threads leave at different times.

Three parts:

1. **Now:** per-thread PCs and the active mask.
2. Threads leaving at different RETs.
3. Measure.

## Your task

Make `module divergence` in `divergence.sv`: a copy of your core with the same ports, renamed, plus:

- `tpc[4]` (8 bits each), set to 0 when the block starts (IDLE and `start`), and in UPDATE: an active thread's `tpc` becomes its `next_pc`; others keep theirs.
- `active[i] = (i < thread_count) && tpc[i] == current_pc`. Use it as each thread's `enable`, everywhere you used `i < thread_count`.
- The scheduler's `next_pc` is the lowest new `tpc` (after this UPDATE), not thread 0's.

## How the test checks it

The test runs your `divergence` module like a core.

- `clamp` with A = 10, 60, 20, 70: C = 10, 50, 20, 50.
- With thread 0 the big one (90, 5, 70, 6): C = 50, 5, 50, 6.
- `matadd`, which never diverges, still right.

## Common mistakes

- **`enable` still `i < thread_count`.** Masked threads would write.
