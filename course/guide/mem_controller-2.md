# Memory controller, part 2: taking turns

## Where this fits

All four threads of a core reach `LDR R4, R4` at the same moment, so all four LSUs raise `valid` on the same clock. With one channel, the controller has to pick one, serve it, then pick the next.

The rule: **the lowest-numbered waiting consumer goes first.** tiny-gpu does the same. It's the simplest rule, and fair enough here, because every LSU only waits for the three before it. (A consumer that asked again and again could starve the higher numbers; tiny-gpu's never do, since each thread asks once per instruction.)

When the channel is IDLE, look through the consumers, 0 first, and take the first whose `read_valid` is 1. Remember **which** one you took: when memory answers, `ready` and data go back to that consumer only.

## The SystemVerilog you need

A `for` loop that stops at the first match. In hardware a loop can't stop early, so keep a flag:

```systemverilog
found = 0;
for (int c = 0; c < NUM_CONSUMERS; c++)
  if (!found && consumer_read_valid[c]) begin
    found = 1;
    ... take consumer c ...
  end
```

`found` is a temporary: it's set with `=` and only exists while the block runs, so later loop rounds see it. Declare it at the top of the `always_ff` block (`logic found;`). Everything that must survive to the next clock still uses `<=`.

To remember who you're serving, keep a register per channel: `int serving [NUM_CHANNELS];`, or a few bits wide enough for a consumer number.

## Your task

Serve all `NUM_CONSUMERS` consumers through channel 0: lowest waiting number first, the answer back to whoever asked.

## How the test checks it

- All four consumers read different addresses at the same moment; each gets its own address's data.
- Consumers 3 and 1 ask at the same moment; 1 is answered first. (With part 3's second channel, at the same time also passes.)
- Part 1's tests run again.

## Common mistakes

- **Sending the answer to the lowest consumer waiting now,** instead of the one you took. By the time memory answers, that may be someone else.
- **Forgetting `!found`.** The last matching consumer wins instead of the first.
