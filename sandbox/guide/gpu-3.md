# GPU, part 3: counting clock cycles

## Where this fits

Your GPU works. Steps 13 to 16 make it faster, and "faster" needs a number: how many clock cycles a launch takes. The tests have been printing one; this part puts the count in the GPU, as a 16-bit output the host can read.

The count starts on the first rising edge where `start` is 1, and includes the edge that sets `done`. After that it stops, and holds the total until reset.

```
edge        1    2    3   …   185  186  187
start       1    1    1   …   1    1    1
done after  0    0    0   …   0    1    1
cycles      1    2    3   …   185  186  186
```

(The test drives `start` to 1 just before edge 1, and leaves it there.)

## Your task

Add `cycles` (output, 16 bits). You'll need one more flip-flop, to remember the launch is running. Reset clears both.

## How the test checks it

- After `matadd`, `cycles` equals the test's own count, and doesn't change for the three clocks after `done`.
- Parts 1 and 2 run again.

## Your number

When this part passes, the log shows `YOUR GPU: matadd, 8 threads, N clock cycles`. The worked solution takes 186, with the test's memory taking 0 to 3 clocks per request. Yours may differ by a few clocks if your parts take a step more or less; that's fine.

Write it down. It's tiny-gpu's design, built by you, and the number steps 13 to 16 make smaller.
