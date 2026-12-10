# Memory controller, part 3: writes, and more channels

## Where this fits

Two things are missing for the GPU:

- **Writes.** `STR` goes through the same controller. Add the write wires on both sides; a channel that takes a write sends it on `mem_write_*` and answers with `consumer_write_ready`.
- **More than one channel.** The data controller will have 4. Every channel runs the part 2 state machine on its own, at the same time.

The catch with several channels: two IDLE channels on the same clock must not take the same consumer. And a consumer a channel is already serving is still holding `valid` at 1, so a free channel mustn't take it again either. Keep a temporary bit per consumer, "taken": set it for consumers that some channel is already serving, then let the channels pick in order, 0 first, each skipping taken consumers and marking the one it takes.

## Your task

Add, both with the same widths as their read twins:

| Consumer side | Memory side |
|---|---|
| `consumer_write_valid` (in) | `mem_write_valid` (out) |
| `consumer_write_address` (in) | `mem_write_address` (out) |
| `consumer_write_data` (in) | `mem_write_data` (out) |
| `consumer_write_ready` (out) | `mem_write_ready` (in) |

Then run every channel, `0` to `NUM_CHANNELS-1`. A channel that takes a consumer remembers whether it's a read or a write, and waits for the matching `ready`.

The program controller never writes: your GPU will tie its `consumer_write_valid` to 0.

## How the test checks it

- Consumer 2 writes 99 to address 30; memory holds 99, and a read of 30 gives it back.
- Four consumers read at once: both channels are busy at the same moment at least once, and every answer is right.
- Two writes and two reads at once, all correct.
- Parts 1 and 2 run again.

## Common mistakes

- **Two channels serving the same consumer.** That consumer gets two answers and someone else waits forever.
- **The taken bits as `<=`.** They have to change during this clock's loop, so later channels see them: `=`.
