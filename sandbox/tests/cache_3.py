"""Cache part 3: measure. The ball on one core: your divergence core, without and with your cache."""
import cocotb
from bench_common import check_close, measure, report


@cocotb.test()
async def test_ball(dut):
    r = await measure(dut, "ball")
    report(dut, r, "divergence", "cache")
    b, a = r["before"], r["after"]
    assert a["wrong"] == 0, f"With your cache in front of the core, {a['wrong']} of the 256 pixels are wrong."
    assert a["cycles"] < b["cycles"], (f"The ball's 25 instructions run 64 times (64 blocks): every fetch after the "
                                       f"first block should be a hit. With the cache it took {a['cycles']:,} clock "
                                       f"cycles against {b['cycles']:,} without.")
    check_close(a["cycles"], "cache")
