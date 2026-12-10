"""Warps part 3: measure. The ball on one core: your pipelined core and cache against your warp core."""
import cocotb
from bench_common import check_close, measure, report


@cocotb.test()
async def test_ball(dut):
    r = await measure(dut, "ball")
    report(dut, r, "pipeline", "warps")
    b, a = r["before"], r["after"]
    assert a["wrong"] == 0, f"With your warp core, {a['wrong']} of the 256 pixels are wrong."
    assert a["cycles"] < b["cycles"], (f"Two warps should keep the ALUs busier: while one waits on memory or a fetch, "
                                       f"the other runs. Your warp core took {a['cycles']:,} clock cycles against "
                                       f"{b['cycles']:,}.")
    check_close(a["cycles"], "warps")
