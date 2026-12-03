// Load/store unit: one per thread.                      >>> EXERCISE 2 <<<
//
// The LSU is how a thread talks to global data memory. Memory is slow and
// its latency varies (other LSUs are queued in front of you at the memory
// controller), so this is a small state machine rather than a wire:
//
//   IDLE ──request & (LDR or STR)──▶ REQUESTING ──▶ WAITING ──mem ready──▶ DONE
//    ▲                                                                       │
//    └────────────────────────────────── update ─────────────────────────────┘
//
// The scheduler sits in its WAIT stage until no LSU in the block is
// REQUESTING or WAITING. That stall is the cost of memory latency that real
// GPUs hide by switching to another warp (out of scope here).
//
// Memory handshake (valid/ready), shown for a load:
//   * The LSU raises mem_read_valid with mem_read_address and holds both
//     steady until it sees mem_read_ready.
//   * The memory controller raises mem_read_ready for exactly one clock,
//     with mem_read_data valid in that same clock.
//   * On that clock the LSU captures the data into lsu_out, drops valid,
//     and moves to DONE.
// Stores work the same way with the mem_write_* signals; there is no data
// to capture.
//
// The spec is in docs/exercises/02-lsu.md. Run: make test-lsu
module lsu
  import gpu_pkg::*;
#(
  parameter int DATA_BITS      = 8,
  parameter int DATA_ADDR_BITS = 8
) (
  input  logic                      clk,
  input  logic                      reset,
  input  logic                      enable,           // thread is active

  input  logic                      request,          // core is in REQUEST
  input  logic                      update,           // core is in UPDATE

  // From the decoder
  input  logic                      mem_read_enable,  // this instruction is LDR
  input  logic                      mem_write_enable, // this instruction is STR

  // From this thread's register file
  input  logic [DATA_BITS-1:0]      rs_data,          // address
  input  logic [DATA_BITS-1:0]      rt_data,          // value to store

  // Read port (to the data memory controller)
  output logic                      mem_read_valid,
  output logic [DATA_ADDR_BITS-1:0] mem_read_address,
  input  logic                      mem_read_ready,
  input  logic [DATA_BITS-1:0]      mem_read_data,

  // Write port (to the data memory controller)
  output logic                      mem_write_valid,
  output logic [DATA_ADDR_BITS-1:0] mem_write_address,
  output logic [DATA_BITS-1:0]      mem_write_data,
  input  logic                      mem_write_ready,

  // To the scheduler and register file
  output lsu_state_t                lsu_state,
  output logic [DATA_BITS-1:0]      lsu_out           // loaded value
);

  // TODO: one always_ff block holding the state machine. Use a case
  // statement on lsu_state.

endmodule
