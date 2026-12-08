"""Pipeline part 1: while an instruction waits and executes, fetch the next one (pc + 1), and use it in FETCH."""
import cocotb
from bench_common import quiet_gpus
from gpu_common import kernel, run_core

A = [3, 1, 4, 1, 5, 9, 2, 6]
B = [10, 20, 30, 40, 50, 60, 70, 80]


@cocotb.test()
async def test_each_instruction_fetched_once(dut):
    quiet_gpus(dut)
    program = kernel("matadd")
    mem, _ = await run_core(dut, program, A + B, block_id=1, threads=4, seed=5, max_latency=2)
    want = [a + b for a, b in zip(A[4:], B[4:])]
    assert mem.data[20:24] == want, f"matadd, block 1: C[4..7] should be {want}, got {mem.data[20:24]}"
    n, reads = len(program), mem.program.reads
    assert reads >= n, (f"matadd runs its {n} instructions once each, but program memory answered only {reads} "
                        f"fetches. Did FETCH use a word fetched for a different pc?")
    assert reads <= n, (f"matadd runs its {n} instructions once each, in order, so with the fetch-ahead every one "
                        f"is fetched exactly once. Program memory answered {reads} fetches: "
                        + ("one more than needed. Don't fetch ahead after RET: there is no next instruction."
                           if reads == n + 1 else
                           "FETCH is fetching again instead of using the word it already has."))


@cocotb.test()
async def test_branch_drops_the_guess(dut):
    quiet_gpus(dut)
    a = [10, 60, 20, 70]
    mem, _ = await run_core(dut, kernel("clamp"), a, threads=4, seed=3, max_latency=2)
    want = [10, 50, 20, 50]
    assert mem.data[16:20] == want, (f"clamp with A = {a}: C should be {want}, got {mem.data[16:20]}. After a branch "
                                     f"the core goes somewhere other than pc + 1: the word fetched ahead is the wrong "
                                     f"one and must not be used.")


@cocotb.test()
async def test_branch_every_thread_takes(dut):
    quiet_gpus(dut)
    a = [10, 20, 30, 40]
    mem, _ = await run_core(dut, kernel("clamp"), a, threads=4, seed=4, max_latency=2)
    assert mem.data[16:20] == a, (f"clamp with A = {a}: every number is under 50, so every thread jumps over "
                                  f"CONST R1, 50 and C should equal A, got {mem.data[16:20]}. The word fetched "
                                  f"ahead is the CONST at pc + 1, the wrong one after a jump: in FETCH, check the "
                                  f"held word's address against the pc before using it.")


@cocotb.test()
async def test_threads_leave_early(dut):
    quiet_gpus(dut)
    a = [60, 10, 70, 20]
    mem, _ = await run_core(dut, kernel("early_exit"), a, threads=4, seed=6, max_latency=3)
    want = [0, 11, 0, 21]
    assert mem.data[16:20] == want, (f"early_exit with A = {a}: C should be {want}, got {mem.data[16:20]}. Your "
                                     f"divergence still has to work with the fetch-ahead.")
