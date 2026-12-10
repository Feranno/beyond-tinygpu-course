#!/usr/bin/env bash
# Lab 0 check: compile, run, profile, open the report. One PASS or FAIL line each.
cd "$(dirname "$0")"
ok=0
line() { if [ "$1" = 0 ]; then echo "PASS  $2"; else echo "FAIL  $2"; echo "      $3"; ok=1; fi; }

nvcc -O2 -o hello hello.cu 2> nvcc.log; r=$?
line $r "1. nvcc compiles hello.cu" "No CUDA toolkit, or a compile error: see nvcc.log. On a VM, pick an image with CUDA installed."
[ $r = 0 ] || exit 1

./hello > run.log 2>&1; r=$?; cat run.log | sed 's/^/      /'
grep -q "KERNEL OK" run.log; line $? "2. the GPU runs a kernel" "See run.log. 'no CUDA-capable device' means this machine has no GPU attached."

ncu --metrics sm__cycles_elapsed.avg -o hello -f ./hello > ncu.log 2>&1
if grep -q ERR_NVGPUCTRPERM ncu.log; then
  line 1 "3. Nsight Compute reads the counters" "ERR_NVGPUCTRPERM: no permission. Run: sudo env \"PATH=\$PATH\" ./check.sh. If that fails too, this machine can't profile (see the track README)."
elif [ -f hello.ncu-rep ]; then
  line 0 "3. Nsight Compute reads the counters"
else
  line 1 "3. Nsight Compute reads the counters" "See ncu.log. 'ncu: command not found' means Nsight Compute isn't installed or isn't on PATH."
fi

if [ -f hello.ncu-rep ] && ncu --import hello.ncu-rep --page raw > report.log 2>&1 && grep -q sm__cycles_elapsed report.log; then
  line 0 "4. the report opens"; grep sm__cycles_elapsed report.log | head -1 | sed 's/^ */      /'
else
  line 1 "4. the report opens" "Needs line 3 first."
fi
exit $ok
