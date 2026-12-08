"""Tapeout part 1: Tiny Tapeout's pins, reset, and the GPU inside."""
import cocotb
from cocotb.triggers import ClockCycles, FallingEdge
from helpers import need
from tt_host import DCR, DONE, START, Host, bit

PINS = ("ui_in", "uo_out", "uio_in", "uio_out", "uio_oe", "ena", "clk", "rst_n")


@cocotb.test()
async def test_pins_and_directions(dut):
    need(dut, *PINS)
    h = Host(dut)
    await h.reset()
    oe = dut.uio_oe.value
    assert oe.is_resolvable and int(oe) == 0b1000_1111, (
        f"uio_oe should be 8'b1000_1111 (bits 0-3 and 7 are outputs, 4-6 inputs), but it is {oe}.")
    for name in ("uo_out", "uio_out"):
        assert getattr(dut, name).value.is_resolvable, f"`{name}` has x or z bits after reset: give every bit a value."
    assert bit(dut.uio_out, DONE, "uio_out") == 0, "done (uio_out[3]) should be 0 before anything has run."


@cocotb.test()
async def test_reset_is_active_low(dut):
    need(dut, *PINS)
    assert hasattr(dut, "gpu_inst"), "Name your GPU instance `gpu_inst` (the tests look inside it)."
    h = Host(dut)
    await h.reset()
    assert int(dut.gpu_inst.reset.value) == 0, "rst_n is 1 (running), so the GPU's reset should be 0. Invert it: reset = !rst_n."
    dut.rst_n.value = 0
    await FallingEdge(dut.clk)
    await FallingEdge(dut.clk)                      # one clock: the reset may pass through a flip-flop
    assert int(dut.gpu_inst.reset.value) == 1, "rst_n has been 0 for a clock, so the GPU's reset should be 1."


@cocotb.test()
async def test_thread_count_and_start(dut):
    need(dut, *PINS)
    h = Host(dut)
    await h.reset()
    dut.ui_in.value = 8
    await h.pulse(DCR)
    tc = dut.gpu_inst.dcr_inst.thread_count.value
    assert tc.is_resolvable and int(tc) == 8, (
        f"Put 8 on ui_in and pulsed dcr_we (uio_in[6]), but the GPU's thread count is {tc}. "
        "Wire dcr_write_data to ui_in, and dcr_write_enable to a one-clock pulse on dcr_we's rising edge.")
    await h.pulse(DCR)
    assert int(dut.gpu_inst.dcr_inst.thread_count.value) == 8
    h.set(START, 1)
    await ClockCycles(dut.clk, 4)
    assert int(dut.gpu_inst.start.value) == 1, "Set start (uio_in[4]) to 1, but 4 clocks later the GPU's start is still 0."
