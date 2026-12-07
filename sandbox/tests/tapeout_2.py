"""Tapeout part 2: instructions and loads arrive through the pins, one byte at a time."""
import cocotb
from helpers import need
from tt_host import PROG, WRITE, Host, matadd


@cocotb.test()
async def test_first_fetches(dut):
    need(dut, "uo_out", "uio_out", "ui_in", "uio_in")
    prog = matadd()
    h = Host(dut, prog)
    await h.reset()
    await h.launch(4)
    for want in (0, 1):
        what = await h.wait_req()
        assert what == "req", "The GPU finished without fetching anything."
        assert h.out(PROG), f"The GPU's first requests are instruction fetches, but is_prog (uio_out[1]) is 0."
        got = h.addr()
        assert got == want, f"Fetch number {want + 1} should be for address {want}, but uo_out shows {got}."
        kind, _ = await h.serve_one()
        assert kind == "prog"


@cocotb.test()
async def test_first_load(dut):
    """matadd's first load is A[i] for one of the threads: an address from 0 to 3."""
    need(dut, "uo_out", "uio_out", "ui_in", "uio_in")
    h = Host(dut, matadd(), list(range(10, 18)) + list(range(20, 28)))
    await h.reset()
    await h.launch(4)
    for _ in range(40):
        assert await h.wait_req() == "req", "The GPU finished before loading anything."
        if not h.out(PROG):
            assert not h.out(WRITE), "The first data request in matadd is a load, but is_write (uio_out[2]) is 1."
            a = h.addr()
            assert a in range(4), f"The first load should read A[0..3] (address 0 to 3), but uo_out shows {a}."
            kind, _ = await h.serve_one()
            assert kind == "read"
            return
        await h.serve_one()
    raise AssertionError("40 requests went by and none was a load.")
