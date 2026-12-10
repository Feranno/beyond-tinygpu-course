"""Memory controller part 2: four consumers share the channel; lower numbers go first."""
import cocotb
from cocotb.triggers import Combine
from memctl_common import Bench

DATA = [(7 * i + 3) % 256 for i in range(256)]


@cocotb.test()
async def test_everyone_gets_their_own_answer(dut):
    b = Bench(dut, DATA, latency=2)
    await b.start()
    results = {}

    async def one(c, a):
        results[c] = await b.read(c, a)

    await Combine(*(cocotb.start_soon(one(c, a)) for c, a in [(0, 10), (1, 20), (2, 30), (3, 40)]))
    for c, a in [(0, 10), (1, 20), (2, 30), (3, 40)]:
        got = results[c][0]
        assert got == DATA[a], (f"Four consumers read at once. Consumer {c} asked for address {a} "
                                f"(memory holds {DATA[a]}) but got {got}. Each answer goes to the consumer that asked.")


@cocotb.test()
async def test_lower_number_first(dut):
    b = Bench(dut, DATA, latency=2)
    await b.start()
    results = {}

    async def one(c, a):
        results[c] = await b.read(c, a)

    await Combine(*(cocotb.start_soon(one(c, a)) for c, a in [(3, 7), (1, 8)]))
    assert results[1][1] <= results[3][1], (
        f"Consumers 1 and 3 asked at the same moment. Consumer 1 should be answered first (or at the same time, "
        f"with a second channel), but it was answered at clock {results[1][1]} and consumer 3 at {results[3][1]}.")
