// Solution: scheduler, parts 1-3. Passes scheduler_1, scheduler_2 and scheduler_3.
module scheduler (
  input  logic       clk,
  input  logic       reset,
  input  logic       start,           // from the dispatcher: run the block
  input  logic [1:0] fetcher_state,   // 2 = FETCHED: the instruction is ready
  input  logic [7:0] next_pc,         // from thread 0's PC
  output logic [2:0] core_state,
  output logic [7:0] current_pc,
  input  logic [3:0] lsu_busy,        // part 2: bit i = 1 while thread i's LSU waits on memory
  input  logic       decoded_ret,     // part 3: from the decoder
  output logic       done             // part 3
);
  localparam IDLE = 3'd0, FETCH = 3'd1, DECODE = 3'd2, REQUEST = 3'd3,
             WAIT = 3'd4, EXECUTE = 3'd5, UPDATE = 3'd6, DONE = 3'd7;

  always_ff @(posedge clk) begin
    if (reset) begin
      core_state <= IDLE;
      current_pc <= 0;
      done <= 0;
    end else begin
      case (core_state)
        IDLE:    if (start) core_state <= FETCH;
        FETCH:   if (fetcher_state == 2) core_state <= DECODE;
        DECODE:  core_state <= REQUEST;
        REQUEST: core_state <= WAIT;
        WAIT:    if (lsu_busy == 0) core_state <= EXECUTE;
        EXECUTE: core_state <= UPDATE;
        UPDATE:
          if (decoded_ret) begin
            done <= 1;
            core_state <= DONE;
          end else begin
            current_pc <= next_pc;
            core_state <= FETCH;
          end
        DONE: ;
      endcase
    end
  end
endmodule
