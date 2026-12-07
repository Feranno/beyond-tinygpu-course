# Sandbox: your own GPU, one step at a time

Everything in this folder that ends in `.sv` is yours: you write every line.
Open it with `make playground`. It starts on the **One step** page: 16 steps,
from the ALU up to a GPU that runs `matadd` (steps 1–12, tiny-gpu), then
warps, pipelining, an instruction cache and branch divergence (steps 13–16).

## 1. Start from the finished picture

![The camera moves across the 16-step ladder, the ALU running matadd, the zoom from GPU to core to module, then the editor](media/end-state.gif)

Every step, locked or not, opens with its end state: what the module does inside
the GPU, and where it sits. Look at it before you write a port.

<table>
  <tr>
    <td width="50%"><img src="media/matadd.jpg" alt="Four ALUs, one per thread, each adding its pair for matadd on the same clock"></td>
    <td width="50%"><img src="media/where-it-sits.jpg" alt="The GPU, core 0 inside it, then module alu with every port"></td>
  </tr>
  <tr>
    <td><b>The job.</b> One <code>ADD</code> reaches four threads on the same clock. Data memory ends as <code>C = 0 2 4 6 8 10 12 14</code>.</td>
    <td><b>The place.</b> GPU, then core 0, then <code>module alu</code>, with every port and where it comes from.</td>
  </tr>
</table>

## 2. The tests decide, and tell you why

![Typing the ALU: a trailing comma flagged while typing, a 1-bit output failing two tests, then a pass that opens part 2](media/tests.gif)

Each part adds one idea. A typo is flagged while you type. A wrong circuit fails a
real Icarus Verilog + cocotb test, which gives the numbers and the likely cause.
A pass opens the next part, and every run re-checks the parts before it.

<table>
  <tr>
    <td width="50%"><img src="media/lint.jpg" alt="Line 4 flagged while typing: superfluous comma in port declaration list"></td>
    <td width="50%"><img src="media/tests-fail.jpg" alt="Two failing tests: 2 + 3 should be 5 but result is 1; should wrap to 44 but it is 0"></td>
  </tr>
  <tr>
    <td><b>While typing.</b> The comma after the last port is caught before any run.</td>
    <td><b>After a run.</b> A 1-bit <code>result</code>: "should wrap to 44, but it is 0. Are rs, rt and result all [7:0]?"</td>
  </tr>
</table>

## 3. A solution on every step, used last

![Opening Solution on the decoder, LSU, scheduler, GPU, pipelining and cache steps](media/solutions.gif)

Steps 1–2 show answers written for their lessons. Steps 3–16 show the finished
module from [`../solutions/rtl/`](../solutions/rtl/): `sm.sv` for warps,
pipelining and divergence, and `icache.sv` for the cache. They're complete
answers, not hints, so open one after your tests pass, or when you're stuck on one port.

<table>
  <tr>
    <td width="50%"><img src="media/solution-lsu.jpg" alt="The LSU step's solution: solutions/rtl/lsu.sv over the editor"></td>
    <td width="50%"><img src="media/solution-pipeline.jpg" alt="The pipelining step: its before and after clock chart, and sm.sv open beside it"></td>
  </tr>
  <tr>
    <td><b>Step 5, LSU.</b> The note says where the code comes from and that your file is unchanged.</td>
    <td><b>Step 14, pipelining.</b> 6,372 → 4,960 clocks on the left; the <code>PIPELINE</code> switch of <code>sm.sv</code> on the right.</td>
  </tr>
</table>

Lessons and per-part tests exist for steps 1–2 so far. Steps 3–16 have their
pictures and finished code; their lessons are written when you get there.

## What's here

- `course.json`: the 16 steps in build order. Steps with lessons are split into parts.
- `guide/`: the lesson for each part, and `guide/end/`, the end-state pictures.
- `tests/`: one test file per part. A run checks every part up to the one you're on.
- `solutions/`: the per-part answers for the steps that have lessons.
- `progress.json`: which parts pass. The playground updates it after each run.
- `media/`: the pictures in this README.

From a terminal, the same tests:

```sh
make -C sandbox sim TASK=alu TESTS=alu_1,alu_2
```
