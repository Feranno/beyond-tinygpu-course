"""Warps part 2: the two warps share four ALUs. One warp in EXECUTE at a time."""
import cocotb
from gpu_common import kernel
from warps_common import run_warps


@cocotb.test()
async def test_one_at_a_time(dut):
    """Slow memory (up to 9 clocks), and warp 1 starting 0 to 3 clocks after warp 0. The two warps share one
    fetch port, so they rarely line up; with these delays they do, a few times per run."""
    a = [5, 6, 7, 8, 9, 10, 11, 12]
    for delay in range(4):
        await one_run(dut, a, delay)


async def one_run(dut, a, delay):
    mem, cycles, both, each = await run_warps(dut, kernel("times3_loop"), a, seed=1, max_latency=9, delay=delay)
    want = [3 * x for x in a]
    assert mem.data[16:24] == want, (f"times3_loop on two warps sharing the ALUs: C should be {want}, got "
                                     f"{mem.data[16:24]}. A warp writes its result in UPDATE, when the ALUs may "
                                     f"already be working for the other warp: keep each warp's answer.")
    assert both == 0, (f"Warp 1 started {delay} clocks after warp 0. For {both} clocks both warps were in EXECUTE at once. There are 4 ALUs, enough for one "
                       f"warp: let only one in.")
    assert each[0] and each[1], f"Both warps should get the ALUs: EXECUTE clocks were {each}"


@cocotb.test()
async def test_short_blocks(dut):
    a = [5, 6, 7, 8, 9, 10, 11, 12]
    mem, *_ = await run_warps(dut, kernel("times3_loop"), a, threads=(3, 2), seed=6, max_latency=2)
    assert mem.data[16:19] == [15, 18, 21] and mem.data[19] == 0, f"Warp 0 with 3 threads: C[0..3] = {mem.data[16:20]}"
    assert mem.data[20:22] == [27, 30] and mem.data[22:24] == [0, 0], f"Warp 1 with 2 threads: C[4..7] = {mem.data[20:24]}"
