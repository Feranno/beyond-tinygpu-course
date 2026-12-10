#!/usr/bin/env bash
# Lab 1: check predictions are written, build, run at 16 and 4096, check both, compare with the predictions.
cd "$(dirname "$0")"
p16=$(sed -n 's/^kernel_us_16: *\([0-9.][0-9.]*\).*/\1/p' predictions.md)
p4k=$(sed -n 's/^kernel_us_4096: *\([0-9.][0-9.]*\).*/\1/p' predictions.md)
if [ -z "$p16" ] || [ -z "$p4k" ]; then
  echo "Write both predictions in predictions.md first (kernel_us_16 and kernel_us_4096, in microseconds)."; exit 1
fi
nvcc -O2 -o ball ball.cu || exit 1
fail=0
for n in 16 4096; do
  out=$(./ball $n) || { echo "$out"; exit 1; }
  echo "$out"
  python3 check.py $n || fail=1
  got=$(echo "$out" | sed 's/.*kernel_us=\([0-9.]*\).*/\1/')
  want=$([ $n = 16 ] && echo $p16 || echo $p4k)
  python3 -c "g,w=$got,$want; print(f'      predicted {w} us, measured {g} us: {g/w:.2f}x your prediction')"
done
[ $fail = 0 ] && echo "Both images match. Now answer the two questions at the bottom of predictions.md."
exit $fail
