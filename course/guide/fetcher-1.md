# Fetcher, part 1: asking for the next instruction

## Where this fits

Your PC says which address comes next. Your decoder turns a 16-bit instruction into control wires. Between them, something has to go to **program memory**, the memory that holds the program, and bring back the instruction at that address. That's the **fetcher**. There's one per core: all four threads run the same instruction, so it only needs fetching once ([Fetcher](https://github.com/adam-maj/tiny-gpu#fetcher)).

Program memory is memory like any other. It takes an unknown number of clocks and uses the same valid/ready handshake as your LSU. So the fetcher is a smaller LSU: one direction only (it never writes), and a different stage to start in.

Two parts:

1. **Now:** ask for the instruction in FETCH, wait, and hold until DECODE takes it.
2. Keep the instruction itself.

## Three states

| # | Name | Moves on when | What happens on the way |
|---|---|---|---|
| 0 | IDLE | `fetch` is 1 (the core is in FETCH) | raise `mem_read_valid`, save `current_pc` as `mem_read_address` |
| 1 | FETCHING | `mem_read_ready` is 1 | drop `mem_read_valid` |
| 2 | FETCHED | `decode` is 1 (the core is in DECODE) | back to IDLE |

The scheduler (step 9) watches `fetcher_state`. It stays in FETCH until it sees 2, then moves on to DECODE.

Compared with your LSU: the request goes out on the same edge the fetcher leaves IDLE, with no separate REQUESTING step. Either works. The LSU needed the extra step because it only gets the address (`rs_data`) a stage after `request`. The fetcher already has `current_pc` when `fetch` arrives.

## Your task

Make `module fetcher` in `fetcher.sv`:

| Port | Direction | Width |
|---|---|---|
| `clk`, `reset` | input | 1 each |
| `fetch`, `decode` | input | 1 each |
| `current_pc` | input | 8 |
| `mem_read_valid` | output | 1 |
| `mem_read_address` | output | 8 |
| `mem_read_ready` | input | 1 |
| `fetcher_state` | output | 2 |

Reset: state 0, `valid` 0, address 0.

## How the test checks it

- FETCH with `current_pc = 6`: state 1, `valid` 1, address 6. The address holds at 6 while waiting, even when the test changes `current_pc` to 99.
- `mem_read_ready`: state 2, `valid` 0.
- FETCHED holds while `fetch` is still 1, and goes to 0 on `decode`.

## Common mistakes

- **From FETCHED straight back to FETCHING** because `fetch` is still 1. The core is only in FETCH for a moment longer; wait for `decode`.
- **`assign mem_read_address = current_pc`.**
