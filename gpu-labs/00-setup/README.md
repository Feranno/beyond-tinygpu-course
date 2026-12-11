# Lab 0: setup

**End state:** `./check.sh` prints PASS on all four lines:
1. `nvcc` compiles a CUDA file.
2. The GPU runs a kernel, and the program prints its name and peak memory bandwidth.
3. Nsight Compute profiles that kernel and reads a counter.
4. The report `hello.ncu-rep` opens.

## Steps

1. Start a machine with an NVIDIA GPU (see the track README).
   - On Colab: Runtime → Change runtime type → T4 GPU. Then in a cell, run `!git clone <your repo>` and `%cd beyond-tinygpu-course/gpu-labs/00-setup`, and run commands with a leading `!`.
   - On a VM: use an image with the CUDA toolkit installed (AWS "Deep Learning Base" images and Google Cloud "Deep Learning VM" images have it).
2. Run `./check.sh`. If line 3 fails with `ERR_NVGPUCTRPERM`, run `sudo env "PATH=$PATH" ./check.sh` (plain `sudo` drops the PATH that finds `nvcc` and `ncu`). If it still fails, this machine can't run the profiler: you can do lab 1 here, but not labs 2–8.
3. Read `hello.cu`. It's 50 lines and you'll reuse all of it.

## What the numbers mean

- **SMs:** streaming multiprocessors. Each one is roughly your whole core from steps 1–11, at a much larger scale: four schedulers, each issuing a 32-thread warp per clock.
- **Peak memory bandwidth:** worked out from the memory's clock and bus width. Lab 2 measures how close a real kernel gets to it.
