"""Shared by the dispatcher tests: two pretend cores that finish a block after a few clocks."""
import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, ReadOnly, RisingEdge
from helpers import need
from memory import _get, _set_bits


class Cores:
    def __init__(self, dut, clocks_per_block=(5, 8), with_counts=False):
        self.dut, self.length, self.with_counts = dut, clocks_per_block, with_counts
        need(dut, "clk", "reset", "start", "thread_count", "core_done", "core_start", "core_block_id",
             "done", *(("core_thread_count",) if with_counts else ()))
        self.has_reset = hasattr(dut, "core_reset")
        self.done = [0, 0]
        self.left = [None, None]
        self.started = []            # (core, block, threads, clock)
        self.resets = [0, 0]         # clocks each core has been in reset since its last block
        self.reset_between = []      # (core, clocks in reset) before each block after the first on that core
        self.ran = [0, 0]
        self.finish_clock = None
        self.clock = 0

    async def run(self, threads, max_clocks=400):
        d = self.dut
        cocotb.start_soon(Clock(d.clk, 10, unit="ns").start())
        d.reset.value, d.start.value, d.thread_count.value, d.core_done.value = 1, 0, 0, 0
        await RisingEdge(d.clk)
        await FallingEdge(d.clk)
        d.reset.value = 0
        d.thread_count.value = threads
        d.start.value = 1
        for _ in range(max_clocks):
            await RisingEdge(d.clk)
            self.clock += 1
            await ReadOnly()
            start = int(d.core_start.value)
            reset = int(d.core_reset.value) if self.has_reset else 0
            for c in range(2):
                if (reset >> c) & 1:
                    self.done[c], self.left[c] = 0, None
                    self.resets[c] += 1
                elif (start >> c) & 1 and self.left[c] is None and not self.done[c]:
                    block = _get(d.core_block_id, c, 8)
                    n = _get(d.core_thread_count, c, 3) if self.with_counts else None
                    self.started.append((c, block, n, self.clock))
                    if self.ran[c]:
                        self.reset_between.append((c, self.resets[c]))
                    self.ran[c] += 1
                    self.resets[c] = 0
                    self.left[c] = self.length[c]
                if self.left[c] is not None:
                    self.left[c] -= 1
                    if self.left[c] <= 0:
                        self.done[c], self.left[c] = 1, None
            if d.done.value.is_resolvable and int(d.done.value):
                self.finish_clock = self.clock
                return
            await FallingEdge(d.clk)
            d.core_done.value = _set_bits(self.done, 1)
        raise AssertionError(f"{threads} threads: the dispatcher's `done` never went to 1. Blocks started: "
                             + (", ".join(f"block {b} on core {c}" for c, b, _, _ in self.started) or "none"))

    def blocks(self):
        return sorted(b for _, b, _, _ in self.started)
