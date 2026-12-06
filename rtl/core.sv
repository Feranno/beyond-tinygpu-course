// Core: one block of threads. Wiring only: shared scheduler, fetcher, decoder,
// plus registers, ALU, LSU and PC per thread.
// Guide: docs/modules/core.md
module core
  import gpu_pkg::*;
#(
  parameter int DATA_BITS         = 8,   // width of data
  parameter int DATA_ADDR_BITS    = 8,   // width of a data memory address
  parameter int PROGRAM_ADDR_BITS = 8,   // width of an instruction address
  parameter int PROGRAM_BITS      = 16,  // width of an instruction
  parameter int THREADS_PER_BLOCK = 4,   // thread lanes in this core
  localparam int COUNT_BITS       = $clog2(THREADS_PER_BLOCK) + 1
) (
  input  logic                         clk,          // clock
  input  logic                         reset,        // 1 = wipe the core (between blocks)
  input  logic                         start,        // from the dispatcher: run the block
  output logic                         done,         // to the dispatcher: block finished

  input  logic [DATA_BITS-1:0]         block_id,     // this block's number → every R13
  input  logic [COUNT_BITS-1:0]        thread_count, // active threads; lanes at or above are off

  // Program memory (through the program memory controller): one port
  output logic                         program_mem_read_valid,
  output logic [PROGRAM_ADDR_BITS-1:0] program_mem_read_address,
  input  logic                         program_mem_read_ready,
  input  logic [PROGRAM_BITS-1:0]      program_mem_read_data,

  // Data memory (through the data memory controller): one port per thread
  output logic [THREADS_PER_BLOCK-1:0]                     data_mem_read_valid,
  output logic [THREADS_PER_BLOCK-1:0][DATA_ADDR_BITS-1:0] data_mem_read_address,
  input  logic [THREADS_PER_BLOCK-1:0]                     data_mem_read_ready,
  input  logic [THREADS_PER_BLOCK-1:0][DATA_BITS-1:0]      data_mem_read_data,
  output logic [THREADS_PER_BLOCK-1:0]                     data_mem_write_valid,
  output logic [THREADS_PER_BLOCK-1:0][DATA_ADDR_BITS-1:0] data_mem_write_address,
  output logic [THREADS_PER_BLOCK-1:0][DATA_BITS-1:0]      data_mem_write_data,
  input  logic [THREADS_PER_BLOCK-1:0]                     data_mem_write_ready
);

  // Your code here.

endmodule
