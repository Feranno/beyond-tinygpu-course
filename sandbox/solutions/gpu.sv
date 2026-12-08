// Solution: GPU, parts 1-3. Passes gpu_1, gpu_2 and gpu_3.
module gpu (
  input  logic              clk,
  input  logic              reset,
  input  logic              start,               // host: run the launch
  output logic              done,                // every block finished
  input  logic              dcr_write_enable,    // host: write the thread count
  input  logic [7:0]        dcr_write_data,
  output logic [15:0]       cycles,              // part 3: clocks from start to done

  // Program memory: one channel
  output logic              program_mem_read_valid,
  output logic [7:0]        program_mem_read_address,
  input  logic              program_mem_read_ready,
  input  logic [15:0]       program_mem_read_data,

  // Data memory: four channels
  output logic [3:0]        data_mem_read_valid,
  output logic [3:0][7:0]   data_mem_read_address,
  input  logic [3:0]        data_mem_read_ready,
  input  logic [3:0][7:0]   data_mem_read_data,
  output logic [3:0]        data_mem_write_valid,
  output logic [3:0][7:0]   data_mem_write_address,
  output logic [3:0][7:0]   data_mem_write_data,
  input  logic [3:0]        data_mem_write_ready
);
  logic [7:0] thread_count;
  dcr dcr_inst (.clk, .reset, .write_enable (dcr_write_enable), .write_data (dcr_write_data), .thread_count);

  logic [1:0]      core_start, core_reset, core_done;
  logic [1:0][7:0] core_block_id;
  logic [1:0][2:0] core_thread_count;
  dispatcher dispatcher_inst (
    .clk, .reset, .start, .thread_count,
    .core_done, .core_start, .core_reset, .core_block_id, .core_thread_count, .done
  );

  // Each core's fetcher is a consumer of program memory; each thread's LSU of data memory.
  logic [1:0]       fetch_valid, fetch_ready;
  logic [1:0][7:0]  fetch_address;
  logic [1:0][15:0] fetch_data;
  logic [7:0]       lsu_read_valid, lsu_read_ready, lsu_write_valid, lsu_write_ready;
  logic [7:0][7:0]  lsu_read_address, lsu_read_data, lsu_write_address, lsu_write_data;

  mem_controller #(.NUM_CONSUMERS(2), .NUM_CHANNELS(1), .ADDR_BITS(8), .DATA_BITS(16)) program_mem_controller (
    .clk, .reset,
    .consumer_read_valid (fetch_valid), .consumer_read_address (fetch_address),
    .consumer_read_ready (fetch_ready), .consumer_read_data (fetch_data),
    .consumer_write_valid ('0), .consumer_write_address ('0), .consumer_write_data ('0),
    .consumer_write_ready (),
    .mem_read_valid (program_mem_read_valid), .mem_read_address (program_mem_read_address),
    .mem_read_ready (program_mem_read_ready), .mem_read_data (program_mem_read_data),
    .mem_write_valid (), .mem_write_address (), .mem_write_data (), .mem_write_ready ('0)
  );

  mem_controller #(.NUM_CONSUMERS(8), .NUM_CHANNELS(4), .ADDR_BITS(8), .DATA_BITS(8)) data_mem_controller (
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

  for (genvar c = 0; c < 2; c++) begin : cores
    core core_inst (
      .clk, .reset (reset || core_reset[c]),       // part 2: a fresh core for every block
      .start (core_start[c]), .done (core_done[c]),
      .block_id (core_block_id[c]), .thread_count (core_thread_count[c]),
      .program_mem_read_valid (fetch_valid[c]), .program_mem_read_address (fetch_address[c]),
      .program_mem_read_ready (fetch_ready[c]), .program_mem_read_data (fetch_data[c]),
      .data_mem_read_valid (lsu_read_valid[c*4 +: 4]), .data_mem_read_address (lsu_read_address[c*4 +: 4]),
      .data_mem_read_ready (lsu_read_ready[c*4 +: 4]), .data_mem_read_data (lsu_read_data[c*4 +: 4]),
      .data_mem_write_valid (lsu_write_valid[c*4 +: 4]), .data_mem_write_address (lsu_write_address[c*4 +: 4]),
      .data_mem_write_data (lsu_write_data[c*4 +: 4]), .data_mem_write_ready (lsu_write_ready[c*4 +: 4])
    );
  end

  // Part 3: count clocks while the launch runs.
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
