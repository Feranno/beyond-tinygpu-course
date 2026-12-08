# LSU, part 3: stores

## Where this fits

`STR R7, R6` stores the value in R6 at the address in R7. The decoder puts R7 in `rs_addr` and R6 in `rt_addr` (decoder part 1), so the LSU gets the address as `rs_data` and the value as `rt_data`.

A store uses the same handshake on its own set of wires: `mem_write_valid`, `mem_write_address` and `mem_write_data` out, `mem_write_ready` back. There's no data coming back: `ready` just means "written".

## Your task

Add:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `rt_data` | input | 8 | the value to store |
| `mem_write_valid` | output | 1 | |
| `mem_write_address` | output | 8 | from `rs_data` |
| `mem_write_data` | output | 8 | from `rt_data` |
| `mem_write_ready` | input | 1 | (already there from part 1) |

In REQUESTING, a load raises the read side (part 2); a store raises the write side and saves both `rs_data` and `rt_data`. In WAITING, a store finishes on `mem_write_ready`.

No new syntax and no table this time: it's part 2 again, on the other set of wires.

## How the test checks it

- `rs_data = 20`, `rt_data = 55`: the write side shows address 20, data 55, held through the wait while the test changes both inputs.
- A store never raises `mem_read_valid`; a load never raises `mem_write_valid`.
- After `mem_write_ready`: `valid` drops, state is DONE.
- Parts 1 and 2 run again.

## Common mistakes

- **Raising both `valid`s.** Check which instruction this is.
- **Address and data swapped:** STR's address is the *first* register.
