"""Compare ball_N.raw (written by ball.cu) with reference.py. Usage: python3 check.py N"""
import sys
import numpy as np
from reference import ball

n = int(sys.argv[1])
want = ball(n)
try:
    got = np.fromfile(f"ball_{n}.raw", dtype=np.uint8)
except FileNotFoundError:
    sys.exit(f"FAIL  n={n}: ball_{n}.raw is missing; did ball.cu run?")
if got.size != n * n:
    sys.exit(f"FAIL  n={n}: expected {n * n} bytes, got {got.size}")
got = got.reshape(n, n)
bad = np.argwhere(got != want)
if len(bad) == 0:
    print(f"PASS  n={n}: all {n * n:,} pixels match the reference")
    sys.exit(0)
r, c = bad[0]
unwritten = int((got == 7).sum())
print(f"FAIL  n={n}: {len(bad):,} of {n * n:,} pixels differ. First: row {r}, column {c}: expected {want[r, c]}, got {got[r, c]}.")
if unwritten:
    print(f"      {unwritten:,} pixels still hold 7, the value written before your kernel ran: no thread wrote them.")
inside = want > 0
print(f"      Wrong inside the ball: {int((got != want)[inside].sum()):,}; outside: {int((got != want)[~inside].sum()):,}.")
sys.exit(1)
