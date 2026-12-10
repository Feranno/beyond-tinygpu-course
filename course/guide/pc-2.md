# PC, part 2: saving what CMP found

## Where this fits

Loops need a branch that depends on a comparison. Here's the loop from the repo's `times3_loop` kernel, which adds a number to itself 3 times:

```
 7  loop: ADD R2, R2, R1     ; sum += x
 8        ADD R3, R3, R4     ; count += 1
 9        CMP R3, R5         ; compare count with 3
10        BRn loop           ; jump to 7 if count < 3
```

`CMP` at address 9 compares; `BRn` at address 10 decides. They're two different instructions, so the result of the comparison has to survive from one to the next. Your ALU already works out that result, `nzp = {rs < rt, rs == rt, rs > rt}`, but only while the CMP's registers are on its inputs. By the time the BRn runs, the ALU is looking at other numbers.

So the PC keeps its own copy: three flip-flops called the **flags**. The decoder's `nzp_write_enable` (on only for CMP) says when to save them.

R3 (the count) is 1 the first time round, and R5 holds 3:

| | R3 (count) | R5 | ALU's nzp | saved flags after UPDATE |
|---|---|---|---|---|
| 1st CMP | 1 | 3 | `100`: 1 < 3 | `100` |
| 2nd CMP | 2 | 3 | `100` | `100` |
| 3rd CMP | 3 | 3 | `010`: 3 == 3 | `010` |

## Your task

Add:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `nzp_write_enable` | input | 1 | from the decoder: 1 = this instruction is CMP |
| `alu_nzp` | input | 3 `[2:0]` | from this thread's ALU: its `nzp` output |
| `flags` | output | 3 `[2:0]` | the saved flags |

On a rising edge with `update = 1` and `nzp_write_enable = 1` (and the thread enabled), save `alu_nzp` into `flags`. Reset clears them. Any other time, they hold.

Why UPDATE and not EXECUTE? It doesn't change the answer here: the ALU's inputs are steady through both. tiny-gpu saves the flags in UPDATE, the stage where every result of an instruction is written (registers too, in step 11), and so does this GPU.

`flags` is an output so the test can see it. In the core, nothing else needs it; you'll leave it unconnected.

## How the test checks it

- After reset `000`; UPDATE of a CMP with `alu_nzp = 100` saves `100`.
- UPDATE of another instruction (`nzp_write_enable = 0`) keeps them.
- `nzp_write_enable = 1` in EXECUTE doesn't save.
- A switched-off thread keeps them.
- Part 1's tests run again.

## Common mistakes

- **Saving on every UPDATE.** Then every instruction overwrites the flags with whatever its ALU happened to compute, and anything between a `CMP` and its `BRn` would change the result.
- **Putting the flag save inside `if (execute)`.**
