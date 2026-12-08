// Test bench, not yours to edit: a one-core GPU (like the chip) around your pipelined core and cache.
module gpu_one_pipeline (
  input  logic              clk,
  input  logic              reset,
  input  logic              start,
  output logic              done,
  input  logic              dcr_write_enable,
  input  logic [7:0]        dcr_write_data,
  output logic [15:0]       cycles,
  output logic              program_mem_read_valid,
  output logic [7:0]        program_mem_read_address,
  input  logic              program_mem_read_ready,
  input  logic [15:0]       program_mem_read_data,
  output logic [3:0]        data_mem_read_valid,
  output logic [3:0][7:0]   data_mem_read_address,
  input  logic [3:0]        data_mem_read_ready,
  input  logic [3:0][7:0]   data_mem_read_data,
  output logic [3:0]        data_mem_write_valid,
  output logic [3:0][7:0]   data_mem_write_address,
  output logic [3:0][7:0]   data_mem_write_data,
  input  logic [3:0]        data_mem_write_ready
);
  localparam int S = 1;          // blocks the core holds at once
  localparam int L = 4 * S;            // LSUs
  logic [7:0] thread_count;
  dcr dcr_inst (.clk, .reset, .write_enable (dcr_write_enable), .write_data (dcr_write_data), .thread_count);

  logic [S-1:0]      core_start, core_reset, core_done;
  logic [S-1:0][7:0] core_block_id;
  logic [S-1:0][2:0] core_thread_count;
  dispatcher #(.NUM_CORES(S)) dispatcher_inst (
    .clk, .reset, .start, .thread_count,
    .core_done, .core_start, .core_reset, .core_block_id, .core_thread_count, .done
  );

  logic        fetch_valid, fetch_ready;
  logic [7:0]  fetch_address;
  logic [15:0] fetch_data;
  logic [L-1:0]      lsu_read_valid, lsu_read_ready, lsu_write_valid, lsu_write_ready;
  logic [L-1:0][7:0] lsu_read_address, lsu_read_data, lsu_write_address, lsu_write_data;

  mem_controller #(.NUM_CONSUMERS(1), .NUM_CHANNELS(1), .ADDR_BITS(8), .DATA_BITS(16)) program_mem_controller (
    .clk, .reset,
    .consumer_read_valid (fetch_valid), .consumer_read_address (fetch_address),
    .consumer_read_ready (fetch_ready), .consumer_read_data (fetch_data),
    .consumer_write_valid ('0), .consumer_write_address ('0), .consumer_write_data ('0),
    .consumer_write_ready (),
    .mem_read_valid (program_mem_read_valid), .mem_read_address (program_mem_read_address),
    .mem_read_ready (program_mem_read_ready), .mem_read_data (program_mem_read_data),
    .mem_write_valid (), .mem_write_address (), .mem_write_data (), .mem_write_ready ('0)
  );

  mem_controller #(.NUM_CONSUMERS(L), .NUM_CHANNELS(4), .ADDR_BITS(8), .DATA_BITS(8)) data_mem_controller (
    .clk, .reset,
    .consumer_read_valid (lsu_read_valid), .consumer_read_address (lsu_read_address),
    .consumer_read_ready (lsu_read_ready), .consumer_read_data (lsu_read_data),
    .consumer_write_valid (lsu_write_valid), .consumer_write_address (lsu_write_address),
    .consumer_write_data (lsu_write_data), .consumer_write_ready (lsu_write_ready),
    .mem_read_valid (data_mem_read_valid), .mem_read_address (data_mem_read_address),
    .mem_read_ready (data_mem_read_ready), .mem_read_data (data_mem_read_data),
    .mem_write_valid (data_mem_write_valid), .mem_write_address (data_mem_write_address),
    .mem_write_data (data_mem_write_data), .mem_write_ready (data_mem_write_ready)
  );

  // The core's instruction port goes through your cache.
  logic        core_fetch_valid, core_fetch_ready;
  logic [7:0]  core_fetch_address;
  logic [15:0] core_fetch_data;
  logic [15:0] hits;
  cache cache_inst (
    .clk, .reset,                     // the cache keeps its lines from block to block
    .f_read_valid (core_fetch_valid), .f_read_address (core_fetch_address),
    .f_read_ready (core_fetch_ready), .f_read_data (core_fetch_data),
    .m_read_valid (fetch_valid), .m_read_address (fetch_address),
    .m_read_ready (fetch_ready), .m_read_data (fetch_data), .hits
  );

  pipeline core_inst (
    .clk, .reset (reset || core_reset[0]),
    .start (core_start[0]), .done (core_done[0]),
    .block_id (core_block_id[0]), .thread_count (core_thread_count[0]),
    .program_mem_read_valid (core_fetch_valid), .program_mem_read_address (core_fetch_address),
    .program_mem_read_ready (core_fetch_ready), .program_mem_read_data (core_fetch_data),
    .data_mem_read_valid (lsu_read_valid), .data_mem_read_address (lsu_read_address),
    .data_mem_read_ready (lsu_read_ready), .data_mem_read_data (lsu_read_data),
    .data_mem_write_valid (lsu_write_valid), .data_mem_write_address (lsu_write_address),
    .data_mem_write_data (lsu_write_data), .data_mem_write_ready (lsu_write_ready)
  );

  // Clocks from start to done, as your step 12 GPU counts them.
  logic running;
  always_ff @(posedge clk) begin
    if (reset) begin
      running <= 0;
      cycles <= 0;
    end else if (start && !running && !done) begin
      running <= 1;
      cycles <= 1;
    end else if (running && !done) begin
      cycles <= cycles + 1;
    end
  end
endmodule
