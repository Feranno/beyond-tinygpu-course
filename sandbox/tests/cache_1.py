"""Cache part 1: a middleman. Pass each fetch through to memory and the answer back."""
import cocotb
from bench_common import start_alone
from cocotb.triggers import FallingEdge, ReadOnly, RisingEdge
from helpers import need
from memory import Memory

PROGRAM = [0x1000 + 0x111 * i for i in range(64)]
PORTS = ("f_read_valid", "f_read_address", "f_read_ready", "f_read_data",
         "m_read_valid", "m_read_address", "m_read_ready", "m_read_data", "hits")


async def setup(dut, latency=2):
    need(dut, *PORTS)
    mem = Memory(dut, "m", 256, 16, 8, writable=False, max_latency=latency, seed=2, init=PROGRAM)
    mem.drive_idle()
    await start_alone(dut, f_read_valid=0, f_read_address=0)
    cocotb.start_soon(mem.run())
    return mem


async def fetch(dut, address, timeout=40):
    """Play the fetcher: raise valid, wait for ready. Returns (instruction, clocks it took)."""
    await FallingEdge(dut.clk)
    dut.f_read_valid.value, dut.f_read_address.value = 1, address
    for n in range(1, timeout + 1):
        await RisingEdge(dut.clk)
        await ReadOnly()
        if int(dut.f_read_ready.value):
            data = int(dut.f_read_data.value)
            await FallingEdge(dut.clk)
            dut.f_read_valid.value = 0
            await RisingEdge(dut.clk)
            await ReadOnly()
            assert not int(dut.f_read_ready.value), "f_read_ready stayed 1 for two clocks: it's a one-clock pulse."
            return data, n
    raise AssertionError(f"Fetched address {address}: f_read_ready never came in {timeout} clocks.")


@cocotb.test()
async def test_passes_fetches_through(dut):
    mem = await setup(dut)
    for a in (0, 5, 40, 7):
        got, _ = await fetch(dut, a)
        assert got == PROGRAM[a], (f"Fetch of address {a}: program memory holds 16'h{PROGRAM[a]:04X}, but the "
                                   f"cache answered 16'h{got:04X}.")
    assert mem.reads == 4, f"Four different addresses should mean four trips to memory; memory saw {mem.reads}."
