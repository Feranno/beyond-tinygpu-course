"""Unit tests for rtl/mem_controller.sv.

Built with 4 consumers and 2 channels (see the top-level Makefile). One
Python loop plays both sides each clock: the consumers (like LSUs: raise
valid, hold until ready) and the memory channels (answer after a random
latency with a one-clock ready).
"""
import random

import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, ReadOnly, RisingEdge

ADDR_BITS = DATA_BITS = 8


def get(vec, i, width):
    return (int(vec.value) >> (i * width)) & ((1 << width) - 1)


def pack(values, width):
    out = 0
    for i, v in enumerate(values):
        out |= (v & ((1 << width) - 1)) << (i * width)
    return out


class Harness:
    def __init__(self, dut, seed, write_ratio=0.4, max_latency=5):
        self.dut = dut
        self.n_cons = len(dut.consumer_read_valid)
        self.n_ch = len(dut.mem_read_valid)
        self.rng = random.Random(seed)
        self.write_ratio, self.max_latency = write_ratio, max_latency
        self.mem = [self.rng.randrange(256) for _ in range(256)]
        self.req = [None] * self.n_cons          # (kind, addr, data) per consumer
        self.ch = [None] * self.n_ch             # [kind, addr, data, countdown] per channel
        self.ch_ready = [0] * self.n_ch
        self.ch_rdata = [0] * self.n_ch
        self.completed = 0
        self.max_in_flight = 0

    def new_request(self, c):
        # Each consumer uses its own slice of memory, so a read never races
        # another consumer's write and the expected value is unambiguous.
        span = 256 // self.n_cons
        addr = c * span + self.rng.randrange(span)
        if self.rng.random() < self.write_ratio:
            self.req[c] = ("w", addr, self.rng.randrange(256))
        else:
            self.req[c] = ("r", addr, None)

    def drive(self):
        d, n = self.dut, self.n_cons
        rv = [1 if r and r[0] == "r" else 0 for r in self.req]
        wv = [1 if r and r[0] == "w" else 0 for r in self.req]
        d.consumer_read_valid.value = pack(rv, 1)
        d.consumer_write_valid.value = pack(wv, 1)
        addrs = [r[1] if r else 0 for r in self.req]
        d.consumer_read_address.value = pack(addrs, ADDR_BITS)
        d.consumer_write_address.value = pack(addrs, ADDR_BITS)
        d.consumer_write_data.value = pack([r[2] if r and r[0] == "w" else 0 for r in self.req], DATA_BITS)
        d.mem_read_ready.value = pack([1 if (self.ch_ready[i] and self.ch_kind[i] == "r") else 0 for i in range(self.n_ch)], 1)
        d.mem_write_ready.value = pack([1 if (self.ch_ready[i] and self.ch_kind[i] == "w") else 0 for i in range(self.n_ch)], 1)
        d.mem_read_data.value = pack(self.ch_rdata, DATA_BITS)

    def sample(self):
        """Look at the DUT's outputs after a clock edge and update both models."""
        d = self.dut
        # Consumers: a ready answers our request.
        for c in range(self.n_cons):
            r = self.req[c]
            if r and r[0] == "r" and get(d.consumer_read_ready, c, 1):
                exp = self.mem[r[1]]
                got = get(d.consumer_read_data, c, DATA_BITS)
                assert got == exp, f"consumer {c} read addr {r[1]}: got {got}, want {exp}"
                self.req[c] = None
                self.completed += 1
            elif r and r[0] == "w" and get(d.consumer_write_ready, c, 1):
                self.req[c] = None
                self.completed += 1
            else:
                assert not get(d.consumer_read_ready, c, 1), f"consumer {c}: read ready with no read waiting"
                assert not get(d.consumer_write_ready, c, 1), f"consumer {c}: write ready with no write waiting"
        # Channels: watch memory-side valids.
        in_flight = 0
        for i in range(self.n_ch):
            rv, wv = get(d.mem_read_valid, i, 1), get(d.mem_write_valid, i, 1)
            assert not (rv and wv), f"channel {i}: read and write at once"
            if self.ch_ready[i]:
                self.ch_ready[i] = 0
                self.ch[i] = None
                continue
            if not (rv or wv):
                assert self.ch[i] is None, f"channel {i} dropped valid before ready"
                continue
            in_flight += 1
            kind = "r" if rv else "w"
            addr = get(d.mem_read_address if rv else d.mem_write_address, i, ADDR_BITS)
            if self.ch[i] is None:
                data = get(d.mem_write_data, i, DATA_BITS) if wv else None
                self.ch[i] = [kind, addr, data, self.rng.randrange(self.max_latency + 1)]
            else:
                assert self.ch[i][:2] == [kind, addr], f"channel {i} request changed while waiting"
            if self.ch[i][3] == 0:
                self.ch_kind[i] = kind
                if kind == "r":
                    self.ch_rdata[i] = self.mem[addr]
                else:
                    self.mem[addr] = self.ch[i][2]
                self.ch_ready[i] = 1
            else:
                self.ch[i][3] -= 1
        self.max_in_flight = max(self.max_in_flight, in_flight)

    async def run(self, cycles, issue_prob=0.5):
        d = self.dut
        self.ch_kind = ["r"] * self.n_ch
        for _ in range(cycles):
            await FallingEdge(d.clk)
            for c in range(self.n_cons):
                if self.req[c] is None and self.rng.random() < issue_prob:
                    self.new_request(c)
            self.drive()
            await RisingEdge(d.clk)
            await ReadOnly()
            self.sample()


async def setup(dut):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    for s in ("consumer_read_valid", "consumer_read_address", "consumer_write_valid",
              "consumer_write_address", "consumer_write_data", "mem_read_ready",
              "mem_read_data", "mem_write_ready"):
        getattr(dut, s).value = 0
    dut.reset.value = 1
    await RisingEdge(dut.clk)
    await FallingEdge(dut.clk)
    dut.reset.value = 0


@cocotb.test()
async def test_reads_only(dut):
    await setup(dut)
    h = Harness(dut, seed=1, write_ratio=0.0)
    await h.run(400)
    assert h.completed > 50, f"only {h.completed} requests finished"


@cocotb.test()
async def test_reads_and_writes(dut):
    await setup(dut)
    h = Harness(dut, seed=2, write_ratio=0.5)
    await h.run(600)
    assert h.completed > 80, f"only {h.completed} requests finished"


@cocotb.test()
async def test_never_more_than_channels(dut):
    """With everyone asking at once, at most NUM_CHANNELS requests reach memory."""
    await setup(dut)
    h = Harness(dut, seed=3, max_latency=8)
    await h.run(300, issue_prob=1.0)
    assert h.max_in_flight == h.n_ch, f"in flight: {h.max_in_flight}, channels: {h.n_ch}"


@cocotb.test()
async def test_zero_latency_memory(dut):
    await setup(dut)
    h = Harness(dut, seed=4, max_latency=0)
    await h.run(300, issue_prob=1.0)
    assert h.completed > 100, f"only {h.completed} requests finished"
