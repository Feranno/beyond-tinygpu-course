"""Pipeline part 3: measure. The ball on one core with your cache: your divergence core against your pipelined core."""
import cocotb
from bench_common import check_close, measure, report


@cocotb.test()
async def test_ball(dut):
    r = await measure(dut, "ball")
    report(dut, r, "cache", "pipeline")
    b, a = r["before"], r["after"]
    assert a["wrong"] == 0, f"With your pipelined core, {a['wrong']} of the 256 pixels are wrong."
    assert a["cycles"] < b["cycles"], (f"Fetching ahead should hide most fetches behind WAIT and EXECUTE. Your "
                                       f"pipelined core took {a['cycles']:,} clock cycles against {b['cycles']:,}.")
    check_close(a["cycles"], "pipeline")
