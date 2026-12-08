# Scheduler, part 2: waiting for every thread

## Where this fits

In `matadd`, all four threads run `LDR R4, R4` together. Each LSU asks memory, and each gets its answer whenever memory gets to it: thread 0 after 2 clocks, thread 3 after 7, say. The core can't move to EXECUTE until **all four** have their numbers: the four threads go through every stage together, and UPDATE writes each thread's loaded number into its R4.

So WAIT holds while any LSU is busy. Each thread's LSU is busy while its state is REQUESTING (1) or WAITING (2). The core will give you one bit per thread:

```
lsu_busy = 4'b0100     thread 2 is still waiting
```

## Your task

Add `lsu_busy` (input, 4 bits). Stay in WAIT until it's all zeros.

## How the test checks it

- With `lsu_busy` = `1111`, `0100`, `1000`, `0001` in turn, WAIT holds; at `0000`, EXECUTE.
- Part 1's tests run again (with `lsu_busy` at 0).

## Common mistakes

- **Checking only `lsu_busy[0]`.** Thread 0 might finish first.
