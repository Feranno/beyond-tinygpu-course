# Pipelining, part 3: measure

## Where this fits

The bench runs the ball on two one-core GPUs with your cache, on memory that answers in 10 clocks:

- **before**: your divergence core;
- **after**: your pipelined core.

## What the worked solution measures

| | Clock cycles | Clocks in FETCH | ALUs busy |
|---|---|---|---|
| Divergence core and cache | 15,238 | 6,469 (42%) | 5.9% |
| Pipelined core and cache | 9,416 (−38%) | 647 (7%) | 9.5% |

FETCH has nearly gone. What's left? Each instruction still takes DECODE, REQUEST, WAIT, EXECUTE and UPDATE, and the ALUs work in only one of those, EXECUTE. Four lanes, busy in 9.5% of their clocks. Step 16 gives them a second block to work on in the other clocks.

## How the test checks it

- No wrong pixels.
- Fewer clocks than without pipelining, and at most 10% over the worked solution's 9,416.
