"""Memory controller part 3: writes, and two channels working at once."""
import cocotb
from cocotb.triggers import Combine, ReadOnly, RisingEdge
from memctl_common import Bench
from memory import _get

DATA = [(7 * i + 3) % 256 for i in range(256)]


@cocotb.test()
async def test_write_then_read(dut):
    b = Bench(dut, DATA, writes=True)
    await b.start()
    await b.write(2, 30, 99)
    assert b.mem.data[30] == 99, f"Consumer 2 wrote 99 to address 30, but memory holds {b.mem.data[30]}"
    got, _ = await b.read(0, 30)
    assert got == 99, f"Address 30 should read back 99, got {got}"


@cocotb.test()
async def test_two_channels_at_once(dut):
    assert len(dut.mem_read_valid) == 2, (f"mem_read_valid is {len(dut.mem_read_valid)} bits wide. With the default "
                                          f"parameters (NUM_CHANNELS = 2) it should be 2.")
    b = Bench(dut, DATA, latency=3, writes=True)
    await b.start()
    both = []

    async def watch():
        while True:
            await RisingEdge(dut.clk)
            await ReadOnly()
            both.append(_get(dut.mem_read_valid, 0, 1) and _get(dut.mem_read_valid, 1, 1))

    cocotb.start_soon(watch())
    results = {}

    async def one(c, a):
        results[c] = await b.read(c, a)

    await Combine(*(cocotb.start_soon(one(c, a)) for c, a in [(0, 1), (1, 2), (2, 3), (3, 4)]))
    for c, a in [(0, 1), (1, 2), (2, 3), (3, 4)]:
        assert results[c][0] == DATA[a], f"Consumer {c} read address {a}: expected {DATA[a]}, got {results[c][0]}"
    assert any(both), ("Four consumers waited, but the two channels never worked at the same time "
                       "(mem_read_valid[0] and [1] were never both 1). A free channel should take the next waiting consumer.")


@cocotb.test()
async def test_reads_and_writes_mixed(dut):
    b = Bench(dut, DATA, latency=2, writes=True)
    await b.start()
    results = {}

    async def rd(c, a):
        results[c] = await b.read(c, a)

    async def wr(c, a, v):
        results[c] = await b.write(c, a, v)

    await Combine(cocotb.start_soon(wr(0, 50, 11)), cocotb.start_soon(rd(1, 60)),
                  cocotb.start_soon(wr(2, 51, 22)), cocotb.start_soon(rd(3, 61)))
    assert (b.mem.data[50], b.mem.data[51]) == (11, 22), \
        f"Consumers 0 and 2 wrote 11 and 22 to addresses 50 and 51; memory holds {b.mem.data[50]} and {b.mem.data[51]}"
    assert results[1][0] == DATA[60] and results[3][0] == DATA[61], "The reads beside the writes got the wrong data"
