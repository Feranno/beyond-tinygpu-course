"""Unit tests for rtl/registers.sv (exercise 1).

Built with THREAD_ID=2 (see the top-level Makefile) so %threadIdx is not
just 0. Each helper drives one strobe for one clock, like the core will.
"""
import cocotb
from cocotb.clock import Clock
from cocotb.triggers import RisingEdge, ReadOnly

ALU, LSU, CONST = 0, 1, 2
BLOCK_IDX, BLOCK_DIM, THREAD_IDX = 13, 14, 15
THREAD_ID, THREADS_PER_BLOCK = 2, 4


async def setup(dut):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    for sig in ("enable", "request", "update", "rd_addr", "rs_addr", "rt_addr",
                "reg_write_enable", "reg_src", "immediate", "alu_out",
                "lsu_out", "block_id"):
        getattr(dut, sig).value = 0
    dut.reset.value = 1
    await RisingEdge(dut.clk)
    await RisingEdge(dut.clk)
    dut.reset.value = 0
    dut.enable.value = 1
    return len(dut.rs_data)


async def tick(dut):
    await RisingEdge(dut.clk)
    await ReadOnly()
    await RisingEdge(dut.clk)  # leave ReadOnly so we can drive again
    dut.request.value = 0
    dut.update.value = 0


async def read(dut, rs, rt):
    """REQUEST stage: return (rs_data, rt_data) after one clock."""
    dut.rs_addr.value = rs
    dut.rt_addr.value = rt
    dut.request.value = 1
    await RisingEdge(dut.clk)
    await ReadOnly()
    out = int(dut.rs_data.value), int(dut.rt_data.value)
    await RisingEdge(dut.clk)
    dut.request.value = 0
    return out


async def write(dut, rd, value, src=ALU, we=1):
    """UPDATE stage: write `value` into rd via the chosen source."""
    dut.rd_addr.value = rd
    dut.reg_src.value = src
    dut.reg_write_enable.value = we
    dut.alu_out.value = value if src == ALU else 0
    dut.lsu_out.value = value if src == LSU else 0
    dut.immediate.value = value if src == CONST else 0
    dut.update.value = 1
    await tick(dut)
    dut.reg_write_enable.value = 0


@cocotb.test()
async def test_reset_values(dut):
    """General registers start at 0; R14/R15 hold blockDim/threadIdx."""
    await setup(dut)
    for r in range(13):
        assert await read(dut, r, r) == (0, 0), f"R{r} should reset to 0"
    assert (await read(dut, BLOCK_DIM, THREAD_IDX)) == (THREADS_PER_BLOCK, THREAD_ID)


@cocotb.test()
async def test_write_from_each_source(dut):
    """UPDATE writes the value picked by reg_src."""
    await setup(dut)
    await write(dut, 1, 11, ALU)
    await write(dut, 2, 22, LSU)
    await write(dut, 3, 33, CONST)
    assert await read(dut, 1, 2) == (11, 22)
    assert await read(dut, 3, 1) == (33, 11)


@cocotb.test()
async def test_all_general_registers(dut):
    bits = await setup(dut)
    for r in range(13):
        await write(dut, r, (r * 37 + 5) % (1 << bits))
    for r in range(13):
        exp = (r * 37 + 5) % (1 << bits)
        assert await read(dut, r, 12 - r) == (exp, ((12 - r) * 37 + 5) % (1 << bits))


@cocotb.test()
async def test_special_registers_read_only(dut):
    """Writes to R13..R15 must be ignored."""
    await setup(dut)
    dut.block_id.value = 5
    for r in (BLOCK_IDX, BLOCK_DIM, THREAD_IDX):
        await write(dut, r, 99)
    assert await read(dut, BLOCK_IDX, BLOCK_DIM) == (5, THREADS_PER_BLOCK)
    assert (await read(dut, THREAD_IDX, 0))[0] == THREAD_ID


@cocotb.test()
async def test_block_idx_follows_dispatcher(dut):
    """%blockIdx reflects block_id, which changes per block."""
    await setup(dut)
    dut.block_id.value = 1
    await tick(dut)
    assert (await read(dut, BLOCK_IDX, 0))[0] == 1
    dut.block_id.value = 7
    await tick(dut)
    assert (await read(dut, BLOCK_IDX, 0))[0] == 7


@cocotb.test()
async def test_no_write_without_permission(dut):
    """No write unless update, reg_write_enable and enable are all high."""
    await setup(dut)
    await write(dut, 4, 50)
    await write(dut, 4, 60, we=0)                   # write enable low
    dut.rd_addr.value, dut.alu_out.value = 4, 70    # update strobe low
    dut.reg_write_enable.value = 1
    await tick(dut)
    dut.reg_write_enable.value = 0
    dut.enable.value = 0                            # thread inactive
    await write(dut, 4, 80)
    dut.enable.value = 1
    assert (await read(dut, 4, 4)) == (50, 50)


@cocotb.test()
async def test_outputs_hold_between_requests(dut):
    """rs_data/rt_data only change in REQUEST, so ALU/LSU see stable inputs."""
    await setup(dut)
    await write(dut, 1, 10)
    await write(dut, 2, 20)
    assert await read(dut, 1, 2) == (10, 20)
    dut.rs_addr.value, dut.rt_addr.value = 2, 1     # no request strobe
    await write(dut, 1, 99)                         # register changes...
    await ReadOnly()
    assert (int(dut.rs_data.value), int(dut.rt_data.value)) == (10, 20)  # ...outputs don't
