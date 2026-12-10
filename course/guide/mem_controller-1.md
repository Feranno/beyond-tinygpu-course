# Memory controller, part 1: one request through

## Where this fits

Count the memory users in the finished GPU: 2 cores × 4 threads = 8 LSUs, plus 2 fetchers. Memory doesn't have 10 doors. Real memory chips serve a few requests at a time, through a few **channels**. Your GPU's data memory will have 4 channels, and program memory 1.

So between the users and memory sits the **memory controller**: it takes requests from many **consumers** (LSUs or fetchers), sends them to memory a few at a time, and gives each answer back to the consumer that asked ([Memory Controllers](https://github.com/adam-maj/tiny-gpu#memory-controllers)). The GPU has two: one for data, one for the program.

Both sides speak the handshake you know. To the consumers it looks like memory; to memory it looks like a consumer.

Three parts:

1. **Now:** one consumer, one channel, reads only.
2. Four consumers taking turns.
3. Writes, and two channels at once.

## Sizes as parameters

The data controller has 8 consumers and 4 channels with 8-bit data. The program controller has 2 consumers, 1 channel, 16-bit data. Same circuit, different sizes. A **parameter** is a number the module is built with, chosen by whoever uses it:

```systemverilog
module mem_controller #(
  parameter NUM_CONSUMERS = 4,
  parameter NUM_CHANNELS  = 2,
  parameter ADDR_BITS     = 8,
  parameter DATA_BITS     = 8
) (
  input  logic [NUM_CONSUMERS-1:0]                consumer_read_valid,
  input  logic [NUM_CONSUMERS-1:0][ADDR_BITS-1:0] consumer_read_address,
  ...
```

The numbers after `=` are the defaults. The tests build it with the defaults; your GPU (step 12) will pick its own.

`[NUM_CONSUMERS-1:0][ADDR_BITS-1:0]` is a **packed array**: 4 addresses of 8 bits each, side by side in one 32-bit bundle. `consumer_read_address[2]` is consumer 2's 8 bits. Packed arrays can go through ports; that's why the ports use them.

## One request, from start to finish

The controller remembers, per channel, what it's doing: idle, waiting for memory, or answering.

| # | Channel state | Moves on when | On the way |
|---|---|---|---|
| 0 | IDLE | consumer 0's `read_valid` is 1 | raise `mem_read_valid[0]`, copy the address |
| 1 | WAITING | `mem_read_ready[0]` is 1 | drop `mem_read_valid[0]`; raise `consumer_read_ready[0]`, copy `mem_read_data[0]` to `consumer_read_data[0]` |
| 2 | ANSWERED | the next edge | drop `consumer_read_ready[0]` |

Why the ANSWERED step? The consumer sees `ready` on one clock and drops its `valid` on the next edge. If the controller went straight back to IDLE, it would still see that consumer's old `valid` at 1 and serve the same load twice.

## Your task

Make `module mem_controller` in `mem_controller.sv` with the four parameters above (defaults 4, 2, 8, 8) and these ports:

| Port | Direction | Width |
|---|---|---|
| `clk`, `reset` | input | 1 each |
| `consumer_read_valid` | input | `[NUM_CONSUMERS-1:0]` |
| `consumer_read_address` | input | `[NUM_CONSUMERS-1:0][ADDR_BITS-1:0]` |
| `consumer_read_ready` | output | `[NUM_CONSUMERS-1:0]` |
| `consumer_read_data` | output | `[NUM_CONSUMERS-1:0][DATA_BITS-1:0]` |
| `mem_read_valid` | output | `[NUM_CHANNELS-1:0]` |
| `mem_read_address` | output | `[NUM_CHANNELS-1:0][ADDR_BITS-1:0]` |
| `mem_read_ready` | input | `[NUM_CHANNELS-1:0]` |
| `mem_read_data` | input | `[NUM_CHANNELS-1:0][DATA_BITS-1:0]` |

For now, serve only consumer 0 through channel 0. Reset clears every output.

## How the test checks it

Python plays consumer 0 and memory (which answers after 0 to 3 clocks).

- One read of address 5: the right data comes back, and `consumer_read_ready[0]` is high for exactly one clock.
- Four reads in a row, one of them repeated.

## Common mistakes

- **Going back to IDLE right after answering.** The consumer gets two `ready` pulses; the test says so.
- **Packed array sizes in the wrong order.** `[ADDR_BITS-1:0][NUM_CONSUMERS-1:0]` is 8 groups of 4 bits.
