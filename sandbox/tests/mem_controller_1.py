"""Memory controller part 1: pass one consumer's reads through channel 0 and back."""
import cocotb
from memctl_common import Bench

DATA = [(7 * i + 3) % 256 for i in range(256)]


@cocotb.test()
async def test_one_read(dut):
    b = Bench(dut, DATA)
    await b.start()
    got, _ = await b.read(0, 5)
    assert got == DATA[5], f"Consumer 0 read address 5 (memory holds {DATA[5]}), but got {got}"


@cocotb.test()
async def test_reads_in_a_row(dut):
    b = Bench(dut, DATA, latency=3)
    await b.start()
    for a in (0, 9, 200, 9):
        got, _ = await b.read(0, a)
        assert got == DATA[a], f"Consumer 0 read address {a} (memory holds {DATA[a]}), but got {got}"
