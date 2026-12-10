"""LSU part 2: a load asks memory with valid + address, and keeps the answer in lsu_out."""
import cocotb
from common import power_on, zero_if_there
from helpers import read, tick

IN = ("enable", "request", "update", "mem_read_enable", "mem_write_enable", "mem_read_ready", "mem_write_ready",
      "rs_data", "mem_read_data")
OUT = ("lsu_state", "mem_read_valid", "mem_read_address", "lsu_out")


async def start(dut):
    zero_if_there(dut, "rt_data")
    await power_on(dut, IN, OUT)
    dut.enable.value = 1


def r(dut, name):
    return read(getattr(dut, name), name)


async def load(dut, address, value, wait=2):
    """Run one LDR: memory answers `value` after `wait` ticks. Checks the handshake on the way."""
    await tick(dut, request=1, mem_read_enable=1, rs_data=address)
    await tick(dut, request=0)
    assert r(dut, "mem_read_valid") == 1, "In WAITING, mem_read_valid should be 1: that's the LSU asking memory"
    for _ in range(wait):
        dut.rs_data.value = 123                     # the register may change; the request must not
        await tick(dut)
        assert r(dut, "mem_read_valid") == 1, "mem_read_valid dropped before memory answered. Hold it until mem_read_ready."
        assert r(dut, "mem_read_address") == address, (
            f"mem_read_address changed to {r(dut, 'mem_read_address')} while waiting (rs_data changed to 123). "
            f"Save the address when you send the request; an `assign` from rs_data follows it.")
    await tick(dut, mem_read_ready=1, mem_read_data=value)
    dut.mem_read_ready.value = 0
    dut.mem_read_data.value = 0


@cocotb.test()
async def test_load(dut):
    await start(dut)
    await load(dut, 9, 77)
    assert r(dut, "mem_read_valid") == 0, "After mem_read_ready, mem_read_valid should go back to 0: the request is done"
    assert r(dut, "lsu_out") == 77, f"Memory answered 77, so lsu_out should be 77, but it's {r(dut, 'lsu_out')}"
    await tick(dut, update=1)
    await tick(dut, update=0)
    assert r(dut, "lsu_out") == 77, (f"lsu_out changed to {r(dut, 'lsu_out')} after the answer was gone. "
                                     f"Save mem_read_data on the tick ready is 1; memory only shows it then.")


@cocotb.test()
async def test_two_loads(dut):
    await start(dut)
    await load(dut, 9, 77, wait=0)
    await tick(dut, update=1)
    await tick(dut, update=0)
    await load(dut, 10, 5, wait=3)
    assert r(dut, "lsu_out") == 5, f"Second load answered 5, but lsu_out = {r(dut, 'lsu_out')}"


@cocotb.test()
async def test_add_asks_nothing(dut):
    await start(dut)
    for _ in range(3):
        await tick(dut, request=1, rs_data=9)
        assert r(dut, "mem_read_valid") == 0, "An ADD (no mem_read_enable) raised mem_read_valid"
