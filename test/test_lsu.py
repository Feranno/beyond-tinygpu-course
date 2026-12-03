"""Unit tests for rtl/lsu.sv (exercise 2).

A small memory model answers the LSU's requests after a chosen number of
cycles, the same way the data memory controller will.
"""
import random

import cocotb
from cocotb.clock import Clock
from cocotb.triggers import RisingEdge, ReadOnly, ClockCycles

IDLE, REQUESTING, WAITING, DONE = 0, 1, 2, 3


class Memory:
    """Answers read/write requests after `latency` cycles with a one-clock ready."""

    def __init__(self, dut, latency=2):
        self.dut, self.latency = dut, latency
        self.data = [random.Random(9).randrange(256) for _ in range(256)]
        self.reads = self.writes = 0
        cocotb.start_soon(self.run())

    async def run(self):
        dut = self.dut
        while True:
            await RisingEdge(dut.clk)
            await ReadOnly()
            rd, wr = int(dut.mem_read_valid.value), int(dut.mem_write_valid.value)
            if not (rd or wr):
                continue
            addr = int((dut.mem_read_address if rd else dut.mem_write_address).value)
            wdata = int(dut.mem_write_data.value)
            for _ in range(self.latency):
                await RisingEdge(dut.clk)
                await ReadOnly()
                still = int((dut.mem_read_valid if rd else dut.mem_write_valid).value)
                assert still, "valid dropped before ready"
                now = int((dut.mem_read_address if rd else dut.mem_write_address).value)
                assert now == addr, "address changed while waiting"
            await RisingEdge(dut.clk)
            if rd:
                self.reads += 1
                dut.mem_read_data.value = self.data[addr]
                dut.mem_read_ready.value = 1
            else:
                self.writes += 1
                self.data[addr] = wdata
                dut.mem_write_ready.value = 1
            await RisingEdge(dut.clk)
            dut.mem_read_ready.value = 0
            dut.mem_write_ready.value = 0
            dut.mem_read_data.value = 0


async def setup(dut, latency=2):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    for s in ("request", "update", "mem_read_enable", "mem_write_enable", "rs_data",
              "rt_data", "mem_read_ready", "mem_read_data", "mem_write_ready"):
        getattr(dut, s).value = 0
    dut.reset.value = 1
    dut.enable.value = 1
    await ClockCycles(dut.clk, 2)
    dut.reset.value = 0
    return Memory(dut, latency)


async def state(dut):
    await ReadOnly()
    return int(dut.lsu_state.value)


async def run_instr(dut, read, addr, value=0, timeout=50):
    """Do REQUEST, wait for DONE, then UPDATE, like the scheduler will."""
    dut.mem_read_enable.value, dut.mem_write_enable.value = int(read), int(not read)
    dut.rs_data.value, dut.rt_data.value = addr, value
    dut.request.value = 1
    await RisingEdge(dut.clk)
    dut.request.value = 0
    for _ in range(timeout):
        await RisingEdge(dut.clk)
        if await state(dut) == DONE:
            break
    else:
        raise AssertionError(f"LSU never reached DONE (state={int(dut.lsu_state.value)})")
    out = int(dut.lsu_out.value)
    await RisingEdge(dut.clk)
    dut.update.value = 1
    await RisingEdge(dut.clk)
    dut.update.value = 0
    dut.mem_read_enable.value = dut.mem_write_enable.value = 0
    assert await state(dut) == IDLE, "UPDATE should return the LSU to IDLE"
    await RisingEdge(dut.clk)
    return out


@cocotb.test()
async def test_reset_state(dut):
    await setup(dut)
    await ReadOnly()
    assert int(dut.lsu_state.value) == IDLE
    assert int(dut.mem_read_valid.value) == 0 and int(dut.mem_write_valid.value) == 0


@cocotb.test()
async def test_load(dut):
    mem = await setup(dut)
    assert await run_instr(dut, True, 42) == mem.data[42]
    assert mem.reads == 1


@cocotb.test()
async def test_store_then_load(dut):
    mem = await setup(dut)
    await run_instr(dut, False, 7, 123)
    assert mem.data[7] == 123 and mem.writes == 1
    assert await run_instr(dut, True, 7) == 123


@cocotb.test()
async def test_any_latency(dut):
    """Works whether memory answers in 0 or 12 cycles."""
    mem = await setup(dut)
    for lat in (0, 1, 5, 12):
        mem.latency = lat
        addr = lat * 3
        assert await run_instr(dut, True, addr) == mem.data[addr], f"latency {lat}"


@cocotb.test()
async def test_state_sequence(dut):
    """IDLE -> REQUESTING -> WAITING -> DONE, and DONE holds until UPDATE."""
    await setup(dut, latency=3)
    dut.mem_read_enable.value, dut.rs_data.value = 1, 1
    dut.request.value = 1
    await RisingEdge(dut.clk)
    dut.request.value = 0
    seen = []
    for _ in range(12):
        s = await state(dut)
        if not seen or seen[-1] != s:
            seen.append(s)
        await RisingEdge(dut.clk)
    assert seen == [REQUESTING, WAITING, DONE], f"states seen: {seen}"


@cocotb.test()
async def test_ignores_non_memory_instructions(dut):
    """REQUEST for an ADD (no read/write enable) must not touch memory."""
    mem = await setup(dut)
    dut.request.value = 1
    await RisingEdge(dut.clk)
    dut.request.value = 0
    await ClockCycles(dut.clk, 5)
    assert await state(dut) == IDLE and mem.reads == mem.writes == 0


@cocotb.test()
async def test_inactive_thread_stays_idle(dut):
    mem = await setup(dut)
    dut.enable.value = 0
    dut.mem_read_enable.value = 1
    dut.request.value = 1
    await RisingEdge(dut.clk)
    dut.request.value = 0
    await ClockCycles(dut.clk, 5)
    assert await state(dut) == IDLE and mem.reads == 0


@cocotb.test()
async def test_random_traffic(dut):
    mem = await setup(dut)
    rng = random.Random(3)
    model = list(mem.data)
    for _ in range(40):
        mem.latency = rng.randrange(6)
        addr = rng.randrange(256)
        if rng.random() < 0.5:
            v = rng.randrange(256)
            await run_instr(dut, False, addr, v)
            model[addr] = v
        else:
            assert await run_instr(dut, True, addr) == model[addr]
