// Solution: pipeline, parts 1-3. Passes pipeline_1, pipeline_2 and pipeline_3.
// Your divergence core, fetching the next instruction (pc + 1) while this one waits and executes.
// If pc + 1 is where the core goes next, UPDATE goes straight to DECODE and FETCH is skipped.
module pipeline (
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

  // ----------------------------------------------------- the prefetch (part 1)
  // pf_state 0: nothing held, 1: fetching pf_pc, 2: holding pf_instr, the word at pf_pc.
  localparam IDLE = 3'd0, FETCH = 3'd1, DECODE = 3'd2, REQUEST = 3'd3,
             WAIT = 3'd4, EXECUTE = 3'd5, UPDATE = 3'd6, DONE = 3'd7;
  logic [1:0]  pf_state;
  logic [7:0]  pf_pc;
  logic [15:0] pf_instr, f_instr;
  logic        pf_valid, use_pf;
  logic        f_valid;
  logic [7:0]  f_address;

  // One port to program memory, shared by the fetcher and the prefetch (never both at once).
  assign program_mem_read_valid   = f_valid || pf_valid;
  assign program_mem_read_address = pf_valid ? pf_pc : f_address;
  assign instruction = use_pf ? pf_instr : f_instr;

  // ----------------------------------------------------- the stages (part 2: your scheduler, inline)
  always_ff @(posedge clk) begin
    if (reset) begin
      core_state <= IDLE; current_pc <= 0; done <= 0;
      use_pf <= 0; pf_state <= 0; pf_pc <= 0; pf_instr <= 0; pf_valid <= 0;
    end else begin
      if (pf_state == 1 && program_mem_read_ready) begin       // the prefetch's answer
        pf_valid <= 0; pf_instr <= program_mem_read_data; pf_state <= 2;
      end
      case (core_state)
        IDLE:    if (start) core_state <= FETCH;
        FETCH:
          if (pf_state == 2 && pf_pc == current_pc) begin use_pf <= 1; core_state <= DECODE; end
          else if (pf_state == 2) pf_state <= 0;                // held the wrong one: drop it
          else if (fetcher_state == 2) begin use_pf <= 0; core_state <= DECODE; end
        DECODE: begin
          core_state <= REQUEST;
          if (use_pf) pf_state <= 0;                            // used: the slot is free again
        end
        REQUEST: begin
          core_state <= WAIT;
          if (!ret && pf_state == 0) begin                      // part 3: never after RET
            pf_state <= 1; pf_valid <= 1; pf_pc <= current_pc + 1;
          end
        end
        WAIT:    if (lsu_busy == 0) core_state <= EXECUTE;
        EXECUTE: core_state <= UPDATE;
        UPDATE:
          if (finish) begin
            done <= 1; core_state <= DONE;
          end else begin
            current_pc <= lowest;
            if (pf_state == 2 && pf_pc == lowest) begin use_pf <= 1; core_state <= DECODE; end
            else core_state <= FETCH;
          end
        DONE: ;
        default: core_state <= IDLE;
      endcase
    end
  end

  fetcher fetcher_inst (
    .clk, .reset, .fetch (fetch_stage && pf_state == 0), .decode (decode_stage), .current_pc,
    .mem_read_valid (f_valid), .mem_read_address (f_address),
    .mem_read_ready (program_mem_read_ready && pf_state != 1), .mem_read_data (program_mem_read_data),
    .fetcher_state, .instruction (f_instr)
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
