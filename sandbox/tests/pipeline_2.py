"""Pipeline part 2: when the word fetched ahead is the next instruction, go from UPDATE straight to DECODE."""
import cocotb
from bench_common import quiet_gpus
from gpu_common import kernel, run_core

A = [3, 1, 4, 1, 5, 9, 2, 6]
B = [10, 20, 30, 40, 50, 60, 70, 80]
FASTEST_MATADD = 75     # the worked solution, memory answering at once


@cocotb.test()
async def test_skips_fetch(dut):
    quiet_gpus(dut)
    program = kernel("matadd")
    mem, cycles = await run_core(dut, program, A + B, block_id=0, threads=4, seed=5, max_latency=0)
    want = [a + b for a, b in zip(A[:4], B[:4])]
    assert mem.data[16:20] == want, f"matadd, block 0: C[0..3] should be {want}, got {mem.data[16:20]}"
    dut._log.info(f"MEASURED matadd block 0 with memory that answers at once: {cycles} clock cycles")
    per = (cycles - FASTEST_MATADD) / 13
    why = ("About one clock per instruction over: is UPDATE still going to FETCH when the word fetched ahead is "
           "already the right one?" if per <= 1.2 else
           f"That's {per:.1f} clocks per instruction over, more than skipping FETCH alone would save: is the "
           f"fetch ahead started in REQUEST for every instruction, and is the slot freed once its word is used?")
    assert cycles <= FASTEST_MATADD, (
        f"With memory that answers at once, block 0 of matadd took {cycles} clock cycles; the worked solution takes "
        f"{FASTEST_MATADD}. " + why)
