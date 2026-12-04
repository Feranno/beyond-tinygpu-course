"""Unit tests for rtl/dcr.sv: the host writes a thread count, it stays put."""
import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, ReadOnly, RisingEdge


@cocotb.test()
async def test_write_and_hold(dut):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    dut.reset.value, dut.write_enable.value, dut.write_data.value = 1, 0, 0
    await RisingEdge(dut.clk)
    await FallingEdge(dut.clk)
    dut.reset.value = 0
    assert int(dut.thread_count.value) == 0, "reset should clear thread_count"

    dut.write_enable.value, dut.write_data.value = 1, 10
    await RisingEdge(dut.clk)
    await FallingEdge(dut.clk)
    dut.write_enable.value, dut.write_data.value = 0, 99
    for _ in range(3):
        await RisingEdge(dut.clk)
        await ReadOnly()
        assert int(dut.thread_count.value) == 10, "should hold without write_enable"
