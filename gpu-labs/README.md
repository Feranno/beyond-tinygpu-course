# GPU labs: the effects from the chip, measured on a real NVIDIA GPU

**End state of the track:** for a kernel you haven't seen, you write down a predicted time, profile it with Nsight Compute, and explain the gap between the two. Every lab ends in a measured number next to the one you predicted.

| # | Lab | End state |
|---|---|---|
| 0 | Setup | `check.sh` passes: a kernel runs, and Nsight Compute reads its counters |
| 1 | The ball, in CUDA | Your kernel matches the reference at 16 × 16 and 4096 × 4096; you predicted both times first and explained the gap |
| 2 | Bandwidth | not written yet |
| 3 | Coalescing | not written yet |
| 4 | Divergence | not written yet |
| 5 | Latency hiding | not written yet |
| 6 | Shared memory | not written yet |
| 7 | Batched GEMV | not written yet |
| 8 | Capstone | not written yet |

## Where to run it

Your Mac has no NVIDIA GPU, so the labs run on a rented Linux machine.

**What the profiler needs.** Nsight Compute (`ncu`) reads the GPU's performance counters. NVIDIA's driver lets only administrators read them unless the machine's owner changes a driver setting; without access, `ncu` fails with `ERR_NVGPUCTRPERM`.
- On a **full virtual machine** you are root, so `sudo ncu` works.
- On a **notebook or container** (Colab, most "pods"), you usually can't be an administrator of the driver, so kernels run but `ncu` may fail. Lab 0's `check.sh` tells you which case you're in.

| Option | GPU | Price | Profiler |
|---|---|---|---|
| AWS EC2 `g4dn.xlarge` | T4 | about $0.53/hour | Works: a full VM, run `sudo ncu` |
| Google Cloud G2 | L4 | about $0.70/hour on demand | Works: a full VM, run `sudo ncu` |
| Vast.ai or RunPod | T4, L4 | from about $0.15–0.43/hour | Containers: kernels run; the profiler depends on the host. Check with lab 0 before paying for hours |
| Google Colab, free tier | usually T4 | free | Kernels run; the profiler is likely blocked. Fine for lab 1's timing, not for labs 2–8 |

Prices are from 2026 comparison articles, not the providers' own pages; check the provider before you start. Stop the machine when you finish a session: you pay while it runs.

**Recommended:** start lab 0 and lab 1 on Colab, which is free. Rent a VM when you reach lab 2.

## How each lab works

1. Read the end state at the top of the lab's README.
2. Write your predictions in `predictions.md`, before you run anything. `run.sh` won't time your kernel until they're there.
3. Write the kernel. `check.py` compares its output with a reference written in Python.
4. Compare the measured numbers with your predictions, and explain the gap in one or two sentences.

## Sources
- NVIDIA, [ERR_NVGPUCTRPERM: permission issue with performance counters](https://developer.nvidia.com/ERR_NVGPUCTRPERM)
- Crusoe, [enabling GPU performance counters for non-admin users](https://support.crusoecloud.com/hc/en-us/articles/47795028185115-How-To-Enable-NVIDIA-GPU-Performance-Counters-for-Non-Admin-Users)
- Prices: [Hostinger, cloud GPU pricing 2026](https://www.hostinger.com/tutorials/cloud-gpu-pricing/), [AIMultiple, cloud GPU pricing](https://aimultiple.com/cloud-gpu-pricing)
