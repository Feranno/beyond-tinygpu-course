# Dispatcher, part 3: a short last block

## Where this fits

10 threads are blocks of 4, 4 and 2. The core running block 2 must only use 2 of its 4 threads: threads 2 and 3 would work on elements 10 and 11, which don't exist, and could overwrite memory past the end of C.

So with each block, the dispatcher sends how many threads it has: 4, except for the last, which gets what's left. The core switches the rest off with their `enable` inputs (step 11).

```
threads left = thread_count − block × 4          block 2 of 10: 10 − 8 = 2
this block   = smaller of (threads left, 4)
```

## Your task

Add `core_thread_count` (output, `[NUM_CORES-1:0][2:0]`: 3 bits hold 0 to 4), set when a block starts.

## How the test checks it

- 10 threads: (block, threads) = (0, 4), (1, 4), (2, 2).
- 6 threads: (0, 4), (1, 2). 8 threads: (0, 4), (1, 4).
- Parts 1 and 2 run again.
