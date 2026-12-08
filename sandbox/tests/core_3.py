"""Core part 3: a block can use fewer than 4 threads; the rest are switched off."""
import cocotb
from gpu_common import kernel, run_core

A = [3, 1, 4, 1, 5, 9, 2, 6]
B = [10, 20, 30, 40, 50, 60, 70, 80]


@cocotb.test()
async def test_two_threads(dut):
    mem, _ = await run_core(dut, kernel("matadd"), A + B, block_id=1, threads=2, seed=5)
    assert mem.data[20:22] == [A[4] + B[4], A[5] + B[5]], f"Threads 0 and 1 of block 1: C[4], C[5] = {mem.data[20:22]}"
    assert mem.data[22:24] == [0, 0], (f"thread_count = 2: threads 2 and 3 are switched off and must not store, "
                                       f"but C[6], C[7] = {mem.data[22:24]}. Is every unit's enable `i < thread_count`?")


@cocotb.test()
async def test_loop_three_threads(dut):
    a = [7, 20, 33, 50]
    mem, _ = await run_core(dut, kernel("times3_loop"), a, threads=3, seed=6, max_latency=5)
    assert mem.data[16:19] == [21, 60, 99], f"times3_loop, 3 threads: C[0..2] should be 21, 60, 99, got {mem.data[16:19]}"
    assert mem.data[19] == 0, f"Thread 3 is off but stored {mem.data[19]} at address 19"
