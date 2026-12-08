# GPU, part 2: a core runs more than one block

## Where this fits

With 10 threads there are 3 blocks and 2 cores, so one core runs two blocks. Your dispatcher holds a core in reset between blocks (`core_reset`). That only helps if the core's reset input sees it: each core's reset is `reset || core_reset[c]`. Then a finished core is wiped, gets its new block and starts again.

With 8 threads, part 1 passes either way: each core runs one block, and the global `reset` at the start is enough. That's why this is its own part.

## Your task

Wire the dispatcher's `core_reset` into each core's reset.

## How the test checks it

- `times3_loop` with 10 threads: 3 blocks, all 10 results right, with memory taking up to 6 clocks.
- `matadd` with 6 threads: C[0..5] right, C[6] and C[7] untouched (the short block from dispatcher part 3 and core part 3).
- Part 1 runs again.
