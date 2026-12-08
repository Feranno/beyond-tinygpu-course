// Solution: divergence, parts 1-3. Passes divergence_1, divergence_2 and divergence_3.
// Your core, with a PC kept per thread. The core runs the lowest PC among the threads still
// running; threads at another PC sit out (masked) and catch up later.
module divergence (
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

  // ----------------------------------------------------- per-thread PCs
  logic [7:0] tpc [4];          // where each thread is
  logic [3:0] live;             // threads that haven't hit RET
  logic [3:0] active;           // threads running this instruction
  logic [7:0] new_tpc [4];
  logic [3:0] new_live;
  logic [7:0] lowest;
  logic       finish;

  always_comb begin
    lowest = 8'hFF;
    for (int i = 0; i < 4; i++) begin
      active[i]   = live[i] && tpc[i] == current_pc;
      new_tpc[i]  = active[i] ? next_pc[i] : tpc[i];
      new_live[i] = live[i] && !(active[i] && ret);           // part 2: a thread leaves at its own RET
      if (new_live[i] && new_tpc[i] < lowest) lowest = new_tpc[i];
    end
    finish = new_live == 0;
  end

  always_ff @(posedge clk) begin
    if (reset) begin
      live <= 0;
      for (int i = 0; i < 4; i++) tpc[i] <= 0;
    end else if (core_state == 0 && start) begin
      for (int i = 0; i < 4; i++) begin
        live[i] <= i < thread_count;
        tpc[i] <= 0;
      end
    end else if (update_stage) begin
      live <= new_live;
      for (int i = 0; i < 4; i++) tpc[i] <= new_tpc[i];
    end
  end

  scheduler scheduler_inst (
    .clk, .reset, .start, .fetcher_state, .next_pc (lowest),
    .core_state, .current_pc, .lsu_busy, .decoded_ret (finish), .done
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

    assign enable      = active[i];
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
