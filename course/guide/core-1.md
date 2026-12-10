# Core, part 1: one thread, everything connected

## Where this fits

You have every part of a core: scheduler, fetcher and decoder (one each), and registers, ALU, LSU and PC (one per thread). Each one passed its own test. Now they go in one module, `core`, wired together. Nothing new happens inside the parts; this step is all wires. tiny-gpu's core is the same: a list of parts and the wires between them ([Core](https://github.com/adam-maj/tiny-gpu#core)).

The test runs your own files: `core.sv` with your `alu.sv`, `registers.sv`, `decoder.sv`, `pc.sv`, `lsu.sv`, `fetcher.sv` and `scheduler.sv`. If a part has a bug its own test missed, it shows up here.

Three parts:

1. **Now:** one thread. Real programs run end to end.
2. Four threads.
3. Switching off threads a block doesn't use.

## The SystemVerilog you need

### Putting one module inside another

```systemverilog
logic [7:0] sum;
alu alu_inst (
  .op (alu_op),        // the alu's port `op` connects to this module's wire `alu_op`
  .rs (rs_data),
  .rt (rt_data),
  .result (sum),
  .nzp (alu_nzp)
);
```

`alu` is the module, `alu_inst` the name of this copy. `.port (wire)` connects one of its ports to a wire here. When the names match, `.clk` is short for `.clk (clk)`. A port you don't need is left empty: `.flags ()`.

Every wire between parts needs a `logic` declaration first, with the right width.

### The stage strobes

The scheduler outputs `core_state`; the parts want one wire each:

```systemverilog
assign fetch_stage = core_state == 1;
```

and likewise `decode_stage` (2), `request_stage` (3), `execute_stage` (5), `update_stage` (6).

## Where each wire goes

Shared parts:

| Part | Inputs from | Outputs to |
|---|---|---|
| scheduler | `start`; fetcher's `fetcher_state`; thread 0's `next_pc`; `lsu_busy`; decoder's `ret` | `core_state`, `current_pc`, `done` (a core port) |
| fetcher | `fetch_stage`, `decode_stage`, `current_pc`; the `program_mem_*` ports | `instruction` |
| decoder | `decode_stage`, `instruction` | fields and control wires, to every thread |

Per thread (thread 0 for now):

| Part | Wiring |
|---|---|
| registers | `rd`/`rs`/`rt` from the decoder's `rd_addr`/`rs_addr`/`rt_addr`. R13 = `block_id`, R14 = 4, R15 = the thread's number (0). `write_en` and `write_data`: below. |
| ALU | `op` = `alu_op`; `rs`, `rt` = the registers' `rs_data`, `rt_data` |
| LSU | `request_stage`, `update_stage`, the decoder's memory enables, `rs_data`, `rt_data`; its memory wires go to element `[0]` of the `data_mem_*` ports |
| PC | `execute_stage`, `update_stage`, `current_pc`; the decoder's `branch`, `nzp`, `nzp_write_enable`, `immediate` as `target`; the ALU's `nzp` as `alu_nzp` |

`lsu_busy[0]` is 1 while thread 0's LSU is in state 1 or 2. For now, tie `lsu_busy[3:1]` to 0, and the other threads' `data_mem_*_valid` outputs to 0.

### The one piece of logic: what to write

Your registers have one `write_data` input. The decoder's `reg_src` picks what goes in it:

| `reg_src` | Instruction | `write_data` |
|---|---|---|
| 0 | ADD, SUB, MUL, DIV | the ALU's `result` |
| 1 | LDR | the LSU's `lsu_out` |
| 2 | CONST | the decoder's `immediate` |

And the write happens in UPDATE, only for instructions that write: `write_en = update_stage && reg_write_enable`.

## Your task

Make `module core` in `core.sv`:

| Port | Direction | Width |
|---|---|---|
| `clk`, `reset`, `start` | input | 1 each |
| `done` | output | 1 |
| `block_id` | input | 8 |
| `program_mem_read_valid` | output | 1 |
| `program_mem_read_address` | output | 8 |
| `program_mem_read_ready` | input | 1 |
| `program_mem_read_data` | input | 16 |
| `data_mem_read_valid` | output | `[3:0]` |
| `data_mem_read_address` | output | `[3:0][7:0]` |
| `data_mem_read_ready` | input | `[3:0]` |
| `data_mem_read_data` | input | `[3:0][7:0]` |
| `data_mem_write_valid` | output | `[3:0]` |
| `data_mem_write_address` | output | `[3:0][7:0]` |
| `data_mem_write_data` | output | `[3:0][7:0]` |
| `data_mem_write_ready` | input | `[3:0]` |

Thread 0's LSU is enabled (`enable = 1`), and so is its PC.

## How the test checks it

Python plays program memory and data memory, with random delays. Each test resets the core, starts it, and waits for `done`.

- `CONST`, `CONST`, `ADD`, `STR`: 7 + 5 = 12 lands at address 20.
- A load, doubled, stored: 40 becomes 80.
- `times3_loop` on thread 0: 14 × 3 = 42, through `CMP` and `BRn`.

If `done` never comes, the failure says so. Usually a stage is waiting for a wire you haven't connected.

## Common mistakes

- **Writing in every stage:** `write_en = reg_write_enable`. The register changes before the instruction is finished.
- **A width mismatch** on a wire between parts. The compiler warns: read the warning.
- **R15 = 1 for thread 0.** Threads count from 0.
