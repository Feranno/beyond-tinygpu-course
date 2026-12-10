"""GPU part 2: more blocks than cores, and a short last block."""
import random
import cocotb
from gpu_common import kernel, run_gpu


@cocotb.test()
async def test_three_blocks(dut):
    rng = random.Random(12)
    a = [rng.randrange(80) for _ in range(10)]
    mem, _ = await run_gpu(dut, kernel("times3_loop"), a, threads=10, seed=12, max_latency=6)
    want = [3 * x for x in a]
    assert mem.data[16:26] == want, (f"10 threads = 3 blocks on 2 cores, so one core runs two blocks. C should be "
                                     f"{want}, got {mem.data[16:26]}. Does each core's reset include core_reset?")


@cocotb.test()
async def test_partial_block(dut):
    a, b = list(range(1, 9)), [10] * 8
    mem, _ = await run_gpu(dut, kernel("matadd"), a + b, threads=6, seed=11)
    assert mem.data[16:22] == [x + 10 for x in a[:6]], f"6 threads: C[0..5] = {mem.data[16:22]}"
    assert mem.data[22:24] == [0, 0], f"Only 6 threads, but C[6], C[7] = {mem.data[22:24]}: switched-off threads stored"
