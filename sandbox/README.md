# Sandbox: build a GPU yourself, one tested step at a time

You write a small GPU in SystemVerilog (a language for describing circuits), one
module at a time. A page in your browser runs real tests on your code and tells you
what's wrong. It's for programmers who want to learn how a GPU works by building
one; you don't need hardware experience.

After a short setup (below), `make playground` opens it. Every step has lessons, a diagram of
the finished part and a worked answer.

![A 1-bit result fails two tests, the result is widened to 8 bits, and both tests pass](media/fail-fix-pass.gif)

*Step 1: the ALU, the part that does the arithmetic. The test explains the failure:
"2 + 3 should be 5, but result is 1." Widen `result` to 8 bits and both tests pass.*

## Quick start

On Linux or macOS:

```sh
git clone https://github.com/Feranno/beyond-tinygpu && cd beyond-tinygpu
sudo apt install iverilog   # the simulator (macOS: brew install icarus-verilog)
pip install cocotb          # the Python test runner (a .venv in the repo is used if present)
make playground             # opens http://127.0.0.1:8765 in your browser
```

The page opens on step 1, the ALU. Your code goes in `sandbox/alu.sv`; the page
saves it there.

## Every step starts with the finished part

![Four ALUs, one per thread, each adding its own pair of numbers on the same clock](media/end-state-alu.png)

*Before you write anything, you see the part at work. A GPU runs the same program as
many threads, each on its own numbers. Here four threads' ALUs add four pairs at once:
part of `matadd`, the small test program that adds two lists of 8 numbers.*

## The tests decide when you move on

Each step is split into short parts (three for the ALU). Press **Run tests** (or ⌘↵) and the page compiles
your file with Icarus Verilog and tests it with cocotb, in about a second. A failure
says what went wrong in numbers. A pass unlocks the next part, and every run checks
the earlier parts again.

## Stuck? Every step has an answer

The **Solution** button shows working code over your editor without changing your
file. Open it after you pass, or when one detail has you stuck: it's the whole
answer, not a hint.

## The 17 steps

Steps 1–12 rebuild [tiny-gpu](https://github.com/adam-maj/tiny-gpu), a small
open-source teaching GPU. At step 12 yours adds two lists of 8 numbers on 2 cores.
Steps 13–16 add what tiny-gpu leaves out, on one core running a 255-thread kernel: the test counts
clock cycles before and after each one (30,849 for tiny-gpu's design, 4,907 after step 16).
Step 17 fits the step 16 core to a real chip: [Tiny Tapeout](https://tinytapeout.com)'s 24 pins, and a layout built in GitHub Actions.

| # | Step | What it does |
|---|---|---|
| 1 | ALU | Adds, subtracts, multiplies, divides, compares. One per thread. |
| 2 | Registers | Each thread's 16 small memory slots. |
| 3 | Decoder | Reads a 16-bit instruction and says what to do. |
| 4 | PC (program counter) | Picks the next instruction, and when to jump. |
| 5 | LSU (load/store unit) | Loads from and stores to memory, then waits. |
| 6 | Fetcher | Gets the next instruction from program memory. |
| 7 | Memory controller | Lets many threads share a few memory ports. |
| 8 | DCR (device control register) | Holds how many threads to launch. |
| 9 | Scheduler | Steps a core through each instruction's stages. |
| 10 | Dispatcher | Hands groups of threads to the cores. |
| 11 | Core | Wires one scheduler to four threads. |
| 12 | GPU | Two cores and memory. Runs the 8-number add. |
| 13 | Divergence | A PC per thread, so threads can take different sides of a branch. |
| 14 | Cache | Keeps 32 instructions next to the core. |
| 15 | Pipelining | Fetches the next instruction while this one runs. |
| 16 | Warps | Two groups of threads take turns on the same ALUs. |
| 17 | Tapeout | Fits your step 16 core to a chip's 24 pins; the free tools draw its layout. |

## Reference

- `course.json`: the steps and their parts, in order.
- `guide/`: the lessons; `guide/end/`: the finished-part pictures, drawn by `gen.py`. The clock strips
  for steps 13–16 are recorded from the worked answers by `trace_rtl.py`, on the same benches the tests use.
- `tests/`: one test file per part.
- `solutions/`: a worked answer for every step. `make solutions` runs every test on them.
- `tests/bench/`: for steps 13–16, a one-core GPU built from this step's module next to one built
  from the step before, so the last test of each step measures the difference in clock cycles
  against a memory that answers in 10 clocks. Each worked answer matches `solutions/rtl/` clock for
  clock; yours passes within 10%. For step 17, `gpu_chip.sv`: the chip's GPU around your warp core.
- `progress.json`: which parts pass. The page updates it.
- `media/`: the pictures in this README.

The same tests from a terminal:

```sh
make -C sandbox sim TASK=alu TESTS=alu_1,alu_2
```
