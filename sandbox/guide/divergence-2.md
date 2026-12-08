# Divergence, part 2: leaving at different times

## Where this fits

In `early_exit` (in `sandbox/tests/kernels/`), threads with a big number return straight away, and the rest go on:

```
 5  BRn   keep            ; x < 50: go on at 7
 6  RET                   ; x >= 50: done
 7  keep: …
```

With part 1, the threads with big numbers run RET at 6. Your scheduler sees `ret` and ends the block, before the others have run 7 onwards.

Now a thread that runs RET leaves: a per-thread **live** bit goes to 0, and it's never active again. The block is done only when no thread is live. Until then, the scheduler goes on with the lowest `tpc` among the live threads.

## Your task

Add `live[4]`: set to `i < thread_count` when the block starts; in UPDATE, an active thread that runs RET clears its bit. Active now means live and at `current_pc`. The scheduler's `decoded_ret` is "no thread is live after this UPDATE", and its `next_pc` is the lowest `tpc` among the live ones.

## How the test checks it

- `early_exit` with A = 60, 10, 70, 20: C = 0, 11, 0, 21.
- 3 threads: thread 3 never runs.
- Part 1 runs again.
