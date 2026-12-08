"""Core part 1: one thread, every part wired. Small programs end to end."""
import cocotb
from gpu_common import assemble
from gpu_common import run_core


def asm(text):
    return assemble(text)


@cocotb.test()
async def test_add_and_store(dut):
    program = asm("""
        CONST R1, 7
        CONST R2, 5
        ADD   R3, R1, R2
        CONST R4, 20
        STR   R4, R3
        RET
    """)
    mem, _ = await run_core(dut, program, [], threads=1)
    assert mem.data[20] == 12, (f"7 + 5 stored at address 20 should be 12, but memory holds {mem.data[20]}. "
                                f"Check the path from the ALU's result through write_data into the registers.")


@cocotb.test()
async def test_load(dut):
    program = asm("""
        CONST R1, 3
        LDR   R2, R1
        ADD   R2, R2, R2
        CONST R3, 21
        STR   R3, R2
        RET
    """)
    mem, _ = await run_core(dut, program, [0, 0, 0, 40], threads=1)
    assert mem.data[21] == 80, (f"Loaded 40 from address 3, doubled it, stored at 21: should be 80, but memory "
                                f"holds {mem.data[21]}. reg_src = 1 must pick the LSU's lsu_out.")


@cocotb.test()
async def test_loop(dut):
    """times3_loop, thread 0 only: C[0] = 3 * A[0], with CMP and BRn."""
    from gpu_common import kernel
    mem, _ = await run_core(dut, kernel("times3_loop"), [14], threads=1)
    assert mem.data[16] == 42, (f"times3_loop on A[0] = 14 should store 42 at address 16, but memory holds "
                                f"{mem.data[16]}. A loop needs the PC's flags (from the ALU's nzp) and branch.")
