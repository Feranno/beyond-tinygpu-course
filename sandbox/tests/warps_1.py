"""Warps part 1: two blocks live in one core at once, sharing its instruction port through the cache."""
import cocotb
from gpu_common import kernel
from helpers import read
from warps_common import run_warps

A = [3, 1, 4, 1, 5, 9, 2, 6]
B = [10, 20, 30, 40, 50, 60, 70, 80]


@cocotb.test()
async def test_two_blocks_at_once(dut):
    program = kernel("matadd")
    mem, cycles, both, each = await run_warps(dut, program, A + B, seed=3)
    want = [a + b for a, b in zip(A, B)]
    assert mem.data[16:24] == want, (f"Warp 0 runs block 0 and warp 1 block 1, at the same time. C should be "
                                     f"{want}, got {mem.data[16:24]}. Warp w's thread t uses data port w*4 + t.")
    assert each[0] and each[1], (f"in_execute: warp 0 was in EXECUTE for {each[0]} clocks and warp 1 for {each[1]}. "
                                 f"Bit w should be 1 while warp w is in EXECUTE.")
    reads, hits = mem.program.reads, read(dut.hits, "hits")
    assert reads == len(program), (f"Both warps run the same {len(program)} instructions. The first warp to ask for "
                                   f"each one fills the cache; the other should hit. Program memory answered {reads} "
                                   f"fetches.")
    assert hits >= len(program) - 1, f"The second warp's fetches should be hits; hits = {hits}."


@cocotb.test()
async def test_one_warp_only(dut):
    mem, *_ = await run_warps(dut, kernel("matadd"), A + B, blocks=(None, 1), threads=(None, 4), seed=4)
    assert mem.data[20:24] == [a + b for a, b in zip(A[4:], B[4:])], f"Only warp 1 started: C[4..7] = {mem.data[20:24]}"
    assert mem.data[16:20] == [0, 0, 0, 0], f"Warp 0 was never started, but C[0..3] = {mem.data[16:20]}"


@cocotb.test()
async def test_divergence_in_each_warp(dut):
    a = [60, 10, 70, 20, 5, 80, 30, 90]
    mem, *_ = await run_warps(dut, kernel("early_exit"), a, seed=5, max_latency=3)
    want = [x + 1 if x < 50 else 0 for x in a]
    assert mem.data[16:24] == want, (f"early_exit on two warps: C should be {want}, got {mem.data[16:24]}. Each "
                                     f"warp keeps its own per-thread PCs and live mask.")
