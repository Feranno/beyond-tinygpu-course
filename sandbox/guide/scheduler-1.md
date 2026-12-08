# Scheduler, part 1: walking through the stages

## Where this fits

You've built every unit that does an instruction's work. Each one waits for its stage: the fetcher for `fetch`, the decoder for `decode`, the LSU for `request` and `update`, the PC for `execute` and `update`. Something has to say which stage it is. That's the **scheduler**, one per core ([Scheduler](https://github.com/adam-maj/tiny-gpu#scheduler)).

It's a state machine, like your LSU, with the core's stage as its state:

| # | Stage | Moves on when |
|---|---|---|
| 0 | IDLE | `start` (from the dispatcher, step 10) |
| 1 | FETCH | the fetcher says FETCHED: `fetcher_state == 2` |
| 2 | DECODE | next edge |
| 3 | REQUEST | next edge |
| 4 | WAIT | every LSU is done (part 2); for now, next edge |
| 5 | EXECUTE | next edge |
| 6 | UPDATE | next edge: back to FETCH, with `current_pc` set to `next_pc` |
| 7 | DONE | never (part 3) |

The scheduler also keeps `current_pc`, the address every unit is working on. It changes once per instruction, in UPDATE, to the `next_pc` your PC worked out in EXECUTE. The core's 4 threads each have a PC, but in tiny-gpu they always agree, so the scheduler takes thread 0's.

Three parts:

1. **Now:** the loop of stages, and `current_pc`.
2. WAIT until every LSU is done.
3. RET ends the block.

## Your task

Make `module scheduler` in `scheduler.sv`:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `clk`, `reset` | input | 1 each | reset: stage 0, `current_pc` 0 |
| `start` | input | 1 | run the block |
| `fetcher_state` | input | 2 | from the fetcher |
| `next_pc` | input | 8 | from thread 0's PC |
| `core_state` | output | 3 | the stage, 0 to 7 |
| `current_pc` | output | 8 | |

Name the stages with `localparam`, as in the LSU.

## How the test checks it

- IDLE without `start`, FETCH after it; FETCH while the fetcher is still fetching.
- Then DECODE, REQUEST, WAIT, EXECUTE, UPDATE one per tick, and FETCH again with `current_pc` = `next_pc`.
- `current_pc` doesn't change in any other stage.

## Common mistakes

- **Updating `current_pc` in EXECUTE.** The PC only writes `next_pc` at the end of EXECUTE; it isn't there yet.
