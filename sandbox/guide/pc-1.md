# PC, part 1: which instruction is next

## Where this fits

Your decoder turns one instruction into fields and control wires. But which instruction? `matadd` is 13 instructions at addresses 0 to 12 of program memory:

```
 0  MUL   R0, %blockIdx, %blockDim
 1  ADD   R0, R0, %threadIdx
 2  CONST R1, 0
 ...
12  RET
```

After the instruction at address 1, the core has to fetch address 2. The address of the instruction running now is the **current PC** (program counter). Most of the time the next one is just current + 1. Part 3 adds the exception: a branch, which jumps somewhere else.

tiny-gpu gives every thread its own PC unit ([PC](https://github.com/adam-maj/tiny-gpu#pc)), even though in tiny-gpu all the threads of a core move together. They have to: thread 0 might branch and thread 1 might not, so each one works out its own next address. Step 16 makes use of that. Until then the core follows thread 0's answer.

You'll build the PC in three parts:

1. **Now:** next = current + 1, worked out once per instruction.
2. Saving what a `CMP` found, for a later branch.
3. Branches: jump if the saved flags say so.

## When to work it out

Every unit in the core waits for its stage, the way your decoder only decodes when `decode` is 1. The PC's stage is EXECUTE:

```
FETCH → DECODE → REQUEST → WAIT → EXECUTE → UPDATE
                                     ↑
                         next_pc is worked out here
```

The scheduler (step 9) reads `next_pc` in UPDATE, the stage after, and makes it the new current PC.

The PC also has an **enable** input. In step 11 a core has 4 threads, but a launch might only need 2 of them in the last block. A thread with `enable = 0` is switched off: it changes nothing. Every per-thread unit from now on (PC, LSU) has one.

## Your task

Make `module pc` in `pc.sv`:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `clk` | input | 1 | the clock |
| `reset` | input | 1 | 1 = `next_pc` to 0 |
| `enable` | input | 1 | 1 = this thread is in use |
| `execute` | input | 1 | 1 = the core is in EXECUTE |
| `update` | input | 1 | 1 = the core is in UPDATE (used in part 2) |
| `current_pc` | input | 8 `[7:0]` | the address of the instruction running now |
| `next_pc` | output | 8 `[7:0]` | the address of the next one |

On each rising edge: reset wins; otherwise, if the thread is enabled and `execute` is 1, `next_pc` becomes `current_pc + 1`; otherwise it holds.

## Examples

| Tick | `enable` | `execute` | `current_pc` | `next_pc` after |
|---|---|---|---|---|
| 1 | 1 | 1 | 5 | 6 |
| 2 | 1 | 0 | 9 | 6 |
| 3 | 1 | 1 | 255 | 0 |
| 4 | 0 | 1 | 40 | 0 |

Tick 3 wraps, like your ALU's adder: 256 needs 9 bits. Tick 4 changes nothing: the thread is off.

## How the test checks it

- After reset 0; in EXECUTE with `current_pc = 5`, 6.
- Outside EXECUTE (including UPDATE), `next_pc` holds even if `current_pc` changes.
- 255 wraps to 0.
- With `enable = 0`, nothing changes.

## Common mistakes

- **`assign next_pc = current_pc + 1`.** It gives the right number, but it follows `current_pc` at every moment instead of being worked out once, in EXECUTE. The second test catches it.
- **Checking `enable` only around `execute`,** then forgetting it in part 2.
