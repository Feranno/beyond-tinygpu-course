# Dispatcher, part 2: more blocks than cores

## Where this fits

16 threads are 4 blocks, and there are 2 cores. When a core finishes its block, it should take the next one, while the other is still busy.

A core that has run a block is in DONE, with its registers full of the last block's numbers and its PC at the RET. Before it runs the next block, it has to start clean. So between blocks the dispatcher holds the core in **reset** for at least one clock. tiny-gpu does the same: a core that isn't running a block is kept in reset.

Per core, per clock:

- **In reset** (`core_reset[i]` is 1): let it out. If a block is left, start it: `core_start[i] = 1`, next block number, and count it as handed out.
- **Running and finished** (`core_start[i]` and `core_done[i]`): stop it and put it back in reset. Count one more finished.

After `reset`, every core is in reset (`core_reset` all ones). `done` once the finished count reaches the number of blocks.

Both cores might want the next block on the same clock. Keep the "next block" counter as a temporary (`=`) inside the loop, as in your memory controller, so core 1 sees what core 0 just took.

## Your task

Add `core_reset` (output, `[NUM_CORES-1:0]`). Hand out every block exactly once, to whichever core is free, with a reset before each new block.

## How the test checks it

- 16 threads, core 0 faster than core 1: blocks 0 to 3 each run once, core 0 runs more than one, and each core is in reset for at least a clock before its next block.
- 12 threads: blocks 0, 1, 2.
- Part 1's tests run again.

## Common mistakes

- **Handing core 0 and core 1 the same block** on the same clock.
- **Starting the next block without a reset.**
