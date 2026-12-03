// Shared constants for beyond-tinygpu.
// Every module imports this package so encodings live in one place.
package gpu_pkg;

  // ---------------------------------------------------------------
  // ISA opcodes: instruction[15:12]
  // ---------------------------------------------------------------
  typedef enum logic [3:0] {
    OP_NOP   = 4'b0000,
    OP_BRNZP = 4'b0001,
    OP_CMP   = 4'b0010,
    OP_ADD   = 4'b0011,
    OP_SUB   = 4'b0100,
    OP_MUL   = 4'b0101,
    OP_DIV   = 4'b0110,
    OP_LDR   = 4'b0111,
    OP_STR   = 4'b1000,
    OP_CONST = 4'b1001,
    OP_RET   = 4'b1111
  } opcode_t;

  // ---------------------------------------------------------------
  // ALU control (produced by the decoder, consumed by the ALU)
  // ---------------------------------------------------------------
  typedef enum logic [1:0] {
    ALU_ADD = 2'b00,
    ALU_SUB = 2'b01,
    ALU_MUL = 2'b10,
    ALU_DIV = 2'b11
  } alu_op_t;

  // Where a register write gets its value (UPDATE stage)
  typedef enum logic [1:0] {
    REG_SRC_ALU   = 2'b00,  // ADD, SUB, MUL, DIV
    REG_SRC_LSU   = 2'b01,  // LDR
    REG_SRC_CONST = 2'b10   // CONST: the instruction's immediate
  } reg_src_t;

  // LSU progress. The scheduler stays in WAIT while any LSU in the
  // block is REQUESTING or WAITING.
  typedef enum logic [1:0] {
    LSU_IDLE       = 2'b00,  // nothing to do
    LSU_REQUESTING = 2'b01,  // about to raise mem_*_valid
    LSU_WAITING    = 2'b10,  // valid is high, waiting for mem_*_ready
    LSU_DONE       = 2'b11   // finished; back to IDLE in UPDATE
  } lsu_state_t;

  // NZP bit positions inside the CMP result (matches BRnzp's
  // instruction[11:9] = n,z,p so the PC can AND them directly).
  localparam int NZP_N = 2;  // rs <  rt
  localparam int NZP_Z = 1;  // rs == rt
  localparam int NZP_P = 0;  // rs >  rt

endpackage
