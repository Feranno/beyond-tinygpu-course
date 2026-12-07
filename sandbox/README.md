# Sandbox: your own GPU, one step at a time

Everything in this folder that ends in `.sv` is yours: you write every line.
Open it with `make playground` (it starts on the **One step** page).

## Key takeaways

- **16 steps, in build order.** Steps 1–12 build tiny-gpu, from the ALU up to a GPU
  that runs `matadd` (C = A + B on 2 cores × 4 threads). Steps 13–16 go beyond it:
  warps, pipelining, an instruction cache, branch divergence.
- **Look at the end state first.** Every step opens with a picture of the finished
  module and where it sits in the GPU, even before it unlocks.
- **The tests decide when you move on.** Each part adds one idea. Passing it opens
  the next part, and every run re-checks the earlier parts.
- **Read the failing test.** It gives numbers and the likely cause, for example
  "should wrap to 44, but it is 0. Are rs, rt and result all [7:0]?"
- **Every step has a Solution button.** Steps 1–2 show answers written for their
  lessons. Steps 3–16 show the finished module from `../solutions/rtl/`. That's a
  complete answer, not a hint, so open it after you pass, or when you're stuck on
  one port.
- **Lessons exist for steps 1–2 so far.** Steps 3–16 have their pictures and
  finished code; their lessons are written when you get there.
- **Steps 13–16 are measured in clocks.** Change one thing, then count the cycles
  before and after.

## What's here

- `course.json`: the 16 steps in build order. Steps with lessons are split into parts.
- `guide/`: the lesson for each part, and `guide/end/`, the end-state pictures.
- `tests/`: one test file per part. A run checks every part up to the one you're on.
- `solutions/`: the per-part answers for the steps that have lessons.
- `progress.json`: which parts pass. The playground updates it after each run.

From a terminal, the same tests:

```sh
make -C sandbox sim TASK=alu TESTS=alu_1,alu_2
```
