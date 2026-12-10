# Warps, part 3: measure

## Where this fits

The bench runs the ball on two one-core GPUs, on memory that answers in 10 clocks:

- **before**: your pipelined core with your cache (step 15);
- **after**: your warp core. The dispatcher hands it two blocks at a time, one per warp.

This core is the one on the chip: one core, two warps, a 32-line cache, a program counter per thread and fetching ahead.

## What the worked solution measures

| | Clock cycles | ALUs busy |
|---|---|---|
| Pipelined core and cache | 9,416 | 9.5% |
| Warp core | 4,907 (−48%) | 18.3% |

From step 12's core to here: 30,849 clocks with 46 wrong pixels, to 4,907 with none, 84% fewer, on the same four ALUs.

The card also shows this GPU with 2 cores and 4 warps per core: 1,746 clocks on 2 cores, from the same code in `solutions/rtl` with bigger parameters. That version doesn't fit on a Tiny Tapeout chip.

## How the test checks it

- No wrong pixels.
- Fewer clocks than the pipelined core, and at most 10% over the worked solution's 4,907.
