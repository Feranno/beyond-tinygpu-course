# LSU, part 2: loads

## Where this fits

`LDR R4, R4` loads from the address in R4. In REQUEST, the core reads R4 from the thread's registers, and your LSU sees it as `rs_data`. Now the LSU has to tell memory two things, "I want a number" and "from this address", and then catch the answer.

Memory answers the same way to every unit that uses it, in four wires:

| Wire | From | Meaning |
|---|---|---|
| `mem_read_valid` | LSU | 1 = "please read for me". Held at 1 until memory answers. |
| `mem_read_address` | LSU | which address. Must not change while `valid` is 1. |
| `mem_read_ready` | memory | 1 for exactly one clock: "done" |
| `mem_read_data` | memory | the number, during that one clock only |

This is a **valid/ready handshake**: one side raises `valid` and holds it, the other raises `ready` once when it's done. Every memory port in this GPU works this way: the fetcher (step 6) and the memory controller (step 7) too.

Two rules follow from it:

- **Save the address when you raise `valid`.** Memory may take a few clocks, and the registers might change in that time. The address has to be what it was.
- **Save the data on the clock `ready` is 1.** Memory shows `mem_read_data` only then.

In your state machine:

- in REQUESTING, raise `mem_read_valid` and save `rs_data` into `mem_read_address`;
- in WAITING, when `mem_read_ready` is 1: drop `mem_read_valid`, save `mem_read_data` into `lsu_out`, go to DONE.

## Your task

Add:

| Port | Direction | Width | Meaning |
|---|---|---|---|
| `rs_data` | input | 8 | the address to load from |
| `mem_read_valid` | output | 1 | |
| `mem_read_address` | output | 8 | |
| `mem_read_data` | input | 8 | |
| `lsu_out` | output | 8 | the loaded number; the core writes it into rd in UPDATE |

All four outputs are flip-flops, set inside your `always_ff`, and cleared by reset.

## Examples

`LDR R4, R4` with R4 = 9, and memory holding 77 at address 9:

| Tick | `lsu_state` after | `mem_read_valid` after | `mem_read_address` after | `mem_read_ready` during | `lsu_out` after |
|---|---|---|---|---|---|
| 1 | 1 | 0 | 0 | 0 | 0 |
| 2 | 2 | 1 | 9 | 0 | 0 |
| 3 | 2 | 1 | 9 | 0 | 0 |
| 4 | 3 | 0 | 9 | 1 (data 77) | 77 |

## How the test checks it

- The handshake: `valid` rises in WAITING and stays up until `ready`; the address stays 9 even when the test changes `rs_data` to 123.
- `lsu_out` is 77 and keeps 77 after memory's data goes away.
- Two loads in a row, with different waits.
- An ADD never raises `mem_read_valid`.
- Part 1's tests run again.

## Common mistakes

- **`assign mem_read_address = rs_data`.** It follows the register instead of keeping the request steady.
- **`assign lsu_out = mem_read_data`.** It shows the answer for one clock, then 0.
- **Forgetting to drop `valid`.** Memory would serve the same load again.
