"""Unit tests for rtl/dispatcher.sv (exercise 4).

The test plays the cores: a started core "runs" for a random number of
clocks, then raises core_done and holds it until the dispatcher resets it.
"""
import random

import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, ReadOnly, RisingEdge

TPB = 4


def bit(sig, i):
    return (int(sig.value) >> i) & 1


def field(sig, i, width):
    return (int(sig.value) >> (i * width)) & ((1 << width) - 1)


async def setup(dut):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    dut.reset.value, dut.start.value = 1, 0
    dut.thread_count.value, dut.core_done.value = 0, 0
    await RisingEdge(dut.clk)
    await FallingEdge(dut.clk)
    dut.reset.value = 0
    return len(dut.core_start)


async def run_launch(dut, threads, seed=0, max_clocks=400):
    """Start a launch, play the cores, return (blocks run, clock done went high)."""
    n = len(dut.core_start)
    data_bits = len(dut.thread_count)
    count_bits = len(dut.core_thread_count) // n
    rng = random.Random(seed)
    running = [None] * n      # (block, clocks left) per core
    done_bits = 0
    launches = []
    finished = set()
    dut.thread_count.value, dut.start.value = threads, 1
    for clock in range(max_clocks):
        await RisingEdge(dut.clk)
        await ReadOnly()
        if int(dut.done.value):
            total = (threads + TPB - 1) // TPB
            assert len(finished) == total, \
                f"done went high after {len(finished)} of {total} blocks finished"
            return launches, clock
        for i in range(n):
            if bit(dut.core_reset, i):
                if running[i] is not None and done_bits >> i & 1:
                    finished.add(running[i][0])
                running[i] = None
                done_bits &= ~(1 << i)
                assert not bit(dut.core_start, i), f"core {i}: start and reset both high"
            elif bit(dut.core_start, i) and running[i] is None:
                blk = field(dut.core_block_id, i, data_bits)
                cnt = field(dut.core_thread_count, i, count_bits)
                assert blk not in [l[0] for l in launches], f"block {blk} started twice"
                launches.append((blk, cnt))
                running[i] = [blk, rng.randrange(1, 12)]
        for i in range(n):
            if running[i] is not None and not (done_bits >> i & 1):
                running[i][1] -= 1
                if running[i][1] == 0:
                    done_bits |= 1 << i
        await FallingEdge(dut.clk)
        dut.core_done.value = done_bits
    raise AssertionError(f"done never went high; blocks started: {launches}")


@cocotb.test()
async def test_reset_state(dut):
    n = await setup(dut)
    await RisingEdge(dut.clk)
    await ReadOnly()
    assert int(dut.core_reset.value) == (1 << n) - 1, "every core should be held in reset"
    assert int(dut.core_start.value) == 0 and int(dut.done.value) == 0


@cocotb.test()
async def test_first_blocks_go_to_both_cores(dut):
    """With 10 threads, blocks 0 and 1 start right away on the two cores."""
    await setup(dut)
    dut.thread_count.value, dut.start.value = 10, 1
    started = {}
    for _ in range(6):
        await RisingEdge(dut.clk)
        await ReadOnly()
        n = len(dut.core_start)
        for i in range(n):
            if bit(dut.core_start, i) and not bit(dut.core_reset, i):
                started[i] = field(dut.core_block_id, i, len(dut.thread_count))
    assert sorted(started.values()) == [0, 1], f"core -> block: {started}"


@cocotb.test()
async def test_all_blocks_run_once(dut):
    await setup(dut)
    launches, _ = await run_launch(dut, 16, seed=1)
    assert sorted(b for b, _ in launches) == [0, 1, 2, 3]
    assert all(c == TPB for _, c in launches), f"each block should have 4 threads: {launches}"


@cocotb.test()
async def test_partial_last_block(dut):
    """10 threads → blocks of 4, 4, 2."""
    await setup(dut)
    launches, _ = await run_launch(dut, 10, seed=2)
    assert sorted(launches) == [(0, 4), (1, 4), (2, 2)], f"blocks (id, threads): {launches}"


@cocotb.test()
async def test_many_blocks_random_timing(dut):
    await setup(dut)
    launches, _ = await run_launch(dut, 37, seed=3)
    assert sorted(b for b, _ in launches) == list(range(10))
    assert dict(launches)[9] == 1, "block 9 holds only thread 36"


@cocotb.test()
async def test_zero_threads(dut):
    """An empty launch finishes without starting any core."""
    await setup(dut)
    launches, clock = await run_launch(dut, 0)
    assert launches == [] and clock < 5
