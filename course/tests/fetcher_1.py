"""Fetcher part 1: in FETCH, ask program memory for the instruction at current_pc, and wait."""
import cocotb
from common import power_on, zero_if_there
from helpers import read, tick

IN = ("fetch", "decode", "current_pc", "mem_read_ready")
OUT = ("mem_read_valid", "mem_read_address", "fetcher_state")


async def start(dut):
    zero_if_there(dut, "mem_read_data")
    await power_on(dut, IN, OUT)


def r(dut, name):
    return read(getattr(dut, name), name)


@cocotb.test()
async def test_fetch_one(dut):
    await start(dut)
    assert r(dut, "fetcher_state") == 0, "After reset fetcher_state should be 0 (IDLE)"
    await tick(dut, fetch=1, current_pc=6)
    assert (r(dut, "fetcher_state"), r(dut, "mem_read_valid"), r(dut, "mem_read_address")) == (1, 1, 6), (
        "After a FETCH tick with current_pc = 6: fetcher_state 1 (FETCHING), mem_read_valid 1, address 6; got "
        f"{r(dut, 'fetcher_state')}, {r(dut, 'mem_read_valid')}, {r(dut, 'mem_read_address')}")
    for _ in range(3):
        await tick(dut, current_pc=99)
        assert r(dut, "mem_read_valid") == 1 and r(dut, "mem_read_address") == 6, (
            "While waiting, mem_read_valid stays 1 and the address stays 6 (the test changed current_pc to 99)")
    await tick(dut, mem_read_ready=1)
    dut.mem_read_ready.value = 0
    assert (r(dut, "fetcher_state"), r(dut, "mem_read_valid")) == (2, 0), (
        f"After mem_read_ready: fetcher_state 2 (FETCHED) and mem_read_valid 0; got "
        f"{r(dut, 'fetcher_state')}, {r(dut, 'mem_read_valid')}")


@cocotb.test()
async def test_fetched_waits_for_decode(dut):
    await start(dut)
    await tick(dut, fetch=1, current_pc=2)
    await tick(dut, fetch=1, mem_read_ready=1)
    dut.mem_read_ready.value = 0
    for _ in range(2):
        await tick(dut, fetch=1)
        assert r(dut, "fetcher_state") == 2, (f"FETCHED should hold until DECODE (decode = 1), but fetcher_state = "
                                              f"{r(dut, 'fetcher_state')}. Did it start another fetch?")
    await tick(dut, fetch=0, decode=1)
    assert r(dut, "fetcher_state") == 0, "After the DECODE tick, back to 0 (IDLE), ready for the next FETCH"
