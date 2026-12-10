# GPU, part 1: two cores and memory

## Where this fits

This is the last tiny-gpu step. The `gpu` module holds everything ([GPU](https://github.com/adam-maj/tiny-gpu#gpu)):

```
                 host: thread count, start         host: done
                        │                                ▲
                       DCR ──► dispatcher ───────────────┘
                                  │ start, block, threads
                        ┌─────────┴─────────┐
                      core 0              core 1
                 fetcher  4 LSUs      fetcher  4 LSUs
                    │       │            │       │
             program memory controller   │       │
              (2 consumers, 1 channel) ◄─┘       │
                    │     data memory controller ◄┘
                    │     (8 consumers, 4 channels)
                    ▼       ▼
           program memory   data memory   (outside the chip: Python in the tests)
```

Like the core, it's wiring. Your parts from steps 7, 8 and 10, and two copies of your core.

## Who's consumer number what

The data controller has 8 consumers: the 4 LSUs of core 0, then the 4 of core 1. Thread t of core c is consumer `c*4 + t`. The core's `data_mem_*` ports are already 4 wide, so core c connects to a 4-wide slice of the controller's consumer wires:

```systemverilog
.data_mem_read_valid (lsu_read_valid[c*4 +: 4])
```

`[c*4 +: 4]` means "4 elements starting at `c*4`": elements 0 to 3 for core 0, 4 to 7 for core 1. It works on packed arrays too, so `lsu_read_address[c*4 +: 4]` is four 8-bit addresses.

The program controller has one consumer per core: its fetcher. It never writes: tie its `consumer_write_valid` to `'0` (all zeros, whatever the width) and leave its write outputs empty.

Set each controller's sizes with parameters:

```systemverilog
mem_controller #(.NUM_CONSUMERS(2), .NUM_CHANNELS(1), .ADDR_BITS(8), .DATA_BITS(16)) program_mem_controller ( ... );
```

## Your task

Make `module gpu` in `gpu.sv`:

| Port | Direction | Width |
|---|---|---|
| `clk`, `reset`, `start` | input | 1 each |
| `done` | output | 1 (from the dispatcher) |
| `dcr_write_enable` | input | 1 |
| `dcr_write_data` | input | 8 |
| `program_mem_read_valid`, `_address`, `_ready`, `_data` | as the core's, 1 channel | 1, 8, 1, 16 |
| `data_mem_read_valid` … `data_mem_write_ready` | as the core's, 4 channels | `[3:0]`, `[3:0][7:0]`, … |

Inside: one DCR, one dispatcher, two memory controllers, and the two cores in a generate loop. Each core gets `start`, `block_id` and `thread_count` from its slot of the dispatcher's outputs, and its `done` goes back to `core_done[c]`.

## How the test checks it

Python plays the host and both memories. It resets, writes 8 to the DCR, sets `start`, and waits for `done`. Then C[0..7] must equal A + B.

The log shows the number of clock cycles it took.
