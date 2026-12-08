// Test bench, not yours to edit. Three things side by side, on one clock:
//   your warps module on its own (its ports, unprefixed), for parts 1 and 2;
//   for part 3, two one-core GPUs on memory that always takes 10 clocks, the same rules as the
//   measurements on the GPU card: "before" with your pipelined core and cache, "after" with your warp core.
module bench_warps (
  input  logic             clk,
  input  logic             reset,
  input  logic [1:0]       warp_reset,
  input  logic [1:0]       start,
  output logic [1:0]       done,
  input  logic [1:0][7:0]  block_id,
  input  logic [1:0][2:0]  thread_count,
  output logic [1:0]       in_execute,
  output logic [15:0]      hits,
  output logic             program_mem_read_valid,
  output logic [7:0]       program_mem_read_address,
  input  logic             program_mem_read_ready,
  input  logic [15:0]      program_mem_read_data,
  output logic [7:0]       data_mem_read_valid,
  output logic [7:0][7:0]  data_mem_read_address,
  input  logic [7:0]       data_mem_read_ready,
  input  logic [7:0][7:0]  data_mem_read_data,
  output logic [7:0]       data_mem_write_valid,
  output logic [7:0][7:0]  data_mem_write_address,
  output logic [7:0][7:0]  data_mem_write_data,
  input  logic [7:0]       data_mem_write_ready,
  input  logic             run_start,              // part 3: both GPUs start together
  input  logic             run_dcr_write_enable,
  input  logic [7:0]       run_dcr_write_data,
  output logic             before_done,
  output logic [15:0]      before_cycles,
  output logic             after_done,
  output logic [15:0]      after_cycles
);
  warps dut (.warp_reset, .start, .done, .block_id, .thread_count, .in_execute, .hits, .program_mem_read_valid, .program_mem_read_address, .program_mem_read_ready, .program_mem_read_data, .data_mem_read_valid, .data_mem_read_address, .data_mem_read_ready, .data_mem_read_data, .data_mem_write_valid, .data_mem_write_address, .data_mem_write_data, .data_mem_write_ready, .clk, .reset);

  logic        before_pv, before_pr;  logic [7:0] before_pa;  logic [15:0] before_pd;
  logic [3:0]  before_rv, before_rr, before_wv, before_wr;
  logic [3:0][7:0] before_ra, before_rd, before_wa, before_wd;
  gpu_one_pipeline before_gpu (.clk, .reset, .start (run_start), .done (before_done),
    .dcr_write_enable (run_dcr_write_enable), .dcr_write_data (run_dcr_write_data), .cycles (before_cycles),
    .program_mem_read_valid (before_pv), .program_mem_read_address (before_pa),
    .program_mem_read_ready (before_pr), .program_mem_read_data (before_pd),
    .data_mem_read_valid (before_rv), .data_mem_read_address (before_ra),
    .data_mem_read_ready (before_rr), .data_mem_read_data (before_rd),
    .data_mem_write_valid (before_wv), .data_mem_write_address (before_wa),
    .data_mem_write_data (before_wd), .data_mem_write_ready (before_wr));
  fixed_memory before_mem (.clk, .reset,
    .prog_read_valid (before_pv), .prog_read_address (before_pa), .prog_read_ready (before_pr), .prog_read_data (before_pd),
    .data_read_valid (before_rv), .data_read_address (before_ra), .data_read_ready (before_rr), .data_read_data (before_rd),
    .data_write_valid (before_wv), .data_write_address (before_wa), .data_write_data (before_wd), .data_write_ready (before_wr));

  logic        after_pv, after_pr;  logic [7:0] after_pa;  logic [15:0] after_pd;
  logic [3:0]  after_rv, after_rr, after_wv, after_wr;
  logic [3:0][7:0] after_ra, after_rd, after_wa, after_wd;
  gpu_one_warps after_gpu (.clk, .reset, .start (run_start), .done (after_done),
    .dcr_write_enable (run_dcr_write_enable), .dcr_write_data (run_dcr_write_data), .cycles (after_cycles),
    .program_mem_read_valid (after_pv), .program_mem_read_address (after_pa),
    .program_mem_read_ready (after_pr), .program_mem_read_data (after_pd),
    .data_mem_read_valid (after_rv), .data_mem_read_address (after_ra),
    .data_mem_read_ready (after_rr), .data_mem_read_data (after_rd),
    .data_mem_write_valid (after_wv), .data_mem_write_address (after_wa),
    .data_mem_write_data (after_wd), .data_mem_write_ready (after_wr));
  fixed_memory after_mem (.clk, .reset,
    .prog_read_valid (after_pv), .prog_read_address (after_pa), .prog_read_ready (after_pr), .prog_read_data (after_pd),
    .data_read_valid (after_rv), .data_read_address (after_ra), .data_read_ready (after_rr), .data_read_data (after_rd),
    .data_write_valid (after_wv), .data_write_address (after_wa), .data_write_data (after_wd), .data_write_ready (after_wr));
endmodule
