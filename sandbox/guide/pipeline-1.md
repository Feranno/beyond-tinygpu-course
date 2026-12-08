# Pipelining, part 1: fetching ahead

## Where this fits

With the cache, the ball takes 15,238 clocks, and 6,469 of them (42%) are still FETCH. Look at what the core's instruction port does during one instruction:

```
stage     FETCH   DECODE  REQUEST  WAIT  EXECUTE  UPDATE  FETCH ...
port      busy     idle    idle    idle   idle     idle   busy
```

The port waits for FETCH, and FETCH waits for the port. But the next instruction is nearly always `pc + 1`: in the ball, 24 of the 25 instructions are followed by the next one. The core could ask for it while this one is still running.

The fix: in REQUEST, when the decoder has said what this instruction is, start fetching `pc + 1` on the same port, and hold the answer. In the next FETCH, if the word held is for `current_pc`, use it at once. If the core jumped somewhere else (a branch), the word is the wrong one: drop it and fetch as before. This is **fetching ahead** (a **prefetch**). Overlapping the stages of different instructions like this is **pipelining**; CPUs overlap all their stages, this core only fetch.

Three parts:

1. **Now:** fetch ahead, and use the word in FETCH.
2. Skip FETCH altogether when the word is already there.
3. Measure.

## Your task

`pipeline.sv` starts as a copy of your `divergence.sv`, with the module renamed `pipeline`. Same ports.

1. **Write the stages in the core.** Part 2 needs a stage change your scheduler module can't make, so copy its `case` statement into `pipeline` (with `current_pc` and `done`) and remove the scheduler instance. Run the tests: nothing should change yet.
2. **Hold a word.** Add `pf_state` (0: nothing, 1: fetching, 2: holding), `pf_pc` (8 bits), `pf_instr` (16 bits) and `pf_valid` (1 bit).
3. **Start it in REQUEST:** if this instruction isn't `ret` and `pf_state` is 0, set `pf_state` to 1, `pf_valid` to 1 and `pf_pc` to `current_pc + 1`.
4. **Catch the answer:** when `pf_state` is 1 and the port's ready comes, `pf_instr` takes the data, `pf_valid` goes to 0, `pf_state` to 2. Do this before the `case`, in any stage.
5. **One port, two askers.** The port's valid is the fetcher's valid or `pf_valid`; its address is `pf_pc` while `pf_valid`, else the fetcher's. Keep the fetcher out of the way while the prefetch is out: its `fetch` input is `fetch_stage && pf_state == 0`, and its ready is the port's ready only when `pf_state != 1`.
6. **Use it in FETCH:**
   - holding (`pf_state == 2`) and `pf_pc == current_pc`: go to DECODE with the held word, and remember that (`use_pf <= 1`);
   - holding the wrong word: `pf_state <= 0`, and the fetcher starts on the next clock;
   - otherwise as before: the fetcher's FETCHED takes you to DECODE (`use_pf <= 0`).
7. The decoder's `instruction` is `pf_instr` when `use_pf`, else the fetcher's. In DECODE, if `use_pf`, free the slot: `pf_state <= 0`.

## How the test checks it

The test runs your `pipeline` module like a core, on memory that takes a random 0 to 3 clocks.

- `matadd`, block 1: right results, and program memory answers exactly 13 fetches, one per instruction.
- `clamp`, twice: once with threads on both sides of the branch, and once with every thread jumping, so the next instruction the core runs is the target, not `pc + 1`. Right results mean a word fetched ahead is never used after a jump.
- `early_exit`: your divergence still works.

## Common mistakes

- **Fetching ahead after RET.** One fetch too many; there's no next instruction. (In step 16 it would also steal the port from the other warp.)
- **Letting the fetcher see the prefetch's ready.** The fetcher thinks its own answer came, and decodes the wrong word.
- **Using the held word without checking `pf_pc`.** After a branch, the core runs `pc + 1` instead of the target.
