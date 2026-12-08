"""Divergence part 2: a thread leaves at its own RET; the block is done when every thread has left."""
import cocotb
from bench_common import quiet_gpus
from gpu_common import kernel, run_core


@cocotb.test()
async def test_early_exit(dut):
    quiet_gpus(dut)
    a = [60, 10, 70, 20]
    mem, _ = await run_core(dut, kernel("early_exit"), a, threads=4, seed=6)
    want = [0, 11, 0, 21]
    assert mem.data[16:20] == want, (f"early_exit with A = {a}: threads 0 and 2 return straight away, threads 1 and "
                                     f"3 store A + 1. C should be {want}, got {mem.data[16:20]}. Did the block end "
                                     f"at the first RET?")


@cocotb.test()
async def test_short_block(dut):
    quiet_gpus(dut)
    a = [10, 70, 20, 30]
    mem, _ = await run_core(dut, kernel("early_exit"), a, threads=3, seed=7)
    assert mem.data[16:20] == [11, 0, 21, 0], (f"3 threads: thread 3 never runs. C should be [11, 0, 21, 0], got "
                                               f"{mem.data[16:20]}")
