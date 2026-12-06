// Fetcher: one per core. Reads the instruction at current_pc in FETCH.
// Guide: docs/modules/fetcher.md
module fetcher
  import gpu_pkg::*;
#(
  parameter int PROGRAM_ADDR_BITS = 8,   // width of an instruction address
  parameter int PROGRAM_BITS      = 16   // width of an instruction
) (
  input  logic                         clk,              // clock
  input  logic                         reset,            // 1 = back to IDLE, outputs 0
  input  logic                         fetch,            // 1 while the core is in FETCH
  input  logic                         decode,           // 1 while the core is in DECODE
  input  logic [PROGRAM_ADDR_BITS-1:0] current_pc,       // which instruction to read

  // To/from the program memory controller
  output logic                         mem_read_valid,   // 1 = "please read"; held until ready
  output logic [PROGRAM_ADDR_BITS-1:0] mem_read_address, // = current_pc
  input  logic                         mem_read_ready,   // memory: "done", for one clock
  input  logic [PROGRAM_BITS-1:0]      mem_read_data,    // the instruction, when ready is 1

  output fetcher_state_t               fetcher_state,    // to the scheduler
  output logic [PROGRAM_BITS-1:0]      instruction       // to the decoder
);

  // Your code here.

endmodule
