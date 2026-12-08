# Cache, part 1: a middleman

## Where this fits

On the ball, your divergence core spends 23,040 of its 31,809 clocks (72%) in FETCH. Each of the 1,536 instructions it runs is a trip to program memory: about 15 clocks there and back. But the ball is only 25 instructions long. Block 0 fetches all 25; the other 63 blocks fetch the same 25 again.

A **cache** keeps a copy of what memory sent, next to the core. A repeat request is answered from the copy in a clock, without going to memory. Every processor has caches; a GPU core has one for instructions, separate from the ones for data.

The cache sits on the core's wire to the program memory controller. To the core it looks like memory; to the controller it looks like the core's fetcher. You've built both sides of that handshake already.

Three parts:

1. **Now:** the middleman. Pass every fetch through, and the answer back.
2. Remember each instruction, and answer repeats.
3. Measure.

## Your task

Make `module cache` in `cache.sv`:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `clk`, `reset` | input | 1 each | |
| `f_read_valid`, `f_read_address` | input | 1, 8 | from the fetcher |
| `f_read_ready`, `f_read_data` | output | 1, 16 | to the fetcher |
| `m_read_valid`, `m_read_address` | output | 1, 8 | to the program memory controller |
| `m_read_ready`, `m_read_data` | input | 1, 16 | from it |
| `hits` | output | 16 | part 2: how many fetches the cache answered itself. 0 for now. |

A state machine with three states, like one channel of your memory controller: IDLE (a fetch arrives: send it on), waiting for memory (it answers: pass it back, `f_read_ready` for one clock), and answered (drop `f_read_ready`).

## How the test checks it

The test plays the fetcher and program memory. Four fetches, of four different addresses: each answered with the right instruction, `f_read_ready` high for one clock, and four trips to memory.

## Common mistakes

- **Wiring the two sides straight together** (`assign m_read_valid = f_read_valid` …). It passes this part, but leaves nowhere to answer from the cache in part 2.
