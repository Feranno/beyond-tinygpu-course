"""Unit tests for rtl/fetcher.sv: fetch from a slow program memory."""
import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, ReadOnly, RisingEdge

IDLE, FETCHING, FETCHED = 0, 1, 2
PROGRAM = [(0x9000 + i * 0x111) & 0xFFFF for i in range(256)]


async def program_memory(dut, latency):
    """Answers read requests after latency[0] clocks with a one-clock ready."""
    while True:
        await RisingEdge(dut.clk)
        await ReadOnly()
        if not int(dut.mem_read_valid.value):
            continue
        addr = int(dut.mem_read_address.value)
        for _ in range(latency[0]):
            await RisingEdge(dut.clk)
            await ReadOnly()
            assert int(dut.mem_read_valid.value), "valid dropped before ready"
            assert int(dut.mem_read_address.value) == addr, "address changed while waiting"
        await FallingEdge(dut.clk)
        dut.mem_read_ready.value, dut.mem_read_data.value = 1, PROGRAM[addr]
        await FallingEdge(dut.clk)
        dut.mem_read_ready.value, dut.mem_read_data.value = 0, 0


async def setup(dut, latency=2):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    for s in ("fetch", "decode", "current_pc", "mem_read_ready", "mem_read_data"):
        getattr(dut, s).value = 0
    dut.reset.value = 1
    await RisingEdge(dut.clk)
    await FallingEdge(dut.clk)
    dut.reset.value = 0
    lat = [latency]
    cocotb.start_soon(program_memory(dut, lat))
    return lat


async def fetch(dut, pc, timeout=40):
    """FETCH stage until FETCHED, then one DECODE clock. Returns the instruction."""
    dut.current_pc.value, dut.fetch.value = pc, 1
    for _ in range(timeout):
        await RisingEdge(dut.clk)
        await ReadOnly()
        if int(dut.fetcher_state.value) == FETCHED:
            break
    else:
        raise AssertionError("never reached FETCHED")
    instr = int(dut.instruction.value)
    await FallingEdge(dut.clk)
    dut.fetch.value, dut.decode.value = 0, 1
    await RisingEdge(dut.clk)
    await ReadOnly()
    assert int(dut.fetcher_state.value) == IDLE, "DECODE should return the fetcher to IDLE"
    await FallingEdge(dut.clk)
    dut.decode.value = 0
    return instr


@cocotb.test()
async def test_fetches_the_right_instruction(dut):
    await setup(dut)
    for pc in (0, 1, 7, 255):
        assert await fetch(dut, pc) == PROGRAM[pc], f"wrong instruction at pc={pc}"


@cocotb.test()
async def test_any_latency(dut):
    lat = await setup(dut)
    for latency in (0, 1, 6, 15):
        lat[0] = latency
        assert await fetch(dut, latency) == PROGRAM[latency], f"latency {latency}"


@cocotb.test()
async def test_holds_instruction_until_decode(dut):
    """FETCHED must hold the instruction steady while FETCH lasts."""
    await setup(dut)
    dut.current_pc.value, dut.fetch.value = 3, 1
    for _ in range(20):
        await RisingEdge(dut.clk)
        await ReadOnly()
        if int(dut.fetcher_state.value) == FETCHED:
            break
    for _ in range(4):
        await RisingEdge(dut.clk)
        await ReadOnly()
        assert int(dut.fetcher_state.value) == FETCHED
        assert int(dut.instruction.value) == PROGRAM[3]
        assert int(dut.mem_read_valid.value) == 0, "no second request while FETCHED"
