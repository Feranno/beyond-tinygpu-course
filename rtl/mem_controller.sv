// Memory controller: many consumers share a few channels to memory.
// Lower-numbered consumers win ties. Guide: docs/modules/mem_controller.md
module mem_controller #(
  parameter int ADDR_BITS     = 8,   // width of a memory address
  parameter int DATA_BITS     = 8,   // width of one memory word
  parameter int NUM_CONSUMERS = 4,   // how many units ask for memory
  parameter int NUM_CHANNELS  = 1,   // how many requests memory can work on at once
  parameter bit WRITE_ENABLE  = 1    // 0 for program memory (read-only)
) (
  input  logic clk,                  // clock
  input  logic reset,                // 1 = all channels idle, all outputs 0

  // Consumer side: one set of signals per LSU / fetcher
  input  logic [NUM_CONSUMERS-1:0]                consumer_read_valid,
  input  logic [NUM_CONSUMERS-1:0][ADDR_BITS-1:0] consumer_read_address,
  output logic [NUM_CONSUMERS-1:0]                consumer_read_ready,
  output logic [NUM_CONSUMERS-1:0][DATA_BITS-1:0] consumer_read_data,
  input  logic [NUM_CONSUMERS-1:0]                consumer_write_valid,
  input  logic [NUM_CONSUMERS-1:0][ADDR_BITS-1:0] consumer_write_address,
  input  logic [NUM_CONSUMERS-1:0][DATA_BITS-1:0] consumer_write_data,
  output logic [NUM_CONSUMERS-1:0]                consumer_write_ready,

  // Memory side: one set of signals per channel
  output logic [NUM_CHANNELS-1:0]                 mem_read_valid,
  output logic [NUM_CHANNELS-1:0][ADDR_BITS-1:0]  mem_read_address,
  input  logic [NUM_CHANNELS-1:0]                 mem_read_ready,
  input  logic [NUM_CHANNELS-1:0][DATA_BITS-1:0]  mem_read_data,
  output logic [NUM_CHANNELS-1:0]                 mem_write_valid,
  output logic [NUM_CHANNELS-1:0][ADDR_BITS-1:0]  mem_write_address,
  output logic [NUM_CHANNELS-1:0][DATA_BITS-1:0]  mem_write_data,
  input  logic [NUM_CHANNELS-1:0]                 mem_write_ready
);

  // Your code here.

endmodule
