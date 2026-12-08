# Decoder, part 3: holding the instruction while it runs

## Where this fits

One instruction takes several clock ticks. The scheduler you'll build in step 9 walks each core through the same stages, one or more ticks each:

```
FETCH → DECODE → REQUEST → WAIT → EXECUTE → UPDATE → FETCH → …
```

- **FETCH:** the fetcher gets the instruction from program memory.
- **DECODE:** your decoder reads it.
- **REQUEST, WAIT:** registers are read; an LDR or STR asks memory and waits for the answer.
- **EXECUTE:** the ALUs calculate.
- **UPDATE:** registers are written.

The decoder's outputs are used in every stage after DECODE: `rs_addr` in REQUEST, `alu_op` in EXECUTE, `rd_addr` and `reg_write_enable` in UPDATE. So they must stay the same from DECODE until UPDATE, even if the `instruction` wire changes in between.

Will it change? In step 14 you'll make the fetcher get the *next* instruction while this one is still running, so the core doesn't wait for program memory at every FETCH. From then on, `instruction` changes in the middle of an instruction.

Here's what that does to your part 2 decoder, which is only wires. `matadd` runs `ADD R6, R4, R5`, and the next instruction is `STR R7, R6`:

| Tick | Stage | `instruction` on the wire | `rd_addr` | `reg_write_enable` |
|---|---|---|---|---|
| 1 | DECODE | `ADD R6, R4, R5` | 6 | 1 |
| 2 | REQUEST | `ADD R6, R4, R5` | 6 | 1 |
| 3 | WAIT | `STR R7, R6` arrives | 0 | 0 |
| 4 | EXECUTE | `STR R7, R6` | 0 | 0 |
| 5 | UPDATE | `STR R7, R6` | 0 | 0 |

At UPDATE, the ALU has A[i] + B[i] ready, but `reg_write_enable` is already 0. R6 is never written, and the STR on the next instruction stores whatever R6 held before.

The fix uses what you built in registers part 1. Save the decoded outputs in flip-flops, and only when the scheduler says "decode now". Between those moments, hold.

## Your task

Add three input ports:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `clk` | input | 1 | the clock |
| `reset` | input | 1 | 1 = every output to 0 on the next edge |
| `decode` | input | 1 | 1 = decode `instruction` on the next edge (the core is in DECODE) |

On each rising edge of `clk`:

1. If `reset` is 1, every output (all 5 fields and all 8 control wires) becomes 0.
2. Otherwise, if `decode` is 1, every output becomes what part 1 and part 2 work out from `instruction`.
3. Otherwise, every output keeps its value.

Your part 2 rule still applies inside the `decode` branch: defaults first, then the `case`. Otherwise a wire stays on from the previous instruction.

You've written each of these pieces before: an `always_ff` block with reset first (registers part 1), and defaults then a `case` (part 2). This part puts them together. The fields have to move inside the clocked block too: an `assign` would still follow the wire.

## Examples

The same ticks as above, with your part 3 decoder:

| Tick | `decode` | `reset` | `instruction` | `rd_addr` after the tick | `reg_write_enable` after the tick |
|---|---|---|---|---|---|
| 1 | 1 | 0 | `ADD R6, R4, R5` | 6 | 1 |
| 2 | 0 | 0 | `ADD R6, R4, R5` | 6 | 1 |
| 3 | 0 | 0 | `STR R7, R6` | 6 | 1 |
| 4 | 0 | 0 | `STR R7, R6` | 6 | 1 |
| 5 | 0 | 0 | `STR R7, R6` | 6 | 1 |
| 6 | 1 | 0 | `STR R7, R6` | 0 | 0 |
| 7 | 1 | 1 | `STR R7, R6` | 0 | 0 |

Tick 5 is UPDATE: R6 gets written. On tick 6 the scheduler is back in DECODE (after a FETCH, left out here), so the STR is decoded. On tick 7, reset wins over decode, as it did over `write_en` in your registers.

## How the test checks it

- After reset, all 13 outputs are 0. Reset wins when `decode` is 1 on the same tick.
- With `decode = 1` and the clock still low, the outputs must not change yet. They change at the edge.
- ADD R6, R4, R5 is decoded, then `instruction` becomes STR R7, R6 with `decode = 0` for four ticks. All 13 outputs must keep showing the ADD. Then `decode = 1` shows the STR.
- Parts 1 and 2 run again, now with a clock: each instruction is decoded with `decode = 1` and one tick.

## Common mistakes

- **Leaving the field `assign`s outside the `always_ff`.** The control wires hold, but `rd_addr` follows the wire to 0, and the core writes R0 instead of R6.
- **`=` instead of `<=`** inside `always_ff`.
- **Resetting only the control wires.** Reset clears all 13 outputs.
