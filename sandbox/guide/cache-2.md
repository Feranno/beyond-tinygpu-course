# Cache, part 2: remembering

## Where this fits

Your cache will hold 32 instructions, more than the ball's 25, so after the first block every fetch is a hit. Which 32? The simplest rule: address `a` goes in **line** `a % 32`, the low 5 bits of the address. Address 7 goes in line 7, and so does 39. This is a **direct-mapped** cache: each address has exactly one place it can go.

Since lines are shared, a line also remembers which address it holds: its **tag**. And until a line has been filled once, it holds nothing: one **valid** bit per line, cleared by reset.

```
line   valid   tag    instruction
  7      1      7     16'h3221     ADD R2, R2, R1
  8      1      8     16'h3334
  9      0      -     -            nothing yet
```

A fetch of address `a` is a **hit** if line `a % 32` is valid and its tag is `a`. Otherwise it's a **miss**: go to memory as in part 1, and when the answer comes, write it into the line, with its tag, and set valid.

## Your task

Add the 32 lines (arrays for instruction, tag and valid). In IDLE, on a hit, answer from the line: `f_read_ready` and the data on the next edge, and add 1 to `hits`. On a miss, as before, and fill the line when memory answers.

Lines aren't cleared by reset; the valid bits are.

In part 3's GPU the cache is only reset with the whole GPU, not between blocks, so blocks 1 to 63 find the program already there.

## How the test checks it

- Fetch 3, then 3 again: the second one doesn't go to memory, takes at most 2 clocks, and `hits` is 1.
- Fetch 3, then 35 (same line): 35 must come from memory, not line 3's old instruction. Then 3 again goes to memory: 35 replaced it.
- Fetch 3, then 19, then 3: all in different lines of a 32-line cache, so the last fetch is a hit.
- After reset, nothing is a hit.
- Part 1 runs again.

## Common mistakes

- **Checking valid but not the tag.** 35 gets 3's instruction.
- **16 lines (the low 4 bits).** 19 then evicts 3, and the ball's 25 instructions don't fit.
- **Filling the line from `f_read_address`** when memory answers. Use the address you sent to memory.
