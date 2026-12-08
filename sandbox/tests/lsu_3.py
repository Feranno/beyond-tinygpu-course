"""LSU part 3: a store sends address and data with mem_write_valid."""
import cocotb
from common import power_on
from helpers import read, tick

IN = ("enable", "request", "update", "mem_read_enable", "mem_write_enable", "mem_read_ready", "mem_write_ready",
      "rs_data", "mem_read_data", "rt_data")
OUT = ("lsu_state", "mem_read_valid", "mem_read_address", "lsu_out",
       "mem_write_valid", "mem_write_address", "mem_write_data")


def r(dut, name):
    return read(getattr(dut, name), name)


@cocotb.test()
async def test_store(dut):
    await power_on(dut, IN, OUT)
    dut.enable.value = 1
    await tick(dut, request=1, mem_write_enable=1, rs_data=20, rt_data=55)    # STR R7, R6: address 20, value 55
    await tick(dut, request=0)
    for _ in range(2):
        dut.rs_data.value, dut.rt_data.value = 1, 2
        assert r(dut, "mem_write_valid") == 1, "In WAITING of a store, mem_write_valid should be 1 until mem_write_ready"
        assert r(dut, "mem_read_valid") == 0, "A store raised mem_read_valid. Only one of the two, for the instruction it is."
        got = (r(dut, "mem_write_address"), r(dut, "mem_write_data"))
        assert got == (20, 55), (f"STR with rs_data = 20 and rt_data = 55 should send address 20, data 55; it sends "
                                 f"{got[0]}, {got[1]}. The address comes from rs, the value from rt, both saved.")
        await tick(dut)
    await tick(dut, mem_write_ready=1)
    dut.mem_write_ready.value = 0
    assert r(dut, "mem_write_valid") == 0, "After mem_write_ready, mem_write_valid should go back to 0"
    assert r(dut, "lsu_state") == 3, f"After mem_write_ready the store is DONE (3), but lsu_state = {r(dut, 'lsu_state')}"


@cocotb.test()
async def test_load_still_works(dut):
    await power_on(dut, IN, OUT)
    dut.enable.value = 1
    await tick(dut, request=1, mem_read_enable=1, rs_data=4)
    await tick(dut, request=0)
    assert r(dut, "mem_write_valid") == 0, "A load raised mem_write_valid"
    await tick(dut, mem_read_ready=1, mem_read_data=8)
    assert r(dut, "lsu_out") == 8
