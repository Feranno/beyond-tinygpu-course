# Core, part 3: switching off threads

## Where this fits

Your dispatcher sends a short last block with fewer than 4 threads. The core gets that number as `thread_count`, and thread i is in use only if `i < thread_count`.

A thread that's off must change nothing anyone can see. Your LSU and PC already have `enable`. Your registers don't, so the write must include it: `write_en = update_stage && reg_write_enable && enable`. (The ALU doesn't matter: nobody uses its answer.)

## Your task

Add `thread_count` (input, 3 bits). Give each thread `enable = i < thread_count`, and use it for the LSU, the PC and the register write.

## How the test checks it

- `matadd`, block 1, 2 threads: C[4] and C[5] are stored; C[6] and C[7] stay 0.
- `times3_loop` with 3 threads: three results, and thread 3 stores nothing.
- Parts 1 and 2 run again (with `thread_count` = 4).
