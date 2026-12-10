"""GPU part 3: count the clock cycles a launch takes."""
import random
import cocotb
from gpu_common import kernel, run_gpu
from helpers import read


@cocotb.test()
async def test_counts_cycles(dut):
    rng = random.Random(10)
    a = [rng.randrange(128) for _ in range(8)]
    b = [rng.randrange(128) for _ in range(8)]
    mem, cycles = await run_gpu(dut, kernel("matadd"), a + b, threads=8, seed=10)
    got = read(dut.cycles, "cycles")
    assert got == cycles, (f"The launch took {cycles} clock edges, from the first edge with start = 1 to the edge "
                           f"that set done; `cycles` says {got}.")
    for _ in range(3):
        await cocotb.triggers.RisingEdge(dut.clk)
    await cocotb.triggers.ReadOnly()
    assert read(dut.cycles, "cycles") == cycles, "cycles kept counting after done. Stop when the launch is finished."
    dut._log.info(f"YOUR GPU: matadd, 8 threads, {cycles} clock cycles. Write this down: it's the number "
                  f"steps 13 to 16 make smaller.")
