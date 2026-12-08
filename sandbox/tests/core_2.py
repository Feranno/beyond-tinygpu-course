"""Core part 2: four threads, each with its own registers, ALU, LSU and PC."""
import cocotb
from gpu_common import kernel, run_core

A = [3, 1, 4, 1, 5, 9, 2, 6]
B = [10, 20, 30, 40, 50, 60, 70, 80]


@cocotb.test()
async def test_matadd_block_0(dut):
    mem, _ = await run_core(dut, kernel("matadd"), A + B, block_id=0, seed=3)
    want = [a + b for a, b in zip(A[:4], B[:4])]
    assert mem.data[16:20] == want, (f"matadd, block 0: C[0..3] should be {want}, got {mem.data[16:20]}. "
                                     f"Each thread's R15 must be its own number, 0 to 3.")


@cocotb.test()
async def test_matadd_block_1(dut):
    mem, _ = await run_core(dut, kernel("matadd"), A + B, block_id=1, seed=4)
    want = [a + b for a, b in zip(A[4:], B[4:])]
    assert mem.data[20:24] == want, (f"matadd, block 1: C[4..7] should be {want}, got {mem.data[20:24]}. "
                                     f"R13 is block_id and R14 is 4 in every thread.")
    assert mem.data[16:20] == [0, 0, 0, 0], f"Block 1 wrote into block 0's results: {mem.data[16:20]}"
