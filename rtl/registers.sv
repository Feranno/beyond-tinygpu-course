// Register file: one per thread.                        >>> EXERCISE 1 <<<
//
// Each thread owns NUM_REGS registers of DATA_BITS each. Because all
// threads in a block run the same instruction, the decoder sends every
// register file the same rd/rs/rt numbers, but each one holds different
// values. The last three registers are how a thread finds out who it is:
//
//   R0  .. R12   general purpose, read/write
//   R13          %blockIdx   which block this is (from the dispatcher)
//   R14          %blockDim   threads per block  (= THREADS_PER_BLOCK)
//   R15          %threadIdx  this thread's index inside the block (= THREAD_ID)
//
// R13..R15 are read-only: writes to them are ignored.
//
// Timing (the core turns its pipeline stage into these strobes):
//   * `request` high (REQUEST stage): latch regs[rs_addr] into rs_data and
//     regs[rt_addr] into rt_data. They must hold until the next request.
//   * `update` high (UPDATE stage): if reg_write_enable, write the value
//     picked by reg_src into regs[rd_addr].
//   * Nothing happens while `enable` is low (thread not active in this block).
//
// The spec is in docs/exercises/01-registers.md. Run: make test-registers
module registers
  import gpu_pkg::*;
#(
  parameter int THREADS_PER_BLOCK = 4,
  parameter int THREAD_ID         = 0,
  parameter int DATA_BITS         = 8,
  parameter int NUM_REGS          = 16,
  localparam int REG_BITS         = $clog2(NUM_REGS)
) (
  input  logic                 clk,
  input  logic                 reset,
  input  logic                 enable,

  input  logic [DATA_BITS-1:0] block_id,      // goes into %blockIdx

  input  logic                 request,       // core is in REQUEST
  input  logic                 update,        // core is in UPDATE

  // From the decoder
  input  logic [REG_BITS-1:0]  rd_addr,
  input  logic [REG_BITS-1:0]  rs_addr,
  input  logic [REG_BITS-1:0]  rt_addr,
  input  logic                 reg_write_enable,
  input  reg_src_t             reg_src,
  input  logic [DATA_BITS-1:0] immediate,

  // Candidate values to write back
  input  logic [DATA_BITS-1:0] alu_out,
  input  logic [DATA_BITS-1:0] lsu_out,

  // To this thread's ALU and LSU
  output logic [DATA_BITS-1:0] rs_data,
  output logic [DATA_BITS-1:0] rt_data
);

  // TODO: declare the register array.

  // TODO: write the always_ff block. Remember reset values for all
  // registers, including R14 and R15.

endmodule
