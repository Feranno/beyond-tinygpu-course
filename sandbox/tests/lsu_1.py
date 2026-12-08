"""LSU part 1: the four states, IDLE -> REQUESTING -> WAITING -> DONE -> IDLE."""
import cocotb
from common import power_on, zero_if_there
from helpers import read, tick

IN = ("enable", "request", "update", "mem_read_enable", "mem_write_enable", "mem_read_ready", "mem_write_ready")
NAMES = {0: "IDLE", 1: "REQUESTING", 2: "WAITING", 3: "DONE"}


async def start(dut):
    zero_if_there(dut, "rs_data", "rt_data", "mem_read_data")
    await power_on(dut, IN, ("lsu_state",))
    dut.enable.value = 1


def state(dut):
    return read(dut.lsu_state, "lsu_state")


def expect(dut, want, what):
    got = state(dut)
    assert got == want, f"{what}: lsu_state should be {want} ({NAMES[want]}), but it's {got} ({NAMES.get(got, '?')})"


@cocotb.test()
async def test_load_walks_through_the_states(dut):
    await start(dut)
    expect(dut, 0, "After reset")
    await tick(dut, request=1, mem_read_enable=1)
    expect(dut, 1, "After the REQUEST tick of an LDR")
    await tick(dut, request=0)
    expect(dut, 2, "One tick later")
    for i in range(3):
        await tick(dut)
        expect(dut, 2, f"Memory hasn't answered yet ({i + 1} ticks with mem_read_ready = 0)")
    await tick(dut, mem_read_ready=1)
    expect(dut, 3, "After a tick with mem_read_ready = 1")
    await tick(dut, mem_read_ready=0)
    expect(dut, 3, "DONE waits for UPDATE; update is still 0")
    await tick(dut, update=1)
    expect(dut, 0, "After the UPDATE tick")


@cocotb.test()
async def test_store_waits_for_write_ready(dut):
    await start(dut)
    await tick(dut, request=1, mem_write_enable=1)
    await tick(dut, request=0)
    await tick(dut, mem_read_ready=1)
    expect(dut, 2, "A store waits for mem_write_ready, but mem_read_ready came")
    await tick(dut, mem_read_ready=0, mem_write_ready=1)
    expect(dut, 3, "After a tick with mem_write_ready = 1")


@cocotb.test()
async def test_add_needs_no_memory(dut):
    await start(dut)
    await tick(dut, request=1)
    expect(dut, 0, "REQUEST of an ADD (mem_read_enable = mem_write_enable = 0): no memory needed, stay IDLE")


@cocotb.test()
async def test_switched_off_thread_stays_idle(dut):
    await start(dut)
    await tick(dut, enable=0, request=1, mem_read_enable=1)
    expect(dut, 0, "With enable = 0 this thread isn't in use")


@cocotb.test()
async def test_reset_while_waiting(dut):
    await start(dut)
    await tick(dut, request=1, mem_read_enable=1)
    await tick(dut, request=0)
    await tick(dut, reset=1)
    expect(dut, 0, "Reset while WAITING")
