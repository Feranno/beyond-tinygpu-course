# DCR: how many threads to launch

## Where this fits

`matadd` adds 8 pairs, so it needs 8 threads. Another launch might need 6, or 10. The GPU has to be told before it starts. The **host** (the computer the GPU is plugged into; in the tests, Python) writes that number into the **DCR**, the device control register ([Device Control Register](https://github.com/adam-maj/tiny-gpu#device-control-register)). The dispatcher (step 10) reads it to decide how many blocks to hand out.

It's one register, like your registers part 1: 8 bits, written when the host says so, held otherwise.

## Your task

Make `module dcr` in `dcr.sv`:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `clk`, `reset` | input | 1 each | reset: `thread_count` to 0 |
| `write_enable` | input | 1 | from the host: 1 = save `write_data` |
| `write_data` | input | 8 | the thread count |
| `thread_count` | output | 8 | to the dispatcher |

One part, one test: reset gives 0; a write of 8 gives 8; 8 holds while `write_enable` is 0; reset clears it.

Real GPUs have many such registers (where the program starts, where the data is, how big a block is). tiny-gpu keeps one.
