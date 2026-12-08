"""DCR: the host writes how many threads to launch, and it stays."""
import cocotb
from common import power_on
from helpers import read, tick


@cocotb.test()
async def test_holds_the_thread_count(dut):
    await power_on(dut, ("write_enable", "write_data"), ("thread_count",))
    got = read(dut.thread_count, "thread_count")
    assert got == 0, f"After reset thread_count should be 0, but it's {got}"
    await tick(dut, write_enable=1, write_data=8)
    got = read(dut.thread_count, "thread_count")
    assert got == 8, f"After the host writes 8, thread_count should be 8, but it's {got}"
    for _ in range(3):
        await tick(dut, write_enable=0, write_data=200)
    got = read(dut.thread_count, "thread_count")
    assert got == 8, f"With write_enable = 0, thread_count must keep 8, but it's {got}"
    await tick(dut, reset=1)
    got = read(dut.thread_count, "thread_count")
    assert got == 0, f"Reset should clear thread_count, but it's {got}"
