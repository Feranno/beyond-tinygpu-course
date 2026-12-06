"""Small helpers shared by the sandbox tests."""
import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, RisingEdge, Timer


def need(dut, *names):
    """Fail with a clear message if a port the part asks for is missing."""
    missing = [n for n in names if not hasattr(dut, n)]
    assert not missing, ("Your module has no port called " + ", ".join(f"`{n}`" for n in missing)
                         + ". Check the port names in the guide, letter for letter.")


def read(signal, name):
    v = signal.value
    assert v.is_resolvable, (f"`{name}` is x (unknown) or z (floating): nothing in your circuit "
                             f"drives it yet. Every output needs something connected to it.")
    return int(v)


async def settle(dut, **inputs):
    """Set inputs and give the gates a moment. No clock."""
    for k, v in inputs.items():
        getattr(dut, k).value = v
    await Timer(1, unit="ns")


async def start_clock(dut):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    await FallingEdge(dut.clk)


async def tick(dut, **inputs):
    """Set inputs while the clock is low, then let one rising edge happen."""
    for k, v in inputs.items():
        getattr(dut, k).value = v
    await RisingEdge(dut.clk)
    await FallingEdge(dut.clk)
