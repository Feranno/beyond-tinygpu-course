// Solution: core, parts 1-3. Passes core_1, core_2 and core_3.
// Wires your scheduler, fetcher and decoder (one each) to four threads,
// each with its own registers, ALU, LSU and PC.
module core (
  input  logic             clk,
  input  logic             reset,
  input  logic             start,          // from the dispatcher
  output logic             done,           // to the dispatcher
  input  logic [7:0]       block_id,       // part 2: every thread's R13
  input  logic [2:0]       thread_count,   // part 3: how many of the 4 threads are in use

  // Program memory: one port for the core's fetcher
  output logic             program_mem_read_valid,
  output logic [7:0]       program_mem_read_address,
  input  logic             program_mem_read_ready,
  input  logic [15:0]      program_mem_read_data,

  // Data memory: one port per thread
  output logic [3:0]       data_mem_read_valid,
  output logic [3:0][7:0]  data_mem_read_address,
  input  logic [3:0]       data_mem_read_ready,
  input  logic [3:0][7:0]  data_mem_read_data,
  output logic [3:0]       data_mem_write_valid,
  output logic [3:0][7:0]  data_mem_write_address,
  output logic [3:0][7:0]  data_mem_write_data,
  input  logic [3:0]       data_mem_write_ready
);
  // ----------------------------------------------------- shared by the threads
  logic [2:0]  core_state;
  logic [7:0]  current_pc;
  logic [1:0]  fetcher_state;
  logic [15:0] instruction;
  logic [3:0]  lsu_busy;
  logic [7:0]  next_pc [4];

  logic fetch_stage, decode_stage, request_stage, execute_stage, update_stage;
  assign fetch_stage   = core_state == 1;
  assign decode_stage  = core_state == 2;
  assign request_stage = core_state == 3;
  assign execute_stage = core_state == 5;
  assign update_stage  = core_state == 6;

  logic [3:0] rd_addr, rs_addr, rt_addr;
  logic [7:0] immediate;
  logic [2:0] nzp;
  logic       reg_write_enable, mem_read_enable, mem_write_enable, nzp_write_enable, branch, ret;
  logic [1:0] reg_src, alu_op;

  scheduler scheduler_inst (
    .clk, .reset, .start, .fetcher_state, .next_pc (next_pc[0]),
    .core_state, .current_pc, .lsu_busy, .decoded_ret (ret), .done
  );

  fetcher fetcher_inst (
    .clk, .reset, .fetch (fetch_stage), .decode (decode_stage), .current_pc,
    .mem_read_valid (program_mem_read_valid), .mem_read_address (program_mem_read_address),
    .mem_read_ready (program_mem_read_ready), .mem_read_data (program_mem_read_data),
    .fetcher_state, .instruction
  );

  decoder decoder_inst (
    .clk, .reset, .decode (decode_stage), .instruction,
    .rd_addr, .rs_addr, .rt_addr, .immediate, .nzp,
    .reg_write_enable, .reg_src, .mem_read_enable, .mem_write_enable,
    .nzp_write_enable, .alu_op, .branch, .ret
  );

  // ----------------------------------------------------- one copy per thread
  for (genvar i = 0; i < 4; i++) begin : thread
    logic       enable;
    logic [7:0] rs_data, rt_data, result, lsu_out, write_data;
    logic [2:0] alu_nzp;
    logic [1:0] lsu_state;

    assign enable      = i < thread_count;
    assign lsu_busy[i] = lsu_state == 1 || lsu_state == 2;
    assign write_data  = reg_src == 1 ? lsu_out : reg_src == 2 ? immediate : result;

    registers registers_inst (
      .clk, .reset,
      .write_en (update_stage && reg_write_enable && enable),
      .rd (rd_addr), .write_data, .rs (rs_addr), .rs_data, .rt (rt_addr), .rt_data,
      .block_idx (block_id), .block_dim (8'd4), .thread_idx (8'(i))
    );

    alu alu_inst (.op (alu_op), .rs (rs_data), .rt (rt_data), .result, .nzp (alu_nzp));

    lsu lsu_inst (
      .clk, .reset, .enable, .request (request_stage), .update (update_stage),
      .mem_read_enable, .mem_write_enable, .lsu_state,
      .rs_data, .rt_data, .lsu_out,
      .mem_read_valid (data_mem_read_valid[i]), .mem_read_address (data_mem_read_address[i]),
      .mem_read_ready (data_mem_read_ready[i]), .mem_read_data (data_mem_read_data[i]),
      .mem_write_valid (data_mem_write_valid[i]), .mem_write_address (data_mem_write_address[i]),
      .mem_write_data (data_mem_write_data[i]), .mem_write_ready (data_mem_write_ready[i])
    );

    pc pc_inst (
      .clk, .reset, .enable, .execute (execute_stage), .update (update_stage),
      .current_pc, .next_pc (next_pc[i]),
      .nzp_write_enable, .alu_nzp, .flags (),
      .branch, .nzp, .target (immediate)
    );
  end
endmodule
