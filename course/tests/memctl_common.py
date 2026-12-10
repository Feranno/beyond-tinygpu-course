"""Shared by the memory controller tests: Python consumers on one side, memory on the other."""
import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, ReadOnly, RisingEdge
from helpers import need
from memory import Memory, _get, _set_bits

READ_PORTS = ("consumer_read_valid", "consumer_read_address", "consumer_read_ready", "consumer_read_data",
              "mem_read_valid", "mem_read_address", "mem_read_ready", "mem_read_data")
WRITE_PORTS = ("consumer_write_valid", "consumer_write_address", "consumer_write_data", "consumer_write_ready",
               "mem_write_valid", "mem_write_address", "mem_write_data", "mem_write_ready")


class Bench:
    """4 consumers (8-bit addresses and data) and memory behind the controller's channels."""

    def __init__(self, dut, data, latency=2, writes=False):
        self.dut, self.writes = dut, writes
        need(dut, "clk", "reset", *READ_PORTS, *(WRITE_PORTS if writes else ()))
        n = len(dut.consumer_read_valid)
        assert n == 4, (f"consumer_read_valid is {n} bits wide. With the default parameters "
                        f"(NUM_CONSUMERS = 4) it should be 4.")
        self.mem = Memory(dut, "mem", 256, 8, 8, writable=writes, max_latency=latency, seed=1, init=data)
        self.valid = [0] * 4
        self.addr = [0] * 4
        self.wvalid = [0] * 4
        self.waddr = [0] * 4
        self.wdata = [0] * 4
        self.clock = 0

    async def start(self):
        dut = self.dut
        self.drive()
        self.mem.drive_idle()
        if not self.writes:
            for n in ("consumer_write_valid", "consumer_write_address", "consumer_write_data", "mem_write_ready"):
                if hasattr(dut, n):
                    getattr(dut, n).value = 0
        cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
        dut.reset.value = 1
        await RisingEdge(dut.clk)
        await FallingEdge(dut.clk)
        dut.reset.value = 0
        cocotb.start_soon(self.mem.run())
        cocotb.start_soon(self.count())

    async def count(self):
        while True:
            await RisingEdge(self.dut.clk)
            self.clock += 1

    def drive(self):
        d = self.dut
        d.consumer_read_valid.value = _set_bits(self.valid, 1)
        d.consumer_read_address.value = _set_bits(self.addr, 8)
        if self.writes:
            d.consumer_write_valid.value = _set_bits(self.wvalid, 1)
            d.consumer_write_address.value = _set_bits(self.waddr, 8)
            d.consumer_write_data.value = _set_bits(self.wdata, 8)

    async def read(self, c, address, timeout=60):
        """Consumer c loads `address`. Returns (data, clock it was answered). Checks ready lasts one clock."""
        await FallingEdge(self.dut.clk)
        self.valid[c], self.addr[c] = 1, address
        self.drive()
        for _ in range(timeout):
            await RisingEdge(self.dut.clk)
            await ReadOnly()
            if _get(self.dut.consumer_read_ready, c, 1):
                data, when = _get(self.dut.consumer_read_data, c, 8), self.clock
                await FallingEdge(self.dut.clk)
                self.valid[c] = 0
                self.drive()
                await RisingEdge(self.dut.clk)
                await ReadOnly()
                assert not _get(self.dut.consumer_read_ready, c, 1), (
                    f"consumer_read_ready[{c}] stayed 1 for two clocks. It's a one-clock pulse: one answer per request.")
                return data, when
        raise AssertionError(f"Consumer {c} asked to read address {address} and waited {timeout} clocks; "
                             f"consumer_read_ready[{c}] never came.")

    async def write(self, c, address, value, timeout=60):
        await FallingEdge(self.dut.clk)
        self.wvalid[c], self.waddr[c], self.wdata[c] = 1, address, value
        self.drive()
        for _ in range(timeout):
            await RisingEdge(self.dut.clk)
            await ReadOnly()
            if _get(self.dut.consumer_write_ready, c, 1):
                await FallingEdge(self.dut.clk)
                self.wvalid[c] = 0
                self.drive()
                return self.clock
        raise AssertionError(f"Consumer {c} asked to write {value} to address {address}; "
                             f"consumer_write_ready[{c}] never came.")
