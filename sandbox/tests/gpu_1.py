"""GPU part 1: everything wired. Your GPU runs matadd."""
import random
import cocotb
from gpu_common import kernel, run_gpu


@cocotb.test()
async def test_matadd(dut):
    rng = random.Random(10)
    a = [rng.randrange(128) for _ in range(8)]
    b = [rng.randrange(128) for _ in range(8)]
    mem, cycles = await run_gpu(dut, kernel("matadd"), a + b, threads=8, seed=10)
    want = [x + y for x, y in zip(a, b)]
    assert mem.data[16:24] == want, (f"C = A + B should be {want}, got {mem.data[16:24]}. Check which LSU wire "
                                     f"goes to which consumer: thread t of core c is consumer c*4 + t.")
