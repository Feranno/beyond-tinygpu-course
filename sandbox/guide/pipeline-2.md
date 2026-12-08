# Pipelining, part 2: skipping FETCH

## Where this fits

In part 1, an instruction whose next word is already held still goes UPDATE → FETCH → DECODE: one clock in FETCH just to notice the word is there. The ball runs 1,536 instructions, so that's about 1,500 clocks.

UPDATE already knows where the core goes next: it's computing `lowest`, the new `current_pc`. If the held word is for `lowest`, go from UPDATE straight to DECODE.

## Your task

In UPDATE, when the block isn't finished: set `current_pc` to `lowest` as before, then

- holding (`pf_state == 2`) and `pf_pc == lowest`: `use_pf <= 1`, and go to DECODE;
- otherwise, to FETCH.

Compare with `lowest`, not `current_pc`: `current_pc` only takes the new value on this edge.

## How the test checks it

`matadd`, block 0, on memory that answers at once: right results, in at most 75 clocks (the worked solution's count). Going through FETCH every time takes 87: about one clock per instruction more.

Part 1's tests run again.

## Common mistakes

- **Comparing `pf_pc` with `current_pc` in UPDATE.** It's still the old pc, so the check fails and nothing is skipped (or the wrong word is used).
- **Forgetting `use_pf <= 1`** on this path. DECODE then reads the fetcher's old word.
