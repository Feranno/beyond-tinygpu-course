"""The ball at any size N, in Python: what your CUDA kernel must produce, byte for byte.

At N = 16 this is exactly the chip course's ball kernel (course/tests/kernels/ball.asm):
    d = (col - 7)(col - 8) + (row - 7)(row - 8);  black if d >= 43, else 250 - 5d.
For larger N the ball is scaled to fill the same share of the image:
    h = N/2,  d = (col - (h-1))(col - h) + (row - (h-1))(row - h)
    black if d * 256 >= 43 * N * N, else 250 - (5 * d * 256) // (N * N)     (integer division)
At N = 16, N * N = 256, so the scaling cancels and this is the chip's rule.
Usage: python3 reference.py --selftest   (checks N = 16 against the chip's instruction-set model)"""
import sys
import numpy as np

def ball(n):
    h = n // 2
    i = np.arange(n, dtype=np.int64)
    a = (i - (h - 1)) * (i - h)
    d = a[:, None] + a[None, :]                       # rows down, columns across
    inside = d * 256 < 43 * n * n
    return np.where(inside, 250 - (5 * d * 256) // (n * n), 0).astype(np.uint8)

if __name__ == "__main__" and "--selftest" in sys.argv:
    from pathlib import Path
    root = Path(__file__).resolve().parents[2]
    sys.path[:0] = [str(root / "course/tests"), str(root / "asm")]
    import isa
    from assembler import assemble
    prog = assemble((root / "course/tests/kernels/ball.asm").read_text())
    chip = isa.run(prog, [], 256, 4)[:256]
    ours = ball(16).flatten().tolist()
    assert ours == chip, f"reference and chip differ at pixels {[k for k in range(256) if ours[k] != chip[k]][:8]}"
    print("PASS  reference.py at N = 16 matches the chip's ball, all 256 pixels")
