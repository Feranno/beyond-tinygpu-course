# Warps, part 2: sharing the ALUs

## Where this fits

Each warp still has its own four ALUs, and each set works one clock in six. Share them: four ALUs for the core, used by one warp at a time. That's where the speed-up comes from in a real GPU, where the ALUs are the costly part.

## Your task

1. **Let one warp in.** A warp is ready for EXECUTE when it's in WAIT and its LSUs aren't busy (`want_exec[w]`). Grant one ready warp per clock, taking turns as the cache does, and change WAIT so a warp moves to EXECUTE only when granted.
2. **Feed the ALUs from the warp in EXECUTE.** Four ALUs, outside the warp loop. Their `op`, `rs` and `rt` come from whichever warp has `in_execute` set (at most one).
3. **Keep the answer.** Registers are written and flags saved in UPDATE, but by then the ALUs may be working for the other warp. In EXECUTE, each thread copies its ALU's `result` and `nzp` into its own registers; UPDATE uses those copies.

The same Icarus note applies: pick the granted warp with a function in an `assign`.

## How the test checks it

- `times3_loop` on both warps, memory slow (up to 9 clocks), warp 1 starting 0 to 3 clocks after warp 0: all results right, `in_execute` is never `11`, and both warps get turns.
- Short blocks (3 and 2 threads): the unused threads write nothing.
- Part 1's tests run again.

## Common mistakes

- **Both warps in EXECUTE at once.** The ALUs compute one warp's numbers, and both write them.
- **Writing `result` straight from the ALU in UPDATE.** Right with one warp, wrong as soon as the other warp is in EXECUTE during your UPDATE.
- **Granting from `core_state == WAIT` alone.** A warp still waiting on a load would take the ALUs with old register values.
