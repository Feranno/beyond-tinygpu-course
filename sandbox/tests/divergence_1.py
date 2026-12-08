"""Divergence part 1: each thread keeps its own PC; the core runs the lowest, the rest sit out."""
import cocotb
from bench_common import quiet_gpus
from gpu_common import kernel, run_core


@cocotb.test()
async def test_clamp_mixed(dut):
    quiet_gpus(dut)
    a = [10, 60, 20, 70]
    mem, _ = await run_core(dut, kernel("clamp"), a, threads=4, seed=3)
    want = [10, 50, 20, 50]
    assert mem.data[16:20] == want, (f"clamp with A = {a}: threads 0 and 2 skip the CONST, threads 1 and 3 run it. "
                                     f"C should be {want}, got {mem.data[16:20]}.")


@cocotb.test()
async def test_clamp_thread_0_big(dut):
    quiet_gpus(dut)
    a = [90, 5, 70, 6]
    mem, _ = await run_core(dut, kernel("clamp"), a, threads=4, seed=4)
    assert mem.data[16:20] == [50, 5, 50, 6], f"clamp with A = {a}: C should be [50, 5, 50, 6], got {mem.data[16:20]}"


@cocotb.test()
async def test_matadd_unchanged(dut):
    quiet_gpus(dut)
    a, b = [3, 1, 4, 1, 5, 9, 2, 6], [10, 20, 30, 40, 50, 60, 70, 80]
    mem, _ = await run_core(dut, kernel("matadd"), a + b, block_id=1, threads=4, seed=5)
    want = [x + y for x, y in zip(a[4:], b[4:])]
    assert mem.data[20:24] == want, f"matadd, block 1 (no branches): C[4..7] should be {want}, got {mem.data[20:24]}"
