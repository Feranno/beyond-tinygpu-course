// Decoder: one per core. Instruction -> fields + control word, in DECODE.
// Guide (instruction formats): docs/modules/decoder.md
module decoder
  import gpu_pkg::*;
(
  input  logic        clk,             // clock
  input  logic        reset,           // 1 = all outputs to 0
  input  logic        decode,          // core is in DECODE

  input  logic [15:0] instruction,     // the instruction the fetcher read

  // Operand fields
  output logic [3:0]  rd_addr,         // register to write ("destination"), bits 11..8
  output logic [3:0]  rs_addr,         // 1st register to read ("source 1"), bits 7..4
  output logic [3:0]  rt_addr,         // 2nd register to read ("source 2"), bits 3..0
  output logic [7:0]  immediate,       // CONST value or branch target
  output logic [2:0]  nzp,             // which flags BRnzp tests

  // Control signals
  output logic        reg_write_enable, // 1 = this instruction writes a register
  output reg_src_t    reg_src,          // value to write: ALU result, loaded value, or immediate
  output logic        mem_read_enable,  // LDR
  output logic        mem_write_enable, // STR
  output logic        nzp_write_enable, // CMP
  output alu_op_t     alu_op,           // ALU_ADD / ALU_SUB / ALU_MUL / ALU_DIV
  output logic        alu_cmp,          // 1 = ALU outputs compare flags (CMP)
  output logic        branch,           // BRnzp
  output logic        ret               // RET
);

  // Your code here.

endmodule
