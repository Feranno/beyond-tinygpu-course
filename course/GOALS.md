# The goal, and what's left to fix

## The goal

You build a GPU yourself, one module at a time.

At the end, it draws a picture in **4,907 clocks**, with every pixel right.
tiny-gpu takes **30,849 clocks** and gets **46 pixels wrong**.

Then it fits on a real chip.

## What you'll be able to do

- **Write SystemVerilog:** logic, state machines, handshakes.
- **Explain how a GPU runs:** many threads, one instruction.
- **Build 4 speed-ups by hand:** divergence, a cache, pipelining and warps.
- **Measure:** find where the clocks go, then fix the biggest leak.
- **Debug from test failures**, without a waveform viewer.
- **Turn code into a chip layout** with free tools.

## What's left to fix

None of these have answers. Pick one.

| Problem | Try |
|---|---|
| The ALUs are idle 82% of the time. | More warps |
| Every load goes to slow memory. | A data cache |
| 4 neighbouring loads make 4 trips to memory. | Merge them into 1 |
| Threads can't share data. | Shared memory and a barrier |
| A cache hit takes 4 clocks. | Make it 1 |
| The core can't use the word it fetched ahead after a jump. | Fetch the jump's target too |
| Loops can break divergence. | A stack of masks |
| There are no shifts, AND or OR. | Add them (5 opcodes are free) |
| The chip is too big to place. | Fewer registers or cache lines |
| The divider is too slow for the clock. | Divide over several clocks |
| Tests only check the kernels someone wrote. | Random kernels, checked against `tests/isa.py` |

## How to fix one

1. Measure it. Write down the number.
2. Change **one** thing.
3. Measure again on the same bench (`tests/bench/`).
4. Check that every pixel is still right.
