"""Unit tests for rtl/scheduler.sv (exercise 3).

The test plays the fetcher, LSUs, decoder and PC: it decides when the
instruction is fetched, when memory is done, and whether it's a RET.
"""
import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, ReadOnly, RisingEdge

IDLE, FETCH, DECODE, REQUEST, WAIT, EXECUTE, UPDATE, DONE = range(8)
NAMES = ["IDLE", "FETCH", "DECODE", "REQUEST", "WAIT", "EXECUTE", "UPDATE", "DONE"]
FETCH_IDLE, FETCHING, FETCHED = 0, 1, 2


async def setup(dut):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    for s in ("start", "fetcher_state", "lsu_busy", "decoded_ret", "next_pc"):
        getattr(dut, s).value = 0
    dut.reset.value = 1
    await RisingEdge(dut.clk)
    await FallingEdge(dut.clk)
    dut.reset.value = 0


async def state(dut):
    await RisingEdge(dut.clk)
    await ReadOnly()
    s = int(dut.core_state.value)
    await FallingEdge(dut.clk)
    return s


async def run_instruction(dut, fetch_clocks=1, wait_clocks=0, ret=False, next_pc=0):
    """Act as the rest of the core for one instruction; return the stages seen."""
    seen = []
    s = int(dut.core_state.value)
    assert s == FETCH, f"instruction should start in FETCH, was {NAMES[s]}"
    seen.append(s)
    dut.fetcher_state.value = FETCHING
    for _ in range(fetch_clocks - 1):
        s = await state(dut)
        seen.append(s)
    dut.fetcher_state.value = FETCHED
    dut.decoded_ret.value, dut.next_pc.value = int(ret), next_pc
    for _ in range(12):
        s = await state(dut)
        if s == DECODE:
            dut.fetcher_state.value = FETCH_IDLE
        if s == REQUEST:
            dut.lsu_busy.value = 0b0101 if wait_clocks else 0
        if s == WAIT:
            wait_clocks -= 1
            if wait_clocks <= 0:
                dut.lsu_busy.value = 0
        seen.append(s)
        if s in (FETCH, DONE) and len(seen) > 1 and seen[-2] == UPDATE:
            break
    return seen


@cocotb.test()
async def test_idle_until_start(dut):
    await setup(dut)
    for _ in range(3):
        assert await state(dut) == IDLE, "should stay IDLE until start"
    assert int(dut.done.value) == 0 and int(dut.current_pc.value) == 0
    dut.start.value = 1
    assert await state(dut) == FETCH, "start should move IDLE to FETCH"


@cocotb.test()
async def test_stage_order(dut):
    """A plain instruction: one clock in every stage, then the next FETCH."""
    await setup(dut)
    dut.start.value = 1
    await state(dut)
    seen = await run_instruction(dut, next_pc=1)
    assert seen == [FETCH, DECODE, REQUEST, WAIT, EXECUTE, UPDATE, FETCH], \
        "stages seen: " + " ".join(NAMES[s] for s in seen)


@cocotb.test()
async def test_fetch_waits_for_fetcher(dut):
    await setup(dut)
    dut.start.value = 1
    await state(dut)
    seen = await run_instruction(dut, fetch_clocks=5, next_pc=1)
    assert seen[:6] == [FETCH] * 5 + [DECODE], \
        "FETCH should last until FETCH_FETCHED: " + " ".join(NAMES[s] for s in seen)


@cocotb.test()
async def test_wait_waits_for_lsus(dut):
    await setup(dut)
    dut.start.value = 1
    await state(dut)
    seen = await run_instruction(dut, wait_clocks=4, next_pc=1)
    assert seen.count(WAIT) == 4, \
        "WAIT should last while any lsu_busy bit is 1: " + " ".join(NAMES[s] for s in seen)
    assert seen[-3:] == [EXECUTE, UPDATE, FETCH]


@cocotb.test()
async def test_pc_advances(dut):
    """UPDATE copies next_pc into current_pc, for normal steps and jumps."""
    await setup(dut)
    dut.start.value = 1
    await state(dut)
    for nxt in (1, 2, 9, 3):
        await run_instruction(dut, next_pc=nxt)
        assert int(dut.current_pc.value) == nxt, f"current_pc should be {nxt}"


@cocotb.test()
async def test_ret_finishes(dut):
    await setup(dut)
    dut.start.value = 1
    await state(dut)
    await run_instruction(dut, next_pc=1)
    seen = await run_instruction(dut, ret=True, next_pc=2)
    assert seen[-1] == DONE, "RET should end in DONE: " + " ".join(NAMES[s] for s in seen)
    assert int(dut.done.value) == 1, "done should be 1 after RET"
    assert int(dut.current_pc.value) == 1, "RET must not move the PC"
    for _ in range(3):
        assert await state(dut) == DONE, "DONE should hold"
