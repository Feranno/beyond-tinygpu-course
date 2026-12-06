// ALU: one per thread. Calculates in EXECUTE and holds the result.
// Guide: docs/modules/alu.md
module alu
  import gpu_pkg::*;
#(
  parameter int DATA_BITS = 8      // width of the numbers, in bits
) (
  input  logic                 clk,         // clock
  input  logic                 reset,       // 1 = clear the result to 0
  input  logic                 enable,      // thread is active in this block
  input  logic                 execute,     // core is in the EXECUTE stage

  // From the decoder
  input  alu_op_t              alu_op,      // ADD / SUB / MUL / DIV
  input  logic                 alu_cmp,     // 1 = CMP: output NZP flags instead

  // From this thread's register file
  input  logic [DATA_BITS-1:0] rs,          // first number (value of register rs_addr)
  input  logic [DATA_BITS-1:0] rt,          // second number (value of register rt_addr)

  output logic [DATA_BITS-1:0] alu_out      // stored result (or NZP flags after CMP)
);

  // Your code here.

endmodule
