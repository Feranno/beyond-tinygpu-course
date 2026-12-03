// Program counter logic: one per thread.
//
// Each thread computes its own next PC and keeps its own NZP flags. With
// no branch divergence (out of scope for now), every thread in a block
// computes the same next PC, and the core simply uses thread 0's.
// Keeping it per thread anyway is what makes divergence possible later.
//
//   EXECUTE: next_pc = (branch && (nzp_flags & decoded nzp) != 0)
//                      ? branch target : current_pc + 1
//   UPDATE:  if the instruction was CMP, nzp_flags <= alu_out[2:0]
//
// CMP writes the flags in UPDATE of its own instruction, so a BRnzp right
// after it already sees them.
module pc
  import gpu_pkg::*;
#(
  parameter int PROGRAM_ADDR_BITS = 8,
  parameter int DATA_BITS         = 8
) (
  input  logic                         clk,
  input  logic                         reset,
  input  logic                         enable,
  input  logic                         execute,    // core is in EXECUTE
  input  logic                         update,     // core is in UPDATE

  // From the decoder
  input  logic                         branch,
  input  logic [2:0]                   nzp,        // flags this branch tests
  input  logic [PROGRAM_ADDR_BITS-1:0] target,     // the instruction's imm8
  input  logic                         nzp_write_enable,

  // From this thread's ALU (CMP result)
  input  logic [DATA_BITS-1:0]         alu_out,

  input  logic [PROGRAM_ADDR_BITS-1:0] current_pc,
  output logic [PROGRAM_ADDR_BITS-1:0] next_pc
);

  logic [2:0] nzp_flags;
  logic       taken;

  assign taken = branch && ((nzp_flags & nzp) != 3'b000);

  always_ff @(posedge clk) begin
    if (reset) begin
      nzp_flags <= 3'b000;
      next_pc   <= '0;
    end else if (enable) begin
      if (execute)
        next_pc <= taken ? target : current_pc + 1'b1;
      if (update && nzp_write_enable)
        nzp_flags <= alu_out[2:0];
    end
  end

endmodule
