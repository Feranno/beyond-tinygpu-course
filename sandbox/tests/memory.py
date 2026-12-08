"""Python stand-ins for program and data memory, for the sandbox tests.

Each channel answers a valid request after a random number of clocks with a
one-clock ready, the same handshake every memory port in the GPU uses.
"""
import random

from cocotb.triggers import FallingEdge, ReadOnly, RisingEdge


def _get(sig, i, width):
    """Bits i*width .. of a packed signal. Undriven (x/z) bits read as 0, so a lane you haven't wired yet is idle."""
    bits = str(sig.value).lower().replace("x", "0").replace("z", "0")
    return (int(bits, 2) >> (i * width)) & ((1 << width) - 1)


def _set_bits(values, width):
    out = 0
    for i, v in enumerate(values):
        out |= (v & ((1 << width) - 1)) << (i * width)
    return out


class Memory:
    """Serves `channels` ports named <prefix>_read_valid/_read_address/... on `dut`."""

    def __init__(self, dut, prefix, size, data_bits, addr_bits, writable,
                 max_latency=3, seed=0, init=None):
        self.dut, self.prefix = dut, prefix
        self.data_bits, self.addr_bits, self.writable = data_bits, addr_bits, writable
        self.data = list(init or []) + [0] * (size - len(init or []))
        self.channels = len(getattr(dut, f"{prefix}_read_valid"))
        self.rng = random.Random(seed)
        self.max_latency = max_latency
        self.busy = [None] * self.channels      # [is_write, addr, data, clocks_left]
        self.ready_r = [0] * self.channels
        self.ready_w = [0] * self.channels
        self.rdata = [0] * self.channels
        self.reads = self.writes = 0

    def sig(self, name):
        return getattr(self.dut, f"{self.prefix}_{name}")

    def drive_idle(self):
        self.sig("read_ready").value = 0
        self.sig("read_data").value = 0
        if self.writable:
            self.sig("write_ready").value = 0

    async def run(self):
        while True:
            await RisingEdge(self.dut.clk)
            await ReadOnly()
            for ch in range(self.channels):
                if self.ready_r[ch] or self.ready_w[ch]:       # answer was just taken
                    self.ready_r[ch] = self.ready_w[ch] = 0
                    self.busy[ch] = None
                    continue
                rv = _get(self.sig("read_valid"), ch, 1)
                wv = self.writable and _get(self.sig("write_valid"), ch, 1)
                if self.busy[ch] is None and (rv or wv):
                    if rv:
                        addr = _get(self.sig("read_address"), ch, self.addr_bits)
                        self.busy[ch] = [False, addr, None, self.rng.randrange(self.max_latency + 1)]
                    else:
                        addr = _get(self.sig("write_address"), ch, self.addr_bits)
                        d = _get(self.sig("write_data"), ch, self.data_bits)
                        self.busy[ch] = [True, addr, d, self.rng.randrange(self.max_latency + 1)]
                b = self.busy[ch]
                if b is None:
                    continue
                if b[3] > 0:
                    b[3] -= 1
                    continue
                if b[0]:
                    self.data[b[1]] = b[2]
                    self.ready_w[ch] = 1
                    self.writes += 1
                else:
                    self.rdata[ch] = self.data[b[1]]
                    self.ready_r[ch] = 1
                    self.reads += 1
            await FallingEdge(self.dut.clk)
            self.sig("read_ready").value = _set_bits(self.ready_r, 1)
            self.sig("read_data").value = _set_bits(self.rdata, self.data_bits)
            if self.writable:
                self.sig("write_ready").value = _set_bits(self.ready_w, 1)
