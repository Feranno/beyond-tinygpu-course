// GPU top level: DCR, dispatcher, memory controllers and cores.
// Guide: docs/modules/gpu.md
module gpu #(
  parameter int NUM_CORES         = 2,   // cores (mini SMs)
  parameter int THREADS_PER_BLOCK = 4,   // thread lanes per core
  parameter int DATA_BITS         = 8,   // width of data
  parameter int DATA_ADDR_BITS    = 8,   // 8 → 256 bytes of data memory
  parameter int PROGRAM_ADDR_BITS = 8,   // 8 → 256 instructions
  parameter int PROGRAM_BITS      = 16,  // width of an instruction
  parameter int DATA_CHANNELS     = 4,   // data memory requests served at once
  parameter int PROGRAM_CHANNELS  = 1,   // program memory requests served at once
  localparam int NUM_LSUS         = NUM_CORES * THREADS_PER_BLOCK,
  localparam int COUNT_BITS       = $clog2(THREADS_PER_BLOCK) + 1
) (
  input  logic clk,                                  // clock
  input  logic reset,                                // 1 = reset everything
  input  logic start,                                // host: 1 = run the launch
  output logic done,                                 // 1 = every block finished

  // Host writes the thread count here before start
  input  logic                 dcr_write_enable,
  input  logic [DATA_BITS-1:0] dcr_write_data,

  // Program memory channels (read-only)
  output logic [PROGRAM_CHANNELS-1:0]                        program_mem_read_valid,
  output logic [PROGRAM_CHANNELS-1:0][PROGRAM_ADDR_BITS-1:0] program_mem_read_address,
  input  logic [PROGRAM_CHANNELS-1:0]                        program_mem_read_ready,
  input  logic [PROGRAM_CHANNELS-1:0][PROGRAM_BITS-1:0]      program_mem_read_data,

  // Data memory channels
  output logic [DATA_CHANNELS-1:0]                     data_mem_read_valid,
  output logic [DATA_CHANNELS-1:0][DATA_ADDR_BITS-1:0] data_mem_read_address,
  input  logic [DATA_CHANNELS-1:0]                     data_mem_read_ready,
  input  logic [DATA_CHANNELS-1:0][DATA_BITS-1:0]      data_mem_read_data,
  output logic [DATA_CHANNELS-1:0]                     data_mem_write_valid,
  output logic [DATA_CHANNELS-1:0][DATA_ADDR_BITS-1:0] data_mem_write_address,
  output logic [DATA_CHANNELS-1:0][DATA_BITS-1:0]      data_mem_write_data,
  input  logic [DATA_CHANNELS-1:0]                     data_mem_write_ready
);

  // Your code here.

endmodule
