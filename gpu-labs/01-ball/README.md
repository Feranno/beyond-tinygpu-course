# Lab 1: the ball, in CUDA

**End state:**
- `./run.sh` prints PASS for both sizes: your kernel draws the ball at 16 × 16 and at 4096 × 4096, byte for byte the same as `reference.py`.
- `predictions.md` holds the times you predicted before running, the times you measured, and why the large image takes far less than 65,536× as long.

## Where this starts

On the chip, the ball was 25 instructions run by 256 threads, one per pixel, and took 4,907 clocks on your best design. This is the same kernel in CUDA. The first two lines of every chip kernel,

```
MUL R0, %blockIdx, %blockDim
ADD R0, R0, %threadIdx
```

are, in CUDA, `int i = blockIdx.x * blockDim.x + threadIdx.x;`.

## The rule

For an image of n × n pixels, with h = n / 2, pixel i at row i / n and column i % n:

```
d = (col - (h-1)) * (col - h) + (row - (h-1)) * (row - h)
pixel = 0                                 if d * 256 >= 43 * n * n
pixel = 250 - (5 * d * 256) / (n * n)     otherwise, with whole-number division
```

At n = 16 this is exactly the chip's kernel: n × n = 256, so it reads `d >= 43` and `250 - 5d`. `python3 reference.py --selftest` checks that against the chip's instruction-set model.

## Before you write the kernel

At n = 4096, what is the largest value `5 * d * 256` reaches for a pixel inside the ball? Does it fit in a 32-bit `int`, whose largest value is 2,147,483,647? Write your answer next to your predictions.

## Steps

1. Run lab 0's `hello` and note the GPU's SM count, clock and peak bandwidth.
2. Fill in `predictions.md`: the kernel time at n = 16 and at n = 4096, in microseconds, and your reasoning.
3. Write the kernel in `ball.cu`, between the `TODO` lines.
4. Run `./run.sh`. If a size fails, `check.py` says which pixel is wrong and whether it's inside or outside the ball. `hints.md` has hints, one level at a time.
5. Answer the two questions at the bottom of `predictions.md`.

## What the two times are

- **kernel_us:** the GPU's own clock, from just before the kernel starts to just after it ends.
- **launch_to_finish_us:** the host's clock around launching the kernel and waiting for it. The gap between the two is what it costs to ask the GPU to do anything at all.
