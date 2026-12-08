# Divergence, part 3: measure

## Where this fits

From here to step 16 every step is measured the same way, on the kernel the GPU card measures: the **ball**. 255 threads each work out one pixel of a 16 × 16 picture: how far the pixel is from the centre, then a brightness (`sandbox/tests/kernels/ball.asm`). Pixels near the ball's edge are where threads of one block disagree at `BRzp`.

The test bench builds two one-core GPUs (the chip has one core) from your parts:

- **before**: your step 11 core;
- **after**: your divergence core.

Both run on memory that answers every request in exactly 10 clocks. Those are the rules the card's numbers were measured with, so you can put your numbers next to the card's.

## What the worked solution measures

| | Clock cycles | Wrong pixels |
|---|---|---|
| Your step 11 core | 30,849 | 46 of 256 |
| With divergence | 31,809 (+3%) | 0 |

Right answers cost 3% more clocks: where threads disagree, the core runs both sides, one after the other, with some threads masked off.

Look at where the clocks go, though. Of the 31,809, the core spends 23,040 (72%) in FETCH: each of the 1,536 instructions it runs waits about 15 clocks for program memory. The ALUs do arithmetic in under 3% of lane-clocks. Step 14 goes after that 72%.

## How the test checks it

- No wrong pixels with your divergence core (the right answer comes from running each thread on its own in Python, `tests/isa.py`).
- At most 10% over the worked solution's 31,809 clocks.
- The log shows both GPUs' clocks and wrong pixels next to the card's numbers.
