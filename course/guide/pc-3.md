# PC, part 3: branches

## Where this fits

Back to the loop:

```
 9        CMP R3, R5         ; compare count with 3
10        BRn loop           ; jump to 7 if count < 3
```

`BRn loop` assembles to `16'h1807`. You decoded it in decoder part 1: `nzp = 100`, `immediate = 7`. It means "if the saved n flag is on, the next instruction is 7; otherwise it's 11".

The three nzp bits of a branch choose which flags count. A branch jumps if **any** of the flags it names is on:

| Branch | `nzp` | Jumps when |
|---|---|---|
| `BRn` | `100` | rs < rt |
| `BRz` | `010` | rs == rt |
| `BRnz` | `110` | rs ≤ rt |
| `BRp` | `001` | rs > rt |
| `BRnzp` | `111` | always |

"Any of these bits is on in both" is a bitwise AND, then a check for anything left:

```systemverilog
(flags & nzp) != 3'b000
```

`&` between two 3-bit values ANDs them bit by bit: `010 & 111 = 010`, which isn't zero, so `BRnzp` jumps when only z is on.

## Your task

Add:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `branch` | input | 1 | from the decoder: 1 = this is a BRnzp |
| `nzp` | input | 3 `[2:0]` | from the decoder: which flags this branch checks |
| `target` | input | 8 `[7:0]` | from the decoder: the immediate, where to jump |

In EXECUTE, `next_pc` becomes `target` if this is a branch and the saved flags match, and `current_pc + 1` otherwise.

## Examples

At address 10, `target = 7`:

| Saved flags | Instruction | `next_pc` |
|---|---|---|
| `100` | `BRn 7` (`nzp = 100`, `branch = 1`) | 7 |
| `010` | `BRn 7` | 11 |
| `010` | `BRnzp 7` (`nzp = 111`) | 7 |
| `100` | an ADD (`branch = 0`), nzp bits happen to be `100` | 11 |

The last row is real: the decoder sends `instruction[11:9]` as `nzp` for every instruction, branch or not.

## How the test checks it

- Flags `100`, BRn: jumps. Flags `001`, BRn: doesn't.
- Flags `010`, BRnzp: jumps. This catches `flags == nzp`.
- `branch = 0` with matching bits: doesn't jump.
- The saved flags decide, not the ALU's `alu_nzp` right now: the test sets them to disagree.
- Parts 1 and 2 run again.

## Common mistakes

- **`flags == nzp`:** wants all of the named flags at once. Only `BRnzp` with flags `111` could ever jump, and CMP never sets more than one.
- **`alu_nzp & nzp`:** uses the ALU's flags now, not the ones CMP saved.
- **Forgetting `branch`.**
