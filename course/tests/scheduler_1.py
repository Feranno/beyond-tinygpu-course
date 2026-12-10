"""Scheduler part 1: walk the stages, FETCH to UPDATE and round again."""
import cocotb
from common import power_on, zero_if_there
from helpers import read, tick

IN = ("start", "fetcher_state", "next_pc")
STAGES = {0: "IDLE", 1: "FETCH", 2: "DECODE", 3: "REQUEST", 4: "WAIT", 5: "EXECUTE", 6: "UPDATE", 7: "DONE"}


async def start(dut):
    zero_if_there(dut, "lsu_busy", "decoded_ret")
    await power_on(dut, IN, ("core_state", "current_pc"))


def stage(dut):
    return read(dut.core_state, "core_state")


def expect(dut, want, when):
    got = stage(dut)
    assert got == want, f"{when}: core_state should be {want} ({STAGES[want]}), but it's {got} ({STAGES.get(got, '?')})"


@cocotb.test()
async def test_one_instruction(dut):
    await start(dut)
    expect(dut, 0, "After reset")
    await tick(dut)
    expect(dut, 0, "Without start")
    await tick(dut, start=1)
    expect(dut, 1, "After start")
    for _ in range(3):
        await tick(dut, fetcher_state=1)
        expect(dut, 1, "The fetcher is still fetching (fetcher_state = 1)")
    await tick(dut, fetcher_state=2, next_pc=1)
    for want in (2, 3, 4, 5, 6):
        expect(dut, want, "One stage per tick after FETCH")
        await tick(dut, fetcher_state=0)
    expect(dut, 1, "After UPDATE, the next instruction: back to FETCH")
    got = read(dut.current_pc, "current_pc")
    assert got == 1, f"After UPDATE current_pc should be next_pc (1), but it's {got}"


@cocotb.test()
async def test_pc_changes_only_in_update(dut):
    await start(dut)
    await tick(dut, start=1, next_pc=9)
    await tick(dut, fetcher_state=2)
    for _ in range(5):                                  # DECODE .. UPDATE
        assert read(dut.current_pc, "current_pc") == 0, (
            f"In {STAGES[stage(dut)]}, current_pc is already {read(dut.current_pc, 'current_pc')}. It changes "
            f"once per instruction, on the edge that ends UPDATE: the PC only has next_pc after EXECUTE.")
        await tick(dut, fetcher_state=0)
    assert read(dut.current_pc, "current_pc") == 9, "After UPDATE, current_pc should be next_pc (9)"
