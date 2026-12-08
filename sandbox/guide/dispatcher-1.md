# Dispatcher, part 1: one block per core

## Where this fits

`matadd` runs as 8 threads. A core holds 4. So the 8 threads are split into **blocks** of 4: block 0 is threads 0 to 3, block 1 is threads 4 to 7 (registers part 3). The GPU has 2 cores. The **dispatcher** hands blocks to cores, and tells the host when they're all done ([Dispatcher](https://github.com/adam-maj/tiny-gpu#dispatcher)).

How many blocks? The thread count from your DCR, divided by 4, rounded **up**: 8 threads are 2 blocks, 10 threads are 3 (4 + 4 + 2).

```
blocks = (thread_count + 3) / 4        8 → 11/4 = 2      10 → 13/4 = 3
```

Three parts:

1. **Now:** as many blocks as cores, or fewer. Each core gets one.
2. More blocks than cores: a core that finishes takes the next one.
3. The last block can be short.

## Your task

Make `module dispatcher` in `dispatcher.sv`, with parameters `NUM_CORES = 2` and `THREADS_PER_BLOCK = 4`:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `clk`, `reset` | input | 1 each | |
| `start` | input | 1 | from the host: 1 = run (held at 1) |
| `thread_count` | input | 8 | from the DCR |
| `core_done` | input | `[NUM_CORES-1:0]` | bit i: core i finished its block |
| `core_start` | output | `[NUM_CORES-1:0]` | bit i: core i, run your block |
| `core_block_id` | output | `[NUM_CORES-1:0][7:0]` | which block core i runs (its R13) |
| `done` | output | 1 | every block has finished |

When `start` is 1: core i gets block i (if there is a block i), with `core_start[i] = 1`. Count the cores that have finished. When every block has finished, `done` goes to 1.

## How the test checks it

Python plays two cores that take a few clocks per block.

- 8 threads: core 0 runs block 0, core 1 block 1; `done` only after both finish.
- 4 threads: only block 0 runs.

## Common mistakes

- **`thread_count / 4`** rounds down: 10 threads would be 2 blocks.
- **`done` when the first core finishes.**
