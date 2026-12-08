"""Dispatcher part 3: the last block can be short."""
import cocotb
from dispatch_common import Cores


@cocotb.test()
async def test_ten_threads(dut):
    cores = Cores(dut, with_counts=True)
    await cores.run(10)
    got = sorted((b, n) for _, b, n, _ in cores.started)
    assert got == [(0, 4), (1, 4), (2, 2)], (
        f"10 threads = blocks of 4, 4 and 2. Expected (block, core_thread_count) = (0, 4), (1, 4), (2, 2); "
        f"got {got}.")


@cocotb.test()
async def test_six_threads(dut):
    cores = Cores(dut, with_counts=True)
    await cores.run(6)
    got = sorted((b, n) for _, b, n, _ in cores.started)
    assert got == [(0, 4), (1, 2)], f"6 threads = blocks of 4 and 2. Got (block, threads) = {got}"


@cocotb.test()
async def test_full_blocks(dut):
    cores = Cores(dut, with_counts=True)
    await cores.run(8)
    got = sorted((b, n) for _, b, n, _ in cores.started)
    assert got == [(0, 4), (1, 4)], f"8 threads = two full blocks. Got (block, threads) = {got}"
