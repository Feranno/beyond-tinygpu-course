# M3: M2 with the five pedagogy fixes (Dec 9 2026)

Served at /m3/ by playground/server.py. M2 stays at /m2/ for comparison.
The fixes live in course/tests/helpers.py, playground/server.py and ../m3.js.

1. Port widths: helpers.check_widths compares each port's width with course/solutions/<module>.sv.
2. Task first: m3.js taskFirst() puts "Your task" on top, folds the rest; spec tables a task points to stay open.
3. Failure timeline: helpers records every port after each clock edge; the server attaches it to failed tests.
4. Cost: /api/m3/cells runs Yosys (synth -flatten, generic gates) on the saved file after a part passes.
   ALU part 2 also gets measured per-operation counts: + 34, - 34, * 140, / 202; worked ALU 478.
5. <= vs =: registers part 1 gets a swap example (Icarus: with <= it swaps, with = both end at 2);
   results flag any = inside always_ff.
