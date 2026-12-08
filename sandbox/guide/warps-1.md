# Warps, part 1: two warps, one instruction port

## Where this fits

With pipelining, the ball takes 9,416 clocks. Each instruction still goes DECODE, REQUEST, WAIT, EXECUTE, UPDATE, and the four ALUs work only in EXECUTE: busy in 9.5% of their clocks. Every `STR` adds 10 clocks of WAIT, with the ALUs idle throughout.

What if the core held two blocks at once, and while one is in its other stages, the other uses the ALUs? Each block keeps its own state: registers, per-thread PCs, LSUs, and where it is in the program (its own stages, fetcher, prefetch and decoder). The parts that do the work are shared: the ALUs, and the instruction port with its cache.

A block living in a core like this is a **warp** (NVIDIA's word; AMD says wavefront). Real GPU cores hold dozens. The cost is the copied state: a second warp is a second set of 4 × 13 registers, PCs, LSUs and so on, which takes the chip from an estimated 95,000 to 143,000 µm² of cells (synthesis, scaled to sky130).

Three parts:

1. **Now:** two warps in one module, each with its own everything, sharing the instruction port through the cache.
2. Sharing the four ALUs: one warp in EXECUTE at a time.
3. Measure.

## Your task

`warps.sv` starts as a copy of your `pipeline.sv`, renamed `warps`. Its ports are the core's, with the per-block ones doubled, plus the cache's `hits`:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `clk`, `reset` | input | 1 each | `reset` resets the whole core, cache included |
| `warp_reset` | input | `[1:0]` | bit w: hold warp w in reset (from the dispatcher) |
| `start` | input | `[1:0]` | |
| `done` | output | `[1:0]` | |
| `block_id` | input | `[1:0][7:0]` | |
| `thread_count` | input | `[1:0][2:0]` | |
| `in_execute` | output | `[1:0]` | bit w: warp w is in EXECUTE |
| `hits` | output | 16 | fetches the cache answered |
| `program_mem_read_*` | | as the core's | one port, to program memory |
| `data_mem_*` | | `[7:0]`, `[7:0][7:0]` | 8 ports: warp w's thread t is port `w*4 + t` |

1. **Two warps.** Put everything per-block in a generate loop over `w = 0, 1`: the stages, prefetch, fetcher, decoder, divergence state and the four threads. Warp w's reset is `reset || warp_reset[w]`. For now each warp can keep its own four ALUs.
2. **One cache for both.** Each warp now has a fetch request (its fetcher or its prefetch, as in step 15): `f_valid[w]`, `f_address[w]`, and gets `f_ready[w]`, `f_data[w]` back. Bring your cache's logic into `warps` and let it serve both:
   - A warp is **waiting** if `f_valid[w]` and it isn't being answered this clock (`!f_ready[w]`).
   - When the cache isn't busy, pick a waiting warp, **taking turns**: start from a pointer and move it past the warp you pick.
   - A hit answers that warp on the next edge (`f_ready[w]`, `f_data[w]`). A miss goes to memory, and you remember whose it was (`owner`) to answer it.

   The cache can take warp 1's request in the same clock it answers warp 0: that's what "isn't being answered *this clock*" allows. Waiting a clock in between costs 20% on the 2-core, 4-warp version of this GPU on the card.
3. Resetting one warp must not clear the cache: the next block reuses the program.

Icarus can miss changes inside `always_comb` to a vector set bit by bit from a generate loop (`f_valid[w]` from inside the loop). Pick the warp with a function in an `assign` instead; the worked solution's `first_from` does this.

## How the test checks it

The test runs your `warps` module on its own, with Python as memory.

- `matadd`, warp 0 on block 0 and warp 1 on block 1 at once: all 8 results right, each warp shows up in `in_execute`, program memory answers exactly 13 fetches (the second warp's are all hits), and `hits` counts them.
- Only warp 1 started: its results right, warp 0's untouched.
- `early_exit` on both warps: right results, so each warp's divergence works.

## Common mistakes

- **Two threads on the same data port.** Each of the 8 threads needs its own: `w*4 + t`.
- **Answering the wrong warp after a miss.** The warp picked when the miss went out may not be the one picked when memory answers. Keep `owner`.
- **Resetting the cache with a warp's reset.** Every new block misses again.
