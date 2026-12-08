"""Run a whole kernel on a core or GPU, with Python stand-ins for program and data memory."""
import sys
from pathlib import Path

import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, ReadOnly, RisingEdge

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "asm"))
from assembler import assemble  # noqa: E402
from memory import Memory  # noqa: E402

KERNELS = Path(__file__).resolve().parents[2] / "kernels"


def kernel(name):
    """A kernel from the repo's kernels/ folder, or the sandbox's own tests/kernels/."""
    own = Path(__file__).resolve().parent / "kernels" / f"{name}.asm"
    return assemble((own if own.exists() else KERNELS / f"{name}.asm").read_text())


async def run_gpu(dut, program, data, threads, seed=0, max_latency=3, max_cycles=20000):
    """Reset, write the thread count, start, wait for done. Returns (data memory, cycles)."""
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    prog = Memory(dut, "program_mem", 256, 16, 8, writable=False, max_latency=max_latency, seed=seed, init=program)
    mem = Memory(dut, "data_mem", 256, 8, 8, writable=True, max_latency=max_latency, seed=seed + 1, init=data)
    prog.drive_idle()
    mem.drive_idle()
    dut.reset.value, dut.start.value = 1, 0
    dut.dcr_write_enable.value, dut.dcr_write_data.value = 0, 0
    await RisingEdge(dut.clk)
    await RisingEdge(dut.clk)
    await FallingEdge(dut.clk)
    dut.reset.value = 0
    cocotb.start_soon(prog.run())
    cocotb.start_soon(mem.run())
    dut.dcr_write_enable.value, dut.dcr_write_data.value = 1, threads
    await FallingEdge(dut.clk)
    dut.dcr_write_enable.value = 0
    dut.start.value = 1
    for cycle in range(1, max_cycles + 1):
        await RisingEdge(dut.clk)
        await ReadOnly()
        if dut.done.value.is_resolvable and int(dut.done.value):
            dut._log.info(f"{threads} threads finished in {cycle} clock cycles")
            return mem, cycle
    raise AssertionError(f"`done` never went to 1 in {max_cycles} clock cycles. Something is stuck: "
                         f"a stage waiting for a ready that never comes, or a core that never finishes.")


async def run_core(dut, program, data, block_id=0, threads=4, seed=0, max_latency=3, max_cycles=5000):
    """Run one block on a core. Returns (data memory, cycles)."""
    from helpers import need
    need(dut, "clk", "reset", "start", "done", "block_id",
         "program_mem_read_valid", "program_mem_read_address", "program_mem_read_ready", "program_mem_read_data",
         "data_mem_read_valid", "data_mem_read_address", "data_mem_read_ready", "data_mem_read_data",
         "data_mem_write_valid", "data_mem_write_address", "data_mem_write_data", "data_mem_write_ready")
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    prog = Memory(dut, "program_mem", 256, 16, 8, writable=False, max_latency=max_latency, seed=seed, init=program)
    mem = Memory(dut, "data_mem", 256, 8, 8, writable=True, max_latency=max_latency, seed=seed + 1, init=data)
    prog.drive_idle()
    mem.drive_idle()
    dut.reset.value, dut.start.value, dut.block_id.value = 1, 0, block_id
    if hasattr(dut, "thread_count"):
        dut.thread_count.value = threads
    await RisingEdge(dut.clk)
    await RisingEdge(dut.clk)
    await FallingEdge(dut.clk)
    dut.reset.value = 0
    cocotb.start_soon(prog.run())
    cocotb.start_soon(mem.run())
    dut.start.value = 1
    for cycle in range(1, max_cycles + 1):
        await RisingEdge(dut.clk)
        await ReadOnly()
        if dut.done.value.is_resolvable and int(dut.done.value):
            dut._log.info(f"block {block_id} finished in {cycle} clock cycles")
            mem.program = prog          # so a test can count instruction fetches (mem.program.reads)
            return mem, cycle
    raise AssertionError(f"`done` never went to 1 in {max_cycles} clock cycles. The program never reached RET, "
                         f"or a stage is waiting for something that never comes.")


async def run_pair(dut, program, data, threads, seed=0, max_latency=3, max_cycles=20000):
    """On a bench: run the same launch on your step 12 GPU (base_*) and the new one (new_*) at once.
    Returns {"base": (data memory, cycles), "new": (data memory, cycles)}."""
    from helpers import need
    for pre in ("base", "new"):
        need(dut, f"{pre}_start", f"{pre}_done", f"{pre}_dcr_write_enable", f"{pre}_dcr_write_data")
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    mems = {}
    for pre in ("base", "new"):
        prog = Memory(dut, f"{pre}_program_mem", 256, 16, 8, writable=False, max_latency=max_latency, seed=seed, init=program)
        mem = Memory(dut, f"{pre}_data_mem", 256, 8, 8, writable=True, max_latency=max_latency, seed=seed + 1, init=data)
        prog.drive_idle()
        mem.drive_idle()
        mems[pre] = (prog, mem)
        getattr(dut, f"{pre}_start").value = 0
        getattr(dut, f"{pre}_dcr_write_enable").value = 0
        getattr(dut, f"{pre}_dcr_write_data").value = 0
    dut.reset.value = 1
    await RisingEdge(dut.clk)
    await RisingEdge(dut.clk)
    await FallingEdge(dut.clk)
    dut.reset.value = 0
    for pre in ("base", "new"):
        cocotb.start_soon(mems[pre][0].run())
        cocotb.start_soon(mems[pre][1].run())
        getattr(dut, f"{pre}_dcr_write_enable").value = 1
        getattr(dut, f"{pre}_dcr_write_data").value = threads
    await FallingEdge(dut.clk)
    for pre in ("base", "new"):
        getattr(dut, f"{pre}_dcr_write_enable").value = 0
        getattr(dut, f"{pre}_start").value = 1
    cycles = {}
    for cycle in range(1, max_cycles + 1):
        await RisingEdge(dut.clk)
        await ReadOnly()
        for pre in ("base", "new"):
            d = getattr(dut, f"{pre}_done").value
            if pre not in cycles and d.is_resolvable and int(d):
                cycles[pre] = cycle
        if len(cycles) == 2:
            return {pre: (mems[pre][1], cycles[pre]) for pre in ("base", "new")}
    which = " and ".join(n for n, p in (("your step 12 GPU", "base"), ("the new GPU", "new")) if p not in cycles)
    raise AssertionError(f"`done` never went to 1 on {which} in {max_cycles} clock cycles.")
