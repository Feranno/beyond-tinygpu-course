# Build a GPU yourself, one tested step at a time

You write a small GPU in SystemVerilog, one module at a time. A page in your browser
runs real tests on your code and says what's wrong. You don't need hardware experience.

Where it ends, and what's left to improve: [GOALS.md](GOALS.md).

## Start in 2 minutes

You need Python 3, Icarus Verilog 12+ and cocotb 2.x. From a terminal:

```sh
git clone https://github.com/Feranno/beyond-tinygpu-course && cd beyond-tinygpu-course
brew install icarus-verilog                          # Linux: sudo apt install iverilog
python3 -m venv .venv && .venv/bin/pip install cocotb
make playground                                      # opens http://127.0.0.1:8765
```

`make playground` uses the `.venv`, so you never activate it. On macOS you can also
double-click `Playground.command` in Finder.

If something is missing, the page says what and how to install it.

## Coming back

```sh
cd beyond-tinygpu-course
make playground        # opens the course page; Continue goes to the first part you haven't finished
```

Your work is already saved. Each step's code is a file in `course/` (`alu.sv`,
`registers.sv`, …), and `course/progress.json` records which parts pass. The page
writes both when you press **Save** (⌘S) or **Run tests**, and when you close the tab.

**Get the latest lessons without losing your work.** The first time only, put your
work on its own branch:

```sh
git switch -c my-gpu
```

After that, whenever you want to update:

```sh
git add course && git commit -m "my progress"
git pull origin main
```

If you deleted `.venv`, run the `python3 -m venv` line above again. To carry your work to
another computer, push `my-gpu` to your own fork of the repo.

## Your first 60 seconds

1. The page opens on the course: all 17 steps and what each one teaches. Continue opens step 1, the ALU. Your code is `course/alu.sv`; the page saves it there.
2. Press **Run tests** (⌘↵). The first run fails on purpose: "2 + 3 should be 5, but result is 1."
3. Widen `result` to 8 bits and run again. Both tests pass, and the next part unlocks.

That loop is the whole course: read the lesson, write the module, run the tests.

## How it works

- **Tests decide when you move on.** Each step has up to three short parts. A run compiles
  your file with Icarus Verilog and tests it with cocotb in about a second. A pass
  unlocks the next part, and every run checks the earlier parts again.
- **Every step starts with the finished part.** Before you write anything, a diagram
  shows the module at work.
- **Stuck?** The **Solution** button shows a working answer over your editor without
  changing your file. It's the whole answer, not a hint.

## The 17 steps

Steps 1–12 rebuild [tiny-gpu](https://github.com/adam-maj/tiny-gpu); at step 12 yours
adds two lists of 8 numbers on 2 cores. Steps 13–16 add what tiny-gpu leaves out, and
the tests count clock cycles on a 255-thread kernel: 30,849 for tiny-gpu's design,
4,907 after step 16. Step 17 fits your core to [Tiny Tapeout](https://tinytapeout.com)'s 24 pins.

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
| 17 | Tapeout | Fits your step 16 core to a chip's 24 pins; free tools draw its layout. |

## Without the browser

Run the same tests from a terminal:

```sh
PATH=$PWD/.venv/bin:$PATH make -C course sim TASK=alu TESTS=alu_1,alu_2
```

Add `SRC=solutions` to test the worked answer instead of your file, or run
`make -C course solutions` to test every worked answer.

## What's in this folder

- `course.json`: the steps and their parts, in order.
- `guide/`: the lessons and finished-part diagrams.
- `tests/`: one test file per part. `tests/bench/` holds the benches that measure
  clock cycles for steps 13–16 (yours passes within 10% of the worked answer) and the
  chip wrapper for step 17.
- `solutions/`: a worked answer for every step.
- `progress.json`: which parts pass. The page updates it.
