# Cache, part 3: measure

## Where this fits

The bench builds two one-core GPUs from your parts and runs the ball on both, on memory that answers in 10 clocks:

- **before**: your divergence core, as in step 13;
- **after**: the same core with your cache between it and the program memory controller.

## What the worked solution measures

| | Clock cycles | Clocks in FETCH | Trips to program memory |
|---|---|---|---|
| Divergence core | 31,809 | 23,040 (72%) | 1,536 |
| With the cache | 15,238 (−52%) | 6,469 (42%) | 25 |

25 trips: the first block fetches the ball's 25 instructions, and every fetch after that is a hit.

FETCH is still 42% of the clocks. A hit takes about 4 clocks: the core asks in FETCH, the cache answers on the next edge, the fetcher passes it on. And the core asks only when it gets to FETCH, though it nearly always wants pc + 1, which it could have asked for while the last instruction was still running. Step 15 does that.

## How the test checks it

- No wrong pixels with the cache.
- Fewer clocks than without it, and at most 10% over the worked solution's 15,238.
