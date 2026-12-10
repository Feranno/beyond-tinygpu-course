"""Divergence part 3: measure. The ball on one core: your step 11 core against your divergence core."""
import cocotb
from bench_common import check_close, measure, report


@cocotb.test()
async def test_ball(dut):
    r = await measure(dut, "ball")
    report(dut, r, "tiny-gpu", "divergence")
    a = r["after"]
    assert a["wrong"] == 0, (f"With your divergence core, {a['wrong']} of the 256 pixels are wrong. Pixels near the "
                             f"ball's edge are where threads of one block take different sides of BRzp.")
    check_close(a["cycles"], "divergence")
